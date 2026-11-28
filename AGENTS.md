# AGENTS.md (for Codex / GPT backup)

You are the **GPT backup worker** for the ERCOT Basis Explorer lab. Claude Code normally runs this lab
(director + 8 subagents, see CLAUDE.md). You are called when Claude hits a usage limit
(tools/fallback_to_codex.py) or when Harrison or Claude delegates work to you via the Codex plugin
(`/codex:rescue`, `/codex:review`).

## Read first
1. CLAUDE.md (lab rules, team, hard rules) - all hard rules apply to you too.
2. PLAN.md (product spec), docs/STATUS.md (what's next), docs/DECISIONS.md (why), lab/HANDOFF.md (if present).

## How you work
- On this Windows PC Python is not on PATH inside the Codex sandbox. Use the interpreter path written in lab/HANDOFF.md (e.g. `& 'C:\Users\harri\AppData\Local\Programs\Python\Python312\python.exe'`); the launcher adds `--add-dir` for that folder. Outside the sandbox `py -3` works.
- You are one agent, so play the needed role explicitly and say which (data-scientist, modeller, engineer, gis-engineer, pm...). Do not do QA on your own work: leave a note for qa in lab/HANDBACK.md.
- Small, verifiable steps. Run `py -3 -m unittest discover -s tests -v` after code changes.
- Log to the lab monitor at every step:
  `py -3 tools/lab_event.py --agent codex --status working --msg "<what, < 90 chars>"`
  and `--status done` / `--status blocked` at the end.
- Finish by writing lab/HANDBACK.md: what changed (files), tests run + result, numbers touched (with source labels: sourced / calculated / assumed), what is left.

## Never
- git push, create releases, deploy, post anywhere, send email.
- Delete or re-download raw data that already exists in data/raw/ (ERCOT download limits).
- Zero-fill missing intervals, infer node locations from names, or change metric definitions without writing them in docs/DATA_CONTRACT.md.
- Put credentials in code or logs (.env is git-ignored).

## Useful commands
```
py -3 run.py trend   --prices <csv> --hub HB_WEST --nodes A,B --outdir data/exports/<dir>
py -3 run.py mapdata --raw data/raw/api/np6-905-cd --mapping data/raw/np4-160-sg/<ML>.zip --start 2025-11-28 --end 2026-11-27
py -3 web/build_data.py
py -3 -m unittest discover -s tests -v
```
