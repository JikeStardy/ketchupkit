"""Exercise the dashboard as a coordinator using only synthetic manual events."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.request import build_opener, ProxyHandler


CLI = Path(__file__).resolve().parents[1] / "scripts" / "dashboard.py"
WORKER = "private_worker_alpha"
PLAN = [
    {"id": "T01", "name": "编写", "agent": WORKER},
    {"id": "T02", "name": "复核", "deps": ["T01"]},
]


class ManualFlow(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        home = root / "codex"
        home.mkdir(mode=0o700)
        self.env = dict(os.environ, TMPDIR=str(root), CODEX_HOME=str(home),
                        HOME=str(root))
        self.env.pop("CODEX_THREAD_ID", None)
        self.http = build_opener(ProxyHandler({}))

    def cli(self, *args, payload=None, reject=False):
        result = subprocess.run(
            [sys.executable, "-B", str(CLI), *args],
            env=self.env, input=json.dumps(payload), capture_output=True,
            text=True, timeout=10,
        )
        self.assertEqual(result.stderr, "")
        self.assertEqual(result.returncode != 0, reject, result.stdout)
        response = json.loads(result.stdout)
        self.assertIsInstance(response, dict)
        return response

    def start(self, plan=PLAN, reject=False):
        result = self.cli("start", "--mode", "swarm", "--manual", "--title",
                          "交付核查", "--plan", "-", payload=plan, reject=reject)
        if "run" in result:
            self.run_id = result["run"]
            self.addCleanup(self.finish_run)
        if reject:
            return
        self.assertRegex(self.run_id, r"^[a-f0-9]{12,}$")
        self.assertRegex(result["url"], r"^http://127\.0\.0\.1:\d+/[^/]+/$")
        self.url = result["url"]
        self.assertEqual(result["source"], "manual")
        self.cli("status", self.run_id)

    def finish_run(self):
        self.cli("finish", self.run_id)
        if not hasattr(self, "url"):
            return
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            try:
                with self.http.open(self.url + "state", timeout=1):
                    pass
            except OSError:
                break
            time.sleep(0.05)
        else:
            self.fail("Dashboard still reachable after finish")
        self.cli("finish", self.run_id)

    def state(self):
        with self.http.open(self.url + "state", timeout=2) as response:
            raw = response.read().decode()
        self.assertNotIn(WORKER, raw)
        snapshot = json.loads(raw)
        self.assertEqual(snapshot["mode"], "swarm")
        self.assertEqual(snapshot["source"], "manual")
        self.assertEqual(snapshot["title"], "交付核查")
        events = snapshot["events"]
        sequences = [event["seq"] for event in events]
        self.assertEqual(sequences, sorted(set(sequences)))
        self.assertEqual(snapshot["seq"], sequences[-1])
        for event in events:
            self.assertTrue(0 <= event["ms"] <= snapshot["now"])
            if event.get("agent"):
                self.assertRegex(event["agent"], r"^A\d{2,}$")
        return events

    def test_reuse_after_acceptance(self):
        self.start()
        plans = {event["task"]: event for event in self.state()
                 if event["type"] == "plan"}
        for task in PLAN:
            self.assertEqual(plans[task["id"]]["name"], task["name"])
            self.assertEqual(plans[task["id"]]["deps"], task.get("deps", []))
        self.cli("emit", self.run_id, payload={
            "type": "start", "task": "T01", "agent": WORKER,
            "model": "gpt-test", "effort": "medium",
        })
        self.cli("emit", self.run_id, payload=[
            {"type": "activity", "agent": WORKER, "kind": "check"},
            {"type": "return", "agent": WORKER},
        ])
        pending = self.state()
        self.assertEqual(pending[-1]["type"], "return")
        self.assertFalse(any(event["type"] == "accept" for event in pending))
        self.cli("emit", self.run_id, payload=[
            {"type": "accept", "task": "T01"},
            {"type": "start", "task": "T02", "agent": WORKER},
            {"type": "fail", "agent": WORKER},
        ])
        events = self.state()
        starts = [event for event in events if event["type"] == "start"]
        self.assertEqual([event["task"] for event in starts], ["T01", "T02"])
        self.assertEqual(starts[0]["agent"], starts[1]["agent"])
        self.assertEqual(starts[0]["model"], "gpt-test")
        self.assertEqual(starts[0]["effort"], "medium")
        self.assertEqual([e["kind"] for e in events if e["type"] == "activity"],
                         ["check"])
        self.assertEqual([e["task"] for e in events if e["type"] == "accept"],
                         ["T01"])
        self.assertEqual(events[-1]["type"], "fail")
        self.assertEqual(events[-1]["task"], "T02")

    def test_invalid_batch_is_atomic(self):
        self.start()
        before = self.state()
        self.cli("emit", self.run_id, payload=[
            {"type": "start", "task": "T01", "agent": WORKER},
            {"type": "invalid", "agent": WORKER},
        ], reject=True)
        self.assertEqual(self.state(), before)
        self.cli("emit", self.run_id, payload={
            "type": "start", "task": "T01", "agent": WORKER,
        })
        self.assertEqual(self.state()[-1]["type"], "start")

    def test_unknown_dependency_and_cycle(self):
        for dependency in ("T99", "T02"):
            with self.subTest(dependency=dependency):
                self.start([dict(PLAN[0], deps=[dependency]), PLAN[1]], reject=True)


if __name__ == "__main__":
    unittest.main()
