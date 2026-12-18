// Workspace state and its transitions. Pure: every function returns a new state.
import { CAUSE_OWNER_TEAM, CONFIG, PERIODS, type PeriodId } from "@/lib/config";
import type { InvestigationResult } from "@/lib/ai/types";
import { CASE_SEEDS, SEEDED_REPLIES } from "@/lib/seed/cases";
import type { CauseCategory, RecordRef, RuleId, Team } from "@/lib/types";
import { addWorkingDays, formatDate, nextWorkingDay, workingDaysBetween, workingDaysLeft } from "./dates";
import { caseRecords, findRecord } from "./data";
import { formatINR } from "./format";
import {
  gstr2bAvailability,
  imsAvailability,
  itcCounted,
  taxDifference,
  totalTax,
  variance,
  type ImsAction,
  type ItcDecision,
  type Variance,
} from "./gst";
import { CAUSE_LABELS, GSTR2B_LABELS, IMS_ACTION_LABELS, REASON_TEXT, VARIANCE_LABELS } from "./labels";
import { defaultOwner, TEAM_LABELS, type Owner } from "./owners";
import { runRules } from "./rules";
import { reminderMessage, replySubject, refsInSubject, ruleMessage, standardMessage, type Message } from "./templates";

export interface SimTime {
  date: string;
  time: string;
}
export type Actor = "user" | "rule" | "ai" | "owner" | "supplier" | "workspace";

export interface HistoryEntry {
  id: number;
  at: SimTime;
  actor: Actor;
  who: string;
  text: string;
  refs?: RecordRef[];
  lines?: string[];
}

export type Status = "open" | "with_owner" | "reply_received" | "resolved" | "deferred";

export type Cause =
  | { kind: "not_needed" }
  | { kind: "rule"; ruleId: RuleId; ruleName: string; detail: string; evidence: RecordRef[] }
  | { kind: "unexplained"; state: "not_investigated" | "suggested" | "manual_review"; result?: InvestigationResult }
  | { kind: "ai"; category: CauseCategory; summary: string; result: InvestigationResult }
  | { kind: "user"; category: CauseCategory; note: string; replaced?: CauseCategory; result?: InvestigationResult };

export interface Recipient {
  name: string;
  email: string;
  team: Team;
}

export interface CaseState {
  ref: string;
  period: PeriodId;
  carriedFrom?: PeriodId;
  booksId?: string;
  imsId?: string;
  gstin: string;
  invoiceNumber: string;
  supplierName: string;
  variance: Variance;
  imsAtCreation: "not_in_ims" | "by_cutoff" | "after_cutoff";
  cause: Cause;
  owner: Owner | null;
  status: Status;
  resolutionNote?: string;
  deferReason?: string;
  imsAction: ImsAction;
  imsReason?: string;
  itc: ItcDecision | null;
  newGstData: boolean;
  followUp: {
    firstSentOn: string | null;
    lastSentOn: string | null;
    reminderSentOn: string | null;
    awaitingReply: boolean;
    reminderPending: boolean;
  };
  history: HistoryEntry[];
}

export type ApprovalKind = "supplier_template" | "supplier_reminder" | "ai_draft" | "standard_template";
export interface ApprovalItem {
  id: string;
  caseRef: string;
  kind: ApprovalKind;
  to: Recipient;
  subject: string;
  body: string;
  evidence?: RecordRef[];
  createdAt: SimTime;
}

export type DigestKind = "follow_up" | "reminder" | "approved_draft" | "user_message";
export interface DigestItem {
  id: string;
  caseRef: string;
  to: Recipient;
  kind: DigestKind;
  subject: string;
  body: string;
  queuedAt: SimTime;
}

export interface MailItem {
  id: string;
  kind: "digest" | "supplier_email" | "reply";
  at: SimTime;
  from: { name: string; email: string };
  to: { name: string; email: string };
  subject: string;
  body: string;
  caseRefs: string[];
  sections?: { caseRef: string; kind: DigestKind; subject: string; body: string }[];
}

export interface WorkspaceState {
  v: 1;
  seq: number;
  clock: SimTime;
  view: PeriodId;
  filed: boolean;
  gstr2b: { generated: boolean; snapshot: Record<string, ImsAction>; recomputeNeeded: boolean };
  cases: Record<string, CaseState>;
  order: string[];
  digestQueue: DigestItem[];
  approvals: ApprovalItem[];
  mail: MailItem[];
  deliveredReplies: string[];
  exportDone: boolean;
}

const USER = CONFIG.user;
const NOV = PERIODS["2026-11"];
const AUTO = "Workspace (automatic)";

// ---------- helpers ----------

function log(s: WorkspaceState, c: CaseState, actor: Actor, who: string, text: string, extra: Partial<Pick<HistoryEntry, "refs" | "lines">> = {}) {
  c.history.push({ id: ++s.seq, at: { ...s.clock }, actor, who, text, ...extra });
}

const id = (s: WorkspaceState, prefix: string) => `${prefix}-${++s.seq}`;
const recipient = (o: Owner): Recipient => ({ name: o.name, email: o.email, team: o.team });
const isSupplier = (r: { team: Team }) => r.team === "supplier";
const lastLine = (body: string) => body.split("\n").find((l) => l.trim() && !/^(hi|dear)\b/i.test(l.trim())) ?? body;

export const isLocked = (s: WorkspaceState, c: CaseState) => s.filed && c.period === "2026-11";

export function imsEditable(s: WorkspaceState, c: CaseState): boolean {
  const { ims } = caseRecords(c, s.clock.date);
  if (!ims) return false;
  // After filing, only records reported after the cut-off carry on with their action.
  return !isLocked(s, c) || ims.reported_on > PERIODS[c.period].gstr1Cutoff;
}

function messageCtx(c: CaseState, owner: Owner) {
  const recs = caseRecords(c, CONFIG.start.date);
  const inv = (recs.books ?? recs.ims)!;
  return {
    ref: c.ref,
    period: c.period,
    supplierName: c.supplierName,
    invoiceNumber: c.invoiceNumber,
    invoiceDate: inv.invoice_date,
    taxable: inv.taxable_value,
    ownerName: owner.name,
    ownerTeam: owner.team,
  };
}

function queueApproval(s: WorkspaceState, c: CaseState, kind: ApprovalKind, to: Recipient, msg: Message, evidence?: RecordRef[]) {
  s.approvals.push({ id: id(s, "AP"), caseRef: c.ref, kind, to, ...msg, evidence, createdAt: { ...s.clock } });
}

function queueDigest(s: WorkspaceState, c: CaseState, kind: DigestKind, to: Recipient, msg: Message) {
  s.digestQueue.push({ id: id(s, "DG"), caseRef: c.ref, kind, to, ...msg, queuedAt: { ...s.clock } });
  if (c.status === "open" || c.status === "reply_received") c.status = "with_owner";
}

function markSent(c: CaseState, on: string, isReminder: boolean) {
  const f = c.followUp;
  f.firstSentOn ??= on;
  f.lastSentOn = on;
  f.awaitingReply = true;
  if (isReminder) {
    f.reminderSentOn = on;
    f.reminderPending = false;
  }
  if (c.status === "open" || c.status === "reply_received") c.status = "with_owner";
}

function sendSupplierEmail(s: WorkspaceState, c: CaseState, to: Recipient, msg: Message, isReminder: boolean) {
  s.mail.push({
    id: id(s, "ML"),
    kind: "supplier_email",
    at: { ...s.clock },
    from: { name: USER.name, email: USER.email },
    to: { name: to.name, email: to.email },
    ...msg,
    caseRefs: [c.ref],
  });
  markSent(c, s.clock.date, isReminder);
}

/** Supplier messages wait for approval; internal ones join the owner's next digest. */
function routeMessage(s: WorkspaceState, c: CaseState, kind: ApprovalKind, msg: Message, evidence?: RecordRef[]) {
  const to = recipient(c.owner!);
  queueApproval(s, c, kind, to, msg, evidence);
}

// ---------- initial state ----------

export function createInitialState(): WorkspaceState {
  const s: WorkspaceState = {
    v: 1,
    seq: 0,
    clock: { ...CONFIG.start },
    view: "2026-11",
    filed: false,
    gstr2b: { generated: false, snapshot: {}, recomputeNeeded: false },
    cases: {},
    order: [],
    digestQueue: [],
    approvals: [],
    mail: [],
    deliveredReplies: [],
    exportDone: false,
  };
  const today = s.clock.date;
  for (const seed of CASE_SEEDS) {
    const recs = caseRecords(seed, today);
    const v = variance(recs.books, recs.ims, NOV);
    const c: CaseState = {
      ref: seed.ref,
      period: "2026-11",
      booksId: seed.booksId,
      imsId: seed.imsId,
      gstin: recs.gstin,
      invoiceNumber: recs.invoiceNumber,
      supplierName: recs.supplierName,
      variance: v,
      imsAtCreation: imsAvailability(recs.ims, NOV).kind,
      cause: { kind: "not_needed" },
      owner: null,
      status: "open",
      imsAction: "not_set",
      itc: null,
      newGstData: false,
      followUp: { firstSentOn: null, lastSentOn: null, reminderSentOn: null, awaitingReply: false, reminderPending: false },
      history: [],
    };
    s.cases[c.ref] = c;
    s.order.push(c.ref);
    const own = [recs.books, recs.ims].filter((r) => !!r).map((r) => ({ record_type: r.record_type, record_id: r.record_id }));
    log(s, c, "workspace", AUTO, `Mismatch flagged by reconciliation: ${VARIANCE_LABELS[v].toLowerCase()} (tax difference ${formatINR(taxDifference(recs.books, recs.ims))}).`, { refs: own });

    if (v === "within_tolerance") {
      log(s, c, "rule", "Tolerance rule", "Within the ₹10 tax tolerance, so no root cause is needed. This is for prioritisation only and does not determine ITC eligibility.");
      continue;
    }
    const hit = runRules(seed, today, NOV);
    if (!hit) {
      c.cause = { kind: "unexplained", state: "not_investigated" };
      log(s, c, "rule", "Rules", "No rule explains this mismatch. Not investigated.");
      continue;
    }
    c.cause = { kind: "rule", ruleId: hit.ruleId, ruleName: hit.ruleName, detail: hit.detail, evidence: hit.evidence };
    c.owner = defaultOwner(hit.team, { gstin: c.gstin, poNumber: hit.poNumber ?? recs.books?.po_number });
    log(s, c, "rule", hit.ruleName, `Rule "${hit.ruleName}" identified the cause. ${hit.detail} Owner: ${c.owner.name} (${TEAM_LABELS[c.owner.team]}).`, { refs: hit.evidence });

    const po = hit.evidence.find((e) => e.record_type === "purchase_order")?.record_id;
    const grn = hit.evidence.find((e) => e.record_type === "goods_receipt");
    const grnRec = grn && findRecord("goods_receipt", grn.record_id, today);
    const dupDates = hit.ruleId === "duplicate_upload" ? hit.detail.match(/reported on (.*)\.$/)?.[1] : undefined;
    const other = hit.evidence.find((e) => e.record_type === "books_record");
    const otherRec = other && findRecord("books_record", other.record_id, today);
    const msg = ruleMessage(hit.ruleId, messageCtx(c, c.owner), {
      po,
      grn: grn?.record_id,
      grnDate: grnRec && grnRec.record_type === "goods_receipt" ? formatDate(grnRec.received_on) : undefined,
      dates: dupDates,
      reportedGstin: recs.ims?.supplier_gstin,
      otherGstin: otherRec && otherRec.record_type === "books_record" ? otherRec.supplier_gstin : undefined,
    });
    if (isSupplier(c.owner)) {
      queueApproval(s, c, "supplier_template", recipient(c.owner), msg, hit.evidence);
      log(s, c, "rule", hit.ruleName, "Standard supplier email drafted. It waits for approval.");
    } else {
      queueDigest(s, c, "follow_up", recipient(c.owner), msg);
      log(s, c, "rule", hit.ruleName, `Standard follow-up queued for ${c.owner.name}'s daily digest at ${CONFIG.digestTime}.`);
    }
  }
  return s;
}

// ---------- the simulated clock ----------

function sendDigests(s: WorkspaceState) {
  const at = { date: s.clock.date, time: CONFIG.digestTime };
  const items = s.digestQueue.filter((i) => s.cases[i.caseRef]?.status !== "resolved");
  const byOwner = new Map<string, DigestItem[]>();
  for (const i of items) byOwner.set(i.to.email, [...(byOwner.get(i.to.email) ?? []), i]);
  for (const group of byOwner.values()) {
    const to = group[0].to;
    const sections = group.map((i) => ({ caseRef: i.caseRef, kind: i.kind, subject: i.subject, body: i.body }));
    const body =
      `Hi ${to.name.split(" ")[0]},\n\nYour GST follow-ups for ${formatDate(at.date)}. Reply to each with its case reference in the subject.\n\n` +
      group.map((i, n) => `${n + 1}. ${i.kind === "reminder" ? "Reminder: " : ""}${i.subject}\n${i.body}`).join("\n\n---\n\n");
    s.mail.push({
      id: id(s, "ML"),
      kind: "digest",
      at,
      from: { name: USER.name, email: USER.email },
      to: { name: to.name, email: to.email },
      subject: `GST follow-ups for ${formatDate(at.date)}: ${group.length} case${group.length > 1 ? "s" : ""}`,
      body,
      caseRefs: group.map((i) => i.caseRef),
      sections,
    });
    for (const i of group) {
      const c = s.cases[i.caseRef];
      markSent(c, at.date, i.kind === "reminder");
      c.history.push({ id: ++s.seq, at, actor: "workspace", who: AUTO, text: `${i.kind === "reminder" ? "Reminder" : "Follow-up"} sent in ${to.name}'s daily digest: "${i.subject}".` });
    }
  }
  s.digestQueue = [];
}

function attachReply(s: WorkspaceState, mail: MailItem, actor: Actor) {
  for (const ref of refsInSubject(mail.subject)) {
    const c = s.cases[ref];
    if (!c) continue;
    if (c.status !== "resolved" && c.status !== "deferred") c.status = "reply_received";
    c.followUp.awaitingReply = false;
    c.followUp.reminderPending = false;
    s.approvals = s.approvals.filter((a) => !(a.caseRef === ref && a.kind === "supplier_reminder"));
    s.digestQueue = s.digestQueue.filter((d) => !(d.caseRef === ref && d.kind === "reminder"));
    log(s, c, actor, mail.from.name, `Reply received: "${lastLine(mail.body).trim()}"`);
  }
}

function deliverReplies(s: WorkspaceState) {
  for (const r of SEEDED_REPLIES) {
    const c = s.cases[r.caseRef];
    if (!c || s.deliveredReplies.includes(r.id)) continue;
    const sentOn = r.trigger === "first_send" ? c.followUp.firstSentOn : c.followUp.reminderSentOn;
    if (!sentOn || addWorkingDays(sentOn, r.afterWorkingDays) > s.clock.date) continue;
    s.deliveredReplies.push(r.id);
    const mail: MailItem = {
      id: id(s, "ML"),
      kind: "reply",
      at: { ...s.clock },
      from: r.from,
      to: { name: USER.name, email: USER.email },
      subject: replySubject(c.ref, c.supplierName, c.invoiceNumber),
      body: r.body,
      caseRefs: [c.ref],
    };
    s.mail.push(mail);
    attachReply(s, mail, r.actor);
  }
}

export function availabilityFor(s: WorkspaceState, c: CaseState) {
  const period = PERIODS[c.period];
  const recs = caseRecords(c, s.clock.date);
  const actionAtGeneration = c.period === "2026-11" && s.gstr2b.generated ? (s.gstr2b.snapshot[c.ref] ?? "not_set") : c.imsAction;
  return {
    recs,
    ims: imsAvailability(recs.ims, period),
    gstr2b: gstr2bAvailability(recs.ims, period, s.clock.date, actionAtGeneration),
  };
}

function refreshGstData(s: WorkspaceState) {
  const today = s.clock.date;
  const novCases = s.order.map((r) => s.cases[r]).filter((c) => c.period === "2026-11");
  if (!s.gstr2b.generated && today >= NOV.gstr2bGeneration) {
    s.gstr2b.generated = true;
    s.gstr2b.snapshot = Object.fromEntries(novCases.map((c) => [c.ref, c.imsAction]));
    for (const c of novCases) {
      if (!caseRecords(c, today).ims) continue;
      log(s, c, "workspace", AUTO, `November GSTR-2B generated on the portal (simulated) with the IMS actions as they stood. This invoice: ${GSTR2B_LABELS[availabilityFor(s, c).gstr2b]}.`);
    }
  }
  for (const ref of s.order) {
    const c = s.cases[ref];
    const { recs, ims } = availabilityFor(s, c);
    if (c.newGstData || ims.kind === c.imsAtCreation || c.period !== "2026-11") continue;
    c.newGstData = true;
    const when = ims.kind === "not_in_ims" ? "" : ` on ${formatDate(ims.reportedOn)}`;
    const late = ims.kind === "after_cutoff" ? ", after the GSTR-1 cut-off. It flows to December's GSTR-2B, so no ITC can be claimed for it in November" : "";
    log(s, c, "workspace", AUTO, `New GST data: the supplier reported this invoice in IMS${when}${late}. The cause stays as identified.`, {
      refs: recs.ims ? [{ record_type: "ims_record", record_id: recs.ims.record_id }] : undefined,
    });
  }
}

function raiseReminders(s: WorkspaceState) {
  const today = s.clock.date;
  for (const ref of s.order) {
    const c = s.cases[ref];
    const f = c.followUp;
    if (c.status === "resolved" || isLocked(s, c) || !c.owner) continue;
    if (!f.awaitingReply || f.reminderPending || !f.lastSentOn) continue;
    if (workingDaysBetween(f.lastSentOn, today) < CONFIG.replyWindowWorkingDays) continue;
    f.reminderPending = true;
    const msg = reminderMessage(messageCtx(c, c.owner), f.lastSentOn);
    if (isSupplier(c.owner)) {
      queueApproval(s, c, "supplier_reminder", recipient(c.owner), msg);
      log(s, c, "workspace", AUTO, `No reply within ${CONFIG.replyWindowWorkingDays} working days. Supplier reminder queued for approval.`);
    } else {
      queueDigest(s, c, "reminder", recipient(c.owner), msg);
      log(s, c, "workspace", AUTO, `No reply within ${CONFIG.replyWindowWorkingDays} working days. Reminder queued for ${c.owner.name}'s next digest.`);
    }
  }
}

/** "Advance one working day", in the order the brief sets. */
export function advance(state: WorkspaceState): WorkspaceState {
  if (state.clock.date >= CONFIG.windowEnd) return state;
  const s = structuredClone(state);
  sendDigests(s); // 1. today's digests
  s.clock = { date: nextWorkingDay(s.clock.date), time: CONFIG.start.time }; // 2. next working day
  deliverReplies(s); // 3. seeded replies that are due
  refreshGstData(s); // 4. GSTR-2B generation, late filings
  raiseReminders(s); // 5. no reply within the window
  return s; // 6. due-date flags are derived from the clock
}

// ---------- user actions ----------

export type Action =
  | { type: "advance" }
  | { type: "reset" }
  | { type: "investigation_done"; ref: string; result: InvestigationResult; cached: boolean }
  | { type: "confirm_cause"; ref: string }
  | { type: "set_cause"; ref: string; category: CauseCategory; note: string }
  | { type: "reassign"; ref: string; owner: Owner; reason: string }
  | { type: "approve"; id: string; subject: string; body: string }
  | { type: "discard"; id: string }
  | { type: "follow_up"; ref: string; subject: string; body: string }
  | { type: "set_ims"; refs: string[]; action: Exclude<ImsAction, "not_set">; reason: string; itc?: ItcDecision }
  | { type: "set_itc"; ref: string; itc: ItcDecision }
  | { type: "resolve"; refs: string[]; note: string }
  | { type: "defer"; ref: string; reason: string }
  | { type: "recompute_2b" }
  | { type: "export_done" }
  | { type: "file_period" }
  | { type: "set_view"; period: PeriodId };

function describeItc(itc: ItcDecision, amount: number): string {
  if (itc.mode === "as_per_2b") return `as per GSTR-2B (${formatINR(amount)})`;
  if (itc.mode === "nil") return "nil";
  return formatINR(itc.amount ?? 0);
}

function validItc(itc: ItcDecision | undefined, gstr2bAmount: number): boolean {
  if (!itc) return true;
  if (!itc.reason.trim()) return false;
  return itc.mode !== "custom" || (itc.amount !== undefined && itc.amount >= 0 && itc.amount <= gstr2bAmount);
}

export function reduce(state: WorkspaceState, action: Action): WorkspaceState {
  if (action.type === "reset") return createInitialState();
  if (action.type === "advance") return advance(state);
  const s = structuredClone(state);
  const c = "ref" in action ? s.cases[action.ref] : undefined;
  if ("ref" in action && (!c || isLocked(s, c))) return state;
  const now = s.clock.date;

  switch (action.type) {
    case "investigation_done": {
      if (c!.cause.kind !== "unexplained") return state;
      const r = action.result;
      c!.cause = { kind: "unexplained", state: r.status === "suggested" ? "suggested" : "manual_review", result: r };
      log(s, c!, "user", USER.name, `Started an AI investigation${action.cached ? " (reused the stored result for this case and date)" : ""}.`);
      const lines = [
        `Model ${r.model}, ${r.steps.length} tool call${r.steps.length === 1 ? "" : "s"}, ${(r.durationMs / 1000).toFixed(1)} s, data as of ${formatDate(r.asOf)}.`,
        r.supportCheck ? `Support check: ${r.supportCheck.rule}: ${r.supportCheck.passed ? "passed" : "failed"}.` : "Support check: not run.",
        ...r.evidence.map((e) => `${e.verified ? "Verified" : "Not verified"} ${e.record_id} (${e.stance}): ${e.fact}`),
        ...r.droppedReferences.map((d) => `Dropped ${d.record_id}: ${d.reason}`),
      ];
      const refs = r.evidence.filter((e) => e.verified).map((e) => ({ record_type: e.record_type, record_id: e.record_id }));
      const who = `AI agent (${r.model})`;
      if (r.status === "suggested" && r.cause) {
        log(s, c!, "ai", who, `Suggested cause: ${CAUSE_LABELS[r.cause.category]}. ${r.cause.summary} Suggested owner: ${r.owner?.name}, identified by ${r.owner?.identified_by.record_id} (${r.owner?.identified_by.field}).`, { refs, lines });
      } else if (r.reasonCode === "ai_unavailable" || r.reasonCode === "rate_limited" || r.reasonCode === "timeout") {
        // The model did not finish, so the outcome is the workspace's, not the agent's.
        log(s, c!, "workspace", AUTO, `The AI investigation did not complete. Sent to manual review: ${REASON_TEXT[r.reasonCode]}`, { refs, lines });
      } else {
        log(s, c!, "ai", who, `No cause suggested. Sent to manual review: ${REASON_TEXT[r.reasonCode ?? "invalid_output"]}`, { refs, lines });
      }
      return s;
    }
    case "confirm_cause": {
      const cause = c!.cause;
      if (cause.kind !== "unexplained" || cause.state !== "suggested" || !cause.result?.cause || !cause.result.owner || !cause.result.draft) return state;
      const r = cause.result;
      c!.cause = { kind: "ai", category: r.cause!.category, summary: r.cause!.summary, result: r };
      c!.owner = { name: r.owner!.name, email: r.owner!.email, team: r.owner!.team, identifiedBy: r.owner!.identified_by, source: "ai" };
      log(s, c!, "user", USER.name, `Confirmed the AI-suggested cause: ${CAUSE_LABELS[r.cause!.category]}. Owner: ${c!.owner.name}.`);
      routeMessage(s, c!, "ai_draft", { subject: r.draft!.subject, body: r.draft!.body }, r.evidence.filter((e) => e.verified));
      log(s, c!, "workspace", AUTO, "AI-drafted follow-up moved to Approvals.");
      return s;
    }
    case "set_cause": {
      if (!action.note.trim()) return state;
      const prev = c!.cause;
      const recs = caseRecords(c!, now);
      if (prev.kind === "unexplained" && prev.state === "suggested" && prev.result?.cause) {
        const r = prev.result;
        c!.cause = { kind: "user", category: action.category, note: action.note, replaced: r.cause!.category, result: r };
        c!.owner = r.owner
          ? { name: r.owner.name, email: r.owner.email, team: r.owner.team, identifiedBy: r.owner.identified_by, source: "ai" }
          : defaultOwner(CAUSE_OWNER_TEAM[action.category], { gstin: c!.gstin, poNumber: recs.books?.po_number });
        log(s, c!, "user", USER.name, `Overrode the AI-suggested cause: changed it from "${CAUSE_LABELS[r.cause!.category]}" to "${CAUSE_LABELS[action.category]}". Reason: ${action.note}`);
        const msg = r.draft ? { subject: r.draft.subject, body: r.draft.body } : standardMessage(action.category, messageCtx(c!, c!.owner));
        routeMessage(s, c!, r.draft ? "ai_draft" : "standard_template", msg);
        log(s, c!, "workspace", AUTO, `${r.draft ? "AI-drafted" : "Standard"} follow-up moved to Approvals.`);
      } else if (prev.kind === "unexplained") {
        c!.cause = { kind: "user", category: action.category, note: action.note, result: prev.result };
        c!.owner = defaultOwner(CAUSE_OWNER_TEAM[action.category], { gstin: c!.gstin, poNumber: recs.books?.po_number });
        log(s, c!, "user", USER.name, `Set the cause manually: ${CAUSE_LABELS[action.category]}. Reason: ${action.note} Owner from the cause mapping: ${c!.owner.name} (${TEAM_LABELS[c!.owner.team]}).`);
        routeMessage(s, c!, "standard_template", standardMessage(action.category, messageCtx(c!, c!.owner)));
        log(s, c!, "workspace", AUTO, "Standard follow-up drafted. It waits in Approvals.");
      } else if (prev.kind === "ai" || prev.kind === "user") {
        c!.cause = { kind: "user", category: action.category, note: action.note, replaced: prev.category, result: prev.result };
        log(s, c!, "user", USER.name, `Changed the cause from "${CAUSE_LABELS[prev.category]}" to "${CAUSE_LABELS[action.category]}". Reason: ${action.note}`);
      } else return state;
      return s;
    }
    case "reassign": {
      if (!action.reason.trim()) return state;
      const prev = c!.owner;
      c!.owner = { ...action.owner, source: "user" };
      const to = recipient(c!.owner);
      log(s, c!, "user", USER.name, `${prev?.source === "ai" ? "Overrode the AI-suggested owner" : "Reassigned the owner"}: ${prev ? `${prev.name} to ` : ""}${to.name} (${TEAM_LABELS[to.team]}). Reason: ${action.reason}`);
      for (const a of s.approvals) if (a.caseRef === c!.ref) a.to = to;
      // Queued internal messages for a new supplier owner now need approval.
      for (const d of s.digestQueue.filter((d) => d.caseRef === c!.ref)) {
        if (isSupplier(to)) queueApproval(s, c!, "standard_template", to, { subject: d.subject, body: d.body });
        else d.to = to;
      }
      if (isSupplier(to)) s.digestQueue = s.digestQueue.filter((d) => d.caseRef !== c!.ref);
      return s;
    }
    case "approve": {
      const item = s.approvals.find((a) => a.id === action.id);
      const ac = item && s.cases[item.caseRef];
      if (!item || !ac || isLocked(s, ac) || !action.subject.trim() || !action.body.trim()) return state;
      s.approvals = s.approvals.filter((a) => a.id !== item.id);
      const msg = { subject: action.subject.includes(ac.ref) ? action.subject : `${ac.ref}: ${action.subject}`, body: action.body };
      const kindLabel = item.kind === "ai_draft" ? "AI draft" : item.kind === "supplier_reminder" ? "supplier reminder" : "standard email";
      if (msg.subject !== item.subject || msg.body !== item.body) {
        log(s, ac, "user", USER.name, `Edited the ${kindLabel} before approving it.`, { lines: [`Original subject: ${item.subject}`, `Sent subject: ${msg.subject}`] });
      }
      if (isSupplier(item.to)) {
        sendSupplierEmail(s, ac, item.to, msg, item.kind === "supplier_reminder");
        log(s, ac, "user", USER.name, `Approved and sent the ${kindLabel} to ${item.to.name} (${item.to.email}): "${msg.subject}".`);
      } else {
        queueDigest(s, ac, "approved_draft", item.to, msg);
        log(s, ac, "user", USER.name, `Approved the ${kindLabel}. It joins ${item.to.name}'s next digest.`);
      }
      return s;
    }
    case "discard": {
      const item = s.approvals.find((a) => a.id === action.id);
      const ac = item && s.cases[item.caseRef];
      if (!item || !ac || isLocked(s, ac)) return state;
      s.approvals = s.approvals.filter((a) => a.id !== item.id);
      if (item.kind === "supplier_reminder") ac.followUp.reminderPending = false;
      log(s, ac, "user", USER.name, `Discarded the draft "${item.subject}".`);
      return s;
    }
    case "follow_up": {
      if (!c!.owner || !action.body.trim() || c!.status === "resolved") return state;
      const msg = { subject: action.subject.includes(c!.ref) ? action.subject : `${c!.ref}: ${action.subject}`, body: action.body };
      const to = recipient(c!.owner);
      if (isSupplier(to)) {
        sendSupplierEmail(s, c!, to, msg, false);
        log(s, c!, "user", USER.name, `Wrote and sent a follow-up to ${to.name}: "${msg.subject}".`);
      } else {
        queueDigest(s, c!, "user_message", to, msg);
        log(s, c!, "user", USER.name, `Wrote a follow-up to ${to.name}. It joins their next digest.`);
      }
      return s;
    }
    case "set_ims": {
      const bulk = action.refs.length > 1;
      if (!action.reason.trim() || (bulk && action.itc?.mode === "custom")) return state;
      let changed = false;
      for (const ref of action.refs) {
        const k = s.cases[ref];
        if (!k || !imsEditable(s, k) || (bulk && bulkIneligibleReason(s, k))) continue;
        const imsTax = totalTax(caseRecords(k, now).ims!);
        if (!validItc(action.itc, imsTax)) continue;
        const before = k.imsAction;
        k.imsAction = action.action;
        k.imsReason = action.reason;
        if (action.itc) k.itc = action.itc;
        const was = before !== "not_set" && before !== action.action ? ` (was ${IMS_ACTION_LABELS[before]})` : "";
        const itcText = action.itc ? ` ITC to claim: ${describeItc(action.itc, imsTax)}.` : "";
        log(s, k, "user", USER.name, `Set the IMS action to ${IMS_ACTION_LABELS[action.action]}${was}. Reason: ${action.reason}${itcText}${action.refs.length > 1 ? " (bulk action)" : ""}`);
        if (s.gstr2b.generated && k.period === "2026-11" && before !== action.action) changed = true;
      }
      if (changed) s.gstr2b.recomputeNeeded = true;
      return s;
    }
    case "set_itc": {
      const { ims } = caseRecords(c!, now);
      if (!ims || !validItc(action.itc, totalTax(ims))) return state;
      c!.itc = action.itc;
      log(s, c!, "user", USER.name, `Set ITC to claim: ${describeItc(action.itc, totalTax(ims))}. Reason: ${action.itc.reason}`);
      return s;
    }
    case "resolve": {
      if (!action.note.trim()) return state;
      for (const ref of action.refs) {
        const k = s.cases[ref];
        if (!k || k.status === "resolved" || isLocked(s, k)) continue;
        if (action.refs.length > 1 && bulkIneligibleReason(s, k)) continue;
        k.status = "resolved";
        k.resolutionNote = action.note;
        k.followUp.awaitingReply = false;
        k.followUp.reminderPending = false;
        s.approvals = s.approvals.filter((a) => a.caseRef !== ref);
        s.digestQueue = s.digestQueue.filter((d) => d.caseRef !== ref);
        log(s, k, "user", USER.name, `Marked the mismatch as resolved. Note: ${action.note}${action.refs.length > 1 ? " (bulk action)" : ""}`);
      }
      return s;
    }
    case "defer": {
      if (!action.reason.trim() || c!.status === "resolved") return state;
      c!.status = "deferred";
      c!.deferReason = action.reason;
      log(s, c!, "user", USER.name, `Deferred the case to the next tax period. Reason: ${action.reason}`);
      return s;
    }
    case "recompute_2b": {
      if (!s.gstr2b.generated || s.filed) return state;
      const novCases = s.order.map((r) => s.cases[r]).filter((k) => k.period === "2026-11");
      s.gstr2b.snapshot = Object.fromEntries(novCases.map((k) => [k.ref, k.imsAction]));
      s.gstr2b.recomputeNeeded = false;
      for (const k of novCases) {
        if (caseRecords(k, now).ims) log(s, k, "user", USER.name, `GSTR-2B recomputed on the portal (simulated) with the current IMS actions. This invoice: ${GSTR2B_LABELS[availabilityFor(s, k).gstr2b]}.`);
      }
      return s;
    }
    case "export_done": {
      s.exportDone = true;
      for (const r of s.order) {
        const k = s.cases[r];
        if (k.period === s.view && k.imsAction !== "not_set") log(s, k, "user", USER.name, `Exported the IMS action (${IMS_ACTION_LABELS[k.imsAction]}) in the IMS actions CSV.`);
      }
      return s;
    }
    case "file_period": {
      if (s.filed) return state;
      s.filed = true;
      for (const r of s.order) {
        const k = s.cases[r];
        if (k.period !== "2026-11" || k.status !== "deferred") continue;
        k.period = "2026-12";
        k.carriedFrom = "2026-11";
        k.status = "open";
        log(s, k, "workspace", AUTO, `GSTR-3B for Nov 2026 filed outside the workspace (simulated). Carried from Nov 2026 into Dec 2026 as open, with its history. Deferral reason: ${k.deferReason}`);
      }
      s.view = "2026-12";
      return s;
    }
    case "set_view": {
      if (action.period === "2026-12" && !s.filed) return state;
      s.view = action.period;
      return s;
    }
  }
}

// ---------- derived views ----------

export type Queue = "needs_decision" | "approvals" | "awaiting_reply" | "manual_review" | "deferred" | "resolved";

/** Each case sits in exactly one queue, by this precedence. */
export function queueOf(s: WorkspaceState, c: CaseState): Queue {
  if (c.status === "resolved") return "resolved";
  if (c.status === "deferred") return "deferred";
  if (c.cause.kind === "unexplained" && c.cause.state === "manual_review") return "manual_review";
  if (
    (c.variance === "within_tolerance" && c.status === "open") ||
    c.cause.kind === "unexplained" ||
    c.status === "reply_received" ||
    c.newGstData
  )
    return "needs_decision";
  if (s.approvals.some((a) => a.caseRef === c.ref)) return "approvals";
  if (c.status === "with_owner" || s.digestQueue.some((d) => d.caseRef === c.ref)) return "awaiting_reply";
  return "needs_decision"; // open with nothing in progress, e.g. after a draft was discarded
}

export function caseView(s: WorkspaceState, c: CaseState) {
  const period = PERIODS[c.period];
  const today = s.clock.date;
  const { recs, ims, gstr2b } = availabilityFor(s, c);
  const booksTax = recs.books ? totalTax(recs.books) : 0;
  const imsTax = recs.ims ? totalTax(recs.ims) : 0;
  const open = c.status !== "resolved" && c.status !== "deferred";
  const f = c.followUp;
  const replyDueOn = f.awaitingReply && f.lastSentOn ? addWorkingDays(f.lastSentOn, CONFIG.replyWindowWorkingDays) : null;
  return {
    recs,
    ims,
    gstr2b,
    booksTax,
    imsTax,
    difference: taxDifference(recs.books, recs.ims),
    queue: queueOf(s, c),
    dueSoon: open && !isLocked(s, c) && workingDaysLeft(today, period.gstr3bDue) <= CONFIG.dueSoonWorkingDays,
    overdueReply: open && !!replyDueOn && workingDaysBetween(f.lastSentOn!, today) >= CONFIG.replyWindowWorkingDays,
    replyDueOn,
    itcCounted: itcCounted(c.itc, gstr2b, imsTax),
  };
}

export type CaseView = ReturnType<typeof caseView>;

export const casesInView = (s: WorkspaceState) => s.order.map((r) => s.cases[r]).filter((c) => c.period === s.view);

export function causeSource(c: CaseState): "rule" | "ai" | "user" | "unclear" | "not_investigated" | "not_needed" {
  switch (c.cause.kind) {
    case "not_needed":
      return "not_needed";
    case "rule":
      return "rule";
    case "ai":
      return "ai";
    case "user":
      return "user";
    case "unexplained":
      return c.cause.state === "suggested" ? "ai" : c.cause.state === "manual_review" ? "unclear" : "not_investigated";
  }
}

/** Within-tolerance and rule-based cases can be confirmed in bulk. */
export function bulkIneligibleReason(s: WorkspaceState, c: CaseState): string | null {
  if (isLocked(s, c)) return "Period filed";
  if (c.status === "resolved") return "Already resolved";
  if (c.variance !== "within_tolerance" && c.cause.kind !== "rule") return "AI and manual cases are decided one at a time";
  return null;
}
