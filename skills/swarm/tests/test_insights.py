import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ledger import Invalid, Ledger


START = dict(type="start", task="T01", agent="worker")
RETURN = dict(type="return", task="T01")
ACCEPT = dict(type="accept", task="T01", summary="找到边界情况",
              contribution="counterexample", decision="reserved", reason="等待复核")


class Insights(unittest.TestCase):
    def setUp(self):
        self.log = Ledger([dict(id="T01")])

    def reject(self, rows, native=False):
        before = copy.deepcopy(vars(self.log))
        with self.assertRaises(Invalid) as caught:
            if native:
                self.log.apply(rows, native=True)
            else:
                self.log.batch(rows)
        self.assertNotIn("PRIVATE", str(caught.exception))
        self.assertEqual(before, vars(self.log))

    def test_plan(self):
        for fields in ({}, dict(direction="方向" * 32),
                       *(dict(purpose=p) for p in ("execute", "batch", "explore", "verify")),
                       dict(purpose="explore", direction="案例")):
            initial = Ledger([dict(id="T01", **fields)])
            emitted = Ledger([])
            emitted.batch(dict(type="plan", task="T01", **fields))
            for ledger in (initial, emitted):
                self.assertEqual(ledger.events[0], dict(type="plan", seq=1, ms=ledger.events[0]["ms"],
                                                       task="T01", name="T01", deps=[], **fields))
        for bad in (None, [], "Explore", "PRIVATE"):
            self.reject(dict(type="plan", task="T02", purpose=bad))

    def test_review_and_replay(self):
        for contribution in ("evidence", "alternative", "counterexample", "verification",
                             "delivery", "duplicate", "gap"):
            for decision in ("adopted", "rejected", "reserved", "merged"):
                log = Ledger([dict(id="T01")])
                row = dict(ACCEPT, contribution=contribution, decision=decision, reason="好"*120)
                log.batch([START, RETURN, row])
                frame = log.events[-1]
                self.assertEqual({k: frame[k] for k in row}, row)
                log.batch(row)
                self.assertEqual(len(log.events), 4)
                self.assertIs(log.events[-1], frame)

    def test_conflicts(self):
        self.log.batch([START, RETURN, ACCEPT])
        for change in (dict(reason="改"), dict(summary="改"), dict(contribution="gap"),
                       dict(decision="merged")):
            self.reject(dict(ACCEPT, **change))
        self.reject(dict(type="accept", task="T01", summary=ACCEPT["summary"]))
        self.reject(dict(type="accept", task="T01"))

    def test_legacy(self):
        for fields in ({}, dict(summary="通过")):
            self.setUp()
            row = dict(type="accept", task="T01", **fields)
            self.log.batch([START, RETURN, row, row])
            self.assertEqual(len(self.log.events), 4)
            self.reject(ACCEPT)

    def test_atomic_and_authority(self):
        self.reject(dict(type="plan", task="T02", id="T03", purpose="verify"))
        self.reject(dict(type="plan", task="T02", direction="PRIVATE"), native=True)
        self.reject([START, ACCEPT])
        self.log.batch([START, RETURN])
        self.reject(ACCEPT, native=True)
        self.reject(dict(ACCEPT, type="fail"))
        self.reject([ACCEPT, dict(type="ready", task="T01")])
        for key in ("summary", "contribution", "decision", "reason"):
            self.reject({k: v for k, v in ACCEPT.items() if k != key})
        for bad in ("PRIVATE", [], None, 1):
            for key in ("contribution", "decision"):
                self.reject(dict(ACCEPT, **{key: bad}))

    def test_public_text(self):
        for bad in ("", " ", 1, None, "PRIVATE\nline", "PRIVATE\ud800", "https://PRIVATE.test",
                    "token PRIVATE", "http:PRIVATE", "PRIVATE@example.test", "PRIVATE.md",
                    "PRIVATE/file", r"C:\PRIVATE", "Bearer PRIVATE", "secret=PRIVATE",
                    "token: PRIVATE", "www.PRIVATE.test", "PRIVATE" * 18):
            self.reject(dict(type="plan", task="T02", direction=bad))
            self.reject([START, RETURN, dict(ACCEPT, reason=bad)])
        self.reject(dict(type="plan", task="T02", direction="好"*65))
        self.reject([START, RETURN, dict(ACCEPT, reason="好"*121)])

    def test_fraction_and_late_legacy_summary(self):
        self.log.batch([START, RETURN, dict(ACCEPT, summary="通过 11/12 项", reason="11/12")])
        self.assertEqual(self.log.events[-1]["reason"], "11/12")
        self.setUp()
        old = dict(type="accept", task="T01")
        row = dict(old, summary="版本 v1/v2 均通过")
        self.log.batch([START, RETURN, old, row, old, row])
        self.assertEqual([e["type"] for e in self.log.events][-2:], ["accept", "summary"])
        self.assertNotIn("summary", self.log.events[-2])
        self.assertEqual(self.log.events[-1]["summary"], row["summary"])
        self.reject(dict(row, summary="替换为新结论"))
