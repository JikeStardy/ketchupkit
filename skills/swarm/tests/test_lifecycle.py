"""Black-box lifecycle checks using only isolated manual dashboards."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.parse import urlsplit

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "dashboard.py"


class Lifecycle(unittest.TestCase):
    def setUp(self):
        fixture = tempfile.TemporaryDirectory()
        self.addCleanup(fixture.cleanup)
        home = Path(fixture.name)
        self.tmp = home / "tmp"
        codex = home / "codex"
        for directory in (self.tmp, codex):
            directory.mkdir(mode=0o700)
        self.env = dict(os.environ, HOME=str(home), TMPDIR=str(self.tmp),
                        CODEX_HOME=str(codex))
        self.env.pop("CODEX_THREAD_ID", None)

    def cli(self, *args, success=True):
        result = subprocess.run([sys.executable, "-B", str(SCRIPT), *args],
                                env=self.env, capture_output=True, text=True,
                                stdin=subprocess.DEVNULL, timeout=10)
        self.assertEqual(result.returncode == 0, success, result)
        self.assertEqual(result.stderr, "")
        return json.loads(result.stdout)

    def start(self, mode="swarm", ttl=30, idle=30):
        info = self.cli("start", "--manual", "--mode", mode,
                        "--ttl", str(ttl), "--idle", str(idle))
        run = info["run"]
        self.addCleanup(self.stop_if_live, run)
        self.assertRegex(run, r"^[a-f0-9]{12,}$")
        self.assertEqual(info["source"], "manual")
        self.assertEqual(info["mode"], mode)
        url = urlsplit(info["url"])
        self.assertEqual(url.hostname, "127.0.0.1")
        with socket.create_connection((url.hostname, url.port), timeout=1):
            pass
        return run, url.port

    def stop_if_live(self, run):
        if any(self.tmp.rglob("*")):
            self.cli("finish", run, "--reason", "cancelled")

    def assert_closed(self, run, port):
        deadline = time.monotonic() + 6
        while time.monotonic() < deadline:
            with socket.socket() as client:
                client.settimeout(0.5)
                if client.connect_ex(("127.0.0.1", port)) != 0:
                    break
            time.sleep(0.1)
        else:
            self.fail(f"listener {port} still open")
        self.cli("status", run, success=False)
        while time.monotonic() < deadline and list(self.tmp.glob("*/*")):
            time.sleep(0.05)
        roots = list(self.tmp.iterdir())
        self.assertLessEqual(len(roots), 1)
        for root in roots:
            self.assertTrue(root.is_dir())
            self.assertEqual(list(root.iterdir()), [])

    def test_finish_twice(self):
        run, port = self.start()
        self.cli("status", run)
        self.cli("finish", run)
        self.assert_closed(run, port)
        self.cli("finish", run)
        self.assert_closed(run, port)

    def test_cancel_one_of_two_live_runs(self):
        first, port = self.start()
        second, other = self.start("zerg")
        self.assertNotEqual(first, second)
        self.assertNotEqual(port, other)
        self.cli("finish", first, "--reason", "cancelled")
        self.cli("status", first, success=False)
        self.cli("status", second)
        with socket.create_connection(("127.0.0.1", other), timeout=1):
            pass
        self.cli("finish", second, "--reason", "failed")
        self.assert_closed(first, port)
        self.assert_closed(second, other)

    def test_concurrent_finish(self):
        run, port = self.start()
        with ThreadPoolExecutor(max_workers=8) as pool:
            replies = list(pool.map(lambda _: self.cli("finish", run), range(8)))
        self.assertTrue(all(row.get("closed") for row in replies))
        self.assert_closed(run, port)

    def test_corrupt_command(self):
        self.assertIn("error", self.cli("start", "--mode", "bad", success=False))
        self.assertIn("error", self.cli("finish", "../other", success=False))

    def test_ttl(self):
        self.assert_closed(*self.start(ttl=2))

    def test_idle(self):
        self.assert_closed(*self.start(idle=2))


if __name__ == "__main__":
    unittest.main()
