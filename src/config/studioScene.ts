/**
 * Modular Print Studio 3D Stage Configuration (Unbranded Studio Hardware).
 */

export type StudioEnvironmentMode = "workbench" | "minimal_dark";

export type PrinterHardwareVisualType = "enclosed_8tool" | "open_corexy" | "custom";

export interface StudioBayConfig {
  id: string;
  bayNumber: string;
  label: string;
  hardwareName: string;
  printerModelType: PrinterHardwareVisualType;
  productionPrinterId: string;
  positionX: number;
  restingAccentHex: string;
}

export const STUDIO_ENVIRONMENT_MODE: StudioEnvironmentMode = "minimal_dark";

export const STUDIO_BAYS: StudioBayConfig[] = [
  {
    id: "bay-1",
    bayNumber: "01",
    label: "Studio Printer",
    hardwareName: "Studio 8-Tool CoreXY",
    printerModelType: "enclosed_8tool",
    productionPrinterId: "susi-corexy-256",
    positionX: 0,
    restingAccentHex: "#E65214",
  },
];
