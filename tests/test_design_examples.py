"""Online lookup with mocked upstream responses, and real offline package checks."""
import csv
import hashlib
import importlib.util
import io
import json
import re
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

SKILL = Path(__file__).resolve().parents[1] / "skills" / "design"
SCRIPT = Path("scripts/examples.py")
spec = importlib.util.spec_from_file_location("design_examples", SKILL / SCRIPT)
examples = importlib.util.module_from_spec(spec)
spec.loader.exec_module(examples)


def run_cli(*args):
    output, errors = io.StringIO(), io.StringIO()
    with patch.object(sys, "argv", ["examples.py", *args]), redirect_stdout(output), redirect_stderr(errors):
        status = examples.main()
    return status, output.getvalue(), errors.getvalue()


class DesignExamplesTests(unittest.TestCase):
    def test_standalone_lookup(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = shutil.copytree(SKILL, Path(tmp) / "design")
            result = subprocess.run(
                [sys.executable, "-I", str(package / SCRIPT), "--offline", "Slack", "--section", "layout"],
                cwd=tmp, capture_output=True, text=True, check=True,
            )
            self.assertIn("Slack", result.stdout)
            self.assertIn("VoltAgent", result.stdout)
            self.assertIn("layout", result.stdout)

    def test_index_and_paths(self):
        with (SKILL / "assets/examples.tsv").open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        self.assertEqual(len(rows), 134)  # Pinned upstream design-md/ tree.
        for key in ("slug", "name"):
            self.assertEqual(len(rows), len({row[key].casefold() for row in rows}))
        for row in rows:
            self.assertEqual(set(row), {"slug", "name", "category", "page", "traits", "offline"})
            self.assertIn(row["offline"], ("original", "guide"))
            self.assertTrue(all(field.strip() for field in row.values()))
            self.assertTrue(examples.source_path(row["slug"]).endswith(f'/design-md/{row["slug"]}/DESIGN.md'))
        for unsafe in ("../foo", "/foo", "a/b", "a%2fb", "a?b", "a#b", "..", ""):
            with self.subTest(unsafe=unsafe), self.assertRaises(ValueError):
                examples.source_path(unsafe)

    def test_guides_link_to_indexed_snapshot(self):
        slugs = []
        for page in (SKILL / "references/examples").glob("*.md"):
            links = re.findall(r"\]\((https://[^)]+/DESIGN.md)\)", page.read_text())
            self.assertGreaterEqual(len(links), 3, page.name)
            for link in links:
                slug = link.split("/")[-2]
                self.assertTrue(link.endswith("/" + examples.member_name(slug)), link)
                self.assertRegex(link, r"/awesome-design-md/[0-9a-f]{40}/design-md/")
                self.assertTrue(examples.search(slug)[1], slug)
                slugs.append(slug)
        self.assertGreaterEqual(len(set(slugs)), 13)

    def test_exact_match(self):
        for query, slug in ((" sLaCk ", "slack"), ("Linear", "linear.app"),
                            ("x.ai", "x.ai"), ("Dell (1996)", "dell-1996"), ("BMW", "bmw")):
            rows, exact = examples.search(query)
            self.assertTrue(exact)
            self.assertEqual([row["slug"] for row in rows], [slug])

    def test_keywords_and_output_limit(self):
        rows, exact = examples.search("汽车 深蓝")
        self.assertFalse(exact)
        self.assertIn("bmw", [row["slug"] for row in rows])
        for row in rows:
            self.assertIn("汽车", row["category"])
            self.assertIn("深蓝", row["traits"])
        rows, _ = examples.search("白底")
        self.assertGreater(len(rows), examples.LIMIT)
        status, output, _ = run_cli("--offline", "白底")
        self.assertEqual(status, 0)
        displayed = [row["slug"] for row in rows if f"({row['slug']})" in output]
        self.assertEqual(len(displayed), examples.LIMIT)

    def test_category_is_not_a_brand_substring(self):
        rows, exact = examples.search("Ai")
        self.assertFalse(exact)
        self.assertTrue(rows)
        self.assertEqual({row["category"] for row in rows}, {"AI"})
        rows, _ = examples.search("AI 衬线")
        self.assertIn("claude", {row["slug"] for row in rows})
        rows, _ = examples.search("深色 细边框")
        self.assertIn("linear.app", {row["slug"] for row in rows})

    @patch.object(examples, "download")
    def test_no_query_shows_live_updates_only(self, download):
        commit = {"message": "Added sample\nbody", "committer": {"date": "2026-12-29T00:00:00Z"}}
        download.side_effect = [json.dumps([{"sha": "a" * 40, "commit": commit}]), TimeoutError()]
        status, output, _ = run_cli()
        self.assertEqual(status, 0)
        self.assertIn("Added sample", output)
        self.assertNotIn("body", output)
        self.assertIn("/commits?path=design-md", download.call_args.args[0])
        self.assertIn("未核实最新", run_cli()[2])
        self.assertNotEqual(run_cli("--offline")[0], 0)
        self.assertEqual(download.call_count, 2)

    @patch.object(examples, "download")
    def test_deleted_upstream_file_is_not_a_network_failure(self, download):
        download.side_effect = ["- [**Slack**](./design-md/slack/DESIGN.md) - Messaging",
                                HTTPError("https://example.org", 404, "missing", {}, None)]
        status, result, errors = run_cli("Slack", "--section", "layout")
        self.assertEqual(status, 1)
        self.assertNotIn("离线", result + errors)

    @patch.object(examples, "download")
    def test_remote_first_without_local_catalog(self, download):
        download.side_effect = [
            "### Tools\n- [**New App**](https://getdesign.md/new.app/design-md) - Dark editor",
            "## Layout\nFresh design\n## Colors\nOther section",
        ]
        with patch.object(examples, "INDEX", SKILL / "missing.tsv"):
            status, result, errors = run_cli("New App", "--section", "layout")
        self.assertEqual(status, 0, errors)
        self.assertIn("Fresh design", result)
        self.assertNotIn("Other section", result)
        self.assertNotIn("离线", result)
        self.assertEqual([call.args[0] for call in download.call_args_list], [
            "https://raw.githubusercontent.com/VoltAgent/awesome-design-md/HEAD/README.md",
            "https://raw.githubusercontent.com/VoltAgent/awesome-design-md/HEAD/design-md/new.app/DESIGN.md",
        ])

    @patch.object(examples, "download")
    def test_live_catalog_controls_discovery_and_membership(self, download):
        readme = ("### Tools\n- [**New App**](./design-md/new.app/DESIGN.md) - Monochrome editor\n"
                  "- [**Removed**](https://getdesign.md/old/design-md) - Monochrome editor")
        tree = json.dumps({"tree": [
            {"type": "blob", "path": f"design-md/{slug}/DESIGN.md"}
            for slug in ("new.app", "unlisted", "../outside", "x?query=1")]})
        download.side_effect = [readme, tree, readme, tree, "## Layout\nUnlisted but live",
                                readme, tree]
        status, result, _ = run_cli("monochrome")
        self.assertEqual(status, 0)
        self.assertIn("New App", result)
        self.assertNotIn("Removed", result)
        status, result, _ = run_cli("Unlisted", "--section", "layout")
        self.assertEqual(status, 0)
        self.assertIn("Unlisted but live", result)
        self.assertEqual(run_cli("Slack")[0], 1)  # A local-only entry cannot become a live hit.
        self.assertFalse(any("monochrome" in c.args[0] for c in download.call_args_list))

    @patch.object(examples, "download")
    def test_search_uses_live_categories_and_never_opens_index_on_a_miss(self, download):
        readme = ("### AI & LLM Platforms\n- [**New AI**](./design-md/new/DESIGN.md) - Model\n"
                  "### Travel\n- [**Airbnb**](./design-md/airbnb/DESIGN.md) - Travel")
        tree = json.dumps({"tree": [{"type": "blob", "path": f"design-md/{slug}/DESIGN.md"}
                                    for slug in ("new", "airbnb")]})
        download.side_effect = [readme, tree, readme, tree]
        with patch.object(examples, "index_rows", side_effect=AssertionError("unexpected offline lookup")):
            status, result, _ = run_cli("AI")
            self.assertEqual(status, 0)
            self.assertIn("New AI", result)
            self.assertNotIn("Airbnb", result)
            self.assertEqual(run_cli("不可匹配")[0], 1)

    @patch.object(examples, "download")
    def test_remote_failure_marks_fallback_and_preserves_offline_guides(self, download):
        download.side_effect = [TimeoutError(), "### Tools\n- [**GitHub**](https://getdesign.md/github/design-md) - Code", OSError()]
        for brand, source in (("Linear", "离线原文"), ("GitHub", "原创设计练习")):
            status, result, errors = run_cli(brand, "--section", "layout")
            self.assertEqual(status, 0, errors)
            self.assertIn(source, result)
            self.assertIn("未核实最新", result + errors)
            self.assertNotIn("上游原文", result)

    @patch.object(examples, "download")
    def test_live_section_missing_does_not_silently_read_old_copy(self, download):
        download.side_effect = ["- [**Linear**](https://getdesign.md/linear.app/design-md) - App",
                                "## Colors\nLive"]
        status, result, errors = run_cli("Linear", "--section", "layout")
        self.assertEqual(status, 2)
        self.assertIn("colors", errors)
        self.assertNotIn("离线原文", result)

    def test_section_boundaries(self):
        for title in ("Colors", "2. Color Palette & Roles"):
            document = f"## Overview\nbefore\n## {title}\nbody\n## Next\nafter"
            self.assertEqual(examples.sections(document)["colors"], "body")
        body = "色" * examples.MAX_CHARS
        self.assertEqual(examples.page_text({"colors": body}, "colors", 1), (body, 1))
        parts = {"colors": body + "尾"}
        self.assertEqual(examples.page_text(parts, "colors", 1), (body, 2))
        self.assertEqual(examples.page_text(parts, "colors", 2), ("尾", 2))

    @patch.object(examples, "download", side_effect=TimeoutError())
    def test_legacy_explicit_remote_mode_still_requires_live_data(self, download):
        self.assertEqual(run_cli("Slack", "--fetch", "layout")[0], 2)

    def test_archived_originals_match_reviewed_source_bytes(self):
        source = runpy.run_path(str(SKILL.parents[1] / ".github/scripts/pack_design_examples.py"))
        digest = hashlib.sha256()
        with ZipFile(examples.ARCHIVE) as archive:
            self.assertEqual(archive.comment.decode(), source["REVISION"])
            for path in sorted(archive.namelist()):
                digest.update(path.encode() + b"\0" + archive.read(path) + b"\0")
        self.assertEqual(digest.hexdigest(), source["DIGEST"])

    def test_archive_and_guides_partition_the_index(self):
        with examples.INDEX.open(encoding="utf-8") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        originals = {row["slug"] for row in rows if row["offline"] == "original"}
        expected = {f"design-md/{slug}/DESIGN.md" for slug in originals} | {"LICENSE"}
        with ZipFile(examples.ARCHIVE) as archive:
            self.assertCountEqual(archive.namelist(), expected)
            self.assertEqual(archive.comment.decode(), examples.SNAPSHOT)
            self.assertEqual(archive.read("LICENSE"), (SKILL / "assets/VoltAgent-LICENSE.txt").read_bytes())
            for path in expected:
                self.assertNotIn(b"getdesign.md/license", archive.read(path))
        with examples.GUIDES.open(encoding="utf-8") as stream:
            guides = list(csv.DictReader(stream, delimiter="\t"))
        self.assertCountEqual([row["slug"] for row in guides],
                              [row["slug"] for row in rows if row["offline"] == "guide"])
        self.assertEqual((len(originals), len(guides)), (84, 50))
        for row in rows:
            with self.subTest(slug=row["slug"]):
                parts = examples.local_sections(row)
                for key in ("layout", "type", "colors", "components"):
                    self.assertTrue(parts[key].strip())
                if row["offline"] == "guide":
                    self.assertTrue(parts["check"].strip())

    @patch.object(examples, "download", side_effect=AssertionError("unexpected network"))
    def test_offline_cli(self, _download):
        for name in ("Linear", "Spotify", "GitHub"):
            status, listing, _ = run_cli("--offline", name, "--sections")
            self.assertEqual(status, 0)
            self.assertIn("layout", listing)
            status, result, _ = run_cli("--offline", name, "--section", "layout")
            self.assertEqual(status, 0)
            self.assertIn("KetchupKit" if name == "GitHub" else "VoltAgent", result)
            self.assertLess(len(result), 1300)
        for args in (("白底", "--section", "colors"), ("Airbnb", "--section", "shapes"),
                     ("Linear", "--section", "colors", "--page", "999"),
                     ("GitHub", "--section", "tokens.colors")):
            with self.subTest(args=args):
                self.assertEqual(run_cli("--offline", *args)[0], 2)
        with patch.object(examples, "ARCHIVE", SKILL / "missing.zip"):
            self.assertEqual(run_cli("--offline", "Linear", "--section", "layout")[0], 2)
            self.assertEqual(run_cli("--offline", "GitHub", "--section", "check")[0], 0)

    def test_section_pages_do_not_cross_boundaries(self):
        parts = examples.local_sections(examples.search("Linear")[0][0])
        self.assertIn("tokens.colors", parts)
        self.assertNotIn("typography:", parts["tokens.colors"])
        body = parts["colors"]
        self.assertGreater(len(body), examples.MAX_CHARS)
        for page in (1, 2):
            status, result, _ = run_cli("--offline", "Linear", "--section", "colors", "--page", str(page))
            self.assertEqual(status, 0)
            self.assertIn(body[(page-1)*examples.MAX_CHARS:page*examples.MAX_CHARS], result)
