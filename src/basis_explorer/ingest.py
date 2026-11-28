"""Parse raw ERCOT NP6-905-CD zip files into normalized price rows.

Normalized row (data contract v0.1, see docs/DATA_CONTRACT.md):
  interval_end_utc, settlement_point, point_type, operating_day,
  hour_ending, interval, dst_flag, price_usd_mwh, source_id, ingested_at

Key = (interval_end_utc, settlement_point, point_type). Re-ingesting the same
file never duplicates rows; if two different source files carry the same key
with different prices, the later-published file wins and the conflict is
reported as a revision.
"""
from __future__ import annotations

import csv
import glob
import io
import os
import zipfile
from dataclasses import dataclass
from datetime import datetime, timezone

from .timeutil import ercot_interval_end_utc, parse_mdy

EXPECTED_HEADER = [
    "DeliveryDate", "DeliveryHour", "DeliveryInterval",
    "SettlementPointName", "SettlementPointType", "SettlementPointPrice", "DSTFlag",
]
FIELDS = [
    "interval_end_utc", "settlement_point", "point_type", "operating_day",
    "hour_ending", "interval", "dst_flag", "price_usd_mwh", "source_id", "ingested_at",
]


@dataclass
class PriceRow:
    interval_end_utc: datetime
    settlement_point: str
    point_type: str
    operating_day: str
    hour_ending: int
    interval: int
    dst_flag: str
    price_usd_mwh: float
    source_id: str
    ingested_at: str

    @property
    def key(self):
        return (self.interval_end_utc, self.settlement_point, self.point_type)


class SchemaError(ValueError):
    pass


def parse_csv_text(text: str, source_id: str, points: set[str] | None = None,
                   ingested_at: str | None = None) -> list[PriceRow]:
    ingested_at = ingested_at or datetime.now(timezone.utc).isoformat(timespec="seconds")
    reader = csv.reader(io.StringIO(text))
    header = next(reader)
    if header != EXPECTED_HEADER:
        raise SchemaError(f"{source_id}: unexpected header {header}")
    out = []
    for r in reader:
        if not r:
            continue
        name = r[3].strip()
        if points is not None and name not in points:
            continue
        day = parse_mdy(r[0])
        he, iv, flag = int(r[1]), int(r[2]), r[6].strip().upper()
        out.append(PriceRow(
            interval_end_utc=ercot_interval_end_utc(day, he, iv, flag),
            settlement_point=name,
            point_type=r[4].strip(),
            operating_day=day.isoformat(),
            hour_ending=he,
            interval=iv,
            dst_flag=flag,
            price_usd_mwh=float(r[5]),
            source_id=source_id,
            ingested_at=ingested_at,
        ))
    return out


def read_zip(path: str, points: set[str] | None = None) -> list[PriceRow]:
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.lower().endswith(".csv")]
        if len(names) != 1:
            raise SchemaError(f"{path}: expected 1 csv, found {names}")
        text = z.read(names[0]).decode("utf-8-sig")
    return parse_csv_text(text, source_id=os.path.basename(path), points=points)


@dataclass
class IngestResult:
    rows: list[PriceRow]
    files: int
    duplicates_dropped: int
    revisions: list[tuple]


def ingest_dir(raw_dir: str, points: set[str] | None = None) -> IngestResult:
    """Read every zip in raw_dir (sorted by name = ERCOT publish timestamp)."""
    files = sorted(glob.glob(os.path.join(raw_dir, "*.zip")))
    return merge([read_zip(f, points) for f in files], files=len(files))


def merge(batches: list[list[PriceRow]], files: int = 0) -> IngestResult:
    by_key: dict[tuple, PriceRow] = {}
    dups, revisions = 0, []
    for batch in batches:  # later batches = later publish time
        for row in batch:
            old = by_key.get(row.key)
            if old is None:
                by_key[row.key] = row
            elif old.price_usd_mwh == row.price_usd_mwh:
                dups += 1
            else:
                revisions.append((row.key, old.price_usd_mwh, row.price_usd_mwh, old.source_id, row.source_id))
                by_key[row.key] = row
    rows = sorted(by_key.values(), key=lambda r: (r.settlement_point, r.interval_end_utc))
    return IngestResult(rows=rows, files=files, duplicates_dropped=dups, revisions=revisions)


def write_rows(rows: list[PriceRow], path: str) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(FIELDS)
        for r in rows:
            w.writerow([
                r.interval_end_utc.strftime("%Y-%m-%dT%H:%M:%SZ"), r.settlement_point, r.point_type,
                r.operating_day, r.hour_ending, r.interval, r.dst_flag,
                f"{r.price_usd_mwh:.2f}", r.source_id, r.ingested_at,
            ])


def read_rows(path: str) -> list[PriceRow]:
    with open(path, newline="", encoding="utf-8") as f:
        out = []
        for d in csv.DictReader(f):
            out.append(PriceRow(
                interval_end_utc=datetime.strptime(d["interval_end_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc),
                settlement_point=d["settlement_point"], point_type=d["point_type"],
                operating_day=d["operating_day"], hour_ending=int(d["hour_ending"]),
                interval=int(d["interval"]), dst_flag=d["dst_flag"],
                price_usd_mwh=float(d["price_usd_mwh"]), source_id=d["source_id"],
                ingested_at=d["ingested_at"],
            ))
        return out
