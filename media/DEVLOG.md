# Devlog (youtuber keeps this)

## 2026-11-28 · Episode 0: "Do I even need this?"
- Harrison checks Excel Solver on his PC for a power-optimization problem; it was installed but switched off. Turned on (Data > Analyze > Solver). Hook: DMD LP <-> power markets (shadow price = LMP).
- Plan written (PLAN.md). Question: ERCOT or ISO-NE? -> ERCOT (solar basis is the real issue there).
- Lab designed: director + modeller, data-scientist, qa, engineer, designer, pm, youtuber.

## 2026-11-28 · Episode 1: first real data
- Found ERCOT's public MIS list for NP6-905-CD: one ~8 KB zip per 15 min, kept ~7 days. Pulled 673 files = 771,258 price rows (1,146 points).
- Key number: 25 West-zone solar nodes, solar-weighted basis vs HB_WEST ranged -$2.17 to +$0.43/MWh (Nov 21-27).
- Surprise: GRYH_SLR_RN simple avg basis **+$6.47** but solar-weighted only **+$0.34** - the premium is at night, when solar is off. That's the whole reason for solar-weighting.
- Capture: media/captures/20261128-1200_hour-of-day-basis.png

## 2026-11-28 · Episode 2: the AI checks the AI
- QA agent rebuilt prices from raw zips with its own code: 672/672 intervals x 3 points, 0 mismatches. Hand example (10/30 MWh, +5/-7) -> -$4/MWh, -$160. PASS.
- QA caught one issue: export rounded MWh to 4 decimals, so GRYH numbers didn't reproduce to 1e-6. Fixed (full precision), now exact.
- Short idea: "My AI lab has an auditor that isn't allowed to read the code it audits."

## Next short candidates
1. "Same solar farm, two spots 100 miles apart: +$0.34 vs -$2.17" (chart animation, 30 s)
2. "I built an AI research lab with 8 agents" (org-chart animation)
3. "Excel Solver was hiding on my PC" (DMD hook)

## 2026-11-28 · Episode 3: one year of data
- Harrison signed up for the ERCOT Public API; subscribed to "Public API" and pulled 12 months for 26 points (one call per point, 35k rows each).
- Plot twist: the first demo node (FUNS) only existed for ~58 days. Switched to two full-year 345 kV West solar nodes: BUZI vs GRYH.
- Key number: same illustrative 100 MW plant, 12 months vs HB_WEST: **BUZI -$998k, GRYH +$453k -> ~$1.45M/yr location gap.** Solar-weighted basis -$3.72 vs +$1.69/MWh.
- Also: ~22-31% of solar MWh fell in negative-price intervals at these nodes (clear-sky profile; real output differs).
- Data quality moment: ERCOT's own API returned 8 duplicate intervals and 4 missing ones for HB_WEST. Never zero-fill.
- Short idea: "Two solar farms 1 hour apart. One earned $1.45M more. Same sun."

## 2026-11-28 · Episode 4: the lab gets a map, a monitor and a backup brain
- Hired an 8th agent (GIS engineer) and installed 6 MIT-licensed GIS skills (Leaflet, MapLibre tile sources, GIS data, cartography, map QA, CRS).
- Data agent pulled 12 months for 95 solar nodes + 5 hubs; modeller built map_data.js (95 x 5 hubs, 75 full-year).
- GIS engineer matched nodes -> ERCOT CDR units -> EIA-860M plants: 38 high + 11 medium plant points, 11 county centroids, 35 unmapped (newer than Dec-2025 CDR). Never placed by name alone.
- Visual: Panhandle/West solar shows up blue (below HB_WEST), East/South orange - congestion you can see on a map.
- Built lab/monitor.html: pixel office, 10 desks, live feed from Claude Code hooks; packets fly on handoffs.
- GPT backup desk: StopFailure(rate_limit) hook -> tools/fallback_to_codex.py -> codex exec with AGENTS.md rules.
- Short ideas: "My AI lab has a live office cam" (monitor screen recording) · "Texas solar basis map in 20 s".

## 2026-11-28 · Episode 5: ship it
- GPT backup fixed: Codex sandbox couldn't see Python; `--add-dir <Python>` solved it, GPT logged "GPT backup online" on the monitor.
- QA audited 49 plant locations: all pass; DIVR/NRTN downgraded high -> medium (EIA point in adjacent county), DRCK county corrected to Rusk.
- Designer: 12 fixes ("the answer wasn't on the first screen"); engineer applied all 12. Headline now: "GRYH earned $5.41/MWh more than BUZI at the same West Texas hub".
- Public: github.com/harrisoncho92/ercot-basis-explorer, live at harrisoncho92.github.io/ercot-basis-explorer (Pages via Actions).
- YouTuber: first Short package (media/shorts/01-ai-lab-solar-basis): 44 s, 10 scenes, KO/EN subtitles, animated scenes.html. Not rendered or posted yet.

## 2026-11-28 · Short 02: "The Lab HQ" (v2 after Harrison's feedback)
- Feedback on Short 01: "too informational, make it feel like Inside Out HQ." Rebuilt as a character story in media/shorts/02-lab-hq-story (53 s, 8 beats, canvas animation; v1 kept).
- An orb drops into the HQ, the crew talks over each other, and the Director asks "그래서 우리가 뭘 해야 하죠?". Then Data raids the ERCOT door (35,036/35,040 intervals), the Modeller's LP line goes FULL (basis), blindfolded QA stamps "0 mismatches" (7-day raw recompute), GIS pins 95 nodes (60 at real coordinates, 35 held back), the Designer paints, the Engineer ships, the Director's battery dies and GPT Backup wakes, then the reveal: ~$1.45M/yr (hypothetical 100 MW). It ends on a cliffhanger orb, "발전소를 인수한다고요?"
- Flag: STATUS.md still says the 12-month QA is running. Confirm sign-off before posting.
- Capture: media/shorts/02-lab-hq-story/contact_sheet.png
