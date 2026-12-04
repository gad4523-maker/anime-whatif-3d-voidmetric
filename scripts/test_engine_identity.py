"""Tests for fail-closed engine inspection and managed-only upgrades."""

import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest import mock

import engine_identity as engine


class EngineIdentityTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.work = Path(work.name).resolve()
        self.templates = self.work / "templates"
        self.workspace = self.work / "remotion"
        self.slug = "next-fable"
        self.mapping = engine.managed_engine_files(self.slug)
        for group, src, dst in self.mapping:
            data = f"{group}/{src}\n".encode("ascii")
            self.write(self.templates / src, data)
            self.write(self.workspace / dst, data)
        _, self.example_source, self.example_target = next(
            row for row in self.mapping if row[0] == "rig")

    @staticmethod
    def write(path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def verify(self, **kwargs):
        return engine.engine_identity_report(self.templates, self.workspace, self.slug, **kwargs)

    def upgrade(self, **kwargs):
        return engine.upgrade_engine(self.templates, self.workspace, self.slug, **kwargs)

    def test_verify_reports_exact_mapping_source_and_destination_hashes(self):
        report = self.verify()
        self.assertEqual("PASS", report["status"])
        self.assertEqual(len(self.mapping), len(report["files"]))
        self.assertEqual([], report["issues"])
        self.assertEqual(report, self.verify())
        for triple, item in zip(self.mapping, report["files"]):
            group, source, destination = triple
            self.assertEqual(triple, (item["group"], item["source"], item["destination"]))
            expected = hashlib.sha256((self.templates / source).read_bytes()).hexdigest()
            self.assertEqual(expected, item["source_sha256"])
            self.assertEqual(expected, item["destination_sha256"])

    def test_optional_lockfile_hash_affects_identity_without_being_managed(self):
        before = self.verify()
        self.assertIsNone(before["lockfile"]["sha256"])
        self.assertEqual("FAIL", self.verify(require_lockfile=True)["status"])
        lock = self.workspace / "package-lock.json"
        self.write(lock, b'{"lockfileVersion":3}')
        report = self.verify(require_lockfile=True)
        self.assertEqual("PASS", report["status"])
        self.assertNotEqual(before["identity_sha256"], report["identity_sha256"])
        self.assertEqual(hashlib.sha256(lock.read_bytes()).hexdigest(), report["lockfile"]["sha256"])
        self.assertEqual([], self.upgrade(apply=True)["actions"])

    def test_dry_run_then_apply_only_managed_files(self):
        candidate = self.workspace / self.example_target
        self.write(candidate, b"old or episode-local engine edit")
        shared = self.workspace / "src/videos/bridge/ink.ts"
        shared.unlink()
        authored = (
            "src/Root.tsx", "src/videos/next-fable/story.ts", "src/videos/next-fable/cast.ts",
            "src/videos/next-fable/world.ts", "src/videos/next-fable/lights.ts",
            "src/videos/next-fable/rig3d_guest.ts", "src/videos/next-fable/rig3d_mc.ts",
            "src/videos/next-fable/subtitles_data.ts", "src/videos/next-fable/EpisodeShort.tsx",
            "projects/next-fable/PLAN.md", "projects/next-fable/audio/audio_cues.json",
            "package-lock.json",
        )
        for path in authored:
            self.write(self.workspace / path, path.encode("ascii"))
        dry = self.upgrade()
        self.assertEqual("FAIL", dry["status"])
        self.assertTrue(dry["upgrade_possible"])
        self.assertTrue(dry["shared_bridge_affected"])
        self.assertFalse(shared.exists())
        self.assertEqual(b"old or episode-local engine edit", candidate.read_bytes())
        self.assertEqual({"create", "replace"}, {a["action"] for a in dry["actions"]})
        self.assertFalse(any(a["applied"] for a in dry["actions"]))
        applied = self.upgrade(apply=True)
        self.assertEqual("PASS", applied["status"])
        self.assertTrue(all(a["applied"] for a in applied["actions"]))
        self.assertEqual((self.templates / self.example_source).read_bytes(), candidate.read_bytes())
        self.assertTrue(shared.is_file())
        for path in authored:
            self.assertEqual(path.encode("ascii"), (self.workspace / path).read_bytes())

    def test_missing_template_blocks_every_planned_change(self):
        dest = self.workspace / self.example_target
        self.write(dest, b"old")
        (self.templates / "engine/ink.ts").unlink()
        report = self.upgrade(apply=True)
        self.assertFalse(report["upgrade_possible"])
        self.assertIsNone(report["identity_sha256"])
        self.assertEqual(b"old", dest.read_bytes())

    def test_reject_escape_and_uninitialized_destinations(self):
        for slug in ("../fable", "/etc", "a/b", r"a\b", "..", "bridge", "BRIDGE", "not-initialized"):
            with self.subTest(slug=slug):
                report = engine.upgrade_engine(self.templates, self.workspace, slug, apply=True)
                self.assertEqual("FAIL", report["status"])
                self.assertFalse(report["upgrade_possible"])
                self.assertEqual([], report["actions"])

    def test_reject_symlink_without_overwriting_or_applying_other_changes(self):
        candidate = self.workspace / self.example_target
        candidate.unlink()
        outside = self.work / "outside.txt"
        self.write(outside, b"protected")
        try:
            candidate.symlink_to(outside)
        except (OSError, NotImplementedError) as exc:
            self.skipTest(f"Symlinks unavailable: {exc}")
        another = self.workspace / "src/videos/bridge/shade.ts"
        self.write(another, b"old")
        self.assertEqual("FAIL", self.verify()["status"])
        applied = self.upgrade(apply=True)
        self.assertFalse(applied["upgrade_possible"])
        self.assertTrue(candidate.is_symlink())
        self.assertEqual(b"protected", outside.read_bytes())
        self.assertEqual(b"old", another.read_bytes())

    def test_reject_symlink_ancestor_even_if_it_points_inside_workspace(self):
        original = self.workspace / "src/videos/bridge"
        renamed = original.with_name("another-bridge")
        original.rename(renamed)
        try:
            original.symlink_to(renamed, target_is_directory=True)
        except (OSError, NotImplementedError) as exc:
            self.skipTest(f"Symlinks unavailable: {exc}")
        self.assertFalse(self.upgrade(apply=True)["upgrade_possible"])
        self.assertIsNone(self.verify()["identity_sha256"])

    def test_apply_refuses_changed_destination_after_preflight(self):
        dest = self.workspace / self.example_target
        self.write(dest, b"old")
        replace = engine._replace

        def intervene(*args):
            self.write(dest, b"new episode editor change")
            return replace(*args)

        with mock.patch.object(engine, "_replace", side_effect=intervene):
            report = self.upgrade(apply=True)
        self.assertEqual("FAIL", report["status"])
        self.assertIn("changed after preflight", report["issues"][0])
        self.assertEqual(b"new episode editor change", dest.read_bytes())


if __name__ == "__main__":
    unittest.main()
