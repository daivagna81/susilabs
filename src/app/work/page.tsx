import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WORK_ITEMS } from "@/config/work";
import { EditorialArtwork } from "@/components/EditorialArtwork";

export const metadata: Metadata = {
  title: "Work",
  description:
    "Editorial gallery of custom pieces, awards, prototypes, and functional parts produced and studied at Susi Labs.",
  alternates: {
    canonical: "/work",
  },
};

export default function WorkPage() {
  return (
    <div className="mx-auto max-w-[1380px] px-5 py-14 sm:px-8 lg:py-20">
      <div className="max-w-2xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#767169]">
          Archive &amp; Studies
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-5xl">
          Work
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#A8A298]">
          Custom pieces, awards and mementos, prototypes, and functional parts.
          Internal studio samples are explicitly labelled so you always know
          what is an in-house study versus commissioned client work.
        </p>
      </div>

      <div className="mt-14 space-y-20">
        {WORK_ITEMS.map((item, idx) => {
          const isReversed = idx % 2 === 1;
          return (
            <article
              key={item.id}
              className="grid items-start gap-8 border-t border-[#242424] pt-10 lg:grid-cols-12 lg:gap-12"
            >
              <div
                className={`lg:col-span-7 ${isReversed ? "lg:order-2" : ""}`}
              >
                <div className="aspect-[16/11] overflow-hidden border border-[#242424] bg-[#151515]">
                  <EditorialArtwork variant={item.artworkVariant} />
                </div>
              </div>

              <div
                className={`flex flex-col justify-between lg:col-span-5 ${
                  isReversed ? "lg:order-1" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.14em]">
                    <span className="text-[#FF641E]">{item.category}</span>
                    <span className="text-[#3A3A3A]">/</span>
                    <span className="text-[#A8A298]">
                      {item.kind === "studio_sample"
                        ? "Studio Sample"
                        : "Client Work"}
                    </span>
                  </div>

                  <h2 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-[#F6F3EC]">
                    {item.title}
                  </h2>

                  <p className="mt-4 text-sm leading-relaxed text-[#A8A298]">
                    {item.story}
                  </p>

                  <dl className="mt-7 space-y-3 border-t border-[#222222] pt-5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#767169]">Material</dt>
                      <dd className="text-right text-[#F6F3EC]">
                        {item.materialLabel}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#767169]">Finish</dt>
                      <dd className="text-right text-[#F6F3EC]">
                        {item.finish}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#767169]">Dimensions</dt>
                      <dd className="text-right font-mono text-xs text-[#F6F3EC]">
                        {item.dimensionsMm}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-8 flex flex-wrap gap-4">
                  {item.studioSampleId ? (
                    <Link
                      href={`/print?sample=${item.studioSampleId}`}
                      className="inline-flex h-10 items-center gap-1.5 bg-[#FF641E] px-4 text-xs font-semibold text-[#101010] hover:bg-[#FF783B]"
                    >
                      Inspect in Print Studio
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <Link
                      href={`/print?material=${item.materialId}`}
                      className="inline-flex h-10 items-center gap-1.5 border border-[#323232] px-4 text-xs font-medium text-[#F6F3EC] hover:border-[#F6F3EC]"
                    >
                      Print in this material
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
