"""Single-writer, in-memory event log. Only the explicit public projection leaves it."""
import copy
import re
import time
from graphlib import TopologicalSorter


class Invalid(ValueError):
    pass


def require(condition, message="invalid event"):
    if not condition:
        raise Invalid(message)


def label(value):
    require(isinstance(value, str) and 0 < len(value.strip()) <= 64 and
            value.isprintable(), "expected a short display label")
    return value.strip()


PURPOSES = ("execute", "batch", "explore", "verify")
CONTRIBUTIONS = ("evidence", "alternative", "counterexample", "verification",
                 "delivery", "duplicate", "gap")
DECISIONS = ("adopted", "rejected", "reserved", "merged")
REVIEW = {"contribution", "decision", "reason"}


def public_text(value, limit, *, legacy=False):
    require(isinstance(value, str) and value.isprintable() and
            0 < len(value.strip()) <= limit, "expected short one-line text")
    # Catch common leaks without blocking counts such as 11/12. The caller
    # must still supply a public label, never a transcript or tool output.
    if not legacy:
        require(not re.search(r"(?i)(?<!\d)/|/(?!\d)|[a-z0-9-]+\.[a-z]{2,}(?![a-z])",
                              value), "omit paths and URLs")
    require(not re.search(
        r"(?i)\\|://|(?:^|[\s(（])(?:~?/[\w.~-]|[a-z]:/)|/(?:users|home|private|var|tmp)/|"
        r"(?:www\.|mailto:|file:|https?:)|[\w.+-]+@[\w-]+\.|"
        r"\b(?:bearer|basic)\s+|(?:api[_ -]?key|password|passwd|token|secret|"
        r"authorization|密码|密钥|令牌)(?:\s*[:=：]|\s+[a-z0-9_-]{6,})|"
        r"(?:sk-|gh[pousr]_|github_pat_|AKIA)[\w-]{8,}",
        value), "omit paths, URLs and credentials")
    return value.strip()


def result_text(value):
    return public_text(value, 160, legacy=True)


def agent_key(value):
    require(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_.-]{1,96}", value),
            "expected a short agent identifier")
    return value


def task_id(value):
    require(isinstance(value, str) and re.fullmatch(r"T[0-9]{2,6}", value),
            "expected task id like T01")
    return value


class Ledger:
    def __init__(self, plan):
        self.epoch = self.touched = time.monotonic()
        self.tasks = {}
        self.agents = {}
        self.active = {}
        self.events = []
        self.stage_count = 0
        self.limited = False
        self.plan(plan)
        self.scoped = bool(self.tasks) and all(t["owner"] for t in self.tasks.values())

    def now(self):
        return int((time.monotonic() - self.epoch) * 1000)

    def record(self, action, tid, worker=None, **fields):
        self.touched = time.monotonic()
        if tid is not None:
            fields["task"] = tid
        if worker:
            fields["agent"] = self.agents[worker]
        self.events.append(dict(seq=len(self.events) + 1, ms=self.now(),
                                type=action, **fields))

    def plan(self, rows):
        require(isinstance(rows, list) and len(rows) + len(self.tasks) <= 2000,
                "expected a list of up to 2000 tasks")
        for row in rows:
            require(isinstance(row, dict) and not set(row) - {"id", "name", "deps", "origin", "agent", "purpose", "direction"})
            tid = task_id(row.get("id"))
            require(tid not in self.tasks, "duplicate task")
            deps = row.get("deps", [])
            require(isinstance(deps, list) and len(deps) <= 100)
            deps = [task_id(x) for x in deps]
            require(len(set(deps)) == len(deps), "duplicate dependency")
            owner = agent_key(row["agent"]) if "agent" in row else ""
            fields = {}
            if "origin" in row:
                origin = task_id(row["origin"])
                require(origin in self.tasks, "origin must name a previously registered task")
                fields["origin"] = origin
            if "purpose" in row:
                require(row["purpose"] in PURPOSES, "invalid purpose")
                fields["purpose"] = row["purpose"]
            if "direction" in row:
                fields["direction"] = public_text(row["direction"], 64)
            name = label(row.get("name", tid))
            self.tasks[tid] = dict(owner=owner, deps=deps, state="plan", worker="", **fields)
            self.record("plan", tid, name=name, deps=deps, **fields)
        graph = {k: v["deps"] for k, v in self.tasks.items()}
        require(all(d in graph for deps in graph.values() for d in deps), "unknown dependency")
        try:
            TopologicalSorter(graph).prepare()
        except ValueError:
            raise Invalid("dependency cycle") from None

    def batch(self, rows):
        # Keep already published event objects immutable, even on a failed batch.
        rows = rows if isinstance(rows, list) else [rows]
        require(0 < len(rows) <= 2000, "empty or oversized batch")
        draft = copy.copy(self)
        draft.tasks = copy.deepcopy(self.tasks)
        draft.agents, draft.active, draft.events = self.agents.copy(), self.active.copy(), self.events[:]
        for row in rows:
            draft.apply(row)
        self.__dict__.update(draft.__dict__)

    def choose(self, worker, native=False):
        blocked = None
        for owner in (worker, ""):
            for key, task in self.tasks.items():
                if task["owner"] == owner and task["state"] in ("plan", "ready"):
                    if all(self.tasks[d]["state"] == "accept" for d in task["deps"]):
                        return key
                    blocked = blocked or key
            if native and owner and blocked:
                return blocked
        require(native or not blocked, "prerequisites not accepted")
        return None

    def apply(self, row, native=False):
        require(isinstance(row, dict))
        action = row.get("type")
        if action == "stage":
            require(not native and set(row) in ({"type", "name"}, {"type", "name", "reason", "next"}),
                    "expected coordinator stage with optional reason and next together")
            fields = {"name": public_text(row["name"], 32)}
            if "reason" in row:
                fields.update(reason=public_text(row["reason"], 80),
                              next=public_text(row["next"], 80))
            last = self.events[-1] if self.events else {}
            if last.get("type") == "stage" and all(
                    last.get(key) == fields.get(key) for key in ("name", "reason", "next")):
                return
            require(self.stage_count < 2000, "stage limit of 2000 reached, retry without stage events")
            self.record(action, None, **fields)
            self.stage_count += 1
            return
        if action == "plan":
            require("id" not in row and not native, "expected coordinator task id")
            self.plan([{**{k: v for k, v in row.items() if k not in ("task", "type")},
                        "id": row.get("task")}])
            return
        require(not set(row) - {"type", "task", "agent", "name", "model", "effort", "kind", "summary"} - REVIEW)
        result = {}
        if "summary" in row:
            require(not native and action in ("accept", "fail"), "result requires a review")
            result["summary"] = (public_text(row["summary"], 160) if REVIEW.intersection(row)
                                 else result_text(row["summary"]))
        if REVIEW.intersection(row):
            require(not native and action == "accept" and "summary" in result
                    and REVIEW.issubset(row), "expected complete coordinator review")
            require(row["contribution"] in CONTRIBUTIONS and row["decision"] in DECISIONS,
                    "invalid review category")
            result.update(contribution=row["contribution"], decision=row["decision"],
                          reason=public_text(row["reason"], 120))
        worker = agent_key(row["agent"]) if "agent" in row else None
        tid = task_id(row["task"]) if "task" in row else self.active.get(worker)
        if action == "start":
            require(worker, "start needs agent")
            tid = tid or self.choose(worker, native)
            if not tid:
                n = len(self.tasks) + 1
                while f"T{n:02}" in self.tasks:
                    n += 1
                tid = f"T{n:02}"
            if tid not in self.tasks:
                self.plan([dict(id=tid, agent=worker, name=row.get("name", "子任务 " + tid[1:]))])
            task = self.tasks[tid]
            if self.active.get(worker) == tid:
                return tid
            require(worker not in self.active and task["state"] in ("plan", "ready", "fail", "cancel"),
                    "task or agent already in use")
            if not native:
                require(all(self.tasks[d]["state"] == "accept" for d in task["deps"]),
                        "prerequisites not accepted")
            fields = {}
            for key in ("model", "effort"):
                value = row.get(key)
                if not isinstance(value, str):
                    continue
                if key == "effort" and value in ("minimal","low","medium","high","xhigh","max"):
                    fields[key] = value
                if key == "model" and re.fullmatch(r"(?:gpt|codex|o[1-9]|claude|gemini)[a-zA-Z0-9.+_-]{0,58}", value):
                    fields[key] = value
            self.agents.setdefault(worker, f"A{len(self.agents)+1:02}")
            task.pop("summary", None)
            task.update(state=action, worker=worker, owner=worker)
            self.active[worker] = tid
            self.record(action, tid, worker, **fields)
            return tid

        require(tid in self.tasks, "unknown task")
        task = self.tasks[tid]
        worker = worker or task["worker"] or None
        require(not worker or worker == task["worker"], "wrong assignment")
        state = task["state"]
        if action == "activity":
            require(state == "start", "inactive task")
            kind = row.get("kind", "check")
            require(kind in ("tool", "message", "check"))
            if len(self.events) - self.stage_count < 20000:
                self.record(action, tid, worker, kind=kind)
            else:
                self.limited = True
            return tid
        valid = {"return": ("start",), "accept": ("return",),
                 "cancel": ("start", "plan", "block", "ready"),
                 "fail": ("start", "return"), "block": ("plan", "ready", "start"),
                 "ready": ("block", "fail", "cancel", "return")}
        require(isinstance(action, str) and action in valid)
        if state == action:
            if action == "accept" and (REVIEW.intersection(task) or REVIEW.intersection(result)):
                previous = {key: task[key] for key in REVIEW | {"summary"} if key in task}
                require(previous == result, "result already recorded")
            elif result and not task.get("summary"):
                # Legacy accepts and native failures allow a missing summary
                # to be appended later, without rewriting earlier frames.
                task.update(result)
                self.record("summary", tid, worker, **result)
            elif result:
                require(task["summary"] == result["summary"], "result already recorded")
            return tid
        require(state in valid[action], "invalid task transition")
        if action in ("accept", "ready"):
            require(all(self.tasks[d]["state"] == "accept" for d in task["deps"]),
                    "prerequisites not accepted")
        if state == "start":
            del self.active[worker]
        task["state"] = action
        task.update(result)
        self.record(action, tid, worker, **result)
        return tid
