// Shapes shared by the investigate route and the client. No SDK imports here.
import type { CauseCategory, RecordRef, RecordType, Team } from "@/lib/types";

export type ReasonCode =
  | "weak_evidence"
  | "unsupported_cause"
  | "conflicting_evidence"
  | "unverified_reference"
  | "unverified_owner"
  | "invalid_output"
  | "ai_unavailable"
  | "timeout"
  | "rate_limited";

export type Stance = "supports" | "contradicts" | "neutral";

export interface EvidenceItem {
  record_type: RecordType;
  record_id: string;
  fact: string;
  stance: Stance;
  quote: string | null;
  verified: boolean;
  own: boolean; // the case's own IMS or books record
}

export interface DroppedReference extends RecordRef {
  reason: string;
}

export interface SupportCheck {
  rule: string;
  passed: boolean;
  compared: { label: string; value: string }[];
}

export interface Step {
  n: number;
  tool: string;
  args: Record<string, unknown>;
  reason: string;
  records: RecordRef[];
  summary: string;
}

export interface SuggestedOwner {
  name: string;
  team: Team;
  email: string;
  identified_by: RecordRef & { field: string };
}

export interface InvestigationResult {
  status: "suggested" | "manual_review";
  reasonCode?: ReasonCode;
  cause?: { category: CauseCategory; summary: string };
  supportCheck: SupportCheck | null;
  evidence: EvidenceItem[];
  droppedReferences: DroppedReference[];
  owner?: SuggestedOwner;
  draft?: { to: { name: string; email: string }; subject: string; body: string };
  steps: Step[];
  model: string;
  durationMs: number;
  asOf: string;
}
