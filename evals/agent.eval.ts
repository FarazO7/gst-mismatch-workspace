// Runs the six unexplained cases against the live model. Costs money: run it only on purpose.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { investigate } from "@/lib/ai/loop";
import { investigableSeed } from "@/lib/core/rules";
import { modelName, openAiCreateResponse } from "@/lib/server/openai";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const createResponse = openAiCreateResponse();

const EXPECTED: [string, string | null, string | null][] = [
  ["GST-NOV26-001", "partial_acceptance_quality_rejection", "Rohan Mehta"],
  ["GST-NOV26-019", "partial_delivery_replacement_pending", "Shalini Iyer"],
  ["GST-NOV26-020", "rate_revised_after_po", "Neha Kapoor"],
  ["GST-NOV26-021", "supplier_reporting_later_period", "Lakshmi Reddy"],
  ["GST-NOV26-022", null, null], // manual review: not our invoice
  ["GST-NOV26-023", null, null], // manual review: conflicting evidence
];

describe.skipIf(!createResponse)(`live agent (${modelName()})`, () => {
  it.each(EXPECTED)("%s", async (ref, category, owner) => {
    const r = await investigate({ createResponse: createResponse!, model: modelName(), ref, seed: investigableSeed(ref)!, asOf: "2026-12-11" });
    console.log(
      `${ref}: ${r.status}${r.reasonCode ? ` (${r.reasonCode})` : ""} ${r.cause?.category ?? ""} owner=${r.owner?.name ?? "-"} steps=${r.steps.length} ${(r.durationMs / 1000).toFixed(1)}s dropped=${r.droppedReferences.length}`,
    );
    // Enough detail to diagnose a miss without paying for a second run.
    console.log(JSON.stringify({ support: r.supportCheck, evidence: r.evidence.map((e) => `${e.record_id}:${e.stance}`), dropped: r.droppedReferences, trail: r.steps.map((s) => s.tool) }));
    if (category) expect(r).toMatchObject({ status: "suggested", cause: { category }, owner: { name: owner } });
    else expect(r.status).toBe("manual_review");
  });
});

it.skipIf(!!createResponse)("needs OPENAI_API_KEY in .env.local or the environment", () => {});
