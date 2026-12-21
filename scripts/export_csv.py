#!/usr/bin/env python3
"""导出全量 CSV：data/sites.geojson → data/sites.csv，data/tombs.geojson → data/tombs.csv。"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

COLUMNS = [
    "id", "name", "aliases", "category", "tier", "province", "city", "county",
    "address", "lat", "lng", "related_people", "related_events", "year",
    "year_start", "year_end", "year_basis", "summary",
    "entity_nature", "evidence_level", "disputes", "status", "opening_hours",
    "ticket", "visitable", "management_body", "transport", "suggested_duration",
    "nearby", "media", "honors", "data_sources", "updated_at", "review_status",
    "coord_status", "contributors",
]


def cell(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        if value and isinstance(value[0], dict):
            return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        return "|".join(str(v) for v in value)
    return str(value)


def export(src: Path, dst: Path) -> int:
    features = json.loads(src.read_text(encoding="utf-8"))["features"]
    with dst.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(COLUMNS)
        for feature in features:
            props = feature["properties"]
            writer.writerow([cell(props.get(col)) for col in COLUMNS])
    return len(features)


def main() -> int:
    for stem in ("sites", "tombs"):
        count = export(ROOT / "data" / f"{stem}.geojson", ROOT / "data" / f"{stem}.csv")
        print(f"{stem}.csv: {count} 行")
    return 0


if __name__ == "__main__":
    sys.exit(main())
