"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CONFIG, PERIODS, type PeriodId } from "@/lib/config";
import { formatDay } from "@/lib/core/dates";
import { casesInView } from "@/lib/core/workflow";
import { COMPANY } from "@/lib/seed/master";
import { useStore } from "@/lib/state/store";
import { RecordDrawerProvider } from "./RecordDrawer";
import { Button } from "./ui";

export const BANNER =
  "Prototype with simulated data. The AI agent is a live model reading this simulated data. No GST portal, ERP or email connection. Nothing is filed.";

function Nav() {
  const path = usePathname();
  const { state } = useStore();
  const inView = new Set(casesInView(state).map((c) => c.ref));
  const approvals = state.approvals.filter((a) => inView.has(a.caseRef)).length;
  const items: [string, string, number?][] = [
    ["/", "Worklist"],
    ["/approvals", "Approvals", approvals],
    ["/close", "Close summary"],
    ["/email", "Email (simulated)"],
  ];
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 p-2">
      {items.map(([href, label, count]) => {
        const active = href === "/" ? path === "/" || path.startsWith("/cases") : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between rounded-md px-3 py-1.5 text-sm ${active ? "bg-accent-soft font-medium text-accent" : "text-ink hover:bg-subtle"}`}
          >
            {label}
            {!!count && <span className="num rounded bg-subtle px-1.5 text-xs text-muted">{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function TopBar() {
  const { state, dispatch, investigating } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const atEnd = state.clock.date >= CONFIG.windowEnd;
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-surface px-5 py-2.5">
      <div className="text-sm">
        <span className="font-medium">{COMPANY.name}</span>
        <span className="ml-2 font-mono text-[13px] text-muted">GSTIN {COMPANY.gstin}</span>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted">Period</span>
        <select
          className="rounded-md border border-line bg-surface px-2 py-1"
          value={state.view}
          onChange={(e) => dispatch({ type: "set_view", period: e.target.value as PeriodId })}
          disabled={!state.filed}
          title={state.filed ? undefined : "December opens after November's GSTR-3B is filed"}
        >
          <option value="2026-11">{PERIODS["2026-11"].label}{state.filed ? " (filed, read-only)" : ""}</option>
          {state.filed && <option value="2026-12">{PERIODS["2026-12"].label}</option>}
        </select>
      </label>
      <div className="ml-auto flex items-center gap-3">
        <p className="text-sm" aria-live="polite">
          <span className="text-muted">Simulated date </span>
          <span className="font-medium">
            {formatDay(state.clock.date)}, {state.clock.time}
          </span>
        </p>
        <Button
          variant="primary"
          onClick={() => dispatch({ type: "advance" })}
          disabled={atEnd || !!investigating}
          title={atEnd ? "End of simulated window" : investigating ? "Wait for the investigation to finish" : undefined}
        >
          {atEnd ? "End of simulated window" : "Advance one working day"}
        </Button>
        {confirmReset ? (
          <span className="flex items-center gap-1.5 text-sm">
            Restore the seed data?
            <Button variant="danger" onClick={() => (dispatch({ type: "reset" }), setConfirmReset(false))}>
              Reset
            </Button>
            <Button onClick={() => setConfirmReset(false)}>Cancel</Button>
          </span>
        ) : (
          <Button onClick={() => setConfirmReset(true)} disabled={!!investigating}>
            Reset demo
          </Button>
        )}
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <RecordDrawerProvider>
      <div className="flex min-h-screen flex-col">
        <p role="note" className="border-b border-amber/20 bg-amber-soft px-5 py-1.5 text-sm text-amber">
          {BANNER}
        </p>
        <div className="flex flex-1">
          <aside className="w-56 shrink-0 border-r border-line bg-surface">
            <p className="px-5 pb-1 pt-4 text-sm font-semibold">GST mismatch workspace</p>
            <p className="px-5 pb-2 text-xs text-muted">
              {CONFIG.user.name}, {CONFIG.user.role}
            </p>
            <Nav />
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main className="min-w-0 flex-1 p-5">{children}</main>
          </div>
        </div>
      </div>
    </RecordDrawerProvider>
  );
}
