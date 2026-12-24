"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { StudioTextureSet } from "./studioTextures";
import { MM_TO_WORLD } from "./Indx8ToolMachine";
import { ModelTransform } from "@/lib/db";

/** World Y height of the liquid resin vat surface where 405nm UV cures each layer */
export const RESIN_VAT_SURFACE_Y = 2.06;

/** Resting top lift height of the Z-carriage when print finishes */
export const RESIN_FINISHED_LIFT_Y = 4.95;

export interface ResinPrinterRefs {
  hoodPivot: React.RefObject<THREE.Group | null>;
  zCarriage: React.RefObject<THREE.Group | null>;
  uvGlowLight: React.RefObject<THREE.PointLight | null>;
  uvScreenMat: React.RefObject<THREE.MeshStandardMaterial | null>;
  vatClipPlane: THREE.Plane;
}

interface ResinPrinterMachineProps {
  textures: StudioTextureSet;
  resinRefs: ResinPrinterRefs;
  partGeometry: THREE.BufferGeometry | null;
  partTransform: ModelTransform;
  resinHex: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  fitsBed: boolean;
}

/**
 * Unbranded Studio MSLA 8K Resin Printer
 * - Anodized dark-graphite CNC base with tilted front touch display
 * - Machined aluminum resin vat with thumbscrews, tinted liquid photopolymer & 405nm UV glow
 * - Rear dual-rail chrome Z-column + cantilevered build plate lifting the cured model out of the vat
 * - Smoked UV-blocking hood that smoothly tilts open on scroll
 */
export function ResinPrinterMachine({
  textures,
  resinRefs,
  partGeometry,
  partTransform,
  resinHex,
  bedXMm,
  bedYMm,
  bedZMm,
  fitsBed,
}: ResinPrinterMachineProps) {
  // Prepare transformed part geometry seated cleanly at local y = 0 on the lifting build platform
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

  const matteChassis = {
    color: "#1B1E23",
    metalness: 0.62,
    roughness: 0.4,
    roughnessMap: textures.aluminumRoughness,
    bumpMap: textures.aluminumBump,
    bumpScale: 0.003,
    envMapIntensity: 1.2,
  };

  const anodizedAluminum = {
    color: "#31363F",
    metalness: 0.78,
    roughness: 0.28,
    envMapIntensity: 1.3,
  };

  const chromeSteel = {
    color: "#D5DBE3",
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.45,
  };

  const clipPlanes = useMemo(
    () => [resinRefs.vatClipPlane],
    [resinRefs.vatClipPlane]
  );

  const plateW = Math.max(2.2, bedXMm * MM_TO_WORLD + 0.12);
  const plateD = Math.max(1.35, bedYMm * MM_TO_WORLD + 0.12);

  return (
    <group name="ResinMSLA8K_Root">
      {/* ============================================================
          1. ANODIZED GRAPHITE BASE + RUBBER FEET + FRONT TOUCHSCREEN
         ============================================================ */}
      {[
        [-1.6, 0.07, 1.5],
        [1.6, 0.07, 1.5],
        [-1.6, 0.07, -1.5],
        [1.6, 0.07, -1.5],
      ].map(([x, y, z], i) => (
        <mesh key={`rfoot-${i}`} position={[x, y, z]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.28, 0.14, 18]} />
          <meshStandardMaterial color="#0E0F12" roughness={0.85} />
        </mesh>
      ))}

      {/* Main lower electronics & UV light-engine chassis */}
      <mesh position={[0, 0.92, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.9, 1.56, 3.6]} />
        <meshStandardMaterial {...matteChassis} />
      </mesh>
      {/* Top brushed CNC deck plate */}
      <mesh position={[0, 1.72, 0]} receiveShadow>
        <boxGeometry args={[3.84, 0.08, 3.54]} />
        <meshStandardMaterial {...anodizedAluminum} />
      </mesh>
      {/* Subtle orange accent trim bar on base front */}
      <mesh position={[0, 1.64, 1.81]}>
        <boxGeometry args={[3.72, 0.045, 0.025]} />
        <meshStandardMaterial color="#FF641E" roughness={0.35} />
      </mesh>

      {/* Recessed tilted front touchscreen controller */}
      <group position={[0, 0.84, 1.82]} rotation={[-0.18, 0, 0]}>
        <mesh>
          <boxGeometry args={[1.45, 0.72, 0.08]} />
          <meshStandardMaterial color="#111317" roughness={0.35} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <planeGeometry args={[1.26, 0.56]} />
          <meshStandardMaterial
            map={textures.controllerLCD}
            emissiveMap={textures.controllerLCD}
            emissive="#A8C5FF"
            emissiveIntensity={0.68}
            roughness={0.12}
          />
        </mesh>
      </group>

      {/* ============================================================
          2. MACHINED ALUMINUM RESIN VAT + 405NM UV MONO 8K LCD SCREEN
         ============================================================ */}
      <group position={[0, 1.76, 0.18]}>
        {/* Outer vat walls (4 sides) */}
        <mesh position={[0, 0.22, 0.94]} castShadow>
          <boxGeometry args={[2.95, 0.44, 0.14]} />
          <meshStandardMaterial {...anodizedAluminum} />
        </mesh>
        <mesh position={[0, 0.22, -0.94]} castShadow>
          <boxGeometry args={[2.95, 0.44, 0.14]} />
          <meshStandardMaterial {...anodizedAluminum} />
        </mesh>
        <mesh position={[-1.4, 0.22, 0]} castShadow>
          <boxGeometry args={[0.15, 0.44, 1.76]} />
          <meshStandardMaterial {...anodizedAluminum} />
        </mesh>
        <mesh position={[1.4, 0.22, 0]} castShadow>
          <boxGeometry args={[0.15, 0.44, 1.76]} />
          <meshStandardMaterial {...anodizedAluminum} />
        </mesh>

        {/* Knurled vat thumbscrews */}
        {[-1.62, 1.62].map((tx, i) => (
          <mesh key={`thumb-${i}`} position={[tx, 0.36, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.22, 18]} />
            <meshStandardMaterial color="#FF641E" metalness={0.45} roughness={0.32} />
          </mesh>
        ))}

        {/* Glowing 405nm UV monochrome LCD exposure plate at bottom of vat */}
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.56, 1.64]} />
          <meshStandardMaterial
            ref={resinRefs.uvScreenMat}
            color="#5B3BFF"
            emissive="#6D4AFF"
            emissiveIntensity={1.6}
            roughness={0.15}
          />
        </mesh>

        {/* Translucent liquid photopolymer resin surface tinted to selected resin colour */}
        <mesh position={[0, 0.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.64, 1.72]} />
          <meshPhysicalMaterial
            color={resinHex}
            roughness={0.08}
            metalness={0.05}
            transparent
            opacity={0.78}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
          />
        </mesh>

        {/* 405nm violet UV curing light shining upward out of the vat */}
        <pointLight
          ref={resinRefs.uvGlowLight}
          position={[0, 0.42, 0]}
          color="#7C5CFF"
          intensity={2.4}
          distance={5.5}
          decay={1.8}
        />
      </group>

      {/* ============================================================
          3. DUAL LINEAR RAIL Z-COLUMN + LIFTING BUILD PLATFORM & PART
         ============================================================ */}
      <group position={[0, 1.76, -1.24]}>
        {/* Vertical anodized Z tower spine */}
        <mesh position={[0, 2.24, 0]} castShadow>
          <boxGeometry args={[0.78, 4.48, 0.34]} />
          <meshStandardMaterial {...matteChassis} />
        </mesh>
        {/* Twin precision chrome linear rails + center leadscrew */}
        {[-0.24, 0.24].map((rx, idx) => (
          <mesh key={`rrail-${idx}`} position={[rx, 2.24, 0.19]}>
            <boxGeometry args={[0.08, 4.34, 0.06]} />
            <meshStandardMaterial {...chromeSteel} />
          </mesh>
        ))}
        <mesh position={[0, 2.24, 0.2]}>
          <cylinderGeometry args={[0.045, 0.045, 4.34, 14]} />
          <meshStandardMaterial {...chromeSteel} />
        </mesh>
        {/* Top Z-tower cap */}
        <mesh position={[0, 4.52, 0.04]}>
          <boxGeometry args={[0.88, 0.14, 0.46]} />
          <meshStandardMaterial {...anodizedAluminum} />
        </mesh>
      </group>

      {/* Lifting Z-Carriage + Build Platform + Cured Resin Model */}
      <group
        ref={resinRefs.zCarriage}
        name="ResinMSLA8K_BuildPlatform"
        position={[0, RESIN_VAT_SURFACE_Y, 0.18]}
      >
        {/* Cantilever arm connecting to rear Z-column */}
        <mesh position={[0, 0.28, -0.78]} castShadow>
          <boxGeometry args={[0.58, 0.22, 1.45]} />
          <meshStandardMaterial {...anodizedAluminum} />
        </mesh>
        {/* Leveling knuckle & top locking knob */}
        <mesh position={[0, 0.46, 0]}>
          <cylinderGeometry args={[0.22, 0.24, 0.24, 20]} />
          <meshStandardMaterial color="#FF641E" metalness={0.35} roughness={0.35} />
        </mesh>
        {/* Sandblasted brushed-aluminum build platform */}
        <mesh position={[0, -0.04, 0]} castShadow receiveShadow>
          <boxGeometry args={[plateW, 0.08, plateD]} />
          <meshStandardMaterial color="#A8B0BC" metalness={0.85} roughness={0.28} />
        </mesh>

        {!fitsBed && (
          <lineSegments
            geometry={overflowBoxGeom}
            position={[0, (bedZMm * MM_TO_WORLD) / 2, 0]}
          >
            <lineBasicMaterial color="#FF641E" />
          </lineSegments>
        )}

        {/* Cured Resin Model rising smoothly out of the liquid photopolymer vat */}
        <group position={[0, 0.002, 0]}>
          {worldPartGeometry ? (
            <mesh geometry={worldPartGeometry} castShadow receiveShadow>
              <meshPhysicalMaterial
                color={resinHex}
                roughness={0.24}
                metalness={0.04}
                clearcoat={0.55}
                clearcoatRoughness={0.18}
                side={THREE.DoubleSide}
                clippingPlanes={clipPlanes}
                clipShadows
              />
            </mesh>
          ) : null}
        </group>
      </group>

      {/* ============================================================
          4. SMOKED UV-BLOCKING LIFT-BACK COVER HOOD (Opens on Scroll!)
         ============================================================ */}
      <group
        ref={resinRefs.hoodPivot}
        name="ResinMSLA8K_UVHood_Pivot"
        position={[0, 1.76, -1.72]}
      >
        {/* Smoked charcoal-violet UV-filtering acrylic hood */}
        <group position={[0, 2.38, 1.72]}>
          {/* Front, Left, Right, Rear, Top panes (hollow acrylic cover) */}
          <mesh position={[0, 0, 1.7]}>
            <boxGeometry args={[3.72, 4.72, 0.04]} />
            <meshPhysicalMaterial
              color="#1A1726"
              transparent
              opacity={0.22}
              roughness={0.04}
              metalness={0.08}
              clearcoat={1.0}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 0, -1.7]}>
            <boxGeometry args={[3.72, 4.72, 0.04]} />
            <meshPhysicalMaterial
              color="#1A1726"
              transparent
              opacity={0.28}
              roughness={0.05}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[-1.86, 0, 0]}>
            <boxGeometry args={[0.04, 4.72, 3.4]} />
            <meshPhysicalMaterial
              color="#1A1726"
              transparent
              opacity={0.26}
              roughness={0.05}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[1.86, 0, 0]}>
            <boxGeometry args={[0.04, 4.72, 3.4]} />
            <meshPhysicalMaterial
              color="#1A1726"
              transparent
              opacity={0.26}
              roughness={0.05}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 2.36, 0]}>
            <boxGeometry args={[3.76, 0.06, 3.44]} />
            <meshStandardMaterial {...matteChassis} />
          </mesh>
          {/* Minimal front anodized lift handle */}
          <mesh position={[0, -2.06, 1.76]}>
            <boxGeometry args={[0.92, 0.07, 0.08]} />
            <meshStandardMaterial color="#FF641E" roughness={0.35} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
