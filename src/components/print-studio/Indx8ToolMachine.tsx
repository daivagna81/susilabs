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

/** World Y height of the active brass nozzle tip inside the enclosed chamber */
export const NOZZLE_TIP_Y = 3.58;

/** Resting bottom Z-position of the build plate once all layers finish printing */
export const BED_FINISHED_BOTTOM_Y = 0.88;

/** Vertical LEFT hinge pivot of the front smoked glass door */
export const DOOR_HINGE_POS: [number, number, number] = [-1.86, 3.22, 2.38];

/** Open front door swing angle around vertical LEFT hinge (-114° outward to left) */
export const DOOR_OPEN_ANGLE_RAD = -((114 * Math.PI) / 180);

export interface Indx8ToolMachineRefs {
  doorPivot: React.RefObject<THREE.Group | null>;
  gantryY: React.RefObject<THREE.Group | null>;
  toolheadX: React.RefObject<THREE.Group | null>;
  buildPlateZ: React.RefObject<THREE.Group | null>;
  activeSpoolRoll: React.RefObject<THREE.Group | null>;
  chamberLightLeft: React.RefObject<THREE.PointLight | null>;
  chamberLightRight: React.RefObject<THREE.PointLight | null>;
  chamberSpot: React.RefObject<THREE.SpotLight | null>;
  chamberLedMat: React.RefObject<THREE.MeshStandardMaterial | null>;
  bedLedMat: React.RefObject<THREE.MeshStandardMaterial | null>;
  nozzleGlowLight: React.RefObject<THREE.PointLight | null>;
  nozzleBeadMesh: React.RefObject<THREE.Mesh | null>;
  partClipPlane: THREE.Plane;
}

interface Indx8ToolMachineProps {
  textures: StudioTextureSet;
  machineRefs: Indx8ToolMachineRefs;
  partGeometry: THREE.BufferGeometry | null;
  partTransform: ModelTransform;
  /** Currently printing filament colour — dynamically synced to the active external spool & feed line! */
  filamentHex: string;
  /** Multi-colour AMS mode toggle: false = single active external spool (Non-AMS), true = 8-spool AMS array */
  amsEnabled: boolean;
  /** Ordered list of active filament hexes assigned to slots 1..N when AMS is enabled */
  activeAmsHexes: string[];
  /** Secondary inventory swatch hex colors displayed across standby external spools */
  neighborSpoolHexes: string[];
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  fitsBed: boolean;
  compiledToolpath: CompiledToolpath | null;
  useDemoClip: boolean;
}

/**
 * Helper: rounded rectangle THREE.Shape centered at (0,0).
 */
function createRoundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw, hh);
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return s;
}

/**
 * Open-front U-shaped matte-black steel exoskeleton cabinet shell so the front doorway is 100% unobstructed.
 */
function createExoskeletonBodyGeometry(): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  const hw = 2.32; // 4.64 wide
  const hd = 2.34; // 4.68 deep
  const r = 0.16;
  const wallT = 0.24;
  const frontReturn = 0.44;
  const innerX = hw - frontReturn; // 1.88 doorway half-width

  const zFront = -hd;
  const zRear = hd;

  outer.moveTo(innerX, zFront);
  outer.lineTo(hw - r, zFront);
  outer.quadraticCurveTo(hw, zFront, hw, zFront + r);
  outer.lineTo(hw, zRear - r);
  outer.quadraticCurveTo(hw, zRear, hw - r, zRear);
  outer.lineTo(-hw + r, zRear);
  outer.quadraticCurveTo(-hw, zRear, -hw, zRear - r);
  outer.lineTo(-hw, zFront + r);
  outer.quadraticCurveTo(-hw, zFront, -hw + r, zFront);
  outer.lineTo(-innerX, zFront);
  outer.lineTo(-innerX, zFront + 0.24);
  outer.lineTo(-hw + wallT, zFront + 0.24);
  outer.lineTo(-hw + wallT, zRear - wallT);
  outer.lineTo(hw - wallT, zRear - wallT);
  outer.lineTo(hw - wallT, zFront + 0.24);
  outer.lineTo(innerX, zFront + 0.24);
  outer.closePath();

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth: 5.98,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeBoundingBox();
  if (geom.boundingBox) {
    const cy = (geom.boundingBox.min.y + geom.boundingBox.max.y) / 2;
    geom.translate(0, -cy, 0);
  }
  return geom;
}

/**
 * Front steel bezel surround framing the tall enclosed doorway (width 3.74, height 5.26).
 */
function createFrontSurroundGeometry(): THREE.ExtrudeGeometry {
  const outer = createRoundedRect(4.64, 6.02, 0.16);
  const hole = new THREE.Path();
  const hw = 1.87;
  const topY = 2.74;
  const botY = -2.48;
  const hr = 0.04;
  hole.moveTo(-hw + hr, botY);
  hole.lineTo(hw - hr, botY);
  hole.quadraticCurveTo(hw, botY, hw, botY + hr);
  hole.lineTo(hw, topY - hr);
  hole.quadraticCurveTo(hw, topY, hw - hr, topY);
  hole.lineTo(-hw + hr, topY);
  hole.quadraticCurveTo(-hw, topY, -hw, topY - hr);
  hole.lineTo(-hw, botY + hr);
  hole.quadraticCurveTo(-hw, botY, -hw + hr, botY);
  outer.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geom.center();
  return geom;
}

/**
 * Signature tapered trapezoidal top-hat filtration hood sitting atop the cabinet.
 */
function createTopHatHoodGeometry(): THREE.ExtrudeGeometry {
  // Side cross-section in (Z, Y) extruded along X
  const s = new THREE.Shape();
  s.moveTo(-1.82, 0);
  s.lineTo(1.78, 0);
  s.lineTo(1.38, 1.18);
  s.lineTo(-1.42, 1.18);
  s.closePath();

  const geom = new THREE.ExtrudeGeometry(s, {
    depth: 3.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  geom.rotateY(-Math.PI / 2);
  geom.computeBoundingBox();
  if (geom.boundingBox) {
    const cx = (geom.boundingBox.min.x + geom.boundingBox.max.x) / 2;
    const cz = (geom.boundingBox.min.z + geom.boundingBox.max.z) / 2;
    geom.translate(-cx, -geom.boundingBox.min.y, -cz);
  }
  return geom;
}

/**
 * Generates the 8 internal upper PTFE feed tubes rising out of the 8-tool induction dock
 * plus 4 exterior upper-left arched PTFE guide tubes matching the reference silhouette.
 */
function createAllPTFETubes(): {
  internalTubes: THREE.TubeGeometry[];
  leftLoopTubes: THREE.TubeGeometry[];
} {
  const internalTubes: THREE.TubeGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const sx = (i - 3.5) * 0.43;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 5.26, 1.38),
      new THREE.Vector3(sx * 0.96, 5.66, 1.18),
      new THREE.Vector3(sx * 0.88, 6.08, 0.72),
    ]);
    internalTubes.push(new THREE.TubeGeometry(curve, 16, 0.024, 8, false));
  }

  // Signature 4 slender translucent PTFE tubes arching out the top-left shoulder toward the left spools
  const leftLoopTubes: THREE.TubeGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const spread = i * 0.075;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.58, 6.42 - spread * 0.5, 0.95 - spread),
      new THREE.Vector3(-2.38 - spread * 0.6, 6.95 - spread * 0.4, 1.05 - spread),
      new THREE.Vector3(-2.54 - spread * 0.4, 5.95, 1.15 - spread),
      new THREE.Vector3(-2.46, 5.15, 1.12 - spread),
    ]);
    leftLoopTubes.push(new THREE.TubeGeometry(curve, 22, 0.018, 8, false));
  }

  return { internalTubes, leftLoopTubes };
}

/**
 * Unbranded Enclosed 8-Tool Induction CoreXY Studio Printer
 * (Modeled on the CORE One L + INDX 8-tool silhouette with zero brand names).
 *
 * Highlights:
 * - Matte-black steel exoskeleton, vented trapezoidal top-hat hood, tilted front-center LCD + dial
 * - Signature vertical chamfered #FF641E orange handle along the right edge of the smoked glass door
 * - 8-slot upper induction toolchanger dock with 8 vertical feed tubes & parked metallic tool cradles
 * - 8 external side-mounted filament spools (4 on left, 4 on right) with hex-spoked flanges
 * - Active front-left upper external spool + filament strand dynamically matches the selected printing colour
 *   and slowly unwinds while printing!
 */
export function Indx8ToolMachine({
  textures,
  machineRefs,
  partGeometry,
  partTransform,
  filamentHex,
  amsEnabled,
  activeAmsHexes,
  neighborSpoolHexes,
  bedXMm,
  bedYMm,
  bedZMm,
  fitsBed,
  compiledToolpath,
  useDemoClip,
}: Indx8ToolMachineProps) {
  const hwGeoms = useMemo(() => {
    const bodyWrap = createExoskeletonBodyGeometry();
    const frontSurround = createFrontSurroundGeometry();
    const topHat = createTopHatHoodGeometry();
    const tubes = createAllPTFETubes();
    return { bodyWrap, frontSurround, topHat, ...tubes };
  }, []);

  useEffect(() => {
    return () => {
      hwGeoms.bodyWrap.dispose();
      hwGeoms.frontSurround.dispose();
      hwGeoms.topHat.dispose();
      hwGeoms.internalTubes.forEach((g) => g.dispose());
      hwGeoms.leftLoopTubes.forEach((g) => g.dispose());
    };
  }, [hwGeoms]);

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

  const bedW = Math.max(2.96, bedXMm * MM_TO_WORLD + 0.4);
  const bedD = Math.max(2.96, bedYMm * MM_TO_WORLD + 0.4);

  const mattePowderSteel = {
    color: "#1B1D21",
    metalness: 0.56,
    roughness: 0.44,
    roughnessMap: textures.aluminumRoughness,
    bumpMap: textures.aluminumBump,
    bumpScale: 0.004,
    envMapIntensity: 1.15,
  };

  const darkGraphite = {
    color: "#282B31",
    metalness: 0.60,
    roughness: 0.38,
    envMapIntensity: 1.1,
  };

  const chromeSteel = {
    color: "#D3D8E0",
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.45,
  };

  const signalOrangeAccent = {
    color: "#FF641E",
    roughness: 0.36,
    metalness: 0.08,
  };

  // Resolve external side spools:
  // - Non-AMS mode: ONLY the 1 active Front-Left Upper spool (L-FU) is mounted, matching & unwinding with the live print.
  // - AMS mode: all 8 external side spools (4 Left + 4 Right) are mounted, with active AMS colours mapped onto the hero slots first!
  const spoolDefs = useMemo(() => {
    const fallback = [
      "#B9332B", // Slot 1: Right-Front Upper
      "#858990", // Slot 2: Left-Front Lower
      "#DCA628", // Slot 3: Right-Front Lower
      "#2E604A", // Slot 4: Right-Rear Upper
      "#ECE6DA", // Slot 5: Right-Rear Lower
      "#265599", // Slot 6: Left-Rear Upper
      "#1C1D20", // Slot 7: Left-Rear Lower
    ];
    const activeCount = amsEnabled ? Math.max(1, activeAmsHexes.length) : 1;
    const slotPositions = [
      { id: "L-FU", x: -2.76, y: 4.18, z: 0.92, side: -1 },
      { id: "R-FU", x: 2.76, y: 4.18, z: 0.92, side: 1 },
      { id: "L-FL", x: -2.76, y: 1.66, z: 0.92, side: -1 },
      { id: "R-FL", x: 2.76, y: 1.66, z: 0.92, side: 1 },
      { id: "R-RU", x: 2.76, y: 4.18, z: -1.16, side: 1 },
      { id: "R-RL", x: 2.76, y: 1.66, z: -1.16, side: 1 },
      { id: "L-RU", x: -2.76, y: 4.18, z: -1.16, side: -1 },
      { id: "L-RL", x: -2.76, y: 1.66, z: -1.16, side: -1 },
    ];

    if (!amsEnabled) {
      return [
        {
          ...slotPositions[0],
          color: filamentHex,
          isActive: true,
          isLoadedAms: true,
        },
      ];
    }

    let standbyCursor = 0;
    return slotPositions.map((pos, idx) => {
      if (idx === 0) {
        return {
          ...pos,
          color: activeAmsHexes[0] || filamentHex,
          isActive: true,
          isLoadedAms: true,
        };
      }
      if (idx < activeCount && activeAmsHexes[idx]) {
        return {
          ...pos,
          color: activeAmsHexes[idx],
          isActive: false,
          isLoadedAms: true,
        };
      }
      const standbyColor =
        neighborSpoolHexes[standbyCursor] || fallback[(idx - 1) % fallback.length];
      standbyCursor += 1;
      return {
        ...pos,
        color: standbyColor,
        isActive: false,
        isLoadedAms: false,
      };
    });
  }, [amsEnabled, activeAmsHexes, filamentHex, neighborSpoolHexes]);

  const partClipPlanes = useMemo(
    () => (useDemoClip ? [machineRefs.partClipPlane] : []),
    [useDemoClip, machineRefs.partClipPlane]
  );

  return (
    <group name="Indx8Tool_Root">
      {/* ============================================================
          1. MATTE-BLACK STEEL EXOSKELETON CABINET + FEET + FRONT LCD
         ============================================================ */}
      <group name="Indx8Tool_Cabinet">
        {/* 4 sculpted anti-vibration rubber feet */}
        {[
          [-1.95, 0.06, 1.98],
          [1.95, 0.06, 1.98],
          [-1.95, 0.06, -1.98],
          [1.95, 0.06, -1.98],
        ].map(([x, y, z], i) => (
          <mesh key={`foot-${i}`} position={[x, y, z]} castShadow receiveShadow>
            <boxGeometry args={[0.52, 0.12, 0.52]} />
            <meshStandardMaterial color="#0F1012" roughness={0.88} metalness={0.1} />
          </mesh>
        ))}

        {/* Open-front matte-black folded steel body wrap */}
        <mesh
          geometry={hwGeoms.bodyWrap}
          position={[0, 3.12, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial {...mattePowderSteel} />
        </mesh>

        {/* Sculpted front matte-black surround bezel */}
        <mesh
          geometry={hwGeoms.frontSurround}
          position={[0, 3.12, 2.24]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial {...mattePowderSteel} />
        </mesh>

        {/* Solid dark interior floor, ceiling, and rear bulkhead */}
        <mesh position={[0, 0.38, -0.05]} receiveShadow>
          <boxGeometry args={[4.26, 0.24, 4.32]} />
          <meshStandardMaterial color="#121316" roughness={0.78} metalness={0.25} />
        </mesh>
        <mesh position={[0, 6.08, 0]}>
          <boxGeometry args={[4.42, 0.18, 4.46]} />
          <meshStandardMaterial {...mattePowderSteel} />
        </mesh>
        <mesh position={[0, 3.15, -2.14]}>
          <boxGeometry args={[4.24, 5.65, 0.16]} />
          <meshStandardMaterial color="#131518" roughness={0.72} metalness={0.32} />
        </mesh>

        {/* Dark beveled inner door frame reveal */}
        <mesh position={[-1.88, 3.22, 2.26]}>
          <boxGeometry args={[0.05, 5.26, 0.22]} />
          <meshStandardMaterial color="#101114" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[1.88, 3.22, 2.26]}>
          <boxGeometry args={[0.05, 5.26, 0.22]} />
          <meshStandardMaterial color="#101114" roughness={0.5} metalness={0.4} />
        </mesh>

        {/* Side recessed ventilation & spool-mount bay detail pockets */}
        {[-1, 1].map((side) => (
          <mesh
            key={`side-recess-${side}`}
            position={[side * 2.34, 2.95, -0.08]}
          >
            <boxGeometry args={[0.04, 4.7, 3.55]} />
            <meshStandardMaterial color="#15171A" roughness={0.62} metalness={0.38} />
          </mesh>
        ))}

        {/* Front-Center Recessed Tilted Unbranded LCD Controller + Rotary Dial (matching photo!) */}
        <group
          name="Indx8Tool_FrontLCD"
          position={[-0.14, 0.36, 2.46]}
          rotation={[-0.36, 0, 0]}
        >
          <mesh castShadow>
            <boxGeometry args={[1.46, 0.54, 0.16]} />
            <meshStandardMaterial {...mattePowderSteel} />
          </mesh>
          {/* Thin matte warm-accent left endcap trim (unbranded) */}
          <mesh position={[-0.68, 0, 0.04]}>
            <boxGeometry args={[0.05, 0.44, 0.10]} />
            <meshStandardMaterial color="#5E4942" roughness={0.5} />
          </mesh>
          {/* Glossy unbranded 6-tile OLED screen */}
          <mesh position={[-0.10, 0.01, 0.082]}>
            <planeGeometry args={[0.92, 0.44]} />
            <meshStandardMaterial
              map={textures.controllerLCD}
              emissiveMap={textures.controllerLCD}
              emissive="#FFFFFF"
              emissiveIntensity={0.62}
              roughness={0.14}
            />
          </mesh>
          {/* Knurled rotary encoder dial */}
          <mesh position={[0.52, -0.02, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.10, 0.11, 0.11, 22]} />
            <meshStandardMaterial color="#25282E" roughness={0.32} metalness={0.68} />
          </mesh>
        </group>
      </group>

      {/* ============================================================
          2. SIGNATURE TAPERED VENTED TOP-HAT FILTRATION HOOD
         ============================================================ */}
      <group name="Indx8Tool_TopHat" position={[0, 6.14, -0.08]}>
        <mesh geometry={hwGeoms.topHat} castShadow receiveShadow>
          <meshStandardMaterial {...mattePowderSteel} />
        </mesh>

        {/* Two crisp rows of 14 vertical exhaust louver slots across the front sloped face */}
        {Array.from({ length: 14 }).map((_, i) => {
          const vx = (i - 6.5) * 0.205;
          return (
            <group key={`vent-${i}`}>
              {/* Upper vent louver row */}
              <mesh position={[vx, 0.78, 1.62]} rotation={[-0.33, 0, 0]}>
                <boxGeometry args={[0.075, 0.30, 0.08]} />
                <meshStandardMaterial color="#07080A" roughness={0.95} />
              </mesh>
              {/* Lower vent louver row */}
              <mesh position={[vx, 0.36, 1.76]} rotation={[-0.33, 0, 0]}>
                <boxGeometry args={[0.075, 0.30, 0.08]} />
                <meshStandardMaterial color="#07080A" roughness={0.95} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Upper-left arched external PTFE guide bundle leading toward left spools */}
      <group name="Indx8Tool_LeftExternalPTFE">
        {(amsEnabled ? hwGeoms.leftLoopTubes : hwGeoms.leftLoopTubes.slice(0, 1)).map(
          (g, idx) => {
            const tubeHex =
              idx === 0
                ? filamentHex
                : idx === 1 && amsEnabled && activeAmsHexes[2]
                  ? activeAmsHexes[2]
                  : "#D6DBE2";
            const isActiveTube = idx === 0 || (idx === 1 && amsEnabled && Boolean(activeAmsHexes[2]));
            return (
              <mesh key={`lptfe-${idx}`} geometry={g}>
                <meshPhysicalMaterial
                  color={tubeHex}
                  roughness={0.26}
                  metalness={0.05}
                  transparent
                  opacity={isActiveTube ? 0.92 : 0.68}
                  clearcoat={0.5}
                />
              </mesh>
            );
          }
        )}
      </group>

      {/* ============================================================
          3. EIGHT EXTERNAL SIDE-MOUNTED FILAMENT SPOOLS (4 LEFT + 4 RIGHT)
             Active Front-Left Upper Spool MATCHES & UNWINDS WITH ACTIVE PRINT!
         ============================================================ */}
      <group name="Indx8Tool_ExternalSpools">
        {spoolDefs.map((sp) => (
          <group
            key={sp.id}
            position={[sp.x, sp.y, sp.z]}
          >
            {/* Cantilevered matte-black side spindle bracket */}
            <mesh
              position={[-sp.side * 0.28, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.14, 0.14, 0.65, 16]} />
              <meshStandardMaterial {...mattePowderSteel} />
            </mesh>
            {/* Outer retaining lock hub */}
            <mesh
              position={[sp.side * 0.34, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.20, 0.22, 0.14, 16]} />
              <meshStandardMaterial {...darkGraphite} />
            </mesh>

            {/* Rotating Spool Assembly (active spool slowly unwinds during live printing!) */}
            <group
              ref={sp.isActive ? machineRefs.activeSpoolRoll : undefined}
              rotation={[0, 0, Math.PI / 2]}
            >
              {/* Wound filament coil — dynamically reflects active printing & AMS colours! */}
              <mesh castShadow receiveShadow>
                <cylinderGeometry args={[0.82, 0.82, 0.56, 36]} />
                <meshStandardMaterial
                  color={sp.color}
                  roughness={0.42}
                  metalness={0.06}
                  bumpMap={textures.spoolWindBump}
                  bumpScale={0.018}
                  emissive={sp.isLoadedAms ? sp.color : "#000000"}
                  emissiveIntensity={sp.isActive ? 0.1 : sp.isLoadedAms ? 0.05 : 0}
                />
              </mesh>
              {/* Left & right spoked dark-black hex-rim flanges */}
              {[-0.31, 0.31].map((fy, fi) => (
                <group key={fi} position={[0, fy, 0]}>
                  <mesh castShadow>
                    <cylinderGeometry args={[0.95, 0.95, 0.035, 36]} />
                    <meshStandardMaterial color="#16181C" roughness={0.45} metalness={0.28} />
                  </mesh>
                  <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.93, 0.022, 8, 36]} />
                    <meshStandardMaterial
                      color={sp.isLoadedAms ? "#444954" : "#262930"}
                      roughness={0.35}
                      metalness={0.45}
                    />
                  </mesh>
                </group>
              ))}
              {/* Center hub core */}
              <mesh>
                <cylinderGeometry args={[0.26, 0.26, 0.64, 20]} />
                <meshStandardMaterial color="#121316" roughness={0.55} />
              </mesh>
            </group>

            {/* Vertical taut coloured filament strand feeding neatly from spool rim into top manifold */}
            <mesh position={[-sp.side * 0.24, 0.88, 0.14]}>
              <cylinderGeometry args={[0.014, 0.014, 1.45, 8]} />
              <meshStandardMaterial
                color={sp.color}
                roughness={0.35}
                emissive={sp.isLoadedAms ? sp.color : "#000000"}
                emissiveIntensity={sp.isActive ? 0.28 : sp.isLoadedAms ? 0.14 : 0}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* ============================================================
          4. INTERIOR CHAMBER + 8-TOOL INDUCTION DOCK RACK + LEDS
         ============================================================ */}
      <group name="Indx8Tool_Chamber">
        {/* Matte dark charcoal interior side walls & rear wall */}
        <mesh position={[-1.85, 3.16, -0.05]}>
          <boxGeometry args={[0.06, 5.25, 4.05]} />
          <meshStandardMaterial color="#141518" roughness={0.76} metalness={0.25} />
        </mesh>
        <mesh position={[1.85, 3.16, -0.05]}>
          <boxGeometry args={[0.06, 5.25, 4.05]} />
          <meshStandardMaterial color="#141518" roughness={0.76} metalness={0.25} />
        </mesh>
        <mesh position={[0, 3.16, -1.96]}>
          <boxGeometry args={[3.72, 5.25, 0.06]} />
          <meshStandardMaterial color="#121316" roughness={0.78} metalness={0.22} />
        </mesh>

        {/* Twin vertical chrome Z-axis linear guide rods */}
        {[
          [-1.68, 2.85, 1.32],
          [1.68, 2.85, 1.32],
          [-1.68, 2.85, -1.42],
          [1.68, 2.85, -1.42],
        ].map(([rx, ry, rz], idx) => (
          <mesh key={`zrod-${idx}`} position={[rx, ry, rz]}>
            <cylinderGeometry args={[0.036, 0.036, 4.8, 12]} />
            <meshStandardMaterial {...chromeSteel} />
          </mesh>
        ))}

        {/* Dual vertical chamber LED light strips along upper front corners */}
        {[-1, 1].map((side) => (
          <group
            key={`cled-${side}`}
            position={[side * 1.76, 3.35, 1.62]}
            rotation={[0, -side * 0.45, 0]}
          >
            <mesh>
              <boxGeometry args={[0.05, 1.35, 0.04]} />
              <meshStandardMaterial color="#202328" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0, 0.022]}>
              <planeGeometry args={[0.036, 1.28]} />
              <meshStandardMaterial
                ref={side === -1 ? machineRefs.chamberLedMat : undefined}
                color="#FFFFFF"
                emissive="#F4F8FF"
                emissiveIntensity={1.8}
              />
            </mesh>
          </group>
        ))}

        {/* Chamber interior lights ramped dynamically with scroll door opening */}
        <pointLight
          ref={machineRefs.chamberLightLeft}
          position={[-1.4, 3.5, 1.3]}
          color="#F5F8FF"
          intensity={1.6}
          distance={7.5}
          decay={1.8}
        />
        <pointLight
          ref={machineRefs.chamberLightRight}
          position={[1.4, 3.5, 1.3]}
          color="#FFF7EE"
          intensity={2.1}
          distance={7.5}
          decay={1.8}
        />
        <spotLight
          ref={machineRefs.chamberSpot}
          position={[0, 5.2, 1.2]}
          angle={0.85}
          penumbra={0.65}
          intensity={3.4}
          color="#FFFBF5"
          distance={8.5}
          decay={1.6}
          castShadow
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
        />

        {/* ============================================================
            SIGNATURE 8-TOOL PASSIVE INDUCTION DOCK RACK (Unbranded!)
           ============================================================ */}
        <group name="Indx8Tool_DockRack">
          {/* 8 translucent PTFE feed tubes descending from the top manifold into each dock */}
          {hwGeoms.internalTubes.map((tg, ti) => {
            const loadedColor = amsEnabled
              ? activeAmsHexes[ti]
              : ti === 0
                ? filamentHex
                : undefined;
            return (
              <mesh key={`int-tube-${ti}`} geometry={tg}>
                <meshPhysicalMaterial
                  color={loadedColor ?? (amsEnabled ? "#CFD4DC" : "#4E545E")}
                  roughness={0.28}
                  metalness={0.05}
                  transparent
                  opacity={loadedColor ? 0.95 : amsEnabled ? 0.52 : 0.24}
                />
              </mesh>
            );
          })}

          {/* Main black anodized 8-tool front dock manifold rail (y = 4.65..5.32) */}
          <mesh position={[0, 4.98, 1.46]} castShadow>
            <boxGeometry args={[3.62, 0.72, 0.24]} />
            <meshStandardMaterial {...mattePowderSteel} />
          </mesh>
          {/* Lower horizontal slotted rail beam */}
          <mesh position={[0, 4.52, 1.48]}>
            <boxGeometry args={[3.62, 0.14, 0.26]} />
            <meshStandardMaterial {...darkGraphite} />
          </mesh>

          {/* 8 evenly spaced induction tool bays (active single or AMS slots glow with live colour!) */}
          {Array.from({ length: 8 }).map((_, idx) => {
            const tx = (idx - 3.5) * 0.43;
            const isPrimaryActive = idx === 0;
            const isAmsLoaded = amsEnabled && idx < activeAmsHexes.length;
            const ledColor = isPrimaryActive
              ? "#FF641E"
              : isAmsLoaded
                ? activeAmsHexes[idx]
                : amsEnabled
                  ? "#DCEBFF"
                  : "#2E333B";
            const ledIntensity = isPrimaryActive
              ? 3.0
              : isAmsLoaded
                ? 2.4
                : amsEnabled
                  ? 1.15
                  : 0.25;
            return (
              <group key={`dock-${idx}`} position={[tx, 4.98, 1.56]}>
                {/* Recessed circular induction socket collar */}
                <mesh position={[0, 0.08, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.13, 0.14, 0.06, 16]} />
                  <meshStandardMaterial color="#101114" roughness={0.45} metalness={0.55} />
                </mesh>
                {/* Micro status indicator dot */}
                <mesh position={[0, 0.26, 0.04]}>
                  <boxGeometry args={[0.048, 0.048, 0.015]} />
                  <meshStandardMaterial
                    color={ledColor}
                    emissive={ledColor}
                    emissiveIntensity={ledIntensity}
                  />
                </mesh>
                {/* Parked lower toolhead nozzle assembly & machined cradle */}
                <mesh position={[0, -0.22, 0.01]}>
                  <cylinderGeometry args={[0.075, 0.06, 0.24, 14]} />
                  <meshStandardMaterial color="#3B3F47" metalness={0.82} roughness={0.28} />
                </mesh>
                <mesh position={[0, -0.37, 0.01]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.032, 0.07, 10]} />
                  <meshStandardMaterial color="#C89B54" metalness={0.9} roughness={0.25} />
                </mesh>
              </group>
            );
          })}
        </group>

        {/* ============================================================
            5. COREXY GANTRY (Y) & ACTIVE INDUCTION TOOLHEAD (X)
           ============================================================ */}
        <group ref={machineRefs.gantryY} name="Indx8Tool_Gantry_Y" position={[0, 4.22, 0]}>
          {/* Twin brushed steel horizontal X-axis rails */}
          <mesh position={[0, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.036, 0.036, 3.58, 14]} />
            <meshStandardMaterial {...chromeSteel} />
          </mesh>
          <mesh position={[0, -0.07, -0.04]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.03, 0.03, 3.58, 14]} />
            <meshStandardMaterial color="#2A2E35" roughness={0.35} metalness={0.75} />
          </mesh>

          {/* Compact High-Speed Active Induction Toolhead (apex at local y = -0.64 -> world y = 3.58 = NOZZLE_TIP_Y) */}
          <group ref={machineRefs.toolheadX} name="Indx8Tool_Toolhead_X" position={[0.3, 0, 0]}>
            <mesh position={[0, -0.14, -0.04]} castShadow>
              <boxGeometry args={[0.46, 0.52, 0.36]} />
              <meshStandardMaterial {...mattePowderSteel} />
            </mesh>
            {/* Machined dark-titanium front induction shroud */}
            <mesh position={[0, -0.16, 0.16]} castShadow>
              <boxGeometry args={[0.38, 0.44, 0.10]} />
              <meshStandardMaterial {...darkGraphite} />
            </mesh>
            {/* Subtle glowing filament colour indicator strip on front of active toolhead */}
            <mesh position={[0, -0.02, 0.215]}>
              <boxGeometry args={[0.24, 0.032, 0.015]} />
              <meshStandardMaterial
                color={filamentHex}
                emissive={filamentHex}
                emissiveIntensity={1.6}
              />
            </mesh>
            {/* Copper induction heating collar */}
            <mesh position={[0, -0.49, 0.02]}>
              <cylinderGeometry args={[0.085, 0.085, 0.11, 16]} />
              <meshStandardMaterial color="#B86F43" metalness={0.88} roughness={0.28} />
            </mesh>
            {/* Golden brass nozzle tip: apex at local y = -0.64 -> world y = 4.22 - 0.64 = 3.58 (NOZZLE_TIP_Y) */}
            <mesh position={[0, -0.59, 0.02]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.044, 0.10, 16]} />
              <meshStandardMaterial color="#DDA752" metalness={0.92} roughness={0.22} />
            </mesh>
            {/* Active molten filament bead + warm micro-light */}
            <mesh ref={machineRefs.nozzleBeadMesh} position={[0, -0.64, 0.02]}>
              <sphereGeometry args={[0.026, 10, 10]} />
              <meshStandardMaterial
                color={filamentHex}
                emissive={filamentHex}
                emissiveIntensity={1.65}
              />
            </mesh>
            <pointLight
              ref={machineRefs.nozzleGlowLight}
              position={[0, -0.66, 0.08]}
              color="#FF7830"
              intensity={0.35}
              distance={1.2}
              decay={2}
            />
          </group>
        </group>

        {/* ============================================================
            6. TEXTURED PEI BUILD PLATE + SIGNATURE COOL-WHITE FRONT LED BAR
           ============================================================ */}
        <group
          ref={machineRefs.buildPlateZ}
          name="Indx8Tool_BuildPlate_Z"
          position={[0, NOZZLE_TIP_Y - 0.77, 0]}
        >
          {/* Textured PEI spring-steel plate flush at local y = 0 */}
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
          {/* Heated bed aluminum chassis */}
          <mesh position={[0, -0.085, 0]} castShadow receiveShadow>
            <boxGeometry args={[bedW + 0.14, 0.10, bedD + 0.14]} />
            <meshStandardMaterial {...mattePowderSteel} />
          </mesh>
          {/* Signature full-width cool-white front bed LED bar (prominent in reference photo!) */}
          <mesh position={[0, -0.105, (bedD + 0.14) / 2 + 0.012]}>
            <boxGeometry args={[bedW - 0.06, 0.042, 0.022]} />
            <meshStandardMaterial
              ref={machineRefs.bedLedMat}
              color="#EEF5FF"
              emissive="#DCEBFF"
              emissiveIntensity={2.2}
            />
          </mesh>
          {/* Under-bed Z truss */}
          <mesh position={[0, -0.20, -0.45]}>
            <boxGeometry args={[3.1, 0.16, 1.9]} />
            <meshStandardMaterial color="#121316" roughness={0.65} metalness={0.4} />
          </mesh>

          {!fitsBed && (
            <lineSegments
              geometry={overflowBoxGeom}
              position={[0, (bedZMm * MM_TO_WORLD) / 2, 0]}
            >
              <lineBasicMaterial color="#FF641E" />
            </lineSegments>
          )}

          {/* Printed part slot parented directly to the build plate.
              Always renders the realistic solid PBR shaded mesh with FDM layer-line bump
              and nozzle-height clipping plane, even while real OrcaSlicer toolpaths drive
              the nozzle X/Y/Z motion and exact layer count. */}
          <group name="Indx8Tool_PrintedPart_Slot" position={[0, 0.001, 0]}>
            {worldPartGeometry ? (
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

      {/* ============================================================
          7. LEFT-HINGED SMOKED GLASS DOOR + SIGNATURE VERTICAL ORANGE HANDLE
         ============================================================ */}
      <group
        ref={machineRefs.doorPivot}
        name="Indx8Tool_FrontDoor_Pivot"
        position={DOOR_HINGE_POS}
      >
        {/* Twin dark-steel barrel hinges along the vertical LEFT axis */}
        {[1.32, -1.46].map((hy, hi) => (
          <group key={hi} position={[0.02, hy, 0.04]}>
            <mesh position={[-0.02, 0, 0.02]}>
              <cylinderGeometry args={[0.048, 0.048, 0.46, 16]} />
              <meshStandardMaterial {...darkGraphite} />
            </mesh>
            <mesh position={[0.10, 0, -0.008]}>
              <boxGeometry args={[0.20, 0.42, 0.032]} />
              <meshStandardMaterial {...darkGraphite} />
            </mesh>
          </group>
        ))}

        {/* Matte-black door perimeter frame */}
        <mesh position={[0.055, 0, 0.02]}>
          <boxGeometry args={[0.11, 5.22, 0.06]} />
          <meshStandardMaterial color="#121417" roughness={0.32} metalness={0.5} />
        </mesh>
        <mesh position={[3.685, 0, 0.02]}>
          <boxGeometry args={[0.11, 5.22, 0.06]} />
          <meshStandardMaterial color="#121417" roughness={0.32} metalness={0.5} />
        </mesh>
        <mesh position={[1.87, 2.555, 0.02]}>
          <boxGeometry args={[3.74, 0.11, 0.06]} />
          <meshStandardMaterial color="#121417" roughness={0.32} metalness={0.5} />
        </mesh>
        <mesh position={[1.87, -2.555, 0.02]}>
          <boxGeometry args={[3.74, 0.11, 0.06]} />
          <meshStandardMaterial color="#121417" roughness={0.32} metalness={0.5} />
        </mesh>

        {/* Lightly smoked tempered front glass pane (vivid view of live print & 8-tool dock!) */}
        <mesh position={[1.87, 0, 0.02]}>
          <boxGeometry args={[3.54, 5.02, 0.022]} />
          <meshPhysicalMaterial
            color="#1A1E24"
            transparent
            opacity={0.14}
            roughness={0.035}
            metalness={0.10}
            clearcoat={1.0}
            clearcoatRoughness={0.025}
            envMapIntensity={2.2}
            depthWrite={false}
          />
        </mesh>

        {/* SIGNATURE FULL-HEIGHT CHAMFERED SIGNAL-ORANGE RIGHT DOOR HANDLE (matching reference photo!) */}
        <mesh position={[3.78, -0.04, 0.08]} castShadow>
          <boxGeometry args={[0.16, 4.72, 0.12]} />
          <meshStandardMaterial {...signalOrangeAccent} />
        </mesh>
      </group>
    </group>
  );
}
