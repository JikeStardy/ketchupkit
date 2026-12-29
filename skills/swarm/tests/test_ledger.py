import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ledger import Invalid, Ledger


def event(action, task, agent=None):
    row = dict(type=action, task=task)
    if agent:
        row["agent"] = agent
    return row


class CheckLedger(unittest.TestCase):
    def setUp(self):
        self.log = Ledger([dict(id="T01"), dict(id="T02", deps=["T01"])])
        self.emit = self.log.batch

    def reject(self, rows):
        before = copy.deepcopy(vars(self.log))
        with self.assertRaises(Invalid):
            self.emit(rows)
        self.assertEqual(vars(self.log), before)

    def test_dag(self):
        self.reject(event("start", "T02", "bob"))
        self.emit([event("start", "T01", "sam"), event("return", "T01")])
        self.reject(event("start", "T02", "bob"))
        self.log.apply(event("start", "T02", "bob"), native=True)
        self.emit(event("return", "T02"))
        self.reject(event("accept", "T02"))
        self.emit([event("accept", "T01"), event("accept", "T02")])

    def test_auto_assignment_prefers_ready_tasks(self):
        for owner in ("", "bob"):
            with self.subTest(owner=owner):
                fields = dict(agent=owner) if owner else {}
                book = Ledger([dict(id="T01", deps=["T02"], **fields), dict(id="T02", **fields)])
                self.assertEqual(book.apply(dict(type="start", agent="bob"), native=True), "T02")

    def test_blocked_auto_assignment(self):
        self.emit(event("start", "T01", "sam"))
        self.reject(dict(type="start", agent="bob"))
        self.assertEqual(self.log.apply(dict(type="start", agent="bob"), native=True), "T03")
        self.assertEqual(self.log.tasks["T02"]["state"], "plan")

    def test_native_owner_can_start_early(self):
        book = Ledger([dict(id="T01"), dict(id="T02", agent="bob", deps=["T01"])])
        self.assertEqual(book.apply(dict(type="start", agent="bob"), native=True), "T02")

    def test_reuse(self):
        self.emit([event("start", "T01", "sam"), event("return", "T01"),
                   dict(type="plan", task="T03", name="补充"),
                   event("start", "T03", "sam")])
        self.emit(event("accept", "T01"))
        self.assertEqual(self.log.active, {"sam": "T03"})
        self.emit({"type": "fail", "agent": "sam"})
        self.emit([event("ready", "T03"), event("start", "T03", "sam"),
                   event("return", "T03"), event("accept", "T03")])
        self.assertEqual(self.log.active, {})
        self.assertEqual({r["agent"] for r in self.log.events if "agent" in r}, {"A01"})

    def test_repeat(self):
        for action in ("start", "return", "accept"):
            row = event(action, "T01", "sam")
            self.emit(row)
            previous = list(self.log.events)
            self.emit(row)
            self.assertEqual(previous, self.log.events)

    def test_atomic(self):
        for bad in (None, [], {}, dict(type="plan", task="T03", deps=["T99"]),
                    event("activity", "T01", "other"), event("start", "T02", "sam")):
            self.reject([event("start", "T01", "sam"), bad])
        self.reject([dict(type="plan", task="T03", deps=["T04"]),
                     dict(type="plan", task="T04", deps=["T03"])])

    def test_ready_dependency(self):
        self.emit([event("block", "T02")])
        self.reject(event("ready", "T02"))

    def test_pending_cannot_restart(self):
        self.emit([event("start", "T01", "sam"), event("return", "T01")])
        self.reject(event("start", "T01", "bob"))

    def test_summary_is_explicit_validated_and_atomic(self):
        self.reject(dict(type="start", task="T01", agent="sam", summary="提前展示"))
        self.emit([event("start", "T01", "sam"), event("return", "T01")])
        for value in ("", " ", "多行\n文本", 2, None, "字"*161, "/Users/private/key", "https://secret.test"):
            self.reject(dict(type="accept", task="T01", summary=value))
        ok = dict(type="accept", task="T01", summary="  3 < 5，检查通过  ")
        self.emit(ok)
        self.assertEqual(self.log.events[-1]["summary"], "3 < 5，检查通过")
        seq = len(self.log.events)
        self.emit(ok)
        self.assertEqual(len(self.log.events), seq)
        self.reject(dict(ok, summary="不能覆盖已发布的结果"))

    def test_late_summary_for_native_failure(self):
        self.emit([event("start", "T01", "sam"), event("fail", "T01")])
        self.emit(dict(type="fail", task="T01", summary="任务超时"))
        self.assertEqual(self.log.events[-1]["summary"], "任务超时")
        self.assertNotIn("summary", self.log.events[-2])
        self.emit([event("ready","T01"), event("start","T01","sam"),
                   event("return","T01"), dict(type="accept",task="T01",summary="重试通过")])
        self.assertEqual(self.log.events[-1]["summary"], "重试通过")


if __name__ == "__main__":
    unittest.main()
