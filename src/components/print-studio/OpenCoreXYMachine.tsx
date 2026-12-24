"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { StudioTextureSet } from "./studioTextures";
import { CompiledToolpath } from "./toolpathPlayer";
import { ModelTransform } from "@/lib/db";

/**
 * Consistent mm -> world conversion: 100 mm = 1.0 world unit (256 mm bed = 2.56 units).
 */
export const MM_TO_WORLD = 0.01;

/** World Y height of the brass nozzle tip inside the open CoreXY frame */
export const NOZZLE_TIP_Y = 3.92;

/** Resting bottom Z-position of the build plate once all layers finish printing */
export const BED_FINISHED_BOTTOM_Y = 0.72;

export interface OpenCoreXYMachineRefs {
  gantryY: React.RefObject<THREE.Group | null>;
  toolheadX: React.RefObject<THREE.Group | null>;
  buildPlateZ: React.RefObject<THREE.Group | null>;
  umbilicalBlackTube: React.RefObject<THREE.Mesh | null>;
  umbilicalPtfeTube: React.RefObject<THREE.Mesh | null>;
  umbilicalClips: React.RefObject<THREE.Group | null>;
  chamberSpot: React.RefObject<THREE.SpotLight | null>;
  nozzleGlowLight: React.RefObject<THREE.PointLight | null>;
  nozzleBeadMesh: React.RefObject<THREE.Mesh | null>;
  partClipPlane: THREE.Plane;
}

interface OpenCoreXYMachineProps {
  textures: StudioTextureSet;
  machineRefs: OpenCoreXYMachineRefs;
  partGeometry: THREE.BufferGeometry | null;
  partTransform: ModelTransform;
  filamentHex: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  fitsBed: boolean;
  compiledToolpath: CompiledToolpath | null;
  useDemoClip: boolean;
}

/**
 * Updates the arched overhead umbilical cable + white PTFE filament guide tube + 4 orange cable clips
 * so they flex dynamically in real time as the direct-drive toolhead glides in X and Y!
 */
export function updateUmbilicalArch(
  refs: OpenCoreXYMachineRefs,
  headWorldX: number,
  headWorldZ: number
) {
  const start = new THREE.Vector3(headWorldX, 5.88, headWorldZ - 0.06);
  const end = new THREE.Vector3(0.42, 4.95, -1.96);

  // Graceful tall parabolic arch matching the reference open-frame CoreXY silhouette
  const mid1 = new THREE.Vector3(
    THREE.MathUtils.lerp(start.x, end.x, 0.25) - 0.06,
    7.82,
    THREE.MathUtils.lerp(start.z, end.z, 0.28)
  );
  const mid2 = new THREE.Vector3(
    THREE.MathUtils.lerp(start.x, end.x, 0.68) + 0.08,
    7.65,
    THREE.MathUtils.lerp(start.z, end.z, 0.72)
  );

  const blackCurve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);

  // Offset the translucent white PTFE tube cleanly beside the black braided cable
  const ptfeCurve = new THREE.CatmullRomCurve3([
    start.clone().add(new THREE.Vector3(0.11, -0.02, 0.02)),
    mid1.clone().add(new THREE.Vector3(0.10, 0.08, 0.02)),
    mid2.clone().add(new THREE.Vector3(0.09, 0.06, 0.02)),
    end.clone().add(new THREE.Vector3(0.10, 0.0, 0.02)),
  ]);

  if (refs.umbilicalBlackTube.current) {
    const oldGeom = refs.umbilicalBlackTube.current.geometry;
    refs.umbilicalBlackTube.current.geometry = new THREE.TubeGeometry(
      blackCurve,
      28,
      0.046,
      8,
      false
    );
    oldGeom.dispose();
  }

  if (refs.umbilicalPtfeTube.current) {
    const oldGeom = refs.umbilicalPtfeTube.current.geometry;
    refs.umbilicalPtfeTube.current.geometry = new THREE.TubeGeometry(
      ptfeCurve,
      28,
      0.026,
      8,
      false
    );
    oldGeom.dispose();
  }

  // Reposition the 4 vivid orange cable binder clips cleanly along the flexing arch
  if (refs.umbilicalClips.current) {
    const tStops = [0.26, 0.44, 0.62, 0.78];
    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    refs.umbilicalClips.current.children.forEach((child, idx) => {
      const t = tStops[idx];
      if (t === undefined) return;
      const pB = blackCurve.getPoint(t);
      const pP = ptfeCurve.getPoint(t);
      child.position.copy(pB).lerp(pP, 0.45);
      blackCurve.getTangent(t, tangent).normalize();
      quat.setFromUnitVectors(up, tangent);
      child.quaternion.copy(quat);
    });
  }
}

/**
 * Unbranded Open-Frame Large-Format CoreXY 3D Printer.
 * Inspired by the industrial open-extrusion CoreXY architecture in the user's reference photo:
 * - Matte-black & dark graphite aluminum frame with signature vertical #FF641E accent channels
 * - Exposed top CoreXY gantry & precision steel X-rail
 * - Tall unbranded direct-drive toolhead with brass nozzle & dynamically flexing overhead cable/PTFE arch
 * - Side-mounted hex-perforated charcoal filament spool on the outer left frame
 * - Front-center tilted unbranded LCD controller with rotary encoder dial
 * - Rear steel bulkhead with vertical drag chain & twin chrome Z-axis guide rods
 * - Textured PEI heated build plate lowering progressively layer-by-layer (and to bottom upon completion)
 */
export function OpenCoreXYMachine({
  textures,
  machineRefs,
  partGeometry,
  partTransform,
  filamentHex,
  bedXMm,
  bedYMm,
  bedZMm,
  fitsBed,
  compiledToolpath,
  useDemoClip,
}: OpenCoreXYMachineProps) {
  // Prepare transformed part geometry in Three.js Y-up world units (seated at local y = 0 on PEI plate)
  const worldPartGeometry = useMemo(() => {
    if (!partGeometry) return null;
    const cloned = partGeometry.clone();
    const totalScale = partTransform.scale * partTransform.unitFactor;
    cloned.scale(totalScale, totalScale, totalScale);

    const euler = new THREE.Euler(
      THREE.MathUtils.degToRad(partTransform.rotationX),
      THREE.MathUtils.degToRad(partTransform.rotationY),
      THREE.MathUtils.degToRad(partTransform.rotationZ),
      "XYZ"
    );
    cloned.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler));

    cloned.computeBoundingBox();
    if (cloned.boundingBox) {
      const c = new THREE.Vector3();
      cloned.boundingBox.getCenter(c);
      cloned.translate(-c.x, -c.y, -cloned.boundingBox.min.z);
    }

    cloned.rotateX(-Math.PI / 2);
    cloned.scale(MM_TO_WORLD, MM_TO_WORLD, MM_TO_WORLD);
    cloned.computeVertexNormals();
    cloned.computeBoundingBox();
    return cloned;
  }, [partGeometry, partTransform]);

  useEffect(() => {
    return () => {
      worldPartGeometry?.dispose();
    };
  }, [worldPartGeometry]);

  const overflowBoxGeom = useMemo(() => {
    const bx = bedXMm * MM_TO_WORLD;
    const by = bedYMm * MM_TO_WORLD;
    const bz = bedZMm * MM_TO_WORLD;
    const box = new THREE.BoxGeometry(bx, bz, by);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [bedXMm, bedYMm, bedZMm]);

  useEffect(() => {
    return () => overflowBoxGeom.dispose();
  }, [overflowBoxGeom]);

  // Initial dummy geometries for the flexing overhead umbilical tubes (updated immediately by scene loop)
  const initBlackTube = useMemo(() => new THREE.BufferGeometry(), []);
  const initPtfeTube = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => {
    return () => {
      initBlackTube.dispose();
      initPtfeTube.dispose();
    };
  }, [initBlackTube, initPtfeTube]);

  const bedW = Math.max(2.9, bedXMm * MM_TO_WORLD + 0.34);
  const bedD = Math.max(2.9, bedYMm * MM_TO_WORLD + 0.34);

  const matteBlackAlu = {
    color: "#1B1D20",
    metalness: 0.62,
    roughness: 0.38,
    roughnessMap: textures.aluminumRoughness,
    bumpMap: textures.aluminumBump,
    bumpScale: 0.003,
    envMapIntensity: 1.15,
  };

  const darkGraphite = {
    color: "#2A2D33",
    metalness: 0.58,
    roughness: 0.42,
    envMapIntensity: 1.05,
  };

  const anodizedSteel = {
    color: "#CFD4DC",
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.45,
  };

  const signalOrangePlastic = {
    color: "#FF641E",
    roughness: 0.42,
    metalness: 0.06,
  };

  const partClipPlanes = useMemo(
    () => (useDemoClip ? [machineRefs.partClipPlane] : []),
    [useDemoClip, machineRefs.partClipPlane]
  );

  // Frame dimensions: W = 4.64, D = 4.50, H = 5.45 (open architectural CoreXY cube)
  const fx = 2.18; // upright center X
  const fzFront = 2.08;
  const fzRear = -2.08;

  return (
    <group name="OpenCoreXY_Root">
      {/* ============================================================
          1. HEAVY SCULPTED OPEN BASE FRAME + FEET + FRONT LCD MODULE
         ============================================================ */}
      <group name="OpenCoreXY_Base">
        {/* 4 anti-vibration dark rubber feet */}
        {[
          [-fx, 0.06, fzFront],
          [fx, 0.06, fzFront],
          [-fx, 0.06, fzRear],
          [fx, 0.06, fzRear],
        ].map(([x, y, z], i) => (
          <mesh key={`foot-${i}`} position={[x, y, z]} castShadow receiveShadow>
            <cylinderGeometry args={[0.20, 0.22, 0.12, 18]} />
            <meshStandardMaterial color="#101113" roughness={0.85} metalness={0.1} />
          </mesh>
        ))}

        {/* Lower horizontal aluminum extrusion perimeter beams */}
        <mesh position={[0, 0.26, fzFront]} castShadow receiveShadow>
          <boxGeometry args={[4.68, 0.26, 0.30]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>
        <mesh position={[0, 0.26, fzRear]} castShadow receiveShadow>
          <boxGeometry args={[4.68, 0.26, 0.30]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>
        <mesh position={[-fx, 0.26, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.30, 0.26, 4.46]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>
        <mesh position={[fx, 0.26, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.30, 0.26, 4.46]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>

        {/* Subtle recessed dark base electronics deck */}
        <mesh position={[0, 0.19, -0.35]} receiveShadow>
          <boxGeometry args={[4.12, 0.08, 3.62]} />
          <meshStandardMaterial color="#131518" roughness={0.68} metalness={0.35} />
        </mesh>

        {/* Corner cast-aluminum gusset caps */}
        {[
          [-fx, 0.28, fzFront],
          [fx, 0.28, fzFront],
        ].map(([x, y, z], i) => (
          <mesh key={`base-cap-${i}`} position={[x, y, z + 0.05]}>
            <boxGeometry args={[0.38, 0.32, 0.32]} />
            <meshStandardMaterial {...darkGraphite} />
          </mesh>
        ))}

        {/* Front-Center Tilted Unbranded LCD Controller + Rotary Dial (matching reference photo!) */}
        <group
          name="OpenCoreXY_LCD_Module"
          position={[-0.36, 0.36, fzFront + 0.26]}
          rotation={[-0.44, 0, 0]}
        >
          {/* Molded dark housing */}
          <mesh castShadow>
            <boxGeometry args={[1.48, 0.56, 0.16]} />
            <meshStandardMaterial {...matteBlackAlu} />
          </mesh>
          {/* Glossy LCD screen inset (completely unbranded!) */}
          <mesh position={[-0.14, 0.01, 0.082]}>
            <planeGeometry args={[0.92, 0.44]} />
            <meshStandardMaterial
              map={textures.controllerLCD}
              emissiveMap={textures.controllerLCD}
              emissive="#FFFFFF"
              emissiveIntensity={0.62}
              roughness={0.14}
            />
          </mesh>
          {/* Tactile knurled rotary encoder knob on the right of the LCD */}
          <mesh position={[0.50, -0.02, 0.13]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.105, 0.115, 0.12, 24]} />
            <meshStandardMaterial color="#23262B" roughness={0.35} metalness={0.65} />
          </mesh>
          {/* Small orange reset/accent pip beside dial */}
          <mesh position={[0.50, -0.18, 0.085]}>
            <boxGeometry args={[0.07, 0.03, 0.02]} />
            <meshStandardMaterial {...signalOrangePlastic} />
          </mesh>
        </group>
      </group>

      {/* ============================================================
          2. OPEN 4-POST ALUMINUM EXTRUSION FRAME + VERTICAL ORANGE STRIPS
         ============================================================ */}
      <group name="OpenCoreXY_Frame">
        {/* 4 main vertical extruded aluminum corner columns */}
        {[
          [-fx, 2.86, fzFront],
          [fx, 2.86, fzFront],
          [-fx, 2.86, fzRear],
          [fx, 2.86, fzRear],
        ].map(([x, y, z], i) => (
          <mesh key={`col-${i}`} position={[x, y, z]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 5.10, 0.26]} />
            <meshStandardMaterial {...matteBlackAlu} />
          </mesh>
        ))}

        {/* SIGNATURE CONTINUOUS VERTICAL SIGNAL-ORANGE ACCENT STRIPS IN FRONT COLUMNS! */}
        {[-fx, fx].map((sx, i) => (
          <mesh
            key={`orange-strip-${i}`}
            position={[sx, 2.66, fzFront + 0.132]}
          >
            <boxGeometry args={[0.085, 4.35, 0.018]} />
            <meshStandardMaterial {...signalOrangePlastic} />
          </mesh>
        ))}

        {/* Subtle side vertical orange accent strips visible at 3/4 exterior angle */}
        {[-1, 1].map((side) => (
          <mesh
            key={`side-orange-${side}`}
            position={[side * (fx + 0.132), 2.66, fzFront - 0.02]}
          >
            <boxGeometry args={[0.018, 4.35, 0.065]} />
            <meshStandardMaterial {...signalOrangePlastic} />
          </mesh>
        ))}

        {/* Matte-black anodized side fairing panels on upper-rear half of left & right sides */}
        {[-1, 1].map((side) => (
          <group key={`side-cheek-${side}`} position={[side * (fx + 0.04), 2.75, -0.1]}>
            <mesh>
              <boxGeometry args={[0.06, 4.45, 3.72]} />
              <meshStandardMaterial color="#181A1D" roughness={0.58} metalness={0.45} />
            </mesh>
            {/* Recessed inner dark window trim */}
            <mesh position={[side * 0.035, 0.15, 0.1]}>
              <boxGeometry args={[0.02, 3.25, 2.65]} />
              <meshStandardMaterial color="#121316" roughness={0.65} metalness={0.35} />
            </mesh>
          </group>
        ))}

        {/* Solid Matte-Black Steel Rear Bulkhead Panel (completely unbranded — zero logos!) */}
        <mesh position={[0, 2.78, fzRear + 0.16]} receiveShadow>
          <boxGeometry args={[4.12, 4.82, 0.08]} />
          <meshStandardMaterial color="#15171A" roughness={0.55} metalness={0.48} />
        </mesh>

        {/* Subtle machined structural ribs & hex mounting bosses on the rear bulkhead */}
        {[-1.55, 0, 1.55].map((bx, bi) => (
          <mesh key={`rear-rib-${bi}`} position={[bx, 2.78, fzRear + 0.21]}>
            <boxGeometry args={[0.10, 4.65, 0.04]} />
            <meshStandardMaterial {...darkGraphite} />
          </mesh>
        ))}

        {/* Vertical Segmented Black Cable Drag Chain running up rear bulkhead (reference photo!) */}
        <group position={[0.58, 2.45, fzRear + 0.27]}>
          <mesh>
            <boxGeometry args={[0.18, 3.65, 0.10]} />
            <meshStandardMaterial color="#111215" roughness={0.65} metalness={0.3} />
          </mesh>
          {/* Subtle orange inner cable glimpses through drag chain links */}
          {Array.from({ length: 16 }).map((_, li) => (
            <mesh key={`link-${li}`} position={[0, -1.65 + li * 0.22, 0.055]}>
              <boxGeometry args={[0.14, 0.045, 0.015]} />
              <meshStandardMaterial color="#25282E" roughness={0.5} />
            </mesh>
          ))}
        </group>

        {/* Twin front-left & front-right precision chrome Z-axis linear smooth rods + rear center leadscrew */}
        {[
          [-1.78, 2.65, 1.48],
          [-1.52, 2.65, 1.48],
          [1.78, 2.65, 1.48],
          [1.52, 2.65, 1.48],
          [-0.25, 2.65, fzRear + 0.34],
        ].map(([rx, ry, rz], idx) => (
          <mesh key={`zrod-${idx}`} position={[rx, ry, rz]} castShadow>
            <cylinderGeometry
              args={[idx === 4 ? 0.055 : 0.038, idx === 4 ? 0.055 : 0.038, 4.55, 14]}
            />
            <meshStandardMaterial {...anodizedSteel} />
          </mesh>
        ))}

        {/* ============================================================
            3. UPPER HEAVY-DUTY OPEN COREXY GANTRY HOUSING & CORNER TOWERS
           ============================================================ */}
        {/* Left & right sculpted upper Y-axis rail shrouds */}
        {[-fx, fx].map((sx, idx) => (
          <group key={`top-rail-${idx}`} position={[sx, 5.14, 0]}>
            {/* Main side gantry shroud */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.38, 0.62, 4.58]} />
              <meshStandardMaterial {...darkGraphite} />
            </mesh>
            {/* Prominent front corner stepper/idler tower block (signature silhouette in reference photo!) */}
            <mesh position={[0, 0.22, fzFront + 0.04]} castShadow>
              <boxGeometry args={[0.42, 0.96, 0.46]} />
              <meshStandardMaterial {...matteBlackAlu} />
            </mesh>
            {/* Subtle silver chamfered linear Y-rail inside top beam */}
            <mesh position={[idx === 0 ? 0.21 : -0.21, 0.05, 0]}>
              <boxGeometry args={[0.04, 0.09, 4.18]} />
              <meshStandardMaterial {...anodizedSteel} />
            </mesh>
          </group>
        ))}

        {/* Rear upper cross-bridge connecting left & right towers (also anchors the umbilical arch!) */}
        <mesh position={[0, 5.06, fzRear]} castShadow>
          <boxGeometry args={[4.68, 0.44, 0.36]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>

        {/* Clean studio overhead spotlights illuminating the open print bed & helical part */}
        <spotLight
          ref={machineRefs.chamberSpot}
          position={[0, 6.2, 1.4]}
          angle={0.85}
          penumbra={0.65}
          intensity={3.6}
          color="#FFFBF5"
          distance={9.5}
          decay={1.6}
          castShadow
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
        />
        <pointLight
          position={[-1.4, 4.6, 1.2]}
          color="#F5F8FF"
          intensity={1.65}
          distance={7.5}
          decay={1.8}
        />
        <pointLight
          position={[1.4, 4.6, 1.2]}
          color="#FFF5EA"
          intensity={1.95}
          distance={7.5}
          decay={1.8}
        />
      </group>

      {/* ============================================================
          4. LEFT SIDE-MOUNTED CHARCOAL FILAMENT SPOOL (Reference photo!)
         ============================================================ */}
      <group
        name="OpenCoreXY_SideSpool"
        position={[-fx - 0.62, 2.72, 0.05]}
      >
        {/* Cantilevered black steel spool holder spindle arm */}
        <mesh position={[0.32, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.10, 0.10, 0.92, 16]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>
        {/* Spool body (aligned with axis along X just like the photo!) */}
        <group rotation={[0, 0, Math.PI / 2]}>
          {/* Wound glossy-satin charcoal black filament */}
          <mesh castShadow>
            <cylinderGeometry args={[0.92, 0.92, 0.56, 40]} />
            <meshStandardMaterial
              color="#222428"
              roughness={0.34}
              metalness={0.18}
              bumpMap={textures.spoolWindBump}
              bumpScale={0.018}
            />
          </mesh>
          {/* Outer & inner signature spoked dark spool flanges */}
          {[-0.31, 0.31].map((fy, fi) => (
            <group key={`flange-${fi}`} position={[0, fy, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[1.04, 1.04, 0.036, 40]} />
                <meshStandardMaterial color="#181A1E" roughness={0.42} metalness={0.3} />
              </mesh>
              {/* Rim ring highlight */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[1.02, 0.022, 8, 40]} />
                <meshStandardMaterial color="#2C2F36" roughness={0.35} metalness={0.5} />
              </mesh>
            </group>
          ))}
          {/* Center spool core hub */}
          <mesh>
            <cylinderGeometry args={[0.28, 0.28, 0.68, 22]} />
            <meshStandardMaterial color="#141518" roughness={0.5} />
          </mesh>
        </group>
      </group>

      {/* ============================================================
          5. MOVING EXPOSED X-AXIS GANTRY (Y) & DIRECT-DRIVE TOOLHEAD (X)
         ============================================================ */}
      <group
        ref={machineRefs.gantryY}
        name="OpenCoreXY_Gantry_Y"
        position={[0, 5.18, 0]}
      >
        {/* Main dark-steel horizontal X-axis linear beam & precision stainless linear rail */}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[4.28, 0.16, 0.16]} />
          <meshStandardMaterial color="#262930" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.02, 0.095]}>
          <boxGeometry args={[4.16, 0.075, 0.04]} />
          <meshStandardMaterial {...anodizedSteel} />
        </mesh>
        {/* Left & right machined Y-slider end-trucks */}
        {[-2.06, 2.06].map((tx, ti) => (
          <mesh key={`truck-${ti}`} position={[tx, -0.02, 0]} castShadow>
            <boxGeometry args={[0.22, 0.30, 0.42]} />
            <meshStandardMaterial {...matteBlackAlu} />
          </mesh>
        ))}

        {/* Tall Sculpted Unbranded Direct-Drive Extruder Toolhead (nozzles apex at world y = 3.92 = NOZZLE_TIP_Y) */}
        <group
          ref={machineRefs.toolheadX}
          name="OpenCoreXY_Toolhead_X"
          position={[0.0, 0, 0]}
        >
          {/* Upper planetary gearbox & stepper tower rising prominently ABOVE the X-rail (signature silhouette!) */}
          <mesh position={[0, 0.36, 0.10]} castShadow>
            <boxGeometry args={[0.50, 0.66, 0.42]} />
            <meshStandardMaterial {...matteBlackAlu} />
          </mesh>
          {/* Side filament sensor / top umbilical strain-relief turret */}
          <mesh position={[-0.08, 0.72, 0.06]}>
            <cylinderGeometry args={[0.10, 0.13, 0.16, 16]} />
            <meshStandardMaterial {...darkGraphite} />
          </mesh>
          {/* Main front unbranded matte-black shroud & precision cooling duct */}
          <mesh position={[0, -0.24, 0.14]} castShadow>
            <boxGeometry args={[0.52, 0.62, 0.38]} />
            <meshStandardMaterial color="#181A1E" roughness={0.38} metalness={0.55} />
          </mesh>
          {/* Subtle recessed brushed metal accent bar (completely unbranded!) */}
          <mesh position={[0, -0.22, 0.34]}>
            <boxGeometry args={[0.38, 0.045, 0.02]} />
            <meshStandardMaterial color="#5A606A" metalness={0.8} roughness={0.28} />
          </mesh>
          {/* Side cooling blower fan housing */}
          <mesh position={[0.28, -0.28, 0.12]}>
            <boxGeometry args={[0.12, 0.38, 0.30]} />
            <meshStandardMaterial {...darkGraphite} />
          </mesh>
          {/* Lower machined heatsink & dual part-cooling nozzle ducts */}
          <mesh position={[0, -0.78, 0.04]}>
            <boxGeometry args={[0.34, 0.44, 0.28]} />
            <meshStandardMaterial color="#252830" metalness={0.72} roughness={0.32} />
          </mesh>
          {/* Heater block (copper) & thermal sock */}
          <mesh position={[0, -1.08, 0.02]}>
            <boxGeometry args={[0.18, 0.12, 0.18]} />
            <meshStandardMaterial color="#B56E42" metalness={0.86} roughness={0.3} />
          </mesh>
          {/* Golden-brass nozzle tip: apex sits at local y = -1.26 -> world y = 5.18 - 1.26 = 3.92 (NOZZLE_TIP_Y) */}
          <mesh position={[0, -1.205, 0.02]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.046, 0.11, 16]} />
            <meshStandardMaterial
              color="#DDA752"
              metalness={0.92}
              roughness={0.22}
            />
          </mesh>

          {/* Molten active deposition bead + subtle warm light right at nozzle apex */}
          <mesh ref={machineRefs.nozzleBeadMesh} position={[0, -1.26, 0.02]}>
            <sphereGeometry args={[0.026, 10, 10]} />
            <meshStandardMaterial
              color={filamentHex}
              emissive={filamentHex}
              emissiveIntensity={1.65}
            />
          </mesh>
          <pointLight
            ref={machineRefs.nozzleGlowLight}
            position={[0, -1.28, 0.08]}
            color="#FF7830"
            intensity={0.35}
            distance={1.2}
            decay={2}
          />
        </group>
      </group>

      {/* ============================================================
          6. DYNAMICALLY FLEXING OVERHEAD UMBILICAL ARCH + WHITE PTFE + ORANGE CLIPS
         ============================================================ */}
      <group name="OpenCoreXY_Umbilical_Arch">
        <mesh ref={machineRefs.umbilicalBlackTube} geometry={initBlackTube} castShadow>
          <meshStandardMaterial color="#181A1E" roughness={0.72} metalness={0.15} />
        </mesh>
        <mesh ref={machineRefs.umbilicalPtfeTube} geometry={initPtfeTube}>
          <meshPhysicalMaterial
            color="#E4E7EC"
            roughness={0.26}
            metalness={0.04}
            transparent
            opacity={0.88}
            clearcoat={0.5}
          />
        </mesh>
        {/* 4 vivid #FF641E orange umbilical clip rings positioned dynamically along the flexing arch */}
        <group ref={machineRefs.umbilicalClips}>
          {[0, 1, 2, 3].map((ci) => (
            <mesh key={`clip-${ci}`}>
              <boxGeometry args={[0.19, 0.065, 0.11]} />
              <meshStandardMaterial {...signalOrangePlastic} />
            </mesh>
          ))}
        </group>
      </group>

      {/* ============================================================
          7. CANTILEVERED TEXTURED PEI BUILD PLATE & PRINTED PART (BuildPlate_Z)
         ============================================================ */}
      <group
        ref={machineRefs.buildPlateZ}
        name="OpenCoreXY_BuildPlate_Z"
        position={[0, NOZZLE_TIP_Y - 0.77, 0]}
      >
        {/* Textured PEI spring-steel sheet (top surface flush at local y = 0) */}
        <mesh position={[0, -0.015, 0]} receiveShadow castShadow>
          <boxGeometry args={[bedW, 0.03, bedD]} />
          <meshStandardMaterial
            map={textures.peiColor}
            bumpMap={textures.peiBump}
            bumpScale={0.012}
            roughness={0.50}
            metalness={0.44}
            envMapIntensity={1.15}
          />
        </mesh>

        {/* Machined black aluminum heated-bed carrier frame + front finger tab */}
        <mesh position={[0, -0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[bedW + 0.14, 0.095, bedD + 0.12]} />
          <meshStandardMaterial {...matteBlackAlu} />
        </mesh>
        {/* Front metal rim highlight */}
        <mesh position={[0, -0.04, (bedD + 0.12) / 2 + 0.008]}>
          <boxGeometry args={[bedW + 0.08, 0.02, 0.02]} />
          <meshStandardMaterial {...anodizedSteel} />
        </mesh>

        {/* Left & right Z-axis linear bearing brackets gripping the twin vertical chrome rods */}
        {[-1.65, 1.65].map((bx, bi) => (
          <mesh key={`z-arm-${bi}`} position={[bx, -0.11, 1.48]}>
            <boxGeometry args={[0.42, 0.16, 0.24]} />
            <meshStandardMaterial {...darkGraphite} />
          </mesh>
        ))}

        {/* Under-bed cantilevered aluminum support truss */}
        <mesh position={[0, -0.18, -0.42]}>
          <boxGeometry args={[3.35, 0.14, 2.25]} />
          <meshStandardMaterial color="#14161A" roughness={0.6} metalness={0.45} />
        </mesh>

        {/* Overflow warning wireframe ONLY if uploaded model exceeds printer build bounds */}
        {!fitsBed && (
          <lineSegments
            geometry={overflowBoxGeom}
            position={[0, (bedZMm * MM_TO_WORLD) / 2, 0]}
          >
            <lineBasicMaterial color="#FF641E" />
          </lineSegments>
        )}

        {/* Printed part slot parented directly to the moving build plate */}
        <group name="OpenCoreXY_PrintedPart_Slot" position={[0, 0.001, 0]}>
          {compiledToolpath ? (
            <lineSegments geometry={compiledToolpath.geometry}>
              <lineBasicMaterial vertexColors />
            </lineSegments>
          ) : worldPartGeometry ? (
            <mesh geometry={worldPartGeometry} castShadow receiveShadow>
              <meshStandardMaterial
                color={filamentHex}
                roughness={0.74}
                metalness={0.02}
                bumpMap={textures.fdmLayerBump}
                bumpScale={0.0085}
                side={THREE.DoubleSide}
                clippingPlanes={partClipPlanes}
                clipShadows
              />
            </mesh>
          ) : null}
        </group>
      </group>
    </group>
  );
}
