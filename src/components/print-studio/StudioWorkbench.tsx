"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Architectural Walnut & Matte-Black Steel Studio Workbench Environment.
 *
 * Modular & completely removable: controlled via `STUDIO_ENVIRONMENT_MODE` in
 * `src/config/studioScene.ts` ("workbench" vs "minimal_dark").
 *
 * Coordinate contract:
 * - Walnut countertop top surface sits cleanly at y = 0.00 so all 4 printers rest flush on it.
 * - Spans X in [-14.2, +14.2] (28.4 world units = 2.84 m wide studio bench) to comfortably house
 *   4 side-by-side H3C-class printers plus the left architect lamp and studio props.
 */

interface WorkbenchTextures {
  walnutDesktopColor: THREE.CanvasTexture;
  walnutDesktopBump: THREE.CanvasTexture;
  walnutSlatsColor: THREE.CanvasTexture;
  walnutSlatsBump: THREE.CanvasTexture;
  monitorScreen: THREE.CanvasTexture;
  concreteFloor: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [c, ctx];
}

function createWalnutPlankTexture(
  isSlattedWall: boolean
): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 1024;
  const h = 512;
  const [cc, cctx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);

  // Rich roasted American walnut base tones matching reference desk photo
  cctx.fillStyle = isSlattedWall ? "#4A311F" : "#6D462A";
  cctx.fillRect(0, 0, w, h);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, w, h);

  let seed = isSlattedWall ? 7331 : 2917;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  // Horizontal butcher-block / plank tonal variations
  const plankCount = isSlattedWall ? 10 : 7;
  const plankH = h / plankCount;

  for (let p = 0; p < plankCount; p++) {
    const y0 = Math.floor(p * plankH);
    const ph = Math.ceil(plankH);
    const toneShift = (rand() - 0.5) * 26;
    const baseR = (isSlattedWall ? 76 : 112) + toneShift;
    const baseG = (isSlattedWall ? 49 : 72) + toneShift * 0.72;
    const baseB = (isSlattedWall ? 31 : 43) + toneShift * 0.52;

    cctx.fillStyle = `rgb(${Math.round(baseR)}, ${Math.round(baseG)}, ${Math.round(baseB)})`;
    cctx.fillRect(0, y0, w, ph);

    // Fine organic walnut grain streaks running horizontally
    for (let s = 0; s < 48; s++) {
      const sy = y0 + rand() * ph;
      const sh = 1 + rand() * 3.5;
      const dark = rand() > 0.42;
      cctx.fillStyle = dark
        ? `rgba(28, 16, 8, ${0.07 + rand() * 0.14})`
        : `rgba(176, 124, 78, ${0.05 + rand() * 0.09})`;
      cctx.fillRect(0, sy, w, sh);

      bctx.fillStyle = dark
        ? `rgba(96, 96, 96, ${0.22 + rand() * 0.2})`
        : `rgba(155, 155, 155, ${0.18 + rand() * 0.16})`;
      bctx.fillRect(0, sy, w, sh);
    }

    // Subtle dark recessed shadow seam between horizontal wall planks (or tight butcher-block join)
    const seamH = isSlattedWall ? 4 : 1.5;
    cctx.fillStyle = isSlattedWall ? "rgba(16, 10, 6, 0.78)" : "rgba(32, 18, 10, 0.35)";
    cctx.fillRect(0, y0, w, seamH);
    bctx.fillStyle = isSlattedWall ? "#202020" : "#585858";
    bctx.fillRect(0, y0, w, seamH);
  }

  const color = new THREE.CanvasTexture(cc);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = color.wrapT = THREE.RepeatWrapping;
  color.repeat.set(isSlattedWall ? 3 : 3.2, isSlattedWall ? 1.3 : 1);
  color.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(isSlattedWall ? 3 : 3.2, isSlattedWall ? 1.3 : 1);
  bump.anisotropy = 8;

  return { color, bump };
}

function createUnderDeskMonitorTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = "#E6E9EE";
  ctx.fillRect(0, 0, 512, 320);
  // Subtle left dark tool rail matching studio slicer workstation in reference photo
  ctx.fillStyle = "#1E2229";
  ctx.fillRect(0, 0, 118, 320);
  ctx.fillStyle = "#FF641E";
  ctx.fillRect(16, 26, 72, 14);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = "#3A404B";
    ctx.fillRect(16, 62 + i * 28, 84, 12);
  }
  // Light clean viewport grid + 3 preview thumbnails
  ctx.fillStyle = "#CBD1DA";
  ctx.fillRect(142, 32, 230, 175);
  ctx.fillStyle = "#2E333C";
  ctx.fillRect(390, 32, 98, 78);
  ctx.fillRect(390, 126, 98, 78);
  ctx.fillStyle = "#9BA3B0";
  ctx.fillRect(142, 224, 346, 62);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConcreteTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  let seed = 8821;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(40 + rand() * 14);
    const idx = i * 4;
    img.data[idx] = v + 2;
    img.data[idx + 1] = v + 1;
    img.data[idx + 2] = v;
    img.data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createWorkbenchTextures(): WorkbenchTextures {
  const desk = createWalnutPlankTexture(false);
  const wall = createWalnutPlankTexture(true);
  const monitorScreen = createUnderDeskMonitorTexture();
  const concreteFloor = createConcreteTexture();
  return {
    walnutDesktopColor: desk.color,
    walnutDesktopBump: desk.bump,
    walnutSlatsColor: wall.color,
    walnutSlatsBump: wall.bump,
    monitorScreen,
    concreteFloor,
    dispose: () => {
      desk.color.dispose();
      desk.bump.dispose();
      wall.color.dispose();
      wall.bump.dispose();
      monitorScreen.dispose();
      concreteFloor.dispose();
    },
  };
}

export function StudioWorkbench() {
  const tex = useMemo(() => createWorkbenchTextures(), []);

  useEffect(() => {
    return () => tex.dispose();
  }, [tex]);

  // Curved matte-black gooseneck desk lamp arm on the left edge of the walnut bench
  const lampNeckGeom = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-12.75, 0.08, -0.6),
      new THREE.Vector3(-12.88, 2.35, -0.95),
      new THREE.Vector3(-12.32, 4.35, -0.65),
      new THREE.Vector3(-11.48, 4.68, -0.15),
      new THREE.Vector3(-11.22, 4.18, 0.05),
    ]);
    return new THREE.TubeGeometry(curve, 28, 0.065, 12, false);
  }, []);

  useEffect(() => {
    return () => lampNeckGeom.dispose();
  }, [lampNeckGeom]);

  const blackSteelProps = {
    color: "#17181B",
    metalness: 0.48,
    roughness: 0.52,
    envMapIntensity: 0.9,
  };

  const walnutDeskProps = {
    map: tex.walnutDesktopColor,
    bumpMap: tex.walnutDesktopBump,
    bumpScale: 0.015,
    roughness: 0.44,
    metalness: 0.04,
    envMapIntensity: 0.85,
  };

  const walnutWallProps = {
    map: tex.walnutSlatsColor,
    bumpMap: tex.walnutSlatsBump,
    bumpScale: 0.032,
    roughness: 0.58,
    metalness: 0.04,
    envMapIntensity: 0.65,
  };

  const deskWidth = 28.4;
  const deskDepth = 6.9;

  return (
    <group name="Susi_Studio_Workbench">
      {/* ============================================================
          1. SOLID WALNUT WORKBENCH COUNTERTOP (Top face flush at y = 0.00)
         ============================================================ */}
      <mesh position={[0, -0.21, -0.15]} receiveShadow castShadow>
        <boxGeometry args={[deskWidth, 0.42, deskDepth]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>

      {/* Matte-black welded steel apron frame right beneath the walnut slab */}
      <mesh position={[0, -0.54, 3.08]}>
        <boxGeometry args={[deskWidth - 0.15, 0.24, 0.24]} />
        <meshStandardMaterial {...blackSteelProps} />
      </mesh>
      <mesh position={[0, -0.54, -3.28]}>
        <boxGeometry args={[deskWidth - 0.15, 0.24, 0.24]} />
        <meshStandardMaterial {...blackSteelProps} />
      </mesh>

      {/* Vertical black-steel legs & cubby divider frames */}
      {[-14.0, -7.2, 0.0, 7.2, 14.0].map((lx, idx) => (
        <group key={`leg-${idx}`} position={[lx, -3.1, 0]}>
          {/* Front vertical post */}
          <mesh position={[0, 0, 3.08]} castShadow>
            <boxGeometry args={[0.24, 5.05, 0.24]} />
            <meshStandardMaterial {...blackSteelProps} />
          </mesh>
          {/* Rear vertical post */}
          <mesh position={[0, 0, -3.28]}>
            <boxGeometry args={[0.24, 5.05, 0.24]} />
            <meshStandardMaterial {...blackSteelProps} />
          </mesh>
          {/* Recessed matte-black vertical divider panel between under-desk bays */}
          <mesh position={[0, 0.25, -0.1]}>
            <boxGeometry args={[0.12, 4.55, 6.25]} />
            <meshStandardMaterial color="#141518" roughness={0.72} metalness={0.25} />
          </mesh>
        </group>
      ))}

      {/* Lower continuous walnut shelves inside under-desk cubbies */}
      <mesh position={[-10.6, -4.65, -0.15]} receiveShadow>
        <boxGeometry args={[6.55, 0.24, 6.1]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>
      <mesh position={[-3.6, -2.95, -0.35]} receiveShadow>
        <boxGeometry args={[6.95, 0.24, 5.6]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>
      <mesh position={[-3.6, -4.65, -0.15]} receiveShadow>
        <boxGeometry args={[6.95, 0.24, 6.1]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>
      <mesh position={[3.6, -2.95, -0.35]} receiveShadow>
        <boxGeometry args={[6.95, 0.24, 5.6]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>
      <mesh position={[3.6, -4.65, -0.15]} receiveShadow>
        <boxGeometry args={[6.95, 0.24, 6.1]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>
      <mesh position={[10.6, -4.65, -0.15]} receiveShadow>
        <boxGeometry args={[6.55, 0.24, 6.1]} />
        <meshStandardMaterial {...walnutDeskProps} />
      </mesh>

      {/* Dark recessed desk rear panel */}
      <mesh position={[0, -2.7, -3.28]}>
        <boxGeometry args={[deskWidth, 5.0, 0.16]} />
        <meshStandardMaterial color="#111214" roughness={0.85} />
      </mesh>

      {/* ============================================================
          2. UNDER-DESK STUDIO EQUIPMENT PROPS (Echoing reference photo)
         ============================================================ */}
      {/* Left bay: Studio workstation monitor + slim keyboard */}
      <group position={[-10.4, -2.75, 0.55]} rotation={[0, 0.08, 0]}>
        <mesh>
          <boxGeometry args={[3.55, 2.25, 0.12]} />
          <meshStandardMaterial color="#16181C" roughness={0.35} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.07]}>
          <planeGeometry args={[3.35, 2.05]} />
          <meshStandardMaterial
            map={tex.monitorScreen}
            emissiveMap={tex.monitorScreen}
            emissive="#E8EEF6"
            emissiveIntensity={0.42}
            roughness={0.2}
          />
        </mesh>
        {/* Stand */}
        <mesh position={[0, -1.45, -0.15]}>
          <boxGeometry args={[0.42, 0.72, 0.2]} />
          <meshStandardMaterial {...blackSteelProps} />
        </mesh>
        {/* Keyboard on lower shelf */}
        <mesh position={[0, -1.73, 1.35]} rotation={[0.06, 0, 0]}>
          <boxGeometry args={[2.35, 0.09, 0.78]} />
          <meshStandardMaterial color="#1E2025" roughness={0.5} metalness={0.35} />
        </mesh>
      </group>

      {/* Center-left & Center-right bays: Power modules, dryer units & brushed metal amplifier/controller */}
      {[-3.6, 3.6].map((cx, i) => (
        <group key={`equip-${i}`} position={[cx, 0, 0]}>
          {/* Upper shelf dark module with crisp metallic frame */}
          <mesh position={[-0.7, -2.35, 0.45]}>
            <boxGeometry args={[2.1, 0.96, 1.85]} />
            <meshStandardMaterial color="#1E2025" roughness={0.42} metalness={0.62} />
          </mesh>
          <mesh position={[1.45, -2.42, 0.65]}>
            <boxGeometry args={[1.45, 0.82, 1.6]} />
            <meshStandardMaterial color="#17191D" roughness={0.48} metalness={0.5} />
          </mesh>
          {/* Lower shelf brushed aluminum controller with subtle cool-blue LED bounce */}
          <mesh position={[0.25, -4.18, 0.65]}>
            <boxGeometry args={[2.75, 0.72, 2.1]} />
            <meshStandardMaterial color="#5A5E66" roughness={0.32} metalness={0.78} />
          </mesh>
          <mesh position={[0.25, -4.18, 1.71]}>
            <planeGeometry args={[1.05, 0.14]} />
            <meshStandardMaterial
              color="#C8E1FF"
              emissive="#7BB8FF"
              emissiveIntensity={1.6}
            />
          </mesh>
        </group>
      ))}

      {/* Right bay: Stacked matte-black filament/parts storage crates with pale label strips */}
      {[
        [10.5, -3.72, 0.5],
        [10.5, -2.05, 0.5],
      ].map(([x, y, z], idx) => (
        <group key={`crate-${idx}`} position={[x, y, z]}>
          <mesh>
            <boxGeometry args={[4.6, 1.48, 3.6]} />
            <meshStandardMaterial color="#191B1F" roughness={0.62} metalness={0.22} />
          </mesh>
          {/* Pale ivory inventory label strip */}
          <mesh position={[0, 0.25, 1.82]}>
            <planeGeometry args={[1.55, 0.34]} />
            <meshStandardMaterial color="#D6D0C5" roughness={0.85} />
          </mesh>
          {/* Recessed handle slot */}
          <mesh position={[0, -0.22, 1.82]}>
            <boxGeometry args={[1.35, 0.18, 0.04]} />
            <meshStandardMaterial color="#0D0E10" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* ============================================================
          3. HORIZONTAL SLATTED WALNUT BACKSPLASH & CONCRETE WALL
         ============================================================ */}
      {/* Slatted warm walnut backsplash directly behind the 4 printers */}
      <mesh position={[0, 5.45, -3.45]} receiveShadow>
        <boxGeometry args={[32.0, 11.4, 0.28]} />
        <meshStandardMaterial {...walnutWallProps} />
      </mesh>

      {/* Dark architectural concrete wall above the overhead shelf */}
      <mesh position={[0, 15.8, -3.55]} receiveShadow>
        <boxGeometry args={[38.0, 10.0, 0.25]} />
        <meshStandardMaterial
          map={tex.concreteFloor}
          color="#3A3D42"
          roughness={0.88}
          metalness={0.04}
        />
      </mesh>

      {/* Deep charcoal side wing wall on far left framing the workbench */}
      <mesh position={[-15.8, 6.2, 0.5]}>
        <boxGeometry args={[0.35, 24.0, 14.0]} />
        <meshStandardMaterial color="#151618" roughness={0.9} />
      </mesh>
      <mesh position={[15.8, 6.2, 0.5]}>
        <boxGeometry args={[0.35, 24.0, 14.0]} />
        <meshStandardMaterial color="#151618" roughness={0.9} />
      </mesh>

      {/* ============================================================
          4. FLOATING OVERHEAD SHELF + CONTINUOUS WARM UNDER-SHELF LED BAR
         ============================================================ */}
      <group name="Workbench_Overhead_Shelf" position={[0, 10.65, -2.0]}>
        {/* Matte-black steel shelf carcass */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[29.2, 0.44, 2.75]} />
          <meshStandardMaterial {...blackSteelProps} />
        </mesh>
        {/* Warm walnut top deck inlay */}
        <mesh position={[0, 0.24, 0]}>
          <boxGeometry args={[28.9, 0.08, 2.58]} />
          <meshStandardMaterial {...walnutDeskProps} />
        </mesh>

        {/* Signature continuous warm-amber 3000K under-shelf LED light bar (reference photo!) */}
        <mesh position={[0, -0.24, 0.85]}>
          <boxGeometry args={[27.8, 0.075, 0.14]} />
          <meshStandardMaterial
            color="#FFF3DB"
            emissive="#FFD59A"
            emissiveIntensity={2.8}
          />
        </mesh>

        {/* Warm downward grazing lights illuminating walnut backsplash, AMS 3H domes & walnut tabletop */}
        {[-9.0, 0.0, 9.0].map((lx, i) => (
          <pointLight
            key={`shelf-led-${i}`}
            position={[lx, -0.65, 0.75]}
            color="#FFD7A0"
            intensity={18}
            distance={18}
            decay={2}
          />
        ))}

        {/* Curated minimalist editorial props atop the shelf (orange design books, walnut blocks, metal cylinder) */}
        {/* Orange & slate hardcover books on left */}
        <group position={[-11.2, 0.98, 0.1]}>
          <mesh position={[-0.75, 0, 0]} rotation={[0, 0, 0.16]}>
            <boxGeometry args={[0.38, 1.45, 1.05]} />
            <meshStandardMaterial color="#25282D" roughness={0.65} />
          </mesh>
          <mesh position={[-0.22, 0.04, 0]}>
            <boxGeometry args={[0.42, 1.52, 1.08]} />
            <meshStandardMaterial color="#E04E18" roughness={0.55} />
          </mesh>
          <mesh position={[0.24, 0.04, 0]}>
            <boxGeometry args={[0.34, 1.52, 1.08]} />
            <meshStandardMaterial color="#34628B" roughness={0.58} />
          </mesh>
          <mesh position={[0.72, 0.02, 0]}>
            <boxGeometry args={[0.48, 1.48, 1.08]} />
            <meshStandardMaterial color="#D96B1F" roughness={0.52} />
          </mesh>
        </group>

        {/* Sculpted walnut wood & matte-black geometric material sample blocks */}
        <mesh position={[-8.6, 0.85, 0.1]}>
          <boxGeometry args={[1.25, 1.22, 1.1]} />
          <meshStandardMaterial {...walnutDeskProps} />
        </mesh>
        <mesh position={[-6.8, 0.82, 0.05]}>
          <boxGeometry args={[1.15, 1.15, 0.95]} />
          <meshStandardMaterial color="#1E2024" roughness={0.55} metalness={0.3} />
        </mesh>
        <mesh position={[-4.8, 0.92, 0.1]}>
          <boxGeometry args={[1.65, 1.36, 1.05]} />
          <meshStandardMaterial {...walnutDeskProps} />
        </mesh>

        {/* Brushed aluminum & brass studio calibration weights on right half of shelf */}
        <mesh position={[6.4, 0.65, 0.1]}>
          <cylinderGeometry args={[0.42, 0.42, 0.82, 24]} />
          <meshStandardMaterial color="#B8BDC4" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[8.2, 0.56, 0.15]}>
          <boxGeometry args={[2.1, 0.62, 1.1]} />
          <meshStandardMaterial {...walnutDeskProps} />
        </mesh>
        <mesh position={[10.8, 0.82, 0.05]}>
          <boxGeometry args={[1.35, 1.15, 1.05]} />
          <meshStandardMaterial color="#23252A" roughness={0.5} metalness={0.4} />
        </mesh>
      </group>

      {/* ============================================================
          5. LEFT ARCHITECT GOOSENECK DESK LAMP + SMALL TABLETOP PROPS
         ============================================================ */}
      <group name="Workbench_Desk_Lamp">
        {/* Weighted matte-black lamp base */}
        <mesh position={[-12.75, 0.07, -0.6]} castShadow receiveShadow>
          <cylinderGeometry args={[0.62, 0.68, 0.14, 28]} />
          <meshStandardMaterial {...blackSteelProps} />
        </mesh>
        {/* Slim curved neck */}
        <mesh geometry={lampNeckGeom} castShadow>
          <meshStandardMaterial {...blackSteelProps} />
        </mesh>
        {/* Conical shade angled gently onto the left desk surface */}
        <group position={[-11.2, 4.1, 0.06]} rotation={[0.18, 0, 0.42]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.20, 0.34, 0.82, 20]} />
            <meshStandardMaterial {...blackSteelProps} />
          </mesh>
          {/* Warm glowing lamp bulb face */}
          <mesh position={[0, -0.41, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.31, 20]} />
            <meshStandardMaterial
              color="#FFF8E8"
              emissive="#FFE1A8"
              emissiveIntensity={3.5}
            />
          </mesh>
        </group>
        {/* Warm task pool light on the left end of the walnut desk */}
        <pointLight
          position={[-11.0, 3.3, 0.35]}
          color="#FFDCA8"
          intensity={10}
          distance={9.5}
          decay={2}
        />
      </group>

      {/* Small brass nozzle/calibration canisters resting cleanly on the walnut tabletop */}
      {[-11.6, -11.2, -10.85].map((bx, i) => (
        <mesh key={`brass-${i}`} position={[bx, 0.24, 0.85 + i * 0.12]} castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.48, 16]} />
          <meshStandardMaterial color="#C89E55" metalness={0.88} roughness={0.28} />
        </mesh>
      ))}

      {/* ============================================================
          6. STUDIO ARCHITECTURAL CONCRETE FLOOR (Below desk legs at y = -5.62)
         ============================================================ */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -5.62, 3.0]} receiveShadow>
        <planeGeometry args={[68, 48]} />
        <meshStandardMaterial
          map={tex.concreteFloor}
          color="#2B2D30"
          roughness={0.85}
          metalness={0.05}
        />
      </mesh>
    </group>
  );
}
