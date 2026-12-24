import { NextResponse } from "next/server";
import { getActivePricingConfig, getSliceJob, updateSliceJob } from "@/lib/db";
import { calculateEstimateINR } from "@/lib/pricingEngine";
import { getVisitorSessionId } from "@/lib/visitorSession";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const sessionId = await getVisitorSessionId();
  if (!sessionId) {
    return NextResponse.json({ error: "Not authorized for this job." }, { status: 403 });
  }

  const job = await getSliceJob(id);
  if (!job || job.visitorSessionId !== sessionId) {
    return NextResponse.json({ error: "Slice job not found." }, { status: 404 });
  }

  let pricing = job.pricing;
  if (job.status === "completed" && job.metrics && !pricing) {
    const config = await getActivePricingConfig();
    pricing = calculateEstimateINR({
      materialId: job.options.materialId,
      totalGrams: job.metrics.totalFilamentGrams,
      printSeconds: job.metrics.printSeconds,
      quantity: job.options.quantity,
      amsEnabled: Boolean(job.options.amsEnabled),
      amsColorCount: job.options.amsColorIds?.length || 1,
      config,
    });
  }

  return NextResponse.json({
    id: job.id,
    status: job.status,
    options: job.options,
    metrics: job.metrics,
    pricing,
    hasLayerPreview: Boolean(job.layerPreviewPath && job.metrics?.previewAvailable),
    errorMessage: job.errorMessage,
    updatedAt: job.updatedAt,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const sessionId = await getVisitorSessionId();
  if (!sessionId) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const job = await getSliceJob(id);
  if (!job || job.visitorSessionId !== sessionId) {
    return NextResponse.json({ error: "Slice job not found." }, { status: 404 });
  }

  if (
    job.status === "queued" ||
    job.status === "checking_model" ||
    job.status === "slicing" ||
    job.status === "preparing_preview"
  ) {
    await updateSliceJob(id, {
      status: "cancelled",
      errorMessage: "Cancelled by visitor.",
    });
  }

  return NextResponse.json({ id, status: "cancelled" });
}
