"""Independent design package and its offline contrast utility."""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "design"


class DesignSkillTests(unittest.TestCase):
    def test_standalone_package(self):
        required = (
            "SKILL.md", "agents/openai.yaml",
            "references/design-systems.md", "references/design-md.md",
            "references/verification.md", "assets/design-template.md",
            "scripts/contrast.py",
        )
        for path in required:
            self.assertTrue((SKILL / path).is_file(), path)
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "design"
            shutil.copytree(SKILL, dest)
            entry = (dest / "SKILL.md").read_text()
            header = entry.split("---", 2)[1]
            self.assertIn("name: design", header.splitlines())
            for mode in ("create", "update", "audit"):
                self.assertIn(mode, entry)
            # Follow nested topic and example links after relocating the skill.
            pending = [(dest / "SKILL.md").resolve()]
            seen = set()
            while pending:
                page = pending.pop()
                if page in seen:
                    continue
                seen.add(page)
                for target in re.findall(r"\]\(([^)]+)\)", page.read_text()):
                    if target.startswith(("https://", "#")):
                        continue
                    resolved = (page.parent / target.split("#", 1)[0]).resolve()
                    self.assertIn(dest.resolve(), resolved.parents)
                    self.assertTrue(resolved.is_file(), f"{page.name} -> {target}")
                    if resolved.suffix == ".md":
                        pending.append(resolved)
            self.assertEqual(seen, set(dest.resolve().rglob("*.md")))

    def test_topic_routes_and_read_sizes(self):
        # Bytes provide a repeatable upper bound on file size, not a token estimate.
        entry = (SKILL / "SKILL.md").read_text()
        refs = SKILL / "references"
        index = (refs / "design-systems.md").read_text()
        self.assertLessEqual(len(entry.encode()), 4096)
        self.assertLessEqual(len(index.encode()), 3072)
        self.assertNotIn("examples.tsv", entry)
        for system in ("apple", "material", "fluent", "carbon", "atlassian", "ant"):
            self.assertIn(f"`{system}`", entry)
            for topic in ("layout", "foundations", "interaction"):
                self.assertIn(f"`{topic}`", entry)
                route = f"systems/{system}/{topic}.md"
                self.assertIn(f"]({route})", index)
                self.assertLessEqual((refs / route).stat().st_size, 3072, route)
        for route in ("motion", "feedback", "charts"):
            self.assertIn(f"](references/topics/{route}.md)", entry)
        for folder in ("topics", "examples"):
            for page in (refs / folder).glob("*.md"):
                self.assertLessEqual(page.stat().st_size, 4096, page.name)

    def test_official_routes_can_be_read_without_loading_local_notes(self):
        refs = SKILL / "references"
        providers = {
            "apple": {"developer.apple.com"},
            "material": {"m3.material.io", "developer.android.com"},
            "fluent": {"fluent2.microsoft.design"},
            "carbon": {"www.carbondesignsystem.com", "carbondesignsystem.com"},
            "atlassian": {"atlassian.design"},
            "ant": {"ant.design"},
        }
        for folder in ("systems", "topics"):
            for page in sorted((refs / folder).rglob("*.md")):
                with self.subTest(page=page.relative_to(refs)):
                    # A small header gives a usable official destination, even
                    # on hosts that cannot render Material's JavaScript site.
                    heading, links, notes = page.read_text().split("\n\n", 2)
                    self.assertTrue(heading.startswith("# "))
                    domains = (providers[page.parent.name] if folder == "systems"
                               else set.union(*providers.values()))
                    sources = [urlsplit(url) for url in re.findall(r"\]\((https://[^)]+)\)", links)]
                    self.assertTrue(sources)
                    for url in sources:
                        self.assertIn(url.hostname, domains)
                        self.assertTrue(url.path.strip("/"))
                    self.assertTrue(any(url.hostname != "m3.material.io" for url in sources))
                    self.assertLessEqual(len(links.encode()), 768)
                    self.assertIn("## ", notes)

    def test_sources(self):
        self.assertTrue((SKILL / "references/design-systems.md").is_file())
        text = (SKILL / "references/design-systems.md").read_text()
        for url in (
            "https://developer.apple.com/design/human-interface-guidelines/layout",
            "https://m3.material.io/foundations/layout/canonical-examples/overview",
            "https://fluent2.microsoft.design/layout",
            "https://carbondesignsystem.com/building-blocks/foundations/spacing/overview",
            "https://atlassian.design/foundations/spacing/",
            "https://ant.design/docs/spec/layout/",
            "https://github.com/VoltAgent/awesome-design-md",
        ):
            self.assertIn(url, text)
        md = (SKILL / "references/design-md.md").read_text()
        self.assertIn("https://github.com/google-labs-code/design.md", md)
        self.assertIn("lint DESIGN.md", md)
        self.assertIn("diff DESIGN.md", md)

    def contrast(self, *args):
        self.assertTrue((SKILL / "scripts/contrast.py").is_file())
        proc = subprocess.run([sys.executable, str(SKILL / "scripts/contrast.py"), *args],
                              text=True, capture_output=True)
        return proc.returncode, json.loads(proc.stdout)

    def test_black_and_white(self):
        code, result = self.contrast("#000000", "#ffffff")
        self.assertEqual(code, 0)
        self.assertEqual(result["ratio"], 21.0)
        self.assertTrue(result["pass"])

    def test_claude_style_pair_is_not_aa_normal_text(self):
        code, result = self.contrast("#ffffff", "#cc785c")
        self.assertEqual(code, 1)
        self.assertAlmostEqual(result["ratio"], 3.28, places=2)
        self.assertFalse(result["pass"])

    def test_explicit_large_text_threshold(self):
        code, result = self.contrast("#ffffff", "#cc785c", "--threshold", "3")
        self.assertEqual(code, 0)
        self.assertTrue(result["pass"])
        self.assertEqual(result["threshold"], 3.0)

    def test_invalid_and_nonfinite_input(self):
        for args in (("transparent", "#000000"), ("#1234", "#ffffff"),
                     ("#fff000", "#000000", "--threshold", "nan"),
                     ("#ffffff", "#000000", "--threshold", "0")):
            with self.subTest(args=args):
                code, result = self.contrast(*args)
                self.assertEqual(code, 2)
                self.assertIn("error", result)
