import { describe, expect, it } from "vitest";
import type { InvestigationResult } from "@/lib/ai/types";
import {
  caseView,
  createInitialState,
  queueOf,
  reduce,
  type Action,
  type WorkspaceState,
} from "@/lib/core/workflow";

const R = (n: string) => `GST-NOV26-${n}`;
const run = (s: WorkspaceState, ...actions: Action[]) => actions.reduce(reduce, s);
const advanceTo = (s: WorkspaceState, date: string) => {
  while (s.clock.date < date) s = reduce(s, { type: "advance" });
  return s;
};
const approveFor = (s: WorkspaceState, ref: string) => {
  const a = s.approvals.find((x) => x.caseRef === ref)!;
  return reduce(s, { type: "approve", id: a.id, subject: a.subject, body: a.body });
};
const q = (s: WorkspaceState, n: string) => queueOf(s, s.cases[R(n)]);

const suggestion: InvestigationResult = {
  status: "suggested",
  cause: { category: "partial_acceptance_quality_rejection", summary: "400 rolls rejected at QC; books hold the 600 accepted." },
  supportCheck: { rule: "Rejected quantity × PO rate × tax rate", passed: true, compared: [] },
  evidence: [
    { record_type: "goods_receipt", record_id: "GRN-77812", fact: "400 rejected", stance: "supports", quote: null, verified: true, own: false },
    { record_type: "purchase_order", record_id: "PO-4500-2231", fact: "Rate 1800", stance: "supports", quote: null, verified: true, own: false },
  ],
  droppedReferences: [],
  owner: { name: "Rohan Mehta", team: "procurement", email: "rohan.mehta@example.com", identified_by: { record_type: "purchase_order", record_id: "PO-4500-2231", field: "buyer" } },
  draft: { to: { name: "Rohan Mehta", email: "rohan.mehta@example.com" }, subject: "GST-NOV26-001: 400 rolls rejected", body: "Hi Rohan, ..." },
  steps: [],
  model: "test-model",
  durationMs: 1200,
  asOf: "2026-12-11",
};

describe("initial state", () => {
  const s = createInitialState();
  it("starts on Fri 11 Dec 2026 at 09:30 with 23 cases", () => {
    expect(s.clock).toEqual({ date: "2026-12-11", time: "09:30" });
    expect(s.order).toHaveLength(23);
  });
  it("puts within-tolerance cases in Needs my decision with the prioritisation note", () => {
    expect(q(s, "002")).toBe("needs_decision");
    expect(s.cases[R("002")].history.some((h) => h.text.includes("does not determine ITC eligibility"))).toBe(true);
  });
  it("queues internal rule follow-ups for the digest and supplier ones for approval", () => {
    expect(s.digestQueue.map((d) => d.caseRef).sort()).toEqual([R("012"), R("013"), R("014")]);
    expect(s.digestQueue.every((d) => d.to.name === "Neha Kapoor")).toBe(true);
    expect(s.approvals.map((a) => a.caseRef).sort()).toEqual(["010", "011", "015", "016", "017", "018"].map(R));
    expect(q(s, "012")).toBe("awaiting_reply");
    expect(q(s, "010")).toBe("approvals");
  });
  it("leaves unexplained cases not investigated, with no investigation run", () => {
    for (const n of ["001", "019", "020", "021", "022", "023"]) {
      expect(s.cases[R(n)].cause).toEqual({ kind: "unexplained", state: "not_investigated" });
      expect(q(s, n)).toBe("needs_decision");
    }
  });
  it("records who acted and when on every history entry", () => {
    for (const ref of s.order) for (const h of s.cases[ref].history) expect(h.at.date && h.at.time && h.who && h.actor).toBeTruthy();
  });
});

describe("advance one working day", () => {
  it("sends one digest per internal owner at 10:00, then delivers replies the next working day", () => {
    const s = advanceTo(createInitialState(), "2026-12-14");
    const digest = s.mail.find((m) => m.kind === "digest")!;
    expect(digest.at).toEqual({ date: "2026-12-11", time: "10:00" });
    expect(digest.caseRefs.sort()).toEqual([R("012"), R("013"), R("014")]);
    expect(s.cases[R("012")].status).toBe("reply_received");
    expect(s.cases[R("013")].status).toBe("reply_received");
    expect(s.cases[R("014")].status).toBe("with_owner");
    expect(q(s, "012")).toBe("needs_decision");
  });
  it("generates GSTR-2B on 14 Dec with the IMS actions as they stood", () => {
    let s = createInitialState();
    s = run(s, { type: "set_ims", refs: [R("003")], action: "pending", reason: "Check rounding" });
    expect(caseView(s, s.cases[R("003")]).gstr2b).toBe("not_generated");
    s = advanceTo(s, "2026-12-14");
    expect(s.gstr2b.generated).toBe(true);
    expect(caseView(s, s.cases[R("003")]).gstr2b).toBe("not_in_2b_pending");
    expect(caseView(s, s.cases[R("002")]).gstr2b).toBe("available");
    expect(s.gstr2b.recomputeNeeded).toBe(false);
  });
  it("sends an automatic reminder to internal owners after two working days, and the reply follows it", () => {
    let s = advanceTo(createInitialState(), "2026-12-15");
    expect(s.digestQueue.find((d) => d.caseRef === R("014"))?.kind).toBe("reminder");
    s = advanceTo(s, "2026-12-16");
    expect(s.mail.some((m) => m.kind === "digest" && m.at.date === "2026-12-15" && m.caseRefs.includes(R("014")))).toBe(true);
    expect(s.cases[R("014")].status).toBe("reply_received");
  });
  it("queues supplier reminders for approval instead of sending them", () => {
    let s = approveFor(createInitialState(), R("017"));
    expect(s.mail.filter((m) => m.kind === "supplier_email")).toHaveLength(1);
    s = advanceTo(s, "2026-12-15");
    const reminder = s.approvals.find((a) => a.caseRef === R("017") && a.kind === "supplier_reminder");
    expect(reminder).toBeTruthy();
    expect(s.mail.filter((m) => m.kind === "supplier_email")).toHaveLength(1);
  });
  it("delivers replies only for messages that were sent", () => {
    let s = advanceTo(createInitialState(), "2026-12-15");
    expect(s.cases[R("010")].status).toBe("open");
    s = approveFor(s, R("010"));
    s = advanceTo(s, "2026-12-16");
    expect(s.cases[R("010")].status).toBe("reply_received");
    expect(s.mail.find((m) => m.kind === "reply" && m.caseRefs.includes(R("010")))!.subject).toContain(R("010"));
  });
  it("flags new GST data on the late filing and keeps the original cause", () => {
    const s = advanceTo(createInitialState(), "2026-12-15");
    const c = s.cases[R("015")];
    expect(c.newGstData).toBe(true);
    expect(c.cause.kind === "rule" && c.cause.ruleId).toBe("gstr1_not_filed");
    expect(caseView(s, c).gstr2b).toBe("next_period");
    expect(caseView(s, c).itcCounted).toBe(0);
  });
  it("flags open cases from three working days before the GSTR-3B due date", () => {
    let s = advanceTo(createInitialState(), "2026-12-15");
    expect(caseView(s, s.cases[R("002")]).dueSoon).toBe(false);
    s = advanceTo(s, "2026-12-16");
    expect(caseView(s, s.cases[R("002")]).dueSoon).toBe(true);
  });
  it("stops at Fri 18 Dec", () => {
    const s = advanceTo(createInitialState(), "2026-12-18");
    expect(reduce(s, { type: "advance" })).toBe(s);
  });
});

describe("AI suggestions", () => {
  it("keeps a verified suggestion in Needs my decision until confirmed, then moves the draft to Approvals", () => {
    let s = run(createInitialState(), { type: "investigation_done", ref: R("001"), result: suggestion, cached: false });
    expect(q(s, "001")).toBe("needs_decision");
    s = run(s, { type: "confirm_cause", ref: R("001") });
    expect(s.cases[R("001")].owner?.name).toBe("Rohan Mehta");
    expect(s.approvals.find((a) => a.caseRef === R("001"))?.kind).toBe("ai_draft");
    expect(q(s, "001")).toBe("approvals");
    // Approved internal draft joins the next digest; the seeded reply arrives a working day after it is sent.
    s = approveFor(s, R("001"));
    expect(s.digestQueue.some((d) => d.caseRef === R("001"))).toBe(true);
    s = advanceTo(s, "2026-12-14");
    expect(s.cases[R("001")].status).toBe("reply_received");
  });
  it("logs an override when the user changes the AI cause", () => {
    let s = run(createInitialState(), { type: "investigation_done", ref: R("001"), result: suggestion, cached: false });
    s = run(s, { type: "set_cause", ref: R("001"), category: "other", note: "Supplier disputes the QC result" });
    expect(s.cases[R("001")].history.at(-2)!.text).toMatch(/^Overrode the AI-suggested cause/);
    expect(s.approvals.some((a) => a.caseRef === R("001"))).toBe(true);
  });
  it("sends anything else to Manual review", () => {
    const s = run(createInitialState(), {
      type: "investigation_done",
      ref: R("022"),
      result: { ...suggestion, status: "manual_review", reasonCode: "weak_evidence", cause: undefined, owner: undefined, draft: undefined },
      cached: false,
    });
    expect(q(s, "022")).toBe("manual_review");
  });
  it("uses the mapped owner and an approval for a cause set by hand", () => {
    const s = run(createInitialState(), { type: "set_cause", ref: R("022"), category: "invoice_not_ours", note: "No PO or GRN" });
    expect(s.cases[R("022")].owner?.team).toBe("supplier");
    expect(s.approvals.find((a) => a.caseRef === R("022"))?.kind).toBe("standard_template");
  });
});

describe("AC3 invariants", () => {
  it("keeps the IMS action and resolution separate", () => {
    let s = run(createInitialState(), { type: "set_ims", refs: [R("002")], action: "accept", reason: "Rounding", itc: { mode: "as_per_2b", reason: "Rounding" } });
    expect(s.cases[R("002")].status).toBe("open");
    s = run(s, { type: "resolve", refs: [R("002")], note: "Rounding only" });
    expect(s.cases[R("002")]).toMatchObject({ status: "resolved", imsAction: "accept" });
  });
  it("requires a reason or note for every decision", () => {
    const s = createInitialState();
    expect(reduce(s, { type: "set_ims", refs: [R("002")], action: "accept", reason: " " })).toBe(s);
    expect(reduce(s, { type: "resolve", refs: [R("002")], note: "" })).toBe(s);
    expect(reduce(s, { type: "defer", ref: R("016"), reason: "" })).toBe(s);
  });
  it("offers no IMS action for invoices not in IMS", () => {
    const s = run(createInitialState(), { type: "set_ims", refs: [R("016")], action: "accept", reason: "x" });
    expect(s.cases[R("016")].imsAction).toBe("not_set");
  });
  it("never lets custom ITC exceed the GSTR-2B amount, and allows it only on a single case", () => {
    const s = createInitialState();
    const over = run(s, { type: "set_itc", ref: R("001"), itc: { mode: "custom", amount: 400000, reason: "x" } });
    expect(over.cases[R("001")].itc).toBeNull();
    const ok = run(s, { type: "set_itc", ref: R("001"), itc: { mode: "custom", amount: 194400, reason: "600 accepted rolls" } });
    expect(ok.cases[R("001")].itc?.amount).toBe(194400);
    const bulk = run(s, { type: "set_ims", refs: [R("002"), R("003")], action: "accept", reason: "x", itc: { mode: "custom", amount: 1, reason: "x" } });
    expect(bulk.cases[R("002")].imsAction).toBe("not_set");
  });
  it("applies bulk actions only to within-tolerance and rule-based cases", () => {
    const s = run(createInitialState(), { type: "set_ims", refs: [R("002"), R("010"), R("001")], action: "accept", reason: "Bulk" });
    expect([s.cases[R("002")].imsAction, s.cases[R("010")].imsAction, s.cases[R("001")].imsAction]).toEqual(["accept", "accept", "not_set"]);
  });
  it("marks GSTR-2B for recompute after an IMS change following generation", () => {
    let s = advanceTo(createInitialState(), "2026-12-14");
    s = run(s, { type: "set_ims", refs: [R("001")], action: "pending", reason: "Awaiting credit note" });
    expect(s.gstr2b.recomputeNeeded).toBe(true);
    expect(caseView(s, s.cases[R("001")]).gstr2b).toBe("available"); // GSTR-2B still reflects the old action
    s = run(s, { type: "recompute_2b" });
    expect(s.gstr2b.recomputeNeeded).toBe(false);
    expect(caseView(s, s.cases[R("001")]).gstr2b).toBe("not_in_2b_pending");
  });
  it("carries deferred cases into December with their history and locks November", () => {
    let s = run(createInitialState(), { type: "defer", ref: R("016"), reason: "Supplier files GSTR-1 late" });
    const before = s.cases[R("016")].history.length;
    s = run(s, { type: "file_period" });
    const c = s.cases[R("016")];
    expect(c).toMatchObject({ period: "2026-12", carriedFrom: "2026-11", status: "open" });
    expect(c.history.length).toBe(before + 1);
    expect(reduce(s, { type: "resolve", refs: [R("002")], note: "late" }).cases[R("002")].status).toBe("open");
  });
});
