"""Replay on a real loopback port, with isolated synthetic parent/worker fixtures."""
import json
import os
import subprocess
import sys
import time
import unittest
from urllib.error import HTTPError
from pathlib import Path

if __package__:
    from . import test_codex as fixture
else:
    import test_codex as fixture


class Replay(fixture.CodexTest):
    test_same_turn_reuse_and_completion = None
    test_parent_abort = None

    def begin(self, *extra, manual=True, mode="zerg"):
        plan = [dict(id="T01", name="回放核验", agent="check")]
        manual_flag = ["--manual"] if manual else []
        info = self.cli("start", "--mode", mode, *manual_flag, "--plan", "-", *extra, data=plan)
        self.url = info["url"] + "state"
        self.run_id = info["run"]
        self.page = info["url"]
        self.addCleanup(self.finish_if_running)
        self.assertEqual(info["source"], "manual" if manual else "codex")
        self.assertEqual(info["phase"], "live")
        return info

    def rejected(self, *args, data=None):
        run = subprocess.run([sys.executable, "-B", str(fixture.CLI), *args],
                             input=json.dumps(data), text=True, capture_output=True,
                             env=self.env, timeout=10)
        self.assertNotEqual(run.returncode, 0)
        self.assertIn("error", json.loads(run.stdout))

    def state(self):
        with self.http.open(self.url, timeout=2) as response:
            self.assertIn("no-store", response.getheader("Cache-Control"))
            return json.load(response)

    def manual_task(self, outcome="accept"):
        self.cli("emit", self.run_id, data=[
            dict(type="start", agent="check", task="T01"),
            dict(type="return", task="T01"),
            dict(type=outcome, task="T01", summary="两次读数一致" if outcome=="accept" else "存在差异")])

    def test_stage_across_idle_gap_and_reused_worker(self):
        self.begin(manual=False)
        worker, first, later = fixture.uid(), fixture.uid(), fixture.uid()
        self.thread(worker, "/root/check", first, self.parent)
        self.expect("start")
        self.event(worker, "task_complete", first)
        self.expect("return")
        phase = dict(type="stage", name="集成", reason="合并公共接口", next="兼容性测试就绪")
        self.cli("emit", self.run_id, data=[dict(task="T01", type="accept"), phase])
        info = self.cli("status", self.run_id)
        self.assertEqual((info["phase"], info["active"], info["tasks"]), ("live", 0, {"T01": "accept"}))
        # A new result made work possible after the original queue was empty.
        self.cli("emit", self.run_id, data=[dict(type="stage", name="兼容性验证"),
                 dict(type="plan", task="T02", agent="check", deps=["T01"])])
        self.event(worker, "task_started", later)
        self.expect("start", 2)
        self.event(worker, "task_complete", later)
        self.expect("return", 2)
        self.cli("emit", self.run_id, data=dict(type="accept", task="T02"))
        self.assertEqual(self.cli("seal", self.run_id)["phase"], "replay")
        records = self.state()["events"]
        self.assertEqual([e["name"] for e in records if e["type"] == "stage"], ["集成", "兼容性验证"])
        self.assertEqual([(e["task"], e["agent"]) for e in records if e["type"] == "start"],
                         [("T01", "A01"), ("T02", "A01")])
        self.rejected("emit", self.run_id, data=phase)

    def test_sealed_parent_complete_and_new_turn(self):
        start = self.begin(manual=False, mode="swarm")
        self.assertEqual(start["keepSeconds"], 1800)
        worker, turn = fixture.uid(), fixture.uid()
        self.thread(worker, "/root/check", turn, self.parent)
        self.expect("start")
        self.event(worker, "task_complete", turn)
        self.expect("return")
        self.assertEqual(self.state()["phase"], "live")
        self.rejected("seal", self.run_id)
        self.cli("emit", self.run_id, data={"task":"T01","type":"accept","summary":"检查通过"})
        now = time.time()
        sealed = self.cli("seal", self.run_id)
        self.assertFalse(sealed["closed"])
        self.assertEqual(sealed["url"], self.page)
        self.assertAlmostEqual(sealed["expiresAt"]/1000 - now, 1800, delta=2)
        snap = self.state()
        self.assertEqual(snap["phase"], "replay")
        self.assertEqual(snap["events"][-1]["summary"], "检查通过")
        self.assertEqual(snap["expiresAt"], sealed["expiresAt"])
        self.event(self.parent, "task_complete", self.root_turn)
        self.event(self.parent, "task_started", fixture.uid())
        self.event(worker, "task_started", fixture.uid())
        time.sleep(.75)
        with self.http.open(self.page, timeout=2) as page:
            self.assertEqual(page.status, 200)
        self.assertEqual(self.state(), snap)
        self.assertEqual(self.cli("seal", self.run_id), sealed)
        self.assertEqual(self.cli("status", self.run_id)["phase"], "replay")
        self.rejected("emit", self.run_id, data={"type":"plan","task":"T02"})
        self.assertEqual(self.state(), snap)

    def test_completed_parent_fallback(self):
        self.begin("--keep","1h", manual=False)
        self.manual_task()
        self.event(self.parent, "task_complete", self.root_turn)
        self.wait_for(lambda rows: rows and self.state()["phase"] == "replay")
        self.assertEqual(self.state()["keepSeconds"], 3600)

    def test_keep_zero_and_force_close(self):
        self.begin("--keep","0")
        self.manual_task()
        self.assertTrue(self.cli("seal", self.run_id)["closed"])
        self.assertIsNone(self.events())

    def test_active_cannot_be_sealed_and_failed_run_can_replay(self):
        self.begin("--keep","5m")
        self.cli("emit", self.run_id, data=dict(type="start",agent="check"))
        self.rejected("seal", self.run_id, "--reason", "failed")
        self.cli("emit", self.run_id, data=dict(type="fail", task="T01", summary="需修正依赖"))
        self.rejected("seal", self.run_id)
        sealed = self.cli("seal", self.run_id, "--reason", "failed")
        self.assertEqual(sealed["keepSeconds"], 300)
        self.assertEqual(self.state()["reason"], "failed")
        self.assertEqual(self.state()["events"][-1]["summary"],"需修正依赖")
        self.assertTrue(self.cli("finish", self.run_id)["closed"])
        self.assertIsNone(self.events())

    def test_expiry_from_seal_and_reads_do_not_extend(self):
        self.begin("--ttl", "2", "--idle", "2", "--keep", "3s")
        self.manual_task()
        end = self.cli("seal", self.run_id)["expiresAt"]/1000
        self.assertAlmostEqual(end - time.time(), 3, delta=.5)
        while time.time() < end - .25:
            self.assertEqual(self.state()["expiresAt"]/1000, end)
            time.sleep(.16)
        # A request can race the last HTTP handler. A 410 is an expired
        # lease, but still wait for the actual port and control file to go.
        while True:
            try:
                if self.events() is None:
                    break
            except HTTPError as error:
                self.assertEqual(error.code, 410)
                error.close()
            self.assertLess(time.time(), end+1)
            time.sleep(.02)
        self.assertLess(time.time(), end+1)
        sock = Path(self.env["TMPDIR"]) / ("swarm-panel-" + str(os.getuid())) / self.run_id
        self.assertFalse(sock.exists())
        self.rejected("status", self.run_id)

    def test_reject_bad_keep(self):
        for value in ("-1","1.5","3d","25h","1s10m","1000000000",""):
            self.rejected("start","--manual","--mode","swarm","--keep",value)


if __name__ == "__main__":
    unittest.main()
