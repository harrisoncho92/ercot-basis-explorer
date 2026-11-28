"""Build web/map_data.js: every solar RN x every hub, window + monthly metrics.

Uses the same metrics module as the CLI (no formula duplication). Raw API JSON is
read one point at a time to keep memory small. Each node is compared with each hub
over their own common intervals (node AND hub AND profile); coverage < 95% of the
window -> metrics withheld with a reason (e.g. new plants with short history).
"""
from __future__ import annotations

import glob
import json
import os
from datetime import date, datetime, timedelta, timezone

from . import __version__
from .ercot_api import api_json_to_csv_text
from .ingest import merge, parse_csv_text
from .mapping import read_mapping
from .metrics import by_group, compute
from .profile import PROFILE_ID, clear_sky_mwh
from .timeutil import ercot_interval_end_utc, utc_to_central

HUBS = ["HB_WEST", "HB_NORTH", "HB_SOUTH", "HB_HOUSTON", "HB_PAN"]
SLIM_WINDOW = ["simple_avg_basis", "solar_weighted_basis", "node_capture_price", "hub_capture_price",
               "basis_impact_usd", "negative_price_exposure", "coverage", "intervals_used",
               "intervals_expected", "generation_mwh", "withheld_reason"]
SLIM_MONTH = ["solar_weighted_basis", "simple_avg_basis", "intervals_used", "intervals_expected", "withheld_reason"]


def _series(raw_dir: str, point: str) -> tuple[dict, str]:
    files = sorted(glob.glob(os.path.join(raw_dir, f"spp_{point}_*.json")))
    batches, ptype = [], ""
    for f in files:
        with open(f, encoding="utf-8") as fh:
            rows = parse_csv_text(api_json_to_csv_text(json.load(fh)), os.path.basename(f))
        batches.append(rows)
    res = merge(batches)
    if res.rows:
        ptype = res.rows[0].point_type
    return {r.interval_end_utc: r.price_usd_mwh for r in res.rows}, ptype


def _r(v):
    return round(v, 4) if isinstance(v, float) else v


def build(raw_dir: str, mapping_zip: str, start: date, end: date, out_js: str, ac_mw: float = 100.0,
          points: list[str] | None = None) -> dict:
    first = ercot_interval_end_utc(start, 1, 1)
    last = ercot_interval_end_utc(end, 24, 4)
    exp, t = [], first
    while t <= last:
        exp.append(t)
        t += timedelta(minutes=15)
    gen = clear_sky_mwh(exp, ac_mw=ac_mw)
    month_of_cache = {k: utc_to_central(k - timedelta(minutes=15)).strftime("%Y-%m") for k in exp}
    month_of = month_of_cache.__getitem__
    hour_of = {k: utc_to_central(k - timedelta(minutes=15)).hour for k in exp}
    hour_gen = [0.0] * 24
    for k in exp:
        hour_gen[hour_of[k]] += gen[k]
    info = read_mapping(mapping_zip)
    hubs = {h: _series(raw_dir, h)[0] for h in HUBS}
    if points is None:
        points = sorted({os.path.basename(f).split("_2025-")[0][4:] for f in glob.glob(os.path.join(raw_dir, "spp_*.json"))})
    nodes = {}
    for p in points:
        if p in HUBS:
            continue
        s, ptype = _series(raw_dir, p)
        if ptype != "RN":
            continue
        ni = info.get(p)
        entry = {"load_zone": ni.load_zone if ni else None, "substation": ni.substation if ni else None,
                 "kv": ni.voltage_kv if ni else None, "history_intervals": len(s), "metrics": {}}
        for h, hs in hubs.items():
            w = compute(s, hs, gen, node=p, hub=h, intervals_expected=len(exp)).as_dict()
            mo = by_group(s, hs, gen, month_of, node=p, hub=h)
            # hour-of-day (Central, interval start) profile over the window: simple avg basis and
            # solar-weighted basis per hour; same common-interval rule, never zero-filled
            hs_n = [0] * 24; hs_b = [0.0] * 24; hs_g = [0.0] * 24; hs_gb = [0.0] * 24
            for k in exp:
                if k in s and k in hs:
                    hr = hour_of[k]; b = s[k] - hs[k]
                    hs_n[hr] += 1; hs_b[hr] += b; hs_g[hr] += gen[k]; hs_gb[hr] += gen[k] * b
            entry["metrics"][h] = {
                "window": {k: _r(w[k]) for k in SLIM_WINDOW},
                "monthly": {m: {k: _r(v.as_dict()[k]) for k in SLIM_MONTH} for m, v in mo.items()},
                "hour_avg_basis": [round(hs_b[i] / hs_n[i], 3) if hs_n[i] else None for i in range(24)],
                "hour_sw_basis": [round(hs_gb[i] / hs_g[i], 3) if hs_g[i] > 0 else None for i in range(24)],
            }
        nodes[p] = entry
    data = {"meta": {"window_operating_days": [start.isoformat(), end.isoformat()],
                     "price": "ERCOT NP6-905-CD 15-minute RT SPP (Public API)", "profile_id": PROFILE_ID,
                     "profile_ac_mw": ac_mw, "calc_version": __version__,
                     "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                     "mapping_source": os.path.basename(mapping_zip),
                     "hour_gen_mwh": [round(x, 1) for x in hour_gen],
                     "hub_for_zone": {"LZ_WEST": "HB_WEST", "LZ_NORTH": "HB_NORTH", "LZ_SOUTH": "HB_SOUTH",
                                      "LZ_HOUSTON": "HB_HOUSTON", "LZ_LCRA": "HB_SOUTH", "LZ_AEN": "HB_SOUTH",
                                      "LZ_CPS": "HB_SOUTH", "LZ_RAYBN": "HB_NORTH"},
                     "note": "Each node vs each hub over their common intervals; window withheld if coverage < 95%."},
            "hubs": HUBS, "nodes": nodes}
    os.makedirs(os.path.dirname(out_js), exist_ok=True)
    with open(out_js, "w", encoding="utf-8") as f:
        f.write("window.MAP_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
    return data
