"use client";
// Short labels and badges for a case, shared by the worklist and case detail.
import { PERIODS } from "@/lib/config";
import { formatDate } from "@/lib/core/dates";
import { CAUSE_LABELS, STATUS_LABELS } from "@/lib/core/labels";
import type { CaseState, CaseView } from "@/lib/core/workflow";
import { Badge } from "./ui";

export function causeText(c: CaseState): { text: string; source: string } {
  const k = c.cause;
  switch (k.kind) {
    case "not_needed":
      return { text: "Not needed", source: "Within tolerance" };
    case "rule":
      return { text: k.ruleName, source: "Rule" };
    case "ai":
      return { text: CAUSE_LABELS[k.category], source: "AI, confirmed by user" };
    case "user":
      return { text: CAUSE_LABELS[k.category], source: k.replaced ? "Changed by user" : "Set by user" };
    case "unexplained":
      if (k.state === "suggested" && k.result?.cause) return { text: CAUSE_LABELS[k.result.cause.category], source: "AI suggestion, awaiting confirmation" };
      if (k.state === "manual_review") return { text: "No cause found", source: "Manual review" };
      return { text: "Not investigated", source: "No rule matched" };
  }
}

export function StatusBadge({ c }: { c: CaseState }) {
  const tone = c.status === "resolved" ? "green" : "neutral";
  return <Badge tone={tone}>{STATUS_LABELS[c.status]}</Badge>;
}

export function Flags({ c, v }: { c: CaseState; v: CaseView }) {
  return (
    <span className="flex flex-wrap gap-1">
      {v.dueSoon && (
        <Badge tone="amber" title={`GSTR-3B due ${formatDate(PERIODS[c.period].gstr3bDue)}`}>
          Due soon
        </Badge>
      )}
      {v.overdueReply && <Badge tone="red" title={v.replyDueOn ? `Reply was due by ${formatDate(v.replyDueOn)}` : undefined}>Reply overdue</Badge>}
      {c.newGstData && <Badge tone="blue">New GST data</Badge>}
      {c.carriedFrom && <Badge>Carried from {PERIODS[c.carriedFrom].label}</Badge>}
    </span>
  );
}
