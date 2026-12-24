import type { Metadata } from "next";
import { PrintStudioClient } from "@/components/PrintStudioClient";

export const metadata: Metadata = {
  title: "Print Studio",
  description:
    "Upload a binary or ASCII STL model, inspect dimensions in 3D, and get a real OrcaSlicer print estimate from Susi Labs.",
  alternates: {
    canonical: "/print",
  },
};

export default function PrintStudioPage() {
  return <PrintStudioClient />;
}
