"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { ModelTransform } from "@/lib/db";

export interface LayerSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  type: "wall" | "infill" | "support" | "other";
}

export interface SlicedLayerData {
  layerNumber: number;
  zMm: number;
  segments: LayerSegment[];
}

export interface SlicedPreviewPayload {
  layerCount: number;
  hasSupports: boolean;
  hasInfill: boolean;
  layers: SlicedLayerData[];
}

interface PrintStudioViewportProps {
  geometry: THREE.BufferGeometry | null;
  colorHex: string;
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  transform: ModelTransform;
  fitsBed: boolean;
  viewMode: "model" | "layers";
  layerPreview: SlicedPreviewPayload | null;
  activeLayerIndex: number;
  resetSignal: number;
}

const SCALE_TO_SCENE = 0.01; // 100 mm = 1.0 Three.js unit

function CameraRig({
  bedXMm,
  bedYMm,
  resetSignal,
}: {
  bedXMm: number;
  bedYMm: number;
  resetSignal: number;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();

  useEffect(() => {
    const span = Math.max(bedXMm, bedYMm) * SCALE_TO_SCENE;
    camera.position.set(span * 1.15, span * 0.9, span * 1.15);
    camera.lookAt(0, span * 0.2, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, span * 0.2, 0);
      controlsRef.current.update();
    }
  }, [bedXMm, bedYMm, resetSignal, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.07}
      minDistance={0.4}
      maxDistance={12}
      maxPolarAngle={Math.PI * 0.495}
    />
  );
}

function PrinterBed({
  bedXMm,
  bedYMm,
  bedZMm,
  fitsBed,
}: {
  bedXMm: number;
  bedYMm: number;
  bedZMm: number;
  fitsBed: boolean;
}) {
  const bx = bedXMm * SCALE_TO_SCENE;
  const by = bedYMm * SCALE_TO_SCENE;
  const bz = bedZMm * SCALE_TO_SCENE;

  const outlineGeom = useMemo(() => {
    const box = new THREE.BoxGeometry(bx, bz, by);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [bx, by, bz]);

  useEffect(() => {
    return () => outlineGeom.dispose();
  }, [outlineGeom]);

  return (
    <group>
      {/* Subtle dark build plate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <planeGeometry args={[bx, by]} />
        <meshStandardMaterial color="#161616" roughness={0.95} metalness={0.05} />
      </mesh>
      <gridHelper
        args={[Math.max(bx, by), Math.round(Math.max(bedXMm, bedYMm) / 20), "#2E2E2E", "#202020"]}
        position={[0, 0.001, 0]}
      />
      {/* Build volume bounding wireframe */}
      <lineSegments geometry={outlineGeom} position={[0, bz / 2, 0]}>
        <lineBasicMaterial
          color={fitsBed ? "#2C2C2C" : "#FF641E"}
          transparent
          opacity={fitsBed ? 0.65 : 0.9}
        />
      </lineSegments>
    </group>
  );
}

function TransformedModelMesh({
  geometry,
  colorHex,
  transform,
}: {
  geometry: THREE.BufferGeometry;
  colorHex: string;
  transform: ModelTransform;
}) {
  const transformedGeom = useMemo(() => {
    const cloned = geometry.clone();
    const totalScale = transform.scale * transform.unitFactor;
    cloned.scale(totalScale, totalScale, totalScale);

    // Apply rotation in STL Z-up coordinates
    const euler = new THREE.Euler(
      THREE.MathUtils.degToRad(transform.rotationX),
      THREE.MathUtils.degToRad(transform.rotationY),
      THREE.MathUtils.degToRad(transform.rotationZ),
      "XYZ"
    );
    cloned.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler));

    // Re-seat on Z = 0, centered on X/Y
    cloned.computeBoundingBox();
    if (cloned.boundingBox) {
      const c = new THREE.Vector3();
      cloned.boundingBox.getCenter(c);
      cloned.translate(-c.x, -c.y, -cloned.boundingBox.min.z);
    }

    // Convert Z-up (mm) to Three.js Y-up (scene units)
    cloned.rotateX(-Math.PI / 2);
    cloned.scale(SCALE_TO_SCENE, SCALE_TO_SCENE, SCALE_TO_SCENE);
    cloned.computeVertexNormals();
    return cloned;
  }, [geometry, transform]);

  useEffect(() => {
    return () => transformedGeom.dispose();
  }, [transformedGeom]);

  return (
    <mesh geometry={transformedGeom}>
      <meshStandardMaterial
        color={colorHex}
        roughness={0.78}
        metalness={0.06}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function SlicedLayersMesh({
  layerPreview,
  activeLayerIndex,
  bedXMm,
  bedYMm,
}: {
  layerPreview: SlicedPreviewPayload;
  activeLayerIndex: number;
  bedXMm: number;
  bedYMm: number;
}) {
  const { wallGeom, infillGeom, supportGeom, activeGeom } = useMemo(() => {
    const walls: number[] = [];
    const infill: number[] = [];
    const supports: number[] = [];
    const active: number[] = [];

    const halfX = bedXMm / 2;
    const halfY = bedYMm / 2;

    const maxIdx = Math.min(activeLayerIndex, layerPreview.layers.length - 1);
    for (let li = 0; li <= maxIdx; li++) {
      const layer = layerPreview.layers[li];
      const yScene = layer.zMm * SCALE_TO_SCENE;
      const isCurrent = li === maxIdx;

      for (const seg of layer.segments) {
        // Convert G-code bed coords (0..bedX, 0..bedY, Z-up) -> centered Three.js (X, Y-up, -Z)
        const x1 = (seg.x1 - halfX) * SCALE_TO_SCENE;
        const z1 = -(seg.y1 - halfY) * SCALE_TO_SCENE;
        const x2 = (seg.x2 - halfX) * SCALE_TO_SCENE;
        const z2 = -(seg.y2 - halfY) * SCALE_TO_SCENE;

        if (isCurrent) {
          active.push(x1, yScene, z1, x2, yScene, z2);
        } else if (seg.type === "support") {
          supports.push(x1, yScene, z1, x2, yScene, z2);
        } else if (seg.type === "infill") {
          infill.push(x1, yScene, z1, x2, yScene, z2);
        } else {
          walls.push(x1, yScene, z1, x2, yScene, z2);
        }
      }
    }

    const mk = (arr: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      return g;
    };

    return {
      wallGeom: mk(walls),
      infillGeom: mk(infill),
      supportGeom: mk(supports),
      activeGeom: mk(active),
    };
  }, [layerPreview, activeLayerIndex, bedXMm, bedYMm]);

  useEffect(() => {
    return () => {
      wallGeom.dispose();
      infillGeom.dispose();
      supportGeom.dispose();
      activeGeom.dispose();
    };
  }, [wallGeom, infillGeom, supportGeom, activeGeom]);

  return (
    <group>
      <lineSegments geometry={wallGeom}>
        <lineBasicMaterial color="#E6E0D5" transparent opacity={0.8} />
      </lineSegments>
      <lineSegments geometry={infillGeom}>
        <lineBasicMaterial color="#7C8594" transparent opacity={0.55} />
      </lineSegments>
      <lineSegments geometry={supportGeom}>
        <lineBasicMaterial color="#588A73" transparent opacity={0.65} />
      </lineSegments>
      <lineSegments geometry={activeGeom}>
        <lineBasicMaterial color="#FF641E" />
      </lineSegments>
    </group>
  );
}

export default function PrintStudioViewport(props: PrintStudioViewportProps) {
  const {
    geometry,
    colorHex,
    bedXMm,
    bedYMm,
    bedZMm,
    transform,
    fitsBed,
    viewMode,
    layerPreview,
    activeLayerIndex,
    resetSignal,
  } = props;

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [3, 2.4, 3], fov: 38 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      className="h-full w-full"
    >
      <color attach="background" args={["#121212"]} />
      <ambientLight intensity={0.48} color="#F6F3EC" />
      <directionalLight position={[5, 8, 5]} intensity={1.35} color="#FFFBF4" />
      <directionalLight position={[-4, 3, -4]} intensity={0.45} color="#C7D2E2" />

      <PrinterBed
        bedXMm={bedXMm}
        bedYMm={bedYMm}
        bedZMm={bedZMm}
        fitsBed={fitsBed}
      />

      {viewMode === "layers" && layerPreview ? (
        <SlicedLayersMesh
          layerPreview={layerPreview}
          activeLayerIndex={activeLayerIndex}
          bedXMm={bedXMm}
          bedYMm={bedYMm}
        />
      ) : geometry ? (
        <TransformedModelMesh
          geometry={geometry}
          colorHex={colorHex}
          transform={transform}
        />
      ) : null}

      <CameraRig bedXMm={bedXMm} bedYMm={bedYMm} resetSignal={resetSignal} />
    </Canvas>
  );
}
