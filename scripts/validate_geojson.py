#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《三国遗迹舆图》数据校验器 —— 门槛 + 看板二合一。

只依赖 Python 3 标准库。实现五件事：
1. 逐条执行 docs/03「硬性校验规则」（schema 层，原有检查不变）；
2. honors 收录门槛：正式数据（sites / tombs）每条至少含一个达标身份（全国重点 / 省级
   文物保护单位、国家一级博物馆、港澳台视同省保古迹，2026-12-20 口径，见 docs/02）；
3. 候选池引用完整性：site_id 回链、已入库 tier_hint 必须等于正式条目 tier、跨账本重名
   （忽略「放弃」留档行后，同名活跃行仍跨省出现才报 ERROR）；
4. 看板与待办：统计分级/坐标状态/省份覆盖，列出「候选待核实」与「坐标待复核」两份清单，
   并附 A/B 条目 sources.note 引语标记只读统计（docs/03 规则 8，不计错误/警告）；
5. 文档与导出同步：README 多处数字锚点（当前条数与分级、名人墓座数、目录树分文件条数）
   全量校验并打印一致性结论；data/sites.csv、data/tombs.csv 按 scripts/export_csv.py
   的 COLUMNS/cell 规则复算比对。CHANGELOG 属历史记录，不做硬校验。
6. 人物线与事件别名（docs/13）：data/people.json 按 related_people 重算比对（scripts/gen_people.py
   build_people）；data/event_aliases.json 的 term 唯一、出自 related_events 词表、event_id 存在于
   data/events.json。
7. 媒体层（docs/14）：media[].type 枚举；url 须为站内相对路径 media/… 且文件存在于 site/；
   license 命中白名单（CC BY / CC BY-SA / CC0 / Public Domain / 自制 / 已授权）；credit、source
   （来源文件页）不得为空；caption 若填须为字符串。

用法（在仓库根目录执行）：
    py scripts/validate_geojson.py              # 全量验收（CI 与批次收官用，CI/pre-push 加 --strict）
    py scripts/validate_geojson.py a.geojson    # 仅校验指定文件（schema 层）
    py scripts/validate_geojson.py --strict     # 警告也视为失败

退出码：0 通过（可含警告）；1 存在错误（或 --strict 下的警告）；2 用法/文件问题。
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import subprocess
import sys
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))
from export_csv import COLUMNS as CSV_COLUMNS, cell as csv_cell  # noqa: E402
from gen_people import build_people  # noqa: E402

# Windows 控制台默认 GBK 编码不了「✓」，替换为 ? 而不是抛异常导致退出码失真
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(errors="replace")

# ---------------------------------------------------------------------------
# 规范常量（对应 docs/02、docs/03、docs/00）
# ---------------------------------------------------------------------------

# updated_at「晚于今天」按中国标准时间（UTC+8）判：GitHub Actions 运行器为 UTC，
# 北京时间 00:00–08:00 推送当日更新条目时 date.today() 会误判为未来日（--strict 阻断）。
CST = timezone(timedelta(hours=8))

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

COORD_STATUSES = {"已核", "待复核", "无法核实"}

CANDIDATE_STATUSES = {"待核实", "已入库", "放弃"}

MEDIA_TYPES = {"photo", "restoration", "document"}
# 媒体层许可白名单（docs/14 §2）：license 须以任一前缀开头
MEDIA_LICENSE_PREFIXES = ("CC BY", "CC0", "Public Domain", "自制", "已授权")

# tier=1 只接受原址类实体（docs/03 规则 2）
TIER1_ENTITY_NATURES = {"原址真迹", "原址重建"}
TIER1_EVIDENCE_LEVELS = {"A考古实证", "B正史明确"}
# 规则 2 通道二：C 级方志 + 全国/省级文保，也可定一级
TIER1_HONOR_KEYWORDS = (
    "全国重点文物保护单位",
    "省级文物保护单位",
    "省文物保护单位",
    "自治区文物保护单位",
    "直辖市文物保护单位",
    "上海市文物保护单位",
    "重庆市文物保护单位",
    "北京市文物保护单位",
    "天津市文物保护单位",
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
QUOTE_MARK_PATTERN = re.compile(r"[「『“]")

# 正式数据文件（统计与待办只看这两个；示例文件不计入）
CANONICAL_FILES = {"sites.geojson", "tombs.geojson"}
CSV_STEMS = ("sites", "tombs")

# 收录门槛达标身份（docs/02 §一、§七；2026-12-20 港澳台视同省保）：honors 只要命中任一关键词
# 即算达标；honors 同时含市县级历史荣誉（如「益阳市文物保护单位」）不违规。
QUALIFYING_HONOR_KEYWORDS = (
    "全国重点文物保护单位",
    "省文物保护单位",
    "自治区文物保护单位",
    "直辖市文物保护单位",
    "北京市文物保护单位",
    "天津市文物保护单位",
    "上海市文物保护单位",
    "重庆市文物保护单位",
    "国家一级博物馆",
    "国定古迹",
    "直辖市定古迹",
    "法定古迹",
    "被评定的不动产",
)

# 活跃候选状态：跨账本重名只对这两类报 ERROR，「放弃」留档行不参与判断
ACTIVE_CANDIDATE_STATUSES = ("待核实", "已入库")

CANDIDATE_DIR = Path("data/candidates")

# README 当前数字锚点：『当前 N 条，一级 A、二级 B』（2026-12-20 起只收一级/二级）
README_ANCHOR = re.compile(r"当前 (\d+) 条，一级 (\d+)、二级 (\d+)")
# README 其余可机读数字：名人墓主题座数 + 目录树分文件条数
README_GRAVES_ANCHOR = re.compile(r"「三国名人墓」[^\n]*?(\d+) 座墓")
README_SITES_ANCHOR = re.compile(r"sites\.geojson\s+#[^\n（]*（(\d+) 条）")
README_TOMBS_ANCHOR = re.compile(r"tombs\.geojson\s+#[^\n（]*（(\d+) 条）")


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
        # 看板数据
        self.file_stats: dict[str, dict] = {}
        self.pending_coords: list[tuple[str, str, str]] = []
        self.candidate_counter: Counter = Counter()
        self.candidate_by_province: dict[str, Counter] = {}
        self.candidates_pending: list[tuple[str, str, str]] = []
        self.linked_ids: dict[str, str] = {}
        self.ab_missing: list[str] = []
        self.id_tiers: dict[str, object] = {}
        self.candidate_entries: dict[str, list[tuple[str, str]]] = {}
        self.readme_summary: str = ""
        self.events_stats: dict | None = None
        self.people_stats: dict | None = None
        self.alias_stats: dict | None = None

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
# 各层校验（schema 层，与旧版一致）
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
    if isinstance(tier, bool) or not isinstance(tier, int) or tier not in (1, 2):
        report.error(where, f"tier 应为整数 1/2（三级不再收录），实际为 {tier!r}")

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


# 时间轴三件套合理公元年范围（docs/12 §2.1；公元前为负）
TIMELINE_YEAR_MIN, TIMELINE_YEAR_MAX = -3000, 3000
TIMELINE_KEYS = ("year_start", "year_end", "year_basis")
# 事件年表（docs/12 §3）：窗口 184—280，event_id 为小写短横线 slug
EVENTS_FILE = Path("data") / "events.json"
EVENT_YEAR_MIN, EVENT_YEAR_MAX = 184, 280
EVENT_ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
# 人物线索引与事件别名表（docs/13 §2、§3）
PEOPLE_FILE = Path("data") / "people.json"
ALIASES_FILE = Path("data") / "event_aliases.json"


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def validate_year_fields(p: dict, where: str, report: Report) -> None:
    """时间轴三件套校验（docs/12 §2.1）：未迁移条目（三字段均无）不报，任一存在即按三件套校验。"""
    missing_keys = [k for k in TIMELINE_KEYS if k not in p]
    if len(missing_keys) == len(TIMELINE_KEYS):
        return
    if missing_keys:
        report.error(
            where,
            "时间轴字段应为三件套 year_start/year_end/year_basis（docs/12 §2.1），"
            f"缺少：{'、'.join(missing_keys)}",
        )
        return

    start, end, basis = p.get("year_start"), p.get("year_end"), p.get("year_basis")
    if not isinstance(basis, str) or not basis.strip():
        report.error(where, "year_basis 必填且不能为空（判定依据，docs/12 §2.1）")
    if start is None or end is None:
        if not (start is None and end is None):
            report.error(
                where,
                f"year_start 与 year_end 须同为 null 或同为整数（实际 {start!r}, {end!r}）",
            )
        return
    for label, value in (("year_start", start), ("year_end", end)):
        if not _is_int(value):
            report.error(
                where, f"{label} 应为整数公元年或 null（公元前为负），实际 {value!r}"
            )
            return
        if not (TIMELINE_YEAR_MIN <= value <= TIMELINE_YEAR_MAX):
            report.error(
                where,
                f"{label}={value} 超出合理公元年范围 [{TIMELINE_YEAR_MIN}, {TIMELINE_YEAR_MAX}]",
            )
            return
    if start > end:
        report.error(where, f"year_start={start} 大于 year_end={end}")
        return
    year = p.get("year")
    if isinstance(year, str) and year.strip().isdigit():
        if not (start == end == int(year.strip())):
            report.error(
                where,
                f"year={year!r} 为纯数字，year_start/year_end 应同为 {int(year.strip())}"
                f"（实际 {start}, {end}）",
            )


def validate_history(p: dict, where: str, report: Report) -> None:
    if is_blank(p.get("summary")):
        report.error(where, "缺少必填字段 summary")

    check_string_list(p.get("related_people"), "related_people", where, report)
    check_string_list(p.get("related_events"), "related_events", where, report)
    validate_year_fields(p, where, report)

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
            report.error(loc, "应为对象 {type, url, license, credit, source}")
            continue
        if item.get("type") not in MEDIA_TYPES:
            report.error(
                loc, f"type 应为 photo/restoration/document，实际为 {item.get('type')!r}"
            )
        url = item.get("url")
        if is_blank(url):
            report.error(loc, "url 不能为空")
        elif (
            not isinstance(url, str)
            or not url.startswith("media/")
            or ".." in url.split("/")
            or not (Path("site") / url).is_file()
        ):
            report.error(
                loc,
                f"url 须为站内相对路径 media/<文件名> 且文件存在于 site/（docs/14 §2），实际 {url!r}",
            )
        # 规则 6：license 与 credit 不得为空；docs/14：许可须命中白名单
        license_text = item.get("license")
        if is_blank(license_text):
            report.error(loc, "license 不能为空")
        elif not isinstance(license_text, str) or not license_text.strip().startswith(
            MEDIA_LICENSE_PREFIXES
        ):
            report.error(
                loc,
                f"license={license_text!r} 不在白名单（CC BY / CC BY-SA / CC0 / Public Domain / "
                "自制 / 已授权，docs/14 §2）",
            )
        if is_blank(item.get("credit")):
            report.error(loc, "credit 不能为空")
        if is_blank(item.get("source")):
            report.error(loc, "source 必填（来源文件页 URL，docs/14 §2）")
        if "caption" in item and not isinstance(item.get("caption"), str):
            report.error(loc, "caption 应为字符串")


def validate_meta(p: dict, where: str, report: Report) -> None:
    check_string_list(p.get("honors"), "honors", where, report)
    check_string_list(p.get("data_sources"), "data_sources", where, report)
    check_string_list(p.get("contributors"), "contributors", where, report)

    updated_at = p.get("updated_at")
    if not is_blank(updated_at):
        if not valid_date(updated_at):
            report.error(where, f"updated_at “{updated_at}” 不是合法日期 YYYY-MM-DD")
        elif date.fromisoformat(updated_at) > datetime.now(CST).date():
            report.warn(where, f"updated_at “{updated_at}” 晚于今天")

    status = p.get("review_status")
    if status is not None and status not in REVIEW_STATUSES:
        report.error(
            where,
            f"review_status “{status}” 不在枚举内：{', '.join(sorted(REVIEW_STATUSES))}",
        )

    # 坐标核实状态（docs/00 口径，2026-12-13 起必填）
    coord = p.get("coord_status")
    if coord is None:
        report.error(
            where, "缺少必填字段 coord_status（枚举：已核 / 待复核 / 无法核实）"
        )
    elif coord not in COORD_STATUSES:
        report.error(
            where,
            f"coord_status “{coord}” 不在枚举内：{', '.join(sorted(COORD_STATUSES))}",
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
    stats = {
        "count": 0,
        "tiers": Counter(),
        "coords": Counter(),
        "reviews": Counter(),
        "provinces": Counter(),
        "ab_total": 0,
        "ab_quoted": 0,
        "timeline": 0,
        "media_points": 0,
        "media_total": 0,
    }
    for index, feature in enumerate(features):
        validate_feature(feature, rel, index, report)
        props = feature.get("properties") if isinstance(feature, dict) else None
        if not isinstance(props, dict):
            continue
        stats["count"] += 1
        tier = props.get("tier")
        if isinstance(tier, int) and not isinstance(tier, bool):
            stats["tiers"][tier] += 1
        if path.name in CANONICAL_FILES:
            site_id = props.get("id")
            if (
                isinstance(site_id, str)
                and site_id.strip()
                and isinstance(tier, int)
                and not isinstance(tier, bool)
            ):
                report.id_tiers[site_id] = tier
            honors = props.get("honors")
            honor_texts = (
                [h for h in honors if isinstance(h, str)] if isinstance(honors, list) else []
            )
            if not any(
                keyword in h for h in honor_texts for keyword in QUALIFYING_HONOR_KEYWORDS
            ):
                where = f"{rel} features[{index}]"
                if isinstance(site_id, str) and site_id.strip():
                    where += f" ({site_id})"
                report.error(
                    where,
                    "honors 不含达标身份（全国重点/省级文物保护单位、国家一级博物馆或"
                    f"港澳台视同省保古迹，docs/02 §一 §七）；实际 honors={honors!r}",
                )
        coord = props.get("coord_status")
        stats["coords"][coord if isinstance(coord, str) and coord else "<缺失>"] += 1
        review = props.get("review_status")
        stats["reviews"][review if isinstance(review, str) and review else "<未填写>"] += 1
        stats["provinces"][str(props.get("province") or "<缺失>")] += 1
        if any(k in props for k in TIMELINE_KEYS):
            stats["timeline"] += 1
        if path.name in CANONICAL_FILES:
            media = props.get("media")
            if isinstance(media, list) and media:
                stats["media_points"] += 1
                stats["media_total"] += len(media)
        if path.name in CANONICAL_FILES and props.get("evidence_level") in TIER1_EVIDENCE_LEVELS:
            stats["ab_total"] += 1
            sources = props.get("sources")
            quoted = isinstance(sources, list) and any(
                isinstance(item, dict)
                and isinstance(item.get("note"), str)
                and QUOTE_MARK_PATTERN.search(item["note"])
                for item in sources
            )
            if quoted:
                stats["ab_quoted"] += 1
            else:
                report.ab_missing.append(
                    f"{props.get('name') or '?'}（{props.get('id') or '?'}）"
                )
        if path.name in CANONICAL_FILES and coord == "待复核":
            report.pending_coords.append(
                (
                    str(props.get("province") or "?"),
                    str(props.get("name") or "?"),
                    str(props.get("id") or "?"),
                )
            )
    report.file_stats[rel] = stats


# ---------------------------------------------------------------------------
# 候选池校验（data/candidates/*.json）
# ---------------------------------------------------------------------------


def validate_candidates_file(path: Path, report: Report) -> None:
    rel = str(path)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        report.error(rel, f"JSON 解析失败：{exc}")
        return
    except OSError as exc:
        report.error(rel, f"无法读取：{exc}")
        return

    if not isinstance(data, dict):
        report.error(rel, "顶层应为对象 {note, candidates}")
        return
    rows = data.get("candidates")
    if not isinstance(rows, list):
        report.error(rel, "缺少 candidates 数组")
        return

    province = path.stem
    prov_counter: Counter = Counter()
    report.candidate_by_province[province] = prov_counter
    seen_names: set[str] = set()
    for index, row in enumerate(rows):
        where = f"{rel} candidates[{index}]"
        if not isinstance(row, dict):
            report.error(where, "应为对象")
            continue
        name = row.get("name")
        if is_blank(name):
            report.error(where, "缺少 name")
        else:
            where = f"{where} ({name})"
            if name in seen_names:
                report.error(where, "同文件内重名")
            seen_names.add(name)

        status = row.get("status")
        if status not in CANDIDATE_STATUSES:
            report.error(
                where,
                f"status “{status}” 不在枚举内：{', '.join(sorted(CANDIDATE_STATUSES))}",
            )
            continue
        report.candidate_counter[status] += 1
        prov_counter[status] += 1
        if not is_blank(name):
            report.candidate_entries.setdefault(str(name), []).append((province, status))

        tier_hint = row.get("tier_hint")
        if tier_hint is not None and (
            isinstance(tier_hint, bool)
            or not isinstance(tier_hint, int)
            or tier_hint not in (1, 2, 3)
        ):
            report.error(where, f"tier_hint 应为 1/2/3，实际为 {tier_hint!r}")
        elif status == "待核实" and tier_hint == 3:
            report.error(where, "待核实候选的 tier_hint 不得为 3（2026-12-20 起三级不再收录）")

        if status == "已入库":
            site_id = row.get("site_id")
            if is_blank(site_id):
                report.error(where, "已入库候选缺少 site_id")
            elif not isinstance(site_id, str) or site_id not in report.ids:
                report.error(where, f"site_id “{site_id}” 悬空（数据中不存在）")
            elif site_id in report.linked_ids:
                report.warn(
                    where,
                    f"site_id “{site_id}” 已被候选 “{report.linked_ids[site_id]}” 回链",
                )
            else:
                report.linked_ids[site_id] = str(name)
            actual_tier = report.id_tiers.get(site_id) if isinstance(site_id, str) else None
            if tier_hint is None:
                report.error(
                    where, f"已入库候选缺少 tier_hint（对应条目 tier={actual_tier}）"
                )
            elif actual_tier is not None and tier_hint != actual_tier:
                report.error(
                    where,
                    f"已入库候选 tier_hint={tier_hint} 与正式条目 “{site_id}” 的"
                    f" tier={actual_tier} 不一致",
                )
        elif status == "待核实":
            report.candidates_pending.append(
                (province, str(name or "?"), str(row.get("loc") or ""))
            )


def check_candidate_coverage(report: Report) -> None:
    """全量账本：每个正式数据条目都应有一条候选回链。"""
    for site_id, where in sorted(report.ids.items()):
        if site_id in report.linked_ids:
            continue
        if site_id.startswith("example-"):
            continue
        owner_file = Path(where.split(" features")[0]).name
        if owner_file in CANONICAL_FILES:
            report.warn(
                f"{site_id}",
                "正式数据条目没有候选池回链（应在 data/candidates/<省>.json 补一条已入库候选）",
            )


def check_nearby_refs(report: Report) -> None:
    for where, target, _owner in report.nearby_refs:
        if target not in report.ids:
            report.warn(where, f"nearby 引用了不存在的 id “{target}”")


def check_cross_ledger_duplicates(report: Report) -> None:
    """跨账本重名口径（2026-12-20 拍板）：忽略「放弃」留档行后，同名候选仍出现在
    ≥2 个省的账本（待核实 / 已入库 活跃行）→ ERROR；放弃留档行不参与判断。
    例：山阳故城 山东「放弃」留档 vs 河南「已入库」不报错（同名胜迹，非重复库存）。
    「全国.json」与其他省账本同等参与判断。
    """
    for name, entries in sorted(report.candidate_entries.items()):
        active_provinces = sorted(
            {prov for prov, status in entries if status in ACTIVE_CANDIDATE_STATUSES}
        )
        if len(active_provinces) < 2:
            continue
        detail = "、".join(f"{prov}·{status}" for prov, status in entries)
        report.error(
            f"{CANDIDATE_DIR} ({name})",
            f"跨账本同名候选出现在多个省账本的活跃行（{detail}）；"
            "同名活跃候选只应保留在一省账本",
        )


def check_csv_sync(report: Report) -> None:
    """data/<stem>.csv 必须与 GeoJSON 按 scripts/export_csv.py 的 COLUMNS/cell 规则导出一致。"""
    for stem in CSV_STEMS:
        src = Path("data") / f"{stem}.geojson"
        dst = Path("data") / f"{stem}.csv"
        if not src.is_file():
            report.error(str(src), "缺少 GeoJSON 源文件，无法校验 CSV 同步")
            continue
        if not dst.is_file():
            report.error(str(dst), "缺少 CSV 文件（运行 scripts/export_csv.py 重新导出）")
            continue
        try:
            raw = json.loads(src.read_text(encoding="utf-8"))
            features = raw.get("features") if isinstance(raw, dict) else None
            with dst.open(encoding="utf-8", newline="") as fh:
                rows = list(csv.reader(fh))
        except (OSError, ValueError, AttributeError) as exc:
            report.error(str(dst), f"无法读取比对：{exc}")
            continue
        if not isinstance(features, list):
            report.error(str(src), "features 不是数组，无法校验 CSV 同步")
            continue
        expected = [list(CSV_COLUMNS)]
        for feature in features:
            props = feature.get("properties") if isinstance(feature, dict) else None
            props = props if isinstance(props, dict) else {}
            expected.append([csv_cell(props.get(col)) for col in CSV_COLUMNS])
        if rows == expected:
            continue
        report.error(
            str(dst),
            f"与 {src} 导出结果不一致（{csv_diff_summary(rows, expected)}）；"
            "运行 scripts/export_csv.py 重新导出",
        )


def csv_diff_summary(rows: list[list[str]], expected: list[list[str]]) -> str:
    if not rows:
        return "CSV 为空"
    if rows[0] != expected[0]:
        return "表头列与 scripts/export_csv.py 的 COLUMNS 不一致"
    if len(rows) != len(expected):
        return f"行数不一致：CSV {len(rows) - 1} 行，应为 {len(expected) - 1} 行"
    for i in range(1, len(expected)):
        if rows[i] == expected[i]:
            continue
        sid = expected[i][0] if expected[i] else "?"
        if len(rows[i]) != len(expected[i]):
            return f"第 {i} 条（{sid}）列数 {len(rows[i])}，应为 {len(expected[i])}"
        for col_idx, (got, want) in enumerate(zip(rows[i], expected[i])):
            if got != want:
                return f"第 {i} 条（{sid}）列 {CSV_COLUMNS[col_idx]} 不一致"
    return "内容不一致"


# ---------------------------------------------------------------------------
# 看板与文档一致性
# ---------------------------------------------------------------------------


def canonical_stats(report: Report) -> tuple[int, Counter]:
    total = 0
    tiers: Counter = Counter()
    for name, stats in report.file_stats.items():
        if Path(name).name in CANONICAL_FILES:
            total += stats["count"]
            tiers.update(stats["tiers"])
    return total, tiers


def canonical_file_count(report: Report, filename: str) -> int | None:
    for name, stats in report.file_stats.items():
        if Path(name).name == filename:
            return stats["count"]
    return None


def check_readme(report: Report) -> None:
    path = Path("README.md")
    if not path.is_file():
        report.warn("README.md", "文件不存在，跳过数字一致性检查")
        report.readme_summary = "跳过（README.md 不存在）"
        return
    text = path.read_text(encoding="utf-8")
    total, tiers = canonical_stats(report)
    sites_count = canonical_file_count(report, "sites.geojson") or 0
    tombs_count = canonical_file_count(report, "tombs.geojson") or 0
    ok = True

    match = README_ANCHOR.search(text)
    if not match:
        report.error(
            "README.md",
            "缺少『当前 N 条，一级 A、二级 B』数字锚点，无法做一致性校验",
        )
        ok = False
    else:
        claimed = tuple(int(g) for g in match.groups())
        actual = (total, tiers.get(1, 0), tiers.get(2, 0))
        if claimed != actual:
            report.error(
                "README.md",
                f"当前数字漂移：README 写 {claimed}，实际 {actual}；应改为"
                f"『当前 {actual[0]} 条，一级 {actual[1]}、二级 {actual[2]}』",
            )
            ok = False

    single_checks = (
        (
            "名人墓主题",
            "『「三国名人墓」…N 座墓』",
            "「三国名人墓」…N 座墓",
            README_GRAVES_ANCHOR,
            tombs_count,
        ),
        (
            "目录树 sites",
            "『sites.geojson …（N 条）』",
            "sites.geojson …（N 条）",
            README_SITES_ANCHOR,
            sites_count,
        ),
        (
            "目录树 tombs",
            "『tombs.geojson …（N 条）』",
            "tombs.geojson …（N 条）",
            README_TOMBS_ANCHOR,
            tombs_count,
        ),
    )
    for label, anchor_desc, short_desc, pattern, actual_count in single_checks:
        found = pattern.search(text)
        if not found:
            report.error(
                "README.md",
                f"缺少『{anchor_desc}』数字锚点（{label}），无法做一致性校验",
            )
            ok = False
            continue
        claimed_count = int(found.group(1))
        if claimed_count != actual_count:
            report.error(
                "README.md",
                f"{label}数字漂移：README 写 {short_desc}={claimed_count}，"
                f"实际 {actual_count} 条",
            )
            ok = False

    if ok:
        report.readme_summary = (
            f"一致（当前 {total} 条 / 一级 {tiers.get(1, 0)} / 二级 {tiers.get(2, 0)}；"
            f"名人墓 {tombs_count} 座；目录树 sites {sites_count} 条、tombs {tombs_count} 条）"
        )
    else:
        report.readme_summary = "不一致（详见上方 ERROR）"


def check_events(report: Report) -> None:
    """事件年表 data/events.json 校验（docs/12 §3.4）：结构、event_id 唯一、年份窗内、sites 引用存在。"""
    path = EVENTS_FILE
    if not path.is_file():
        report.error(str(path), "缺少事件年表 data/events.json（docs/12 §3）")
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        report.error(str(path), f"JSON 解析失败：{exc}")
        return
    if not isinstance(data, dict):
        report.error(str(path), "顶层应为对象 {updated_at, events}")
        return
    if not valid_date(data.get("updated_at")):
        report.error(str(path), "updated_at 缺失或不是 YYYY-MM-DD")
    events = data.get("events")
    if not isinstance(events, list) or not events:
        report.error(str(path), "events 应为非空数组")
        return
    seen_ids: set[str] = set()
    links = 0
    years: list[int] = []
    for i, ev in enumerate(events):
        where = f"{path} events[{i}]"
        if not isinstance(ev, dict):
            report.error(where, "事件应为对象")
            continue
        eid = ev.get("event_id")
        if not isinstance(eid, str) or not EVENT_ID_PATTERN.match(eid):
            report.error(where, f"event_id 应为小写短横线 slug，实际 {eid!r}")
        else:
            where += f" ({eid})"
            if eid in seen_ids:
                report.error(where, "event_id 重复")
            seen_ids.add(eid)
        if is_blank(ev.get("name")):
            report.error(where, "缺少必填字段 name")
        year = ev.get("year")
        if _is_int(year):
            years.append(year)
            if not (EVENT_YEAR_MIN <= year <= EVENT_YEAR_MAX):
                report.error(
                    where, f"year={year} 超出时间轴窗口 [{EVENT_YEAR_MIN}, {EVENT_YEAR_MAX}]"
                )
        else:
            report.error(where, f"year 应为整数公元年，实际 {year!r}")
        if "year_note" in ev and not isinstance(ev.get("year_note"), str):
            report.error(where, "year_note 应为字符串")
        if is_blank(ev.get("summary")):
            report.error(where, "缺少必填字段 summary")
        sources = ev.get("sources")
        if not isinstance(sources, list) or not sources:
            report.error(where, "sources 必填，且至少一条出处")
        else:
            for j, src in enumerate(sources):
                if not isinstance(src, dict) or is_blank(src.get("text")):
                    report.error(f"{where} sources[{j}]", "应为对象且 text 不能为空")
            quoted = any(
                isinstance(src, dict)
                and isinstance(src.get("note"), str)
                and QUOTE_MARK_PATTERN.search(src["note"])
                for src in sources
            )
            if not quoted:
                report.warn(where, "sources 未见含引号的原文短引（docs/12 §3.2）")
        sites = ev.get("sites")
        if (
            not isinstance(sites, list)
            or not sites
            or not all(isinstance(s, str) and s.strip() for s in sites)
        ):
            report.error(where, "sites 必填，且为 site_id 字符串数组（≥1）")
        else:
            if len(set(sites)) != len(sites):
                report.error(where, "sites 含重复 site_id")
            for sid in sites:
                if sid not in report.ids:
                    report.error(where, f"sites 引用不存在的 site_id：{sid}")
                else:
                    links += 1
    report.events_stats = {
        "count": len(events),
        "links": links,
        "min_year": min(years) if years else 0,
        "max_year": max(years) if years else 0,
    }


def check_people(report: Report) -> None:
    """人物线索引 data/people.json 校验（docs/13 §2）：结构合法 + 按 related_people 重算一致。"""
    path = PEOPLE_FILE
    if not path.is_file():
        report.error(
            str(path), "缺少人物线索引 data/people.json（docs/13 §2；运行 scripts/gen_people.py 生成）"
        )
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        report.error(str(path), f"JSON 解析失败：{exc}")
        return
    if not isinstance(data, dict):
        report.error(str(path), "顶层应为对象 {updated_at, note, people}")
        return
    if not valid_date(data.get("updated_at")):
        report.error(str(path), "updated_at 缺失或不是 YYYY-MM-DD")
    people = data.get("people")
    if not isinstance(people, list) or not people:
        report.error(str(path), "people 应为非空数组")
        return
    for i, item in enumerate(people):
        where = f"{path} people[{i}]"
        if not isinstance(item, dict):
            report.error(where, "应为对象")
            continue
        if is_blank(item.get("name")):
            report.error(where, "name 不能为空")
        if not _is_int(item.get("count")) or item.get("count", 0) <= 0:
            report.error(where, "count 应为正整数")
        for key in ("year_start", "year_end"):
            value = item.get(key)
            if value is not None and not _is_int(value):
                report.error(where, f"{key} 应为整数公元年或 null，实际 {value!r}")
        check_string_list(item.get("site_ids"), "site_ids", where, report, required=True)

    feature_lists = []
    for stem in CSV_STEMS:
        src = Path("data") / f"{stem}.geojson"
        try:
            raw = json.loads(src.read_text(encoding="utf-8"))
            features = raw.get("features") if isinstance(raw, dict) else None
        except (OSError, ValueError) as exc:
            report.error(str(path), f"无法读取 {src} 重算人物线：{exc}")
            return
        if not isinstance(features, list):
            report.error(str(path), f"{src} features 不是数组，无法重算人物线")
            return
        feature_lists.append(features)
    expected = build_people(feature_lists)
    if people == expected:
        report.people_stats = {
            "count": len(people),
            "links": sum(p["count"] for p in expected),
        }
        return
    report.error(
        str(path),
        f"与 related_people 重算结果不一致（{people_diff_summary(people, expected)}）；"
        "运行 scripts/gen_people.py 重新生成",
    )


def people_diff_summary(people: list, expected: list[dict]) -> str:
    if len(people) != len(expected):
        return f"人物数不一致：people.json {len(people)} 人，应为 {len(expected)} 人"
    got_names = [p.get("name") if isinstance(p, dict) else None for p in people]
    want_names = [p["name"] for p in expected]
    missing = [n for n in want_names if n not in got_names]
    if missing:
        return f"缺少人物「{missing[0]}」"
    extra = [n for n in got_names if n not in want_names]
    if extra:
        return f"多出人物「{extra[0]}」"
    for i, want in enumerate(expected):
        got = people[i]
        if not isinstance(got, dict) or got.get("name") != want["name"]:
            return f"第 {i + 1} 位排序不一致：{got_names[i]!r}，应为 {want['name']!r}"
        for key in ("count", "year_start", "year_end", "site_ids"):
            if got.get(key) != want.get(key):
                return f"「{want['name']}」字段 {key} 不一致"
    return "内容不一致"


def check_event_aliases(report: Report) -> None:
    """事件别名表 data/event_aliases.json 校验（docs/13 §3）：term 唯一且出自 related_events 词表，event_id 指向 events.json。"""
    path = ALIASES_FILE
    if not path.is_file():
        report.error(str(path), "缺少事件别名表 data/event_aliases.json（docs/13 §3）")
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        report.error(str(path), f"JSON 解析失败：{exc}")
        return
    if not isinstance(data, dict):
        report.error(str(path), "顶层应为对象 {updated_at, note, aliases}")
        return
    if not valid_date(data.get("updated_at")):
        report.error(str(path), "updated_at 缺失或不是 YYYY-MM-DD")
    aliases = data.get("aliases")
    if not isinstance(aliases, list) or not aliases:
        report.error(str(path), "aliases 应为非空数组")
        return

    event_ids: set[str] = set()
    event_names: set[str] = set()
    if EVENTS_FILE.is_file():
        try:
            events_doc = json.loads(EVENTS_FILE.read_text(encoding="utf-8"))
            for ev in events_doc.get("events") or []:
                if isinstance(ev, dict):
                    if isinstance(ev.get("event_id"), str):
                        event_ids.add(ev["event_id"])
                    if isinstance(ev.get("name"), str):
                        event_names.add(ev["name"])
        except (OSError, ValueError, AttributeError):
            pass
    vocab: set[str] = set()
    for stem in CSV_STEMS:
        src = Path("data") / f"{stem}.geojson"
        try:
            raw = json.loads(src.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            report.error(str(path), f"无法读取 {src} 校验 related_events 词表")
            continue
        for feature in raw.get("features") or []:
            props = feature.get("properties") if isinstance(feature, dict) else None
            if isinstance(props, dict) and isinstance(props.get("related_events"), list):
                vocab.update(t for t in props["related_events"] if isinstance(t, str))

    seen_terms: set[str] = set()
    for i, item in enumerate(aliases):
        where = f"{path} aliases[{i}]"
        if not isinstance(item, dict):
            report.error(where, "应为对象 {term, event_id}")
            continue
        term = item.get("term")
        eid = item.get("event_id")
        if is_blank(term) or not isinstance(term, str):
            report.error(where, "term 应为非空字符串")
        else:
            where += f" ({term})"
            if term in seen_terms:
                report.error(where, "term 重复")
            seen_terms.add(term)
            if term in event_names:
                report.error(where, "term 与 events.json 事件名完全相同（同名直接匹配，无需别名）")
            if term not in vocab:
                report.error(where, "term 不在 related_events 词表中（别名须来自站点 related_events）")
        if not isinstance(eid, str) or not eid.strip():
            report.error(where, "event_id 不能为空")
        elif eid not in event_ids:
            report.error(where, f"event_id 不存在于 data/events.json：{eid}")
    report.alias_stats = {"count": len(aliases)}


def print_status_section(report: Report) -> None:
    print("\n—— 看板 ——")
    for name, stats in report.file_stats.items():
        base = Path(name).name
        tier_line = (
            f"一级 {stats['tiers'].get(1, 0)}"
            f"｜二级 {stats['tiers'].get(2, 0)}"
        )
        mark = "" if base in CANONICAL_FILES else "（示例，不计入合计）"
        print(f"  {base:<22}{stats['count']:>3} 条｜{tier_line}{mark}")

    total, tiers = canonical_stats(report)
    print(
        f"  正式数据合计      {total:>3} 条｜一级 {tiers.get(1, 0)}"
        f"｜二级 {tiers.get(2, 0)}"
    )

    coords: Counter = Counter()
    reviews: Counter = Counter()
    provinces: Counter = Counter()
    for name, stats in report.file_stats.items():
        if Path(name).name in CANONICAL_FILES:
            coords.update(stats["coords"])
            reviews.update(stats["reviews"])
            provinces.update(stats["provinces"])
    print(
        f"  坐标状态：已核 {coords.get('已核', 0)}｜待复核 {coords.get('待复核', 0)}"
        f"｜无法核实 {coords.get('无法核实', 0)}"
    )
    review_line = "｜".join(f"{k} {v}" for k, v in reviews.most_common())
    print(f"  内容审校：{review_line}")
    ab_total = sum(
        stats["ab_total"]
        for name, stats in report.file_stats.items()
        if Path(name).name in CANONICAL_FILES
    )
    ab_quoted = sum(
        stats["ab_quoted"]
        for name, stats in report.file_stats.items()
        if Path(name).name in CANONICAL_FILES
    )
    ab_line = (
        f"  A/B 引语标记：{ab_quoted}/{ab_total} 含（缺 {ab_total - ab_quoted}；"
        "只读统计，非校验门槛）"
    )
    if report.ab_missing:
        ab_line += "｜缺：" + "、".join(report.ab_missing)
    print(ab_line)
    timeline_migrated = sum(
        stats.get("timeline", 0)
        for name, stats in report.file_stats.items()
        if Path(name).name in CANONICAL_FILES
    )
    print(
        f"  时间轴字段：已迁移 {timeline_migrated}/{total} 条"
        "（year_start/year_end/year_basis 三件套；docs/12 §2，只读统计）"
    )
    if report.events_stats:
        es = report.events_stats
        print(
            f"  事件年表：{es['count']} 条｜挂接点位 {es['links']} 次"
            f"｜年份 {es['min_year']}—{es['max_year']}（data/events.json，docs/12 §3）"
        )
    if report.people_stats or report.alias_stats:
        parts = []
        if report.people_stats:
            parts.append(
                f"人物线：{report.people_stats['count']} 人"
                f"｜挂接 {report.people_stats['links']} 次"
            )
        if report.alias_stats:
            parts.append(f"事件别名：{report.alias_stats['count']} 词")
        print(f"  {'｜'.join(parts)}（data/people.json、data/event_aliases.json，docs/13）")
    media_points = sum(
        stats.get("media_points", 0)
        for name, stats in report.file_stats.items()
        if Path(name).name in CANONICAL_FILES
    )
    media_total = sum(
        stats.get("media_total", 0)
        for name, stats in report.file_stats.items()
        if Path(name).name in CANONICAL_FILES
    )
    print(
        f"  媒体层：{media_points} 条配图｜{media_total} 张（site/media/，docs/14 §2，只读统计）"
    )
    if provinces:
        prov_line = "、".join(f"{p}{n}" for p, n in provinces.most_common())
        print(f"  省份覆盖（条）：{prov_line}")

    cc = report.candidate_counter
    print(
        f"  候选账本：{sum(cc.values())} 条｜已入库 {cc.get('已入库', 0)}"
        f"｜待核实 {cc.get('待核实', 0)}｜放弃 {cc.get('放弃', 0)}"
    )

    if report.candidate_by_province:
        print("\n—— 分省候选池（待核实 0 = 池清空） ——")
        rows = sorted(
            report.candidate_by_province.items(),
            key=lambda kv: (-kv[1].get("待核实", 0), kv[0]),
        )
        for province, counter in rows:
            pending = counter.get("待核实", 0)
            mark = "池清空" if pending == 0 else "未清"
            print(
                f"  {province}：待核实 {pending}｜已入库 {counter.get('已入库', 0)}"
                f"｜放弃 {counter.get('放弃', 0)}｜{mark}"
            )

    print(f"\n待办① 候选待核实（{len(report.candidates_pending)} 条）：")
    if not report.candidates_pending:
        print("  （无）")
    else:
        grouped: dict[str, list[str]] = {}
        for province, name, loc in report.candidates_pending:
            item = f"{name}（{loc}）" if loc else name
            grouped.setdefault(province, []).append(item)
        for province, items in grouped.items():
            print(f"  · {province}（{len(items)}）：{'；'.join(items)}")

    print(f"\n待办② 坐标待复核（{len(report.pending_coords)} 条）：")
    if not report.pending_coords:
        print("  （无）")
    else:
        grouped_coords: dict[str, list[str]] = {}
        for province, name, _sid in report.pending_coords:
            grouped_coords.setdefault(province, []).append(name)
        for province, names in sorted(
            grouped_coords.items(), key=lambda kv: (-len(kv[1]), kv[0])
        ):
            print(f"  · {province}（{len(names)}）：{'、'.join(names)}")

    print("\n—— 收官前检查（只读，不替代用户口令） ——")
    print(
        f"  [{'通过' if not report.errors else '未通过'}] 校验器："
        f"{len(report.errors)} 错误，{len(report.warnings)} 警告"
    )
    pending_candidates = len(report.candidates_pending)
    print(
        f"  [{'清空' if pending_candidates == 0 else '未清'}] "
        f"待办① 候选待核实：{pending_candidates} 条"
    )
    pending_coords = len(report.pending_coords)
    print(
        f"  [{'清空' if pending_coords == 0 else '未清'}] "
        f"待办② 坐标待复核：{pending_coords} 条"
    )
    dirty = git_worktree_summary()
    if dirty is None:
        print("  [跳过] 工作区未提交：git status 不可用")
    elif sum(dirty) == 0:
        print("  [干净] 工作区未提交：0 个文件")
    else:
        modified, untracked = dirty
        print(
            f"  [待确认] 工作区未提交：{modified + untracked} 个文件"
            f"（已改 {modified} / 未跟踪 {untracked}）→ 先核归属（本批 / 其他会话）"
        )
    print(
        "  [人工] 复审 / docs-sync 对账 / 提交推送：脚本不可判定，"
        "以状态卡与用户口令为准"
    )
    if report.readme_summary:
        print(f"\nREADME 数字一致性：{report.readme_summary}")


def git_worktree_summary() -> tuple[int, int] | None:
    try:
        proc = subprocess.run(
            ["git", "status", "--porcelain"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if proc.returncode != 0:
        return None
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    untracked = sum(1 for line in lines if line.startswith("??"))
    return len(lines) - untracked, untracked


# ---------------------------------------------------------------------------
# 入口
# ---------------------------------------------------------------------------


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
        description=(
            "校验《三国遗迹舆图》数据（docs/03 硬规则 + honors 达标身份 + 候选账本"
            " site_id/tier_hint/跨账本重名 + CSV 同步 + 事件年表 + 人物线/事件别名"
            " + 媒体层 + README 数字锚点）"
        ),
        epilog=(
            "跨账本重名口径：忽略「放弃」留档行后，同名候选仍出现在 ≥2 个省的账本"
            "（待核实 / 已入库 活跃行）才报 ERROR；放弃留档行不参与判断"
            "（例：山阳故城 山东放弃留档 vs 河南已入库 不报错）。"
            "全量模式输出末尾打印 README 数字一致性结论；CHANGELOG 属历史记录不校验。"
        ),
    )
    parser.add_argument(
        "files", nargs="*", help="待校验文件；缺省为全量验收（数据 + 候选池 + CSV + 事件年表 + 人物线 + README）"
    )
    parser.add_argument("--strict", action="store_true", help="把警告也视为失败（CI 与 pre-push 使用）")
    options = parser.parse_args(argv)

    files = collect_files(options.files)
    if not files:
        print("没有找到 .geojson 文件", file=sys.stderr)
        return 2

    report = Report()
    for path in files:
        validate_file(path, report)
    check_nearby_refs(report)

    full_mode = not options.files
    if full_mode:
        candidate_files = sorted(CANDIDATE_DIR.glob("*.json"))
        if not candidate_files:
            report.warn(str(CANDIDATE_DIR), "没有找到候选池文件")
        for path in candidate_files:
            validate_candidates_file(path, report)
        check_candidate_coverage(report)
        check_cross_ledger_duplicates(report)
        check_csv_sync(report)
        check_events(report)
        check_people(report)
        check_event_aliases(report)
        check_readme(report)

    for message in report.errors:
        print(f"ERROR  {message}")
    for message in report.warnings:
        print(f"WARN   {message}")

    print()
    print(
        f"共校验 {len(files)} 个数据文件、{report.feature_count} 个点位："
        f"{len(report.errors)} 个错误，{len(report.warnings)} 个警告"
    )

    if full_mode:
        print_status_section(report)

    if report.errors or (options.strict and report.warnings):
        return 1
    print("\n通过 ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())
