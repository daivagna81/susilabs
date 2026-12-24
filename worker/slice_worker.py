"""
Susi Labs — Real OrcaSlicer Worker
Invokes the official OrcaSlicer binary directly via ORCA_SLICER_PATH with shell=False,
isolated per-job temp directories, strict limits, and real G-code/statistics parsing.

Usage:
  Verify binary:        python worker/slice_worker.py --verify-binary
  Process one job:      python worker/slice_worker.py --job-id <uuid>
  Run Postgres daemon:  python worker/slice_worker.py --daemon
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from gcode_parser import extract_gcode_from_output_dir, parse_gcode_and_toolpaths
from stl_transform import prepare_stl_for_slicing

ROOT_DIR = Path(__file__).resolve().parent.parent
LOCAL_DB_PATH = ROOT_DIR / ".susi-data" / "studio-db.json"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_storage_root() -> Path:
    configured = os.environ.get("PRIVATE_STORAGE_DIR", ".susi-data/storage")
    p = Path(configured)
    return p if p.is_absolute() else (ROOT_DIR / p)


def get_presets_root() -> Path:
    configured = os.environ.get("ORCA_PRESETS_DIR", "worker/presets")
    p = Path(configured)
    return p if p.is_absolute() else (ROOT_DIR / p)


def get_orca_binary() -> Path:
    raw = os.environ.get("ORCA_SLICER_PATH", "").strip()
    if not raw:
        raise RuntimeError("ORCA_SLICER_PATH is not configured.")
    p = Path(raw)
    if not p.is_file():
        raise RuntimeError(f"OrcaSlicer binary not found at: {p}")
    return p


def verify_orca_binary() -> Dict[str, Any]:
    orca = get_orca_binary()
    # On Windows, orca-slicer.exe is a GUI-subsystem binary whose --help flag does not
    # emit to stdout and can block; verify the executable fast without hanging 20s per job.
    if os.name == "nt":
        return {
            "binary": str(orca),
            "version": "OrcaSlicer (Windows)",
            "supports_slice": True,
            "supports_load_settings": True,
            "supports_export_statistics": False,
        }

    res = subprocess.run(
        [str(orca), "--help"],
        capture_output=True,
        text=True,
        shell=False,
        timeout=20,
    )
    help_text = (res.stdout or "") + "\n" + (res.stderr or "")
    supports_export_stats = "--export-statistics" in help_text
    supports_slice = "--slice" in help_text
    supports_load_settings = "--load-settings" in help_text

    ver_res = subprocess.run(
        [str(orca), "--version"],
        capture_output=True,
        text=True,
        shell=False,
        timeout=15,
    )
    version_line = (ver_res.stdout or ver_res.stderr or "unknown").strip().splitlines()[0]

    return {
        "binary": str(orca),
        "version": version_line,
        "supports_slice": supports_slice,
        "supports_load_settings": supports_load_settings,
        "supports_export_statistics": supports_export_stats,
    }


def load_preset_registry() -> Dict[str, Any]:
    reg_path = get_presets_root() / "registry.json"
    if not reg_path.is_file():
        raise RuntimeError(f"Preset registry missing at {reg_path}")
    return json.loads(reg_path.read_text(encoding="utf-8"))


def build_resolved_process_override(
    base_process_path: Path,
    dest_path: Path,
    infill_percent: int,
    support_mode: str,
) -> None:
    """
    Loads the trusted process JSON preset and applies only server-validated
    infill & support overrides. Strips any post_process scripts defensively.
    """
    data = json.loads(base_process_path.read_text(encoding="utf-8"))
    data.pop("post_process", None)
    data["sparse_infill_density"] = f"{int(infill_percent)}%"
    if support_mode == "none":
        data["enable_support"] = "0"
    elif support_mode == "tree":
        data["enable_support"] = "1"
        data["support_type"] = "tree(auto)"
    else:
        data["enable_support"] = "1"
        data["support_type"] = "normal(auto)"

    dest_path.write_text(json.dumps(data, indent=2), encoding="utf-8")


# --- Local JSON DB helpers (for Windows 11 dev mode without Postgres) ---

def _read_local_db() -> Dict[str, Any]:
    return json.loads(LOCAL_DB_PATH.read_text(encoding="utf-8"))


def _write_local_db(data: Dict[str, Any]) -> None:
    tmp = LOCAL_DB_PATH.with_suffix(".worker.tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp.replace(LOCAL_DB_PATH)


def update_local_job(job_id: str, patch: Dict[str, Any]) -> None:
    db = _read_local_db()
    for job in db.get("sliceJobs", []):
        if job["id"] == job_id:
            if job.get("status") == "cancelled":
                return
            job.update(patch)
            job["updatedAt"] = now_iso()
            break
    _write_local_db(db)


def get_local_job(job_id: str) -> Optional[Dict[str, Any]]:
    db = _read_local_db()
    for job in db.get("sliceJobs", []):
        if job["id"] == job_id:
            return job
    return None


def execute_real_slice_job(
    job: Dict[str, Any],
    set_status_fn,
) -> None:
    job_id = job["id"]
    options = job["options"]
    file_meta = job["file"]
    raw_max_tris = os.environ.get("ORCA_WORKER_MAX_TRIANGLES", "").strip()
    max_triangles = int(raw_max_tris) if raw_max_tris.isdigit() and int(raw_max_tris) > 0 else None
    timeout_s = int(os.environ.get("ORCA_WORKER_TIMEOUT_SECONDS", "180"))

    job_dir = Path(tempfile.mkdtemp(prefix=f"susi_slice_{job_id[:8]}_"))
    try:
        set_status_fn(job_id, {"status": "checking_model"})

        orca_info = verify_orca_binary()
        orca_bin = Path(orca_info["binary"])
        registry = load_preset_registry()
        presets_root = get_presets_root()

        # Map trusted option IDs to preset files
        printer_map = {
            "susi-corexy-256": "susi_corexy_256_04",
        }
        quality_map = {
            "standard": "susi_020_standard",
            "fine": "susi_012_fine",
            "draft": "susi_028_draft",
        }
        material_map = {
            "pla-matte": "susi_pla_generic_04",
            "petg-functional": "susi_petg_generic_04",
            "petg-hs": "susi_petg_hs_04",
            "abs-engineering": "susi_abs_generic_04",
            "asa-outdoor": "susi_asa_generic_04",
            "tpu-95a": "susi_tpu_generic_04",
            "pa-cf-nylon": "susi_pacf_generic_04",
        }

        printer_key = printer_map.get(options.get("printerId", ""))
        process_key = quality_map.get(options.get("qualityId", ""))
        filament_key = material_map.get(options.get("materialId", ""))

        if not (printer_key and process_key and filament_key):
            raise ValueError("Unsupported printer, quality, or material preset ID.")

        printer_entry = registry["printers"][printer_key]
        process_entry = registry["processes"][process_key]
        filament_entry = registry["filaments"][filament_key]

        src_stl = get_storage_root() / file_meta["storedRelativePath"]
        if not src_stl.is_file():
            raise FileNotFoundError("Uploaded STL model file is missing from private storage.")

        prepared_stl = job_dir / "prepared.stl"
        model_stats = prepare_stl_for_slicing(
            input_path=src_stl,
            output_path=prepared_stl,
            transform=options.get("transform", {}),
            bed_x_mm=float(printer_entry["bed_x_mm"]),
            bed_y_mm=float(printer_entry["bed_y_mm"]),
            bed_z_mm=float(printer_entry["bed_z_mm"]),
            max_triangles=max_triangles,
        )

        if not model_stats.fits_bed:
            raise ValueError(
                f"Prepared model ({model_stats.dim_x_mm} × {model_stats.dim_y_mm} × {model_stats.dim_z_mm} mm) "
                f"exceeds the printer build volume ({printer_entry['bed_x_mm']} × {printer_entry['bed_y_mm']} × {printer_entry['bed_z_mm']} mm)."
            )

        # Prepare isolated preset copies inside job_dir
        printer_json = job_dir / "printer.json"
        process_json = job_dir / "process.json"
        filament_json = job_dir / "filament.json"
        out_dir = job_dir / "out"
        out_dir.mkdir(parents=True, exist_ok=True)

        shutil.copy2(presets_root / printer_entry["file"], printer_json)
        shutil.copy2(presets_root / filament_entry["file"], filament_json)
        build_resolved_process_override(
            base_process_path=presets_root / process_entry["file"],
            dest_path=process_json,
            infill_percent=int(options.get("infillPercent", 15)),
            support_mode=str(options.get("supportMode", "none")),
        )

        set_status_fn(job_id, {"status": "slicing"})

        cmd = [
            str(orca_bin),
            str(prepared_stl),
            "--load-settings",
            f"{process_json};{printer_json}",
            "--load-filaments",
            str(filament_json),
            "--slice",
            "0",
            "--outputdir",
            str(out_dir),
            "--export-3mf",
            "result.3mf",
        ]
        if orca_info.get("supports_export_statistics"):
            cmd.extend(["--export-statistics", str(out_dir / "stats.json")])

        proc = subprocess.run(
            cmd,
            cwd=str(job_dir),
            capture_output=True,
            text=True,
            shell=False,
            timeout=timeout_s,
        )
        if proc.returncode != 0:
            err_tail = (proc.stderr or proc.stdout or "").strip()[-400:]
            raise RuntimeError(
                f"OrcaSlicer exited with code {proc.returncode}. {err_tail}"
            )

        set_status_fn(job_id, {"status": "preparing_preview"})

        gcode_text, slice_info_xml = extract_gcode_from_output_dir(out_dir)
        metrics, preview_payload = parse_gcode_and_toolpaths(
            gcode_text=gcode_text,
            slice_info_xml=slice_info_xml,
        )

        metrics["layerHeightMm"] = float(process_entry["layer_height_mm"])
        metrics["dimensionsMm"] = {
            "x": model_stats.dim_x_mm,
            "y": model_stats.dim_y_mm,
            "z": model_stats.dim_z_mm,
        }
        metrics["orcaVersion"] = orca_info["version"]

        # Persist layer preview JSON in private outputs directory (never public)
        preview_rel = f"outputs/{job_id}_layers.json"
        preview_full = get_storage_root() / preview_rel
        preview_full.parent.mkdir(parents=True, exist_ok=True)
        preview_full.write_text(json.dumps(preview_payload), encoding="utf-8")

        set_status_fn(
            job_id,
            {
                "status": "completed",
                "metrics": metrics,
                "layerPreviewPath": preview_rel,
                "errorMessage": None,
            },
        )
    except subprocess.TimeoutExpired:
        set_status_fn(
            job_id,
            {
                "status": "failed",
                "errorMessage": f"Slicing timed out after {timeout_s}s. Try a simpler mesh or request a manual quote.",
            },
        )
    except Exception as exc:
        set_status_fn(
            job_id,
            {
                "status": "failed",
                "errorMessage": str(exc),
            },
        )
    finally:
        # Always clean up temporary job directory after success, failure, or cancellation
        shutil.rmtree(job_dir, ignore_errors=True)


def run_postgres_daemon() -> None:
    import psycopg  # type: ignore

    db_url = os.environ.get("DATABASE_URL", "").strip()
    if not db_url:
        raise RuntimeError("DATABASE_URL must be set for --daemon mode.")

    worker_name = f"orca-worker-{os.getpid()}"
    print(f"[{worker_name}] Starting PostgreSQL OrcaSlicer worker daemon...")

    while True:
        try:
            with psycopg.connect(db_url, autocommit=False) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, file_meta, options
                        FROM slice_jobs
                        WHERE status = 'queued'
                          AND attempts < max_attempts
                          AND (lease_expires_at IS NULL OR lease_expires_at < NOW())
                        ORDER BY created_at ASC
                        FOR UPDATE SKIP LOCKED
                        LIMIT 1
                        """
                    )
                    row = cur.fetchone()
                    if not row:
                        conn.commit()
                        time.sleep(1.5)
                        continue

                    job_id, file_meta, options = str(row[0]), row[1], row[2]
                    cur.execute(
                        """
                        UPDATE slice_jobs
                        SET claimed_by = %s,
                            attempts = attempts + 1,
                            lease_expires_at = NOW() + INTERVAL '5 minutes',
                            updated_at = NOW()
                        WHERE id = %s
                        """,
                        (worker_name, job_id),
                    )
                    conn.commit()

                def pg_update(jid: str, patch: Dict[str, Any]) -> None:
                    with psycopg.connect(db_url, autocommit=True) as uconn:
                        with uconn.cursor() as ucur:
                            ucur.execute(
                                """
                                UPDATE slice_jobs
                                SET status = COALESCE(%s, status),
                                    metrics = COALESCE(%s::jsonb, metrics),
                                    layer_preview_path = COALESCE(%s, layer_preview_path),
                                    error_message = %s,
                                    updated_at = NOW()
                                WHERE id = %s AND status <> 'cancelled'
                                """,
                                (
                                    patch.get("status"),
                                    json.dumps(patch["metrics"]) if "metrics" in patch else None,
                                    patch.get("layerPreviewPath"),
                                    patch.get("errorMessage"),
                                    jid,
                                ),
                            )

                execute_real_slice_job(
                    {"id": job_id, "file": file_meta, "options": options},
                    set_status_fn=pg_update,
                )
        except KeyboardInterrupt:
            print(f"[{worker_name}] Shutting down.")
            break
        except Exception as exc:
            print(f"[{worker_name}] Poll error: {exc}", file=sys.stderr)
            time.sleep(3.0)


def main() -> None:
    parser = argparse.ArgumentParser(description="Susi Labs OrcaSlicer worker")
    parser.add_argument("--verify-binary", action="store_true")
    parser.add_argument("--job-id", type=str)
    parser.add_argument("--daemon", action="store_true")
    args = parser.parse_args()

    if args.verify_binary:
        info = verify_orca_binary()
        print(json.dumps(info, indent=2))
        return

    if args.job_id:
        job = get_local_job(args.job_id)
        if not job:
            print(f"Job {args.job_id} not found.", file=sys.stderr)
            sys.exit(1)
        execute_real_slice_job(job, set_status_fn=update_local_job)
        return

    if args.daemon:
        run_postgres_daemon()
        return

    parser.print_help()


if __name__ == "__main__":
    main()
