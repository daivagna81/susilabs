"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import type { MaterialSpec } from "@/config/materials";

export function MaterialsCatalogClient({
  initialMaterials,
}: {
  initialMaterials: MaterialSpec[];
}) {
  const [materials, setMaterials] = useState<MaterialSpec[]>(initialMaterials);

  useEffect(() => {
    fetch("/api/materials", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { materials?: MaterialSpec[] } | null) => {
        if (data?.materials && data.materials.length > 0) {
          setMaterials(data.materials);
        }
      })
      .catch(() => null);
  }, []);

  return (
    <div className="mt-14 space-y-16">
      {materials.map((mat) => {
        const displayedSwatches = mat.swatches.filter((s) => s.availableInStudio);
        return (
          <section
            key={mat.id}
            className="border-t border-[#262626] pt-10"
            aria-labelledby={`material-${mat.id}`}
          >
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs uppercase tracking-[0.16em] text-[#FF641E]">
                    {mat.code}
                  </span>
                  {mat.inventoryStatus === "development_sample" && (
                    <span className="border border-[#2E2E2E] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#A8A298]">
                      Development data · Pending shop confirmation
                    </span>
                  )}
                </div>

                <h2
                  id={`material-${mat.id}`}
                  className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-[#F6F3EC]"
                >
                  {mat.name}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#A8A298]">
                  {mat.summary}
                </p>

                <div className="mt-6 space-y-2 border-t border-[#222222] pt-4 font-mono text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-[#767169]">Thermal</span>
                    <span className="text-right text-[#F6F3EC]">
                      {mat.heatResistanceNote}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-[#767169]">Feel</span>
                    <span className="text-right text-[#F6F3EC]">
                      {mat.strengthProfile}
                    </span>
                  </div>
                </div>

                <div className="mt-7">
                  <Link
                    href={`/${mat.technology === "resin" ? "resin" : "print"}?material=${mat.id}&color=${mat.defaultSwatchId}`}
                    className="inline-flex h-11 items-center gap-2 bg-[#FF641E] px-5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF783B]"
                  >
                    Use this material
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="grid gap-8 sm:grid-cols-2 lg:col-span-8">
                <div>
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#767169]">
                    Everyday uses
                  </h3>
                  <ul className="mt-3 space-y-2 text-sm text-[#F6F3EC]">
                    {mat.everydayUses.map((use) => (
                      <li key={use} className="flex gap-2.5">
                        <span className="mt-2 h-1 w-1 shrink-0 bg-[#FF641E]" />
                        <span>{use}</span>
                      </li>
                    ))}
                  </ul>

                  <h3 className="mt-7 font-mono text-[11px] uppercase tracking-[0.16em] text-[#767169]">
                    Surface finish
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A8A298]">
                    {mat.finishDescription}
                  </p>
                </div>

                <div>
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#767169]">
                    Honest limitations
                  </h3>
                  <ul className="mt-3 space-y-2 text-sm text-[#A8A298]">
                    {mat.limitations.map((limit) => (
                      <li key={limit} className="flex gap-2.5">
                        <span className="mt-2 h-1 w-1 shrink-0 bg-[#555555]" />
                        <span>{limit}</span>
                      </li>
                    ))}
                  </ul>

                  <h3 className="mt-7 font-mono text-[11px] uppercase tracking-[0.16em] text-[#767169]">
                    Colour swatches
                  </h3>
                  {displayedSwatches.length === 0 ? (
                    <p className="mt-3 text-xs text-[#767169]">
                      Colours available on request.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {displayedSwatches.map((swatch) => (
                        <Link
                          key={swatch.id}
                          href={`/${mat.technology === "resin" ? "resin" : "print"}?material=${mat.id}&color=${swatch.id}`}
                          className="group flex items-center gap-2.5 border border-[#262626] bg-[#161616] p-2.5 transition-colors hover:border-[#FF641E]"
                        >
                          <span
                            className="h-5 w-5 shrink-0 border border-white/15"
                            style={{ backgroundColor: swatch.hex }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#F6F3EC]">
                              {swatch.name}
                            </p>
                            <p className="font-mono text-[10px] text-[#767169]">
                              {swatch.finish}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
