"""Core tests (stdlib unittest; also runs under pytest).

  python -m unittest discover -s tests -v      (from repo root, with src on path)
"""
import os
import sys
import unittest
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))

from basis_explorer.ingest import EXPECTED_HEADER, SchemaError, merge, parse_csv_text  # noqa: E402
from basis_explorer.metrics import compute, mw_to_mwh  # noqa: E402
from basis_explorer.timeutil import dst_bounds, ercot_interval_end_utc, utc_to_central  # noqa: E402

UTC = timezone.utc


def T(*a):
    return datetime(*a, tzinfo=UTC)


class HandExample(unittest.TestCase):
    """PLAN.md 손계산 검증 예제."""

    def test_plan_example(self):
        t1, t2 = T(2026, 6, 1, 17), T(2026, 6, 1, 18)
        node = {t1: 25.0, t2: 13.0}
        hub = {t1: 20.0, t2: 20.0}  # basis +5, -7
        gen = {t1: 10.0, t2: 30.0}
        m = compute(node, hub, gen)
        self.assertAlmostEqual(m.simple_avg_basis, -1.0)
        self.assertAlmostEqual(m.solar_weighted_basis, -4.0)
        self.assertAlmostEqual(m.basis_impact_usd, -160.0)
        self.assertAlmostEqual(m.node_capture_price, (10 * 25 + 30 * 13) / 40)
        self.assertAlmostEqual(m.negative_price_exposure, 0.0)

    def test_mw_to_mwh(self):
        self.assertAlmostEqual(mw_to_mwh(100), 25.0)


class Metrics(unittest.TestCase):
    def test_negative_price_exposure(self):
        t = [T(2026, 6, 1, h) for h in (17, 18, 19)]
        node = dict(zip(t, [-5.0, 10.0, -1.0]))
        hub = dict(zip(t, [0.0, 0.0, 0.0]))
        gen = dict(zip(t, [10.0, 20.0, 10.0]))
        self.assertAlmostEqual(compute(node, hub, gen).negative_price_exposure, 0.5)

    def test_missing_not_zero_filled_and_withheld(self):
        t = [T(2026, 6, 1, 17) + timedelta(minutes=15 * i) for i in range(20)]
        gen = {k: 5.0 for k in t}
        hub = {k: 10.0 for k in t}
        node = {k: 8.0 for k in t[:18]}  # 2 of 20 missing = 90% coverage
        m = compute(node, hub, gen, min_coverage=0.95)
        self.assertIsNone(m.solar_weighted_basis)
        self.assertIn("coverage", m.withheld_reason)
        m2 = compute(node, hub, gen, min_coverage=0.80)
        self.assertEqual(m2.intervals_used, 18)
        self.assertAlmostEqual(m2.solar_weighted_basis, -2.0)  # not diluted by zero-filled gaps

    def test_common_keys_same_denominator(self):
        t = [T(2026, 6, 1, h) for h in (17, 18)]
        gen = {k: 10.0 for k in t}
        hub = {k: 0.0 for k in t}
        a = {t[0]: 1.0, t[1]: 3.0}
        b = {t[0]: 1.0}
        common = set(a) & set(b) & set(hub)
        ma = compute(a, hub, gen, common_keys=common, min_coverage=0.5)
        mb = compute(b, hub, gen, common_keys=common, min_coverage=0.5)
        self.assertEqual(ma.generation_mwh, mb.generation_mwh)
        self.assertAlmostEqual(ma.solar_weighted_basis, 1.0)


class TimeConversion(unittest.TestCase):
    def test_dst_bounds_2026(self):
        self.assertEqual(dst_bounds(2026), (date(2026, 3, 8), date(2026, 11, 1)))

    def test_standard_time(self):
        # 2026-11-21 HE01 int1 = 00:15 CST = 06:15 UTC
        self.assertEqual(ercot_interval_end_utc(date(2026, 11, 21), 1, 1), T(2026, 11, 21, 6, 15))
        # HE24 int4 = 24:00 CST = next day 06:00 UTC
        self.assertEqual(ercot_interval_end_utc(date(2026, 11, 21), 24, 4), T(2026, 11, 22, 6, 0))

    def test_daylight_time(self):
        self.assertEqual(ercot_interval_end_utc(date(2026, 7, 1), 15, 2), T(2026, 7, 1, 19, 30))

    def test_fall_back_repeated_hour(self):
        d = date(2026, 11, 1)
        first = [ercot_interval_end_utc(d, 2, i, "N") for i in range(1, 5)]
        repeat = [ercot_interval_end_utc(d, 2, i, "Y") for i in range(1, 5)]
        self.assertEqual(first, [T(2026, 11, 1, 6, 15 * i) if i < 4 else T(2026, 11, 1, 7) for i in range(1, 5)])
        self.assertEqual(repeat[-1], T(2026, 11, 1, 8))
        # whole fall-back day: 25 hours = 100 unique, contiguous interval ends
        keys = []
        for he in range(1, 25):
            for i in range(1, 5):
                keys.append(ercot_interval_end_utc(d, he, i, "N"))
                if he == 2:
                    keys.append(ercot_interval_end_utc(d, he, i, "Y"))
        keys = sorted(set(keys))
        self.assertEqual(len(keys), 100)
        self.assertTrue(all(b - a == timedelta(minutes=15) for a, b in zip(keys, keys[1:])))

    def test_spring_forward_23_hours(self):
        d = date(2026, 3, 8)
        keys = sorted({ercot_interval_end_utc(d, he, i) for he in range(1, 25) if he != 3 for i in range(1, 5)})
        self.assertEqual(len(keys), 92)
        self.assertTrue(all(b - a == timedelta(minutes=15) for a, b in zip(keys, keys[1:])))
        with self.assertRaises(ValueError):
            ercot_interval_end_utc(d, 3, 1)

    def test_utc_to_central_roundtrip(self):
        d = date(2026, 11, 1)
        self.assertEqual(utc_to_central(ercot_interval_end_utc(d, 2, 1, "N")), datetime(2026, 11, 1, 1, 15))
        self.assertEqual(utc_to_central(ercot_interval_end_utc(d, 2, 1, "Y")), datetime(2026, 11, 1, 1, 15))
        self.assertEqual(utc_to_central(T(2026, 11, 21, 18, 0)), datetime(2026, 11, 21, 12, 0))


class Ingest(unittest.TestCase):
    CSV = ",".join(EXPECTED_HEADER) + "\n" + "\n".join([
        "11/21/2026,13,2,HB_WEST,HU,15.10,N",
        "11/21/2026,13,2,NODE_A,RN,-3.25,N",
        "11/21/2026,13,2,OTHER,RN,9.99,N",
    ])

    def test_parse_and_filter(self):
        rows = parse_csv_text(self.CSV, "f1", points={"HB_WEST", "NODE_A"}, ingested_at="x")
        self.assertEqual(len(rows), 2)
        a = next(r for r in rows if r.settlement_point == "NODE_A")
        self.assertEqual(a.interval_end_utc, T(2026, 11, 21, 18, 30))
        self.assertEqual(a.price_usd_mwh, -3.25)

    def test_schema_check(self):
        with self.assertRaises(SchemaError):
            parse_csv_text("a,b,c\n1,2,3", "bad")

    def test_rerun_no_duplicates(self):
        b1 = parse_csv_text(self.CSV, "f1", ingested_at="x")
        b2 = parse_csv_text(self.CSV, "f1", ingested_at="y")
        res = merge([b1, b2])
        self.assertEqual(len(res.rows), 3)
        self.assertEqual(res.duplicates_dropped, 3)
        self.assertEqual(res.revisions, [])

    def test_revision_later_file_wins(self):
        b1 = parse_csv_text(self.CSV, "f1", ingested_at="x")
        b2 = parse_csv_text(self.CSV.replace("-3.25", "-2.00"), "f2", ingested_at="y")
        res = merge([b1, b2])
        a = next(r for r in res.rows if r.settlement_point == "NODE_A")
        self.assertEqual(a.price_usd_mwh, -2.00)
        self.assertEqual(a.source_id, "f2")
        self.assertEqual(len(res.revisions), 1)


class ApiConversion(unittest.TestCase):
    def test_api_page_to_mis_layout(self):
        from basis_explorer.ercot_api import api_json_to_csv_text
        js = {"_meta": {"totalPages": 1},
              "fields": [{"name": n} for n in ["deliveryDate", "deliveryHour", "deliveryInterval",
                                                "settlementPoint", "settlementPointType",
                                                "settlementPointPrice", "DSTFlag"]],
              "data": [["2026-11-01", 2, 4, "HB_WEST", "HU", 21.5, True],
                       ["2026-11-01", 2, 4, "HB_WEST", "HU", 20.0, False]]}
        rows = parse_csv_text(api_json_to_csv_text(js), "api", ingested_at="x")
        self.assertEqual({r.interval_end_utc for r in rows}, {T(2026, 11, 1, 8), T(2026, 11, 1, 7)})


if __name__ == "__main__":
    unittest.main()
