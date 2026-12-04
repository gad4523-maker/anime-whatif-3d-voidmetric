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

            def fake_run(cmd, capture_output=True, encoding="utf-8", errors="replace"):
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

            with patch.object(cli, "_engine_receipt"), patch.object(cli.release, "build_manifest", return_value=manifest), \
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
                    "guardClearanceM": 0.055, "minGuardClearance": 0.035, "penetrationCount": 0,
                    "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.2, 1.1, 0.3], "worldAxisY": [0, 1, 0], "pass": True, "reasons": [],
                }]}]
                with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": pass_samples}):
                    cli.cmd_check_grips(argparse.Namespace(
                        story_ts=str(story), remotion_root=str(rem), output=str(root / "g_ok.json"),
                        require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                    ))
                self.assertEqual(cli.release.read_json(root / "g_ok.json")["overall_status"], "PASS")
                return

            nm_dst = rem / "node_modules"
            self._link_node_modules(nm_dst, nm_src)
            try:
                (vid / "rig3d_core.ts").write_text((cli.TEMPLATES_DIR / "rigs3d" / "rig3d_core.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "props3d_core.ts").write_text((cli.TEMPLATES_DIR / "rigs3d" / "props3d_core.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "scene_framing.ts").write_text((cli.TEMPLATES_DIR / "composition" / "scene_framing.ts").read_text(encoding="utf-8"), encoding="utf-8")
                (vid / "caption_layout.ts").write_text("export const CAPTION_LAYOUT = {};\n", encoding="utf-8")
                (vid / "subtitles_data.ts").write_text("export const SUBTITLE_CHUNKS = [];\n", encoding="utf-8")
                (vid / "story.ts").write_text(
                    "export const FPS = 30;\nexport const TOTAL = 3;\n"
                    "export const SHOTS = [{ id: 1, name: 's1', a: 0, b: 3 }];\n"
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
                if nm_dst.is_symlink():
                    nm_dst.unlink()
                elif nm_dst.exists():
                    nm_dst.rmdir()

    def test_check_grips_catches_ownership_transfer_discontinuity(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            story = root / "story.ts"
            story.touch()
            good_samples = [
                {"f": 0, "sid": 1, "pos": [0, 1, 3], "look": [0, 1, 0], "fov": 40, "roll": 0, "grips": [{
                    "id": "orb", "owner": "hand", "posErrorM": 0.0, "axisAngleDeg": 0.0, "rollAngleDeg": 0.0,
                    "guardClearanceM": None, "minGuardClearance": 0.035, "penetrationCount": 0,
                    "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.5, 1.2, 0.1], "worldAxisY": [0.0, 1.0, 0.0], "pass": True, "reasons": [],
                }]},
                {"f": 1, "sid": 1, "pos": [0, 1, 3], "look": [0, 1, 0], "fov": 40, "roll": 0, "grips": [{
                    "id": "orb", "owner": "world", "posErrorM": 0.002, "axisAngleDeg": 1.0, "rollAngleDeg": 1.0,
                    "guardClearanceM": None, "minGuardClearance": 0.035, "penetrationCount": 0,
                    "posToleranceM": 0.01, "angleToleranceDeg": 15.0, "maxTransferJumpM": 0.02,
                    "worldPos": [0.503, 1.2, 0.1], "worldAxisY": [0.0, 1.0, 0.0], "pass": True, "reasons": [],
                }]},
            ]
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": good_samples}):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "t_ok.json"),
                    require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            ok_rep = cli.release.read_json(root / "t_ok.json")
            self.assertEqual(ok_rep["overall_status"], "PASS")
            self.assertEqual(ok_rep["transfer_checks"], 1)

            bad_samples = json.loads(json.dumps(good_samples))
            bad_samples[1]["grips"][0]["worldPos"] = [0.65, 1.2, 0.1]  # 15 cm teleport at hand->world handoff
            with patch.object(cli, "_eval_story_cam_samples", return_value={"samples": bad_samples}), \
                 self.assertRaises(SystemExit):
                cli.cmd_check_grips(argparse.Namespace(
                    story_ts=str(story), remotion_root=str(root), output=str(root / "t_bad.json"),
                    require_grips=True, max_pos_error=None, max_angle_deg=None, max_transfer_jump=None, warn_only=False,
                ))
            bad_rep = cli.release.read_json(root / "t_bad.json")
            self.assertEqual(bad_rep["overall_status"], "FAIL")
            self.assertTrue(any("transfer_discontinuity" in r for r in bad_rep["failures"][0]["reasons"]))


if __name__ == "__main__":
    unittest.main()
