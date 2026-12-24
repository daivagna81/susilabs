"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useCallback, useState } from "react";
import {
  HERO_MACHINE_STATIONS,
  HeroPrinterPreview,
} from "@/components/HeroPrinterPreview";

export function HeroStudioSection() {
  const [stepCount, setStepCount] = useState(0);

  const stationIndex =
    ((stepCount % HERO_MACHINE_STATIONS.length) + HERO_MACHINE_STATIONS.length) %
    HERO_MACHINE_STATIONS.length;
  const activeStation = HERO_MACHINE_STATIONS[stationIndex] ?? HERO_MACHINE_STATIONS[0];

  const handleStep = useCallback((delta: number) => {
    setStepCount((prev) => prev + delta);
  }, []);

  const handleJump = useCallback((targetIdx: number) => {
    setStepCount((prev) => {
      const currIdx =
        ((prev % HERO_MACHINE_STATIONS.length) + HERO_MACHINE_STATIONS.length) %
        HERO_MACHINE_STATIONS.length;
      let diff = targetIdx - currIdx;
      if (diff > 2) diff -= HERO_MACHINE_STATIONS.length;
      if (diff < -2) diff += HERO_MACHINE_STATIONS.length;
      return prev + diff;
    });
  }, []);

  return (
    <section className="relative overflow-hidden">
      {/* Subtle technical drafting grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage:
            "radial-gradient(ellipse 85% 75% at 50% 35%, black 35%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 85% 75% at 50% 35%, black 35%, transparent 100%)",
        }}
      />

      <div className="relative mx-auto max-w-[1380px] px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:pb-24 lg:pt-16">
        {/* Quiet studio telemetry rail */}
        <div className="mb-10 flex flex-wrap items-center justify-between gap-3 border-b border-[#202022] pb-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#767169]">
          <div className="flex items-center gap-2.5 text-[#A8A298]">
            <span className="h-1.5 w-1.5 bg-[#FF641E]" aria-hidden="true" />
            <span>Susi Labs · Independent Digital Fabrication Studio</span>
          </div>
          <span className="hidden sm:inline">
            3D PRINTER · RESIN PRINTER · LASER · MILLING
          </span>
        </div>

        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6">
            <h1 className="text-[48px] font-semibold leading-[0.98] tracking-[-0.035em] text-[#F6F3EC] sm:text-[64px] lg:text-[76px]">
              Your file.
              <br />
              <span className="text-[#A8A298]">Our machines.</span>
            </h1>

            <p className="mt-7 max-w-md border-l border-[#FF641E]/70 pl-4 text-base leading-relaxed text-[#B7B2A8] sm:text-[17px]">
              3D printing, resin, laser cutting, and CNC milling—upload a file
              for a real studio estimate, or share an idea and we&apos;ll
              engineer the part with you.
            </p>

            {/* Bespoke industrial studio actions */}
            <div className="mt-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
              <Link
                href="/print"
                className="group inline-flex h-[52px] items-stretch border border-[#F4F0E8] bg-[#F4F0E8] text-[#101010] transition-colors hover:border-[#FF641E]"
              >
                <span className="flex items-center px-5 text-sm font-semibold tracking-[-0.01em]">
                  Upload a model
                </span>
                <span className="flex w-[50px] items-center justify-center bg-[#FF641E] text-[#101010] transition-colors group-hover:bg-[#FF783B]">
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </Link>

              <Link
                href="/idea"
                className="group inline-flex items-center gap-3 py-2 text-sm text-[#D7D2C9] transition-colors hover:text-[#F6F3EC]"
              >
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169] transition-colors group-hover:text-[#FF641E]">
                  02 /
                </span>
                <span className="border-b border-[#3A3A3A] pb-0.5 transition-colors group-hover:border-[#FF641E]">
                  Start with an idea
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#767169] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#FF641E]" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroPrinterPreview
              stepCount={stepCount}
              onStep={handleStep}
              onJump={handleJump}
            />
          </div>
        </div>

        {/* Dynamic 4-cell architectural spec bar — updates live as you scroll the machine dial! */}
        <div className="mt-14 grid grid-cols-2 border border-[#222224] bg-[#131315]/70 sm:grid-cols-4">
          {activeStation.specs.map((spec, i) => (
            <div
              key={`${activeStation.id}-${spec.label}`}
              className={`p-4 sm:p-5 ${
                i % 2 === 1 ? "border-l border-[#222224]" : ""
              } ${i >= 2 ? "border-t border-[#222224] sm:border-t-0" : ""} ${
                i > 0 ? "sm:border-l sm:border-[#222224]" : ""
              }`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
                <span className="mr-1.5 text-[#FF641E]">{spec.index}</span>
                {spec.label}
              </p>
              <p className="mt-2 text-sm font-medium text-[#F6F3EC]">
                {spec.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
