import { NextResponse } from "next/server";
import {
  attachAdminCookie,
  clearAdminCookie,
  createAdminSessionToken,
  verifyAdminCredentials,
} from "@/lib/adminAuth";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
    };
    const username = String(body.username || "");
    const password = String(body.password || "");

    if (!verifyAdminCredentials(username, password)) {
      return NextResponse.json(
        { error: "Invalid studio credentials." },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken(username.trim());
    const response = NextResponse.json({ ok: true, username: username.trim() });
    attachAdminCookie(response.headers, token);
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid login request." }, { status: 400 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  clearAdminCookie(response.headers);
  return response;
}
