"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PERIODS } from "@/lib/config";
import { formatDate, workingDaysLeft } from "@/lib/core/dates";
import { formatINR } from "@/lib/core/format";
import type { ImsAction } from "@/lib/core/gst";
import { IMS_ACTION_LABELS, QUEUE_LABELS, VARIANCE_LABELS } from "@/lib/core/labels";
import { TEAM_LABELS } from "@/lib/core/owners";
import { bulkIneligibleReason, casesInView, caseView, causeSource, imsEditable, type Queue } from "@/lib/core/workflow";
import { COMPANY } from "@/lib/seed/master";
import { useStore } from "@/lib/state/store";
import { causeText, Flags, StatusBadge } from "./caseText";
import { Button, inputClass, Inr } from "./ui";

const QUEUE_ORDER: Queue[] = ["needs_decision", "approvals", "awaiting_reply", "manual_review", "deferred", "resolved"];
const SOURCE_LABELS = { rule: "Rule", ai: "AI agent", user: "Set by user", unclear: "Manual review", not_investigated: "Not investigated", not_needed: "Not needed" };
type Sort = "difference" | "ref" | "supplier";

function Header() {
  const { state } = useStore();
  const period = PERIODS[state.view];
  const today = state.clock.date;
  const open = casesInView(state).filter((c) => c.status !== "resolved" && c.status !== "deferred");
  const diff = open.reduce((s, c) => s + Math.abs(caseView(state, c).difference), 0);
  const novGenerated = state.view === "2026-11" && state.gstr2b.generated;
  const twoB = novGenerated
    ? state.gstr2b.recomputeNeeded
      ? "Generated; recompute needed"
      : `Generated ${formatDate(period.gstr2bGeneration)}`
    : `Not generated (due ${formatDate(period.gstr2bGeneration)})`;
  const stats: [string, string][] = [
    ["GSTIN", COMPANY.gstin],
    ["Tax period", `${period.label}${state.filed && state.view === "2026-11" ? " (filed)" : ""}`],
    ["Simulated date", formatDate(today)],
    [`Working days to ${formatDate(period.gstr2bGeneration).slice(0, 6)}`, String(workingDaysLeft(today, period.gstr2bGeneration))],
    [`Working days to ${formatDate(period.gstr3bDue).slice(0, 6)}`, String(workingDaysLeft(today, period.gstr3bDue))],
    ["GSTR-2B", twoB],
    ["Difference in open cases", formatINR(diff)],
  ];
  return (
    <dl className="mb-4 flex flex-wrap overflow-hidden rounded-lg border border-line bg-surface">
      {stats.map(([k, v]) => (
        <div key={k} className="-ml-px min-w-36 flex-1 border-l border-line px-3 py-2">
          <dt className="text-xs text-muted">{k}</dt>
          <dd className={`text-sm font-medium ${k === "GSTIN" ? "font-mono text-[13px]" : ""} ${v.includes("recompute") ? "text-amber" : ""}`}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function BulkBar({ selected, clear }: { selected: string[]; clear: () => void }) {
  const { state, dispatch } = useStore();
  const [mode, setMode] = useState<"ims" | "resolve">("ims");
  const [action, setAction] = useState<Exclude<ImsAction, "not_set">>("accept");
  const [itc, setItc] = useState<"none" | "as_per_2b" | "nil">("none");
  const [text, setText] = useState("");
  const noIms = selected.filter((r) => !imsEditable(state, state.cases[r])).length;
  const apply = () => {
    if (mode === "ims") dispatch({ type: "set_ims", refs: selected, action, reason: text, itc: itc === "none" ? undefined : { mode: itc, reason: text } });
    else dispatch({ type: "resolve", refs: selected, note: text });
    setText("");
    clear();
  };
  return (
    <div className="mb-3 flex flex-wrap items-end gap-3 rounded-lg border border-accent/30 bg-accent-soft px-4 py-3 text-sm" role="region" aria-label="Bulk actions">
      <p className="font-medium">{selected.length} selected</p>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Bulk action</span>
        <select className={inputClass} value={mode} onChange={(e) => setMode(e.target.value as "ims" | "resolve")}>
          <option value="ims">Set IMS action</option>
          <option value="resolve">Mark resolved</option>
        </select>
      </label>
      {mode === "ims" && (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">IMS action</span>
            <select className={inputClass} value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
              {(["accept", "reject", "pending"] as const).map((a) => (
                <option key={a} value={a}>{IMS_ACTION_LABELS[a]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">ITC to claim</span>
            <select className={inputClass} value={itc} onChange={(e) => setItc(e.target.value as typeof itc)}>
              <option value="none">Leave unchanged</option>
              <option value="as_per_2b">As per GSTR-2B</option>
              <option value="nil">Nil</option>
            </select>
          </label>
        </>
      )}
      <label className="flex min-w-64 flex-1 flex-col gap-1">
        <span className="text-xs text-muted">{mode === "ims" ? "Reason (applies to all)" : "Resolution note (applies to all)"}</span>
        <input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <Button variant="primary" disabled={!text.trim()} onClick={apply}>
        Apply to {selected.length}
      </Button>
      <Button variant="ghost" onClick={clear}>
        Clear selection
      </Button>
      {mode === "ims" && noIms > 0 && <p className="w-full text-xs text-muted">{noIms} selected case{noIms > 1 ? "s have" : " has"} no IMS record to act on and will be skipped.</p>}
    </div>
  );
}

export function Worklist() {
  const { state } = useStore();
  const [queue, setQueue] = useState<Queue | "all">("needs_decision");
  const [variance, setVariance] = useState("");
  const [source, setSource] = useState("");
  const [team, setTeam] = useState("");
  const [flag, setFlag] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("difference");
  const [selected, setSelected] = useState<string[]>([]);

  const rows = useMemo(() => casesInView(state).map((c) => ({ c, v: caseView(state, c) })), [state]);
  const counts = Object.fromEntries(QUEUE_ORDER.map((q) => [q, rows.filter((r) => r.v.queue === q).length])) as Record<Queue, number>;
  const q = search.trim().toLowerCase();
  const shown = rows
    .filter(({ c, v }) => (queue === "all" || v.queue === queue) && (!variance || c.variance === variance) && (!source || causeSource(c) === source) && (!team || c.owner?.team === team))
    .filter(({ c, v }) => !flag || (flag === "due" ? v.dueSoon : flag === "overdue" ? v.overdueReply : flag === "new" ? c.newGstData : !!c.carriedFrom))
    .filter(({ c }) => !q || [c.ref, c.supplierName, c.invoiceNumber, c.gstin].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) =>
      sort === "difference" ? Math.abs(b.v.difference) - Math.abs(a.v.difference) : sort === "ref" ? a.c.ref.localeCompare(b.c.ref) : a.c.supplierName.localeCompare(b.c.supplierName),
    );
  const sel = selected.filter((r) => shown.some((x) => x.c.ref === r));
  const toggle = (ref: string) => setSelected((s) => (s.includes(ref) ? s.filter((x) => x !== ref) : [...s, ref]));
  const locked = state.filed && state.view === "2026-11";

  return (
    <div>
      <h1 className="mb-3 text-lg font-semibold">Worklist</h1>
      <Header />
      <div role="tablist" aria-label="Queues" className="mb-3 flex flex-wrap gap-1 border-b border-line">
        {[...QUEUE_ORDER, "all" as const].map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={queue === k}
            onClick={() => (setQueue(k), setSelected([]))}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${queue === k ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-ink"}`}
          >
            {k === "all" ? "All cases" : QUEUE_LABELS[k]} <span className="num ml-1 text-xs">{k === "all" ? rows.length : counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Search</span>
          <input className={inputClass} placeholder="Case, supplier, invoice or GSTIN" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Filter label="Variance" value={variance} set={setVariance} options={Object.entries(VARIANCE_LABELS)} />
        <Filter label="Cause source" value={source} set={setSource} options={Object.entries(SOURCE_LABELS)} />
        <Filter label="Owner team" value={team} set={setTeam} options={Object.entries(TEAM_LABELS)} />
        <Filter label="Flag" value={flag} set={setFlag} options={[["due", "Due soon"], ["overdue", "Reply overdue"], ["new", "New GST data"], ["carried", "Carried over"]]} />
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Sort by</span>
          <select className={inputClass} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="difference">Difference, largest first</option>
            <option value="ref">Case reference</option>
            <option value="supplier">Supplier</option>
          </select>
        </label>
      </div>
      {sel.length > 0 && <BulkBar selected={sel} clear={() => setSelected([])} />}
      {locked && <p className="mb-3 text-sm text-muted">November is filed and read-only. Deferred cases moved to December.</p>}
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-subtle text-left text-xs text-muted">
            <tr>
              <th className="w-8 px-3 py-2"><span className="sr-only">Select</span></th>
              <th className="px-3 py-2 font-medium">Case</th>
              <th className="px-3 py-2 font-medium">Supplier and invoice</th>
              <th className="px-3 py-2 font-medium">Variance</th>
              <th className="px-3 py-2 font-medium">Cause</th>
              <th className="px-3 py-2 font-medium">Owner</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">IMS action</th>
              <th className="w-32 px-3 py-2 text-right font-medium">Difference (supplier − books)</th>
              <th className="px-3 py-2 font-medium">Flags</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ c, v }) => {
              const why = bulkIneligibleReason(state, c);
              const cause = causeText(c);
              return (
                <tr key={c.ref} className="border-t border-line align-top hover:bg-subtle/60">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={why ? `${c.ref}: ${why}` : `Select ${c.ref}`}
                      title={why ?? undefined}
                      disabled={!!why}
                      checked={sel.includes(c.ref)}
                      onChange={() => toggle(c.ref)}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <Link href={`/cases/${c.ref}`} className="font-medium text-accent hover:underline">
                      {c.ref}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <span className="block">{c.supplierName}</span>
                    <span className="block font-mono text-xs text-muted">{c.invoiceNumber}</span>
                  </td>
                  <td className="px-3 py-2">{VARIANCE_LABELS[c.variance]}</td>
                  <td className="px-3 py-2">
                    <span className="block">{cause.text}</span>
                    <span className="block text-xs text-muted">{cause.source}</span>
                  </td>
                  <td className="px-3 py-2">
                    {c.owner ? (
                      <>
                        <span className="block">{c.owner.name}</span>
                        <span className="block text-xs text-muted">{TEAM_LABELS[c.owner.team]}</span>
                      </>
                    ) : (
                      <span className="text-muted">None</span>
                    )}
                  </td>
                  <td className="px-3 py-2"><StatusBadge c={c} /></td>
                  <td className="whitespace-nowrap px-3 py-2">{v.recs.ims ? IMS_ACTION_LABELS[c.imsAction] : <span className="text-muted">No IMS record</span>}</td>
                  <td className="px-3 py-2 text-right"><Inr v={v.difference} signed /></td>
                  <td className="px-3 py-2"><Flags c={c} v={v} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">No cases match. {queue !== "all" && `Nothing is in ${QUEUE_LABELS[queue]} with these filters.`}</p>}
      </div>
      <p className="mt-2 text-xs text-muted">
        Bulk actions apply to within-tolerance and rule-based cases. Nothing is pre-selected.
      </p>
    </div>
  );
}

function Filter({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <select className={inputClass} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">All</option>
        {options.map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
    </label>
  );
}
