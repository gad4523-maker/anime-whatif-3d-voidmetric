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
import json
import math
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Any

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

    word_frames: set[tuple[str, int]] = set()
    if words_path:
        try:
            aligned = _normalized_aligned_words(json.loads(words_path.read_text(encoding="utf-8-sig")))
            word_frames = {
                (str(w.get("word", w.get("text", ""))).strip(".,!?;:\"'").casefold(), round(float(w["start"]) * 30))
                for w in aligned
            }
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
            if kind.lower() == "word" and (label.strip(".,!?;:\"'").casefold(), anchor) not in word_frames:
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
        key_frames = [int(k) for k in keys[1].split(",")] if keys else []
        fovs = [float(v) for v in lenses[1].split(",")] if lenses else []
        if (not key_frames or key_frames[0] != a or key_frames != sorted(set(key_frames)) or key_frames[-1] >= b
            or len(fovs) not in {1, len(key_frames)} or not all(0 < v < 180 for v in fovs)
            or not re.search(r";\s*move=[^;]+", motion) or not re.search(rf";\s*peak=\d+(?:\.\d+)?px/f(?:;|$)", motion)
            or not re.search(rf";\s*roll={number}(?:\.\.{number})?deg(?:;|$)", motion)):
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


def cmd_init_episode(args: argparse.Namespace) -> None:
    slug = re.sub(r"[^a-z0-9_-]+", "-", args.slug.strip().lower()).strip("-")
    if not slug:
        fail("Slug must contain alphanumeric characters.")

    remotion_root = Path(args.remotion_root).resolve()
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
    for sub in ["voice", "audio", "refs", "rigs3d", "stills_3d", "out"]:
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
        for rel in ["package.json", "remotion.config.ts", "tsconfig.json", "src/index.ts", "src/voidmetric_deps.d.ts"]:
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
    if (bootstrap and root_current is None) or (production and (root_current == root_cast or bootstrap and args.force)):
        root_dst.parent.mkdir(parents=True, exist_ok=True)
        root_dst.write_text(root_full if production else root_cast, encoding="utf-8")
        copied_files.append(str(root_dst))

    # Always ensure bundled OFL Montserrat-Black font + public/assets drop folder exist!
    copy_if_missing(
        TEMPLATES_DIR / "starter-remotion" / "public" / "fonts" / "Montserrat-Black.ttf",
        remotion_root / "public" / "fonts" / "Montserrat-Black.ttf",
    )
    (remotion_root / "public" / "assets").mkdir(parents=True, exist_ok=True)

    # Voidmetric v5.0 3D Anime Rig core, IK/Spring Motion, Weapons/Props, Optional VRM & Cel-GLB Loaders, Channel MC & Guest starter
    for rig_file, dst_name in [
        ("rig3d_core.ts", "rig3d_core.ts"),
        ("rig3d_mc.ts", "rig3d_mc.ts"),
        ("rig3d_guest_template.ts", "rig3d_guest.ts"),
        ("anim3d_core.ts", "anim3d_core.ts"),
        ("props3d_core.ts", "props3d_core.ts"),
        ("vrm_core.ts", "vrm_core.ts"),
        ("asset3d_core.ts", "asset3d.ts"),
    ]:
        copy_if_missing(TEMPLATES_DIR / "rigs3d" / rig_file, src_dir / dst_name)

    # Custom 3D GLSL VFX + Destruction/Voronoi/Rapier/CSG + Deterministic Quarks + Sakuga FX + Ghibli/Shinkai World Primitives
    copy_if_missing(TEMPLATES_DIR / "vfx" / "vfx3d_core.ts", src_dir / "vfx3d.ts")
    copy_if_missing(TEMPLATES_DIR / "vfx" / "destruct3d_core.ts", src_dir / "destruct3d.ts")
    copy_if_missing(TEMPLATES_DIR / "vfx" / "particles3d_core.ts", src_dir / "particles3d.ts")
    copy_if_missing(TEMPLATES_DIR / "composition" / "world_fx_core.ts", src_dir / "world_fx.ts")
    for comp_file in [
        "Subtitles.tsx",
        "sakuga_fx.tsx",
        "cam3d_core.ts",
        "env3d_core.ts",
        "lights.ts",
        "subtitles_data.ts",
        *(["LookCheck3D.tsx", "story.ts", "cast.ts", "world.ts"] if production else []),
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
    for tpl_name, dst_name in [
        ("LORE_FACT_SHEET_template.md", "LORE_FACT_SHEET.md"),
        ("SCRIPT_template.md", "SCRIPT.md"),
        ("PLAN_template.md", "PLAN.md"),
    ]:
        src = TEMPLATES_DIR / "docs" / tpl_name
        dst = proj_dir / dst_name
        if not dst.exists() or (args.force and not (args.start_production and dst_name == "PLAN.md")):
            txt = src.read_text(encoding="utf-8")
            txt = txt.replace("{{EPISODE_TITLE}}", args.title).replace("{{EPISODE_SLUG}}", slug)
            dst.write_text(txt, encoding="utf-8")
            copied_files.append(str(dst))

    out_path = Path(args.output).resolve()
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
        "next_steps": [
            "1. If on a fresh cloud sandbox, run `npm install` in remotion_root and `pip install numpy scipy pillow`.",
            "2. Complete Canon Fact-Check & fill LORE_FACT_SHEET.md (flagging any manga spoilers).",
            "3. Draft SCRIPT.md (150-175 words, 52-62 s), finish the adversarial lore audit, and run check-script --strict.",
            "4. Build guest 3D anime rig(s) in rig3d_guest.ts, export .glb, and get turnaround approval.",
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
    pos, look = _xyz(sample["pos"]), _xyz(sample["look"])
    fov, roll = float(sample["fov"]), float(sample["roll"])
    if not (0 < fov < 180 and math.isfinite(roll)) or pos == look:
        raise ValueError("invalid lens, roll, or coincident pos/look")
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
    data = _eval_story_cam_samples(story_path, root, framing=True)
    samples_by_id: dict[Any, list[dict[str, Any]]] = {s["id"]: [] for s in data["shots"]}
    for sample in data["samples"]:
        samples_by_id[sample["sid"]].append(sample)

    plan_shots: dict[Any, dict[str, Any]] = {}
    plan_issues: list[str] = []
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
    require_targets = bool(args.require_targets or args.plan or data["hasTargets"])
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
                record("ERROR", "shot", "No FRAMING_TARGETS at rendered frame", f)
            hero_eyes = False
            for target in sample["targets"]:
                num_targets += 1
                name = target.get("name", "target")
                try:
                    lo, hi = _bounds(target)
                    eyes = _target_points(target.get("eyes"))
                    contacts = _target_points(target.get("contact"))
                except (ValueError, TypeError, KeyError) as exc:
                    record("ERROR", name, str(exc), f)
                    continue

                margins = {"left": math.inf, "right": math.inf, "top": math.inf, "bottom": math.inf}
                for x in (lo[0], hi[0]):
                    for y in (lo[1], hi[1]):
                        for z in (lo[2], hi[2]):
                            _, _, depth, cx, cy = project([x, y, z])
                            minimum("near_depth_m", depth, f, name)
                            if depth < shot.get("near", 0.12) or depth > shot.get("far", 1200):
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
                        if depth < shot.get("near", 0.12) or depth > shot.get("far", 1200) or abs(px) > 1 or abs(py) > 1:
                            record("CLIP_ERROR", name, f"Critical {kind} point outside frustum", f)
                        if protect_subtitles and kind == "eyes":
                            minimum("eyes_y_ndc", py, f, name)
                            if py < -0.35:
                                record("SUBTITLE_ERROR", name, "Eyes below subtitle-safe NDC y=-0.35", f)
                        num_rays += 1
                        for blocker, blocker_lo, blocker_hi in blockers:
                            if _segment_hits_box(pos, point, blocker_lo, blocker_hi):
                                record("OCCLUSION_ERROR", name, f"{blocker} blocks {kind} sightline", f)
            if require_targets and protect_subtitles and not hero_eyes:
                record("ERROR", "shot", "Medium/closeup has no explicit eyes point", f)

        failures = any(i["severity"] != "TIGHT_WARNING" for i in issues.values())
        reports.append({
            "shot_id": shot["id"], "shot_type": shot_type,
            "sampled_frames": len(samples), "target_checks": num_targets, "sightline_rays": num_rays,
            "extremes": extremes, "issues": list(issues.values()),
            "status": "FAIL" if failures else "WARN" if issues else "PASS" if num_targets else "UNCHECKED",
        })

    failed_shots = [r["shot_id"] for r in reports if r["status"] == "FAIL"]
    failed = bool(failed_shots or plan_issues)
    report = {
        "mode": "story-ts", "aspect": args.aspect, "min_margin_m": args.min_margin,
        "overall_status": "FAIL" if failed else "PASS",
        "sampled_frames": len(data["samples"]), "total_shots": len(reports),
        "target_checks": sum(r["target_checks"] for r in reports),
        "has_targets": data["hasTargets"], "has_occluders": data["hasOccluders"],
        "failed_shots": failed_shots, "plan_issues": plan_issues, "shots": reports,
    }
    write_json(Path(args.output), report)
    print(f"Framing check {report['overall_status']} ({len(data['samples'])} camera samples, "
          f"{report['target_checks']} target checks, {len(failed_shots)} failed shots). Report: {args.output}")
    if failed and not args.warn_only:
        sys.exit(1)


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

    purple_kw = {w.strip().lower() for w in (args.accent_purple or "").split(",") if w.strip()}
    gold_kw = {w.strip().lower() for w in (args.accent_gold or "").split(",") if w.strip()}

    chunks: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []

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
        clean = re.sub(r"[^a-z0-9'-]+", "", text.lower())
        tone = "purple" if clean in purple_kw else ("gold" if clean in gold_kw else "normal")

        if cur and (f_start - cur[-1]["fEnd"]) > int(round(0.35 * fps)):
            flush()
        cur.append({"text": text, "fStart": f_start, "fEnd": f_end, "tone": tone})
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
    video = Path(args.video).resolve()
    shots_json = Path(args.shots_json).resolve()
    qa_dir = Path(args.qa_dir).resolve()
    short_qa = PACK_ROOT / "scripts" / "short_qa.py"

    if not video.exists():
        fail(f"Video not found: {video}")
    if not shots_json.exists():
        fail(f"shots.json not found: {shots_json}")
    if not short_qa.exists():
        fail(f"short_qa.py missing at: {short_qa}")

    expected_dims = (1080, 1920) if args.profile == "cloud-1080p" else (1440, 2560)

    uv_bin = shutil.which("uv")
    if uv_bin:
        qa_cmd = [uv_bin, "run", "--with", "numpy", "--with", "pillow", str(short_qa), str(video), str(qa_dir), str(shots_json)]
    else:
        qa_cmd = [sys.executable, str(short_qa), str(video), str(qa_dir), str(shots_json)]

    proc = subprocess.run(qa_cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        fail(f"short_qa.py failed (exit {proc.returncode}): {proc.stderr.strip() or proc.stdout.strip()}")

    raw_out = proc.stdout
    specs_m = re.search(r"SPECS\s+(\d+)x(\d+)\s+(\d+)/1 fps,\s+(\d+) frames,\s+([\d.]+) s", raw_out)
    lufs_m = re.search(r"LOUDNESS I:\s*([-\d.]+)\s*LUFS\s*\|\s*LRA:\s*([\d.]+)\s*LU\s*\|\s*Peak:\s*([-\d.]+)\s*dBFS", raw_out)
    frames_m = re.search(r"FRAMES\s+(\d+);\s+black\s+(\[[^\]]*\]);\s+unplanned white\s+(\[[^\]]*\]);\s+frozen spans >=12f\s+(\[[^\]]*\])", raw_out)
    motion_m = re.search(r"MOTION mean diff\s+([\d.]+);\s+frames with diff<0\.3 \(held\):\s+(\d+)\s+\((\d+)%\)", raw_out)

    failures: list[str] = []
    parsed: dict[str, Any] = {
        "profile": args.profile,
        "expected_dims": f"{expected_dims[0]}x{expected_dims[1]}",
        "video": str(video),
        "qa_dir": str(qa_dir),
        "size_mb": round(video.stat().st_size / (1024 * 1024), 2),
    }

    if specs_m:
        w, h, fps, nframes, dur = int(specs_m.group(1)), int(specs_m.group(2)), int(specs_m.group(3)), int(specs_m.group(4)), float(specs_m.group(5))
        parsed.update({"width": w, "height": h, "fps": fps, "frames": nframes, "duration_s": dur})
        if (w, h) != expected_dims:
            failures.append(f"Expected {expected_dims[0]}x{expected_dims[1]} ({args.profile}), got {w}x{h}")
        if fps != 30:
            failures.append(f"Expected 30 fps, got {fps}")
    else:
        failures.append("Could not parse SPECS line from short_qa.py output")

    if lufs_m:
        lufs, lra, peak = float(lufs_m.group(1)), float(lufs_m.group(2)), float(lufs_m.group(3))
        parsed.update({"lufs": lufs, "lra_lu": lra, "peak_dbfs": peak})
        if not (-16.5 <= lufs <= -13.0):
            failures.append(f"Loudness {lufs} LUFS outside target [-16.5, -13.0]")
    else:
        failures.append("Could not parse LOUDNESS line from short_qa.py output")

    if frames_m:
        black = frames_m.group(2)
        frozen = frames_m.group(4)
        parsed.update({"black_frames": black, "unplanned_white": frames_m.group(3), "frozen_spans": frozen})
        if black != "[]":
            failures.append(f"Black frames detected: {black}")
        if frozen != "[]":
            failures.append(f"Frozen spans >=12f detected: {frozen}")

    if motion_m:
        mean_diff, held_n, held_pct = float(motion_m.group(1)), int(motion_m.group(2)), int(motion_m.group(3))
        parsed.update({"mean_diff": mean_diff, "held_frames": held_n, "held_pct": held_pct})
        if held_pct > 5:
            failures.append(f"Held frames {held_pct}% exceeds 5% limit")

    parsed["status"] = "PASS" if not failures else "FAIL"
    parsed["failures"] = failures
    parsed["raw_report"] = raw_out.strip()

    out_path = Path(args.output).resolve()
    write_json(out_path, parsed)
    print(f"QA Audit [{args.profile}] {parsed['status']} ({len(failures)} failures). Report written to: {out_path}")
    if failures:
        sys.exit(1)


# ---------------------------------------------------------------------------
# 7. align-voice (Convert voice to 48 kHz stereo WAV + Whisper word timestamps)
# ---------------------------------------------------------------------------
def cmd_align_voice(args: argparse.Namespace) -> None:
    src = Path(args.input).resolve()
    if not src.exists():
        fail(f"Input voiceover not found: {src}")

    wav_out = Path(args.wav_out).resolve()
    words_out = Path(args.words_out).resolve()
    wav_out.parent.mkdir(parents=True, exist_ok=True)
    words_out.parent.mkdir(parents=True, exist_ok=True)

    # FFmpeg cannot overwrite its own input. Batch and Tab 4 align a generated
    # voice.wav in place, so convert into a sibling file and atomically replace.
    temp_out: Path | None = None
    try:
        if src == wav_out:
            with tempfile.NamedTemporaryFile(dir=wav_out.parent, suffix=".wav", delete=False) as tmp:
                temp_out = Path(tmp.name)
        ff = subprocess.run(
            ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src),
             "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le", str(temp_out or wav_out)],
            capture_output=True, text=True,
        )
        if ff.returncode != 0:
            fail(f"FFmpeg WAV conversion failed: {ff.stderr.strip()}")
        if temp_out is not None:
            os.replace(temp_out, wav_out)
    finally:
        if temp_out is not None:
            temp_out.unlink(missing_ok=True)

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

    payload = {
        "source": str(src),
        "wav_48k": str(wav_out),
        "engine": engine,
        "duration_s": round(dur_s, 3),
        "fps": fps,
        "total_frames": total_frames,
        "word_count": len(words),
        "words": words,
    }
    write_json(words_out, payload)
    if args.output:
        write_json(Path(args.output).resolve(), {k: v for k, v in payload.items() if k != "words"})
    print(f"Success! Aligned {len(words)} words ({dur_s:.2f}s = {total_frames}f @ {fps}fps via {engine}) -> {words_out}")


# ---------------------------------------------------------------------------
# 8. package-pc (Pure-Python Zip Exporter for Voidmetric PC Render Studio — Zero External `zip` Binary!)
# ---------------------------------------------------------------------------
def cmd_package_pc(args: argparse.Namespace) -> None:
    remotion_root = Path(args.remotion_root).resolve()
    slug = args.slug.strip()
    out_zip = Path(args.out_zip).resolve()

    if not (remotion_root / "package.json").exists():
        fail(f"package.json not found in remotion_root: {remotion_root}")
    proj_dir = remotion_root / "projects" / slug
    if not proj_dir.exists():
        fail(f"Episode project directory not found: {proj_dir}")

    skip_dirs = {"node_modules", ".git", "remotion-tmp", "__pycache__", ".venv", "stills_3d", "qa_3d", "qa"}
    skip_suffixes = {".pyc", ".pyo", ".tmp"}

    out_zip.parent.mkdir(parents=True, exist_ok=True)
    file_count = 0
    found_mix = False
    found_shots = False
    bundled_3d_assets: list[str] = []

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for dirpath, dirnames, filenames in os.walk(remotion_root):
            cur = Path(dirpath)
            dirnames[:] = [
                d for d in dirnames
                if d not in skip_dirs and not d.endswith("_chunks") and not d.startswith("remotion-webpack-bundle-")
            ]
            # Only include the requested episode inside projects/ (skip unrelated episodes to keep zip small!)
            if cur == remotion_root / "projects":
                dirnames[:] = [d for d in dirnames if d == slug]

            for fn in filenames:
                fp = cur / fn
                if fp.suffix.lower() in skip_suffixes or fp == out_zip:
                    continue
                if fn.endswith(("_silent.mp4", "2K.mp4", "2k.mp4")) and "references" not in fp.parts:
                    continue
                rel = fp.relative_to(remotion_root)
                arcname = Path(remotion_root.name) / rel
                zf.write(fp, arcname.as_posix())
                file_count += 1
                if fp.suffix.lower() in (".glb", ".gltf", ".vrm", ".vrma"):
                    bundled_3d_assets.append(rel.as_posix())
                if re.match(r"mix.*\.wav$", fn):
                    found_mix = True
                if re.match(r"shots.*\.json$", fn):
                    found_shots = True

        # Always bundle short_qa.py into the zip so Voidmetric PC Render Studio can run full QA & contact sheets!
        qa_src = PACK_ROOT / "scripts" / "short_qa.py"
        if qa_src.exists():
            qa_arc = (Path(remotion_root.name) / "scripts" / "short_qa.py").as_posix()
            if qa_arc not in zf.namelist():
                zf.write(qa_src, qa_arc)
                file_count += 1

    size_mb = round(out_zip.stat().st_size / (1024 * 1024), 2)
    report = {
        "status": "ok",
        "slug": slug,
        "out_zip": str(out_zip),
        "file_count": file_count,
        "size_mb": size_mb,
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
        line = re.sub(r"^([-*+] |\d+[.)] )", "", line)
        line = re.sub(r"\[([^\]\n]+)\]\([^)\n]+\)", r"\1", line)
        line = re.sub(r"\[[^\]\n]*\]", "", line)  # Inline stage directions
        lines.append(re.sub(r"\*\*([^*]+)\*\*|``?([^`]+)``?", lambda m: m[1] or m[2], line))
    return " ".join(" ".join(lines).split())


def _narration_from_text(raw: str, *, allow_unsectioned: bool = False) -> str:
    body = _md_section(raw, r"Voiceover\s+Script")
    if body is None:
        return _clean_narration(raw) if allow_unsectioned else ""
    fenced = re.search(r"^(`{3,}|~{3,})[^\n]*\n(.*?)^\1[ \t]*$", body, re.M | re.S)
    return _clean_narration(fenced[2] if fenced else body)


def _extract_script_voice_text(script_md: Path, *, allow_unsectioned: bool = False) -> str:
    if not script_md.exists():
        return ""
    return _narration_from_text(
        script_md.read_text(encoding="utf-8-sig"), allow_unsectioned=allow_unsectioned,
    )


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
    return [w.casefold().replace("’", "'") for w in _NARRATION_WORD.findall(text)]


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


def _lore_findings(raw: str, narration: str, *, require_coverage: bool = False) -> list[tuple[str, str]]:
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
            claim_ids.add(claim[1].upper())
        if matches:
            start = matches[0]
            covered[start:start + len(clause_words)] = [True] * len(clause_words)
        if row[3].strip(" `*").upper() != "PASS":
            issues.append(("CLAIM_VERDICT", f"Claim row {i} has a verdict other than PASS."))
    if require_coverage and any(not value for value in covered):
        first = covered.index(False)
        excerpt = " ".join(narration_words[first:first + 12])
        issues.append(("CLAIM_COVERAGE", f"Unaudited narration beginning with '{excerpt}': map every spoken clause to a C (canon) or E (inference) row."))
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
                           opener: list[str], hook: list[str]) -> dict[str, Any]:
    meta = raw if isinstance(raw, dict) else {}
    rows = _normalized_aligned_words(raw)
    if not isinstance(rows, list) or not rows:
        raise ValueError("words.json requires a nonempty words array")
    timed_tokens: list[tuple[str, float, float]] = []
    starts: list[float] = []
    ends: list[float] = []
    for row in rows:
        a, b = float(row["start"]), float(row["end"])
        if not math.isfinite(a) or not math.isfinite(b) or not 0 <= a <= b or (starts and a < starts[-1]):
            raise ValueError("word times must be finite, nonnegative and ordered by start")
        text = _words_in(str(row.get("word", row.get("text", ""))))
        if not text:
            continue
        starts.append(a)
        ends.append(b)
        timed_tokens.extend((word, a, b) for word in text)
    if not starts or max(ends) <= starts[0]:
        raise ValueError("no timed narration words with positive duration")
    last_end = max(ends)
    media_duration = float(meta.get("duration_s", last_end))
    if not math.isfinite(media_duration) or media_duration <= 0:
        raise ValueError("duration_s must be finite and positive")
    elapsed = max(last_end, media_duration)
    gaps = []
    prior_end, active_seconds = ends[0], ends[0] - starts[0]
    for a, b in zip(starts[1:], ends[1:]):
        if a > prior_end:
            gaps.append({"start_s": prior_end, "end_s": a, "raw_s": a - prior_end,
                         "uncovered_s": _longest_uncovered_gap(prior_end, a, windows)})
        active_seconds += max(0.0, b - max(a, prior_end))
        prior_end = max(b, prior_end)
    prefix = [word for word, _, _ in timed_tokens[:len(opener)]]
    i = _phrase_index(prefix, hook) if hook else None
    hook_time = timed_tokens[i][1] if i is not None else None
    return {
        "duration_s": elapsed, "first_word_s": starts[0], "last_word_end_s": last_end,
        "spoken_wpm": round(len(timed_tokens) * 60 / (last_end - starts[0]), 1),
        "articulation_wpm": round(len(timed_tokens) * 60 / active_seconds, 1) if active_seconds else None,
        "aligned_word_count": len(timed_tokens), "hook_word_start_s": hook_time,
        "longest_raw_gap_s": max((g["raw_s"] for g in gaps), default=0),
        "longest_unintended_gap_s": max((g["uncovered_s"] for g in gaps), default=0),
        "dead_air": [g for g in gaps if g["uncovered_s"] > _MAX_VOICE_PAUSE_SECONDS + 1e-9],
        "intentional_silence_windows_s": windows,
    }


def cmd_check_script(args: argparse.Namespace) -> None:
    issues: list[dict[str, Any]] = []

    def issue(severity: str, code: str, message: str) -> None:
        issues.append({"severity": severity, "code": code, "message": message})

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
            for code, message in _lore_findings(lore, narration, require_coverage=args.strict):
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
            voice = _aligned_voice_metrics(_read_qa_json(args.words_json), windows, opener, hook)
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

    def clean_tok(s: str) -> str:
        return re.sub(r"[^a-z0-9]+", "", s.lower())

    results: list[dict[str, Any]] = []
    late_count = 0
    for b in beats:
        name = b.get("name", "beat")
        v_frame = int(b.get("frame", b.get("impact_frame", 0)))
        raw_kw = str(b.get("keyword") or b.get("word") or b.get("text") or "")
        kw = clean_tok(raw_kw)
        occ = int(b.get("occurrence", 1))
        matches = [w for w in words if clean_tok(str(w.get("word", w.get("text", "")))) == kw]
        if not kw or not 1 <= occ <= len(matches):
            results.append({"name": name, "keyword": raw_kw, "status": "MISSING_WORD"})
            late_count += 1
            continue
        w = matches[occ - 1]
        w_frame = int(round(float(w["start"]) * fps))
        delta = v_frame - w_frame  # Negative values anticipate the beat.
        if -6 <= delta <= 2:
            st = "PASS"
        elif delta > 2:
            st = "LATE_VISUAL"
            late_count += 1
        else:
            st = "EARLY_WARNING"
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
    write_json(Path(args.output).resolve(), report)
    pacing_label = f", visual pacing {report['pacing']['status']}" if "pacing" in report else ""
    print(f"Beat-sync check {report['overall_status']} ({late_count} late/missing beats{pacing_label}). Report written to: {args.output}")
    if report["overall_status"] == "FAIL" and not args.warn_only:
        sys.exit(1)


# ---------------------------------------------------------------------------
# 11. check-camera (Anti-Tripod Cinema Camera Velocity & Burst Auditor!)
# ---------------------------------------------------------------------------
def _eval_story_cam_samples(story_ts: Path, remotion_root: Path, *, framing: bool = False, pacing: bool = False) -> dict[str, Any]:
    """Evaluate the episode module with the workspace's esbuild."""
    node_bin = shutil.which("node")
    if not node_bin:
        fail("Node.js not found on PATH (required to evaluate story.ts).")

    js_probe = r"""
const path = require("path");
const { createRequire } = require("module");
const remotionRoot = process.argv[1];
const storyTs = process.argv[2];
const mode = process.argv[3];
const framing = mode === "framing";
const req = createRequire(path.join(remotionRoot, "package.json"));
let esbuild;
try { esbuild = req("esbuild"); } catch (e) {
  throw new Error("Could not resolve esbuild from " + remotionRoot + ": " + e.message);
}
const built = esbuild.buildSync({
  entryPoints: [storyTs],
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
for (let f = 0; f < total; f++) {
  const s = typeof exp.shotAt === "function"
    ? exp.shotAt(f)
    : shots.find((q) => f >= q.a && f < q.b);
  if (framing && (!s || f < s.a || f >= s.b)) throw new Error("No primary SHOTS range at frame " + f);
  const visible = framing && typeof exp.layersAt === "function"
    ? exp.layersAt(f).filter((layer) => layer.alpha > 0).map((layer) => layer.id)
    : [s?.id ?? shots[shots.length - 1].id];
  if (!visible.length) throw new Error("No visible shot layer at frame " + f);
  const animF = typeof exp.framingFrameAt === "function" ? exp.framingFrameAt(f) : f;
  for (const sid of new Set(visible)) {
    const shot = byId.get(sid);
    if (!shot) throw new Error("Unknown active shot " + sid + " at frame " + f);
    const c = exp.camAt(sid, animF);
    const sample = { f, sid, pos: c.pos, look: c.look, fov: c.fov ?? 40, roll: c.roll ?? 0 };
    if (framing) {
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
  hasTargets: exp.FRAMING_TARGETS != null, hasOccluders: exp.OCCLUDERS != null, samples,
}));
}
"""
    proc = subprocess.run(
        [node_bin, "-e", js_probe, str(remotion_root), str(story_ts), "pacing" if pacing else "framing" if framing else "motion"],
        capture_output=True, encoding="utf-8",
    )
    if proc.returncode != 0:
        detail = proc.stderr.strip() or proc.stdout.strip()
        if pacing:
            raise ValueError(f"Failed evaluating story.ts visual events:\n{detail}")
        fail(f"Failed evaluating story.ts cameras:\n{detail}")
    return json.loads(proc.stdout)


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


def cmd_check_camera(args: argparse.Namespace) -> None:
    if not args.story_ts and not args.video:
        fail("Pass either --story-ts (+ --remotion-root) OR --video to `check-camera`.")

    min_median = float(args.min_median)
    max_hold = float(args.max_hold_pct)
    min_bursts = float(args.min_bursts_per_10s)

    shot_reports: list[dict[str, Any]] = []
    tripod_shots: list[str] = []

    if args.story_ts:
        story_path = Path(args.story_ts).resolve()
        remotion_root = Path(args.remotion_root).resolve() if args.remotion_root else story_path.parents[3]
        if not story_path.exists():
            fail(f"story.ts not found: {story_path}")
        data = _eval_story_cam_samples(story_path, remotion_root)
        fps = float(data["fps"])
        samples = data["samples"]
        dur_s = len(samples) / max(1.0, fps)
        step_fps = fps

        speeds: list[float] = []
        per_shot: dict[int | str, list[float]] = {}
        for i in range(len(samples) - 1):
            c0, c1 = samples[i], samples[i + 1]
            if c0["sid"] != c1["sid"]:
                speeds.append(-1.0)  # shot boundary cut
                continue
            sp = _cam_proj_px_speed(c0, c1)
            if sp > 120.0:
                speeds.append(-1.0)  # intra-shot hard cut (`cut: true`)
                continue
            speeds.append(sp)
            per_shot.setdefault(c0["sid"], []).append(sp)

        for sh in data.get("shots", []):
            sid = sh["id"]
            s_sp = sorted(per_shot.get(sid, []))
            s_dur = round((int(sh["b"]) - int(sh["a"])) / fps, 2)
            s_med = round(s_sp[len(s_sp) // 2], 2) if s_sp else 0.0
            s_p90 = round(s_sp[int(len(s_sp) * 0.9)], 2) if s_sp else 0.0
            s_hold = round((sum(1 for v in s_sp if v < 0.5) / max(1, len(s_sp))) * 100.0, 1)
            is_tripod = s_dur >= 2.5 and s_med < 0.65 and s_p90 < 3.0
            if is_tripod:
                tripod_shots.append(f"shot {sid} ({sh['name']}, {s_dur}s, med={s_med} px/f)")
            shot_reports.append({
                "id": sid, "name": sh["name"], "dur_s": s_dur,
                "median_px_f": s_med, "p90_px_f": s_p90, "hold_pct": s_hold,
                "status": "TRIPOD_FAIL" if is_tripod else "PASS",
            })
        mode = "story_ts"
    else:
        vid_path = Path(args.video).resolve()
        if not vid_path.exists():
            fail(f"Video not found: {vid_path}")
        speeds, dur_s = _video_phase_speeds(vid_path)
        step_fps = 15.0
        mode = "video_fft"

    valid = sorted([s for s in speeds if s >= 0.0])
    if not valid:
        fail("No valid camera motion samples measured.")

    med = valid[len(valid) // 2]
    p75 = valid[int(len(valid) * 0.75)]
    p90 = valid[int(len(valid) * 0.90)]
    hold_pct = (sum(1 for s in valid if s < 0.5) / len(valid)) * 100.0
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
    bursts_per_10s = bursts / max(0.1, dur_s / 10.0)

    failures: list[str] = []
    if med < min_median:
        failures.append(f"Median camera speed {med:.2f} px/f < {min_median:.2f} px/f (feels like a static tripod! Target 1.5-3.6 px/f)")
    if hold_pct > max_hold:
        failures.append(f"Static tripod hold frames {hold_pct:.1f}% > {max_hold:.1f}% limit (Target < 30%)")
    if bursts_per_10s < min_bursts:
        failures.append(f"Deliberate camera bursts {bursts_per_10s:.2f}/10s < {min_bursts:.2f}/10s (Target 4.5-7.6/10s via multi-keyframe runCamKeys!)")
    if tripod_shots:
        failures.append(f"Static tripod shots detected (>=2.5s): {', '.join(tripod_shots)}")

    report = {
        "mode": mode,
        "duration_s": round(dur_s, 2),
        "median_px_f": round(med, 2),
        "p75_px_f": round(p75, 2),
        "p90_px_f": round(p90, 2),
        "hold_pct": round(hold_pct, 1),
        "move_pct": round(move_pct, 1),
        "bursts_total": bursts,
        "bursts_per_10s": round(bursts_per_10s, 2),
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
    elif args.engine == "f5tts":
        if not args.text or not args.ref_audio:
            fail("--text and --ref-audio are required for engine=f5tts")
        cmd += [
            "--text", args.text, "--ref-audio", str(Path(args.ref_audio).resolve()),
            "--ref-text", args.ref_text, "--speed", str(args.speed), "--seed", str(args.seed), "--output", str(out_wav),
        ]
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
    if args.include_voice:
        vs = cfg.get("voice_spec") or {}
        v_text = str(vs.get("text") or _extract_script_voice_text(proj_dir / "SCRIPT.md") or "").strip()
        if v_text:
            items.append({
                "engine": str(vs.get("engine") or "kokoro"),
                "text": v_text,
                "voice": str(vs.get("voice") or "am_michael"),
                "speed": float(vs.get("speed") or 1.08),
                "ref_audio": vs.get("ref_audio", ""),
                "ref_text": vs.get("ref_text", ""),
                "output": str(voice_dst),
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

    if args.include_voice and voice_dst.exists() and args.align_voice:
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

    if args.remaster and not (ep_audio_dir / "audio_studio.mjs").exists():
        fail("Batch mastering requested but audio_studio.mjs is missing.")
    if args.remaster:
        node_bin = shutil.which("node")
        if not node_bin:
            fail("Batch mastering requested but Node.js is not installed.")
        subprocess.run([node_bin, str(ep_audio_dir / "audio_studio.mjs")], cwd=str(ep_audio_dir), check=True)

    print(f"Batch episode audio complete ({len(items)} items processed) -> {ep_audio_dir}")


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
    p_init.set_defaults(func=cmd_init_episode)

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

    p_pkg = sub.add_parser("package-pc", help="Create a clean .zip bundle for Voidmetric PC Render Studio (excludes node_modules/temp caches)")
    p_pkg.add_argument("--remotion-root", required=True, help="Path to Remotion workspace root")
    p_pkg.add_argument("--slug", required=True, help="Episode slug to bundle")
    p_pkg.add_argument("--out-zip", required=True, help="Destination .zip path")
    p_pkg.add_argument("--output", required=True, help="Path to write packaging manifest JSON")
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
    p_cam.add_argument("--warn-only", action="store_true", help="Return exit code 0 even if tripod thresholds fail")
    p_cam.add_argument("--output", required=True, help="Path to write camera audit JSON report")
    p_cam.set_defaults(func=cmd_check_camera)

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

    p_fa = sub.add_parser("forge-audio", help="Voidmetric v6.5 local commercial-safe RTX AI Audio Studio (Kokoro-82M / F5-TTS / MOSS-SFX v2 / ACE-Step 1.5)")
    p_fa.add_argument("--engine", choices=["kokoro", "f5tts", "moss-sfx", "acestep"], required=True, help="Commercial-safe local AI audio engine")
    p_fa.add_argument("--out-wav", required=True, help="Destination 48 kHz 24-bit WAV path")
    p_fa.add_argument("--text", default="", help="Narration script text (for kokoro / f5tts)")
    p_fa.add_argument("--voice", default="am_michael", help="Kokoro voice id (default am_michael)")
    p_fa.add_argument("--speed", type=float, default=1.08, help="Narration speaking speed (default 1.08)")
    p_fa.add_argument("--ref-audio", default="", help="3-10s reference voice sample path (for f5tts)")
    p_fa.add_argument("--ref-text", default="", help="Optional transcript of reference voice sample (for f5tts)")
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

    return p


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
