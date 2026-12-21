#!/usr/bin/env python3
"""生成人物线索引：related_people → data/people.json（docs/08 §2）。"""
import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STEMS = ("sites", "tombs")


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _order_key(item: tuple[str, object, object]) -> tuple:
    sid, year_start, year_end = item
    return (
        not _is_int(year_start),
        year_start if _is_int(year_start) else 0,
        year_end if _is_int(year_end) else 0,
        sid,
    )


def build_people(feature_lists: list[list[dict]]) -> list[dict]:
    """按 related_people 汇总人物线：点位按年代升序（null 置末），人物按挂接数降序。"""
    buckets: dict[str, list[tuple[str, object, object]]] = defaultdict(list)
    for features in feature_lists:
        for feature in features:
            props = feature.get("properties") if isinstance(feature, dict) else None
            if not isinstance(props, dict):
                continue
            site_id = props.get("id")
            names = props.get("related_people")
            if not isinstance(site_id, str) or not isinstance(names, list):
                continue
            for name in dict.fromkeys(n for n in names if isinstance(n, str) and n.strip()):
                buckets[name].append((site_id, props.get("year_start"), props.get("year_end")))
    people = []
    for name, items in buckets.items():
        items.sort(key=_order_key)
        starts = [ys for _sid, ys, _ye in items if _is_int(ys)]
        ends = [ye for _sid, _ys, ye in items if _is_int(ye)]
        people.append(
            {
                "name": name,
                "count": len(items),
                "year_start": min(starts) if starts else None,
                "year_end": max(ends) if ends else None,
                "site_ids": [sid for sid, _ys, _ye in items],
            }
        )
    people.sort(key=lambda p: (-p["count"], p["name"]))
    return people


def main() -> int:
    feature_lists = []
    for stem in STEMS:
        path = ROOT / "data" / f"{stem}.geojson"
        data = json.loads(path.read_text(encoding="utf-8"))
        feature_lists.append(data.get("features") or [])
    people = build_people(feature_lists)
    doc = {
        "updated_at": date.today().isoformat(),
        "note": "人物线索引（自动生成，请勿手改）：scripts/gen_people.py 汇总 sites.geojson / tombs.geojson 的 related_people；people 按挂接数降序（并列按名称），site_ids 按 year_start 升序（null 置末）；契约见 docs/08 §2",
        "people": people,
    }
    dst = ROOT / "data" / "people.json"
    dst.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"people.json: {len(people)} 人 / {sum(p['count'] for p in people)} 次挂接")
    return 0


if __name__ == "__main__":
    sys.exit(main())
