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


if __name__ == "__main__":
    unittest.main()
