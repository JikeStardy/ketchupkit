import os
from pathlib import Path
import shutil
import subprocess
import sys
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

    def test_installed_dashboard_renders_after_install_and_update(self):
        for action in ("install", "update"):
            if action == "update":
                with (self.repo / "skills/swarm/assets/shell.html").open("a") as shell:
                    shell.write("<!-- updated dashboard -->")
            self.cli(action)
            html = subprocess.check_output(
                [sys.executable, "-B", "-c", "import render; print(render.render('test'))"],
                cwd=self.target / "swarm/scripts", text=True,
            )
            self.assertIn('<script nonce="test">', html)
            self.assertIn("<style>", html)
            if action == "update":
                self.assertIn("<!-- updated dashboard -->", html)

    def test_missing_dashboard_script_blocks_paired_update(self):
        self.cli("install")
        receipt = self.receipt.read_bytes()
        (self.repo / "skills/zerg/new-file").touch()
        for name in ("dashboard.py", "render.py", "ledger.py", "codex_feed.py"):
            with self.subTest(name=name):
                script = self.repo / "skills/swarm/scripts" / name
                backup = script.rename(self.root / name)
                try:
                    self.assertIn(name, self.cli("update", failure=True))
                    self.assertFalse((self.target / "zerg/new-file").exists())
                    self.assertTrue((self.target / "swarm/scripts" / name).is_file())
                    self.assertEqual(self.receipt.read_bytes(), receipt)
                finally:
                    backup.rename(script)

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

    def test_link_empty_and_live_source(self):
        self.cli("link", "--dry-run")
        self.assertFalse(self.home.exists())
        self.cli("link")
        self.assertIn("Already linked", self.cli("link"))
        self.assertEqual(self.cli("status").count("linked ->"), 2)
        for name in ("swarm", "zerg"):
            dest = self.target / name
            self.assertTrue(dest.is_symlink())
            (self.repo / "skills" / name / "edit").touch()
            self.assertTrue((dest / "edit").exists())
        for action in ("install", "update"):
            self.cli(action, failure=True)
        self.cli("unlink", "--dry-run")
        self.assertTrue((self.target / "zerg").is_symlink())
        self.cli("unlink")
        self.assertEqual(list(self.target.iterdir()), [])

    def test_link_restores_local_edits_and_receipt(self):
        self.cli("install")
        before = self.receipt.read_bytes()
        note = self.target / "swarm/notes"
        note.write_text("private")
        self.cli("link")
        self.assertFalse(note.exists())
        self.cli("unlink")
        self.assertEqual(note.read_text(), "private")
        self.assertEqual(before, self.receipt.read_bytes())
        self.assertIn("conflict", self.cli("status"))

    def test_link_rejects_foreign_or_replaced_link(self):
        self.cli("link")
        link = self.target / "zerg"
        link.unlink()
        link.symlink_to(self.root / "missing")
        for action in ("status", "unlink", "link"):
            self.assertIn("foreign link", self.cli(action, failure=True))
            self.assertTrue((self.target / "swarm").is_symlink())
        self.receipt.with_name("link.json").unlink()
        self.cli("link", failure=True)

    def test_missing_source_allows_unlink(self):
        self.cli("link")
        (self.repo / "skills/zerg/SKILL.md").unlink()
        self.cli("status", failure=True)
        self.cli("unlink")
        self.assertFalse(os.path.lexists(self.target / "zerg"))

    def test_link_rollback_and_corrupt_backup(self):
        import runpy
        from unittest.mock import patch
        self.cli("install")
        app = runpy.run_path(str(self.repo / "ketchupkit"))
        plan = app["inspect"](self.target, self.receipt, "link", quiet=True)
        with patch.object(Path, "replace", side_effect=OSError("write failed")):
            with self.assertRaises(OSError):
                app["switch_links"](self.target, self.receipt, *plan)
        self.assertEqual(self.cli("status").count("current"), 2)
        self.cli("link")
        backup = next(self.receipt.parent.glob("backups/link-*/swarm"))
        (backup / "extra").touch()
        self.cli("unlink", failure=True)
        self.assertEqual(self.cli("status").count("linked ->"), 2)
