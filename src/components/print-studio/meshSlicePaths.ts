import * as THREE from "three";
import { ModelTransform } from "@/lib/db";

/**
 * Universal client-side horizontal cross-section contour extractor for ANY STL mesh.
 *
 * Intersects actual mesh triangles with evenly spaced horizontal Z-planes so the
 * H3C toolhead nozzle traces the real footprint/contour of EVERY uploaded model
 * (cubes, asymmetric brackets, enclosures, vases, figurines, etc.) as the build
 * plate lowers progressively layer by layer.
 */

export interface ContourBand {
  zMm: number;
  points: Float32Array; // interleaved [x0, y0, x1, y1, ...] in bed-centered mm
  pointCount: number;
}

export interface MeshContourMap {
  heightMm: number;
  bands: ContourBand[];
}

const NUM_BANDS = 72;
const MAX_SAMPLED_TRIANGLES = 120_000;
const MAX_POINTS_PER_BAND = 160;

/**
 * Extracts real horizontal Z-slice contour loops from any BufferGeometry (STL Z-up mm)
 * after applying the exact user transform (unitFactor, scale, rotationX/Y/Z, X/Y center, minZ=0).
 */
export function buildMeshContourMap(
  geometry: THREE.BufferGeometry,
  transform: ModelTransform
): MeshContourMap {
  const pos = geometry.getAttribute("position");
  if (!pos || pos.count < 3) {
    return { heightMm: 20, bands: [] };
  }

  const totalScale = transform.scale * transform.unitFactor;
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(transform.rotationX),
    THREE.MathUtils.degToRad(transform.rotationY),
    THREE.MathUtils.degToRad(transform.rotationZ),
    "XYZ"
  );
  const rotMat = new THREE.Matrix4().makeRotationFromEuler(euler);
  const e = rotMat.elements;

  const triCount = Math.floor(pos.count / 3);
  const stride = Math.max(1, Math.floor(triCount / MAX_SAMPLED_TRIANGLES));

  // Pass 1: exact transformed bounding box (matching BambuH3CMachine centering & Z=0 seating)
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const transformPoint = (
    ix: number,
    out: [number, number, number]
  ) => {
    const px = pos.getX(ix) * totalScale;
    const py = pos.getY(ix) * totalScale;
    const pz = pos.getZ(ix) * totalScale;
    out[0] = e[0] * px + e[4] * py + e[8] * pz;
    out[1] = e[1] * px + e[5] * py + e[9] * pz;
    out[2] = e[2] * px + e[6] * py + e[10] * pz;
  };

  const pTmp: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < pos.count; i += stride) {
    transformPoint(i, pTmp);
    if (pTmp[0] < minX) minX = pTmp[0];
    if (pTmp[0] > maxX) maxX = pTmp[0];
    if (pTmp[1] < minY) minY = pTmp[1];
    if (pTmp[1] > maxY) maxY = pTmp[1];
    if (pTmp[2] < minZ) minZ = pTmp[2];
    if (pTmp[2] > maxZ) maxZ = pTmp[2];
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const heightMm = Math.max(0.4, maxZ - minZ);

  // Prepare Z-plane bands
  const bandZs = new Float32Array(NUM_BANDS);
  const rawBuckets: number[][] = Array.from({ length: NUM_BANDS }, () => []);
  for (let b = 0; b < NUM_BANDS; b++) {
    const v = (b + 0.5) / NUM_BANDS;
    bandZs[b] = v * heightMm;
  }

  // Pass 2: intersect sampled triangles with horizontal Z planes
  const va: [number, number, number] = [0, 0, 0];
  const vb: [number, number, number] = [0, 0, 0];
  const vc: [number, number, number] = [0, 0, 0];

  for (let t = 0; t < triCount; t += stride) {
    const base = t * 3;
    transformPoint(base, va);
    transformPoint(base + 1, vb);
    transformPoint(base + 2, vc);

    const ax = va[0] - cx, ay = va[1] - cy, az = va[2] - minZ;
    const bx = vb[0] - cx, by = vb[1] - cy, bz = vb[2] - minZ;
    const cxp = vc[0] - cx, cyp = vc[1] - cy, cz = vc[2] - minZ;

    const tMinZ = Math.min(az, bz, cz);
    const tMaxZ = Math.max(az, bz, cz);
    if (tMaxZ - tMinZ < 1e-4) continue;

    const bStart = Math.max(0, Math.floor((tMinZ / heightMm) * NUM_BANDS));
    const bEnd = Math.min(NUM_BANDS - 1, Math.ceil((tMaxZ / heightMm) * NUM_BANDS));

    for (let b = bStart; b <= bEnd; b++) {
      const z = bandZs[b];
      if (z < tMinZ || z > tMaxZ) continue;
      const bucket = rawBuckets[b];
      if (bucket.length >= MAX_POINTS_PER_BAND * 4) continue;

      // Intersect triangle edges with plane Z = z
      const hitX: number[] = [];
      const hitY: number[] = [];
      const edges: [number, number, number, number, number, number][] = [
        [ax, ay, az, bx, by, bz],
        [bx, by, bz, cxp, cyp, cz],
        [cxp, cyp, cz, ax, ay, az],
      ];
      for (const [x1, y1, z1, x2, y2, z2] of edges) {
        if ((z1 <= z && z2 > z) || (z2 <= z && z1 > z)) {
          const f = (z - z1) / (z2 - z1);
          hitX.push(x1 + (x2 - x1) * f);
          hitY.push(y1 + (y2 - y1) * f);
        }
      }
      if (hitX.length >= 2) {
        // Record midpoint + endpoints for clean corner fidelity on cubes/brackets
        bucket.push(hitX[0], hitY[0], hitX[1], hitY[1]);
      }
    }
  }

  // Pass 3: order each band's real contour points smoothly around the band's actual local centroid
  const fallbackHalfX = Math.max(4, (maxX - minX) * 0.4);
  const fallbackHalfY = Math.max(4, (maxY - minY) * 0.4);

  const bands: ContourBand[] = [];
  for (let b = 0; b < NUM_BANDS; b++) {
    const raw = rawBuckets[b];
    const count = Math.floor(raw.length / 2);
    if (count < 3) {
      // Fallback rectangular perimeter if a narrow Z plane had zero hits
      const pts = new Float32Array([
        -fallbackHalfX, -fallbackHalfY,
        fallbackHalfX, -fallbackHalfY,
        fallbackHalfX, fallbackHalfY,
        -fallbackHalfX, fallbackHalfY,
      ]);
      bands.push({ zMm: bandZs[b], points: pts, pointCount: 4 });
      continue;
    }

    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < count; i++) {
      sumX += raw[i * 2];
      sumY += raw[i * 2 + 1];
    }
    const localCx = sumX / count;
    const localCy = sumY / count;

    // Sort by azimuth around local band centroid + downsample cleanly if dense
    const indexed: { x: number; y: number; angle: number }[] = [];
    for (let i = 0; i < count; i++) {
      const x = raw[i * 2];
      const y = raw[i * 2 + 1];
      indexed.push({ x, y, angle: Math.atan2(y - localCy, x - localCx) });
    }
    indexed.sort((p, q) => p.angle - q.angle);

    // Deduplicate near-identical adjacent points for smooth constant-speed nozzle travel
    const deduped: { x: number; y: number }[] = [];
    for (const pt of indexed) {
      const prev = deduped[deduped.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.6) {
        deduped.push({ x: pt.x, y: pt.y });
      }
    }

    const finalStep = Math.max(1, Math.ceil(deduped.length / MAX_POINTS_PER_BAND));
    const sampled: number[] = [];
    for (let i = 0; i < deduped.length; i += finalStep) {
      sampled.push(deduped[i].x, deduped[i].y);
    }

    bands.push({
      zMm: bandZs[b],
      points: new Float32Array(sampled),
      pointCount: sampled.length / 2,
    });
  }

  return { heightMm, bands };
}

/**
 * Evaluates exact nozzle (x, y, z) coordinates in mm on the active Z cross-section contour
 * of ANY model at normalized height v in [0, 1] and perimeter loop phase u in [0, 1).
 */
export function sampleMeshContourNozzleMm(
  contourMap: MeshContourMap,
  v: number,
  loopPhase: number
): { x: number; y: number; z: number } {
  const cv = Math.min(1, Math.max(0, v));
  const z = cv * contourMap.heightMm;

  if (contourMap.bands.length === 0) {
    return { x: 0, y: 0, z };
  }

  const bandIdx = Math.min(
    contourMap.bands.length - 1,
    Math.max(0, Math.floor(cv * contourMap.bands.length))
  );
  const band = contourMap.bands[bandIdx];
  const n = band.pointCount;
  if (n === 0) return { x: 0, y: 0, z };
  if (n === 1) return { x: band.points[0], y: band.points[1], z };

  const wrapped = ((loopPhase % 1) + 1) % 1;
  const fIdx = wrapped * n;
  const i0 = Math.floor(fIdx) % n;
  const i1 = (i0 + 1) % n;
  const frac = fIdx - Math.floor(fIdx);

  const x0 = band.points[i0 * 2];
  const y0 = band.points[i0 * 2 + 1];
  const x1 = band.points[i1 * 2];
  const y1 = band.points[i1 * 2 + 1];

  return {
    x: x0 + (x1 - x0) * frac,
    y: y0 + (y1 - y0) * frac,
    z,
  };
}
