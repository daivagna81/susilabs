import { NextResponse } from "next/server";
import { getStudioCapabilityStatus } from "@/lib/orcaStatus";
import { getActivePricingConfig } from "@/lib/db";

export async function GET() {
  const status = await getStudioCapabilityStatus();
  const pricing = await getActivePricingConfig();

  return NextResponse.json({
    slicerReady: status.slicerReady,
    presetsReady: status.presetsReady,
    productionRatesConfirmed: status.productionRatesConfirmed,
    missingComponents: status.missingComponents,
    manualReviewBatchThreshold: pricing.manualReviewBatchThreshold,
    machineRatePerHourPaise: pricing.machineRatePerHourPaise,
    shippingIncluded: pricing.shippingIncluded,
    taxIncluded: pricing.taxIncluded,
    taxNote: pricing.taxNote,
  });
}
