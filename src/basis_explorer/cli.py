"""CLI.

  python -m basis_explorer ingest --raw data/raw/np6-905-cd --out data/processed/spp.csv [--points A,B,HB_WEST]
  python -m basis_explorer scan   --prices data/processed/spp.csv --hub HB_WEST [--pattern SLR] [--top 15]
  python -m basis_explorer basis  --prices data/processed/spp.csv --hub HB_WEST --nodes A,B [--start 2026-11-21 --end 2026-11-27]
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from . import __version__
from .ingest import ingest_dir, read_rows, write_rows
from .mapping import read_mapping
from .metrics import compute
from .profile import PROFILE_ID, clear_sky_mwh
from .timeutil import ercot_interval_end_utc, utc_to_central


def expected_interval_ends(start: date, end: date) -> list[datetime]:
    """All 15-minute interval ends (UTC) for operating days start..end inclusive."""
    first = ercot_interval_end_utc(start, 1, 1, "N")
    last = ercot_interval_end_utc(end, 24, 4, "N")
    out, t = [], first
    while t <= last:
        out.append(t)
        t += timedelta(minutes=15)
    return out


def _series(rows, start: date, end: date):
    s = defaultdict(dict)
    for r in rows:
        if start.isoformat() <= r.operating_day <= end.isoformat():
            s[r.settlement_point][r.interval_end_utc] = r.price_usd_mwh
    return s


def _window(rows, a, b):
    days = sorted({r.operating_day for r in rows})
    start = date.fromisoformat(a) if a else date.fromisoformat(days[0])
    end = date.fromisoformat(b) if b else date.fromisoformat(days[-1])
    return start, end


def cmd_ingest(a):
    pts = set(a.points.split(",")) if a.points else None
    res = ingest_dir(a.raw, pts)
    write_rows(res.rows, a.out)
    print(json.dumps({"files": res.files, "rows": len(res.rows), "duplicates_dropped": res.duplicates_dropped,
                      "revisions": len(res.revisions), "out": a.out}, indent=1))


def cmd_scan(a):
    rows = read_rows(a.prices)
    start, end = _window(rows, a.start, a.end)
    s = _series(rows, start, end)
    exp = expected_interval_ends(start, end)
    gen = clear_sky_mwh(exp)
    types = {r.settlement_point: r.point_type for r in rows}
    info = read_mapping(a.mapping) if a.mapping else {}
    hub = s[a.hub]
    res = []
    for name, px in s.items():
        if types.get(name) != "RN" or (a.pattern and a.pattern.upper() not in name.upper()):
            continue
        if a.zone and (name not in info or info[name].load_zone != a.zone):
            continue
        m = compute(px, hub, gen, node=name, hub=a.hub, intervals_expected=len(exp))
        if m.withheld_reason is None:
            res.append(m)
    res.sort(key=lambda m: m.solar_weighted_basis)
    print(f"{len(res)} RNs vs {a.hub}, {start}..{end}, profile={PROFILE_ID}")
    print(f"{'node':<22}{'simple':>9}{'solar-wtd':>11}{'neg%':>7}  {'zone':<9}{'substation':<12}kV")
    pick = res if len(res) <= 2 * a.top else res[: a.top] + res[-a.top:]
    for m in pick:
        ni = info.get(m.node)
        extra = f"  {ni.load_zone:<9}{ni.substation:<12}{ni.voltage_kv}" if ni else ""
        print(f"{m.node:<22}{m.simple_avg_basis:>9.2f}{m.solar_weighted_basis:>11.2f}{m.negative_price_exposure:>7.1%}{extra}")


def cmd_basis(a):
    rows = read_rows(a.prices)
    start, end = _window(rows, a.start, a.end)
    s = _series(rows, start, end)
    nodes = a.nodes.split(",")
    for n in nodes + [a.hub]:
        if n not in s:
            sys.exit(f"settlement point not found: {n}")
    exp = expected_interval_ends(start, end)
    gen = clear_sky_mwh(exp, ac_mw=a.ac_mw)
    common = set(exp)
    for n in nodes + [a.hub]:
        common &= set(s[n])
    results = [compute(s[n], s[a.hub], gen, node=n, hub=a.hub, intervals_expected=len(exp), common_keys=common)
               for n in nodes]
    meta = {"calc_version": __version__, "price": "ERCOT NP6-905-CD 15-minute RT SPP", "hub": a.hub,
            "window_operating_days": [start.isoformat(), end.isoformat()], "profile_id": PROFILE_ID,
            "profile_ac_mw": a.ac_mw, "intervals_expected": len(exp), "intervals_common": len(common)}
    print(json.dumps(meta, indent=1))
    for m in results:
        print(json.dumps(m.as_dict(), indent=1))
    if a.csv:
        os.makedirs(os.path.dirname(a.csv) or ".", exist_ok=True)
        with open(a.csv, "w", newline="", encoding="utf-8") as f:
            f.write("# " + json.dumps(meta) + "\n")
            w = csv.writer(f)
            w.writerow(["interval_end_utc", "interval_end_central", "generation_mwh", f"{a.hub}_spp"]
                       + [f"{n}_spp" for n in nodes] + [f"{n}_basis" for n in nodes])
            for t in sorted(common):
                hub = s[a.hub][t]
                w.writerow([t.strftime("%Y-%m-%dT%H:%M:%SZ"), utc_to_central(t).strftime("%Y-%m-%d %H:%M"),
                            repr(gen[t]), f"{hub:.2f}"] + [f"{s[n][t]:.2f}" for n in nodes]
                           + [f"{s[n][t] - hub:.2f}" for n in nodes])
        print(f"wrote {a.csv}")


def cmd_trend(a):
    """Monthly metrics + month x hour heatmap (Central time) -> CSVs for the web."""
    from .metrics import by_group
    rows = read_rows(a.prices)
    start, end = _window(rows, a.start, a.end)
    s = _series(rows, start, end)
    nodes = a.nodes.split(",")
    exp = expected_interval_ends(start, end)
    gen = clear_sky_mwh(exp, ac_mw=a.ac_mw)
    common = set(exp)
    for n in nodes + [a.hub]:
        common &= set(s[n])
    central = {t: utc_to_central(t - timedelta(minutes=15)) for t in exp}  # interval START, Central
    month_of = lambda t: central[t].strftime("%Y-%m")
    os.makedirs(a.outdir, exist_ok=True)
    meta = {"calc_version": __version__, "price": "ERCOT NP6-905-CD 15-minute RT SPP", "hub": a.hub,
            "window_operating_days": [start.isoformat(), end.isoformat()], "profile_id": PROFILE_ID,
            "profile_ac_mw": a.ac_mw, "intervals_expected": len(exp), "intervals_common": len(common)}
    summary = {"meta": meta, "window": {}, "monthly": {}}
    for n in nodes:
        summary["window"][n] = compute(s[n], s[a.hub], gen, node=n, hub=a.hub, intervals_expected=len(exp),
                                       common_keys=common).as_dict()
        summary["monthly"][n] = {m: v.as_dict() for m, v in
                                 by_group(s[n], s[a.hub], gen, month_of, node=n, hub=a.hub, common_keys=common).items()}
    with open(os.path.join(a.outdir, "summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=1)
    # heatmap: month x hour-of-day (Central), simple avg basis and generation-weighted basis
    cells = defaultdict(lambda: [0, 0.0, 0.0, 0.0])  # n, sum basis, sum mwh, sum mwh*basis
    for t in common:
        mo, hr = month_of(t), central[t].hour
        for n in nodes:
            b = s[n][t] - s[a.hub][t]
            c = cells[(n, mo, hr)]
            c[0] += 1; c[1] += b; c[2] += gen[t]; c[3] += gen[t] * b
    with open(os.path.join(a.outdir, "heatmap_month_hour.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["node", "month", "hour_central", "intervals", "avg_basis", "generation_mwh", "solar_weighted_basis"])
        for (n, mo, hr), (k, sb, g, gb) in sorted(cells.items()):
            w.writerow([n, mo, hr, k, f"{sb / k:.4f}", repr(g), f"{gb / g:.4f}" if g > 0 else ""])
    print(json.dumps(meta, indent=1))
    for n in nodes:
        wd = summary["window"][n]
        print(f"{n}: simple {wd['simple_avg_basis']:.2f}, solar-wtd {wd['solar_weighted_basis']:.2f} $/MWh, "
              f"impact ${wd['basis_impact_usd']:,.0f}, neg {wd['negative_price_exposure']:.1%}, cov {wd['coverage']:.4f}")
        print("  monthly solar-wtd:", ", ".join(
            f"{m[5:]}:{v['solar_weighted_basis']:.2f}" if v['solar_weighted_basis'] is not None else f"{m[5:]}:NA"
            for m, v in summary["monthly"][n].items()))


def cmd_mapdata(a):
    from .mapdata import build
    d = build(a.raw, a.mapping, date.fromisoformat(a.start), date.fromisoformat(a.end), a.out,
              tech_json=a.tech, sced_dir=a.sced, pack_dir=a.packs, summary_csv=a.summary)
    full = sum(1 for n in d["nodes"].values() if n["metrics"]["HB_WEST"]["window"]["withheld_reason"] is None)
    sced = sum(1 for n in d["nodes"].values() if n.get("sced") and n["sced"]["withheld_reason"] is None)
    print(json.dumps({"nodes": len(d["nodes"]), "clear_sky_full_window_vs_HB_WEST": full,
                      "sced_full_window": sced, "files": d["_sizes"]}, indent=1))


def cmd_fetch_api(a):
    from .ercot_api import Client, fetch_spp_pages
    repo = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    client = Client.from_env(os.path.join(repo, ".env"))
    start, end = date.fromisoformat(a.start), date.fromisoformat(a.end)
    for pt in a.points.split(","):
        files = fetch_spp_pages(client, pt, start, end, a.raw)
        print(f"{pt}: {len(files)} page(s) saved")


def cmd_ingest_api(a):
    import glob
    from .ercot_api import api_json_to_csv_text
    from .ingest import merge, parse_csv_text
    files = sorted(glob.glob(os.path.join(a.raw, "*.json")))
    batches = []
    for f in files:
        with open(f, encoding="utf-8") as fh:
            batches.append(parse_csv_text(api_json_to_csv_text(json.load(fh)), os.path.basename(f)))
    res = merge(batches, files=len(files))
    write_rows(res.rows, a.out)
    print(json.dumps({"files": res.files, "rows": len(res.rows), "duplicates_dropped": res.duplicates_dropped,
                      "revisions": len(res.revisions), "out": a.out}, indent=1))


def main(argv=None):
    p = argparse.ArgumentParser(prog="basis_explorer")
    sub = p.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("ingest"); i.add_argument("--raw", required=True); i.add_argument("--out", required=True)
    i.add_argument("--points"); i.set_defaults(f=cmd_ingest)
    sc = sub.add_parser("scan"); sc.add_argument("--prices", required=True); sc.add_argument("--hub", default="HB_WEST")
    sc.add_argument("--pattern"); sc.add_argument("--top", type=int, default=10)
    sc.add_argument("--mapping", help="NP4-160-SG zip"); sc.add_argument("--zone", help="e.g. LZ_WEST")
    sc.add_argument("--start"); sc.add_argument("--end"); sc.set_defaults(f=cmd_scan)
    b = sub.add_parser("basis"); b.add_argument("--prices", required=True); b.add_argument("--hub", default="HB_WEST")
    b.add_argument("--nodes", required=True); b.add_argument("--start"); b.add_argument("--end")
    b.add_argument("--ac-mw", type=float, default=100.0); b.add_argument("--csv"); b.set_defaults(f=cmd_basis)
    tr = sub.add_parser("trend", help="monthly + month x hour heatmap")
    tr.add_argument("--prices", required=True); tr.add_argument("--hub", default="HB_WEST")
    tr.add_argument("--nodes", required=True); tr.add_argument("--start"); tr.add_argument("--end")
    tr.add_argument("--ac-mw", type=float, default=100.0); tr.add_argument("--outdir", required=True)
    tr.set_defaults(f=cmd_trend)
    md = sub.add_parser("mapdata", help="all RNs x hubs -> web/map_data.js")
    md.add_argument("--raw", default="data/raw/api/np6-905-cd"); md.add_argument("--mapping", required=True)
    md.add_argument("--start", required=True); md.add_argument("--end", required=True)
    md.add_argument("--out", default="web/map_data.js"); md.set_defaults(f=cmd_mapdata)
    md.add_argument("--tech", default=None, help="data/exports/irr_node_tech.json")
    md.add_argument("--sced", default=None, help="dir with node_hourly_<RN>.csv.gz")
    md.add_argument("--packs", default=None, help="out dir for revenue_pack/<RN>.json")
    md.add_argument("--summary", default=None, help="out CSV, one row per node with SCED data")
    fa = sub.add_parser("fetch-api", help="ERCOT Public API -> raw JSON (needs ERCOT_* env vars or .env)")
    fa.add_argument("--points", required=True); fa.add_argument("--start", required=True); fa.add_argument("--end", required=True)
    fa.add_argument("--raw", default="data/raw/api/np6-905-cd"); fa.set_defaults(f=cmd_fetch_api)
    ia = sub.add_parser("ingest-api", help="raw API JSON -> normalized CSV")
    ia.add_argument("--raw", default="data/raw/api/np6-905-cd"); ia.add_argument("--out", required=True)
    ia.set_defaults(f=cmd_ingest_api)
    a = p.parse_args(argv)
    a.f(a)


if __name__ == "__main__":
    main()
