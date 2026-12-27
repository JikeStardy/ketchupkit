import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class InstallTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.repo = self.root / "source"
        self.home = self.root / "codex"
        self.target = self.home / "skills"
        self.receipt = self.home / "ketchupkit/state.json"
        shutil.copytree(ROOT / "skills", self.repo / "skills")
        for f in ("package.json", "ketchupkit"):
            shutil.copy2(ROOT / f, self.repo / f)

    def cli(self, *args, failure=False):
        result = subprocess.run([str(self.repo / "ketchupkit"), *args],
                                env=dict(os.environ, CODEX_HOME=str(self.home)),
                                cwd=self.root, text=True, capture_output=True)
        self.assertEqual(bool(result.returncode), failure, result.stdout + result.stderr)
        return result.stdout + result.stderr

    def test_preview_and_install(self):
        self.cli("status")
        self.cli("install", "--dry-run")
        self.assertFalse(self.home.exists())
        self.cli("install")
        for name in ("swarm", "zerg"):
            self.assertTrue((self.target / name / "SKILL.md").is_file())
        self.assertIn("Already up to date", self.cli("update"))
        self.assertTrue((self.target / "swarm/scripts/dashboard.py").is_file())

    def test_adopt_identical(self):
        shutil.copytree(self.repo / "skills", self.target)
        f = self.target / "swarm/SKILL.md"
        stamp = f.stat().st_ino
        self.cli("update", failure=True)
        self.cli("install")
        self.assertTrue(self.receipt.is_file())
        self.assertEqual(stamp, f.stat().st_ino)

    def test_update_preserves_previous_and_neighbors(self):
        self.cli("install")
        marker = self.target / "unrelated"
        marker.write_text("safe")
        source = self.repo / "skills/swarm/SKILL.md"
        old = source.read_text()
        source.write_text(old + "\nextra\n")
        self.cli("update", "--dry-run")
        self.assertEqual((self.target / "swarm/SKILL.md").read_text(), old)
        self.cli("update")
        self.assertEqual((self.target / "swarm/SKILL.md").read_text(), source.read_text())
        saved = list(self.receipt.parent.glob("transaction-*/previous-swarm/SKILL.md"))
        self.assertEqual([p.read_text() for p in saved], [old])
        self.assertEqual(marker.read_text(), "safe")

    def test_local_changes_block_whole_update(self):
        self.cli("install")
        local = self.target / "zerg/notes.md"
        local.write_text("my work")
        (self.repo / "skills/swarm/new-file").touch()
        self.cli("update", failure=True)
        self.assertFalse((self.target / "swarm/new-file").exists())
        self.assertEqual(local.read_text(), "my work")

    def test_unmanaged_and_symlinks(self):
        self.target.mkdir(parents=True)
        folder = self.target / "zerg"
        folder.mkdir()
        self.cli("install", failure=True)
        self.assertFalse((self.target / "swarm").exists())
        folder.rmdir()
        folder.symlink_to(self.repo / "skills/zerg", target_is_directory=True)
        self.cli("install", failure=True)
        self.assertFalse(self.receipt.exists())

    def test_explicit_home(self):
        other = self.root / "my alternative"
        self.cli("install", "--home", str(other))
        self.assertTrue((other / "skills/zerg/SKILL.md").is_file())
        self.assertFalse(self.home.exists())

    def test_both_directories_restored_if_receipt_write_fails(self):
        import runpy
        from unittest.mock import patch
        self.cli("install")
        before = self.receipt.read_bytes()
        for name in ("swarm", "zerg"):
            (self.repo / "skills" / name / "added").touch()
        app = runpy.run_path(str(self.repo / "ketchupkit"))
        plan = app["inspect"](self.target, self.receipt, "update", quiet=True)
        with patch.object(Path, "replace", side_effect=OSError("write failed")):
            with self.assertRaises(OSError):
                app["apply"](self.target, self.receipt, *plan)
        self.assertEqual(before, self.receipt.read_bytes())
        for name in ("swarm", "zerg"):
            self.assertFalse((self.target / name / "added").exists())
            self.assertTrue((self.target / name / "SKILL.md").is_file())
