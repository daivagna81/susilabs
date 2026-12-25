import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "CNC Milling",
  description:
    "Precision 3-axis CNC milling for 6061 aluminum, brass, Delrin/POM, and carbon-fiber plates at Susi Labs.",
  alternates: {
    canonical: "/milling",
  },
};

const MILL_SPECS = [
  { label: "Machining Accuracy", value: "±0.05 mm" },
  { label: "Stock Materials", value: "6061 Aluminum · Brass · Delrin · Carbon" },
  { label: "File Formats", value: ".STEP · .IGES · .F3D · .DXF" },
  { label: "Batch Size", value: "1 to 100+ precision parts" },
];

export default function CncMillingPage() {
  return (
    <div className="bg-[#101010] text-[#F6F3EC]">
      <section className="mx-auto max-w-[1380px] px-5 pb-14 pt-6 sm:px-8 sm:pt-8 lg:min-h-[calc(100dvh-64px)] lg:pb-20 lg:pt-8">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF641E]">
            04 // 3-Axis CNC Milling
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-5xl">
            Machined metal &amp; engineering plastics.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[#A8A298]">
            Upload your STEP or Fusion 360 files for custom aluminum robotics
            plates, machined heatsinks, precision Delrin fixtures, and carbon
            fiber airframes—reviewed directly by our bench engineers.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/idea?service=cnc-milling"
              className="susi-primary-cta group inline-flex h-[50px] items-stretch border border-[#38383C] bg-[#161618] text-[#F6F3EC] transition-colors hover:border-[#FF641E]"
            >
              <span className="flex items-center px-5 text-sm font-semibold">
                Request CNC quote
              </span>
              <span className="flex w-[48px] items-center justify-center bg-[#FF641E] text-[#101010]">
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-2 border border-[#222224] bg-[#141416] sm:grid-cols-4">
          {MILL_SPECS.map((s, i) => (
            <div
              key={s.label}
              className={`p-5 ${i > 0 ? "border-t border-[#222224] sm:border-l sm:border-t-0" : ""}`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#767169]">
                {s.label}
              </p>
              <p className="mt-2 text-sm font-medium text-[#F6F3EC]">{s.value}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
