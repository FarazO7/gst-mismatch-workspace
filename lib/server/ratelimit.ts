import "server-only";
import { CONFIG } from "@/lib/config";

// shortcut: in-memory sliding windows, so limits reset per serverless instance; use a shared store (e.g. Redis) for real limits.
const perIp = new Map<string, number[]>();
let perInstance: number[] = [];

export function checkRateLimit(ip: string, now = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const { perIp: ipMax, perIpWindowMs: ipWindow, perInstance: instMax, perInstanceWindowMs: instWindow } = CONFIG.rateLimit;
  const ipHits = (perIp.get(ip) ?? []).filter((t) => t > now - ipWindow);
  perInstance = perInstance.filter((t) => t > now - instWindow);
  const wait = (hits: number[], window: number) => Math.max(1, Math.ceil((hits[0] + window - now) / 1000));
  if (ipHits.length >= ipMax) return { ok: false, retryAfterSeconds: wait(ipHits, ipWindow) };
  if (perInstance.length >= instMax) return { ok: false, retryAfterSeconds: wait(perInstance, instWindow) };
  ipHits.push(now);
  perIp.set(ip, ipHits);
  perInstance.push(now);
  return { ok: true };
}

export function resetRateLimits() {
  perIp.clear();
  perInstance = [];
}
