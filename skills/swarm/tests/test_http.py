"""Exercise the public dashboard over loopback with an isolated manual run."""

import json
import subprocess
import sys
import tempfile
import time
import unittest
from html.parser import HTMLParser
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlsplit


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "dashboard.py"


class Resources(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ("src", "href", "srcset", "poster", "action") and value:
                if not value.startswith(("#", "data:", "./")):
                    raise AssertionError((tag, key, value))


class DashboardHTTP(unittest.TestCase):
    def cli(self, *args, data=None):
        result = subprocess.run(
            [sys.executable, "-B", str(SCRIPT), *args],
            input=json.dumps(data), text=True, capture_output=True,
            env=self.env, timeout=10,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return json.loads(result.stdout)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = Path(temp.name) / "codex"
        home.mkdir(mode=0o700)
        self.env = {"TMPDIR": temp.name, "HOME": temp.name, "CODEX_HOME": str(home),
                    "PATH": "/usr/bin:/bin"}
        self.agent = "private_worker"
        self.payload = "</script><script>alert(123)</script>"
        result = self.cli("start", "--title", self.payload, "--manual", "--mode", "swarm", "--ttl", "60",
                          "--plan", "-", data=[{"id": "T01", "name": "测试", "agent": self.agent}])
        self.url = urlsplit(result["url"])
        self.assertEqual(self.url.hostname, "127.0.0.1")
        self.addCleanup(self.finish, result["run"])
        self.cli("emit", result["run"], data={"type": "start", "task": "T01",
                                             "agent": self.agent})

    def finish(self, run):
        self.cli("finish", run)
        for _ in range(60):
            try:
                self.request("state")
            except OSError:
                return
            time.sleep(0.05)
        self.fail("dashboard still listening after finish")

    def request(self, path, method="GET", **headers):
        conn = HTTPConnection("127.0.0.1", self.url.port, timeout=2)
        try:
            conn.request(method, self.url.path + path, headers=headers)
            response = conn.getresponse()
            self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
            body = response.read().decode()
            self.assertNotIn(self.agent, body)
            if response.status == 200:
                self.assertIn("no-store", response.getheader("Cache-Control", ""))
            return response.status, body
        finally:
            conn.close()

    def test_public_view(self):
        status, page = self.request("")
        self.assertEqual(status, 200)
        self.assertNotIn(self.payload, page)
        Resources().feed(page)
        self.assertNotRegex(page, r"(?i)(?:@import|url\(|fetch\()\s*['\"]?(?:https?:)?//")
        status, body = self.request("state")
        self.assertEqual(status, 200)
        state = json.loads(body)
        self.assertEqual(state["source"], "manual")
        self.assertEqual(state["events"][-1]["agent"], "A01")

    def test_request_boundaries(self):
        for path, method, headers in [
            ("state", "GET", {"Host": "example.invalid"}),
            ("state", "GET", {"Origin": "https://example.invalid"}),
            ("../state", "GET", {}),
            ("%2e%2e/state", "GET", {}),
            ("state%00", "GET", {}),
            ("finish", "GET", {}),
            ("emit", "POST", {}),
            ("state", "POST", {}),
            ("state", "OPTIONS", {"Origin": "https://example.invalid"}),
        ]:
            with self.subTest(path=path, method=method, headers=headers):
                self.assertIn(self.request(path, method, **headers)[0], (400, 403, 404, 405, 421, 501))
        path = self.url.path
        self.url = self.url._replace(path="/wrong-token/")
        try:
            self.assertIn(self.request("state")[0], (400, 403, 404))
        finally:
            self.url = self.url._replace(path=path)
        self.assertEqual(self.request("state")[0], 200)


if __name__ == "__main__":
    unittest.main()
