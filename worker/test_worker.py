"""
Automated tests for the Susi Labs Python OrcaSlicer worker modules:
- STL transform, bed placement, and out-of-bounds validation
- Real OrcaSlicer G-code metadata and toolpath layer extraction
"""

from __future__ import annotations

import struct
import tempfile
import unittest
from pathlib import Path

from gcode_parser import parse_gcode_and_toolpaths
from stl_transform import prepare_stl_for_slicing


def write_test_cube_stl(path: Path, size: float = 20.0) -> None:
    """Writes a valid 12-triangle binary STL cube of side `size` mm."""
    s = size
    verts = [
        (0, 0, 0), (s, 0, 0), (s, s, 0), (0, s, 0),
        (0, 0, s), (s, 0, s), (s, s, s), (0, s, s),
    ]
    faces = [
        (0, 2, 1), (0, 3, 2),
        (4, 5, 6), (4, 6, 7),
        (0, 1, 5), (0, 5, 4),
        (2, 3, 7), (2, 7, 6),
        (1, 2, 6), (1, 6, 5),
        (3, 0, 4), (3, 4, 7),
    ]
    out = bytearray(b"test cube".ljust(80, b"\x00"))
    out.extend(struct.pack("<I", len(faces)))
    for a, b, c in faces:
        va, vb, vc = verts[a], verts[b], verts[c]
        out.extend(struct.pack("<12fH", 0, 0, 0, *va, *vb, *vc, 0))
    path.write_bytes(bytes(out))


class WorkerTests(unittest.TestCase):
    def test_stl_transform_and_fit_check(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "cube.stl"
            dst = Path(tmp) / "prepared.stl"
            write_test_cube_stl(src, 20.0)

            stats = prepare_stl_for_slicing(
                src, dst,
                transform={"scale": 1.0, "unitFactor": 1.0, "rotationX": 0, "rotationY": 0, "rotationZ": 0},
                bed_x_mm=256, bed_y_mm=256, bed_z_mm=256,
            )
            self.assertTrue(stats.fits_bed)
            self.assertEqual((stats.dim_x_mm, stats.dim_y_mm, stats.dim_z_mm), (20.0, 20.0, 20.0))

            # Oversized scale must report fits_bed = False (never silently shrink)
            oversized = prepare_stl_for_slicing(
                src, dst,
                transform={"scale": 15.0, "unitFactor": 1.0, "rotationX": 0, "rotationY": 0, "rotationZ": 0},
                bed_x_mm=256, bed_y_mm=256, bed_z_mm=256,
            )
            self.assertFalse(oversized.fits_bed)
            self.assertEqual(oversized.dim_x_mm, 300.0)

    def test_gcode_parser_extracts_real_metrics_and_layers(self) -> None:
        sample_gcode = """
; total layer number: 2
; estimated printing time (normal mode) = 1h 12m 30s
; total filament weight [g] = 14.25
M83
;LAYER_CHANGE
;Z:0.20
;TYPE:Outer wall
G0 X100 Y100
G1 X120 Y100 E1.2
G1 X120 Y120 E1.2
;TYPE:Sparse infill
G1 X105 Y105 E0.8
;LAYER_CHANGE
;Z:0.40
;TYPE:Support
G1 X130 Y130 E0.5
"""
        metrics, preview = parse_gcode_and_toolpaths(sample_gcode)
        self.assertEqual(metrics["printSeconds"], 4350)
        self.assertEqual(metrics["totalFilamentGrams"], 14.25)
        self.assertEqual(metrics["layerCount"], 2)
        self.assertTrue(preview["hasInfill"])
        self.assertTrue(preview["hasSupports"])
        self.assertEqual(len(preview["layers"]), 2)

    def test_gcode_parser_rejects_missing_metadata(self) -> None:
        with self.assertRaises(ValueError):
            parse_gcode_and_toolpaths(";LAYER_CHANGE\n;Z:0.2\nG1 X10 Y10 E1.0\n")


if __name__ == "__main__":
    unittest.main()
