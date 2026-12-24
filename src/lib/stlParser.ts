import * as THREE from "three";

export interface ParsedSTLResult {
  geometry: THREE.BufferGeometry;
  triangleCount: number;
  rawDimensionsMm: { x: number; y: number; z: number };
  format: "binary" | "ascii";
  suggestedUnitWarning:
    | null
    | {
        reason: "very_small" | "very_large";
        message: string;
      };
}

/**
 * Parses binary or ASCII STL entirely in the browser before any server upload.
 * No artificial 25 MB or 500k triangle limits — handles arbitrarily detailed meshes cleanly.
 * Centers X/Y at origin and places minimum Z at 0 (on the printer bed).
 */
export function parseSTLArrayBuffer(buffer: ArrayBuffer): ParsedSTLResult {
  if (buffer.byteLength === 0) {
    throw new Error("The selected STL file is empty.");
  }

  const isBinary = detectBinarySTL(buffer);
  const { positions, normals, triangleCount } = isBinary
    ? parseBinarySTL(buffer)
    : parseAsciiSTL(buffer);

  if (triangleCount === 0) {
    throw new Error("No valid triangles were found in this STL file.");
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.computeBoundingBox();

  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) {
    geometry.dispose();
    throw new Error("Could not compute valid geometry dimensions for this STL.");
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Center X & Y at 0, place bottom on Z = 0 (STL Z-up)
  geometry.translate(-center.x, -center.y, -box.min.z);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const rawDimensionsMm = {
    x: Number(size.x.toFixed(2)),
    y: Number(size.y.toFixed(2)),
    z: Number(size.z.toFixed(2)),
  };

  const maxDim = Math.max(size.x, size.y, size.z);
  let suggestedUnitWarning: ParsedSTLResult["suggestedUnitWarning"] = null;
  if (maxDim < 5) {
    suggestedUnitWarning = {
      reason: "very_small",
      message: `This model measures only ${maxDim.toFixed(2)} mm across. Was it exported in inches or centimetres instead of millimetres?`,
    };
  } else if (maxDim > 500) {
    suggestedUnitWarning = {
      reason: "very_large",
      message: `This model measures ${maxDim.toFixed(1)} mm across. Please confirm the units or scale before slicing.`,
    };
  }

  return {
    geometry,
    triangleCount,
    rawDimensionsMm,
    format: isBinary ? "binary" : "ascii",
    suggestedUnitWarning,
  };
}

function detectBinarySTL(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 84) return false;
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  if (triCount > 0 && 84 + triCount * 50 === buffer.byteLength) {
    return true;
  }
  const headBytes = new Uint8Array(buffer, 0, Math.min(256, buffer.byteLength));
  const headText = new TextDecoder("utf-8").decode(headBytes).trimStart();
  if (/^solid\b/i.test(headText)) {
    const sampleBytes = new Uint8Array(buffer, 0, Math.min(4096, buffer.byteLength));
    const sampleText = new TextDecoder("utf-8").decode(sampleBytes);
    if (/facet\s+normal/i.test(sampleText)) {
      return false;
    }
  }
  return true;
}

function parseBinarySTL(buffer: ArrayBuffer): {
  positions: Float32Array;
  normals: Float32Array;
  triangleCount: number;
} {
  const view = new DataView(buffer);
  const triangleCount = view.getUint32(80, true);
  if (triangleCount === 0 || 84 + triangleCount * 50 > buffer.byteLength) {
    throw new Error("Binary STL file appears truncated or corrupted.");
  }

  const positions = new Float32Array(triangleCount * 9);
  const normals = new Float32Array(triangleCount * 9);

  let offset = 84;
  for (let i = 0; i < triangleCount; i++) {
    const nx = view.getFloat32(offset, true);
    const ny = view.getFloat32(offset + 4, true);
    const nz = view.getFloat32(offset + 8, true);
    offset += 12;

    const base = i * 9;
    positions[base] = view.getFloat32(offset, true);
    positions[base + 1] = view.getFloat32(offset + 4, true);
    positions[base + 2] = view.getFloat32(offset + 8, true);
    positions[base + 3] = view.getFloat32(offset + 12, true);
    positions[base + 4] = view.getFloat32(offset + 16, true);
    positions[base + 5] = view.getFloat32(offset + 20, true);
    positions[base + 6] = view.getFloat32(offset + 24, true);
    positions[base + 7] = view.getFloat32(offset + 28, true);
    positions[base + 8] = view.getFloat32(offset + 32, true);

    normals[base] = nx;
    normals[base + 1] = ny;
    normals[base + 2] = nz;
    normals[base + 3] = nx;
    normals[base + 4] = ny;
    normals[base + 5] = nz;
    normals[base + 6] = nx;
    normals[base + 7] = ny;
    normals[base + 8] = nz;

    offset += 38; // 36 bytes vertices + 2 bytes attribute count
  }

  return { positions, normals, triangleCount };
}

function parseAsciiSTL(buffer: ArrayBuffer): {
  positions: Float32Array;
  normals: Float32Array;
  triangleCount: number;
} {
  const text = new TextDecoder("utf-8").decode(buffer);
  const facetRegex =
    /facet\s+normal\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)[\s\S]*?outer\s+loop([\s\S]*?)endloop/gi;
  const vertexRegex =
    /vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/gi;

  const posList: number[] = [];
  const normList: number[] = [];
  let triangleCount = 0;

  let facetMatch: RegExpExecArray | null;
  while ((facetMatch = facetRegex.exec(text)) !== null) {
    const nx = Number(facetMatch[1]);
    const ny = Number(facetMatch[2]);
    const nz = Number(facetMatch[3]);
    const loopBody = facetMatch[4];

    const verts: number[] = [];
    vertexRegex.lastIndex = 0;
    let vMatch: RegExpExecArray | null;
    while ((vMatch = vertexRegex.exec(loopBody)) !== null) {
      verts.push(Number(vMatch[1]), Number(vMatch[2]), Number(vMatch[3]));
    }
    if (verts.length === 9) {
      for (let k = 0; k < 9; k++) posList.push(verts[k]);
      normList.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
      triangleCount += 1;
    }
  }

  return {
    positions: new Float32Array(posList),
    normals: new Float32Array(normList),
    triangleCount,
  };
}
