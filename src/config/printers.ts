export type PrinterTechnology = "fdm" | "resin";
export type QualityTierId = "standard" | "fine" | "draft";

export interface QualityProfile {
  id: QualityTierId;
  label: "Standard" | "Fine detail" | "Draft";
  layerHeightMm: number;
  description: string;
  /** Trusted preset ID resolved on the OrcaSlicer worker */
  workerProcessPresetId: string;
  enabled: boolean;
}

export interface PrinterProfile {
  id: string;
  name: string;
  shortLabel: string;
  technology: PrinterTechnology;
  /** True when automated OrcaSlicer slicing is supported for this printer */
  slicerSupported: boolean;
  nozzleDiameterMm: number;
  resolutionNote: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  /** Trusted printer preset ID resolved on the OrcaSlicer worker */
  workerPrinterPresetId: string;
  supportedMaterialIds: string[];
  qualities: QualityProfile[];
  isDefault: boolean;
}

export const PRINTER_PROFILES: PrinterProfile[] = [
  {
    id: "susi-corexy-256",
    name: "3D Printer",
    shortLabel: "3D Printer",
    technology: "fdm",
    slicerSupported: true,
    nozzleDiameterMm: 0.4,
    resolutionNote: "0.4 mm nozzle",
    bedXMm: 256,
    bedYMm: 256,
    bedZMm: 256,
    workerPrinterPresetId: "susi_corexy_256_04",
    supportedMaterialIds: [
      "pla-matte",
      "petg-functional",
      "petg-hs",
      "abs-engineering",
      "asa-outdoor",
      "tpu-95a",
      "pa-cf-nylon",
    ],
    qualities: [
      {
        id: "standard",
        label: "Standard",
        layerHeightMm: 0.2,
        description: "Balanced surface quality and print duration for most parts.",
        workerProcessPresetId: "susi_020_standard",
        enabled: true,
      },
      {
        id: "fine",
        label: "Fine detail",
        layerHeightMm: 0.12,
        description: "Finer layer steps for small geometry, curved shells, and display pieces.",
        workerProcessPresetId: "susi_012_fine",
        enabled: true,
      },
      {
        id: "draft",
        label: "Draft",
        layerHeightMm: 0.28,
        description: "Faster rough form checks and bulky internal fixtures.",
        workerProcessPresetId: "susi_028_draft",
        enabled: true,
      },
    ],
    isDefault: true,
  },
  {
    id: "susi-resin-8k",
    name: "Resin Printer",
    shortLabel: "Resin Printer",
    technology: "resin",
    slicerSupported: false,
    nozzleDiameterMm: 0.022,
    resolutionNote: "50 µm UV layers",
    bedXMm: 218,
    bedYMm: 123,
    bedZMm: 235,
    workerPrinterPresetId: "susi_resin_8k",
    supportedMaterialIds: ["resin-8k-standard", "resin-abs-like"],
    qualities: [
      {
        id: "standard",
        label: "Standard",
        layerHeightMm: 0.05,
        description: "50 µm ultra-smooth photopolymer layers for prototypes and display models.",
        workerProcessPresetId: "resin_005_standard",
        enabled: true,
      },
      {
        id: "fine",
        label: "Fine detail",
        layerHeightMm: 0.03,
        description: "30 µm razor-sharp detail for miniatures, masters, and fine textures.",
        workerProcessPresetId: "resin_003_fine",
        enabled: true,
      },
      {
        id: "draft",
        label: "Draft",
        layerHeightMm: 0.1,
        description: "100 µm rapid resin form-check prints.",
        workerProcessPresetId: "resin_010_draft",
        enabled: true,
      },
    ],
    isDefault: false,
  },
];

export const ALLOWED_INFILL_PERCENTS = [10, 15, 20, 30, 40, 60] as const;
export type AllowedInfillPercent = (typeof ALLOWED_INFILL_PERCENTS)[number];

export const ALLOWED_SUPPORT_MODES = ["none", "auto", "tree"] as const;
export type SupportMode = (typeof ALLOWED_SUPPORT_MODES)[number];

export function getDefaultPrinter(): PrinterProfile {
  return PRINTER_PROFILES.find((p) => p.isDefault) ?? PRINTER_PROFILES[0];
}

export function getPrinterById(id: string | null | undefined): PrinterProfile {
  return PRINTER_PROFILES.find((p) => p.id === id) ?? getDefaultPrinter();
}

export function getEnabledQualities(printer: PrinterProfile): QualityProfile[] {
  return printer.qualities.filter((q) => q.enabled);
}
