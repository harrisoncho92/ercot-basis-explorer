# Data contract v0.2

## Price rows (data/processed/*.csv)
| Field | Type | Notes |
|---|---|---|
| interval_end_utc | ISO-8601 Z | join key; = local interval end converted with DST rule + DSTFlag |
| settlement_point, point_type | str | point_type: RN, HU (hub), LZ, AH, SH, ... as published |
| operating_day, hour_ending, interval, dst_flag | | original ERCOT labels kept |
| price_usd_mwh | float | 15-minute RT SPP (NP6-905-CD), not 5-min SCED LMP |
| source_id | str | raw zip file name (ERCOT publish timestamp inside) |
| ingested_at | ISO-8601 | |

Key = (interval_end_utc, settlement_point, point_type). Same key + same price -> duplicate dropped. Same key + different price -> later-published file wins, logged as revision.

## Metrics (src/basis_explorer/metrics.py)
- interval basis = node SPP - hub SPP ($/MWh)
- solar-weighted basis = sum(MWh x basis) / sum(MWh) ($/MWh)
- node capture price = sum(MWh x node SPP) / sum(MWh) ($/MWh)
- basis impact = sum(MWh x basis) ($, for the window only; never annualized when < 12 months)
- negative-price exposure = MWh where node SPP < 0 / total MWh
- Window: common intervals of node, hub, profile; same intervals for all compared nodes. Coverage < 95% -> metrics withheld with reason.

## Generation profile
- clear-sky-v1: hypothetical 100 MW AC, DC/AC 1.3, lat 31.9 lon -102.1, MW x 0.25 h = MWh per 15-min.
- clear-sky-v1 is a SOLAR shape. For wind nodes (`tech = "wind"`) all clear-sky metrics are n/a: `window.solar_weighted_basis`, `node_capture_price`, `hub_capture_price`, `basis_impact_usd`, `negative_price_exposure`, `generation_mwh` = null, `withheld_reason` = "clear-sky solar profile is not meaningful for wind; use the actual-profile (SCED) metrics", `hour_sw_basis` = null; monthly `withheld_reason` = "n/a (wind)". Profile-free fields stay: `simple_avg_basis` (window + monthly), `hour_avg_basis`, `coverage`, `intervals_*`.

## Two windows (never mixed, never silently annualized)
| Window | Source | Span | Used for |
|---|---|---|---|
| 12-month price window | NP6-905-CD 15-min RT SPP | operating days `meta.window_operating_days` (2025-11-28 .. 2026-11-27) | clear-sky (hypothetical) metrics, simple average basis |
| SCED window | NP3-965-ER 60-day SCED Gen Resource Data, hourly per node | `meta.sced.window_central_days` (2025-11-28 .. 2026-09-29 Central), minus `meta.sced.missing_days` (10 days not in the ERCOT archive) | every actual-profile field: curtailment, realized price, actual-profile basis, revenue stack |

The SCED window is ~10 months and excludes Oct-Nov. Curtailment is seasonal (spring heavy), so any per-year figure from it is biased; per-year figures exist only in fields named `..._annualized_x365_over_days` and are an Assumption [A].

## Actual-profile metrics (SCED window; metrics.py `revenue_stack`, `stack_by_group`, `normalize_stack`)
Inputs per node and UTC hour beginning h (data/processed/sced/node_hourly_<RN>.csv.gz, method data/exports/CURTAILMENT_METHOD.md):
- P_h potential MWh = sum over the node's units of HSL x dt; D_h delivered MWh = max(telemetered net output, 0) x dt; C_h curtailed MWh = max(0, HSL - base point) x dt when status ON and BP < HSL - max(0.5 MW, 1% HSL).
- O_h other shortfall MWh = P_h - D_h - C_h (output below HSL not explained by dispatch-down: HSL error, telemetry, ramp, outages inside HSL). Can be negative.
- Hourly price p_h ($/MWh) = mean of the four 15-min RT SPPs whose intervals lie in UTC hour h (ending :15, :30, :45, :00). Hour kept only if all 4 are present; never zero-filled. Assumption [A]: delivered energy is flat within the hour (ERCOT settles 15-min; SCED aggregates were hourly).
- **Common hours** H = hours with SCED data AND node hourly price AND every hub's hourly price. All hubs therefore share one denominator; a node's realized price is the same under every hub.
- **Coverage** = |H| / `meta.sced.hours_expected`, where expected hours = union of hours present in any node file (days missing from the ERCOT archive are excluded for every node). Coverage < 95% -> window values withheld (`withheld_reason`), hours still reported. Monthly / hour-of-day groups: same rule against the expected hours in that group.

Formulas (sums over H):
| Field | Formula | Unit |
|---|---|---|
| potential_mwh, delivered_mwh, curtailed_mwh, other_shortfall_mwh | sum P, sum D, sum C, sum O | MWh (window) |
| curtailment_share | sum C / sum P (null if sum P = 0) | share |
| realized_price_usd_mwh (= node_capture_actual) | sum(D x node) / sum D | $/MWh delivered |
| hub_capture_actual | sum(D x hub) / sum D | $/MWh delivered |
| basis_actual | realized - hub_capture_actual = sum(D x (node - hub)) / sum D | $/MWh delivered |
| hub_capture_potential, node_capture_potential | sum(P x hub) / sum P, sum(P x node) / sum P | $/MWh potential |
| negative_price_delivered_share | sum D where node p_h < 0 / sum D | share |

**Revenue stack** ($, window): 
- hub_on_potential = sum(P x hub)
- basis_effect = sum(P x (node - hub))
- curtailment_effect = - sum(C x node)
- other_shortfall_effect = - sum(O x node)
- realized = sum(D x node)
- Identity (exact algebra, tested): hub_on_potential + basis_effect + curtailment_effect + other_shortfall_effect = realized.
- Choice: lost MWh are valued at the **node** price (what the plant would actually have been paid). Consequence: the basis effect is measured on the potential profile, and curtailment in negative-price hours shows as a *positive* curtailment effect (avoided paying to generate). Valuing at the hub price instead would move sum(C x (node - hub)) from the curtailment line into the basis line; we do not do that.
- `basis_actual` (delivered-weighted, $/MWh) and `basis_effect` (potential-weighted, $) differ by design; both are reported.
- stack_usd_per_mwh_potential = each line / sum P (so the $/MWh column adds up too; realized line here is per potential MWh, not the realized price).

**Normalization**
- cap_mw = registered MW if the tech file provides it (`cap_method = registered_mw`), else max over H of hourly P_h / 1 h (`cap_method = max_hourly_potential_mwh_per_1h`; a single bad HSL hour inflates it, see open questions).
- days_used = |H| / 24.
- usd_per_mw_window = $ / cap_mw; usd_per_mw_day = $ / cap_mw / days_used; usd_per_mw_yr_annualized_x365_over_days = usd_per_mw_day x 365 [A].

Groups: monthly = Central calendar month of the hour beginning; hour-of-day = Central wall-clock hour beginning 0..23 (fall-back repeated hour counts twice in hour 1).

## web/map_data*.js (v0.2)
If the single file exceeds 4,000,000 bytes it is split into `web/map_data_solar.js` and `web/map_data_wind.js` (the wind file also carries RNs with tech "both", i.e. solar and wind units on one RN). Split files are merge-safe: each either creates `window.MAP_DATA` or merges its `nodes` into it; `meta.parts` lists loaded parts. In split mode `web/map_data.js` is rewritten as a ~400-byte synchronous loader (document.write of the part scripts, same `?v=` query), so pages that include `map_data.js` keep working; explicit `<script>` tags for the parts can replace it (engineer). Rounding in the web file: $ and $/MW -> 0 dp, shares/coverage -> 4 dp, $/MWh -> 3 dp, MWh/MW -> 1 dp. Packs keep 6 dp.
- `meta.sced`: window_central_days, calendar_days, days_available, missing_days, hours_expected, source, price, stack_valuation, capacity_proxy, normalization, note. `meta.sced_system_by_tech[tech]`: nodes, potential/delivered/curtailed MWh, curtailment_share, realized_price_usd_mwh (sum D x node / sum D over nodes), realized_revenue_usd.
- `nodes[rn]`: load_zone, substation, kv, **tech** (solar | wind | both, from data/exports/irr_node_tech.json), **clear_sky** ("clear-sky-v1", or "n/a (wind)" / "n/a (both)": clear-sky metrics are treated as for wind), history_intervals, metrics, **sced** (null when the node has no SCED file).
- `nodes[rn].sced` (hub-independent, SCED window): hours_used, hours_expected, coverage, withheld_reason, days_used, cap_mw, cap_method, potential_mwh, delivered_mwh, curtailed_mwh, other_shortfall_mwh, curtailment_share, realized_price_usd_mwh, negative_price_delivered_share (the three ratios are null when withheld); monthly[YYYY-MM] = {curtailment_share, realized_price_usd_mwh, delivered_mwh} or {withheld_reason, coverage} (monthly MWh detail is in the revenue pack); hour_curtailment_share[24], hour_realized_price[24], hour_delivered_mwh[24] (Central hour-of-day; null when withheld).
- `nodes[rn].metrics[hub].window` (12-month price window, unchanged fields) plus two SCED-window hooks for sitecheck.js: `curtailment_share`, `realized_price_usd_mwh` (copies of `nodes[rn].sced`; null when no SCED data or withheld). **They are not on the 12-month window.**
- `nodes[rn].metrics[hub].sced` (SCED window): hub_capture_actual, basis_actual, stack_usd_per_mwh_potential{5 lines} (its hub_on_potential line = hub_capture_potential), stack_usd_per_mw_window{5 lines}, stack_usd_per_mw_yr_annualized_x365_over_days{5 lines} [A], monthly_basis_actual{YYYY-MM}, hour_basis_actual[24]; or {withheld_reason}. 5 lines = hub_on_potential, basis_effect, curtailment_effect, other_shortfall_effect, realized.
- UI note: do not combine actual-profile curtailment/realized with clear-sky `generation_mwh` (old sitecheck stack did); use the `sced` stack.

## data/exports/revenue_pack/<RN>.json (schema revenue_pack/v1; PF engine input)
rn, tech, calc_version, load_zone, substation, kv, hub_default (load zone -> hub), hubs; windows.price_12m {operating_days, intervals_expected, price, profile_id, profile_ac_mw}; windows.sced (= meta.sced); caveats[]; sources {prices_np6_905_cd files, hub_prices files, sced_node_hourly file, tech file, mapping_np4_160_sg, method}; capacity {cap_mw, method, max_hourly_potential_mw}; sced (window totals as above, full precision, with days_used and coverage); sced_monthly[YYYY-MM] and sced_hour_of_day_central["0".."23"] (hours, MWh, curtailment_share, realized price, coverage, withheld_reason); stack_by_hub[hub] {hub_capture_actual, basis_actual, hub/node_capture_potential, stack_usd, stack_usd_per_mwh_potential, stack_usd_per_mw_window, stack_usd_per_mw_day, stack_usd_per_mw_yr_annualized_x365_over_days, withheld_reason}; basis_actual_monthly_by_hub, basis_actual_hour_of_day_by_hub; month_hour_profile[] = one row per (Central month, Central hour) with hours, potential/delivered/curtailed MWh, node_revenue_usd (sum D x node), node_price_sum (sum of hourly node prices; / hours = simple average), hub_revenue_delivered_usd{hub} (sum D x hub); clear_sky_12m[hub] {window, monthly} (12-month window; n/a for wind). `sced` = null when the node has no SCED data.
- data/exports/revenue_stack_summary.csv: one row per node with SCED data, default hub, the window totals, basis_actual and usd_per_mw_window for the 5 stack lines (full precision; for QA and ranking).

## Node placement
- NP4-160-SG (CIM model load effective for the window): substation, kV, settlement load zone. No coordinates.

## LMP teaching model (web/lmp_model.js, page web/lmp.html)
Fictional network for teaching only; never mixed with ERCOT data. One snapshot hour, MW held for 1 h, so $/h = $.
- Network: buses (load MW >= 0), lines (from, to, reactance x p.u. >= 0.01, limit MW >= 0), generators (bus, type solar|wind|gas|baseload, capacity MW, available MW for solar/wind, offer $/MWh, may be negative).
- PTDF: B = sum over lines of (1/x) incidence; drop one reference (slack) bus per island (the hub bus when it is in that island, else the island's first bus); X = inverse of reduced B; PTDF[l][k] = (X[from][k] - X[to][k]) / x_l = MW on line l (from->to) per 1 MW injected at k and withdrawn at the reference bus.
- LP (DC-OPF): variables p_g (MW) and s_i (load shed, MW). min sum offer_g p_g + 5,000 sum s_i  s.t.  per island sum p_g + sum s_i = sum load_i;  -limit_l <= sum_k PTDF[l][k] (gen_k + s_k - load_k) <= limit_l;  0 <= p_g <= available_g (capacity for gas/baseload);  0 <= s_i <= load_i.  Always feasible (shed everything).
- VOLL = $5,000/MWh (Assumed; a teaching constant, not ERCOT's parameter).
- LMP_i ($/MWh) = optimal cost(load_i + 1 MW) - optimal cost(base). Finite difference, step 1 MW: if the step crosses a plant limit the LMP is the average over that MW.
- Line shadow price mu_l ($/MWh) = optimal cost(base) - optimal cost(limit_l + 1 MW). Binding = |flow| >= limit - 1e-6 and mu_l > 0.
- Hub price: one bus's LMP, or load-weighted average of chosen buses' LMPs (simple average if their load sums to 0). Basis_i = LMP_i - hub price.
- Curtailment (MW) = available - dispatched, solar and wind only.
- Congestion rent ($) = sum_i LMP_i x (served load_i - generation_i) = load payments - generator revenue (= sum mu_l x limit_l when duals are exact).
- Check shown in the UI: LMP_i = LMP_ref - sum_l sign(flow_l) mu_l PTDF[l][i].
- Tests: tests/lmp_model_test.js (open tests/lmp_test.html): 7 LP cases, 13 network cases (2-bus, West-solar export, 3-bus loop, shedding, islands, load-weighted hub), 300-network fuzz.
