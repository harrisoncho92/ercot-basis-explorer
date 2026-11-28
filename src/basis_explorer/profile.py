"""Illustrative solar generation profile (v1: hypothetical, NOT measured output).

Clear-sky shape from solar elevation (NOAA low-precision formulas), evaluated
at the midpoint of each 15-minute interval, scaled to an AC nameplate with a
simple DC/AC ratio clip. No clouds, no curtailment, no losses beyond the clip.
Output is MWh per interval (MW * 0.25 h).
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta

from .metrics import mw_to_mwh

PROFILE_ID = "clear-sky-v1"


def solar_elevation_deg(ts_utc: datetime, lat: float, lon: float) -> float:
    doy = ts_utc.timetuple().tm_yday
    hour = ts_utc.hour + ts_utc.minute / 60 + ts_utc.second / 3600
    g = 2 * math.pi / 365 * (doy - 1 + (hour - 12) / 24)
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g)
                    - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    decl = (0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g)
            + 0.000907 * math.sin(2 * g) - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g))
    tst = hour * 60 + eqt + 4 * lon  # true solar time, minutes (lon east-positive)
    ha = math.radians(tst / 4 - 180)
    la = math.radians(lat)
    cosz = math.sin(la) * math.sin(decl) + math.cos(la) * math.cos(decl) * math.cos(ha)
    return 90 - math.degrees(math.acos(max(-1.0, min(1.0, cosz))))


def clear_sky_mwh(interval_ends_utc, lat: float = 31.9, lon: float = -102.1,
                  ac_mw: float = 100.0, dc_ac_ratio: float = 1.3) -> dict[datetime, float]:
    """Default site ~ Midland/Odessa, TX (illustrative only)."""
    out = {}
    for end in interval_ends_utc:
        mid = end - timedelta(minutes=7, seconds=30)
        s = math.sin(math.radians(max(0.0, solar_elevation_deg(mid, lat, lon))))
        mw = min(ac_mw, ac_mw * dc_ac_ratio * s ** 1.15)
        out[end] = mw_to_mwh(mw)
    return out
