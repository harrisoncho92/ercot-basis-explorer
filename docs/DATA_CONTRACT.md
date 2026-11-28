# Data contract v0.1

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
