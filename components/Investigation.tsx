"use client";
// What the AI agent found, with the server's verification. Only verified evidence is clickable as support.
import type { InvestigationResult } from "@/lib/ai/types";
import { formatDate } from "@/lib/core/dates";
import { CAUSE_LABELS, REASON_TEXT } from "@/lib/core/labels";
import { TEAM_LABELS } from "@/lib/core/owners";
import { RecordLink } from "./RecordDrawer";
import { AiLabel, Badge } from "./ui";

const STANCE_TONE = { supports: "green", contradicts: "red", neutral: "neutral" } as const;

export function InvestigationDetails({ r, showCause = true }: { r: InvestigationResult; showCause?: boolean }) {
  const verified = r.evidence.filter((e) => e.verified);
  return (
    <div className="space-y-4 text-sm">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <AiLabel model={r.model} />
        <span>
          Data as of {formatDate(r.asOf)} · {r.steps.length} tool call{r.steps.length === 1 ? "" : "s"} · {(r.durationMs / 1000).toFixed(1)} s
        </span>
      </p>
      {showCause && r.cause && (
        <div>
          <p className="font-medium">{CAUSE_LABELS[r.cause.category]}</p>
          <p className="text-muted">{r.cause.summary}</p>
        </div>
      )}
      {r.status === "manual_review" && r.reasonCode && <p className="rounded-md bg-subtle px-3 py-2">{REASON_TEXT[r.reasonCode]}</p>}

      {r.supportCheck && (
        <div>
          <h3 className="mb-1 font-medium">
            Support check{" "}
            <Badge tone={r.supportCheck.passed ? "green" : "red"}>{r.supportCheck.passed ? "Passed" : "Failed"}</Badge>
          </h3>
          <p className="mb-1 text-xs text-muted">{r.supportCheck.rule}. Checked by the workspace against its own records.</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {r.supportCheck.compared.map((c) => (
              <div key={c.label} className="contents">
                <dt className="text-muted">{c.label}</dt>
                <dd className="num text-left">{c.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div>
        <h3 className="mb-1 font-medium">Verified evidence ({verified.length})</h3>
        {verified.length === 0 ? (
          <p className="text-muted">None.</p>
        ) : (
          <ul className="space-y-2">
            {verified.map((e, i) => (
              <li key={i} className="rounded-md border border-line px-3 py-2">
                <p className="flex flex-wrap items-center gap-2">
                  <RecordLink r={e} />
                  <Badge tone={STANCE_TONE[e.stance]}>{e.stance === "supports" ? "Supports" : e.stance === "contradicts" ? "Contradicts" : "Neutral"}</Badge>
                  {e.own && <span className="text-xs text-muted">Case record</span>}
                </p>
                <p className="mt-1">{e.fact}</p>
                {e.quote && <blockquote className="mt-1 border-l-2 border-line pl-2 text-muted">“{e.quote}”</blockquote>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {r.droppedReferences.length > 0 && (
        <div>
          <h3 className="mb-1 font-medium">Dropped references ({r.droppedReferences.length})</h3>
          <p className="mb-1 text-xs text-muted">The workspace could not verify these, so they were not used.</p>
          <ul className="space-y-1">
            {r.droppedReferences.map((d, i) => (
              <li key={i}>
                <span className="font-mono text-[13px]">{d.record_id}</span>: {d.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.owner && (
        <div>
          <h3 className="mb-1 font-medium">Suggested owner</h3>
          <p>
            {r.owner.name} ({TEAM_LABELS[r.owner.team]}, {r.owner.email}). Identified by <RecordLink r={r.owner.identified_by} />, field “{r.owner.identified_by.field}”.
          </p>
        </div>
      )}

      {r.draft && (
        <details>
          <summary className="cursor-pointer font-medium">Draft follow-up to {r.draft.to.name}</summary>
          <div className="mt-2 rounded-md border border-line px-3 py-2">
            <p className="font-medium">{r.draft.subject}</p>
            <pre className="mt-1 whitespace-pre-wrap font-sans">{r.draft.body}</pre>
          </div>
          <p className="mt-1 text-xs text-muted">Moves to Approvals when you confirm the cause. Nothing is sent before you approve it.</p>
        </details>
      )}

      {r.steps.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">Investigation trail ({r.steps.length} steps)</summary>
          <ol className="mt-2 space-y-2">
            {r.steps.map((s) => (
              <li key={s.n} className="rounded-md bg-subtle px-3 py-2">
                <p>
                  <span className="font-mono text-[13px]">
                    {s.n}. {s.tool}({Object.values(s.args).filter((v) => v !== null).join(", ")})
                  </span>
                </p>
                <p className="text-xs text-muted">Reason given: {s.reason || "None"}</p>
                <p className="mt-1">{s.summary}</p>
                {s.records.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-2">
                    {s.records.map((rec) => (
                      <RecordLink key={rec.record_id} r={rec} />
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
