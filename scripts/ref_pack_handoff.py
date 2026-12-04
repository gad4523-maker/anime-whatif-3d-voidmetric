"""Assemble Stage 3 browser notes and stage only approved local baker images."""
from __future__ import annotations

import argparse
from datetime import date
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

import engine_identity as engine
import production_quality as quality
import release_contract as release


def write_new(path, payload):
    with path.open("xb") as dst:
        dst.write(payload)


def canonical(data):
    return (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")


def validate_refs(root, slug, refs):
    indexed = quality._index(refs, "Reference cards")
    if not indexed or not any(r.get("canon_tier") == "primary" and r.get("provenance") == "observed"
                              for r in indexed.values()):
        raise ValueError("Need at least one observed primary-canon reference")
    eligible = {}
    for ident, row in indexed.items():
        if not isinstance(ident, str) or not quality.SLUG.fullmatch(ident):
            raise ValueError(f"Use a stable lowercase reference ID: {ident!r}")
        if not quality._source(row.get("source")) or not quality._text(row.get("locator")):
            raise ValueError(f"{ident}: use an HTTPS source and precise canon locator")
        if row.get("canon_tier") not in {"primary", "licensed_anime", "original", "study"}:
            raise ValueError(f"{ident}: invalid canon tier")
        state, permit = row.get("provenance"), row.get("permitted_use")
        if state not in {"observed", "inferred", "missing"} or permit not in quality.PERMISSIONS:
            raise ValueError(f"{ident}: declare provenance and permitted use")
        if type(row.get("spoiler")) is not bool or not quality._text(row.get("creator")):
            raise ValueError(f"{ident}: record the creator and spoiler flag")
        date.fromisoformat(row.get("retrieved_on", ""))
        approved = permit in {"bake_allowed", "release_allowed"}
        if approved and not quality._text(row.get("rights_evidence")):
            raise ValueError(f"{ident}: no rights evidence")
        receipt = row.get("file")
        if receipt is None:
            continue
        if not approved or state == "missing":
            raise ValueError(f"{ident}: this reference may not attach a file")
        rel = quality._file_receipt(root, receipt, f"Reference {ident}")
        if not rel.startswith(f"projects/{slug}/ref_pack/approved_media/"):
            raise ValueError(f"{ident}: reference bytes must be in this episode's approved_media directory")
        local = engine._path(root, rel)
        if row.get("bake_view") is not None:
            view = row["bake_view"]
            if not isinstance(view, dict) or any(not quality._text(view.get(key)) for key in
                                                ("projection", "view", "scale_note", "crop_note")):
                raise ValueError(f"{ident}: record the bake view projection, angle, scale and crop")
            if local.suffix.lower() not in {".png", ".jpg", ".jpeg"}:
                raise ValueError(f"{ident}: Tab 2 staging accepts only PNG or JPEG images")
            eligible[ident] = local, receipt["sha256"], view
    return eligible


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True, type=Path, help="Private Remotion workspace")
    parser.add_argument("--slug", required=True)
    sub = parser.add_subparsers(dest="action", required=True)
    build = sub.add_parser("build", help="Write a candidate manifest from a JSON array of reviewed browser notes")
    build.add_argument("--cards", required=True, type=Path)
    build.add_argument("--output", required=True, type=Path, help="New private candidate path; won't overwrite")
    bake = sub.add_parser("bake-zip", help="Export selected, approved, hash-checked images for manual Tab 2 import")
    bake.add_argument("--id", action="append", required=True)
    bake.add_argument("--output", required=True, type=Path, help="New private ZIP; won't overwrite")
    args = parser.parse_args()
    root, slug = args.root, args.slug
    plan_path, manifest_path, _ = quality.project_files(root, slug)
    # Prevent an accidental output into the public pipeline repository.
    output = args.output.resolve()
    if not output.is_relative_to(plan_path.parent.resolve()):
        raise ValueError("Keep the output inside the episode's private workspace")
    if args.action == "build":
        refs = release.read_json(args.cards)
        validate_refs(root, slug, refs)
        write_new(output, canonical({"version": 1, "slug": slug, "refs": refs}))
        return
    # Read the exact approved bytes and reject a stale decision.
    approved_bytes = manifest_path.read_bytes()
    manifest = json.loads(approved_bytes)
    plan = release.read_json(plan_path)
    gate = plan.get("gate1", {})
    if (manifest.get("version") != 1 or manifest.get("slug") != slug or gate.get("approved") is not True
        or not quality._text(gate.get("approved_by")) or not quality._text(gate.get("decision_ref"))
        or quality.gate_hash(root, slug, 1) != gate.get("inputs_sha256")
        or manifest_path.read_bytes() != approved_bytes):
        raise ValueError("Tab 2 needs a current Gate 1 approval for these exact references")
    eligible = validate_refs(root, slug, manifest.get("refs"))
    if len(set(args.id)) != len(args.id) or any(i not in eligible for i in args.id):
        raise ValueError("Each selected ID needs one approved local file receipt and a complete bake_view")
    out = io.BytesIO()
    inventory = []
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as bundle:
        for ident in sorted(args.id):
            local, digest, view = eligible[ident]
            payload = local.read_bytes()
            if hashlib.sha256(payload).hexdigest() != digest:
                raise ValueError(f"{ident}: approved file changed")
            ext = local.suffix.lower()
            if (ext == ".png" and not payload.startswith(b"\x89PNG\r\n\x1a\n")) or (
                ext in {".jpg", ".jpeg"} and not payload.startswith(b"\xff\xd8\xff")
            ):
                raise ValueError(f"{ident}: unexpected image format")
            name = f"images/{ident}{ext}"
            bundle.writestr(name, payload)
            inventory.append({"id": ident, "file": name, "sha256": digest,
                              "bake_view": {k: view[k] for k in ("projection", "view", "scale_note", "crop_note")}})
        bundle.writestr("bake-inputs.json", canonical({"version": 1, "slug": slug,
                        "ref_pack_sha256": hashlib.sha256(approved_bytes).hexdigest(), "images": inventory}))
    write_new(output, out.getvalue())


if __name__ == "__main__":
    try:
        main()
    except (OSError, TypeError, ValueError) as exc:
        sys.exit(str(exc))
