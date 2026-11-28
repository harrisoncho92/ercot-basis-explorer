"""Actual-profile revenue stack (SCED window). Hand-computable examples.

Two-hour example used throughout (UTC hour beginning h1, h2):
          P(MWh)  D(MWh)  C(MWh)  O=P-D-C  node $/MWh  hub $/MWh
    h1      10       8       2       0        20          25
    h2      30      25       4       1        -5          10
    sum     40      33       6       1
  hub_on_potential  = 10*25 + 30*10            = 550
  basis_effect      = 10*(20-25) + 30*(-5-10)  = -50 - 450 = -500
  curtailment_eff   = -(2*20 + 4*(-5))         = -20
  other_shortfall   = -(0*20 + 1*(-5))         = +5
  realized          = 8*20 + 25*(-5)           = 35   (= 550 - 500 - 20 + 5)
  realized price    = 35/33;  hub_capture_actual = (8*25 + 25*10)/33 = 450/33;  basis_actual = -415/33
  curtailment_share = 6/40 = 0.15;  cap_mw = 30;  days_used = 2/24
  realized $/MW (window) = 35/30;  $/MW-day = (35/30)/(2/24) = 14;  annualized [A] = 14*365 = 5110
"""
import gzip
import os
import random
import shutil
import sys
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))

from basis_explorer.metrics import (STACK_KEYS, capacity_proxy_mw, hourly_mean_price, normalize_stack,  # noqa: E402
                                    revenue_stack, stack_by_group)
from basis_explorer.mapdata import (_rd, central_hour_start, load_tech, read_node_hourly, sced_blocks,  # noqa: E402
                                    sced_hours_union)

UTC = timezone.utc
H1, H2 = datetime(2026, 6, 1, 17, tzinfo=UTC), datetime(2026, 6, 1, 18, tzinfo=UTC)
P = {H1: 10.0, H2: 30.0}
D = {H1: 8.0, H2: 25.0}
C = {H1: 2.0, H2: 4.0}
NODE = {H1: 20.0, H2: -5.0}
HUB = {H1: 25.0, H2: 10.0}


class StackHandExample(unittest.TestCase):
    def test_stack_lines(self):
        s = revenue_stack(P, D, C, NODE, HUB)
        st = s["stack_usd"]
        self.assertAlmostEqual(st["hub_on_potential"], 550.0)
        self.assertAlmostEqual(st["basis_effect"], -500.0)
        self.assertAlmostEqual(st["curtailment_effect"], -20.0)
        self.assertAlmostEqual(st["other_shortfall_effect"], 5.0)
        self.assertAlmostEqual(st["realized"], 35.0)

    def test_stack_adds_up_exactly(self):
        st = revenue_stack(P, D, C, NODE, HUB)["stack_usd"]
        self.assertEqual(st["hub_on_potential"] + st["basis_effect"] + st["curtailment_effect"]
                         + st["other_shortfall_effect"], st["realized"])  # exact for these integers

    def test_prices_and_shares(self):
        s = revenue_stack(P, D, C, NODE, HUB)
        self.assertEqual((s["potential_mwh"], s["delivered_mwh"], s["curtailed_mwh"], s["other_shortfall_mwh"]),
                         (40.0, 33.0, 6.0, 1.0))
        self.assertAlmostEqual(s["curtailment_share"], 0.15)
        self.assertAlmostEqual(s["realized_price_usd_mwh"], 35 / 33)
        self.assertAlmostEqual(s["hub_capture_actual"], 450 / 33)
        self.assertAlmostEqual(s["basis_actual"], -415 / 33)
        self.assertAlmostEqual(s["hub_capture_potential"], 550 / 40)
        self.assertAlmostEqual(s["node_capture_potential"], 50 / 40)
        self.assertAlmostEqual(s["negative_price_delivered_share"], 25 / 33)
        self.assertAlmostEqual(s["stack_usd_per_mwh_potential"]["realized"], 35 / 40)

    def test_normalization_per_mw_day_and_labelled_annualization(self):
        cap = capacity_proxy_mw(P)
        self.assertEqual(cap, 30.0)
        n = normalize_stack(revenue_stack(P, D, C, NODE, HUB)["stack_usd"], cap, 2 / 24)
        self.assertAlmostEqual(n["usd_per_mw_window"]["realized"], 35 / 30)
        self.assertAlmostEqual(n["usd_per_mw_day"]["realized"], 14.0)
        self.assertAlmostEqual(n["usd_per_mw_yr_annualized_x365_over_days"]["realized"], 5110.0)
        self.assertIsNone(normalize_stack({"realized": 1.0}, None, 1.0)["usd_per_mw_window"]["realized"])

    def test_missing_hour_dropped_from_every_line(self):
        node = {H1: 20.0}  # node price missing for h2 -> h2 leaves P, D, C and prices alike (not zero-filled)
        s = revenue_stack(P, D, C, node, HUB, hours_expected=2, min_coverage=0.4)
        self.assertEqual(s["hours_used"], 1)
        self.assertEqual(s["potential_mwh"], 10.0)
        self.assertAlmostEqual(s["realized_price_usd_mwh"], 20.0)
        self.assertAlmostEqual(s["coverage"], 0.5)
        self.assertIsNone(s["withheld_reason"])
        self.assertIn("coverage", revenue_stack(P, D, C, node, HUB, hours_expected=2)["withheld_reason"])

    def test_zero_potential_and_zero_delivered(self):
        z = {H1: 0.0}
        s = revenue_stack(z, z, z, {H1: 5.0}, {H1: 4.0})
        self.assertIsNone(s["curtailment_share"])
        self.assertIsNone(s["realized_price_usd_mwh"])
        self.assertIsNone(s["basis_actual"])
        self.assertEqual(s["withheld_reason"], "no potential MWh in window")

    def test_identity_fuzz(self):
        rng = random.Random(7)
        hs = [H1 + timedelta(hours=i) for i in range(500)]
        p = {h: rng.uniform(0, 100) for h in hs}
        d = {h: p[h] * rng.uniform(0.5, 1.05) for h in hs}
        c = {h: max(0.0, p[h] - d[h]) * rng.uniform(0, 1) for h in hs}
        n = {h: rng.uniform(-50, 300) for h in hs}
        b = {h: rng.uniform(-20, 200) for h in hs}
        s = revenue_stack(p, d, c, n, b)
        st = s["stack_usd"]
        self.assertAlmostEqual(sum(st[k] for k in STACK_KEYS[:-1]), st["realized"], delta=1e-6)
        self.assertAlmostEqual(s["basis_actual"], s["realized_price_usd_mwh"] - s["hub_capture_actual"])


def _scratch():
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_scratch_%d" % random.randrange(10**9))
    os.makedirs(d)
    return d


class HourlyPrice(unittest.TestCase):
    def test_hourly_mean_requires_four_intervals(self):
        ends = [H1 + timedelta(minutes=15 * i) for i in range(1, 8)]  # 17:15..18:45 -> hour 17 full, 18 has 3
        px = dict(zip(ends, [10.0, 20.0, 30.0, 40.0, 1.0, 1.0, 1.0]))
        hp = hourly_mean_price(px)
        self.assertEqual(hp, {H1: 25.0})


class Groups(unittest.TestCase):
    def test_monthly_and_hour_groups_sum_to_window(self):
        g = stack_by_group(P, D, C, NODE, HUB, lambda h: h.hour)
        self.assertEqual(sorted(g), [17, 18])
        self.assertAlmostEqual(g[17]["curtailment_share"], 0.2)          # 2/10
        self.assertAlmostEqual(g[18]["basis_actual"], -15.0)             # -5 - 10
        tot = sum(v["stack_usd"]["realized"] for v in g.values())
        self.assertAlmostEqual(tot, 35.0)

    def test_central_hour_label_dst(self):
        # 2026-06-01 17:00 UTC = 12:00 CDT; 2026-01-15 18:00 UTC = 12:00 CST
        self.assertEqual(central_hour_start(H1), datetime(2026, 6, 1, 12))
        self.assertEqual(central_hour_start(datetime(2026, 1, 15, 18, tzinfo=UTC)), datetime(2026, 1, 15, 12))


class SitePack(unittest.TestCase):
    def test_sced_blocks_same_hours_for_all_hubs(self):
        hubs = {"HB_A": HUB, "HB_B": {H1: 0.0}}  # HB_B lacks h2 -> h2 dropped for BOTH hubs (one denominator)
        b = sced_blocks(P, D, C, NODE, hubs, {H1, H2}, lambda h: "2026-06", lambda h: h.hour, min_coverage=0.4)
        self.assertEqual(b["node"]["hours_used"], 1)
        self.assertAlmostEqual(b["hubs"]["HB_A"]["basis_actual"], -5.0)
        self.assertAlmostEqual(b["hubs"]["HB_B"]["basis_actual"], 20.0)
        self.assertEqual(b["node"]["cap_mw"], 10.0)
        cell = b["month_hour"][("2026-06", 17)]
        self.assertAlmostEqual(cell["node_revenue_usd"], 160.0)
        self.assertAlmostEqual(cell["hub_revenue_delivered_usd"]["HB_A"], 200.0)

    def test_registered_mw_overrides_proxy(self):
        b = sced_blocks(P, D, C, NODE, {"HB_A": HUB}, {H1, H2}, lambda h: "m", lambda h: h.hour, registered_mw=50.0)
        self.assertEqual((b["node"]["cap_mw"], b["node"]["cap_method"]), (50.0, "registered_mw"))
        self.assertAlmostEqual(b["hubs"]["HB_A"]["stack_usd_per_mw_window"]["realized"], 35 / 50)

    def test_read_node_hourly_and_union(self):
        d = _scratch()
        try:
            fp = os.path.join(d, "node_hourly_X_RN.csv.gz")
            with gzip.open(fp, "wt", newline="") as f:
                f.write("hour_utc,hour_central,potential_mwh,delivered_mwh,curtailed_mwh\n"
                        "2026-06-01T17:00:00Z,2026-06-01 12:00,10,8,2\n2026-06-01T18:00:00Z,2026-06-01 13:00,30,25,4\n")
            p, dl, c = read_node_hourly(fp)
            self.assertEqual((p, dl, c), (P, D, C))
            hrs, files = sced_hours_union(d)
            self.assertEqual(hrs, {H1, H2})
            self.assertEqual(list(files), ["X_RN"])
        finally:
            shutil.rmtree(d)

    def test_load_tech_layouts(self):
        d = _scratch()
        try:
            fp = os.path.join(d, "t.json")
            with open(fp, "w") as f:
                f.write('{"meta":{},"nodes":{"A_RN":"PVGR","B_RN":{"tech":"WIND","registered_mw":"150"}}}')
            t = load_tech(fp)
            self.assertEqual(t["A_RN"], {"tech": "solar", "registered_mw": None})
            self.assertEqual(t["B_RN"], {"tech": "wind", "registered_mw": 150.0})
        finally:
            shutil.rmtree(d)

    def test_map_rounding(self):
        self.assertEqual(_rd("realized_price_usd_mwh", 12.34567), 12.346)
        self.assertEqual(_rd("basis_impact_usd", -1234.6), -1235)
        self.assertEqual(_rd("curtailment_share", 0.123456), 0.1235)
        self.assertEqual(_rd("negative_price_exposure", 0.123456), 0.1235)
        self.assertEqual(_rd("delivered_mwh", 10.06), 10.1)


class MiniBuild(unittest.TestCase):
    """End-to-end build on one operating day (2026-06-01, CDT): 5 hubs at $20, a solar RN at $15 and a wind RN
    at $30 every interval. SCED, every hour of the Central day: solar P=10, D=8, C=1 (O=1); wind P=20, D=20, C=0.
    Solar stack over 24 h: hub 240*20=4800, basis 240*(-5)=-1200, curtailment -24*15=-360, other -24*15=-360,
    realized 192*15=2880 (= 4800-1200-360-360). Wind: clear-sky n/a, simple basis +10, realized $30."""

    def setUp(self):
        import json
        import zipfile
        from datetime import date
        self.d = d = _scratch()
        raw = os.path.join(d, "raw"); os.makedirs(raw)
        fields = [{"name": n} for n in ["deliveryDate", "deliveryHour", "deliveryInterval", "settlementPoint",
                                         "settlementPointType", "settlementPointPrice", "DSTFlag"]]
        pts = {h: ("HU", 20.0) for h in ("HB_WEST", "HB_NORTH", "HB_SOUTH", "HB_HOUSTON", "HB_PAN")}
        pts.update({"SOLA_RN": ("RN", 15.0), "WNDB_RN": ("RN", 30.0)})
        for p, (typ, px) in pts.items():
            rows = [["2026-06-01", he, i, p, typ, px, False] for he in range(1, 25) for i in range(1, 5)]
            with open(os.path.join(raw, f"spp_{p}_2025-11-28_2026-11-27_p0001.json"), "w") as f:
                json.dump({"fields": fields, "data": rows}, f)
        self.mz = os.path.join(d, "map.zip")
        with zipfile.ZipFile(self.mz, "w") as z:
            z.writestr("x/Settlement_Points_1.csv", "RESOURCE_NODE,SUBSTATION,VOLTAGE_LEVEL,SETTLEMENT_LOAD_ZONE\n"
                       "SOLA_RN,SUBA,138,LZ_WEST\nWNDB_RN,SUBB,345,LZ_WEST\n")
            z.writestr("x/Resource_Node_to_Unit_1.csv", "RESOURCE_NODE,UNIT_SUBSTATION,UNIT_NAME\n")
        sced = os.path.join(d, "sced"); os.makedirs(sced)
        hrs = [datetime(2026, 6, 1, 5, tzinfo=UTC) + timedelta(hours=i) for i in range(24)]
        for rn, row in (("SOLA_RN", "10,8,1"), ("WNDB_RN", "20,20,0")):
            with gzip.open(os.path.join(sced, f"node_hourly_{rn}.csv.gz"), "wt", newline="") as f:
                f.write("hour_utc,potential_mwh,delivered_mwh,curtailed_mwh,n_units\n")
                for h in hrs:
                    f.write(h.strftime("%Y-%m-%dT%H:%M:%SZ") + "," + row + ",1\n")
        with open(os.path.join(d, "tech.json"), "w") as f:
            json.dump({"SOLA_RN": {"tech": "solar"}, "WNDB_RN": {"tech": "wind"}}, f)
        from basis_explorer.mapdata import build
        self.build = lambda split: build(raw, self.mz, date(2026, 6, 1), date(2026, 6, 1),
                                         os.path.join(d, "web", "map_data.js"), tech_json=os.path.join(d, "tech.json"),
                                         sced_dir=sced, pack_dir=os.path.join(d, "packs"),
                                         summary_csv=os.path.join(d, "summary.csv"), split_bytes=split, log=None)

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def test_solar_stack_and_hooks(self):
        out = self.build(10 ** 9)
        n = out["nodes"]["SOLA_RN"]
        self.assertEqual((n["tech"], n["clear_sky"]), ("solar", "clear-sky-v1"))
        self.assertEqual(n["sced"]["hours_used"], 24)
        self.assertAlmostEqual(n["sced"]["curtailment_share"], 0.1)
        self.assertAlmostEqual(n["sced"]["realized_price_usd_mwh"], 15.0)
        self.assertEqual(n["sced"]["cap_mw"], 10.0)
        hw = n["metrics"]["HB_WEST"]
        self.assertAlmostEqual(hw["sced"]["basis_actual"], -5.0)
        st = hw["sced"]["stack_usd_per_mw_window"]  # $ / 10 MW
        self.assertEqual((st["hub_on_potential"], st["basis_effect"], st["curtailment_effect"],
                          st["other_shortfall_effect"], st["realized"]), (480, -120, -36, -36, 288))
        self.assertEqual(hw["sced"]["stack_usd_per_mw_yr_annualized_x365_over_days"]["realized"], 288 * 365)
        self.assertEqual(hw["window"]["curtailment_share"], n["sced"]["curtailment_share"])
        self.assertEqual(hw["window"]["realized_price_usd_mwh"], 15.0)
        self.assertAlmostEqual(hw["window"]["solar_weighted_basis"], -5.0)
        self.assertTrue(os.path.exists(os.path.join(self.d, "web", "map_data.js")))

    def test_wind_clear_sky_na_and_pack(self):
        import json
        out = self.build(10 ** 9)
        w = out["nodes"]["WNDB_RN"]
        win = w["metrics"]["HB_WEST"]["window"]
        self.assertEqual((w["tech"], w["clear_sky"]), ("wind", "n/a (wind)"))
        self.assertIsNone(win["solar_weighted_basis"])
        self.assertIn("not meaningful for wind", win["withheld_reason"])
        self.assertAlmostEqual(win["simple_avg_basis"], 10.0)
        self.assertIsNone(w["metrics"]["HB_WEST"]["hour_sw_basis"])
        self.assertAlmostEqual(win["realized_price_usd_mwh"], 30.0)
        self.assertAlmostEqual(w["metrics"]["HB_WEST"]["sced"]["basis_actual"], 10.0)
        with open(os.path.join(self.d, "packs", "WNDB_RN.json")) as f:
            pk = json.load(f)
        self.assertEqual((pk["schema"], pk["tech"], pk["hub_default"]), ("revenue_pack/v1", "wind", "HB_WEST"))
        st = pk["stack_by_hub"]["HB_WEST"]["stack_usd"]
        self.assertAlmostEqual(st["realized"], 480 * 30.0)
        self.assertEqual(len(pk["month_hour_profile"]), 24)
        self.assertEqual(pk["windows"]["sced"]["window_central_days"], ["2026-06-01", "2026-06-01"])

    def test_split_files_when_too_big(self):
        out = self.build(100)
        web = os.path.join(self.d, "web")
        self.assertEqual(sorted(os.listdir(web)), ["map_data.js", "map_data_solar.js", "map_data_wind.js"])
        self.assertEqual(sorted(out["_sizes"]), ["map_data.js (loader)", "map_data_solar.js", "map_data_wind.js"])
        with open(os.path.join(web, "map_data.js")) as f:
            loader = f.read()
        self.assertIn("map_data_solar.js", loader)
        self.assertLess(len(loader), 600)
        with open(os.path.join(web, "map_data_wind.js")) as f:
            t = f.read()
        self.assertIn('"WNDB_RN"', t)
        self.assertNotIn('"SOLA_RN"', t)


if __name__ == "__main__":
    unittest.main()
