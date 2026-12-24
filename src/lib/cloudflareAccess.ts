/**
 * Cloudflare Access JWT verification (RS256 via Web Crypto — Edge & Node compatible)
 * plus private admin subdomain hostname matching for Susi Labs.
 */

export interface CloudflareAccessConfig {
  required: boolean;
  teamDomain: string; // e.g. "susilabs.cloudflareaccess.com"
  audienceTag: string; // CF Access Application Audience (AUD) tag
  allowedEmails: string[]; // Optional extra email allowlist (lowercased)
}

export interface CloudflareAccessResult {
  ok: boolean;
  email?: string;
  reason?: string;
}

interface JwkKey {
  kid?: string;
  kty: string;
  n?: string;
  e?: string;
  alg?: string;
}

const jwksCache = new Map<string, { fetchedAt: number; keys: JwkKey[] }>();
const JWKS_TTL_MS = 15 * 60 * 1000;

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  // Handle comma-separated X-Forwarded-Host and optional :port
  const first = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end > 0 ? first.slice(0, end + 1) : first;
  }
  return first.replace(/:\d+$/, "");
}

export function isLocalDevHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1"
  );
}

export function getCloudflareAccessConfig(): CloudflareAccessConfig {
  const teamDomain = (process.env.CF_ACCESS_TEAM_DOMAIN || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  const audienceTag = (process.env.CF_ACCESS_AUD || "").trim();
  const allowedEmails = (process.env.CF_ACCESS_ALLOWED_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const required =
    process.env.CF_ACCESS_REQUIRED === "true" ||
    Boolean(teamDomain && audienceTag);

  return {
    required,
    teamDomain,
    audienceTag,
    allowedEmails,
  };
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const pad = "=".repeat((4 - (input.length % 4)) % 4);
  const b64 = (input + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function fetchCloudflareJwks(teamDomain: string): Promise<JwkKey[]> {
  const now = Date.now();
  const cached = jwksCache.get(teamDomain);
  if (cached && now - cached.fetchedAt < JWKS_TTL_MS) {
    return cached.keys;
  }

  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Cloudflare Access certs fetch failed (${res.status})`);
  }
  const body = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache.set(teamDomain, { fetchedAt: now, keys });
  return keys;
}

export async function verifyCloudflareAccessRequest(
  headers: Headers,
  config: CloudflareAccessConfig = getCloudflareAccessConfig()
): Promise<CloudflareAccessResult> {
  if (!config.required) {
    return { ok: true };
  }

  const jwt = headers.get("cf-access-jwt-assertion")?.trim();
  const headerEmail = headers
    .get("cf-access-authenticated-user-email")
    ?.trim()
    .toLowerCase();

  // If full JWKS verification is configured (recommended in production), cryptographically verify RS256 signature & AUD
  if (config.teamDomain && config.audienceTag) {
    if (!jwt) {
      return { ok: false, reason: "Missing Cloudflare Access JWT assertion." };
    }

    const parts = jwt.split(".");
    if (parts.length !== 3) {
      return { ok: false, reason: "Malformed Cloudflare Access JWT." };
    }

    const [headerB64, payloadB64, sigB64] = parts;
    const header = decodeBase64UrlJson<{ kid?: string; alg?: string }>(headerB64);
    const payload = decodeBase64UrlJson<{
      aud?: string | string[];
      iss?: string;
      exp?: number;
      nbf?: number;
      email?: string;
    }>(payloadB64);

    if (!header || !payload || header.alg !== "RS256") {
      return { ok: false, reason: "Unsupported or invalid Cloudflare Access JWT header." };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp < nowSec) {
      return { ok: false, reason: "Cloudflare Access JWT expired." };
    }
    if (typeof payload.nbf === "number" && payload.nbf > nowSec + 60) {
      return { ok: false, reason: "Cloudflare Access JWT not yet valid." };
    }

    const expectedIss = `https://${config.teamDomain}`;
    if (payload.iss !== expectedIss) {
      return { ok: false, reason: "Cloudflare Access JWT issuer mismatch." };
    }

    const audList = Array.isArray(payload.aud)
      ? payload.aud
      : payload.aud
        ? [payload.aud]
        : [];
    if (!audList.includes(config.audienceTag)) {
      return { ok: false, reason: "Cloudflare Access JWT audience mismatch." };
    }

    try {
      const keys = await fetchCloudflareJwks(config.teamDomain);
      const matchingKey = keys.find(
        (k) => k.kty === "RSA" && (!header.kid || k.kid === header.kid)
      );
      if (!matchingKey) {
        // Force one cache bust on key rotation
        jwksCache.delete(config.teamDomain);
        return { ok: false, reason: "Matching Cloudflare Access signing key not found." };
      }

      const cryptoKey = await crypto.subtle.importKey(
        "jwk",
        matchingKey as JsonWebKey,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );

      const signedBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
      const sigBytes = base64UrlToUint8Array(sigB64);
      const valid = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        cryptoKey,
        sigBytes.buffer as ArrayBuffer,
        signedBytes
      );

      if (!valid) {
        return { ok: false, reason: "Invalid Cloudflare Access JWT signature." };
      }
    } catch {
      return { ok: false, reason: "Failed to verify Cloudflare Access signing key." };
    }

    const email = (payload.email || headerEmail || "").toLowerCase();
    if (
      config.allowedEmails.length > 0 &&
      (!email || !config.allowedEmails.includes(email))
    ) {
      return { ok: false, reason: "User email is not on the Susi Labs admin allowlist." };
    }

    return { ok: true, email };
  }

  // Fallback header check when CF_ACCESS_REQUIRED=true without explicit AUD/teamDomain
  if (!jwt || !headerEmail) {
    return { ok: false, reason: "Cloudflare Access authentication required." };
  }
  if (
    config.allowedEmails.length > 0 &&
    !config.allowedEmails.includes(headerEmail)
  ) {
    return { ok: false, reason: "User email is not on the Susi Labs admin allowlist." };
  }

  return { ok: true, email: headerEmail };
}
