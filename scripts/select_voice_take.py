"""Record the explicitly chosen canonical voice.wav and its own word alignment."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import sys

import production_quality as quality
import release_contract as release


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", required=True, type=Path)
    p.add_argument("--slug", required=True)
    p.add_argument("--take-id", required=True)
    p.add_argument("--decision-ref", required=True)
    p.add_argument("--performance-note", required=True)
    p.add_argument("--rights-evidence", required=True)
    p.add_argument("--replace", action="store_true", help="Replace an older selection only after choosing a new take")
    a = p.parse_args()
    fields = ("take_id", "decision_ref", "performance_note", "rights_evidence")
    if not all(quality._text(getattr(a, field)) for field in fields):
        p.error("Take, decision, performance note and rights evidence must be explicit")
    base, _, _ = quality.project_files(a.root, a.slug)
    voice = base.parent / "voice"
    take_hash = release.content_hash(voice / "voice.wav")
    alignment = (voice / "words.json").read_bytes()
    words = json.loads(alignment)
    if not isinstance(words, dict) or words.get("voice_sha256") != take_hash or not words.get("words"):
        raise ValueError("Re-align words.json against the exact chosen voice.wav before recording the selection")
    receipt = {"version": 1, **{field: getattr(a, field) for field in fields},
               "voice_sha256": take_hash, "words_sha256": hashlib.sha256(alignment).hexdigest()}
    target = voice / "take-selection.json"
    if not a.replace:
        with target.open("x", encoding="utf-8") as out:
            out.write(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n")
    else:
        import os
        import tempfile

        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=voice, delete=False) as temp:
            name = Path(temp.name)
            temp.write(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n")
        try:
            os.replace(name, target)
        finally:
            name.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
