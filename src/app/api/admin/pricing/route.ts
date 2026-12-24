import { NextResponse } from "next/server";
import { PricingConfig } from "@/config/pricing";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";
import { getActivePricingConfig, saveActivePricingConfig } from "@/lib/db";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const config = await getActivePricingConfig();
  return NextResponse.json(config);
}

export async function PUT(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const incoming = (await request.json()) as Partial<PricingConfig>;
    const current = await getActivePricingConfig();

    const next: PricingConfig = {
      ...current,
      version: `studio-${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}`,
      productionRatesConfirmed: Boolean(incoming.productionRatesConfirmed),
      machineRatePerHourPaise: Math.max(
        0,
        Math.round(Number(incoming.machineRatePerHourPaise ?? current.machineRatePerHourPaise))
      ),
      finishingPerPartPaise: Math.max(
        0,
        Math.round(Number(incoming.finishingPerPartPaise ?? current.finishingPerPartPaise))
      ),
      amsSurchargePerPartPaise: Math.max(
        0,
        Math.round(
          Number(incoming.amsSurchargePerPartPaise ?? current.amsSurchargePerPartPaise)
        )
      ),
      amsExtraColorRatePaise: Math.max(
        0,
        Math.round(
          Number(incoming.amsExtraColorRatePaise ?? current.amsExtraColorRatePaise)
        )
      ),
      setupPerOrderPaise: Math.max(
        0,
        Math.round(Number(incoming.setupPerOrderPaise ?? current.setupPerOrderPaise))
      ),
      minimumOrderPaise: Math.max(
        0,
        Math.round(Number(incoming.minimumOrderPaise ?? current.minimumOrderPaise))
      ),
      manualReviewBatchThreshold: Math.max(
        1,
        Math.round(
          Number(incoming.manualReviewBatchThreshold ?? current.manualReviewBatchThreshold)
        )
      ),
      materialRatesPerGramPaise:
        incoming.materialRatesPerGramPaise ?? current.materialRatesPerGramPaise,
      shippingIncluded: Boolean(incoming.shippingIncluded),
      taxIncluded: Boolean(incoming.taxIncluded),
      taxNote: String(incoming.taxNote ?? current.taxNote).slice(0, 240),
    };

    const saved = await saveActivePricingConfig(next);
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Could not save pricing configuration." },
      { status: 400 }
    );
  }
}
