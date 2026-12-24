import fs from "fs";
import path from "path";
import { getActivePricingConfig } from "@/lib/db";

export interface StudioCapabilityStatus {
  slicerReady: boolean;
  presetsReady: boolean;
  productionRatesConfirmed: boolean;
  missingComponents: string[];
  orcaBinaryConfigured: boolean;
  presetsDirectory: string;
}

/**
 * Checks whether the real OrcaSlicer binary, verified worker presets, and
 * confirmed shop pricing rates are present. Never fakes readiness.
 */
export async function getStudioCapabilityStatus(): Promise<StudioCapabilityStatus> {
  const missing: string[] = [];

  const orcaPath = process.env.ORCA_SLICER_PATH?.trim() || "";
  const orcaBinaryConfigured = Boolean(orcaPath && fs.existsSync(orcaPath));
  if (!orcaPath) {
    missing.push("ORCA_SLICER_PATH environment variable is not set.");
  } else if (!fs.existsSync(orcaPath)) {
    missing.push(`OrcaSlicer binary not found at ORCA_SLICER_PATH (${orcaPath}).`);
  }

  const presetsRel = process.env.ORCA_PRESETS_DIR?.trim() || "worker/presets";
  const presetsDir = path.isAbsolute(presetsRel)
    ? presetsRel
    : path.join(process.cwd(), presetsRel);

  const registryPath = path.join(presetsDir, "registry.json");
  const presetsReady = fs.existsSync(registryPath);
  if (!presetsReady) {
    missing.push(`Verified OrcaSlicer presets registry missing at ${presetsRel}/registry.json.`);
  }

  const pricing = await getActivePricingConfig();
  if (!pricing.productionRatesConfirmed) {
    missing.push(
      "Shop selling rates are currently development placeholders (SUSI_PRODUCTION_RATES_CONFIRMED is false)."
    );
  }

  return {
    slicerReady: orcaBinaryConfigured && presetsReady,
    presetsReady,
    productionRatesConfirmed: pricing.productionRatesConfirmed,
    missingComponents: missing,
    orcaBinaryConfigured,
    presetsDirectory: presetsRel,
  };
}
