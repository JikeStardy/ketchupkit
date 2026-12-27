"""Coordinator reviews across the manual control and public replay endpoints."""
import json
import unittest

if __package__:
    from . import test_flow as flow
else:
    import test_flow as flow


class DecisionFlow(unittest.TestCase):
    setUp = flow.ManualFlow.setUp
    cli = flow.ManualFlow.cli
    start = flow.ManualFlow.start
    finish_run = flow.ManualFlow.finish_run

    def snapshot(self):
        with self.http.open(self.url + "state", timeout=2) as response:
            raw = response.read().decode()
        self.assertNotIn(flow.WORKER, raw)
        self.assertNotIn("private_beta", raw)
        return json.loads(raw)

    def test_review_history(self):
        initial = dict(purpose="explore", direction="比较两种解法")
        followup = dict(purpose="verify", direction="复核边界条件")
        self.start([dict(id="T01", agent=flow.WORKER, **initial)])
        review = dict(summary="空列表复现异常", contribution="counterexample",
                      decision="adopted", reason="可稳定复现")
        self.cli("emit", self.run_id, payload=[
            dict(type="start", task="T01", agent=flow.WORKER),
            dict(type="return", task="T01"),
            dict(type="accept", task="T01", **review),
            dict(type="plan", task="T02", deps=["T01"], agent="private_beta", **followup),
            dict(type="start", task="T02", agent="private_beta"),
            dict(type="return", task="T02"),
            dict(type="accept", task="T02", summary="旧格式验收通过"),
        ])
        events = self.snapshot()["events"]
        for event, expected in [(events[0], initial), (events[3], review), (events[4], followup)]:
            self.assertEqual({key: event[key] for key in expected}, expected)
        self.assertEqual([e["agent"] for e in events if e["type"] == "start"], ["A01", "A02"])
        self.assertEqual(events[-1]["summary"], "旧格式验收通过")
        self.assertTrue(review.keys().isdisjoint(events[-1].keys() - {"summary"}))
        self.cli("seal", self.run_id)
        frozen = self.snapshot()
        self.assertEqual(frozen["phase"], "replay")
        self.assertEqual(frozen["events"], events)
        self.cli("emit", self.run_id, payload=dict(type="plan", task="T03"), reject=True)
        self.assertEqual(self.snapshot(), frozen)

    def test_rejected_batch_preserves_active_assignment(self):
        self.start(flow.PLAN[:1])
        self.cli("emit", self.run_id, payload=dict(type="start", agent=flow.WORKER))
        before = self.snapshot()
        started = before.pop("now")
        status = self.cli("status", self.run_id)
        review = dict(type="accept", task="T01", summary="结果一致",
                      contribution="evidence", decision="reserved", reason="独立复核通过")
        returned = dict(type="return", task="T01")
        for bad in [dict(review, decision="unknown"), dict(review, reason="token=private_value"),
                    dict(type="plan", task="T02", direction="/private/example")]:
            with self.subTest(field=bad.get("decision", "direction")):
                error = self.cli("emit", self.run_id, payload=[returned, bad], reject=True)
                self.assertIn("error", error)
                self.assertNotIn("private_value", str(error))
                self.assertEqual(self.cli("status", self.run_id), status)
                current = self.snapshot()
                self.assertGreaterEqual(current.pop("now"), started)
                self.assertEqual(current, before)
        self.cli("emit", self.run_id, payload=[returned, review])
        self.assertEqual(self.snapshot()["events"][-1]["decision"], "reserved")


if __name__ == "__main__":
    unittest.main()
