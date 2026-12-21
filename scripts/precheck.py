#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《三国遗迹舆图》入库前人工核实预检（只读；docs/02 §八 的可机读子集）。

不替代 scripts/validate_geojson.py 的门槛校验，只把 docs/02 §八「入库前人工核实清单」中
可机读的项汇总成报告，供入库 / 复审前逐条勾对：
  - 坐标：coord_status；data_sources 是否有 WGS-84 来源线索（WGS-84 / 维基数据 / 维基百科 /
    OSM / 共享资源 / 官方坐标等 + 坐标线索；排除「无 WGS-84 点位」等否定句；无法核实条目
    命中时多为「示意点」来源，非本体点位）
  - 保护级别：honors 是否含达标身份（与校验器同一套 QUALIFYING_HONOR_KEYWORDS 口径），
    达标荣誉是否注明批次 / 年份
  - 证据：evidence_level 为 A/B 时 sources 是否含原文短引（与校验器同一引语标记口径：
    sources[].note 含「『“ 之一）
  - 其他可机读项：sources 非空、disputes 存在、时效字段（opening_hours / ticket）与 updated_at 配对
  - 媒体层（docs/09 §2）：media[].source 必填、license 命中白名单、credit 非空

用法（在仓库根目录或任意目录执行均可）：
    py scripts/precheck.py                    # 全量汇总 + 缺失项 / 提示条目清单
    py scripts/precheck.py --all              # 全量汇总 + 全部条目逐条表
    py scripts/precheck.py --id <site_id>     # 单条明细（--id 可重复）

只读工具，不改任何文件；退出码 0 = 报告输出完成，2 = 用法或文件问题（预检不阻断）。
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))

from validate_geojson import (  # noqa: E402
    COORD_STATUSES,
    MEDIA_LICENSE_PREFIXES,
    QUALIFYING_HONOR_KEYWORDS,
    QUOTE_MARK_PATTERN,
    TIER1_EVIDENCE_LEVELS,
)

DATA_FILES = ("sites.geojson", "tombs.geojson")
AB_LEVELS = set(TIER1_EVIDENCE_LEVELS)

WGS84_SOURCE_PATTERN = re.compile(
    r"WGS-?84|WGS 84|OpenStreetMap|\bOSM\b|维基数据|维基百科|维基共享资源|共享资源|"
    r"P625|官方坐标|官网地图点|保护范围|东经|北纬"
)
COORD_CUE_PATTERN = re.compile(
    r"WGS-?84|WGS 84|坐标|P625|node|way|relation|东经|北纬|示意点|\d+\.\d+|[°′]"
)
NEGATIVE_SEGMENT_PATTERN = re.compile(
    r"无\s*WGS|无\s*坐标|无[^；;。]*点位|无本体|无对应|无该|穷尽|再筛查|桌面复核|"
    r"无法核实|未采用|不采|偏移|非坐标|待补|暂无"
)
BATCH_PATTERN = re.compile(r"第[一二三四五六七八九十百]+批|首批|\d{4}")
SEGMENT_SPLIT = re.compile(r"[；;。\n]")


def has_wgs84_source(data_sources: object) -> bool:
    """data_sources 中是否有正向的 WGS-84 坐标来源线索（启发式，供人工复核参考）。"""
    if not isinstance(data_sources, list):
        return False
    for item in data_sources:
        if not isinstance(item, str):
            continue
        for segment in SEGMENT_SPLIT.split(item):
            if (
                WGS84_SOURCE_PATTERN.search(segment)
                and COORD_CUE_PATTERN.search(segment)
                and not NEGATIVE_SEGMENT_PATTERN.search(segment)
            ):
                return True
    return False


def qualifying_honors(honors: object) -> list[str]:
    if not isinstance(honors, list):
        return []
    return [
        h
        for h in honors
        if isinstance(h, str) and any(k in h for k in QUALIFYING_HONOR_KEYWORDS)
    ]


def has_quote_mark(sources: object) -> bool:
    return isinstance(sources, list) and any(
        isinstance(item, dict)
        and isinstance(item.get("note"), str)
        and QUOTE_MARK_PATTERN.search(item["note"])
        for item in sources
    )


def analyze(props: dict) -> dict:
    coord_status = props.get("coord_status")
    coord_text = coord_status if isinstance(coord_status, str) and coord_status else "<缺失>"
    wgs84 = has_wgs84_source(props.get("data_sources"))
    honors = props.get("honors")
    honor_list = [h for h in honors if isinstance(h, str)] if isinstance(honors, list) else []
    qualified = qualifying_honors(honors)
    batch_ok = any(BATCH_PATTERN.search(h) for h in qualified)
    evidence = props.get("evidence_level")
    ab = evidence in AB_LEVELS
    ab_quoted = has_quote_mark(props.get("sources"))
    sources = props.get("sources")
    disputes = props.get("disputes")
    has_timely = bool(props.get("opening_hours")) or bool(props.get("ticket"))
    updated_at = props.get("updated_at")
    timeline_keys = ("year_start", "year_end", "year_basis")
    timeline_migrated = any(k in props for k in timeline_keys)
    timeline_bad = ""

    missing: list[str] = []
    notes: list[str] = []
    if timeline_migrated:
        ys, ye, yb = (props.get(k) for k in timeline_keys)
        present_all = all(k in props for k in timeline_keys)
        basis_ok = isinstance(yb, str) and yb.strip() != ""
        both_null = ys is None and ye is None
        both_int = (
            isinstance(ys, int) and not isinstance(ys, bool)
            and isinstance(ye, int) and not isinstance(ye, bool)
            and ys <= ye
        )
        if not present_all:
            timeline_bad = "时间轴三件套不完整（year_start/year_end/year_basis，docs/07 §2.1）"
        elif not basis_ok:
            timeline_bad = "year_basis 为空（docs/07 §2.1）"
        elif not (both_null or both_int):
            timeline_bad = "时间轴 year_start/year_end 非法或 year_start > year_end"
        if timeline_bad:
            missing.append(timeline_bad)
        year_text = props.get("year")
        if (
            not timeline_bad
            and isinstance(year_text, str) and year_text.strip().isdigit()
            and not both_int
        ):
            missing.append("year 为纯数字但 year_start/year_end 非单年投影")
    if coord_text not in COORD_STATUSES:
        missing.append("coord_status 缺失或非法")
    elif coord_text == "待复核":
        missing.append("坐标待复核")
    elif coord_text == "已核" and not wgs84:
        missing.append("已核但 data_sources 未见 WGS-84 来源线索")
    if coord_text == "无法核实" and wgs84:
        notes.append("无法核实，但 data_sources 含示意点级 WGS-84 来源（非本体点位）")
    if not qualified:
        missing.append("honors 无达标身份")
    elif not batch_ok:
        notes.append("达标 honors 未注批次/年份（人工核名录原文）")
    if not isinstance(sources, list) or not sources:
        missing.append("sources 缺失")
    if not isinstance(disputes, list):
        missing.append("disputes 缺失")
    if has_timely and not updated_at:
        missing.append("时效字段非空但缺 updated_at")
    if ab and not ab_quoted:
        missing.append("A/B 缺原文短引（sources.note 无引语标记）")
    media = props.get("media")
    media_count = len(media) if isinstance(media, list) else 0
    if isinstance(media, list):
        for item in media:
            if not isinstance(item, dict):
                missing.append("media 条目应为对象（docs/09 §2）")
                continue
            if not str(item.get("source") or "").strip():
                missing.append("media 缺 source（来源文件页，docs/09 §2）")
            lic = item.get("license")
            if not isinstance(lic, str) or not lic.strip().startswith(MEDIA_LICENSE_PREFIXES):
                missing.append("media license 缺失或不在白名单（docs/09 §2）")
            if not str(item.get("credit") or "").strip():
                missing.append("media 缺 credit")

    return {
        "coord_status": coord_text,
        "wgs84": wgs84,
        "honors": honor_list,
        "qualified": qualified,
        "batch_ok": batch_ok,
        "evidence": evidence if isinstance(evidence, str) else "<缺失>",
        "ab": ab,
        "ab_quoted": ab_quoted,
        "sources_count": len(sources) if isinstance(sources, list) else 0,
        "disputes_count": len(disputes) if isinstance(disputes, list) else -1,
        "updated_at": updated_at if isinstance(updated_at, str) and updated_at else "",
        "timeline": timeline_migrated,
        "timeline_bad": timeline_bad,
        "media_count": media_count,
        "missing": missing,
        "notes": notes,
    }


def load_entries() -> list[dict]:
    entries: list[dict] = []
    for filename in DATA_FILES:
        path = _ROOT / "data" / filename
        data = json.loads(path.read_text(encoding="utf-8"))
        for feature in data.get("features", []):
            props = feature.get("properties") or {}
            entry = {
                "file": filename,
                "id": str(props.get("id") or "?"),
                "name": str(props.get("name") or "?"),
                "tier": props.get("tier"),
                "entity_nature": str(props.get("entity_nature") or ""),
                "props": props,
            }
            entry.update(analyze(props))
            entries.append(entry)
    return entries


def yes_no(flag: bool) -> str:
    return "有" if flag else "无"


def print_summary(entries: list[dict]) -> None:
    counts = {f: sum(1 for e in entries if e["file"] == f) for f in DATA_FILES}
    print("—— 汇总 ——")
    print(
        f"  数据：sites.geojson {counts['sites.geojson']} 条 + tombs.geojson {counts['tombs.geojson']} 条"
        f" = {len(entries)} 条"
    )
    coord_counter = {status: 0 for status in ("已核", "待复核", "无法核实")}
    for entry in entries:
        if entry["coord_status"] in coord_counter:
            coord_counter[entry["coord_status"]] += 1
    print(
        f"  坐标状态：已核 {coord_counter['已核']}｜待复核 {coord_counter['待复核']}"
        f"｜无法核实 {coord_counter['无法核实']}"
    )
    wgs_yes = sum(1 for e in entries if e["wgs84"])
    wgs_no = len(entries) - wgs_yes
    verified_without_wgs = sum(
        1 for e in entries if e["coord_status"] == "已核" and not e["wgs84"]
    )
    print(
        f"  WGS-84 来源线索：有 {wgs_yes}｜无 {wgs_no}"
        f"（其中已核却无来源线索 {verified_without_wgs}）"
    )
    honor_ok = sum(1 for e in entries if e["qualified"])
    honor_batch = sum(1 for e in entries if e["qualified"] and e["batch_ok"])
    print(
        f"  honors 达标身份：达标 {honor_ok}｜不达标 {len(entries) - honor_ok}"
        f"｜达标未注批次/年份 {honor_ok - honor_batch}"
    )
    ab_entries = [e for e in entries if e["ab"]]
    ab_quoted = sum(1 for e in ab_entries if e["ab_quoted"])
    print(f"  A/B 原文短引：{ab_quoted}/{len(ab_entries)} 含（缺 {len(ab_entries) - ab_quoted}）")
    no_sources = sum(1 for e in entries if e["sources_count"] == 0)
    no_disputes = sum(1 for e in entries if e["disputes_count"] < 0)
    no_updated = sum(
        1
        for e in entries
        if (bool(e["props"].get("opening_hours")) or bool(e["props"].get("ticket")))
        and not e["updated_at"]
    )
    print(
        f"  sources 缺失 {no_sources}｜disputes 缺失 {no_disputes}"
        f"｜时效字段缺 updated_at {no_updated}"
    )
    tl_yes = sum(1 for e in entries if e.get("timeline"))
    tl_bad = sum(1 for e in entries if e.get("timeline_bad"))
    print(
        f"  时间轴字段：已迁移 {tl_yes}｜未迁移 {len(entries) - tl_yes}"
        f"｜三件套非法 {tl_bad}"
    )
    media_points = sum(1 for e in entries if e.get("media_count"))
    media_total = sum(e.get("media_count", 0) for e in entries)
    print(f"  媒体层：{media_points} 条配图｜{media_total} 张（docs/09 §2）")
    flagged = [e for e in entries if e["missing"]]
    noted = [e for e in entries if e["notes"]]
    print(f"  有缺失项的条目：{len(flagged)} 条｜有提示的条目：{len(noted)} 条")


def print_missing_lists(entries: list[dict]) -> None:
    flagged = [e for e in entries if e["missing"]]
    print(f"\n—— 缺失项条目（{len(flagged)} 条）——")
    if not flagged:
        print("  （无）")
    for entry in flagged:
        print(f"  {entry['id']}（{entry['name']}）：{'；'.join(entry['missing'])}")
    noted = [e for e in entries if e["notes"]]
    if noted:
        print(f"\n—— 提示（不阻断，{len(noted)} 条）——")
        for entry in noted:
            print(f"  {entry['id']}（{entry['name']}）：{'；'.join(entry['notes'])}")


def print_all_table(entries: list[dict]) -> None:
    print(f"\n—— 全量逐条（{len(entries)} 条）——")
    print("id | 名称 | 坐标状态 | WGS-84来源 | 达标honors | A/B短引 | 缺失项")
    for entry in entries:
        honors_text = "；".join(entry["qualified"]) or "无"
        if entry["ab"]:
            quote_text = "有" if entry["ab_quoted"] else "缺"
        else:
            quote_text = "不适用"
        missing_text = "；".join(entry["missing"]) or "无"
        print(
            f"{entry['id']} | {entry['name']} | {entry['coord_status']} | "
            f"{yes_no(entry['wgs84'])} | {honors_text} | {quote_text} | {missing_text}"
        )


def print_detail(entry: dict) -> None:
    print(f"{entry['file']} · {entry['id']}")
    print(f"  名称：{entry['name']}")
    print(f"  级别：{entry['tier']}｜证据：{entry['evidence']}｜实体性质：{entry['entity_nature']}")
    print(f"  坐标状态：{entry['coord_status']}")
    print(f"  WGS-84 来源线索：{yes_no(entry['wgs84'])}")
    if entry["honors"]:
        print(f"  honors（{len(entry['honors'])} 条）：")
        for honor in entry["honors"]:
            mark = "达标" if honor in entry["qualified"] else "历史荣誉"
            print(f"    · {honor}  [{mark}]")
    else:
        print("  honors：（无）")
    print(f"  达标 honors 批次/年份：{'有' if entry['batch_ok'] else '无'}")
    if entry["ab"]:
        print(f"  A/B 原文短引：{'有' if entry['ab_quoted'] else '缺'}")
    else:
        print(f"  A/B 原文短引：不适用（{entry['evidence']}）")
    print(
        f"  sources：{entry['sources_count']} 条｜disputes："
        f"{entry['disputes_count'] if entry['disputes_count'] >= 0 else '缺失'}"
        f"｜updated_at：{entry['updated_at'] or '（空）'}"
    )
    print(f"  缺失项：{'；'.join(entry['missing']) if entry['missing'] else '无'}")
    print(f"  提示：{'；'.join(entry['notes']) if entry['notes'] else '无'}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "《三国遗迹舆图》入库前人工核实预检（只读）：输出 docs/02 §八 可机读子集——"
            "coord_status、data_sources 是否有 WGS-84 来源线索、honors 达标身份与批次、"
            "A/B 原文短引、缺失项。不替代 scripts/validate_geojson.py。"
        ),
        epilog=(
            "示例：py scripts/precheck.py ｜ py scripts/precheck.py --all ｜ "
            "py scripts/precheck.py --id henan-luoyang-hanweiluoyang"
        ),
    )
    parser.add_argument(
        "--id", action="append", default=[], metavar="SITE_ID",
        help="只输出指定条目的明细（可重复 --id 指定多条）",
    )
    parser.add_argument(
        "--all", action="store_true",
        help="在全量汇总之外输出全部条目的逐条表",
    )
    options = parser.parse_args(argv)

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")

    try:
        entries = load_entries()
    except (OSError, ValueError) as exc:
        print(f"读取数据失败：{exc}", file=sys.stderr)
        return 2

    if options.id:
        by_id = {e["id"]: e for e in entries}
        unknown = [sid for sid in options.id if sid not in by_id]
        if unknown:
            print(f"找不到条目：{'、'.join(unknown)}", file=sys.stderr)
            return 2
        print("《三国遗迹舆图》入库前核实预检 · 单条明细（只读，不替代 validate_geojson.py）")
        for index, sid in enumerate(options.id):
            if index:
                print()
            print_detail(by_id[sid])
        return 0

    print("《三国遗迹舆图》入库前核实预检（只读，docs/02 §八 机读子集；不替代 validate_geojson.py）")
    print_summary(entries)
    print_missing_lists(entries)
    if options.all:
        print_all_table(entries)
    return 0


if __name__ == "__main__":
    sys.exit(main())
