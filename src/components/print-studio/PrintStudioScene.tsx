"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import {
  BED_FINISHED_BOTTOM_Y,
  DOOR_OPEN_ANGLE_RAD,
  Indx8ToolMachine,
  Indx8ToolMachineRefs,
  MM_TO_WORLD,
  NOZZLE_TIP_Y,
} from "./Indx8ToolMachine";
import {
  RESIN_FINISHED_LIFT_Y,
  RESIN_VAT_SURFACE_Y,
  ResinPrinterMachine,
  ResinPrinterRefs,
} from "./ResinPrinterMachine";
import { PrinterTechnology } from "@/config/printers";
import { StudioWorkbench } from "./StudioWorkbench";
import { createStudioTextureSet } from "./studioTextures";
import { sampleHelixNozzlePointMm } from "./helixShade";
import {
  buildMeshContourMap,
  sampleMeshContourNozzleMm,
} from "./meshSlicePaths";
import {
  CompiledToolpath,
  evaluateToolpathAtProgress,
} from "./toolpathPlayer";
import { ModelTransform } from "@/lib/db";
import {
  STUDIO_ENVIRONMENT_MODE,
  StudioEnvironmentMode,
} from "@/config/studioScene";
import { useTheme } from "@/components/ThemeProvider";

export interface PlaybackTelemetry {
  currentLayer: number;
  totalLayers: number;
  progress: number;
  currentZMm: number;
  isExtruding: boolean;
  bedAtBottom: boolean;
}

export interface PrintStudioSceneProps {
  scrollTargetRef: React.MutableRefObject<number>;
  scrollWakeSignal: number;
  focusedBayIndex?: number;
  onBayHover?: (index: number) => void;
  onBayClick?: (index: number) => void;
  environmentMode?: StudioEnvironmentMode;
  reducedMotion: boolean;
  partGeometry: THREE.BufferGeometry | null;
  partTransform: ModelTransform;
  partHeightMm: number;
  layerHeightMm: number;
  isDefaultHelixSample: boolean;
  printerTechnology: PrinterTechnology;
  filamentHex: string;
  amsEnabled: boolean;
  activeAmsHexes: string[];
  neighborSpoolHexes: string[];
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  fitsBed: boolean;
  compiledToolpath: CompiledToolpath | null;
  progressRef: React.MutableRefObject<number>;
  isPlaying: boolean;
  playbackSpeed: number;
  seekVersion: number;
  onTelemetryTick: (telemetry: PlaybackTelemetry) => void;
  onPlaybackComplete: () => void;
  onCanvasReady?: () => void;
}

// Locked exterior hero framing: shows entire 8-tool printer, vented top-hat, all 8 side spools & live print
const EXTERIOR_CAM_POS = new THREE.Vector3(3.15, 4.35, 16.4);
const EXTERIOR_CAM_TARGET = new THREE.Vector3(0.0, 3.68, 0.0);

// Straight-on close-up chamber view framing the 8-tool dock, active nozzle, PEI bed, and front LED bar
const CHAMBER_CAM_POS = new THREE.Vector3(-0.22, 3.68, 9.65);
const CHAMBER_CAM_TARGET = new THREE.Vector3(-0.14, 3.55, 0.25);

const FINISH_SETTLE_DURATION_S = 1.45;
const PARK_TOOLHEAD_X = -1.28;
const PARK_GANTRY_Z = -1.2;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function StudioSceneInner(props: PrintStudioSceneProps) {
  const {
    scrollTargetRef,
    scrollWakeSignal,
    environmentMode = STUDIO_ENVIRONMENT_MODE,
    partGeometry,
    partTransform,
    partHeightMm,
    layerHeightMm,
    isDefaultHelixSample,
    printerTechnology,
    filamentHex,
    amsEnabled,
    activeAmsHexes,
    neighborSpoolHexes,
    bedXMm,
    bedYMm,
    bedZMm,
    fitsBed,
    compiledToolpath,
    progressRef,
    isPlaying,
    playbackSpeed,
    seekVersion,
    onTelemetryTick,
    onPlaybackComplete,
  } = props;

  const { camera, invalidate, size } = useThree();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const textures = useMemo(() => createStudioTextureSet(), []);
  useEffect(() => {
    return () => textures.dispose();
  }, [textures]);

  const machineRefs = useMemo<Indx8ToolMachineRefs>(
    () => ({
      doorPivot: React.createRef<THREE.Group | null>(),
      gantryY: React.createRef<THREE.Group | null>(),
      toolheadX: React.createRef<THREE.Group | null>(),
      buildPlateZ: React.createRef<THREE.Group | null>(),
      activeSpoolRoll: React.createRef<THREE.Group | null>(),
      chamberLightLeft: React.createRef<THREE.PointLight | null>(),
      chamberLightRight: React.createRef<THREE.PointLight | null>(),
      chamberSpot: React.createRef<THREE.SpotLight | null>(),
      chamberLedMat: React.createRef<THREE.MeshStandardMaterial | null>(),
      bedLedMat: React.createRef<THREE.MeshStandardMaterial | null>(),
      nozzleGlowLight: React.createRef<THREE.PointLight | null>(),
      nozzleBeadMesh: React.createRef<THREE.Mesh | null>(),
      partClipPlane: new THREE.Plane(new THREE.Vector3(0, -1, 0), NOZZLE_TIP_Y),
    }),
    []
  );

  const resinRefs = useMemo<ResinPrinterRefs>(
    () => ({
      hoodPivot: React.createRef<THREE.Group | null>(),
      zCarriage: React.createRef<THREE.Group | null>(),
      uvGlowLight: React.createRef<THREE.PointLight | null>(),
      uvScreenMat: React.createRef<THREE.MeshStandardMaterial | null>(),
      vatClipPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -RESIN_VAT_SURFACE_Y),
    }),
    []
  );

  const isUnrotatedHelix =
    isDefaultHelixSample &&
    partTransform.rotationX === 0 &&
    partTransform.rotationY === 0 &&
    partTransform.rotationZ === 0;

  const meshContourMap = useMemo(() => {
    if (!partGeometry || isUnrotatedHelix) return null;
    return buildMeshContourMap(partGeometry, partTransform);
  }, [partGeometry, partTransform, isUnrotatedHelix]);

  const smoothScroll = useRef(scrollTargetRef.current);
  const finishSettle = useRef(progressRef.current >= 0.999 ? 1 : 0);
  const lastTelemetryTime = useRef(0);

  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpLook = useMemo(() => new THREE.Vector3(), []);

  const responsiveExteriorPos = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    if (aspect < 0.85) return new THREE.Vector3(3.4, 4.35, 22.8);
    if (aspect < 1.25) return new THREE.Vector3(3.2, 4.35, 18.6);
    return EXTERIOR_CAM_POS.clone();
  }, [size.width, size.height]);

  const responsiveChamberPos = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    if (aspect < 0.85) return new THREE.Vector3(-0.04, 3.45, 14.2);
    if (aspect < 1.25) return new THREE.Vector3(-0.18, 3.60, 10.6);
    return CHAMBER_CAM_POS.clone();
  }, [size.width, size.height]);

  // Scroll-linked slow door opening (0° -> -114°), lighting boost & curved camera push-in
  const applyScrollChoreography = (s: number) => {
    const clampedS = Math.min(1, Math.max(0, s));
    const rawDoor = Math.min(1, Math.max(0, (clampedS - 0.02) / 0.66));
    const doorT = easeInOutCubic(rawDoor);

    if (machineRefs.doorPivot.current) {
      machineRefs.doorPivot.current.rotation.y = DOOR_OPEN_ANGLE_RAD * doorT;
    }

    if (resinRefs.hoodPivot.current) {
      resinRefs.hoodPivot.current.rotation.x = -((68 * Math.PI) / 180) * doorT;
    }

    if (machineRefs.chamberLightLeft.current) {
      machineRefs.chamberLightLeft.current.intensity = THREE.MathUtils.lerp(1.6, 2.5, doorT);
    }
    if (machineRefs.chamberLightRight.current) {
      machineRefs.chamberLightRight.current.intensity = THREE.MathUtils.lerp(2.1, 3.4, doorT);
    }
    if (machineRefs.chamberSpot.current) {
      machineRefs.chamberSpot.current.intensity = THREE.MathUtils.lerp(3.4, 5.0, doorT);
    }
    if (machineRefs.chamberLedMat.current) {
      machineRefs.chamberLedMat.current.emissiveIntensity = THREE.MathUtils.lerp(1.8, 3.0, doorT);
    }
    if (machineRefs.bedLedMat.current) {
      machineRefs.bedLedMat.current.emissiveIntensity = THREE.MathUtils.lerp(2.0, 2.8, doorT);
    }

    const rawCam = Math.min(1, Math.max(0, (clampedS - 0.14) / 0.86));
    const camT = easeInOutCubic(rawCam);
    tmpPos.lerpVectors(responsiveExteriorPos, responsiveChamberPos, camT);
    // Gentle rightward arc so camera clears the opening left glass door cleanly
    tmpPos.x += Math.sin(camT * Math.PI) * 0.72;
    tmpLook.lerpVectors(EXTERIOR_CAM_TARGET, CHAMBER_CAM_TARGET, camT);

    // Track gently downward when finished bed lowers to the bottom
    const finishLookOffset = finishSettle.current * camT * -0.78;
    tmpLook.y += finishLookOffset;
    tmpPos.y += finishLookOffset * 0.48;

    camera.position.copy(tmpPos);
    camera.lookAt(tmpLook);
  };

  const applyMechanicalPose = (emitTelemetry: boolean) => {
    const p = Math.min(1, Math.max(0, progressRef.current));
    const safeLayerH = Math.max(0.05, layerHeightMm);
    const safePartH = Math.max(0.4, partHeightMm);
    const isComplete = p >= 0.999;

    let nozzleXMm = 0;
    let nozzleYMm = 0;
    let currentZMm = safeLayerH;
    let currentLayer = 1;
    let totalLayers = Math.max(1, Math.round(safePartH / safeLayerH));
    let isExtruding = false;

    if (compiledToolpath) {
      const pose = evaluateToolpathAtProgress(compiledToolpath, p);
      nozzleXMm = pose.nozzleXMm;
      nozzleYMm = pose.nozzleYMm;
      currentZMm = pose.currentZMm;
      currentLayer = pose.currentLayer;
      totalLayers = pose.totalLayers;
      isExtruding = pose.isExtruding && isPlaying && !isComplete;
      compiledToolpath.geometry.setDrawRange(0, pose.vertexCount);
    } else if (isUnrotatedHelix) {
      const helixScale = partTransform.scale * partTransform.unitFactor;
      currentLayer = Math.max(1, Math.min(totalLayers, Math.round(p * totalLayers)));
      const v = Math.max(0.005, currentLayer / totalLayers);
      const theta = p * Math.PI * 2 * 44 + 0.52;
      const pt = sampleHelixNozzlePointMm(v, theta);
      nozzleXMm = pt.x * helixScale;
      nozzleYMm = pt.y * helixScale;
      currentZMm = pt.z * helixScale;
      isExtruding = isPlaying && !isComplete;
    } else if (meshContourMap) {
      currentLayer = Math.max(1, Math.min(totalLayers, Math.round(p * totalLayers)));
      const v = Math.max(0.005, currentLayer / totalLayers);
      const loops = Math.max(14, Math.min(60, Math.round(totalLayers / 12)));
      const pt = sampleMeshContourNozzleMm(meshContourMap, v, p * loops);
      nozzleXMm = pt.x;
      nozzleYMm = pt.y;
      currentZMm = pt.z;
      isExtruding = isPlaying && !isComplete;
    }

    const activeX = Math.max(-140, Math.min(140, nozzleXMm)) * MM_TO_WORLD;
    const activeZ = Math.max(-130, Math.min(130, -nozzleYMm)) * MM_TO_WORLD;
    const settleEased = easeInOutCubic(finishSettle.current);

    if (machineRefs.gantryY.current) {
      machineRefs.gantryY.current.position.z = THREE.MathUtils.lerp(
        activeZ,
        PARK_GANTRY_Z,
        settleEased
      );
    }
    if (machineRefs.toolheadX.current) {
      machineRefs.toolheadX.current.position.x = THREE.MathUtils.lerp(
        activeX,
        PARK_TOOLHEAD_X,
        settleEased
      );
    }

    const printingBedY = Math.max(
      BED_FINISHED_BOTTOM_Y,
      NOZZLE_TIP_Y - currentZMm * MM_TO_WORLD
    );
    const finalBedY = THREE.MathUtils.lerp(
      printingBedY,
      BED_FINISHED_BOTTOM_Y,
      settleEased
    );

    if (machineRefs.buildPlateZ.current) {
      machineRefs.buildPlateZ.current.position.y = finalBedY;
    }

    machineRefs.partClipPlane.constant = isComplete
      ? 999
      : finalBedY + currentZMm * MM_TO_WORLD + 0.004;

    if (machineRefs.nozzleBeadMesh.current) {
      machineRefs.nozzleBeadMesh.current.visible =
        !isComplete && (compiledToolpath ? isExtruding : p > 0.004);
    }
    if (machineRefs.nozzleGlowLight.current) {
      machineRefs.nozzleGlowLight.current.intensity =
        !isComplete && isExtruding ? 0.6 : isComplete ? 0.0 : 0.24;
    }

    if (printerTechnology === "resin") {
      const partHeightWorld = Math.min(2.45, safePartH * MM_TO_WORLD);
      const curedHeightWorld = p * partHeightWorld;
      const baseRiseY = isComplete
        ? RESIN_VAT_SURFACE_Y + 0.45
        : RESIN_VAT_SURFACE_Y + curedHeightWorld - partHeightWorld;
      const liftY = isComplete
        ? Math.min(RESIN_FINISHED_LIFT_Y, RESIN_VAT_SURFACE_Y + partHeightWorld + 0.55)
        : RESIN_VAT_SURFACE_Y + curedHeightWorld;
      if (resinRefs.zCarriage.current) {
        resinRefs.zCarriage.current.position.y = Math.max(
          RESIN_VAT_SURFACE_Y - partHeightWorld,
          Math.min(liftY, baseRiseY)
        );
      }
      resinRefs.vatClipPlane.constant = isComplete ? 999 : -RESIN_VAT_SURFACE_Y;
      const uvPulse = !isComplete && isPlaying ? 1.8 + Math.sin(p * Math.PI * 60) * 0.45 : 0.35;
      if (resinRefs.uvGlowLight.current) {
        resinRefs.uvGlowLight.current.intensity = uvPulse * 1.4;
      }
      if (resinRefs.uvScreenMat.current) {
        resinRefs.uvScreenMat.current.emissiveIntensity = uvPulse;
      }
    }

    if (emitTelemetry) {
      onTelemetryTick({
        currentLayer,
        totalLayers,
        progress: p,
        currentZMm,
        isExtruding,
        bedAtBottom: isComplete && finishSettle.current > 0.95,
      });
    }
  };

  useEffect(() => {
    applyScrollChoreography(smoothScroll.current);
    applyMechanicalPose(true);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scrollWakeSignal,
    seekVersion,
    compiledToolpath,
    meshContourMap,
    partGeometry,
    partTransform,
    layerHeightMm,
    filamentHex,
    printerTechnology,
    amsEnabled,
    activeAmsHexes,
    isDefaultHelixSample,
    isPlaying,
    isLight,
    responsiveExteriorPos,
    responsiveChamberPos,
  ]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    let keepRendering = false;

    const targetScroll = scrollTargetRef.current;
    const scrollDiff = targetScroll - smoothScroll.current;
    if (Math.abs(scrollDiff) > 0.0005) {
      smoothScroll.current += scrollDiff * Math.min(1, dt * 6.5);
      keepRendering = true;
    } else if (smoothScroll.current !== targetScroll) {
      smoothScroll.current = targetScroll;
    }

    if (isPlaying && partGeometry) {
      const baseDurationS = compiledToolpath ? 30 : 22;
      const nextP = progressRef.current + (dt * playbackSpeed) / baseDurationS;
      // Gently unwind the active external side spool as filament extrudes!
      if (machineRefs.activeSpoolRoll.current && nextP < 1) {
        machineRefs.activeSpoolRoll.current.rotation.x += dt * playbackSpeed * 0.75;
      }
      if (nextP >= 1) {
        progressRef.current = 1;
        onPlaybackComplete();
        keepRendering = true;
      } else {
        progressRef.current = nextP;
        const now = state.clock.elapsedTime;
        const shouldEmit = now - lastTelemetryTime.current > 0.06;
        if (shouldEmit) lastTelemetryTime.current = now;
        applyMechanicalPose(shouldEmit);
        keepRendering = true;
      }
    }

    const targetFinish = progressRef.current >= 0.999 ? 1 : 0;
    if (Math.abs(finishSettle.current - targetFinish) > 0.001) {
      const dir = targetFinish > finishSettle.current ? 1 : -1;
      finishSettle.current = THREE.MathUtils.clamp(
        finishSettle.current + (dir * dt) / FINISH_SETTLE_DURATION_S,
        0,
        1
      );
      keepRendering = true;
      applyMechanicalPose(true);
    }

    applyScrollChoreography(smoothScroll.current);

    if (keepRendering) {
      requestAnimationFrame(() => invalidate());
    }
  });

  const isWorkbench = environmentMode === "workbench";

  return (
    <>
      <color attach="background" args={[isLight ? "#E6DAC6" : "#0A0A0C"]} />
      <fog
        attach="fog"
        args={[isLight ? "#E6DAC6" : "#0A0A0C", isLight ? 26 : 22, isLight ? 54 : 48]}
      />

      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={isLight ? 4.2 : 3.5}
          color="#FFFFFF"
          position={[-10, 7, 10]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[6.5, 14, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 3.8 : 3.1}
          color="#F5F7FA"
          position={[10, 6.5, 9]}
          rotation={[0, -Math.PI / 3.2, 0]}
          scale={[6.5, 14, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 3.8 : 3.2}
          color="#F5F7FA"
          position={[0, 14, 4]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 8, 1]}
        />
        <Lightformer
          form="circle"
          intensity={1.5}
          color="#FF641E"
          position={[6, 1.4, 3.5]}
          rotation={[0, -Math.PI / 2.5, 0]}
          scale={[3.5, 3.5, 1]}
        />
      </Environment>

      <ambientLight intensity={isLight ? 0.62 : 0.36} color="#EAEEF5" />
      <directionalLight
        position={[-8.5, 11.5, 10.5]}
        intensity={isLight ? 2.0 : 1.75}
        color="#FAFCFF"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight
        position={[9.5, 7.0, 8.5]}
        intensity={isLight ? 1.65 : 1.45}
        color="#FFF8F0"
      />
      <directionalLight position={[0, 8.0, -9]} intensity={0.85} color="#D8E2F2" />

      {/* Subtle warm floor glow to the right matching the vertical orange door handle */}
      <pointLight
        position={[3.65, 1.35, 1.45]}
        color="#FF641E"
        intensity={isLight ? 0.75 : 1.45}
        distance={8.5}
        decay={2}
      />

      {isWorkbench ? (
        <StudioWorkbench />
      ) : (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[64, 64]} />
          <meshStandardMaterial
            color={isLight ? "#DCD0BA" : "#0C0C0E"}
            roughness={isLight ? 0.88 : 0.78}
            metalness={isLight ? 0.02 : 0.08}
            envMapIntensity={isLight ? 0.25 : 0.45}
          />
        </mesh>
      )}

      <ContactShadows
        position={[0, 0.004, 0]}
        opacity={isLight ? 0.36 : 0.8}
        scale={13}
        blur={2.1}
        far={6.0}
        resolution={256}
        frames={1}
        color="#000000"
      />

      {/* Active Studio Printer: Enclosed CoreXY FDM or MSLA 8K Resin */}
      {printerTechnology === "resin" ? (
        <ResinPrinterMachine
          textures={textures}
          resinRefs={resinRefs}
          partGeometry={partGeometry}
          partTransform={partTransform}
          resinHex={filamentHex}
          bedXMm={bedXMm}
          bedYMm={bedYMm}
          bedZMm={bedZMm}
          fitsBed={fitsBed}
        />
      ) : (
        <Indx8ToolMachine
          textures={textures}
          machineRefs={machineRefs}
          partGeometry={partGeometry}
          partTransform={partTransform}
          filamentHex={filamentHex}
          amsEnabled={amsEnabled}
          activeAmsHexes={activeAmsHexes}
          neighborSpoolHexes={neighborSpoolHexes}
          bedXMm={bedXMm}
          bedYMm={bedYMm}
          bedZMm={bedZMm}
          fitsBed={fitsBed}
          compiledToolpath={compiledToolpath}
          useDemoClip={true}
        />
      )}
    </>
  );
}

export default function PrintStudioScene(props: PrintStudioSceneProps) {
  const isNarrow =
    typeof window !== "undefined" && window.innerWidth < 768;

  return (
    <Canvas
      frameloop={props.isPlaying ? "always" : "demand"}
      shadows
      dpr={isNarrow ? [1, 1.5] : [1, 2]}
      camera={{ position: [3.15, 4.35, 16.4], fov: 34, near: 0.1, far: 80 }}
      gl={{
        antialias: true,
        localClippingEnabled: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
        powerPreference: "high-performance",
      }}
      onCreated={() => props.onCanvasReady?.()}
      className="h-full w-full select-none"
    >
      <StudioSceneInner {...props} />
    </Canvas>
  );
}
