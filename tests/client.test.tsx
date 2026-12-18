// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoreProvider, useStore } from "@/lib/state/store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let store: ReturnType<typeof useStore>;
function Probe() {
  const s = useStore();
  useEffect(() => {
    store = s;
  });
  return null;
}

const fetchSpy = vi.fn();
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  localStorage.clear();
  fetchSpy.mockReset();
  fetchSpy.mockResolvedValue(new Response(JSON.stringify({ status: "manual_review", reasonCode: "weak_evidence", supportCheck: null, evidence: [], droppedReferences: [], steps: [], model: "m", durationMs: 1, asOf: "2026-12-11" })));
  vi.stubGlobal("fetch", fetchSpy);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<StoreProvider><Probe /></StoreProvider>));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe("client", () => {
  it("sends no investigation request on load, advance or reset", async () => {
    await act(async () => store.dispatch({ type: "advance" }));
    await act(async () => store.dispatch({ type: "advance" }));
    await act(async () => store.dispatch({ type: "reset" }));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(store.state.cases["GST-NOV26-001"].cause).toEqual({ kind: "unexplained", state: "not_investigated" });
  });
  it("sends only { caseId, asOf } when the user investigates, and reuses the stored result", async () => {
    await act(async () => store.investigate("GST-NOV26-001"));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("/api/investigate");
    expect(JSON.parse(init.body)).toEqual({ caseId: "GST-NOV26-001", asOf: "2026-12-11" });
    await act(async () => store.dispatch({ type: "reset" }));
    expect(store.state.cases["GST-NOV26-001"].cause).toEqual({ kind: "unexplained", state: "not_investigated" });
    await act(async () => store.investigate("GST-NOV26-001"));
    expect(fetchSpy).toHaveBeenCalledTimes(1); // stored result for this case and date
    await act(async () => store.investigate("GST-NOV26-001", { rerun: true }));
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
  it("persists state to localStorage", async () => {
    await act(async () => store.dispatch({ type: "advance" }));
    expect(JSON.parse(localStorage.getItem("gst-workspace-v1")!).clock.date).toBe("2026-12-14");
  });
});

describe("client bundle boundaries", () => {
  const root = process.cwd();
  const files = (dir: string): string[] =>
    readdirSync(join(root, dir)).flatMap((f) => {
      const p = join(dir, f);
      return statSync(join(root, p)).isDirectory() ? (p === join("app", "api") ? [] : files(p)) : [p];
    });
  const client = [...files("components"), ...files("lib/state"), ...files("app")].filter((f) => /\.tsx?$/.test(f));
  it("never imports the SDK, reads the key, or calls the network outside the store", () => {
    for (const f of client) {
      const src = readFileSync(join(root, f), "utf8");
      expect(src, f).not.toMatch(/from "openai|OPENAI_API_KEY|lib\/server|lib\/ai\/(loop|validate|tools|prompt)/);
      if (!f.endsWith("store.tsx")) expect(src, f).not.toMatch(/\bfetch\(/);
    }
  });
});
