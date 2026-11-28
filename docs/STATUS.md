# Status (as of 2026-11-28 evening)

| Stage (PLAN.md) | Status | Notes |
|---|---|---|
| 1. Data validation (5-9 h) | **Done** | 7-day MIS sample + 12-month API pull; QA PASS on 7-day; 12-month QA running |
| 2. Ingest / metrics / tests (10-16 h) | **Mostly done** | API client, ingest (dedupe/revisions), metrics, monthly + month x hour heatmap, 16 tests |
| 3. Comparison UI / trends / map (14-23 h) | **Mostly done** | Insights page + Map explorer (95 solar RNs x 5 hubs, 49 plant points with evidence); designer + QA review of map pending |
| 4. Ops / launch (6-12 h) | **Mostly done** | public repo + Pages live; daily-refresh workflow waits for ERCOT_PASSWORD secret; LinkedIn post + Short not published |

## Data in hand
- ERCOT Public API: 26 points (HB_WEST, GRYH, FUNS + 23 LZ_WEST solar RNs), 2025-11-28..2026-11-27, raw JSON kept in data/raw/api (download once).
- 16 of 25 West solar RNs have a full year; 9 are newer (e.g. FUNS_SLR_ALL ~58 days).
- HB_WEST raw API data: 8 duplicate interval keys (same price, dropped) and 4 missing intervals (2025-12-04, 2026-01-08, 2026-06-04, 2026-07-09); coverage 35,036/35,040.

## Next 3 tasks
1. Harrison: log in to GitHub -> engineer creates public repo, Pages, daily Actions refresh (secrets: ERCOT_USERNAME/PASSWORD/SUBSCRIPTION_KEY).
2. designer review of web/ at 1440 px and 390 px.
3. modeller: replace clear-sky-v1 with a weather-based profile (e.g. NREL PVWatts TMY) and add a profile upload.

## Open items (saved 2026-11-28 ~12:50 ET, before Harrison moved)
- GPT fallback: Codex plugin installed (project scope), Codex logged in with ChatGPT, hooks fire (py -3). Codex exec answered correctly from AGENTS.md.
  BLOCKER: inside Codex's workspace-write sandbox, Python (AppData\Local\Programs\Python) is not reachable, so GPT can't run lab_event.py or tests. Next test: `--add-dir C:\Users\harri\AppData\Local\Programs\Python` (interrupted, not yet run/verified).
- QA: 11 medium-confidence location matches (MLB, FIVEW, DRCK, MRKM, BUZI, GRYH, PINN, TUL, FWLR...).
- designer: review Insights + Map explorer (1440 / 390 px), layer-control icon.
- Ops: GitHub login -> public repo, Pages, daily Actions refresh.

## Queued after current work: Virtual Plant (web/plant/)
- Fictional "Harrison Solar 1", 100 MWac at a real West Texas node (default near GRYH_SLR_RN), always running for 20 years (deterministic time-based sim, no server; GitHub Actions refresh live price + weather JSON every 15 min).
- Real: node prices (ERCOT), weather/irradiance (Open-Meteo). Simulated (labeled): faults, O&M dispatch, work orders, AM visits, degradation, inverter replacement, time-machine slider.
- Experience first (Harrison: "the feeling of actually being there matters most"): Minecraft-like voxel world in the browser (Three.js, vendored) with walkable site tour, sun/cloud shadows, O&M truck, clickable equipment; SCADA-style dashboard; optional AM decision cards. Optional later: export to a real Minecraft world/plugin.
- Hard rules: "SIMULATED" everywhere, fictional name, assumptions cited.
- Launch hook (Harrison): LinkedIn 'I acquired a power plant' - must say it's virtual in the first line/image (e.g. 'I just acquired a 100 MW solar plant in West Texas. (It's virtual, but the prices are real.)'). UX quality is the #1 acceptance criterion.
- Scope expansion (Harrison): it's a power-company operating game. Shared core = PF engine (pro forma module): capital stack (term loan w/ DSCR sculpting, tax equity ITC/PTC flip, sponsor equity), monthly cash waterfall on REAL node prices (basis + curtailment), DSCR tests / lock-ups / reserves, events (congestion, inverter failures, hail + insurance, hedge settlement losses), finance-team meetings for refinancing (real SOFR/Treasury from FRED), PPA/hedge renewals, repowering, exit; scoreboard (equity IRR, distributions, DSCR, availability, lender report).
- Build order after current work: 1) PF engine (pro forma) 2) Virtual Plant dashboard + event engine 3) voxel 3D site 4) finance-team / AM decision cards.
- Director to add proactively (Harrison: "add what I missed"): interconnection/POI + ERCOT registration costs, land lease & property tax, insurance renewals, merchant tail after PPA, battery add-on (solar+storage retrofit), panel/inverter warranty claims, vegetation & soiling cleaning economics, hail/storm risk, ERCOT market rule changes (e.g. RTC+B, firming), wildlife/permit compliance, community relations, decommissioning reserve (ARO), annual lender/tax-equity reporting and audits, tax credit transferability, staff hiring/turnover for O&M, cyber/SCADA outage.
