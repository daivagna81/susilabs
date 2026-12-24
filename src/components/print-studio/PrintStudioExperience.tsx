"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { getStudioMaterials, MaterialSpec } from "@/config/materials";
import {
  ALLOWED_INFILL_PERCENTS,
  ALLOWED_SUPPORT_MODES,
  getDefaultPrinter,
  getEnabledQualities,
  getPrinterById,
  QualityTierId,
  SupportMode,
} from "@/config/printers";
import { siteConfig } from "@/config/site";
import {
  ModelTransform,
  PriceBreakdown,
  SliceJobStatus,
  SliceMetrics,
  SliceOptions,
} from "@/lib/db";
import { formatINR } from "@/lib/pricingEngine";
import {
  createStudioSampleGeometry,
  geometryToBinarySTL,
  STUDIO_SAMPLES,
  StudioSampleId,
} from "@/lib/sampleModels";
import { ParsedSTLResult, parseSTLArrayBuffer } from "@/lib/stlParser";
import type { SlicedPreviewPayload } from "@/components/PrintStudioViewport";
import {
  createHelixShadeGeometry,
} from "./helixShade";
import {
  createDefaultDemoGeometry,
  DEFAULT_DEMO_FILE_NAME,
  DEFAULT_DEMO_HEIGHT_MM,
  DEFAULT_DEMO_MODEL_NAME,
  DEFAULT_DEMO_SCALE,
  DEFAULT_DEMO_SPEED,
  DEFAULT_DEMO_TOTAL_LAYERS,
  loadDefaultDemoSTLBuffer,
} from "./defaultDemoModel";
import { compileOrcaToolpath, CompiledToolpath } from "./toolpathPlayer";
import { MM_TO_WORLD } from "./Indx8ToolMachine";
import type { PlaybackTelemetry } from "./PrintStudioScene";
import { STUDIO_BAYS, STUDIO_ENVIRONMENT_MODE } from "@/config/studioScene";

const PrintStudioScene = dynamic(() => import("./PrintStudioScene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#09090B]">
      <span className="font-mono text-xs tracking-[0.14em] text-[#767169]">
        PREPARING STUDIO CHAMBER…
      </span>
    </div>
  ),
});

interface StudioStatusResponse {
  slicerReady: boolean;
  presetsReady: boolean;
  productionRatesConfirmed: boolean;
  missingComponents: string[];
  manualReviewBatchThreshold: number;
  machineRatePerHourPaise?: number;
  shippingIncluded: boolean;
  taxIncluded: boolean;
  taxNote: string;
}

export interface PrintStudioClientProps {
  /** Locks this studio instance to a specific printer ("susi-corexy-256" on /print, "susi-resin-8k" on /resin) */
  forcedPrinterId?: string;
  initialSample?: string;
  initialMaterialId?: string;
  initialColorId?: string;
}

const DEFAULT_TRANSFORM: ModelTransform = {
  scale: 1,
  rotationX: 0,
  rotationY: 0,
  rotationZ: 0,
  unitFactor: 1,
};

const PLAYBACK_SPEEDS = [0.5, 1, 2, 4, 10] as const;

const JOB_STATUS_LABELS: Record<SliceJobStatus, string> = {
  queued: "Queued",
  checking_model: "Checking model",
  slicing: "Slicing",
  preparing_preview: "Preparing preview",
  completed: "Sliced",
  failed: "Slicing failed",
  cancelled: "Cancelled",
};

const INITIAL_DEMO_PROGRESS = 0.42;

function stripStlExtension(name: string): string {
  return name.replace(/\.stl$/i, "");
}

export function PrintStudioExperience({
  forcedPrinterId,
  initialSample,
  initialMaterialId,
  initialColorId,
}: PrintStudioClientProps) {
  const [studioMaterials, setStudioMaterials] = useState<MaterialSpec[]>(() =>
    getStudioMaterials()
  );
  const printer = useMemo(
    () => (forcedPrinterId ? getPrinterById(forcedPrinterId) : getDefaultPrinter()),
    [forcedPrinterId]
  );
  const enabledQualities = useMemo(() => getEnabledQualities(printer), [printer]);

  const printerMaterials = useMemo(() => {
    const filtered = studioMaterials.filter((m) =>
      printer.supportedMaterialIds.includes(m.id)
    );
    return filtered.length > 0 ? filtered : studioMaterials;
  }, [studioMaterials, printer]);

  const defaultMat =
    printerMaterials.find((m) => m.id === initialMaterialId) ?? printerMaterials[0];
  const defaultAvailableSwatches = defaultMat.swatches.filter(
    (s) => s.availableInStudio
  );
  const defaultColor =
    defaultAvailableSwatches.find((s) => s.id === initialColorId) ??
    defaultAvailableSwatches.find((s) => s.id === defaultMat.defaultSwatchId) ??
    defaultAvailableSwatches[0] ??
    defaultMat.swatches[0];

  const runwayRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const verticalSliderRef = useRef<HTMLDivElement | null>(null);

  // Scroll-driven immersive state: 0 = 4-printer workbench overview, 1 = focused printer chamber
  const scrollTargetRef = useRef<number>(0);
  const [scrollWakeSignal, setScrollWakeSignal] = useState(0);
  const [uiScrollPct, setUiScrollPct] = useState(0);

  // Active printer bay index (0 when single bay, 0..N-1 when multi-bay)
  const [focusedBayIndex, setFocusedBayIndex] = useState<number>(() =>
    STUDIO_BAYS.length > 1 ? 1 : 0
  );
  const focusedBay = STUDIO_BAYS[focusedBayIndex] ?? STUDIO_BAYS[0];
  const isMultiBay = STUDIO_BAYS.length > 1;

  const handleBayHover = useCallback((idx: number) => {
    // Only switch targeted printer while near the workbench overview so mid-scroll cursor drift never jerks sideways
    if (scrollTargetRef.current < 0.18) {
      setFocusedBayIndex(idx);
      setScrollWakeSignal((n) => n + 1);
    }
  }, []);

  const [studioStatus, setStudioStatus] = useState<StudioStatusResponse | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [canvasReady, setCanvasReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Active model state
  const [isDefaultHelixSample, setIsDefaultHelixSample] = useState(false);
  const [displayModelName, setDisplayModelName] = useState(DEFAULT_DEMO_MODEL_NAME);
  const [modelFile, setModelFile] = useState<File | null>(null);
  const [parsedModel, setParsedModel] = useState<ParsedSTLResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Print configuration state
  const [materialId, setMaterialId] = useState(defaultMat.id);
  const [colorId, setColorId] = useState(defaultColor.id);
  const [qualityId, setQualityId] = useState<QualityTierId>(
    enabledQualities[0]?.id ?? "standard"
  );
  const [quantity, setQuantity] = useState(1);
  const [infillPercent, setInfillPercent] = useState<number>(15);
  const [supportMode, setSupportMode] = useState<SupportMode>("none");
  const [transform, setTransform] = useState<ModelTransform>(DEFAULT_TRANSFORM);

  // Popover / drawer states
  const [openDropdown, setOpenDropdown] = useState<
    null | "material" | "layer" | "infill" | "speed"
  >(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Real OrcaSlicer job & metrics state
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<SliceJobStatus | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<SliceMetrics | null>(null);
  const [pricing, setPricing] = useState<PriceBreakdown | null>(null);
  const [layerPreview, setLayerPreview] = useState<SlicedPreviewPayload | null>(null);
  const [layerPreviewError, setLayerPreviewError] = useState<string | null>(null);
  const [staleNotice, setStaleNotice] = useState(false);

  const latestJobRef = useRef<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live playback runs immediately from frame 1 right through the exterior glass!
  const progressRef = useRef<number>(INITIAL_DEMO_PROGRESS);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(DEFAULT_DEMO_SPEED);
  const [seekVersion, setSeekVersion] = useState(0);
  const [telemetry, setTelemetry] = useState<PlaybackTelemetry>({
    currentLayer: Math.round(INITIAL_DEMO_PROGRESS * DEFAULT_DEMO_TOTAL_LAYERS),
    totalLayers: DEFAULT_DEMO_TOTAL_LAYERS,
    progress: INITIAL_DEMO_PROGRESS,
    currentZMm: INITIAL_DEMO_PROGRESS * DEFAULT_DEMO_HEIGHT_MM,
    isExtruding: true,
    bedAtBottom: false,
  });

  // Existing quote request modal state
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [notes, setNotes] = useState("");
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteReference, setQuoteReference] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `req-${Date.now()}`
  );

  const selectedMaterial =
    printerMaterials.find((m) => m.id === materialId) ?? printerMaterials[0];
  const availableSwatches = useMemo(
    () => selectedMaterial.swatches.filter((s) => s.availableInStudio),
    [selectedMaterial]
  );
  const selectedSwatch =
    availableSwatches.find((s) => s.id === colorId) ??
    availableSwatches[0] ??
    selectedMaterial.swatches[0] ?? {
      id: "default",
      name: "Default",
      hex: "#E65214",
      finish: "matte" as const,
      availableInStudio: true,
    };
  const selectedQuality =
    enabledQualities.find((q) => q.id === qualityId) ?? enabledQualities[0];

  const activeFilamentHex = selectedSwatch.hex;

  const activeAmsHexes = useMemo(() => [activeFilamentHex], [activeFilamentHex]);

  const neighborSpoolHexes = useMemo(() => {
    return availableSwatches
      .filter((s) => s.id !== selectedSwatch.id)
      .map((s) => s.hex)
      .slice(0, 7);
  }, [availableSwatches, selectedSwatch.id]);

  // Smooth scroll helper (top = exterior, bottom of runway = open chamber)
  const scrollToChamber = useCallback((instant = false) => {
    const el = runwayRef.current;
    if (!el) return;
    const headerH = 64;
    const scrollable = Math.max(0, el.offsetHeight - (window.innerHeight - headerH));
    window.scrollTo({
      top: el.offsetTop - headerH + scrollable,
      behavior: instant ? "auto" : "smooth",
    });
  }, []);

  const scrollToExterior = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleBayClick = useCallback(
    (idx: number) => {
      if (scrollTargetRef.current < 0.22) {
        setFocusedBayIndex(idx);
        setScrollWakeSignal((n) => n + 1);
      }
    },
    []
  );

  // Track native scroll progress cleanly through the 280dvh runway
  useEffect(() => {
    let rafId = 0;
    const updateFromScroll = () => {
      rafId = 0;
      const el = runwayRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const headerH = 64;
      const scrollable = Math.max(1, rect.height - (window.innerHeight - headerH));
      const raw = (headerH - rect.top) / scrollable;
      const clamped = Math.min(1, Math.max(0, raw));
      scrollTargetRef.current = clamped;
      setScrollWakeSignal((n) => n + 1);
      // Quantize UI opacity updates gently (2% steps) to keep scroll silky smooth
      const quantized = Math.round(clamped * 50) * 2;
      setUiScrollPct((prev) => (prev === quantized ? prev : quantized));
    };

    const onScrollOrResize = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateFromScroll);
      }
    };

    updateFromScroll();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, []);

  // Keep colorId synced whenever Admin colour inventory loads or changes
  useEffect(() => {
    if (
      availableSwatches.length > 0 &&
      !availableSwatches.some((s) => s.id === colorId)
    ) {
      setColorId(availableSwatches[0].id);
    }
  }, [availableSwatches, colorId]);

  // Capabilities & environment listeners
  useEffect(() => {
    fetch("/api/studio/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: StudioStatusResponse | null) => {
        if (data) setStudioStatus(data);
      })
      .catch(() => null);

    fetch("/api/materials", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { materials?: MaterialSpec[] } | null) => {
        if (data && Array.isArray(data.materials) && data.materials.length > 0) {
          setStudioMaterials(data.materials.filter((m) => m.studioEnabled));
        }
      })
      .catch(() => null);

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onMq);

    try {
      const c = document.createElement("canvas");
      if (!c.getContext("webgl2") && !c.getContext("webgl")) {
        setWebglSupported(false);
      }
    } catch {
      setWebglSupported(false);
    }

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);

    return () => {
      mq.removeEventListener("change", onMq);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);

  const loadDefaultDemoSample = useCallback(async (autoPlay = true) => {
    try {
      const stlBuf = await loadDefaultDemoSTLBuffer();
      const file = new File([stlBuf], DEFAULT_DEMO_FILE_NAME, { type: "model/stl" });
      const parsed = parseSTLArrayBuffer(stlBuf);
      setModelFile(file);
      setParsedModel(parsed);
      setIsDefaultHelixSample(false);
      setDisplayModelName(DEFAULT_DEMO_MODEL_NAME);
      setTransform({ ...DEFAULT_TRANSFORM, scale: DEFAULT_DEMO_SCALE });
      setPlaybackSpeed(DEFAULT_DEMO_SPEED);
      setParseError(null);
      progressRef.current = INITIAL_DEMO_PROGRESS;
      setIsPlaying(autoPlay);
      setSeekVersion((v) => v + 1);
    } catch {
      const geom = createDefaultDemoGeometry();
      const stlBuf = geometryToBinarySTL(geom);
      geom.dispose();
      const file = new File([stlBuf], "susi-demo-fallback.stl", { type: "model/stl" });
      const parsed = parseSTLArrayBuffer(stlBuf);
      setModelFile(file);
      setParsedModel(parsed);
      setIsDefaultHelixSample(false);
      setDisplayModelName(DEFAULT_DEMO_MODEL_NAME);
      setTransform(DEFAULT_TRANSFORM);
      setPlaybackSpeed(DEFAULT_DEMO_SPEED);
      setParseError(null);
      progressRef.current = INITIAL_DEMO_PROGRESS;
      setIsPlaying(autoPlay);
      setSeekVersion((v) => v + 1);
    }
  }, []);

  const loadHelixShadeSample = useCallback((autoPlay = true) => {
    const geom = createHelixShadeGeometry();
    const stlBuf = geometryToBinarySTL(geom);
    geom.dispose();
    const file = new File([stlBuf], "susi-helix-shade.stl", { type: "model/stl" });
    const parsed = parseSTLArrayBuffer(stlBuf);
    setModelFile(file);
    setParsedModel(parsed);
    setIsDefaultHelixSample(true);
    setDisplayModelName("Helix Shade");
    setTransform(DEFAULT_TRANSFORM);
    setParseError(null);
    progressRef.current = INITIAL_DEMO_PROGRESS;
    setIsPlaying(autoPlay);
    setSeekVersion((v) => v + 1);
  }, []);

  const initialLoadedRef = useRef(false);
  useEffect(() => {
    if (initialLoadedRef.current) return;
    initialLoadedRef.current = true;

    if (
      initialSample === "calibration-cube" ||
      initialSample === "bracket-overhang"
    ) {
      const meta = STUDIO_SAMPLES[initialSample];
      const geom = createStudioSampleGeometry(initialSample);
      const stlBuf = geometryToBinarySTL(geom);
      geom.dispose();
      const file = new File([stlBuf], meta.fileName, { type: "model/stl" });
      const parsed = parseSTLArrayBuffer(stlBuf);
      setModelFile(file);
      setParsedModel(parsed);
      setIsDefaultHelixSample(false);
      setDisplayModelName(meta.name.replace(" (Studio Sample)", ""));
      setTransform(DEFAULT_TRANSFORM);
      progressRef.current = 0.08;
      setIsPlaying(true);
      setSeekVersion((v) => v + 1);
      setTimeout(() => scrollToChamber(true), 50);
      return;
    }

    loadDefaultDemoSample(true);
    if (initialSample) {
      setTimeout(() => scrollToChamber(true), 50);
    }
  }, [initialSample, loadDefaultDemoSample, scrollToChamber]);

  useEffect(() => {
    const geom = parsedModel?.geometry;
    return () => {
      geom?.dispose();
    };
  }, [parsedModel]);

  const compiledToolpath = useMemo<CompiledToolpath | null>(() => {
    if (!layerPreview || layerPreview.layers.length === 0) return null;
    return compileOrcaToolpath(
      layerPreview,
      printer.bedXMm,
      printer.bedYMm,
      activeFilamentHex,
      MM_TO_WORLD
    );
  }, [layerPreview, printer.bedXMm, printer.bedYMm, activeFilamentHex]);

  useEffect(() => {
    return () => {
      compiledToolpath?.dispose();
    };
  }, [compiledToolpath]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const invalidateSliceResults = useCallback(
    (showNotice = true) => {
      stopPolling();
      latestJobRef.current = null;
      if (metrics || pricing || jobStatus === "completed") {
        if (showNotice) setStaleNotice(true);
      }
      setJobId(null);
      setJobStatus(null);
      setJobError(null);
      setMetrics(null);
      setPricing(null);
      setLayerPreview(null);
      setLayerPreviewError(null);
      setQuoteReference(null);
      setIdempotencyKey(
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `req-${Date.now()}`
      );
    },
    [metrics, pricing, jobStatus, stopPolling]
  );

  // Load ANY STL file (unlimited size/triangles!) and glide smoothly into the chamber watching it print!
  const handleFileSelected = useCallback(
    async (file: File) => {
      setParseError(null);
      try {
        const buffer = await file.arrayBuffer();
        const parsed = parseSTLArrayBuffer(buffer);
        invalidateSliceResults(false);
        setStaleNotice(false);
        setModelFile(file);
        setParsedModel(parsed);
        setIsDefaultHelixSample(false);
        setDisplayModelName(stripStlExtension(file.name));
        setTransform(DEFAULT_TRANSFORM);
        setOpenDropdown(null);
        progressRef.current = 0.04;
        setSeekVersion((v) => v + 1);
        setIsPlaying(true);
        if (scrollTargetRef.current < 0.75) {
          scrollToChamber(false);
        }
      } catch (err) {
        setParseError(
          err instanceof Error ? err.message : "Could not read this STL file."
        );
      }
    },
    [invalidateSliceResults, scrollToChamber]
  );

  const handleLoadStudioSample = useCallback(
    (sampleId: StudioSampleId | "helix-shade" | "precision-gear") => {
      invalidateSliceResults(false);
      setStaleNotice(false);
      setOpenDropdown(null);
      if (sampleId === "precision-gear") {
        loadDefaultDemoSample(true);
        return;
      }
      if (sampleId === "helix-shade") {
        loadHelixShadeSample(true);
        return;
      }
      const meta = STUDIO_SAMPLES[sampleId];
      const geom = createStudioSampleGeometry(sampleId);
      const stlBuf = geometryToBinarySTL(geom);
      geom.dispose();
      const file = new File([stlBuf], meta.fileName, { type: "model/stl" });
      const parsed = parseSTLArrayBuffer(stlBuf);
      setModelFile(file);
      setParsedModel(parsed);
      setIsDefaultHelixSample(false);
      setDisplayModelName(meta.name.replace(" (Studio Sample)", ""));
      setTransform(DEFAULT_TRANSFORM);
      progressRef.current = 0.04;
      setSeekVersion((v) => v + 1);
      setIsPlaying(true);
    },
    [invalidateSliceResults, loadDefaultDemoSample, loadHelixShadeSample]
  );

  // Escape exits modals, dropdowns, or fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (quoteModalOpen) {
        setQuoteModalOpen(false);
        return;
      }
      if (openDropdown) {
        setOpenDropdown(null);
        return;
      }
      if (advancedOpen) {
        setAdvancedOpen(false);
        return;
      }
      if (mobileSheetOpen) {
        setMobileSheetOpen(false);
        return;
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quoteModalOpen, openDropdown, advancedOpen, mobileSheetOpen]);

  // Unscaled rotated dimensions (at scale = 1, including unitFactor & rotation) for explicit Fit-to-Bed math
  const baseDimensionsMm = useMemo(() => {
    if (!parsedModel) return { x: 127.2, y: 127.2, z: DEFAULT_DEMO_HEIGHT_MM };
    const pos = parsedModel.geometry.getAttribute("position");
    const euler = new THREE.Euler(
      THREE.MathUtils.degToRad(transform.rotationX),
      THREE.MathUtils.degToRad(transform.rotationY),
      THREE.MathUtils.degToRad(transform.rotationZ),
      "XYZ"
    );
    const mat = new THREE.Matrix4().makeRotationFromEuler(euler);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    const step = Math.max(1, Math.floor(pos.count / 120_000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i)
        .multiplyScalar(transform.unitFactor)
        .applyMatrix4(mat);
      box.expandByPoint(v);
    }
    const size = new THREE.Vector3();
    box.getSize(size);
    return {
      x: Math.max(0.1, size.x),
      y: Math.max(0.1, size.y),
      z: Math.max(0.1, size.z),
    };
  }, [
    parsedModel,
    transform.unitFactor,
    transform.rotationX,
    transform.rotationY,
    transform.rotationZ,
  ]);

  // Exact transformed final dimensions in mm
  const finalDimensionsMm = useMemo(() => {
    return {
      x: Number((baseDimensionsMm.x * transform.scale).toFixed(1)),
      y: Number((baseDimensionsMm.y * transform.scale).toFixed(1)),
      z: Number((baseDimensionsMm.z * transform.scale).toFixed(1)),
    };
  }, [baseDimensionsMm, transform.scale]);

  const scalePercent = Math.round(transform.scale * 100);

  const handleScalePercentChange = useCallback(
    (rawPct: number) => {
      const clampedPct = Math.max(10, Math.min(1000, Math.round(rawPct)));
      setTransform((t) => ({ ...t, scale: clampedPct / 100 }));
      invalidateSliceResults();
    },
    [invalidateSliceResults]
  );

  // Explicit user-triggered Fit to Bed (never auto-shrinks customer files silently!)
  const handleFitToBed = useCallback(() => {
    const marginMm = 6;
    const maxUniformScale = Math.min(
      (printer.bedXMm - marginMm) / Math.max(0.1, baseDimensionsMm.x),
      (printer.bedYMm - marginMm) / Math.max(0.1, baseDimensionsMm.y),
      (printer.bedZMm - marginMm) / Math.max(0.1, baseDimensionsMm.z)
    );
    const pct = Math.max(10, Math.min(1000, Math.floor(maxUniformScale * 100)));
    setTransform((t) => ({ ...t, scale: pct / 100 }));
    invalidateSliceResults();
  }, [baseDimensionsMm, printer, invalidateSliceResults]);

  const handleSelectMaterial = useCallback(
    (nextMatId: string) => {
      const mat = studioMaterials.find((m) => m.id === nextMatId);
      if (!mat) return;
      const avail = mat.swatches.filter((s) => s.availableInStudio);
      const first =
        avail.find((s) => s.id === mat.defaultSwatchId) ??
        avail[0] ??
        mat.swatches[0];
      setMaterialId(mat.id);
      setColorId(first.id);
      invalidateSliceResults();
    },
    [studioMaterials, invalidateSliceResults]
  );

  const handlePickSwatch = useCallback((swatchId: string) => {
    setColorId(swatchId);
    setScrollWakeSignal((n) => n + 1);
  }, []);

  const fitsBed = useMemo(() => {
    return (
      finalDimensionsMm.x <= printer.bedXMm &&
      finalDimensionsMm.y <= printer.bedYMm &&
      finalDimensionsMm.z <= printer.bedZMm
    );
  }, [finalDimensionsMm, printer]);

  const currentOptions: SliceOptions = useMemo(
    () => ({
      printerId: printer.id,
      materialId,
      colorId,
      amsEnabled: false,
      amsColorIds: [colorId],
      qualityId,
      infillPercent,
      supportMode,
      quantity,
      transform,
    }),
    [
      printer.id,
      materialId,
      colorId,
      qualityId,
      infillPercent,
      supportMode,
      quantity,
      transform,
    ]
  );

  // Real OrcaSlicer job polling
  const pollSliceJob = useCallback(async (targetJobId: string, delayMs: number) => {
    if (latestJobRef.current !== targetJobId) return;
    try {
      const res = await fetch(`/api/slice-jobs/${targetJobId}`, {
        cache: "no-store",
      });
      if (latestJobRef.current !== targetJobId) return;
      const data = await res.json();
      if (!res.ok) {
        setJobStatus("failed");
        setJobError(data.error || "Could not check slicing job status.");
        return;
      }

      setJobStatus(data.status);

      if (data.status === "completed") {
        setMetrics(data.metrics);
        setPricing(data.pricing);
        setStaleNotice(false);
        if (data.hasLayerPreview) {
          fetch(`/api/slice-jobs/${targetJobId}/layers`, { cache: "no-store" })
            .then((r) =>
              r.ok ? r.json() : Promise.reject(new Error("Preview unavailable"))
            )
            .then((payload: SlicedPreviewPayload) => {
              if (latestJobRef.current !== targetJobId) return;
              setLayerPreview(payload);
              progressRef.current = 0;
              setSeekVersion((v) => v + 1);
              setIsPlaying(true);
            })
            .catch(() => {
              setLayerPreviewError(
                "Layer toolpath preview could not be loaded, but your real OrcaSlicer estimate remains valid."
              );
            });
        } else if (data.metrics?.previewError) {
          setLayerPreviewError(data.metrics.previewError);
        }
        return;
      }

      if (data.status === "failed" || data.status === "cancelled") {
        setJobError(data.errorMessage || "Slicing did not complete.");
        return;
      }

      const nextDelay = Math.min(3500, Math.round(delayMs * 1.25));
      pollTimerRef.current = setTimeout(
        () => pollSliceJob(targetJobId, nextDelay),
        nextDelay
      );
    } catch {
      if (latestJobRef.current !== targetJobId) return;
      setJobStatus("failed");
      setJobError("Lost connection while checking slicing status. Settings preserved.");
    }
  }, []);

  const handleStartSlice = async () => {
    if (!modelFile || !fitsBed) return;
    setJobError(null);
    setLayerPreview(null);
    setLayerPreviewError(null);
    setMetrics(null);
    setPricing(null);
    setStaleNotice(false);
    setJobStatus("queued");

    try {
      const formData = new FormData();
      formData.append("model", modelFile);
      formData.append("options", JSON.stringify(currentOptions));

      const res = await fetch("/api/slice-jobs", {
        method: "POST",
        body: formData,
      });
      const isJson = res.headers.get("content-type")?.includes("application/json");
      if (!isJson) {
        setJobStatus("failed");
        setJobError(
          `Live OrcaSlicer pricing runs on the Susi Labs server. Email ${siteConfig.contact.email} or call ${siteConfig.contact.phoneDisplay} for an instant quote.`
        );
        return;
      }
      const data = await res.json();

      if (!res.ok) {
        setJobStatus("failed");
        setJobError(data.error || "Could not start slicing.");
        return;
      }

      setJobId(data.jobId);
      latestJobRef.current = data.jobId;
      pollTimerRef.current = setTimeout(() => pollSliceJob(data.jobId, 800), 800);
    } catch {
      setJobStatus("failed");
      setJobError("Network error while uploading model. Your settings are preserved.");
    }
  };

  const handleCancelSlice = async () => {
    const activeId = latestJobRef.current;
    stopPolling();
    latestJobRef.current = null;
    setJobStatus("cancelled");
    setJobError("Slicing cancelled.");
    if (activeId) {
      await fetch(`/api/slice-jobs/${activeId}`, { method: "DELETE" }).catch(
        () => null
      );
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuoteError(null);
    setSubmittingQuote(true);

    try {
      const formData = new FormData();
      formData.append("customerName", customerName);
      formData.append("customerContact", customerContact);
      formData.append("pinCode", pinCode);
      formData.append("notes", notes);
      formData.append("idempotencyKey", idempotencyKey);
      formData.append("options", JSON.stringify(currentOptions));
      if (jobId && jobStatus === "completed") {
        formData.append("jobId", jobId);
      } else if (modelFile) {
        formData.append("model", modelFile);
      }

      const res = await fetch("/api/quotes", {
        method: "POST",
        body: formData,
      });
      const isJson = res.headers.get("content-type")?.includes("application/json");
      if (!isJson) {
        setQuoteError(
          `Online inbox is inactive on this static preview. Send your file directly to ${siteConfig.contact.email} or call ${siteConfig.contact.phoneDisplay}.`
        );
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setQuoteError(data.error || "Could not submit your request.");
        return;
      }
      setQuoteReference(data.referenceCode);
    } catch {
      setQuoteError("Network error while submitting request. Please try again.");
    } finally {
      setSubmittingQuote(false);
    }
  };

  const seekToProgress = useCallback((nextP: number) => {
    const clamped = Math.min(1, Math.max(0, nextP));
    progressRef.current = clamped;
    setSeekVersion((v) => v + 1);
  }, []);

  const seekToLayer = useCallback(
    (targetLayer: number) => {
      const total = compiledToolpath
        ? compiledToolpath.layerCount
        : Math.max(1, telemetry.totalLayers);
      const clampedLayer = Math.min(total, Math.max(1, targetLayer));
      if (compiledToolpath) {
        const idx = Math.min(
          compiledToolpath.layerEndProgress.length - 1,
          Math.max(0, clampedLayer - 1)
        );
        seekToProgress(compiledToolpath.layerEndProgress[idx]);
      } else {
        seekToProgress(clampedLayer / total);
      }
    },
    [compiledToolpath, telemetry.totalLayers, seekToProgress]
  );

  const handleTogglePlay = useCallback(() => {
    if (!parsedModel) return;
    if (!isPlaying && progressRef.current >= 0.999) {
      progressRef.current = 0;
      setSeekVersion((v) => v + 1);
    }
    setIsPlaying((p) => !p);
  }, [parsedModel, isPlaying]);

  const handleToggleFullscreen = useCallback(() => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => null);
    } else {
      stageRef.current.requestFullscreen?.().catch(() => null);
    }
  }, []);

  const updateLayerFromClientY = useCallback(
    (clientY: number) => {
      const el = verticalSliderRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratioFromBottom = Math.min(
        1,
        Math.max(0, (rect.bottom - clientY) / Math.max(1, rect.height))
      );
      const total = telemetry.totalLayers;
      seekToLayer(Math.max(1, Math.round(ratioFromBottom * total)));
    },
    [telemetry.totalLayers, seekToLayer]
  );

  const isSlicingActive =
    jobStatus === "queued" ||
    jobStatus === "checking_model" ||
    jobStatus === "slicing" ||
    jobStatus === "preparing_preview";

  const slicerReady = studioStatus?.slicerReady ?? false;
  const hasRealSlice = jobStatus === "completed" && Boolean(metrics);
  const printFinished = telemetry.progress >= 0.999;
  const studioLoaded = canvasReady && Boolean(parsedModel);

  // Controls fade smoothly into view as you scroll into the open chamber (scroll 55% -> 88%)
  const chamberUiOpacity = Math.min(1, Math.max(0, (uiScrollPct - 52) / 34));
  const chamberUiInteractive = uiScrollPct >= 62;
  const scrollHintOpacity = Math.max(0, 1 - uiScrollPct / 18);

  const layerFraction =
    telemetry.totalLayers > 0
      ? Math.min(1, Math.max(0, telemetry.currentLayer / telemetry.totalLayers))
      : 0;
  const progressPct = Math.round(telemetry.progress * 100);

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  if (!webglSupported) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 text-[#F6F3EC]">
        <div className="border border-[#2A2A2A] bg-[#141414] p-6">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#FF641E]">
            Print Studio · Compatible Form Mode
          </p>
          <h1 className="mt-2 text-2xl font-semibold">{displayModelName}</h1>
            <p className="mt-2 text-sm text-[#A8A298]">
              WebGL is unavailable in this browser, so the interactive 3D
              printer is hidden. All upload, sizing, OrcaSlicer, and quote flows
              remain usable below.
            </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={triggerFilePicker}
              className="inline-flex h-10 items-center gap-2 border border-[#3A3A3A] px-4 text-xs font-medium text-[#F6F3EC] hover:border-[#FF641E]"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload STL model
            </button>
            <button
              type="button"
              onClick={() => setQuoteModalOpen(true)}
              className="inline-flex h-10 items-center gap-2 bg-[#FF641E] px-4 text-xs font-semibold text-[#101010]"
            >
              Get a quote
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-5 font-mono text-xs text-[#A8A298]">
            Dimensions: {finalDimensionsMm.x} × {finalDimensionsMm.y} ×{" "}
            {finalDimensionsMm.z} mm ·{" "}
            {fitsBed ? "Fits build plate" : "Exceeds build volume"}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".stl,model/stl"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileSelected(f);
            e.target.value = "";
          }}
        />
      </div>
    );
  }

  return (
    /* Tall native scroll runway driving the continuous slow door-open & chamber push-in */
    <div
      ref={runwayRef}
      className="relative h-[280dvh] w-full bg-[#09090B] text-[#F6F3EC]"
    >
      <section
        ref={stageRef}
        aria-label="Susi Labs Print Studio"
        className="sticky top-16 h-[calc(100dvh-4rem)] min-h-[580px] w-full overflow-hidden bg-[#09090B]"
      >
        {/* Shared unlimited STL file picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".stl,model/stl"
          aria-label="Upload STL 3D model"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileSelected(f);
            e.target.value = "";
          }}
        />

        {/* ============================================================
            PERSISTENT SCROLL-DRIVEN 3D STUDIO STAGE (Locked Curated Angle -> Chamber)
           ============================================================ */}
        <div
          className="absolute inset-0"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFileSelected(dropped);
          }}
        >
          <PrintStudioScene
            scrollTargetRef={scrollTargetRef}
            scrollWakeSignal={scrollWakeSignal}
            focusedBayIndex={focusedBayIndex}
            onBayHover={handleBayHover}
            onBayClick={handleBayClick}
            environmentMode={STUDIO_ENVIRONMENT_MODE}
            reducedMotion={reducedMotion}
            partGeometry={parsedModel?.geometry ?? null}
            partTransform={transform}
            partHeightMm={finalDimensionsMm.z}
            layerHeightMm={selectedQuality.layerHeightMm}
            isDefaultHelixSample={isDefaultHelixSample}
            printerTechnology={printer.technology}
            filamentHex={activeFilamentHex}
            amsEnabled={false}
            activeAmsHexes={activeAmsHexes}
            neighborSpoolHexes={neighborSpoolHexes}
            bedXMm={printer.bedXMm}
            bedYMm={printer.bedYMm}
            bedZMm={printer.bedZMm}
            fitsBed={fitsBed}
            compiledToolpath={compiledToolpath}
            progressRef={progressRef}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            seekVersion={seekVersion}
            onTelemetryTick={setTelemetry}
            onPlaybackComplete={() => setIsPlaying(false)}
            onCanvasReady={() => setCanvasReady(true)}
          />
        </div>

        {/* Seamless full-stage loading curtain until WebGL chamber & demo model are ready */}
        <div
          role="status"
          aria-live="polite"
          aria-hidden={studioLoaded}
          className={`absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#09090B] px-6 transition-opacity duration-500 ${
            studioLoaded ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.05]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #F6F3EC 1px, transparent 1px), linear-gradient(to bottom, #F6F3EC 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />
          <div className="relative w-full max-w-xs space-y-5 text-center">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#A8A298]">
              <span className="h-1.5 w-1.5 animate-pulse bg-[#FF641E]" />
              <span>Susi Labs · Print Studio</span>
            </div>
            <p className="text-lg font-medium tracking-[-0.02em] text-[#F6F3EC]">
              {!canvasReady
                ? "Initializing 3D chamber…"
                : !parsedModel
                  ? "Loading studio model…"
                  : "Ready"}
            </p>
            <div className="h-[2px] w-full overflow-hidden bg-[#222226]">
              <div
                className="h-full bg-[#FF641E] transition-all duration-500"
                style={{
                  width: studioLoaded ? "100%" : canvasReady ? "72%" : "35%",
                }}
              />
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#767169]">
              {printer.name} · {printer.bedXMm}×{printer.bedYMm}×{printer.bedZMm} mm
            </p>
          </div>
        </div>

        {/* Subtle dark edge shading fading in as the chamber fills the frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{ opacity: chamberUiOpacity }}
        >
          <div className="absolute inset-y-0 left-0 w-[330px] bg-gradient-to-r from-[#080809]/85 via-[#080809]/40 to-transparent sm:w-[400px]" />
          <div className="absolute inset-y-0 right-0 w-[160px] bg-gradient-to-l from-[#080809]/80 via-[#080809]/30 to-transparent sm:w-[220px]" />
          <div className="absolute inset-x-0 bottom-0 h-[126px] bg-gradient-to-t from-[#070708]/95 via-[#070708]/55 to-transparent" />
        </div>

        {/* ============================================================
            TOP BAR: Home, Exterior View & Upload Model (Always reachable!)
           ============================================================ */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-4 pt-4 sm:px-7 sm:pt-5">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded border border-white/15 bg-black/50 px-3 text-xs font-medium text-[#E8E4DC] backdrop-blur-sm transition-colors hover:border-[#FF641E] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
            {uiScrollPct >= 50 && (
              <button
                type="button"
                onClick={scrollToExterior}
                className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded border border-white/15 bg-black/50 px-3 text-xs font-medium text-[#E8E4DC] backdrop-blur-sm transition-colors hover:border-[#FF641E] hover:text-white"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>{isMultiBay ? "All 4 printers" : "Exterior view"}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={triggerFilePicker}
            className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded border border-white/25 bg-black/50 px-3.5 text-xs font-medium text-[#F6F3EC] backdrop-blur-sm transition-colors hover:border-[#FF641E] hover:bg-black/75"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload model</span>
          </button>
        </div>

        {/* Monumental subtle dark-gray "SCROLL" typography on the right of the printer, fading out on scroll */}
        {scrollHintOpacity > 0.02 && (
          <div
            className="pointer-events-none absolute right-6 top-1/2 z-20 -translate-y-1/2 transition-opacity duration-300 sm:right-10 lg:right-14"
            style={{ opacity: scrollHintOpacity * 0.42 }}
          >
            <button
              type="button"
              onClick={() => scrollToChamber(false)}
              className="pointer-events-auto inline-flex items-center gap-3 font-mono text-[44px] font-semibold uppercase leading-none tracking-[0.06em] text-[#5C5A55] transition-colors hover:text-[#8E8B84] sm:text-[54px] lg:text-[64px]"
            >
              <span>SCROLL</span>
            </button>
          </div>
        )}

        {/* Parse error toast */}
        {parseError && (
          <div
            role="alert"
            className="absolute left-1/2 top-16 z-30 flex max-w-md -translate-x-1/2 items-center gap-3 border border-[#FF641E] bg-[#1A130F]/95 px-4 py-2.5 text-xs text-[#F6F3EC] backdrop-blur-sm"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#FF641E]" />
            <span>{parseError}</span>
            <button
              type="button"
              onClick={() => setParseError(null)}
              aria-label="Dismiss error"
              className="text-[#A8A298] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ============================================================
            CHAMBER STUDIO CONTROLS (Fade in cleanly as scroll opens the chamber!)
           ============================================================ */}
        <div
          aria-hidden={!chamberUiInteractive}
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300"
          style={{ opacity: chamberUiOpacity }}
        >
          {/* LEFT OVERLAY (Desktop) */}
          <div
            className={`hidden md:block md:absolute md:left-6 md:top-1/2 md:max-h-[calc(100%-152px)] md:w-[308px] md:-translate-y-1/2 md:overflow-y-auto md:px-1.5 lg:left-9 lg:w-[326px] ${
              chamberUiInteractive ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#FF641E]" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#D7D2C9]">
                {printFinished
                  ? "Print complete · Bed lowered"
                  : "Print simulation"}
              </span>
            </div>

            <h1 className="mt-1.5 break-words pb-0.5 text-[30px] font-semibold leading-[1.22] tracking-[-0.03em] text-white lg:text-[34px]">
              {displayModelName}
            </h1>
            <p className="mt-1 text-xs text-[#B7B2A8]">
              {isMultiBay ? `${focusedBay.label} · ` : ""}
              {printer.name} · {printer.resolutionNote}
            </p>

            {/* Unit anomaly confirmation banner */}
            {parsedModel?.suggestedUnitWarning && transform.unitFactor === 1 && (
              <div className="mt-2.5 rounded border border-[#FF641E]/60 bg-black/75 p-2.5 text-[11px] text-[#F6F3EC] backdrop-blur-sm">
                <p>{parsedModel.suggestedUnitWarning.message}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTransform((t) => ({ ...t, unitFactor: 10 }));
                      invalidateSliceResults();
                    }}
                    className="rounded border border-white/25 px-2 py-0.5 font-mono text-[10px] hover:border-[#FF641E]"
                  >
                    cm (×10)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTransform((t) => ({ ...t, unitFactor: 25.4 }));
                      invalidateSliceResults();
                    }}
                    className="rounded border border-white/25 px-2 py-0.5 font-mono text-[10px] hover:border-[#FF641E]"
                  >
                    in (×25.4)
                  </button>
                </div>
              </div>
            )}

            {/* Inline setting rows */}
            <div className="mt-4 space-y-2.5 text-sm">
              {/* Material */}
              <div className="relative flex items-center justify-between gap-3">
                <span className="text-[#B7B2A8]">Material</span>
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((d) => (d === "material" ? null : "material"))
                  }
                  aria-expanded={openDropdown === "material"}
                  className="inline-flex items-center gap-2 font-medium text-white hover:text-[#FF641E]"
                >
                  <span>{selectedMaterial.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#A8A298]" />
                </button>

                {openDropdown === "material" && (
                  <div className="absolute left-0 top-8 z-30 max-h-56 w-full overflow-y-auto rounded border border-[#2E2E2E] bg-[#141416]/95 p-2 shadow-2xl backdrop-blur-md">
                    <div className="space-y-1">
                      {printerMaterials.map((mat) => {
                        const active = mat.id === materialId;
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            onClick={() => {
                              handleSelectMaterial(mat.id);
                              setOpenDropdown(null);
                            }}
                            className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs ${
                              active
                                ? "bg-[#FF641E] font-semibold text-[#101010]"
                                : "text-[#F6F3EC] hover:bg-white/10"
                            }`}
                          >
                            <span>{mat.name}</span>
                            <span className="font-mono text-[10px] opacity-80">
                              {mat.code}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Colour — direct 1-click inventory swatches (syncs live print & external spool) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#B7B2A8]">Colour</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
                    <span
                      className="h-3 w-3 rounded-[2px] border border-white/25"
                      style={{ backgroundColor: activeFilamentHex }}
                    />
                    {selectedSwatch.name}
                  </span>
                </div>

                <div className="grid grid-cols-6 gap-1.5 p-1">
                  {availableSwatches.map((sw) => {
                    const active = sw.id === colorId;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        title={`${sw.name} (${sw.finish})`}
                        aria-label={`Select colour ${sw.name}`}
                        aria-pressed={active}
                        onClick={() => handlePickSwatch(sw.id)}
                        className={`h-6 w-full rounded-[3px] border transition-transform ${
                          active
                            ? "scale-105 border-white ring-1 ring-[#FF641E]"
                            : "border-white/25 hover:scale-105 hover:border-white/75"
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Scale control — direct access for custom uploads & samples */}
              <div className="space-y-1.5 rounded border border-white/12 bg-black/45 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="studio-scale-input" className="text-xs text-[#D7D2C9]">
                      Scale
                    </label>
                    {displayModelName !== DEFAULT_DEMO_MODEL_NAME &&
                      !isDefaultHelixSample && (
                        <span className="rounded bg-[#FF641E]/20 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#FF641E]">
                          Custom
                        </span>
                      )}
                  </div>
                  <span
                    className={`font-mono text-[10px] ${
                      fitsBed ? "text-[#A8A298]" : "text-[#FF641E]"
                    }`}
                  >
                    {finalDimensionsMm.x}×{finalDimensionsMm.y}×{finalDimensionsMm.z} mm
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    aria-label="Scale model percentage"
                    min={25}
                    max={250}
                    step={1}
                    value={Math.min(250, Math.max(25, scalePercent))}
                    onChange={(e) => handleScalePercentChange(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-[#FF641E]"
                  />
                  <div className="flex items-center rounded border border-white/15 bg-black/60 px-1.5">
                    <input
                      id="studio-scale-input"
                      type="number"
                      min={10}
                      max={1000}
                      step={5}
                      value={scalePercent}
                      onChange={(e) =>
                        handleScalePercentChange(Number(e.target.value) || 100)
                      }
                      className="h-6 w-12 bg-transparent text-right font-mono text-xs text-white focus:outline-none"
                    />
                    <span className="ml-0.5 font-mono text-[10px] text-[#8D877E]">%</span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {[50, 100, 150].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleScalePercentChange(preset)}
                      className={`rounded border py-0.5 font-mono text-[10px] transition-colors ${
                        scalePercent === preset
                          ? "border-[#FF641E] bg-[#FF641E]/20 text-white"
                          : "border-white/15 text-[#B7B2A8] hover:border-white/40 hover:text-white"
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleFitToBed}
                    title={`Scale uniformly to fit ${printer.bedXMm}×${printer.bedYMm}×${printer.bedZMm} mm bed`}
                    className="rounded border border-white/15 py-0.5 font-mono text-[10px] text-[#E8E4DC] transition-colors hover:border-[#FF641E] hover:text-[#FF641E]"
                  >
                    Fit bed
                  </button>
                </div>
              </div>

              {/* Layer height */}
              <div className="relative flex items-center justify-between gap-3">
                <span className="text-[#B7B2A8]">Layer height</span>
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((d) => (d === "layer" ? null : "layer"))
                  }
                  aria-expanded={openDropdown === "layer"}
                  className="inline-flex items-center gap-2 font-mono text-[13px] text-white hover:text-[#FF641E]"
                >
                  <span>{selectedQuality.layerHeightMm.toFixed(2)} mm</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#A8A298]" />
                </button>

                {openDropdown === "layer" && (
                  <div className="absolute left-0 top-8 z-30 w-full rounded border border-[#2E2E2E] bg-[#141416]/95 p-1.5 shadow-2xl backdrop-blur-md">
                    {enabledQualities.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setQualityId(q.id);
                          setOpenDropdown(null);
                          invalidateSliceResults();
                        }}
                        className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-xs ${
                          q.id === qualityId
                            ? "bg-[#FF641E] font-semibold text-[#101010]"
                            : "text-[#F6F3EC] hover:bg-white/10"
                        }`}
                      >
                        <span>{q.label}</span>
                        <span className="font-mono text-[11px]">
                          {q.layerHeightMm.toFixed(2)} mm
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Infill (FDM only) */}
              {printer.technology === "fdm" && (
                <div className="relative flex items-center justify-between gap-3">
                  <span className="text-[#B7B2A8]">Infill</span>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDropdown((d) => (d === "infill" ? null : "infill"))
                    }
                    aria-expanded={openDropdown === "infill"}
                    className="inline-flex items-center gap-2 font-mono text-[13px] text-white hover:text-[#FF641E]"
                  >
                    <span>{infillPercent}%</span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#A8A298]" />
                  </button>

                  {openDropdown === "infill" && (
                    <div className="absolute left-0 top-8 z-30 grid w-full grid-cols-3 gap-1 rounded border border-[#2E2E2E] bg-[#141416]/95 p-1.5 shadow-2xl backdrop-blur-md">
                      {ALLOWED_INFILL_PERCENTS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            setInfillPercent(pct);
                            setOpenDropdown(null);
                            invalidateSliceResults();
                          }}
                          className={`rounded py-1.5 font-mono text-xs ${
                            pct === infillPercent
                              ? "bg-[#FF641E] font-semibold text-[#101010]"
                              : "text-[#F6F3EC] hover:bg-white/10"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Advanced trigger */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdown(null);
                    setAdvancedOpen((o) => !o);
                  }}
                  aria-expanded={advancedOpen}
                  className="inline-flex items-center gap-1.5 text-xs text-[#9C978E] transition-colors hover:text-white"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Advanced</span>
                  <span className="font-mono text-[10px] text-[#767169]">
                    · Qty {quantity} · Rotate · Supports · Samples
                  </span>
                </button>
              </div>
            </div>

            {/* Advanced Popover */}
            {advancedOpen && (
              <div className="mt-2.5 space-y-3 rounded border border-[#2D2D2F] bg-[#121214]/95 p-3.5 text-xs shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A8A298]">
                    Part &amp; Print Controls
                  </span>
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen(false)}
                    aria-label="Close advanced settings"
                    className="text-[#8D877E] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#A8A298]">Quantity</span>
                  <div className="flex items-center border border-white/15">
                    <button
                      type="button"
                      onClick={() => {
                        setQuantity((q) => Math.max(1, q - 1));
                        invalidateSliceResults();
                      }}
                      className="h-7 w-7 hover:bg-white/10"
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <span className="w-9 text-center font-mono">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuantity((q) => Math.min(500, q + 1));
                        invalidateSliceResults();
                      }}
                      className="h-7 w-7 hover:bg-white/10"
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[#A8A298]">
                    Rotate 90°
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(["rotationX", "rotationY", "rotationZ"] as const).map(
                      (axis, i) => (
                        <button
                          key={axis}
                          type="button"
                          onClick={() => {
                            setTransform((t) => ({
                              ...t,
                              [axis]: (t[axis] + 90) % 360,
                            }));
                            invalidateSliceResults();
                          }}
                          className="border border-white/15 py-1 font-mono text-[11px] hover:border-[#FF641E]"
                        >
                          {["X", "Y", "Z"][i]} {transform[axis]}°
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="adv-supports" className="text-[#A8A298]">
                    Supports
                  </label>
                  <select
                    id="adv-supports"
                    value={supportMode}
                    onChange={(e) => {
                      setSupportMode(e.target.value as SupportMode);
                      invalidateSliceResults();
                    }}
                    className="h-7 border border-white/15 bg-[#101012] px-2 font-mono text-[11px] text-white"
                  >
                    {ALLOWED_SUPPORT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m === "none" ? "None" : m === "auto" ? "Standard auto" : "Tree auto"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTransform(DEFAULT_TRANSFORM);
                      invalidateSliceResults();
                    }}
                    className="susi-underline inline-block text-[11px] text-[#A8A298] transition-colors hover:text-white"
                  >
                    Reset transform
                  </button>
                  <span
                    className={`font-mono text-[10px] ${
                      fitsBed ? "text-[#A8A298]" : "text-[#FF641E]"
                    }`}
                  >
                    {fitsBed ? "Fits bed" : "Exceeds bed"}
                  </span>
                </div>

                <div className="border-t border-white/10 pt-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#767169]">
                    Studio samples
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleLoadStudioSample("precision-gear")}
                      className="rounded border border-white/15 px-2 py-1 text-[10px] hover:border-[#FF641E]"
                    >
                      Medieval Knight
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadStudioSample("calibration-cube")}
                      className="rounded border border-white/15 px-2 py-1 text-[10px] hover:border-[#FF641E]"
                    >
                      20 mm Cube
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadStudioSample("bracket-overhang")}
                      className="rounded border border-white/15 px-2 py-1 text-[10px] hover:border-[#FF641E]"
                    >
                      Bracket
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!fitsBed && (
              <p className="mt-2.5 text-xs text-[#FF641E]">
                Exceeds {printer.bedXMm}×{printer.bedYMm}×{printer.bedZMm} mm bed.
                Use Scale or Fit bed above, or request a manual quote.
              </p>
            )}
            {staleNotice && (
              <p className="mt-2 text-[11px] text-[#D7D2C9]">
                Settings updated — slice again in OrcaSlicer for fresh INR figures.
              </p>
            )}
            {jobError && (
              <p role="alert" className="mt-2 text-[11px] text-[#FF641E]">
                {jobError}
              </p>
            )}
            {layerPreviewError && (
              <p className="mt-2 text-[11px] text-[#A8A298]">{layerPreviewError}</p>
            )}

            {/* Price Estimate Panel (real OrcaSlicer pricing only, never simulated) */}
            {hasRealSlice && pricing ? (
              <div className="mt-3.5 rounded border border-white/14 bg-black/55 p-3 backdrop-blur-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#B7B2A8]">
                    {pricing.productionRatesConfirmed && !pricing.requiresManualReview
                      ? `Estimated price (×${pricing.quantity})`
                      : "Estimated price"}
                  </span>
                  <span className="font-mono text-lg font-semibold text-white">
                    {pricing.productionRatesConfirmed && !pricing.requiresManualReview
                      ? formatINR(pricing.totalPaise)
                      : "Pending review"}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-snug text-[#8D877E]">
                  {pricing.manualReviewReason || pricing.taxNote}
                </p>
              </div>
            ) : null}

            {/* Primary Action */}
            <div className="mt-3.5 flex flex-wrap items-center gap-3">
              {isSlicingActive ? (
                <div className="inline-flex h-10 items-center gap-3 rounded border border-[#FF641E]/50 bg-black/65 px-4 text-xs">
                  <span className="font-mono text-[#FF641E]">
                    {jobStatus ? JOB_STATUS_LABELS[jobStatus] : "Queued"}…
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelSlice}
                    className="susi-underline inline-block text-[#A8A298] transition-colors hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              ) : slicerReady && printer.slicerSupported && !hasRealSlice && fitsBed ? (
                <>
                  <button
                    type="button"
                    onClick={handleStartSlice}
                    className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-[#FF641E] px-5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF783B]"
                  >
                    Slice &amp; estimate
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuoteModalOpen(true)}
                    className="susi-underline inline-block text-xs text-[#C7C2B8] transition-colors hover:text-white"
                  >
                    Manual quote
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setQuoteModalOpen(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-[#FF641E] px-5 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF783B]"
                >
                  Get a quote
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* RIGHT EDGE: Vertical Layer Slider */}
          <div
            className={`absolute right-4 top-1/2 flex -translate-y-1/2 items-center gap-3 sm:right-7 ${
              chamberUiInteractive ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <div
              className="hidden select-none text-right font-mono text-xs text-[#E8E4DC] drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] sm:block"
              style={{
                transform: `translateY(${(0.5 - layerFraction) * 200}px)`,
              }}
            >
              Layer {telemetry.currentLayer} / {telemetry.totalLayers}
            </div>

            <div
              ref={verticalSliderRef}
              role="slider"
              tabIndex={chamberUiInteractive ? 0 : -1}
              aria-label="Inspect print layers"
              aria-orientation="vertical"
              aria-valuemin={1}
              aria-valuemax={telemetry.totalLayers}
              aria-valuenow={telemetry.currentLayer}
              aria-valuetext={`Layer ${telemetry.currentLayer} of ${telemetry.totalLayers}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsPlaying(false);
                updateLayerFromClientY(e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons !== 1) return;
                updateLayerFromClientY(e.clientY);
              }}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 20 : 1;
                if (e.key === "ArrowUp" || e.key === "ArrowRight") {
                  e.preventDefault();
                  setIsPlaying(false);
                  seekToLayer(telemetry.currentLayer + step);
                } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  setIsPlaying(false);
                  seekToLayer(telemetry.currentLayer - step);
                } else if (e.key === "PageUp") {
                  e.preventDefault();
                  setIsPlaying(false);
                  seekToLayer(telemetry.currentLayer + 25);
                } else if (e.key === "PageDown") {
                  e.preventDefault();
                  setIsPlaying(false);
                  seekToLayer(telemetry.currentLayer - 25);
                } else if (e.key === "Home") {
                  e.preventDefault();
                  setIsPlaying(false);
                  seekToLayer(1);
                } else if (e.key === "End") {
                  e.preventDefault();
                  setIsPlaying(false);
                  seekToLayer(telemetry.totalLayers);
                }
              }}
              className="relative flex h-[220px] w-7 cursor-ns-resize items-center justify-center touch-none focus-visible:outline focus-visible:outline-[#FF641E] sm:h-[260px]"
            >
              <div className="h-full w-[2.5px] rounded-full bg-white/35" />
              <div
                className="absolute bottom-0 w-[2.5px] rounded-full bg-[#FF641E]"
                style={{ height: `${layerFraction * 100}%` }}
              />
              <div
                className="absolute h-3.5 w-3.5 rounded-full bg-[#FF641E] shadow-[0_0_0_2px_rgba(10,10,11,0.85)]"
                style={{
                  bottom: `calc(${layerFraction * 100}% - 7px)`,
                }}
              />
            </div>
          </div>

          {/* Fullscreen control */}
          <div
            className={`absolute right-4 top-16 flex items-center gap-2 md:bottom-[86px] md:right-7 md:top-auto ${
              chamberUiInteractive ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="inline-flex h-8 w-8 items-center justify-center rounded text-[#D7D2C9] transition-colors hover:bg-white/10 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-[17px] w-[17px]" />
              ) : (
                <Maximize2 className="h-[17px] w-[17px]" />
              )}
            </button>
          </div>

          {/* MOBILE COLLAPSIBLE SETTINGS BAR */}
          <div
            className={`absolute inset-x-4 bottom-[102px] flex items-center justify-between gap-2 md:hidden ${
              chamberUiInteractive ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileSheetOpen((o) => !o)}
              className="inline-flex h-10 items-center gap-2 rounded border border-white/20 bg-black/75 px-3.5 text-xs font-medium text-white backdrop-blur-md"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#FF641E]" />
              <span>
                {displayModelName.slice(0, 14)} · {selectedQuality.layerHeightMm}mm
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                slicerReady && printer.slicerSupported && !hasRealSlice && fitsBed
                  ? handleStartSlice()
                  : setQuoteModalOpen(true)
              }
              disabled={isSlicingActive}
              className="inline-flex h-10 items-center gap-1.5 rounded-[6px] bg-[#FF641E] px-4 text-xs font-semibold text-[#101010]"
            >
              {isSlicingActive
                ? `${jobStatus ? JOB_STATUS_LABELS[jobStatus] : "Queued"}…`
                : slicerReady && printer.slicerSupported && !hasRealSlice && fitsBed
                  ? "Slice"
                  : "Get a quote"}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {mobileSheetOpen && chamberUiInteractive && (
            <div className="pointer-events-auto absolute inset-x-3 bottom-[150px] z-30 max-h-[50dvh] overflow-y-auto rounded border border-[#2E2E30] bg-[#111113]/95 p-4 text-xs shadow-2xl backdrop-blur-md md:hidden">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div>
                  <p className="font-semibold text-white">{displayModelName}</p>
                  <p className="font-mono text-[10px] text-[#9C978E]">
                    {printer.name} · {finalDimensionsMm.x}×{finalDimensionsMm.y}×
                    {finalDimensionsMm.z} mm
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close settings sheet"
                  className="p-1 text-[#A8A298]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-3">
                {/* Mobile Scale control */}
                <div className="space-y-1.5 rounded border border-white/12 bg-black/45 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase text-[#8D877E]">
                      Scale ({scalePercent}%)
                    </span>
                    <button
                      type="button"
                      onClick={handleFitToBed}
                      className="susi-underline inline-block font-mono text-[10px] text-[#FF641E]"
                    >
                      Fit bed
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={25}
                      max={250}
                      value={Math.min(250, Math.max(25, scalePercent))}
                      onChange={(e) => handleScalePercentChange(Number(e.target.value))}
                      className="flex-1 accent-[#FF641E]"
                    />
                    <input
                      type="number"
                      min={10}
                      max={1000}
                      value={scalePercent}
                      onChange={(e) =>
                        handleScalePercentChange(Number(e.target.value) || 100)
                      }
                      className="h-7 w-14 border border-white/15 bg-black/60 px-1.5 text-right font-mono text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase text-[#8D877E]">
                    Colour · {selectedSwatch.name}
                  </span>
                  <div className="mt-1.5 grid grid-cols-6 gap-1.5 p-1">
                    {availableSwatches.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        aria-label={`Select colour ${sw.name}`}
                        onClick={() => handlePickSwatch(sw.id)}
                        className={`h-6 rounded-[3px] border ${
                          sw.id === colorId
                            ? "border-white ring-1 ring-[#FF641E]"
                            : "border-white/25"
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] uppercase text-[#8D877E]">Material</span>
                  <select
                    value={materialId}
                    onChange={(e) => handleSelectMaterial(e.target.value)}
                    className="mt-1 h-9 w-full border border-white/15 bg-black/60 px-2 text-xs text-white"
                  >
                    {printerMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] uppercase text-[#8D877E]">Layer height</span>
                  <select
                    value={qualityId}
                    onChange={(e) => {
                      setQualityId(e.target.value as QualityTierId);
                      invalidateSliceResults();
                    }}
                    className="mt-1 h-9 w-full border border-white/15 bg-black/60 px-2 font-mono text-xs text-white"
                  >
                    {enabledQualities.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.layerHeightMm.toFixed(2)} mm ({q.label})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] uppercase text-[#8D877E]">Infill</span>
                  <select
                    value={infillPercent}
                    onChange={(e) => {
                      setInfillPercent(Number(e.target.value));
                      invalidateSliceResults();
                    }}
                    className="mt-1 h-9 w-full border border-white/15 bg-black/60 px-2 font-mono text-xs text-white"
                  >
                    {ALLOWED_INFILL_PERCENTS.map((p) => (
                      <option key={p} value={p}>
                        {p}%
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] uppercase text-[#8D877E]">Quantity</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(Math.max(1, Math.min(500, Number(e.target.value) || 1)));
                      invalidateSliceResults();
                    }}
                    className="mt-1 h-9 w-full border border-white/15 bg-black/60 px-2 font-mono text-xs text-white"
                  />
                </label>
                </div>
              </div>
            </div>
          )}

          {/* BOTTOM PLAYBACK STRIP */}
          <div
            className={`absolute inset-x-0 bottom-0 border-t border-white/10 bg-[#0A0A0C]/85 px-4 pb-3 pt-2.5 backdrop-blur-md sm:px-7 ${
              chamberUiInteractive ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={
                  printFinished
                    ? "Replay print simulation"
                    : isPlaying
                      ? "Pause print simulation"
                      : "Play print simulation"
                }
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center text-white transition-colors hover:text-[#FF641E]"
              >
                {printFinished ? (
                  <RotateCcw className="h-4 w-4" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>

              <span className="h-4 w-px bg-white/20" aria-hidden="true" />

              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdown((d) => (d === "speed" ? null : "speed"))
                  }
                  aria-label="Playback speed"
                  className="inline-flex items-center gap-1 font-mono text-xs text-[#E8E4DC] hover:text-white"
                >
                  <span>{playbackSpeed}x</span>
                  <ChevronDown className="h-3 w-3 text-[#9C978E]" />
                </button>
                {openDropdown === "speed" && (
                  <div className="absolute bottom-8 left-0 z-30 flex flex-col rounded border border-[#2E2E2E] bg-[#141416] p-1 shadow-xl">
                    {PLAYBACK_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          setPlaybackSpeed(spd);
                          setOpenDropdown(null);
                        }}
                        className={`rounded px-3 py-1 text-left font-mono text-xs ${
                          spd === playbackSpeed
                            ? "bg-[#FF641E] font-semibold text-[#101010]"
                            : "text-[#E8E4DC] hover:bg-white/10"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative flex flex-1 items-center">
                <div className="pointer-events-none h-[3px] w-full rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-[#FF641E]"
                    style={{ width: `${telemetry.progress * 100}%` }}
                  />
                </div>
                <div
                  className="pointer-events-none absolute h-3 w-3 rounded-full bg-white shadow"
                  style={{
                    left: `calc(${telemetry.progress * 100}% - 6px)`,
                  }}
                />
                <input
                  type="range"
                  aria-label="Seek print progress"
                  min={0}
                  max={1000}
                  value={Math.round(telemetry.progress * 1000)}
                  onChange={(e) => {
                    setIsPlaying(false);
                    seekToProgress(Number(e.target.value) / 1000);
                  }}
                  className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
                />
              </div>

              <span className="w-10 shrink-0 text-right font-mono text-xs text-[#E8E4DC]">
                {progressPct}%
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9C978E]">
              <div className="flex items-center gap-2">
                <a
                  href="https://github.com/OrcaSlicer/OrcaSlicer"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#F6F3EC]"
                >
                  Powered by OrcaSlicer
                </a>
                {!hasRealSlice && (
                  <span className="font-mono text-[10px] text-[#767169]">
                    · {printFinished ? "Finished · Bed lowered" : "Demo playback"}
                  </span>
                )}
              </div>

              <div className="font-mono text-[11px] text-[#D7D2C9]">
                {hasRealSlice &&
                pricing &&
                pricing.productionRatesConfirmed &&
                !pricing.requiresManualReview ? (
                  <span>Estimated price · {formatINR(pricing.totalPaise)}</span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* EXISTING QUOTE REQUEST MODAL */}
        {quoteModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quote-modal-title"
          >
            <div className="w-full max-w-lg border border-[#2E2E2E] bg-[#141414] p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FF641E]">
                    {hasRealSlice ? "Request this print" : "Manual studio quote"}
                  </p>
                  <h2
                    id="quote-modal-title"
                    className="mt-1 text-xl font-semibold text-[#F6F3EC]"
                  >
                    Where should we send your confirmation?
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteModalOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center border border-[#2A2A2A] text-[#A8A298] hover:text-[#F6F3EC]"
                  aria-label="Close dialog"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {quoteReference ? (
                <div className="mt-6 space-y-4">
                  <div className="flex items-center gap-2 text-[#FF641E]">
                    <Check className="h-5 w-5" />
                    <span className="font-mono text-xs uppercase tracking-[0.14em]">
                      Request received
                    </span>
                  </div>
                  <p className="text-sm text-[#A8A298]">
                    Your file, exact settings, and quote snapshot have been saved
                    privately for Susi Labs review. No payment is collected until
                    we confirm the job.
                  </p>
                  <div className="border border-[#2A2A2A] bg-[#101010] px-4 py-3 font-mono text-base text-[#F6F3EC]">
                    {quoteReference}
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuoteModalOpen(false)}
                    className="inline-flex h-11 items-center justify-center border border-[#323232] px-5 text-xs font-medium text-[#F6F3EC]"
                  >
                    Back to Print Studio
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitQuote} className="mt-6 space-y-4">
                  {quoteError && (
                    <div
                      role="alert"
                      className="border border-[#FF641E] bg-[#1B1410] px-3.5 py-2.5 text-xs text-[#F6F3EC]"
                    >
                      {quoteError}
                    </div>
                  )}

                  <div className="border border-[#242424] bg-[#101010] px-3.5 py-2.5 font-mono text-[11px] text-[#A8A298]">
                    <span className="text-[#F6F3EC]">{displayModelName}</span> · Scale{" "}
                    {scalePercent}% ({finalDimensionsMm.x}×{finalDimensionsMm.y}×
                    {finalDimensionsMm.z} mm) · {selectedMaterial.name} (
                    {selectedSwatch.name}) · {selectedQuality.layerHeightMm.toFixed(2)}{" "}
                    mm · {infillPercent}% infill · Qty {quantity}
                    {hasRealSlice &&
                      pricing &&
                      pricing.productionRatesConfirmed &&
                      !pricing.requiresManualReview && (
                        <span className="mt-1 block text-[#FF641E]">
                          OrcaSlicer estimate: {formatINR(pricing.totalPaise)}
                        </span>
                      )}
                  </div>

                  <div>
                    <label
                      htmlFor="q-name"
                      className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
                    >
                      Your name *
                    </label>
                    <input
                      id="q-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 text-sm text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="q-contact"
                        className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
                      >
                        Email or phone *
                      </label>
                      <input
                        id="q-contact"
                        type="text"
                        required
                        value={customerContact}
                        onChange={(e) => setCustomerContact(e.target.value)}
                        placeholder="you@domain.com or +91…"
                        className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 text-sm text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="q-pin"
                        className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
                      >
                        Indian PIN code (optional)
                      </label>
                      <input
                        id="q-pin"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinCode}
                        onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ""))}
                        placeholder="560001"
                        className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 font-mono text-xs text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="q-notes"
                      className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
                    >
                      Notes (tolerances, critical faces, deadline)
                    </label>
                    <textarea
                      id="q-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="mt-1.5 w-full border border-[#2E2E2E] bg-[#101010] px-3 py-2 text-sm text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
                    />
                  </div>

                  <p className="text-[11px] leading-relaxed text-[#767169]">
                    {siteConfig.policies.filePrivacySummary}
                  </p>

                  <button
                    type="submit"
                    disabled={submittingQuote}
                    className="inline-flex h-11 w-full items-center justify-center bg-[#FF641E] px-5 text-sm font-semibold text-[#101010] hover:bg-[#FF783B] disabled:opacity-60"
                  >
                    {submittingQuote ? "Saving request…" : "Submit print request"}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
