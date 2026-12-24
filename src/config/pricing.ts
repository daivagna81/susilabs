export interface PricingConfig {
  version: string;
  currency: "INR";
  /**
   * Must stay false until Susi Labs confirms real selling rates in /admin or env.
   * When false, public UI never presents sample rates as confirmed shop prices.
   */
  productionRatesConfirmed: boolean;
  /** Machine hourly rate in paise (e.g. 18000 = ₹180.00/hr) */
  machineRatePerHourPaise: number;
  /** Finishing / inspection per part in paise */
  finishingPerPartPaise: number;
  /** Multi-colour AMS base changeover/purge surcharge per part in paise */
  amsSurchargePerPartPaise: number;
  /** Additional fee per extra AMS colour (beyond the primary colour) per part in paise */
  amsExtraColorRatePaise: number;
  /** Per-order setup & bed preparation fee in paise */
  setupPerOrderPaise: number;
  /** Minimum order total in paise */
  minimumOrderPaise: number;
  /** Quantities above this threshold route to manual batch review */
  manualReviewBatchThreshold: number;
  /** Material rates per gram in paise, keyed by material ID */
  materialRatesPerGramPaise: Record<string, number>;
  shippingIncluded: boolean;
  taxIncluded: boolean;
  taxNote: string;
}

const envHourlyInr = Number(process.env.SUSI_INR_PER_HOUR);
const defaultMachineRatePerHourPaise =
  Number.isFinite(envHourlyInr) && envHourlyInr >= 0
    ? Math.round(envHourlyInr * 100)
    : 18000; // ₹180.00/hr default

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  version: "dev-2026-01",
  currency: "INR",
  productionRatesConfirmed: process.env.SUSI_PRODUCTION_RATES_CONFIRMED === "true",
  machineRatePerHourPaise: defaultMachineRatePerHourPaise,
  finishingPerPartPaise: 5000, // ₹50.00/part development placeholder
  amsSurchargePerPartPaise: 0,
  amsExtraColorRatePaise: 0,
  setupPerOrderPaise: 10000, // ₹100.00/order development placeholder
  minimumOrderPaise: 35000, // ₹350.00 minimum order development placeholder
  manualReviewBatchThreshold: 10,
  materialRatesPerGramPaise: {
    "pla-matte": 450,
    "petg-functional": 550,
    "petg-hs": 580,
    "abs-engineering": 600,
    "asa-outdoor": 680,
    "tpu-95a": 750,
    "pa-cf-nylon": 1400,
    "resin-8k-standard": 1100,
    "resin-abs-like": 1350,
  },
  shippingIncluded: false,
  taxIncluded: false,
  taxNote: "Shipping and applicable GST are confirmed during studio review.",
};
