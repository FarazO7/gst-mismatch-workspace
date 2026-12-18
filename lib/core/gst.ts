// GST variance categories and the two separate availability states.
import { CONFIG, type PeriodConfig } from "@/lib/config";
import type { BooksRecord, ImsRecord } from "@/lib/types";
import { round2 } from "./format";

export type Variance = "within_tolerance" | "above_tolerance" | "missing_from_books" | "missing_from_2b";
export type ImsAction = "not_set" | "accept" | "reject" | "pending";

type Taxed = Pick<BooksRecord, "igst" | "cgst" | "sgst">;
export const totalTax = (r: Taxed) => round2(r.igst + r.cgst + r.sgst);

/** Supplier-reported tax minus books tax. A missing side counts as zero. */
export function taxDifference(books?: BooksRecord, ims?: ImsRecord): number {
  return round2((ims ? totalTax(ims) : 0) - (books ? totalTax(books) : 0));
}

export function variance(books: BooksRecord | undefined, ims: ImsRecord | undefined, period: PeriodConfig): Variance {
  if (books && ims && ims.reported_on <= period.gstr1Cutoff) {
    return Math.abs(taxDifference(books, ims)) <= CONFIG.toleranceTax ? "within_tolerance" : "above_tolerance";
  }
  if (!books) return "missing_from_books";
  return "missing_from_2b"; // in books, not reported in IMS by the cut-off
}

export type ImsAvailability = { kind: "not_in_ims" } | { kind: "by_cutoff" | "after_cutoff"; reportedOn: string };

export function imsAvailability(ims: ImsRecord | undefined, period: PeriodConfig): ImsAvailability {
  if (!ims) return { kind: "not_in_ims" };
  return { kind: ims.reported_on <= period.gstr1Cutoff ? "by_cutoff" : "after_cutoff", reportedOn: ims.reported_on };
}

export type Gstr2bAvailability =
  | "not_generated"
  | "available"
  | "not_in_2b_pending"
  | "rejected_section"
  | "next_period"
  | "not_available";

/**
 * GSTR-2B availability for this period. `actionAtGeneration` is the IMS action as it stood
 * when GSTR-2B was generated (or last recomputed), not the current one.
 */
export function gstr2bAvailability(
  ims: ImsRecord | undefined,
  period: PeriodConfig,
  today: string,
  actionAtGeneration: ImsAction,
): Gstr2bAvailability {
  if (today < period.gstr2bGeneration) return "not_generated";
  if (!ims) return "not_available";
  if (ims.reported_on > period.gstr1Cutoff) return "next_period";
  if (actionAtGeneration === "pending") return "not_in_2b_pending";
  if (actionAtGeneration === "reject") return "rejected_section";
  return "available"; // accepted, or no action (deemed accepted)
}

export interface ItcDecision {
  mode: "as_per_2b" | "nil" | "custom";
  amount?: number;
  reason: string;
}

/** ITC to claim counts only when the invoice is available in this period's GSTR-2B. */
export function itcCounted(itc: ItcDecision | null, availability: Gstr2bAvailability, gstr2bAmount: number): number | null {
  if (availability !== "available") return 0;
  if (!itc) return null;
  if (itc.mode === "as_per_2b") return gstr2bAmount;
  if (itc.mode === "nil") return 0;
  return Math.min(itc.amount ?? 0, gstr2bAmount);
}
