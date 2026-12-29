"""Assemble the local dashboard from its bundled assets."""

import json
import re
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / "assets"
STYLES = ("base", "graph", "rounds", "inspector", "live", "responsive", "overview")
SCRIPTS = ("icons", "frame", "flow", "overview", "graph", "rounds", "inspector", "live")


def _bundle(names, extension):
    return "\n".join((ASSETS / (name + extension)).read_text(encoding="utf-8")
                     for name in names)


def render(nonce, replay=None) -> str:
    if not re.fullmatch(r"[A-Za-z0-9+/_-]+={0,2}", nonce):
        raise ValueError("Invalid dashboard nonce")

    shell = (ASSETS / "shell.html").read_text(encoding="utf-8")
    embedded = "null"
    if replay is not None:
        policy = (
            f"default-src 'none'; script-src 'nonce-{nonce}'; "
            "style-src 'unsafe-inline'; connect-src 'none'; "
            "base-uri 'none'; form-action 'none'"
        )
        head = re.search(r"<head\b[^>]*>", shell, re.IGNORECASE)
        if not head:
            raise ValueError("Missing dashboard head")
        meta = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
        shell = shell[:head.end()] + meta + shell[head.end():]
        # Parse as JSON so even __proto__ remains an ordinary data property.
        data = json.dumps(replay, ensure_ascii=True, allow_nan=False, separators=(",", ":"))
        literal = json.dumps(data).replace("<", r"\u003c")
        embedded = f"JSON.parse({literal})"

    styles = f'<style>{_bundle(STYLES, ".css")}</style>'
    script = (f'<script nonce="{nonce}">\n(() => {{\n"use strict";\n'
              f'const embedded = {embedded};\n{_bundle(SCRIPTS, ".js")}\n'
              '})();\n</script>')
    return shell.replace("<!--STYLES-->", styles).replace("<!--SCRIPT-->", script)
