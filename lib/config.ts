// Fixed settings for the prototype. There is no settings screen.
import type { CauseCategory, RuleId, Team } from "@/lib/types";

export type PeriodId = "2026-11" | "2026-12";

export interface PeriodConfig {
  id: PeriodId;
  label: string; // "Nov 2026"
  refCode: string; // "NOV26"
  gstr1Cutoff: string; // anything reported later flows to the next period's GSTR-2B
  gstr2bGeneration: string;
  gstr3bDue: string;
}

export const PERIODS: Record<PeriodId, PeriodConfig> = {
  "2026-11": {
    id: "2026-11",
    label: "Nov 2026",
    refCode: "NOV26",
    gstr1Cutoff: "2026-12-11",
    gstr2bGeneration: "2026-12-14",
    gstr3bDue: "2026-12-20",
  },
  "2026-12": {
    id: "2026-12",
    label: "Dec 2026",
    refCode: "DEC26",
    gstr1Cutoff: "2027-01-11",
    gstr2bGeneration: "2027-01-14",
    gstr3bDue: "2027-01-20",
  },
};

export const CONFIG = {
  taxPeriod: "2026-11" as PeriodId,
  toleranceTax: 10, // rupees of tax
  replyWindowWorkingDays: 2,
  dueSoonWorkingDays: 3,
  digestTime: "10:00",
  start: { date: "2026-12-11", time: "09:30" },
  windowEnd: "2026-12-18",
  user: { name: "Aditya Bansal", email: "aditya.bansal@example.com", role: "GST Executive" },
  ai: {
    defaultModel: "gpt-6.2-sol",
    maxToolCalls: 6,
    timeoutMs: 45_000,
    reasoningEffort: "medium" as const,
    maxOutputTokens: 8_000,
  },
  rateLimit: {
    perIp: 10,
    perIpWindowMs: 10 * 60_000,
    perInstance: 100,
    perInstanceWindowMs: 60 * 60_000,
  },
};

// Cause to owner team. Contacts come from the vendor master and the owners directory.
export const CAUSE_OWNER_TEAM: Record<RuleId | CauseCategory, Team> = {
  gstin_differs: "supplier",
  grn_not_booked: "accounts_payable",
  gstr1_not_filed: "supplier",
  duplicate_upload: "supplier",
  partial_acceptance_quality_rejection: "procurement",
  partial_delivery_replacement_pending: "procurement",
  rate_revised_after_po: "accounts_payable",
  supplier_reporting_later_period: "supplier",
  invoice_not_ours: "supplier",
  other: "accounts_payable",
};
