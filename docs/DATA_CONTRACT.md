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
