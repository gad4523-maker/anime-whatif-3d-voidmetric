"""Portable validation for Voidmetric episode bundles and release verdicts."""

from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
from pathlib import Path, PurePosixPath


PROFILES = {
    "cloud-1080p": {"width": 1080, "height": 1920, "msaa": 2, "composition": "EpisodeShort1080"},
    "local-2k": {"width": 1440, "height": 2560, "msaa": 4, "composition": "EpisodeShort2K"},
}
ASSET_SUFFIXES = {".svg", ".glb", ".gltf"}
REVIEW_CATEGORIES = ("hook_and_payoff", "framing", "acting_and_contact", "lighting_and_color",
                     "effects_readability", "dialogue_clarity")
ENGINE_EPISODE_SRC = (
    "anime_mat_core.ts", "puppet2d_core.ts", "puppet2d_mc.ts", "props3d_core.ts",
    "scene_framing.ts", "LookCheck3D.tsx", "CastSheet3D.tsx", "EpisodeShort.tsx",
)
ENGINE_BRIDGE_FILES = (
    "ink.ts", "lensblur.ts", "whipblur.ts", "grade.ts", "filmoptics.ts",
    "kuwahara.ts", "ao.ts", "shade.ts", "cardshade.ts",
)


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def content_hash(path: Path) -> str:
    fingerprint = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            fingerprint.update(chunk)
    return fingerprint.hexdigest()


def bundle_path(root: Path, relative: str) -> Path:
    path = PurePosixPath(relative)
    if path.is_absolute() or ".." in path.parts or any(":" in part or "\\" in part for part in path.parts):
        raise ValueError(f"Invalid bundle path: {relative}")
    absolute = root.joinpath(*path.parts).resolve()
    if not absolute.is_relative_to(root.resolve()):
        raise ValueError(f"Bundle path escapes workspace: {relative}")
    return absolute


def _fingerprint(data: dict) -> str:
    source = {key: val for key, val in data.items() if key != "fingerprint"}
    payload = json.dumps(source, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _shot_data(path: Path) -> tuple[int, list]:
    raw = read_json(path)
    if not isinstance(raw, (list, dict)):
        raise ValueError("shots.json must be an object or array")
    shots = raw if isinstance(raw, list) else raw.get("shots", [])
    if not shots:
        raise ValueError("shots.json has no shots")
    end = 0
    identifiers = set()
    for shot in shots:
        if not isinstance(shot, dict) or type(shot.get("a")) is not int or type(shot.get("b")) is not int:
            raise ValueError("Shot ranges must use integer a/b frames")
        sid = shot.get("id")
        if type(sid) not in (str, int) or sid in identifiers or shot["a"] != end or shot["b"] <= end:
            raise ValueError(f"Invalid or noncontiguous shot range: {shot}")
        identifiers.add(sid)
        end = shot["b"]
    if not 1 <= end <= 65 * 30:
        raise ValueError(f"Declared frame count {end} is outside the 65s release limit")
    impacts = [] if isinstance(raw, list) else raw.get("impact_frames", [])
    if not isinstance(impacts, list):
        raise ValueError("impact_frames must be an array of half-open ranges")
    for cue in impacts:
        if (not isinstance(cue, list) or len(cue) != 2 or any(type(v) is not int for v in cue)
                or not 0 <= cue[0] < cue[1] <= end):
            raise ValueError(f"Invalid intentional impact range: {cue}")
    return end, impacts


def build_manifest(root: Path, slug: str, profile: str) -> dict:
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", slug):
        raise ValueError("Episode slug must use lowercase ASCII letters, digits, underscores, or hyphens")
    project = f"projects/{slug}"
    source = f"src/videos/{slug}"
    primary_shots = f"{project}/out/shots.json"
    files = {
        "entry": "src/index.ts", "composition_root": "src/Root.tsx",
        "story": f"{source}/story.ts", "composition": f"{source}/EpisodeShort.tsx",
        "script": f"{project}/SCRIPT.md", "lore": f"{project}/LORE_FACT_SHEET.md", "plan": f"{project}/PLAN.md",
        "voice": f"{project}/voice/voice.wav", "words": f"{project}/voice/words.json",
        "captions": f"{source}/subtitles_data.ts", "mix": f"{project}/audio/mix.wav",
        "mastering": f"{project}/audio/mastering.json", "beats": f"{project}/out/beats.json",
        "cues": f"{project}/audio/audio_cues.json", "hook_review": f"{project}/out/hook-review.json",
        "shots": primary_shots if (root / primary_shots).is_file() else f"{project}/shots.json",
        "provenance": f"{project}/provenance.json",
    }
    missing = [path for path in files.values() if not bundle_path(root, path).is_file()]
    if missing:
        raise ValueError("Missing release inputs: " + ", ".join(missing))
    ref_pack_manifest = f"{project}/ref_pack/manifest.json"
    if (root / ref_pack_manifest).is_file():
        files["ref_pack"] = ref_pack_manifest
    frames, impacts = _shot_data(root / files["shots"])
    package = read_json(root / "package.json")
    provenance = read_json(root / files["provenance"])
    if not isinstance(provenance, dict) or not isinstance(provenance.get("models"), list) or not isinstance(provenance.get("assets"), list):
        raise ValueError("provenance.json requires models and assets arrays")
    for item in provenance["models"]:
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) and item[k].strip() for k in ("name", "revision", "license", "source", "sha256")):
            raise ValueError("Model provenance requires name, revision, license, source and sha256")
        if not re.fullmatch("[0-9a-f]{64}", item["sha256"]):
            raise ValueError(f"Invalid weight hash for {item['name']}")
        if ("f5tts_v1_base" in item["revision"].casefold() or "f5-tts" in item["name"].casefold()
                or re.search(r"(?:^|-)NC(?:-|$)", item["license"], re.I)):
            raise ValueError(f"Model is outside the commercial profile: {item['name']} ({item['license']})")
    asset_paths = {p.relative_to(root).as_posix() for p in (root / "public/assets").rglob("*")
                   if p.is_file() and p.suffix.lower() in ASSET_SUFFIXES}
    recorded_assets = set()
    for asset in provenance["assets"]:
        if not isinstance(asset, dict) or not all(isinstance(asset.get(k), str) and asset[k].strip() for k in ("path", "source", "rights")):
            raise ValueError("Asset provenance requires path, source and rights")
        if not bundle_path(root, asset["path"]).is_file():
            raise ValueError(f"Provenance references a missing asset: {asset['path']}")
        recorded_assets.add(asset["path"])
    if asset_paths - recorded_assets:
        raise ValueError("Missing rights provenance: " + ", ".join(sorted(asset_paths - recorded_assets)))
    paths = set(files.values()) | {"package.json"} | recorded_assets
    for path in (root / "src").rglob("*"):
        if path.is_file():
            paths.add(path.relative_to(root).as_posix())
    for path in (root / "public").rglob("*"):
        if path.is_file():
            paths.add(path.relative_to(root).as_posix())
    for config in ("package-lock.json", "tsconfig.json", "remotion.config.ts"):
        if (root / config).is_file():
            paths.add(config)
    for path in (root / project / "audio").rglob("*"):
        if path.is_file() and path.suffix.lower() in {".wav", ".mjs", ".json"} and not path.name.startswith("stem_"):
            paths.add(path.relative_to(root).as_posix())
    engine_candidates = [
        *(f"{source}/{fname}" for fname in ENGINE_EPISODE_SRC),
        *(f"src/videos/bridge/{bridge_name}" for bridge_name in ENGINE_BRIDGE_FILES),
        f"{project}/audio/audio_studio.mjs",
    ]
    engine_hashes = {
        rel: content_hash(bundle_path(root, rel))
        for rel in engine_candidates
        if (root / rel).is_file()
    }
    declared = {**package.get("dependencies", {}), **package.get("devDependencies", {})}
    lockfile = root / "package-lock.json"
    locked = read_json(lockfile).get("packages", {}) if lockfile.is_file() else {}
    versions = {name: locked.get(f"node_modules/{name}", {}).get("version", spec) for name, spec in declared.items()}
    if any(not re.fullmatch(r"\d+\.\d+\.\d+(?:[-+][\w.-]+)?", spec) for spec in versions.values()):
        raise ValueError("Release dependencies must resolve to exact versions in package-lock.json or package.json")
    result = {
        "schema_version": 1, "seal_scope": "input_sealed", "slug": slug, "fps": 30, "frames": frames,
        "profile": profile, "render": PROFILES[profile],
        "compositions": {"master": PROFILES[profile]["composition"], "look_check": "EpisodeLookCheck3D",
                         "cast_sheet": "EpisodeCastSheet3D", "thumbnail": "EpisodeThumb"},
        "files": files, "intentional_impacts": impacts,
        "dependencies": versions,
        "engine_hashes": engine_hashes,
        "provenance": provenance,
        "sha256": {path: content_hash(bundle_path(root, path)) for path in sorted(paths)},
    }
    result["fingerprint"] = _fingerprint(result)
    return result


def validate_manifest(root: Path, manifest: dict) -> dict:
    if not isinstance(manifest, dict) or manifest.get("schema_version") != 1:
        raise ValueError("Unsupported episode manifest version")
    if manifest.get("profile") not in PROFILES:
        raise ValueError("Unsupported episode render profile")
    expected = build_manifest(root, manifest.get("slug", ""), manifest["profile"])
    if expected != manifest:
        raise ValueError("Episode manifest does not match current inputs or render metadata")
    return manifest


def meter_audio(path: Path) -> dict:
    run = subprocess.run(
        ["ffmpeg", "-nostdin", "-xerror", "-hide_banner", "-i", str(path), "-map", "0:a:0", "-af",
         "loudnorm=print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    matches = re.findall(r'\{\s*"input_i"[^{}]+\}', run.stderr)
    if run.returncode or not matches:
        raise ValueError("Independent audio measurement failed: " + run.stderr[-300:])
    data = json.loads(matches[-1])
    values = {"lufs": float(data["input_i"]), "true_peak_dbtp": float(data["input_tp"])}
    if not all(math.isfinite(v) for v in values.values()):
        raise ValueError("Audio contains no measurable program loudness or peak")
    return values


def aac_packet_hash(path: Path, encode_from_wav: bool = False) -> str:
    codec = ["aac", "-b:a", "256k"] if encode_from_wav else ["copy"]
    result = subprocess.run(["ffmpeg", "-nostdin", "-xerror", "-v", "error", "-i", str(path), "-map", "0:a:0",
                             "-c:a", *codec, "-f", "hash", "-hash", "sha256", "-"],
                            capture_output=True, encoding="utf-8", errors="replace")
    match = re.fullmatch(r"SHA256=([0-9a-f]{64})", result.stdout.strip())
    if result.returncode or not match:
        raise ValueError("Could not measure encoded AAC packets: " + result.stderr[-450:].strip())
    return match[1]


def validate_mastering(root: Path, manifest: dict) -> dict:
    mastering = read_json(root / manifest["files"]["mastering"])
    mix = root / manifest["files"]["mix"]
    reduction = mastering.get("limiter_peak_gr_db") if isinstance(mastering, dict) else None
    if (type(reduction) not in (float, int) or not math.isfinite(reduction) or not 0 <= reduction <= 4
            or mastering.get("has_voice") is not True or mastering.get("schema_version") != 1
            or abs(float(mastering["duration_s"]) - manifest["frames"] / manifest["fps"]) > 1 / manifest["fps"]):
        raise ValueError("Mastering telemetry requires voice, the exact timeline, and at most 4 dB peak limiter reduction")
    if mastering.get("mix_sha256") != content_hash(mix):
        raise ValueError("Mastering telemetry belongs to a different mix WAV")
    if "voice" in manifest["files"] and "words" in manifest["files"]:
        voice = root / manifest["files"]["voice"]
        words = root / manifest["files"]["words"]
        actual_voice = content_hash(voice)
        alignment = read_json(words)
        if not isinstance(alignment, dict) or alignment.get("voice_sha256") != actual_voice:
            raise ValueError("Aligned words belong to a different or unverified narration WAV")
        if mastering.get("voice_sha256") != actual_voice or mastering.get("words_sha256") != content_hash(words):
            raise ValueError("Mastered mix belongs to different narration or alignment inputs")
    meters = meter_audio(mix)
    if not -15 <= meters["lufs"] <= -14 or meters["true_peak_dbtp"] > -1.50:
        raise ValueError(f"Bundle WAV fails mastering limits: {meters}")
    return {**meters, "limiter_peak_gr_db": reduction}


def validate_gltf_assets(root: Path, assets: list[str]) -> list[dict]:
    files = sorted({name for name in assets if Path(name).suffix.lower() in ASSET_SUFFIXES})
    if not files:
        return []
    for name in files:
        if not bundle_path(root, name).is_file():
            raise FileNotFoundError(f"Missing model asset: {name}")
    result = subprocess.run(["node", str(Path(__file__).with_name("verify_gltf.cjs")), str(root), *files],
                            capture_output=True, encoding="utf-8", errors="replace")
    if result.returncode:
        raise ValueError("glTF validation could not complete: " + result.stderr[-650:].strip())
    return json.loads(result.stdout)


def validate_benchmarks(registry: Path) -> None:
    data = read_json(registry)
    if not isinstance(data, dict) or data.get("schema_version") != 1:
        raise ValueError("Benchmark approval registry needs schema version 1")
    pilots = data.get("pilots")
    if not isinstance(pilots, list) or len(pilots) != 2:
        raise ValueError("Release rollout requires two approved benchmarks")
    slugs = set()
    for pilot in pilots:
        slug = pilot["slug"]
        if not isinstance(slug, str) or not slug or slug in slugs or not str(pilot.get("reviewer") or "").strip():
            raise ValueError("Benchmark approvals need distinct episodes and a reviewer")
        slugs.add(slug)
        scores = pilot["scores"]
        if (set(scores) != set(REVIEW_CATEGORIES)
                or any(type(score) not in (float, int) or not 4 <= score <= 5 for score in scores.values())
                or sum(scores.values()) / 6 < 4.5):
            raise ValueError(f"{slug} needs a 4.5/5 average and every category at least 4/5")
        report = read_json(bundle_path(registry.parent, pilot["qa_report"]))
        video = bundle_path(registry.parent, pilot["video"])
        if (report.get("status") != "PASS" or report.get("slug") != slug
                or report.get("video_sha256") != content_hash(video) or report.get("fingerprint") != pilot["fingerprint"]):
            raise ValueError(f"{slug} benchmark approval must match a passing encoded master and fingerprint")


def validate_reviewer_verdict(
    verdict_path: Path,
    manifest: dict | None = None,
    video: Path | None = None,
    root: Path | None = None,
) -> dict:
    data = read_json(verdict_path)
    if not isinstance(data, dict) or data.get("schema_version") != 1:
        raise ValueError("Reviewer verdict requires schema_version 1")
    builder = str(data.get("builder") or "").strip()
    reviewer = str(data.get("reviewer") or "").strip()
    if not builder or not reviewer:
        raise ValueError("Reviewer verdict requires non-empty builder and reviewer identities")
    if builder.casefold() == reviewer.casefold():
        raise ValueError(f"Builder '{builder}' cannot self-approve candidate as Reviewer")
    status = str(data.get("status") or data.get("verdict") or "").strip().upper()
    if status not in {"PASS", "APPROVE", "APPROVED"}:
        raise ValueError(f"Reviewer verdict is not approved (status={status or 'MISSING'})")
    if manifest is not None:
        if data.get("slug") and manifest.get("slug") and data["slug"] != manifest["slug"]:
            raise ValueError(f"Reviewer verdict slug {data['slug']} does not match {manifest['slug']}")
        if data.get("manifest_fingerprint") != manifest.get("fingerprint"):
            raise ValueError("Reviewer verdict manifest_fingerprint does not match locked episode manifest")
    if video is not None and video.is_file():
        actual_video_hash = content_hash(video)
        if data.get("video_sha256") != actual_video_hash:
            raise ValueError("Reviewer verdict video_sha256 does not match the rendered video")
    evidence = data.get("evidence_reviewed")
    if not isinstance(evidence, list) or not evidence:
        raise ValueError("Reviewer verdict requires a non-empty list of typed, hashed evidence_reviewed artifact objects")
    tags: set[str] = set()
    actual_video_hash = content_hash(video) if (video is not None and video.is_file()) else None
    for idx, item in enumerate(evidence):
        if not isinstance(item, dict):
            raise ValueError(f"evidence_reviewed[{idx}] must be an object with {{kind, path, sha256}} (bare labels rejected)")
        kind = str(item.get("kind") or "").strip().casefold()
        rel_path = str(item.get("path") or "").strip()
        sha = str(item.get("sha256") or "").strip().lower()
        if not kind or not rel_path:
            raise ValueError(f"evidence_reviewed[{idx}] requires non-empty kind and path")
        if not re.fullmatch(r"[0-9a-f]{64}", sha):
            raise ValueError(f"evidence_reviewed[{idx}] ({kind}) requires a valid 64-hex sha256")
        if root is not None:
            resolved = bundle_path(root, rel_path)
            if not resolved.is_file():
                raise ValueError(f"Reviewer verdict cites missing evidence file: {rel_path}")
            if content_hash(resolved) != sha:
                raise ValueError(f"Reviewer verdict sha256 mismatch for {rel_path}")
        if kind == "opening_clip" or "source_video_sha256" in item:
            if actual_video_hash is not None:
                bound_vid = str(item.get("source_video_sha256") or "").strip().lower()
                if not bound_vid or bound_vid != actual_video_hash:
                    raise ValueError(
                        f"evidence_reviewed[{idx}] ({kind}) source_video_sha256 must match the exact encoded video"
                    )
        tags.add(kind)
    has_cast = any("cast_sheet" in t or t == "cast" for t in tags)
    has_opening = any("opening" in t for t in tags)
    has_crops = any("crop" in t for t in tags)
    if not (has_cast and has_opening and has_crops):
        raise ValueError("Reviewer verdict must confirm hashed artifacts for cast_sheet, opening (opening_clip/opening_strip), and crops")
    issues = data.get("issues", [])
    if not isinstance(issues, list):
        raise ValueError("Reviewer verdict issues field must be a list")
    req_issue_keys = ("shot", "frame", "expected", "observed", "severity", "fix")
    for idx, issue in enumerate(issues):
        if not isinstance(issue, dict) or not all(str(issue.get(k) if issue.get(k) is not None else "").strip() for k in req_issue_keys):
            raise ValueError(f"Reviewer issue #{idx + 1} requires shot, frame, expected, observed, severity, and fix")
        if issue.get("resolved") is not True:
            raise ValueError(f"Unresolved reviewer issue #{idx + 1} ({issue['severity']} @ {issue['shot']} f{issue['frame']})")
    return data
