import * as THREE from "three";

/**
 * Original spiral-fluted "Helix Shade" studio sample geometry.
 * - Units: millimetres (Z-up: Z = 0 at base, Z = HELIX_HEIGHT_MM at top rim)
 * - Sculpted conical frustum with 13 bold sweeping diagonal spiral flutes
 * - Identical mesh used in both the closed and open Print Studio views
 * - Watertight manifold shell exportable as binary STL for real OrcaSlicer slicing
 */
export const HELIX_HEIGHT_MM = 120;
export const HELIX_BASE_RADIUS_MM = 84;
export const HELIX_TOP_RADIUS_MM = 44;
export const HELIX_FLUTES = 13;
export const HELIX_TWIST_RAD = Math.PI * 0.64; // Bold sweeping diagonal flutes matching 01/02
export const HELIX_WALL_MM = 3.2;
export const HELIX_DEMO_LAYER_HEIGHT_MM = 0.2;
export const HELIX_DEMO_TOTAL_LAYERS = Math.round(
  HELIX_HEIGHT_MM / HELIX_DEMO_LAYER_HEIGHT_MM
); // 600 layers at 0.20 mm

/**
 * Evaluates the outer surface radius (mm) at normalized height v in [0, 1] and azimuth theta.
 * Produces crisp, sculptural asymmetric spiral ridges that carve strong directional shadow troughs.
 */
export function evaluateHelixOuterRadius(v: number, theta: number): number {
  const cv = Math.min(1, Math.max(0, v));
  // Grounded tapered conical frustum silhouette (subtle fullness near lower third)
  const baseR =
    HELIX_BASE_RADIUS_MM * (1 - cv) +
    HELIX_TOP_RADIUS_MM * cv +
    Math.sin(cv * Math.PI) * 2.6;

  // Sweeping clockwise upward spiral phase
  const phase = theta * HELIX_FLUTES - cv * HELIX_TWIST_RAD * HELIX_FLUTES;
  // Sculpted asymmetric wave: sharp tactile crest + smooth deep concave flute trough
  const wave =
    Math.sin(phase) +
    0.34 * Math.sin(2 * phase - 0.65) +
    0.11 * Math.sin(3 * phase - 1.1);

  // Bold flute depth across body, cleanly tapering at very bottom/top rims
  const rimTaper = 0.78 + 0.22 * Math.sin(cv * Math.PI);
  const fluteDepth = 5.4 * rimTaper;

  return baseR + wave * fluteDepth;
}

/**
 * Evaluates exact (x, y, z) coordinates in mm on the active spiral perimeter
 * for synchronized nozzle placement during Demo playback.
 */
export function sampleHelixNozzlePointMm(
  v: number,
  theta: number
): { x: number; y: number; z: number } {
  const clampedV = Math.min(1, Math.max(0, v));
  const r = evaluateHelixOuterRadius(clampedV, theta) - HELIX_WALL_MM * 0.35;
  return {
    x: Math.cos(theta) * r,
    y: Math.sin(theta) * r,
    z: clampedV * HELIX_HEIGHT_MM,
  };
}

/**
 * Builds a high-resolution, watertight manifold BufferGeometry (STL Z-up, in mm).
 */
export function createHelixShadeGeometry(): THREE.BufferGeometry {
  const radialSteps = 182; // 14 segments per flute for razor-crisp curved ridges
  const heightSteps = 68;

  const positions: number[] = [];
  const uvs: number[] = [];

  const getOuter = (i: number, j: number): [number, number, number] => {
    const v = j / heightSteps;
    const theta = (i / radialSteps) * Math.PI * 2;
    const r = evaluateHelixOuterRadius(v, theta);
    return [Math.cos(theta) * r, Math.sin(theta) * r, v * HELIX_HEIGHT_MM];
  };

  const getInner = (i: number, j: number): [number, number, number] => {
    const [ox, oy, z] = getOuter(i, j);
    const len = Math.hypot(ox, oy) || 1;
    const r = Math.max(12, len - HELIX_WALL_MM);
    return [(ox / len) * r, (oy / len) * r, z];
  };

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  for (let j = 0; j < heightSteps; j++) {
    const v0 = j / heightSteps;
    const v1 = (j + 1) / heightSteps;
    for (let i = 0; i < radialSteps; i++) {
      const nextI = (i + 1) % radialSteps;
      const u0 = i / radialSteps;
      const u1 = (i + 1) / radialSteps;

      const o00 = getOuter(i, j);
      const o10 = getOuter(nextI, j);
      const o01 = getOuter(i, j + 1);
      const o11 = getOuter(nextI, j + 1);
      pushTri(o00, o10, o11, [u0, v0], [u1, v0], [u1, v1]);
      pushTri(o00, o11, o01, [u0, v0], [u1, v1], [u0, v1]);

      const in00 = getInner(i, j);
      const in10 = getInner(nextI, j);
      const in01 = getInner(i, j + 1);
      const in11 = getInner(nextI, j + 1);
      pushTri(in00, in11, in10, [u0, v0], [u1, v1], [u1, v0]);
      pushTri(in00, in01, in11, [u0, v0], [u0, v1], [u1, v1]);
    }
  }

  for (let i = 0; i < radialSteps; i++) {
    const nextI = (i + 1) % radialSteps;
    const u0 = i / radialSteps;
    const u1 = (i + 1) / radialSteps;

    const ob0 = getOuter(i, 0);
    const ob1 = getOuter(nextI, 0);
    const ib0 = getInner(i, 0);
    const ib1 = getInner(nextI, 0);
    pushTri(ob0, ib1, ob1, [u0, 0], [u1, 0], [u1, 0]);
    pushTri(ob0, ib0, ib1, [u0, 0], [u0, 0], [u1, 0]);

    const ot0 = getOuter(i, heightSteps);
    const ot1 = getOuter(nextI, heightSteps);
    const it0 = getInner(i, heightSteps);
    const it1 = getInner(nextI, heightSteps);
    pushTri(ot0, ot1, it1, [u0, 1], [u1, 1], [u1, 1]);
    pushTri(ot0, it1, it0, [u0, 1], [u1, 1], [u0, 1]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
