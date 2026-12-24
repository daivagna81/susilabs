import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createQuoteRequest,
  getActivePricingConfig,
  getSliceJob,
  SliceOptions,
} from "@/lib/db";
import { calculateEstimateINR } from "@/lib/pricingEngine";
import {
  detectSafeFileType,
  generateReferenceCode,
  savePrivateFile,
  StoredFileMeta,
} from "@/lib/storage";
import {
  attachVisitorCookie,
  checkSubmissionRateLimit,
  getOrCreateVisitorSession,
} from "@/lib/visitorSession";

export async function POST(request: Request) {
  try {
    const session = await getOrCreateVisitorSession();
    const rate = checkSubmissionRateLimit(`quote:${session.sessionId}`, 8, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Please wait ${rate.retryAfterSeconds}s before submitting another request.`,
        },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const customerName = String(formData.get("customerName") || "").trim();
    const customerContact = String(formData.get("customerContact") || "").trim();
    const pinCode = String(formData.get("pinCode") || "").trim();
    const notes = String(formData.get("notes") || "").trim();
    const idempotencyKey =
      String(formData.get("idempotencyKey") || "").trim() || crypto.randomUUID();
    const jobId = String(formData.get("jobId") || "").trim() || null;
    const optionsRaw = String(formData.get("options") || "{}");

    if (!customerName || customerName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your name." },
        { status: 400 }
      );
    }
    if (!customerContact || customerContact.length < 5) {
      return NextResponse.json(
        { error: "Please provide an email address or phone number." },
        { status: 400 }
      );
    }
    if (pinCode && !/^\d{6}$/.test(pinCode)) {
      return NextResponse.json(
        { error: "Indian PIN code must be 6 digits (or leave blank)." },
        { status: 400 }
      );
    }

    let options: SliceOptions;
    try {
      options = JSON.parse(optionsRaw) as SliceOptions;
    } catch {
      return NextResponse.json(
        { error: "Invalid print options payload." },
        { status: 400 }
      );
    }

    let kind: "sliced_quote" | "manual_quote" = "manual_quote";
    let storedFile: StoredFileMeta | null = null;
    let metrics = null;
    let quoteSnapshot = null;

    if (jobId) {
      const job = await getSliceJob(jobId);
      if (!job || job.visitorSessionId !== session.sessionId) {
        return NextResponse.json(
          { error: "Referenced slice job was not found for your session." },
          { status: 404 }
        );
      }
      if (job.status === "completed" && job.metrics) {
        kind = "sliced_quote";
        storedFile = job.file;
        options = job.options;
        metrics = job.metrics;
        const pricingConfig = await getActivePricingConfig();
        quoteSnapshot = calculateEstimateINR({
          materialId: job.options.materialId,
          totalGrams: job.metrics.totalFilamentGrams,
          printSeconds: job.metrics.printSeconds,
          quantity: job.options.quantity,
          amsEnabled: Boolean(job.options.amsEnabled),
          amsColorCount: job.options.amsColorIds?.length || 1,
          config: pricingConfig,
        });
      }
    }

    if (!storedFile) {
      const modelFile = formData.get("model");
      if (modelFile && modelFile instanceof File && modelFile.size > 0) {
        const buffer = Buffer.from(await modelFile.arrayBuffer());
        const checked = detectSafeFileType(buffer, "stl");
        if (!checked.valid) {
          return NextResponse.json(
            { error: checked.reason || "Invalid STL model." },
            { status: 400 }
          );
        }
        storedFile = await savePrivateFile({
          buffer,
          originalName: modelFile.name,
          bucket: "models",
          mimeType: checked.mimeType,
          extension: checked.extension,
        });
      }
    }

    const now = new Date().toISOString();
    const { record, duplicate } = await createQuoteRequest({
      id: crypto.randomUUID(),
      referenceCode: generateReferenceCode("PRT"),
      idempotencyKey,
      visitorSessionId: session.sessionId,
      kind,
      jobId,
      file: storedFile,
      options,
      metrics,
      quoteSnapshot,
      customerName,
      customerContact,
      pinCode,
      notes,
      status: "new",
      staffNotes: "",
      adjustedPricePaise: null,
      createdAt: now,
      updatedAt: now,
    });

    const response = NextResponse.json(
      {
        referenceCode: record.referenceCode,
        duplicate,
        createdAt: record.createdAt,
      },
      { status: duplicate ? 200 : 201 }
    );
    if (session.isNew) {
      attachVisitorCookie(response.headers, session.cookieValue);
    }
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not save your print request. Please try again." },
      { status: 500 }
    );
  }
}
