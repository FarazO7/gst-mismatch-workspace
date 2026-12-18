import { z } from "zod";
import { investigate } from "@/lib/ai/loop";
import { failed } from "@/lib/ai/validate";
import { CONFIG } from "@/lib/config";
import { isWorkingDay } from "@/lib/core/dates";
import { investigableSeed } from "@/lib/core/rules";
import { modelName, openAiCreateResponse } from "@/lib/server/openai";
import { checkRateLimit } from "@/lib/server/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.strictObject({ caseId: z.string(), asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers });

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let sameOrigin = false;
  try {
    sameOrigin = !!origin && !!host && new URL(origin).host === host;
  } catch {}
  if (!sameOrigin) return json({ error: "Cross-origin requests are not allowed." }, 403);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = checkRateLimit(ip);
  if (!limit.ok) return json({ error: "Too many investigations. Try again later." }, 429, { "Retry-After": String(limit.retryAfterSeconds) });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "Body must be JSON: { caseId, asOf }." }, 400);
  }
  const body = Body.safeParse(raw);
  if (!body.success) return json({ error: "Body must be exactly { caseId, asOf }." }, 400);
  const { caseId, asOf } = body.data;
  if (asOf < CONFIG.start.date || asOf > CONFIG.windowEnd || !isWorkingDay(asOf)) return json({ error: "asOf must be a working day in the simulated window." }, 400);
  const seed = investigableSeed(caseId);
  if (!seed) return json({ error: "caseId must be a seeded case that no rule explains." }, 400);

  const createResponse = openAiCreateResponse();
  const model = modelName();
  if (!createResponse) {
    const steps: never[] = [];
    return json(failed({ ref: caseId, seed, asOf, returned: new Set(), opened: [], steps, model, durationMs: 0 }, "ai_unavailable"), 503);
  }
  return json(await investigate({ createResponse, model, ref: caseId, seed, asOf }));
}
