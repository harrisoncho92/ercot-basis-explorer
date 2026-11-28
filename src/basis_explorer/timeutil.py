"""ERCOT market time -> UTC conversion (stdlib only, no tzdata needed).

ERCOT 15-minute RT SPP rows are labelled by
  DeliveryDate (operating day, Central prevailing time),
  DeliveryHour  1..24 (hour ending),
  DeliveryInterval 1..4 (15-minute interval within the hour),
  DSTFlag  'Y' only for the repeated hour on the fall-back day (second
           occurrence, already back on standard time), else 'N'.

We compute the interval END in UTC and use it as the comparison key.
US DST rule (since 2007): starts 2nd Sunday of March 02:00 local,
ends 1st Sunday of November 02:00 local. CST = UTC-6, CDT = UTC-5.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

INTERVAL = timedelta(minutes=15)


def _nth_sunday(year: int, month: int, n: int) -> date:
    d = date(year, month, 1)
    offset = (6 - d.weekday()) % 7  # weekday(): Mon=0 .. Sun=6
    return d + timedelta(days=offset + 7 * (n - 1))


def dst_bounds(year: int) -> tuple[date, date]:
    """(spring-forward day, fall-back day) for a year."""
    return _nth_sunday(year, 3, 2), _nth_sunday(year, 11, 1)


def _start_is_dst(start_local: datetime, dst_flag: str) -> bool:
    """Is a local wall-clock interval START in daylight time?"""
    spring, fall = dst_bounds(start_local.year)
    d = start_local.date()
    t = start_local.hour + start_local.minute / 60
    if d < spring or d > fall:
        return False
    if spring < d < fall:
        return True
    if d == spring:
        if 2 <= t < 3:
            raise ValueError(f"nonexistent local time on spring-forward day: {start_local}")
        return t >= 3
    # fall-back day: [01:00, 02:00) happens twice
    if t < 1:
        return True
    if t < 2:
        return dst_flag.upper() != "Y"  # first occurrence N = CDT, repeated Y = CST
    return False


def ercot_interval_end_utc(delivery_date: date, hour_ending: int, interval: int, dst_flag: str = "N") -> datetime:
    if not 1 <= hour_ending <= 24:
        raise ValueError(f"hour_ending out of range: {hour_ending}")
    if not 1 <= interval <= 4:
        raise ValueError(f"interval out of range: {interval}")
    day0 = datetime(delivery_date.year, delivery_date.month, delivery_date.day)
    end_local = day0 + timedelta(hours=hour_ending - 1, minutes=15 * interval)
    start_local = end_local - INTERVAL
    offset_h = 5 if _start_is_dst(start_local, dst_flag) else 6
    return (end_local + timedelta(hours=offset_h)).replace(tzinfo=timezone.utc)


def utc_to_central(ts_utc: datetime) -> datetime:
    """Display helper: UTC instant -> naive Central prevailing wall-clock time."""
    for off in (5, 6):  # try CDT then CST
        local = (ts_utc - timedelta(hours=off)).replace(tzinfo=None)
        start = local - INTERVAL
        try:
            if _start_is_dst(start, "N" if off == 5 else "Y") == (off == 5):
                return local
        except ValueError:
            continue
    raise ValueError(f"cannot map {ts_utc} to Central time")


def parse_mdy(s: str) -> date:
    m, d, y = (int(x) for x in s.split("/"))
    return date(y, m, d)
