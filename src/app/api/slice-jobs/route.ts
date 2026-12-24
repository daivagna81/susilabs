import crypto from "crypto";
import { spawn } from "child_process";
import path from "path";
import { NextResponse } from "next/server";
import { getMaterialById } from "@/config/materials";
import {
  ALLOWED_INFILL_PERCENTS,
  ALLOWED_SUPPORT_MODES,
  getEnabledQualities,
  getPrinterById,
} from "@/config/printers";
import {
  createSliceJob,
  getActiveMaterialColors,
  isPostgresConfigured,
  SliceOptions,
} from "@/lib/db";
import { getStudioCapabilityStatus } from "@/lib/orcaStatus";
import { detectSafeFileType, savePrivateFile } from "@/lib/storage";
import {
  attachVisitorCookie,
  checkSubmissionRateLimit,
  getOrCreateVisitorSession,
} from "@/lib/visitorSession";

function spawnLocalWorkerForJob(jobId: string) {
  // When running in local dev without a separate daemon worker, kick off the real Python worker
  // for this single job ID with shell disabled.
  const workerScript = path.join(process.cwd(), "worker", "slice_worker.py");
  const pythonBin = process.env.PYTHON_PATH || "python";
  const child = spawn(pythonBin, [workerScript, "--job-id", jobId], {
    cwd: process.cwd(),
    shell: false,
    detached: true,
    stdio: "ignore",
    env: process.env,
  });
  child.unref();
}

export async function POST(request: Request) {
  try {
    const session = await getOrCreateVisitorSession();
    const rate = checkSubmissionRateLimit(`slice:${session.sessionId}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many slicing requests. Please wait ${rate.retryAfterSeconds}s and try again.`,
        },
        { status: 429 }
      );
    }

    const capability = await getStudioCapabilityStatus();
    if (!capability.slicerReady) {
      return NextResponse.json(
        {
          code: "SLICER_UNAVAILABLE",
          error:
            "Automated OrcaSlicer slicing is not active on this server yet. You can still submit your model for a manual studio quote.",
          missingComponents: capability.missingComponents,
        },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const modelFile = formData.get("model");
    const optionsRaw = String(formData.get("options") || "{}");

    if (!modelFile || !(modelFile instanceof File) || modelFile.size === 0) {
      return NextResponse.json(
        { error: "Please select an STL model file before slicing." },
        { status: 400 }
      );
    }

    let parsedOpts: Partial<SliceOptions>;
    try {
      parsedOpts = JSON.parse(optionsRaw);
    } catch {
      return NextResponse.json(
        { error: "Invalid print settings payload." },
        { status: 400 }
      );
    }

    // Strictly validate all option IDs against trusted server configuration
    const printer = getPrinterById(parsedOpts.printerId);
    if (!printer.slicerSupported) {
      return NextResponse.json(
        {
          error:
            "Automated OrcaSlicer slicing is available for FDM printers only. Please submit a manual studio quote for Resin 8K prints.",
        },
        { status: 400 }
      );
    }
    const material = getMaterialById(parsedOpts.materialId);
    if (!material || !material.studioEnabled) {
      return NextResponse.json(
        { error: "Selected material is not supported in Print Studio." },
        { status: 400 }
      );
    }
    if (!printer.supportedMaterialIds.includes(material.id)) {
      return NextResponse.json(
        { error: "Selected material is not compatible with the chosen printer profile." },
        { status: 400 }
      );
    }

    const activeColorsMap = await getActiveMaterialColors();
    const materialSwatches = activeColorsMap[material.id] ?? material.swatches;
    const colorSwatch = materialSwatches.find(
      (s) => s.id === parsedOpts.colorId && s.availableInStudio
    );
    if (!colorSwatch) {
      return NextResponse.json(
        { error: "Selected colour swatch is not available in Print Studio." },
        { status: 400 }
      );
    }

    const enabledQualities = getEnabledQualities(printer);
    const quality = enabledQualities.find((q) => q.id === parsedOpts.qualityId);
    if (!quality) {
      return NextResponse.json(
        { error: "Selected quality tier is not enabled for this printer profile." },
        { status: 400 }
      );
    }

    const infillPercent = Number(parsedOpts.infillPercent ?? 15);
    if (
      !ALLOWED_INFILL_PERCENTS.includes(
        infillPercent as (typeof ALLOWED_INFILL_PERCENTS)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Unsupported infill percentage." },
        { status: 400 }
      );
    }

    const supportMode = parsedOpts.supportMode ?? "none";
    if (
      !ALLOWED_SUPPORT_MODES.includes(
        supportMode as (typeof ALLOWED_SUPPORT_MODES)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Unsupported support mode." },
        { status: 400 }
      );
    }

    const quantity = Math.floor(Number(parsedOpts.quantity ?? 1));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
      return NextResponse.json(
        { error: "Quantity must be between 1 and 500." },
        { status: 400 }
      );
    }

    const t = parsedOpts.transform ?? {
      scale: 1,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      unitFactor: 1,
    };
    const scale = Number(t.scale);
    const unitFactor = Number(t.unitFactor);
    if (
      !Number.isFinite(scale) ||
      scale < 0.05 ||
      scale > 20 ||
      ![1, 10, 25.4].includes(unitFactor)
    ) {
      return NextResponse.json(
        { error: "Invalid scale or unit factor." },
        { status: 400 }
      );
    }

    // Validate binary/ASCII STL independently of extension
    const arrayBuf = await modelFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const checked = detectSafeFileType(buffer, "stl");
    if (!checked.valid) {
      return NextResponse.json(
        { error: checked.reason || "Invalid STL file." },
        { status: 400 }
      );
    }

    const storedFile = await savePrivateFile({
      buffer,
      originalName: modelFile.name,
      bucket: "models",
      mimeType: checked.mimeType,
      extension: checked.extension,
    });

    const amsEnabled = Boolean(parsedOpts.amsEnabled);
    const rawAmsColors = Array.isArray(parsedOpts.amsColorIds)
      ? parsedOpts.amsColorIds.map((c) => String(c))
      : [colorSwatch.id];
    const validAmsColors = Array.from(
      new Set(
        rawAmsColors.filter((cid) =>
          materialSwatches.some((s) => s.id === cid && s.availableInStudio)
        )
      )
    ).slice(0, 8);
    if (!validAmsColors.includes(colorSwatch.id)) {
      validAmsColors.unshift(colorSwatch.id);
    }

    const validatedOptions: SliceOptions = {
      printerId: printer.id,
      materialId: material.id,
      colorId: colorSwatch.id,
      amsEnabled,
      amsColorIds: amsEnabled ? validAmsColors : [colorSwatch.id],
      qualityId: quality.id,
      infillPercent,
      supportMode,
      quantity,
      transform: {
        scale,
        rotationX: Number(t.rotationX) || 0,
        rotationY: Number(t.rotationY) || 0,
        rotationZ: Number(t.rotationZ) || 0,
        unitFactor,
      },
    };

    const now = new Date().toISOString();
    const jobId = crypto.randomUUID();

    await createSliceJob({
      id: jobId,
      visitorSessionId: session.sessionId,
      status: "queued",
      file: storedFile,
      options: validatedOptions,
      metrics: null,
      pricing: null,
      layerPreviewPath: null,
      errorMessage: null,
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });

    // If not using an external Postgres worker daemon, launch the isolated single-job Python worker
    if (!isPostgresConfigured()) {
      spawnLocalWorkerForJob(jobId);
    }

    const response = NextResponse.json(
      {
        jobId,
        status: "queued",
      },
      { status: 202 }
    );
    if (session.isNew) {
      attachVisitorCookie(response.headers, session.cookieValue);
    }
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not start slicing job. Your settings are preserved." },
      { status: 500 }
    );
  }
}
