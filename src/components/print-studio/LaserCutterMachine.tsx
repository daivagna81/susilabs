"use client";

import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Unbranded Enclosed Studio Flatbed Laser Cutter (CO2 / Diode)
 * - Matte-black powder-coated enclosure with tilted orange-tinted UV safety viewing lid
 * - Dark anodized honeycomb bed + sheet workpiece
 * - Animated X/Y gantry carriage with glowing focused laser beam & moving spark point
 */
export function LaserCutterMachine({ isActive = true }: { isActive?: boolean }) {
  const gantryZRef = useRef<THREE.Group | null>(null);
  const headXRef = useRef<THREE.Group | null>(null);
  const sparkLightRef = useRef<THREE.PointLight | null>(null);
  const sparkMeshRef = useRef<THREE.Mesh | null>(null);
  const beamRef = useRef<THREE.Mesh | null>(null);

  useFrame((state) => {
    if (!isActive) return;
    const t = state.clock.elapsedTime * 1.15;
    // Trace a crisp rounded-rectangle + inner gear-star cutting path across the workpiece
    const x = Math.cos(t) * 1.15 + Math.cos(t * 3) * 0.24;
    const z = Math.sin(t) * 0.72 + Math.sin(t * 2) * 0.18;

    if (gantryZRef.current) gantryZRef.current.position.z = z;
    if (headXRef.current) headXRef.current.position.x = x;
    if (sparkLightRef.current) {
      sparkLightRef.current.intensity = 2.6 + Math.sin(t * 35) * 0.9;
    }
    if (sparkMeshRef.current) {
      const s = 0.85 + Math.sin(t * 40) * 0.3;
      sparkMeshRef.current.scale.set(s, s, s);
    }
    if (beamRef.current) {
      beamRef.current.scale.x = 0.85 + Math.sin(t * 30) * 0.2;
      beamRef.current.scale.z = beamRef.current.scale.x;
    }
  });

  return (
    <group name="LaserCutter_Root" position={[0, 1.35, 0]}>
      {/* 4 rubber isolation feet */}
      {[
        [-2.25, 0.08, 1.45],
        [2.25, 0.08, 1.45],
        [-2.25, 0.08, -1.45],
        [2.25, 0.08, -1.45],
      ].map(([x, y, z], i) => (
        <mesh key={`lfoot-${i}`} position={[x, y, z]}>
          <cylinderGeometry args={[0.2, 0.22, 0.16, 16]} />
          <meshStandardMaterial color="#0D0E10" roughness={0.85} />
        </mesh>
      ))}

      {/* Main wide flatbed steel chassis */}
      <mesh position={[0, 0.75, 0]}>
        <boxGeometry args={[5.1, 1.24, 3.45]} />
        <meshStandardMaterial color="#1A1D22" metalness={0.58} roughness={0.42} />
      </mesh>
      {/* Front anodized control lip + signal orange accent strip */}
      <mesh position={[0, 1.32, 1.74]}>
        <boxGeometry args={[5.12, 0.12, 0.08]} />
        <meshStandardMaterial color="#272B32" metalness={0.68} roughness={0.32} />
      </mesh>
      <mesh position={[1.75, 1.32, 1.79]}>
        <boxGeometry args={[1.15, 0.05, 0.025]} />
        <meshStandardMaterial color="#FF641E" roughness={0.35} />
      </mesh>
      {/* Front status indicator & E-stop button */}
      <mesh position={[2.22, 0.92, 1.75]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.13, 0.14, 0.12, 20]} />
        <meshStandardMaterial color="#D93226" roughness={0.35} metalness={0.2} />
      </mesh>
      <mesh position={[-1.95, 0.92, 1.74]}>
        <boxGeometry args={[0.78, 0.34, 0.05]} />
        <meshStandardMaterial
          color="#101216"
          emissive="#FF641E"
          emissiveIntensity={0.35}
          roughness={0.2}
        />
      </mesh>

      {/* Recessed honeycomb cutting bay */}
      <mesh position={[0, 1.39, 0]}>
        <boxGeometry args={[4.45, 0.06, 2.75]} />
        <meshStandardMaterial color="#111317" metalness={0.75} roughness={0.55} />
      </mesh>
      {/* Workpiece sheet (matte charcoal acrylic / birch panel) */}
      <mesh position={[0, 1.44, 0]}>
        <boxGeometry args={[3.4, 0.05, 2.1]} />
        <meshStandardMaterial color="#3A3D44" roughness={0.52} metalness={0.18} />
      </mesh>

      {/* Side Y-axis linear rails inside bay */}
      {[-2.22, 2.22].map((rx, i) => (
        <mesh key={`lyrail-${i}`} position={[rx, 1.92, 0]}>
          <boxGeometry args={[0.12, 0.14, 2.95]} />
          <meshStandardMaterial color="#C8CFD8" metalness={0.9} roughness={0.18} />
        </mesh>
      ))}

      {/* Moving X-Gantry + Laser Head + Focused Beam */}
      <group ref={gantryZRef} position={[0, 2.02, 0]}>
        {/* Horizontal anodized aluminum X-beam */}
        <mesh>
          <boxGeometry args={[4.52, 0.18, 0.16]} />
          <meshStandardMaterial color="#2C3038" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.02, 0.09]}>
          <boxGeometry args={[4.4, 0.05, 0.03]} />
          <meshStandardMaterial color="#D4DBE3" metalness={0.92} roughness={0.15} />
        </mesh>

        {/* Moving Laser Optics Head */}
        <group ref={headXRef} position={[0, -0.06, 0.12]}>
          <mesh>
            <boxGeometry args={[0.38, 0.44, 0.34]} />
            <meshStandardMaterial color="#181A1F" metalness={0.62} roughness={0.35} />
          </mesh>
          {/* Orange cooling heatsink collar */}
          <mesh position={[0, -0.18, 0]}>
            <cylinderGeometry args={[0.11, 0.09, 0.16, 16]} />
            <meshStandardMaterial color="#FF641E" metalness={0.45} roughness={0.32} />
          </mesh>
          {/* Focused conical air-assist nozzle */}
          <mesh position={[0, -0.32, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.065, 0.14, 14]} />
            <meshStandardMaterial color="#D4A14E" metalness={0.9} roughness={0.22} />
          </mesh>

          {/* Glowing focused laser beam hitting workpiece */}
          <mesh ref={beamRef} position={[0, -0.45, 0]}>
            <cylinderGeometry args={[0.016, 0.012, 0.24, 10]} />
            <meshBasicMaterial color="#FF7A2F" />
          </mesh>
          {/* Bright cutting spark at workpiece surface */}
          <mesh ref={sparkMeshRef} position={[0, -0.56, 0]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshBasicMaterial color="#FFF3D6" />
          </mesh>
          <pointLight
            ref={sparkLightRef}
            position={[0, -0.5, 0.05]}
            color="#FF6A1E"
            intensity={2.8}
            distance={3.6}
            decay={2}
          />
        </group>
      </group>

      {/* Upper enclosure frame + smoked amber-tinted UV laser safety lid */}
      <mesh position={[-2.44, 2.02, 0]}>
        <boxGeometry args={[0.22, 1.32, 3.45]} />
        <meshStandardMaterial color="#1A1D22" metalness={0.58} roughness={0.42} />
      </mesh>
      <mesh position={[2.44, 2.02, 0]}>
        <boxGeometry args={[0.22, 1.32, 3.45]} />
        <meshStandardMaterial color="#1A1D22" metalness={0.58} roughness={0.42} />
      </mesh>
      <mesh position={[0, 2.02, -1.62]}>
        <boxGeometry args={[5.1, 1.32, 0.22]} />
        <meshStandardMaterial color="#1A1D22" metalness={0.58} roughness={0.42} />
      </mesh>

      {/* Smoked amber-tinted UV protective top viewing window */}
      <mesh position={[0, 2.68, 0.06]}>
        <boxGeometry args={[4.66, 0.04, 3.16]} />
        <meshPhysicalMaterial
          color="#3A1D0E"
          transparent
          opacity={0.32}
          roughness={0.04}
          metalness={0.08}
          clearcoat={1.0}
          depthWrite={false}
        />
      </mesh>
      {/* Front viewing window pane */}
      <mesh position={[0, 2.02, 1.68]}>
        <boxGeometry args={[4.66, 1.24, 0.04]} />
        <meshPhysicalMaterial
          color="#2A160B"
          transparent
          opacity={0.22}
          roughness={0.04}
          metalness={0.08}
          clearcoat={1.0}
          depthWrite={false}
        />
      </mesh>
      {/* Lid handle bar */}
      <mesh position={[0, 2.62, 1.72]}>
        <boxGeometry args={[1.4, 0.08, 0.1]} />
        <meshStandardMaterial color="#FF641E" roughness={0.35} />
      </mesh>
    </group>
  );
}
