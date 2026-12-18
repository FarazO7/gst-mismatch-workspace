import "server-only";
import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import type { CreateResponse } from "@/lib/ai/loop";
import { CONFIG } from "@/lib/config";

export const modelName = () => process.env.OPENAI_MODEL?.trim() || CONFIG.ai.defaultModel;

/** The model call, or null when OPENAI_API_KEY is not set. The key never leaves this module. */
export function openAiCreateResponse(): CreateResponse | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const client = new OpenAI({ apiKey, maxRetries: 1 });
  return (body, opts) => client.responses.create(body as unknown as ResponseCreateParamsNonStreaming, opts);
}
