# QA: SCED curtailment pipeline
Independent check. Own code in tmp/qa_curt (not in the project). tools/sced_*.py was NOT read, run or imported. Claimed rule taken from data/exports/CURTAILMENT_METHOD.md. Raw sample zips were downloaded by QA from the ERCOT API (NP3-965-ER), kept in tmp only, and deleted afterwards. No key/token written to disk.

## Summary
| # | Check | Result |
|---|---|---|
| 1 | Raw recompute vs irr_hourly_*.csv.gz | PASS |
| 2 | Node aggregation BUZI_SLR_RN, GRYH_SLR_RN vs curtailment_by_node.json | PASS |
| 3 | System window totals (solar, wind) | PASS |
| 4 | Coverage, no zero-fill, DST | PASS (fall-back not testable in window) |
| 5 | Plausibility vs ERCOT NP4-745-CD actuals | PASS (+0.006% and +0.017%) |
| 6 | Method risks | Notes only (below) |

## 1. Raw recompute (sourced: NP3-965-ER Gen Resource file; calculation: QA rule implementation)
Two raw days: the posting of 2026-02-15 = operating day 2025-12-17 (winter) and the posting of 2026-05-20 = operating day 2026-03-21 (spring). The file name carries the posting date; the SCED timestamps are the operating day.
- Resources: BUZI_SLR_UNIT1-4, GRYH_SLR_SOLAR1-8, 3 random PVGR per day (MUSTNGCK_SOLAR1, ELLISSLR_UNIT1, PITTSDK2_UNIT1 / BYNM_SLR_SOLAR1, TNG_SOLAR2, CORALSLR_SOLAR1) and 2 WIND per day (S_HILLS_UNIT1, AQUILLA_U1_28 / LACASAWD_UNIT1, SAGEDRAW_UNIT2). Note: GRYH units are named GRYH_SLR_SOLAR*, BUZI are BUZI_SLR_UNIT*.
- Compared per hour: n_intervals, interval_hours, hsl_mean_mw, basepoint_mean_mw, tel_mean_mw, potential_mwh, delivered_mwh, curtailed_mwh, plus hour_utc (CST offset +6 on 2025-12-17, CDT +5 on 2026-03-21).
- Result: 408 resource-hours per day, 3,264 values per day, 0 mismatches. Largest absolute difference 5e-5 (rounding in the CSV).
- The sampled resources had 0 curtailed MWh on both days, so that alone does not test the curtail rule. Extra test: all PVGR and WIND resource-hours (16,464 on 2025-12-17; 16,536 on 2026-03-21): 0 mismatches, 0 missing, 0 extra rows in the processed file.
  - 2025-12-17: solar potential 87,081.45 / delivered 86,454.16 / curtailed 402.97 MWh; wind 259,458.67 / 238,058.94 / 20,357.84. Identical in processed.
  - 2026-03-21: solar 325,237.0 / 315,574.71 / 9,105.94 (2.8% of potential); wind 425,622.46 / 407,360.36 / 16,427.61. Identical in processed.
  - Top curtailed on 2026-03-21: SUN_SLR_UNIT_1 1,821 MWh, CMPD_SLR_SOLAR2 1,474, CMPD_SLR_SOLAR1 1,317.
- Interpretation of the rule used (matches processed output exactly): dt from the next distinct global SCED stamp, cap 600 s, last stamp 300 s; potential uses every status; curtailed only when status == ON.

## 2. Node aggregation (from hourly files, units from the JSON units_found_in_sced)
| Node | Metric | QA | JSON |
|---|---|---|---|
| BUZI_SLR_RN | potential MWh | 555,942.91 | 555,942.91 |
| BUZI_SLR_RN | curtailed MWh | 6,769.81 | 6,769.81 |
| BUZI_SLR_RN | share | 1.2177% | 1.2177% |
| GRYH_SLR_RN | potential MWh | 903,244.58 | 903,244.58 |
| GRYH_SLR_RN | curtailed MWh | 35,987.74 | 35,987.74 |
| GRYH_SLR_RN | share | 3.9843% | 3.9843% |
Monthly shares (11 months each) max abs diff 4.6e-7; hour-of-day (Central) array max abs diff 4.8e-7. Both are rounding to 6 decimals.

## 3. System totals (window 2025-11-28..2026-09-29, 296 days)
| | QA | JSON |
|---|---|---|
| Solar potential MWh | 71,740,224 | 71,740,224.3 |
| Solar delivered MWh | 67,624,336 | 67,624,336.0 |
| Solar curtailed MWh | 3,876,921 (5.4041%) | 3,876,921.0 (0.054041) |
| Wind potential MWh | 105,010,276 | 105,010,276.1 |
| Wind delivered MWh | 99,317,857 | 99,317,856.7 |
| Wind curtailed MWh | 4,962,652 (4.7259%) | 4,962,652.0 (0.047259) |
Claimed 3.88M / 5.40% and 4.96M / 4.73% confirmed. No duplicate (resource, hour_utc) keys; no negative values.

## 4. Coverage and DST
- 296 operating days present of 306; missing exactly as documented: 2026-03-03, 03-04, 03-05, 03-07, 03-14, 03-29, 04-21, 06-04, 07-09, 07-11. None of them has any rows in the hourly files (not zero-filled).
- Every present day has 24 distinct UTC hours except 2026-03-08 with 23 (spring forward, correct). No partial days.
- Fall-back (25 h) day 2025-11-02 and 2026-11-01 are outside the window, so the 25-hour handling and Repeated Hour Flag=Y were NOT tested.
- Op day 2025-12-05 from the supplemental file was not independently re-downloaded (not tested).

## 5. Plausibility vs ERCOT published solar actuals (NP4-745-CD genSystemWide, latest posting per hour, hourly average MW = MWh)
| Operating day | QA delivered (sum of max(Tel,0)*dt) | ERCOT | Diff |
|---|---|---|---|
| 2025-12-17 | 86,454.2 MWh | 86,448.8 | +0.006% |
| 2026-03-21 | 315,574.7 MWh | 315,520.7 | +0.017% |
Far inside the 5% flag threshold.

## 6. Method risks (no output changed)
- HSL - Base Point also captures congestion relief (e.g. West/Far West export constraints), ramp limits, ancillary-service/test dispatch, and any dispatch-down not tied to price. It is an upper bound for "economic" curtailment, not a measurement of it. The Base Point < HSL rows on the sampled days were all status ON.
- Solar HSL is telemetered available output; cloud/forecast lag can bias both potential and curtailment. Delivered MWh matches ERCOT actuals, so the delivered side is solid; potential (denominator) is the soft side.
- The share includes night hours (potential 0) in the hour-of-day arrays and monthly shares but not in potential MWh, so shares are daylight-driven; do not compare to capacity-based capacity factors.
- Better rule (option): count curtailment only when the resource's submitted offer price at its HSL point is above or near the node LMP, i.e. dispatched down by price. Simpler: flag the interval as "price-driven" if the node (or hub) SPP < 0 or < the unit's offer curve price at HSL (TPO / SCED curve prices are in the same file); report the remainder as "other/transmission". Also split by Base Point = 0 versus partial, and report a cumulative bound with a time-share (hours with Base Point < HSL) alongside MWh.
- The 7 unmatched nodes (FUNS_SLR_ALL, JAG_SLR_RN, LUP2_SLR_RN, MOCC_SLR_RN, PECN_SLR_RN, TIGR_SLR_RN, WALL_SLR_RN) have no curtailment values and ESR (battery) units are excluded; that is disclosed in the JSON meta but must be shown in any chart.
- Keep the Hard Rule 6 caveat: historical basis is not a curtailment estimate.

## Not run
`python -m unittest discover -s tests -v` could not be started from this sandbox (cd denied, tests dir not importable from the QA working directory). Not part of this check; the director or engineer should run it.
