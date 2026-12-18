import { describe, expect, it } from "vitest";
import { PERIODS } from "@/lib/config";
import { runRules } from "@/lib/core/rules";
import { CASE_SEEDS } from "@/lib/seed/cases";

const NOV = PERIODS["2026-11"];
const rule = (ref: string, asOf = "2026-12-11") => runRules(CASE_SEEDS.find((c) => c.ref === `GST-NOV26-${ref}`)!, asOf, NOV);

describe("known-cause rules", () => {
  it("1. GSTIN differs from vendor master: owner supplier", () => {
    for (const ref of ["010", "011"]) {
      expect(rule(ref)).toMatchObject({ ruleId: "gstin_differs", team: "supplier" });
    }
    expect(rule("010")!.evidence.map((e) => e.record_id)).toContain("PR-5110");
  });
  it("2. Goods received but invoice not booked: owner accounts payable", () => {
    expect(rule("012")).toMatchObject({ ruleId: "grn_not_booked", team: "accounts_payable", poNumber: "PO-4500-2275" });
    expect(rule("013")!.ruleId).toBe("grn_not_booked");
    expect(rule("014")!.evidence.map((e) => e.record_id)).toEqual(["IMS-7114", "PO-4500-2284", "GRN-77950"]);
  });
  it("3. Supplier hasn't filed GSTR-1: owner supplier", () => {
    for (const ref of ["015", "016", "017"]) expect(rule(ref)).toMatchObject({ ruleId: "gstr1_not_filed", team: "supplier" });
    // Godavari filed GSTR-1, so the later-period case is not explained by a rule.
    expect(rule("021")).toBeNull();
  });
  it("4. Same invoice uploaded twice: owner supplier", () => {
    expect(rule("018")).toMatchObject({ ruleId: "duplicate_upload", team: "supplier" });
    expect(rule("018")!.evidence).toHaveLength(2);
  });
  it("skips within-tolerance cases and leaves exactly six cases for the AI agent", () => {
    expect(rule("002")).toBeNull();
    const unexplained = CASE_SEEDS.filter((c) => {
      const r = runRules(c, "2026-12-11", NOV);
      return !r && !["002", "003", "004", "005", "006", "007", "008", "009"].some((n) => c.ref.endsWith(n));
    }).map((c) => c.ref.slice(-3));
    expect(unexplained).toEqual(["001", "019", "020", "021", "022", "023"]);
  });
});
