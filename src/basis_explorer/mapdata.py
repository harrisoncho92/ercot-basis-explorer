"""Build web/map_data*.js (+ revenue packs): every solar/wind RN x every hub.

Two windows, never mixed (docs/DATA_CONTRACT.md):
  * 12-month PRICE window (15-min RT SPP): clear-sky-v1 hypothetical-profile metrics (solar only; n/a for wind)
    plus profile-free simple average basis. Same as v0.1.
  * SCED window (ERCOT 60-day SCED, hourly, ~10 months, missing days excluded): actual-profile metrics from
    potential (HSL), delivered (telemetry) and curtailed (HSL - base point) MWh: curtailment share, realized
    price, actual-profile basis and the revenue stack. Not annualized except in fields that say so.

All formulas live in metrics.py; this module only joins inputs, groups, rounds and writes.
Raw API JSON is read one point at a time to keep memory small.
"""
from __future__ import annotations

import csv
import glob
import gzip
import json
import os
from datetime import date, datetime, timedelta, timezone

from . import __version__
from .ercot_api import api_json_to_csv_text
from .ingest import merge, parse_csv_text
from .mapping import read_mapping
from .metrics import (STACK_KEYS, by_group, capacity_proxy_mw, compute, hourly_mean_price, normalize_stack,
                      revenue_stack, stack_by_group)
from .profile import PROFILE_ID, clear_sky_mwh
from .timeutil import ercot_interval_end_utc, utc_to_central

HUBS = ["HB_WEST", "HB_NORTH", "HB_SOUTH", "HB_HOUSTON", "HB_PAN"]
HUB_FOR_ZONE = {"LZ_WEST": "HB_WEST", "LZ_NORTH": "HB_NORTH", "LZ_SOUTH": "HB_SOUTH", "LZ_HOUSTON": "HB_HOUSTON",
                "LZ_LCRA": "HB_SOUTH", "LZ_AEN": "HB_SOUTH", "LZ_CPS": "HB_SOUTH", "LZ_RAYBN": "HB_NORTH"}
SLIM_WINDOW = ["simple_avg_basis", "solar_weighted_basis", "node_capture_price", "hub_capture_price",
               "basis_impact_usd", "negative_price_exposure", "coverage", "intervals_used",
               "intervals_expected", "generation_mwh", "withheld_reason"]
SLIM_MONTH = ["solar_weighted_basis", "simple_avg_basis", "intervals_used", "intervals_expected", "withheld_reason"]
WIND_NA = "clear-sky solar profile is not meaningful for wind; use the actual-profile (SCED) metrics"
SPLIT_BYTES = 4_000_000


# ------------------------------------------------------------------ rounding (map only; packs keep 6 dp)
def _rd(k, v):
    """Key-aware rounding for the web file: $ -> 0 dp, MWh -> 1 dp, shares/coverage -> 4 dp, $/MWh -> 3 dp."""
    if not isinstance(v, float):
        return v
    if k.endswith("_usd") or k.startswith("usd_per_mw") or k == "usd":
        return round(v)
    if "share" in k or "coverage" in k or "exposure" in k:
        return round(v, 4)
    if "usd_mwh" in k or "price" in k or "capture" in k or "basis" in k:
        return round(v, 3)
    if k.endswith("_mwh") or k.endswith("_mw"):
        return round(v, 1)
    return round(v, 3)


def _r6(v):
    return round(v, 6) if isinstance(v, float) else v


# ------------------------------------------------------------------ inputs
def _series(raw_dir: str, point: str) -> tuple[dict, str, list]:
    files = sorted(glob.glob(os.path.join(raw_dir, f"spp_{point}_*.json")))
    batches, ptype = [], ""
    for f in files:
        with open(f, encoding="utf-8") as fh:
            rows = parse_csv_text(api_json_to_csv_text(json.load(fh)), os.path.basename(f))
        batches.append(rows)
    res = merge(batches)
    if res.rows:
        ptype = res.rows[0].point_type
    return {r.interval_end_utc: r.price_usd_mwh for r in res.rows}, ptype, [os.path.basename(f) for f in files]


def _norm_tech(t):
    s = str(t or "").strip().lower()
    if s in ("pvgr", "solar", "pv", "slr"):
        return "solar"
    if s in ("wind", "wgr"):
        return "wind"
    return s or None


def load_tech(path: str | None) -> dict:
    """irr_node_tech.json -> {rn: {"tech": solar|wind|..., "registered_mw": float|None}}. Tolerant of
    {rn: "PVGR"}, {rn: {"tech": ..}}, {"nodes": {...}} and [{"rn": .., "tech": ..}] layouts."""
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    if isinstance(d, dict) and isinstance(d.get("nodes"), (dict, list)):
        d = d["nodes"]
    if isinstance(d, list):
        d = {(x.get("rn") or x.get("node") or x.get("resource_node")): x for x in d}
    out = {}
    for rn, v in d.items():
        if not rn or rn == "meta":
            continue
        if isinstance(v, dict):
            tech = v.get("tech") or v.get("type") or v.get("technology")
            reg = v.get("registered_mw") or v.get("capacity_mw") or v.get("reg_mw")
        else:
            tech, reg = v, None
        out[rn] = {"tech": _norm_tech(tech), "registered_mw": float(reg) if reg not in (None, "") else None}
    return out


def _parse_hour(s: str) -> datetime:
    s = s.strip().replace("Z", "+00:00").replace(" ", "T")
    t = datetime.fromisoformat(s)
    return t.replace(tzinfo=timezone.utc) if t.tzinfo is None else t.astimezone(timezone.utc)


def _cols(head):
    low = [h.strip().lower() for h in head]

    def find(*cands, contains=None):
        for c in cands:
            if c in low:
                return low.index(c)
        if contains:
            for i, h in enumerate(low):
                if contains in h:
                    return i
        raise KeyError(f"column {cands or contains} not in {head}")
    return (find("hour_utc", "utc_hour", "hour_beginning_utc", "hour_start_utc", contains="utc"),
            find("potential_mwh", contains="potential"), find("delivered_mwh", contains="delivered"),
            find("curtailed_mwh", contains="curtailed"))


def read_node_hourly(path: str) -> tuple[dict, dict, dict]:
    """node_hourly_<RN>.csv.gz -> (potential, delivered, curtailed) MWh keyed by UTC hour beginning.
    Duplicate hour keys are summed (several rows per hour would be several units of the same node)."""
    P, D, C = {}, {}, {}
    op = gzip.open if path.endswith(".gz") else open
    with op(path, "rt", newline="", encoding="utf-8") as f:
        rd = csv.reader(f)
        ih, ip, idl, ic = _cols(next(rd))
        for r in rd:
            if not r or not r[ih]:
                continue
            h = _parse_hour(r[ih])
            P[h] = P.get(h, 0.0) + float(r[ip] or 0)
            D[h] = D.get(h, 0.0) + float(r[idl] or 0)
            C[h] = C.get(h, 0.0) + float(r[ic] or 0)
    return P, D, C


def sced_hours_union(sced_dir: str) -> tuple[set, dict]:
    """System-level SCED availability: union of UTC hours over all node files (a day missing from the ERCOT
    archive is missing for every node, so it is excluded from every node's expected hours)."""
    hours, files = set(), {}
    for fp in sorted(glob.glob(os.path.join(sced_dir, "node_hourly_*.csv*"))):
        rn = os.path.basename(fp)[len("node_hourly_"):].split(".csv")[0]
        files[rn] = fp
        op = gzip.open if fp.endswith(".gz") else open
        with op(fp, "rt", newline="", encoding="utf-8") as f:
            rd = csv.reader(f)
            ih = _cols(next(rd))[0]
            for r in rd:
                if r and r[ih]:
                    hours.add(r[ih])
    return {_parse_hour(h) for h in hours}, files


def central_hour_start(hb_utc: datetime) -> datetime:
    """UTC hour beginning -> Central wall-clock hour beginning (DST aware via timeutil)."""
    return utc_to_central(hb_utc + timedelta(minutes=15)) - timedelta(minutes=15)


# ------------------------------------------------------------------ SCED (actual-profile) blocks
def sced_blocks(P: dict, D: dict, C: dict, node_ph: dict, hubs_ph: dict, expected: set, month_of, hour_of,
                registered_mw: float | None = None, min_coverage: float = 0.95) -> dict:
    """Everything actual-profile for one node. Common hours = SCED AND node hourly price AND every hub's
    hourly price (so all hubs share one denominator). Returns full-precision dicts:
      node: window totals, capacity proxy, monthly + hour-of-day (curtailment share, realized price, MWh)
      hubs: {hub: capture/basis, $ stack + normalized stack, monthly + hour-of-day basis_actual}
      month_hour: {(month, hour): MWh, node $ and per-hub $} cells for the PF engine pack."""
    common = set(P) & set(node_ph) & set(expected)
    for hp in hubs_ph.values():
        common &= set(hp)
    h0 = next(iter(hubs_ph))
    w = revenue_stack(P, D, C, node_ph, hubs_ph[h0], hours=common, hours_expected=len(expected),
                      min_coverage=min_coverage)
    cap_est = capacity_proxy_mw({h: P[h] for h in common})
    cap, cap_method = (registered_mw, "registered_mw") if registered_mw else (cap_est, "max_hourly_potential_mwh_per_1h")
    days = w["hours_used"] / 24.0 if w["hours_used"] else None
    mo = stack_by_group(P, D, C, node_ph, hubs_ph[h0], month_of, hours=common, expected_hours=expected,
                        min_coverage=min_coverage)
    hr = stack_by_group(P, D, C, node_ph, hubs_ph[h0], hour_of, hours=common, expected_hours=expected,
                        min_coverage=min_coverage)
    node_keys = ("hours_used", "hours_expected", "coverage", "potential_mwh", "delivered_mwh", "curtailed_mwh",
                 "other_shortfall_mwh", "curtailment_share", "realized_price_usd_mwh",
                 "negative_price_delivered_share", "withheld_reason")
    node = {k: w[k] for k in node_keys}
    node.update(days_used=days, cap_mw=cap, cap_method=cap_method, cap_mw_max_hourly_potential=cap_est,
                monthly={m: {k: v[k] for k in node_keys} for m, v in mo.items()},
                hour_of_day={h: {k: v[k] for k in node_keys} for h, v in hr.items()})
    hubs = {}
    for hub, hp in hubs_ph.items():
        s = revenue_stack(P, D, C, node_ph, hp, hours=common, hours_expected=len(expected),
                          min_coverage=min_coverage)
        smo = stack_by_group(P, D, C, node_ph, hp, month_of, hours=common, expected_hours=expected,
                             min_coverage=min_coverage)
        shr = stack_by_group(P, D, C, node_ph, hp, hour_of, hours=common, expected_hours=expected,
                             min_coverage=min_coverage)
        hubs[hub] = {"hub_capture_actual": s["hub_capture_actual"], "basis_actual": s["basis_actual"],
                     "hub_capture_potential": s["hub_capture_potential"],
                     "node_capture_potential": s["node_capture_potential"],
                     "stack_usd": s["stack_usd"], "stack_usd_per_mwh_potential": s["stack_usd_per_mwh_potential"],
                     **{"stack_" + k: v for k, v in normalize_stack(s["stack_usd"], cap, days).items()},
                     "withheld_reason": s["withheld_reason"],
                     "monthly": {m: {"basis_actual": v["basis_actual"], "hub_capture_actual": v["hub_capture_actual"],
                                     "stack_usd": v["stack_usd"], "withheld_reason": v["withheld_reason"]}
                                 for m, v in smo.items()},
                     "hour_of_day": {h: {"basis_actual": v["basis_actual"], "hub_capture_actual": v["hub_capture_actual"],
                                         "withheld_reason": v["withheld_reason"]} for h, v in shr.items()}}
    # month x hour-of-day cells (sums only; the PF engine re-derives prices from sums)
    cells = {}
    for h in common:
        key = (month_of(h), hour_of(h))
        c = cells.setdefault(key, {"hours": 0, "potential_mwh": 0.0, "delivered_mwh": 0.0, "curtailed_mwh": 0.0,
                                   "node_revenue_usd": 0.0, "node_price_sum": 0.0,
                                   "hub_revenue_delivered_usd": {hb: 0.0 for hb in hubs_ph}})
        c["hours"] += 1
        c["potential_mwh"] += P[h]; c["delivered_mwh"] += D[h]; c["curtailed_mwh"] += C[h]
        c["node_revenue_usd"] += D[h] * node_ph[h]; c["node_price_sum"] += node_ph[h]
        for hb, hp in hubs_ph.items():
            c["hub_revenue_delivered_usd"][hb] += D[h] * hp[h]
    return {"node": node, "hubs": hubs, "month_hour": cells, "common_hours": len(common)}


def _map_node_sced(b: dict) -> dict:
    """Slim, rounded node-level SCED block for the web file."""
    n = b["node"]
    keep = ("hours_used", "hours_expected", "coverage", "withheld_reason", "days_used", "cap_mw", "cap_method",
            "potential_mwh", "delivered_mwh", "curtailed_mwh", "other_shortfall_mwh", "curtailment_share",
            "realized_price_usd_mwh", "negative_price_delivered_share")
    out = {k: _rd(k, n[k]) for k in keep}
    wh = n["withheld_reason"] is not None
    out["monthly"] = {m: ({"withheld_reason": v["withheld_reason"], "coverage": _rd("coverage", v["coverage"])}
                          if v["withheld_reason"] else
                          {k: _rd(k, v[k]) for k in ("curtailment_share", "realized_price_usd_mwh", "delivered_mwh")})
                      for m, v in n["monthly"].items()}
    hod = [n["hour_of_day"].get(h) for h in range(24)]
    ok = lambda v: v is not None and not v["withheld_reason"] and not wh
    out["hour_curtailment_share"] = [_rd("share", v["curtailment_share"]) if ok(v) else None for v in hod]
    out["hour_realized_price"] = [_rd("p", v["realized_price_usd_mwh"]) if ok(v) else None for v in hod]
    out["hour_delivered_mwh"] = [_rd("_mwh", v["delivered_mwh"]) if ok(v) else None for v in hod]
    if wh:  # never show partial-coverage totals as if they were the window
        for k in ("curtailment_share", "realized_price_usd_mwh", "negative_price_delivered_share"):
            out[k] = None
    return out


def _map_hub_sced(hb: dict, withheld: bool) -> dict:
    if withheld or hb["withheld_reason"]:
        return {"withheld_reason": hb["withheld_reason"] or "SCED window withheld"}
    sk = lambda d, unit: {k: _rd(unit, d[k]) for k in STACK_KEYS}
    return {"hub_capture_actual": _rd("p", hb["hub_capture_actual"]), "basis_actual": _rd("p", hb["basis_actual"]),
            "stack_usd_per_mwh_potential": sk(hb["stack_usd_per_mwh_potential"], "p"),
            "stack_usd_per_mw_window": sk(hb["stack_usd_per_mw_window"], "usd_per_mw"),
            "stack_usd_per_mw_yr_annualized_x365_over_days": sk(hb["stack_usd_per_mw_yr_annualized_x365_over_days"],
                                                                 "usd_per_mw"),
            "monthly_basis_actual": {m: (None if v["withheld_reason"] else _rd("p", v["basis_actual"]))
                                     for m, v in hb["monthly"].items()},
            "hour_basis_actual": [(None if (hb["hour_of_day"].get(h) is None or hb["hour_of_day"][h]["withheld_reason"])
                                   else _rd("p", hb["hour_of_day"][h]["basis_actual"])) for h in range(24)]}


def _pack(rn, tech, info, hub_default, b, sced_meta, price_meta, clear_sky, sources) -> dict:
    """Site revenue pack (PF engine input). Full precision (6 dp); windows and caveats explicit."""
    r = lambda o: ({k: r(v) for k, v in o.items()} if isinstance(o, dict) else
                   [r(v) for v in o] if isinstance(o, list) else _r6(o))
    out = {"schema": "revenue_pack/v1", "rn": rn, "tech": tech, "calc_version": __version__,
           "load_zone": info.get("load_zone"), "substation": info.get("substation"), "kv": info.get("kv"),
           "hub_default": hub_default, "hubs": HUBS,
           "windows": {"price_12m": price_meta, "sced": sced_meta},
           "caveats": ["Historical, estimated from public ERCOT data; not a forecast and not bankable.",
                       "SCED window differs from the 12-month price window; values are for the SCED window only "
                       "unless a field name says annualized_x365_over_days [A].",
                       "Curtailment = HSL minus base point (status ON); includes congestion, ramp and economic "
                       "dispatch-down, not only ERCOT-directed curtailment.",
                       "Hourly price = mean of four 15-min RT SPPs; delivered MWh assumed flat within the hour.",
                       "Partial year (missing Oct-Nov and 10 archive days): curtailment is seasonal, so "
                       "annualized $/MW-yr is biased."],
           "sources": sources}
    if b is None:
        out["sced"] = None
    else:
        out["capacity"] = {"cap_mw": b["node"]["cap_mw"], "method": b["node"]["cap_method"],
                           "max_hourly_potential_mw": b["node"]["cap_mw_max_hourly_potential"]}
        out["sced"] = r({k: v for k, v in b["node"].items() if k not in ("monthly", "hour_of_day")})
        out["sced_monthly"] = r(b["node"]["monthly"])
        out["sced_hour_of_day_central"] = r({str(h): v for h, v in b["node"]["hour_of_day"].items()})
        out["stack_by_hub"] = r({h: {k: v for k, v in hb.items() if k not in ("monthly", "hour_of_day")}
                                 for h, hb in b["hubs"].items()})
        out["basis_actual_monthly_by_hub"] = r({h: hb["monthly"] for h, hb in b["hubs"].items()})
        out["basis_actual_hour_of_day_by_hub"] = r({h: {str(k): v for k, v in hb["hour_of_day"].items()}
                                                    for h, hb in b["hubs"].items()})
        out["month_hour_profile"] = r([{"month": m, "hour_central": h, **c}
                                       for (m, h), c in sorted(b["month_hour"].items())])
    out["clear_sky_12m"] = clear_sky
    return out


def _write_js(path: str, data: dict, merge_safe: bool):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    body = json.dumps(data, separators=(",", ":"))
    with open(path, "w", encoding="utf-8") as f:
        if merge_safe:  # several part files can be loaded in any order; nodes are merged into window.MAP_DATA
            f.write("(function(d){var M=window.MAP_DATA;if(!M){window.MAP_DATA=d;return;}"
                    "for(var k in d.nodes)M.nodes[k]=d.nodes[k];M.meta.parts=(M.meta.parts||[]).concat(d.meta.parts);})("
                    + body + ");\n")
        else:
            f.write("window.MAP_DATA = " + body + ";\n")
    return os.path.getsize(path)


# ------------------------------------------------------------------ build
def build(raw_dir: str, mapping_zip: str, start: date, end: date, out_js: str, ac_mw: float = 100.0,
          points: list[str] | None = None, tech_json: str | None = None, sced_dir: str | None = None,
          pack_dir: str | None = None, summary_csv: str | None = None, split_bytes: int = SPLIT_BYTES,
          log=print) -> dict:
    first = ercot_interval_end_utc(start, 1, 1)
    last = ercot_interval_end_utc(end, 24, 4)
    exp, t = [], first
    while t <= last:
        exp.append(t)
        t += timedelta(minutes=15)
    gen = clear_sky_mwh(exp, ac_mw=ac_mw)
    flat = {k: 1.0 for k in exp}  # profile-free weights: only simple_avg_basis/coverage are used from it
    month_of = {k: utc_to_central(k - timedelta(minutes=15)).strftime("%Y-%m") for k in exp}.__getitem__
    hour_of = {k: utc_to_central(k - timedelta(minutes=15)).hour for k in exp}
    hour_gen = [0.0] * 24
    for k in exp:
        hour_gen[hour_of[k]] += gen[k]
    info = read_mapping(mapping_zip)
    hubs, hub_files = {}, {}
    for h in HUBS:
        hubs[h], _, hub_files[h] = _series(raw_dir, h)
    hubs_ph = {h: hourly_mean_price(s) for h, s in hubs.items()}
    techs = load_tech(tech_json)
    if points is None:
        on_disk = sorted({os.path.basename(f).split("_2025-")[0][4:] for f in glob.glob(os.path.join(raw_dir, "spp_*.json"))})
        points = sorted(set(on_disk) & set(techs)) if techs else on_disk

    # SCED availability (system level) and Central labels for SCED hours
    sced_hours, sced_files = (sced_hours_union(sced_dir) if sced_dir and os.path.isdir(sced_dir) else (set(), {}))
    cen = {h: central_hour_start(h) for h in sced_hours}
    s_month = lambda h: cen[h].strftime("%Y-%m")
    s_hour = lambda h: cen[h].hour
    sced_meta = None
    if sced_hours:
        days = sorted({c.date() for c in cen.values()})
        all_days = [days[0] + timedelta(days=i) for i in range((days[-1] - days[0]).days + 1)]
        missing = [d.isoformat() for d in all_days if d not in set(days)]
        sced_meta = {"window_central_days": [days[0].isoformat(), days[-1].isoformat()],
                     "calendar_days": len(all_days), "days_available": len(days), "missing_days": missing,
                     "hours_expected": len(sced_hours),
                     "source": "ERCOT NP3-965-ER 60-Day SCED Gen Resource Data (PVGR, WIND), aggregated to "
                               "node-hours by the data scientist; method data/exports/CURTAILMENT_METHOD.md",
                     "price": "hourly mean of NP6-905-CD 15-min RT SPP (4 of 4 intervals required)",
                     "stack_valuation": "curtailed and other-shortfall MWh valued at the NODE hourly price",
                     "capacity_proxy": "registered MW if available, else max hourly potential MWh / 1 h",
                     "normalization": "usd_per_mw_window = $ / cap_mw; usd_per_mw_day = $ / cap_mw / days_used "
                                      "(days_used = hours_used / 24); annualized_x365_over_days = usd_per_mw_day x 365 [A]",
                     "note": "SCED window differs from the 12-month price window. Not annualized unless the field "
                             "name says annualized_x365_over_days."}
    price_meta = {"operating_days": [start.isoformat(), end.isoformat()], "intervals_expected": len(exp),
                  "price": "ERCOT NP6-905-CD 15-minute RT SPP (Public API)", "profile_id": PROFILE_ID,
                  "profile_ac_mw": ac_mw}

    nodes, summary, sys_tot = {}, [], {}
    for i, p in enumerate(points):
        if p in HUBS:
            continue
        s, ptype, pfiles = _series(raw_dir, p)
        if ptype != "RN":
            continue
        ni = info.get(p)
        tinfo = techs.get(p, {})
        tech = tinfo.get("tech")
        is_wind = tech is not None and tech != "solar"   # wind, or "both" (solar + wind units on one RN)
        base = {"load_zone": ni.load_zone if ni else None, "substation": ni.substation if ni else None,
                "kv": ni.voltage_kv if ni else None}
        hub_default = HUB_FOR_ZONE.get(base["load_zone"])
        entry = {**base, "tech": tech, "clear_sky": f"n/a ({tech})" if is_wind else PROFILE_ID,
                 "history_intervals": len(s), "metrics": {}}
        # --- actual profile (SCED window)
        b = None
        if p in sced_files:
            P, D, C = read_node_hourly(sced_files[p])
            b = sced_blocks(P, D, C, hourly_mean_price(s), hubs_ph, sced_hours, s_month, s_hour,
                            registered_mw=tinfo.get("registered_mw"))
            entry["sced"] = _map_node_sced(b)
            tt = sys_tot.setdefault(tech or "unknown", {"nodes": 0, "potential_mwh": 0.0, "delivered_mwh": 0.0,
                                                        "curtailed_mwh": 0.0, "realized_revenue_usd": 0.0})
            tt["nodes"] += 1
            for k in ("potential_mwh", "delivered_mwh", "curtailed_mwh"):
                tt[k] += b["node"][k]
            tt["realized_revenue_usd"] += b["hubs"][HUBS[0]]["stack_usd"]["realized"]
        else:
            entry["sced"] = None
        wh = b is None or b["node"]["withheld_reason"] is not None
        # --- 12-month price window (clear-sky for solar; profile-free simple basis for wind)
        clear_pack = {}
        for h, hs in hubs.items():
            if is_wind:
                wf = compute(s, hs, flat, node=p, hub=h, intervals_expected=len(exp)).as_dict()
                mof = by_group(s, hs, flat, month_of, node=p, hub=h)
                win = {k: None for k in SLIM_WINDOW}
                win.update(simple_avg_basis=_rd("p", wf["simple_avg_basis"]), coverage=_rd("coverage", wf["coverage"]),
                           intervals_used=wf["intervals_used"], intervals_expected=wf["intervals_expected"],
                           withheld_reason=WIND_NA if wf["withheld_reason"] is None else wf["withheld_reason"])
                monthly = {m: {"solar_weighted_basis": None, "simple_avg_basis": _rd("p", v.simple_avg_basis),
                               "intervals_used": v.intervals_used, "intervals_expected": v.intervals_expected,
                               "withheld_reason": v.withheld_reason or f"n/a ({tech})"} for m, v in mof.items()}
                g = flat
            else:
                w = compute(s, hs, gen, node=p, hub=h, intervals_expected=len(exp)).as_dict()
                mo = by_group(s, hs, gen, month_of, node=p, hub=h)
                win = {k: _rd(k, w[k]) for k in SLIM_WINDOW}
                monthly = {m: {k: _rd(k, v.as_dict()[k]) for k in SLIM_MONTH} for m, v in mo.items()}
                g = gen
            hs_n = [0] * 24; hs_b = [0.0] * 24; hs_g = [0.0] * 24; hs_gb = [0.0] * 24
            for k in exp:
                if k in s and k in hs:
                    hr = hour_of[k]; bb = s[k] - hs[k]
                    hs_n[hr] += 1; hs_b[hr] += bb; hs_g[hr] += g[k]; hs_gb[hr] += g[k] * bb
            # actual-profile hooks read by sitecheck.js (SCED window values; see metrics[hub].sced + node.sced)
            win["curtailment_share"] = None if wh else _rd("share", b["node"]["curtailment_share"])
            win["realized_price_usd_mwh"] = None if wh else _rd("p", b["node"]["realized_price_usd_mwh"])
            entry["metrics"][h] = {
                "window": win, "monthly": monthly,
                "hour_avg_basis": [round(hs_b[j] / hs_n[j], 3) if hs_n[j] else None for j in range(24)],
                "hour_sw_basis": (None if is_wind else
                                  [round(hs_gb[j] / hs_g[j], 3) if hs_g[j] > 0 else None for j in range(24)]),
                "sced": None if b is None else _map_hub_sced(b["hubs"][h], wh)}
            clear_pack[h] = {"window": win, "monthly": monthly}
        nodes[p] = entry
        sources = {"prices_np6_905_cd": pfiles, "hub_prices": hub_files,
                   "sced_node_hourly": os.path.basename(sced_files[p]) if p in sced_files else None,
                   "tech": os.path.basename(tech_json) if tech_json else None,
                   "mapping_np4_160_sg": os.path.basename(mapping_zip),
                   "method": "data/exports/CURTAILMENT_METHOD.md; docs/DATA_CONTRACT.md"}
        if pack_dir:
            os.makedirs(pack_dir, exist_ok=True)
            with open(os.path.join(pack_dir, f"{p}.json"), "w", encoding="utf-8") as f:
                json.dump(_pack(p, tech, base, hub_default, b, sced_meta, price_meta, clear_pack, sources), f,
                          separators=(",", ":"))
        if b is not None:
            hd = b["hubs"].get(hub_default or HUBS[0])
            n_ = b["node"]
            summary.append({"rn": p, "tech": tech, "load_zone": base["load_zone"], "hub": hub_default or HUBS[0],
                            "hours_used": n_["hours_used"], "coverage": _r6(n_["coverage"]),
                            "withheld_reason": n_["withheld_reason"] or "", "cap_mw": _r6(n_["cap_mw"]),
                            "potential_mwh": _r6(n_["potential_mwh"]), "delivered_mwh": _r6(n_["delivered_mwh"]),
                            "curtailed_mwh": _r6(n_["curtailed_mwh"]), "curtailment_share": _r6(n_["curtailment_share"]),
                            "realized_price_usd_mwh": _r6(n_["realized_price_usd_mwh"]),
                            "hub_capture_actual": _r6(hd["hub_capture_actual"]), "basis_actual": _r6(hd["basis_actual"]),
                            **{"usd_per_mw_window_" + k: _r6(hd["stack_usd_per_mw_window"][k]) for k in STACK_KEYS}})
        if log and (i + 1) % 25 == 0:
            log(f"  {i + 1}/{len(points)} nodes")

    for tt in sys_tot.values():
        tt["curtailment_share"] = tt["curtailed_mwh"] / tt["potential_mwh"] if tt["potential_mwh"] else None
        tt["realized_price_usd_mwh"] = tt["realized_revenue_usd"] / tt["delivered_mwh"] if tt["delivered_mwh"] else None
        for k in list(tt):
            tt[k] = _rd(k, tt[k]) if k != "realized_revenue_usd" else round(tt[k])
    meta = {"window_operating_days": [start.isoformat(), end.isoformat()],
            "price": "ERCOT NP6-905-CD 15-minute RT SPP (Public API)", "profile_id": PROFILE_ID,
            "profile_ac_mw": ac_mw, "calc_version": __version__,
            "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "mapping_source": os.path.basename(mapping_zip),
            "hour_gen_mwh": [round(x, 1) for x in hour_gen],
            "hub_for_zone": HUB_FOR_ZONE,
            "sced": sced_meta, "sced_system_by_tech": sys_tot,
            "note": "Each node vs each hub over their common intervals; window withheld if coverage < 95%. "
                    "Clear-sky (hypothetical) metrics use the 12-month price window and are n/a for wind. "
                    "window.curtailment_share / window.realized_price_usd_mwh and every 'sced' block use the SCED "
                    "window (meta.sced), a different, shorter window."}
    data = {"meta": meta, "hubs": HUBS, "nodes": nodes}
    sizes = {}
    full = _write_js(out_js, {**data, "meta": {**meta, "parts": ["all"]}}, merge_safe=False)
    if full > split_bytes:
        d0 = os.path.dirname(out_js)
        parts = ["map_data_solar.js", "map_data_wind.js"]
        # out_js becomes a tiny synchronous loader so pages that include map_data.js keep working unchanged;
        # the engineer may replace it with explicit <script> tags for the part files.
        with open(out_js, "w", encoding="utf-8") as fh:
            fh.write("/* map data is split by tech (docs/DATA_CONTRACT.md); this loader pulls the parts in order */\n"
                     "(function(){var s=document.currentScript,q=s&&s.src.indexOf(\"?\")>=0?s.src.slice(s.src.indexOf(\"?\")):\"\";"
                     + "".join("document.write('<script src=\"%s'+q+'\"><\\/script>');" % p for p in parts) + "})();\n")
        sizes[os.path.basename(out_js) + " (loader)"] = os.path.getsize(out_js)
        for tech in ("solar", "wind"):  # the wind file also carries non-solar mixes (tech "both")
            part = {k: v for k, v in nodes.items() if ((v["tech"] or "solar") == "solar") == (tech == "solar")}
            sizes[f"map_data_{tech}.js"] = _write_js(os.path.join(d0, f"map_data_{tech}.js"),
                                                     {"meta": {**meta, "parts": [tech]}, "hubs": HUBS, "nodes": part},
                                                     merge_safe=True)
    else:
        sizes[os.path.basename(out_js)] = full
    if summary_csv and summary:
        os.makedirs(os.path.dirname(summary_csv) or ".", exist_ok=True)
        with open(summary_csv, "w", newline="", encoding="utf-8") as f:
            wr = csv.DictWriter(f, fieldnames=list(summary[0]))
            wr.writeheader()
            wr.writerows(summary)
    data["_sizes"] = sizes
    data["_summary"] = summary
    return data
