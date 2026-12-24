"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import {
  BED_FINISHED_BOTTOM_Y,
  Indx8ToolMachine,
  Indx8ToolMachineRefs,
  MM_TO_WORLD,
  NOZZLE_TIP_Y,
} from "@/components/print-studio/Indx8ToolMachine";
import {
  RESIN_FINISHED_LIFT_Y,
  RESIN_VAT_SURFACE_Y,
  ResinPrinterMachine,
  ResinPrinterRefs,
} from "@/components/print-studio/ResinPrinterMachine";
import { LaserCutterMachine } from "@/components/print-studio/LaserCutterMachine";
import { CncMillingMachine } from "@/components/print-studio/CncMillingMachine";
import { createStudioTextureSet } from "@/components/print-studio/studioTextures";
import {
  createDefaultDemoGeometry,
  DEFAULT_DEMO_SCALE,
  DEFAULT_DEMO_SPEED,
  loadDefaultDemoSTLBuffer,
} from "@/components/print-studio/defaultDemoModel";
import {
  buildMeshContourMap,
  sampleMeshContourNozzleMm,
} from "@/components/print-studio/meshSlicePaths";
import { parseSTLArrayBuffer } from "@/lib/stlParser";
import { ModelTransform } from "@/lib/db";
import { useTheme } from "@/components/ThemeProvider";

export type HeroMachineMode = "fdm" | "resin" | "laser" | "milling";

const DEMO_TRANSFORM: ModelTransform = {
  scale: DEFAULT_DEMO_SCALE, // 200%
  rotationX: 0,
  rotationY: 0,
  rotationZ: 0,
  unitFactor: 1,
};

const HERO_FILAMENT_HEX = "#5C6066"; // Slate Ash
const HERO_RESIN_HEX = "#6F747C"; // Resin Grey
const HERO_RIG_Y = -3.45;
// Circular arc radius calibrated so at rest strictly 1 machine sits front-and-center
// (neighbors sit cleanly outside the frustum at ±90°), while during scroll the outgoing
// and incoming machines smoothly sweep across the arc in unison with the 2D wheel!
const DIAL_RADIUS = 11.4;
const DIAL_CENTER_Z = -DIAL_RADIUS;

// Per-station visual framing so all 4 machines fill the showcase box with equal hero presence
const SLOT_HERO_SCALES = [1.0, 1.2, 1.74, 1.5] as const;
const SLOT_HERO_BASE_Y = [0.0, -0.22, 0.72, 0.0] as const;
const SLOT_HERO_PITCH_X = [0.0, 0.0, 0.22, 0.1] as const;
const PRINT_CYCLE_SECONDS = 22 / DEFAULT_DEMO_SPEED;
const PAUSE_AT_TOP_SECONDS = 1.8;

function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function HeroCircularDialInner({
  stepCount,
  sharedAngleRef,
  isActive,
  onReady,
}: {
  stepCount: number;
  sharedAngleRef?: React.MutableRefObject<number>;
  isActive: boolean;
  onReady?: () => void;
}) {
  const { camera } = useThree();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const textures = useMemo(() => createStudioTextureSet(), []);
  const [demoGeometry, setDemoGeometry] = useState<THREE.BufferGeometry | null>(null);

  useEffect(() => {
    camera.lookAt(0, -0.1, 0);
  }, [camera]);

  useEffect(() => {
    let active = true;
    let loadedGeom: THREE.BufferGeometry | null = null;

    loadDefaultDemoSTLBuffer()
      .then((buf) => {
        if (!active) return;
        const parsed = parseSTLArrayBuffer(buf);
        loadedGeom = parsed.geometry;
        setDemoGeometry(parsed.geometry);
        onReady?.();
      })
      .catch(() => {
        if (!active) return;
        const fallback = createDefaultDemoGeometry();
        loadedGeom = fallback;
        setDemoGeometry(fallback);
        onReady?.();
      });

    return () => {
      active = false;
      loadedGeom?.dispose();
    };
  }, [onReady]);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  const contourMap = useMemo(() => {
    if (!demoGeometry) return null;
    return buildMeshContourMap(demoGeometry, DEMO_TRANSFORM);
  }, [demoGeometry]);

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
      partClipPlane: new THREE.Plane(
        new THREE.Vector3(0, -1, 0),
        HERO_RIG_Y + NOZZLE_TIP_Y
      ),
    }),
    []
  );

  const resinRefs = useMemo<ResinPrinterRefs>(
    () => ({
      hoodPivot: React.createRef<THREE.Group | null>(),
      zCarriage: React.createRef<THREE.Group | null>(),
      uvGlowLight: React.createRef<THREE.PointLight | null>(),
      uvScreenMat: React.createRef<THREE.MeshStandardMaterial | null>(),
      vatClipPlane: new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        -(HERO_RIG_Y + RESIN_VAT_SURFACE_Y)
      ),
    }),
    []
  );

  const slot0Ref = useRef<THREE.Group | null>(null); // 3D Printer
  const slot1Ref = useRef<THREE.Group | null>(null); // Resin Printer
  const slot2Ref = useRef<THREE.Group | null>(null); // Laser Cutting
  const slot3Ref = useRef<THREE.Group | null>(null); // Milling Machine

  const smoothDialAngle = useRef(-stepCount * (Math.PI / 2));
  const elapsedRef = useRef(PRINT_CYCLE_SECONDS * 0.22);

  const activeIdx = ((stepCount % 4) + 4) % 4;

  useFrame((state, rawDelta) => {
    if (!isActive) return;
    const dt = Math.min(0.05, rawDelta);

    // Stay 100% frame-locked to the 2D quarter-circle wheel's spring angle when provided!
    let dialA: number;
    if (sharedAngleRef) {
      dialA = sharedAngleRef.current;
      smoothDialAngle.current = dialA;
    } else {
      const targetAngle = -stepCount * (Math.PI / 2);
      const diff = targetAngle - smoothDialAngle.current;
      if (Math.abs(diff) > 0.0004) {
        smoothDialAngle.current += diff * Math.min(1, dt * 8.2);
      } else {
        smoothDialAngle.current = targetAngle;
      }
      dialA = smoothDialAngle.current;
    }
    const slots = [slot0Ref.current, slot1Ref.current, slot2Ref.current, slot3Ref.current];
    const slotScales = [1, 1, 1, 1];
    const slotPopYs = [0, 0, 0, 0];

    for (let i = 0; i < 4; i++) {
      const worldAngle = normalizeAngle(i * (Math.PI / 2) + dialA);
      const cosA = Math.cos(worldAngle);
      const frontness = Math.max(0, cosA);
      const popEase = frontness * frontness * (3 - 2 * frontness);

      // Pop up smoothly into each machine's calibrated full-frame hero scale
      const heroScale = SLOT_HERO_SCALES[i] ?? 1.0;
      const baseY = SLOT_HERO_BASE_Y[i] ?? 0.0;
      const pitchX = SLOT_HERO_PITCH_X[i] ?? 0.0;

      const s = THREE.MathUtils.lerp(heroScale * 0.64, heroScale, popEase);
      const popY = baseY - 0.38 * (1 - popEase);

      slotScales[i] = s;
      slotPopYs[i] = popY;

      const grp = slots[i];
      if (grp) {
        grp.position.set(
          Math.sin(worldAngle) * DIAL_RADIUS,
          popY,
          Math.cos(worldAngle) * DIAL_RADIUS
        );
        grp.scale.setScalar(s);
        const breath = Math.sin(state.clock.elapsedTime * 0.42) * 0.06 * popEase;
        const baseTurn = i === 2 ? -0.24 : i === 3 ? -0.28 : -0.18;
        grp.rotation.x = pitchX * popEase;
        grp.rotation.y = baseTurn * popEase - Math.sin(worldAngle) * 0.35 + breath;
        // Hide neighbors cleanly when parked at ±90° (strictly 1 machine at full display!),
        // while keeping them visible throughout the active circular arc sweep!
        grp.visible = cosA > 0.14;
      }
    }

    const totalCycle = PRINT_CYCLE_SECONDS + PAUSE_AT_TOP_SECONDS;
    elapsedRef.current = (elapsedRef.current + dt) % totalCycle;
    const printing = elapsedRef.current < PRINT_CYCLE_SECONDS;
    const p = printing ? elapsedRef.current / PRINT_CYCLE_SECONDS : 1;

    if (contourMap) {
      const partHeightMm = contourMap.heightMm;
      const totalLayers = Math.max(1, Math.round(partHeightMm / 0.2));
      const currentLayer = Math.max(
        1,
        Math.min(totalLayers, Math.round(p * totalLayers))
      );
      const v = Math.max(0.01, currentLayer / totalLayers);
      const pt = sampleMeshContourNozzleMm(contourMap, v, p * 44);

      const activeX = Math.max(-140, Math.min(140, pt.x)) * MM_TO_WORLD;
      const activeZ = Math.max(-130, Math.min(130, -pt.y)) * MM_TO_WORLD;
      const currentZMm = Math.min(partHeightMm, pt.z);

      if (machineRefs.gantryY.current) {
        machineRefs.gantryY.current.position.z = printing ? activeZ : -1.1;
      }
      if (machineRefs.toolheadX.current) {
        machineRefs.toolheadX.current.position.x = printing ? activeX : -1.15;
      }

      const bedY = Math.max(
        BED_FINISHED_BOTTOM_Y,
        NOZZLE_TIP_Y - currentZMm * MM_TO_WORLD
      );
      if (machineRefs.buildPlateZ.current) {
        machineRefs.buildPlateZ.current.position.y = bedY;
      }

      machineRefs.partClipPlane.constant = printing
        ? HERO_RIG_Y + slotPopYs[0] + (bedY + currentZMm * MM_TO_WORLD + 0.005) * slotScales[0]
        : 999;

      if (machineRefs.activeSpoolRoll.current && printing) {
        machineRefs.activeSpoolRoll.current.rotation.x +=
          dt * 0.75 * DEFAULT_DEMO_SPEED;
      }
      if (machineRefs.nozzleBeadMesh.current) {
        machineRefs.nozzleBeadMesh.current.visible = printing;
      }
      if (machineRefs.nozzleGlowLight.current) {
        machineRefs.nozzleGlowLight.current.intensity = printing ? 0.65 : 0;
      }
    }

    if (contourMap) {
      const partHeightWorld = Math.min(2.35, contourMap.heightMm * MM_TO_WORLD);
      const curedHeightWorld = p * partHeightWorld;
      const baseRiseY = printing
        ? RESIN_VAT_SURFACE_Y + curedHeightWorld - partHeightWorld
        : RESIN_VAT_SURFACE_Y + 0.4;
      const liftY = printing
        ? RESIN_VAT_SURFACE_Y + curedHeightWorld
        : Math.min(RESIN_FINISHED_LIFT_Y, RESIN_VAT_SURFACE_Y + partHeightWorld + 0.45);
      if (resinRefs.zCarriage.current) {
        resinRefs.zCarriage.current.position.y = Math.max(
          RESIN_VAT_SURFACE_Y - partHeightWorld,
          Math.min(liftY, baseRiseY)
        );
      }
      resinRefs.vatClipPlane.constant = printing
        ? -(HERO_RIG_Y + slotPopYs[1] + RESIN_VAT_SURFACE_Y * slotScales[1])
        : 999;
      const uvPulse = printing ? 1.7 + Math.sin(p * Math.PI * 50) * 0.45 : 0.4;
      if (resinRefs.uvGlowLight.current) {
        resinRefs.uvGlowLight.current.intensity = uvPulse * 1.4;
      }
      if (resinRefs.uvScreenMat.current) {
        resinRefs.uvScreenMat.current.emissiveIntensity = uvPulse;
      }
    }
  });

  return (
    <>
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={3.4}
          color="#FFFFFF"
          position={[-10, 7, 10]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[6.5, 14, 1]}
        />
        <Lightformer
          form="rect"
          intensity={3.0}
          color="#F5F7FA"
          position={[10, 6.5, 9]}
          rotation={[0, -Math.PI / 3.2, 0]}
          scale={[6.5, 14, 1]}
        />
        <Lightformer
          form="rect"
          intensity={3.0}
          color="#F5F7FA"
          position={[0, 14, 4]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 8, 1]}
        />
        <Lightformer
          form="circle"
          intensity={1.6}
          color="#FF641E"
          position={[6, 1.4, 3.5]}
          rotation={[0, -Math.PI / 2.5, 0]}
          scale={[3.5, 3.5, 1]}
        />
      </Environment>

      <ambientLight intensity={isLight ? 0.68 : 0.46} color="#EAEEF5" />
      <directionalLight
        position={[-8, 11, 10]}
        intensity={isLight ? 2.05 : 1.85}
        color="#FAFCFF"
      />
      <directionalLight
        position={[9, 7, 8]}
        intensity={isLight ? 1.65 : 1.45}
        color="#FFF8F0"
      />
      <pointLight
        position={[3.6, 1.4, 2.5]}
        color="#FF641E"
        intensity={isLight ? 0.7 : 1.35}
        distance={9.5}
        decay={2}
      />

      <ContactShadows
        position={[0, HERO_RIG_Y + 0.01, 0]}
        opacity={isLight ? 0.3 : 0.68}
        scale={11}
        blur={2.4}
        far={6.0}
        resolution={256}
        frames={1}
        color="#000000"
      />

      {/* Wide circular arc carousel — at rest ONLY the 1 active front machine is visible;
          scrolling sweeps the incoming machine along the circular arc from left or right! */}
      <group position={[0, HERO_RIG_Y, DIAL_CENTER_Z]}>
        <group ref={slot0Ref} position={[0, 0, DIAL_RADIUS]}>
          <Indx8ToolMachine
            textures={textures}
            machineRefs={machineRefs}
            partGeometry={demoGeometry}
            partTransform={DEMO_TRANSFORM}
            filamentHex={HERO_FILAMENT_HEX}
            amsEnabled={false}
            activeAmsHexes={[HERO_FILAMENT_HEX]}
            neighborSpoolHexes={[]}
            bedXMm={256}
            bedYMm={256}
            bedZMm={256}
            fitsBed={true}
            compiledToolpath={null}
            useDemoClip={true}
          />
        </group>

        <group ref={slot1Ref} position={[DIAL_RADIUS, 0, 0]}>
          <ResinPrinterMachine
            textures={textures}
            resinRefs={resinRefs}
            partGeometry={demoGeometry}
            partTransform={DEMO_TRANSFORM}
            resinHex={HERO_RESIN_HEX}
            bedXMm={218}
            bedYMm={123}
            bedZMm={235}
            fitsBed={true}
          />
        </group>

        <group ref={slot2Ref} position={[0, 0, -DIAL_RADIUS]}>
          <LaserCutterMachine isActive={isActive && activeIdx === 2} />
        </group>

        <group ref={slot3Ref} position={[-DIAL_RADIUS, 0, 0]}>
          <CncMillingMachine isActive={isActive && activeIdx === 3} />
        </group>
      </group>
    </>
  );
}

export default function HeroPrinterCanvas({
  stepCount = 0,
  sharedAngleRef,
  isActive = true,
  onReady,
}: {
  stepCount?: number;
  sharedAngleRef?: React.MutableRefObject<number>;
  isActive?: boolean;
  onReady?: () => void;
}) {
  return (
    <Canvas
      frameloop={isActive ? "always" : "demand"}
      dpr={[1, 1.5]}
      camera={{ position: [0.25, 0.35, 16.8], fov: 35, near: 0.1, far: 80 }}
      gl={{
        alpha: true,
        antialias: true,
        localClippingEnabled: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
        powerPreference: "high-performance",
      }}
      style={{ background: "transparent" }}
      className="h-full w-full select-none"
    >
      <HeroCircularDialInner
        stepCount={stepCount}
        sharedAngleRef={sharedAngleRef}
        isActive={isActive}
        onReady={onReady}
      />
    </Canvas>
  );
}
