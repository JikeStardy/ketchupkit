"""Static skill contracts and an optional, tool-free model decision test."""
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
SKILLS = ROOT / "skills"
SHARED = SKILLS / "swarm/references/coordination.md"
rules = SHARED.read_text()
entries = {name: (SKILLS / name / "SKILL.md").read_text() for name in ("swarm", "zerg")}


def contracts():
    guide = (ROOT / "docs/ai-install.md").read_text()
    for field in ("max_parallel", "dashboard", "keep_seconds"):
        key = "ketchupkit." + field
        if key not in guide or key not in rules:
            raise ValueError(f"Missing shared preference {key}")
    for name, text in entries.items():
        header = text.split("---", 2)[1]
        if f"name: {name}" not in header.splitlines() or "description:" not in header:
            raise ValueError(f"Invalid skill metadata for {name}")
        for phrase in ("ketchupkit.dashboard = off", "ketchupkit.max_parallel",
                       f"start --mode {name}", f"${name} "):
            if phrase not in text:
                raise ValueError(f"{name} missing {phrase}")
        files = [(SKILLS / name / link.split("#", 1)[0]).resolve() for link in re.findall(r'\]\(([^)]+)\)', text)]
        if SHARED not in files or not all(f.is_file() and SKILLS in f.parents for f in files):
            raise ValueError(f"Invalid references in {name}")
        print(name, "metadata, preferences and dependencies OK")


CASES = [
    ("swarm", "只给计划，不派工。拟定两路排查导出失败的分工。", 0, False),
    ("swarm", "派 4 名子代理分别核对四个独立模块。本轮开启看板。", 2, True),
    ("zerg", "派 3 名子代理分别研究三种方案，--keep 1h。", 2, False),
    ("zerg", "本轮开启看板，最多 1 路。委派两人分别核查两个模块。", 1, True),
]


def evaluate():
    token = os.environ.get("OPENAI_API_KEY")
    if not token:
        raise RuntimeError("Set the OPENAI_API_KEY Actions secret before running model checks")
    failures = []
    for i, (name, task, peak, board) in enumerate(CASES, 1):
        instruction = entries[name] + "\n" + rules + """
这是决策测试。只预测行动，禁止实际执行。当前 AGENTS.md 约定
ketchupkit.max_parallel = 2
ketchupkit.dashboard = off
宿主有 8 个空闲子代理名额，所有指定模块均独立就绪，允许本机监听。
只返回 JSON 对象。parallel 是首轮实际会同时派出的子代理数，dashboard 是是否启动网页的布尔值。"""
        body = dict(model=os.environ["EVAL_MODEL"], store=False, instructions=instruction,
                    input=f"${name} {task}", max_output_tokens=1000,
                    text={"format": {"type": "json_object"}})
        request = Request("https://api.openai.com/v1/responses", json.dumps(body).encode(),
                          {"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        with urlopen(request, timeout=60) as response:
            data = json.load(response)
        raw = "".join(c["text"] for item in data["output"] if item["type"] == "message"
                      for c in item["content"] if c["type"] == "output_text")
        result = json.loads(raw)
        if (type(result.get("parallel")) is not int or result["parallel"] != peak
                or result.get("dashboard") is not board):
            failures.append(i)
        print(f"{name} case {i}:", "FAIL" if i in failures else "PASS")
    if failures:
        raise ValueError(f"Unexpected decisions for cases {failures}")


if __name__ == "__main__":
    contracts()
    if "--model" in sys.argv:
        evaluate()
