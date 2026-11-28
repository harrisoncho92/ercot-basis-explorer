"""Claude -> GPT (Codex) automatic fallback.

Wired as a Claude Code StopFailure hook (.claude/settings.json, matcher rate_limit|billing_error).
When a Claude turn dies on a usage/rate limit:
  1. writes lab/HANDOFF.md (error, recent lab events, pointers to STATUS/DECISIONS),
  2. logs a handoff director -> codex on the lab monitor,
  3. launches `codex exec` in the background with workspace-write sandbox, following AGENTS.md.
A lock (lab/codex.lock, 45 min) prevents duplicate launches. Codex never pushes or publishes (AGENTS.md).

Manual test:  echo {"hook_event_name":"StopFailure","error":"rate_limit"} | python tools/fallback_to_codex.py
Dry run:      python tools/fallback_to_codex.py --dry-run < payload.json
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAB = os.path.join(ROOT, "lab")
LOCK = os.path.join(LAB, "codex.lock")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab_event import append  # noqa: E402

PY = sys.executable  # real interpreter that ran this hook (py -3)
PY_ROOT = os.path.dirname(os.path.dirname(PY)) if os.path.basename(os.path.dirname(PY)).lower().startswith("python") else os.path.dirname(PY)

PROMPT = (
    "Claude Code hit its usage limit, so you (GPT via Codex) are the backup worker for this lab. "
    "Read AGENTS.md first, then CLAUDE.md, lab/HANDOFF.md, docs/STATUS.md and docs/DECISIONS.md. "
    "Continue only the next unfinished task from docs/STATUS.md / HANDOFF.md, one small verifiable step at a time. "
    "Obey every hard rule (no git push, no publishing, no deleting raw data, never zero-fill, run tests). "
    "Python is NOT on PATH inside your sandbox: always call it as & '" + PY + "' (also for tests). "
    "Log progress with: & '" + PY + "' tools/lab_event.py --agent codex --status working --msg 'short text'. "
    "Before you stop, write lab/HANDBACK.md (what you changed, tests run, what is left) and log --status done."
)


def recent_events(n=15):
    p = os.path.join(LAB, "events.jsonl")
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8") as f:
        lines = [l for l in f.read().splitlines() if l.strip()]
    out = []
    for l in lines[-n:]:
        try:
            e = json.loads(l)
            out.append(f"- {e.get('ts','')} {e.get('agent','')} [{e.get('status', e.get('kind',''))}] {e.get('msg','')}")
        except json.JSONDecodeError:
            pass
    return out


def main():
    dry = "--dry-run" in sys.argv
    try:
        payload = json.load(sys.stdin)
    except Exception:
        payload = {}
    err = payload.get("error", "unknown")
    os.makedirs(LAB, exist_ok=True)
    if os.path.exists(LOCK) and time.time() - os.path.getmtime(LOCK) < 45 * 60:
        append({"agent": "codex", "status": "working", "msg": f"Claude {err} again; Codex already running"})
        return
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with open(os.path.join(LAB, "HANDOFF.md"), "w", encoding="utf-8") as f:
        f.write(f"# Handoff to Codex ({now})\n\nClaude error: `{err}` {payload.get('error_details','')}\n"
                f"Last message: {payload.get('last_assistant_message','')}\n\n## Recent lab events\n"
                + "\n".join(recent_events()) + f"\n\nPython for this machine: {PY}\n\nSee docs/STATUS.md (Next tasks) and docs/DECISIONS.md.\n")
    append({"agent": "director", "kind": "handoff", "to": "codex", "status": "blocked",
            "msg": f"Claude {err} -> handing off to GPT (Codex)"})
    codex = shutil.which("codex") or shutil.which("codex.cmd")
    if not codex:
        append({"agent": "codex", "status": "blocked", "msg": "codex CLI not found on PATH (npm i -g @openai/codex; codex login)"})
        return
    cmd = [codex, "exec", "--sandbox", "workspace-write", "--skip-git-repo-check", "-C", ROOT, "--add-dir", PY_ROOT,
           "-o", os.path.join(LAB, "codex_last_message.md"), PROMPT]
    if dry:
        print(" ".join(cmd))
        return
    open(LOCK, "w").close()
    log = open(os.path.join(LAB, "codex_run.log"), "a", encoding="utf-8")
    flags = 0
    if os.name == "nt":
        flags = subprocess.CREATE_NEW_PROCESS_GROUP | getattr(subprocess, "DETACHED_PROCESS", 0x8)
    subprocess.Popen(cmd, cwd=ROOT, stdout=log, stderr=log, stdin=subprocess.DEVNULL, creationflags=flags)
    append({"agent": "codex", "status": "working", "msg": "GPT backup started (codex exec, workspace-write)"})


if __name__ == "__main__":
    main()
