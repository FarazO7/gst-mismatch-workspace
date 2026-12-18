// Deterministic checks on the model's findings. Uses the server's own records, never the model's numbers.
import { CAUSE_OWNER_TEAM, CONFIG, PERIODS } from "@/lib/config";
import { belongsToSupplier, caseRecords, findRecord } from "@/lib/core/data";
import { formatDate } from "@/lib/core/dates";
import { formatINR } from "@/lib/core/format";
import { taxDifference } from "@/lib/core/gst";
import { panOf } from "@/lib/core/gstin";
import type { CaseSeed } from "@/lib/seed/cases";
import { PEOPLE, VENDORS } from "@/lib/seed/master";
import type { AnyRecord, EmailMessage, GoodsReceipt, PurchaseOrder, RecordRef, Team } from "@/lib/types";
import type { DroppedReference, EvidenceItem, InvestigationResult, ReasonCode, Step, SupportCheck, SuggestedOwner } from "./types";
import type { Findings } from "./schema";

export const keyOf = (r: RecordRef) => `${r.record_type}:${r.record_id}`;

// ---------- reference verification ----------

const numbersIn = (text: string) => text.replace(/(?<=\d),(?=\d)/g, "").match(/\d+(?:\.\d+)?/g) ?? [];
const squash = (t: string) => t.replace(/\s+/g, " ").trim();

function recordNumbers(record: AnyRecord): Set<number> {
  const out = new Set<number>();
  for (const v of Object.values(record)) {
    if (typeof v === "number") out.add(v);
    else if (typeof v === "string") numbersIn(v).forEach((n) => out.add(Number(n)));
  }
  return out;
}

/** Why a reference fails verification, or null if it is verified. */
export function referenceProblem(
  e: Findings["evidence"][number],
  ctx: { asOf: string; returned: Set<string>; own: Set<string> },
): string | null {
  const record = findRecord(e.record_type, e.record_id, ctx.asOf);
  if (!record) return "Record does not exist.";
  if (!ctx.returned.has(keyOf(e)) && !ctx.own.has(keyOf(e))) return "Not returned by any tool in this run.";
  const values = recordNumbers(record);
  const missing = numbersIn(e.fact).filter((n) => n.replace(".", "").length >= 3 && !values.has(Number(n)));
  if (missing.length) return `Fact states ${missing.join(", ")}, which the record does not contain.`;
  if (e.record_type === "email_message") {
    if (!e.quote?.trim()) return "Email evidence needs a verbatim quote.";
    if (!squash((record as EmailMessage).body).includes(squash(e.quote))) return "Quote does not appear in the message.";
  }
  return null;
}

// ---------- support checks ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// Full names or three-letter abbreviations only, so words like "decided" are not read as December.
const MONTH_RE = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\b";
const monthNo = (m: string) => pad(MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1);
const pad = (n: number) => String(n).padStart(2, "0");

function datesIn(text: string, defaultYear: string): string[] {
  const out = [...text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)].map((m) => m[0]);
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\.?(?:,?\\s+(\\d{4}))?`, "gi"))) {
    out.push(`${m[3] ?? defaultYear}-${monthNo(m[2])}-${pad(Number(m[1]))}`);
  }
  return out;
}

function periodsIn(text: string, defaultYear: string): string[] {
  return [...text.matchAll(new RegExp(`\\b${MONTH_RE}(?:\\s+(\\d{4}))?`, "gi"))].map(
    (m) => `${m[2] ?? defaultYear}-${monthNo(m[1])}`,
  );
}

const within = (a: number, b: number) => Math.abs(a - b) <= CONFIG.toleranceTax;
const pct = (r: number) => `${r}%`;

interface Cited {
  pos: PurchaseOrder[];
  grns: GoodsReceipt[];
  quotes: { record: EmailMessage; quote: string }[];
  filings: AnyRecord[];
}

export function supportCheck(category: Findings["cause_category"], seed: Pick<CaseSeed, "booksId" | "imsId">, asOf: string, cited: Cited): SupportCheck {
  const period = PERIODS[CONFIG.taxPeriod];
  const { books, ims } = caseRecords(seed, asOf);
  const gap = taxDifference(books, ims);
  const gapRow = { label: "Tax difference (IMS − books)", value: formatINR(gap) };
  const pairs = cited.grns.flatMap((g) => cited.pos.filter((p) => p.record_id === g.po_number).map((p) => ({ g, p })));

  switch (category) {
    case "partial_acceptance_quality_rejection": {
      const rule = "A cited goods receipt shows rejected quantity with a remark, and rejected × PO rate × tax rate equals the tax difference";
      const hit = pairs.find(({ g, p }) => g.rejected_qty > 0 && g.remarks.trim() && within(gap, (g.rejected_qty * p.rate * p.tax_rate) / 100));
      const { g, p } = hit ?? pairs[0] ?? {};
      return {
        rule,
        passed: !!hit,
        compared: g && p
          ? [gapRow, { label: `${g.record_id} rejected × ${p.record_id} rate × tax`, value: `${g.rejected_qty} × ${formatINR(p.rate)} × ${pct(p.tax_rate)} = ${formatINR((g.rejected_qty * p.rate * p.tax_rate) / 100)}` }, { label: "Remark", value: g.remarks || "None" }]
          : [gapRow, { label: "Goods receipt for a cited PO", value: "None cited" }],
      };
    }
    case "partial_delivery_replacement_pending": {
      const rule = "Received quantity is below the PO quantity, shortfall × rate × tax rate equals the tax difference, and a verified email gives a later replacement date";
      const ok = (g: GoodsReceipt, p: PurchaseOrder) => g.received_qty < p.quantity && within(gap, ((p.quantity - g.received_qty) * p.rate * p.tax_rate) / 100);
      const later = (g: GoodsReceipt) => cited.quotes.flatMap((q) => datesIn(q.quote, g.received_on.slice(0, 4))).find((d) => d > g.received_on);
      const hit = pairs.find(({ g, p }) => ok(g, p) && later(g));
      const { g, p } = hit ?? pairs[0] ?? {};
      const date = g && later(g);
      return {
        rule,
        passed: !!hit,
        compared: g && p
          ? [
              gapRow,
              { label: `Shortfall (${p.record_id} − ${g.record_id}) × rate × tax`, value: `${p.quantity - g.received_qty} × ${formatINR(p.rate)} × ${pct(p.tax_rate)} = ${formatINR(((p.quantity - g.received_qty) * p.rate * p.tax_rate) / 100)}` },
              { label: "Replacement date in a verified email", value: date ? `${formatDate(date)} (after receipt on ${formatDate(g.received_on)})` : "None found" },
            ]
          : [gapRow, { label: "Goods receipt for a cited PO", value: "None cited" }],
      };
    }
    case "rate_revised_after_po": {
      const rule = "PO quantity × rate differs from the IMS taxable value, and a verified email states a rate that matches it";
      if (!ims) return { rule, passed: false, compared: [{ label: "IMS record", value: "None" }] };
      const differs = (p: PurchaseOrder) => !within(0, ((p.quantity * p.rate - ims.taxable_value) * p.tax_rate) / 100);
      const rateFor = (p: PurchaseOrder) =>
        cited.quotes.flatMap((q) => numbersIn(q.quote).map(Number)).find((r) => r !== p.rate && within(0, ((r * p.quantity - ims.taxable_value) * p.tax_rate) / 100));
      const p = cited.pos.find((x) => differs(x) && rateFor(x) !== undefined) ?? cited.pos[0];
      const rate = p && rateFor(p);
      return {
        rule,
        passed: !!p && differs(p) && rate !== undefined,
        compared: p
          ? [
              { label: `${p.record_id} quantity × rate`, value: `${p.quantity} × ${formatINR(p.rate)} = ${formatINR(p.quantity * p.rate)}` },
              { label: "IMS taxable value", value: formatINR(ims.taxable_value) },
              { label: "Revised rate in a verified email × PO quantity", value: rate !== undefined ? `${formatINR(rate)} × ${p.quantity} = ${formatINR(rate * p.quantity)}` : "None found" },
            ]
          : [{ label: "Purchase order", value: "None cited" }],
      };
    }
    case "supplier_reporting_later_period": {
      const rule = "The invoice is not in IMS for this period, a cited filing status shows GSTR-1 filed, and a verified email names a later period";
      const notInIms = !ims || ims.reported_on > period.gstr1Cutoff;
      const filed = cited.filings.find((f) => f.record_type === "filing_status" && f.status === "Filed" && f.period === period.id);
      const later = cited.quotes.flatMap((q) => periodsIn(q.quote, period.id.slice(0, 4))).find((x) => x > period.id);
      return {
        rule,
        passed: notInIms && !!filed && !!later,
        compared: [
          { label: `In IMS for ${period.label}`, value: notInIms ? "No" : "Yes" },
          { label: "GSTR-1 filing status", value: filed && filed.record_type === "filing_status" ? `Filed on ${formatDate(filed.filed_on!)}` : "Not shown as filed" },
          { label: "Later period in a verified email", value: later ?? "None found" },
        ],
      };
    }
    default:
      return { rule: "This cause is never accepted automatically", passed: false, compared: [] };
  }
}

// ---------- owner ----------

function verifyOwner(owner: Findings["owner"], ctx: { asOf: string; returned: Set<string>; booksKey?: string; gstin: string }): SuggestedOwner | null {
  if (!owner) return null;
  const by = owner.identified_by;
  if (!ctx.returned.has(keyOf(by)) && keyOf(by) !== ctx.booksKey) return null;
  const record = findRecord(by.record_type, by.record_id, ctx.asOf) as Record<string, unknown> | undefined;
  if (!record || typeof record[by.field] !== "string" || squash(record[by.field] as string) !== squash(owner.name)) return null;
  const email = owner.email.trim().toLowerCase();
  const person = PEOPLE.find((p) => p.team !== "tax" && p.name === owner.name && p.email === email);
  const vendor = VENDORS.find((v) => v.contact_name === owner.name && v.contact_email === email && panOf(v.gstin) === panOf(ctx.gstin));
  const team: Team | undefined = person ? (person.team as Team) : vendor ? "supplier" : undefined;
  if (!team) return null;
  return { name: owner.name, email, team, identified_by: { record_type: by.record_type, record_id: by.record_id, field: by.field } };
}

// ---------- decision ----------

export interface Trace {
  ref: string;
  seed: Pick<CaseSeed, "booksId" | "imsId">;
  asOf: string;
  returned: Set<string>;
  opened: RecordRef[];
  steps: Step[];
  model: string;
  durationMs: number;
}

export function failed(trace: Trace, reasonCode: ReasonCode): InvestigationResult {
  return { status: "manual_review", reasonCode, supportCheck: null, evidence: [], droppedReferences: [], steps: trace.steps, model: trace.model, durationMs: trace.durationMs, asOf: trace.asOf };
}

export function evaluate(f: Findings, t: Trace): InvestigationResult {
  const recs = caseRecords(t.seed, t.asOf);
  const own = new Set([recs.books, recs.ims].filter((r) => !!r).map((r) => keyOf(r)));

  const evidence: EvidenceItem[] = [];
  const dropped: DroppedReference[] = [];
  for (const e of f.evidence) {
    const problem = referenceProblem(e, { asOf: t.asOf, returned: t.returned, own });
    evidence.push({ record_type: e.record_type, record_id: e.record_id, fact: e.fact, stance: e.stance, quote: e.quote, verified: !problem, own: own.has(keyOf(e)) });
    if (problem) dropped.push({ record_type: e.record_type, record_id: e.record_id, reason: problem });
  }
  const verified = evidence.filter((e) => e.verified);
  const records = verified.map((e) => ({ e, r: findRecord(e.record_type, e.record_id, t.asOf)! }));

  const base = { supportCheck: null as SupportCheck | null, evidence, droppedReferences: dropped, steps: t.steps, model: t.model, durationMs: t.durationMs, asOf: t.asOf };
  const manual = (reasonCode: ReasonCode, supportCheck: SupportCheck | null = null): InvestigationResult => ({ ...base, status: "manual_review", reasonCode, supportCheck });

  if (f.outcome === "conflicting_evidence") return manual("conflicting_evidence");
  if (f.outcome !== "cause_found" || !f.cause_category || !f.cause_summary) return manual("weak_evidence");
  if (verified.some((e) => e.stance === "contradicts")) return manual("conflicting_evidence");

  const supporting = verified.filter((e) => e.stance === "supports");
  if (supporting.length < 2 || supporting.every((e) => e.own)) return manual(dropped.length ? "unverified_reference" : "weak_evidence");

  const cited = new Set(f.evidence.map(keyOf));
  const citedThreads = new Set(records.filter(({ r }) => r.record_type === "email_message").map(({ r }) => `email_thread:${(r as EmailMessage).thread_id}`));
  if (t.opened.some((o) => !cited.has(keyOf(o)) && !citedThreads.has(keyOf(o)))) return manual("weak_evidence");

  // The check uses only records the model cites as support: it tests that claim against server data.
  const usable = records.filter(({ e }) => e.stance === "supports");
  const check = supportCheck(f.cause_category, t.seed, t.asOf, {
    pos: usable.map(({ r }) => r).filter((r): r is PurchaseOrder => r.record_type === "purchase_order"),
    grns: usable.map(({ r }) => r).filter((r): r is GoodsReceipt => r.record_type === "goods_receipt"),
    quotes: usable.filter(({ r, e }) => r.record_type === "email_message" && e.quote).map(({ r, e }) => ({ record: r as EmailMessage, quote: e.quote! })),
    filings: usable.map(({ r }) => r).filter((r) => r.record_type === "filing_status"),
  });
  const foreign = records.some(({ r, e }) => !e.own && !belongsToSupplier(r, recs.gstin));
  if (!check.passed || foreign) return manual("unsupported_cause", check);

  const owner = verifyOwner(f.owner, { asOf: t.asOf, returned: t.returned, booksKey: recs.books && keyOf(recs.books), gstin: recs.gstin });
  if (!owner || owner.team !== CAUSE_OWNER_TEAM[f.cause_category]) return manual("unverified_owner", check);

  const d = f.draft_follow_up;
  if (!d || !d.subject.includes(t.ref) || !d.body.trim() || d.body.length >= 1200) return manual("invalid_output", check);

  return {
    ...base,
    status: "suggested",
    supportCheck: check,
    cause: { category: f.cause_category, summary: f.cause_summary },
    owner,
    draft: { to: { name: owner.name, email: owner.email }, subject: d.subject, body: d.body },
  };
}
