"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Layers, Pause, Play } from "lucide-react";
import { EditorialArtwork } from "@/components/EditorialArtwork";

const HeroLampshadeCanvas = dynamic(
  () => import("@/components/HeroLampshadeCanvas"),
  {
    ssr: false,
    loading: () => null,
  }
);

const TOTAL_LAYERS = 720; // 144 mm at 0.20 mm layer height
const TOTAL_HEIGHT_MM = 144;

export function HeroLampshadeSection() {
  const [layerMode, setLayerMode] = useState(false);
  const [clipRatio, setClipRatio] = useState(1);
  const [autoRotate, setAutoRotate] = useState(true);
  const [webglSupported, setWebglSupported] = useState(true);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    // Respect prefers-reduced-motion
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setAutoRotate(false);
    }
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }
  }, []);

  const currentLayer = Math.max(1, Math.round(clipRatio * TOTAL_LAYERS));
  const currentHeightMm = (clipRatio * TOTAL_HEIGHT_MM).toFixed(1);

  const toggleLayerMode = () => {
    setLayerMode((prev) => {
      const next = !prev;
      if (next && clipRatio > 0.95) {
        setClipRatio(0.58);
      } else if (!next) {
        setClipRatio(1);
      }
      return next;
    });
  };

  return (
    <div className="relative flex flex-col border border-[#242424] bg-[#141414]">
      {/* Top quiet specimen header */}
      <div className="flex items-center justify-between border-b border-[#222222] px-4 py-3 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-block h-1.5 w-1.5 bg-[#FF641E]" aria-hidden="true" />
          <span className="font-mono uppercase tracking-[0.14em] text-[#A8A298]">
            Studio Sample · Folded Lampshade
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#767169]">
          {layerMode ? "Cross-section" : "128 × 128 × 144 mm"}
        </span>
      </div>

      {/* Interactive 3D Viewport with static poster fallback */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#141414] sm:aspect-[16/12] lg:aspect-[5/4]">
        {/* Static poster stays visible until WebGL canvas is ready, or permanently if WebGL is unavailable */}
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            webglSupported && canvasReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <EditorialArtwork variant="lampshade" />
        </div>

        {webglSupported && (
          <div className="absolute inset-0 cursor-grab active:cursor-grabbing">
            <HeroLampshadeCanvas
              clipRatio={clipRatio}
              autoRotate={autoRotate}
              onReady={() => setCanvasReady(true)}
            />
          </div>
        )}

        {/* Quiet bottom-left motion toggle & drag hint */}
        {webglSupported && canvasReady && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-[#A8A298]">
            <span className="bg-[#101010]/85 px-2.5 py-1 font-mono backdrop-blur-sm">
              Drag to orbit
            </span>
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              className="pointer-events-auto inline-flex items-center gap-1.5 border border-[#2A2A2A] bg-[#101010]/85 px-2.5 py-1 font-mono text-[11px] text-[#F6F3EC] transition-colors hover:border-[#3A3A3A]"
              aria-label={autoRotate ? "Pause turntable rotation" : "Resume turntable rotation"}
            >
              {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {autoRotate ? "Pause" : "Rotate"}
            </button>
          </div>
        )}
      </div>

      {/* Controls bar: "See the layers" scrubber + "Try this model" */}
      <div className="border-t border-[#222222] bg-[#121212] px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggleLayerMode}
            aria-expanded={layerMode}
            className={`inline-flex items-center gap-2 border px-3 py-1.5 text-xs font-medium transition-colors ${
              layerMode
                ? "border-[#FF641E] bg-[#FF641E] text-[#101010]"
                : "border-[#2D2D2D] bg-[#181818] text-[#F6F3EC] hover:border-[#444444]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            See the layers
          </button>

          <Link
            href="/print?sample=folded-lampshade"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F6F3EC] underline decoration-[#3A3A3A] underline-offset-4 transition-colors hover:text-[#FF641E] hover:decoration-[#FF641E]"
          >
            Try this model
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {layerMode && (
          <div className="mt-4 border-t border-[#222222] pt-3.5">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
              <span className="text-[#A8A298]">
                Cross-section · Visual cutaway
              </span>
              <span className="text-[#F6F3EC]">
                Z <span className="text-[#FF641E]">{currentHeightMm} mm</span> ·{" "}
                {currentLayer}/{TOTAL_LAYERS}
              </span>
            </div>
            <label htmlFor="hero-layer-scrub" className="sr-only">
              Scrub cross-section height from base to finished form
            </label>
            <input
              id="hero-layer-scrub"
              type="range"
              min={2}
              max={100}
              value={Math.round(clipRatio * 100)}
              onChange={(e) => setClipRatio(Number(e.target.value) / 100)}
              className="susi-range w-full"
            />
          </div>
        )}
      </div>
    </div>
  );
}
