"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { HeroMachineMode } from "@/components/HeroPrinterCanvas";
import { useTheme } from "@/components/ThemeProvider";

const HeroPrinterCanvas = dynamic(
  () => import("@/components/HeroPrinterCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-transparent">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5E5A54]">
          Loading studio dial…
        </span>
      </div>
    ),
  }
);

export interface MachineSpecCell {
  index: string;
  label: string;
  value: string;
}

export interface MachineStation {
  id: HeroMachineMode;
  code: string;
  shortLabel: string;
  statusLine: string;
  ctaLabel: string;
  href: string;
  specs: MachineSpecCell[];
}

export const HERO_MACHINE_STATIONS: MachineStation[] = [
  {
    id: "fdm",
    code: "01",
    shortLabel: "3D Printer",
    statusLine: "3D Printer · Slate Ash · 0.20 mm",
    ctaLabel: "Open 3D Printer",
    href: "/print",
    specs: [
      { index: "01", label: "Build Volume", value: "256 × 256 × 256 mm" },
      { index: "02", label: "Layer Precision", value: "0.12 – 0.28 mm" },
      { index: "03", label: "Materials", value: "PLA · PETG · PETG-HS · ABS · ASA · TPU" },
      { index: "04", label: "Dispatch", value: "Pan-India Delivery" },
    ],
  },
  {
    id: "resin",
    code: "02",
    shortLabel: "Resin Printer",
    statusLine: "Resin Printer · 405 nm UV · 50 µm",
    ctaLabel: "Open Resin Printer",
    href: "/resin",
    specs: [
      { index: "01", label: "Build Volume", value: "218 × 123 × 235 mm" },
      { index: "02", label: "Layer Precision", value: "0.03 – 0.10 mm (22 µm XY)" },
      { index: "03", label: "Materials", value: "Standard Resin · Tough Resin" },
      { index: "04", label: "Post-Processing", value: "UV Washed & Cured · Pan-India" },
    ],
  },
  {
    id: "laser",
    code: "03",
    shortLabel: "Laser",
    statusLine: "Laser Cutting · ±0.05 mm Kerf",
    ctaLabel: "Laser Cutting",
    href: "/laser",
    specs: [
      { index: "01", label: "Cutting Area", value: "600 × 400 mm Flatbed" },
      { index: "02", label: "Kerf Precision", value: "±0.05 mm" },
      { index: "03", label: "Materials", value: "Acrylic · Plywood · MDF · Leather" },
      { index: "04", label: "File Formats", value: ".DXF · .SVG · .AI · .PDF" },
    ],
  },
  {
    id: "milling",
    code: "04",
    shortLabel: "Milling",
    statusLine: "Milling Machine · 3-Axis CNC",
    ctaLabel: "Milling Machine",
    href: "/milling",
    specs: [
      { index: "01", label: "Work Envelope", value: "300 × 200 × 80 mm (3-Axis)" },
      { index: "02", label: "Tolerance", value: "±0.05 mm" },
      { index: "03", label: "Materials", value: "6061 Aluminum · Brass · Delrin · Carbon" },
      { index: "04", label: "File Formats", value: ".STEP · .IGES · .F3D · .DXF" },
    ],
  },
];

// Spring-damper parameters for tactile rotary scroll wheel physics:
// omega ≈ 8.2 rad/s, damping ratio ≈ 0.80 -> buttery ~620ms turn with subtle mechanical detent settle
const SPRING_STIFFNESS = 68;
const SPRING_DAMPING = 13.2;

// 2D Circular Wheel SVG Geometry (440x440 wheel; only the top ~90° quarter arc peeks into the 84px window!)
const WHEEL_SIZE = 440;
const WHEEL_CX = 220;
const WHEEL_CY = 220;
const WHEEL_OUTER_R = 212;
const WHEEL_LABEL_R = 166;

// Precomputed 120 knurled rim ticks (every 3°) for unmistakable rolling motion
const KNURL_TICKS = Array.from({ length: 120 }).map((_, i) => ({
  angle: i * 3,
  isCardinal: i % 30 === 0, // 0°, 90°, 180°, 270°
  isHalfStep: i % 30 === 15, // 45°, 135°, 225°, 315°
  isMedium: i % 5 === 0, // every 15°
}));

// 12 radial mechanical spokes (every 30°) so wheel rotation reads clearly in peripheral vision
const WHEEL_SPOKES = Array.from({ length: 12 }).map((_, i) => i * 30);

// 4 mid-arc vernier degree landmarks between stations (45°, 135°, 225°, 315°)
const MID_DEGREE_MARKS = [
  { angle: 45, text: "045°" },
  { angle: 135, text: "135°" },
  { angle: 225, text: "225°" },
  { angle: 315, text: "315°" },
];

interface HeroPrinterPreviewProps {
  stepCount: number;
  onStep: (delta: number) => void;
  onJump: (targetIndex: number) => void;
}

export function HeroPrinterPreview({
  stepCount,
  onStep,
  onJump,
}: HeroPrinterPreviewProps) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const labelArcId = useId();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const wheelSvgRef = useRef<SVGSVGElement | null>(null);
  const velocityGlowRef = useRef<HTMLDivElement | null>(null);

  // Frame-locked shared rotation angle (radians) read by BOTH the 2D SVG wheel AND the 3D machine canvas!
  const sharedAngleRef = useRef<number>(-stepCount * (Math.PI / 2));
  const springVelRef = useRef<number>(0);
  const targetAngleRef = useRef<number>(-stepCount * (Math.PI / 2));

  // Dragging state for physically spinning the 2D wheel with mouse/touch
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startAngle: number;
    moved: boolean;
  }>({ active: false, startX: 0, startAngle: 0, moved: false });

  // Wheel gesture accumulator so both notched mice and smooth trackpads spin reliably
  const wheelAccumRef = useRef<number>(0);
  const lastWheelStepTsRef = useRef<number>(0);

  const [webglSupported, setWebglSupported] = useState(true);
  const [isInView, setIsInView] = useState(true);

  const stationIndex =
    ((stepCount % HERO_MACHINE_STATIONS.length) + HERO_MACHINE_STATIONS.length) %
    HERO_MACHINE_STATIONS.length;
  const activeStation = HERO_MACHINE_STATIONS[stationIndex] ?? HERO_MACHINE_STATIONS[0];

  // Keep targetAngleRef synchronized whenever stepCount changes
  useEffect(() => {
    targetAngleRef.current = -stepCount * (Math.PI / 2);
  }, [stepCount]);

  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      if (!c.getContext("webgl2") && !c.getContext("webgl")) {
        setWebglSupported(false);
      }
    } catch {
      setWebglSupported(false);
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Dedicated 60-120fps requestAnimationFrame spring-damper loop driving the 2D SVG wheel
  // AND feeding sharedAngleRef directly into HeroPrinterCanvas (immune to CSS transition quirks!)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!dragStateRef.current.active) {
        const target = targetAngleRef.current;
        const curr = sharedAngleRef.current;
        const diff = target - curr;
        const vel = springVelRef.current;

        if (Math.abs(diff) > 0.00035 || Math.abs(vel) > 0.0005) {
          // Semi-implicit Euler integration in substeps for rock-solid spring stability
          const substeps = 2;
          const subDt = dt / substeps;
          let a = curr;
          let v = vel;
          for (let s = 0; s < substeps; s++) {
            const acc = SPRING_STIFFNESS * (target - a) - SPRING_DAMPING * v;
            v += acc * subDt;
            a += v * subDt;
          }
          sharedAngleRef.current = a;
          springVelRef.current = v;
        } else {
          sharedAngleRef.current = target;
          springVelRef.current = 0;
        }
      }

      const deg = (sharedAngleRef.current * 180) / Math.PI;
      if (wheelSvgRef.current) {
        wheelSvgRef.current.style.transform = `rotate(${deg.toFixed(3)}deg)`;
      }
      if (velocityGlowRef.current) {
        const speedNorm = Math.min(1, Math.abs(springVelRef.current) / 4.2);
        velocityGlowRef.current.style.opacity = (0.18 + speedNorm * 0.82).toFixed(2);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Scroll anywhere inside the framed machine area to spin the 2D wheel + 3D machines
  useEffect(() => {
    const areaEl = containerRef.current;
    if (!areaEl) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rawDelta =
        Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(rawDelta) < 2) return;

      const now = performance.now();
      // Reset stale partial trackpad gesture if user paused
      if (now - lastWheelStepTsRef.current > 360) {
        wheelAccumRef.current = 0;
      }

      wheelAccumRef.current += rawDelta;

      // Cooldown prevents 1 mouse wheel notch from double-firing, while allowing fluid continuous spinning
      if (Math.abs(wheelAccumRef.current) >= 36 && now - lastWheelStepTsRef.current >= 190) {
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        lastWheelStepTsRef.current = now;
        // Inject a crisp initial angular impulse so the wheel feels immediately responsive to your finger
        springVelRef.current -= dir * 1.4;
        onStep(dir);
      }
    };

    areaEl.addEventListener("wheel", onWheel, { passive: false });
    return () => areaEl.removeEventListener("wheel", onWheel);
  }, [onStep]);

  // Direct mouse / touch drag on the 2D quarter-circle wheel
  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startAngle: sharedAngleRef.current,
      moved: false,
    };
    springVelRef.current = 0;
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 4) {
      dragStateRef.current.moved = true;
    }
    // Map horizontal drag directly onto radians along the circular arc (1:1 tactile scrub!)
    sharedAngleRef.current = dragStateRef.current.startAngle + dx / WHEEL_OUTER_R;
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const wasDrag = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    if (!wasDrag) {
      // Plain click on the wheel steps forward (or backward if clicking left half)
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      onStep(clickX < rect.width * 0.4 ? -1 : 1);
      return;
    }

    // Snap smoothly to whichever station step the dragged wheel is closest to
    const snappedStep = Math.round(-sharedAngleRef.current / (Math.PI / 2));
    const delta = snappedStep - stepCount;
    if (delta !== 0) {
      onStep(delta);
    }
  };

  if (!webglSupported) return null;

  // Curved clockwise arc path along the top of the 2D wheel for each station label
  // Spanning ±36° around 12 o'clock at radius WHEEL_LABEL_R = 176
  const arcHalfRad = (36 * Math.PI) / 180;
  const arcX1 = WHEEL_CX - WHEEL_LABEL_R * Math.sin(arcHalfRad);
  const arcY1 = WHEEL_CY - WHEEL_LABEL_R * Math.cos(arcHalfRad);
  const arcX2 = WHEEL_CX + WHEEL_LABEL_R * Math.sin(arcHalfRad);
  const arcY2 = WHEEL_CY - WHEEL_LABEL_R * Math.cos(arcHalfRad);
  const labelArcD = `M ${arcX1.toFixed(2)} ${arcY1.toFixed(2)} A ${WHEEL_LABEL_R} ${WHEEL_LABEL_R} 0 0 1 ${arcX2.toFixed(2)} ${arcY2.toFixed(2)}`;

  const dialFaceFill = isLight ? "#ECE1CE" : "#18181B";
  const dialInnerFill = isLight ? "#E2D5BE" : "#131316";
  const inkStroke = isLight ? "#191714" : "#F6F3EC";

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="group"
      aria-label="Machine circular dial — scroll or drag the 2D wheel to switch between 3D Printer, Resin Printer, Laser, and Milling"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          onStep(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          onStep(-1);
        }
      }}
      className="group relative flex aspect-[4/3] w-full flex-col overflow-hidden border border-[#222226] bg-[#101010]/65 transition-colors duration-300 hover:border-[#35353A] sm:aspect-[6/5] lg:aspect-auto lg:h-[clamp(420px,62dvh,520px)]"
    >
      {/* Architectural corner registration brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3 z-10 h-3.5 w-3.5 border-l border-t border-[#FF641E]/70 transition-colors group-hover:border-[#FF641E]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-3 z-10 h-3.5 w-3.5 border-r border-t border-white/20 transition-colors group-hover:border-white/50"
      />

      {/* Top live status & machine enter CTA */}
      <div className="pointer-events-none absolute inset-x-4 top-3.5 z-20 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 bg-[#101010]/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A8A298] backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF641E]" />
          {activeStation.statusLine}
        </span>

        <Link
          href={activeStation.href}
          className="pointer-events-auto inline-flex items-center gap-1 border border-white/15 bg-[#101010]/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E5E2DB] backdrop-blur-sm transition-colors hover:border-[#FF641E] hover:text-[#FF641E]"
        >
          {activeStation.ctaLabel}
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      {/* Live 3D Machine Viewport — frame-locked to sharedAngleRef so it sweeps in unison with the 2D wheel! */}
      <Link
        href={activeStation.href}
        aria-label={activeStation.ctaLabel}
        className="block flex-1 pb-1 pt-5"
      >
        <HeroPrinterCanvas
          stepCount={stepCount}
          sharedAngleRef={sharedAngleRef}
          isActive={isInView}
        />
      </Link>

      {/* 2D Quarter-Circle Mechanical Scroll Wheel Window (strictly shows the top ~90° quarter arc!) */}
      <div
        onPointerDown={handleWheelPointerDown}
        onPointerMove={handleWheelPointerMove}
        onPointerUp={handleWheelPointerUp}
        onPointerCancel={handleWheelPointerUp}
        title="Scroll or drag the wheel to spin between machines"
        className="relative z-20 h-[84px] cursor-grab select-none overflow-hidden border-t border-[#222226] bg-[#141416]/95 backdrop-blur-md active:cursor-grabbing"
      >
        {/* Fixed center signal-orange precision index pointer triangle + dynamic glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 z-30 flex -translate-x-1/2 flex-col items-center"
        >
          <svg width="12" height="9" viewBox="0 0 14 10" className="block">
            <polygon points="7,9 1,0 13,0" fill="#FF641E" />
          </svg>
          <div
            ref={velocityGlowRef}
            className="h-3.5 w-[1.5px] bg-[#FF641E]"
            style={{ opacity: 0.4 }}
          />
        </div>

        {/* Left & right soft edge vignette so the quarter-circle rim fades cleanly at ±45° */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-16"
          style={{
            background: isLight
              ? "linear-gradient(to right, rgba(242,233,216,0.96), transparent)"
              : "linear-gradient(to right, rgba(20,20,22,0.92), transparent)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16"
          style={{
            background: isLight
              ? "linear-gradient(to left, rgba(242,233,216,0.96), transparent)"
              : "linear-gradient(to left, rgba(20,20,22,0.92), transparent)",
          }}
        />

        {/* Rotating 2D Circular Wheel — positioned so ONLY the top ~90° quarter circle peeks inside the 84px window! */}
        <div
          className="pointer-events-none absolute left-1/2 top-[9px] -translate-x-1/2"
          style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
        >
          <svg
            ref={wheelSvgRef}
            width={WHEEL_SIZE}
            height={WHEEL_SIZE}
            viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
            className="block h-full w-full will-change-transform"
            style={{
              transformOrigin: "50% 50%",
            }}
          >
            <defs>
              <path id={labelArcId} d={labelArcD} fill="none" />
            </defs>

            {/* Machined 2D circular wheel body */}
            <circle
              cx={WHEEL_CX}
              cy={WHEEL_CY}
              r={WHEEL_OUTER_R}
              fill={dialFaceFill}
              stroke={inkStroke}
              strokeOpacity={isLight ? 0.28 : 0.3}
              strokeWidth="1.5"
            />

            {/* Inner recessed dial track */}
            <circle
              cx={WHEEL_CX}
              cy={WHEEL_CY}
              r={181}
              fill={dialInnerFill}
              stroke={inkStroke}
              strokeOpacity={isLight ? 0.14 : 0.15}
              strokeWidth="1"
            />
            <circle
              cx={WHEEL_CX}
              cy={WHEEL_CY}
              r={152}
              fill="none"
              stroke={inkStroke}
              strokeOpacity={isLight ? 0.16 : 0.16}
              strokeWidth="1"
              strokeDasharray="3 5"
            />

            {/* 12 radial precision spokes — makes circular rotational spin immediately legible! */}
            {WHEEL_SPOKES.map((angle) => (
              <line
                key={`spoke-${angle}`}
                x1={WHEEL_CX}
                y1={WHEEL_CY - 181}
                x2={WHEEL_CX}
                y2={WHEEL_CY - 152}
                stroke={inkStroke}
                strokeOpacity={angle % 90 === 0 ? 0.34 : 0.16}
                strokeWidth={angle % 90 === 0 ? 1.5 : 1}
                transform={`rotate(${angle} ${WHEEL_CX} ${WHEEL_CY})`}
              />
            ))}

            {/* 120 perimeter knurled scroll-wheel teeth (every 3°) */}
            {KNURL_TICKS.map(({ angle, isCardinal, isHalfStep, isMedium }) => {
              const tickLen = isCardinal
                ? 20
                : isHalfStep
                  ? 14
                  : isMedium
                    ? 10
                    : 5;
              return (
                <line
                  key={`tick-${angle}`}
                  x1={WHEEL_CX}
                  y1={WHEEL_CY - WHEEL_OUTER_R + 2}
                  x2={WHEEL_CX}
                  y2={WHEEL_CY - WHEEL_OUTER_R + 2 + tickLen}
                  stroke={isCardinal ? "#FF641E" : inkStroke}
                  strokeOpacity={
                    isCardinal
                      ? 1
                      : isHalfStep
                        ? 0.62
                        : isMedium
                          ? 0.42
                          : 0.2
                  }
                  strokeWidth={isCardinal ? 2.4 : isHalfStep ? 1.5 : 1}
                  transform={`rotate(${angle} ${WHEEL_CX} ${WHEEL_CY})`}
                />
              );
            })}

            {/* Mid-arc vernier degree landmarks (45° / 135° / 225° / 315°) visible sweeping across the quarter arc */}
            {MID_DEGREE_MARKS.map(({ angle, text }) => (
              <text
                key={`deg-${angle}`}
                x={WHEEL_CX}
                y={WHEEL_CY - 183}
                textAnchor="middle"
                fill={inkStroke}
                fillOpacity={0.44}
                fontSize="8"
                fontFamily="var(--font-mono), monospace"
                letterSpacing="1.2"
                transform={`rotate(${angle} ${WHEEL_CX} ${WHEEL_CY})`}
              >
                {text}
              </text>
            ))}

            {/* 4 curved station labels riding directly along the circular 2D wheel */}
            {HERO_MACHINE_STATIONS.map((st, idx) => {
              const isSelected = idx === stationIndex;
              return (
                <g
                  key={st.id}
                  transform={`rotate(${idx * 90} ${WHEEL_CX} ${WHEEL_CY})`}
                >
                  {/* Small cardinal signal dot above active label */}
                  <circle
                    cx={WHEEL_CX}
                    cy={WHEEL_CY - 186}
                    r={isSelected ? 2.4 : 1.7}
                    fill="#FF641E"
                    fillOpacity={isSelected ? 1 : 0.45}
                  />
                  <text
                    fill={isSelected ? "#FF641E" : inkStroke}
                    fillOpacity={isSelected ? 1 : 0.68}
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono), monospace"
                    letterSpacing="2"
                  >
                    <textPath
                      href={`#${labelArcId}`}
                      startOffset="50%"
                      textAnchor="middle"
                    >
                      {`${st.code} · ${st.shortLabel.toUpperCase()}`}
                    </textPath>
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Subtle corner cue + clickable station micro-dots */}
        <div className="pointer-events-none absolute inset-x-3.5 bottom-2 z-30 flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#767169]">
            Scroll / Drag
          </span>
          <div className="pointer-events-auto flex items-center gap-1.5">
            {HERO_MACHINE_STATIONS.map((st, idx) => (
              <button
                key={`dot-${st.id}`}
                type="button"
                aria-label={`Select ${st.shortLabel}`}
                aria-pressed={idx === stationIndex}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onJump(idx);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stationIndex
                    ? "w-4 bg-[#FF641E]"
                    : "w-1.5 bg-white/20 hover:bg-[#FF641E]/60"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
