#!/usr/bin/env python3
"""Voidmetric Anime What-If 3D Short — Unified Cross-Platform Production CLI.

Works identically on:
  - Gemini Tasks Cloud Linux Sandbox (Debian 12, 2 vCPUs, CPU-only swangle, 1080x1920 @ 30 fps) via `python3` or `uv run`
  - Local GPU Workstations (Windows/Linux/macOS, angle GPU, 1440x2560 2K @ 30 fps) via `uv run`

Subcommands:
  init-episode    Scaffold pre-production or start production after blueprint validation
  check-blueprint Validate the frame-locked directing table in PLAN.md
  check-script    Audit narration, lore traceability, and optional aligned pacing
  check-beats     Verify word sync and optionally gate the visual opening and pacing
  check-framing   Exact 9:16 perspective frustum zero-clipping validator
  sync-subtitles  Generate rock-steady floating karaoke subtitles_data.ts
  render-cloud    OOM-proof, resumable chunked CPU 1080p render + FFmpeg concat + audio mux
  compress-ref    Compress master MP4 into GitHub-safe reference clip (<= max-mb)
  qa-audit        Run short_qa.py & enforce Voidmetric thresholds (cloud-1080p or local-2k)
"""

from __future__ import annotations

import argparse
import glob
import hashlib
import json
import math
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import zipfile
from pathlib import Path
from typing import Any

try:
    import release_contract as release
except ModuleNotFoundError:
    from scripts import release_contract as release

PACK_ROOT = Path(__file__).resolve().parent.parent
TEMPLATES_DIR = PACK_ROOT / "templates"


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _normalized_aligned_words(raw: Any) -> list[dict[str, Any]]:
    """Accept both current and historical word-alignment record formats."""
    rows = raw.get("words", []) if isinstance(raw, dict) else raw
    if not isinstance(rows, list):
        raise ValueError("words.json needs a words array")
    normalized = []
    for idx, row in enumerate(rows):
        if not isinstance(row, dict):
            raise ValueError(f"word {idx + 1} must be an object")
        word = row.get("word", row.get("text", row.get("w", "")))
        start = row.get("start", row.get("s"))
        end = row.get("end", row.get("e"))
        if start is None or end is None:
            raise ValueError(f"word {idx + 1} needs start/end or s/e timestamps")
        start, end = float(start), float(end)
        if (not math.isfinite(start) or not math.isfinite(end) or not 0 <= start <= end
                or (normalized and start < normalized[-1]["start"])):
            raise ValueError(f"word {idx + 1} has invalid or unordered timestamps")
        normalized.append({**row, "word": str(word), "start": start, "end": end})
    return normalized


def fail(msg: str) -> None:
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def default_tmp_dir() -> str:
    return "/tmp/remotion-tmp" if platform.system() != "Windows" else "F:/remotion-tmp"


# ---------------------------------------------------------------------------
# 1. init-episode
# ---------------------------------------------------------------------------
BLUEPRINT_COLUMNS = (
    "Shot ID", "Frame Range [a..b]", "Word/Beat Anchor", "Action",
    "Shot Scale & 9:16 Placement", "Camera Lens & Motion Keys", "DOF Focus & Blur",
    "Foreground Parallax & Sightlines", "Lighting Transition & Grade",
)
SHOT_TYPES = {"full_body", "medium", "closeup", "insert"}


def _blueprint_report(plan: Path, words_path: Path | None = None) -> dict[str, Any]:
    if not plan.is_file():
        return {"status": "FAIL", "issues": [f"Missing directing plan: {plan}"], "shots": []}
    md = plan.read_text(encoding="utf-8-sig")
    duration = re.search(r"^Total frames:\s*`?([1-9][0-9]*)`?\s*$", md, re.M)
    section = re.search(r"^## Shot-by-Shot Cinematography & Action Blueprint\s*\n(.*?)(?=^## |\Z)", md, re.M | re.S)
    total = int(duration[1]) if duration else 0
    rows = [
        [cell.strip().strip("`") for cell in line.strip().strip("|").split("|")]
        for line in (section[1].splitlines() if section else [])
        if line.strip().startswith("|")
    ]
    issues: list[str] = []
    shots: list[dict[str, Any]] = []
    if not total:
        issues.append("Set Total frames to the exact positive 30 fps timeline length.")
    if len(rows) < 3 or tuple(rows[0]) != BLUEPRINT_COLUMNS:
        issues.append("Fill the Shot-by-Shot Cinematography & Action Blueprint table using its original columns.")
        return {"status": "FAIL", "issues": issues, "shots": shots, "total_frames": total}

    aligned = []
    if words_path:
        try:
            aligned = _normalized_aligned_words(json.loads(words_path.read_text(encoding="utf-8-sig")))
        except (OSError, ValueError, KeyError, TypeError) as exc:
            issues.append(f"Unable to read aligned word frames from {words_path}: {exc}")

    expected_start = 0
    ids: set[str] = set()
    number = r"-?(?:\d+(?:\.\d+)?|\.\d+)"
    for row_no, row in enumerate(rows[2:], 1):
        if len(row) != len(BLUEPRINT_COLUMNS) or any(
            not cell or cell in {"-", "—", "..."} or "[" in cell and "]" in cell and cell.startswith("[")
            or re.search(r"\b(?:TODO|TBD)\b", cell, re.I) for cell in row
        ):
            issues.append(f"Row {row_no}: replace every placeholder and fill all nine columns.")
            continue
        sid, frames, anchors, _action, scale, motion, dof, clearance, lighting = row
        if not re.fullmatch(r"[A-Za-z0-9_-]+", sid) or sid in ids:
            issues.append(f"Row {row_no}: shot IDs must be unique and use letters, digits, hyphens or underscores.")
        ids.add(sid)
        match = re.fullmatch(r"(\d+)\s*\.\.\s*(\d+)", frames)
        if not match:
            issues.append(f"{sid}: use a..b for an inclusive start and exclusive end.")
            continue
        a, b = map(int, match.groups())
        if a != expected_start or a >= b or b > total:
            issues.append(f"{sid}: expected a contiguous range starting at {expected_start} within 0..{total}.")
        expected_start = b

        cues = []
        for cue in anchors.split("<br>"):
            cue_match = re.fullmatch(r"(word|beat)\s+(.+?)\s+@\s*(\d+)\s*->\s*(\d+)", cue.strip(), re.I)
            if not cue_match:
                issues.append(f"{sid}: use word NAME @ audioFrame -> actionFrame or beat NAME @ beatFrame -> actionFrame.")
                continue
            kind, label, anchor_raw, action_raw = cue_match.groups()
            anchor, action = int(anchor_raw), int(action_raw)
            if not (0 <= anchor < total and a <= action < b and 0 <= anchor - action <= 3):
                issues.append(f"{sid}: {label} must land in its shot 0–3 frames before its timeline anchor.")
            if kind.lower() == "word" and not any(round(a * 30) == anchor for a, _ in _phrase_times(aligned, label)):
                issues.append(f"{sid}: word {label!r} at frame {anchor} needs a matching aligned words.json entry.")
            cues.append({"kind": kind.lower(), "label": label, "anchor_frame": anchor, "action_frame": action})

        shot_type = scale.split(";", 1)[0].strip()
        eye = re.search(rf"(?:^|;\s*)eyes=({number}),\s*({number})(?:;|$)", scale)
        n_a = re.search(r"(?:^|;\s*)eyes=n/a(?:;|$)", scale)
        protected = shot_type in {"medium", "closeup"}
        if shot_type not in SHOT_TYPES or (not eye and not n_a) or not re.search(r";\s*subtitle=(?:clear|n/a)(?:;|$)", scale):
            issues.append(f"{sid}: specify shot scale, eyes=x,y NDC or eyes=n/a, and subtitle=clear or n/a.")
        if eye and (abs(float(eye[1])) >= 1 or abs(float(eye[2])) >= 1 or (protected and float(eye[2]) < -0.35)):
            issues.append(f"{sid}: eye placement falls outside the frame or into the subtitle band.")
        if protected and (not eye or not re.search(r";\s*subtitle=clear(?:;|$)", scale)):
            issues.append(f"{sid}: closeups and mediums require eye coordinates and subtitle=clear.")

        keys = re.search(r"(?:^|;\s*)keys=(\d+(?:\s*,\s*\d+){1,3})(?:;|$)", motion)
        lenses = re.search(rf"(?:^|;\s*)fov=({number}(?:\s*,\s*{number}){{0,3}})(?:;|$)", motion)
        rolls = re.search(rf";\s*roll=({number})(?:\.\.({number}))?deg(?:;|$)", motion)
        key_frames = [int(k) for k in keys[1].split(",")] if keys else []
        fovs = [float(v) for v in lenses[1].split(",")] if lenses else []
        if (not key_frames or key_frames[0] != a or key_frames != sorted(set(key_frames)) or key_frames[-1] >= b
            or len(fovs) not in {1, len(key_frames)} or not all(0 < v < 180 for v in fovs)
            or not re.search(r";\s*move=[^;]+", motion) or not re.search(rf";\s*peak=\d+(?:\.\d+)?px/f(?:;|$)", motion)
            or not rolls):
            issues.append(f"{sid}: supply 2–4 ordered key frames, FOV(s), moves, peak px/f, and roll in degrees.")
        dof_match = re.fullmatch(r"cInf=(\d+(?:\.\d+)?);\s*focus=(?:focusOnPoint\s+.+|rackFocusPull\s+.+->.+|off)", dof)
        if not dof_match:
            issues.append(f"{sid}: give cInf and a focusOnPoint target, rackFocusPull A -> B, or off.")
        elif dof.endswith("focus=off") and float(dof_match[1]) != 0:
            issues.append(f"{sid}: focus=off requires cInf=0.")
        if not re.fullmatch(r"foreground=.+;\s*sightlines=clear\s+.+", clearance):
            issues.append(f"{sid}: record exact foreground placement or none and identify cleared eye/contact rays.")
        transition = re.fullmatch(r"light=([^;]+);\s*XFADE=(\d+);\s*grade=([^;]+);\s*cues=.+", lighting)
        if not transition:
            issues.append(f"{sid}: record light name, XFADE frames, grade, and Sakuga/optics cues or none.")
        elif (a == 0 and int(transition[2]) != 0) or int(transition[2]) > 2 * min(a, b - a):
            issues.append(f"{sid}: XFADE extends past the available shot/timeline range.")
        elif shots and int(transition[2]) / 2 + (shots[-1]["xfade"] or 0) / 2 > a - shots[-1]["a"]:
            issues.append(f"{sid}: XFADE overlaps the previous transition.")
        shots.append({
            "id": sid, "a": a, "b": b, "shot_type": shot_type, "anchors": cues,
            "key_frames": key_frames, "fov_keys_deg": fovs,
            "eye_ndc": [float(eye[1]), float(eye[2])] if eye else None,
            "roll_deg": sorted([float(rolls[1]), float(rolls[2] or rolls[1])]) if rolls else None,
            "cInf": float(dof_match[1]) if dof_match else None,
            "light": transition[1].strip() if transition else None,
            "xfade": int(transition[2]) if transition else None,
        })
    if expected_start != total:
        issues.append(f"Blueprint ends at {expected_start}; total frames is {total}.")
    return {"status": "FAIL" if issues else "PASS", "issues": issues, "shots": shots, "total_frames": total}


def cmd_check_blueprint(args: argparse.Namespace) -> None:
    plan = Path(args.plan).resolve()
    words = Path(args.words_json).resolve() if args.words_json else plan.parent / "voice" / "words.json"
    report = _blueprint_report(plan, words if args.words_json or words.is_file() else None)
    write_json(Path(args.output), report)
    if report["issues"]:
        fail("Directing blueprint needs corrections:\n" + "\n".join(report["issues"]))
    print(f"Directing blueprint PASS ({len(report['shots'])} shots, {report['total_frames']} frames).")


MANAGED_BRIDGE_ENGINE_FILES = (
    ("engine/ink.ts", "ink.ts"),
    ("engine/lensblur.ts", "lensblur.ts"),
    ("engine/whipblur.ts", "whipblur.ts"),
    ("engine/grade.ts", "grade.ts"),
    ("engine/filmoptics.ts", "filmoptics.ts"),
    ("engine/kuwahara.ts", "kuwahara.ts"),
    ("engine/ao.ts", "ao.ts"),
    ("engine/shade.ts", "shade.ts"),
    ("engine/cardshade.ts", "cardshade.ts"),
)
MANAGED_EPISODE_SRC_ENGINE_FILES = (
    ("puppets2d/anime_mat_core.ts", "anime_mat_core.ts"),
    ("puppets2d/puppet2d_core.ts", "puppet2d_core.ts"),
    ("puppets2d/voidmetric_rig_core.ts", "voidmetric_rig_core.ts"),
    ("puppets2d/puppet2d_mc.ts", "puppet2d_mc.ts"),
    ("rigs3d/gltf_source.ts", "gltf_source.ts"),
    ("rigs3d/props3d_core.ts", "props3d_core.ts"),
    ("rigs3d/asset3d_core.ts", "asset3d.ts"),
    ("vfx/vfx3d_core.ts", "vfx3d.ts"),
    ("vfx/destruct3d_core.ts", "destruct3d.ts"),
    ("vfx/particles3d_core.ts", "particles3d.ts"),
    ("composition/world_fx_core.ts", "world_fx.ts"),
    ("composition/paint3d_core.ts", "paint3d_core.ts"),
    ("composition/world_kit_core.ts", "world_kit_core.ts"),
    ("composition/Subtitles.tsx", "Subtitles.tsx"),
    ("composition/caption_layout.ts", "caption_layout.ts"),
    ("composition/sakuga_fx.tsx", "sakuga_fx.tsx"),
    ("composition/cam3d_core.ts", "cam3d_core.ts"),
    ("composition/env3d_core.ts", "env3d_core.ts"),
    ("composition/lights.ts", "lights.ts"),
    ("composition/scene_framing.ts", "scene_framing.ts"),
    ("composition/LookCheck3D.tsx", "LookCheck3D.tsx"),
)
MANAGED_EPISODE_AUDIO_ENGINE_FILES = (
    ("audio/dsp_core.mjs", "dsp_core.mjs"),
    ("audio/phys_sfx.mjs", "phys_sfx.mjs"),
    ("audio/phys_inst.mjs", "phys_inst.mjs"),
    ("audio/audio_studio.mjs", "audio_studio.mjs"),
    ("audio/mix_template.py", "mix_episode.py"),
    ("audio/dsp.py", "dsp.py"),
)
PROTECTED_AUTHORED_FILES = (
    "story.ts", "cast.ts", "cast_specs.ts", "world.ts", "puppet2d_guest.ts", "subtitles_data.ts",
    "directing_data.ts", "EpisodeShort.tsx", "CastSheet3D.tsx",
    "SCRIPT.md", "LORE_FACT_SHEET.md", "PLAN.md", "audio_cues.json",
)


def _git_commit_short() -> str:
    proc = subprocess.run(["git", "-C", str(PACK_ROOT), "rev-parse", "--short", "HEAD"], capture_output=True, text=True)
    return proc.stdout.strip() if proc.returncode == 0 and proc.stdout.strip() else "unknown"


def _sync_managed_engine_files(remotion_root: Path, slug: str | None = None, dry_run: bool = False) -> dict[str, Any]:
    pairs: list[tuple[Path, Path]] = [
        (TEMPLATES_DIR / "starter-remotion" / "src" / "voidmetric_deps.d.ts", remotion_root / "src" / "voidmetric_deps.d.ts"),
    ]
    bridge_dir = remotion_root / "src" / "videos" / "bridge"
    for src_rel, dst_name in MANAGED_BRIDGE_ENGINE_FILES:
        pairs.append((TEMPLATES_DIR / src_rel, bridge_dir / dst_name))

    slugs: list[str] = []
    if slug:
        slugs = [slug]
    elif (remotion_root / "src" / "videos").is_dir():
        slugs = sorted(p.name for p in (remotion_root / "src" / "videos").iterdir() if p.is_dir() and p.name != "bridge")

    for ep in slugs:
        ep_src = remotion_root / "src" / "videos" / ep
        ep_aud = remotion_root / "projects" / ep / "audio"
        in_production = (ep_src / "story.ts").is_file()
        if ep_src.is_dir():
            for src_rel, dst_name in MANAGED_EPISODE_SRC_ENGINE_FILES:
                if not in_production and dst_name in {"LookCheck3D.tsx", "scene_framing.ts"}:
                    continue
                pairs.append((TEMPLATES_DIR / src_rel, ep_src / dst_name))
        if ep_aud.is_dir():
            for src_rel, dst_name in MANAGED_EPISODE_AUDIO_ENGINE_FILES:
                pairs.append((TEMPLATES_DIR / src_rel, ep_aud / dst_name))

    updated: list[str] = []
    unchanged: list[str] = []
    diffs: list[dict[str, str]] = []
    for src, dst in pairs:
        if not src.is_file():
            fail(f"Missing pack template for engine upgrade: {src}")
        src_hash = release.content_hash(src)
        dst_hash = release.content_hash(dst) if dst.is_file() else None
        if dst_hash == src_hash:
            unchanged.append(str(dst))
            continue
        diffs.append({"file": str(dst), "action": "create" if dst_hash is None else "update", "src_sha256": src_hash, "dst_sha256": dst_hash or ""})
        if not dry_run:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            updated.append(str(dst))
    return {
        "status": "ok",
        "dry_run": dry_run,
        "git_commit": _git_commit_short(),
        "remotion_root": str(remotion_root),
        "slugs": slugs,
        "protected_authored_files": list(PROTECTED_AUTHORED_FILES),
        "diffs": diffs,
        "updated": updated,
        "unchanged_count": len(unchanged),
    }


def cmd_upgrade_engine(args: argparse.Namespace) -> None:
    slug = re.sub(r"[^a-z0-9_-]+", "-", args.slug.strip().lower()).strip("-") if args.slug else None
    report = _sync_managed_engine_files(Path(args.remotion_root).resolve(), slug=slug, dry_run=bool(args.dry_run))
    if args.output:
        write_json(Path(args.output).resolve(), report)
    mode = "DRY-RUN" if args.dry_run else "APPLIED"
    print(f"Engine upgrade [{mode}] commit={report['git_commit']}: {len(report['diffs'])} pending change(s), {len(report['updated'])} written.")


def cmd_init_episode(args: argparse.Namespace) -> None:
    slug = re.sub(r"[^a-z0-9_-]+", "-", args.slug.strip().lower()).strip("-")
    if not slug:
        fail("Slug must contain alphanumeric characters.")

    remotion_root = Path(args.remotion_root).resolve()
    if getattr(args, "upgrade_engine", False) and getattr(args, "dry_run", False):
        upgrade_report = _sync_managed_engine_files(remotion_root=remotion_root, slug=slug, dry_run=True)
        write_json(Path(args.output).resolve(), upgrade_report)
        print(f"Engine upgrade [DRY-RUN] commit={upgrade_report['git_commit']}: {len(upgrade_report['diffs'])} pending change(s).")
        return
    proj_dir = remotion_root / "projects" / slug
    src_dir = remotion_root / "src" / "videos" / slug
    production = args.start_production
    if args.start_production:
        words = Path(args.words_json).resolve() if args.words_json else proj_dir / "voice" / "words.json"
        report = _blueprint_report(proj_dir / "PLAN.md", words if args.words_json or words.is_file() else None)
        if report["issues"]:
            write_json(Path(args.output), report)
            fail("Production files were not written. Fix PLAN.md:\n" + "\n".join(report["issues"]))
    profile = args.profile
    # MSAA MUST be >= 2 when LensBlur is active (MSAA=0 causes WebGL2 shared-depth feedback loop black screen in postprocessing v6!)
    msaa = "2" if profile == "cloud-1080p" else "4"

    created_dirs: list[str] = []
    for sub in ["voice", "audio", "refs", "stills_3d", "out"]:
        d = proj_dir / sub
        d.mkdir(parents=True, exist_ok=True)
        created_dirs.append(str(d))
    src_dir.mkdir(parents=True, exist_ok=True)
    created_dirs.append(str(src_dir))

    copied_files: list[str] = []

    def copy_if_missing(src: Path, dst: Path) -> None:
        if not src.exists():
            fail(f"Missing pack template: {src}")
        if not dst.exists() or args.force:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            copied_files.append(str(dst))

    # Optional: bootstrap full Remotion + Three.js project on fresh cloud sandboxes (e.g. Gemini Tasks)
    starter = TEMPLATES_DIR / "starter-remotion"
    bootstrap = args.bootstrap_remotion or not (remotion_root / "package.json").exists()
    if bootstrap:
        for rel in ["package.json", "package-lock.json", "remotion.config.ts", "tsconfig.json", "src/index.ts", "src/voidmetric_deps.d.ts"]:
            copy_if_missing(starter / rel, remotion_root / rel)
    else:
        copy_if_missing(
            TEMPLATES_DIR / "starter-remotion" / "src" / "voidmetric_deps.d.ts",
            remotion_root / "src" / "voidmetric_deps.d.ts",
        )

    root_dst = remotion_root / "src" / "Root.tsx"
    root_full = (starter / "src" / "Root.tsx").read_text(encoding="utf-8").replace("{{EPISODE_SLUG}}", slug)
    root_cast = re.sub(r"(?ms)^// BEGIN PRODUCTION\n.*?^// END PRODUCTION\n"
                      r"|^      \{/\* BEGIN PRODUCTION \*/\}\n.*?^      \{/\* END PRODUCTION \*/\}\n", "", root_full)
    root_current = root_dst.read_text(encoding="utf-8") if root_dst.is_file() else None
    target_root = root_full if production else root_cast
    is_starter_root = bool(root_current and "EpisodeCastSheet3D" in root_current and 'from "./videos/' in root_current)
    needs_slug_switch = is_starter_root and f'from "./videos/{slug}/' not in root_current
    should_write_root = (
        root_current is None
        or needs_slug_switch
        or (production and (root_current == root_cast or (bootstrap and args.force)))
        or bool(args.force)
    )
    if should_write_root and root_current != target_root:
        root_dst.parent.mkdir(parents=True, exist_ok=True)
        root_dst.write_text(target_root, encoding="utf-8")
        copied_files.append(str(root_dst))

    # Always ensure bundled OFL Montserrat-Black font + public/assets drop folder exist!
    copy_if_missing(
        TEMPLATES_DIR / "starter-remotion" / "public" / "fonts" / "Montserrat-Black.ttf",
        remotion_root / "public" / "fonts" / "Montserrat-Black.ttf",
    )
    (remotion_root / "public" / "assets").mkdir(parents=True, exist_ok=True)
    (remotion_root / "public" / "assets" / "characters").mkdir(parents=True, exist_ok=True)

    # Voidmetric v8.0 Pure Code-Drawn Versatile Multi-Angle Character Rig (`voidmetric_rig_core.ts`) + legacy SVG compatibility
    for puppet_file, dst_name in [
        ("anime_mat_core.ts", "anime_mat_core.ts"),
        ("voidmetric_rig_core.ts", "voidmetric_rig_core.ts"),
        ("puppet2d_core.ts", "puppet2d_core.ts"),
        ("puppet2d_mc.ts", "puppet2d_mc.ts"),
        ("puppet2d_guest_template.ts", "puppet2d_guest.ts"),
    ]:
        copy_if_missing(TEMPLATES_DIR / "puppets2d" / puppet_file, src_dir / dst_name)

    # 3D Prop Sockets, Weapons & Cel-Shaded 3D Prop GLB Loaders (ZERO 3D humanoid characters)
    for prop_file, dst_name in [
        ("gltf_source.ts", "gltf_source.ts"),
        ("props3d_core.ts", "props3d_core.ts"),
        ("asset3d_core.ts", "asset3d.ts"),
    ]:
        copy_if_missing(TEMPLATES_DIR / "rigs3d" / prop_file, src_dir / dst_name)

    # Custom 3D GLSL VFX + Destruction/Voronoi/Rapier/CSG + Deterministic Quarks + Sakuga FX + Ghibli/Shinkai World Primitives
    copy_if_missing(TEMPLATES_DIR / "vfx" / "vfx3d_core.ts", src_dir / "vfx3d.ts")
    copy_if_missing(TEMPLATES_DIR / "vfx" / "destruct3d_core.ts", src_dir / "destruct3d.ts")
    copy_if_missing(TEMPLATES_DIR / "vfx" / "particles3d_core.ts", src_dir / "particles3d.ts")
    copy_if_missing(TEMPLATES_DIR / "composition" / "world_fx_core.ts", src_dir / "world_fx.ts")
    for comp_file in [
        "Subtitles.tsx",
        "caption_layout.ts",
        "sakuga_fx.tsx",
        "cam3d_core.ts",
        "env3d_core.ts",
        "paint3d_core.ts",
        "world_kit_core.ts",
        "lights.ts",
        "cast_specs.ts",
        "subtitles_data.ts",
        *(["LookCheck3D.tsx", "story.ts", "cast.ts", "world.ts", "scene_framing.ts"] if production else []),
    ]:
        copy_if_missing(TEMPLATES_DIR / "composition" / comp_file, src_dir / comp_file)

    if production:
        directing_dst = src_dir / "directing_data.ts"
        directing_text = (
            "// Generated from the validated PLAN.md. Re-run init-episode --start-production after revising the plan.\n"
            f"export const DIRECTED_SHOTS = {json.dumps(report['shots'], indent=2, ensure_ascii=False)} as const;\n"
        )
        if not directing_dst.is_file() or directing_dst.read_text(encoding="utf-8") != directing_text:
            directing_dst.write_text(directing_text, encoding="utf-8")
            copied_files.append(str(directing_dst))
    # Instantiate EpisodeShort.tsx & Stage 4 CastSheet3D.tsx with profile MSAA (2 on cloud CPU swangle, 4 on GPU PC)
    for tpl_name, out_name in [("ShortTemplate.tsx", "EpisodeShort.tsx"), ("CastSheet3D.tsx", "CastSheet3D.tsx")]:
        if not production and out_name == "EpisodeShort.tsx":
            continue
        dst = src_dir / out_name
        if not dst.exists() or args.force:
            txt = (TEMPLATES_DIR / "composition" / tpl_name).read_text(encoding="utf-8")
            dst.write_text(txt.replace("{{MSAA_SAMPLES}}", msaa), encoding="utf-8")
            copied_files.append(str(dst))

    # Voidmetric v4.1 Zero-Dependency Node.js Physical Audio Studio + legacy Python fallback + starter audio_cues.json
    for aud_src, aud_dst in [
        ("dsp_core.mjs", "dsp_core.mjs"),
        ("phys_sfx.mjs", "phys_sfx.mjs"),
        ("phys_inst.mjs", "phys_inst.mjs"),
        ("audio_studio.mjs", "audio_studio.mjs"),
        ("mix_template.py", "mix_episode.py"),
        ("dsp.py", "dsp.py"),
        ("audio_cues_template.json", "audio_cues.json"),
    ]:
        copy_if_missing(TEMPLATES_DIR / "audio" / aud_src, proj_dir / "audio" / aud_dst)

    # Ensure shared bridge post-processing + 35mm FilmOptics + Kuwahara + Chromatic AO + cardshade + WhipBlur exists
    bridge_dir = remotion_root / "src" / "videos" / "bridge"
    bridge_dir.mkdir(parents=True, exist_ok=True)
    for eng_file in ["ink.ts", "lensblur.ts", "whipblur.ts", "grade.ts", "filmoptics.ts", "kuwahara.ts", "ao.ts", "shade.ts", "cardshade.ts"]:
        copy_if_missing(TEMPLATES_DIR / "engine" / eng_file, bridge_dir / eng_file)

    # Instantiate doc templates with episode title & slug
    for tpl_name, dst_path in [
        ("LORE_FACT_SHEET_template.md", proj_dir / "LORE_FACT_SHEET.md"),
        ("SCRIPT_template.md", proj_dir / "SCRIPT.md"),
        ("PLAN_template.md", proj_dir / "PLAN.md"),
        ("REFERENCE_REQUEST_template.md", proj_dir / "ref_pack" / "REFERENCE_REQUEST.md"),
    ]:
        src = TEMPLATES_DIR / "docs" / tpl_name
        dst_path.parent.mkdir(parents=True, exist_ok=True)
        if not dst_path.exists() or (args.force and not (args.start_production and dst_path.name == "PLAN.md")):
            txt = src.read_text(encoding="utf-8")
            txt = txt.replace("{{EPISODE_TITLE}}", args.title).replace("{{EPISODE_SLUG}}", slug)
            dst_path.write_text(txt, encoding="utf-8")
            copied_files.append(str(dst_path))

    for rp_sub in ("cast", "props", "optics", "look", "approved_media"):
        rp_dir = proj_dir / "ref_pack" / rp_sub
        if not rp_dir.exists():
            rp_dir.mkdir(parents=True, exist_ok=True)
            created_dirs.append(str(rp_dir))

    out_path = Path(args.output).resolve()
    upgrade_report = None
    if getattr(args, "upgrade_engine", False):
        upgrade_report = _sync_managed_engine_files(
            remotion_root=remotion_root,
            slug=slug,
            dry_run=bool(getattr(args, "dry_run", False)),
        )
        copied_files.extend(upgrade_report.get("updated", []))
    payload = {
        "status": "ok",
        "slug": slug,
        "title": args.title,
        "profile": profile,
        "stage": "production" if production else "preproduction",
        "msaa_samples": int(msaa),
        "remotion_bootstrapped": bool(args.bootstrap_remotion or (remotion_root / "package.json").exists()),
        "project_dir": str(proj_dir),
        "src_dir": str(src_dir),
        "created_dirs": created_dirs,
        "files_written": copied_files,
        "engine_upgrade": upgrade_report,
        "next_steps": [
            "1. If on a fresh cloud sandbox, run `npm install` in remotion_root and `pip install numpy scipy pillow`.",
            "2. Complete Full-Canon Fact-Check & fill LORE_FACT_SHEET.md (all manga/novel spoilers are ALLOWED by default — never ask user about spoilers).",
            "3. Draft SCRIPT.md (150-175 words, 52-62 s), fill ref_pack/REFERENCE_REQUEST.md + ref_pack/manifest.json + landmarks.json, ask the user for needed 2D character (front/3-4/profile/back), power/VFX, prop & 3+ environment refs (unless skipped), and pass check-script --strict + check-ref-pack.",
            "4. Author every named character, villain, or monster `CharacterSpec` in `cast_specs.ts` (`voidmetric_rig_core.ts`, locked flat-cel thick-ink artstyle — ZERO image generators), attach any 3D signature props (`props3d_core.ts`), and get `CastSheet3D` turnaround & expression approval.",
            "5. Lock PLAN.md after voice alignment and run check-blueprint, then rerun init-episode with --start-production.",
            "6. Author the locked shots and run check-framing --story-ts --plan, check-camera, and EpisodeLookCheck3D.",
            "7. Render via `render-cloud` (cloud-1080p) or native EpisodeShort2K (local-2k), then run `qa-audit`.",
        ],
    }
    write_json(out_path, payload)
    print(f"Success! Episode '{slug}' ({profile}, MSAA={msaa}) scaffolded. Manifest written to: {out_path}")


# ---------------------------------------------------------------------------
# 2. check-framing (Exact 9:16 Vertical Perspective Frustum Validator)
# ---------------------------------------------------------------------------
def _vec_sub(a: list[float], b: list[float]) -> list[float]:
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]


def _vec_dot(a: list[float], b: list[float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _vec_cross(a: list[float], b: list[float]) -> list[float]:
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]


def _vec_norm(a: list[float]) -> list[float]:
    mag = math.sqrt(_vec_dot(a, a))
    if mag < 1e-9:
        return [0.0, 0.0, -1.0]
    return [a[0] / mag, a[1] / mag, a[2] / mag]


def cmd_check_framing(args: argparse.Namespace) -> None:
    if args.story_ts:
        _check_story_framing(args)
        return
    cfg_path = Path(args.shots_config).resolve()
    if not cfg_path.exists():
        fail(f"Shots framing config not found: {cfg_path}")

    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    shots = cfg if isinstance(cfg, list) else cfg.get("shots", [])
    if not shots:
        fail("No shots found in shots_config JSON.")

    aspect = float(args.aspect)
    min_margin = float(args.min_margin)
    results: list[dict[str, Any]] = []
    any_fail = False

    for shot in shots:
        sid = shot.get("id", "unknown")
        shot_type = str(shot.get("shot_type", "full_body")).strip().lower()
        shot_bottom_crop = bool(shot.get("allow_bottom_crop", False)) or shot_type in (
            "medium",
            "closeup",
            "close_up",
            "insert",
        )
        pos = [float(v) for v in shot["pos"]]
        look = [float(v) for v in shot["look"]]
        fov_deg = float(shot.get("fov", 41.0))
        tan_half_y = math.tan(math.radians(fov_deg * 0.5))
        tan_half_x = tan_half_y * aspect

        fwd = _vec_norm(_vec_sub(look, pos))
        world_up = [0.0, 1.0, 0.0]
        right = _vec_norm(_vec_cross(fwd, world_up))
        up = _vec_norm(_vec_cross(right, fwd))

        shot_issues: list[dict[str, Any]] = []
        subject_reports: list[dict[str, Any]] = []

        for subj in shot.get("subjects", []):
            name = subj.get("name", "actor")
            center = [float(subj["x"]), float(subj["y"]), float(subj["z"])]
            hw = float(subj.get("half_w", 0.45))
            hh = float(subj.get("half_h", 0.90))
            allow_bottom_crop = bool(subj.get("allow_bottom_crop", shot_bottom_crop))

            rel = _vec_sub(center, pos)
            depth = _vec_dot(rel, fwd)
            if depth <= 0.15:
                any_fail = True
                shot_issues.append({"subject": name, "severity": "ERROR", "reason": f"Subject behind/too close (depth={depth:.2f}m)"})
                continue

            cx = _vec_dot(rel, right)
            cy = _vec_dot(rel, up)
            vis_half_w = depth * tan_half_x
            vis_half_h = depth * tan_half_y

            margin_left = (cx - hw) - (-vis_half_w)
            margin_right = vis_half_w - (cx + hw)
            margin_bottom = (cy - hh) - (-vis_half_h)
            margin_top = vis_half_h - (cy + hh)

            checked_edges: list[tuple[str, float]] = [
                ("LEFT", margin_left),
                ("RIGHT", margin_right),
                ("TOP", margin_top),
            ]
            if not allow_bottom_crop:
                checked_edges.append(("BOTTOM", margin_bottom))

            eff_min_margin = (
                min(min_margin, vis_half_w * 0.16)
                if shot_type in ("closeup", "close_up", "insert")
                else min_margin
            )
            min_edge = min(m for _, m in checked_edges)
            status = "PASS"
            if min_edge < 0.0:
                status = "CLIP_ERROR"
                any_fail = True
                clipped_edges = [edge for edge, m in checked_edges if m < 0.0]
                req_depth_w = (abs(cx) + hw + eff_min_margin) / max(tan_half_x, 1e-6)
                req_depth_h = (
                    max(0.0, (cy + hh + eff_min_margin)) / max(tan_half_y, 1e-6)
                    if allow_bottom_crop
                    else (abs(cy) + hh + eff_min_margin) / max(tan_half_y, 1e-6)
                )
                shot_issues.append(
                    {
                        "subject": name,
                        "severity": "CLIP_ERROR",
                        "clipped_edges": clipped_edges,
                        "recommended_min_depth_m": round(max(req_depth_w, req_depth_h), 2),
                    }
                )
            elif min_edge < eff_min_margin:
                status = "TIGHT_WARNING"
                shot_issues.append({"subject": name, "severity": "TIGHT_WARNING", "min_margin_m": round(min_edge, 3)})

            subject_reports.append(
                {
                    "name": name,
                    "status": status,
                    "bottom_crop_allowed": allow_bottom_crop,
                    "depth_m": round(depth, 3),
                    "visible_half_w_m": round(vis_half_w, 3),
                    "visible_half_h_m": round(vis_half_h, 3),
                    "margins_m": {
                        "left": round(margin_left, 3),
                        "right": round(margin_right, 3),
                        "bottom": round(margin_bottom, 3),
                        "top": round(margin_top, 3),
                    },
                }
            )

        results.append(
            {
                "shot_id": sid,
                "shot_type": shot_type,
                "bottom_crop_allowed": shot_bottom_crop,
                "fov_deg": fov_deg,
                "status": "FAIL" if any(i["severity"] in ("CLIP_ERROR", "ERROR") for i in shot_issues) else ("WARN" if shot_issues else "PASS"),
                "subjects": subject_reports,
                "issues": shot_issues,
            }
        )

    out_path = Path(args.output).resolve()
    summary = {
        "aspect": aspect,
        "min_margin_m": min_margin,
        "overall_status": "FAIL" if any_fail else "PASS",
        "total_shots": len(results),
        "failed_shots": [r["shot_id"] for r in results if r["status"] == "FAIL"],
        "shots": results,
    }
    write_json(out_path, summary)
    print(f"Framing check {summary['overall_status']} ({len(summary['failed_shots'])} failed shots). Report written to: {out_path}")
    if any_fail and not args.warn_only:
        sys.exit(1)


def _xyz(value: Any) -> list[float]:
    if not isinstance(value, list) or len(value) != 3 or any(
        not isinstance(x, (int, float)) or not math.isfinite(x) for x in value
    ):
        raise ValueError("expected three finite coordinates")
    return value


def _bounds(record: dict[str, Any]) -> tuple[list[float], list[float]]:
    if "min" in record or "max" in record:
        lo, hi = _xyz(record.get("min")), _xyz(record.get("max"))
        if any(a > b for a, b in zip(lo, hi)):
            raise ValueError("AABB min exceeds max")
        return lo, hi
    center, size = _xyz(record.get("center")), _xyz(record.get("size"))
    if any(v < 0 for v in size):
        raise ValueError("AABB size must be non-negative")
    return [c - s / 2 for c, s in zip(center, size)], [c + s / 2 for c, s in zip(center, size)]


def _target_points(value: Any) -> list[list[float]]:
    if value is None or value == []:
        return []
    return [_xyz(p) for p in value] if isinstance(value, list) and isinstance(value[0], list) else [_xyz(value)]


def _segment_hits_box(origin: list[float], end: list[float], lo: list[float], hi: list[float]) -> bool:
    # Keep blockers strictly before the intended endpoint, including blockers enclosing the camera.
    enter, leave = 0.0, 1 - 1e-7
    for start, target, lower, upper in zip(origin, end, lo, hi):
        delta = target - start
        if abs(delta) < 1e-12:
            if not lower <= start <= upper:
                return False
            continue
        first, last = sorted(((lower - start) / delta, (upper - start) / delta))
        enter, leave = max(enter, first), min(leave, last)
        if enter > leave:
            return False
    return True


def _framing_camera(sample: dict[str, Any], aspect: float):
    fov, roll = float(sample["fov"]), float(sample["roll"])
    if not (0 < fov < 180 and math.isfinite(roll)):
        raise ValueError("invalid lens or roll")
    if "matrix" in sample:
        matrix = sample["matrix"]
        if len(matrix) != 16:
            raise ValueError("camera matrix must contain 16 elements")
        pos, rx, uy = _xyz(matrix[12:15]), _xyz(matrix[:3]), _xyz(matrix[4:7])
        fwd = [-v for v in _xyz(matrix[8:11])]
    else:
        pos, look = _xyz(sample["pos"]), _xyz(sample["look"])
        if pos == look:
            raise ValueError("coincident camera position and look target")
        fwd = _vec_norm(_vec_sub(look, pos))
        right = _vec_cross(fwd, [0.0, 1.0, 0.0])
        right = [1.0, 0.0, 0.0] if math.hypot(*right) < 1e-10 else _vec_norm(right)
        up = _vec_cross(right, fwd)
        c, s = math.cos(roll), math.sin(roll)
        rx = [r * c + u * s for r, u in zip(right, up)]
        uy = [u * c - r * s for r, u in zip(right, up)]
    ty = math.tan(math.radians(fov / 2))

    def project(point: list[float]) -> tuple[float, float, float, float, float]:
        rel = _vec_sub(point, pos)
        depth = _vec_dot(rel, fwd)
        x, y = _vec_dot(rel, rx), _vec_dot(rel, uy)
        scale_y = max(depth * ty, 1e-12)
        return x / (scale_y * aspect), y / scale_y, depth, x, y

    return pos, ty, project


def _check_story_framing(args: argparse.Namespace) -> None:
    story_path = Path(args.story_ts).resolve()
    if not story_path.is_file():
        fail(f"story.ts not found: {story_path}")
    if not args.remotion_root and len(story_path.parents) < 4:
        fail("Use --remotion-root for a story outside src/videos/<slug>.")
    root = Path(args.remotion_root).resolve() if args.remotion_root else story_path.parents[3]
    if not (math.isfinite(args.aspect) and args.aspect > 0 and math.isfinite(args.min_margin) and args.min_margin >= 0):
        fail("Framing requires a positive finite aspect and a non-negative finite margin.")
    scene_check = args.scene
    try:
        data = _eval_story_cam_samples(story_path, root, framing=True, scene=scene_check, aspect=args.aspect)
    except ValueError as exc:
        write_json(Path(args.output), {"mode": "scene", "overall_status": "INCOMPLETE", "missing_evidence": [str(exc)]})
        fail(str(exc))
    samples_by_id: dict[Any, list[dict[str, Any]]] = {s["id"]: [] for s in data["shots"]}
    for sample in data["samples"]:
        samples_by_id[sample["sid"]].append(sample)

    plan_shots: dict[Any, dict[str, Any]] = {}
    plan_issues: list[str] = []
    missing_evidence = ["Scene review needs the locked blueprint"] if scene_check and not args.plan else []
    caption_rects = {}
    if scene_check:
        try:
            caption_rects = _caption_rects(root, data["caption_layout"], data["caption_chunks"],
                                           args.height, args.aspect, data["total"])
        except (OSError, ImportError, KeyError, TypeError, ValueError) as exc:
            missing_evidence.append(f"Missing or invalid caption geometry: {exc}")
    if args.plan:
        plan = Path(args.plan).resolve()
        words = Path(args.words_json).resolve() if args.words_json else plan.parent / "voice" / "words.json"
        blueprint = _blueprint_report(plan, words if args.words_json or words.is_file() else None)
        plan_issues.extend(blueprint["issues"])
        if not plan_issues:
            if len(blueprint["shots"]) != len(data["shots"]) or blueprint["total_frames"] != data["total"] or data["fps"] != 30:
                plan_issues.append("SHOTS count, TOTAL, or FPS differs from the locked PLAN.md.")
            for planned, actual in zip(blueprint["shots"], data["shots"]):
                if (planned["id"] not in {str(actual["id"]), actual["name"]}
                    or (planned["a"], planned["b"]) != (actual["a"], actual["b"])
                    or actual.get("shot_type", planned["shot_type"]) != planned["shot_type"]):
                    plan_issues.append(f"Shot {actual['name']} differs from PLAN.md in ID, frame range, or scale.")
                if actual.get("xfade") != planned["xfade"]:
                    plan_issues.append(f"Shot {actual['name']} XFADE differs from PLAN.md.")
                keys = actual.get("camera_keys")
                if keys is None and scene_check:
                    missing_evidence.append(f"Shot {actual['id']} does not expose camera key evidence")
                if keys is not None:
                    lenses = planned["fov_keys_deg"]
                    if len(lenses) == 1:
                        lenses = lenses * len(planned["key_frames"])
                    if ([key["f"] for key in keys] != planned["key_frames"]
                        or any(not isinstance(key["fov"], (int, float)) or abs(key["fov"] - lens) > 0.05
                               for key, lens in zip(keys, lenses))):
                        plan_issues.append(f"Shot {actual['name']} camera key timing or FOV differs from PLAN.md.")
                plan_shots[actual["id"]] = planned

    reports = []
    require_targets = bool(scene_check or args.require_targets or args.plan or data["hasTargets"])
    for shot in data["shots"]:
        samples = samples_by_id[shot["id"]]
        shot_type = shot.get("shot_type", plan_shots.get(shot["id"], {}).get("shot_type", "full_body"))
        protect_subtitles = shot_type in {"medium", "closeup", "close_up"}
        allows_crop = shot_type in {"medium", "closeup", "close_up", "insert"}
        issues: dict[tuple[str, str, str], dict[str, Any]] = {}
        extremes: dict[str, dict[str, Any]] = {}
        num_targets, num_rays = 0, 0

        def record(severity: str, subject: str, reason: str, f: int) -> None:
            issue = issues.setdefault((severity, subject, reason), {
                "severity": severity, "subject": subject, "reason": reason, "first_frame": f, "sample_count": 0,
            })
            if issue.get("last_frame") != f:
                issue["last_frame"] = f
                issue["sample_count"] += 1

        def minimum(metric: str, value: float, f: int, subject: str) -> None:
            if metric not in extremes or value < extremes[metric]["value"]:
                extremes[metric] = {"value": value, "frame": f, "subject": subject}

        if not samples:
            record("ERROR", "camera", "Shot never active in layersAt", shot["a"])
        for sample in samples:
            f = sample["f"]
            try:
                pos, ty, project = _framing_camera(sample, args.aspect)
                blockers = [(box["name"], *_bounds(box)) for box in sample["occluders"]]
            except (ValueError, TypeError, KeyError) as exc:
                record("ERROR", "camera/occluders", str(exc), f)
                continue
            if require_targets and not sample["targets"]:
                record("MISSING" if scene_check else "ERROR", "shot", "No target evidence at rendered frame", f)
            near = sample.get("near", shot.get("near", 0.12))
            far = sample.get("far", shot.get("far", 1200))
            locked = plan_shots.get(shot["id"], {}) if scene_check and shot["a"] <= f < shot["b"] else {}
            fov_keys = locked.get("fov_keys_deg") or []
            if fov_keys and not min(fov_keys) - 0.25 <= sample["fov"] <= max(fov_keys) + 0.25:
                record("LENS_ERROR", "camera", "Evaluated lens outside the locked FOV interval", f)
            roll_interval = locked.get("roll_deg")
            if roll_interval and not roll_interval[0] - 0.25 <= math.degrees(sample["roll"]) <= roll_interval[1] + 0.25:
                record("ROLL_ERROR", "camera", "Evaluated roll outside the locked roll interval", f)
            hero_eyes = False
            for target in sample["targets"]:
                num_targets += 1
                name = target.get("name", "target")
                try:
                    lo, hi = _bounds(target)
                    corners = [_xyz(point) for point in target["corners"]] if target.get("corners") else [
                        [x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
                    eyes = _target_points(target.get("eyes"))
                    contacts = _target_points(target.get("contact"))
                except (ValueError, TypeError, KeyError) as exc:
                    record("ERROR", name, str(exc), f)
                    continue

                margins = {"left": math.inf, "right": math.inf, "top": math.inf, "bottom": math.inf}
                for point in corners:
                    _, _, depth, cx, cy = project(point)
                    minimum("near_depth_m", depth, f, name)
                    if depth < near or depth > far:
                        record("CLIP_ERROR", name, "AABB crosses near/far clip plane", f)
                    w, h = depth * ty * args.aspect, depth * ty
                    for edge, margin in (("left", w + cx), ("right", w - cx), ("top", h - cy), ("bottom", h + cy)):
                        margins[edge] = min(margins[edge], margin)
                if target.get("allowBottomCrop", allows_crop):
                    margins.pop("bottom")
                for edge, margin in margins.items():
                    minimum(f"{edge}_margin_m", margin, f, name)
                    if margin < -1e-7:
                        record("CLIP_ERROR", name, f"AABB crosses {edge} edge", f)
                    elif margin < args.min_margin:
                        record("TIGHT_WARNING", name, f"AABB has tight {edge} margin", f)
                for kind, points in (("eyes", eyes), ("contact", contacts)):
                    hero_eyes |= kind == "eyes" and bool(points)
                    for point in points:
                        px, py, depth, _, _ = project(point)
                        if depth < near or depth > far or abs(px) > 1 or abs(py) > 1:
                            record("CLIP_ERROR", name, f"Critical {kind} point outside frustum", f)
                        if protect_subtitles and kind == "eyes":
                            minimum("eyes_y_ndc", py, f, name)
                            if py < -0.35:
                                record("SUBTITLE_ERROR", name, "Eyes below subtitle-safe NDC y=-0.35", f)
                            if any(left <= px <= right and bottom <= py <= top for left, right, bottom, top in caption_rects.get(f, [])):
                                record("SUBTITLE_ERROR", name, "Eyes enter the karaoke caption rectangle", f)
                            desired = locked.get("eye_ndc")
                            if desired and f in locked["key_frames"] and math.hypot(px - desired[0], py - desired[1]) > 0.22:
                                record("PLACEMENT_ERROR", name, "Eye placement diverges from the locked composition at a camera key", f)
                        num_rays += 1
                        for blocker, blocker_lo, blocker_hi in blockers:
                            if _segment_hits_box(pos, point, blocker_lo, blocker_hi):
                                record("OCCLUSION_ERROR", name, f"{blocker} blocks {kind} sightline", f)
            if require_targets and protect_subtitles and not hero_eyes:
                record("MISSING" if scene_check else "ERROR", "shot", "Medium/closeup has no explicit eyes point", f)

        failures = any(i["severity"] not in {"TIGHT_WARNING", "MISSING"} for i in issues.values())
        missing = any(i["severity"] == "MISSING" for i in issues.values())
        reports.append({
            "shot_id": shot["id"], "shot_type": shot_type,
            "sampled_frames": len(samples), "target_checks": num_targets, "sightline_rays": num_rays,
            "extremes": extremes, "issues": list(issues.values()),
            "status": "FAIL" if failures else "INCOMPLETE" if missing else "WARN" if issues else "PASS" if num_targets else "UNCHECKED",
        })

    failed_shots = [r["shot_id"] for r in reports if r["status"] == "FAIL"]
    failed = bool(failed_shots or plan_issues)
    unfinished = missing_evidence or any(r["status"] == "INCOMPLETE" for r in reports)
    report = {
        "mode": "scene" if scene_check else "story-ts", "aspect": args.aspect, "min_margin_m": args.min_margin,
        "overall_status": "FAIL" if failed else "INCOMPLETE" if unfinished else "PASS",
        "missing_evidence": missing_evidence,
        "captioned_frames": len(caption_rects),
        "sampled_frames": len(data["samples"]), "total_shots": len(reports),
        "target_checks": sum(r["target_checks"] for r in reports),
        "has_targets": data["hasTargets"], "has_occluders": data["hasOccluders"],
        "failed_shots": failed_shots, "plan_issues": plan_issues, "shots": reports,
    }
    write_json(Path(args.output), report)
    print(f"Framing check {report['overall_status']} ({len(data['samples'])} camera samples, "
          f"{report['target_checks']} target checks, {len(failed_shots)} failed shots). Report: {args.output}")
    if (failed or unfinished) and not args.warn_only:
        sys.exit(1)


def _caption_rects(root: Path, layout: dict, chunks: list[dict], height: int, aspect: float, total: int) -> dict:
    from PIL import ImageFont

    width, scale = round(height * aspect), height / 1920
    px = lambda size: math.floor(size * scale + 0.5)
    font_size = px(layout["fontSize"])
    font = ImageFont.truetype(str(release.bundle_path(root, "public/" + layout["font"])), font_size)
    line_height = font_size * layout["lineHeight"]
    max_width = min(px(layout["maxWidth"]), width - px(layout["sidePadding"]) * 2)
    padding = max(px(layout["outline"]), 2) + 2
    line_gap, word_gap = px(layout["rowGap"]), px(layout["wordGap"])
    bottom_in_px = math.floor(height * layout["bottom"] + 0.5)
    rects = {}
    prior_end = 0
    for chunk in chunks:
        a, b = chunk["fStart"], chunk["fEnd"]
        if type(a) is not int or type(b) is not int or not prior_end <= a < b <= total:
            raise ValueError("Caption chunks overlap or extend outside the locked timeline")
        prior_end = b
        line_widths = []
        for word in chunk["words"]:
            text = word["text"].upper()
            length = font.getlength(text) + len(text) * font_size * layout["letterSpacing"]
            if line_widths and line_widths[-1] + word_gap + length <= max_width:
                line_widths[-1] += word_gap + length
            else:
                line_widths.append(length)
        rows = []
        for i, line_width in enumerate(reversed(line_widths)):
            half = (line_width + 2 * padding) / width
            y = bottom_in_px + i * (line_height + line_gap)
            rows.append((-half, half, (y - padding) / height * 2 - 1, (y + line_height + padding) / height * 2 - 1))
        for frame in range(a, b):
            rects[frame] = rows
    return rects


# ---------------------------------------------------------------------------
# 3. sync-subtitles (Orphan-Free Karaoke Chunking)
# ---------------------------------------------------------------------------
DANGLING_WORDS = {
    "a", "an", "the", "to", "of", "in", "on", "at", "for", "with", "without",
    "into", "from", "by", "and", "or", "but", "as", "is", "are", "was", "were",
    "my", "your", "his", "her", "its", "our", "their", "this", "that", "these", "those",
}


def _is_dangling_tail(word_text: str) -> bool:
    if word_text.endswith((".", "!", "?", "—", ",")):
        return False
    clean = re.sub(r"[^a-z0-9'-]+", "", word_text.lower())
    return clean in DANGLING_WORDS


def cmd_sync_subtitles(args: argparse.Namespace) -> None:
    words_path = Path(args.words_json).resolve()
    if not words_path.exists():
        fail(f"Words JSON not found: {words_path}")

    raw = json.loads(words_path.read_text(encoding="utf-8"))
    words = _normalized_aligned_words(raw)
    if not words:
        fail("No words array found in words_json.")

    fps = int(args.fps)
    max_words = int(args.max_words)
    if fps <= 0 or max_words <= 0:
        fail("--fps and --max-words must be positive integers.")

    purple_kw = {_word_key("".join(_words_in(w))) for w in (args.accent_purple or "").split(",") if w.strip()}
    gold_kw = {_word_key("".join(_words_in(w))) for w in (args.accent_gold or "").split(",") if w.strip()}

    chunks: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []
    previous = None

    def flush() -> None:
        nonlocal cur
        if not cur:
            return
        chunks.append({"fStart": cur[0]["fStart"], "fEnd": cur[-1]["fEnd"], "words": cur})
        cur = []

    for item in words:
        text = str(item.get("word", item.get("text", ""))).strip()
        if not text:
            continue
        f_start = int(round(float(item["start"]) * fps))
        f_end = max(f_start + 1, int(round(float(item["end"]) * fps)))
        clean = _word_key("".join(_words_in(text)))
        tone = "purple" if clean in purple_kw else ("gold" if clean in gold_kw else "normal")

        if previous and f_start < previous["fEnd"]:
            f_start = max(f_start, previous["fStart"] + 1)
            f_end = max(f_end, f_start + 1)
            previous["fEnd"] = f_start
            if not cur:
                chunks[-1]["fEnd"] = f_start

        if cur and (f_start - cur[-1]["fEnd"]) > int(round(0.35 * fps)):
            flush()
        previous = {"text": text, "fStart": f_start, "fEnd": f_end, "tone": tone}
        cur.append(previous)
        if text.endswith((".", "!", "?", "—", ",")):
            flush()
        elif len(cur) >= max_words:
            # Never strand a dangling preposition/article at the end of a caption chunk!
            if len(cur) > 1 and _is_dangling_tail(cur[-1]["text"]):
                carry = cur.pop()
                flush()
                cur = [carry]
            else:
                flush()
    flush()

    ts_lines = [
        "// Auto-generated clean karaoke subtitle timings (Voidmetric style: steady 60px text, zero box, zero bounce)",
        'export type SubWord = { text: string; fStart: number; fEnd: number; tone?: "normal" | "purple" | "gold" };',
        "export type SubChunk = { fStart: number; fEnd: number; words: SubWord[] };",
        "",
        f"export const SUBTITLE_CHUNKS: SubChunk[] = {json.dumps(chunks, indent=2, ensure_ascii=False)};",
        "",
    ]
    ts_out = Path(args.ts_out).resolve()
    ts_out.parent.mkdir(parents=True, exist_ok=True)
    ts_out.write_text("\n".join(ts_lines), encoding="utf-8")

    report = {
        "status": "ok",
        "fps": fps,
        "word_count": sum(len(c["words"]) for c in chunks),
        "chunk_count": len(chunks),
        "ts_out": str(ts_out),
    }
    out_path = Path(args.output).resolve()
    write_json(out_path, report)
    print(f"Success! Wrote {report['chunk_count']} subtitle chunks to {ts_out} and report to: {out_path}")


# ---------------------------------------------------------------------------
# 4. render-cloud (OOM-Proof Resumable Chunked 1080p CPU Render for Gemini Tasks)
# ---------------------------------------------------------------------------
def _cleanup_remotion_tmp(tmp_dir: Path) -> None:
    for pattern in ["remotion-webpack-bundle-*", "puppeteer_dev_chrome_profile-*"]:
        for match in glob.glob(str(tmp_dir / pattern)):
            shutil.rmtree(match, ignore_errors=True)


def cmd_render_cloud(args: argparse.Namespace) -> None:
    remotion_root = Path(args.remotion_root).resolve()
    out_video = Path(args.out_video).resolve()
    tmp_dir = Path(args.tmp_dir).resolve()
    total_frames = int(args.total_frames)
    chunk_frames = int(args.chunk_frames)

    if total_frames <= 0 or chunk_frames <= 0:
        fail("--total-frames and --chunk-frames must be positive integers.")
    if not args.dry_run and not (remotion_root / "package.json").exists():
        fail(f"Remotion project package.json not found in: {remotion_root}")

    chunk_ranges: list[tuple[int, int]] = []
    f0 = 0
    while f0 < total_frames:
        f1 = min(total_frames - 1, f0 + chunk_frames - 1)
        chunk_ranges.append((f0, f1))
        f0 = f1 + 1

    chunks_dir = out_video.parent / f".{out_video.stem}_chunks"
    chunk_files: list[Path] = []
    for idx, (a, b) in enumerate(chunk_ranges):
        chunk_files.append(chunks_dir / f"chunk_{idx:02d}_{a:04d}_{b:04d}.mp4")

    if args.dry_run:
        plan = {
            "status": "dry_run",
            "composition": args.composition,
            "gl": args.gl,
            "concurrency": int(args.concurrency),
            "crf": int(args.crf),
            "total_frames": total_frames,
            "chunk_frames": chunk_frames,
            "num_chunks": len(chunk_ranges),
            "chunks": [{"index": i, "frames": f"{a}-{b}", "file": str(chunk_files[i])} for i, (a, b) in enumerate(chunk_ranges)],
            "audio": args.audio or None,
            "out_video": str(out_video),
            "tmp_dir": str(tmp_dir),
        }
        write_json(Path(args.output).resolve(), plan)
        print(f"Dry-run OK: {len(chunk_ranges)} chunks planned ({chunk_frames}f each, gl={args.gl}, concurrency={args.concurrency}). Report: {args.output}")
        return

    chunks_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)
    out_video.parent.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env["REMOTION_TMP"] = str(tmp_dir)
    env["TEMP"] = str(tmp_dir)
    env["TMP"] = str(tmp_dir)
    env["REMOTION_GL"] = args.gl

    npx_bin = shutil.which("npx") or "npx"
    rendered_info: list[dict[str, Any]] = []

    for idx, ((a, b), cfile) in enumerate(zip(chunk_ranges, chunk_files)):
        if cfile.exists() and cfile.stat().st_size > 25_000 and not args.force:
            rendered_info.append({"index": idx, "frames": f"{a}-{b}", "status": "resumed_cached", "bytes": cfile.stat().st_size})
            continue

        cmd = [
            npx_bin,
            "remotion",
            "render",
            "src/index.ts",
            args.composition,
            str(cfile),
            f"--frames={a}-{b}",
            "--codec=h264",
            f"--crf={args.crf}",
            "--pixel-format=yuv420p",
            f"--gl={args.gl}",
            f"--concurrency={args.concurrency}",
            "--log=error",
        ]
        proc = subprocess.run(cmd, cwd=str(remotion_root), env=env, capture_output=True, text=True)
        _cleanup_remotion_tmp(tmp_dir)
        if proc.returncode != 0:
            fail(f"Chunk {idx} ({a}-{b}) failed (exit {proc.returncode}): {proc.stderr.strip() or proc.stdout.strip()}")
        rendered_info.append({"index": idx, "frames": f"{a}-{b}", "status": "rendered", "bytes": cfile.stat().st_size})

    concat_list = chunks_dir / "concat.txt"
    concat_lines = [f"file '{cf.resolve().as_posix()}'" for cf in chunk_files]
    concat_list.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")

    silent_mp4 = chunks_dir / "joined_silent.mp4"
    c_proc = subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(silent_mp4)],
        capture_output=True,
        text=True,
    )
    if c_proc.returncode != 0:
        fail(f"FFmpeg concat failed: {c_proc.stderr.strip()}")

    if args.audio:
        audio_path = Path(args.audio).resolve()
        if not audio_path.exists():
            fail(f"Audio track not found: {audio_path}")
        m_proc = subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(silent_mp4), "-i", str(audio_path),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
                "-movflags", "+faststart", "-shortest", str(out_video),
            ],
            capture_output=True,
            text=True,
        )
        if m_proc.returncode != 0:
            fail(f"FFmpeg audio mux failed: {m_proc.stderr.strip()}")
    else:
        shutil.copy2(silent_mp4, out_video)

    if not args.keep_chunks:
        shutil.rmtree(chunks_dir, ignore_errors=True)

    size_mb = round(out_video.stat().st_size / (1024 * 1024), 2)
    report = {
        "status": "ok",
        "composition": args.composition,
        "gl": args.gl,
        "concurrency": int(args.concurrency),
        "total_frames": total_frames,
        "chunks": rendered_info,
        "out_video": str(out_video),
        "size_mb": size_mb,
    }
    write_json(Path(args.output).resolve(), report)
    print(f"Success! Rendered {total_frames} frames in {len(chunk_ranges)} chunks ({size_mb} MB) -> {out_video}")


# ---------------------------------------------------------------------------
# 5. compress-ref (GitHub-Safe Reference Video Compressor)
# ---------------------------------------------------------------------------
def cmd_compress_ref(args: argparse.Namespace) -> None:
    inp = Path(args.input).resolve()
    out = Path(args.output).resolve()
    if not inp.exists():
        fail(f"Input video not found: {inp}")
    out.parent.mkdir(parents=True, exist_ok=True)

    height = int(args.height)
    crf = int(args.crf)
    max_mb = float(args.max_mb)

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(inp),
        "-vf", f"scale=-2:{height}:flags=lanczos",
        "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        fail(f"FFmpeg compression failed: {proc.stderr.strip()}")

    size_mb = out.stat().st_size / (1024 * 1024)
    if size_mb > max_mb:
        fail(f"Compressed file is {size_mb:.2f} MB, exceeding --max-mb {max_mb:.2f}. Increase --crf or reduce --height.")

    if args.report:
        write_json(
            Path(args.report).resolve(),
            {"status": "ok", "input": str(inp), "output": str(out), "height": height, "crf": crf, "size_mb": round(size_mb, 2), "max_mb": max_mb},
        )
    print(f"Success! Compressed reference video ({size_mb:.2f} MB <= {max_mb:.1f} MB) written to: {out}")


# ---------------------------------------------------------------------------
# 6. qa-audit (Wraps short_qa.py & checks Voidmetric Master Thresholds)
# ---------------------------------------------------------------------------
def cmd_qa_audit(args: argparse.Namespace) -> None:
    video, shots, qa_dir = map(lambda value: Path(value).resolve(), (args.video, args.shots_json, args.qa_dir))
    out_path = Path(args.output).resolve()
    report: dict[str, Any] = {
        "schema_version": 1, "status": "INCOMPLETE", "technical_status": "INCOMPLETE",
        "fingerprint": None, "seal_scope": "unsealed",
        "release_approved": False, "release_eligible": False,
        "profile": args.profile, "video": str(video), "failures": [], "missing_evidence": [],
    }
    failures, incomplete = report["failures"], report["missing_evidence"]
    manifest = None
    root = None
    receipt: dict[str, Any] = {}
    try:
        if args.manifest:
            location = Path(args.manifest).resolve()
            root = location.parent
            manifest = release.validate_manifest(root, release.read_json(location))
            report["fingerprint"] = manifest["fingerprint"]
            report["seal_scope"] = manifest.get("seal_scope", "input_sealed")
            report["slug"] = manifest["slug"]
            if root / manifest["files"]["shots"] != shots or manifest["profile"] != args.profile:
                raise ValueError("Audit shots or render profile differs from the sealed bundle")
            _validate_authored_impacts(root, manifest)
            try:
                report["wav_mastering"] = release.validate_mastering(root, manifest)
            except ValueError as exc:
                failures.append(str(exc))
        else:
            incomplete.append("No episode manifest supplied")
        if not video.is_file() or not shots.is_file():
            raise ValueError("QA needs an existing video and shots.json")
        report["video_sha256"] = release.content_hash(video)
        if manifest:
            if not args.render_receipt:
                incomplete.append("No evaluated render receipt supplied")
            else:
                receipt = release.read_json(Path(args.render_receipt))
                expected = {"fingerprint": manifest["fingerprint"], "slug": manifest["slug"],
                            "id": manifest["compositions"]["master"], "frames": manifest["frames"], "fps": manifest["fps"],
                            "frame_range": None, "video_sha256": report["video_sha256"],
                            **{k: manifest["render"][k] for k in ("width", "height", "msaa")}}
                if not isinstance(receipt, dict) or any(receipt.get(key) != value for key, value in expected.items()):
                    failures.append("Render receipt differs from the sealed composition or encoded video")
                    receipt = {}
                elif not isinstance(receipt.get("browser_errors"), list):
                    incomplete.append("Browser diagnostics are missing from the render receipt")
                elif receipt["browser_errors"]:
                    failures.append("Renderer reported browser, asset or shader errors")
                    report["browser_errors"] = receipt["browser_errors"]
        short_qa = PACK_ROOT / "scripts" / "short_qa.py"
        uv_bin = shutil.which("uv")
        try:
            import numpy
            import PIL
        except ImportError:
            command = [uv_bin, "run", "--with", "numpy", "--with", "pillow", "python"] if uv_bin else [sys.executable]
        else:
            command = [sys.executable]
        job = subprocess.run(
            [*command, str(short_qa), str(video), str(qa_dir), str(shots)], capture_output=True, text=True,
        )
        if job.returncode:
            failures.append("Frame scan or full decode failed: " + job.stderr[-600:])
            raise ValueError("Encoded measurements unavailable")
        measured = release.read_json(qa_dir / "frame-measurements.json")
        report["measurements"] = measured
        required = release.PROFILES[args.profile]
        if (measured["width"], measured["height"], measured["fps"]) != (required["width"], required["height"], "30/1"):
            failures.append("Encoded dimensions or frame rate differs from the render profile")
        if manifest and measured.get("color") != {"space": "bt709", "transfer": "bt709", "primaries": "bt709"}:
            failures.append("Encoded SDR video is missing Rec.709 color metadata")
        if manifest and (measured["frames"] != manifest["frames"] or abs(measured["duration_s"] - manifest["frames"] / 30) > 1 / 30):
            failures.append("Encoded duration or frame count differs from the sealed timeline")
        if measured["audio_tracks"] != 1 or measured["audio_codec"] != "aac":
            failures.append("Release needs exactly one AAC audio track")
        else:
            audio = release.meter_audio(video)
            measured.update(audio)
            if not -15.0 <= audio["lufs"] <= -14.0:
                failures.append(f"Decoded AAC loudness {audio['lufs']:.2f} LUFS is outside -14.5 +/- 0.5")
            if audio["true_peak_dbtp"] > -1.10:
                failures.append(f"Decoded AAC true peak {audio['true_peak_dbtp']:.2f} dBTP exceeds -1.10")
            if manifest:
                actual_audio = release.aac_packet_hash(video)
                expected_audio = release.aac_packet_hash(root / manifest["files"]["mix"], encode_from_wav=True)
                measured["aac_packet_sha256"] = actual_audio
                if actual_audio != expected_audio:
                    failures.append("Encoded AAC differs from the sealed mastering WAV at the specified encoder settings")
        extreme = sorted(set(measured["black"]) | set(measured["white"]))
        if extreme:
            proof_dir = Path(args.pre_effects).resolve() if args.pre_effects else None
            unchecked, unproven = [], []
            for frame in extreme:
                authored = manifest and any(a <= frame < b for a, b in manifest["intentional_impacts"])
                if not authored:
                    unchecked.append(frame)
                    continue
                still = proof_dir / f"{frame:06d}.png" if proof_dir else None
                proofs = receipt.get("pre_effects")
                if not still or not isinstance(proofs, dict) or not still.is_file() or proofs.get(str(frame)) != release.content_hash(still):
                    unproven.append(frame)
                elif not _valid_impact_still(still, required["width"], required["height"]):
                    unchecked.append(frame)
            if unchecked:
                failures.append(f"Extreme-luma frames without valid pre-effect evidence: {unchecked}")
            if unproven:
                incomplete.append(f"Missing same-frame pre-effect receipts: {unproven}")
            report["failing_frames"] = unchecked
            report["unproven_impact_frames"] = unproven
        if measured["frozen"] or measured["held_pct"] > 5:
            failures.append("Unexpected frozen spans or more than 5% held frames")
        if manifest and receipt:
            report["checks"] = _run_release_checks(root, manifest, video, qa_dir, failures, incomplete)
        technical_status = "FAIL" if failures else "INCOMPLETE" if incomplete else "PASS"
        report["technical_status"] = technical_status

        verdict_arg = getattr(args, "reviewer_verdict", None)
        verdict_path: Path | None = None
        if verdict_arg:
            verdict_path = Path(verdict_arg).resolve()
        elif root and manifest:
            cand = root / "projects" / manifest["slug"] / "out" / "reviewer-verdict.json"
            if cand.is_file():
                verdict_path = cand
        if verdict_path is None and (video.parent / "reviewer-verdict.json").is_file():
            verdict_path = video.parent / "reviewer-verdict.json"

        if verdict_path is not None:
            if not verdict_path.is_file():
                failures.append(f"Missing reviewer verdict: {verdict_path}")
            else:
                try:
                    verdict_data = release.validate_reviewer_verdict(verdict_path, manifest=manifest, video=video, root=root)
                    report["release_approved"] = True
                    report["reviewer"] = verdict_data["reviewer"]
                    report["builder"] = verdict_data["builder"]
                except ValueError as exc:
                    failures.append(f"Reviewer verdict rejected: {exc}")
        elif getattr(args, "require_reviewer", False):
            incomplete.append("Independent reviewer verdict required (--reviewer-verdict / out/reviewer-verdict.json)")
    except (OSError, ValueError, TypeError, KeyError, ImportError) as exc:
        incomplete.append(str(exc))
    if "technical_status" not in report or report["technical_status"] == "INCOMPLETE":
        report["technical_status"] = "FAIL" if failures else "INCOMPLETE" if incomplete else "PASS"
    report["status"] = "FAIL" if failures else "INCOMPLETE" if incomplete else "PASS"
    report["release_eligible"] = bool(report["technical_status"] == "PASS" and report["release_approved"] is True and report["status"] == "PASS")
    write_json(out_path, report)
    print(f"QA Audit [{args.profile}] {report['status']}. Report: {out_path}")
    if report["status"] != "PASS":
        sys.exit(1)


def _valid_impact_still(path: Path, width: int, height: int) -> bool:
    from PIL import Image, ImageStat

    with Image.open(path) as image:
        if image.size != (width, height):
            return False
        y = image.convert("RGB").resize((180, 320)).convert("L", (.2126, .7152, .0722, 0))
        stats = ImageStat.Stat(y)
    return .04 <= stats.mean[0] / 255 <= .93 and stats.stddev[0] > 2.55


def _run_release_checks(root: Path, manifest: dict, video: Path | None, qa_dir: Path, failures: list, incomplete: list) -> dict:
    inputs = {name: str(root / value) for name, value in manifest["files"].items()}
    story = ["--story-ts", inputs["story"], "--remotion-root", str(root)]
    words = ["--words-json", inputs["words"]]
    beats_cmd = ["check-beats", *story, *words, "--fps", str(manifest["fps"]),
                 "--beats-json", inputs["beats"], "--shots-json", inputs["shots"]]
    if video is not None:
        beats_cmd += ["--release", "--video", str(video), "--hook-review", inputs["hook_review"]]
    checks = {
        "script": ["check-script", "--script-md", inputs["script"], "--lore-md", inputs["lore"],
                   "--plan-md", inputs["plan"], "--cues-json", inputs["cues"], "--strict", "--release", *words],
        "framing": ["check-framing", *story, *words, "--scene", "--plan", inputs["plan"],
                    "--height", str(manifest["render"]["height"])],
        "beats": beats_cmd,
        "camera": ["check-camera", *story],
        "determinism": ["check-determinism", *story],
        "grips": ["check-grips", *story, "--require-grips"],
    }
    if "ref_pack" in inputs:
        checks["ref_pack"] = ["check-ref-pack", "--manifest", inputs["ref_pack"], "--remotion-root", str(root), "--strict-release"]
    reports = {}
    try:
        models = release.validate_gltf_assets(root, list(manifest["sha256"]))
        errors = [entry["asset"] for entry in models if entry["issues"]["numErrors"]]
        asset_report = qa_dir / "assets.json"
        write_json(asset_report, {"overall_status": "FAIL" if errors else "PASS", "assets": models})
        reports["assets"] = {"status": "FAIL" if errors else "PASS", "path": asset_report.name,
                             "sha256": release.content_hash(asset_report)}
        if errors:
            failures.append("glTF validation errors in " + ", ".join(errors))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        incomplete.append(str(exc))
    for name, command in checks.items():
        path = qa_dir / f"{name}.json"
        path.unlink(missing_ok=True)
        result = subprocess.run([sys.executable, str(Path(__file__)), *command, "--output", str(path)],
                                capture_output=True, encoding="utf-8", errors="replace")
        if not path.is_file():
            incomplete.append(f"No {name} report: {(result.stderr or result.stdout)[-450:].strip()}")
            continue
        data = release.read_json(path)
        status = data["overall_status"]
        reports[name] = {"status": status, "path": path.name, "sha256": release.content_hash(path)}
        if status == "FAIL":
            failures.append(f"{name} gate failed")
        elif result.returncode or status != "PASS":
            incomplete.append(f"{name} gate is incomplete")
    return reports


# ---------------------------------------------------------------------------
# 7. align-voice (Convert voice to 48 kHz stereo WAV + Whisper word timestamps)
# ---------------------------------------------------------------------------
def cmd_align_voice(args: argparse.Namespace) -> None:
    wav_out, words_out = Path(args.wav_out).resolve(), Path(args.words_out).resolve()
    wav_out.parent.mkdir(parents=True, exist_ok=True)
    words_out.parent.mkdir(parents=True, exist_ok=True)
    if wav_out == words_out:
        fail("The narration WAV and word timing outputs must be separate files.")
    with tempfile.TemporaryDirectory(dir=wav_out.parent, prefix=".alignment-") as stage_dir:
        stage = Path(stage_dir)
        wav = stage / "voice.wav"
        data = _align_voice_candidates(args, wav)
        data["wav_48k"] = str(wav_out)
        with tempfile.NamedTemporaryFile(dir=words_out.parent, suffix=".json", delete=False) as temp_words:
            words = Path(temp_words.name)
        backup = stage / "original.wav"
        try:
            write_json(words, data)
            if wav_out.exists():
                shutil.copy2(wav_out, backup)
            os.replace(wav, wav_out)
            try:
                os.replace(words, words_out)
            except OSError:
                if backup.exists():
                    os.replace(backup, wav_out)
                else:
                    wav_out.unlink(missing_ok=True)
                raise
        finally:
            words.unlink(missing_ok=True)
    if args.output:
        write_json(Path(args.output).resolve(), {k: v for k, v in data.items() if k != "words"})
    print(f"Aligned {data['word_count']} words ({data['duration_s']:.2f}s, {data['engine']}) -> {words_out}")


def _align_voice_candidates(args: argparse.Namespace, wav_out: Path) -> dict[str, Any]:
    src = Path(args.input).resolve()
    if not src.exists():
        fail(f"Input voiceover not found: {src}")

    ff = subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src),
         "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le", str(wav_out)],
        capture_output=True, text=True,
    )
    if ff.returncode != 0:
        fail(f"FFmpeg WAV conversion failed: {ff.stderr.strip()}")

    # Probe exact duration
    pr = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(wav_out)],
        capture_output=True,
        text=True,
    )
    if pr.returncode != 0:
        fail(f"ffprobe failed: {pr.stderr.strip()}")
    dur_s = float(pr.stdout.strip())
    fps = int(args.fps)
    total_frames = int(math.ceil(dur_s * fps))

    # 2. Extract word-level timestamps:
    #    Priority 1: `stable-ts` (MIT) — supports exact forced alignment against `--script-text` so anime names
    #                (e.g. Kyoka Suigetsu, Senku, Mahoraga) NEVER misspell or drift!
    #    Priority 2: `faster-whisper` (fallback)
    #    Priority 3: `openai-whisper` (fallback)
    words: list[dict[str, Any]] = []
    engine = "none"
    script_text = ""
    if getattr(args, "script_text", ""):
        sp = Path(args.script_text).resolve()
        if sp.exists():
            script_text = _extract_script_voice_text(sp, allow_unsectioned=True)

    pref_engine = getattr(args, "engine", "auto")

    if pref_engine in ("auto", "stable-ts"):
        try:
            import stable_whisper  # type: ignore

            model = stable_whisper.load_model(args.model)
            if script_text:
                engine = f"stable-ts-align:{args.model}"
                res = model.align(str(wav_out), script_text, language=args.language)
            else:
                engine = f"stable-ts:{args.model}"
                res = model.transcribe(str(wav_out), language=args.language, regroup=True)
            for seg in res.segments:
                for w in getattr(seg, "words", []) or []:
                    txt = str(getattr(w, "word", "") or "").strip()
                    if txt:
                        words.append({"word": txt, "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
        except ImportError:
            if pref_engine == "stable-ts":
                fail("`stable-ts` is not installed. Run: pip install stable-ts")

    if not words and pref_engine in ("auto", "faster-whisper"):
        try:
            from faster_whisper import WhisperModel  # type: ignore

            engine = f"faster-whisper:{args.model}"
            model = WhisperModel(args.model, device="cpu", compute_type="int8")
            # Decode cleanly to 16 kHz mono float32 PCM via FFmpeg so newer PyAV (`av`) versions never crash on `metadata_errors`!
            audio_input: Any = str(wav_out)
            try:
                import numpy as np  # type: ignore

                pcm = subprocess.run(
                    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(wav_out), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                    capture_output=True,
                    check=True,
                )
                audio_input = np.frombuffer(pcm.stdout, dtype=np.float32)
            except Exception:
                audio_input = str(wav_out)
            segments, _info = model.transcribe(audio_input, word_timestamps=True, language=args.language)
            for seg in segments:
                for w in getattr(seg, "words", []) or []:
                    txt = (w.word or "").strip()
                    if txt:
                        words.append({"word": txt, "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
        except ImportError:
            if pref_engine == "faster-whisper":
                fail("`faster-whisper` is not installed. Run: pip install faster-whisper")

    if not words:
        try:
            import whisper  # type: ignore

            engine = f"openai-whisper:{args.model}"
            model = whisper.load_model(args.model)
            res = model.transcribe(str(wav_out), word_timestamps=True, language=args.language)
            for seg in res.get("segments", []):
                for w in seg.get("words", []):
                    txt = str(w.get("word", "")).strip()
                    if txt:
                        words.append({"word": txt, "start": round(float(w["start"]), 3), "end": round(float(w["end"]), 3)})
        except ImportError:
            fail(
                "Neither `stable-ts`, `faster-whisper`, nor `openai-whisper` is installed. "
                "Install with: pip install stable-ts (recommended for exact forced alignment) or pip install faster-whisper."
            )

    if not words:
        fail("Voice alignment produced no words; check the speech model and source audio.")

    return {
        "source": str(src),
        "wav_48k": str(wav_out),
        "voice_sha256": release.content_hash(wav_out),
        "engine": engine,
        "duration_s": round(dur_s, 3),
        "fps": fps,
        "total_frames": total_frames,
        "word_count": len(words),
        "weight": _alignment_weight(args.model) if engine.startswith(("stable-ts", "openai-whisper")) else None,
        "words": words,
    }


def _alignment_weight(model: str) -> dict | None:
    try:
        import whisper

        source = getattr(whisper, "_MODELS", {}).get(model)
        if not source:
            return None
        expected = source.split("/")[-2]
        cache = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "whisper" / source.split("/")[-1]
        if not cache.is_file() or release.content_hash(cache) != expected:
            return None
        return {"name": f"Whisper {model}", "revision": expected, "sha256": expected, "source": source, "license": "MIT"}
    except (ImportError, OSError):
        return None


# ---------------------------------------------------------------------------
# 8. package-pc (Pure-Python Zip Exporter for Voidmetric PC Render Studio — Zero External `zip` Binary!)
# ---------------------------------------------------------------------------
def cmd_seal_episode(args: argparse.Namespace) -> None:
    root = Path(args.remotion_root).resolve()
    try:
        manifest = release.build_manifest(root, args.slug, args.profile)
        release.validate_mastering(root, manifest)
        _validate_authored_impacts(root, manifest)
        with tempfile.TemporaryDirectory(prefix="voidmetric-seal-") as directory:
            tmp = Path(directory)
            failures: list[str] = []
            incomplete: list[str] = []
            _run_release_checks(root, manifest, None, tmp, failures, incomplete)
            if failures or incomplete:
                raise ValueError("Cannot seal episode: " + "; ".join(failures + incomplete))
            config = tmp / "config.json"
            write_json(config, {"root": str(root), "manifest": manifest, "gl": args.gl,
                                "receipt": str(tmp / "composition.json")})
            inspect = subprocess.run(["node", str(Path(__file__).with_name("render_episode.cjs")), str(config)],
                                     cwd=root, capture_output=True, text=True)
            if inspect.returncode:
                raise ValueError("Cannot seal composition: " + inspect.stderr[-1200:].strip())
    except (OSError, ValueError, TypeError, KeyError) as exc:
        fail(str(exc))
    write_json(root / "episode.json", manifest)
    write_json(Path(args.output), manifest)
    print(f"Sealed {args.slug}: {manifest['fingerprint']}")


def cmd_validate_episode(args: argparse.Namespace) -> None:
    root = Path(args.remotion_root).resolve()
    try:
        manifest = release.validate_manifest(root, release.read_json(root / "episode.json"))
    except (OSError, ValueError, TypeError, KeyError) as exc:
        fail(str(exc))
    print(json.dumps(manifest, ensure_ascii=True))


def cmd_check_benchmarks(args: argparse.Namespace) -> None:
    try:
        release.validate_benchmarks(Path(args.registry).resolve())
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as exc:
        fail(str(exc))
    print("Both benchmarks have passing technical reports and approved review scores")


def _validate_authored_impacts(root: Path, manifest: dict) -> None:
    ranges = manifest["intentional_impacts"]
    if not ranges:
        return
    story_data = _eval_story_cam_samples(root / manifest["files"]["story"], root, pacing=True)
    frames = set()
    for cue in story_data["impacts"]:
        if isinstance(cue, dict) and type(cue.get("f")) is int and type(cue.get("dur")) is int:
            frames.update(range(cue["f"], cue["f"] + cue["dur"]))
    if any(frame not in frames for a, b in ranges for frame in range(a, b)):
        raise ValueError("Sealed impact frames extend outside the authored story IMPACT_FRAMES")


def _replacement_timing_ok(project: Path, stage_words: Path, candidate: dict[str, Any],
                           script_raw: str, narration: list[str], frames: int, fps: int = 30) -> list[str]:
    issues: list[str] = []
    if float(candidate["duration_s"]) > frames / fps + 1 / fps:
        issues.append("Replacement narration exceeds the locked timeline duration.")
    new_rows = _normalized_aligned_words(candidate)
    new_tokens = _timed_tokens(new_rows)
    coverage, _ = _alignment_coverage(narration, new_tokens)
    if coverage < 0.98:
        issues.append(f"Replacement narration covers only {coverage:.1%} of spoken words.")
    plan = _blueprint_report(project / "PLAN.md", stage_words)
    issues.extend(plan["issues"])
    if not plan["issues"] and plan["total_frames"] != frames:
        issues.append("Locked blueprint frame total differs from audio_cues.json.")

    beats_path = next((p for p in (project / "out" / "beats.json", project / "beats.json") if p.is_file()), None)
    if beats_path:
        beats_raw = release.read_json(beats_path)
        beats = beats_raw if isinstance(beats_raw, list) else beats_raw.get("beats", [])
        for beat in beats:
            kw = str(beat.get("keyword") or beat.get("word") or beat.get("text") or "")
            if not kw:
                continue
            occ = int(beat.get("occurrence", 1))
            v_frame = int(beat.get("frame", beat.get("impact_frame", 0)))
            matches = _phrase_times(new_rows, kw)
            if not 1 <= occ <= len(matches):
                issues.append(f"Beat keyword {kw!r} (occ {occ}) could not be matched cleanly.")
                continue
            delta = v_frame - round(matches[occ - 1][0] * fps)
            if not -3 <= delta <= 1:
                issues.append(f"Beat {beat.get('name', kw)!r} shifted outside -3..+1f sync (delta={delta}f).")

    beat_map = _md_section(script_raw, r"Beat & Retention Map") or ""
    hook_field = re.search(r"^Hook word:[ \t]*(.+)$", beat_map, re.M | re.I)
    hook = _words_in(hook_field[1]) if hook_field and not _unfilled(hook_field[1]) else []
    sentences = _script_sentences(_narration_from_text(script_raw))
    opener = _words_in(sentences[0]) if sentences else []
    cues_path = project / "audio" / "audio_cues.json"
    windows = _twist_windows(release.read_json(cues_path)) if cues_path.is_file() else []
    if opener:
        metrics = _aligned_voice_metrics(candidate, windows, opener, hook, narration=narration)
        if metrics["first_word_s"] > _HOOK_SECONDS or (metrics["hook_word_start_s"] or 0) > _HOOK_SECONDS:
            issues.append("Replacement pushes opening or hook cue past 2.8s.")
        if metrics["unexplained_trailing_silence_s"] > _MAX_VOICE_PAUSE_SECONDS:
            issues.append("Replacement leaves excessive unexplained trailing silence.")
    return issues


def cmd_replace_narration(args: argparse.Namespace) -> None:
    root = Path(args.remotion_root).resolve()
    project = release.bundle_path(root, f"projects/{args.slug}")
    audio = project / "audio"
    script = project / "SCRIPT.md"
    words_path = project / "voice" / "words.json"
    captions = release.bundle_path(root, f"src/videos/{args.slug}/subtitles_data.ts")
    lock = project / ".narration-update"
    journal = project / ".narration-backup"
    try:
        lock.mkdir()
    except FileExistsError:
        fail("Another narration update is in progress")
    try:
        if journal.exists():
            raise ValueError(f"A previous narration publication needs recovery from {journal}")
        script_raw = script.read_text(encoding="utf-8-sig")
        narration = _words_in(_extract_script_voice_text(script))
        if not narration:
            raise ValueError("Complete the locked spoken script before replacing its audio")
        cues = release.read_json(audio / "audio_cues.json")
        frames = int(cues["total_frames"])
        if frames <= 0 or cues.get("fps", 30) != 30:
            raise ValueError("Lock a positive 30 fps audio timeline before replacing narration")
        with tempfile.TemporaryDirectory(dir=project, prefix=".narration-stage-") as directory:
            stage = Path(directory)
            stage_voice = stage / "voice" / "voice.wav"
            stage_words = stage_voice.with_name("words.json")
            stage_captions = stage / "subtitles_data.ts"
            shutil.copytree(audio, stage / "audio", ignore=shutil.ignore_patterns("mix.wav", "mastering.json", "stem_*.wav"))
            cmd_align_voice(argparse.Namespace(input=args.input, wav_out=str(stage_voice), words_out=str(stage_words),
                           fps=30, script_text=str(script), engine="stable-ts", model=args.model, language="en", output=None))
            candidate = release.read_json(stage_words)
            timing_issues = _replacement_timing_ok(project, stage_words, candidate, script_raw, narration, frames, 30)
            if timing_issues:
                raise ValueError("Replacement changes the locked directing timing: " + "; ".join(timing_issues))
            cmd_sync_subtitles(argparse.Namespace(words_json=str(stage_words), fps=30, max_words=4,
                               accent_purple=args.accent_purple, accent_gold=args.accent_gold,
                               ts_out=str(stage_captions), output=str(stage / "caption-report.json")))
            stage_mix = stage / "audio" / "mix.wav"
            stage_mastering = stage_mix.with_name("mastering.json")
            studio = subprocess.run(["node", str(stage / "audio" / "audio_studio.mjs")], cwd=stage,
                                    capture_output=True, text=True)
            if studio.returncode:
                raise ValueError("Staged mix failed: " + studio.stderr[-500:])
            release.validate_mastering(stage, {"files": {"mix": "audio/mix.wav", "mastering": "audio/mastering.json"},
                                               "frames": frames, "fps": 30})
            staged = [(stage_voice, words_path.with_name("voice.wav")), (stage_words, words_path),
                      (stage_captions, captions), (stage_mix, audio / "mix.wav"), (stage_mastering, audio / "mastering.json")]
            journal.mkdir()
            published = []
            try:
                for i, (_, destination) in enumerate(staged):
                    if destination.exists():
                        shutil.copy2(destination, journal / str(i))
                write_json(journal / "files.json", {str(i): dest.relative_to(root).as_posix() for i, (_, dest) in enumerate(staged)})
                for i, (source, destination) in enumerate(staged):
                    os.replace(source, destination)
                    published.append((i, destination))
            except OSError:
                for index, destination in reversed(published):
                    backup = journal / str(index)
                    if backup.exists():
                        shutil.copy2(backup, destination)
                    else:
                        destination.unlink(missing_ok=True)
                shutil.rmtree(journal)
                raise
            shutil.rmtree(journal)
            manifest_path = root / "episode.json"
            if not getattr(args, "no_reseal", False) and manifest_path.is_file() and (root / "node_modules").exists():
                existing = release.read_json(manifest_path)
                profile = existing.get("profile", "local-2k") if isinstance(existing, dict) else "local-2k"
                cmd_seal_episode(argparse.Namespace(
                    remotion_root=str(root),
                    slug=args.slug,
                    profile=profile,
                    gl="angle" if sys.platform == "win32" else "swangle",
                    output=str(manifest_path),
                ))
            print("Narration, aligned words, karaoke captions and mastered mix promoted together")
    except (OSError, ValueError, TypeError, KeyError) as exc:
        fail(str(exc))
    finally:
        lock.rmdir()


def cmd_package_pc(args: argparse.Namespace) -> None:
    remotion_root = Path(args.remotion_root).resolve()
    slug = args.slug.strip()
    out_zip = Path(args.out_zip).resolve()

    if not (remotion_root / "package.json").exists():
        fail(f"package.json not found in remotion_root: {remotion_root}")
    proj_dir = remotion_root / "projects" / slug
    if not proj_dir.exists():
        fail(f"Episode project directory not found: {proj_dir}")
    manifest = None
    if not args.draft:
        try:
            manifest = release.validate_manifest(remotion_root, release.read_json(remotion_root / "episode.json"))
            if manifest["slug"] != slug or manifest["profile"] != args.profile:
                raise ValueError("Requested episode and profile must match the sealed episode.json")
            release.validate_mastering(remotion_root, manifest)
        except (OSError, ValueError, TypeError, KeyError) as exc:
            write_json(Path(args.output), {"status": "FAIL", "slug": slug, "failures": [str(exc)]})
            fail(str(exc))

    skip_suffixes = {".pyc", ".pyo", ".tmp"}
    helper_scripts = ("whatif_cli.py", "release_contract.py", "short_qa.py", "render_episode.cjs", "render_parity.cjs", "verify_gltf.cjs")

    excluded_non_release_refs: set[str] = set()
    ref_manifest_path = proj_dir / "ref_pack" / "manifest.json"
    if ref_manifest_path.is_file():
        try:
            rp = release.read_json(ref_manifest_path)
            for src in (rp.get("sources") or []) if isinstance(rp, dict) else []:
                if isinstance(src, dict) and src.get("permitted_use") in {"link_only", "private_study"} and src.get("local_path"):
                    excluded_non_release_refs.add(str(src["local_path"]).replace("\\", "/").lstrip("./"))
        except (OSError, ValueError, TypeError):
            pass

    allowed_files: list[str] = []
    if manifest:
        allowed_files = sorted(manifest["sha256"].keys())
        blocked = [p for p in allowed_files if p in excluded_non_release_refs or p.startswith(f"projects/{slug}/ref_pack/approved_media/")]
        if blocked:
            fail("Sealed bundle cannot include study-only or unapproved ref_pack media: " + ", ".join(blocked))
    else:
        seen_rel: set[str] = set()

        def add_if_file(rel_posix: str) -> None:
            norm = rel_posix.replace("\\", "/").lstrip("./")
            if norm in seen_rel or norm in excluded_non_release_refs:
                return
            if norm.startswith(f"projects/{slug}/ref_pack/approved_media/"):
                return
            fp = remotion_root / norm
            if not fp.is_file() or fp == out_zip or fp.suffix.lower() in skip_suffixes:
                return
            seen_rel.add(norm)
            allowed_files.append(norm)

        for top in ("package.json", "package-lock.json", "tsconfig.json", "remotion.config.ts",
                    "src/index.ts", "src/Root.tsx", "src/voidmetric_deps.d.ts"):
            add_if_file(top)
        for tree_rel in (f"src/videos/{slug}", "src/videos/bridge", "public/fonts", "public/assets"):
            tree_dir = remotion_root / tree_rel
            if tree_dir.is_dir():
                for fp in sorted(tree_dir.rglob("*")):
                    if fp.is_file():
                        add_if_file(fp.relative_to(remotion_root).as_posix())
        draft_proj_files = (
            "SCRIPT.md", "LORE_FACT_SHEET.md", "PLAN.md", "provenance.json",
            "shots.json", "out/shots.json", "out/beats.json", "out/hook-review.json",
            "voice/voice.wav", "voice/words.json", "voice/vo_takes.json",
            "audio/audio_cues.json", "audio/events.json", "audio/mix.wav", "audio/mastering.json",
            "audio/music.wav", "audio/dsp_core.mjs", "audio/phys_sfx.mjs", "audio/phys_inst.mjs",
            "audio/audio_studio.mjs", "audio/mix_episode.py", "audio/dsp.py",
            "ref_pack/manifest.json", "ref_pack/REFERENCE_REQUEST.md",
        )
        for rel in draft_proj_files:
            add_if_file(f"projects/{slug}/{rel}")
        for pattern in ("audio/sfx/*.wav", "ref_pack/cast/*/landmarks.json", "ref_pack/props/*/socket.json",
                        "ref_pack/optics/*/notes.json", "ref_pack/look/palette.json", "ref_pack/bake/*/views.json"):
            for fp in sorted(proj_dir.glob(pattern)):
                if fp.is_file():
                    add_if_file(fp.relative_to(remotion_root).as_posix())
        allowed_files.sort()

    out_zip.parent.mkdir(parents=True, exist_ok=True)
    file_count = 0
    found_mix = False
    found_shots = False
    bundled_3d_assets: list[str] = []
    expected_archives: set[str] = set()

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for rel_posix in allowed_files:
            fp = release.bundle_path(remotion_root, rel_posix)
            if not fp.is_file():
                fail(f"Packager allowlist references missing file: {rel_posix}")
            arc = f"{remotion_root.name}/{rel_posix}"
            zf.write(fp, arc)
            expected_archives.add(arc)
            file_count += 1
            if fp.suffix.lower() in (".glb", ".gltf", ".vrm", ".vrma"):
                bundled_3d_assets.append(rel_posix)
            if rel_posix == f"projects/{slug}/audio/mix.wav":
                found_mix = True
            if rel_posix in {f"projects/{slug}/shots.json", f"projects/{slug}/out/shots.json"}:
                found_shots = True

        if manifest:
            ep_arc = f"{remotion_root.name}/episode.json"
            zf.writestr(ep_arc, json.dumps(manifest, indent=2, ensure_ascii=False))
            expected_archives.add(ep_arc)
            file_count += 1
        for helper in helper_scripts:
            path = PACK_ROOT / "scripts" / helper
            archive = f"{remotion_root.name}/scripts/{helper}"
            if archive not in expected_archives and path.is_file():
                zf.write(path, archive)
                expected_archives.add(archive)
                file_count += 1

    with zipfile.ZipFile(out_zip, "r") as zcheck:
        actual_archives = set(zcheck.namelist())
        if actual_archives != expected_archives:
            extra = sorted(actual_archives - expected_archives)
            missing = sorted(expected_archives - actual_archives)
            fail(f"PC ZIP failed exact allowlist check (extra={extra}, missing={missing})")

    size_mb = round(out_zip.stat().st_size / (1024 * 1024), 2)
    report = {
        "status": "ok",
        "slug": slug,
        "out_zip": str(out_zip),
        "file_count": file_count,
        "size_mb": size_mb,
        "draft": args.draft,
        "allowlist_verified": True,
        "excluded_non_release_refs": sorted(excluded_non_release_refs),
        "fingerprint": manifest["fingerprint"] if manifest else None,
        "contains_mastered_mix_wav": found_mix,
        "contains_shots_json": found_shots,
        "bundled_3d_assets": bundled_3d_assets,
        "renderer_app": "Voidmetric PC Render Studio v6.5 (http://127.0.0.1:7860)",
    }
    write_json(Path(args.output).resolve(), report)
    print(f"Success! Packaged {file_count} files ({size_mb} MB, mix_wav={found_mix}, shots_json={found_shots}, 3d_assets={len(bundled_3d_assets)}) -> {out_zip}")


# ---------------------------------------------------------------------------
# 9. export-srt (Clean Platform-Ready .srt Captions for YouTube Shorts & Reels)
# ---------------------------------------------------------------------------
def _fmt_srt_time(sec: float) -> str:
    ms = max(0, int(round(sec * 1000)))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, rem = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def cmd_export_srt(args: argparse.Namespace) -> None:
    words_path = Path(args.words_json).resolve()
    if not words_path.exists():
        fail(f"Words JSON not found: {words_path}")
    raw = json.loads(words_path.read_text(encoding="utf-8"))
    words = _normalized_aligned_words(raw)
    if not words:
        fail("No words array found in words_json.")

    max_words = int(args.max_words)
    cues: list[tuple[float, float, str]] = []
    buf: list[dict[str, Any]] = []

    def flush() -> None:
        nonlocal buf
        if not buf:
            return
        cues.append((float(buf[0]["start"]), float(buf[-1]["end"]), " ".join(str(x.get("word", x.get("text", ""))).strip() for x in buf)))
        buf = []

    for w in words:
        txt = str(w.get("word", w.get("text", ""))).strip()
        if not txt:
            continue
        if buf and (float(w["start"]) - float(buf[-1]["end"])) > 0.38:
            flush()
        buf.append(w)
        if txt.endswith((".", "!", "?", "—", ",")):
            flush()
        elif len(buf) >= max_words:
            if len(buf) > 1 and _is_dangling_tail(txt):
                carry = buf.pop()
                flush()
                buf = [carry]
            else:
                flush()
    flush()

    lines: list[str] = []
    for idx, (s, e, text) in enumerate(cues, start=1):
        lines.append(f"{idx}\n{_fmt_srt_time(s)} --> {_fmt_srt_time(max(s + 0.08, e))}\n{text}\n")

    srt_out = Path(args.srt_out).resolve()
    srt_out.parent.mkdir(parents=True, exist_ok=True)
    srt_out.write_text("\n".join(lines), encoding="utf-8")

    report = {"status": "ok", "cue_count": len(cues), "srt_out": str(srt_out)}
    write_json(Path(args.output).resolve(), report)
    print(f"Success! Exported {len(cues)} SRT subtitle cues -> {srt_out}")


# ---------------------------------------------------------------------------
# 10. check-beats (Verify Visual Impacts Land 0-4 Frames Before Punch Words!)
# ---------------------------------------------------------------------------
# Pillar 3 narration and lore audit
_NARRATION_WORD = re.compile(r"[^\W_]+(?:['’\-][^\W_]+)*", re.UNICODE)
_HOOK_SECONDS = 2.8
_MAX_VISUAL_GAP_SECONDS = 4.5
_MAX_VOICE_PAUSE_SECONDS = 0.38
_DRAFT_WORDS_PER_SECOND = 2.8
_ARTICULATION_WORDS_PER_SECOND = 3.7


def _md_section(markdown: str, title: str) -> str | None:
    """Read a level-two section; tolerate legacy subtitle/version suffixes."""
    headings = list(re.finditer(r"^##[ \t]+(.+?)[ \t]*#*[ \t]*$", markdown, re.M))
    for index, heading in enumerate(headings):
        if re.match(rf"(?:{title})(?=$|[\s(&:,—–-])", heading[1], re.I):
            end = headings[index + 1].start() if index + 1 < len(headings) else len(markdown)
            return markdown[heading.end():end].strip()
    return None


def _clean_narration(body: str) -> str:
    body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
    lines = []
    for line in body.splitlines():
        line = line.strip()
        if not line or line.startswith(("#", "|", ">", "```", "~~~")) or re.fullmatch(r"[-*_ ]{3,}", line):
            continue
        if re.match(r"^\d+\s+(?:spoken )?words\.\s*Recorded duration\b", line, re.I):
            continue
        line = re.sub(r"^([-*+] |\d+[.)] )", "", line)
        line = re.sub(r"\[([^\]\n]+)\]\([^)\n]+\)", r"\1", line)
        line = re.sub(r"\[[^\]\n]*\]", "", line)  # Inline stage directions
        lines.append(re.sub(r"\*\*([^*]+)\*\*|``?([^`]+)``?", lambda m: m[1] or m[2], line))
    return " ".join(" ".join(lines).split())


def _narration_from_text(raw: str, *, allow_unsectioned: bool = False) -> str:
    body = _md_section(raw, r"Voiceover\s+Script") or _md_section(raw, r"Voiceover(?=$|\s*[(&:,—–-])")
    if body is None:
        return _clean_narration(raw) if allow_unsectioned and not re.search(r"^#{1,6}\s", raw, re.M) else ""
    fenced = re.search(r"^(`{3,}|~{3,})[^\n]*\n(.*?)^\1[ \t]*$", body, re.M | re.S)
    return _clean_narration(fenced[2] if fenced else body)


def _extract_script_voice_text(script_md: Path, *, allow_unsectioned: bool = False) -> str:
    if not script_md.exists():
        return ""
    return _narration_from_text(
        script_md.read_text(encoding="utf-8-sig"), allow_unsectioned=allow_unsectioned,
    )


def cmd_read_narration(args: argparse.Namespace) -> None:
    narration = _extract_script_voice_text(Path(args.script_md))
    if not narration:
        fail("Missing spoken narration in the Voiceover Script section")
    print(json.dumps({"text": narration, "normalized_words": _words_in(narration)}))


def _script_sentences(text: str) -> list[str]:
    # Abbreviations and decimal punctuation should not end the opening sentence.
    parts = re.split(r"(?<=[.!?])(?:[\"”’])?\s+", text)
    sentences: list[str] = []
    pending = ""
    for part in parts:
        pending = f"{pending} {part}".strip()
        if re.search(r"(?:\b(?:Mr|Mrs|Ms|Dr|St|vs|e\.g|i\.e)\.|\b[A-Z]\.)$", part):
            continue
        if _NARRATION_WORD.search(pending):
            sentences.append(pending)
        pending = ""
    if _NARRATION_WORD.search(pending):
        sentences.append(pending)
    return sentences


def _words_in(text: str) -> list[str]:
    normalized = "".join(
        " " if ch == "—" else "-" if unicodedata.category(ch) == "Pd" else ch
        for ch in unicodedata.normalize("NFKD", text.casefold())
        if not unicodedata.category(ch).startswith("M")
    )
    return [w.replace("’", "'") for w in _NARRATION_WORD.findall(normalized)]


def _word_key(word: str) -> str:
    return "".join(ch for ch in word if ch.isalnum())


def _timed_tokens(rows: list[dict[str, Any]]) -> list[tuple[str, float, float]]:
    return [(_word_key(token), row["start"], row["end"]) for row in rows for token in _words_in(row["word"])]


def _prefix_spans(tokens: list[str], start: int, key: str):
    combined = ""
    for index in range(start, len(tokens)):
        combined += tokens[index]
        if combined == key:
            yield index + 1
            break
        if not key.startswith(combined):
            break


def _phrase_times(rows: list[dict[str, Any]], phrase: str) -> list[tuple[float, float]]:
    timed = [token for token in _timed_tokens(rows) if token[1] < token[2]]
    keys = [item[0] for item in timed]
    query = _word_key("".join(_words_in(phrase)))
    return [(timed[i][1], timed[j - 1][2]) for i in range(len(keys)) for j in _prefix_spans(keys, i, query)]


def _alignment_coverage(narration: list[str], timed: list[tuple[str, float, float]]) -> tuple[float, dict[int, int]]:
    """Match complete tokens in spoken order, allowing a single name to merge or split."""
    script, observed = [_word_key(w) for w in narration], [w[0] for w in timed]
    n, m = len(script), len(observed)
    scores = [[0] * (m + 1) for _ in range(n + 1)]
    steps = {}
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            score, step = max((scores[i + 1][j], (i + 1, j)), (scores[i][j + 1], (i, j + 1)))
            pairs = [(i + 1, end) for end in _prefix_spans(observed, j, script[i])]
            pairs.extend((end, j + 1) for end in _prefix_spans(script, i, observed[j]) if end > i + 1)
            for a, b in pairs:
                candidate = a - i + scores[a][b]
                if candidate >= score:
                    score, step = candidate, (a, b)
            scores[i][j], steps[i, j] = score, step
    matched = {}
    i, j = 0, 0
    while i < n and j < m:
        a, b = steps[i, j]
        if a > i and b > j:
            matched.update((k, j) for k in range(i, a))
        i, j = a, b
    return len(matched) / max(1, n), matched


def _estimated_syllables(tokens: list[str]) -> int:
    total = 0
    for word in tokens:
        vowel_groups = len(re.findall(r"[aeiouy]+", word))
        silent_e = word.endswith("e") and not word.endswith(("le", "ee"))
        total += max(1, vowel_groups - int(silent_e))
    return total


def _phrase_index(tokens: list[str], phrase: list[str]) -> int | None:
    return next((i for i in range(len(tokens) - len(phrase) + 1) if tokens[i:i + len(phrase)] == phrase), None) if phrase else None


def _markdown_rows(section: str, first_column: str) -> list[list[str]]:
    rows = [
        [cell.strip().replace(r"\|", "|") for cell in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
        for line in section.splitlines() if line.strip().startswith("|")
    ]
    for i, row in enumerate(rows):
        if row[0].casefold() == first_column.casefold() and i + 1 < len(rows):
            return rows[i + 2:]
    return []


def _unfilled(text: str) -> bool:
    text = re.sub(r"\[([^\]\n]+)\]\([^)\n]+\)", r"\1", text)
    text = re.sub(r"^\s*[-*]\s+\[[ xX]\]\s+", "", text, flags=re.M)
    return (not text.strip(" *_`—–-.\n\r\t") or
            bool(re.search(r"\[[^\]\n]+\]|\b(?:TODO|TBD|placeholder)\b", text, re.I)))


def _lore_findings(raw: str, narration: str, *, require_coverage: bool = False, release_review: bool = False) -> list[tuple[str, str]]:
    issues = []
    authority = _md_section(raw, r"(?:0\.\s*)?Canon Authority") or ""
    source = re.search(r"^\s*(?:[-*]\s+)?(?:\*\*)?Primary (?:Original )?Source(?:\*\*)?:\s*(.+)$", authority, re.M | re.I)
    source_text = source[1] if source else (_md_section(raw, r"Primary (?:Original )?Source") or "")
    if _unfilled(source_text):
        issues.append(("PRIMARY_SOURCE", "Fill Primary Original Source with the title, edition and verified locator."))
    limits = _md_section(raw, r"(?:2\.\s*)?Stated (?:Canon )?Limits")
    if limits is None or _unfilled(limits):
        issues.append(("STATED_LIMITS", "Fill Stated Canon Limits with cited scope, conditions and weaknesses."))
    audit = _md_section(raw, r"6\.\s*Adversarial Lore Audit") or ""
    status = re.search(r"^\s*(?:[-*]\s+)?(?:\*\*)?Status(?:\*\*)?:\s*([^\n]+)$", audit, re.M | re.I)
    if not status or status[1].strip(" \t`*").upper() != "PASS":
        issues.append(("LORE_AUDIT", "Adversarial Lore Audit must have a Status of PASS."))
    matrix = _md_section(raw, r"(?:\d+\.\s*)?Claim-to-Citation Traceability Matrix") or ""
    rows = _markdown_rows(matrix, "Claim in SCRIPT.md")
    narration_words = _words_in(narration)
    covered = [False] * len(narration_words)
    claim_ids: set[str] = set()
    facts: set[str] = set()
    inference_section = _md_section(raw, r"5\.\s*What-If") or ""
    inferences = {r[0].strip("`* ").upper() for r in _markdown_rows(inference_section, "Inference")
                  if len(r) == 4 and not any(_unfilled(cell) for cell in r)}
    if not rows:
        issues.append(("CLAIM_MATRIX", "Add audited claim rows to the Claim-to-Citation Traceability Matrix."))
    for i, row in enumerate(rows, 1):
        if len(row) != 4 or any(_unfilled(cell) for cell in row):
            issues.append(("CLAIM_MATRIX", f"Claim row {i} has an empty or placeholder cell."))
            continue
        claim = re.fullmatch(r"([CE]\d+)\s+(?:[–—-]\s+)?(.+)", row[0].strip(" `*"), re.I)
        clause_words = _words_in(claim[2]) if claim else []
        matches = [
            start for start in range(len(narration_words) - len(clause_words) + 1)
            if clause_words and narration_words[start:start + len(clause_words)] == clause_words
            and not any(covered[start:start + len(clause_words)])
        ]
        if not claim or claim[1].upper() in claim_ids or not matches:
            issues.append(("CLAIM_TRACE", f"Claim row {i} needs a unique C/E-number and an exact, unused spoken clause."))
        if claim:
            cid = claim[1].upper()
            claim_ids.add(cid)
            if cid.startswith("C"):
                facts.add(cid)
                if release_review and not (
                    re.search(r"\b(?:chapter|ch\.?|episode|ep\.?|volume|vol\.?|page|p\.?|panel|timestamp|section)\s*\d+", row[2], re.I)
                    and re.search(r"\b(?:continuity|edition|release|arc)\b", row[2], re.I)
                    and re.search(r"https?://[^ )]+", row[2])
                ):
                    issues.append(("CANON_LOCATOR", f"{cid} needs an exact primary locator, continuity or edition, and primary-source link."))
            elif release_review and cid not in inferences:
                issues.append(("INFERENCE_TRACE", f"{cid} needs an explicit assumption and uncertainty in section 5."))
        if matches:
            start = matches[0]
            covered[start:start + len(clause_words)] = [True] * len(clause_words)
        if row[3].strip(" `*").upper() != "PASS":
            issues.append(("CLAIM_VERDICT", f"Claim row {i} has a verdict other than PASS."))
    if require_coverage and any(not value for value in covered):
        first = covered.index(False)
        excerpt = " ".join(narration_words[first:first + 12])
        issues.append(("CLAIM_COVERAGE", f"Unaudited narration beginning with '{excerpt}': map every spoken clause to a C (canon) or E (inference) row."))
    if release_review:
        reviewers = re.findall(r"^\s*[-*]\s+\*\*(?:Auditor and date|Independent reviewer and date):\*\*\s*(.+)$", audit, re.M | re.I)
        if len(reviewers) != 2 or any(_unfilled(who) for who in reviewers) or reviewers[0].casefold() == reviewers[1].casefold():
            issues.append(("INDEPENDENT_LORE", "Record the initial and independent review with distinct reviewers and dates."))
        spoiler = _md_section(raw, r"4\.\s*Unadapted Spoiler Toggle") or ""
        for field in ("Spoiler policy", "Adaptation cutoff"):
            value = re.search(rf"\*\*{field}:\*\*\s*(.+)", spoiler, re.I)
            if not value or _unfilled(value[1]):
                issues.append(("SPOILER_REVIEW", f"Set {field} for the independently reviewed continuity."))
        second_pass = _markdown_rows(audit, "Claim ID")
        checked = {row[0].strip("`* ").upper() for row in second_pass if len(row) == 4
                   and not any(_unfilled(cell) for cell in row) and row[3].strip("`* ").upper() == "PASS"}
        if facts - checked:
            issues.append(("INDEPENDENT_LORE", "Independent source, counterevidence and spoiler review missing for " + ", ".join(sorted(facts - checked))))
    return issues


def _read_qa_json(path: str) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def _twist_windows(cues: dict[str, Any]) -> list[tuple[float, float]]:
    acts = cues.get("acts") or {}
    if not isinstance(acts, dict):
        raise ValueError("audio cues acts must be an object")
    if isinstance(acts.get("silences"), list):
        entries = [(s.get("start_s"), s.get("end_s")) for s in acts["silences"] if isinstance(s, dict)]
    else:
        entries = [(acts.get("twist_silence_start_s"), acts.get("twist_silence_end_s"))]
    windows = []
    for a, b in entries:
        if a is None and b is None:
            continue
        if a is None or b is None:
            raise ValueError("a silence window requires both start and end")
        start, end = float(a), float(b)
        if not math.isfinite(start) or not math.isfinite(end) or start < 0 or end <= start + 0.04:
            raise ValueError("silence window must start at or after 0 and last longer than 0.04s")
        windows.append((start, end))
    return sorted(windows)


def _longest_uncovered_gap(a: float, b: float, windows: list[tuple[float, float]]) -> float:
    cursor, longest = a, 0.0
    for start, end in windows:
        if start >= b:
            break
        if end <= cursor:
            continue
        longest = max(longest, start - cursor)
        cursor = min(b, end)
    return max(longest, b - cursor)


def _aligned_voice_metrics(raw: Any, windows: list[tuple[float, float]],
                           opener: list[str], hook: list[str], *, narration: list[str] | None = None,
                           critical: list[str] | None = None) -> dict[str, Any]:
    meta = raw if isinstance(raw, dict) else {}
    rows = _normalized_aligned_words(raw)
    if not isinstance(rows, list) or not rows:
        raise ValueError("words.json requires a nonempty words array")
    timed_tokens = [token for token in _timed_tokens(rows) if token[1] < token[2]]
    starts: list[float] = []
    ends: list[float] = []
    for row in rows:
        a, b = float(row["start"]), float(row["end"])
        if not math.isfinite(a) or not math.isfinite(b) or not 0 <= a <= b or (starts and a < starts[-1]):
            raise ValueError("word times must be finite, nonnegative and ordered by start")
        if not _words_in(row["word"]):
            continue
        starts.append(a)
        ends.append(b)
    if not starts or max(ends) <= starts[0]:
        raise ValueError("no timed narration words with positive duration")
    last_end = max(ends)
    media_duration = float(meta.get("duration_s", last_end))
    if not math.isfinite(media_duration) or media_duration <= 0:
        raise ValueError("duration_s must be finite and positive")
    if last_end - media_duration > 1 / 30:
        raise ValueError("word timings extend beyond the audio duration")
    elapsed = max(last_end, media_duration)
    gaps = []
    prior_end, active_seconds = ends[0], ends[0] - starts[0]
    for a, b in zip(starts[1:], ends[1:]):
        if a > prior_end:
            gaps.append({"start_s": prior_end, "end_s": a, "raw_s": a - prior_end,
                         "uncovered_s": _longest_uncovered_gap(prior_end, a, windows)})
        active_seconds += max(0.0, b - max(a, prior_end))
        prior_end = max(b, prior_end)
    script = narration if narration is not None else opener
    coverage, matched = _alignment_coverage(script, timed_tokens)
    hook_index = _phrase_index(opener, hook)
    hook_indices = range(hook_index, hook_index + len(hook)) if hook_index is not None else ()
    hook_time = timed_tokens[matched[hook_index]][1] if hook_indices and all(i in matched for i in hook_indices) else None
    missing_critical = []
    for phrase in critical or []:
        keys = _words_in(phrase)
        spans = [range(i, i + len(keys)) for i in range(len(script)) if keys and script[i:i + len(keys)] == keys]
        if spans and any(not all(i in matched for i in span) for span in spans):
            missing_critical.append(phrase)
    return {
        "duration_s": elapsed, "first_word_s": starts[0], "last_word_end_s": last_end,
        "spoken_wpm": round(len(timed_tokens) * 60 / (last_end - starts[0]), 1),
        "articulation_wpm": round(len(timed_tokens) * 60 / active_seconds, 1) if active_seconds else None,
        "aligned_word_count": len(timed_tokens), "hook_word_start_s": hook_time,
        "token_coverage": coverage, "missing_critical_phrases": missing_critical,
        "unexplained_trailing_silence_s": _longest_uncovered_gap(last_end, elapsed, windows),
        "longest_raw_gap_s": max((g["raw_s"] for g in gaps), default=0),
        "longest_unintended_gap_s": max((g["uncovered_s"] for g in gaps), default=0),
        "dead_air": [g for g in gaps if g["uncovered_s"] > _MAX_VOICE_PAUSE_SECONDS + 1e-9],
        "intentional_silence_windows_s": windows,
    }


def cmd_check_script(args: argparse.Namespace) -> None:
    issues: list[dict[str, Any]] = []

    def issue(severity: str, code: str, message: str) -> None:
        issues.append({"severity": severity, "code": code, "message": message})

    if args.release:
        args.strict = True
        if not args.words_json or not args.plan_md or not args.cues_json:
            issue("ERROR", "RELEASE_INPUTS", "Release requires the aligned narration, locked blueprint and authored audio cues.")

    try:
        raw = Path(args.script_md).read_text(encoding="utf-8-sig")
    except OSError as exc:
        raw = ""
        issue("ERROR", "SCRIPT_FILE", str(exc))
    narration = _narration_from_text(raw)
    words = _words_in(narration)
    sentences = _script_sentences(narration)
    lengths = [len(_words_in(s)) for s in sentences]
    longest_clause = 0
    opener = _words_in(sentences[0]) if sentences else []
    if not narration:
        issue("ERROR", "VOICEOVER_SECTION", "Fill the Voiceover Script section with spoken lines.")
    elif not 120 <= len(words) <= 195:
        issue("ERROR", "WORD_COUNT", "Narration needs 120–195 words. Aim for 150–175.")
    elif not 145 <= len(words) <= 180:
        issue("WARNING", "WORD_COUNT", "Narration falls outside the 145–180 word warning bounds.")
    if len(opener) > 18:
        issue("ERROR", "OPENING_LENGTH", "Opening sentence exceeds the 18-word ceiling.")
    elif len(opener) > 16:
        issue("WARNING", "OPENING_LENGTH", "Aim for 16 words or fewer in the opening sentence.")
    if opener and re.match(r"^[\s\"“]*(?:imagine a world\b|ever wondered\b|(?:hey|hi|hello)\b|welcome\b)", sentences[0], re.I):
        issue("ERROR", "SLOW_OPENING", "Open on the premise and its immediate consequence. Remove the greeting or stock setup.")
    for i, sentence in enumerate(sentences, 1):
        clauses = re.split(r"[,;:—–]", sentence)
        clause_words = max(len(_words_in(c)) for c in clauses)
        longest_clause = max(longest_clause, clause_words)
        if clause_words > 24:
            issue("WARNING", "LONG_CLAUSE", f"Sentence {i} contains a clause longer than 24 words.")
        if (re.fullmatch(r"[\s\"“']*wrong[.!?\"”'\s]*", sentence, re.I)
            or re.search(r"\b(?:little did (?:he|she|they|you) know|fast forward|in conclusion|it goes without saying)\b", sentence, re.I)):
            issue("WARNING", "STOCK_PHRASE", f"Sentence {i} uses a stock transition or standalone reversal.")
        if re.search(r"\b(?:is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?\w+(?:ed|en)\s+by\b", sentence, re.I):
            issue("WARNING", "PASSIVE_VOICE", f"Sentence {i} may read more clearly with the visual actor first.")
        if i >= 3 and lengths[i - 3:i] == [lengths[i - 1]] * 3 and (i == 3 or lengths[i - 4] != lengths[i - 1]):
            issue("WARNING", "MONOTONOUS_RHYTHM", f"Sentences {i - 2}–{i} have the same word count.")
    if sentences and re.search(r"\b(?:like and subscribe|thanks for watching|follow for more|subscribe for more)\b", sentences[-1], re.I):
        issue("WARNING", "OUTRO_CTA", "Let the final line land on the payoff instead of a stock CTA.")

    roster = _md_section(raw, r"On-Screen Named Cast Roster") or ""
    roster_rows = _markdown_rows(roster, "Character")
    cast_rows = [row for row in roster_rows if len(row) >= 5
                 and not _unfilled(row[0]) and not _unfilled(row[3])
                 and row[4].strip(" `*").casefold() == "locked"]
    if not cast_rows:
        issue("ERROR", "LOCKED_CAST", "Add a named cast row with its model source and Locked asset status.")
    elif args.strict and len(cast_rows) != len(roster_rows):
        issue("ERROR", "UNRESOLVED_CAST", "Lock the model source for every listed character and remove unused placeholder rows.")

    beat_map = _md_section(raw, r"Beat & Retention Map") or ""
    mapped = set()
    rehooks = set()
    last_map_frame = 0
    map_rows = _markdown_rows(beat_map, "Frame")
    for row in map_rows:
        if len(row) == 5 and row[0].isdigit() and row[1].isdigit() and not any(_unfilled(c) for c in row):
            mapped.add(int(row[1]))
            frame = int(row[0])
            if re.match(r"re[- ]?hook\b", row[4], re.I):
                rehooks.add(frame)
            if frame < last_map_frame:
                issue("WARNING", "RETENTION_ORDER", "Keep the retention map in chronological order.")
            last_map_frame = max(last_map_frame, frame)
        else:
            issue("WARNING", "RETENTION_MAP", "Each map row needs a frame, sentence number, logic, visible action and retention purpose.")
    if map_rows and mapped != set(range(1, len(sentences) + 1)):
        issue("WARNING", "SENTENCE_COVERAGE", "Give every spoken sentence a concrete visual action in the retention map.")
    elif args.strict and not map_rows:
        issue("ERROR", "RETENTION_MAP", "Fill the Beat & Retention Map for an episode in production.")
    rehook_edges = sorted({0, *rehooks, last_map_frame})
    longest_rehook_gap = max((b - a for a, b in zip(rehook_edges, rehook_edges[1:])), default=0)
    if longest_rehook_gap > 300:
        issue("WARNING", "REHOOK_GAP", f"{longest_rehook_gap / 30:.1f}s between documented re-hooks or payoff. Aim for 6–10s.")

    hook_field = re.search(r"^Hook word:[ \t]*(.+)$", beat_map, re.M | re.I)
    hook = _words_in(hook_field[1]) if hook_field and not _unfilled(hook_field[1]) else []
    hook_index = _phrase_index(opener, hook)
    if hook and (hook_index is None or len(hook) > 3):
        issue("ERROR", "HOOK_WORD", "Choose one to three contiguous words from the opening premise.")
    elif args.strict and not hook:
        issue("ERROR", "HOOK_WORD", "Identify the first meaningful consequence cue with Hook word.")
    twist_field = re.search(r"^Twist silence:[ \t]*(\d+(?:\.\d+)?)\s*\.\.\s*(\d+(?:\.\d+)?)\s*$", beat_map, re.M | re.I)
    twist = tuple(map(float, twist_field.groups())) if twist_field else None
    if twist and twist[1] <= twist[0] + 0.04:
        issue("ERROR", "TWIST_SILENCE", "The planned twist silence must last longer than 0.04s.")
    elif args.strict and not twist:
        issue("ERROR", "TWIST_SILENCE", "Record the earned reveal's silence window in seconds.")

    if args.lore_md:
        try:
            lore = Path(args.lore_md).read_text(encoding="utf-8-sig")
            for code, message in _lore_findings(lore, narration, require_coverage=args.strict, release_review=args.release):
                issue("ERROR", code, message)
        except OSError as exc:
            issue("ERROR", "LORE_FILE", str(exc))
    elif args.strict:
        issue("ERROR", "LORE_REQUIRED", "Strict script review requires --lore-md and complete claim coverage.")

    windows: list[tuple[float, float]] = []
    if args.cues_json:
        try:
            windows = _twist_windows(_read_qa_json(args.cues_json))
            if twist and not any(math.isclose(twist[0], a, abs_tol=0.001) and math.isclose(twist[1], b, abs_tol=0.001)
                                 for a, b in windows):
                issue("ERROR", "TWIST_CUES_MISMATCH", "The script's twist silence does not match audio_cues.json.")
        except (OSError, ValueError, TypeError, AttributeError) as exc:
            issue("ERROR", "CUES_FILE", str(exc))

    voice = None
    if args.words_json:
        try:
            cast_names = [row[0].strip(" `*") for row in cast_rows]
            # A spoken surname or given name still needs coverage when the cast row uses the full name.
            critical = [*cast_names, *(part for label in cast_names for part in label.split()), " ".join(hook)]
            voice = _aligned_voice_metrics(_read_qa_json(args.words_json), windows, opener, hook,
                                           narration=words, critical=list(dict.fromkeys(critical)))
            if args.strict and voice["token_coverage"] < 0.98:
                issue("ERROR", "TOKEN_COVERAGE", f"Only {voice['token_coverage']:.1%} of normalized narration tokens align. Require at least 98%.")
            if args.strict and voice["missing_critical_phrases"]:
                issue("ERROR", "CRITICAL_COVERAGE", "Unaligned cast or hook words: " + ", ".join(voice["missing_critical_phrases"]))
            if args.strict and voice["unexplained_trailing_silence_s"] > _MAX_VOICE_PAUSE_SECONDS:
                issue("ERROR", "TRAILING_SILENCE", f"{voice['unexplained_trailing_silence_s']:.2f}s of unexplained trailing silence.")
            if voice["duration_s"] > 65.0:
                issue("ERROR", "VOICE_DURATION", "Aligned audio exceeds the 65.0s production limit.")
            if twist and not 0 <= twist[0] < twist[1] <= voice["duration_s"]:
                issue("ERROR", "TWIST_SILENCE", "The planned twist silence extends beyond the aligned timeline.")
            if voice["first_word_s"] > _HOOK_SECONDS or (voice["hook_word_start_s"] or 0) > _HOOK_SECONDS:
                issue("ERROR", "TIME_TO_HOOK", "The aligned opener or its consequence cue starts after 2.8s.")
            elif hook and voice["hook_word_start_s"] is None:
                issue("WARNING", "UNALIGNED_HOOK", "The declared hook word was not found in the aligned opening.")
            if voice["dead_air"]:
                issue("WARNING", "DEAD_AIR", f"{len(voice['dead_air'])} word gaps exceed 0.38s outside intentional silence.")
        except (OSError, ValueError, TypeError, AttributeError, KeyError) as exc:
            issue("ERROR", "WORDS_FILE", str(exc))
    estimate = len(words) / _DRAFT_WORDS_PER_SECOND
    hook_estimate = hook_index / _ARTICULATION_WORDS_PER_SECOND if hook_index is not None else None
    if not args.words_json and hook_estimate is not None and hook_estimate > _HOOK_SECONDS:
        issue("WARNING", "DRAFT_HOOK_TIME", "The declared hook cue may land after 2.8s at the draft articulation rate.")

    pacing = None
    if args.plan_md:
        plan = Path(args.plan_md)
        aligned = Path(args.words_json) if args.words_json else plan.parent / "voice" / "words.json"
        blueprint = _blueprint_report(plan, aligned if args.words_json or aligned.is_file() else None)
        for message in blueprint["issues"]:
            issue("ERROR", "PLAN_BLUEPRINT", message)
        if not blueprint["issues"]:
            visual = [(s["a"], "plan_cut") for s in blueprint["shots"] if s["a"] > 0]
            visual += [(cue["action_frame"], "plan_action") for s in blueprint["shots"] for cue in s["anchors"]]
            pacing = _visual_pacing(visual, 30, blueprint["total_frames"])
            for message in pacing["issues"]:
                issue("ERROR", "PLAN_PACING", message)

    errors = sum(i["severity"] == "ERROR" for i in issues)
    warnings = len(issues) - errors
    passed = not (errors or (args.strict and warnings))
    report = {
        "overall_status": "PASS" if passed else "FAIL", "strict": args.strict,
        "word_count": len(words), "estimated_duration_s": round(estimate, 2),
        "estimated_voiced_run_s": [round(len(words) / rate, 2) for rate in (4.1, 3.3)],
        "in_word_target": 150 <= len(words) <= 175, "in_duration_target": 52 <= (voice["duration_s"] if voice else estimate) <= 62,
        "opening_word_count": len(opener), "hook_word": " ".join(hook) or None,
        "estimated_hook_word_s": round(hook_estimate, 3) if hook_estimate is not None else None,
        "sentence_word_counts": lengths, "longest_clause_words": longest_clause,
        "estimated_syllables": _estimated_syllables(words),
        "rehook_frames": sorted(rehooks), "longest_rehook_gap_frames": longest_rehook_gap,
        "locked_cast": [r[0].strip(" `*") for r in cast_rows],
        "voice": voice, "plan_pacing": pacing, "warnings_count": warnings, "errors_count": errors,
        "issues": issues,
    }
    write_json(Path(args.output), report)
    print(f"Script check {report['overall_status']} ({len(words)} words, {errors} errors, {warnings} warnings). Report: {args.output}")
    if not passed:
        sys.exit(1)


def _visual_pacing(events: list[tuple[int, str]], fps: int, total_frames: int | None) -> dict[str, Any]:
    hook_end = math.floor(_HOOK_SECONDS * fps + 1e-9)
    limit = math.floor(_MAX_VISUAL_GAP_SECONDS * fps)
    sources: dict[int, set[str]] = {}
    issues = []
    for f, source in events:
        if f < 0 or (total_frames is not None and f >= total_frames):
            issues.append(f"{source} frame {f} is outside the timeline.")
        else:
            sources.setdefault(f, set()).add(source)
    frames = sorted(sources)
    hook = [f for f in frames if f <= hook_end]
    if len(hook) < 2:
        issues.append(f"Opening has {len(hook)} distinct visual frames (needs 2 in f0..f{hook_end}).")
    edges = sorted({0, *frames, *([total_frames] if total_frames is not None else [])})
    gaps = [{"start_frame": a, "end_frame": b, "frames": b - a} for a, b in zip(edges, edges[1:])]
    longest = max(gaps, key=lambda gap: gap["frames"], default=None)
    if longest and longest["frames"] > limit:
        issues.append(f"Visual gap f{longest['start_frame']}..f{longest['end_frame']} "
                      f"is {longest['frames']}f (limit {limit}f).")
    return {
        "status": "FAIL" if issues else "PASS", "total_frames": total_frames,
        "hook_window_end_frame": hook_end, "hook_event_count": len(hook), "hook_event_frames": hook,
        "events": [{"frame": f, "sources": sorted(sources[f])} for f in frames],
        "max_gap_frames": longest["frames"] if longest else 0, "max_gap": longest,
        "max_allowed_gap_frames": limit, "issues": issues,
    }


def _event_frame(value: Any) -> int:
    if type(value) is not int:
        raise ValueError(f"visual event needs an integer frame, got {value!r}")
    return value


def _visual_events(rows: Any, source: str) -> list[tuple[int, str]]:
    if not isinstance(rows, list):
        raise ValueError(f"{source} must be an array")
    return [
        (_event_frame(row.get("f", row.get("frame", row.get("impact_frame"))) if isinstance(row, dict) else row), source)
        for row in rows
    ]


def _shot_pacing(raw: Any, source: str, fps: int) -> tuple[list[tuple[int, str]], int | None]:
    meta = raw if isinstance(raw, dict) else {}
    if "fps" in meta and meta["fps"] != fps:
        raise ValueError(f"{source} FPS {meta['fps']} differs from --fps {fps}")
    shots = meta.get("shots", raw if isinstance(raw, list) else [])
    if not isinstance(shots, list) or not shots:
        raise ValueError(f"{source} requires a nonempty shots array")
    starts = [_event_frame(s["a"]) for s in shots]
    ends = [_event_frame(s["b"]) for s in shots]
    if any(a < 0 or a >= b for a, b in zip(starts, ends)):
        raise ValueError(f"{source} has an invalid shot range")
    total = _event_frame(meta.get("total_frames", meta.get("total", max(ends))))
    if total < max(ends):
        raise ValueError(f"{source} has a shot beyond its declared timeline")
    events = [(f, source) for f in starts if f > 0]
    events += _visual_events(meta.get("visual_events", []), source + "_visual")
    return events, total


def _collect_pacing(args: argparse.Namespace, beats_raw: Any, beats: list[dict[str, Any]], words_raw: Any) -> dict[str, Any]:
    # Word beats are timing anchors, not independently observed visual events.
    events: list[tuple[int, str]] = []
    meta = beats_raw if isinstance(beats_raw, dict) else {}
    events += _visual_events(meta.get("visual_events", []), "visual_event")
    total = _event_frame(meta["total_frames"]) if "total_frames" in meta else None
    if args.shots_json:
        shots_events, shots_total = _shot_pacing(_read_qa_json(args.shots_json), "shots_json", args.fps)
        events += shots_events
        if total is not None and total != shots_total:
            raise ValueError(f"shots.json total {shots_total}f differs from beats.json total {total}f.")
        total = shots_total
    if args.story_ts:
        story = Path(args.story_ts).resolve()
        if not story.is_file():
            raise ValueError(f"story.ts not found: {story}")
        if not args.remotion_root and len(story.parents) < 4:
            raise ValueError("Use --remotion-root for a story outside src/videos/<slug>.")
        root = Path(args.remotion_root).resolve() if args.remotion_root else story.parents[3]
        data = _eval_story_cam_samples(story, root, pacing=True)
        story_events, story_total = _shot_pacing(data, "story_shot", args.fps)
        events += story_events
        events += _visual_events(data["impacts"], "story_impact")
        if total is not None and total != story_total:
            raise ValueError(f"story.ts total {story_total}f differs from the JSON timeline total {total}f.")
        total = story_total
    if total is None:
        if isinstance(words_raw, dict) and "total_frames" in words_raw and words_raw.get("fps", args.fps) == args.fps:
            total = _event_frame(words_raw["total_frames"])
        else:
            words = _normalized_aligned_words(words_raw)
            end_times = [float(w["end"]) for w in words if "end" in w]
            if isinstance(words_raw, dict) and "duration_s" in words_raw:
                end_times.append(float(words_raw["duration_s"]))
            if end_times:
                total = math.ceil(max(end_times) * args.fps)
    if total is not None and total <= 0:
        raise ValueError("pacing timeline must have a positive total frame count")
    return _visual_pacing(events, args.fps, total)


def cmd_check_beats(args: argparse.Namespace) -> None:
    words_path = Path(args.words_json).resolve()
    beats_path = Path(args.beats_json).resolve()
    if not words_path.exists():
        fail(f"Words JSON not found: {words_path}")
    if not beats_path.exists():
        fail(f"Beats JSON not found: {beats_path}")

    fps = int(args.fps)
    if fps <= 0:
        fail("--fps must be positive")
    words_raw = _read_qa_json(str(words_path))
    words = _normalized_aligned_words(words_raw)
    beats_raw = _read_qa_json(str(beats_path))
    beats = beats_raw if isinstance(beats_raw, list) else beats_raw.get("beats", [])

    results: list[dict[str, Any]] = []
    late_count = 0
    first_delta, last_delta = (-3, 1) if args.release else (-6, 2)
    for b in beats:
        name = b.get("name", "beat")
        v_frame = int(b.get("frame", b.get("impact_frame", 0)))
        raw_kw = str(b.get("keyword") or b.get("word") or b.get("text") or "")
        occ = int(b.get("occurrence", 1))
        matches = _phrase_times(words, raw_kw)
        if not 1 <= occ <= len(matches):
            results.append({"name": name, "keyword": raw_kw, "status": "MISSING_WORD"})
            late_count += 1
            continue
        w_frame = round(matches[occ - 1][0] * fps)
        delta = v_frame - w_frame  # Negative values anticipate the beat.
        if first_delta <= delta <= last_delta:
            st = "PASS"
        elif delta > last_delta:
            st = "LATE_VISUAL"
            late_count += 1
        else:
            st = "EARLY_VISUAL" if args.release else "EARLY_WARNING"
            late_count += int(args.release)
        results.append(
            {
                "name": name,
                "keyword": raw_kw,
                "visual_frame": v_frame,
                "word_frame": w_frame,
                "delta_frames": delta,
                "status": st,
            }
        )

    report = {
        "fps": fps,
        "overall_status": "PASS" if late_count == 0 else "FAIL",
        "issues_count": late_count,
        "beats": results,
    }
    if args.check_pacing or args.story_ts or args.shots_json or (isinstance(beats_raw, dict) and "visual_events" in beats_raw):
        try:
            pacing = _collect_pacing(args, beats_raw, beats, words_raw)
        except (OSError, ValueError, TypeError, KeyError) as exc:
            pacing = {"status": "FAIL", "issues": [str(exc)]}
        report["pacing"] = pacing
        if pacing["issues"]:
            report["overall_status"] = "FAIL"
            report["issues_count"] += len(pacing["issues"])
    if args.release:
        try:
            if not args.video or not args.hook_review:
                raise FileNotFoundError("Release beat review needs an encoded candidate and opening review")
            if not results:
                raise ValueError("No aligned word beats supplied")
            report["opening_evidence"] = _verify_opening(Path(args.video), Path(args.hook_review), fps)
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as exc:
            if report["overall_status"] != "FAIL":
                report["overall_status"] = "INCOMPLETE" if isinstance(exc, FileNotFoundError) else "FAIL"
            report["opening_issue"] = str(exc)
            report["issues_count"] += 1
    write_json(Path(args.output).resolve(), report)
    pacing_label = f", visual pacing {report['pacing']['status']}" if "pacing" in report else ""
    print(f"Beat-sync check {report['overall_status']} ({late_count} late/missing beats{pacing_label}). Report written to: {args.output}")
    if report["overall_status"] != "PASS" and not args.warn_only:
        sys.exit(1)


def _verify_opening(video: Path, review_path: Path, fps: int) -> dict:
    review = release.read_json(review_path)
    premise = review["premise"]
    events = review["events"]
    if not isinstance(events, list) or len(events) < 2 or not str(review.get("reviewer") or "").strip():
        raise ValueError("Opening review requires a reviewer and two distinct observed events")
    if type(premise.get("frame")) is not int or not 0 <= premise["frame"] < fps or _unfilled(premise.get("observation", "")):
        raise ValueError("Opening review needs a readable premise observed in the first second")
    event_frames = []
    observations = set()
    frame_indices = {premise["frame"]}
    for event in events:
        before, frame = event["before"], event["frame"]
        observation = event["observation"].strip()
        if (type(before) is not int or type(frame) is not int or not 0 <= before < frame < math.ceil(2.8 * fps)
                or _unfilled(observation) or observation.casefold() in observations or frame in event_frames):
            raise ValueError("Each opening event needs a distinct before/after frame and concrete observed action by 2.8s")
        region = event.get("region", [0, 0, 1, 1])
        if (not isinstance(region, list) or len(region) != 4
                or any(type(v) not in (int, float) or not math.isfinite(v) for v in region)
                or not 0 <= region[0] < region[2] <= 1 or not 0 <= region[1] < region[3] <= 1
                or (region[2] - region[0]) * (region[3] - region[1]) < 0.01):
            raise ValueError("Opening event region needs normalized [left, top, right, bottom] and at least 1% of the image")
        event_frames.append(frame)
        observations.add(observation.casefold())
        frame_indices.update((before, frame))
    selected = sorted(frame_indices)
    expr = "+".join(f"eq(n,{i})" for i in selected)
    width, height = 144, 256
    pixels = subprocess.run(["ffmpeg", "-xerror", "-v", "error", "-i", str(video), "-an", "-vf",
                             f"select='{expr}',scale={width}:{height}:flags=area", "-frames:v", str(len(selected)),
                             "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                            capture_output=True, check=True).stdout
    size = width * height * 3
    if len(pixels) != len(selected) * size:
        raise ValueError("Encoded video is missing opening review frames")
    pictures = {f: pixels[i * size:(i + 1) * size] for i, f in enumerate(selected)}
    luma = sum(pictures[premise["frame"]]) / size
    if not 10 < luma < 238:
        raise ValueError("The reviewed opening premise is black or white in the actual encode")
    deltas = {}
    for event in events:
        x0, y0, x1, y1 = event.get("region", [0, 0, 1, 1])
        x0, y0, x1, y1 = math.floor(x0 * width), math.floor(y0 * height), math.ceil(x1 * width), math.ceil(y1 * height)
        before, after = pictures[event["before"]], pictures[event["frame"]]
        diff = 0
        for y in range(y0, y1):
            a, b = (y * width + x0) * 3, (y * width + x1) * 3
            diff += sum(abs(p - q) for p, q in zip(before[a:b], after[a:b]))
        deltas[event["frame"]] = diff / ((x1 - x0) * (y1 - y0) * 3)
    if any(delta < 1.5 for delta in deltas.values()):
        raise ValueError("An opening event has no measurable image change in the actual encoded frames")
    return {"video_sha256": release.content_hash(video), "premise": premise, "events": events,
            "event_mean_rgb_deltas": deltas, "reviewer": review["reviewer"]}


# ---------------------------------------------------------------------------
# 11. check-camera (Anti-Tripod Cinema Camera Velocity & Burst Auditor!)
# ---------------------------------------------------------------------------
def _eval_story_cam_samples(story_ts: Path, remotion_root: Path, *, framing: bool = False, pacing: bool = False,
                            scene: bool = False, aspect: float = 9 / 16, determinism: bool = False) -> dict[str, Any]:
    """Evaluate the episode module with the workspace's esbuild."""
    node_bin = shutil.which("node")
    if not node_bin:
        fail("Node.js not found on PATH (required to evaluate story.ts).")

    js_probe = r"""
const path = require("path");
const { createRequire } = require("module");
const { createHash } = require("crypto");
const fs = require("node:fs/promises");
const remotionRoot = process.argv[1];
const storyTs = process.argv[2];
const mode = process.argv[3];
const determinism = mode === "determinism";
const scene = mode === "scene" || determinism;
const framing = mode === "framing" || scene;
const req = createRequire(path.join(remotionRoot, "package.json"));
let esbuild;
try { esbuild = req("esbuild"); } catch (e) {
  throw new Error("Could not resolve esbuild from " + remotionRoot + ": " + e.message);
}
const built = esbuild.buildSync({
  ...(scene ? {stdin: {contents:
    'export * from ' + JSON.stringify(storyTs) + '; export {createSceneFramingSampler} from "./world"; ' +
    'export {CAPTION_LAYOUT} from "./caption_layout"; export {SUBTITLE_CHUNKS} from "./subtitles_data";',
    sourcefile: 'scene-probe.ts', resolveDir: path.dirname(storyTs), loader: 'ts'}} : {entryPoints: [storyTs]}),
  bundle: true,
  nodePaths: [path.join(remotionRoot, "node_modules")],
  platform: "node",
  format: "cjs",
  write: false,
  logLevel: "silent",
});
const code = built.outputFiles[0].text;
const mod = { exports: {} };
const fn = new Function("exports", "require", "module", "__filename", "__dirname", code);
console.log = (...args) => console.error(...args);
fn(mod.exports, req, mod, storyTs, path.dirname(storyTs));
const exp = mod.exports;
const fps = Number(exp.FPS || 30);
const shots = Array.isArray(exp.SHOTS) ? exp.SHOTS : [];
const total = Number(exp.TOTAL || (shots.length ? shots[shots.length - 1].b : 0));
if (mode === "pacing") {
  process.stdout.write(JSON.stringify({
    fps, total, shots: shots.map(({ a, b }) => ({ a, b })),
    visual_events: exp.VISUAL_BEATS ?? [],
    impacts: exp.IMPACT_FRAMES ?? [],
  }));
} else {
if (!Number.isInteger(total) || total < 1 || !shots.length || typeof exp.camAt !== "function") {
  throw new Error("story.ts must export nonempty SHOTS and camAt(id, f); TOTAL defaults to the last shot's b");
}
const byId = new Map(shots.map((s) => [s.id, s]));
if (framing && (byId.size !== shots.length || shots.some((s) =>
  (typeof s.id !== "number" && typeof s.id !== "string") ||
  !Number.isInteger(s.a) || !Number.isInteger(s.b) || s.a < 0 || s.b > total || s.a >= s.b ||
  (s.near !== undefined && !(s.near > 0)) ||
  (s.far !== undefined && !(s.far > (s.near ?? 0.12)))
))) throw new Error("SHOTS must have unique IDs, integer ranges within TOTAL, and valid optional near/far planes");
function at(track, shot, f) {
  const value = typeof track === "function" ? track(shot.id, f) : track?.[shot.id] ?? track?.[shot.name];
  const records = typeof value === "function" ? value(f) : value ?? [];
  if (!Array.isArray(records) || records.some((item) => !item || typeof item !== "object" || typeof item.name !== "string")) {
    throw new Error("Invalid framing track for shot " + shot.id + " at " + f + ": expected named records");
  }
  return records;
}
const samples = [];
function clock(f) { return typeof exp.framingFrameAt === "function" ? exp.framingFrameAt(f) : f; }
function activeLayerIds(f) {
  return exp.layersAt(f).filter((layer) => layer.alpha > 0).map((layer) => layer.id);
}
async function makeSamplers() {
  if (typeof exp.createSceneFramingSampler !== "function" || typeof exp.layersAt !== "function") {
    throw new Error("Scene evidence requires createSceneFramingSampler and layersAt");
  }
  const aspect = Number(process.argv[4]);
  const count = Math.max(...Array.from({length: total}, (_, f) => activeLayerIds(f).length));
  const publicRoot = await fs.realpath(path.join(remotionRoot, "public"));
  async function readAsset(file) {
    const target = await fs.realpath(path.resolve(publicRoot, file));
    const relative = path.relative(publicRoot, target);
    if (!relative || relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
      throw new Error("Scene asset is outside public/: " + file);
    }
    const bytes = await fs.readFile(target);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  }
  return Promise.all(Array.from({length: count}, () => exp.createSceneFramingSampler(aspect, readAsset)));
}
async function comparePlayback() {
  const sequential = Array.from({length: total}, (_, i) => i);
  const seek = [...sequential];
  let seed = 0x58ccf5e1;
  for (let i = seek.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [seek[i], seek[j]] = [seek[j], seek[i]];
  }
  async function evaluate(order) {
    const samplers = await makeSamplers();
    const result = new Map();
    for (const frame of order) {
      const values = activeLayerIds(frame).map((id, t) => samplers[t](id, clock(frame), frame, true));
      if (!values.length || values.some((v) => !Array.isArray(v.state) || v.state.length === 0)) {
        throw new Error("Missing rendered playback state at " + frame);
      }
      result.set(frame, createHash("sha256").update(JSON.stringify(values)).digest("hex"));
    }
    return result;
  }
  const baseline = await evaluate(sequential);
  const random = await evaluate(seek);
  const workerMismatch = [];
  for (let t = 0; t < 4; t++) {
    const worker = await evaluate(sequential.filter((f) => f % 4 === t));
    for (const [f, hash] of worker) if (baseline.get(f) !== hash) workerMismatch.push(f);
  }
  process.stdout.write(JSON.stringify({frames: total, checked_partitions: 4,
    sequential_sha256: createHash("sha256").update([...baseline.values()].join("")).digest("hex"),
    divergent_seek_frames: sequential.filter((f) => baseline.get(f) !== random.get(f)),
    divergent_partition_frames: workerMismatch.sort((a, b) => a - b)}));
}
async function collect() {
if (determinism) { await comparePlayback(); return; }
const samplers = scene ? await makeSamplers() : null;
for (let f = 0; f < total; f++) {
  const s = typeof exp.shotAt === "function"
    ? exp.shotAt(f)
    : shots.find((q) => f >= q.a && f < q.b);
  if (framing && (!s || f < s.a || f >= s.b)) throw new Error("No primary SHOTS range at frame " + f);
  const visible = framing && typeof exp.layersAt === "function"
    ? exp.layersAt(f).filter((layer) => layer.alpha > 0).map((layer) => layer.id)
    : [s?.id ?? shots[shots.length - 1].id];
  if (!visible.length) throw new Error("No visible shot layer at frame " + f);
  const animF = clock(f);
  for (const [i, sid] of [...new Set(visible)].entries()) {
    const shot = byId.get(sid);
    if (!shot) throw new Error("Unknown active shot " + sid + " at frame " + f);
    const c = exp.camAt(sid, animF, f);
    const sample = { f, sid, pos: c.pos, look: c.look, fov: c.fov ?? 40, roll: c.roll ?? 0 };
    if (samplers) {
      const actual = samplers[i](sid, animF, f);
      Object.assign(sample, actual.camera, {targets: actual.targets, occluders: actual.occluders, grips: actual.grips ?? []});
    } else if (framing) {
      sample.targets = at(exp.FRAMING_TARGETS, shot, animF);
      sample.occluders = at(exp.OCCLUDERS, shot, animF);
    }
    samples.push(sample);
  }
}
process.stdout.write(JSON.stringify({
  fps, total, shots: shots.map((s) => ({
    id: s.id, name: s.name || String(s.id), a: s.a, b: s.b,
    shot_type: s.shot_type ?? s.shotType, near: s.near, far: s.far,
    xfade: framing ? exp.XFADE?.[s.id] ?? 0 : undefined,
    camera_keys: framing && typeof exp.cameraKeysForShot === "function" ? exp.cameraKeysForShot(s.id) : undefined,
  })),
  hasTargets: scene || exp.FRAMING_TARGETS != null, hasOccluders: scene || exp.OCCLUDERS != null, samples,
  grip_ledger: scene ? (exp.GRIP_LEDGER ?? exp.gripLedger ?? null) : undefined,
  deliberate_holds: !determinism ? (exp.DELIBERATE_HOLDS ?? exp.deliberateHolds ?? null) : undefined,
  caption_layout: exp.CAPTION_LAYOUT, caption_chunks: exp.SUBTITLE_CHUNKS,
}));
}
collect().catch((err) => { process.stderr.write(String(err.stack ?? err)); process.exitCode = 1; });
}
"""
    proc = subprocess.run(
        [node_bin, "-e", js_probe, str(remotion_root), str(story_ts), "determinism" if determinism else "pacing" if pacing else "scene" if scene else "framing" if framing else "motion", str(aspect)],
        capture_output=True, encoding="utf-8",
    )
    if proc.returncode != 0:
        detail = proc.stderr.strip() or proc.stdout.strip()
        if pacing or scene or determinism:
            raise ValueError(f"Failed evaluating {'scene state' if scene or determinism else 'story.ts visual events'}:\n{detail}")
        fail(f"Failed evaluating story.ts cameras:\n{detail}")
    return json.loads(proc.stdout)


def cmd_check_determinism(args: argparse.Namespace) -> None:
    try:
        state = _eval_story_cam_samples(Path(args.story_ts).resolve(), Path(args.remotion_root).resolve(), determinism=True)
        state["overall_status"] = "FAIL" if state["divergent_seek_frames"] or state["divergent_partition_frames"] else "PASS"
    except (OSError, ValueError, TypeError, KeyError) as exc:
        state = {"overall_status": "INCOMPLETE", "missing_evidence": [str(exc)]}
    write_json(Path(args.output), state)
    print(f"Playback state {state['overall_status']}. Report: {args.output}")
    if state["overall_status"] != "PASS":
        sys.exit(1)


def _finite_number(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(float(value)):
        raise ValueError(f"Non-finite or missing numeric field: {label}")
    return float(value)


def _finite_vec3(value: Any, label: str) -> list[float]:
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise ValueError(f"Expected length-3 vector for {label}")
    return [_finite_number(value[i], f"{label}[{i}]") for i in range(3)]


def _project_world_to_pixel(cam: dict[str, Any], world_pos: list[float], width: int, height: int) -> tuple[int, int]:
    """Project a 3D world coordinate through camera pos/look/fov/roll into clamped image pixel coordinates."""
    pos = [float(v) for v in cam.get("pos", [0.0, 1.2, 3.0])]
    look = [float(v) for v in cam.get("look", [0.0, 1.0, 0.0])]
    fov_deg = float(cam.get("fov", 40.0))
    roll_deg = float(cam.get("roll", 0.0))
    fwd = _vec_norm(_vec_sub(look, pos))
    up_ref = [0.0, 0.0, 1.0] if abs(fwd[1]) > 0.98 else [0.0, 1.0, 0.0]
    right0 = _vec_norm(_vec_cross(fwd, up_ref))
    up0 = _vec_norm(_vec_cross(right0, fwd))
    rad = math.radians(roll_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    right = [right0[i] * ca + up0[i] * sa for i in range(3)]
    up = [up0[i] * ca - right0[i] * sa for i in range(3)]
    rel = _vec_sub([float(v) for v in world_pos], pos)
    dz = max(0.05, _vec_dot(rel, fwd))
    dx = _vec_dot(rel, right)
    dy = _vec_dot(rel, up)
    tan_y = max(1e-5, math.tan(math.radians(fov_deg * 0.5)))
    tan_x = tan_y * (width / max(1, height))
    ndc_x = dx / (dz * tan_x)
    ndc_y = dy / (dz * tan_y)
    px = max(0, min(width - 1, int(round((ndc_x * 0.5 + 0.5) * width))))
    py = max(0, min(height - 1, int(round((0.5 - ndc_y * 0.5) * height))))
    return px, py


def _export_grip_crop_proofs(
    remotion_root: Path,
    samples: list[dict[str, Any]],
    transfer_proofs: list[dict[str, Any]],
    failures: list[dict[str, Any]],
    out_dir: Path,
    video: str = "",
    composition: str = "",
    gl: str = "angle",
    fps: int = 30,
    crop_size: int = 512,
) -> list[dict[str, Any]]:
    """Export native crops + side-by-side [f-1 | f | f+1] strips centered on transfer/failing grip sockets."""
    from PIL import Image

    if not video and not composition:
        fail("--export-crops-dir requires --video or --composition")
    vid_path = Path(video).resolve() if video else None
    if vid_path is not None and not vid_path.is_file():
        fail(f"Video not found for --export-crops-dir: {vid_path}")
    npx_bin = None
    if vid_path is None:
        npx_bin = shutil.which("npx") or shutil.which("npx.cmd")
        if not npx_bin:
            fail("npx not found on PATH for --export-crops-dir with --composition")

    by_frame: dict[int, dict[str, Any]] = {}
    for s in samples:
        by_frame.setdefault(int(s.get("f", 0)), s)
    max_frame = max(by_frame) if by_frame else 0

    events: list[tuple[str, int]] = []
    seen_ev: set[tuple[str, int]] = set()
    for tp in transfer_proofs:
        key = (str(tp["grip_id"]), int(tp["frame"]))
        if key not in seen_ev:
            seen_ev.add(key)
            events.append(key)
    for fail_row in failures:
        if fail_row.get("frame") is None:
            continue
        key = (str(fail_row.get("grip_id") or "grip"), int(fail_row["frame"]))
        if key not in seen_ev:
            seen_ev.add(key)
            events.append(key)
        if len(events) >= 12:
            break
    if not events:
        for s in samples:
            for g in s.get("grips") or []:
                if isinstance(g, dict) and g.get("owner") in {"hand", "world"} and g.get("id"):
                    events.append((str(g["id"]), int(s.get("f", 0))))
                    break
            if events:
                break
    if not events:
        return []

    out_dir.mkdir(parents=True, exist_ok=True)
    proofs: list[dict[str, Any]] = []
    frame_cache: dict[int, Path] = {}

    with tempfile.TemporaryDirectory(prefix="voidmetric_grip_frames_") as tmp:
        tmp_dir = Path(tmp)

        def render_full_frame(idx: int) -> Path:
            if idx in frame_cache:
                return frame_cache[idx]
            full_png = tmp_dir / f"full_{idx:06d}.png"
            if vid_path is not None:
                proc = subprocess.run([
                    "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                    "-ss", f"{idx / max(1, fps):.6f}", "-i", str(vid_path), "-frames:v", "1", str(full_png),
                ], capture_output=True, text=True)
                if proc.returncode != 0 or not full_png.is_file():
                    fail(f"FFmpeg frame extraction failed at frame {idx}: {proc.stderr[-300:]}")
            else:
                proc = subprocess.run([
                    str(npx_bin), "remotion", "still", composition, str(full_png),
                    "--frame", str(idx), "--image-format", "png", "--gl", gl, "--concurrency", "1",
                ], cwd=str(remotion_root), capture_output=True, text=True)
                if proc.returncode != 0 or not full_png.is_file():
                    fail(f"Remotion frame still failed at frame {idx}: {(proc.stderr or proc.stdout)[-300:]}")
            frame_cache[idx] = full_png
            return full_png

        for gid, center_f in events[:12]:
            safe_gid = re.sub(r"[^a-zA-Z0-9_-]+", "_", gid).strip("_") or "grip"
            triplet = [max(0, center_f - 1), center_f, min(max_frame, center_f + 1)]
            panel_imgs: list[Image.Image] = []
            frame_entries: list[dict[str, Any]] = []
            for idx in triplet:
                full_png = render_full_frame(idx)
                with Image.open(full_png) as img:
                    rgb = img.convert("RGB")
                    w_px, h_px = rgb.size
                    samp = by_frame.get(idx) or by_frame.get(center_f) or {}
                    g_match = next((g for g in samp.get("grips") or [] if isinstance(g, dict) and g.get("id") == gid), None)
                    wpos = g_match.get("worldPos") if isinstance(g_match, dict) else None
                    if isinstance(wpos, list) and len(wpos) == 3:
                        cx, cy = _project_world_to_pixel(samp, wpos, w_px, h_px)
                    else:
                        cx, cy = w_px // 2, h_px // 2
                    cw = min(crop_size, w_px)
                    ch = min(crop_size, h_px)
                    x0 = max(0, min(w_px - cw, cx - cw // 2))
                    y0 = max(0, min(h_px - ch, cy - ch // 2))
                    crop = rgb.crop((x0, y0, x0 + cw, y0 + ch))
                crop_path = out_dir / f"{safe_gid}_f{idx:06d}.png"
                crop.save(crop_path)
                panel_imgs.append(crop)
                frame_entries.append({
                    "frame": idx,
                    "center_px": [cx, cy],
                    "crop_box": [x0, y0, x0 + cw, y0 + ch],
                    "crop_path": str(crop_path),
                    "crop_sha256": release.content_hash(crop_path),
                })

            strip_w = sum(im.width for im in panel_imgs)
            strip_h = max(im.height for im in panel_imgs)
            strip = Image.new("RGB", (strip_w, strip_h))
            ox = 0
            for im in panel_imgs:
                strip.paste(im, (ox, 0))
                ox += im.width
            strip_path = out_dir / f"{safe_gid}_f{center_f:06d}_strip.png"
            strip.save(strip_path)
            proofs.append({
                "grip_id": gid,
                "frame": center_f,
                "triplet": triplet,
                "strip_path": str(strip_path),
                "strip_sha256": release.content_hash(strip_path),
                "frames": frame_entries,
            })
    return proofs


def cmd_check_grips(args: argparse.Namespace) -> None:
    try:
        scene_data = _eval_story_cam_samples(Path(args.story_ts).resolve(), Path(args.remotion_root).resolve(), scene=True)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        report = {
            "overall_status": "INCOMPLETE",
            "grips_checked": 0,
            "unique_grips": [],
            "frame_samples": 0,
            "transfer_checks": 0,
            "transfer_proofs": [],
            "failed_count": 0,
            "failures": [],
            "missing_evidence": [str(exc)],
        }
        write_json(Path(args.output), report)
        print(f"Grip check INCOMPLETE. Report: {args.output}")
        sys.exit(1)

    ledger = None
    if getattr(args, "ledger", None):
        ledger = release.read_json(Path(args.ledger).resolve())
    elif scene_data.get("grip_ledger") is not None:
        ledger = scene_data["grip_ledger"]

    if args.require_grips and ledger is None:
        report = {
            "overall_status": "INCOMPLETE",
            "note": "Missing independent grip ledger (--ledger or GRIP_LEDGER in story.ts) under --require-grips",
            "grips_checked": 0,
            "active_samples": 0,
            "released_samples": 0,
            "unique_grips": [],
            "frame_samples": len(scene_data.get("samples", [])),
            "transfer_checks": 0,
            "transfer_proofs": [],
            "failed_count": 0,
            "failures": [],
            "missing_evidence": ["Missing independent grip ledger (--ledger or GRIP_LEDGER in story.ts) under --require-grips"],
        }
        write_json(Path(args.output), report)
        print(f"Grip check INCOMPLETE (no ledger). Report: {args.output}")
        sys.exit(1)

    ledger_entries: list[dict[str, Any]] = []
    if ledger is not None:
        raw_entries = ledger.get("intervals", ledger.get("grips", [])) if isinstance(ledger, dict) else ledger
        if not isinstance(raw_entries, list) or not raw_entries:
            fail("Grip ledger must be a non-empty list (or object with intervals/grips array)")
        for idx, entry in enumerate(raw_entries):
            if not isinstance(entry, dict):
                fail(f"Grip ledger entry #{idx + 1} must be an object")
            eid = str(entry.get("id") or "").strip()
            e_owner = str(entry.get("owner") or "").strip()
            a, b = entry.get("a"), entry.get("b")
            if not eid or e_owner not in {"hand", "world", "released", "none"} or type(a) is not int or type(b) is not int or not 0 <= a < b:
                fail(f"Invalid grip ledger entry #{idx + 1}: {entry}")
            ledger_entries.append({**entry, "id": eid, "owner": e_owner, "a": a, "b": b})

    samples = scene_data.get("samples", [])
    grips_checked = 0
    active_count = 0
    released_count = 0
    transfer_checks = 0
    unique_grips: set[str] = set()
    failures: list[dict[str, Any]] = []
    transfer_proofs: list[dict[str, Any]] = []
    prev_by_id: dict[str, tuple[int, str, list[float], list[float], list[float]]] = {}
    observed_by_frame_id: dict[int, dict[str, set[str]]] = {}

    for sample in samples:
        f = int(sample.get("f", 0))
        sid = sample.get("sid")
        seen_in_sample: set[str] = set()
        for g in sample.get("grips") or []:
            grips_checked += 1
            if not isinstance(g, dict):
                failures.append({"frame": f, "shot_id": sid, "grip_id": "", "owner": "", "reasons": ["non_object_grip_sample"]})
                continue
            gid_raw = g.get("id")
            gid = gid_raw.strip() if isinstance(gid_raw, str) else ""
            owner_raw = g.get("owner")
            owner = owner_raw.strip() if isinstance(owner_raw, str) else ""
            reasons = list(g.get("reasons") or [])
            if not gid:
                reasons.append("missing_or_blank_grip_id")
            if owner not in {"hand", "world", "released"}:
                reasons.append(f"invalid_grip_owner:{owner_raw!r}")
            if gid:
                unique_grips.add(gid)
                if gid in seen_in_sample:
                    reasons.append(f"duplicate_grip_id_in_sample:{gid}")
                seen_in_sample.add(gid)
                observed_by_frame_id.setdefault(f, {}).setdefault(gid, set()).add(owner)

            if owner == "released":
                released_count += 1
            elif owner in {"hand", "world"}:
                active_count += 1

            pos_err = axis_deg = roll_deg = math.nan
            signed_axis = signed_roll = math.nan
            guard_clr: float | None = None
            pen_count = -1
            world_pos = [0.0, 0.0, 0.0]
            world_axis_y = [0.0, 1.0, 0.0]
            world_axis_z = [0.0, 0.0, 1.0]

            try:
                pos_err = _finite_number(g.get("posErrorM"), "posErrorM")
                axis_deg = _finite_number(g.get("axisAngleDeg"), "axisAngleDeg")
                roll_deg = _finite_number(g.get("rollAngleDeg"), "rollAngleDeg")
                signed_axis = _finite_number(g.get("signedAxisDeg"), "signedAxisDeg")
                signed_roll = _finite_number(g.get("signedRollDeg"), "signedRollDeg")
                pen_val = g.get("penetrationCount")
                if isinstance(pen_val, bool) or type(pen_val) is not int or pen_val < 0:
                    raise ValueError(f"Invalid penetrationCount: {pen_val!r}")
                pen_count = pen_val
                if "guardClearanceM" in g and g["guardClearanceM"] is not None:
                    guard_clr = _finite_number(g["guardClearanceM"], "guardClearanceM")
                min_guard = _finite_number(g.get("minGuardClearance", 0.035), "minGuardClearance")
                tol_pos = float(args.max_pos_error) if args.max_pos_error is not None else _finite_number(g.get("posToleranceM", 0.01), "posToleranceM")
                tol_ang = float(args.max_angle_deg) if args.max_angle_deg is not None else _finite_number(g.get("angleToleranceDeg", 15.0), "angleToleranceDeg")
                tol_transfer = float(args.max_transfer_jump) if args.max_transfer_jump is not None else _finite_number(g.get("maxTransferJumpM", 0.02), "maxTransferJumpM")
                world_pos = _finite_vec3(g.get("worldPos"), "worldPos")
                world_axis_y = _finite_vec3(g.get("worldAxisY"), "worldAxisY")
                world_axis_z = _finite_vec3(g.get("worldAxisZ"), "worldAxisZ")
                if not isinstance(g.get("pass"), bool):
                    raise ValueError("Missing boolean pass field")
            except ValueError as exc:
                reasons.append(str(exc))
                min_guard, tol_pos, tol_ang, tol_transfer = 0.035, 0.01, 15.0, 0.02

            if owner in {"hand", "world"} and not reasons:
                if pos_err > tol_pos:
                    reasons.append(f"posErrorM={pos_err:.5f} > {tol_pos:.5f}")
                if axis_deg > tol_ang:
                    reasons.append(f"axisAngleDeg={axis_deg:.2f} > {tol_ang:.2f}")
                if roll_deg > tol_ang:
                    reasons.append(f"rollAngleDeg={roll_deg:.2f} > {tol_ang:.2f}")
                if guard_clr is not None and guard_clr < min_guard:
                    reasons.append(f"guardClearanceM={guard_clr:.5f} < {min_guard:.5f}")
                if pen_count > 0:
                    reasons.append(f"penetrationCount={pen_count}")
                if g.get("pass") is not True and not reasons:
                    reasons.append("evaluateGripContact reported pass=false")

            if gid and owner in {"hand", "world", "released"} and math.isfinite(pos_err):
                prev = prev_by_id.get(gid)
                if prev is not None:
                    prev_f, prev_owner, prev_pos, prev_y, prev_z = prev
                    if prev_f + 1 == f and prev_owner != owner and (prev_owner in {"hand", "world"} or owner in {"hand", "world"}):
                        transfer_checks += 1
                        jump = math.dist(prev_pos, world_pos)
                        ny0 = math.sqrt(sum(v * v for v in prev_y)) or 1.0
                        ny1 = math.sqrt(sum(v * v for v in world_axis_y)) or 1.0
                        dot_y = sum((a / ny0) * (b / ny1) for a, b in zip(prev_y, world_axis_y))
                        t_ang_y = math.degrees(math.acos(max(-1.0, min(1.0, dot_y))))
                        nz0 = math.sqrt(sum(v * v for v in prev_z)) or 1.0
                        nz1 = math.sqrt(sum(v * v for v in world_axis_z)) or 1.0
                        dot_z = sum((a / nz0) * (b / nz1) for a, b in zip(prev_z, world_axis_z))
                        t_ang_z = math.degrees(math.acos(max(-1.0, min(1.0, dot_z))))
                        transfer_proofs.append({
                            "frame": f, "prev_frame": prev_f, "grip_id": gid,
                            "from": prev_owner, "to": owner,
                            "jumpM": round(jump, 5), "axisDeg": round(t_ang_y, 3), "rollDeg": round(t_ang_z, 3),
                        })
                        if jump > tol_transfer:
                            reasons.append(f"transfer_discontinuity: jump={jump:.4f}m > {tol_transfer:.4f}m ({prev_owner}->{owner})")
                        if t_ang_y > tol_ang:
                            reasons.append(f"transfer_discontinuity: axisAngle={t_ang_y:.2f}deg > {tol_ang:.2f}deg ({prev_owner}->{owner})")
                        if t_ang_z > tol_ang:
                            reasons.append(f"transfer_discontinuity: rollAngle={t_ang_z:.2f}deg > {tol_ang:.2f}deg ({prev_owner}->{owner})")
                prev_by_id[gid] = (f, owner, world_pos, world_axis_y, world_axis_z)

            if reasons:
                failures.append({
                    "frame": f,
                    "shot_id": sid,
                    "grip_id": gid,
                    "owner": owner,
                    "posErrorM": pos_err if math.isfinite(pos_err) else None,
                    "axisAngleDeg": axis_deg if math.isfinite(axis_deg) else None,
                    "rollAngleDeg": roll_deg if math.isfinite(roll_deg) else None,
                    "signedAxisDeg": signed_axis if math.isfinite(signed_axis) else None,
                    "signedRollDeg": signed_roll if math.isfinite(signed_roll) else None,
                    "guardClearanceM": guard_clr,
                    "penetrationCount": pen_count,
                    "reasons": reasons,
                })

    ledger_none_only = bool(ledger_entries) and all(e["owner"] == "none" for e in ledger_entries)
    for entry in ledger_entries:
        eid, expected_owner = entry["id"], entry["owner"]
        for f in range(entry["a"], entry["b"]):
            obs_owners = observed_by_frame_id.get(f, {}).get(eid)
            if expected_owner == "none":
                if obs_owners and any(o != "released" for o in obs_owners):
                    failures.append({"frame": f, "shot_id": None, "grip_id": eid, "owner": ",".join(sorted(obs_owners)),
                                     "reasons": [f"ledger_expected_none_but_active:{sorted(obs_owners)}"]})
            elif not obs_owners:
                failures.append({"frame": f, "shot_id": None, "grip_id": eid, "owner": "missing",
                                 "reasons": [f"ledger_missing_grip_sample: expected {expected_owner}"]})
            elif expected_owner not in obs_owners:
                failures.append({"frame": f, "shot_id": None, "grip_id": eid, "owner": ",".join(sorted(obs_owners)),
                                 "reasons": [f"ledger_owner_mismatch: expected {expected_owner}, got {sorted(obs_owners)}"]})

    if grips_checked == 0 and not ledger_none_only:
        status = "INCOMPLETE" if args.require_grips else "PASS"
        note = "No grip constraints declared in framingBindings"
    elif args.require_grips and not ledger_none_only and active_count == 0 and not failures:
        failures.append({"frame": None, "shot_id": None, "grip_id": "*", "owner": "released",
                         "reasons": ["all_grips_released_under_require_grips"]})
        status = "FAIL"
        note = "All grip samples reported owner='released' while --require-grips was requested"
    elif failures:
        status = "FAIL"
        note = f"{len(failures)} grip sample(s) failed contact/orientation/ledger checks"
    else:
        status = "PASS"
        note = "Declared ledger confirmed no active grips required" if ledger_none_only else "All declared grip constraints passed"

    report = {
        "overall_status": status,
        "note": note,
        "grips_checked": grips_checked,
        "active_samples": active_count,
        "released_samples": released_count,
        "unique_grips": sorted(unique_grips),
        "frame_samples": len(samples),
        "transfer_checks": transfer_checks,
        "transfer_proofs": transfer_proofs,
        "failed_count": len(failures),
        "failures": failures,
    }
    if getattr(args, "export_crops_dir", ""):
        report["crop_proofs"] = _export_grip_crop_proofs(
            remotion_root=Path(args.remotion_root).resolve(),
            samples=samples,
            transfer_proofs=transfer_proofs,
            failures=failures,
            out_dir=Path(args.export_crops_dir).resolve(),
            video=getattr(args, "video", ""),
            composition=getattr(args, "composition", ""),
            gl=getattr(args, "gl", "angle"),
            fps=int(scene_data.get("fps") or 30),
            crop_size=int(getattr(args, "crop_size", 512)),
        )
    write_json(Path(args.output), report)
    print(f"Grip check {status} (samples={grips_checked}, active={active_count}, transfers={transfer_checks}, failures={len(failures)}). Report: {args.output}")
    if status == "INCOMPLETE" or (status == "FAIL" and not args.warn_only):
        sys.exit(1)


def _parse_parity_ranges(args: argparse.Namespace) -> list[list[int]]:
    raw = str(getattr(args, "frame_ranges", "") or "").strip()
    if raw:
        ranges: list[list[int]] = []
        for token in raw.split(","):
            part = token.strip()
            if not part:
                continue
            m = re.fullmatch(r"(\d+)(?:-(\d+))?", part)
            if not m:
                fail(f"Invalid --frame-ranges item: {part}")
            a, b = int(m[1]), int(m[2] or m[1])
            if a > b:
                fail(f"Invalid inverted frame range {a}-{b}")
            ranges.append([a, b])
        if ranges:
            return ranges
    frames_raw = [int(p.strip()) for p in str(getattr(args, "frames", "0-15")).replace("-", ",").split(",") if p.strip()]
    if not frames_raw:
        return [[0, 15]]
    return [[f, f] for f in sorted(set(frames_raw))]


def cmd_check_worker_parity(args: argparse.Namespace) -> None:
    import numpy as np
    from PIL import Image

    remotion_root = Path(args.remotion_root).resolve()
    ranges = _parse_parity_ranges(args)
    node_bin = shutil.which("node")
    if not node_bin:
        fail("node not found on PATH for real renderFrames() parity check")
    parity_js = Path(__file__).with_name("render_parity.cjs")
    if not parity_js.is_file():
        fail(f"Missing render_parity.cjs: {parity_js}")

    results: list[dict[str, Any]] = []
    divergent: list[dict[str, Any]] = []
    parity_meta: dict[str, Any] = {}
    with tempfile.TemporaryDirectory(prefix="voidmetric_parity_") as tmp:
        tmp_dir = Path(tmp)
        cfg_path = tmp_dir / "parity-config.json"
        rep_path = tmp_dir / "parity-run.json"
        cfg_path.write_text(json.dumps({
            "root": str(remotion_root),
            "composition": args.composition,
            "gl": args.gl,
            "msaa": int(getattr(args, "msaa", 4 if args.gl == "angle" else 2)),
            "workers": int(args.workers),
            "ranges": ranges,
            "outDir": str(tmp_dir),
            "reportPath": str(rep_path),
        }), encoding="utf-8")
        proc = subprocess.run([node_bin, str(parity_js), str(cfg_path)], capture_output=True, text=True)
        if proc.returncode != 0 or not rep_path.is_file():
            fail(f"renderFrames parity run failed: {(proc.stderr or proc.stdout)[-500:]}")
        parity_meta = release.read_json(rep_path)

        for r_idx, (a, b) in enumerate(ranges):
            w1_dir = tmp_dir / f"w1_r{r_idx}"
            wn_dir = tmp_dir / f"wn_r{r_idx}"
            w1_files = sorted(w1_dir.glob("*.png"))
            wn_files = sorted(wn_dir.glob("*.png"))
            if len(w1_files) != (b - a + 1) or len(wn_files) != len(w1_files):
                fail(f"Expected {b - a + 1} PNGs for range {a}-{b}, got w1={len(w1_files)}, wn={len(wn_files)}")
            for p1, pn in zip(w1_files, wn_files):
                m_f = re.search(r"(\d+)\.png$", p1.name)
                f_idx = int(m_f[1]) if m_f else a
                with Image.open(p1) as img1, Image.open(pn) as imgn:
                    a1 = np.asarray(img1.convert("RGBA"))
                    an = np.asarray(imgn.convert("RGBA"))
                same_shape = a1.shape == an.shape
                max_diff = int(np.max(np.abs(a1.astype(np.int16) - an.astype(np.int16)))) if same_shape else 255
                h1 = hashlib.sha256(a1.tobytes()).hexdigest()
                hn = hashlib.sha256(an.tobytes()).hexdigest()
                entry = {
                    "range": [a, b], "frame": f_idx, "shape": list(a1.shape),
                    "w1_pixel_sha256": h1, "wn_pixel_sha256": hn,
                    "max_abs_diff": max_diff, "pass": bool(same_shape and max_diff <= int(args.max_diff)),
                }
                results.append(entry)
                if not entry["pass"]:
                    divergent.append(entry)

    browser_errors = [
        err
        for run in (*parity_meta.get("receipt_w1", []), *parity_meta.get("receipt_wn", []))
        for err in run.get("browser_errors", [])
    ]
    status = "FAIL" if (divergent or browser_errors) else "PASS"
    report = {
        "overall_status": status, "method": "remotion_renderFrames",
        "composition": args.composition, "gl": args.gl,
        "msaa": parity_meta.get("msaa"), "workers": int(args.workers),
        "max_diff": int(args.max_diff), "ranges": ranges,
        "receipt_w1": parity_meta.get("receipt_w1", []),
        "receipt_wn": parity_meta.get("receipt_wn", []),
        "browser_errors": browser_errors,
        "frames": results, "divergent_frames": divergent,
    }
    write_json(Path(args.output).resolve(), report)
    print(f"Worker parity [renderFrames, {args.gl}, w=1 vs w={args.workers}] {status} ({len(results)} frame(s)).")
    if status != "PASS":
        sys.exit(1)


def cmd_doctor(args: argparse.Namespace) -> None:
    checks: dict[str, Any] = {}
    missing_req: list[str] = []

    for exe in ("python", "node", "ffmpeg"):
        path = shutil.which(exe) or (sys.executable if exe == "python" else None)
        checks[exe] = {"ok": bool(path), "path": path or ""}
        if not path:
            missing_req.append(exe)

    for pkg in ("PIL", "numpy"):
        try:
            __import__(pkg)
            checks[f"python_{pkg}"] = {"ok": True}
        except ImportError:
            checks[f"python_{pkg}"] = {"ok": False}
            missing_req.append(f"python:{pkg}")

    starter_pkg = TEMPLATES_DIR / "starter-remotion" / "package.json"
    pinned_validator = ""
    if starter_pkg.is_file():
        data = release.read_json(starter_pkg)
        pinned_validator = str((data.get("devDependencies") or {}).get("gltf-validator") or "")
    checks["gltf_validator_pin"] = {"ok": pinned_validator == "2.0.0-dev.3.10", "version": pinned_validator}
    if not checks["gltf_validator_pin"]["ok"]:
        missing_req.append("gltf-validator==2.0.0-dev.3.10")

    scripts_dir = Path(__file__).resolve().parent
    for helper in ("whatif_cli.py", "release_contract.py", "short_qa.py", "render_episode.cjs", "render_parity.cjs", "verify_gltf.cjs"):
        hp = scripts_dir / helper
        ok = hp.is_file()
        checks[f"script_{helper}"] = {"ok": ok, "path": str(hp)}
        if not ok:
            missing_req.append(helper)

    checks["blender_optional"] = {"ok": bool(shutil.which("blender") or Path(r"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe").is_file())}
    checks["nvidia_smi_optional"] = {"ok": bool(shutil.which("nvidia-smi"))}

    report = {
        "overall_status": "FAIL" if missing_req else "PASS",
        "missing_required": missing_req,
        "checks": checks,
    }
    if getattr(args, "output", ""):
        write_json(Path(args.output).resolve(), report)
    print(f"Voidmetric Doctor {report['overall_status']} (missing={missing_req})")
    if missing_req:
        sys.exit(1)


def cmd_check_ref_pack(args: argparse.Namespace) -> None:
    manifest_path = Path(args.manifest).resolve()
    root = Path(args.remotion_root).resolve() if args.remotion_root else manifest_path.parent.parent.parent
    ref_dir = manifest_path.parent
    failures: list[str] = []
    sources_by_id: dict[str, dict[str, Any]] = {}

    if not manifest_path.is_file():
        failures.append(f"Missing ref_pack manifest: {manifest_path}")
    else:
        data = release.read_json(manifest_path)
        if not isinstance(data, dict) or data.get("schema_version") != 1:
            failures.append("ref_pack/manifest.json requires schema_version 1")
        sources = data.get("sources") if isinstance(data, dict) else None
        if not isinstance(sources, list) or not sources:
            failures.append("ref_pack/manifest.json requires a non-empty sources array")
        else:
            valid_tiers = {"primary_manga", "primary_anime", "databook_official", "editorial_summary"}
            valid_views = {"observed", "inferred", "unavailable"}
            valid_uses = {"link_only", "private_study", "bake_allowed", "release_allowed"}
            for idx, src in enumerate(sources):
                if not isinstance(src, dict):
                    failures.append(f"Source #{idx + 1} must be an object")
                    continue
                sid = str(src.get("id") or "").strip()
                tier = src.get("canon_tier")
                vstatus = src.get("view_status")
                puse = src.get("permitted_use")
                loc = str(src.get("locator") or "").strip()
                if not sid or sid in sources_by_id:
                    failures.append(f"Invalid or duplicate source id at #{idx + 1}: {sid!r}")
                if not loc:
                    failures.append(f"Source '{sid or idx + 1}' missing locator")
                if tier not in valid_tiers:
                    failures.append(f"Source '{sid}' invalid canon_tier: {tier!r}")
                if vstatus not in valid_views:
                    failures.append(f"Source '{sid}' invalid view_status: {vstatus!r}")
                if puse not in valid_uses:
                    failures.append(f"Source '{sid}' invalid permitted_use: {puse!r}")
                sources_by_id[sid] = src

                lpath = src.get("local_path")
                if lpath:
                    if puse == "link_only":
                        failures.append(f"Source '{sid}' has permitted_use='link_only' so local_path is forbidden ({lpath})")
                    elif args.strict_release and puse in {"private_study", "bake_allowed"}:
                        failures.append(f"Source '{sid}' local asset ({lpath}) has permitted_use='{puse}', blocked under --strict-release")
                    try:
                        resolved = release.bundle_path(root, str(lpath))
                        if not resolved.is_file():
                            failures.append(f"Source '{sid}' missing local_path: {lpath}")
                        elif src.get("sha256") and src["sha256"] != release.content_hash(resolved):
                            failures.append(f"Source '{sid}' sha256 mismatch for {lpath}")
                        elif args.strict_release and not src.get("sha256"):
                            failures.append(f"Source '{sid}' missing sha256 under --strict-release")
                    except ValueError as exc:
                        failures.append(f"Source '{sid}' bad local_path: {exc}")

    for bake_views in sorted((ref_dir / "bake").glob("*/views.json")) if (ref_dir / "bake").is_dir() else []:
        bdata = release.read_json(bake_views)
        ids = bdata.get("source_ids") if isinstance(bdata, dict) else None
        if not isinstance(ids, list) or not ids:
            failures.append(f"{bake_views.name} requires non-empty source_ids")
            continue
        for sid in ids:
            src = sources_by_id.get(str(sid))
            if not src:
                failures.append(f"{bake_views}: unknown source_id '{sid}'")
            elif src.get("permitted_use") not in {"bake_allowed", "release_allowed"}:
                failures.append(f"{bake_views}: source '{sid}' has permitted_use='{src.get('permitted_use')}' (must be bake_allowed or release_allowed)")

    for lm_file in sorted((ref_dir / "cast").glob("*/landmarks.json")) if (ref_dir / "cast").is_dir() else []:
        ldata = release.read_json(lm_file)
        if not isinstance(ldata, dict) or ldata.get("schema_version") != 1:
            failures.append(f"{lm_file}: requires schema_version 1")
            continue
        if not str(ldata.get("character_id") or "").strip():
            failures.append(f"{lm_file}: requires non-empty character_id")
        views = ldata.get("views")
        if not isinstance(views, dict):
            failures.append(f"{lm_file}: requires views object (front, three_quarter, profile, back)")
        else:
            for angle in ("front", "three_quarter", "profile", "back"):
                if views.get(angle) not in {"observed", "inferred", "unavailable"}:
                    failures.append(f"{lm_file}: views.{angle} must be 'observed', 'inferred', or 'unavailable'")

    for sock_file in sorted((ref_dir / "props").glob("*/socket.json")) if (ref_dir / "props").is_dir() else []:
        sdata = release.read_json(sock_file)
        if not isinstance(sdata, dict) or sdata.get("schema_version") != 1:
            failures.append(f"{sock_file}: requires schema_version 1")
            continue
        try:
            _finite_vec3(sdata.get("grip_origin"), f"{sock_file.name}.grip_origin")
            fwd = _finite_vec3(sdata.get("forward_axis"), f"{sock_file.name}.forward_axis")
            roll = _finite_vec3(sdata.get("roll_axis"), f"{sock_file.name}.roll_axis")
            if sum(v * v for v in fwd) < 1e-8 or sum(v * v for v in roll) < 1e-8:
                failures.append(f"{sock_file}: forward_axis and roll_axis must be non-zero")
            for tol_key in ("pos_tolerance_m", "angle_tolerance_deg", "max_transfer_jump_m", "min_guard_clearance_m"):
                if tol_key in sdata and _finite_number(sdata[tol_key], tol_key) <= 0:
                    failures.append(f"{sock_file}: {tol_key} must be > 0")
        except ValueError as exc:
            failures.append(str(exc))

    report = {
        "overall_status": "FAIL" if failures else "PASS",
        "manifest": str(manifest_path),
        "sources_checked": len(sources_by_id),
        "failures": failures,
    }
    write_json(Path(args.output).resolve(), report)
    print(f"Ref-pack check {report['overall_status']} ({len(sources_by_id)} sources, {len(failures)} failures).")
    if failures:
        sys.exit(1)


def cmd_check_reviewer(args: argparse.Namespace) -> None:
    verdict_path = Path(args.verdict).resolve()
    root = Path(args.remotion_root).resolve() if args.remotion_root else None
    manifest_data = None
    if args.manifest:
        mpath = Path(args.manifest).resolve()
        mroot = root or mpath.parent
        manifest_data = release.validate_manifest(mroot, release.read_json(mpath))
        root = mroot
    video_path = Path(args.video).resolve() if args.video else None
    try:
        data = release.validate_reviewer_verdict(verdict_path, manifest=manifest_data, video=video_path, root=root)
        report = {
            "overall_status": "PASS",
            "builder": data["builder"],
            "reviewer": data["reviewer"],
            "manifest_fingerprint": data.get("manifest_fingerprint"),
            "video_sha256": data.get("video_sha256"),
        }
    except (OSError, ValueError, TypeError, KeyError) as exc:
        report = {"overall_status": "FAIL", "error": str(exc)}
    write_json(Path(args.output).resolve(), report)
    print(f"Reviewer verdict {report['overall_status']}. Report: {args.output}")
    if report["overall_status"] != "PASS":
        sys.exit(1)


def _cam_proj_px_speed(c0: dict[str, Any], c1: dict[str, Any], h_px: float = 1280.0, w_px: float = 720.0) -> float:
    """Measure combined translation + optical-zoom + roll screen-space pixel speed at 720x1280 (mromidev motion.md method!)."""
    p0, l0, fov0, r0 = c0["pos"], c0["look"], float(c0["fov"]), float(c0["roll"])
    p1, l1, fov1, r1 = c1["pos"], c1["look"], float(c1["fov"]), float(c1["roll"])
    v0 = _vec_sub(l0, p0)
    v1 = _vec_sub(l1, p1)
    d0 = math.sqrt(_vec_dot(v0, v0))
    d1 = math.sqrt(_vec_dot(v1, v1))
    if d0 < 1e-4 or d1 < 1e-4:
        return 0.0
    fwd0 = _vec_norm(v0)
    right0 = _vec_norm(_vec_cross(fwd0, [0.0, 1.0, 0.0]))
    up0 = _vec_norm(_vec_cross(right0, fwd0))
    fwd1 = _vec_norm(v1)

    tan_y0 = math.tan(math.radians(fov0 * 0.5))
    tan_y1 = math.tan(math.radians(fov1 * 0.5))
    # Angular + lateral translation on subject plane (converted to 720p pixels)
    rel_pos = _vec_sub(p1, p0)
    dfwd = _vec_sub(fwd1, fwd0)
    dx_rad = _vec_dot(dfwd, right0) - _vec_dot(rel_pos, right0) / d0
    dy_rad = _vec_dot(dfwd, up0) - _vec_dot(rel_pos, up0) / d0
    px_x = (dx_rad / max(1e-5, tan_y0)) * (h_px * 0.5)
    px_y = (dy_rad / max(1e-5, tan_y0)) * (h_px * 0.5)

    # Effective zoom rate (combining dolly distance change + FOV optical zoom) scaled by frame-corner radius (734 px @ 720x1280!)
    scale0 = d0 * tan_y0
    scale1 = d1 * tan_y1
    zoom_frac = abs(scale1 - scale0) / max(1e-5, scale0)
    px_zoom = zoom_frac * 734.0

    # Roll speed at half-height corner radius
    px_roll = abs(r1 - r0) * 420.0
    return math.hypot(px_x, px_y) + px_zoom + px_roll


def _video_phase_speeds(video_path: Path) -> tuple[list[float], float]:
    """Sub-pixel FFT phase-correlation background camera speed (720p px/f @ 30fps) on a rendered MP4."""
    try:
        import numpy as np  # type: ignore
    except ImportError:
        fail("numpy is required for `check-camera --video`. Run with `uv run --with numpy` or `pip install numpy`.")

    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(video_path), "-vf", "fps=15,scale=180:320", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        capture_output=True,
        check=True,
    )
    raw = np.frombuffer(proc.stdout, dtype=np.uint8)
    n = len(raw) // (180 * 320)
    frames = raw[: n * 180 * 320].reshape((n, 320, 180)).astype(np.float32)

    def shift(a, b):
        fa = np.fft.rfft2(a - a.mean())
        fb = np.fft.rfft2(b - b.mean())
        r = fa * np.conj(fb)
        r /= np.abs(r) + 1e-8
        cc = np.fft.irfft2(r, s=a.shape)
        h, w = a.shape
        idx = int(np.argmax(cc))
        py, px = divmod(idx, w)
        dy = py - h if py > h // 2 else py
        dx = px - w if px > w // 2 else px
        def quad(vm, v0, vp):
            dn = vm - 2.0 * v0 + vp
            return 0.5 * (vm - vp) / dn if abs(dn) > 1e-9 else 0.0
        sy = quad(cc[(py - 1) % h, px], cc[py, px], cc[(py + 1) % h, px])
        sx = quad(cc[py, (px - 1) % w], cc[py, px], cc[py, (px + 1) % w])
        return float(dx + sx), float(dy + sy)

    speeds: list[float] = []
    for i in range(n - 1):
        a = frames[i, 16:144, 10:170]
        b = frames[i + 1, 16:144, 10:170]
        if float(np.abs(b - a).mean()) > 32.0:
            speeds.append(-1.0)
            continue
        dx, dy = shift(a, b)
        speeds.append(min(90.0, math.hypot(dx, dy) * 2.0))
    return speeds, n / 15.0


def _camera_staging_variety(samples: list[dict[str, Any]], shots: list[dict[str, Any]]) -> dict[str, float]:
    by_shot: dict[Any, list[dict[str, Any]]] = {}
    for c in samples:
        by_shot.setdefault(c["sid"], []).append(c)
    angles: list[float] = []
    looks: list[list[float]] = []
    for sh in shots:
        rows = by_shot.get(sh["id"])
        if not rows:
            continue
        mid = rows[len(rows) // 2]
        p, lk = mid["pos"], mid["look"]
        angles.append((math.degrees(math.atan2(p[0] - lk[0], p[2] - lk[2])) + 360.0) % 360.0)
        looks.append([float(lk[0]), float(lk[1]), float(lk[2])])
    angles.sort()
    if len(angles) >= 2:
        gaps = [angles[i + 1] - angles[i] for i in range(len(angles) - 1)]
        gaps.append(360.0 - angles[-1] + angles[0])
        azimuth_span = round(360.0 - max(gaps), 1)
    else:
        azimuth_span = 0.0
    max_look_travel = 0.0
    for i, a in enumerate(looks):
        for b in looks[i + 1:]:
            d = math.dist(a, b)
            if d > max_look_travel:
                max_look_travel = d
    return {"azimuth_span_deg": azimuth_span, "look_travel_m": round(max_look_travel, 2)}


def cmd_check_camera(args: argparse.Namespace) -> None:
    if not args.story_ts and not args.video:
        fail("Pass either --story-ts (+ --remotion-root) OR --video to `check-camera`.")

    min_median = float(args.min_median)
    max_hold = float(args.max_hold_pct)
    min_bursts = float(args.min_bursts_per_10s)

    shot_reports: list[dict[str, Any]] = []
    tripod_shots: list[str] = []
    raw_holds: Any = None
    if getattr(args, "deliberate_holds", ""):
        raw_holds = release.read_json(Path(args.deliberate_holds).resolve())

    if args.story_ts:
        story_path = Path(args.story_ts).resolve()
        remotion_root = Path(args.remotion_root).resolve() if args.remotion_root else story_path.parents[3]
        if not story_path.exists():
            fail(f"story.ts not found: {story_path}")
        data = _eval_story_cam_samples(story_path, remotion_root)
        if raw_holds is None and data.get("deliberate_holds"):
            raw_holds = data["deliberate_holds"]
        fps = float(data["fps"])
        samples = data["samples"]
        dur_s = len(samples) / max(1.0, fps)
        step_fps = fps
    else:
        vid_path = Path(args.video).resolve()
        if not vid_path.exists():
            fail(f"Video not found: {vid_path}")
        speeds, dur_s = _video_phase_speeds(vid_path)
        step_fps = 15.0
        mode = "video_fft"
        samples = []
        data = {}

    validated_holds: list[dict[str, Any]] = []
    exempt_frames: set[int] = set()
    if raw_holds is not None:
        hold_rows = raw_holds.get("holds", []) if isinstance(raw_holds, dict) else raw_holds
        if not isinstance(hold_rows, list):
            fail("deliberate_holds must be a list of reviewed {a, b, reason, reviewer} objects")
        for idx, h in enumerate(hold_rows):
            if not isinstance(h, dict):
                fail(f"Deliberate hold #{idx + 1} must be an object")
            ha, hb = h.get("a"), h.get("b")
            reason = str(h.get("reason") or "").strip()
            reviewer = str(h.get("reviewer") or "").strip()
            if type(ha) is not int or type(hb) is not int or not 0 <= ha < hb:
                fail(f"Deliberate hold #{idx + 1} has invalid integer range a..b: {h}")
            if not reason or not reviewer:
                fail(f"Deliberate hold #{idx + 1} [{ha}..{hb}) requires non-empty 'reason' and 'reviewer' sign-off")
            validated_holds.append({"a": ha, "b": hb, "reason": reason, "reviewer": reviewer})
            exempt_frames.update(range(ha, hb))

    if args.story_ts:
        speeds = []
        speed_frames: list[int] = []
        per_shot: dict[int | str, list[float]] = {}
        for i in range(len(samples) - 1):
            c0, c1 = samples[i], samples[i + 1]
            if c0["sid"] != c1["sid"]:
                speeds.append(-1.0)  # shot boundary cut
                speed_frames.append(int(c0.get("f", i)))
                continue
            sp = _cam_proj_px_speed(c0, c1)
            if sp > 120.0:
                speeds.append(-1.0)  # intra-shot hard cut (`cut: true`)
                speed_frames.append(int(c0.get("f", i)))
                continue
            f_idx = int(c0.get("f", i))
            speeds.append(sp)
            speed_frames.append(f_idx)
            per_shot.setdefault(c0["sid"], []).append(sp)

        for sh in data.get("shots", []):
            sid = sh["id"]
            sa, sb = int(sh["a"]), int(sh["b"])
            s_sp = sorted(per_shot.get(sid, []))
            s_dur = round((sb - sa) / fps, 2)
            s_med = round(s_sp[len(s_sp) // 2], 2) if s_sp else 0.0
            s_p90 = round(s_sp[int(len(s_sp) * 0.9)], 2) if s_sp else 0.0
            s_hold = round((sum(1 for v in s_sp if v < 0.5) / max(1, len(s_sp))) * 100.0, 1)
            covered_by_hold = sb > sa and all(f in exempt_frames for f in range(sa, sb))
            is_tripod = (not covered_by_hold) and s_dur >= 2.5 and s_med < 0.65 and s_p90 < 3.0
            if is_tripod:
                tripod_shots.append(f"shot {sid} ({sh['name']}, {s_dur}s, med={s_med} px/f)")
            shot_reports.append({
                "id": sid, "name": sh["name"], "dur_s": s_dur,
                "median_px_f": s_med, "p90_px_f": s_p90, "hold_pct": s_hold,
                "status": "DELIBERATE_HOLD" if covered_by_hold else ("TRIPOD_FAIL" if is_tripod else "PASS"),
            })
        mode = "story_ts"
    else:
        speed_frames = [int(round(i * 30.0 / step_fps)) for i in range(len(speeds))]

    valid_raw = sorted([s for s in speeds if s >= 0.0])
    if not valid_raw:
        fail("No valid camera motion samples measured.")
    raw_med = valid_raw[len(valid_raw) // 2]
    raw_hold_pct = (sum(1 for s in valid_raw if s < 0.5) / len(valid_raw)) * 100.0

    valid_eff = sorted([s for idx, s in enumerate(speeds) if s >= 0.0 and speed_frames[idx] not in exempt_frames])
    deliberate_hold_samples = len(valid_raw) - len(valid_eff)
    valid = valid_eff or valid_raw

    med = valid[len(valid) // 2]
    p75 = valid[int(len(valid) * 0.75)]
    p90 = valid[int(len(valid) * 0.90)]
    hold_pct = (sum(1 for s in valid if s < 0.5) / len(valid)) * 100.0 if valid_eff else 0.0
    move_pct = (sum(1 for s in valid if s >= 2.0) / len(valid)) * 100.0

    # Count distinct deliberate moves (>= 4.5 px/f lasting >= 4 frames @ 30fps)
    min_run = max(2, int(round(4 * step_fps / 30.0)))
    bursts = 0
    cur = 0
    for s in speeds:
        if s >= 4.5:
            cur += 1
        else:
            if cur >= min_run:
                bursts += 1
            cur = 0
    if cur >= min_run:
        bursts += 1
    non_hold_dur_s = max(0.5, dur_s * (len(valid_eff) / max(1, len(valid_raw)))) if validated_holds else dur_s
    bursts_per_10s = bursts / max(0.1, non_hold_dur_s / 10.0)

    failures: list[str] = []
    variety = _camera_staging_variety(samples, data.get("shots", [])) if mode == "story_ts" else None
    if med < min_median:
        failures.append(f"Median camera speed {med:.2f} px/f < {min_median:.2f} px/f (feels like a static tripod! Target 1.5-3.6 px/f)")
    if hold_pct > max_hold:
        failures.append(f"Static tripod hold frames {hold_pct:.1f}% > {max_hold:.1f}% limit (Target < 30%)")
    if bursts_per_10s < min_bursts:
        failures.append(f"Deliberate camera bursts {bursts_per_10s:.2f}/10s < {min_bursts:.2f}/10s (Target 4.5-7.6/10s via multi-keyframe runCamKeys!)")
    if tripod_shots:
        failures.append(f"Static tripod shots detected (>=2.5s): {', '.join(tripod_shots)}")
    if variety and len(data.get("shots", [])) >= 5 and variety["azimuth_span_deg"] < 42.0 and variety["look_travel_m"] < 2.8:
        failures.append(
            f"Frontal camera monotony across {len(data['shots'])} shots: azimuth_span={variety['azimuth_span_deg']}deg (<42deg) "
            f"and look_travel={variety['look_travel_m']}m (<2.8m). Stage multi-angle shots (3/4, profile, OTS, reverse) or distinct set zones!"
        )

    report = {
        "mode": mode,
        "duration_s": round(dur_s, 2),
        "raw_median_px_f": round(raw_med, 2),
        "raw_hold_pct": round(raw_hold_pct, 1),
        "median_px_f": round(med, 2),
        "p75_px_f": round(p75, 2),
        "p90_px_f": round(p90, 2),
        "hold_pct": round(hold_pct, 1),
        "move_pct": round(move_pct, 1),
        "deliberate_hold_frames": deliberate_hold_samples,
        "deliberate_holds": validated_holds,
        "bursts_total": bursts,
        "bursts_per_10s": round(bursts_per_10s, 2),
        **({"azimuth_span_deg": variety["azimuth_span_deg"], "look_travel_m": variety["look_travel_m"]} if variety else {}),
        "overall_status": "PASS" if not failures else "FAIL",
        "failures": failures,
        "shots": shot_reports,
    }
    write_json(Path(args.output).resolve(), report)
    print(
        f"Camera check [{mode}] {report['overall_status']} | med={report['median_px_f']} px/f | p90={report['p90_px_f']} px/f | "
        f"hold={report['hold_pct']}% | bursts={report['bursts_per_10s']}/10s -> {args.output}"
    )
    if failures and not args.warn_only:
        for fmsg in failures:
            print(f"  FAIL: {fmsg}", file=sys.stderr)
        sys.exit(1)


# ---------------------------------------------------------------------------
# 12. extract-events (Picture-to-Sound Frame-Locked Event Extractor!)
# ---------------------------------------------------------------------------
def cmd_extract_events(args: argparse.Namespace) -> None:
    story_path = Path(args.story_ts).resolve()
    remotion_root = Path(args.remotion_root).resolve() if args.remotion_root else story_path.parents[3]
    if not story_path.exists():
        fail(f"story.ts not found: {story_path}")
    node_bin = shutil.which("node")
    if not node_bin:
        fail("Node.js not found on PATH (required for `extract-events`).")

    js_probe = r"""
const path = require("path");
const { createRequire } = require("module");
const remotionRoot = process.argv[1];
const storyTs = process.argv[2];
const req = createRequire(path.join(remotionRoot, "package.json"));
const esbuild = req("esbuild");
const built = esbuild.buildSync({
  entryPoints: [storyTs],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
  logLevel: "silent",
});
const mod = { exports: {} };
const fn = new Function("exports", "require", "module", "__filename", "__dirname", built.outputFiles[0].text);
fn(mod.exports, req, mod, storyTs, path.dirname(storyTs));
const exp = mod.exports;
const fps = Number(exp.FPS || 30);
const shots = Array.isArray(exp.SHOTS) ? exp.SHOTS : [];
const total = Number(exp.TOTAL || (shots.length ? shots[shots.length - 1].b : 0));
const shotFor = (f) => {
  const s = shots.find((q) => f >= q.a && f < q.b) || shots[shots.length - 1];
  return s ? (s.name || String(s.id)) : "shot_1";
};
const events = [];
const pushUnique = (ev) => {
  const dup = events.some((e) => Math.abs(e.f - ev.f) <= 2 && e.kind === ev.kind);
  if (!dup) events.push(ev);
};
if (Array.isArray(exp.AUDIO_EVENTS)) {
  for (const e of exp.AUDIO_EVENTS) {
    const f = Number(e.f || 0);
    pushUnique({
      f,
      t: Number((f / fps).toFixed(5)),
      shot: shotFor(f),
      kind: String(e.kind || "whoosh"),
      gain: e.gain,
      pan: e.pan,
      dur: e.dur,
      lane: e.lane || "hits",
      duckDb: e.duckDb,
      riseFrames: e.riseFrames,
      space: e.space,
      params: e.params || {},
      label: e.label || String(e.kind || "event"),
      source: "AUDIO_EVENTS",
    });
  }
}
if (Array.isArray(exp.SHOCKWAVES)) {
  for (const sw of exp.SHOCKWAVES) {
    const f = Number(sw.f || 0);
    if (!events.some((e) => Math.abs(e.f - f) <= 2)) {
      pushUnique({ f, t: Number((f / fps).toFixed(5)), shot: shotFor(f), kind: "shock_ring", lane: "hero", gain: 0.8, duckDb: 4.0, label: "auto shockwave", source: "SHOCKWAVES" });
    }
  }
}
if (Array.isArray(exp.IMPACT_FRAMES)) {
  for (const imp of exp.IMPACT_FRAMES) {
    const f = Number(imp.f || 0);
    if (!events.some((e) => Math.abs(e.f - f) <= 2)) {
      pushUnique({ f, t: Number((f / fps).toFixed(5)), shot: shotFor(f), kind: "boom", lane: "hero", gain: 0.85, duckDb: 5.0, riseFrames: 6, label: "auto impact frame", source: "IMPACT_FRAMES" });
    }
  }
}
events.sort((a, b) => a.f - b.f);
process.stdout.write(JSON.stringify({ fps, total, shots: shots.map((s) => ({ id: s.id, name: s.name || String(s.id), a: s.a, b: s.b })), events }, null, 2));
"""
    proc = subprocess.run([node_bin, "-e", js_probe, str(remotion_root), str(story_path)], capture_output=True, text=True)
    if proc.returncode != 0:
        fail(f"Failed extracting picture events from story.ts:\n{proc.stderr.strip() or proc.stdout.strip()}")
    payload = json.loads(proc.stdout)
    out_path = Path(args.output).resolve()
    write_json(out_path, payload)
    print(f"Extracted {len(payload.get('events', []))} picture-locked audio events ({payload.get('fps')} fps) -> {out_path}")


# ---------------------------------------------------------------------------
# 12. forge-asset (Voidmetric v5.0 Local RTX GPU 3D Asset Forge CLI Bridge)
# ---------------------------------------------------------------------------
def cmd_forge_asset(args: argparse.Namespace) -> None:
    lab_root = Path(args.lab_dir or os.environ.get("VOIDMETRIC_AI_LAB", r"F:\burgess\voidmetric-ai-lab")).resolve()
    py_exe = lab_root / ".venv" / "Scripts" / "python.exe"
    if not py_exe.exists():
        py_exe = lab_root / ".venv" / "bin" / "python"
    if not py_exe.exists():
        fail(f"Local AI 3D Lab venv not found under {lab_root}. Install TripoSG / PartCrafter / UniRig first.")

    inp_path = Path(args.input).resolve()
    if not inp_path.exists():
        fail(f"Input file not found: {inp_path}")

    out_glb = Path(args.out_glb).resolve()
    out_glb.parent.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env["HF_HOME"] = str(lab_root / ".cache" / "hf")
    env["TORCH_HOME"] = str(lab_root / ".cache" / "torch")

    def run_step(cmd: list[str], cwd: Path, extra_pypath: Path) -> None:
        step_env = env.copy()
        step_env["PYTHONPATH"] = str(extra_pypath)
        proc = subprocess.run(cmd, cwd=str(cwd), env=step_env)
        if proc.returncode != 0:
            fail(f"Forge step failed (exit {proc.returncode}): {' '.join(cmd)}")

    produced_files: list[str] = []
    mode = args.mode
    orig_image_path = inp_path if inp_path.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") else None
    blender_cands = [
        Path(r"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe"),
        Path(r"C:\Program Files\Blender Foundation\Blender 4.4\blender.exe"),
        Path(shutil.which("blender") or ""),
    ]
    blender_exe = next((b for b in blender_cands if b and b.exists() and b.is_file()), None)

    def maybe_bake_texture(mesh_file: Path) -> None:
        if not getattr(args, "bake_texture", False) or not orig_image_path or not blender_exe:
            return
        baker_py = lab_root / "blender_texture_bake.py"
        if not baker_py.exists() or not mesh_file.exists():
            return
        tex_tmp = mesh_file.with_suffix(".textured.glb")
        run_step(
            [
                str(blender_exe), "--background", "--python", str(baker_py), "--",
                "--mesh", str(mesh_file),
                "--image", str(orig_image_path),
                "--output", str(tex_tmp),
                "--size", "2048",
                "--smooth-iters", "4",
                "--cel-boost",
            ],
            lab_root,
            lab_root,
        )
        if tex_tmp.exists():
            shutil.move(str(tex_tmp), str(mesh_file))

    if mode in ("triposg", "full-rig"):
        tripo_dir = lab_root / "TripoSG"
        mesh_out = out_glb if mode == "triposg" else out_glb.with_suffix(".unrigged.glb")
        run_step(
            [
                str(py_exe),
                str(tripo_dir / "scripts" / "inference_triposg.py"),
                "--image-input", str(inp_path),
                "--output-path", str(mesh_out),
                "--num-inference-steps", str(args.steps),
                "--faces", str(args.faces),
                "--seed", str(args.seed),
            ],
            tripo_dir,
            tripo_dir,
        )
        maybe_bake_texture(mesh_out)
        produced_files.append(str(mesh_out))
        if mode == "full-rig":
            inp_path = mesh_out

    if mode == "partcrafter":
        pc_dir = lab_root / "PartCrafter"
        tag = out_glb.stem
        out_root = out_glb.parent
        pc_cmd = [
            str(py_exe),
            str(pc_dir / "scripts" / "inference_partcrafter.py"),
            "--image_path", str(inp_path),
            "--num_parts", str(args.num_parts),
            "--output_dir", str(out_root),
            "--tag", tag,
            "--num_inference_steps", str(args.steps),
            "--seed", str(args.seed),
        ]
        if args.rmbg:
            pc_cmd.append("--rmbg")
        run_step(pc_cmd, pc_dir, pc_dir)
        part_dir = out_root / tag
        if (part_dir / "object.glb").exists():
            shutil.copy2(part_dir / "object.glb", out_glb)
            maybe_bake_texture(out_glb)
            produced_files.append(str(out_glb))
        for p in sorted(part_dir.glob("part_*.glb")):
            maybe_bake_texture(p)
            produced_files.append(str(p))

    if mode in ("unirig", "full-rig"):
        unirig_dir = lab_root / "UniRig"
        tmp_npz = unirig_dir / "tmp_voidmetric"
        skel_fbx = out_glb.with_suffix(".skeleton.fbx")
        run_step(
            [
                str(py_exe), "-m", "src.data.extract",
                "--config=configs/data/quick_inference.yaml",
                "--require_suffix=obj,fbx,FBX,dae,glb,gltf,vrm",
                "--force_override=true",
                "--num_runs=1", "--id=0", "--time=voidmetric",
                f"--faces_target_count={args.faces}",
                f"--input={inp_path}",
                f"--output_dir={tmp_npz}",
            ],
            unirig_dir,
            unirig_dir,
        )
        run_step(
            [
                str(py_exe), "run.py",
                "--task=configs/task/quick_inference_skeleton_articulationxl_ar_256.yaml",
                f"--seed={args.seed}",
                f"--input={inp_path}",
                f"--output={skel_fbx}",
                f"--npz_dir={tmp_npz}",
            ],
            unirig_dir,
            unirig_dir,
        )
        produced_files.append(str(skel_fbx))
        autoskin_py = lab_root / "blender_autoskin_glb.py"
        if blender_exe and autoskin_py.exists():
            run_step(
                [
                    str(blender_exe), "--background", "--python", str(autoskin_py), "--",
                    "--skeleton", str(skel_fbx),
                    "--mesh", str(inp_path),
                    "--output", str(out_glb),
                ],
                lab_root,
                lab_root,
            )
            produced_files.append(str(out_glb))

    if args.optimize and out_glb.exists():
        gt = shutil.which("gltf-transform") or shutil.which("gltf-transform.cmd")
        if gt:
            opt_tmp = out_glb.with_suffix(".opt.glb")
            r_opt = subprocess.run([gt, "optimize", str(out_glb), str(opt_tmp), "--compress", "false"], capture_output=True, text=True)
            if r_opt.returncode == 0 and opt_tmp.exists():
                shutil.move(str(opt_tmp), str(out_glb))

    payload = {
        "status": "ok",
        "mode": mode,
        "input": str(inp_path),
        "out_glb": str(out_glb),
        "produced_files": produced_files,
        "voidmetric_snippet": f'const asset = await loadAnimeGLB(staticFile("assets/{out_glb.name}"), {{ targetHeight: 1.75 }});',
    }
    if args.output:
        write_json(Path(args.output).resolve(), payload)
    print(f"Forge complete ({mode}) -> {out_glb}")


# ---------------------------------------------------------------------------
# 13. convert-motion (Voidmetric v6.0 Mixamo .fbx / .bvh -> VRM 1.0 .vrma)
# ---------------------------------------------------------------------------
def cmd_convert_motion(args: argparse.Namespace) -> None:
    lab_root = Path(args.lab_dir or os.environ.get("VOIDMETRIC_AI_LAB", r"F:\burgess\voidmetric-ai-lab")).resolve()
    conv_py = lab_root / "blender_fbx_to_vrma.py"
    if not conv_py.exists():
        fail(f"Converter script not found: {conv_py}")
    blender_cands = [
        Path(r"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe"),
        Path(r"C:\Program Files\Blender Foundation\Blender 4.4\blender.exe"),
        Path(shutil.which("blender") or ""),
    ]
    blender_exe = next((b for b in blender_cands if b and b.exists() and b.is_file()), None)
    if not blender_exe:
        fail("Blender 4.5 LTS not found on this machine.")

    inp_p = Path(args.input).resolve()
    if not inp_p.exists():
        fail(f"Input motion file not found: {inp_p}")
    out_p = Path(args.out_vrma).resolve()
    out_p.parent.mkdir(parents=True, exist_ok=True)

    proc = subprocess.run(
        [
            str(blender_exe), "--background", "--python", str(conv_py), "--",
            "--input", str(inp_p),
            "--output", str(out_p),
            "--fps", str(args.fps),
        ],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0 or not out_p.exists():
        fail(f"FBX/BVH -> VRMA conversion failed:\n{proc.stderr[-800:] or proc.stdout[-800:]}")
    payload = {
        "status": "ok",
        "input": str(inp_p),
        "out_vrma": str(out_p),
        "fps": args.fps,
        "voidmetric_snippet": f'const anim = await loadVRMAnimation(staticFile("assets/{out_p.name}")); if (anim) vrm.playVrma(anim);',
    }
    if args.output:
        write_json(Path(args.output).resolve(), payload)
    print(f"Converted motion -> {out_p}")


# ---------------------------------------------------------------------------
# 14. forge-audio (Voidmetric v6.5 Commercial-Safe Local RTX AI Audio Studio)
# ---------------------------------------------------------------------------
def cmd_forge_audio(args: argparse.Namespace) -> None:
    lab_root = Path(args.lab_dir or os.environ.get("VOIDMETRIC_AI_LAB", r"F:\burgess\voidmetric-ai-lab")).resolve()
    audio_dir = lab_root / "audio_lab"
    audio_py = audio_dir / ".venv" / "Scripts" / "python.exe"
    forge_py = audio_dir / "audio_forge.py"
    if not audio_py.exists() or not forge_py.exists():
        fail(f"Local Audio Lab not configured at {audio_dir}")

    out_wav = Path(args.out_wav).resolve()
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    cmd = [str(audio_py), "-u", str(forge_py), args.engine]
    if args.engine == "kokoro":
        if not args.text:
            fail("--text is required for engine=kokoro")
        cmd += ["--text", args.text, "--voice", args.voice, "--speed", str(args.speed), "--output", str(out_wav)]
    elif args.engine == "moss-sfx":
        if not args.prompt:
            fail("--prompt is required for engine=moss-sfx")
        cmd += [
            "--prompt", args.prompt, "--negative-prompt", args.negative_prompt,
            "--duration", str(args.duration), "--steps", str(args.steps), "--cfg", str(args.cfg),
            "--seed", str(args.seed), "--output", str(out_wav),
        ]
    elif args.engine == "acestep":
        if not args.prompt:
            fail("--prompt is required for engine=acestep")
        cmd += [
            "--prompt", args.prompt, "--lyrics", args.lyrics, "--bpm", str(args.bpm),
            "--duration", str(args.duration), "--steps", str(args.steps), "--cfg", str(args.cfg),
            "--seed", str(args.seed), "--output", str(out_wav),
        ]

    env = os.environ.copy()
    env["HF_HOME"] = str(lab_root / ".cache" / "hf")
    env["TORCH_HOME"] = str(lab_root / ".cache" / "torch")
    proc = subprocess.run(cmd, cwd=str(audio_dir), env=env, capture_output=True, text=True)
    if proc.returncode != 0 or not out_wav.exists():
        fail(f"Audio forge ({args.engine}) failed:\n{proc.stderr[-800:] or proc.stdout[-800:]}")
    payload: dict[str, Any] = {"status": "ok", "engine": args.engine, "out_wav": str(out_wav)}
    for ln in proc.stdout.splitlines():
        if ln.startswith("AUDIO_FORGE_RESULT:"):
            try:
                payload.update(json.loads(ln.split("AUDIO_FORGE_RESULT:", 1)[1]))
            except Exception:
                pass
    if args.output:
        write_json(Path(args.output).resolve(), payload)
    print(f"Audio forge ({args.engine}) complete -> {out_wav}")


def cmd_batch_audio(args: argparse.Namespace) -> None:
    lab_root = Path(args.lab_dir or os.environ.get("VOIDMETRIC_AI_LAB", r"F:\burgess\voidmetric-ai-lab")).resolve()
    audio_dir = lab_root / "audio_lab"
    audio_py = audio_dir / ".venv" / "Scripts" / "python.exe"
    forge_py = audio_dir / "audio_forge.py"
    if not audio_py.exists() or not forge_py.exists():
        fail(f"Local Audio Lab not configured at {audio_dir}")

    cues_path = Path(args.cues).resolve()
    if not cues_path.exists():
        fail(f"audio_cues.json not found: {cues_path}")
    cfg = json.loads(cues_path.read_text(encoding="utf-8"))
    ep_audio_dir = cues_path.parent
    proj_dir = ep_audio_dir.parent

    fps = float(cfg.get("fps", 30))
    total_frames = int(cfg.get("total_frames") or 0)
    dur_s = round(total_frames / fps, 2) if total_frames > 0 else float(cfg.get("duration_s", 60.0))

    items: list[dict[str, Any]] = []
    voice_dst = proj_dir / "voice" / "voice.wav"
    staged_voice = None
    if args.include_voice and not (args.skip_existing and voice_dst.is_file()):
        vs = cfg.get("voice_spec") or {}
        if vs.get("engine", "kokoro") != "kokoro":
            fail("Commercial narration generation supports Kokoro. Supply a rights-cleared recording for other voices.")
        v_text = _extract_script_voice_text(proj_dir / "SCRIPT.md")
        if vs.get("text") and _words_in(str(vs["text"])) != _words_in(v_text):
            fail("voice_spec.text differs from the locked Voiceover Script")
        if v_text:
            if voice_dst.is_file():
                staged_voice = Path(tempfile.mkdtemp(prefix=".narration-candidate-", dir=voice_dst.parent)) / "voice.wav"
            items.append({
                "engine": str(vs.get("engine") or "kokoro"),
                "text": v_text,
                "voice": str(vs.get("voice") or "am_michael"),
                "speed": float(vs.get("speed") or 1.08),
                "ref_audio": vs.get("ref_audio", ""),
                "ref_text": vs.get("ref_text", ""),
                "output": str(staged_voice or voice_dst),
                "skip_existing": args.skip_existing,
            })

    if args.include_bgm and str(cfg.get("music_prompt") or "").strip():
        music_rel = str(cfg.get("music_wav") or "music.wav")
        music_dst = Path(music_rel) if Path(music_rel).is_absolute() else (ep_audio_dir / music_rel)
        items.append({
            "engine": "acestep",
            "prompt": str(cfg["music_prompt"]).strip(),
            "lyrics": str(cfg.get("music_lyrics") or "[Instrumental]"),
            "bpm": int(cfg.get("bpm") or 124),
            "duration": float(cfg.get("music_duration_s") or dur_s),
            "steps": int(cfg.get("music_steps") or 8),
            "cfg": float(cfg.get("music_cfg") or 1.0),
            "seed": int(cfg.get("music_seed") if cfg.get("music_seed") is not None else 42),
            "output": str(music_dst),
            "skip_existing": args.skip_existing,
        })

    if args.include_sfx:
        sfx_files = cfg.get("sfx_files") or {}
        sfx_prompts = cfg.get("sfx_prompts") or {}
        for key, spec in sfx_prompts.items():
            if isinstance(spec, str):
                spec = {"prompt": spec}
            prompt = str((spec or {}).get("prompt") or "").strip()
            if not prompt:
                continue
            rel = sfx_files.get(key) or f"sfx/{key}.wav"
            sfx_dst = Path(rel) if Path(rel).is_absolute() else (ep_audio_dir / rel)
            items.append({
                "engine": "moss-sfx",
                "prompt": prompt,
                "negative_prompt": str(spec.get("negative_prompt") or "low quality, muffled, speech, voices, music"),
                "duration": float(spec.get("dur") or spec.get("duration") or 3.0),
                "steps": int(spec.get("steps") or 50),
                "cfg": float(spec.get("cfg") or 4.5),
                "seed": int(spec.get("seed") if spec.get("seed") is not None else 42),
                "output": str(sfx_dst),
                "skip_existing": args.skip_existing,
            })

    if not items:
        fail("No voice_spec, music_prompt, or sfx_prompts entries found in audio_cues.json.")

    manifest_path = ep_audio_dir / "_batch_audio_manifest.json"
    write_json(manifest_path, {"items": items})

    env = os.environ.copy()
    env["HF_HOME"] = str(lab_root / ".cache" / "hf")
    env["TORCH_HOME"] = str(lab_root / ".cache" / "torch")
    proc = subprocess.run(
        [str(audio_py), "-u", str(forge_py), "batch", "--manifest", str(manifest_path)],
        cwd=str(audio_dir), env=env, text=True,
    )
    if proc.returncode != 0:
        fail(f"Batch audio generation failed with exit {proc.returncode}")

    if staged_voice:
        root = proj_dir.parent.parent
        update = subprocess.run([sys.executable, str(Path(__file__).resolve()), "replace-narration",
                                 "--remotion-root", str(root), "--slug", proj_dir.name, "--input", str(staged_voice)])
        if update.returncode:
            fail(f"Active narration is intact. Replacement candidate retained for directing review at {staged_voice}.")
        staged_voice.unlink()
        staged_voice.parent.rmdir()
    elif args.include_voice and voice_dst.exists() and args.align_voice:
        script_md = proj_dir / "SCRIPT.md"
        al_args = [
            sys.executable, str(Path(__file__).resolve()), "align-voice",
            "--input", str(voice_dst), "--wav-out", str(voice_dst),
            "--words-out", str(proj_dir / "voice" / "words.json"), "--fps", str(int(fps)),
        ]
        if script_md.exists():
            al_args += ["--script-text", str(script_md)]
        al = subprocess.run(al_args, check=False)
        if al.returncode != 0:
            fail(f"Batch voice alignment failed with exit {al.returncode}; words.json is not current.")

    if args.remaster and not staged_voice and not (ep_audio_dir / "audio_studio.mjs").exists():
        fail("Batch mastering requested but audio_studio.mjs is missing.")
    if args.remaster and not staged_voice:
        node_bin = shutil.which("node")
        if not node_bin:
            fail("Batch mastering requested but Node.js is not installed.")
        subprocess.run([node_bin, str(ep_audio_dir / "audio_studio.mjs")], cwd=str(ep_audio_dir), check=True)

    print(f"Batch episode audio complete ({len(items)} items processed) -> {ep_audio_dir}")


def cmd_forge_puppet_svg(args: argparse.Namespace) -> None:
    try:
        import image_to_puppet_svg as ips
    except ImportError:
        from scripts import image_to_puppet_svg as ips

    expr_map: dict[str, Path] = {}
    for ename, attr in (
        ("shock", "expr_shock"),
        ("intense", "expr_intense"),
        ("smirk", "expr_smirk"),
        ("wince", "expr_wince"),
        ("shout", "expr_shout"),
    ):
        val = str(getattr(args, attr, "") or "").strip()
        if val:
            expr_map[ename] = Path(val).resolve()

    keep_baked = bool(getattr(args, "keep_baked_face", False))
    report = ips.forge_puppet_svg(
        Path(args.input).resolve(),
        Path(args.out_svg).resolve(),
        expr_images=expr_map,
        code_face=False if keep_baked else (True if not expr_map else False),
        bg_thresh=int(getattr(args, "bg_thresh", 24)),
        filter_speckle=int(getattr(args, "filter_speckle", 8)),
        color_precision=int(getattr(args, "color_precision", 6)),
        debug_png=Path(args.debug_png).resolve() if getattr(args, "debug_png", None) else None,
    )
    if args.output:
        write_json(Path(args.output).resolve(), report)
    print(f"Forged 2.5D layered SVG puppet ({len(report['layers'])} layers, {report['tracer']}, {report['svg_bytes']} bytes) -> {report['out_svg']}")


def cmd_check_puppet_svg(args: argparse.Namespace) -> None:
    """Fail-closed validator for Voidmetric unbroken GPU-bendable limb + separate-hands + code-face SVG puppets."""
    import xml.etree.ElementTree as ET

    svg_path = Path(args.svg).resolve()
    if not svg_path.is_file():
        print(f"ERROR: Missing puppet SVG: {svg_path}", file=sys.stderr)
        raise SystemExit(1)

    svg_text = svg_path.read_text(encoding="utf-8")
    try:
        root = ET.fromstring(svg_text)
    except Exception as exc:
        print(f"ERROR: Invalid SVG XML ({svg_path}): {exc}", file=sys.stderr)
        raise SystemExit(1)

    required_layers = (
        "leg_R", "leg_L",
        "arm_R", "arm_L",
        "torso", "hand_R", "hand_L", "head",
    )
    groups: dict[str, ET.Element] = {}
    for el in root.iter():
        if el.tag.endswith("}g") or el.tag == "g":
            gid = (el.attrib.get("id") or "").strip()
            if gid:
                groups[gid] = el

    failures: list[str] = []
    pivots: dict[str, tuple[float, float]] = {}
    bends: dict[str, tuple[float, float]] = {}

    def _read_norm_pair(el: ET.Element, x_attr: str, y_attr: str, label: str) -> tuple[float, float] | None:
        xs = el.attrib.get(x_attr)
        ys = el.attrib.get(y_attr)
        try:
            vx, vy = float(xs), float(ys)  # type: ignore[arg-type]
            if not (0.0 <= vx <= 1.0 and 0.0 <= vy <= 1.0):
                failures.append(f"{label} out of [0..1] range: ({vx}, {vy})")
                return None
            return (vx, vy)
        except Exception:
            failures.append(f"{label} missing numeric {x_attr}/{y_attr} attributes")
            return None

    for lid in required_layers:
        g = groups.get(lid)
        if g is None:
            failures.append(f"Missing required unbroken-skeleton layer <g id='{lid}'>")
            continue
        has_path = any(c.tag.endswith("}path") or c.tag == "path" for c in g.iter())
        if not has_path:
            failures.append(f"Layer <g id='{lid}'> contains no vector <path> elements")
        p_pair = _read_norm_pair(g, "data-pivot-x", "data-pivot-y", f"Layer '{lid}' pivot")
        if p_pair is not None:
            pivots[lid] = p_pair
        if lid in ("arm_R", "arm_L"):
            el_pair = _read_norm_pair(g, "data-elbow-x", "data-elbow-y", f"Layer '{lid}' elbow bend")
            if el_pair is not None:
                bends[f"elbow_{lid[-1]}"] = el_pair
            _read_norm_pair(g, "data-hand-x", "data-hand-y", f"Layer '{lid}' hand socket")
        elif lid in ("leg_R", "leg_L"):
            kn_pair = _read_norm_pair(g, "data-knee-x", "data-knee-y", f"Layer '{lid}' knee bend")
            if kn_pair is not None:
                bends[f"knee_{lid[-1]}"] = kn_pair

    # Enforce 100% code-driven face rule by default (unless --allow-baked-face is explicitly set)
    head_g = groups.get("head")
    code_face_ok = False
    if head_g is not None:
        cf = (head_g.attrib.get("data-code-face") or "").strip().lower()
        code_face_ok = cf in {"1", "true"}
        if not code_face_ok and not getattr(args, "allow_baked_face", False):
            failures.append("Head layer missing data-code-face='1' (expressions MUST be code-driven, not AI-generated images!)")
        if code_face_ok:
            for attr in ("data-face-x", "data-face-y", "data-face-w", "data-face-h", "data-eye-color"):
                if not head_g.attrib.get(attr):
                    failures.append(f"Head layer missing required code-face metadata attribute '{attr}'")

    # Verify anatomical vertical ordering of unbroken bendable limb skeleton pivots
    if all(k in pivots for k in ("head", "arm_R", "hand_R", "torso")) and "elbow_R" in bends and "knee_R" in bends:
        if not (pivots["head"][1] < pivots["arm_R"][1] < bends["elbow_R"][1] < pivots["hand_R"][1]):
            failures.append("Invalid arm skeleton vertical order (expected head.y < arm_R.y < elbow_R.y < hand_R.y)")
        if not (pivots["arm_R"][1] < pivots["torso"][1] < bends["knee_R"][1]):
            failures.append("Invalid leg skeleton vertical order (expected shoulder.y < hip/torso.y < knee_R.y)")

    status = "PASS" if not failures else "FAIL"
    report = {
        "overall_status": status,
        "svg": str(svg_path),
        "layer_count": len(groups),
        "layers": sorted(groups.keys()),
        "code_face": code_face_ok,
        "has_cloak": "cloak_back" in groups,
        "pivots": {k: [round(v[0], 4), round(v[1], 4)] for k, v in pivots.items()},
        "bends": {k: [round(v[0], 4), round(v[1], 4)] for k, v in bends.items()},
        "failures": failures,
    }
    if getattr(args, "output", None):
        write_json(Path(args.output).resolve(), report)
    if failures:
        print(f"Puppet SVG check FAIL ({len(failures)} failures) -> {svg_path}", file=sys.stderr)
        for f in failures:
            print(f"  FAIL: {f}", file=sys.stderr)
        raise SystemExit(1)
    print(f"Puppet SVG check PASS ({len(groups)} layers, unbroken GPU-bendable limbs, code_face={code_face_ok}) -> {svg_path}")


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="whatif_cli.py", description="Voidmetric Anime What-If 3D Short CLI")
    sub = p.add_subparsers(dest="command", required=True)

    p_init = sub.add_parser("init-episode", help="Scaffold a new Anime What-If episode workspace")
    p_init.add_argument("--slug", required=True, help="URL-safe episode slug (e.g. gojo-limitless)")
    p_init.add_argument("--title", required=True, help="Full episode title")
    p_init.add_argument("--remotion-root", required=True, help="Path to Remotion workspace root")
    p_init.add_argument("--profile", choices=["cloud-1080p", "local-2k"], default="cloud-1080p", help="Render profile (cloud-1080p sets MSAA=2 for WebGL2-safe swangle, local-2k sets MSAA=4)")
    p_init.add_argument("--bootstrap-remotion", action="store_true", help="Copy starter Remotion package.json/config/Root.tsx for fresh cloud sandboxes")
    p_init.add_argument("--start-production", action="store_true", help="Write world.ts/story.ts and register episode compositions after PLAN.md passes")
    p_init.add_argument("--words-json", help="Aligned words for blueprint verification; defaults to projects/<slug>/voice/words.json")
    p_init.add_argument("--output", required=True, help="Path to write JSON manifest")
    p_init.add_argument("--force", action="store_true", help="Overwrite existing starter files")
    p_init.add_argument("--upgrade-engine", action="store_true", help="Sync allowlisted shared engine files without touching authored episode files")
    p_init.add_argument("--dry-run", action="store_true", help="Preview --upgrade-engine SHA-256 diff without modifying workspace")
    p_init.set_defaults(func=cmd_init_episode)

    p_up = sub.add_parser("upgrade-engine", help="Upgrade allowlisted shared engine files safely (never touches story/world/cast/guest/script/plan)")
    p_up.add_argument("--remotion-root", required=True, help="Path to Remotion workspace root")
    p_up.add_argument("--slug", default="", help="Optional episode slug to target (defaults to all episodes under src/videos)")
    p_up.add_argument("--dry-run", action="store_true", help="Preview SHA-256 changes without writing files")
    p_up.add_argument("--output", default="", help="Optional JSON report path")
    p_up.set_defaults(func=cmd_upgrade_engine)

    p_bp = sub.add_parser("check-blueprint", help="Verify the directing table and exact beat anchors before scene authoring")
    p_bp.add_argument("--plan", required=True, help="Path to episode PLAN.md")
    p_bp.add_argument("--words-json", help="Aligned words; defaults to voice/words.json next to PLAN.md")
    p_bp.add_argument("--output", required=True, help="Path to write blueprint JSON report")
    p_bp.set_defaults(func=cmd_check_blueprint)

    p_fr = sub.add_parser("check-framing", help="Mathematically validate 9:16 framing against zero-clipping rules")
    framing_input = p_fr.add_mutually_exclusive_group(required=True)
    framing_input.add_argument("--shots-config", help="Legacy shot camera & subject bounds JSON")
    framing_input.add_argument("--story-ts", help="Evaluate exported shots, cameras, bounds and sightline rays throughout the timeline")
    p_fr.add_argument("--remotion-root", help="Workspace containing node_modules/esbuild")
    p_fr.add_argument("--plan", help="Require framing targets and match story shots to the locked PLAN.md")
    p_fr.add_argument("--words-json", help="Aligned words for --plan; defaults to voice/words.json next to PLAN.md")
    p_fr.add_argument("--require-targets", action="store_true", help="Fail story mode if any rendered frame lacks an authored target")
    p_fr.add_argument("--scene", action="store_true", help="Sample actual camera, posed meshes and landmarks in pure Node/Three math")
    p_fr.add_argument("--height", type=int, default=1920, choices=[960, 1920, 2560], help="Output height for the exact karaoke layout scale")
    p_fr.add_argument("--output", required=True, help="Path to write framing JSON report")
    p_fr.add_argument("--aspect", type=float, default=0.5625, help="Viewport aspect ratio (default 9/16 = 0.5625)")
    p_fr.add_argument("--min-margin", type=float, default=0.15, help="Minimum safe edge margin in meters")
    p_fr.add_argument("--warn-only", action="store_true", help="Return exit code 0 even when clips are detected")
    p_fr.set_defaults(func=cmd_check_framing)

    p_sub = sub.add_parser("sync-subtitles", help="Generate clean steady karaoke subtitles_data.ts from words.json")
    p_sub.add_argument("--words-json", required=True, help="Word timestamp JSON ({words: [{word,start,end}]})")
    p_sub.add_argument("--fps", type=int, required=True, help="Video frame rate (30)")
    p_sub.add_argument("--max-words", type=int, required=True, help="Max words per subtitle chunk (e.g. 3 or 4)")
    p_sub.add_argument("--ts-out", required=True, help="Destination subtitles_data.ts path")
    p_sub.add_argument("--output", required=True, help="Path to write alignment report JSON")
    p_sub.add_argument("--accent-purple", default="", help="Comma-separated purple power keywords")
    p_sub.add_argument("--accent-gold", default="", help="Comma-separated gold twist/emphasis keywords")
    p_sub.set_defaults(func=cmd_sync_subtitles)

    p_rc = sub.add_parser("render-cloud", help="OOM-proof resumable chunked 1080p CPU render + FFmpeg concat/mux for Gemini Tasks")
    p_rc.add_argument("--remotion-root", required=True, help="Path to Remotion workspace root")
    p_rc.add_argument("--composition", default="EpisodeShort1080", help="Remotion composition id (default EpisodeShort1080)")
    p_rc.add_argument("--total-frames", type=int, required=True, help="Total frames to render (e.g. 1800)")
    p_rc.add_argument("--chunk-frames", type=int, default=300, help="Frames per resumable chunk (default 300 = 10s)")
    p_rc.add_argument("--audio", default="", help="Optional path to mastered mix.wav to mux into final MP4")
    p_rc.add_argument("--out-video", required=True, help="Destination final MP4 path")
    p_rc.add_argument("--tmp-dir", default=default_tmp_dir(), help="Temp directory cleaned between chunks")
    p_rc.add_argument("--crf", type=int, default=17, help="H.264 CRF quality (default 17)")
    p_rc.add_argument("--gl", default="swangle", choices=["swangle", "angle", "angle-egl", "egl", "swiftshader"], help="Chromium WebGL renderer (swangle for CPU cloud, angle for Windows/macOS GPU)")
    p_rc.add_argument("--concurrency", type=int, default=1, help="Browser concurrency (MUST be 1 on 6.9 GiB / 0 swap cloud boxes)")
    p_rc.add_argument("--keep-chunks", action="store_true", help="Keep intermediate chunk MP4s after concat")
    p_rc.add_argument("--force", action="store_true", help="Re-render existing cached chunks")
    p_rc.add_argument("--dry-run", action="store_true", help="Output chunk plan JSON without running Chromium")
    p_rc.add_argument("--output", required=True, help="Path to write render report JSON")
    p_rc.set_defaults(func=cmd_render_cloud)

    p_cmp = sub.add_parser("compress-ref", help="Compress a master MP4 into a GitHub-safe showcase MP4")
    p_cmp.add_argument("--input", required=True, help="Source master MP4")
    p_cmp.add_argument("--output", required=True, help="Destination compressed MP4 path")
    p_cmp.add_argument("--max-mb", type=float, required=True, help="Maximum allowed output size in MB (e.g. 25)")
    p_cmp.add_argument("--height", type=int, default=1280, help="Output vertical height in pixels (default 1280)")
    p_cmp.add_argument("--crf", type=int, default=25, help="H.264 CRF quality (default 25)")
    p_cmp.add_argument("--report", default="", help="Optional JSON report output path")
    p_cmp.set_defaults(func=cmd_compress_ref)

    p_qa = sub.add_parser("qa-audit", help="Run short_qa.py and verify Voidmetric master thresholds")
    p_qa.add_argument("--video", required=True, help="Path to final rendered MP4")
    p_qa.add_argument("--shots-json", required=True, help="Path to shots.json timeline file")
    p_qa.add_argument("--qa-dir", required=True, help="Directory to save QA contact sheets")
    p_qa.add_argument("--profile", choices=["cloud-1080p", "local-2k"], required=True, help="Target resolution profile (cloud-1080p=1080x1920, local-2k=1440x2560)")
    p_qa.add_argument("--output", required=True, help="Path to write structured QA JSON report")
    p_qa.add_argument("--manifest", help="Path to sealed episode.json")
    p_qa.add_argument("--render-receipt", help="Evaluated Remotion render receipt for this encoded video")
    p_qa.add_argument("--pre-effects", help="QA stills named by six-digit source frame, with screen effects disabled")
    p_qa.add_argument("--reviewer-verdict", help="Path to independent out/reviewer-verdict.json approval receipt")
    p_qa.add_argument("--require-reviewer", action="store_true", help="Fail/INCOMPLETE if no valid independent reviewer verdict is supplied")
    p_qa.set_defaults(func=cmd_qa_audit)

    p_al = sub.add_parser("align-voice", help="Convert voiceover to 48 kHz WAV and extract Whisper word-level timestamps")
    p_al.add_argument("--input", required=True, help="Input voiceover file (.mp3/.wav/.m4a)")
    p_al.add_argument("--wav-out", required=True, help="Output 48 kHz stereo WAV path")
    p_al.add_argument("--words-out", required=True, help="Output words.json path")
    p_al.add_argument("--fps", type=int, required=True, help="Target FPS (30)")
    p_al.add_argument("--model", default="base", help="Whisper model size (tiny/base/small, default base)")
    p_al.add_argument("--language", default="en", help="Spoken language code (default en)")
    p_al.add_argument("--script-text", default="", help="Ground-truth narration text or a SCRIPT.md Voiceover Script block for stable-ts alignment")
    p_al.add_argument("--engine", choices=["auto", "stable-ts", "faster-whisper", "whisper"], default="auto", help="Alignment backend (default auto: stable-ts -> faster-whisper -> whisper)")
    p_al.add_argument("--output", default="", help="Optional compact alignment summary JSON path")
    p_al.set_defaults(func=cmd_align_voice)

    p_seal = sub.add_parser("seal-episode", help="Write and print the versioned release manifest")
    p_seal.add_argument("--remotion-root", required=True)
    p_seal.add_argument("--slug", required=True)
    p_seal.add_argument("--profile", choices=list(release.PROFILES), default="local-2k")
    p_seal.add_argument("--gl", choices=["angle", "swangle"], default="swangle")
    p_seal.add_argument("--output", required=True)
    p_seal.set_defaults(func=cmd_seal_episode)

    p_validate = sub.add_parser("validate-episode", help="Verify episode.json against all sealed workspace inputs")
    p_validate.add_argument("--remotion-root", required=True)
    p_validate.set_defaults(func=cmd_validate_episode)

    p_benchmark = sub.add_parser("check-benchmarks", help="Verify both reviewed benchmark approvals and encoded master hashes")
    p_benchmark.add_argument("--registry", required=True)
    p_benchmark.set_defaults(func=cmd_check_benchmarks)

    p_read_vo = sub.add_parser("read-narration", help="Read the shared spoken-only narration and normalized tokens")
    p_read_vo.add_argument("--script-md", required=True)
    p_read_vo.set_defaults(func=cmd_read_narration)

    p_voice = sub.add_parser("replace-narration", help="Stage, validate and publish voice, subtitles and mix together")
    p_voice.add_argument("--remotion-root", required=True)
    p_voice.add_argument("--slug", required=True)
    p_voice.add_argument("--input", required=True)
    p_voice.add_argument("--model", default="tiny")
    p_voice.add_argument("--accent-purple", default="")
    p_voice.add_argument("--accent-gold", default="")
    p_voice.add_argument("--no-reseal", action="store_true", help="Skip re-sealing episode.json after promoting narration")
    p_voice.set_defaults(func=cmd_replace_narration)
    p_pkg = sub.add_parser("package-pc", help="Create a clean .zip bundle for Voidmetric PC Render Studio (excludes node_modules/temp caches)")
    p_pkg.add_argument("--remotion-root", required=True, help="Path to Remotion workspace root")
    p_pkg.add_argument("--slug", required=True, help="Episode slug to bundle")
    p_pkg.add_argument("--out-zip", required=True, help="Destination .zip path")
    p_pkg.add_argument("--output", required=True, help="Path to write packaging manifest JSON")
    p_pkg.add_argument("--profile", choices=list(release.PROFILES), default="local-2k")
    p_pkg.add_argument("--draft", action="store_true", help="Package for preview without a release manifest")
    p_pkg.set_defaults(func=cmd_package_pc)

    p_srt = sub.add_parser("export-srt", help="Export clean platform-ready .srt captions from words.json")
    p_srt.add_argument("--words-json", required=True, help="Word timestamp JSON ({words: [{word,start,end}]})")
    p_srt.add_argument("--max-words", type=int, default=4, help="Max words per SRT cue (default 4)")
    p_srt.add_argument("--srt-out", required=True, help="Destination .srt path")
    p_srt.add_argument("--output", required=True, help="Path to write export summary JSON")
    p_srt.set_defaults(func=cmd_export_srt)

    p_sc = sub.add_parser("check-script", help="Audit spoken script, lore traceability and optional aligned/visual pacing")
    p_sc.add_argument("--script-md", required=True, help="Episode script with a Voiceover Script section")
    p_sc.add_argument("--lore-md", help="Lore sheet with resolved claim matrix and adversarial audit")
    p_sc.add_argument("--words-json", help="Forced-aligned words.json for measured cadence and duration")
    p_sc.add_argument("--plan-md", help="Locked PLAN.md for opening and visual pacing verification")
    p_sc.add_argument("--cues-json", help="Pillar 1 audio_cues.json with intentional silence windows")
    p_sc.add_argument("--strict", action="store_true", help="Fail warnings and require the beat map, hook cue, and twist window")
    p_sc.add_argument("--release", action="store_true", help="Require the locked inputs and independent lore review")
    p_sc.add_argument("--output", required=True, help="Path to write script audit JSON")
    p_sc.set_defaults(func=cmd_check_script)

    p_bt = sub.add_parser("check-beats", help="Audit spoken-word anticipation and optional visual opening and pacing")
    p_bt.add_argument("--words-json", required=True, help="Word timestamp JSON")
    p_bt.add_argument("--beats-json", required=True, help="Beats JSON ({beats: [{name, frame, keyword, occurrence?}]})")
    p_bt.add_argument("--fps", type=int, required=True, help="Video FPS (30)")
    p_bt.add_argument("--story-ts", help="Enable pacing from story SHOTS, VISUAL_BEATS and IMPACT_FRAMES")
    p_bt.add_argument("--remotion-root", help="Remotion workspace containing esbuild for --story-ts")
    p_bt.add_argument("--shots-json", help="Enable pacing using the shot ranges in an exported shots.json")
    p_bt.add_argument("--check-pacing", action="store_true", help="Enable visual pacing with beats.json timing alone")
    p_bt.add_argument("--release", action="store_true", help="Require −3 to +1f sync and inspect actual encoded opening frames")
    p_bt.add_argument("--video", help="Encoded candidate for release opening verification")
    p_bt.add_argument("--hook-review", help="Opening premise and observed before/after frames reviewed for this candidate")
    p_bt.add_argument("--warn-only", action="store_true", help="Report failures while exiting 0")
    p_bt.add_argument("--output", required=True, help="Path to write beat-sync report JSON")
    p_bt.set_defaults(func=cmd_check_beats)

    p_cam = sub.add_parser("check-camera", help="Anti-tripod camera velocity & burst gate (pre-render --story-ts OR post-render --video)")
    p_cam.add_argument("--story-ts", default="", help="Path to src/videos/<slug>/story.ts for instant pre-render math audit")
    p_cam.add_argument("--remotion-root", default="", help="Path to workspace-remotion root (for resolving esbuild with --story-ts)")
    p_cam.add_argument("--video", default="", help="Optional rendered MP4 for post-render FFT phase-correlation camera audit")
    p_cam.add_argument("--min-median", type=float, default=0.85, help="Minimum median 720p camera speed in px/f (default 0.85; target 1.5-3.6)")
    p_cam.add_argument("--max-hold-pct", type=float, default=45.0, help="Maximum allowed tripod hold %% (<0.5 px/f, default 45.0)")
    p_cam.add_argument("--min-bursts-per-10s", type=float, default=2.5, help="Minimum deliberate camera moves (>=4.5 px/f) per 10s (default 2.5; target 4.5-7.6)")
    p_cam.add_argument("--deliberate-holds", default="", help="Optional JSON of reviewed stationary holds [{a, b, reason, reviewer}] (or export DELIBERATE_HOLDS in story.ts)")
    p_cam.add_argument("--warn-only", action="store_true", help="Return exit code 0 even if tripod thresholds fail")
    p_cam.add_argument("--output", required=True, help="Path to write camera audit JSON report")
    p_cam.set_defaults(func=cmd_check_camera)

    p_det = sub.add_parser("check-determinism", help="Compare sequential, shuffled and partitioned scene state in Three math")
    p_det.add_argument("--story-ts", required=True)
    p_det.add_argument("--remotion-root", required=True)
    p_det.add_argument("--output", required=True)
    p_det.set_defaults(func=cmd_check_determinism)

    p_gr = sub.add_parser("check-grips", help="Verify declared hand-to-prop contact residuals, orientation, guard clearance, and ownership transfers")
    p_gr.add_argument("--story-ts", required=True)
    p_gr.add_argument("--remotion-root", required=True)
    p_gr.add_argument("--output", required=True)
    p_gr.add_argument("--ledger", default="", help="Optional grip interval ledger JSON path (or export GRIP_LEDGER in story.ts)")
    p_gr.add_argument("--require-grips", action="store_true", help="Fail unless active grips pass or ledger explicitly declares owner='none'")
    p_gr.add_argument("--max-pos-error", type=float, default=None, help="Optional override max position error in meters")
    p_gr.add_argument("--max-angle-deg", type=float, default=None, help="Optional override max axis/roll angle error in degrees")
    p_gr.add_argument("--max-transfer-jump", type=float, default=None, help="Optional override max hand<->world transfer discontinuity in meters")
    p_gr.add_argument("--export-crops-dir", default="", help="Optional output folder for native [f-1 | f | f+1] grip/transfer crop strips")
    p_gr.add_argument("--video", default="", help="Rendered MP4 source for --export-crops-dir frame extraction")
    p_gr.add_argument("--composition", default="", help="Remotion composition id (fallback when --video is omitted with --export-crops-dir)")
    p_gr.add_argument("--gl", default="angle", choices=["angle", "swangle", "angle-egl", "egl", "swiftshader"])
    p_gr.add_argument("--crop-size", type=int, default=512, help="Square pixel size for exported grip crops (default 512)")
    p_gr.add_argument("--warn-only", action="store_true", help="Return exit code 0 even if grip checks fail")
    p_gr.set_defaults(func=cmd_check_grips)

    p_wp = sub.add_parser("check-worker-parity", help="Compare lossless renderFrames() multi-frame output at concurrency 1 vs workers N under the same GL backend")
    p_wp.add_argument("--remotion-root", required=True)
    p_wp.add_argument("--composition", default="EpisodeShort2K")
    p_wp.add_argument("--frame-ranges", default="0-15", help="Comma-separated inclusive ranges (e.g. 0-15,80-95)")
    p_wp.add_argument("--frames", default="", help="Optional legacy single-frame list alias")
    p_wp.add_argument("--workers", type=int, default=4, help="Multi-worker concurrency to compare against 1")
    p_wp.add_argument("--msaa", type=int, default=4, help="MSAA samples passed to renderFrames")
    p_wp.add_argument("--gl", default="angle", choices=["angle", "swangle", "angle-egl", "egl", "swiftshader"])
    p_wp.add_argument("--max-diff", type=int, default=0, help="Max allowed per-channel pixel delta (default 0 lossless)")
    p_wp.add_argument("--output", required=True)
    p_wp.set_defaults(func=cmd_check_worker_parity)

    p_doc = sub.add_parser("doctor", help="Verify local Python, Node, FFmpeg, gltf-validator pin, and Voidmetric scripts")
    p_doc.add_argument("--output", default="", help="Optional JSON report path")
    p_doc.set_defaults(func=cmd_doctor)

    p_rp = sub.add_parser("check-ref-pack", help="Validate Stage 3 ref_pack/manifest.json, bake rights, and prop sockets")
    p_rp.add_argument("--manifest", required=True, help="Path to projects/<slug>/ref_pack/manifest.json")
    p_rp.add_argument("--remotion-root", default="", help="Workspace root for verifying relative local_path files")
    p_rp.add_argument("--strict-release", action="store_true", help="Require release_allowed rights and SHA-256 on all local assets")
    p_rp.add_argument("--output", required=True)
    p_rp.set_defaults(func=cmd_check_ref_pack)

    p_rv = sub.add_parser("check-reviewer", help="Verify independent Builder != Reviewer verdict, evidence tags, and frozen hashes")
    p_rv.add_argument("--verdict", required=True, help="Path to out/reviewer-verdict.json")
    p_rv.add_argument("--manifest", default="", help="Optional episode.json to bind manifest_fingerprint")
    p_rv.add_argument("--video", default="", help="Optional encoded MP4 to bind video_sha256")
    p_rv.add_argument("--remotion-root", default="", help="Workspace root for verifying evidence paths")
    p_rv.add_argument("--output", required=True)
    p_rv.set_defaults(func=cmd_check_reviewer)

    p_ev = sub.add_parser("extract-events", help="Extract picture-locked AUDIO_EVENTS / SHOCKWAVES / IMPACT_FRAMES from story.ts into audio/events.json")
    p_ev.add_argument("--story-ts", required=True, help="Path to src/videos/<slug>/story.ts")
    p_ev.add_argument("--remotion-root", default="", help="Path to workspace-remotion root (for resolving esbuild)")
    p_ev.add_argument("--output", required=True, help="Destination events.json path (e.g. projects/<slug>/audio/events.json)")
    p_ev.set_defaults(func=cmd_extract_events)

    p_fg = sub.add_parser("forge-asset", help="Voidmetric v5.0 local RTX GPU Asset Forge (TripoSG / PartCrafter / UniRig + Blender Auto-Skin)")
    p_fg.add_argument("--mode", choices=["triposg", "partcrafter", "unirig", "full-rig"], default="triposg", help="Forge pipeline mode")
    p_fg.add_argument("--input", required=True, help="Input 2D reference image (.png/.jpg/.webp) or 3D mesh (.glb/.fbx/.obj for unirig)")
    p_fg.add_argument("--out-glb", required=True, help="Destination .glb path")
    p_fg.add_argument("--faces", type=int, default=30000, help="Target mesh face count (default 30000)")
    p_fg.add_argument("--steps", type=int, default=50, help="Diffusion inference steps (default 50)")
    p_fg.add_argument("--num-parts", type=int, default=4, help="PartCrafter part count (2..12, default 4)")
    p_fg.add_argument("--rmbg", action="store_true", help="Remove background automatically in PartCrafter")
    p_fg.add_argument("--seed", type=int, default=42, help="Deterministic RNG seed")
    p_fg.add_argument("--bake-texture", action="store_true", help="Project 2D reference colors onto UV-unwrapped .glb via headless Blender 4.5")
    p_fg.add_argument("--optimize", action="store_true", help="Run gltf-transform optimize on output .glb")
    p_fg.add_argument("--lab-dir", default="", help="Optional override for voidmetric-ai-lab root")
    p_fg.add_argument("--output", default="", help="Optional JSON report path")
    p_fg.set_defaults(func=cmd_forge_asset)

    p_cm = sub.add_parser("convert-motion", help="Voidmetric v6.0 Mixamo .fbx / .bvh -> official VRM 1.0 .vrma motion converter")
    p_cm.add_argument("--input", required=True, help="Input Mixamo .fbx or .bvh motion clip")
    p_cm.add_argument("--out-vrma", required=True, help="Destination .vrma path")
    p_cm.add_argument("--fps", type=int, default=30, help="Target sample FPS (default 30)")
    p_cm.add_argument("--lab-dir", default="", help="Optional override for voidmetric-ai-lab root")
    p_cm.add_argument("--output", default="", help="Optional JSON report path")
    p_cm.set_defaults(func=cmd_convert_motion)

    p_fa = sub.add_parser("forge-audio", help="Local RTX AI Audio Studio (Kokoro-82M / MOSS-SFX v2 / ACE-Step 1.5)")
    p_fa.add_argument("--engine", choices=["kokoro", "moss-sfx", "acestep"], required=True, help="Local AI audio engine")
    p_fa.add_argument("--out-wav", required=True, help="Destination 48 kHz 24-bit WAV path")
    p_fa.add_argument("--text", default="", help="Narration script text (Kokoro)")
    p_fa.add_argument("--voice", default="am_michael", help="Kokoro voice id (default am_michael)")
    p_fa.add_argument("--speed", type=float, default=1.08, help="Narration speaking speed (default 1.08)")
    p_fa.add_argument("--prompt", default="", help="Bespoke acoustic SFX or soundtrack description (for moss-sfx / acestep)")
    p_fa.add_argument("--negative-prompt", default="low quality, muffled, speech, voices", help="Negative prompt (for moss-sfx)")
    p_fa.add_argument("--lyrics", default="[Instrumental]", help="Optional lyrics (for acestep; default [Instrumental])")
    p_fa.add_argument("--bpm", type=int, default=124, help="Target BPM (for acestep)")
    p_fa.add_argument("--duration", type=float, default=4.0, help="Target duration in seconds (for moss-sfx / acestep)")
    p_fa.add_argument("--steps", type=int, default=50, help="Diffusion steps (50 for moss-sfx, 8 for acestep)")
    p_fa.add_argument("--cfg", type=float, default=4.5, help="CFG guidance scale")
    p_fa.add_argument("--seed", type=int, default=42, help="Deterministic RNG seed")
    p_fa.add_argument("--lab-dir", default="", help="Optional override for voidmetric-ai-lab root")
    p_fa.add_argument("--output", default="", help="Optional JSON report path")
    p_fa.set_defaults(func=cmd_forge_audio)

    p_ba = sub.add_parser("batch-audio", help="1-click batch Voice + ACE-Step BGM + MOSS-SFX generation & mix.wav mastering from audio_cues.json")
    p_ba.add_argument("--cues", required=True, help="Path to projects/<slug>/audio/audio_cues.json")
    p_ba.add_argument("--include-voice", action="store_true", help="Generate narrator voiceover if voice_spec.text or SCRIPT.md script is present")
    p_ba.add_argument("--include-bgm", action="store_true", default=True, help="Generate music.wav from music_prompt (default true)")
    p_ba.add_argument("--no-bgm", dest="include_bgm", action="store_false", help="Skip BGM generation")
    p_ba.add_argument("--include-sfx", action="store_true", default=True, help="Generate all sfx_prompts entries (default true)")
    p_ba.add_argument("--no-sfx", dest="include_sfx", action="store_false", help="Skip SFX generation")
    p_ba.add_argument("--skip-existing", action="store_true", help="Skip stems whose WAV already exists cleanly")
    p_ba.add_argument("--align-voice", action="store_true", default=True, help="Run stable-ts alignment when voice is generated")
    p_ba.add_argument("--remaster", action="store_true", default=True, help="Run audio_studio.mjs to master mix.wav afterward")
    p_ba.add_argument("--lab-dir", default="", help="Optional override for voidmetric-ai-lab root")
    p_ba.set_defaults(func=cmd_batch_audio)

    p_ps = sub.add_parser("forge-puppet-svg", help="Convert 2D bold-ink A-pose character image(s) into a Voidmetric layered SVG puppet")
    p_ps.add_argument("--input", required=True, help="Base A-pose character PNG/JPG on solid white/flat background")
    p_ps.add_argument("--out-svg", required=True, help="Destination layered .svg path (e.g. public/assets/characters/<char>/guest_master.svg)")
    p_ps.add_argument("--expr-shock", default="", help="Optional aligned shock expression PNG/JPG")
    p_ps.add_argument("--expr-intense", default="", help="Optional aligned intense/awakened expression PNG/JPG")
    p_ps.add_argument("--expr-smirk", default="", help="Optional aligned smirk expression PNG/JPG")
    p_ps.add_argument("--expr-wince", default="", help="Optional aligned wince/pain expression PNG/JPG")
    p_ps.add_argument("--expr-shout", default="", help="Optional aligned shout expression PNG/JPG")
    p_ps.add_argument("--keep-baked-face", action="store_true", help="Keep static drawn face instead of auto-blanking for live code-driven Canvas2D expressions")
    p_ps.add_argument("--bg-thresh", type=int, default=24, help="Border flood-fill background tolerance (default 24)")
    p_ps.add_argument("--filter-speckle", type=int, default=8, help="vtracer speckle filter size (default 8)")
    p_ps.add_argument("--color-precision", type=int, default=6, help="vtracer color precision bits (default 6)")
    p_ps.add_argument("--debug-png", default="", help="Optional segmentation & pivot debug PNG output")
    p_ps.add_argument("--output", default="", help="Optional JSON report path")
    p_ps.set_defaults(func=cmd_forge_puppet_svg)

    p_cps = sub.add_parser("check-puppet-svg", help="Fail-closed check for unbroken GPU-bendable limb + separate-hands + code-face SVG puppets")
    p_cps.add_argument("--svg", required=True, help="Path to forged character .svg file")
    p_cps.add_argument("--allow-baked-face", action="store_true", help="Allow static/image-swapped face instead of code-driven faceplate")
    p_cps.add_argument("--output", default="", help="Optional JSON report path")
    p_cps.set_defaults(func=cmd_check_puppet_svg)

    return p


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
