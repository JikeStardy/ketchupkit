"""Best-effort, read-only adapter for local Codex rollouts, scoped to one parent turn."""
import json
import os
import re
import sqlite3
import stat
import time
from contextlib import closing, contextmanager
from datetime import datetime
from pathlib import Path

from ledger import Invalid, require

END = {"task_complete": "return", "turn_aborted": "cancel",
       "task_failed": "fail", "turn_cancelled": "cancel"}
LIMIT = 256 * 1024
READ_ERRORS = (OSError, ValueError, sqlite3.Error, OverflowError)


def event(line):
    # Never return a raw record, argument, output, or message, even for debugging.
    if not line or len(line) > LIMIT or b'"type"' not in line[:160]:
        return None
    try:
        doc = json.loads(line)
        outer = doc.get("type")
        payload = doc.get("payload")
        kind = payload.get("type")
        if outer == "response_item":
            if kind in ("function_call", "custom_tool_call"):
                return ("tool", payload.get("call_id"), None, 0)
            if kind == "message" and payload.get("role") == "assistant" and payload.get("phase") == "commentary":
                return ("message", payload.get("id"), None, 0)
        if outer == "event_msg" and (kind in END or kind == "task_started"):
            when = datetime.fromisoformat(doc["timestamp"].replace("Z", "+00:00"))
            return kind, payload.get("turn_id"), payload.get("root_turn_id"), when.timestamp()
    except (ValueError, AttributeError, KeyError, TypeError, RecursionError, OverflowError):
        pass
    return None


@contextmanager
def rollout(path):
    # Refuse links in every component, including a directory swapped after discovery.
    fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY)
    try:
        for part in path.parts[1:-1]:
            parent = fd
            fd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
            os.close(parent)
        with os.fdopen(os.open(path.name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW,
                               dir_fd=fd), "rb") as stream:
            st = os.fstat(stream.fileno())
            require(stat.S_ISREG(st.st_mode) and st.st_uid == os.getuid(), "unsafe rollout")
            yield stream, st
    finally:
        os.close(fd)


class Compact:
    """Keep JSON structure and short fields while skipping long strings across chunks."""
    def __init__(self):
        self.data = bytearray()
        self.inside = self.escape = False
        self.start = 0

    def add(self, chunk):
        # Locate only unescaped quotes. A chunk can end halfway through an escape.
        offset = int(self.escape)
        pos = 0
        self.escape = False
        for match in re.finditer(rb'\\.|"|\\$', chunk[offset:]):
            if match[0] == b'\\':
                self.escape = True
            if match[0] != b'"':
                continue
            end = offset + match.start()
            if self.inside and len(self.data) - self.start + end - pos > 4096:
                del self.data[self.start:]
            else:
                self.data.extend(chunk[pos:end])
            self.data.append(34)
            self.inside = not self.inside
            self.start = len(self.data)
            pos = end + 1
            if len(self.data) > LIMIT:
                return
        chunk = chunk[pos:]
        if self.inside and len(self.data) - self.start + len(chunk) > 4096:
            del self.data[self.start:]
        else:
            self.data.extend(chunk)


def parent_turn(source):
    # Find line boundaries backwards, then decode large lifecycle rows forwards.
    pos = end = original = source.seek(0, 2)
    while pos:
        size = min(pos, LIMIT)
        pos -= size
        source.seek(pos)
        chunk = source.read(size)
        require(len(chunk) == size, "rollout truncated")
        indices = [m.start() for m in re.finditer(b"\n", chunk)]
        if not pos:
            indices.insert(0, -1)
        for index in reversed(indices):
            start = pos + index + 1
            if start < end:
                source.seek(start)
                line = source.read(min(LIMIT, end - start))
                if b'"event_msg"' in line[:170]:
                    if end - start > LIMIT:
                        compact = Compact()
                        compact.add(line)
                        while source.tell() < end:
                            part = source.read(min(LIMIT, end - source.tell()))
                            require(part, "rollout truncated")
                            compact.add(part)
                            if len(compact.data) > LIMIT:
                                break
                        line = compact.data
                    row = event(line)
                    if row and row[0] == "task_started" and row[1]:
                        return row[1], original
                    if row and row[0] in END:
                        raise Invalid("no open parent turn")
            end = start - 1
    raise Invalid("missing parent turn")


class Tail:
    def __init__(self, path, offset=0, device=None):
        self.path = path
        self.offset = offset
        self.device = device
        self.partial = None

    def poll(self):
        with rollout(self.path) as (f, st):
            ident = (st.st_dev, st.st_ino)
            require(self.device in (None, ident) and st.st_size >= self.offset, "rollout changed")
            self.device = ident
            f.seek(self.offset)
            # Bound work per poll so one busy rollout cannot starve shutdown.
            stop = min(st.st_size, self.offset + 8 * LIMIT)
            for _ in range(1024):
                if self.offset >= stop:
                    break
                line = f.readline(min(LIMIT, stop - self.offset))
                if not line:
                    break
                self.offset = f.tell()
                if self.partial is not None or not line.endswith(b"\n"):
                    if self.partial is None:
                        self.partial = Compact()
                    if len(self.partial.data) <= LIMIT:
                        self.partial.add(line)
                    if not line.endswith(b"\n"):
                        continue
                    line = self.partial.data
                    self.partial = None
                row = event(line)
                if row:
                    yield row


class Child:
    def __init__(self, tail, worker, model, effort):
        self.tail = tail
        self.worker = worker
        self.model = model
        self.effort = effort
        self.turn = self.task = None
        self.turns = set()
        self.ids = set()

    def update(self, row, source, book):
        kind, key, root, stamp = row
        if not isinstance(key, (str, type(None))):
            return
        if kind == "task_started":
            if not key or key in self.turns:
                return
            if root != source.turn or stamp < source.since:
                self.turn = None
                return
            self.turns.add(key)
            if self.turn and book.active.get(self.worker) == self.task:
                book.apply(dict(type="cancel", agent=self.worker))
            self.task = book.apply(dict(type="start", agent=self.worker,
                                        model=self.model, effort=self.effort), native=True)
            self.turn = key
            self.ids.clear()
        elif self.turn and kind in END:
            if key != self.turn or (root and root != source.turn):
                return
            if book.active.get(self.worker) == self.task:
                book.apply(dict(type=END[kind], agent=self.worker, task=self.task))
            self.turn = None
        elif self.turn and kind in ("tool", "message") and book.active.get(self.worker) == self.task:
            if key and key in self.ids:
                return
            if key:
                self.ids.add(key)
            book.apply(dict(type="activity", agent=self.worker, kind=kind))


class Feed:
    QUERY = ("SELECT t.id,t.rollout_path,t.agent_path,t.model,t.reasoning_effort "
             "FROM threads t JOIN thread_spawn_edges e ON e.child_thread_id=t.id "
             "WHERE e.parent_thread_id=? AND t.agent_path IS NOT NULL")

    def __init__(self, book=None):
        self.since = time.time()
        self.thread = os.environ.get("CODEX_THREAD_ID", "")
        require(re.fullmatch(r"[0-9a-fA-F-]{36}", self.thread), "missing thread")
        home = Path(os.environ.get("CODEX_HOME") or Path.home()/".codex").absolute()
        self.raw_sessions = home/"sessions"
        home = home.resolve()
        self.sessions = home/"sessions"
        self.uri = (home/"state_5.sqlite").as_uri() + "?mode=ro"
        with closing(self.connect()) as db:
            parent = db.execute("SELECT rollout_path FROM threads WHERE id=?", (self.thread,)).fetchone()
            require(parent and parent[0])
            path = self.safe_path(parent[0], self.thread)
            with rollout(path) as (stream, st):
                self.turn, offset = parent_turn(stream)
                self.parent = Tail(path, offset, (st.st_dev, st.st_ino))
            self.children = {}
            self.owners = {t["owner"] for t in book.tasks.values()} if book and book.scoped else None
            for key, raw, worker, model, effort in self.selected(db):
                try:
                    path = self.safe_path(raw, key)
                    with rollout(path) as (_, st):
                        tail = Tail(path, st.st_size, (st.st_dev, st.st_ino))
                    self.children[key] = Child(tail, worker, model, effort)
                except READ_ERRORS:
                    continue
        self.degraded = False
        self.last_seen = 0
        self.last_query = -1

    def safe_path(self, raw, key):
        require(isinstance(raw, str) and isinstance(key, str) and re.fullmatch(r"[0-9a-fA-F-]{36}", key))
        path = Path(raw)
        require(path.is_absolute() and ".." not in path.parts)
        if self.raw_sessions in path.parents:
            path = self.sessions / path.relative_to(self.raw_sessions)
        # Continued desktop sessions append a rollout UUID after the thread UUID.
        expected = r"rollout-(?:[0-9T:-]+-)?" + re.escape(key) + r"(?:_[0-9a-fA-F-]{36})?"
        require(path.suffix == ".jsonl" and re.fullmatch(expected, path.stem) and
                self.sessions in path.parents)
        return path

    def connect(self):
        return sqlite3.connect(self.uri, uri=True, timeout=.08)

    def selected(self, db):
        for key, raw, name, model, effort in db.execute(self.QUERY, (self.thread,)):
            if key in self.children or not isinstance(name, str):
                continue
            match = re.fullmatch(r"/root/([A-Za-z0-9_.-]{1,96})", name)
            if match and (self.owners is None or match[1] in self.owners):
                yield key, raw, match[1], model, effort

    def discover(self, book):
        if book.scoped:
            self.owners = {t["owner"] for t in book.tasks.values()}
        with closing(self.connect()) as db:
            for key, raw, worker, model, effort in self.selected(db):
                try:
                    path = self.safe_path(raw, key)
                    self.children[key] = Child(Tail(path), worker, model, effort)
                except READ_ERRORS:
                    continue

    def poll(self, book):
        now = time.monotonic()
        try:
            offset = self.parent.offset
            for kind, key, _, _ in self.parent.poll():
                if kind == "task_started" and key != self.turn:
                    return "new-turn"
                if kind in END and (key == self.turn or not key):
                    return kind
            if offset != self.parent.offset:
                self.last_seen = now
        except READ_ERRORS:
            # Parent no longer owns this handle. Never track a replacement file.
            return "detached"
        if now - self.last_query >= .55:
            self.last_query = now
            try:
                self.discover(book)
                self.degraded = False
            except READ_ERRORS:
                self.degraded = True
        for child in self.children.values():
            try:
                for row in child.tail.poll():
                    child.update(row, self, book)
            except READ_ERRORS:
                if child.turn:
                    self.degraded = True
        return None
