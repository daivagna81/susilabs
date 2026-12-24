import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";
import { findStoredFileById } from "@/lib/db";
import { readPrivateFile, verifyFileDownloadToken } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";

  const admin = await getAuthenticatedAdmin();
  const tokenValid = verifyFileDownloadToken(token, id);

  if (!admin && !tokenValid) {
    return NextResponse.json(
      { error: "Download link expired or unauthorized." },
      { status: 403 }
    );
  }

  const meta = await findStoredFileById(id);
  if (!meta) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const data = await readPrivateFile(meta.storedRelativePath);
  if (!data) {
    return NextResponse.json({ error: "File has been deleted." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": meta.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${meta.originalName.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
