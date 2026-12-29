import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from ledger import Invalid, Ledger


class OriginTests(unittest.TestCase):
    def test_origin_does_not_wait_for_source(self):
        book = Ledger([dict(id="T01", agent="private"),
                       dict(id="T02", origin="T01", direction="补查边界")])
        self.assertNotIn("origin", book.events[0])
        self.assertEqual(book.events[1], dict(seq=2, ms=book.events[1]["ms"], type="plan",
                                             task="T02", name="T02", deps=[], origin="T01",
                                             direction="补查边界"))
        book.batch([dict(type=action, task="T02", agent="bob")
                    for action in ("start", "return", "accept")])
        self.assertEqual(book.tasks["T01"]["state"], "plan")

    def test_dynamic_origin_preserves_explicit_dependencies(self):
        book = Ledger([dict(id="T01")])
        book.batch([dict(type="plan", task="T02", origin="T01"),
                    dict(type="plan", task="T03", origin="T02", deps=["T01"])])
        self.assertEqual(book.events[-1]["origin"], "T02")
        self.assertEqual(book.tasks["T03"]["deps"], ["T01"])
        with self.assertRaisesRegex(Invalid, "prerequisites"):
            book.batch(dict(type="start", task="T03", agent="bob"))

    def test_invalid_origins_roll_back_batch(self):
        book = Ledger([dict(id="T01")])
        before = copy.deepcopy(vars(book))
        for origin in (None, False, 1, ["T01"], {"id": "T01"}, " T01", "T03", "T04", "T99"):
            with self.subTest(origin=origin), self.assertRaises(Invalid):
                book.batch([dict(type="plan", task="T02", origin="T01"),
                            dict(type="plan", task="T03", origin=origin),
                            dict(type="plan", task="T04")])
            self.assertEqual(vars(book), before)

    def test_initial_origin_requires_previous_row(self):
        with self.assertRaises(Invalid):
            Ledger([dict(id="T01", origin="T02"), dict(id="T02")])
