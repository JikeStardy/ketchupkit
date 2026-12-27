"""Live adapter tests using only temporary synthetic Codex sessions."""
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

CLI = Path(__file__).resolve().parents[1] / "scripts/dashboard.py"


def uid():
    return str(uuid.uuid4())


class CodexTest(unittest.TestCase):
    def setUp(self):
        sandbox = tempfile.TemporaryDirectory()
        self.addCleanup(sandbox.cleanup)
        base = Path(sandbox.name)
        home = base / "codex"
        self.sessions = home / "sessions/2026/12/27"
        self.sessions.mkdir(parents=True)
        tmp = base / "tmp"
        tmp.mkdir(mode=0o700)
        self.parent, self.root_turn = uid(), uid()
        self.env = dict(HOME=str(base), TMPDIR=str(tmp), PATH=os.defpath,
                        CODEX_HOME=str(home), CODEX_THREAD_ID=self.parent)
        self.db = sqlite3.connect(home / "state_5.sqlite")
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE threads(id TEXT PRIMARY KEY, rollout_path TEXT,
                agent_path TEXT, model TEXT, reasoning_effort TEXT, created_at_ms INTEGER);
            CREATE TABLE thread_spawn_edges(parent_thread_id TEXT,
                child_thread_id TEXT, status TEXT);
        """)
        self.thread(self.parent, "/root", self.root_turn)
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def record(self, thread, kind, **fields):
        row = dict(timestamp=datetime.now(timezone.utc).isoformat(),
                   type=kind, payload=fields)
        with (self.sessions / f"rollout-{thread}.jsonl").open("a") as stream:
            stream.write(json.dumps(row) + "\n")

    def event(self, thread, action, turn, root=None):
        self.record(thread, "event_msg", type=action, turn_id=turn,
                    root_turn_id=root or self.root_turn)

    def thread(self, thread, path, turn, parent=None, root=None):
        rollout = self.sessions / f"rollout-{thread}.jsonl"
        self.event(thread, "task_started", turn, root)
        with self.db:
            self.db.execute("INSERT INTO threads VALUES(?,?,?,?,?,?)",
                            (thread, str(rollout), path, "gpt-test", "medium",
                             int(time.time() * 1000)))
            if parent:
                self.db.execute("INSERT INTO thread_spawn_edges VALUES(?,?,?)",
                                (parent, thread, "running"))

    def cli(self, *args, data=None):
        result = subprocess.run([sys.executable, "-B", str(CLI), *args],
                                input=json.dumps(data), text=True, capture_output=True,
                                env=self.env, timeout=12)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return json.loads(result.stdout)

    def start(self):
        plan = [dict(id="T01", name="核查", agent="sample_worker"),
                dict(id="T02", name="复核", agent="sample_worker", deps=["T01"])]
        info = self.cli("start", "--mode", "swarm", "--ttl", "60", "--plan", "-", data=plan)
        self.url = info["url"] + "state"
        self.run_id = info["run"]
        self.addCleanup(self.finish_if_running)
        self.assertEqual(info["source"], "codex")
        self.wait_for(lambda rows: len(rows) >= 2)

    def finish_if_running(self):
        if self.events() is not None:
            self.cli("finish", self.run_id)
            self.wait_for(lambda rows: rows is None)

    def events(self):
        try:
            with self.http.open(self.url, timeout=2) as response:
                raw = response.read().decode()
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, ConnectionError):
            return None
        for private in (self.parent, self.root_turn, "sample_worker", "PRIVATE_ARGUMENT"):
            self.assertNotIn(private, raw)
        return json.loads(raw)["events"]

    def wait_for(self, predicate):
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            rows = self.events()
            if predicate(rows):
                return rows
            time.sleep(0.1)
        self.fail(f"Timed out with events {rows!r}")

    def expect(self, action, count=1):
        return self.wait_for(lambda rows: sum(e["type"] == action for e in rows) >= count)

    def test_same_turn_reuse_and_completion(self):
        self.start()
        self.thread(uid(), "/root/unrelated", uid(), uid())
        self.thread(uid(), "/root/stale", uid(), self.parent, uid())
        worker, turn = uid(), uid()
        self.thread(worker, "/root/sample_worker", turn, self.parent)
        self.expect("start")
        for count, kind in enumerate(("custom_tool_call", "function_call"), 1):
            self.record(worker, "response_item", type=kind, call_id=uid(),
                        name="exec_command", arguments="PRIVATE_ARGUMENT", input="PRIVATE_ARGUMENT")
            self.expect("activity", count)
        self.event(worker, "task_complete", turn)
        self.expect("return")
        self.cli("emit", self.run_id, data=dict(type="accept", task="T01"))
        second = uid()
        self.event(worker, "task_started", second)
        self.expect("start", 2)
        self.event(worker, "task_complete", second)
        events = self.expect("return", 2)
        for action in ("start", "return"):
            self.assertEqual([(e["agent"], e["task"]) for e in events if e["type"] == action],
                             [("A01", "T01"), ("A01", "T02")])
        self.event(self.parent, "task_complete", self.root_turn)
        self.wait_for(lambda rows: rows is None)

    def test_parent_abort(self):
        self.start()
        self.event(self.parent, "turn_aborted", self.root_turn)
        self.wait_for(lambda rows: rows is None)


if __name__ == "__main__":
    unittest.main()
