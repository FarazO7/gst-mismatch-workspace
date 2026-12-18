// Known-cause rules. Within-tolerance cases skip root-cause work.
import { CAUSE_OWNER_TEAM, CONFIG, PERIODS, type PeriodConfig } from "@/lib/config";
import { CASE_SEEDS, type CaseSeed } from "@/lib/seed/cases";
import { BOOKS, POS } from "@/lib/seed/records";
import type { RecordRef, RuleId, Team } from "@/lib/types";
import { formatDate } from "./dates";
import { caseRecords, filingStatus, grnsAsOf, imsAsOf, vendorFor } from "./data";
import { panOf } from "./gstin";
import { variance } from "./gst";

export const RULE_NAMES: Record<RuleId, string> = {
  gstin_differs: "GSTIN differs from vendor master",
  grn_not_booked: "Goods received but invoice not booked",
  gstr1_not_filed: "Supplier hasn't filed GSTR-1",
  duplicate_upload: "Same invoice uploaded twice",
};

export interface RuleHit {
  ruleId: RuleId;
  ruleName: string;
  team: Team;
  detail: string;
  evidence: RecordRef[];
  poNumber?: string;
}

const ref = (r: RecordRef): RecordRef => ({ record_type: r.record_type, record_id: r.record_id });

function hit(ruleId: RuleId, detail: string, evidence: RecordRef[], poNumber?: string): RuleHit {
  return { ruleId, ruleName: RULE_NAMES[ruleId], team: CAUSE_OWNER_TEAM[ruleId], detail, evidence: evidence.map(ref), poNumber };
}

export function runRules(seed: Pick<CaseSeed, "booksId" | "imsId">, asOf: string, period: PeriodConfig): RuleHit | null {
  const { books, ims } = caseRecords(seed, asOf);
  const v = variance(books, ims, period);
  if (v === "within_tolerance") return null;

  // 4. Same invoice uploaded twice. Checked first: a duplicate also looks "missing from books".
  if (ims) {
    const uploads = imsAsOf(asOf).filter((r) => r.supplier_gstin === ims.supplier_gstin && r.invoice_number === ims.invoice_number);
    if (uploads.length >= 2) {
      const dates = uploads.map((u) => formatDate(u.reported_on)).join(" and ");
      return hit("duplicate_upload", `IMS holds invoice ${ims.invoice_number} twice for the same GSTIN, reported on ${dates}.`, uploads);
    }
  }

  if (v === "missing_from_books" && ims) {
    // 1. Books hold the same invoice for the same PAN under a different GSTIN.
    const other = BOOKS.find(
      (b) => b.invoice_number === ims.invoice_number && panOf(b.supplier_gstin) === panOf(ims.supplier_gstin) && b.supplier_gstin !== ims.supplier_gstin,
    );
    if (other) {
      const vendor = vendorFor(ims.supplier_gstin);
      return hit(
        "gstin_differs",
        `Books hold ${ims.invoice_number} under ${other.supplier_gstin} (vendor master), but the supplier reported it under ${ims.supplier_gstin}.`,
        vendor ? [ims, other, vendor] : [ims, other],
      );
    }
    // 2. A goods receipt exists against a PO of matching value.
    for (const po of POS.filter((p) => p.supplier_gstin === ims.supplier_gstin)) {
      if ((Math.abs(po.value - ims.taxable_value) * po.tax_rate) / 100 > CONFIG.toleranceTax) continue;
      const grn = grnsAsOf(asOf).find((g) => g.po_number === po.record_id);
      if (grn) {
        return hit(
          "grn_not_booked",
          `${grn.record_id} received ${grn.received_qty} ${po.unit} on ${formatDate(grn.received_on)} against ${po.record_id}, whose value matches the invoice, but the invoice is not in the books.`,
          [ims, po, grn],
          po.record_id,
        );
      }
    }
  }

  // 3. Supplier hasn't filed GSTR-1 for the period.
  if (v === "missing_from_2b" && books) {
    const fs = filingStatus(books.supplier_gstin, period.id, asOf);
    if (fs?.status === "Not filed") {
      return hit("gstr1_not_filed", `The supplier's GSTR-1 for ${period.label} shows "Not filed" on ${formatDate(asOf)}.`, [books, fs]);
    }
  }
  return null;
}

/** A seeded case the AI may investigate: outside tolerance and unexplained by rules as of case creation. */
export function investigableSeed(caseId: string): CaseSeed | null {
  const seed = CASE_SEEDS.find((c) => c.ref === caseId);
  if (!seed) return null;
  const period = PERIODS[CONFIG.taxPeriod];
  const { books, ims } = caseRecords(seed, CONFIG.start.date);
  if (variance(books, ims, period) === "within_tolerance" || runRules(seed, CONFIG.start.date, period)) return null;
  return seed;
}
