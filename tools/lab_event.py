"""Lab activity log for the pixel-office monitor (lab/monitor.html).

Manual:  python tools/lab_event.py --agent qa --status working --msg "recomputing 12m from raw"
Handoff: python tools/lab_event.py --agent data-scientist --to modeller --kind handoff --msg "12m prices ready"
Hook:    python tools/lab_event.py --hook   (reads Claude Code hook JSON on stdin; see .claude/settings.json)

Writes lab/events.jsonl (append-only) and lab/state.js (window.LAB_STATE = {...}) which the monitor
re-loads every 2 s via a <script> tag, so it works from file:// without a server.
status: idle | working | done | blocked     kind: status | handoff | milestone
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAB = os.path.join(ROOT, "lab")
AGENTS = ["director", "modeller", "data-scientist", "qa", "engineer", "gis-engineer", "designer", "pm", "youtuber", "codex", "reviewer-novice", "reviewer-developer", "reviewer-banker"]


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def append(ev: dict) -> None:
    os.makedirs(LAB, exist_ok=True)
    ev.setdefault("ts", _now())
    with open(os.path.join(LAB, "events.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(ev, ensure_ascii=False) + "\n")
    rebuild()


def rebuild(keep: int = 300) -> None:
    path = os.path.join(LAB, "events.jsonl")
    events = []
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        events.append(json.loads(line))
                    except json.JSONDecodeError:
                        pass
    agents = {a: {"status": "idle", "msg": "", "ts": None} for a in AGENTS}
    for e in events:
        a = e.get("agent")
        if a not in agents:
            agents[a] = {"status": "idle", "msg": "", "ts": None}
        if e.get("kind", "status") in ("status", "milestone"):
            agents[a] = {"status": e.get("status", "working"), "msg": e.get("msg", ""), "ts": e.get("ts")}
    state = {"updated": _now(), "agents": agents, "events": events[-keep:], "seq": len(events)}
    tmp = os.path.join(LAB, "state.js.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("window.LAB_STATE = " + json.dumps(state, ensure_ascii=False) + ";\n")
    os.replace(tmp, os.path.join(LAB, "state.js"))


def from_hook(payload: dict) -> dict | None:
    name = payload.get("hook_event_name")
    raw_type = (payload.get("agent_type") or "").split(":")[-1]
    if name in ("SubagentStart", "SubagentStop") and not raw_type:
        return None  # Claude Code's internal helpers (prompt suggestions, /btw) - not lab agents
    agent = raw_type or "director"
    if agent.startswith("codex"):
        agent = "codex"  # codex plugin's rescue subagent shows on the GPT desk
    if name == "SubagentStart":
        return {"agent": agent, "status": "working", "kind": "status", "msg": "started", "src": "hook"}
    if name == "SubagentStop":
        msg = (payload.get("last_assistant_message") or "finished").strip().replace("\n", " ")
        return {"agent": agent, "status": "done", "kind": "status", "msg": msg[:140], "src": "hook"}
    if name == "UserPromptSubmit":
        return {"agent": "director", "status": "working", "kind": "status", "msg": "new instruction from Harrison", "src": "hook"}
    if name == "Stop":
        return {"agent": "director", "status": "idle", "kind": "status", "msg": "turn finished", "src": "hook"}
    return None


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--hook", action="store_true")
    p.add_argument("--agent")
    p.add_argument("--status", default="working")
    p.add_argument("--msg", default="")
    p.add_argument("--to")
    p.add_argument("--kind", default="status")
    a = p.parse_args()
    if a.hook:
        try:
            ev = from_hook(json.load(sys.stdin))
        except Exception:
            return  # never break the session because of the monitor
        if ev:
            append(ev)
        return
    if not a.agent:
        p.error("--agent required")
    ev = {"agent": a.agent, "status": a.status, "kind": a.kind, "msg": a.msg}
    if a.to:
        ev["to"] = a.to
    append(ev)


if __name__ == "__main__":
    main()
