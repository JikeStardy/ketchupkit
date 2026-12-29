#!/usr/bin/env python3
"""Temporary, loopback-only Swarm / Zerg monitor. Requires Python 3.9+ on macOS/Linux."""
import argparse
import fcntl
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import select
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time

sys.dont_write_bytecode = True
from codex_feed import Feed, READ_ERRORS
from ledger import Ledger, Invalid, require, label, public_text
from render import render

SCRIPT = str(Path(__file__).resolve())
RUN = re.compile(r"[a-f0-9]{24}")
LIMIT = 1024 * 1024
DEFAULT_KEEP = 30 * 60


def review_fields(value):
    limits = {"conclusion": 160, "revisit": 120}
    require(isinstance(value, dict) and value and value.keys() <= limits.keys(),
            "expected conclusion or revisit")
    return {key: public_text(text, limits[key]) for key, text in value.items()}


def unique_fields(pairs):
    fields = dict(pairs)
    require(len(fields) == len(pairs), "duplicate review field")
    return fields


def duration(raw):
    match = re.fullmatch(r"([0-9]{1,5})([smh]?)", raw.lower())
    require(match, "use seconds, 30m, 1h, or 0")
    value = int(match[1]) * {"": 1, "s": 1, "m": 60, "h": 3600}[match[2]]
    require(value <= 86400, "keep must not exceed 24h")
    return value


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def read_json(stream):
    raw = stream.readline(LIMIT+1)
    require(0 < len(raw) <= LIMIT, "empty or oversized message")
    return json.loads(raw)


def publish(data):
    sys.stdout.buffer.write(encode(data) + b"\n")
    sys.stdout.buffer.flush()


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise Invalid("invalid arguments, see --help")


class Handler(BaseHTTPRequestHandler):
    # No static file server, directory listing, redirects, public mutations, or access logs.
    def log_message(self, *args):
        pass

    def do_GET(self):
        board = self.server.board
        host = board.host
        if (self.headers.get_all("Host") != [host] or
                self.headers.get("Origin", "http://" + host) != "http://" + host):
            return self.reply(403)
        if board.expired():
            return self.reply(410)
        if self.path == board.route:
            return self.reply(200, board.page, "text/html")
        if self.path == board.route + "alive":
            return self.reply(204)
        if self.path == board.route + "state":
            data = board.snapshot()
            return self.reply(410) if data is None else self.reply(200, encode(data), "application/json")
        self.reply(404)

    def reply(self, code, content=b"", mime="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy",
                         "default-src 'none'" if code != 200 or mime != "text/html" else
                         "default-src 'none'; script-src 'nonce-" + self.server.board.nonce +
                         "'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; "
                         "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(content)


class LocalHTTP(ThreadingHTTPServer):
    allow_reuse_address = False
    request_queue_size = 32

    def __init__(self, *args):
        self.slots = threading.BoundedSemaphore(24)
        super().__init__(*args)

    def process_request(self, request, client_address):
        if self.slots.acquire(blocking=False):
            super().process_request(request, client_address)
        else:
            self.shutdown_request(request)

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def server_bind(self):
        socket.socket.bind(self.socket, self.server_address)
        self.server_address = self.socket.getsockname()

    def get_request(self):
        client, peer = super().get_request()
        client.settimeout(3)
        return client, peer

    def handle_error(self, *args):
        pass


def control(run, request):
    require(isinstance(run, str) and RUN.fullmatch(run), "invalid run")
    with socket.socket(socket.AF_UNIX) as client:
        client.settimeout(5)
        client.connect(run)
        client.sendall(encode(request) + b"\n")
        with client.makefile("rb") as reader:
            return read_json(reader)


def private_cwd():
    # Using a relative Unix socket also works with long macOS temporary paths.
    os.umask(0o077)
    root = Path(tempfile.gettempdir()) / ("swarm-panel-" + str(os.getuid()))
    root.mkdir(mode=0o700, exist_ok=True)
    fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    st = os.fstat(fd)
    require(st.st_uid == os.getuid() and not st.st_mode & 0o077, "unsafe runtime directory")
    os.fchdir(fd)
    return fd


def remove_stale(name):
    # An abrupt SIGKILL can leave a socket inode, never a running HTTP server.
    # Only remove an owned socket that refuses a connection. Never signal a PID.
    try:
        st = os.lstat(name)
        if not stat.S_ISSOCK(st.st_mode) or st.st_uid != os.getuid():
            return False
        with socket.socket(socket.AF_UNIX) as probe:
            probe.settimeout(.08)
            try:
                probe.connect(name)
            except ConnectionRefusedError:
                if os.path.samestat(st, os.lstat(name)):
                    os.unlink(name)
                    return True
    except FileNotFoundError:
        return True
    except OSError:
        pass
    return False


def existing(prefix):
    for name in os.listdir("."):
        if not RUN.fullmatch(name):
            continue
        try:
            if not name.startswith(prefix):
                remove_stale(name)
                continue
            if not stat.S_ISSOCK(os.lstat(name).st_mode):
                continue
            try:
                result = control(name, {"cmd": "status"})
            except ConnectionRefusedError:
                remove_stale(name)
                continue
            if result.get("run") == name and result.get("phase") != "replay":
                return result
        except FileNotFoundError:
            continue
    return None


class Board:
    def __init__(self, config):
        self.mode = config["mode"]
        self.title = label(config.get("title") or "子代理协作")
        self.ttl = config["ttl"]
        self.idle = config["idle"]
        self.keep = config.get("keep", DEFAULT_KEEP)
        require(0 <= self.keep <= 86400, "invalid retention")
        self.frozen = None
        self.final_info = None
        require(1 <= self.ttl <= 86400 and 1 <= self.idle <= 86400, "invalid timeout")
        self.book = Ledger(config["plan"])
        self.feed = None
        if not config["manual"]:
            try:
                self.feed = Feed(self.book)
            except READ_ERRORS:
                pass
        self.source = "codex" if self.feed else "manual"
        self.fallback = not config["manual"] and not self.feed
        self.prefix = secrets.token_hex(6)
        if self.feed:
            identity = self.feed.thread + ":" + self.feed.turn
            self.prefix = hashlib.sha256(identity.encode()).hexdigest()[:12]
        self.run = self.prefix + secrets.token_hex(6)
        self.nonce = secrets.token_urlsafe(24)
        self.route = "/" + secrets.token_urlsafe(24) + "/"
        self.page = render(self.nonce).encode()
        self.lock = threading.Lock()
        self.stop = False

    def remaining(self):
        # An absolute cutoff covers suspend/resume. A monotonic cutoff also
        # prevents a backwards clock adjustment from extending the lease.
        return min(self.deadline - time.monotonic(), self.frozen["expiresAt"]/1000 - time.time())

    def expired(self):
        return self.stop or (self.frozen is not None and self.remaining() <= 0)

    def live_state(self):
        return dict(mode=self.mode, title=self.title, source=self.source,
                    degraded=self.fallback or bool(self.feed and self.feed.degraded),
                    limited=self.book.limited, now=self.book.now(), phase="live",
                    keepSeconds=self.keep, seq=len(self.book.events), events=list(self.book.events))

    def snapshot(self):
        with self.lock:
            if self.expired():
                return None
            return self.frozen or self.live_state()

    def info(self):
        if self.final_info:
            return self.final_info
        return dict(run=self.run, mode=self.mode, url="http://" + self.host + self.route,
                    phase="live", keepSeconds=self.keep,
                    source=self.source, degraded=self.fallback or bool(self.feed and self.feed.degraded),
                    seq=len(self.book.events), active=len(self.book.active),
                    tasks={k: v["state"] for k, v in self.book.tasks.items()})

    def seal(self, reason, review=None):
        # Single writer, called with self.lock held. Keep the original route,
        # freeze playback time once and discard private worker/feed references.
        if self.frozen:
            return self.final_info
        require(reason in ("complete", "failed"), "invalid result")
        require(not self.book.active, "agents still active")
        if reason == "complete":
            require(all(t["state"] == "accept" for t in self.book.tasks.values()),
                    "review unfinished tasks before sealing")
        if not self.keep:
            self.stop = True
            return dict(closed=True, phase="closed", reason=reason)
        self.deadline = time.monotonic() + self.keep
        expires = int((time.time() + self.keep) * 1000)
        fields = dict(phase="replay", reason=reason, expiresAt=expires)
        self.final_info = self.info()
        self.final_info.update(fields, closed=False,
                               expiresLocal=time.strftime("%Y-%m-%d %H:%M:%S %z", time.localtime(expires / 1000)))
        self.frozen = {**self.live_state(), **fields, **(review or {})}
        self.feed = self.book = None
        return self.final_info

    def command(self, conn):
        conn.settimeout(2)
        try:
            with conn.makefile("rb") as infile:
                data = read_json(infile)
            cmd = data["cmd"]
            require(not self.expired(), "dashboard expired")
            if cmd == "finish":
                self.stop = True
                result = dict(closed=True, reason=data["reason"])
            elif cmd == "seal":
                with self.lock:
                    review = review_fields(data["review"]) if "review" in data else None
                    result = self.seal(data["reason"], review)
            elif cmd == "emit":
                with self.lock:
                    require(not self.frozen, "replay is read-only")
                    self.book.batch(data["data"])
                result = dict(updated=True, seq=len(self.book.events))
            elif cmd == "capabilities":
                result = dict(review=True)
            elif cmd == "status":
                result = self.info()
            else:
                raise Invalid("unknown command")
        except Invalid as exc:
            result = dict(error=str(exc))
        except (ValueError, KeyError, TypeError, RecursionError):
            result = dict(error="invalid payload")
        conn.sendall(encode(result) + b"\n")

    def halt(self, *_):
        self.stop = True

    def loop(self, channel):
        deadline = self.book.epoch + self.ttl
        while not self.expired():
            if self.frozen:
                timeout = max(0, min(1, self.remaining()))
            else:
                if time.monotonic() >= deadline:
                    break
                if self.feed:
                    with self.lock:
                        end = self.feed.poll(self.book)
                        if end:
                            # A fully reviewed parent can finish just before its
                            # explicit seal. Never infer completion from zero activity.
                            if (end == "task_complete" and self.book.tasks and
                                    not self.book.active and all(t["state"] == "accept"
                                                               for t in self.book.tasks.values())):
                                self.seal("complete")
                                continue
                            break
                last = max(self.book.touched, self.feed.last_seen if self.feed else 0)
                if time.monotonic() - last >= self.idle:
                    break
                timeout = .25
            if select.select([channel], [], [], timeout)[0]:
                try:
                    with channel.accept()[0] as conn:
                        self.command(conn)
                except OSError:
                    continue

    def serve(self, rootfd):
        for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            signal.signal(sig, self.halt)
        fcntl.flock(rootfd, fcntl.LOCK_EX)
        prior = existing(self.prefix)
        if prior:
            require(prior["mode"] == self.mode, "another board owns this turn")
            publish(prior)
            return
        with socket.socket(socket.AF_UNIX) as channel, LocalHTTP(("127.0.0.1", 0), Handler) as http:
            http.board = self
            self.host = "127.0.0.1:" + str(http.server_address[1])
            thread = None
            channel.bind(self.run)
            try:
                channel.listen(64)
                fcntl.flock(rootfd, fcntl.LOCK_UN)
                thread = threading.Thread(target=http.serve_forever, args=(.05,), daemon=True)
                thread.start()
                publish(self.info())
                sys.stdout.close()
                self.loop(channel)
            finally:
                # Retire the control endpoint before the HTTP port disappears.
                # Otherwise a client can see a closed port but a stale socket.
                try:
                    Path(self.run).unlink(missing_ok=True)
                finally:
                    if thread and thread.is_alive():
                        http.shutdown()


def start(config):
    # No title, labels, control data or URL on the daemon's command line.
    child = subprocess.Popen([sys.executable, "-B", SCRIPT, "_serve"],
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                             stderr=subprocess.DEVNULL, start_new_session=True, close_fds=True)
    try:
        child.stdin.write(encode(config) + b"\n")
        child.stdin.close()
        require(select.select([child.stdout], [], [], 10)[0], "dashboard startup timed out")
        return read_json(child.stdout)
    except (OSError, ValueError):
        child.terminate()
        child.wait(timeout=5)
        raise
    finally:
        child.stdout.close()


def main():
    if sys.argv[1:] == ["_serve"]:
        config = read_json(sys.stdin.buffer)
        sys.stdin.close()
        board = Board(config)
        board.serve(private_cwd())
        return None
    parser = Parser(description=__doc__)
    commands = parser.add_subparsers(dest="cmd", required=True)
    new = commands.add_parser("start")
    new.add_argument("--mode", required=True, choices=("swarm", "zerg"))
    new.add_argument("--title")
    new.add_argument("--manual", action="store_true")
    new.add_argument("--ttl", type=int, default=43200)
    new.add_argument("--idle", type=int, default=1800)
    new.add_argument("--keep", type=duration, default=DEFAULT_KEEP,
                     help="read-only replay after seal (default: 30m, max: 24h, 0 disables)")
    new.add_argument("--plan", choices=["-"])
    for verb in ("status", "emit", "seal", "finish"):
        sub = commands.add_parser(verb)
        sub.add_argument("run")
        if verb == "seal":
            sub.add_argument("--review", choices=("-",), help="read public replay summary as JSON from stdin")
            sub.add_argument("--reason", choices=("complete", "failed"), default="complete")
        if verb == "finish":
            sub.add_argument("--reason", choices=("complete", "failed", "cancelled"), default="complete")
    args = vars(parser.parse_args())
    cmd = args["cmd"]
    if cmd == "seal" and args.pop("review"):
        raw = sys.stdin.buffer.read(LIMIT // 2 + 1)
        require(len(raw) <= LIMIT // 2, "input too large")
        args["review"] = review_fields(json.loads(raw, object_pairs_hook=unique_fields))
    elif cmd == "emit" or args.get("plan"):
        raw = sys.stdin.buffer.read(LIMIT + 1)
        require(len(raw) <= LIMIT // 2, "input too large")
        args["data" if cmd == "emit" else "plan"] = json.loads(raw)
    if cmd == "start":
        if args["plan"] is None:
            args["plan"] = []
        return start(args)
    run = args.pop("run")
    require(RUN.fullmatch(run), "invalid run")
    os.close(private_cwd())
    try:
        if "review" in args:
            capabilities = control(run, {"cmd": "capabilities"})
            if capabilities.get("review") is not True:
                return dict(error="this dashboard does not support --review; retry without it to seal without a summary")
        reply = control(run, args)
    except (FileNotFoundError, ConnectionError, Invalid):
        if cmd != "finish":
            raise Invalid("dashboard not running") from None
        # Another finisher can close the socket while this request is queued.
        remove_stale(run)
        reply = dict(closed=True, reason="already closed")
    if cmd == "finish" or (cmd == "seal" and reply.get("closed")):
        until = time.monotonic() + 4
        while os.path.lexists(run) and time.monotonic() < until:
            time.sleep(.04)
        require(not os.path.lexists(run), "shutdown pending")
    return reply


if __name__ == "__main__":
    try:
        response = main()
    except Invalid as error:
        response = dict(error=str(error))
    except (OSError, ValueError, OverflowError, RecursionError, subprocess.SubprocessError):
        response = dict(error="dashboard unavailable or invalid input")
    if response and not sys.stdout.closed:
        publish(response)
        sys.exit(int("error" in response))
