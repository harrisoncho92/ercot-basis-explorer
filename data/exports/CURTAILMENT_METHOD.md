# SCED curtailment method (NP3-965-er 60-Day SCED Gen Resource Data)
Sourced: ERCOT NP3-965-ER, Gen Resource file, Resource Type PVGR (solar) and WIND. Window: operating days 2025-11-28..2026-09-29 (296 of 306 days; gaps below).
Calculation (per SCED interval, per resource):
- interval length dt = gap to next distinct SCED stamp (cap 600 s; last of day 300 s)
- potential_mwh = HSL*dt ; delivered_mwh = max(Telemetered Net Output,0)*dt
- curtailed_mwh = max(0, HSL - Base Point)*dt, only if status == ON and BasePoint < HSL - max(0.5 MW, 1% of HSL)
- hourly keys: Central hour-beginning (local) and UTC hour; repeated-hour flag Y = CST. hour mean_mw columns are simple means over intervals.
- curtailment_share = curtailed / potential. Node share = sum over units of the node.
Assumptions/caveats: Base Point below HSL includes congestion relief, ramp limits and price-based dispatch-down, not only economic curtailment; HSL for solar is telemetered available output (can lag/forecast error). Batteries (ESR) are excluded. Missing days are not zero-filled.
Missing operating days (no posting in archive): 2026-03-03,03-04,03-05,03-07,03-14,03-29,04-21,06-04,07-09,07-11.
Op day 2025-12-05 comes from the SUPPLEMENTAL Gen file (no regular 2026-02-03 posting).
