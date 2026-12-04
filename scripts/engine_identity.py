"""Report and upgrade only the allowlisted Voidmetric engine code."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tempfile


# Mirror the exact source/destination names in init-episode. Do not glob:
# authored episodes and any new helper outside this review are not managed.
BRIDGE = ("ink.ts", "lensblur.ts", "whipblur.ts", "grade.ts", "filmoptics.ts",
          "kuwahara.ts", "ao.ts", "shade.ts", "cardshade.ts")
RIGS = (("rig3d_core.ts", "rig3d_core.ts"), ("gltf_source.ts", "gltf_source.ts"),
        ("anim3d_core.ts", "anim3d_core.ts"), ("props3d_core.ts", "props3d_core.ts"),
        ("vrm_core.ts", "vrm_core.ts"), ("asset3d_core.ts", "asset3d.ts"))
VFX = (("vfx3d_core.ts", "vfx3d.ts"), ("destruct3d_core.ts", "destruct3d.ts"),
       ("particles3d_core.ts", "particles3d.ts"))
COMPOSITION = (("world_fx_core.ts", "world_fx.ts"), ("Subtitles.tsx", "Subtitles.tsx"),
               ("caption_layout.ts", "caption_layout.ts"), ("sakuga_fx.tsx", "sakuga_fx.tsx"),
               ("cam3d_core.ts", "cam3d_core.ts"), ("env3d_core.ts", "env3d_core.ts"))
LOCKFILE = "package-lock.json"


def managed_engine_files(slug: str) -> tuple[tuple[str, str, str], ...]:
    """Return (group, relative template source, relative workspace destination)."""
    if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9_-]+", slug) or slug == "bridge":
        raise ValueError("Expected an episode slug matching [a-z0-9_-]+ (not bridge).")
    ep = f"src/videos/{slug}"

    def entries(group: str, folder: str, pairs: tuple[tuple[str, str], ...]):
        return tuple((group, f"{folder}/{src}", f"{ep}/{dst}") for src, dst in pairs)

    return (
        tuple(("shared_bridge", f"engine/{name}", f"src/videos/bridge/{name}") for name in BRIDGE)
        + entries("rig", "rigs3d", RIGS)
        + entries("vfx", "vfx", VFX)
        + entries("composition", "composition", COMPOSITION)
    )


def _path(root: Path, relative: str = "", *, directory: bool = False) -> Path:
    """Check every existing component, including the supplied root and parents."""
    absolute = Path(os.path.abspath(root))
    rel = Path(relative)
    if rel.is_absolute() or ".." in rel.parts or ".." in Path(root).parts:
        raise ValueError("Managed path contains an absolute or parent traversal.")
    target = absolute / rel
    for component in (*reversed(target.parents), target):
        try:
            info = component.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(component, "is_junction", lambda: False)() or (
            getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)
        ):
            raise ValueError(f"Symlink or reparse point refused: {component}")
        if component != target or directory:
            if not stat.S_ISDIR(info.st_mode):
                raise ValueError(f"Expected a directory: {component}")
        elif not stat.S_ISREG(info.st_mode):
            raise ValueError(f"Expected a regular file: {component}")
    return target


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _read(root: Path, relative: str) -> bytes | None:
    path = _path(root, relative)
    try:
        # O_NOFOLLOW closes the final-component race where supported.
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) |
                     getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0))
    except FileNotFoundError:
        return None
    with os.fdopen(fd, "rb") as src:
        if not stat.S_ISREG(os.fstat(src.fileno()).st_mode):
            raise ValueError(f"Expected a regular file: {path}")
        return src.read()


def _snapshot(templates_root: Path, remotion_root: Path, slug: str, require_lockfile: bool):
    files: list[dict] = []
    issues: list[str] = []
    changes: list[tuple[dict, bytes]] = []
    blockers: list[str] = []
    lockfile = {"path": LOCKFILE, "required": require_lockfile, "sha256": None}
    try:
        mapping = managed_engine_files(slug)
        for root in (templates_root, remotion_root):
            if not _path(root, directory=True).is_dir():
                # Never bootstrap another checkout by mistyping a root.
                raise ValueError(f"Root directory missing: {root}")
        if not _path(remotion_root, f"src/videos/{slug}", directory=True).is_dir():
            raise ValueError(f"Episode directory missing: src/videos/{slug}; initialize it first.")
    except (OSError, ValueError) as exc:
        mapping = ()
        blockers.append(str(exc))
    for group, source, destination in mapping:
        item = dict(group=group, source=source, destination=destination,
                    source_sha256=None, destination_sha256=None, state="unsafe")
        files.append(item)
        try:
            src = _read(templates_root, source)
            dst = _read(remotion_root, destination)
            item["source_sha256"] = None if src is None else _sha(src)
            item["destination_sha256"] = None if dst is None else _sha(dst)
            if src is None:
                item["state"] = "source-missing"
                blockers.append(f"Missing managed template: {source}")
            elif dst is None:
                item["state"] = "destination-missing"
                changes.append((item, src))
                issues.append(f"Missing installed helper: {destination}")
            elif item["source_sha256"] != item["destination_sha256"]:
                item["state"] = "modified"
                changes.append((item, src))
                issues.append(f"Installed helper differs from template: {destination}")
            else:
                item["state"] = "match"
        except (OSError, ValueError) as exc:
            blockers.append(f"{source} -> {destination}: {exc}")
    if mapping:
        try:
            data = _read(remotion_root, LOCKFILE)
            if data is not None:
                lockfile["sha256"] = _sha(data)
            elif require_lockfile:
                blockers.append(f"Missing required {LOCKFILE}; upgrade never creates or modifies it.")
        except (OSError, ValueError) as exc:
            blockers.append(f"{LOCKFILE}: {exc}")
    identity = None
    if not (issues or blockers):
        identity = _sha(json.dumps({"schema_version": 1, "slug": slug, "files": files,
                                    "lockfile_sha256": lockfile["sha256"]},
                                   sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode("utf-8"))
    report = {"schema_version": 1, "slug": slug, "status": "PASS" if identity else "FAIL",
              "issues": blockers + issues, "files": files, "lockfile": lockfile,
              "identity_sha256": identity}
    return report, changes, blockers


def engine_identity_report(templates_root: Path, remotion_root: Path, slug: str, *,
                           require_lockfile: bool = False) -> dict:
    """Verify source and installed bytes match; optionally require npm's lockfile."""
    return _snapshot(templates_root, remotion_root, slug, require_lockfile)[0]


def _replace(root: Path, relative: str, data: bytes, previous_sha: str | None) -> None:
    target = _path(root, relative)
    target.parent.mkdir(parents=True, exist_ok=True)
    # Stage the new bytes on the same filesystem; replace instead of opening and
    # truncating the destination, so an ordinary hard link is not written through.
    _path(root, relative)
    fd, name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=target.parent)
    staged = Path(name)
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
        previous = _read(root, relative)
        if (None if previous is None else _sha(previous)) != previous_sha:
            raise ValueError(f"Managed target changed after preflight: {relative}")
        os.replace(staged, _path(root, relative))
    finally:
        staged.unlink(missing_ok=True)


def upgrade_engine(templates_root: Path, remotion_root: Path, slug: str, *,
                   apply: bool = False, require_lockfile: bool = False) -> dict:
    """Plan by default. If applying, replace only allowlisted files then recheck.

    Managed helper edits are overwritten on explicit apply. Shared bridge changes
    affect all episodes in this Remotion workspace. Apply is atomic per file,
    not atomic across the entire allowlist; never render concurrently with apply.
    """
    report, changes, blockers = _snapshot(templates_root, remotion_root, slug, require_lockfile)
    actions = [{**item, "action": "create" if item["state"] == "destination-missing" else "replace",
                "applied": False} for item, _ in changes]
    if apply and not blockers:
        try:
            for action, (_, data) in zip(actions, changes):
                if _read(templates_root, action["source"]) != data:
                    raise ValueError(f"Managed template changed after preflight: {action['source']}")
                _replace(remotion_root, action["destination"], data, action["destination_sha256"])
                action["applied"] = True
        except (OSError, ValueError) as exc:
            report = engine_identity_report(templates_root, remotion_root, slug, require_lockfile=require_lockfile)
            report["issues"].insert(0, f"Upgrade stopped: {exc}")
            report.update(status="FAIL", identity_sha256=None)
        else:
            report = engine_identity_report(templates_root, remotion_root, slug, require_lockfile=require_lockfile)
    return {**report, "apply": apply, "actions": actions,
            "upgrade_possible": not blockers,
            "shared_bridge_affected": any(a["group"] == "shared_bridge" for a in actions)}
