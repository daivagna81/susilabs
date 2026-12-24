import crypto from "crypto";
import { cookies } from "next/headers";

const ADMIN_COOKIE = "susi_admin_session";

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    "dev-only-admin-session-secret-change-in-production"
  );
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const expectedUser = (process.env.ADMIN_USERNAME || "studio").trim();
  if (username.trim() !== expectedUser) return false;

  const hashEnv = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (hashEnv) {
    const providedHash = crypto
      .createHash("sha256")
      .update(password)
      .digest("hex");
    if (providedHash.length !== hashEnv.length) return false;
    return crypto.timingSafeEqual(
      Buffer.from(providedHash, "utf8"),
      Buffer.from(hashEnv, "utf8")
    );
  }

  const devPassword = process.env.ADMIN_DEV_PASSWORD || "susi-local-admin";
  if (password.length !== devPassword.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(password, "utf8"),
    Buffer.from(devPassword, "utf8")
  );
}

export function createAdminSessionToken(username: string): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12; // 12 hours
  const payload = `${username}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [username, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!username || !Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
    return null;
  }
  const payload = `${username}.${expStr}`;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }
  return username;
}

export async function getAuthenticatedAdmin(): Promise<string | null> {
  const store = await cookies();
  return verifyAdminSessionToken(store.get(ADMIN_COOKIE)?.value);
}

export function attachAdminCookie(headers: Headers, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  const attrs = [
    `${ADMIN_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${60 * 60 * 12}`,
    ...(isProd ? ["Secure"] : []),
  ];
  headers.append("Set-Cookie", attrs.join("; "));
}

export function clearAdminCookie(headers: Headers): void {
  headers.append(
    "Set-Cookie",
    `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`
  );
}
