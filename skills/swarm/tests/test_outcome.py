"""Public summary on a disposable manual board."""
import io
import os
import sys
from unittest.mock import patch

if __package__:
    from . import test_replay
else:
    import test_replay


sys.path.insert(0, str(test_replay.fixture.CLI.parent))
import dashboard
sys.path.pop(0)


class Outcome(test_replay.fixture.CodexTest):
    test_same_turn_reuse_and_completion = None
    test_parent_abort = None
    begin = test_replay.Replay.begin
    state = test_replay.Replay.state
    manual_task = test_replay.Replay.manual_task
    rejected = test_replay.Replay.rejected

    def test_summary_only_in_snapshot(self):
        self.begin()
        args = ("seal", self.run_id, "--review", "-")
        review = dict(conclusion="结" * 160, revisit="查" * 120)
        self.rejected(*args, data=review)
        self.manual_task()
        events = self.state()["events"]
        result = self.cli(*args, data=review)
        self.assertEqual(result, self.cli("status", self.run_id))
        self.assertEqual(result, self.cli(*args, data=dict(revisit="其他")))
        snapshot = self.state()
        self.assertEqual(snapshot["events"], events)
        for key, value in review.items():
            self.assertNotIn(key, result)
            self.assertEqual(snapshot[key], value)

    def test_invalid_review_keeps_board_live(self):
        self.begin()
        self.manual_task()
        args = ("seal", self.run_id, "--reason", "failed", "--review", "-")
        for data in [None, [], {}, {"extra": "x"}, {"conclusion": "x" * 161},
                     {"revisit": "x" * 121}, {"conclusion": "ok", "revisit": " "},
                     {"conclusion": 2}, {"revisit": "a\nb"}, {"conclusion": "/tmp/example"}]:
            self.rejected(*args, data=data)
        self.assertEqual(self.state()["phase"], "live")
        self.cli(*args, data={"revisit": " 复核 "})
        snapshot = self.state()
        self.assertEqual(snapshot["reason"], "failed")
        self.assertEqual(snapshot["revisit"], "复核")
        self.assertNotIn("conclusion", snapshot)

    def test_no_replay(self):
        self.begin("--keep", "0")
        self.manual_task()
        result = self.cli("seal", self.run_id, "--review", "-", data={"conclusion": "通过"})
        self.assertTrue(result["closed"])
        self.assertNotIn("conclusion", result)

    def test_legacy_board_does_not_receive_summary_or_seal(self):
        run = "a" * 24
        stdin = io.TextIOWrapper(io.BytesIO(b'{"conclusion":"example"}'))
        with patch.object(sys, "argv", ["dashboard.py", "seal", run, "--review", "-"]), \
                patch.object(sys, "stdin", stdin), \
                patch.object(dashboard, "private_cwd", return_value=os.open(os.devnull, os.O_RDONLY)), \
                patch.object(dashboard, "control", return_value={"error": "unknown command"}) as control:
            result = dashboard.main()
        control.assert_called_once_with(run, {"cmd": "capabilities"})
        self.assertIn("does not support --review", result["error"])
        self.assertNotIn("example", result["error"])
