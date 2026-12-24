import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";
import {
  getActivePricingConfig,
  listQuoteRequests,
  listSketchEnquiries,
  RequestStatus,
  updateQuoteRequest,
  updateSketchEnquiry,
} from "@/lib/db";
import { getStudioCapabilityStatus } from "@/lib/orcaStatus";
import { deletePrivateFile, signFileDownloadToken } from "@/lib/storage";

const ALLOWED_STATUSES: RequestStatus[] = [
  "new",
  "reviewing",
  "quoted",
  "approved",
  "completed",
  "archived",
];

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [enquiries, quotes, pricing, capability] = await Promise.all([
    listSketchEnquiries(),
    listQuoteRequests(),
    getActivePricingConfig(),
    getStudioCapabilityStatus(),
  ]);

  // Attach short-lived signed download URLs (5 min expiry) for private files
  const enquiriesWithLinks = enquiries.map((e) => ({
    ...e,
    downloadUrl: e.file
      ? `/api/files/${e.file.id}?token=${encodeURIComponent(
          signFileDownloadToken(e.file.id, 300)
        )}`
      : null,
  }));

  const quotesWithLinks = quotes.map((q) => ({
    ...q,
    downloadUrl: q.file
      ? `/api/files/${q.file.id}?token=${encodeURIComponent(
          signFileDownloadToken(q.file.id, 300)
        )}`
      : null,
  }));

  return NextResponse.json({
    admin,
    enquiries: enquiriesWithLinks,
    quotes: quotesWithLinks,
    pricing,
    capability,
  });
}

export async function PATCH(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    kind: "enquiry" | "quote";
    id: string;
    status?: RequestStatus;
    staffNotes?: string;
    adjustedPricePaise?: number | null;
  };

  if (!body.id || (body.kind !== "enquiry" && body.kind !== "quote")) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  if (body.status && !ALLOWED_STATUSES.includes(body.status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  const patch = {
    ...(body.status ? { status: body.status } : {}),
    ...(typeof body.staffNotes === "string" ? { staffNotes: body.staffNotes } : {}),
    ...(body.adjustedPricePaise !== undefined
      ? { adjustedPricePaise: body.adjustedPricePaise }
      : {}),
  };

  const updated =
    body.kind === "enquiry"
      ? await updateSketchEnquiry(body.id, patch)
      : await updateQuoteRequest(body.id, patch);

  if (!updated) {
    return NextResponse.json({ error: "Record not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, record: updated });
}

export async function DELETE(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    kind: "enquiry" | "quote";
    id: string;
  };

  if (body.kind === "enquiry") {
    const all = await listSketchEnquiries();
    const target = all.find((e) => e.id === body.id);
    if (!target) {
      return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
    }
    if (target.file) {
      await deletePrivateFile(target.file.storedRelativePath);
      await updateSketchEnquiry(body.id, { file: null });
    }
    return NextResponse.json({ ok: true, fileDeleted: true });
  }

  if (body.kind === "quote") {
    const all = await listQuoteRequests();
    const target = all.find((q) => q.id === body.id);
    if (!target) {
      return NextResponse.json({ error: "Quote request not found." }, { status: 404 });
    }
    if (target.file) {
      await deletePrivateFile(target.file.storedRelativePath);
      await updateQuoteRequest(body.id, { file: null });
    }
    return NextResponse.json({ ok: true, fileDeleted: true });
  }

  return NextResponse.json({ error: "Invalid request." }, { status: 400 });
}
