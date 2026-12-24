"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { createFoldedLampshadeGeometry } from "@/lib/sampleModels";

interface LampshadeMeshProps {
  /** 0..1 fraction of height visible */
  clipRatio: number;
  autoRotate: boolean;
}

const TOTAL_HEIGHT_MM = 144;

function LampshadeScene({ clipRatio, autoRotate }: LampshadeMeshProps) {
  const groupRef = useRef<THREE.Group>(null);

  const geometry = useMemo(() => {
    const geom = createFoldedLampshadeGeometry();
    // Convert Z-up (STL mm) to Three.js Y-up, scaled to scene units (1 unit = 50mm)
    geom.rotateX(-Math.PI / 2);
    geom.scale(0.022, 0.022, 0.022);
    geom.computeVertexNormals();
    return geom;
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const maxY = TOTAL_HEIGHT_MM * 0.022;
  const cutY = Math.max(0.04, clipRatio * maxY);

  const clippingPlane = useMemo(() => {
    // Keep fragments where y <= cutY => normal (0, -1, 0), constant = cutY
    return new THREE.Plane(new THREE.Vector3(0, -1, 0), cutY);
  }, [cutY]);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.16;
    }
  });

  // Active layer ring radius approximation at current height
  const v = Math.min(1, Math.max(0, clipRatio));
  const ringRadius = (64 - 22 * v + Math.sin(v * Math.PI) * 5.5 + 7.2 - 2.4 * v) * 0.022;

  return (
    <>
      <color attach="background" args={["#141414"]} />
      <ambientLight intensity={0.42} color="#F6F3EC" />
      <directionalLight position={[4.5, 6.5, 4.5]} intensity={1.55} color="#FFF8EE" />
      <directionalLight position={[-4.5, 2.5, -3.5]} intensity={0.45} color="#C9D0DC" />
      <pointLight position={[0, 1.4, 0]} intensity={0.55} color="#FF9E6D" distance={5} />

      <group ref={groupRef} position={[0, -maxY * 0.48, 0]}>
        {/* Subtle studio build-plate plinth */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
          <circleGeometry args={[2.1, 64]} />
          <meshStandardMaterial color="#181818" roughness={0.95} metalness={0.05} />
        </mesh>
        <gridHelper
          args={[4.2, 14, "#2A2A2A", "#1E1E1E"]}
          position={[0, 0.001, 0]}
        />

        {/* Ghost wireframe outline of the full form when scrubbed below 100% */}
        {clipRatio < 0.995 && (
          <mesh geometry={geometry}>
            <meshBasicMaterial
              color="#3B3834"
              wireframe
              transparent
              opacity={0.14}
            />
          </mesh>
        )}

        {/* Tactile matte PLA pleated lampshade clipped at active layer */}
        <mesh geometry={geometry}>
          <meshStandardMaterial
            color="#EBE4D8"
            roughness={0.84}
            metalness={0.04}
            side={THREE.DoubleSide}
            clippingPlanes={[clippingPlane]}
            clipShadows
          />
        </mesh>

        {/* Restrained signal-orange datum ring at the active cross-section */}
        {clipRatio < 0.995 && (
          <mesh position={[0, cutY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[Math.max(0.1, ringRadius - 0.03), ringRadius + 0.015, 72]} />
            <meshBasicMaterial color="#FF641E" side={THREE.DoubleSide} />
          </mesh>
        )}
      </group>

      <OrbitControls
        enablePan={false}
        enableZoom={false}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.48}
        dampingFactor={0.06}
        enableDamping
      />
    </>
  );
}

export default function HeroLampshadeCanvas({
  clipRatio,
  autoRotate,
  onReady,
}: LampshadeMeshProps & { onReady?: () => void }) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [3.2, 2.3, 4.1], fov: 36 }}
      gl={{ localClippingEnabled: true, antialias: true, powerPreference: "high-performance" }}
      onCreated={() => onReady?.()}
      className="h-full w-full"
    >
      <LampshadeScene clipRatio={clipRatio} autoRotate={autoRotate} />
    </Canvas>
  );
}
