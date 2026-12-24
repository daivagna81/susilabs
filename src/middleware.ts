import { NextRequest, NextResponse } from "next/server";
import {
  isLocalDevHost,
  normalizeHostname,
  verifyCloudflareAccessRequest,
} from "@/lib/cloudflareAccess";

const ADMIN_ALLOWED_API_PREFIXES = [
  "/api/admin",
  "/api/files",
  "/api/materials",
  "/api/studio/status",
];

function isAdminPath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api/admin" ||
    pathname.startsWith("/api/admin/")
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow static framework internals immediately
  if (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/models/") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const configuredAdminHost = normalizeHostname(process.env.ADMIN_SUBDOMAIN_HOST);
  const requestHost = normalizeHostname(
    request.headers.get("x-forwarded-host") || request.headers.get("host")
  );
  const localOnly = process.env.ADMIN_LOCAL_ONLY === "true";

  // 1) Local-only safeguard (optional mode when no separate subdomain is set)
  if (!configuredAdminHost) {
    if (localOnly && isAdminPath(pathname) && !isLocalDevHost(requestHost)) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      });
    }
    return NextResponse.next();
  }

  // 2) Public domain (e.g. susilabs.in): hide /admin & /api/admin/* completely as 404
  if (requestHost !== configuredAdminHost) {
    if (isAdminPath(pathname)) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      });
    }
    return NextResponse.next();
  }

  // 3) Private Admin Subdomain (e.g. ops.susilabs.in): enforce Cloudflare Access
  const cfCheck = await verifyCloudflareAccessRequest(request.headers);
  if (!cfCheck.ok) {
    return new NextResponse(
      JSON.stringify({
        error: "Forbidden: Cloudflare Access authentication required.",
      }),
      {
        status: 403,
        headers: {
          "Content-Type": "application/json",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    );
  }

  // Serve Admin Panel right at root "/" of ops.susilabs.in (no "/admin" needed!)
  if (pathname === "/") {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = "/admin";
    const res = NextResponse.rewrite(rewriteUrl);
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  // Allow /admin and admin-needed API routes on the private subdomain
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    ADMIN_ALLOWED_API_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  // Keep the private admin subdomain strictly focused on studio operations
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = "/";
  return NextResponse.redirect(redirectUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
