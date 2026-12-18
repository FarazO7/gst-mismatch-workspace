"use client";
import Link from "next/link";
import { useState } from "react";
import { PERIODS } from "@/lib/config";
import { imsActionsCsv } from "@/lib/core/csv";
import { formatDate } from "@/lib/core/dates";
import { formatINR } from "@/lib/core/format";
import { STATUS_LABELS } from "@/lib/core/labels";
import { casesInView, caseView, type Status } from "@/lib/core/workflow";
import { useStore } from "@/lib/state/store";
import { Badge, Button, Empty, Panel } from "./ui";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export function CloseSummary() {
  const { state, dispatch } = useStore();
  const [confirmFile, setConfirmFile] = useState(false);
  const period = PERIODS[state.view];
  const rows = casesInView(state).map((c) => ({ c, v: caseView(state, c) }));
  const open = rows.filter(({ c }) => c.status !== "resolved" && c.status !== "deferred");
  const deferred = rows.filter(({ c }) => c.status === "deferred");
  const byStatus = (["open", "with_owner", "reply_received"] as Status[]).map((s) => [s, open.filter(({ c }) => c.status === s).length] as const);
  const generated = rows.some(({ v }) => v.gstr2b !== "not_generated");
  const available = rows.filter(({ v }) => v.gstr2b === "available");
  const itc2b = available.reduce((s, { v }) => s + v.imsTax, 0);
  const itcClaim = available.reduce((s, { v }) => s + (v.itcCounted ?? 0), 0);
  const itcUnset = available.filter(({ v }) => v.itcCounted === null).length;
  const booksItc = rows.reduce((s, { v }) => s + v.booksTax, 0);
  const itcDeferred = deferred.filter(({ v }) => !v.itcCounted).reduce((s, { v }) => s + v.booksTax, 0);
  const novFiled = state.filed && state.view === "2026-11";
  const isNov = state.view === "2026-11";

  const checklist: [boolean, string][] = [
    [generated, generated ? `GSTR-2B generated on ${formatDate(period.gstr2bGeneration)}` : `GSTR-2B is generated on ${formatDate(period.gstr2bGeneration)}`],
    [!(isNov && state.gstr2b.recomputeNeeded), isNov && state.gstr2b.recomputeNeeded ? "Recompute GSTR-2B on the portal before filing" : "GSTR-2B reflects the current IMS actions"],
    [open.length === 0, open.length === 0 ? "Every case is resolved or deferred with a reason" : `${open.length} open case${open.length > 1 ? "s" : ""} still to resolve or defer`],
    [generated && itcUnset === 0, !generated ? "ITC to claim is set after GSTR-2B" : itcUnset ? `ITC to claim not set on ${itcUnset} case${itcUnset > 1 ? "s" : ""} available in GSTR-2B` : "ITC to claim set for every case available in GSTR-2B"],
    [state.exportDone, state.exportDone ? "IMS actions exported (CSV)" : "Export IMS actions (CSV)"],
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Close summary: {period.label}</h1>
      {novFiled && <p className="rounded-md bg-subtle px-3 py-2 text-sm">GSTR-3B for Nov 2026 was filed outside the workspace (simulated). November is read-only; deferred cases moved to December.</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Open cases by status">
          <dl className="space-y-1 text-sm">
            {byStatus.map(([s, n]) => (
              <div key={s} className="flex justify-between">
                <dt>{STATUS_LABELS[s]}</dt>
                <dd className="num">{n}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-1 font-medium">
              <dt>Total open</dt>
              <dd className="num">{open.length}</dd>
            </div>
            <div className="flex justify-between text-muted">
              <dt>Resolved</dt>
              <dd className="num">{rows.filter(({ c }) => c.status === "resolved").length}</dd>
            </div>
          </dl>
        </Panel>
        <Panel title="ITC">
          <dl className="space-y-1 text-sm">
            {[
              ["Books ITC (all cases)", formatINR(booksItc)],
              ["ITC per GSTR-2B", generated ? formatINR(itc2b) : "Pending GSTR-2B"],
              ["ITC to claim", generated ? formatINR(itcClaim) : "Pending GSTR-2B"],
              ["ITC deferred", formatINR(itcDeferred)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt>{k}</dt>
                <dd className="num">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">ITC to claim counts only invoices available in this period&apos;s GSTR-2B. ITC deferred is books ITC on deferred cases not claimed this period.</p>
        </Panel>
        <Panel title="Checklist">
          <ul className="space-y-1.5 text-sm">
            {checklist.map(([ok, text]) => (
              <li key={text} className="flex items-start gap-2">
                <Badge tone={ok ? "green" : "amber"}>{ok ? "Done" : "To do"}</Badge>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title={`Deferred cases (${deferred.length})`}>
        {deferred.length === 0 ? (
          <Empty>No deferred cases.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1 font-medium">Case</th>
                <th className="py-1 font-medium">Supplier</th>
                <th className="py-1 font-medium">Reason</th>
                <th className="py-1 text-right font-medium">Books ITC</th>
              </tr>
            </thead>
            <tbody>
              {deferred.map(({ c, v }) => (
                <tr key={c.ref} className="border-t border-line">
                  <td className="py-1.5">
                    <Link href={`/cases/${c.ref}`} className="text-accent hover:underline">{c.ref}</Link>
                  </td>
                  <td className="py-1.5">{c.supplierName}</td>
                  <td className="py-1.5">{c.deferReason}</td>
                  <td className="num py-1.5">{formatINR(v.booksTax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title="Actions">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => {
              download(`ims-actions-${state.view}-illustrative.csv`, imsActionsCsv(state));
              dispatch({ type: "export_done" });
            }}
          >
            Export IMS actions (CSV)
          </Button>
          {isNov && !state.filed && state.gstr2b.generated && (
            <Button onClick={() => dispatch({ type: "recompute_2b" })} disabled={!state.gstr2b.recomputeNeeded}>
              Simulate: GSTR-2B recomputed on the portal
            </Button>
          )}
          {isNov && !state.filed &&
            (confirmFile ? (
              <span className="flex items-center gap-2 text-sm">
                Lock November and carry {deferred.length} deferred case{deferred.length === 1 ? "" : "s"} into December?
                <Button variant="primary" onClick={() => dispatch({ type: "file_period" })}>
                  Confirm
                </Button>
                <Button onClick={() => setConfirmFile(false)}>Cancel</Button>
              </span>
            ) : (
              <Button variant="primary" disabled={!generated} title={generated ? undefined : "GSTR-2B is generated on 14 Dec"} onClick={() => setConfirmFile(true)}>
                Simulate: GSTR-3B filed outside the workspace
              </Button>
            ))}
        </div>
        <p className="mt-2 text-xs text-muted">The CSV layout is illustrative. Nothing is submitted to the GST portal and no return is filed from this workspace.</p>
      </Panel>
    </div>
  );
}
