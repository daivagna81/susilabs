import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "susi_visitor_sid";

function getSecret(): string {
  return (
    process.env.FILE_TOKEN_SECRET ||
    "dev-only-insecure-visitor-secret-change-in-production"
  );
}

function signSessionId(sid: string): string {
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(sid)
    .digest("base64url");
  return `${sid}.${sig}`;
}

function verifySignedSession(raw: string | undefined): string | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [sid, sig] = parts;
  if (!sid || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(sid)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  return sid;
}

export async function getOrCreateVisitorSession(): Promise<{
  sessionId: string;
  cookieValue: string;
  isNew: boolean;
}> {
  const store = await cookies();
  const existing = verifySignedSession(store.get(COOKIE_NAME)?.value);
  if (existing) {
    return {
      sessionId: existing,
      cookieValue: signSessionId(existing),
      isNew: false,
    };
  }
  const fresh = crypto.randomUUID();
  return {
    sessionId: fresh,
    cookieValue: signSessionId(fresh),
    isNew: true,
  };
}

export async function getVisitorSessionId(): Promise<string | null> {
  const store = await cookies();
  return verifySignedSession(store.get(COOKIE_NAME)?.value);
}

export function attachVisitorCookie(
  headers: Headers,
  cookieValue: string
): void {
  const isProd = process.env.NODE_ENV === "production";
  const attrs = [
    `${COOKIE_NAME}=${cookieValue}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${60 * 60 * 24 * 14}`,
    ...(isProd ? ["Secure"] : []),
  ];
  headers.append("Set-Cookie", attrs.join("; "));
}

// Simple in-memory sliding-window rate limiter per visitor session
const submissionBuckets = new Map<string, number[]>();

export function checkSubmissionRateLimit(
  key: string,
  maxRequests = 12,
  windowMs = 60_000
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const timestamps = (submissionBuckets.get(key) ?? []).filter(
    (t) => now - t < windowMs
  );
  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
    };
  }
  timestamps.push(now);
  submissionBuckets.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}
