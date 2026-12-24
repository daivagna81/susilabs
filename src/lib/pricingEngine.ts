import { PricingConfig } from "@/config/pricing";
import { PriceBreakdown } from "@/lib/db";

export interface PricingCalculationInput {
  materialId: string;
  totalGrams: number;
  printSeconds: number;
  quantity: number;
  amsEnabled?: boolean;
  amsColorCount?: number;
  config: PricingConfig;
}

/**
 * Computes INR print estimate strictly in integer paise (1 INR = 100 paise)
 * using real OrcaSlicer metrics (totalGrams, printSeconds):
 *
 *   unit_cost = total_grams * material_rate_per_gram
 *             + (print_seconds / 3600) * machine_rate_per_hour
 *             + finishing_per_part
 *             + (amsEnabled ? ams_surcharge + extra_colors * ams_extra_color_rate : 0)
 *   estimate  = max(minimum_order, setup_per_order + quantity * unit_cost)
 */
export function calculateEstimateINR(
  input: PricingCalculationInput
): PriceBreakdown {
  const {
    materialId,
    totalGrams,
    printSeconds,
    quantity,
    amsEnabled = false,
    amsColorCount = 1,
    config,
  } = input;

  const safeQty = Math.max(1, Math.floor(quantity));
  const safeGrams = Math.max(0, totalGrams);
  const safeSeconds = Math.max(0, printSeconds);
  const safeAmsColors = 1;
  const effectiveAmsEnabled = false;

  const materialRatePaise = config.materialRatesPerGramPaise[materialId];
  if (typeof materialRatePaise !== "number" || materialRatePaise < 0) {
    return {
      currency: "INR",
      pricingVersion: config.version,
      productionRatesConfirmed: false,
      requiresManualReview: true,
      manualReviewReason: `No confirmed selling rate is configured for material "${materialId}".`,
      quantity: safeQty,
      amsEnabled: effectiveAmsEnabled,
      amsColorCount: safeAmsColors,
      materialCostPaise: 0,
      machineCostPaise: 0,
      finishingCostPaise: 0,
      amsCostPaise: 0,
      unitCostPaise: 0,
      setupCostPaise: 0,
      totalPaise: 0,
      shippingIncluded: config.shippingIncluded,
      taxIncluded: config.taxIncluded,
      taxNote: config.taxNote,
    };
  }

  const materialCostPaise = Math.round(safeGrams * materialRatePaise);
  const machineCostPaise = Math.round(
    (safeSeconds / 3600) * config.machineRatePerHourPaise
  );
  const finishingCostPaise = Math.round(config.finishingPerPartPaise);
  const amsCostPaise = 0;

  const unitCostPaise =
    materialCostPaise + machineCostPaise + finishingCostPaise + amsCostPaise;

  const setupCostPaise = Math.round(config.setupPerOrderPaise);
  const rawTotalPaise = setupCostPaise + safeQty * unitCostPaise;
  const totalPaise = Math.max(Math.round(config.minimumOrderPaise), rawTotalPaise);

  let requiresManualReview = !config.productionRatesConfirmed;
  let manualReviewReason: string | undefined = !config.productionRatesConfirmed
    ? "Studio selling rates are pending final confirmation. Submit for a confirmed manual quote."
    : undefined;

  if (safeQty > config.manualReviewBatchThreshold) {
    requiresManualReview = true;
    manualReviewReason = `Quantities above ${config.manualReviewBatchThreshold} identical parts are routed to manual batch review for multi-plate pricing.`;
  }

  return {
    currency: "INR",
    pricingVersion: config.version,
    productionRatesConfirmed: config.productionRatesConfirmed,
    requiresManualReview,
    manualReviewReason,
    quantity: safeQty,
    amsEnabled: effectiveAmsEnabled,
    amsColorCount: safeAmsColors,
    materialCostPaise,
    machineCostPaise,
    finishingCostPaise,
    amsCostPaise,
    unitCostPaise,
    setupCostPaise,
    totalPaise,
    shippingIncluded: config.shippingIncluded,
    taxIncluded: config.taxIncluded,
    taxNote: config.taxNote,
  };
}

export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}
