"""Production-quality regressions; no GPU or external services needed."""
from __future__ import annotations

import copy
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

try:
    import production_quality as q
    import release_contract as r
    import worker_parity as w
    import whatif_cli as cli
except ModuleNotFoundError:
    from scripts import production_quality as q, release_contract as r, worker_parity as w, whatif_cli as cli


class ProductionQualityTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.slug = "test"
        self.plan_path, self.ref_path, self.review_path = q.project_files(self.root, self.slug)
        self.plan_path.parent.mkdir(parents=True)
        self.ref_path.parent.mkdir()
        self.review_path.parent.mkdir()
        self.shots = self.plan_path.parent / "shots.json"
        self.write(self.shots, {"shots": [{"id": 1, "a": 0, "b": 110}]})
        self.refs = {"version": 1, "slug": self.slug, "refs": [
            {"id": view, "view": view, "source": "https://example.com/chapter", "locator": "Chapter 1",
             "canon_tier": "primary" if view == "front" else "original", "provenance": "observed",
             "spoiler": False, "permitted_use": "link_only"} for view in ("front", "three_quarter", "profile")
        ]}
        self.artifact(f"projects/{self.slug}/SCRIPT.md")
        self.artifact(f"projects/{self.slug}/LORE_FACT_SHEET.md")
        self.plan = {"version": 1, "slug": self.slug, "mode": "INTERACTIVE", "voice_choice": "original narrator",
                     "gate1": {"approved": True, "approved_by": "owner", "decision_ref": "decision-a"},
                     "gate2": {"approved": True, "approved_by": "owner", "decision_ref": "decision-b",
                               "cast_sheet": self.artifact("cast-sheet.png")},
                     "animatic": self.artifact("preview.mp4"),
                     "assets": [{"id": "MC", "role": "locked_mc", "placeholder": False,
                                 "reference_ids": ["front", "three_quarter", "profile"],
                                 "source_asset": self.artifact("public/assets/mc.glb"), "rights_evidence": "owner rights ledger"}],
                     "shots": [{"shot_id": 1, "action": "Pickup", "new_information": "The object changes",
                                "camera_intent": "Hold for visibility", "lighting_intent": "Neutral stage key", "asset_ids": ["MC"]}],
                     "opening_beats": [{"frame": 12, "shot_id": 1, "kind": "action", "subject": "Prop", "before": "Shelf", "after": "Hand"},
                                       {"frame": 44, "shot_id": 1, "kind": "reaction", "subject": "MC", "before": "Calm", "after": "Surprised"}]}

        self.write(self.plan_path, self.plan)
        self.write(self.ref_path, self.refs)
        self.plan["gate1"]["inputs_sha256"] = q.gate_hash(self.root, self.slug, 1)
        self.plan["gate2"]["inputs_sha256"] = q.gate_hash(self.root, self.slug, 2)

    def write(self, p, data):
        p.write_text(json.dumps(data), encoding="utf-8")

    def artifact(self, rel):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.suffix == ".mp4":
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=16x16:r=30",
                            "-t", "3", "-c:v", "libx264", "-threads", "1", str(p)], check=True)
        else:
            p.write_bytes(rel.encode())
        return {"path": rel, "sha256": r.content_hash(p)}

    def validate(self):
        self.write(self.plan_path, self.plan)
        self.write(self.ref_path, self.refs)
        return q.validate_inputs(self.root, self.slug, self.shots)

    def test_accepts_declared_two_story_beats(self):
        report = self.validate()
        self.assertEqual(report["opening_frames"], [12, 44])
        self.assertIn("public/assets/mc.glb", report["production_files"])

    def test_rejects_masked_inputs(self):
        for keys, val, expect in [
            (("gate1", "approved"), False, "gate1"),
            (("assets", 0, "placeholder"), True, "gate2 approval"),
            (("assets", 0, "reference_ids"), ["front"], "gate2 approval"),
            (("assets", 0, "source_asset", "sha256"), "0"*64, "hash"),
            (("opening_beats", 1, "kind"), "zoom", "story events"),
            (("opening_beats", 1, "frame"), 12, "distinct timeline"),
            (("opening_beats", 1, "after"), "Calm", "before/after"),
        ]:
            with self.subTest(keys=keys):
                old = self.plan
                self.plan = copy.deepcopy(old)
                level = self.plan
                for key in keys[:-1]:
                    level = level[key]
                level[keys[-1]] = val
                with self.assertRaisesRegex(ValueError, expect):
                    self.validate()
                self.plan = old

    def test_link_only_cannot_package_local_bytes(self):
        self.refs["refs"][0]["file"] = self.artifact("do-not-bake.png")
        self.write(self.ref_path, self.refs)
        self.plan["gate1"]["inputs_sha256"] = q.gate_hash(self.root, self.slug, 1)
        with self.assertRaisesRegex(ValueError, "may not add media"):
            self.validate()

    def test_approved_gates_do_not_survive_changed_content(self):
        self.plan_path.with_name("SCRIPT.md").write_text("changed", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "gate1 approval"):
            self.validate()
        self.plan["gate1"]["inputs_sha256"] = q.gate_hash(self.root, self.slug, 1)
        path = self.root / self.plan["assets"][0]["source_asset"]["path"]
        path.write_bytes(b"changed model")
        self.plan["assets"][0]["source_asset"]["sha256"] = r.content_hash(path)
        with self.assertRaisesRegex(ValueError, "gate2 approval"):
            self.validate()

    def test_review_is_independent_hash_bound_and_has_real_evidence_paths(self):
        video = self.artifact("master.mp4")
        m = {"slug": self.slug, "fingerprint": "a"*64}
        review = {"version": 1, "slug": self.slug, "fingerprint": m["fingerprint"], "video_sha256": video["sha256"],
                  "builder": "Builder 1", "reviewer": "Reviewer 2", "verdict": "PASS", "opening_muted_check": True,
                  "cast_sheet_frames": list(range(7)), "barrier_compare": "not_applicable", "findings": [],
                  "evidence": {k: self.artifact(k + (".mp4" if k=="opening_playback" else ".jpg")) for k in q.EVIDENCE}}
        self.write(self.review_path, review)
        self.assertEqual(q.validate_review(self.root, m, self.root / video["path"])["reviewer"], "Reviewer 2")
        for key, value, msg in [("reviewer", " builder 1 ", "independent"), ("video_sha256", "0"*64, "frozen"),
                                 ("cast_sheet_frames", [0, 1], "f0-f6"), ("findings", [{"severity":"high"}], "unresolved")]:
            bad = {**review, key: value}
            self.write(self.review_path, bad)
            with self.assertRaisesRegex(ValueError, msg):
                q.validate_review(self.root, m, self.root / video["path"])
        self.write(self.review_path, review)
        with self.assertRaisesRegex(ValueError, "VRAM|GPU"):
            q.validate_review(self.root, {**m, "profile": "local-2k"}, self.root / video["path"])

    def test_draft_bundle_omits_unrelated_projects_refs_and_private_files(self):
        keep = ["package.json", "src/index.ts", "src/videos/test/story.ts", "src/videos/bridge/ink.ts"]
        omit = [".env", "src/videos/unrelated/story.ts", "projects/unrelated/SCRIPT.md",
                "projects/test/refs/link-only.png", "projects/test/out/visual-review.json",
                "public/assets/unlisted.glb", "personal.txt"]
        for rel in keep + omit:
            self.artifact(rel)
        paths = cli._draft_bundle_inputs(self.root.resolve(), self.slug)
        self.assertTrue(set(keep) <= paths)
        self.assertFalse(set(omit) & paths)
        link = self.root / "src/videos/test/alias.ts"
        try:
            link.symlink_to(self.root / "personal.txt")
        except OSError:
            return
        with self.assertRaisesRegex(ValueError, "Symlink"):
            cli._draft_bundle_inputs(self.root.resolve(), self.slug)

    def test_worker_parity_reads_pixels_not_png_container(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow unavailable")
        a, b = self.root / "a", self.root / "b"
        a.mkdir(); b.mkdir()
        for f in range(3):
            image = Image.new("RGBA", (2, 3), (21, 54, 34, 255))
            image.save(a / f"{f:06d}.png", compress_level=0)
            image.save(b / f"{f:06d}.png", compress_level=9)
        self.assertEqual(w.compare(a,b,[0,1,2],2,3)["status"], "PASS")
        Image.new("RGBA", (2,3)).save(b / "000002.png")
        self.assertEqual(w.compare(a,b,[0,1,2],2,3)["status"], "FAIL")

if __name__ == "__main__":
    unittest.main()
