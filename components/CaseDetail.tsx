"use client";
import Link from "next/link";
import { useState } from "react";
import { PERIODS } from "@/lib/config";
import { formatDate } from "@/lib/core/dates";
import { formatINR } from "@/lib/core/format";
import { totalTax, type ImsAction, type ItcDecision } from "@/lib/core/gst";
import { CAUSE_LABELS, GSTR2B_LABELS, IMS_ACTION_LABELS, REASON_TEXT, STATUS_LABELS, VARIANCE_LABELS } from "@/lib/core/labels";
import { ownerChoices, TEAM_LABELS } from "@/lib/core/owners";
import { caseView, imsEditable, isLocked, type CaseState, type CaseView } from "@/lib/core/workflow";
import { CONFIG } from "@/lib/config";
import { useStore } from "@/lib/state/store";
import { CAUSE_CATEGORIES, type BooksRecord, type CauseCategory, type ImsRecord } from "@/lib/types";
import { Flags, StatusBadge } from "./caseText";
import { InvestigationDetails } from "./Investigation";
import { RecordLink } from "./RecordDrawer";
import { AiLabel, Badge, Button, Empty, Field, inputClass, Inr, KeyValue, Panel } from "./ui";

const PRIORITISATION = "This is for prioritisation only and does not determine ITC eligibility.";

function RecordCard({ title, rec, v, c }: { title: string; rec?: BooksRecord | ImsRecord; v: CaseView; c: CaseState }) {
  const imsText = v.ims.kind === "not_in_ims" ? "Not in IMS" : `In IMS, reported ${formatDate(v.ims.reportedOn)} (${v.ims.kind === "by_cutoff" ? "by" : "after"} the cut-off of ${formatDate(PERIODS[c.period].gstr1Cutoff)})`;
  const availability: [string, React.ReactNode][] = [["IMS availability", imsText], ["GSTR-2B availability", GSTR2B_LABELS[v.gstr2b]]];
  if (!rec) {
    return (
      <Panel title={title}>
        <Empty>{title === "Books record" ? "Not in the purchase register." : "Not in IMS. The supplier has not reported this invoice."}</Empty>
        {title === "IMS record" && <div className="mt-3"><KeyValue rows={availability} /></div>}
      </Panel>
    );
  }
  const rows: [string, React.ReactNode][] = [
    ["Record", <RecordLink key="r" r={rec} />],
    ["Supplier GSTIN", <span key="g" className="font-mono text-[13px]">{rec.supplier_gstin}</span>],
    ["Invoice", `${rec.invoice_number}, ${formatDate(rec.invoice_date)}`],
    ["Taxable value", <Inr key="t" v={rec.taxable_value} />],
    ["Tax rate", `${rec.tax_rate}%`],
    ...(rec.igst ? [["IGST", <Inr key="i" v={rec.igst} />] as [string, React.ReactNode]] : [["CGST + SGST", <span key="c" className="num">{formatINR(rec.cgst)} + {formatINR(rec.sgst)}</span>] as [string, React.ReactNode]]),
    ["Total tax", <strong key="tt"><Inr v={totalTax(rec)} /></strong>],
  ];
  if (rec.record_type === "books_record") {
    rows.push(["PO", rec.po_number ? <RecordLink key="po" r={{ record_type: "purchase_order", record_id: rec.po_number }} /> : "None"], ["Booked", `${rec.booked_by}, ${formatDate(rec.booked_on)}`]);
  } else {
    rows.push(["Reported in IMS", formatDate(rec.reported_on)]);
  }
  if (rec.record_type === "ims_record") rows.push(...availability);
  return (
    <Panel title={title}>
      <KeyValue rows={rows} />
    </Panel>
  );
}

function CausePicker({ c, label, onDone }: { c: CaseState; label: string; onDone?: () => void }) {
  const { dispatch } = useStore();
  const [category, setCategory] = useState<CauseCategory | "">("");
  const [note, setNote] = useState("");
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{label}</span>
        <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as CauseCategory)}>
          <option value="">Choose a cause</option>
          {CAUSE_CATEGORIES.map((k) => (
            <option key={k} value={k}>{CAUSE_LABELS[k]}</option>
          ))}
        </select>
      </label>
      <label className="flex min-w-60 flex-1 flex-col gap-1 text-sm">
        <span className="font-medium">Reason</span>
        <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you saw in the records" />
      </label>
      <Button
        disabled={!category || !note.trim()}
        onClick={() => {
          dispatch({ type: "set_cause", ref: c.ref, category: category as CauseCategory, note });
          setNote("");
          onDone?.();
        }}
      >
        Set cause
      </Button>
    </div>
  );
}

function CausePanel({ c, locked }: { c: CaseState; locked: boolean }) {
  const { dispatch, investigate, investigating, hasStoredResult } = useStore();
  const [changing, setChanging] = useState(false);
  const k = c.cause;
  const busy = investigating === c.ref;
  const other = !!investigating && !busy;
  const investigateButton = (label: string, rerun: boolean) => (
    <Button variant={rerun ? "secondary" : "primary"} disabled={!!investigating || locked} onClick={() => investigate(c.ref, { rerun })} title={other ? "Another investigation is running" : undefined}>
      {label}
    </Button>
  );

  let body: React.ReactNode;
  if (busy) {
    body = (
      <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm">
        <AiLabel model="" /> AI investigating. This can take up to {CONFIG.ai.timeoutMs / 1000} seconds.
      </p>
    );
  } else if (k.kind === "not_needed") {
    body = (
      <p className="text-sm">
        Within the {formatINR(CONFIG.toleranceTax)} tax tolerance, so no root cause is needed. {PRIORITISATION}
      </p>
    );
  } else if (k.kind === "rule") {
    body = (
      <div className="space-y-2 text-sm">
        <p>
          <Badge>Rule</Badge> <span className="font-medium">{k.ruleName}</span>
        </p>
        <p>{k.detail}</p>
        <p className="flex flex-wrap gap-2">
          <span className="text-muted">Records:</span>
          {k.evidence.map((r) => (
            <RecordLink key={r.record_id} r={r} />
          ))}
        </p>
      </div>
    );
  } else if (k.kind === "unexplained" && k.state === "not_investigated") {
    body = (
      <div className="text-sm">
        <p className="mb-3">No rule explains this mismatch. Not investigated.</p>
        <div className="flex items-center gap-3">
          {investigateButton("Investigate", false)}
          <span className="text-xs text-muted">
            {other ? "Another investigation is running." : hasStoredResult(c.ref) ? "Reuses the stored result for this date." : "The AI agent reads the simulated records. It cannot send or decide anything."}
          </span>
        </div>
        {!locked && <CausePicker c={c} label="Or set the cause yourself" />}
      </div>
    );
  } else if (k.kind === "unexplained" && k.state === "suggested" && k.result) {
    body = (
      <div>
        <p className="mb-3 text-sm font-medium">AI suggestion, awaiting your confirmation</p>
        <InvestigationDetails r={k.result} />
        {!locked && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <Button variant="primary" onClick={() => dispatch({ type: "confirm_cause", ref: c.ref })}>
              Confirm cause
            </Button>
            <Button onClick={() => setChanging((x) => !x)}>Change cause</Button>
            {investigateButton("Re-run investigation", true)}
          </div>
        )}
        {changing && <CausePicker c={c} label="Change cause to" onDone={() => setChanging(false)} />}
      </div>
    );
  } else if (k.kind === "unexplained") {
    body = (
      <div>
        <p className="mb-2 text-sm">
          <Badge tone="amber">Manual review</Badge> <span className="ml-1">{REASON_TEXT[k.result?.reasonCode ?? "invalid_output"]}</span>
        </p>
        {k.result && (k.result.steps.length > 0 || k.result.evidence.length > 0) && <InvestigationDetails r={k.result} showCause={false} />}
        {!locked && <div className="mt-3">{investigateButton("Retry", true)}</div>}
        {!locked && <CausePicker c={c} label="Set the cause yourself" />}
      </div>
    );
  } else {
    body = (
      <div className="space-y-2 text-sm">
        <p>
          <Badge>{k.kind === "ai" ? "AI, confirmed by you" : k.replaced ? "Changed by you" : "Set by you"}</Badge> <span className="font-medium">{CAUSE_LABELS[k.category]}</span>
        </p>
        {k.kind === "ai" && <p>{k.summary}</p>}
        {k.kind === "user" && (
          <p>
            Reason: {k.note}
            {k.replaced && <span className="text-muted"> (AI suggested: {CAUSE_LABELS[k.replaced]})</span>}
          </p>
        )}
        {k.result && (
          <details>
            <summary className="cursor-pointer text-accent">AI investigation details</summary>
            <div className="mt-2">
              <InvestigationDetails r={k.result} />
            </div>
          </details>
        )}
        {!locked && (changing ? <CausePicker c={c} label="Change cause to" onDone={() => setChanging(false)} /> : <Button onClick={() => setChanging(true)}>Change cause</Button>)}
      </div>
    );
  }
  return <Panel title="Cause">{body}</Panel>;
}

function OwnerPanel({ c, locked }: { c: CaseState; locked: boolean }) {
  const { dispatch } = useStore();
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const choices = ownerChoices(c.gstin).filter((o) => o.email !== c.owner?.email);
  const o = c.owner;
  return (
    <Panel title="Owner">
      {o ? (
        <KeyValue
          rows={[
            ["Name", o.name],
            ["Team", TEAM_LABELS[o.team]],
            ["Email", o.email],
            [
              "Identified by",
              o.source === "user" ? "Reassigned by you" : o.identifiedBy ? (
                <span key="i">
                  {o.source === "ai" ? "AI agent from " : "Cause mapping, from "}
                  <RecordLink r={o.identifiedBy} />, field “{o.identifiedBy.field}”
                </span>
              ) : "Cause mapping",
            ],
          ]}
        />
      ) : (
        <p className="text-sm text-muted">{c.variance === "within_tolerance" ? "No owner needed for a within-tolerance case." : "Set once the cause is known."}</p>
      )}
      {o && !locked && c.status !== "resolved" && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Reassign to</span>
            <select className={inputClass} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Choose</option>
              {choices.map((x) => (
                <option key={x.email} value={x.email}>
                  {x.name} ({TEAM_LABELS[x.team]})
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Reason</span>
            <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <Button
            disabled={!to || !reason.trim()}
            onClick={() => {
              dispatch({ type: "reassign", ref: c.ref, owner: choices.find((x) => x.email === to)!, reason });
              setTo("");
              setReason("");
            }}
          >
            Reassign
          </Button>
        </div>
      )}
    </Panel>
  );
}

function FollowUps({ c, locked }: { c: CaseState; locked: boolean }) {
  const { state, dispatch } = useStore();
  const [subject, setSubject] = useState(`${c.ref}: follow-up on ${c.invoiceNumber}`);
  const [body, setBody] = useState("");
  const mail = state.mail.filter((m) => m.caseRefs.includes(c.ref));
  const queued = state.digestQueue.filter((d) => d.caseRef === c.ref);
  const pending = state.approvals.filter((a) => a.caseRef === c.ref);
  const supplier = c.owner?.team === "supplier";
  return (
    <Panel title="Follow-up thread">
      {mail.length === 0 && queued.length === 0 && pending.length === 0 && <Empty>No messages yet.</Empty>}
      <ol className="space-y-2 text-sm">
        {mail.map((m) => {
          const section = m.sections?.find((s) => s.caseRef === c.ref);
          return (
            <li key={m.id} className={`rounded-md border px-3 py-2 ${m.kind === "reply" ? "border-accent/30 bg-accent-soft/50" : "border-line"}`}>
              <p className="text-xs text-muted">
                {formatDate(m.at.date)} {m.at.time} · {m.kind === "reply" ? `Reply from ${m.from.name}` : m.kind === "digest" ? `In ${m.to.name}'s daily digest` : `Email to ${m.to.name} (${m.to.email})`}
              </p>
              <p className="font-medium">{section?.subject ?? m.subject}</p>
              <pre className="mt-1 whitespace-pre-wrap font-sans">{section?.body ?? m.body}</pre>
            </li>
          );
        })}
        {queued.map((d) => (
          <li key={d.id} className="rounded-md border border-dashed border-line px-3 py-2">
            <p className="text-xs text-muted">Queued for {d.to.name}&apos;s next digest at {CONFIG.digestTime}</p>
            <p className="font-medium">{d.subject}</p>
          </li>
        ))}
        {pending.map((a) => (
          <li key={a.id} className="rounded-md border border-dashed border-line px-3 py-2">
            <p className="text-xs text-muted">Waiting in Approvals</p>
            <p className="font-medium">
              <Link href="/approvals" className="text-accent hover:underline">{a.subject}</Link>
            </p>
          </li>
        ))}
      </ol>
      {c.owner && !locked && c.status !== "resolved" && (
        <div className="mt-4 space-y-2 border-t border-line pt-3">
          <h3 className="text-sm font-medium">Follow up again</h3>
          <Field label="Subject">
            <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Message" hint={supplier ? "Goes to the supplier as soon as you send it. A message you write counts as approved." : `Joins ${c.owner.name}'s next daily digest at ${CONFIG.digestTime}.`}>
            <textarea className={`${inputClass} min-h-24`} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <Button
            variant="primary"
            disabled={!body.trim() || !subject.trim()}
            onClick={() => {
              dispatch({ type: "follow_up", ref: c.ref, subject, body });
              setBody("");
            }}
          >
            {supplier ? `Send to ${c.owner.name}` : `Add to ${c.owner.name}'s digest`}
          </Button>
        </div>
      )}
    </Panel>
  );
}

function ResolutionPanel({ c, locked }: { c: CaseState; locked: boolean }) {
  const { dispatch } = useStore();
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"resolve" | "defer">("resolve");
  return (
    <Panel title="Resolution">
      <KeyValue
        rows={[
          ["Status", <StatusBadge key="s" c={c} />],
          ...(c.resolutionNote ? [["Resolution note", c.resolutionNote] as [string, string]] : []),
          ...(c.deferReason ? [["Deferral reason", c.deferReason] as [string, string]] : []),
        ]}
      />
      {!locked && c.status !== "resolved" && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex gap-4 text-sm" role="radiogroup" aria-label="Resolution action">
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={mode === "resolve"} onChange={() => setMode("resolve")} /> Mark resolved
            </label>
            {c.status !== "deferred" && (
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={mode === "defer"} onChange={() => setMode("defer")} /> Defer to next period
              </label>
            )}
          </div>
          <Field label={mode === "resolve" ? "Resolution note" : "Reason for deferring"} hint="Resolving or deferring does not change the IMS action.">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button
            variant="primary"
            disabled={!note.trim()}
            onClick={() => {
              dispatch(mode === "resolve" ? { type: "resolve", refs: [c.ref], note } : { type: "defer", ref: c.ref, reason: note });
              setNote("");
            }}
          >
            {mode === "resolve" ? "Mark resolved" : "Defer"}
          </Button>
        </div>
      )}
    </Panel>
  );
}

function ImsPanel({ c, v }: { c: CaseState; v: CaseView }) {
  const { state, dispatch } = useStore();
  const [action, setAction] = useState<Exclude<ImsAction, "not_set"> | "">("");
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<ItcDecision["mode"] | "">("");
  const [amount, setAmount] = useState("");
  const [itcReason, setItcReason] = useState("");
  const editable = imsEditable(state, c);
  if (!v.recs.ims) {
    return (
      <Panel title="IMS action and ITC">
        <p className="text-sm text-muted">No IMS record to act on.</p>
      </Panel>
    );
  }
  const twoBAmount = v.imsTax;
  const generated = v.gstr2b !== "not_generated";
  const amt = Number(amount);
  const amountOk = mode !== "custom" || (amount.trim() !== "" && amt >= 0 && amt <= twoBAmount);
  return (
    <Panel title="IMS action and ITC">
      <KeyValue
        rows={[
          ["IMS action", `${IMS_ACTION_LABELS[c.imsAction]}${c.imsReason ? `. Reason: ${c.imsReason}` : ""}`],
          ["GSTR-2B", GSTR2B_LABELS[v.gstr2b]],
          [
            "ITC to claim",
            !generated ? (
              "Pending GSTR-2B"
            ) : c.itc ? (
              <span key="i">
                {c.itc.mode === "as_per_2b" ? `As per GSTR-2B (${formatINR(twoBAmount)})` : c.itc.mode === "nil" ? "Nil" : formatINR(c.itc.amount ?? 0)}. Reason: {c.itc.reason}
              </span>
            ) : (
              "Not set"
            ),
          ],
          ["Counted this period", v.itcCounted === null ? "Not set" : v.gstr2b === "available" ? formatINR(v.itcCounted) : `${formatINR(0)}. ${GSTR2B_LABELS[v.gstr2b]}`],
        ]}
      />
      <p className="mt-2 text-xs text-muted">Setting the IMS action does not close the case. Actions are exported as CSV only; nothing is submitted to the GST portal.</p>
      {editable && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Set IMS action</span>
            <select className={inputClass} value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
              <option value="">Choose</option>
              {(["accept", "reject", "pending"] as const).map((a) => (
                <option key={a} value={a}>{IMS_ACTION_LABELS[a]}</option>
              ))}
            </select>
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Reason</span>
            <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <Button disabled={!action || !reason.trim()} onClick={() => (dispatch({ type: "set_ims", refs: [c.ref], action: action as Exclude<ImsAction, "not_set">, reason }), setAction(""), setReason(""))}>
            Save IMS action
          </Button>
        </div>
      )}
      {editable && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">ITC to claim</span>
            <select className={inputClass} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="">Choose</option>
              <option value="as_per_2b">As per GSTR-2B ({formatINR(twoBAmount)})</option>
              <option value="nil">Nil</option>
              <option value="custom">Custom amount</option>
            </select>
          </label>
          {mode === "custom" && (
            <label className="flex w-36 flex-col gap-1 text-sm">
              <span className="font-medium">Amount (₹)</span>
              <input className={`${inputClass} num`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!amountOk} />
            </label>
          )}
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Reason</span>
            <input className={inputClass} value={itcReason} onChange={(e) => setItcReason(e.target.value)} />
          </label>
          <Button
            disabled={!mode || !itcReason.trim() || !amountOk}
            onClick={() => {
              dispatch({ type: "set_itc", ref: c.ref, itc: { mode: mode as ItcDecision["mode"], amount: mode === "custom" ? amt : undefined, reason: itcReason } });
              setMode("");
              setAmount("");
              setItcReason("");
            }}
          >
            Save ITC
          </Button>
          {mode === "custom" && !amountOk && amount && <p className="w-full text-xs text-red">The amount cannot exceed the GSTR-2B amount of {formatINR(twoBAmount)}.</p>}
          <p className="w-full text-xs text-muted">ITC counts only when the invoice is available in this period&apos;s GSTR-2B.</p>
        </div>
      )}
    </Panel>
  );
}

const ACTOR_LABEL = { user: "You", rule: "Rule", ai: "AI agent", owner: "Owner", supplier: "Supplier", workspace: "Workspace" };

function History({ c }: { c: CaseState }) {
  return (
    <Panel title={`History (${c.history.length})`}>
      <ol className="space-y-3 text-sm">
        {[...c.history].reverse().map((h) => (
          <li key={h.id} className="grid grid-cols-[9rem_1fr] gap-3">
            <p className="text-xs text-muted">
              {formatDate(h.at.date)} {h.at.time}
            </p>
            <div>
              <p className="text-xs">
                <Badge tone={h.actor === "ai" ? "blue" : "neutral"}>{ACTOR_LABEL[h.actor]}</Badge> <span className="text-muted">{h.who}</span>
              </p>
              <p className="mt-0.5">{h.text}</p>
              {h.refs && h.refs.length > 0 && (
                <p className="mt-1 flex flex-wrap gap-2">
                  {h.refs.map((r) => (
                    <RecordLink key={r.record_id} r={r} />
                  ))}
                </p>
              )}
              {h.lines && (
                <ul className="mt-1 list-disc pl-5 text-xs text-muted">
                  {h.lines.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function CaseDetail({ caseRef }: { caseRef: string }) {
  const { state } = useStore();
  const c = state.cases[caseRef];
  if (!c) {
    return (
      <div>
        <Link href="/" className="text-sm text-accent hover:underline">Back to worklist</Link>
        <p className="mt-4">No case {caseRef}.</p>
      </div>
    );
  }
  const v = caseView(state, c);
  const locked = isLocked(state, c);
  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-accent hover:underline">Back to worklist</Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">{c.ref}</h1>
        <span>{c.supplierName}</span>
        <span className="font-mono text-[13px] text-muted">{c.invoiceNumber}</span>
        <Badge>{VARIANCE_LABELS[c.variance]}</Badge>
        <StatusBadge c={c} />
        <Flags c={c} v={v} />
        <span className="text-xs text-muted">Status: {STATUS_LABELS[c.status]} · {PERIODS[c.period].label}</span>
      </header>
      {locked && <p className="rounded-md bg-subtle px-3 py-2 text-sm">November is filed. This case is read-only.</p>}

      <section aria-label="Amounts" className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
        {[
          ["Books ITC", v.booksTax, false],
          ["Supplier-reported GST", v.imsTax, false],
          ["Difference (supplier − books)", v.difference, true],
        ].map(([k, n, s]) => (
          <div key={k as string} className="bg-surface px-4 py-2">
            <p className="text-xs text-muted">{k as string}</p>
            <p className="text-base font-semibold"><Inr v={n as number} signed={s as boolean} /></p>
          </div>
        ))}
      </section>
      {c.variance === "within_tolerance" && <p className="text-sm text-muted">{PRIORITISATION}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <RecordCard title="Books record" rec={v.recs.books} v={v} c={c} />
        <RecordCard title="IMS record" rec={v.recs.ims} v={v} c={c} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <CausePanel c={c} locked={locked} />
          <FollowUps c={c} locked={locked} />
          <History c={c} />
        </div>
        <div className="space-y-4">
          <OwnerPanel c={c} locked={locked} />
          <ResolutionPanel c={c} locked={locked} />
          <ImsPanel c={c} v={v} />
        </div>
      </div>
    </div>
  );
}
