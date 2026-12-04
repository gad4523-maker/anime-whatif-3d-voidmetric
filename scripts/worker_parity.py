"""Compare actual rendered lossless frame samples under the same backend."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path

def compare(one: Path, candidate: Path, frames: list[int], width: int, height: int) -> dict:
    from PIL import Image
    if not frames or 0 not in frames or len(frames) < 3 or len(set(frames)) != len(frames):
        raise ValueError("Supply at least three distinct frames including 0")
    if one.resolve() == candidate.resolve():
        raise ValueError("Use two separate render directories")
    samples = []
    for frame in sorted(frames):
        if type(frame) is not int or frame < 0:
            raise ValueError("Frame indices must be nonnegative integers")
        checks = []
        for folder in (one, candidate):
            p = folder / f"{frame:06d}.png"
            with Image.open(p) as image:
                if image.format != "PNG" or image.size != (width, height):
                    raise ValueError(f"Expected a native-size lossless PNG: {p}")
                checks.append(hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest())
        samples.append({"frame": frame, "single_worker_pixel_sha256": checks[0],
                        "candidate_pixel_sha256": checks[1], "match": checks[0] == checks[1]})
    return {"status": "PASS" if all(s["match"] for s in samples) else "FAIL",
            "width": width, "height": height, "samples": samples}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--single", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--frames", type=int, nargs="+", required=True)
    parser.add_argument("--candidate-workers", type=int, required=True)
    parser.add_argument("--backend", required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        manifest = json.loads(args.manifest.read_text(encoding="utf-8-sig"))
        profile = manifest["render"]
        if args.candidate_workers < 1 or not args.backend.strip() or max(args.frames) >= manifest["frames"]:
            raise ValueError("Invalid worker count, backend, or frame outside the timeline")
        data = compare(args.single, args.candidate, args.frames, profile["width"], profile["height"])
        data.update(fingerprint=manifest["fingerprint"], backend=args.backend,
                    candidate_workers=args.candidate_workers, single_workers=1)
    except (OSError, ValueError, KeyError, ImportError, TypeError) as exc:
        data = {"status": "INCOMPLETE", "error": str(exc)}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return 0 if data["status"] == "PASS" else 1

if __name__ == "__main__":
    raise SystemExit(main())
