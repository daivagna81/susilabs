import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { ClientsSection } from "@/components/ClientsSection";
import { HeroStudioSection } from "@/components/HeroStudioSection";

const CAPABILITIES = [
  {
    tag: "CAP_01 // FDM & HIGH-SPEED",
    badge: "±0.10MM",
    title: "Functional Prototyping",
    body: "Calibrated CoreXY and bedslinger units for snap-fit enclosures, robotics brackets & rigs (CoreXY recommended for taller prints).",
    specs: [
      { label: "KINEMATICS", value: "CoreXY & Bedslinger" },
      { label: "TALL GEOMETRIES", value: "CoreXY Suggested" },
      { label: "LAYER RESOLUTION", value: "0.08mm – 0.28mm" },
    ],
  },
  {
    tag: "CAP_02 // UP TO 8-COLOR",
    badge: "MULTI-MAT",
    title: "Multi-Color & Branded Prints",
    body: "Up to 8-color filament switching in a single job — ideal for embossed logos, architectural models, and custom collectibles.",
    specs: [
      { label: "COLOR CAPACITY", value: "Up to 8 Multi-Color" },
      { label: "SOLUBLE SUPPORTS", value: "PVA / Support PLA" },
      { label: "SURFACE FINISH", value: "Textured PEI / Smooth" },
    ],
  },
  {
    tag: "CAP_03 // BATCH FARM",
    badge: "ZERO MOQ",
    title: "Bridge Manufacturing",
    body: "Skip ₹5L+ injection-molding tooling and 8-week lead times. Parallel print farm with zero minimum order quantity.",
    specs: [
      { label: "DAILY OUTPUT", value: "18–30 Parts / Day (6 Units)" },
      { label: "BATCH FLEXIBILITY", value: "1 to 250+ Units (Zero MOQ)" },
      { label: "POST-PROCESSING", value: "Heat-Set Brass Inserts" },
    ],
  },
  {
    tag: "CAP_04 // CAD & DFM LAB",
    badge: "STEP / F3D",
    title: "3D CAD & Reverse Eng.",
    body: "Snapped OEM part or chaotic 2 AM napkin doodle? MOhit Suthar & team turn broken tragedies into production-ready 3D CAD.",
    specs: [
      { label: "DELIVERABLES", value: ".STEP, .STL, .3MF" },
      { label: "OPTIMIZATION", value: "Topology & Infill Tuning" },
      { label: "CONSULTATION", value: "Direct Engineer Review" },
    ],
  },
];

export default function HomePage() {
  return (
    <div className="bg-[#101010] text-[#F6F3EC]">
      {/* Architectural studio hero with 2D quarter-circle dial & live machine specs */}
      <HeroStudioSection />

      {/* Clients & Partners (anchored at /#clients) */}
      <ClientsSection />

      {/* Capabilities Grid */}
      <section className="border-t border-[#222222] bg-[#0B0B0C]">
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 lg:py-24">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {CAPABILITIES.map((cap) => (
              <article
                key={cap.tag}
                className="flex flex-col justify-between border-t border-[#222226] pt-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FF641E]">
                      {cap.tag}
                    </span>
                    <span className="shrink-0 bg-[#F6F3EC] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#FF641E]">
                      {cap.badge}
                    </span>
                  </div>

                  <h3 className="mt-6 text-xl font-semibold tracking-[-0.02em] text-[#F6F3EC]">
                    {cap.title}
                  </h3>
                  <p className="mt-3.5 text-xs leading-relaxed text-[#9C978E]">
                    {cap.body}
                  </p>
                </div>

                <dl className="mt-8 space-y-2.5 border-t border-[#1D1D20] pt-5 text-[11px]">
                  {cap.specs.map((spec) => (
                    <div
                      key={spec.label}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#767169]">
                        {spec.label}
                      </dt>
                      <dd className="text-right font-medium text-[#E8E4DC]">
                        {spec.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Closing dual-path CTA */}
      <section className="border-t border-[#222222]">
        <div className="mx-auto max-w-[1380px] px-5 py-20 sm:px-8 lg:py-24">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <h2 className="text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">
                Ready when your file—or your idea—is.
              </h2>
              <p className="mt-3 max-w-lg text-base text-[#A8A298]">
                No account required. Inspect dimensions, price on studio
                profiles, or share an idea directly with our bench.
              </p>
            </div>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center lg:col-span-5 lg:justify-end">
              <Link
                href="/print"
                className="susi-primary-cta group inline-flex h-[50px] items-stretch border border-[#38383C] bg-[#161618] text-[#F6F3EC] transition-colors hover:border-[#FF641E]"
              >
                <span className="flex items-center px-5 text-sm font-semibold tracking-[-0.01em]">
                  Upload a model
                </span>
                <span className="flex w-[48px] items-center justify-center bg-[#FF641E] text-[#101010] transition-colors group-hover:bg-[#FF783B]">
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </Link>
              <Link
                href="/idea"
                className="group inline-flex items-center gap-2 py-2 text-sm text-[#D7D2C9] transition-colors hover:text-[#F6F3EC]"
              >
                <span className="border-b border-[#3A3A3A] pb-0.5 transition-colors group-hover:border-[#FF641E]">
                  Start with an idea
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#767169] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#FF641E]" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
