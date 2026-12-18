// The investigation loop: up to 6 read-only tool calls, then one call that forces submit_findings.
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";
import type { Response, ResponseInputItem } from "openai/resources/responses/responses";
import { CONFIG } from "@/lib/config";
import type { CaseSeed } from "@/lib/seed/cases";
import type { RecordRef } from "@/lib/types";
import { firstMessage, SYSTEM_PROMPT } from "./prompt";
import { FindingsSchema, TOOL_DEFINITIONS, type Findings } from "./schema";
import { runTool } from "./tools";
import type { InvestigationResult, ReasonCode, Step } from "./types";
import { evaluate, failed, keyOf, type Trace } from "./validate";

/** The one model call the loop needs. The route passes the OpenAI client; tests pass a fake. */
export type CreateResponse = (body: Record<string, unknown>, opts: { signal: AbortSignal }) => Promise<Pick<Response, "status" | "output">>;

function classify(err: unknown, signal: AbortSignal): ReasonCode {
  if (signal.aborted) return "timeout";
  const e = err as { status?: number; name?: string } | null;
  if (e?.status === 429) return "rate_limited";
  if (e?.name === "APIConnectionTimeoutError") return "timeout";
  return "ai_unavailable";
}

export async function investigate(opts: {
  createResponse: CreateResponse;
  model: string;
  ref: string;
  seed: Pick<CaseSeed, "booksId" | "imsId">;
  asOf: string;
  now?: () => number;
}): Promise<InvestigationResult> {
  const now = opts.now ?? Date.now;
  const started = now();
  const steps: Step[] = [];
  const returned = new Set<string>();
  const opened: RecordRef[] = [];
  const trace = (): Trace => ({ ref: opts.ref, seed: opts.seed, asOf: opts.asOf, returned, opened, steps, model: opts.model, durationMs: now() - started });

  const input: ResponseInputItem[] = [{ role: "user", content: firstMessage(opts.ref, opts.seed, opts.asOf) }];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.ai.timeoutMs);
  let findings: Findings | null = null;
  let error: ReasonCode | null = null;

  try {
    while (!findings && !error) {
      const final = steps.length >= CONFIG.ai.maxToolCalls;
      const res = await opts.createResponse(
        {
          model: opts.model,
          instructions: SYSTEM_PROMPT,
          input,
          tools: TOOL_DEFINITIONS,
          tool_choice: final ? { type: "function", name: "submit_findings" } : "auto",
          parallel_tool_calls: false,
          reasoning: { effort: CONFIG.ai.reasoningEffort },
          max_output_tokens: CONFIG.ai.maxOutputTokens,
          store: false,
          include: ["reasoning.encrypted_content"],
        },
        { signal: controller.signal },
      );
      // Incomplete (token cap), refused, or answered without a tool call: no usable findings.
      const call = res.status === "completed" ? res.output.find((i) => i.type === "function_call") : undefined;
      if (!call || call.type !== "function_call") {
        error = "invalid_output";
        break;
      }
      let args: unknown = null;
      try {
        args = JSON.parse(call.arguments);
      } catch {
        // Bad JSON: findings fail validation below; a bad tool call gets an error result.
      }
      if (call.name === "submit_findings") {
        const parsed = FindingsSchema.safeParse(args);
        if (parsed.success) findings = parsed.data;
        else error = "invalid_output";
        break;
      }
      if (final) {
        error = "invalid_output";
        break;
      }
      const run = runTool(call.name, args, opts.asOf);
      const { reason = "", ...shown } = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
      steps.push({ n: steps.length + 1, tool: call.name, args: shown, reason: String(reason), records: run.returned.map((r) => ({ record_type: r.record_type, record_id: r.record_id })), summary: run.summary });
      run.returned.forEach((r) => returned.add(keyOf(r)));
      opened.push(...run.opened);
      input.push(...toResponseInputItems(res.output), { type: "function_call_output", call_id: call.call_id, output: JSON.stringify(run.output) });
    }
  } catch (err) {
    error = classify(err, controller.signal);
  } finally {
    clearTimeout(timer);
  }
  return findings ? evaluate(findings, trace()) : failed(trace(), error ?? "invalid_output");
}
