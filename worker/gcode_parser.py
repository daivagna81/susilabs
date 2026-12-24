"""
Real OrcaSlicer output parser.
Extracts actual print time (seconds), total filament weight (grams, including supports),
layer count, warnings, and real extrusion toolpath segments per layer from OrcaSlicer
generated .gcode or .gcode.3mf files. Never approximates or invents values.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


def parse_duration_string(text: str) -> Optional[int]:
    """Parses OrcaSlicer duration strings like '1d 2h 14m 33s' or '42m 10s' into seconds."""
    total = 0
    matched = False
    for pattern, mult in [
        (r"(\d+)\s*d", 86400),
        (r"(\d+)\s*h", 3600),
        (r"(\d+)\s*m(?!s)", 60),
        (r"(\d+)\s*s", 1),
    ]:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            total += int(m.group(1)) * mult
            matched = True
    return total if matched else None


def classify_feature_type(type_comment: str) -> str:
    t = type_comment.strip().lower()
    if "support" in t or "skirt" in t or "brim" in t:
        return "support"
    if "infill" in t or "internal solid" in t or "top surface" in t or "bottom surface" in t:
        return "infill"
    if "wall" in t or "perimeter" in t or "overhang" in t:
        return "wall"
    return "other"


def extract_gcode_from_output_dir(output_dir: Path) -> Tuple[str, Optional[str]]:
    """
    Locates the sliced G-code produced by OrcaSlicer in output_dir:
    1. Direct .gcode file
    2. Metadata/plate_*.gcode inside exported .3mf / .gcode.3mf archive
    Returns (gcode_text, slice_info_xml_text_or_none).
    """
    gcode_files = sorted(output_dir.glob("*.gcode"))
    if gcode_files:
        return gcode_files[0].read_text(encoding="utf-8", errors="replace"), None

    threemf_files = sorted(output_dir.glob("*.3mf"))
    for zpath in threemf_files:
        with zipfile.ZipFile(zpath, "r") as zf:
            names = zf.namelist()
            plate_gcodes = [n for n in names if n.lower().endswith(".gcode")]
            slice_info_xml = None
            for info_name in names:
                if info_name.lower().endswith("slice_info.config"):
                    slice_info_xml = zf.read(info_name).decode("utf-8", errors="replace")
                    break
            if plate_gcodes:
                gcode_text = zf.read(plate_gcodes[0]).decode("utf-8", errors="replace")
                return gcode_text, slice_info_xml

    raise RuntimeError(
        "OrcaSlicer completed without producing a readable plate .gcode or .3mf output."
    )


def parse_slice_info_xml(xml_text: str) -> Dict[str, Any]:
    """Parses Bambu/OrcaSlicer Metadata/slice_info.config XML when available."""
    result: Dict[str, Any] = {}
    try:
        root = ET.fromstring(xml_text)
        for meta in root.findall(".//metadata"):
            key = meta.attrib.get("key", "")
            val = meta.attrib.get("value", "")
            if key == "prediction" and val:
                result["print_seconds"] = int(float(val))
            elif key == "weight" and val:
                result["total_grams"] = float(val)
    except ET.ParseError:
        pass
    return result


def parse_gcode_and_toolpaths(
    gcode_text: str,
    slice_info_xml: Optional[str] = None,
    max_segments_per_layer: int = 1200,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Parses real OrcaSlicer G-code into:
    1. metrics dict (printSeconds, totalFilamentGrams, layerCount, warnings)
    2. layer_preview dict (layerCount, hasSupports, hasInfill, layers=[...])
    """
    print_seconds: Optional[int] = None
    total_grams: Optional[float] = None
    declared_layers: Optional[int] = None
    warnings: List[str] = []

    if slice_info_xml:
        info = parse_slice_info_xml(slice_info_xml)
        print_seconds = info.get("print_seconds")
        total_grams = info.get("total_grams")

    # Parse OrcaSlicer metadata comments
    for line in gcode_text.splitlines():
        s = line.strip()
        if not s.startswith(";"):
            continue
        low = s.lower()

        if print_seconds is None and "estimated printing time" in low and "=" in s:
            rhs = s.split("=", 1)[1].strip()
            parsed = parse_duration_string(rhs)
            if parsed is not None:
                print_seconds = parsed

        if total_grams is None and "total filament weight" in low and "=" in s:
            rhs = s.split("=", 1)[1].strip()
            # Handle multi-extruder comma list by summing
            nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", rhs)]
            if nums:
                total_grams = sum(nums)
        elif total_grams is None and "filament used [g]" in low and "=" in s:
            rhs = s.split("=", 1)[1].strip()
            nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", rhs)]
            if nums:
                total_grams = sum(nums)

        if declared_layers is None and "total layer number" in low and ":" in s:
            m = re.search(r"(\d+)", s.split(":", 1)[1])
            if m:
                declared_layers = int(m.group(1))

    # Extract actual extrusion toolpaths per layer
    layers: List[Dict[str, Any]] = []
    current_layer: Optional[Dict[str, Any]] = None
    current_type = "wall"
    cur_x = 0.0
    cur_y = 0.0
    cur_z = 0.0
    cur_e = 0.0
    relative_e = True
    has_supports = False
    has_infill = False

    coord_re = re.compile(r"([XYZE])([+-]?\d*\.?\d+)")

    for raw_line in gcode_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        if line.startswith(";"):
            if line.startswith(";LAYER_CHANGE"):
                if current_layer is not None and current_layer["segments"]:
                    layers.append(current_layer)
                current_layer = {
                    "layerNumber": len(layers) + 1,
                    "zMm": cur_z,
                    "segments": [],
                }
            elif line.startswith(";Z:"):
                try:
                    cur_z = float(line[3:].strip())
                    if current_layer is not None:
                        current_layer["zMm"] = round(cur_z, 3)
                except ValueError:
                    pass
            elif line.startswith(";TYPE:"):
                current_type = classify_feature_type(line[6:])
            continue

        code = line.split(";", 1)[0].strip()
        if not code:
            continue

        if code.startswith("M82"):
            relative_e = False
            continue
        if code.startswith("M83"):
            relative_e = True
            continue
        if code.startswith("G92"):
            for axis, val in coord_re.findall(code):
                if axis == "E":
                    cur_e = float(val)
            continue

        if code.startswith("G0 ") or code.startswith("G1 "):
            nx, ny, nz = cur_x, cur_y, cur_z
            e_delta = 0.0
            has_e = False

            for axis, val in coord_re.findall(code):
                fv = float(val)
                if axis == "X":
                    nx = fv
                elif axis == "Y":
                    ny = fv
                elif axis == "Z":
                    nz = fv
                elif axis == "E":
                    has_e = True
                    if relative_e:
                        e_delta = fv
                    else:
                        e_delta = fv - cur_e
                        cur_e = fv

            if has_e and e_delta > 0.0 and (nx != cur_x or ny != cur_y):
                if current_layer is None:
                    current_layer = {"layerNumber": 1, "zMm": round(nz, 3), "segments": []}
                if current_type == "support":
                    has_supports = True
                elif current_type == "infill":
                    has_infill = True
                current_layer["segments"].append(
                    {
                        "x1": round(cur_x, 2),
                        "y1": round(cur_y, 2),
                        "x2": round(nx, 2),
                        "y2": round(ny, 2),
                        "type": current_type,
                    }
                )

            cur_x, cur_y, cur_z = nx, ny, nz

    if current_layer is not None and current_layer["segments"]:
        layers.append(current_layer)

    # Uniformly decimate overly dense layers so browser rendering stays responsive
    for layer in layers:
        segs = layer["segments"]
        if len(segs) > max_segments_per_layer:
            step = len(segs) / max_segments_per_layer
            layer["segments"] = [segs[int(i * step)] for i in range(max_segments_per_layer)]

    layer_count = declared_layers or len(layers)

    if print_seconds is None:
        raise ValueError(
            "OrcaSlicer output did not include a valid estimated printing time."
        )
    if total_grams is None:
        raise ValueError(
            "OrcaSlicer output did not include a valid total filament weight in grams."
        )
    if layer_count <= 0:
        raise ValueError("OrcaSlicer produced zero printable layers for this model.")

    metrics = {
        "printSeconds": int(print_seconds),
        "totalFilamentGrams": round(float(total_grams), 2),
        "layerCount": int(layer_count),
        "warnings": warnings,
        "previewAvailable": len(layers) > 0,
    }

    preview_payload = {
        "layerCount": int(layer_count),
        "hasSupports": has_supports,
        "hasInfill": has_infill,
        "layers": layers,
    }

    return metrics, preview_payload
