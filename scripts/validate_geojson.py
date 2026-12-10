#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《三国遗迹舆图》GeoJSON 数据校验器。

只依赖 Python 3 标准库，逐条执行 docs/03「硬性校验规则」，
并把 docs/02 / docs/03 里的枚举与必填约束落成可执行的检查。

用法：
    python3 scripts/validate_geojson.py              # 校验 data/**/*.geojson
    python3 scripts/validate_geojson.py a.geojson    # 校验指定文件
    python3 scripts/validate_geojson.py --strict     # 警告也视为失败

退出码：0 全部通过；1 存在错误（或 --strict 下的警告）；2 用法/文件问题。
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

# ---------------------------------------------------------------------------
# 规范常量（对应 docs/02、docs/03）
# ---------------------------------------------------------------------------

CATEGORIES = {"遗址", "名城", "陵墓", "祠庙", "博物馆", "名胜", "传说点"}

ENTITY_NATURES = {
    "原址真迹",
    "原址重建",
    "已毁仅标识",
    "异地搬迁",
    "仿古新建",
    "纪念性建筑",
}

EVIDENCE_LEVELS = {"A考古实证", "B正史明确", "C方志", "D地方传说"}

REVIEW_STATUSES = {"草稿", "已核", "待复核"}

MEDIA_TYPES = {"photo", "restoration", "document"}

# tier=1 只接受原址类实体（docs/03 规则 2）
TIER1_ENTITY_NATURES = {"原址真迹", "原址重建"}
TIER1_EVIDENCE_LEVELS = {"A考古实证", "B正史明确"}
# 规则 2 通道二：C 级方志 + 全国/省级文保，也可定一级
TIER1_HONOR_KEYWORDS = (
    "全国重点文物保护单位",
    "省级文物保护单位",
    "省文物保护单位",
    "自治区文物保护单位",
)

REQUIRED_PROPS = (
    "id",
    "name",
    "category",
    "tier",
    "province",
    "city",
    "lat",
    "lng",
    "summary",
    "sources",
    "entity_nature",
    "evidence_level",
    "disputes",
)

# 中国陆地大致范围（含岛屿），用于拦住录错的坐标
LNG_MIN, LNG_MAX = 73.0, 136.0
LAT_MIN, LAT_MAX = 3.0, 54.0

# 经纬度与 geometry 允许的偏差（度），约 1 公里
COORD_TOLERANCE = 0.01

ID_PATTERN = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


# ---------------------------------------------------------------------------
# 报告器
# ---------------------------------------------------------------------------


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.feature_count = 0
        self.ids: dict[str, str] = {}
        self.nearby_refs: list[tuple[str, str, str]] = []

    def error(self, where: str, message: str) -> None:
        self.errors.append(f"{where}: {message}")

    def warn(self, where: str, message: str) -> None:
        self.warnings.append(f"{where}: {message}")


# ---------------------------------------------------------------------------
# 小工具
# ---------------------------------------------------------------------------


def is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def is_blank(value: object) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def check_string_list(
    value: object, field: str, where: str, report: Report, required: bool = False
) -> None:
    if value is None:
        if required:
            report.error(where, f"缺少字段 {field}")
        return
    if not isinstance(value, list):
        report.error(where, f"{field} 应为数组")
        return
    if required and not value:
        report.error(where, f"{field} 不能为空数组")
    for i, item in enumerate(value):
        if not isinstance(item, str) or not item.strip():
            report.error(where, f"{field}[{i}] 应为非空字符串")


def valid_date(text: object) -> bool:
    if not isinstance(text, str) or not DATE_PATTERN.match(text):
        return False
    try:
        date.fromisoformat(text)
    except ValueError:
        return False
    return True


# ---------------------------------------------------------------------------
# 各层校验
# ---------------------------------------------------------------------------


def validate_identity(p: dict, where: str, report: Report) -> bool:
    for field in ("id", "name", "province", "city"):
        if is_blank(p.get(field)):
            report.error(where, f"缺少必填字段 {field}")

    site_id = p.get("id")
    if isinstance(site_id, str) and site_id.strip():
        if not ID_PATTERN.match(site_id):
            report.warn(
                where,
                f"id “{site_id}” 不符合建议格式（小写字母/数字，短横线连接，如 sc-chengdu-wuhouci）",
            )
        if site_id in report.ids:
            report.error(
                where, f"id “{site_id}” 重复（已在 {report.ids[site_id]} 出现）"
            )
        else:
            report.ids[site_id] = where

    category = p.get("category")
    if category not in CATEGORIES:
        report.error(
            where,
            f"category “{category}” 不在枚举内：{', '.join(sorted(CATEGORIES))}",
        )

    tier = p.get("tier")
    if isinstance(tier, bool) or not isinstance(tier, int) or tier not in (1, 2, 3):
        report.error(where, f"tier 应为整数 1/2/3，实际为 {tier!r}")

    check_string_list(p.get("aliases"), "aliases", where, report)

    # 坐标：范围 + 与 geometry 的一致性
    lat, lng = p.get("lat"), p.get("lng")
    ok_coords = True
    for field, value, low, high in (("lat", lat, LAT_MIN, LAT_MAX), ("lng", lng, LNG_MIN, LNG_MAX)):
        if not is_number(value):
            report.error(where, f"{field} 缺失或不是数字")
            ok_coords = False
        elif not (low <= value <= high):
            report.error(where, f"{field}={value} 超出中国范围 [{low}, {high}]")
            ok_coords = False
    return ok_coords


def validate_history(p: dict, where: str, report: Report) -> None:
    if is_blank(p.get("summary")):
        report.error(where, "缺少必填字段 summary")

    check_string_list(p.get("related_people"), "related_people", where, report)
    check_string_list(p.get("related_events"), "related_events", where, report)

    sources = p.get("sources")
    if not isinstance(sources, list) or not sources:
        report.error(where, "sources 必填，且至少一条出处")
        return
    for i, source in enumerate(sources):
        loc = f"{where} sources[{i}]"
        if not isinstance(source, dict):
            report.error(loc, "应为对象 {text, note?, url?}")
            continue
        if is_blank(source.get("text")):
            report.error(loc, "text 不能为空")


def validate_authenticity(p: dict, where: str, report: Report) -> None:
    nature = p.get("entity_nature")
    if nature not in ENTITY_NATURES:
        report.error(
            where,
            f"entity_nature “{nature}” 不在枚举内：{', '.join(sorted(ENTITY_NATURES))}",
        )

    evidence = p.get("evidence_level")
    if evidence not in EVIDENCE_LEVELS:
        report.error(
            where,
            f"evidence_level “{evidence}” 不在枚举内：{', '.join(sorted(EVIDENCE_LEVELS))}",
        )

    # 规则 1：disputes 字段必须存在，可为空数组
    disputes = p.get("disputes")
    if disputes is None:
        report.error(where, "缺少必填字段 disputes（无争议时填 []）")
    elif not isinstance(disputes, list):
        report.error(where, "disputes 应为数组")
    else:
        for i, dispute in enumerate(disputes):
            validate_dispute(dispute, f"{where} disputes[{i}]", report)

    tier = p.get("tier")

    # 规则 2：一级必须原址类实体，且满足以下之一：
    #   通道一 A/B 级证据；通道二 C 级方志 + 全国/省级文保
    if tier == 1:
        if nature in ENTITY_NATURES and nature not in TIER1_ENTITY_NATURES:
            report.error(
                where,
                f"tier=1 要求 entity_nature 为原址真迹/原址重建，实际为 {nature}",
            )
        if evidence in EVIDENCE_LEVELS and evidence not in TIER1_EVIDENCE_LEVELS:
            honors = p.get("honors")
            has_high_honor = isinstance(honors, list) and any(
                any(k in str(h) for k in TIER1_HONOR_KEYWORDS) for h in honors
            )
            if not (evidence == "C方志" and has_high_honor):
                report.error(
                    where,
                    "tier=1 要求 evidence_level 为 A/B；或为 C方志 且 honors 含"
                    "全国/省级文物保护单位"
                    f"（实际 evidence={evidence}, honors={honors}）",
                )

    # 规则 3：D 级传说最高二级
    if evidence == "D地方传说" and tier == 1:
        report.error(where, "evidence_level=D（地方传说）时 tier 最高为 2")


def validate_dispute(dispute: object, where: str, report: Report) -> None:
    if not isinstance(dispute, dict):
        report.error(where, "应为对象 {topic, positions, mainstream}")
        return
    if is_blank(dispute.get("topic")):
        report.error(where, "topic 不能为空")

    positions = dispute.get("positions")
    if not isinstance(positions, list) or len(positions) < 2:
        report.error(where, "positions 至少 2 个立场（并列不裁判）")
    else:
        for i, position in enumerate(positions):
            loc = f"{where} positions[{i}]"
            if not isinstance(position, dict):
                report.error(loc, "应为对象 {claim, evidence, sources}")
                continue
            if is_blank(position.get("claim")):
                report.error(loc, "claim 不能为空")
            check_string_list(position.get("sources"), "sources", loc, report)

    if "mainstream" not in dispute:
        report.error(where, "缺少 mainstream 字段（无定论时填 null）")
    elif dispute["mainstream"] is not None and is_blank(dispute["mainstream"]):
        report.error(where, "mainstream 只能为 null 或非空字符串")


def validate_practical(p: dict, where: str, report: Report) -> None:
    for field in ("opening_hours", "ticket", "status"):
        value = p.get(field)
        if value is not None and not isinstance(value, str):
            report.error(where, f"{field} 应为字符串")

    visitable = p.get("visitable")
    if visitable is not None and not isinstance(visitable, bool):
        report.error(where, "visitable 应为布尔值")

    check_string_list(p.get("nearby"), "nearby", where, report)
    for target in p.get("nearby") or []:
        if isinstance(target, str) and target.strip():
            report.nearby_refs.append((where, target, str(p.get("id") or "")))

    # 规则 4：时效信息非空 → updated_at 必填
    has_timely = not is_blank(p.get("opening_hours")) or not is_blank(p.get("ticket"))
    if has_timely and is_blank(p.get("updated_at")):
        report.error(where, "opening_hours/ticket 非空时必须填写 updated_at")


def validate_media(p: dict, where: str, report: Report) -> None:
    media = p.get("media")
    if media is None:
        return
    if not isinstance(media, list):
        report.error(where, "media 应为数组")
        return
    for i, item in enumerate(media):
        loc = f"{where} media[{i}]"
        if not isinstance(item, dict):
            report.error(loc, "应为对象 {type, url, license, credit}")
            continue
        if item.get("type") not in MEDIA_TYPES:
            report.error(
                loc, f"type 应为 photo/restoration/document，实际为 {item.get('type')!r}"
            )
        if is_blank(item.get("url")):
            report.error(loc, "url 不能为空")
        # 规则 6：license 与 credit 不得为空
        if is_blank(item.get("license")):
            report.error(loc, "license 不能为空")
        if is_blank(item.get("credit")):
            report.error(loc, "credit 不能为空")


def validate_meta(p: dict, where: str, report: Report) -> None:
    check_string_list(p.get("honors"), "honors", where, report)
    check_string_list(p.get("data_sources"), "data_sources", where, report)
    check_string_list(p.get("contributors"), "contributors", where, report)

    updated_at = p.get("updated_at")
    if not is_blank(updated_at):
        if not valid_date(updated_at):
            report.error(where, f"updated_at “{updated_at}” 不是合法日期 YYYY-MM-DD")
        elif date.fromisoformat(updated_at) > date.today():
            report.warn(where, f"updated_at “{updated_at}” 晚于今天")

    status = p.get("review_status")
    if status is not None and status not in REVIEW_STATUSES:
        report.error(
            where,
            f"review_status “{status}” 不在枚举内：{', '.join(sorted(REVIEW_STATUSES))}",
        )


# ---------------------------------------------------------------------------
# Feature / FeatureCollection
# ---------------------------------------------------------------------------


def validate_feature(feature: object, path: str, index: int, report: Report) -> None:
    where = f"{path} features[{index}]"

    if not isinstance(feature, dict):
        report.error(where, "Feature 应为对象")
        return

    props = feature.get("properties")
    if not isinstance(props, dict):
        report.error(where, "缺少 properties 对象")
        return

    site_id = props.get("id")
    if not is_blank(site_id):
        where = f"{where} ({site_id})"

    geometry = feature.get("geometry")
    coords_ok = False
    coords: list = []
    if not isinstance(geometry, dict):
        report.error(where, "缺少 geometry 对象")
    elif geometry.get("type") != "Point":
        report.error(where, f"geometry.type 应为 Point，实际为 {geometry.get('type')!r}")
    else:
        raw = geometry.get("coordinates")
        if (
            not isinstance(raw, list)
            or len(raw) != 2
            or not all(is_number(v) for v in raw)
        ):
            report.error(where, "coordinates 应为 [lng, lat] 两个数字")
        else:
            coords = raw
            lng, lat = raw
            if not (LNG_MIN <= lng <= LNG_MAX) or not (LAT_MIN <= lat <= LAT_MAX):
                report.error(where, f"geometry 坐标 [{lng}, {lat}] 超出中国范围")
            else:
                coords_ok = True

    for field in REQUIRED_PROPS:
        if field in ("lat", "lng", "category", "tier", "summary", "sources"):
            continue
        if field not in props:
            report.error(where, f"缺少必填字段 {field}")

    coords_ok = validate_identity(props, where, report) and coords_ok
    validate_history(props, where, report)
    validate_authenticity(props, where, report)
    validate_practical(props, where, report)
    validate_media(props, where, report)
    validate_meta(props, where, report)

    # 规则 5：properties 与 geometry 必须一致（同一 WGS-84 坐标）
    if coords_ok and coords:
        d_lng = abs(coords[0] - props["lng"])
        d_lat = abs(coords[1] - props["lat"])
        if d_lng > COORD_TOLERANCE or d_lat > COORD_TOLERANCE:
            report.error(
                where,
                "geometry.coordinates 与 properties 的 lat/lng 不一致"
                f"（偏差 {d_lng:.4f}, {d_lat:.4f} 度）",
            )


def validate_file(path: Path, report: Report) -> None:
    rel = str(path)
    try:
        with path.open(encoding="utf-8") as fh:
            data = json.load(fh)
    except json.JSONDecodeError as exc:
        report.error(rel, f"JSON 解析失败：{exc}")
        return
    except OSError as exc:
        report.error(rel, f"无法读取：{exc}")
        return

    if not isinstance(data, dict) or data.get("type") != "FeatureCollection":
        report.error(rel, "顶层必须为 FeatureCollection")
        return

    features = data.get("features")
    if not isinstance(features, list):
        report.error(rel, "features 应为数组")
        return
    if not features:
        report.warn(rel, "features 为空数组")

    report.feature_count += len(features)
    for index, feature in enumerate(features):
        validate_feature(feature, rel, index, report)


def check_nearby_refs(report: Report) -> None:
    for where, target, _owner in report.nearby_refs:
        if target not in report.ids:
            report.warn(where, f"nearby 引用了不存在的 id “{target}”")


def collect_files(args: list[str]) -> list[Path]:
    if args:
        files = [Path(a) for a in args]
        missing = [str(f) for f in files if not f.is_file()]
        if missing:
            for item in missing:
                print(f"找不到文件：{item}", file=sys.stderr)
            sys.exit(2)
        return files
    return sorted(Path("data").rglob("*.geojson"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="校验《三国遗迹舆图》GeoJSON 数据（docs/03 硬规则）"
    )
    parser.add_argument(
        "files", nargs="*", help="待校验文件；缺省校验 data/**/*.geojson"
    )
    parser.add_argument("--strict", action="store_true", help="把警告也视为失败")
    options = parser.parse_args(argv)

    files = collect_files(options.files)
    if not files:
        print("没有找到 .geojson 文件", file=sys.stderr)
        return 2

    report = Report()
    for path in files:
        validate_file(path, report)
    check_nearby_refs(report)

    for message in report.errors:
        print(f"ERROR  {message}")
    for message in report.warnings:
        print(f"WARN   {message}")

    print()
    print(
        f"共校验 {len(files)} 个文件、{report.feature_count} 个点位："
        f"{len(report.errors)} 个错误，{len(report.warnings)} 个警告"
    )

    if report.errors or (options.strict and report.warnings):
        return 1
    print("通过 ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())
