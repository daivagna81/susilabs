import * as THREE from "three";
import type { SlicedPreviewPayload } from "@/components/PrintStudioViewport";

/**
 * High-performance OrcaSlicer toolpath playback engine.
 *
 * Pre-allocates a single THREE.BufferGeometry of all real extruded segments so seeking
 * forward/backward, layer scrubbing, speed changes, pause, and replay run at 60 fps
 * with O(log N) lookup and zero per-frame allocations.
 */

export interface ToolpathTimelineStep {
  /** Normalized progress [0..1] at the end of this step */
  endProgress: number;
  /** Start point in bed-centered mm (X, Y) and height Z (mm) */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  zMm: number;
  layerNumber: number;
  isExtruding: boolean;
  /** Number of line-segment vertices visible in the pre-allocated geometry AFTER this step */
  vertexCountAfter: number;
}

export interface CompiledToolpath {
  geometry: THREE.BufferGeometry;
  steps: ToolpathTimelineStep[];
  layerCount: number;
  maxZMm: number;
  /** Starting progress [0..1] for each 0-indexed layer */
  layerStartProgress: number[];
  /** Ending progress [0..1] for each 0-indexed layer */
  layerEndProgress: number[];
  hasSupports: boolean;
  hasInfill: boolean;
  dispose: () => void;
}

export interface PlaybackPose {
  nozzleXMm: number;
  nozzleYMm: number;
  currentZMm: number;
  currentLayer: number;
  totalLayers: number;
  isExtruding: boolean;
  vertexCount: number;
}

/**
 * Compiles real OrcaSlicer layer extrusion segments into one buffered geometry + seek timeline.
 * Coordinates are converted from printer-bed mm [0..bedX, 0..bedY] into bed-centered world units
 * (`MM_TO_WORLD`), Y-up (Three.js: X = bedX, Y = Z_mm, Z = -bedY).
 */
export function compileOrcaToolpath(
  payload: SlicedPreviewPayload,
  bedXMm: number,
  bedYMm: number,
  filamentHex: string,
  mmToWorld: number
): CompiledToolpath {
  const halfX = bedXMm / 2;
  const halfY = bedYMm / 2;

  const baseColor = new THREE.Color(filamentHex);
  const infillColor = baseColor.clone().multiplyScalar(0.72);
  const supportColor = new THREE.Color("#6B8B7B");

  // First pass: count extrusion segments and build ordered travel + extrusion steps
  interface RawStep {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    zMm: number;
    layerNumber: number;
    isExtruding: boolean;
    segType: "wall" | "infill" | "support" | "other";
    weight: number;
  }

  const rawSteps: RawStep[] = [];
  let totalExtrudeSegments = 0;
  let totalWeight = 0;
  let lastX = 0;
  let lastY = 0;
  let hasPrev = false;
  let maxZMm = 0.2;

  const layerFirstStepIdx: number[] = [];
  const layerLastStepIdx: number[] = [];

  for (const layer of payload.layers) {
    const startIdx = rawSteps.length;
    if (layer.zMm > maxZMm) maxZMm = layer.zMm;

    for (const seg of layer.segments) {
      const sx1 = seg.x1 - halfX;
      const sy1 = seg.y1 - halfY;
      const sx2 = seg.x2 - halfX;
      const sy2 = seg.y2 - halfY;

      // Insert explicit non-extruding travel move if head jumps between segments
      if (hasPrev) {
        const travelDist = Math.hypot(sx1 - lastX, sy1 - lastY);
        if (travelDist > 0.35) {
          // Travel moves are ~3x faster than extrusion moves
          const travelWeight = travelDist * 0.32;
          rawSteps.push({
            x1: lastX,
            y1: lastY,
            x2: sx1,
            y2: sy1,
            zMm: layer.zMm,
            layerNumber: layer.layerNumber,
            isExtruding: false,
            segType: "other",
            weight: travelWeight,
          });
          totalWeight += travelWeight;
        }
      }

      const extDist = Math.max(0.05, Math.hypot(sx2 - sx1, sy2 - sy1));
      rawSteps.push({
        x1: sx1,
        y1: sy1,
        x2: sx2,
        y2: sy2,
        zMm: layer.zMm,
        layerNumber: layer.layerNumber,
        isExtruding: true,
        segType: seg.type,
        weight: extDist,
      });
      totalWeight += extDist;
      totalExtrudeSegments += 1;

      lastX = sx2;
      lastY = sy2;
      hasPrev = true;
    }

    layerFirstStepIdx.push(startIdx);
    layerLastStepIdx.push(Math.max(startIdx, rawSteps.length - 1));
  }

  const positions = new Float32Array(totalExtrudeSegments * 6);
  const colors = new Float32Array(totalExtrudeSegments * 6);
  const steps: ToolpathTimelineStep[] = [];

  let cumulativeWeight = 0;
  let extVertexCursor = 0;
  const safeTotalWeight = totalWeight > 0 ? totalWeight : 1;

  for (const rs of rawSteps) {
    cumulativeWeight += rs.weight;

    if (rs.isExtruding) {
      const pIdx = extVertexCursor * 3;
      const wx1 = rs.x1 * mmToWorld;
      const wy = rs.zMm * mmToWorld;
      const wz1 = -rs.y1 * mmToWorld;
      const wx2 = rs.x2 * mmToWorld;
      const wz2 = -rs.y2 * mmToWorld;

      positions[pIdx] = wx1;
      positions[pIdx + 1] = wy;
      positions[pIdx + 2] = wz1;
      positions[pIdx + 3] = wx2;
      positions[pIdx + 4] = wy;
      positions[pIdx + 5] = wz2;

      const c =
        rs.segType === "support"
          ? supportColor
          : rs.segType === "infill"
            ? infillColor
            : baseColor;

      colors[pIdx] = c.r;
      colors[pIdx + 1] = c.g;
      colors[pIdx + 2] = c.b;
      colors[pIdx + 3] = c.r;
      colors[pIdx + 4] = c.g;
      colors[pIdx + 5] = c.b;

      extVertexCursor += 2;
    }

    steps.push({
      endProgress: cumulativeWeight / safeTotalWeight,
      x1: rs.x1,
      y1: rs.y1,
      x2: rs.x2,
      y2: rs.y2,
      zMm: rs.zMm,
      layerNumber: rs.layerNumber,
      isExtruding: rs.isExtruding,
      vertexCountAfter: extVertexCursor,
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setDrawRange(0, extVertexCursor);
  geometry.computeBoundingSphere();

  const layerStartProgress = layerFirstStepIdx.map((idx) =>
    idx > 0 && steps[idx - 1] ? steps[idx - 1].endProgress : 0
  );
  const layerEndProgress = layerLastStepIdx.map((idx) =>
    steps[idx] ? steps[idx].endProgress : 1
  );

  return {
    geometry,
    steps,
    layerCount: payload.layerCount || payload.layers.length,
    maxZMm,
    layerStartProgress,
    layerEndProgress,
    hasSupports: payload.hasSupports,
    hasInfill: payload.hasInfill,
    dispose: () => geometry.dispose(),
  };
}

/**
 * Evaluates exact nozzle pose, bed height, layer index, and draw-range vertex count
 * for any normalized playback progress p in [0, 1] using O(log N) binary search.
 */
export function evaluateToolpathAtProgress(
  compiled: CompiledToolpath,
  progress: number
): PlaybackPose {
  const p = Math.min(1, Math.max(0, progress));
  const { steps, layerCount } = compiled;
  if (steps.length === 0) {
    return {
      nozzleXMm: 0,
      nozzleYMm: 0,
      currentZMm: 0.2,
      currentLayer: 1,
      totalLayers: Math.max(1, layerCount),
      isExtruding: false,
      vertexCount: 0,
    };
  }

  if (p <= 0) {
    const first = steps[0];
    return {
      nozzleXMm: first.x1,
      nozzleYMm: first.y1,
      currentZMm: first.zMm,
      currentLayer: first.layerNumber,
      totalLayers: Math.max(1, layerCount),
      isExtruding: false,
      vertexCount: 0,
    };
  }

  // Binary search for first step whose endProgress >= p
  let lo = 0;
  let hi = steps.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (steps[mid].endProgress < p) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const step = steps[lo];
  const prevEnd = lo > 0 ? steps[lo - 1].endProgress : 0;
  const span = Math.max(1e-7, step.endProgress - prevEnd);
  const localT = Math.min(1, Math.max(0, (p - prevEnd) / span));

  return {
    nozzleXMm: step.x1 + (step.x2 - step.x1) * localT,
    nozzleYMm: step.y1 + (step.y2 - step.y1) * localT,
    currentZMm: step.zMm,
    currentLayer: step.layerNumber,
    totalLayers: Math.max(1, layerCount),
    isExtruding: step.isExtruding,
    vertexCount: step.vertexCountAfter,
  };
}
