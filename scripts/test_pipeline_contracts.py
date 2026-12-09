"""Focused regressions for the production-critical CLI contracts.

Run with: python -m unittest scripts/test_pipeline_contracts.py
"""

import argparse
import importlib.util
import json
import math
import subprocess
import sys
import tempfile
import types
import unittest
import wave
from pathlib import Path
from unittest.mock import patch


CLI_PATH = Path(__file__).with_name("whatif_cli.py")
SPEC = importlib.util.spec_from_file_location("whatif_cli_test", CLI_PATH)
assert SPEC and SPEC.loader
cli = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(cli)


class PipelineContracts(unittest.TestCase):
    def test_legacy_word_rows_are_normalized(self):
        raw = [{"w": "Hello", "s": 0.1, "e": 0.35}, {"w": "world", "s": 0.4, "e": 0.6}]
        normalized = cli._normalized_aligned_words(raw)
        self.assertEqual(normalized[0]["word"], "Hello")
        self.assertEqual(normalized[1]["start"], 0.4)
        metrics = cli._aligned_voice_metrics(raw, [], ["hello", "world"], ["hello"])
        self.assertEqual(metrics["aligned_word_count"], 2)

    def test_real_synthetic_wav_aligns_in_place_without_ffmpeg_collision(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            wav = root / "voice.wav"
            with wave.open(str(wav), "wb") as writer:
                writer.setnchannels(1)
                writer.setsampwidth(2)
                writer.setframerate(16000)
                samples = bytearray()
                for i in range(3200):
                    value = int(8000 * math.sin(i * 2 * math.pi * 220 / 16000))
                    samples.extend(value.to_bytes(2, "little", signed=True))
                writer.writeframes(samples)

            script = root / "SCRIPT.md"
            script.write_text("## Voiceover Script\n```text\nHello world.\n```\n", encoding="utf-8")
            original = sys.modules.get("stable_whisper")

            class StubModel:
                def align(self, path, text, language):
                    self_path = Path(path)
                    assert self_path.exists() and "Hello world" in text
                    words = [
                        types.SimpleNamespace(word="Hello", start=0.01, end=0.08),
                        types.SimpleNamespace(word="world", start=0.09, end=0.19),
                    ]
                    return types.SimpleNamespace(segments=[types.SimpleNamespace(words=words)])

            sys.modules["stable_whisper"] = types.SimpleNamespace(load_model=lambda model: StubModel())
            try:
                args = argparse.Namespace(
                    input=str(wav), wav_out=str(wav), words_out=str(root / "words.json"),
                    fps=30, script_text=str(script), engine="stable-ts", model="tiny",
                    language="en", output=None,
                )
                cli.cmd_align_voice(args)
            finally:
                if original is None:
                    del sys.modules["stable_whisper"]
                else:
                    sys.modules["stable_whisper"] = original
            probe = subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=codec_name,sample_rate,channels", "-of", "json", str(wav)],
                capture_output=True, text=True, check=True,
            )
            stream = json.loads(probe.stdout)["streams"][0]
            self.assertEqual(stream["sample_rate"], "48000")
            self.assertEqual(stream["channels"], 2)
            self.assertEqual(stream["codec_name"], "pcm_s24le")
            aligned = json.loads((root / "words.json").read_text(encoding="utf-8"))
            self.assertEqual(aligned["word_count"], 2)
            self.assertEqual(list(root.glob("tmp*.wav")), [])

    def test_unmapped_lore_sentence_fails_strict_coverage(self):
        lore = """## 0. Canon Authority
- Primary Original Source: Manga volume 1, chapter 1
## 2. Stated Canon Limits
- The power has a time limit.
## 3. Claim-to-Citation Traceability Matrix
| Claim in SCRIPT.md | Canon Rule / Feat | Primary Citation (Ch./Vol./Databook) | Audit Verdict |
|---|---|---|---|
| C01 — Power triggers | Activates | Volume 1, chapter 1 | PASS |
## 6. Adversarial Lore Audit
- Status: PASS
"""
        narration = "Power triggers. It also erases an entire galaxy without cost."
        loose = cli._lore_findings(lore, narration)
        strict = cli._lore_findings(lore, narration, require_coverage=True)
        self.assertFalse(any(code == "CLAIM_COVERAGE" for code, _ in loose))
        self.assertTrue(any(code == "CLAIM_COVERAGE" for code, _ in strict))

    def test_word_beats_cannot_pass_visual_pacing(self):
        args = argparse.Namespace(fps=30, story_ts=None, shots_json=None, remotion_root=None)
        beats = [{"frame": f, "keyword": "power"} for f in (0, 60, 130)]
        without_picture = cli._collect_pacing(args, {"total_frames": 180}, beats, {})
        self.assertEqual(without_picture["status"], "FAIL")
        picture = cli._collect_pacing(
            args, {"total_frames": 180, "visual_events": [0, 60, 130]}, beats, {}
        )
        self.assertEqual(picture["status"], "PASS")
        self.assertNotIn("word_beat", str(picture["events"]))

    def test_aligned_names_match_macrons_dashes_and_split_tokens(self):
        script = "Tōsen touched the Kyōka‐Suigetsu blade."
        raw = [{"word": word, "start": i / 3, "end": (i + 0.9) / 3}
               for i, word in enumerate(("To", "sen", "touched", "the", "Kyoka", "Sui", "getsu", "blade."))]
        rows = cli._normalized_aligned_words(raw)
        narration = cli._words_in(script)
        metrics = cli._aligned_voice_metrics(raw, [], narration, ["tosen"], narration=narration,
                                             critical=["Tōsen", "Kyōka-Suigetsu"])
        self.assertEqual(metrics["token_coverage"], 1)
        self.assertEqual(metrics["hook_word_start_s"], 0)
        self.assertEqual(metrics["missing_critical_phrases"], [])
        self.assertEqual(cli._phrase_times(rows, "Kyōka Suigetsu"), [(raw[4]["start"], raw[6]["end"])])

    def test_five_word_alignment_cannot_cover_164_word_script(self):
        script = [f"word{i}" for i in range(164)]
        raw = {"duration_s": 60.0, "words": [{"word": word, "start": i * 0.3, "end": i * 0.3 + 0.2}
                                              for i, word in enumerate(script[:5])]}
        metrics = cli._aligned_voice_metrics(raw, [], script[:12], [script[2]], narration=script, critical=[script[83]])
        self.assertAlmostEqual(metrics["token_coverage"], 5 / 164)
        self.assertEqual(metrics["missing_critical_phrases"], [script[83]])
        self.assertGreater(metrics["unexplained_trailing_silence_s"], 58)

    def test_timestamp_validation_rejects_nan_and_unordered_rows(self):
        with self.assertRaises(ValueError):
            cli._normalized_aligned_words([{"word": "Tōsen", "start": "NaN", "end": 1.2}])
        with self.assertRaises(ValueError):
            cli._normalized_aligned_words([{"w": "here", "s": 1, "e": 2}, {"w": "later", "s": .1, "e": 2}])

    def test_timestamps_alone_do_not_prove_visible_hook(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            review = root / "hook-review.json"
            cli.write_json(review, {"reviewer": "Test", "premise": {"frame": 0, "observation": "Face watches the prop"},
                                    "events": [{"before": 0, "frame": 15, "observation": "Prop moves"},
                                               {"before": 15, "frame": 42, "observation": "Face turns"}]})
            identical = bytes([128]) * (144 * 256 * 3 * 3)
            with patch.object(cli.subprocess, "run", return_value=types.SimpleNamespace(stdout=identical)):
                with self.assertRaisesRegex(ValueError, "no measurable image change"):
                    cli._verify_opening(root / "fixture.mp4", review, 30)

    def test_manifest_rejects_missing_and_wrong_episode_inputs(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            with self.assertRaisesRegex(ValueError, "Missing release inputs"):
                cli.release.build_manifest(root, "wrong-episode", "local-2k")
            with self.assertRaisesRegex(ValueError, "Invalid bundle path"):
                cli.release.bundle_path(root, "../wrong-episode")

    def test_release_lore_requires_reopenable_primary_source_and_independent_check(self):
        lore = """## 0. Canon Authority
- Primary Original Source: Manga volume 1, chapter 1
## 2. Stated Canon Limits
- Trigger only activates once.
## 3. Claim-to-Citation Traceability Matrix
| Claim in SCRIPT.md | Canon Rule / Feat | Primary Citation (Ch./Vol./Databook) | Audit Verdict |
|---|---|---|---|
| C01 — Power triggers | Activates | Invented attribution | PASS |
## 6. Adversarial Lore Audit
- Status: PASS
"""
        issues = cli._lore_findings(lore, "Power triggers.", require_coverage=True, release_review=True)
        self.assertIn("CANON_LOCATOR", [code for code, _ in issues])
        self.assertIn("INDEPENDENT_LORE", [code for code, _ in issues])

    def test_failed_voice_replacement_preserves_current_audio_and_captions(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            project = root / "projects/demo"
            voice = project / "voice/voice.wav"
            words = project / "voice/words.json"
            mix = project / "audio/mix.wav"
            captions = root / "src/videos/demo/subtitles_data.ts"
            for path in (voice, mix, captions):
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"old")
            cli.write_json(words, {"words": [{"word": "Tosen", "start": 0.1, "end": 0.3}]})
            cli.write_json(mix.with_name("audio_cues.json"), {"fps": 30, "total_frames": 120})
            (project / "SCRIPT.md").write_text("## Voiceover\nTōsen.\n", encoding="utf-8")
            args = argparse.Namespace(remotion_root=str(root), slug="demo", input="broken.wav", model="tiny")
            with patch.object(cli, "cmd_align_voice", side_effect=SystemExit(1)), self.assertRaises(SystemExit):
                cli.cmd_replace_narration(args)
            self.assertEqual([path.read_bytes() for path in (voice, mix, captions)], [b"old"] * 3)
            self.assertFalse((project / ".narration-update").exists())

    def test_pre_effect_proof_rejects_blank_frame_at_correct_resolution(self):
        from PIL import Image

        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "001565.png"
            blank = Image.new("RGB", (180, 320), "black")
            blank.save(path)
            self.assertFalse(cli._valid_impact_still(path, 180, 320))
            blank.paste((85, 104, 140), (30, 30, 150, 300))
            blank.save(path)
            self.assertTrue(cli._valid_impact_still(path, 180, 320))
            self.assertFalse(cli._valid_impact_still(path, 1080, 1920))

    def test_mastering_telemetry_is_locked_to_wav_and_limiter_target(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "mix.wav").write_bytes(b"fixture mix")
            manifest = {"fps": 30, "frames": 1800, "files": {"mix": "mix.wav", "mastering": "mastering.json"}}
            telemetry = {"schema_version": 1, "duration_s": 60, "has_voice": True, "limiter_peak_gr_db": 4.01,
                         "mix_sha256": cli.release.content_hash(root / "mix.wav")}
            cli.write_json(root / "mastering.json", telemetry)
            with self.assertRaisesRegex(ValueError, "at most 4 dB"):
                cli.release.validate_mastering(root, manifest)
            cli.write_json(root / "mastering.json", {**telemetry, "limiter_peak_gr_db": 4.0})
            with patch.object(cli.release, "meter_audio", return_value={"lufs": -14.51, "true_peak_dbtp": -1.6}):
                self.assertEqual(cli.release.validate_mastering(root, manifest)["limiter_peak_gr_db"], 4.0)
            (root / "mix.wav").write_bytes(b"different fixture mix")
            with self.assertRaisesRegex(ValueError, "different mix"):
                cli.release.validate_mastering(root, manifest)

    def test_camera_audit_fails_when_a_sampled_target_crosses_the_edge(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "story.ts").touch()
            data = {"shots": [{"id": 1, "a": 0, "b": 2}], "hasTargets": True, "hasOccluders": False,
                    "samples": [{"f": f, "sid": 1, "pos": [0, 1, 5], "look": [0, 1, 0], "fov": 40, "roll": 0,
                                 "targets": [{"name": "target", "center": [x, 1, 0], "size": [.5, .5, .5]}], "occluders": []}
                                for f, x in enumerate((0, 3))]}
            args = argparse.Namespace(story_ts=str(root / "story.ts"), remotion_root=str(root), scene=False,
                                      aspect=9 / 16, min_margin=.1, plan=None, require_targets=True,
                                      output=str(root / "framing.json"), warn_only=False)
            with patch.object(cli, "_eval_story_cam_samples", return_value=data), self.assertRaises(SystemExit):
                cli._check_story_framing(args)
            findings = cli.release.read_json(root / "framing.json")["shots"][0]["issues"]
            self.assertTrue(any(i["severity"] == "CLIP_ERROR" and i["first_frame"] == 1 for i in findings))

    def test_seek_divergence_cannot_pass_playback_gate(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            args = argparse.Namespace(story_ts=str(root / "story.ts"), remotion_root=str(root), output=str(root / "replay.json"))
            data = {"frames": 1800, "divergent_seek_frames": [214, 765], "divergent_partition_frames": []}
            with patch.object(cli, "_eval_story_cam_samples", return_value=data), self.assertRaises(SystemExit):
                cli.cmd_check_determinism(args)
            self.assertEqual(cli.release.read_json(root / "replay.json")["overall_status"], "FAIL")

    def test_starter_package_pins_gltf_validator(self):
        pkg_path = cli.TEMPLATES_DIR / "starter-remotion" / "package.json"
        pkg = cli.release.read_json(pkg_path)
        dev_deps = pkg.get("devDependencies", {})
        self.assertEqual(dev_deps.get("gltf-validator"), "2.0.0-dev.3.10")

    def test_release_checks_include_camera_gate(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            qa_dir = root / "qa"
            qa_dir.mkdir()
            manifest = {
                "fps": 30,
                "render": {"height": 1920},
                "files": {
                    "script": "s.md", "lore": "l.md", "plan": "p.md", "cues": "c.json",
                    "words": "w.json", "story": "st.ts", "beats": "b.json",
                    "shots": "sh.json", "hook_review": "h.json",
                },
                "sha256": {},
            }
            calls = []

            full_calls = []

            def fake_run(cmd, capture_output=True, encoding="utf-8", errors="replace"):
                full_calls.append(list(cmd))
                tool = cmd[2]
                out = Path(cmd[-1])
                calls.append(tool)
                cli.write_json(out, {"overall_status": "FAIL" if tool == "check-camera" else "PASS"})
                return types.SimpleNamespace(returncode=1 if tool == "check-camera" else 0, stderr="", stdout="")

            failures, incomplete = [], []
            with patch.object(cli.subprocess, "run", side_effect=fake_run):
                reports = cli._run_release_checks(root, manifest, None, qa_dir, failures, incomplete)
            self.assertIn("check-camera", calls)
            self.assertIn("check-grips", calls)
            grip_invocations = [c for c in full_calls if len(c) > 2 and c[2] == "check-grips"]
            self.assertTrue(grip_invocations and "--require-grips" in grip_invocations[0])
            self.assertEqual(reports["camera"]["status"], "FAIL")
            self.assertIn("camera gate failed", failures)
            self.assertEqual(incomplete, [])

    def test_replacement_allows_unanchored_drift_but_blocks_locked_beat_drift(self):
        with tempfile.TemporaryDirectory() as td:
            project = Path(td)
            plan = project / "PLAN.md"
            plan.write_text(
                "# Shot Plan — Demo\n\nTotal frames: 120\n\n"
                "## Shot-by-Shot Cinematography & Action Blueprint\n\n"
                "| Shot ID | Frame Range [a..b] | Word/Beat Anchor | Action | Shot Scale & 9:16 Placement | Camera Lens & Motion Keys | DOF Focus & Blur | Foreground Parallax & Sightlines | Lighting Transition & Grade |\n"
                "|---|---|---|---|---|---|---|---|---|\n"
                "| 1 | 0..120 | word snap @ 30 -> 28 | Snap happens | medium; eyes=0.0,0.25; subtitle=clear | keys=0,60,119; fov=40; move=push; peak=12px/f; roll=0..0deg | cInf=0; focus=off | foreground=none; sightlines=clear eyes | light=day; XFADE=0; grade=ok; cues=none |\n",
                encoding="utf-8",
            )
            cues = project / "audio" / "audio_cues.json"
            cues.parent.mkdir(parents=True, exist_ok=True)
            cli.write_json(cues, {"fps": 30, "total_frames": 120})
            beats = project / "out" / "beats.json"
            beats.parent.mkdir(parents=True, exist_ok=True)
            cli.write_json(beats, {"beats": [{"name": "snap", "frame": 29, "keyword": "snap"}]})
            script_raw = (
                "## Voiceover Script\n```text\nHello world snap end.\n```\n"
                "## Beat & Retention Map\nHook word: Hello\nTwist silence: 3.10..3.50\n"
            )
            narration = cli._words_in("Hello world snap end.")
            words_ok = project / "stage_ok.json"
            cand_ok = {
                "duration_s": 4.0,
                "words": [
                    {"word": "Hello", "start": 0.10, "end": 0.40},
                    {"word": "world", "start": 0.65, "end": 0.90},
                    {"word": "snap", "start": 1.00, "end": 1.25},
                    {"word": "end.", "start": 3.55, "end": 3.90},
                ],
            }
            cli.write_json(words_ok, cand_ok)
            self.assertEqual(cli._replacement_timing_ok(project, words_ok, cand_ok, script_raw, narration, 120, 30), [])

            cli.write_json(beats, {"beats": [{"name": "snap", "frame": 25, "keyword": "snap"}]})
            bad = cli._replacement_timing_ok(project, words_ok, cand_ok, script_raw, narration, 120, 30)
            self.assertTrue(any("-3..+1f" in msg for msg in bad))

    def test_seal_episode_refuses_to_write_manifest_when_prechecks_fail(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            manifest = {
                "schema_version": 1, "slug": "demo", "fps": 30, "frames": 120,
                "profile": "cloud-1080p", "render": {"width": 1080, "height": 1920, "msaa": 2, "composition": "EpisodeShort1080"},
                "compositions": {"master": "EpisodeShort1080"}, "files": {}, "intentional_impacts": [], "sha256": {},
            }
            args = argparse.Namespace(remotion_root=str(root), slug="demo", profile="cloud-1080p", gl="swangle", output=str(root / "seal.json"))

            def fail_checks(_root, _manifest, _video, _tmp, failures, _incomplete):
                failures.append("camera gate failed")
                return {}

            with patch.object(cli.release, "build_manifest", return_value=manifest), \
                 patch.object(cli.release, "validate_mastering", return_value={}), \
                 patch.object(cli, "_validate_authored_impacts"), \
                 patch.object(cli, "_run_release_checks", side_effect=fail_checks), \
                 self.assertRaises(SystemExit):
                cli.cmd_seal_episode(args)
            self.assertFalse((root / "episode.json").exists())

    def test_camera_check_flags_frontal_plaza_monotony_and_passes_multiangle(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            shots = [{"id": i + 1, "name": f"s{i + 1}", "a": i * 30, "b": (i + 1) * 30} for i in range(6)]
            # High speed drift but stuck in a narrow ~22 deg frontal corridor & single look zone
            flat_samples = []
            for f in range(180):
                sid = f // 30 + 1
                u = (f % 30) / 30.0
                flat_samples.append({
                    "f": f, "sid": sid, "pos": [-0.5 + u * 1.4, 1.3, 4.0],
                    "look": [0.0, 1.2, 0.0], "fov": 38, "roll": 0,
                })
            with patch.object(cli, "_eval_story_cam_samples", return_value={"fps": 30, "shots": shots, "samples": flat_samples}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_camera(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), video="", min_median=0.85,
                    max_hold_pct=45.0, min_bursts_per_10s=2.5, warn_only=False, output=str(root / "cam_bad.json"),
                ))
            bad_report = cli.release.read_json(root / "cam_bad.json")
            self.assertEqual(bad_report["overall_status"], "FAIL")
            self.assertLess(bad_report["azimuth_span_deg"], 42.0)

            # Vary angles across shots (front, 3/4, profile, OTS, reverse)
            varied_samples = []
            for f in range(180):
                sid = f // 30 + 1
                u = (f % 30) / 30.0
                ang = (sid - 1) * 0.7 + u * 0.35
                varied_samples.append({
                    "f": f, "sid": sid,
                    "pos": [4.0 * math.sin(ang), 1.3, 4.0 * math.cos(ang)],
                    "look": [0.0, 1.2, 0.0], "fov": 38, "roll": 0,
                })
            with patch.object(cli, "_eval_story_cam_samples", return_value={"fps": 30, "shots": shots, "samples": varied_samples}):
                cli.cmd_check_camera(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), video="", min_median=0.85,
                    max_hold_pct=45.0, min_bursts_per_10s=2.5, warn_only=False, output=str(root / "cam_ok.json"),
                ))
            ok_report = cli.release.read_json(root / "cam_ok.json")
            self.assertEqual(ok_report["overall_status"], "PASS")
            self.assertGreaterEqual(ok_report["azimuth_span_deg"], 42.0)

    def _find_node_modules(self) -> Path | None:
        repo_root = Path(__file__).resolve().parent.parent
        for cand in [
            repo_root / "templates" / "starter-remotion" / "node_modules",
            repo_root.parent / "remotion-shorts" / "node_modules",
        ]:
            if (cand / "three").is_dir() and (cand / "esbuild").is_dir():
                return cand
        return None

    def _link_node_modules(self, dst: Path, src: Path) -> None:
        if sys.platform == "win32":
            subprocess.run(["cmd", "/c", "mklink", "/J", str(dst), str(src)], check=True, capture_output=True)
        else:
            dst.symlink_to(src, target_is_directory=True)

    def test_check_grips_passes_solved_grip_and_fails_flipped_detached_or_guard_clip(self):
        nm_src = self._find_node_modules()
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            rem = root / "remotion"
            vid = rem / "src" / "videos" / "grip-demo"
            vid.mkdir(parents=True)
            (rem / "public").mkdir()
            (rem / "package.json").write_text(json.dumps({"name": "grip-demo", "private": True}), encoding="utf-8")

            if nm_src is None:
                story = vid / "story.ts"
                story.touch()
                pass_samples = [{"f": 0, "sid": 1, "pos": [0, 1, 3], "look": [0, 1, 0], "fov": 40, "roll": 0, "grips": [{
                    "id": "sword", "owner": "hand", "posErrorM": 0.001, "axisAngleDeg": 1.0, "rollAngleDeg": 1.0,
                    "signedAxisDeg": 1.0, "signedRollDeg": 1.0,
                    "guardClearanceM": 0.055, "minGuardClearance": 0.035, "penetrationCount": 0,
                    "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.2, 1.1, 0.3], "worldAxisY": [0, 1, 0], "worldAxisZ": [0, 0, 1], "pass": True, "reasons": [],
                }]}]
                with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": pass_samples, "grip_ledger": [{"id": "sword", "owner": "hand", "a": 0, "b": 1}]}):
                    cli.cmd_check_grips(argparse.Namespace(
                        story_ts=str(story), remotion_root=str(rem), output=str(root / "g_ok.json"),
                        require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                    ))
                self.assertEqual(cli.release.read_json(root / "g_ok.json")["overall_status"], "PASS")
                return

            nm_dst = rem / "node_modules"
            self._link_node_modules(nm_dst, nm_src)
            try:
                (vid / "puppet2d_core.ts").write_text((cli.TEMPLATES_DIR / "puppets2d" / "puppet2d_core.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "props3d_core.ts").write_text((cli.TEMPLATES_DIR / "rigs3d" / "props3d_core.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "scene_framing.ts").write_text((cli.TEMPLATES_DIR / "composition" / "scene_framing.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "caption_layout.ts").write_text("export const CAPTION_LAYOUT = {};\n", encoding="utf-8")
                (vid / "subtitles_data.ts").write_text("export const SUBTITLE_CHUNKS = [];\n", encoding="utf-8")
                (vid / "story.ts").write_text(
                    "export const FPS = 30;\nexport const TOTAL = 3;\n"
                    "export const SHOTS = [{ id: 1, name: 's1', a: 0, b: 3 }];\n"
                    "export const GRIP_LEDGER = [{ id: 'blade', owner: 'hand', a: 0, b: 3 }];\n"
                    "export const camAt = () => ({ pos: [0, 1.2, 3], look: [0, 1.0, 0], fov: 40, roll: 0 });\n"
                    "export const layersAt = () => [{ id: 1, alpha: 1 }];\n",
                    encoding="utf-8",
                )
                (vid / "world.ts").write_text(
                    "import * as THREE from 'three';\n"
                    "import { makeGripMatrix, solveGripTransform, evaluateGripContact } from './props3d_core';\n"
                    "import { readSceneFraming, readPlaybackState } from './scene_framing';\n"
                    "export async function createSceneFramingSampler(aspect: number) {\n"
                    "  const cam = new THREE.PerspectiveCamera(40, aspect, 0.12, 100);\n"
                    "  const root = new THREE.Group();\n"
                    "  const hand = new THREE.Group(); hand.position.set(0.3, 1.1, 0.2); hand.rotation.set(-0.4, 0.2, 0.1);\n"
                    "  const prop = new THREE.Group(); root.add(hand, prop);\n"
                    "  const handFromGrip = makeGripMatrix([0, -0.062, 0.026], [0.6, 0, 0]);\n"
                    "  const propFromGrip = makeGripMatrix([0, 0.04, 0], [0, 0, 0]);\n"
                    "  return (_id: number, _animF: number, f: number, verifyPlayback = false) => {\n"
                    "    const spec = { id: 'blade', hand, prop, owner: 'hand' as const, handFromGrip, propFromGrip, guardY: 0.10 };\n"
                    "    solveGripTransform(spec);\n"
                    "    if (f === 1) prop.rotateX(Math.PI); // 180-deg flip\n"
                    "    if (f === 2) { prop.translateY(-0.08); prop.position.x += 0.08; } // guard clip + detached\n"
                    "    const g = evaluateGripContact(spec);\n"
                    "    root.updateMatrixWorld(true);\n"
                    "    const fr = readSceneFraming(cam, { targets: [], occluders: [], grips: [g] });\n"
                    "    return verifyPlayback ? { ...fr, state: readPlaybackState(root) } : fr;\n"
                    "  };\n"
                    "}\n",
                    encoding="utf-8",
                )
                out_json = root / "grips_fail.json"
                with self.assertRaises(SystemExit):
                    cli.cmd_check_grips(argparse.Namespace(
                        story_ts=str(vid / "story.ts"), remotion_root=str(rem), output=str(out_json),
                        require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                    ))
                rep = cli.release.read_json(out_json)
                self.assertEqual(rep["overall_status"], "FAIL")
                self.assertEqual(rep["grips_checked"], 3)
                self.assertEqual(rep["failed_count"], 2)
                failed_frames = {x["frame"]: x["reasons"] for x in rep["failures"]}
                self.assertIn(1, failed_frames)
                self.assertIn(2, failed_frames)
                self.assertTrue(any("axisAngleDeg=" in r for r in failed_frames[1]))
                self.assertTrue(any("posErrorM=" in r for r in failed_frames[2]))
                self.assertTrue(any("guardClearanceM=" in r for r in failed_frames[2]))
            finally:
                if nm_dst.exists():
                    nm_dst.rmdir()

    def test_check_grips_catches_ownership_transfer_discontinuity(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            good_samples = [
                {"f": 0, "sid": 1, "pos": [0, 1, 3], "look": [0, 1, 0], "fov": 40, "roll": 0, "grips": [{
                    "id": "orb", "owner": "hand", "posErrorM": 0.0, "axisAngleDeg": 0.0, "rollAngleDeg": 0.0,
                    "signedAxisDeg": 0.0, "signedRollDeg": 0.0,
                    "guardClearanceM": None, "minGuardClearance": 0.035, "penetrationCount": 0,
                    "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.5, 1.2, 0.1], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0], "pass": True, "reasons": [],
                }]},
                {"f": 1, "sid": 1, "pos": [0, 1, 3], "look": [0, 1, 0], "fov": 40, "roll": 0, "grips": [{
                    "id": "orb", "owner": "world", "posErrorM": 0.002, "axisAngleDeg": 1.0, "rollAngleDeg": 1.0,
                    "signedAxisDeg": 1.0, "signedRollDeg": 1.0,
                    "guardClearanceM": None, "minGuardClearance": 0.035, "penetrationCount": 0,
                    "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.503, 1.2, 0.1], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0], "pass": True, "reasons": [],
                }]},
            ]
            orb_ledger = [{"id": "orb", "owner": "hand", "a": 0, "b": 1}, {"id": "orb", "owner": "world", "a": 1, "b": 2}]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": good_samples, "grip_ledger": orb_ledger}):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "t_ok.json"),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            ok_rep = cli.release.read_json(root / "t_ok.json")
            self.assertEqual(ok_rep["overall_status"], "PASS")
            self.assertEqual(ok_rep["transfer_checks"], 1)
            self.assertEqual(len(ok_rep["transfer_proofs"]), 1)

            bad_samples = json.loads(json.dumps(good_samples))
            bad_samples[1]["grips"][0]["worldPos"] = [0.65, 1.2, 0.1]  # 15 cm teleport at hand->world handoff
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": bad_samples, "grip_ledger": orb_ledger}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "t_bad.json"),
                    require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            bad_rep = cli.release.read_json(root / "t_bad.json")
            self.assertEqual(bad_rep["overall_status"], "FAIL")
            self.assertTrue(any("transfer_discontinuity" in r for r in bad_rep["failures"][0]["reasons"]))

    def test_check_grips_fail_closed_and_ledger(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            # 1. NaN / missing worldAxisZ / blank id / duplicate id must FAIL (never silent 0.0 defaults)
            bad_samples = [{"f": 0, "sid": 1, "grips": [
                {"id": "", "owner": "hand", "posErrorM": float("nan"), "axisAngleDeg": 0, "rollAngleDeg": 0,
                 "signedAxisDeg": 0, "signedRollDeg": 0, "penetrationCount": 0, "worldPos": [0, 0, 0],
                 "worldAxisY": [0, 1, 0], "pass": True},
                {"id": "k", "owner": "hand", "posErrorM": 0, "axisAngleDeg": 0, "rollAngleDeg": 0,
                 "signedAxisDeg": 0, "signedRollDeg": 0, "penetrationCount": 0, "worldPos": [0, 0, 0],
                 "worldAxisY": [0, 1, 0], "worldAxisZ": [0, 0, 1], "pass": True},
                {"id": "k", "owner": "hand", "posErrorM": 0, "axisAngleDeg": 0, "rollAngleDeg": 0,
                 "signedAxisDeg": 0, "signedRollDeg": 0, "penetrationCount": 0, "worldPos": [0, 0, 0],
                 "worldAxisY": [0, 1, 0], "worldAxisZ": [0, 0, 1], "pass": True},
            ]}]
            k_ledger = [{"id": "k", "owner": "hand", "a": 0, "b": 1}]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": bad_samples, "grip_ledger": k_ledger}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_bad.json"),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            rep = cli.release.read_json(root / "g_bad.json")
            self.assertEqual(rep["overall_status"], "FAIL")
            joined = " ".join(r for fail in rep["failures"] for r in fail["reasons"])
            self.assertIn("missing_or_blank_grip_id", joined)
            self.assertIn("duplicate_grip_id_in_sample", joined)

            # 2. All-released fails under --require-grips unless ledger explicitly declares owner='none'
            rel_samples = [{"f": 0, "sid": 1, "grips": [{
                "id": "k", "owner": "released", "posErrorM": 0, "axisAngleDeg": 0, "rollAngleDeg": 0,
                "signedAxisDeg": 0, "signedRollDeg": 0, "penetrationCount": 0, "worldPos": [0, 0, 0],
                "worldAxisY": [0, 1, 0], "worldAxisZ": [0, 0, 1], "pass": True, "reasons": [],
            }]}]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": rel_samples, "grip_ledger": [{"id": "k", "owner": "released", "a": 0, "b": 1}]}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_rel.json"),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            self.assertEqual(cli.release.read_json(root / "g_rel.json")["overall_status"], "FAIL")

            # 3. Explicit ledger owner='none' allows unarmed episode under --require-grips
            ledger_none = root / "ledger_none.json"
            cli.write_json(ledger_none, [{"id": "unarmed", "owner": "none", "a": 0, "b": 2}])
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": [{"f": 0, "sid": 1, "grips": []}, {"f": 1, "sid": 1, "grips": []}]}):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_none.json"),
                    ledger=str(ledger_none), require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            self.assertEqual(cli.release.read_json(root / "g_none.json")["overall_status"], "PASS")

            # 4. Omitted frame inside active ledger interval fails
            ledger_act = root / "ledger_act.json"
            cli.write_json(ledger_act, [{"id": "blade", "owner": "hand", "a": 0, "b": 2}])
            one_frame = [{"f": 0, "sid": 1, "grips": [{
                "id": "blade", "owner": "hand", "posErrorM": 0, "axisAngleDeg": 0, "rollAngleDeg": 0,
                "signedAxisDeg": 0, "signedRollDeg": 0, "penetrationCount": 0, "worldPos": [0, 0, 0],
                "worldAxisY": [0, 1, 0], "worldAxisZ": [0, 0, 1], "pass": True, "reasons": [],
            }]}, {"f": 1, "sid": 1, "grips": []}]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": one_frame}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_omit.json"),
                    ledger=str(ledger_act), require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            omit_rep = cli.release.read_json(root / "g_omit.json")
            self.assertTrue(any("ledger_missing_grip_sample" in r for f in omit_rep["failures"] for r in f["reasons"]))

    def test_check_grips_mirrored_hand_and_apply_scale(self):
        nm_src = self._find_node_modules()
        if nm_src is None:
            self.skipTest("node_modules with three/esbuild unavailable")
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            rem = root / "remotion"
            vid = rem / "src" / "videos" / "mirror-demo"
            vid.mkdir(parents=True)
            (rem / "public").mkdir()
            (rem / "package.json").write_text(json.dumps({"name": "mirror-demo", "private": True}), encoding="utf-8")
            self._link_node_modules(rem / "node_modules", nm_src)
            try:
                (vid / "props3d_core.ts").write_text((cli.TEMPLATES_DIR / "rigs3d" / "props3d_core.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "scene_framing.ts").write_text((cli.TEMPLATES_DIR / "composition" / "scene_framing.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "caption_layout.ts").write_text("export const CAPTION_LAYOUT = {};\n", encoding="utf-8")
                (vid / "subtitles_data.ts").write_text("export const SUBTITLE_CHUNKS = [];\n", encoding="utf-8")
                (vid / "story.ts").write_text(
                    "export const FPS = 30;\nexport const TOTAL = 1;\n"
                    "export const SHOTS = [{ id: 1, name: 's1', a: 0, b: 1 }];\n"
                    "export const GRIP_LEDGER = [{ id: 'mirrorBlade', owner: 'hand', a: 0, b: 1 }];\n"
                    "export const camAt = () => ({ pos: [0, 1.2, 3], look: [0, 1.0, 0], fov: 40, roll: 0 });\n"
                    "export const layersAt = () => [{ id: 1, alpha: 1 }];\n",
                    encoding="utf-8",
                )
                (vid / "world.ts").write_text(
                    "import * as THREE from 'three';\n"
                    "import { makeGripMatrix, solveGripTransform, evaluateGripContact } from './props3d_core';\n"
                    "import { readSceneFraming, readPlaybackState } from './scene_framing';\n"
                    "export async function createSceneFramingSampler(aspect: number) {\n"
                    "  const cam = new THREE.PerspectiveCamera(40, aspect, 0.12, 100);\n"
                    "  const root = new THREE.Group();\n"
                    "  const hand = new THREE.Group(); hand.position.set(0.2, 1.1, 0.1); hand.scale.set(-1.15, 1.15, 1.15);\n"
                    "  const prop = new THREE.Group(); root.add(hand, prop);\n"
                    "  const handFromGrip = makeGripMatrix([0, -0.05, 0.02], [0.4, 0, 0]);\n"
                    "  const propFromGrip = makeGripMatrix([0, 0.04, 0], [0, 0, 0]);\n"
                    "  return (_id: number, _animF: number, _f: number, verifyPlayback = false) => {\n"
                    "    const spec = { id: 'mirrorBlade', hand, prop, owner: 'hand' as const, handFromGrip, propFromGrip, guardY: 0.12, applyScale: true };\n"
                    "    solveGripTransform(spec);\n"
                    "    const g = evaluateGripContact(spec);\n"
                    "    root.updateMatrixWorld(true);\n"
                    "    const fr = readSceneFraming(cam, { targets: [], occluders: [], grips: [g] });\n"
                    "    return verifyPlayback ? { ...fr, state: readPlaybackState(root) } : fr;\n"
                    "  };\n"
                    "}\n",
                    encoding="utf-8",
                )
                out_json = root / "g_mirror.json"
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(vid / "story.ts"), remotion_root=str(rem), output=str(out_json),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
                rep = cli.release.read_json(out_json)
                self.assertEqual(rep["overall_status"], "PASS")
            finally:
                if (rem / "node_modules").exists():
                    (rem / "node_modules").rmdir()

    def test_upgrade_engine_and_second_slug_root(self):
        with tempfile.TemporaryDirectory() as td:
            rem = Path(td) / "ws"
            cli.cmd_init_episode(argparse.Namespace(
                slug="slug-one", title="First", remotion_root=str(rem), profile="local-2k",
                bootstrap_remotion=True, start_production=False, words_json=None,
                output=str(rem / "init1.json"), force=False, upgrade_engine=False, dry_run=False,
            ))
            root_tsx = (rem / "src" / "Root.tsx").read_text(encoding="utf-8")
            self.assertIn("./videos/slug-one/", root_tsx)

            # Second slug on same workspace MUST switch Root.tsx automatically!
            cli.cmd_init_episode(argparse.Namespace(
                slug="slug-two", title="Second", remotion_root=str(rem), profile="local-2k",
                bootstrap_remotion=False, start_production=False, words_json=None,
                output=str(rem / "init2.json"), force=False, upgrade_engine=False, dry_run=False,
            ))
            root_tsx2 = (rem / "src" / "Root.tsx").read_text(encoding="utf-8")
            self.assertIn("./videos/slug-two/", root_tsx2)

            # Mutate one engine file and one protected authored file; dry-run then upgrade
            puppet_core = rem / "src" / "videos" / "slug-one" / "puppet2d_core.ts"
            guest = rem / "src" / "videos" / "slug-one" / "puppet2d_guest.ts"
            puppet_core.write_text("// stale engine\n", encoding="utf-8")
            guest.write_text("// custom authored guest\n", encoding="utf-8")

            cli.cmd_upgrade_engine(argparse.Namespace(
                remotion_root=str(rem), slug="slug-one", dry_run=True, output=str(rem / "up_dry.json"),
            ))
            dry_rep = cli.release.read_json(rem / "up_dry.json")
            self.assertGreaterEqual(len(dry_rep["diffs"]), 1)
            self.assertEqual(puppet_core.read_text(encoding="utf-8"), "// stale engine\n")

            cli.cmd_upgrade_engine(argparse.Namespace(
                remotion_root=str(rem), slug="slug-one", dry_run=False, output=str(rem / "up_apply.json"),
            ))
            self.assertNotEqual(puppet_core.read_text(encoding="utf-8"), "// stale engine\n")
            self.assertEqual(guest.read_text(encoding="utf-8"), "// custom authored guest\n")

    def test_check_ref_pack_blocks_unlicensed_bakes(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            ref_dir = root / "projects" / "demo" / "ref_pack"
            asset = root / "public" / "assets" / "hero.glb"
            asset.parent.mkdir(parents=True)
            asset.write_bytes(b"glb-test")
            h = cli.release.content_hash(asset)
            manifest = ref_dir / "manifest.json"
            cli.write_json(manifest, {
                "schema_version": 1,
                "slug": "demo",
                "sources": [
                    {"id": "ref_link", "locator": "Manga Ch 1", "canon_tier": "primary_manga", "view_status": "observed", "permitted_use": "link_only"},
                    {"id": "hero_glb", "locator": "Blender authored", "canon_tier": "primary_manga", "view_status": "observed", "permitted_use": "release_allowed", "local_path": "public/assets/hero.glb", "sha256": h},
                ],
            })
            cli.write_json(ref_dir / "props" / "sword" / "socket.json", {
                "schema_version": 1, "prop_id": "sword", "grip_origin": [0, 0, 0],
                "forward_axis": [0, 1, 0], "roll_axis": [0, 0, 1], "pos_tolerance_m": 0.01,
            })
            cli.write_json(ref_dir / "bake" / "sword" / "views.json", {"schema_version": 1, "asset_id": "sword", "source_ids": ["hero_glb"]})
            cli.cmd_check_ref_pack(argparse.Namespace(manifest=str(manifest), remotion_root=str(root), strict_release=True, output=str(root / "rp_ok.json")))
            self.assertEqual(cli.release.read_json(root / "rp_ok.json")["overall_status"], "PASS")

            # Link-only referenced inside bake/views.json MUST FAIL
            cli.write_json(ref_dir / "bake" / "sword" / "views.json", {"schema_version": 1, "asset_id": "sword", "source_ids": ["ref_link"]})
            with self.assertRaises(SystemExit):
                cli.cmd_check_ref_pack(argparse.Namespace(manifest=str(manifest), remotion_root=str(root), strict_release=True, output=str(root / "rp_bad.json")))
            self.assertEqual(cli.release.read_json(root / "rp_bad.json")["overall_status"], "FAIL")

    def test_check_reviewer_blocks_self_approval_and_seal_scope(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            manifest = {"schema_version": 1, "slug": "demo", "fingerprint": "abc123"}
            video = root / "master.mp4"
            video.write_bytes(b"mp4")
            vhash = cli.release.content_hash(video)
            verdict = root / "verdict.json"

            cast_f = root / "cast.jpg"; cast_f.write_bytes(b"cast")
            open_f = root / "open.mp4"; open_f.write_bytes(b"open")
            crop_f = root / "crop.png"; crop_f.write_bytes(b"crop")
            valid_evidence = [
                {"kind": "cast_sheet", "path": "cast.jpg", "sha256": cli.release.content_hash(cast_f)},
                {"kind": "opening_clip", "path": "open.mp4", "sha256": cli.release.content_hash(open_f), "source_video_sha256": vhash},
                {"kind": "crops", "path": "crop.png", "sha256": cli.release.content_hash(crop_f)},
            ]

            # Bare string labels without hashed files MUST fail
            cli.write_json(verdict, {
                "schema_version": 1, "slug": "demo", "builder": "agent_a", "reviewer": "reviewer_b",
                "status": "APPROVED", "manifest_fingerprint": "abc123", "video_sha256": vhash,
                "evidence_reviewed": ["cast_sheet", "opening_strip", "crops"], "issues": [],
            })
            with self.assertRaises(ValueError):
                cli.release.validate_reviewer_verdict(verdict, manifest=manifest, video=video, root=root)

            # Self-approval MUST fail
            cli.write_json(verdict, {
                "schema_version": 1, "slug": "demo", "builder": "agent_a", "reviewer": "Agent_A",
                "status": "APPROVED", "manifest_fingerprint": "abc123", "video_sha256": vhash,
                "evidence_reviewed": valid_evidence, "issues": [],
            })
            with self.assertRaises(ValueError):
                cli.release.validate_reviewer_verdict(verdict, manifest=manifest, video=video, root=root)

            # Unresolved reviewer issue MUST fail cmd_check_reviewer
            cli.write_json(verdict, {
                "schema_version": 1, "slug": "demo", "builder": "agent_a", "reviewer": "reviewer_b",
                "status": "APPROVED", "manifest_fingerprint": "abc123", "video_sha256": vhash,
                "evidence_reviewed": valid_evidence,
                "issues": [{"shot": "s1", "frame": 12, "expected": "grip", "observed": "slip", "severity": "major", "fix": "socket", "resolved": False}],
            })
            with self.assertRaises(SystemExit):
                cli.cmd_check_reviewer(argparse.Namespace(
                    verdict=str(verdict), manifest="", video=str(video), remotion_root=str(root), output=str(root / "rv_bad.json"),
                ))
            self.assertEqual(cli.release.read_json(root / "rv_bad.json")["overall_status"], "FAIL")

            # Independent reviewer passes cmd_check_reviewer with typed hashed artifacts
            cli.write_json(verdict, {
                "schema_version": 1, "slug": "demo", "builder": "agent_a", "reviewer": "reviewer_b",
                "status": "APPROVED", "manifest_fingerprint": "abc123", "video_sha256": vhash,
                "evidence_reviewed": valid_evidence, "issues": [],
            })
            res = cli.release.validate_reviewer_verdict(verdict, manifest=manifest, video=video, root=root)
            self.assertEqual(res["reviewer"], "reviewer_b")
            cli.cmd_check_reviewer(argparse.Namespace(
                verdict=str(verdict), manifest="", video=str(video), remotion_root=str(root), output=str(root / "rv_ok.json"),
            ))
            self.assertEqual(cli.release.read_json(root / "rv_ok.json")["overall_status"], "PASS")

            # build_manifest must record seal_scope="input_sealed", populate engine_hashes, AND stay immutable when reviewer-verdict.json is written later
            ws = root / "ws"
            src = ws / "src" / "videos" / "demo"
            proj = ws / "projects" / "demo"
            (src).mkdir(parents=True)
            (proj / "voice").mkdir(parents=True)
            (proj / "audio").mkdir(parents=True)
            (proj / "out").mkdir(parents=True)
            (ws / "public").mkdir(parents=True)
            (ws / "package.json").write_text(json.dumps({"name": "ws", "dependencies": {"remotion": "4.0.0"}}), encoding="utf-8")
            (ws / "src" / "index.ts").write_text("// index\n", encoding="utf-8")
            (ws / "src" / "Root.tsx").write_text("// root\n", encoding="utf-8")
            for f in (src / "story.ts", src / "EpisodeShort.tsx", src / "subtitles_data.ts", src / "puppet2d_core.ts",
                      proj / "SCRIPT.md", proj / "LORE_FACT_SHEET.md", proj / "PLAN.md",
                      proj / "voice" / "voice.wav", proj / "voice" / "words.json",
                      proj / "audio" / "mix.wav", proj / "audio" / "audio_cues.json"):
                f.write_text("{}", encoding="utf-8")
            (proj / "audio" / "mastering.json").write_text(json.dumps({"schema_version": 1}), encoding="utf-8")
            (proj / "out" / "beats.json").write_text(json.dumps({"beats": []}), encoding="utf-8")
            (proj / "out" / "hook-review.json").write_text(json.dumps({}), encoding="utf-8")
            (proj / "out" / "shots.json").write_text(json.dumps({"shots": [{"id": 1, "a": 0, "b": 60}]}), encoding="utf-8")
            (proj / "provenance.json").write_text(json.dumps({"models": [], "assets": []}), encoding="utf-8")
            built_before = cli.release.build_manifest(ws, "demo", "local-2k")
            self.assertEqual(built_before["seal_scope"], "input_sealed")
            self.assertIn("src/videos/demo/puppet2d_core.ts", built_before["engine_hashes"])
            self.assertNotIn("reviewer_verdict", built_before["files"])
            cli.write_json(proj / "out" / "reviewer-verdict.json", {"schema_version": 1, "manifest_fingerprint": built_before["fingerprint"]})
            built_after = cli.release.build_manifest(ws, "demo", "local-2k")
            self.assertEqual(built_before["fingerprint"], built_after["fingerprint"])

    def test_check_camera_deliberate_hold_exception(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            shots = [
                {"id": 1, "name": "hold", "a": 0, "b": 90},
                {"id": 2, "name": "move", "a": 90, "b": 150},
            ]
            samples = []
            for f in range(90):
                samples.append({"f": f, "sid": 1, "pos": [0.0, 1.2, 3.5], "look": [0.0, 1.2, 0.0], "fov": 38, "roll": 0})
            for f in range(90, 150):
                u = (f - 90) / 60.0
                samples.append({"f": f, "sid": 2, "pos": [2.2 * math.sin(u * 1.4), 1.3, 3.5 * math.cos(u * 1.4)], "look": [0.0, 1.2, 0.0], "fov": 38, "roll": 0})

            with patch.object(cli, "_eval_story_cam_samples", return_value={"fps": 30, "shots": shots, "samples": samples}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_camera(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), video="", min_median=0.85,
                    max_hold_pct=45.0, min_bursts_per_10s=2.5, deliberate_holds="", warn_only=False, output=str(root / "cam_nohold.json"),
                ))
            self.assertEqual(cli.release.read_json(root / "cam_nohold.json")["overall_status"], "FAIL")

            bad_holds = root / "bad_holds.json"
            cli.write_json(bad_holds, [{"a": 0, "b": 90, "reason": "Twist silence", "reviewer": ""}])
            with patch.object(cli, "_eval_story_cam_samples", return_value={"fps": 30, "shots": shots, "samples": samples}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_camera(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), video="", min_median=0.85,
                    max_hold_pct=45.0, min_bursts_per_10s=2.5, deliberate_holds=str(bad_holds), warn_only=False, output=str(root / "cam_badhold.json"),
                ))

            ok_holds = root / "ok_holds.json"
            cli.write_json(ok_holds, [{"a": 0, "b": 90, "reason": "Twist silence tension hold", "reviewer": "director_b"}])
            with patch.object(cli, "_eval_story_cam_samples", return_value={"fps": 30, "shots": shots, "samples": samples}):
                cli.cmd_check_camera(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), video="", min_median=0.85,
                    max_hold_pct=45.0, min_bursts_per_10s=2.5, deliberate_holds=str(ok_holds), warn_only=False, output=str(root / "cam_okhold.json"),
                ))
            ok_rep = cli.release.read_json(root / "cam_okhold.json")
            self.assertEqual(ok_rep["overall_status"], "PASS")
            self.assertGreater(ok_rep["raw_hold_pct"], 50.0)
            self.assertLessEqual(ok_rep["hold_pct"], 10.0)
            self.assertEqual(ok_rep["shots"][0]["status"], "DELIBERATE_HOLD")

    def test_check_grips_exports_native_f_minus_1_f_f_plus_1_crop_strips(self):
        from PIL import Image

        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            video = root / "test.mp4"
            subprocess.run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-f", "lavfi", "-i", "testsrc=size=360x640:rate=30:duration=0.2",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video),
            ], check=True)
            samples = [
                {"f": f, "sid": 1, "pos": [0.0, 1.2, 3.0], "look": [0.0, 1.0, 0.0], "fov": 40.0, "roll": 0.0, "grips": [{
                    "id": "kikoku", "owner": "hand" if f < 2 else "world",
                    "posErrorM": 0.001, "axisAngleDeg": 1.0, "rollAngleDeg": 1.0,
                    "signedAxisDeg": 0.5, "signedRollDeg": 0.5, "guardClearanceM": 0.06, "minGuardClearance": 0.035,
                    "penetrationCount": 0, "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.1, 1.1, 0.0], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0],
                    "pass": True, "reasons": [],
                }]}
                for f in range(5)
            ]
            crops_dir = root / "crops"
            crop_ledger = [{"id": "kikoku", "owner": "hand", "a": 0, "b": 2}, {"id": "kikoku", "owner": "world", "a": 2, "b": 5}]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"fps": 30, "samples": samples, "grip_ledger": crop_ledger}):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_crops.json"),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None,
                    export_crops_dir=str(crops_dir), video=str(video), composition="", gl="angle", crop_size=128, warn_only=False,
                ))
            rep = cli.release.read_json(root / "g_crops.json")
            self.assertEqual(rep["overall_status"], "PASS")
            self.assertEqual(len(rep["crop_proofs"]), 1)
            proof = rep["crop_proofs"][0]
            self.assertEqual(proof["triplet"], [1, 2, 3])
            strip_path = Path(proof["strip_path"])
            self.assertTrue(strip_path.is_file())
            with Image.open(strip_path) as im:
                self.assertEqual(im.size, (384, 128))
            self.assertEqual(proof["strip_sha256"], cli.release.content_hash(strip_path))

    def test_check_grips_requires_ledger_and_checks_detach_reattach_continuity(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            sample = [{"f": 0, "sid": 1, "grips": [{
                "id": "orb", "owner": "hand", "posErrorM": 0.0, "axisAngleDeg": 0.0, "rollAngleDeg": 0.0,
                "signedAxisDeg": 0.0, "signedRollDeg": 0.0, "penetrationCount": 0,
                "worldPos": [0.1, 1.0, 0.0], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0],
                "pass": True, "reasons": [],
            }]}]
            # Without --ledger or GRIP_LEDGER, --require-grips MUST report INCOMPLETE
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": sample}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_noledger.json"),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            self.assertEqual(cli.release.read_json(root / "g_noledger.json")["overall_status"], "INCOMPLETE")

            # Detach/reattach teleport (released -> hand) MUST fail
            detach_samples = [
                {"f": 0, "sid": 1, "grips": [{
                    "id": "orb", "owner": "hand", "posErrorM": 0.0, "axisAngleDeg": 0.0, "rollAngleDeg": 0.0,
                    "signedAxisDeg": 0.0, "signedRollDeg": 0.0, "penetrationCount": 0,
                    "worldPos": [0.1, 1.0, 0.0], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0],
                    "pass": True, "reasons": [],
                }]},
                {"f": 1, "sid": 1, "grips": [{
                    "id": "orb", "owner": "released", "posErrorM": 0.0, "axisAngleDeg": 0.0, "rollAngleDeg": 0.0,
                    "signedAxisDeg": 0.0, "signedRollDeg": 0.0, "penetrationCount": 0,
                    "worldPos": [0.105, 1.0, 0.0], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0],
                    "pass": True, "reasons": [],
                }]},
                {"f": 2, "sid": 1, "grips": [{
                    "id": "orb", "owner": "hand", "posErrorM": 0.0, "axisAngleDeg": 0.0, "rollAngleDeg": 0.0,
                    "signedAxisDeg": 0.0, "signedRollDeg": 0.0, "penetrationCount": 0,
                    "worldPos": [0.45, 1.0, 0.0], "worldAxisY": [0.0, 1.0, 0.0], "worldAxisZ": [0.0, 0.0, 1.0],
                    "pass": True, "reasons": [],
                }]},
            ]
            re_ledger = [
                {"id": "orb", "owner": "hand", "a": 0, "b": 1},
                {"id": "orb", "owner": "released", "a": 1, "b": 2},
                {"id": "orb", "owner": "hand", "a": 2, "b": 3},
            ]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": detach_samples, "grip_ledger": re_ledger}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "g_reattach.json"),
                    ledger="", require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            re_rep = cli.release.read_json(root / "g_reattach.json")
            self.assertEqual(re_rep["overall_status"], "FAIL")
            self.assertTrue(any("transfer_discontinuity" in r for f in re_rep["failures"] for r in f["reasons"]))

    def test_qa_audit_release_eligible_requires_independent_review(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            video = root / "master.mp4"; video.write_bytes(b"v")
            shots = root / "projects" / "demo" / "out" / "shots.json"
            shots.parent.mkdir(parents=True)
            cli.write_json(shots, {"shots": [{"id": 1, "a": 0, "b": 180}]})
            qa_dir = root / "qa"
            manifest = {
                "schema_version": 1, "seal_scope": "input_sealed", "slug": "demo", "fps": 30, "frames": 180,
                "profile": "local-2k", "render": {"width": 1440, "height": 2560, "msaa": 4, "composition": "EpisodeShort2K"},
                "compositions": {"master": "EpisodeShort2K"}, "files": {"shots": "projects/demo/out/shots.json", "mix": "projects/demo/audio/mix.wav", "mastering": "projects/demo/audio/mastering.json"},
                "intentional_impacts": [], "sha256": {}, "fingerprint": "fp1",
            }
            (root / "projects" / "demo" / "audio").mkdir(parents=True)
            (root / "projects" / "demo" / "audio" / "mix.wav").write_bytes(b"m")
            cli.write_json(root / "projects" / "demo" / "audio" / "mastering.json", {"schema_version": 1})
            cli.write_json(root / "episode.json", manifest)
            receipt_path = root / "render-receipt.json"
            vhash = cli.release.content_hash(video)
            cli.write_json(receipt_path, {
                "fingerprint": "fp1", "slug": "demo", "id": "EpisodeShort2K", "frames": 180, "fps": 30,
                "frame_range": None, "video_sha256": vhash, "width": 1440, "height": 2560, "msaa": 4,
                "browser_errors": [], "pre_effects": {},
            })

            def write_fake_qa(cmd, **_kw):
                qa_dir.mkdir(parents=True, exist_ok=True)
                cli.write_json(qa_dir / "frame-measurements.json", {
                    "width": 1440, "height": 2560, "fps": "30/1", "frames": 180, "duration_s": 6.0,
                    "color": {"space": "bt709", "transfer": "bt709", "primaries": "bt709"},
                    "audio_tracks": 1, "audio_codec": "aac", "black": [], "white": [], "frozen": [], "held_pct": 0.0,
                })
                return types.SimpleNamespace(returncode=0, stdout="", stderr="")

            with patch.object(cli.release, "validate_manifest", return_value=manifest), \
                 patch.object(cli.release, "validate_mastering", return_value={"lufs": -14.5, "true_peak_dbtp": -2.0, "limiter_peak_gr_db": 1.0}), \
                 patch.object(cli.release, "meter_audio", return_value={"lufs": -14.5, "true_peak_dbtp": -2.0}), \
                 patch.object(cli.release, "aac_packet_hash", return_value="h1"), \
                 patch.object(cli, "_validate_authored_impacts"), \
                 patch.object(cli, "_run_release_checks", return_value={}), \
                 patch.object(cli.subprocess, "run", side_effect=write_fake_qa):
                out_unrev = root / "qa_unrev.json"
                cli.cmd_qa_audit(argparse.Namespace(
                    video=str(video), shots_json=str(shots), qa_dir=str(qa_dir), profile="local-2k",
                    output=str(out_unrev), manifest=str(root / "episode.json"), render_receipt=str(receipt_path),
                    pre_effects="", reviewer_verdict="", require_reviewer=False,
                ))
                unrev = cli.release.read_json(out_unrev)
                self.assertEqual(unrev["technical_status"], "PASS")
                self.assertFalse(unrev["release_approved"])
                self.assertFalse(unrev["release_eligible"])

                # Now add hashed evidence + reviewer-verdict.json -> release_eligible becomes True
                cast_f = root / "cast.jpg"; cast_f.write_bytes(b"c")
                open_f = root / "open.mp4"; open_f.write_bytes(b"o")
                crop_f = root / "crop.png"; crop_f.write_bytes(b"r")
                verdict_file = root / "projects" / "demo" / "out" / "reviewer-verdict.json"
                cli.write_json(verdict_file, {
                    "schema_version": 1, "slug": "demo", "builder": "agent_a", "reviewer": "reviewer_b",
                    "status": "APPROVED", "manifest_fingerprint": "fp1", "video_sha256": vhash,
                    "evidence_reviewed": [
                        {"kind": "cast_sheet", "path": "cast.jpg", "sha256": cli.release.content_hash(cast_f)},
                        {"kind": "opening_clip", "path": "open.mp4", "sha256": cli.release.content_hash(open_f), "source_video_sha256": vhash},
                        {"kind": "crops", "path": "crop.png", "sha256": cli.release.content_hash(crop_f)},
                    ],
                    "issues": [],
                })
                out_rev = root / "qa_rev.json"
                cli.cmd_qa_audit(argparse.Namespace(
                    video=str(video), shots_json=str(shots), qa_dir=str(qa_dir), profile="local-2k",
                    output=str(out_rev), manifest=str(root / "episode.json"), render_receipt=str(receipt_path),
                    pre_effects="", reviewer_verdict="", require_reviewer=True,
                ))
                rev = cli.release.read_json(out_rev)
                self.assertEqual(rev["technical_status"], "PASS")
                self.assertTrue(rev["release_approved"])
                self.assertTrue(rev["release_eligible"])

    def test_package_pc_enforces_exact_allowlist_and_excludes_study_refs(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            ws = root / "ws"
            proj = ws / "projects" / "demo"
            other_proj = ws / "projects" / "other"
            (ws / "src" / "videos" / "demo").mkdir(parents=True)
            (proj / "audio").mkdir(parents=True)
            (proj / "ref_pack" / "approved_media").mkdir(parents=True)
            (proj / "qa").mkdir(parents=True)
            (other_proj).mkdir(parents=True)
            (ws / "public" / "assets").mkdir(parents=True)
            (ws / "package.json").write_text("{}", encoding="utf-8")
            (ws / "src" / "videos" / "demo" / "story.ts").write_text("// s", encoding="utf-8")
            (proj / "audio" / "mix.wav").write_bytes(b"mix")
            (proj / "audio" / "stem_voice.wav").write_bytes(b"stem")
            (proj / "ref_pack" / "approved_media" / "study.png").write_bytes(b"study")
            study_asset = ws / "public" / "assets" / "study_ref.png"; study_asset.write_bytes(b"s")
            rel_asset = ws / "public" / "assets" / "hero.glb"; rel_asset.write_bytes(b"g")
            (ws / "stray_secret.txt").write_text("do_not_ship", encoding="utf-8")
            (other_proj / "other.md").write_text("other", encoding="utf-8")
            cli.write_json(proj / "ref_pack" / "manifest.json", {
                "schema_version": 1, "slug": "demo",
                "sources": [
                    {"id": "s1", "locator": "x", "canon_tier": "primary_manga", "view_status": "observed", "permitted_use": "private_study", "local_path": "public/assets/study_ref.png"},
                    {"id": "s2", "locator": "y", "canon_tier": "primary_manga", "view_status": "observed", "permitted_use": "release_allowed", "local_path": "public/assets/hero.glb"},
                ],
            })
            zip_out = root / "draft.zip"
            rep_out = root / "pkg_rep.json"
            cli.cmd_package_pc(argparse.Namespace(
                remotion_root=str(ws), slug="demo", out_zip=str(zip_out), output=str(rep_out), profile="local-2k", draft=True,
            ))
            rep = cli.release.read_json(rep_out)
            self.assertTrue(rep["allowlist_verified"])
            self.assertIn("public/assets/study_ref.png", rep["excluded_non_release_refs"])
            import zipfile
            with zipfile.ZipFile(zip_out, "r") as zf:
                names = set(zf.namelist())
            self.assertIn("ws/src/videos/demo/story.ts", names)
            self.assertIn("ws/public/assets/hero.glb", names)
            self.assertNotIn("ws/stray_secret.txt", names)
            self.assertNotIn("ws/public/assets/study_ref.png", names)
            self.assertNotIn("ws/projects/demo/ref_pack/approved_media/study.png", names)
            self.assertNotIn("ws/projects/demo/audio/stem_voice.wav", names)
            self.assertNotIn("ws/projects/other/other.md", names)

    def test_doctor_reports_healthy_toolchain(self):
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "doc.json"
            cli.cmd_doctor(argparse.Namespace(output=str(out)))
            rep = cli.release.read_json(out)
            self.assertEqual(rep["overall_status"], "PASS")
            self.assertEqual(rep["missing_required"], [])

    def test_init_episode_scaffolds_reference_request_and_validates_landmarks(self):
        with tempfile.TemporaryDirectory() as td:
            ws = Path(td) / "ws"
            cli.cmd_init_episode(argparse.Namespace(
                slug="ref-check", title="Ref Check Episode", remotion_root=str(ws),
                profile="cloud-1080p", bootstrap_remotion=False, start_production=False,
                words_json=None, output=str(ws / "init.json"), force=False,
                upgrade_engine=False, dry_run=False,
            ))
            proj = ws / "projects" / "ref-check"
            req_md = proj / "ref_pack" / "REFERENCE_REQUEST.md"
            self.assertTrue(req_md.is_file())
            self.assertTrue((proj / "ref_pack" / "approved_media").is_dir())
            req_text = req_md.read_text(encoding="utf-8")
            self.assertIn("Nano Banana 3", req_text)
            self.assertIn("Signature Powers, VFX, Domains, Auras & Hand-Signs", req_text)
            self.assertIn("Held Weapons, Relics & Hero Props", req_text)
            self.assertIn("Environments, Set Zones & Lighting Mood", req_text)

            manifest = proj / "ref_pack" / "manifest.json"
            cli.write_json(manifest, {
                "schema_version": 1, "slug": "ref-check",
                "sources": [{"id": "s1", "locator": "Canon Ch.1", "canon_tier": "primary_manga", "view_status": "observed", "permitted_use": "link_only"}],
            })
            lm_path = proj / "ref_pack" / "cast" / "hero" / "landmarks.json"
            # Missing 'profile' and 'back' views MUST fail check-ref-pack
            cli.write_json(lm_path, {
                "schema_version": 1, "character_id": "hero",
                "views": {"front": "observed", "three_quarter": "observed"},
            })
            with self.assertRaises(SystemExit):
                cli.cmd_check_ref_pack(argparse.Namespace(
                    manifest=str(manifest), remotion_root=str(ws), strict_release=False,
                    output=str(Path(td) / "rp_bad.json"),
                ))
            # Complete 4-angle landmarks MUST pass check-ref-pack
            cli.write_json(lm_path, {
                "schema_version": 1, "character_id": "hero",
                "views": {"front": "observed", "three_quarter": "observed", "profile": "observed", "back": "inferred"},
            })
            rp_ok = Path(td) / "rp_ok.json"
            cli.cmd_check_ref_pack(argparse.Namespace(
                manifest=str(manifest), remotion_root=str(ws), strict_release=False,
                output=str(rp_ok),
            ))
            self.assertEqual(cli.release.read_json(rp_ok)["overall_status"], "PASS")

    def test_init_episode_scaffolds_25d_svg_puppet_engine(self):
        with tempfile.TemporaryDirectory() as td:
            ws = Path(td) / "ws"
            cli.cmd_init_episode(argparse.Namespace(
                slug="svg-cast", title="SVG Cast Test", remotion_root=str(ws),
                profile="cloud-1080p", bootstrap_remotion=False, start_production=False,
                words_json=None, output=str(ws / "init.json"), force=False,
                upgrade_engine=False, dry_run=False,
            ))
            src_dir = ws / "src" / "videos" / "svg-cast"
            for expected in ("anime_mat_core.ts", "puppet2d_core.ts", "puppet2d_mc.ts", "puppet2d_guest.ts"):
                self.assertTrue((src_dir / expected).is_file(), f"Missing {expected}")
            for removed in ("rig3d_core.ts", "rig3d_mc.ts", "rig3d_guest.ts", "vrm_core.ts", "anim3d_core.ts"):
                self.assertFalse((src_dir / removed).exists(), f"Obsolete 3D character file still emitted: {removed}")
            self.assertTrue((ws / "public" / "assets" / "characters").is_dir())

    def test_forge_puppet_svg_segments_and_traces_layered_svg(self):
        from PIL import Image, ImageDraw

        def draw_stickman(path: Path, shock: bool = False) -> None:
            img = Image.new("RGB", (600, 900), (255, 255, 255))
            d = ImageDraw.Draw(img)
            ink = (18, 16, 26)
            # Oversized cartoon head (y=60..280)
            d.ellipse((205, 65, 395, 270), fill=(248, 212, 180), outline=ink, width=8)
            d.ellipse((245, 130, 285, 170), fill=(255, 255, 255), outline=ink, width=5)
            d.ellipse((315, 130, 355, 170), fill=(255, 255, 255), outline=ink, width=5)
            if shock:
                d.ellipse((280, 195, 320, 242), fill=(150, 30, 45), outline=ink, width=5)
            else:
                d.line((278, 218, 322, 218), fill=ink, width=6)
            # Narrow neck (y=268..312)
            d.rectangle((282, 268, 318, 315), fill=(248, 212, 180), outline=ink, width=6)
            # Rounded boxy torso (y=310..570)
            d.rounded_rectangle((222, 312, 378, 568), radius=18, fill=(85, 165, 225), outline=ink, width=8)
            # A-pose angled tube arms with visible armpit gaps & round ball hands
            d.line((224, 345, 135, 560), fill=(85, 165, 225), width=36)
            d.line((224, 345, 135, 560), fill=ink, width=6)
            d.ellipse((116, 546, 154, 584), fill=(248, 212, 180), outline=ink, width=6)
            d.line((376, 345, 465, 560), fill=(85, 165, 225), width=36)
            d.line((376, 345, 465, 560), fill=ink, width=6)
            d.ellipse((446, 546, 484, 584), fill=(248, 212, 180), outline=ink, width=6)
            # Straight stick legs with clear crotch gap (y=568..830)
            d.rectangle((244, 565, 286, 825), fill=(32, 42, 68), outline=ink, width=7)
            d.rectangle((314, 565, 356, 825), fill=(32, 42, 68), outline=ink, width=7)
            img.save(path)

        with tempfile.TemporaryDirectory() as td:
            base_png = Path(td) / "base.png"
            shock_png = Path(td) / "shock.png"
            out_svg = Path(td) / "puppet.svg"
            dbg_png = Path(td) / "debug.png"
            rep_json = Path(td) / "report.json"
            draw_stickman(base_png, shock=False)
            draw_stickman(shock_png, shock=True)

            out_cf_svg = Path(td) / "puppet_codeface.svg"
            rep_cf_json = Path(td) / "report_codeface.json"
            cli.cmd_forge_puppet_svg(argparse.Namespace(
                input=str(base_png),
                out_svg=str(out_cf_svg),
                expr_shock=None,
                expr_intense=None,
                expr_smirk=None,
                expr_wince=None,
                expr_shout=None,
                debug_png=str(dbg_png),
                output=str(rep_cf_json),
            ))
            rep_cf = cli.release.read_json(rep_cf_json)
            self.assertTrue(rep_cf["face_meta"]["code_face"])
            self.assertGreater(rep_cf["face_meta"]["blanked_px"], 100)
            cf_svg_txt = out_cf_svg.read_text(encoding="utf-8")
            self.assertIn('data-code-face="1"', cf_svg_txt)
            self.assertIn("data-face-x=", cf_svg_txt)
            self.assertIn("data-eye-color=", cf_svg_txt)
            self.assertIn("data-elbow-x=", cf_svg_txt)
            self.assertIn("data-knee-x=", cf_svg_txt)

            # Fail-closed CLI check-puppet-svg gate MUST PASS on forged unbroken-limb code-face SVG
            chk_ok = Path(td) / "check_ok.json"
            cli.cmd_check_puppet_svg(argparse.Namespace(
                svg=str(out_cf_svg), allow_baked_face=False, output=str(chk_ok),
            ))
            chk_rep = cli.release.read_json(chk_ok)
            self.assertEqual(chk_rep["overall_status"], "PASS")
            self.assertTrue(chk_rep["code_face"])
            self.assertIn("elbow_R", chk_rep["bends"])
            self.assertIn("knee_R", chk_rep["bends"])

            cli.cmd_forge_puppet_svg(argparse.Namespace(
                input=str(base_png),
                out_svg=str(out_svg),
                expr_shock=str(shock_png),
                expr_intense=None,
                expr_smirk=None,
                expr_wince=None,
                expr_shout=None,
                debug_png=str(dbg_png),
                output=str(rep_json),
            ))
            self.assertTrue(out_svg.is_file())
            self.assertTrue(dbg_png.is_file())
            rep = cli.release.read_json(rep_json)
            self.assertEqual(rep["status"], "ok")
            for layer_id in (
                "leg_R", "leg_L",
                "arm_R", "arm_L",
                "torso", "hand_R", "hand_L", "head", "face_shock",
            ):
                self.assertIn(layer_id, rep["layers"])
            svg_txt = out_svg.read_text(encoding="utf-8")
            self.assertIn('id="arm_R"', svg_txt)
            self.assertIn('id="leg_R"', svg_txt)
            self.assertIn('id="hand_R"', svg_txt)
            self.assertIn('id="hand_L"', svg_txt)
            self.assertIn("data-pivot-x=", svg_txt)
            self.assertIn("data-elbow-x=", svg_txt)
            self.assertIn("data-knee-x=", svg_txt)
            self.assertIn("data-hand-x=", svg_txt)
            self.assertIn('data-full-head="1"', svg_txt)
            # Verify unbroken bendable skeleton vertical ordering: head < shoulder < elbow < hand & hip < knee
            self.assertLess(rep["pivots"]["head"][1], rep["pivots"]["arm_R"][1])
            self.assertLess(rep["pivots"]["arm_R"][1], rep["pivots"]["elbow_R"][1])
            self.assertLess(rep["pivots"]["elbow_R"][1], rep["pivots"]["hand_R"][1])
            self.assertLess(rep["pivots"]["hips"][1], rep["pivots"]["knee_R"][1])

            # Baked-face SVG MUST fail check-puppet-svg unless --allow-baked-face is explicitly set
            with self.assertRaises(SystemExit):
                cli.cmd_check_puppet_svg(argparse.Namespace(
                    svg=str(out_svg), allow_baked_face=False, output=str(Path(td) / "check_fail.json"),
                ))
            cli.cmd_check_puppet_svg(argparse.Namespace(
                svg=str(out_svg), allow_baked_face=True, output=str(Path(td) / "check_baked_ok.json"),
            ))


if __name__ == "__main__":
    unittest.main()
