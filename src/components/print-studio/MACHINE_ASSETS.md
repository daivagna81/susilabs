# Susi Labs Print Studio — 3D Machine & Sample Asset Specification

## World Scale & Coordinate Convention
- **Scale**: `MM_TO_WORLD = 0.01` (`1.0` world unit = `100 mm`, `256 mm` bed = `2.56` world units).
- **Axes**: Three.js right-handed Y-up (`+X` right, `+Y` up, `+Z` forward toward the viewer).
- **STL conversion**: Uploaded STL files use Z-up millimetres. They are centered in X/Y on the bed (`0, 0`), seated at `minZ = 0`, rotated `-90°` around X (`Z-up → Y-up`), and scaled by `MM_TO_WORLD`.
- **Floor**: Studio floor plane lies at `y = 0.00`.

## Scene Graph & Pivots (GLB Replacement Contract)
When replacing the modular procedural H3C geometry in `BambuH3CMachine.tsx` with a licensed studio-authored `.glb`, preserve these node names and pivot origins:

| Node Name | Pivot Origin (world units) | Transform / Behaviour |
| --- | --- | --- |
| `H3C_Root` | `(0, 0, 0)` | Stationary machine root resting on studio floor |
| `H3C_Cabinet_Shell` | `(0, 0, 0)` | Satin anodized aluminum lower cabinet, feet, side windows, front header decal |
| `H3C_Touchscreen` | `(-1.26, 5.14, 2.33)` | Offset tilted upper-left touchscreen bezel & display |
| `H3C_TubeCompartment` | `(0, 5.50, 0)` | Tapered smoked acrylic neck & 9 curved translucent PTFE tubes |
| `H3C_AMS3H_Unit` | `(0, 7.18, 0)` | Rounded smoked dome enclosure & visible filament spools (remains shut) |
| `H3C_FrontDoor_Pivot` | `(-1.72, 2.58, 2.23)` | **Vertical LEFT hinge axis**. Rotates around `Y` from `0 rad` (closed) to `-1.85 rad` (`-106°` open outward) |
| `H3C_Chamber_Interior` | `(0, 0, 0)` | Dark chamber interior, dual vertical LED strips, Z-rods, 9-slot upper toolchanger rack |
| `H3C_Gantry_Y` | `(0, 3.58, 0)` | Translates along `Z` (`-nozzleYMm * 0.01`) |
| `H3C_Toolhead_X` | `(0, 3.58, 0)` (child of `H3C_Gantry_Y`) | Translates along `X` (`nozzleXMm * 0.01`); brass nozzle tip rests at `NOZZLE_TIP_Y = 2.94` |
| `H3C_BuildPlate_Z` | `(0, 2.94 - currentZMm * 0.01, 0)` | Textured PEI plate + front LED bar; lowers progressively as `currentZMm` increases |
| `H3C_PrintedPart_Slot` | `(0, 0.032, 0)` (child of `H3C_BuildPlate_Z`) | Hosts the Helix Shade sample, customer STL mesh, or real OrcaSlicer extrusion toolpath geometry |

## Known Procedural Approximations
- No licensed external H3C `.glb` model existed in the repository; the current assembly is a high-detail modular procedural build modelled from `01-closed.png`, `02-open.png`, `03-product.webp`, and `04-workbench.webp`.
- Internal CoreXY belts, rear cable drag chain, and exact micro-fasteners inside the 9 toolchanger bays are simplified for 60 fps web performance while preserving silhouette, materials, hinges, 9-slot rack, PTFE tubes, spools, and mechanical articulation.
- The default **Helix Shade** (`src/components/print-studio/helixShade.ts`) is an original spiral-fluted manifold mesh (14 flutes, 120 mm height, 600 demo layers at 0.20 mm) cleanly removable on user STL upload.
