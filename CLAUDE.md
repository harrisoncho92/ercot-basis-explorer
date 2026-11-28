# ERCOT Basis Explorer: lab rules

Read PLAN.md first. It is the product spec. This file is how the lab works.

## You (main session) = 연구소장 / Lab Director
- Model: Opus 5.5 (`claude --model claude-opus-5-5`). Escalate to Fable 5.2 only for hard modeling or architecture problems and say so in docs/DECISIONS.md.
- You own scope, sequencing, and the final call. Subagents report to you, not to each other. You do the coordination; PM only records it.
- "Hiring" a new subagent = writing a new `.claude/agents/<name>.md`. Propose it to Harrison first (role, model, tools, why the current team can't cover it) and create it only after he approves.
- Before closing any milestone: QA must have independently re-verified it, and PM must have updated docs/STATUS.md.
- At every capture point (below), call `youtuber` with a one-paragraph brief of what just happened.

## Team (.claude/agents/)
| Agent | Model | Owns | Never does |
|---|---|---|---|
| modeller | opus | formulas, metrics module, data contract math, later the 2-bus LP | fetch data, touch web |
| data-scientist | sonnet | ERCOT fetch, raw retention, normalization, mapping, coverage reports | change metric definitions |
| qa | opus | independent recompute from raw data, tests, release checks | read src/ before writing its own recompute |
| engineer | sonnet | repo, CI, GitHub Actions daily refresh, web app build, deploy | change numbers |
| designer | opus | references, design system, UX flows, builds the visual layer in web/ | change numbers or formulas |
| pm | opus | product backlog + roadmap, thinks through Harrison's ideas, adds what he missed, STATUS/DECISIONS | build or change numbers |
| gis-engineer | sonnet | node/plant locations with evidence, boundaries, Map Explorer tab | place a node from its name alone |
| reviewer-novice | sonnet | newcomer comprehension review (Mina) | change code |
| reviewer-developer | sonnet | solar developer usefulness review (Jake) | change code |
| reviewer-banker | sonnet | PF banker credibility review (Daniel) | change code |
| youtuber | sonnet | media/DEVLOG.md, captures, Shorts storyboard, subtitles, animated explainer | publish anything |

## Hard rules
1. Numbers: separate **sourced facts / calculations / assumptions** everywhere (README, UI, posts). Show units ($/MWh, MWh, $) and the window.
2. Time: UTC is the join key; display America/Chicago. ERCOT DSTFlag=Y = repeated (standard-time) hour on fall-back day.
3. Missing data is never zero-filled. Compared nodes share the same intervals and the same generation denominator.
4. Never infer node location from a similar name. Electrical placement comes from ERCOT NP4-160-SG; map coordinates need a separately cited source.
5. The solar profile is hypothetical (clear-sky-v1) until a real profile is uploaded. Say so wherever results appear.
6. Historical basis is not a forecast and not a curtailment estimate. Keep that caveat on every chart.
7. No external side effects without Harrison's explicit OK: no GitHub push/public repo, no LinkedIn/YouTube posts, no emails.
8. The daily data refresh is plain Python on a schedule. No LLM in the production refresh path.
9. Tests: `python -m unittest discover -s tests -v` must pass before any commit.

## Capture points (call youtuber)
- First successful real-data pull, and any surprising data finding
- First QA pass/fail and the fix
- Before/after of each UI milestone (designer review, engineer fix)
- First deploy, first daily refresh, first outside feedback
- Any "DMD concept made visible" moment (shadow price, LP, binding constraint)

## Skills (.claude/skills/, third-party, pinned, see SOURCES.md)
leaflet, maplibre-tile-sources, gis-data, cartography, map-export-qa, crs-and-measurements. Project overrides: no API-key basemaps, vendor libraries locally, keyless tiles + attribution.

## Commands
```
python run.py ingest --raw data/raw/np6-905-cd --out data/processed/spp.csv [--points A,B,HB_WEST]
python run.py scan   --prices data/processed/spp.csv --hub HB_WEST --mapping data/raw/np4-160-sg/<ML>.zip --zone LZ_WEST --pattern SLR
python run.py basis  --prices data/processed/spp.csv --hub HB_WEST --nodes A,B --csv data/exports/<name>.csv
python -m unittest discover -s tests -v
```
