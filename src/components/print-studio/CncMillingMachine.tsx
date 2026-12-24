"use client";

import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Unbranded Studio 3-Axis Desktop CNC Milling Machine
 * - Heavy cast-aluminum & anodized graphite bed frame with T-slot spoilboard
 * - Clamped 6061 aluminum billet workpiece
 * - Rigid twin-column gantry + high-speed spinning brushed-steel spindle + carbide endmill
 */
export function CncMillingMachine({ isActive = true }: { isActive?: boolean }) {
  const bedYRef = useRef<THREE.Group | null>(null);
  const spindleXRef = useRef<THREE.Group | null>(null);
  const endmillRef = useRef<THREE.Mesh | null>(null);
  const cutLightRef = useRef<THREE.PointLight | null>(null);

  useFrame((state, rawDelta) => {
    if (!isActive) return;
    const dt = Math.min(0.05, rawDelta);
    const t = state.clock.elapsedTime * 0.95;

    // Smooth rectangular pocket milling toolpath (X on gantry, Y on moving T-slot table)
    const x = Math.sin(t * 1.4) * 0.92;
    const yTable = Math.cos(t * 0.7) * 0.52;
    const zPlunge = -0.14 + Math.sin(t * 2.8) * 0.06;

    if (spindleXRef.current) {
      spindleXRef.current.position.x = x;
      spindleXRef.current.position.y = 3.12 + zPlunge;
    }
    if (bedYRef.current) {
      bedYRef.current.position.z = yTable;
    }
    if (endmillRef.current) {
      endmillRef.current.rotation.y += dt * 32;
    }
    if (cutLightRef.current) {
      cutLightRef.current.intensity = 1.4 + Math.sin(t * 25) * 0.35;
    }
  });

  return (
    <group name="CncMill_Root" position={[0, 0.9, 0]}>
      {/* Heavy cast base rails & feet */}
      {[
        [-1.95, 0.1, 1.55],
        [1.95, 0.1, 1.55],
        [-1.95, 0.1, -1.55],
        [1.95, 0.1, -1.55],
      ].map(([x, y, z], i) => (
        <mesh key={`cfoot-${i}`} position={[x, y, z]}>
          <boxGeometry args={[0.48, 0.2, 0.48]} />
          <meshStandardMaterial color="#0D0E10" roughness={0.85} />
        </mesh>
      ))}

      {/* Main machined aluminum base chassis */}
      <mesh position={[0, 0.56, 0]}>
        <boxGeometry args={[4.45, 0.72, 3.65]} />
        <meshStandardMaterial color="#1A1D22" metalness={0.65} roughness={0.38} />
      </mesh>
      {/* Front orange status bar & stepper dial */}
      <mesh position={[0, 0.56, 1.84]}>
        <boxGeometry args={[4.1, 0.06, 0.025]} />
        <meshStandardMaterial color="#FF641E" roughness={0.35} />
      </mesh>

      {/* Twin chrome Y-axis bed guide rods */}
      {[-1.35, 1.35].map((rx, i) => (
        <mesh key={`cyrod-${i}`} position={[rx, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 3.35, 16]} />
          <meshStandardMaterial color="#D5DBE3" metalness={0.92} roughness={0.15} />
        </mesh>
      ))}

      {/* Moving Y-Axis T-Slot Aluminum Table + Clamped 6061 Billet */}
      <group ref={bedYRef} position={[0, 1.18, 0]}>
        <mesh>
          <boxGeometry args={[3.35, 0.18, 2.35]} />
          <meshStandardMaterial color="#8A929E" metalness={0.84} roughness={0.3} />
        </mesh>
        {/* Machined T-slot grooves */}
        {[-0.75, -0.25, 0.25, 0.75].map((tz, i) => (
          <mesh key={`tslot-${i}`} position={[0, 0.095, tz]}>
            <boxGeometry args={[3.32, 0.015, 0.06]} />
            <meshStandardMaterial color="#25282F" roughness={0.7} />
          </mesh>
        ))}

        {/* Clamped 6061 Aluminum Billet Workpiece */}
        <mesh position={[0, 0.26, 0]}>
          <boxGeometry args={[2.15, 0.34, 1.35]} />
          <meshStandardMaterial color="#C8D0DA" metalness={0.88} roughness={0.22} />
        </mesh>
        {/* 4 anodized orange toe clamps holding the billet */}
        {[
          [-1.18, 0.34, 0.45],
          [-1.18, 0.34, -0.45],
          [1.18, 0.34, 0.45],
          [1.18, 0.34, -0.45],
        ].map(([cx, cy, cz], i) => (
          <mesh key={`clamp-${i}`} position={[cx, cy, cz]}>
            <boxGeometry args={[0.34, 0.12, 0.18]} />
            <meshStandardMaterial color="#FF641E" metalness={0.45} roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* Rigid Twin-Column Fixed CNC Bridge Gantry */}
      {[-2.04, 2.04].map((gx, i) => (
        <mesh key={`gcol-${i}`} position={[gx, 2.48, -0.15]}>
          <boxGeometry args={[0.36, 3.35, 0.72]} />
          <meshStandardMaterial color="#21252C" metalness={0.68} roughness={0.34} />
        </mesh>
      ))}
      {/* Heavy horizontal X-bridge beam */}
      <mesh position={[0, 3.72, -0.15]}>
        <boxGeometry args={[4.45, 0.68, 0.48]} />
        <meshStandardMaterial color="#1B1E24" metalness={0.68} roughness={0.34} />
      </mesh>
      {/* Twin precision horizontal chrome X-rails + ballscrew */}
      {[3.92, 3.52].map((ry, i) => (
        <mesh key={`cxrail-${i}`} position={[0, ry, 0.11]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 3.85, 16]} />
          <meshStandardMaterial color="#D8DFE8" metalness={0.94} roughness={0.14} />
        </mesh>
      ))}

      {/* Moving X/Z Spindle Carriage + High-Speed Brushed-Steel Spindle + Endmill */}
      <group ref={spindleXRef} position={[0, 3.12, 0.28]}>
        {/* Z-axis backplate & linear slide */}
        <mesh position={[0, 0.55, -0.1]}>
          <boxGeometry args={[0.74, 1.38, 0.16]} />
          <meshStandardMaterial color="#282C34" metalness={0.72} roughness={0.3} />
        </mesh>
        {/* Top Z stepper motor */}
        <mesh position={[0, 1.42, -0.04]}>
          <boxGeometry args={[0.42, 0.36, 0.42]} />
          <meshStandardMaterial color="#14161A" metalness={0.5} roughness={0.45} />
        </mesh>
        {/* Orange machined spindle clamp */}
        <mesh position={[0, 0.14, 0.08]}>
          <boxGeometry args={[0.58, 0.34, 0.44]} />
          <meshStandardMaterial color="#FF641E" metalness={0.45} roughness={0.32} />
        </mesh>
        {/* High-speed cylindrical brushed-steel 2.2kW spindle motor */}
        <mesh position={[0, 0.28, 0.12]}>
          <cylinderGeometry args={[0.24, 0.24, 1.24, 24]} />
          <meshStandardMaterial color="#B8C1CC" metalness={0.9} roughness={0.2} />
        </mesh>
        {/* ER20 collet nut */}
        <mesh position={[0, -0.44, 0.12]}>
          <cylinderGeometry args={[0.12, 0.1, 0.2, 8]} />
          <meshStandardMaterial color="#252930" metalness={0.85} roughness={0.28} />
        </mesh>
        {/* Spinning TiAlN golden-bronze carbide endmill bit */}
        <mesh ref={endmillRef} position={[0, -0.78, 0.12]}>
          <cylinderGeometry args={[0.045, 0.045, 0.54, 12]} />
          <meshStandardMaterial color="#D9A852" metalness={0.92} roughness={0.22} />
        </mesh>
        <pointLight
          ref={cutLightRef}
          position={[0, -0.96, 0.25]}
          color="#FFF3D6"
          intensity={1.5}
          distance={3.2}
          decay={2}
        />
      </group>
    </group>
  );
}
