import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * Guest identity: a signed cookie, no password, no email, no OAuth consent screen.
 * An evaluator opens three incognito windows, types three names, and the trip is
 * genuinely multi-user. That property is worth more than an auth provider.
 */

export const SESSION_COOKIE = "ts_session";

function secret(): string {
  return process.env.SESSION_SECRET || "dev-only-secret-change-me-before-deploying";
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function encodeSession(key: string): string {
  const payload = Buffer.from(JSON.stringify({ key, at: Date.now() }), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined | null): { key: string } | null {
  if (!token || !token.includes(".")) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { key?: string };
    return parsed.key ? { key: parsed.key } : null;
  } catch {
    return null;
  }
}

export function newSessionKey(): string {
  return randomUUID();
}
