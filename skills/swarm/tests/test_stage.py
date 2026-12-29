"""Coordinator stage snapshots share the public task timeline."""
import copy
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ledger import Invalid, Ledger


STAGE = dict(type="stage", name="接口集成", reason="共享文件由主代理合并", next="接口冻结后复查兼容性")


class Stage(unittest.TestCase):
    def test_taskless_projection_and_limits(self):
        book = Ledger([])
        book.batch(dict(type="stage", name="  初查  "))
        self.assertEqual(book.events[0], dict(type="stage", name="初查", seq=1, ms=book.events[0]["ms"]))
        book.batch(dict(STAGE, name="名"*32, reason="因"*80, next="查"*80))
        self.assertEqual(book.tasks, {})
        self.assertFalse(book.limited)

    def test_order_and_review_across_native_and_manual_events(self):
        book = Ledger([dict(id="T01", agent="worker")])
        book.apply(dict(type="start", agent="worker"), native=True)
        before = copy.deepcopy((book.tasks, book.active, book.agents))
        with patch.object(book, "now", return_value=10):
            book.batch(STAGE)
            self.assertEqual((book.tasks, book.active, book.agents), before)
            book.apply(dict(type="return", agent="worker"), native=True)
            book.batch([dict(type="stage", name="复核"),
                        dict(type="accept", task="T01", summary="通过", contribution="verification",
                             decision="adopted", reason="兼容性已验证")])
        self.assertEqual(book.events[2:], [
            dict(STAGE, seq=3, ms=10),
            dict(type="return", task="T01", agent="A01", seq=4, ms=10),
            dict(type="stage", name="复核", seq=5, ms=10),
            dict(type="accept", task="T01", agent="A01", seq=6, ms=10, summary="通过",
                 contribution="verification", decision="adopted", reason="兼容性已验证")])
        self.assertEqual(book.tasks["T01"]["reason"], "兼容性已验证")

    def test_strict_fields_and_atomicity(self):
        book = Ledger([])
        with self.assertRaises(Invalid):
            book.apply(STAGE, native=True)
        before = copy.deepcopy(vars(book))
        for bad in [dict(type="stage"), dict(type="stage", name="a", reason="b"),
                    dict(type="stage", name="a", next="b"), dict(STAGE, task=None),
                    dict(STAGE, agent="worker"), dict(STAGE, summary="摘要"),
                    dict(STAGE, extra="x"), dict(type="start", agent="worker", next="x")]:
            with self.subTest(bad=bad), self.assertRaises(Invalid):
                book.batch([STAGE, dict(type="start", agent="worker"), bad])
            self.assertEqual(vars(book), before)

    def test_activity_budget_excludes_stages(self):
        book = Ledger([])
        book.batch(dict(type="start", agent="worker"))
        book.events.extend([book.events[-1]] * 19997)
        book.batch([STAGE, dict(type="activity", agent="worker")])
        self.assertEqual(book.events[-1]["type"], "activity")
        self.assertFalse(book.limited)
        book.batch(dict(type="activity", agent="worker"))
        self.assertTrue(book.limited)

    def test_only_adjacent_identical_snapshots_collapse(self):
        book = Ledger([])
        book.batch([STAGE, STAGE, dict(type="start", agent="worker"), STAGE])
        book.batch([STAGE, dict(STAGE, next="复查"), dict(STAGE, name="接口集成", reason="复查"),
                    dict(type="stage", name=STAGE["name"]), STAGE])
        self.assertEqual([event["type"] for event in book.events], ["stage", "plan", "start"] + ["stage"]*5)
        self.assertEqual(book.stage_count, 6)

    def test_stage_limit_rolls_back_and_allows_task_retry(self):
        book = Ledger([dict(id="T01")])
        book.batch([dict(type="stage", name=str(i)) for i in range(2000)])
        book.batch(dict(type="stage", name="1999"))
        rows = [dict(type="start", agent="worker"), dict(type="activity", agent="worker"),
                dict(type="return", task="T01"), dict(type="accept", task="T01")]
        with self.assertRaisesRegex(Invalid, "2000"):
            book.batch([*rows, STAGE])
        self.assertEqual(len(book.events), 2001)
        self.assertEqual(book.tasks["T01"]["state"], "plan")
        book.batch(rows)
        self.assertEqual(book.events[-1]["seq"], 2005)
        self.assertEqual(book.tasks["T01"]["state"], "accept")

    def test_public_fields(self):
        book = Ledger([])
        for field, limit in (("name", 32), ("reason", 80), ("next", 80)):
            for value in (" ", None, 1, "a\nb", "字"*(limit+1), "src/file", "example.org", "token=123"):
                with self.subTest(field=field, value=value), self.assertRaises(Invalid):
                    book.batch({**STAGE, field: value})
        self.assertEqual(book.events, [])
