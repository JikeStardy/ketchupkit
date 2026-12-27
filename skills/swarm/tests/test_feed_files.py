"""Synthetic rollout file boundaries. Never read the host's Codex home."""
import os
import sys
import unittest
from unittest.mock import patch

if __package__:
    from . import test_codex as fixture
else:
    import test_codex as fixture

sys.path.insert(0, str(fixture.CLI.parent))
from codex_feed import Feed, LIMIT, Tail
from ledger import Invalid, Ledger
sys.path.pop(0)


class FilesTest(fixture.CodexTest):
    test_same_turn_reuse_and_completion = None
    test_parent_abort = None

    def setUp(self):
        super().setUp()
        env = patch.dict(os.environ, self.env, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.book = Ledger([dict(id="T01", name="检查", agent="sample_worker")])
        self.path = self.sessions / f"rollout-{self.parent}.jsonl"

    def test_continued_rollout(self):
        path = self.path.with_name("rollout-2026-12-27T15-47-42-" + self.parent + "_" +
                                   fixture.uid() + ".jsonl")
        self.path.rename(path)
        with self.db:
            self.db.execute("UPDATE threads SET rollout_path=? WHERE id=?", (str(path), self.parent))
        feed = Feed(self.book)
        self.assertEqual(feed.turn, self.root_turn)
        self.assertIsNone(feed.poll(self.book))

    def test_unsafe_files(self):
        original = self.path.with_suffix(".saved")
        self.path.rename(original)
        self.path.symlink_to(original)
        with self.assertRaises((OSError, Invalid)):
            Feed(self.book)
        self.path.unlink()
        os.mkfifo(self.path)
        with self.assertRaises(Invalid):
            Feed(self.book)

    def test_parent_replacement_before_first_poll(self):
        feed = Feed(self.book)
        replacement = self.path.with_suffix(".new")
        replacement.write_bytes(self.path.read_bytes())
        replacement.replace(self.path)
        self.assertEqual(feed.poll(self.book), "detached")

    def test_selected_children_only(self):
        for path in ("/root/extra", "/root/nested/sample_worker", "/other/sample_worker"):
            self.thread(fixture.uid(), path, fixture.uid(), self.parent)
        child = fixture.uid()
        self.thread(child, "/root/sample_worker", fixture.uid(), self.parent)
        feed = Feed(self.book)
        self.assertEqual(list(feed.children), [child])
        path = self.sessions / f"rollout-{child}.jsonl"
        path.rename(path.with_suffix(".old"))
        self.thread(fixture.uid(), "/root/extra", fixture.uid(), self.parent)
        self.event(child, "task_started", fixture.uid())
        feed.poll(self.book)
        feed.poll(self.book)
        self.assertEqual(list(feed.children), [child])
        self.assertFalse(self.book.active)

    def test_large_records(self):
        feed = Feed(self.book)
        child, turn = fixture.uid(), fixture.uid()
        self.thread(child, "/root/sample_worker", turn, self.parent)
        secret = 'PRIVATE_ARGUMENT"\\中' * 40000
        self.record(child, "response_item", type="function_call", arguments=secret, call_id="a")
        self.record(child, "response_item", type="message", content=[dict(text=secret)],
                    role="assistant", phase="commentary")
        self.record(child, "event_msg", type="task_complete", last_agent_message=secret,
                    turn_id=turn, root_turn_id=self.root_turn)
        feed.poll(self.book)
        feed.poll(self.book)
        self.assertEqual([r.get("kind") for r in self.book.events],
                         [None, None, "tool", "message", None])
        self.assertEqual(self.book.events[-1]["type"], "return")
        self.assertNotIn("PRIVATE_ARGUMENT", repr(self.book.events))
        self.record(self.parent, "event_msg", type="task_complete", last_agent_message=secret,
                    turn_id=self.root_turn)
        self.assertEqual(feed.poll(self.book), "task_complete")
        with self.assertRaises(Invalid):
            Feed(self.book)

    def test_partial_long_record(self):
        tail = Tail(self.path.resolve(), self.path.stat().st_size)
        with self.path.open("ab") as stream:
            stream.write(b'{"type":"response_item","payload":{"type":"function_call","arguments":"')
            stream.write(b"x" * (3 * LIMIT) + b"\\")
        self.assertFalse(list(tail.poll()))
        self.assertLessEqual(len(tail.partial.data), LIMIT)
        with self.path.open("ab") as stream:
            stream.write(b'"inside","call_id":"ok"}}\n')
        self.assertEqual(list(tail.poll()), [("tool", "ok", None, 0)])
