import type { Metadata } from "next";
import { PrintStudioClient } from "@/components/PrintStudioClient";

export const metadata: Metadata = {
  title: "Resin Printer",
  description:
    "Upload your 3D model for high-detail photopolymer resin printing at Susi Labs.",
  alternates: {
    canonical: "/resin",
  },
};

export default function ResinStudioPage() {
  return (
    <PrintStudioClient
      forcedPrinterId="susi-resin-8k"
      initialMaterialId="resin-8k-standard"
    />
  );
}
