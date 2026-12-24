import * as THREE from "three";

export type StudioSampleId =
  | "folded-lampshade"
  | "calibration-cube"
  | "bracket-overhang";

export interface StudioSampleMeta {
  id: StudioSampleId;
  name: string;
  fileName: string;
  description: string;
  defaultMaterialId: string;
  defaultColorId: string;
}

export const STUDIO_SAMPLES: Record<StudioSampleId, StudioSampleMeta> = {
  "folded-lampshade": {
    id: "folded-lampshade",
    name: "Pleated Lampshade (Studio Sample)",
    fileName: "susi-sample-folded-lampshade.stl",
    description: "Original folded architectural lampshade shell (128 × 128 × 144 mm).",
    defaultMaterialId: "pla-matte",
    defaultColorId: "warm-chalk",
  },
  "calibration-cube": {
    id: "calibration-cube",
    name: "20 mm Reference Cube (Studio Sample)",
    fileName: "susi-sample-20mm-cube.stl",
    description: "Standard 20 × 20 × 20 mm dimensional calibration block.",
    defaultMaterialId: "pla-matte",
    defaultColorId: "obsidian-black",
  },
  "bracket-overhang": {
    id: "bracket-overhang",
    name: "Asymmetrical Cantilever Bracket (Studio Sample)",
    fileName: "susi-sample-cantilever-bracket.stl",
    description: "Asymmetrical stepped bracket with an unsupported cantilever overhang.",
    defaultMaterialId: "petg-functional",
    defaultColorId: "safety-orange",
  },
};

/**
 * Generates an original watertight, manifold folded pleated lampshade geometry in mm.
 * Z is UP (matching 3D printing / STL convention); Z ranges from 0 to 144 mm.
 */
export function createFoldedLampshadeGeometry(): THREE.BufferGeometry {
  const height = 144;
  const pleats = 18;
  const radialSteps = pleats * 2; // alternating peaks & valleys
  const heightSteps = 28;
  const wallThickness = 3.2;

  const positions: number[] = [];

  const getOuterPoint = (i: number, j: number): [number, number, number] => {
    const v = j / heightSteps; // 0 (bottom) -> 1 (top)
    const z = v * height;
    const isPeak = i % 2 === 0;
    // Slight architectural twist along Z for sculptural light catch
    const twist = v * (Math.PI / pleats) * 1.15;
    const theta = (i / radialSteps) * Math.PI * 2 + twist;

    // Gentle tapered profile: wider at base (64mm), narrower at neck (42mm) with subtle waist
    const baseRadius = 64 - 22 * v + Math.sin(v * Math.PI) * 5.5;
    const foldDepth = (7.2 - 2.4 * v) * (isPeak ? 1 : -1);
    const r = baseRadius + foldDepth;
    return [Math.cos(theta) * r, Math.sin(theta) * r, z];
  };

  const getInnerPoint = (i: number, j: number): [number, number, number] => {
    const [ox, oy, z] = getOuterPoint(i, j);
    const len = Math.hypot(ox, oy) || 1;
    const r = Math.max(8, len - wallThickness);
    return [(ox / len) * r, (oy / len) * r, z];
  };

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Outer & inner walls
  for (let j = 0; j < heightSteps; j++) {
    for (let i = 0; i < radialSteps; i++) {
      const nextI = (i + 1) % radialSteps;

      // Outer quad (outward normal)
      const o00 = getOuterPoint(i, j);
      const o10 = getOuterPoint(nextI, j);
      const o01 = getOuterPoint(i, j + 1);
      const o11 = getOuterPoint(nextI, j + 1);
      pushTri(o00, o10, o11);
      pushTri(o00, o11, o01);

      // Inner quad (inward normal)
      const in00 = getInnerPoint(i, j);
      const in10 = getInnerPoint(nextI, j);
      const in01 = getInnerPoint(i, j + 1);
      const in11 = getInnerPoint(nextI, j + 1);
      pushTri(in00, in11, in10);
      pushTri(in00, in01, in11);
    }
  }

  // Bottom rim cap (z = 0, normal -Z) & Top rim cap (z = height, normal +Z)
  for (let i = 0; i < radialSteps; i++) {
    const nextI = (i + 1) % radialSteps;

    const ob0 = getOuterPoint(i, 0);
    const ob1 = getOuterPoint(nextI, 0);
    const ib0 = getInnerPoint(i, 0);
    const ib1 = getInnerPoint(nextI, 0);
    pushTri(ob0, ib1, ob1);
    pushTri(ob0, ib0, ib1);

    const ot0 = getOuterPoint(i, heightSteps);
    const ot1 = getOuterPoint(nextI, heightSteps);
    const it0 = getInnerPoint(i, heightSteps);
    const it1 = getInnerPoint(nextI, heightSteps);
    pushTri(ot0, ot1, it1);
    pushTri(ot0, it1, it0);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Helper to append an axis-aligned box [x0, x1] x [y0, y1] x [z0, z1] to a flat triangle array.
 */
function appendBox(
  out: number[],
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
) {
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number]
  ) => {
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  // +Z top
  pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  // -Z bottom
  pushQuad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]);
  // +X
  pushQuad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  // -X
  pushQuad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
  // +Y
  pushQuad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
  // -Y
  pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
}

export function createCalibrationCubeGeometry(): THREE.BufferGeometry {
  const out: number[] = [];
  appendBox(out, -10, -10, 0, 10, 10, 20);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createBracketOverhangGeometry(): THREE.BufferGeometry {
  const out: number[] = [];
  // Base plate: 68 x 42 x 6 mm
  appendBox(out, -34, -21, 0, 34, 21, 6);
  // Asymmetrical vertical pillar on left side
  appendBox(out, -34, -21, 6, -12, 9, 46);
  // Unsupported horizontal cantilever arm extending right at z = 34..46
  appendBox(out, -12, -16, 34, 34, 6, 46);
  // Side gusset rib
  appendBox(out, -12, -21, 6, 4, -15, 34);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createStudioSampleGeometry(id: StudioSampleId): THREE.BufferGeometry {
  switch (id) {
    case "calibration-cube":
      return createCalibrationCubeGeometry();
    case "bracket-overhang":
      return createBracketOverhangGeometry();
    case "folded-lampshade":
    default:
      return createFoldedLampshadeGeometry();
  }
}

/**
 * Serializes any non-indexed triangle BufferGeometry into a valid binary STL ArrayBuffer.
 * Used when clicking "Try this model" or "Try a sample" so the exact model can be sliced by OrcaSlicer.
 */
export function geometryToBinarySTL(geometry: THREE.BufferGeometry): ArrayBuffer {
  const pos = geometry.getAttribute("position");
  const triCount = Math.floor(pos.count / 3);
  const bufferLength = 84 + triCount * 50;
  const buffer = new ArrayBuffer(bufferLength);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const header = "Susi Labs Studio Sample Binary STL (mm)";
  for (let i = 0; i < header.length && i < 80; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, triCount, true);

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  let offset = 84;
  for (let t = 0; t < triCount; t++) {
    const i = t * 3;
    vA.fromBufferAttribute(pos, i);
    vB.fromBufferAttribute(pos, i + 1);
    vC.fromBufferAttribute(pos, i + 2);

    cb.subVectors(vC, vB);
    ab.subVectors(vA, vB);
    cb.cross(ab).normalize();

    view.setFloat32(offset, cb.x, true);
    view.setFloat32(offset + 4, cb.y, true);
    view.setFloat32(offset + 8, cb.z, true);
    offset += 12;

    view.setFloat32(offset, vA.x, true);
    view.setFloat32(offset + 4, vA.y, true);
    view.setFloat32(offset + 8, vA.z, true);
    offset += 12;

    view.setFloat32(offset, vB.x, true);
    view.setFloat32(offset + 4, vB.y, true);
    view.setFloat32(offset + 8, vB.z, true);
    offset += 12;

    view.setFloat32(offset, vC.x, true);
    view.setFloat32(offset + 4, vC.y, true);
    view.setFloat32(offset + 8, vC.z, true);
    offset += 12;

    view.setUint16(offset, 0, true);
    offset += 2;
  }

  return buffer;
}
