// Plain-language labels for the UI (British English, no em dashes).
import type { ReasonCode } from "@/lib/ai/types";
import type { CauseCategory } from "@/lib/types";
import type { Gstr2bAvailability, ImsAction, Variance } from "./gst";

export const VARIANCE_LABELS: Record<Variance, string> = {
  within_tolerance: "Within tolerance",
  above_tolerance: "Above tolerance",
  missing_from_books: "Missing from books",
  missing_from_2b: "Missing from GSTR-2B",
};

export const GSTR2B_LABELS: Record<Gstr2bAvailability, string> = {
  not_generated: "GSTR-2B not generated",
  available: "Available in GSTR-2B",
  not_in_2b_pending: "Not in GSTR-2B: kept pending",
  rejected_section: "ITC-rejected section",
  next_period: "Not in this period's GSTR-2B",
  not_available: "Not available",
};

export const IMS_ACTION_LABELS: Record<ImsAction, string> = {
  not_set: "Not yet set",
  accept: "Accept",
  reject: "Reject",
  pending: "Keep pending",
};

export const STATUS_LABELS = {
  open: "Open",
  with_owner: "With owner",
  reply_received: "Reply received",
  resolved: "Resolved",
  deferred: "Deferred",
} as const;

export const CAUSE_LABELS: Record<CauseCategory, string> = {
  partial_acceptance_quality_rejection: "Part of the goods rejected at quality check",
  partial_delivery_replacement_pending: "Partial delivery, replacement pending",
  rate_revised_after_po: "Rate revised after the PO",
  supplier_reporting_later_period: "Supplier reporting in a later period",
  invoice_not_ours: "Not our invoice",
  other: "Other",
};

export const REASON_TEXT: Record<ReasonCode, string> = {
  weak_evidence: "The records found do not support a cause strongly enough.",
  unsupported_cause: "The records do not prove the suggested cause.",
  conflicting_evidence: "The records point to different causes.",
  unverified_reference: "Some cited records could not be verified, and what remained was not enough.",
  unverified_owner: "The suggested owner could not be confirmed from the records, or is not on the team that owns this cause.",
  invalid_output: "The AI agent's answer was incomplete or not in the expected format.",
  ai_unavailable: "AI investigation unavailable.",
  timeout: "The investigation ran past its 45-second limit.",
  rate_limited: "Too many investigations in a short time. Try again in a few minutes.",
};

export const QUEUE_LABELS = {
  needs_decision: "Needs my decision",
  approvals: "Approvals",
  awaiting_reply: "Awaiting reply",
  manual_review: "Manual review",
  deferred: "Deferred",
  resolved: "Resolved",
} as const;
