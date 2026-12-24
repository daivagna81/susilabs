import * as THREE from "three";

/**
 * Procedural PBR CanvasTextures for the unbranded Susi Labs Studio CoreXY printer & FDM prints.
 * Zero third-party brand marks or logos anywhere.
 */

export interface StudioTextureSet {
  aluminumRoughness: THREE.CanvasTexture;
  aluminumBump: THREE.CanvasTexture;
  peiColor: THREE.CanvasTexture;
  peiBump: THREE.CanvasTexture;
  fdmLayerBump: THREE.CanvasTexture;
  spoolWindBump: THREE.CanvasTexture;
  controllerLCD: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize 2D canvas context.");
  return [canvas, ctx];
}

function createBeadBlastedAluminumTextures(): {
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const [rc, rctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rImg = rctx.createImageData(size, size);
  const bImg = bctx.createImageData(size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < size * size; i++) {
    const n = rand();
    const rVal = Math.round(92 + n * 28);
    const bVal = Math.round(118 + n * 20);
    const idx = i * 4;
    rImg.data[idx] = rVal;
    rImg.data[idx + 1] = rVal;
    rImg.data[idx + 2] = rVal;
    rImg.data[idx + 3] = 255;

    bImg.data[idx] = bVal;
    bImg.data[idx + 1] = bVal;
    bImg.data[idx + 2] = bVal;
    bImg.data[idx + 3] = 255;
  }

  rctx.putImageData(rImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  const roughness = new THREE.CanvasTexture(rc);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(4, 4);

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(4, 4);

  return { roughness, bump };
}

function createTexturedPEITextures(): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [cc, cctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  cctx.fillStyle = "#3E3B37";
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  const cImg = cctx.getImageData(0, 0, size, size);
  const bImg = bctx.getImageData(0, 0, size, size);

  let seed = 9187;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < size * size; i++) {
    const n = rand();
    const sparkle = n > 0.94 ? 36 : (n - 0.5) * 30;
    const idx = i * 4;
    cImg.data[idx] = Math.min(255, Math.max(0, Math.round(64 + sparkle)));
    cImg.data[idx + 1] = Math.min(255, Math.max(0, Math.round(60 + sparkle * 0.94)));
    cImg.data[idx + 2] = Math.min(255, Math.max(0, Math.round(55 + sparkle * 0.88)));
    cImg.data[idx + 3] = 255;

    const bv = Math.min(255, Math.max(0, Math.round(128 + (n - 0.5) * 145)));
    bImg.data[idx] = bv;
    bImg.data[idx + 1] = bv;
    bImg.data[idx + 2] = bv;
    bImg.data[idx + 3] = 255;
  }

  cctx.putImageData(cImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // Subtle unbranded millimeter calibration border & faint 50 mm reference grid
  cctx.strokeStyle = "rgba(235, 228, 215, 0.16)";
  cctx.lineWidth = 1.5;
  cctx.strokeRect(18, 18, size - 36, size - 36);

  cctx.strokeStyle = "rgba(235, 228, 215, 0.06)";
  cctx.lineWidth = 1;
  for (let k = 1; k < 5; k++) {
    const pos = 18 + ((size - 36) * k) / 5;
    cctx.beginPath();
    cctx.moveTo(pos, 18);
    cctx.lineTo(pos, size - 18);
    cctx.moveTo(18, pos);
    cctx.lineTo(size - 18, pos);
    cctx.stroke();
  }

  const color = new THREE.CanvasTexture(cc);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bc);
  bump.anisotropy = 8;

  return { color, bump };
}

function createFDMLayerBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 512);
  const bands = 128;
  const img = ctx.createImageData(64, 512);
  for (let y = 0; y < 512; y++) {
    const phase = (y / 512) * bands * Math.PI * 2;
    const ridge = Math.pow(0.5 + 0.5 * Math.sin(phase), 0.7);
    const val = Math.round(92 + ridge * 130);
    for (let x = 0; x < 64; x++) {
      const idx = (y * 64 + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  return tex;
}

function createSpoolWindBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  const img = ctx.createImageData(256, 64);
  for (let x = 0; x < 256; x++) {
    const v = Math.round(
      105 + (0.5 + 0.5 * Math.sin((x / 256) * 56 * Math.PI * 2)) * 115
    );
    for (let y = 0; y < 64; y++) {
      const idx = (y * 256 + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Clean unbranded 6-tile dark controller UI matching the tilted front-base LCD module.
 */
function createControllerLCDTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 300);

  ctx.fillStyle = "#0D0E11";
  ctx.fillRect(0, 0, 512, 300);

  // Subtle status header
  ctx.fillStyle = "#16181D";
  ctx.fillRect(0, 0, 512, 40);
  ctx.fillStyle = "#E6E2DA";
  ctx.font = "600 16px monospace";
  ctx.fillText("215°C   60°C", 20, 26);
  ctx.fillStyle = "#FF641E";
  ctx.fillText("READY", 432, 26);

  // 3x2 crisp unbranded icon tiles (Print, Preheat, Filament, Control, Tune, Info)
  const tileW = 142;
  const tileH = 98;
  const gap = 16;
  const startX = 26;
  const startY = 62;
  const labels = ["PRINT", "TEMP", "FILAMENT", "AXIS", "TUNE", "SETUP"];

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col;
      const x = startX + col * (tileW + gap);
      const y = startY + row * (tileH + gap);
      ctx.fillStyle = idx === 0 ? "#241711" : "#17191E";
      ctx.strokeStyle = idx === 0 ? "#FF641E" : "#2A2E36";
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, tileW, tileH);
      ctx.strokeRect(x, y, tileW, tileH);

      // Minimal geometric icon glyph
      ctx.fillStyle = idx === 0 ? "#FF641E" : "#B5B9C2";
      ctx.fillRect(x + 56, y + 24, 30, 26);
      ctx.fillStyle = "#E6E2DA";
      ctx.font = "600 13px monospace";
      ctx.textAlign = "center";
      ctx.fillText(labels[idx], x + tileW / 2, y + 76);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createStudioTextureSet(): StudioTextureSet {
  const alu = createBeadBlastedAluminumTextures();
  const pei = createTexturedPEITextures();
  const fdmLayerBump = createFDMLayerBumpTexture();
  const spoolWindBump = createSpoolWindBumpTexture();
  const controllerLCD = createControllerLCDTexture();

  return {
    aluminumRoughness: alu.roughness,
    aluminumBump: alu.bump,
    peiColor: pei.color,
    peiBump: pei.bump,
    fdmLayerBump,
    spoolWindBump,
    controllerLCD,
    dispose: () => {
      alu.roughness.dispose();
      alu.bump.dispose();
      pei.color.dispose();
      pei.bump.dispose();
      fdmLayerBump.dispose();
      spoolWindBump.dispose();
      controllerLCD.dispose();
    },
  };
}
