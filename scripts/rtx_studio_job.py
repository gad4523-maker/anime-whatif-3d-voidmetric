"""Serialize cooperating RTX jobs on Windows and record sampled dedicated VRAM."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time


@contextmanager
def studio_lock():
    import msvcrt

    workspace = Path(os.environ["LOCALAPPDATA"]) / "VoidmetricStudio"
    workspace.mkdir(exist_ok=True)
    with (workspace / "rtx-device.lock").open("a+b") as lock:
        if lock.seek(0, os.SEEK_END) == 0:
            lock.write(b"\0")
            lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            raise ValueError("Another wrapped RTX job is active. Close or finish it before starting this job.") from exc
        try:
            yield
        finally:
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)


def read_usage(device):
    proc = subprocess.run(
        ["nvidia-smi", "-i", device, "--query-gpu=uuid,memory.total,memory.used",
         "--format=csv,noheader,nounits"], capture_output=True, check=True,
        text=True, timeout=3, creationflags=subprocess.CREATE_NO_WINDOW)
    uuid, total, used = (part.strip() for part in proc.stdout.strip().split(","))
    total, used = int(total), int(used)
    if uuid != device or not 0 <= used <= total <= 8192 or total < 6656:
        raise ValueError("Unexpected GPU UUID or reported memory. Select the Studio's 8 GB NVIDIA GPU explicitly.")
    return total, used


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--device", required=True, help="GPU UUID from nvidia-smi -L")
    p.add_argument("--kind", choices=("forge", "motion", "audio", "render"), required=True)
    p.add_argument("--workers", type=int, default=1)
    p.add_argument("--report", required=True, type=Path, help="New private JSON telemetry path")
    p.add_argument("command", nargs=argparse.REMAINDER, help="After --, the synchronous foreground executable and arguments")
    args = p.parse_args()
    cmd = args.command[1:] if args.command[:1] == ["--"] else args.command
    if sys.platform != "win32" or not re.fullmatch(r"GPU-[0-9a-fA-F-]+", args.device) or args.workers < 1 or not cmd:
        p.error("Use Windows, an explicit NVIDIA GPU UUID, positive workers and a foreground executable")
    if Path(cmd[0]).suffix.lower() in {".bat", ".cmd", ".ps1"}:
        p.error("Pass a direct executable (for example python.exe or node.exe), not a shell script")
    with studio_lock():
        # Exclusive creation keeps failed or partial runs from inheriting an older report.
        with args.report.open("x", encoding="utf-8") as output:
            total, baseline = read_usage(args.device)
            if baseline >= 6656:
                raise ValueError("GPU is already at or above the 6.5 GiB working limit")
            start = time.monotonic()
            peak = baseline
            samples = 0
            failures = 0
            proc = subprocess.Popen(cmd, shell=False)
            try:
                while proc.poll() is None:
                    try:
                        capacity, used = read_usage(args.device)
                        if capacity != total:
                            raise ValueError("GPU capacity changed")
                        samples += 1
                        peak = max(peak, used)
                    except (OSError, subprocess.SubprocessError, ValueError):
                        failures += 1
                    if proc.poll() is None:
                        time.sleep(0.2)
            except KeyboardInterrupt:
                # Keep the lock until the foreground launcher exits.
                proc.terminate()
                proc.wait()
                raise
            duration = time.monotonic() - start
            within_target = samples > 0 and failures == 0 and peak <= 6656 and peak < total
            json.dump({"schema_version": 1, "kind": args.kind, "gpu_uuid": args.device, "workers_declared": args.workers,
                       "vram_capacity_mib": total, "baseline_mib": baseline, "sampled_peak_mib": peak,
                       "samples": samples, "sample_errors": failures, "elapsed_s": round(duration, 3),
                       "child_exit_code": proc.returncode, "sampled_within_working_budget": within_target,
                       "limits": "Cooperating foreground jobs only. Sampled peak can miss spikes. Not context-loss or release evidence."},
                      output, indent=2)
            output.write("\n")
    return proc.returncode or (0 if within_target else 2)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, ValueError, subprocess.SubprocessError) as exc:
        sys.exit(str(exc))
