"""Fail-closed shot, reference, and independent visual review contracts."""
from __future__ import annotations

import hashlib
import json
import math
import subprocess
import re
from pathlib import Path
from urllib.parse import urlparse

try:
    import release_contract as release
except ModuleNotFoundError:
    from scripts import release_contract as release

HEX = re.compile(r"[0-9a-f]{64}\Z")
SLUG = re.compile(r"[a-z0-9][a-z0-9_-]*\Z")
PERMISSIONS = {"link_only", "private_study", "bake_allowed", "release_allowed"}
VIEWS = {"front", "three_quarter", "profile"}
STORY_CHANGES = {"action", "reveal", "consequence", "reaction"}
EVIDENCE = {"opening_playback", "cast_sheet", "face_crops", "grip_crops", "look_check"}
ASSETS = {"locked_mc", "hero_character", "hero_hand", "hero_prop", "background"}


def _text(value):
    return isinstance(value, str) and bool(value.strip()) and value.strip().lower() not in {
        "tbd", "todo", "placeholder", "unknown", "example", "draft", "null"
    }


def _need(ok, message):
    if not ok:
        raise ValueError(message)


def _mapping(value, title):
    _need(isinstance(value, dict), f"{title} needs an object")
    return value


def _rows(value, title):
    _need(isinstance(value, list), f"{title} needs an array")
    return value


def _private_file(root, rel):
    _need(isinstance(rel, str) and rel.strip(), "Evidence needs a workspace-relative path")
    p = release.bundle_path(root, rel)
    _need(p.is_file(), f"Missing production evidence: {rel}")
    return p


def _file_receipt(root, receipt, title):
    r = _mapping(receipt, title)
    p = _private_file(root, r.get("path"))
    digest = r.get("sha256")
    _need(isinstance(digest, str) and HEX.fullmatch(digest) and release.content_hash(p) == digest,
          f"{title} hash differs or is absent: {r.get('path')}")
    return r["path"]


def _video_evidence(path, title):
    _need(path.suffix.lower() in {".mp4", ".webm", ".mov"}, f"{title} needs a playable video")
    try:
        probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                "format=duration:stream=codec_type", "-of", "json", str(path)],
                               capture_output=True, text=True, timeout=15, check=True)
        data = json.loads(probe.stdout)
        duration = float(data["format"]["duration"])
        _need(bool(data.get("streams")) and math.isfinite(duration) and duration >= 2.8,
              f"{title} must contain at least 2.8 seconds of video")
    except (OSError, subprocess.SubprocessError, KeyError, TypeError, ValueError) as exc:
        raise ValueError(f"{title} cannot be verified as playable video: {path.name}") from exc


def _index(rows, title, key="id"):
    index = {}
    for row in _rows(rows, title):
        row = _mapping(row, title)
        ident = row.get(key)
        _need(type(ident) in (str, int) and (type(ident) is int or _text(ident)) and ident not in index,
              f"{title} has a missing or duplicate {key}: {ident!r}")
        index[ident] = row
    return index


def project_files(root: Path, slug: str):
    _need(isinstance(slug, str) and SLUG.fullmatch(slug), "Invalid production slug")
    base = release.bundle_path(root, f"projects/{slug}")
    return base / "production.json", base / "ref_pack" / "manifest.json", base / "out" / "visual-review.json"


def _source(url):
    if not _text(url):
        return False
    try:
        u = urlparse(url)
        return u.scheme == "https" and bool(u.hostname) and u.username is None and u.password is None
    except ValueError:
        return False


def gate_hash(root: Path, slug: str, gate: int):
    plan_path, refs_path, _ = project_files(root, slug)
    data = _mapping(release.read_json(plan_path), "production.json")
    def fingerprint(parts):
        payload = json.dumps(parts, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()
    if gate == 1:
        _need(_text(data.get("voice_choice")), "Record the Gate 1 voice choice")
        paths = (plan_path.with_name("SCRIPT.md"), plan_path.with_name("LORE_FACT_SHEET.md"), refs_path)
        return fingerprint({"voice_choice": data["voice_choice"], "inputs": {p.name: release.content_hash(p) for p in paths}})
    _need(gate == 2, "Gate must be 1 or 2")
    gate2 = _mapping(data.get("gate2"), "gate2")
    cast_sheet = _file_receipt(root, gate2.get("cast_sheet"), "Gate 2 CastSheet")
    assets = _index(data.get("assets"), "Locked assets")
    featured = {}
    for ident, a in assets.items():
        if a.get("role") in ASSETS - {"background"}:
            _file_receipt(root, a.get("source_asset"), f"Locked asset {ident}")
            featured[ident] = a
    _need(featured, "Gate 2 needs approved featured assets")
    return fingerprint({"cast_sheet": cast_sheet, "cast_sheet_sha256": gate2["cast_sheet"]["sha256"],
                        "featured": featured})


def validate_inputs(root: Path, slug: str, shots_path: Path | None = None):
    plan_path, refs_path, _ = project_files(root, slug)
    plan = _mapping(release.read_json(plan_path), "production.json")
    refs = _mapping(release.read_json(refs_path), "ref_pack/manifest.json")
    for data, title in [(plan, "production"), (refs, "ref_pack")]:
        _need(type(data.get("version")) is int and data["version"] == 1 and data.get("slug") == slug,
              f"{title} version or slug differs")
    _need(plan.get("mode") in {"INTERACTIVE", "OVERNIGHT_AUTOPILOT", "FAST_REDO"}, "Record an episode mode")
    for key in ("gate1", "gate2"):
        g = _mapping(plan.get(key), key)
        _need(g.get("approved") is True and _text(g.get("approved_by")) and _text(g.get("decision_ref")),
              f"{key} has unresolved approval; keep the episode as a draft")
        _need(g.get("inputs_sha256") == gate_hash(root, slug, int(key[-1])),
              f"{key} approval differs from the current evidence; get a fresh approval")
    ref_index = _index(refs.get("refs"), "Reference pack")
    _need(ref_index, "Reference pack has no sources")
    _need(any(r.get("canon_tier") == "primary" and _text(r.get("locator")) and _source(r.get("source"))
              for r in ref_index.values()), "Reference pack needs at least one primary-canon source and locator")
    linked_files = {plan["gate2"]["cast_sheet"]["path"]}
    for ident, r in ref_index.items():
        _need(_source(r.get("source")) and _text(r.get("locator")), f"Reference {ident} needs an HTTPS source and locator")
        _need(r.get("canon_tier") in {"primary", "licensed_anime", "original", "study"},
              f"Reference {ident} needs a canon tier")
        _need(r.get("provenance") in {"observed", "inferred", "missing"}, f"Reference {ident} needs an observation label")
        permit = r.get("permitted_use")
        _need(permit in PERMISSIONS, f"Reference {ident} needs a permitted_use")
        _need(type(r.get("spoiler")) is bool, f"Reference {ident} needs a spoiler flag")
        if permit in {"bake_allowed", "release_allowed"}:
            _need(_text(r.get("rights_evidence")), f"Reference {ident} has no rights evidence")
        if r.get("file") is not None:
            _need(permit in {"bake_allowed", "release_allowed"} and r.get("provenance") != "missing",
                  f"Ref {ident} may not add media bytes to production inputs")
            linked_files.add(_file_receipt(root, r["file"], f"Reference {ident}"))

    linked_files.add(_file_receipt(root, plan.get("animatic"), "Graybox animatic"))
    _video_evidence(root / plan["animatic"]["path"], "Graybox animatic")
    assets = _index(plan.get("assets"), "Locked assets")
    _need(sum(a.get("role") == "locked_mc" for a in assets.values()) == 1, "Lock exactly one MC asset")
    for ident, a in assets.items():
        role = a.get("role")
        _need(role in ASSETS and type(a.get("placeholder")) is bool, f"Asset {ident} needs role and placeholder status")
        _need(a["placeholder"] is False, f"Asset {ident} cannot be a placeholder in input-sealed production")
        if role == "hero_prop":
            _need(type(a.get("interacts")) is bool, f"Hero prop {ident} must declare whether it is held")
        refs_for_asset = _rows(a.get("reference_ids"), f"Asset {ident} references")
        _need(all(isinstance(i, str) and i in ref_index for i in refs_for_asset), f"Asset {ident} references unknown input")
        if role in {"locked_mc", "hero_character"}:
            views = {ref_index[i].get("view") for i in refs_for_asset
                     if ref_index[i].get("provenance") in {"observed", "inferred"}}
            _need(VIEWS <= views, f"Asset {ident} needs approved front, three-quarter and profile study")
        if role != "background":
            linked_files.add(_file_receipt(root, a.get("source_asset"), f"Locked asset {ident}"))
            _need(_text(a.get("rights_evidence")), f"Featured asset {ident} needs rights evidence")

    shots = _index(plan.get("shots"), "Production shots", "shot_id")
    _need(shots, "Declare the directed shots before production")
    used = set()
    for ident, shot in shots.items():
        _need(all(_text(shot.get(k)) for k in ("action", "new_information", "camera_intent", "lighting_intent")),
              f"Shot {ident} needs action, new information, camera and lighting intent")
        shot_assets = _rows(shot.get("asset_ids"), f"Shot {ident} assets")
        _need(all(isinstance(i, str) and i in assets for i in shot_assets), f"Shot {ident} references an unknown asset")
        used.update(shot_assets)
    _need(any(ident in used and a.get("role") == "locked_mc" for ident, a in assets.items()), "No shot uses the locked MC")
    if shots_path:
        raw = release.read_json(shots_path)
        rendered = _index(raw if isinstance(raw, list) else _mapping(raw, "Exported shots").get("shots"),
                          "Exported shots")
        _need(set(rendered) == set(shots), "Production shot IDs differ from the exported timeline")
    opening = _rows(plan.get("opening_beats"), "Opening")
    _need(len(opening) >= 2, "Declare two observable story events through frame 84")
    frames, transitions = set(), set()
    for row in opening:
        row = _mapping(row, "Opening event")
        frame = row.get("frame")
        _need(type(frame) is int and 0 <= frame <= 84 and frame not in frames and _text(row.get("subject"))
              and row.get("kind") in STORY_CHANGES and row.get("shot_id") in shots,
              "Opening must use distinct timeline frames and visible story events, not camera edits")
        before, after = row.get("before"), row.get("after")
        _need(_text(before) and _text(after) and before.strip().casefold() != after.strip().casefold(),
              "Opening needs visibly different before/after states")
        transition = (row["subject"].strip().casefold(), before.strip().casefold(), after.strip().casefold())
        _need(transition not in transitions, "Opening repeats the same before/after event")
        if shots_path:
            shot = rendered[row["shot_id"]]
            _need(shot["a"] <= frame < shot["b"], "Opening event is outside its declared shot")
        frames.add(frame)
        transitions.add(transition)
    return {"production_files": sorted(linked_files), "shots": len(shots), "opening_frames": sorted(frames),
            "has_held_props": any(a.get("role") == "hero_prop" and a.get("interacts") is True for a in assets.values())}


def validate_review(root: Path, manifest: dict, video: Path):
    _plan, _refs, path = project_files(root, manifest["slug"])
    review = _mapping(release.read_json(path), "Visual review")
    _need(type(review.get("version")) is int and review["version"] == 1 and review.get("slug") == manifest["slug"],
          "Review version or slug differs")
    _need(review.get("fingerprint") == manifest["fingerprint"] and review.get("video_sha256") == release.content_hash(video),
          "Visual review does not match the frozen manifest and rendered video")
    _need(_text(review.get("builder")) and _text(review.get("reviewer")) and
          review["builder"].strip().casefold() != review["reviewer"].strip().casefold(),
          "An independent reviewer, different from the builder, is required")
    _need(review.get("verdict") == "PASS" and review.get("opening_muted_check") is True,
          "An independent PASS and a muted opening motion review are required")
    _need(review.get("findings") == [], "An unresolved visual finding blocks release")
    evidence = _mapping(review.get("evidence"), "Visual review evidence")
    _need(EVIDENCE <= set(evidence), "Review requires opening playback, CastSheet, face/grip crops and look check artifacts")
    _need(len({_file_receipt(root, evidence[k], k) for k in sorted(EVIDENCE)}) == len(EVIDENCE),
          "A single file cannot stand in for multiple visual evidence categories")
    _video_evidence(root / evidence["opening_playback"]["path"], "Opening playback")
    _need(review.get("cast_sheet_frames") == list(range(7)), "Reviewer must inspect CastSheet frames f0-f6")
    if manifest.get("files", {}).get("production"):
        signed = release.read_json(release.bundle_path(root, manifest["files"]["production"]))
        _need(evidence["cast_sheet"]["sha256"] == signed["gate2"]["cast_sheet"]["sha256"],
              "The review CastSheet must be the same bytes approved at Gate 2")
    _need(review.get("barrier_compare") in {"not_applicable", "pass"}, "Declare whether barrier comparison applies")
    if review["barrier_compare"] == "pass":
        _file_receipt(root, evidence.get("barrier_pair"), "VFX on/off comparison")
    if manifest.get("profile") == "local-2k":
        hardware = _mapping(review.get("hardware"), "Local GPU run evidence")
        peak = hardware.get("device_peak_mib")
        _need(type(peak) in (int, float) and math.isfinite(peak) and 0 < peak < 8192,
              "Local native render needs measured dedicated VRAM below 8 GiB")
        _need(hardware.get("context_losses") == 0 and type(hardware.get("context_losses")) is int
              and type(hardware.get("workers")) is int and hardware["workers"] >= 1 and _text(hardware.get("backend")),
              "Local native render needs actual backend, worker count and zero context losses")
        pp = _file_receipt(root, evidence.get("worker_parity"), "Lossless worker parity")
        parity = _mapping(release.read_json(root / pp), "Worker parity")
        _need(parity.get("status") == "PASS" and parity.get("fingerprint") == manifest["fingerprint"]
              and parity.get("width") == manifest["render"]["width"] and parity.get("height") == manifest["render"]["height"]
              and parity.get("backend") == hardware["backend"] and parity.get("candidate_workers") == hardware["workers"]
              and parity.get("single_workers") == 1, "Worker parity must match the sealed profile and run")
        samples = _index(parity.get("samples"), "Parity samples", "frame")
        _need(0 in samples and len(samples) >= 3 and all(type(f) is int and 0 <= f < manifest["frames"]
              and r.get("match") is True and isinstance(r.get("single_worker_pixel_sha256"), str)
              and HEX.fullmatch(r["single_worker_pixel_sha256"])
              and r.get("candidate_pixel_sha256") == r["single_worker_pixel_sha256"]
              for f, r in samples.items()), "Worker parity report has missing, invalid or unequal sample hashes")
    return {"reviewer": review["reviewer"], "fingerprint": review["fingerprint"],
            "video_sha256": review["video_sha256"], "review_sha256": release.content_hash(path)}
