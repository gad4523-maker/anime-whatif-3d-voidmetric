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


if __name__ == "__main__":
    unittest.main()
