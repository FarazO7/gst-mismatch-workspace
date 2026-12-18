"use client";
import Link from "next/link";
import { useState } from "react";
import { CONFIG } from "@/lib/config";
import { formatDate } from "@/lib/core/dates";
import { TEAM_LABELS } from "@/lib/core/owners";
import { casesInView, type ApprovalItem, type ApprovalKind } from "@/lib/core/workflow";
import { useStore } from "@/lib/state/store";
import { RecordLink } from "./RecordDrawer";
import { AiLabel, Badge, Button, Empty, Field, inputClass } from "./ui";

const KIND_LABELS: Record<ApprovalKind, string> = {
  supplier_template: "Standard supplier email",
  supplier_reminder: "Supplier reminder",
  ai_draft: "AI draft",
  standard_template: "Standard follow-up",
};

function ApprovalCard({ a, selected, toggle }: { a: ApprovalItem; selected: boolean; toggle?: () => void }) {
  const { state, dispatch } = useStore();
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(a.subject);
  const [body, setBody] = useState(a.body);
  const c = state.cases[a.caseRef];
  const supplier = a.to.team === "supplier";
  const model = c.cause.kind === "ai" ? c.cause.result.model : c.cause.kind === "user" ? c.cause.result?.model : undefined;
  return (
    <li className="rounded-lg border border-line bg-surface">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-sm">
        {toggle && <input type="checkbox" checked={selected} onChange={toggle} aria-label={`Select ${a.caseRef} for bulk approval`} />}
        <Link href={`/cases/${a.caseRef}`} className="font-medium text-accent hover:underline">{a.caseRef}</Link>
        <span>{c.supplierName}</span>
        {a.kind === "ai_draft" ? <AiLabel model={model ?? ""} /> : <Badge>{KIND_LABELS[a.kind]}</Badge>}
        <span className="ml-auto text-xs text-muted">
          Drafted {formatDate(a.createdAt.date)} {a.createdAt.time}
        </span>
      </header>
      <div className="space-y-2 px-4 py-3 text-sm">
        <p>
          <span className="text-muted">To </span>
          {a.to.name} &lt;{a.to.email}&gt; <span className="text-muted">({TEAM_LABELS[a.to.team]})</span>
        </p>
        {editing ? (
          <>
            <Field label="Subject" hint={`Must keep ${a.caseRef} so replies attach to the case.`}>
              <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field label="Message">
              <textarea className={`${inputClass} min-h-40`} value={body} onChange={(e) => setBody(e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <p className="font-medium">{subject}</p>
            <pre className="whitespace-pre-wrap font-sans">{body}</pre>
          </>
        )}
        {a.evidence && a.evidence.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">Based on</span>
            {a.evidence.map((r) => (
              <RecordLink key={r.record_id} r={r} />
            ))}
          </p>
        )}
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2">
        <Button variant="primary" disabled={!subject.trim() || !body.trim()} onClick={() => dispatch({ type: "approve", id: a.id, subject, body })}>
          {supplier ? "Approve and send" : "Approve"}
        </Button>
        <Button onClick={() => setEditing((e) => !e)}>{editing ? "Done editing" : "Edit"}</Button>
        <Button variant="danger" onClick={() => dispatch({ type: "discard", id: a.id })}>
          Discard
        </Button>
        {!supplier && <span className="text-xs text-muted">Joins {a.to.name}&apos;s next digest at {CONFIG.digestTime}.</span>}
      </footer>
    </li>
  );
}

export function Approvals() {
  const { state, dispatch } = useStore();
  const [selected, setSelected] = useState<string[]>([]);
  const inView = new Set(casesInView(state).filter((c) => !(state.filed && c.period === "2026-11")).map((c) => c.ref));
  const items = state.approvals.filter((a) => inView.has(a.caseRef));
  const bulkable = items.filter((a) => a.kind === "supplier_template");
  const sel = selected.filter((id) => bulkable.some((a) => a.id === id));
  const approvedInternal = state.digestQueue.filter((d) => d.kind === "approved_draft" && inView.has(d.caseRef));

  const approveSelected = () => {
    for (const id of sel) {
      const a = items.find((x) => x.id === id)!;
      dispatch({ type: "approve", id, subject: a.subject, body: a.body });
    }
    setSelected([]);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Approvals</h1>
      <p className="text-sm text-muted">Supplier emails and AI drafts go out only after you approve them. Approved internal messages join the owner&apos;s next daily digest.</p>
      {bulkable.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-4 py-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={sel.length === bulkable.length}
              onChange={(e) => setSelected(e.target.checked ? bulkable.map((a) => a.id) : [])}
            />
            Select all standard supplier emails ({bulkable.length})
          </label>
          <Button variant="primary" disabled={sel.length === 0} onClick={approveSelected}>
            Approve and send {sel.length || ""}
          </Button>
          <span className="text-xs text-muted">Bulk approval is only for standard supplier templates.</span>
        </div>
      )}
      {items.length === 0 ? (
        <Empty>Nothing waiting for approval.</Empty>
      ) : (
        <ul className="space-y-3">
          {items.map((a) => (
            <ApprovalCard
              key={a.id}
              a={a}
              selected={sel.includes(a.id)}
              toggle={a.kind === "supplier_template" ? () => setSelected((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : [...s, a.id])) : undefined}
            />
          ))}
        </ul>
      )}
      {approvedInternal.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold">Approved, joins the next digest</h2>
          <ul className="space-y-1 text-sm">
            {approvedInternal.map((d) => (
              <li key={d.id} className="rounded-md border border-dashed border-line px-3 py-2">
                <Link href={`/cases/${d.caseRef}`} className="text-accent hover:underline">{d.caseRef}</Link> · {d.subject} · to {d.to.name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
