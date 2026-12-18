"use client";
// Workspace state: a reducer persisted to localStorage. Investigation is the only network call,
// and it runs only when the user clicks Investigate, Re-run or Retry.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import type { InvestigationResult, ReasonCode } from "@/lib/ai/types";
import { CONFIG } from "@/lib/config";
import { createInitialState, reduce, type Action, type WorkspaceState } from "@/lib/core/workflow";

const STATE_KEY = "gst-workspace-v1";
const CACHE_KEY = "gst-investigations-v1";
// Results caused by availability, not by the records, are never reused.
const TRANSIENT: ReasonCode[] = ["ai_unavailable", "timeout", "rate_limited"];

type Hydrated = { ready: false } | { ready: true; state: WorkspaceState };

function hydrateReducer(h: Hydrated, a: Action | { type: "__hydrate"; state: WorkspaceState }): Hydrated {
  if (a.type === "__hydrate") return { ready: true, state: a.state };
  return h.ready ? { ready: true, state: reduce(h.state, a) } : h;
}

function loadState(): WorkspaceState {
  try {
    const s = JSON.parse(localStorage.getItem(STATE_KEY) ?? "null");
    if (s?.v === 1) return s;
  } catch {}
  return createInitialState();
}

const readCache = (): Record<string, InvestigationResult> => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}");
  } catch {
    return {};
  }
};

function fallback(reasonCode: ReasonCode, asOf: string): InvestigationResult {
  return { status: "manual_review", reasonCode, supportCheck: null, evidence: [], droppedReferences: [], steps: [], model: "", durationMs: 0, asOf };
}

export async function requestInvestigation(caseId: string, asOf: string): Promise<InvestigationResult> {
  try {
    const res = await fetch("/api/investigate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ caseId, asOf }) });
    if (res.status === 429) return fallback("rate_limited", asOf);
    const body = await res.json().catch(() => null);
    if (body && typeof body === "object" && "status" in body && "steps" in body) return body as InvestigationResult;
    return fallback(res.status === 503 ? "ai_unavailable" : "invalid_output", asOf);
  } catch {
    return fallback("ai_unavailable", asOf);
  }
}

interface Store {
  state: WorkspaceState;
  dispatch: (a: Action) => void;
  investigating: string | null;
  investigate: (ref: string, opts?: { rerun?: boolean }) => Promise<void>;
  hasStoredResult: (ref: string) => boolean;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [h, dispatchRaw] = useReducer(hydrateReducer, { ready: false });
  const [investigating, setInvestigating] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => dispatchRaw({ type: "__hydrate", state: loadState() }), []);
  useEffect(() => {
    if (h.ready) localStorage.setItem(STATE_KEY, JSON.stringify(h.state));
  }, [h]);

  const dispatch = useCallback((a: Action) => dispatchRaw(a), []);
  const today = h.ready ? h.state.clock.date : CONFIG.start.date;

  const investigate = useCallback(
    async (ref: string, opts: { rerun?: boolean } = {}) => {
      if (busy.current) return; // one investigation at a time
      const key = `${ref}|${today}`;
      const cached = readCache()[key];
      if (cached && !opts.rerun) {
        dispatch({ type: "investigation_done", ref, result: cached, cached: true });
        return;
      }
      busy.current = true;
      setInvestigating(ref);
      try {
        const result = await requestInvestigation(ref, today);
        if (!result.reasonCode || !TRANSIENT.includes(result.reasonCode)) {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ ...readCache(), [key]: result }));
        }
        dispatch({ type: "investigation_done", ref, result, cached: false });
      } finally {
        busy.current = false;
        setInvestigating(null);
      }
    },
    [today, dispatch],
  );

  const hasStoredResult = useCallback((ref: string) => !!readCache()[`${ref}|${today}`], [today]);

  const state = h.ready ? h.state : null;
  const value = useMemo(
    () => (state ? { state, dispatch, investigating, investigate, hasStoredResult } : null),
    [state, dispatch, investigating, investigate, hasStoredResult],
  );

  if (!state) {
    return (
      <div className="p-6 text-sm text-muted" role="status">
        Loading workspace…
      </div>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}
