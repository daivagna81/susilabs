import * as THREE from "three";

export const DEFAULT_DEMO_MODEL_NAME = "Medieval Knight";
export const DEFAULT_DEMO_FILE_NAME = "medieval_knight.stl";
const ASSET_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const DEFAULT_DEMO_MODEL_URL = `${ASSET_BASE_PATH}/models/medieval_knight_web.stl`;
export const DEFAULT_DEMO_SCALE = 2; // 200%
export const DEFAULT_DEMO_SPEED = 4; // 4x
export const DEFAULT_DEMO_HEIGHT_MM = 200.6;
export const DEFAULT_DEMO_TOTAL_LAYERS = Math.round(DEFAULT_DEMO_HEIGHT_MM / 0.2);

let cachedDemoBufferPromise: Promise<ArrayBuffer> | null = null;

/**
 * Fetches and caches the studio default demo STL (/models/medieval_knight.stl)
 * so navigating between Home and Print Studio reuses the same downloaded buffer.
 */
export function loadDefaultDemoSTLBuffer(): Promise<ArrayBuffer> {
  if (!cachedDemoBufferPromise) {
    cachedDemoBufferPromise = fetch(DEFAULT_DEMO_MODEL_URL)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load demo model (${res.status})`);
        }
        return res.arrayBuffer();
      })
      .catch((err) => {
        cachedDemoBufferPromise = null;
        throw err;
      });
  }
  return cachedDemoBufferPromise;
}

/**
 * Procedural fallback gear geometry (58 mm Z) used by unit tests and offline fallback.
 */
export function createDefaultDemoGeometry(): THREE.BufferGeometry {
  const teeth = 16;
  const rootR = 52;
  const tipR = 62;
  const pitchR = 57;
  const bevel = 2.2;
  const coreDepth = 58 - bevel * 2;

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.14;
    const a2 = a0 + step * 0.26;
    const a3 = a0 + step * 0.50;
    const a4 = a0 + step * 0.62;
    const a5 = a0 + step * 0.76;

    const pts: [number, number][] = [
      [Math.cos(a0) * rootR, Math.sin(a0) * rootR],
      [Math.cos(a1) * rootR, Math.sin(a1) * rootR],
      [Math.cos(a2) * pitchR, Math.sin(a2) * pitchR],
      [Math.cos(a2 + step * 0.04) * tipR, Math.sin(a2 + step * 0.04) * tipR],
      [Math.cos(a3 - step * 0.04) * tipR, Math.sin(a3 - step * 0.04) * tipR],
      [Math.cos(a3) * pitchR, Math.sin(a3) * pitchR],
      [Math.cos(a4) * rootR, Math.sin(a4) * rootR],
      [Math.cos(a5) * rootR, Math.sin(a5) * rootR],
    ];

    if (i === 0) {
      shape.moveTo(pts[0][0], pts[0][1]);
    } else {
      shape.lineTo(pts[0][0], pts[0][1]);
    }
    for (let p = 1; p < pts.length; p++) {
      shape.lineTo(pts[p][0], pts[p][1]);
    }
  }
  shape.closePath();

  // Central shaft bore (32 mm diameter)
  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, 16, 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  // 6 symmetric radial lightening bores
  const ringR = 34;
  const cutoutR = 7.5;
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(
      Math.cos(ang) * ringR,
      Math.sin(ang) * ringR,
      cutoutR,
      0,
      Math.PI * 2,
      true
    );
    shape.holes.push(hole);
  }

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: 1.6,
    bevelSegments: 2,
    curveSegments: 16,
  });

  const nonIndexed = extrude.index ? extrude.toNonIndexed() : extrude;
  if (nonIndexed !== extrude) extrude.dispose();

  nonIndexed.computeBoundingBox();
  if (nonIndexed.boundingBox) {
    const c = new THREE.Vector3();
    nonIndexed.boundingBox.getCenter(c);
    nonIndexed.translate(-c.x, -c.y, -nonIndexed.boundingBox.min.z);
  }

  nonIndexed.computeVertexNormals();
  nonIndexed.computeBoundingBox();
  return nonIndexed;
}
