# ERCOT Basis Explorer

Compare ERCOT Resource Node prices with a hub and convert the difference (basis) into solar revenue, using public 15-minute Real-Time Settlement Point Prices (NP6-905-CD).

**Live site:** https://harrisoncho92.github.io/ercot-basis-explorer/ (Insights + Map explorer)

**Status: v0.1.** See PLAN.md (spec), docs/STATUS.md, docs/DECISIONS.md.

## Quick start (Python 3.11+, no dependencies)
```
python run.py ingest --raw data/raw/np6-905-cd --out data/processed/spp.csv --points FUNS_SLR_ALL,GRYH_SLR_RN,HB_WEST
python run.py basis  --prices data/processed/spp.csv --hub HB_WEST --nodes FUNS_SLR_ALL,GRYH_SLR_RN --csv data/exports/out.csv
python -m unittest discover -s tests -v
```
Raw files come from ERCOT's public MIS list (report type 12301). Public MIS keeps about 7 days; longer history needs the ERCOT Public API.

## Result: 12 months (Nov 28, 2025 - Nov 27, 2026), vs HB_WEST, QA re-verified from raw
| Node (LZ_WEST, 345 kV) | Simple avg basis | Solar-weighted basis | Capture price | Basis impact (12 mo, 100 MW) | Neg-price MWh share |
|---|---|---|---|---|---|
| BUZI_SLR_RN | -$6.14/MWh | -$3.72/MWh | $14.68/MWh | -$998,022 | 31.2% |
| GRYH_SLR_RN | +$6.03/MWh | +$1.69/MWh | $20.09/MWh | +$453,086 | 22.3% |

Location gap: **$1.45M over 12 months ($5.41/MWh)** for the same hypothetical 100 MW plant.
Sourced: ERCOT NP6-905-CD 15-min RT SPP (Public API), NP4-160-SG zone/kV. Calculated: all metrics (35,036 of 35,040 intervals; 4 missing in ERCOT's data, never zero-filled). Assumed: clear-sky-v1 100 MW profile (268,346 MWh, ~31% CF, overstates real output). Historical, not a forecast.

Map explorer: 95 ERCOT solar Resource Nodes x 5 hubs. Plant locations from EIA-860M via ERCOT CDR unit codes (36 high + 13 medium confidence, 11 county centroids, 35 unmapped); see data/geo/MATCHING_REPORT.md and docs/QA_LOCATIONS.md. Plant location is a proxy for the electrical node.

## How it was built
An AI "lab" in Claude Code: a director session plus subagents (modeller, data-scientist, qa, engineer, gis-engineer, designer, pm, youtuber) defined in `.claude/agents/`, with a GPT (Codex) backup for usage limits (`AGENTS.md`, `tools/fallback_to_codex.py`). Watch it work in `lab/monitor.html`. The production data refresh is plain Python in GitHub Actions, no LLM.
## Layout
`src/basis_explorer` (timeutil, ingest, mapping, metrics, profile, cli) · `tests/` · `data/exports/` (small verified outputs) · `docs/` · `media/` (devlog, captures, shorts) · `.claude/agents/` (lab) · `web/` (next)

License: MIT (code). ERCOT data subject to ERCOT terms.
