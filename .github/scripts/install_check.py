"""Install both skills outside the checkout, then exercise the installed dashboard."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]


def check(project, env, source):
    subprocess.run(["git", "init", "-q"], cwd=project, env=env, check=True)
    subprocess.run(["npx", "-y", "skills@1.12.2", "add", source, "-p", "-a",
                    "codex", "--skill", "swarm", "zerg", "-y"],
                   cwd=project, env=env, check=True, timeout=120)
    base = project / ".agents/skills"
    lock = json.loads((project / "skills-lock.json").read_text())["skills"]
    for name in ("swarm", "zerg"):
        if source != str(ROOT) and lock[name]["commit"] != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Remote main changed during installation. Check the newer run.")
        folder = base / name
        for path in (ROOT / "skills" / name).rglob("*"):
            if not path.is_file() or "__pycache__" in path.parts or path.name == ".DS_Store":
                continue
            dest = folder / path.relative_to(ROOT / "skills" / name)
            if project not in dest.resolve().parents or dest.read_bytes() != path.read_bytes():
                raise RuntimeError(f"Installed file mismatch: {dest}")

        def dashboard(*args):
            output = subprocess.check_output(
                [sys.executable, "-B", str(base / "swarm/scripts/dashboard.py"), *args],
                cwd=project, env=env, timeout=15)
            return json.loads(output)

        info = dashboard("start", "--mode", name, "--manual", "--keep", "0", "--ttl", "60")
        try:
            with urlopen(info["url"], timeout=5) as response:
                if info["mode"] != name or response.status != 200 or not response.read():
                    raise RuntimeError(f"{name} dashboard failed")
        finally:
            if not dashboard("finish", info["run"])["closed"]:
                raise RuntimeError("Dashboard did not close")
        print(name, "installed and served successfully")


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp).resolve()
    home = root / "home"
    home.mkdir()
    env = dict(PATH=os.environ["PATH"], HOME=str(home), CODEX_HOME=str(home / ".codex"),
               GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1", GIT_TERMINAL_PROMPT="0",
               DISABLE_TELEMETRY="1", CI="true", LANG="en_US.UTF-8")
    project = root / "project"
    project.mkdir()
    check(project, env, "JikeStardy/ketchupkit" if "--public" in sys.argv else str(ROOT))
