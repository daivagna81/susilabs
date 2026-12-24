"""
Pure-Python STL loader, validator, exact single-pass transformer, and binary STL writer.
Applies the customer's confirmed unit factor, scale, and XYZ Euler rotation once,
centers the model on the printer bed (bed_x/2, bed_y/2) with min Z = 0, and verifies fit.
"""

from __future__ import annotations

import math
import re
import struct
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple

Vec3 = Tuple[float, float, float]
Tri = Tuple[Vec3, Vec3, Vec3]


@dataclass
class PreparedModelStats:
    triangle_count: int
    dim_x_mm: float
    dim_y_mm: float
    dim_z_mm: float
    fits_bed: bool


def _is_binary_stl(data: bytes) -> bool:
    if len(data) < 84:
        return False
    tri_count = struct.unpack_from("<I", data, 80)[0]
    if tri_count > 0 and 84 + tri_count * 50 == len(data):
        return True
    head = data[:256].decode("utf-8", errors="ignore").lstrip()
    if head.lower().startswith("solid"):
        sample = data[:4096].decode("utf-8", errors="ignore").lower()
        if "facet normal" in sample:
            return False
    return True


def load_stl_triangles(path: Path, max_triangles: int | None = None) -> List[Tri]:
    data = path.read_bytes()
    if not data:
        raise ValueError("STL file is empty.")

    tris: List[Tri] = []
    if _is_binary_stl(data):
        tri_count = struct.unpack_from("<I", data, 80)[0]
        if tri_count == 0:
            raise ValueError("Binary STL contains zero triangles.")
        if max_triangles is not None and max_triangles > 0 and tri_count > max_triangles:
            raise ValueError(
                f"Model contains {tri_count} triangles, exceeding the {max_triangles} limit."
            )
        if 84 + tri_count * 50 > len(data):
            raise ValueError("Binary STL is truncated or malformed.")

        offset = 84
        for _ in range(tri_count):
            # Skip normal (3 floats), read 3 vertices (9 floats)
            vals = struct.unpack_from("<12f", data, offset)
            offset += 50
            v1 = (vals[3], vals[4], vals[5])
            v2 = (vals[6], vals[7], vals[8])
            v3 = (vals[9], vals[10], vals[11])
            for v in (v1, v2, v3):
                if not all(math.isfinite(c) for c in v):
                    raise ValueError("Model contains non-finite (NaN/Inf) coordinates.")
            tris.append((v1, v2, v3))
        return tris

    # ASCII STL
    text = data.decode("utf-8", errors="strict")
    vertex_re = re.compile(
        r"vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+"
        r"([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+"
        r"([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)",
        re.IGNORECASE,
    )
    verts: List[Vec3] = []
    for m in vertex_re.finditer(text):
        v = (float(m.group(1)), float(m.group(2)), float(m.group(3)))
        if not all(math.isfinite(c) for c in v):
            raise ValueError("ASCII STL contains non-finite coordinates.")
        verts.append(v)
        if len(verts) == 3:
            tris.append((verts[0], verts[1], verts[2]))
            verts.clear()
            if max_triangles is not None and max_triangles > 0 and len(tris) > max_triangles:
                raise ValueError(f"Model exceeds {max_triangles} triangle limit.")

    if not tris:
        raise ValueError("No valid triangles found in ASCII STL.")
    return tris


def _rot_xyz(v: Vec3, rx_deg: float, ry_deg: float, rz_deg: float) -> Vec3:
    x, y, z = v
    if rx_deg:
        r = math.radians(rx_deg)
        c, s = math.cos(r), math.sin(r)
        y, z = y * c - z * s, y * s + z * c
    if ry_deg:
        r = math.radians(ry_deg)
        c, s = math.cos(r), math.sin(r)
        x, z = x * c + z * s, -x * s + z * c
    if rz_deg:
        r = math.radians(rz_deg)
        c, s = math.cos(r), math.sin(r)
        x, y = x * c - y * s, x * s + y * c
    return (x, y, z)


def _compute_normal(a: Vec3, b: Vec3, c: Vec3) -> Vec3:
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx = uy * vz - uz * vy
    ny = uz * vx - ux * vz
    nz = ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    if length == 0:
        return (0.0, 0.0, 0.0)
    return (nx / length, ny / length, nz / length)


def prepare_stl_for_slicing(
    input_path: Path,
    output_path: Path,
    transform: dict,
    bed_x_mm: float,
    bed_y_mm: float,
    bed_z_mm: float,
    max_triangles: int | None = None,
) -> PreparedModelStats:
    tris = load_stl_triangles(input_path, max_triangles=max_triangles)

    scale = float(transform.get("scale", 1.0)) * float(transform.get("unitFactor", 1.0))
    rx = float(transform.get("rotationX", 0.0))
    ry = float(transform.get("rotationY", 0.0))
    rz = float(transform.get("rotationZ", 0.0))

    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")

    transformed: List[Tri] = []
    for a, b, c in tris:
        ta = _rot_xyz((a[0] * scale, a[1] * scale, a[2] * scale), rx, ry, rz)
        tb = _rot_xyz((b[0] * scale, b[1] * scale, b[2] * scale), rx, ry, rz)
        tc = _rot_xyz((c[0] * scale, c[1] * scale, c[2] * scale), rx, ry, rz)
        for v in (ta, tb, tc):
            if v[0] < min_x: min_x = v[0]
            if v[0] > max_x: max_x = v[0]
            if v[1] < min_y: min_y = v[1]
            if v[1] > max_y: max_y = v[1]
            if v[2] < min_z: min_z = v[2]
            if v[2] > max_z: max_z = v[2]
        transformed.append((ta, tb, tc))

    dim_x = max_x - min_x
    dim_y = max_y - min_y
    dim_z = max_z - min_z

    if dim_x <= 0.05 or dim_y <= 0.05 or dim_z <= 0.05:
        raise ValueError("Model has zero or near-zero thickness and cannot be printed.")

    fits_bed = dim_x <= bed_x_mm + 0.01 and dim_y <= bed_y_mm + 0.01 and dim_z <= bed_z_mm + 0.01

    # Center on printer bed (bed_x/2, bed_y/2) and seat bottom at Z = 0
    cx = (min_x + max_x) / 2.0
    cy = (min_y + max_y) / 2.0
    shift_x = (bed_x_mm / 2.0) - cx
    shift_y = (bed_y_mm / 2.0) - cy
    shift_z = -min_z

    header = b"Susi Labs Prepared Binary STL (mm)".ljust(80, b"\x00")
    out = bytearray()
    out.extend(header)
    out.extend(struct.pack("<I", len(transformed)))

    for a, b, c in transformed:
        pa = (a[0] + shift_x, a[1] + shift_y, a[2] + shift_z)
        pb = (b[0] + shift_x, b[1] + shift_y, b[2] + shift_z)
        pc = (c[0] + shift_x, c[1] + shift_y, c[2] + shift_z)
        n = _compute_normal(pa, pb, pc)
        out.extend(
            struct.pack(
                "<12fH",
                n[0], n[1], n[2],
                pa[0], pa[1], pa[2],
                pb[0], pb[1], pb[2],
                pc[0], pc[1], pc[2],
                0,
            )
        )

    output_path.write_bytes(bytes(out))

    return PreparedModelStats(
        triangle_count=len(transformed),
        dim_x_mm=round(dim_x, 2),
        dim_y_mm=round(dim_y, 2),
        dim_z_mm=round(dim_z, 2),
        fits_bed=fits_bed,
    )
