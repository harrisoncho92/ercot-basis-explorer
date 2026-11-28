"""Build web/data.js from the exported summary.json and heatmap CSV.
Usage: python build_data.py [export_dir]
"""
import csv, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXPORT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / "data" / "exports" / "12m_BUZI_GRYH_vs_HB_WEST"


def num(s):
    s = (s or "").strip()
    return float(s) if s else None


summary = json.loads((EXPORT / "summary.json").read_text(encoding="utf-8"))
rows = []
with open(EXPORT / "heatmap_month_hour.csv", newline="", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        rows.append({
            "node": r["node"], "month": r["month"], "hour": int(r["hour_central"]),
            "intervals": int(r["intervals"]), "avg_basis": num(r["avg_basis"]),
            "generation_mwh": num(r["generation_mwh"]),
            "solar_weighted_basis": num(r["solar_weighted_basis"]),
        })
data = {"summary": summary, "heatmap": rows}
out = HERE / "data.js"
out.write_text("window.BASIS_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
print(f"wrote {out} ({out.stat().st_size} bytes, {len(rows)} heatmap rows)")
