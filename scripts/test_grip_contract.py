"""Regression coverage for fail-closed render-scene grip evidence."""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

try:
    import whatif_cli as cli
except ModuleNotFoundError:
    from scripts import whatif_cli as cli

_MISSING = object()


def grip(**override):
    return {
        "id": "hero", "owner": "hand", "posErrorM": 0.003, "axisAngleDeg": 4,
        "rollAngleDeg": 3, "guardClearanceM": 0.07, "minGuardClearance": 0.035,
        "penetrationCount": 0, "posToleranceM": 0.01, "angleToleranceDeg": 15,
        "maxTransferJumpM": 0.02, "worldPos": [0, 0, 0], "worldAxisY": [0, 1, 0],
        "worldAxisZ": [0, 0, 1], "pass": True, "reasons": [], **override,
    }


def layer(f, sid=1, *bindings):
    return {"f": f, "sid": sid, "grips": list(bindings)}


def expect(owner="hand", *, guard=False):
    return {"id": "hero", "owner": owner, "require_guard": guard}


def interval(a, b, *contacts):
    return {"start": a, "end": b, "grips": list(contacts)}


def shot(sid, *intervals):
    return {"shot_id": sid, "intervals": list(intervals)}


def ledger(*shots):
    return {"version": 1, "shots": list(shots)}


class GripEvidenceTests(unittest.TestCase):
    def review(self, frames, contract=_MISSING, *, total=2, release=True, warn_only=False,
               require_grips=False):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            output = root / "out.json"
            path = root / "grips.json"
            if contract is not _MISSING:
                path.write_text(json.dumps(contract), encoding="utf-8")
            args = argparse.Namespace(story_ts=root / "story.ts", remotion_root=root, output=output,
                                      ledger=path if contract is not _MISSING else None,
                                      require_ledger=release, warn_only=warn_only,
                                      require_grips=require_grips,
                                      max_pos_error=None, max_angle_deg=None, max_transfer_jump=None)
            with patch.object(cli, "_eval_story_cam_samples",
                              return_value={"total": total, "samples": frames}) as sampler:
                exit_code = 0
                try:
                    cli.cmd_check_grips(args)
                except SystemExit as exc:
                    exit_code = exc.code
                if release and contract is _MISSING:
                    sampler.assert_not_called()
            return exit_code, json.loads(output.read_text())

    def assert_gate(self, frames, contract, status, issue=None, **args):
        code, report = self.review(frames, contract, **args)
        self.assertEqual(report["overall_status"], status, report)
        self.assertEqual(code, 0 if status == "PASS" else 1, report)
        if issue is not None:
            detail = "\n".join(r for x in report["failures"] for r in x["reasons"]) \
                     + "\n".join(report.get("missing_evidence", []))
            self.assertIn(issue, detail)
        return report

    def test_release_requires_ledger_and_never_promotes_missing_sources(self):
        self.assert_gate([layer(0), layer(1)], _MISSING, "INCOMPLETE", "ledger is required")
        self.assert_gate([layer(0), layer(1)], None, "INCOMPLETE", "version=1")
        self.assert_gate([layer(0), layer(1)], _MISSING, "PASS", release=False)
        self.assert_gate([layer(0), layer(1)], _MISSING, "INCOMPLETE",
                         release=False, require_grips=True)

    def test_explicit_none_and_full_coverage(self):
        complete = self.assert_gate([layer(0), layer(1)], ledger(shot(1, interval(0, 2))), "PASS")
        self.assertTrue(complete["ledger_checked"])
        self.assertEqual(complete["expected_layer_frames"], 2)
        self.assertEqual(len(complete["ledger_sha256"]), 64)
        self.assert_gate([layer(0, 1, grip()), layer(1)],
                         ledger(shot(1, interval(0, 2, expect()))), "FAIL", "missing_grip_sample")
        self.assert_gate([layer(0, 1, grip()), layer(1)],
                         ledger(shot(1, interval(0, 2))), "FAIL", "unexpected_grip")
        self.assert_gate([layer(0)], ledger(shot(1, interval(0, 2))), "FAIL", "missing_scene_frame")
        self.assert_gate([layer(0), layer(1)], ledger(shot(1, interval(0, 1))), "FAIL",
                         "missing_ledger_interval")
        self.assert_gate([layer(0), layer(1)], ledger(shot(1, interval(0, 2), interval(1, 2))),
                         "INCOMPLETE", "overlapping grip intervals")

    def test_blank_duplicate_nan_owner_and_clearance_fail(self):
        cases = [
            ([{}], "malformed_grip_sample"),
            ([grip(), grip()], "duplicate_grip_sample"),
            ([grip(posErrorM=float("nan"))], "posErrorM is not finite"),
            ([grip(worldPos=[0, float("inf"), 0])], "worldPos is not finite"),
            ([{k: v for k, v in grip().items() if k != "worldAxisZ"}], "worldAxisZ needs"),
            ([grip(owner="released")], "owner_mismatch"),
            ([grip(owner="bad")], "owner must be"),
            ([grip(guardClearanceM=None)], "missing_guard_clearance"),
            ([grip(axisAngleDeg=175, angleToleranceDeg=180)], "axisAngleDeg"),
            ([grip(posErrorM=0.2, posToleranceM=1)], "posErrorM"),
            ([grip(rollAngleDeg=176)], "rollAngleDeg"),
            ([grip(guardClearanceM=0.001, minGuardClearance=0.0)], "guardClearanceM"),
            ([grip(penetrationCount=1)], "penetrationCount"),
        ]
        for bindings, issue in cases:
            with self.subTest(issue=issue):
                self.assert_gate([layer(0, 1, *bindings)], ledger(shot(1, interval(0, 1, expect(guard=True)))),
                                 "FAIL", issue, total=1, warn_only=True)

    def test_crossfade_requires_both_layers_and_separates_transfer_history(self):
        contract = ledger(shot(1, interval(0, 2, expect())), shot(2, interval(1, 3, expect("world"))))
        a = grip()
        b = grip(owner="world", worldPos=[0.5, 0, 0])
        frames = [layer(0, 1, a), layer(1, 2, b), layer(1, 1, a), layer(2, 2, b)]
        result = self.assert_gate(frames, contract, "PASS", total=3)
        self.assertEqual(result["transfer_checks"], 0)
        self.assert_gate([frames[0], frames[1], frames[3]], contract, "FAIL", "missing_scene_layer_sample", total=3)
        self.assert_gate([*frames, frames[2]], contract, "FAIL", "duplicate_scene_layer_sample", total=3)

    def test_owner_transfer_checks_translation_axis_roll_and_explicit_release(self):
        contract = ledger(shot(1, interval(0, 1, expect()), interval(1, 2, expect("world")),
                               interval(2, 3, expect("released"))))
        rest = [layer(1, 1, grip(owner="world")), layer(2, 1, grip(owner="released"))]
        result = self.assert_gate([layer(0, 1, grip()), *rest], contract, "PASS", total=3)
        self.assertEqual(result["transfer_checks"], 2)
        for modification, issue in [
            ({"worldPos": [0.5, 0, 0]}, "jump="),
            ({"worldAxisY": [0, -1, 0]}, "axisAngle="),
            ({"worldAxisZ": [0, 0, -1]}, "rollAxisAngle="),
        ]:
            with self.subTest(issue=issue):
                self.assert_gate([layer(0, 1, grip()), layer(1, 1, grip(owner="world", **modification)),
                                  rest[1]], contract, "FAIL", issue, total=3)

    def test_real_cli_missing_ledger_emits_report_before_scene_sampling(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            proc = subprocess.run([
                sys.executable, str(Path(cli.__file__).resolve()), "check-grips", "--story-ts",
                str(root / "missing.ts"), "--remotion-root", str(root), "--output", str(root / "audit.json"),
                "--require-ledger", "--ledger", str(root / "missing-grips.json"),
            ], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 1, (proc.stdout, proc.stderr))
            report = json.loads((root / "audit.json").read_text())
            self.assertEqual(report["overall_status"], "INCOMPLETE")
            self.assertIn("missing-grips.json", report["missing_evidence"][0])


if __name__ == "__main__":
    unittest.main()
