"""Invocation and event boundaries for the synthetic live adapter."""
import json
import time
import unittest
from datetime import datetime, timezone

if __package__:
    from . import test_codex as fixture
else:
    import test_codex as fixture


class BoundaryTest(fixture.CodexTest):
    # Discovery runs the base suite separately.
    test_same_turn_reuse_and_completion = None
    test_parent_abort = None

    def test_existing_child_and_stale_turn(self):
        child, old = fixture.uid(), fixture.uid()
        self.thread(child, "/root/sample_worker", old, self.parent)
        self.start()
        self.event(child, "task_complete", old)
        self.thread(fixture.uid(), "/root/sample_worker", fixture.uid(),
                    self.parent, fixture.uid())
        time.sleep(1)
        self.assertEqual([row["type"] for row in self.events()], ["plan", "plan"])
        self.event(child, "task_started", fixture.uid())
        self.assertEqual(self.expect("start")[-1]["task"], "T01")

    def test_duplicate_invocation(self):
        self.start()
        original = self.run_id, self.url
        self.start()
        self.assertEqual((self.run_id, self.url), original)

    def test_split_record_and_call_retry(self):
        self.start()
        child = fixture.uid()
        self.thread(child, "/root/sample_worker", fixture.uid(), self.parent)
        self.expect("start")
        payload = dict(type="function_call", call_id=fixture.uid(),
                       name="exec_command", arguments="中文 PRIVATE_ARGUMENT")
        row = dict(timestamp=datetime.now(timezone.utc).isoformat(),
                   type="response_item", payload=payload)
        raw = json.dumps(row, ensure_ascii=False).encode()
        cut = raw.index("中".encode()) + 1
        path = self.sessions / f"rollout-{child}.jsonl"
        for chunk in (raw[:cut], raw[cut:]):
            with path.open("ab") as stream:
                stream.write(chunk)
            time.sleep(1)
            self.assertFalse(any(e["type"] == "activity" for e in self.events()))
        with path.open("ab") as stream:
            stream.write(b"\n")
        self.expect("activity")
        self.record(child, "response_item", **payload)
        self.record(child, "response_item", **dict(payload, call_id=fixture.uid()))
        time.sleep(1)
        rows = self.expect("activity", 2)
        self.assertEqual(sum(e["type"] == "activity" for e in rows), 2)

    def test_superseded_root(self):
        self.start()
        next_turn = fixture.uid()
        self.event(self.parent, "task_started", next_turn, next_turn)
        self.wait_for(lambda rows: rows is None)

    def test_wrong_agent_cannot_claim_named_task(self):
        self.start()
        self.thread(fixture.uid(), "/root/sample_worker_extra", fixture.uid(), self.parent)
        time.sleep(1)
        self.assertFalse(any(e["type"] == "start" for e in self.events()))
        self.thread(fixture.uid(), "/root/sample_worker", fixture.uid(), self.parent)
        rows = self.expect("start")
        self.assertEqual([e["task"] for e in rows if e["type"] == "start"], ["T01"])

    def test_replayed_terminal_after_reassignment(self):
        self.start()
        child, first, second = fixture.uid(), fixture.uid(), fixture.uid()
        self.thread(child, "/root/sample_worker", first, self.parent)
        self.expect("start")
        self.event(child, "task_complete", first)
        self.expect("return")
        time.sleep(1)
        self.assertFalse(any(e["type"] == "accept" for e in self.events()))
        self.cli("emit", self.run_id, data=dict(type="accept", task="T01"))
        self.event(child, "task_started", second)
        self.expect("start", 2)
        self.event(child, "task_complete", first)
        self.event(child, "turn_aborted", first)
        self.record(child, "response_item", type="function_call", call_id=fixture.uid(),
                    name="exec_command", arguments="PRIVATE_ARGUMENT")
        rows = self.expect("activity")
        self.assertEqual([(e["type"], e.get("task")) for e in rows if e["type"] != "plan"],
                         [("start", "T01"), ("return", "T01"), ("accept", "T01"),
                          ("start", "T02"), ("activity", "T02")])


if __name__ == "__main__":
    unittest.main()
