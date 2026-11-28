"""ERCOT NP4-160-SG "Settlement Points List and Electrical Buses Mapping".

Gives, for each Resource Node: substation, voltage, settlement load zone.
This is the electrical (not geographic) placement. Lat/lon is NOT in this file;
map coordinates must come from a separately cited source (PLAN.md: never infer
location from a similar-looking name).
"""
from __future__ import annotations

import csv
import io
import zipfile
from dataclasses import dataclass


@dataclass
class NodeInfo:
    resource_node: str
    substation: str
    voltage_kv: str
    load_zone: str
    units: list[str]
    source_id: str


def read_mapping(zip_path: str) -> dict[str, NodeInfo]:
    import os
    src = os.path.basename(zip_path)
    with zipfile.ZipFile(zip_path) as z:
        names = z.namelist()
        sp_name = next(n for n in names if "/Settlement_Points_" in n)
        ru_name = next(n for n in names if "/Resource_Node_to_Unit_" in n)
        sp = list(csv.DictReader(io.StringIO(z.read(sp_name).decode("utf-8-sig"))))
        ru = list(csv.DictReader(io.StringIO(z.read(ru_name).decode("utf-8-sig"))))
    units: dict[str, list[str]] = {}
    for r in ru:
        units.setdefault(r["RESOURCE_NODE"], []).append(f'{r["UNIT_SUBSTATION"]}/{r["UNIT_NAME"]}')
    out: dict[str, NodeInfo] = {}
    for r in sp:
        rn = (r.get("RESOURCE_NODE") or "").strip()
        if rn and rn not in out:
            out[rn] = NodeInfo(rn, r["SUBSTATION"], r["VOLTAGE_LEVEL"], r["SETTLEMENT_LOAD_ZONE"],
                               units.get(rn, []), src)
    return out
