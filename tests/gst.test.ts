import { describe, expect, it } from "vitest";
import { PERIODS } from "@/lib/config";
import { caseRecords } from "@/lib/core/data";
import { addWorkingDays, formatDate, workingDaysBetween, workingDaysLeft } from "@/lib/core/dates";
import { formatINR, formatSignedINR } from "@/lib/core/format";
import { gstr2bAvailability, imsAvailability, itcCounted, taxDifference, variance } from "@/lib/core/gst";
import { isValidGstin } from "@/lib/core/gstin";
import { COMPANY, OTHER_GSTINS, VENDORS } from "@/lib/seed/master";
import { CASE_SEEDS } from "@/lib/seed/cases";
import { IMS } from "@/lib/seed/records";
import type { BooksRecord, ImsRecord } from "@/lib/types";

const NOV = PERIODS["2026-11"];
const seed = (ref: string) => CASE_SEEDS.find((c) => c.ref === `GST-NOV26-${ref}`)!;

const books = (taxable: number, igst: number): BooksRecord => ({
  record_type: "books_record", record_id: "PR-T", supplier_name: "T", supplier_gstin: VENDORS[0].gstin, invoice_number: "T/1",
  invoice_date: "2026-11-01", taxable_value: taxable, tax_rate: 18, igst, cgst: 0, sgst: 0, po_number: null, booked_by: "X", booked_on: "2026-11-02",
});
const ims = (igst: number, reportedOn: string): ImsRecord => ({
  record_type: "ims_record", record_id: "IMS-T", supplier_name: "T", supplier_gstin: VENDORS[0].gstin, invoice_number: "T/1",
  invoice_date: "2026-11-01", taxable_value: igst / 0.18, tax_rate: 18, igst, cgst: 0, sgst: 0, reported_on: reportedOn,
});

describe("GSTINs and formatting", () => {
  it("seeds correctly formatted GSTINs with valid check digits", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true); // published example
    expect(isValidGstin("27AAPFU0939F1ZW")).toBe(false);
    for (const g of [COMPANY.gstin, ...VENDORS.map((v) => v.gstin), ...Object.values(OTHER_GSTINS)]) expect(isValidGstin(g)).toBe(true);
    expect(COMPANY.gstin.startsWith("06")).toBe(true);
  });
  it("formats INR in Indian grouping and dates as 14 Dec 2026", () => {
    expect(formatINR(1800000)).toBe("₹18,00,000");
    expect(formatINR(0.4)).toBe("₹0.40");
    expect(formatSignedINR(129600)).toBe("+₹1,29,600");
    expect(formatSignedINR(-4680)).toBe("-₹4,680");
    expect(formatDate("2026-12-14")).toBe("14 Dec 2026");
  });
  it("counts working days Monday to Friday", () => {
    expect(addWorkingDays("2026-12-11", 1)).toBe("2026-12-14");
    expect(workingDaysBetween("2026-12-11", "2026-12-15")).toBe(2);
    expect(workingDaysLeft("2026-12-16", "2026-12-20")).toBe(3);
    expect(workingDaysLeft("2026-12-15", "2026-12-20")).toBe(4);
  });
});

describe("variance categories", () => {
  it("uses the ₹10 tax tolerance", () => {
    expect(variance(books(100000, 18000), ims(18010, "2026-11-20"), NOV)).toBe("within_tolerance");
    expect(variance(books(100000, 18000), ims(18010.01, "2026-11-20"), NOV)).toBe("above_tolerance");
  });
  it("applies the GSTR-1 cut-off", () => {
    expect(variance(books(100000, 18000), ims(18000, "2026-12-11"), NOV)).toBe("within_tolerance");
    expect(variance(books(100000, 18000), ims(18000, "2026-12-12"), NOV)).toBe("missing_from_2b");
    expect(variance(books(100000, 18000), undefined, NOV)).toBe("missing_from_2b");
    expect(variance(undefined, ims(18000, "2026-11-20"), NOV)).toBe("missing_from_books");
  });
  it("tags the seeded cases as the brief describes", () => {
    const at = (ref: string) => {
      const r = caseRecords(seed(ref), "2026-12-11");
      return variance(r.books, r.ims, NOV);
    };
    for (const ref of ["002", "003", "004", "005", "006", "007", "008", "009"]) expect(at(ref)).toBe("within_tolerance");
    expect(["001", "019", "020", "023"].map(at)).toEqual(Array(4).fill("above_tolerance"));
    expect(["010", "011", "012", "013", "014", "018", "022"].map(at)).toEqual(Array(7).fill("missing_from_books"));
    expect(["015", "016", "017", "021"].map(at)).toEqual(Array(4).fill("missing_from_2b"));
    const diffs = ["002", "003", "004", "005", "006", "007", "008", "009"].map((r) => {
      const c = caseRecords(seed(r), "2026-12-11");
      return taxDifference(c.books, c.ims);
    });
    expect(diffs).toEqual([0.4, 1.2, 2.75, 3.6, 4.9, 6.3, 8.15, 9.8]);
  });
});

describe("GST availability", () => {
  const inIms = ims(18000, "2026-11-20");
  it("keeps IMS availability separate", () => {
    expect(imsAvailability(undefined, NOV)).toEqual({ kind: "not_in_ims" });
    expect(imsAvailability(inIms, NOV).kind).toBe("by_cutoff");
    expect(imsAvailability(ims(1, "2026-12-15"), NOV).kind).toBe("after_cutoff");
  });
  it("is not generated before 14 Dec", () => {
    expect(gstr2bAvailability(inIms, NOV, "2026-12-11", "accept")).toBe("not_generated");
  });
  it("treats no action as deemed acceptance", () => {
    expect(gstr2bAvailability(inIms, NOV, "2026-12-14", "not_set")).toBe("available");
    expect(gstr2bAvailability(inIms, NOV, "2026-12-14", "accept")).toBe("available");
  });
  it("leaves kept-pending invoices out and puts rejected ones in the ITC-rejected section", () => {
    expect(gstr2bAvailability(inIms, NOV, "2026-12-14", "pending")).toBe("not_in_2b_pending");
    expect(gstr2bAvailability(inIms, NOV, "2026-12-14", "reject")).toBe("rejected_section");
  });
  it("sends invoices reported after the cut-off to the next period, and handles invoices not in IMS", () => {
    expect(gstr2bAvailability(ims(1, "2026-12-15"), NOV, "2026-12-15", "accept")).toBe("next_period");
    expect(gstr2bAvailability(undefined, NOV, "2026-12-14", "not_set")).toBe("not_available");
  });
  it("counts ITC to claim only when available in this period's GSTR-2B", () => {
    expect(itcCounted({ mode: "as_per_2b", reason: "ok" }, "available", 18000)).toBe(18000);
    expect(itcCounted({ mode: "custom", amount: 5000, reason: "ok" }, "available", 18000)).toBe(5000);
    expect(itcCounted({ mode: "as_per_2b", reason: "ok" }, "not_in_2b_pending", 18000)).toBe(0);
    expect(itcCounted({ mode: "as_per_2b", reason: "ok" }, "next_period", 18000)).toBe(0);
    expect(itcCounted(null, "available", 18000)).toBeNull();
  });
  it("picks up the late GSTR-1 upload on 15 Dec for the books-only case", () => {
    expect(caseRecords(seed("015"), "2026-12-14").ims).toBeUndefined();
    expect(caseRecords(seed("015"), "2026-12-15").ims?.record_id).toBe(IMS.find((r) => r.reported_on === "2026-12-15")!.record_id);
  });
});
