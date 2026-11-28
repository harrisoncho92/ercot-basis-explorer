# Decisions (append only)

| Date | Decision | Why | Alternatives | By |
|---|---|---|---|---|
| 2026-11-28 | ERCOT first, not ISO-NE | Solar basis is a live issue in ERCOT (West congestion, negative prices, hub-settled hedges); Harrison's ERCOT background; 7-day public data is small (~8 KB per 15-min file) | ISO-NE sample first (has LMP with congestion component; keep as v2) | Harrison + director |
| 2026-11-28 | Lab = director (main session) + 7 subagents: modeller, data-scientist, qa, engineer, designer, pm, youtuber | QA independence; PM records, director coordinates; designer review-only; youtuber documents the build | 6-role org chart with PM coordinating | Harrison |
| 2026-11-28 | v0.1 core is stdlib-only Python | Sandbox has no pip/pandas/tzdata; keeps the core portable. DuckDB/Parquet come with the storage step | pandas + zoneinfo/tzdata | director |
| 2026-11-28 | Demo pair: FUNS_SLR_ALL vs GRYH_SLR_RN vs HB_WEST | Both LZ_WEST, 345 kV per NP4-160-SG; lowest vs highest solar-weighted basis among 345 kV West solar RNs for Nov 21-27 | Other LZ_WEST solar RNs (25 scanned) | director |
| 2026-11-28 | Export generation_mwh at full precision | QA could not reproduce GRYH metrics within 1e-6 from 4-decimal rounding | Looser tolerance | qa -> director |
| 2026-11-28 | Demo pair changed to BUZI_SLR_RN vs GRYH_SLR_RN (12 months) | FUNS_SLR_ALL has only ~58 days of history; BUZI and GRYH are the extremes of solar-weighted basis among full-year 345 kV LZ_WEST solar RNs | keep FUNS with partial window | director |
| 2026-11-28 | ERCOT API access via Harrison's own account (harrycho@mit.edu), subscription "Public API" | needed for > 7 days of history | MIS only | Harrison |
| 2026-11-28 | GitHub repo will be public | Harrison OK'd public | private | Harrison |
| 2026-11-28 | Hired gis-engineer (8th subagent) + installed 6 MIT GIS skills | Map tab needs cited node/plant coordinates and map UI; no current role owns spatial evidence | engineer does maps | Harrison + director |
| 2026-11-28 | Live lab monitor (lab/monitor.html) fed by hooks + tools/lab_event.py | Harrison wants to watch the workflow; file:// friendly, no server | screen recordings only | Harrison |
| 2026-11-28 | Claude -> GPT fallback: Codex plugin (openai/codex-plugin-cc) + StopFailure hook launching codex exec (workspace-write) with AGENTS.md | keep the lab moving when Claude limits hit; same hard rules; GPT logs as "codex" | wait for reset only | Harrison |
| 2026-11-28 | Virtual Plant module queued (voxel/Minecraft-style 3D + SCADA dashboard), starts after redesign, LMP tab and curtailment ship | experience-first education/fun; developers rarely see operating assets | real Minecraft server only | Harrison |
| 2026-11-28 | Hired user panel: reviewer-novice (Mina), reviewer-developer (Jake), reviewer-banker (Daniel); PM aggregates -> designer/engineer iterate | content exists; need comprehension + credibility feedback loop | internal review only | Harrison |
