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
   全量校验并打印一致性结论；site/index.html 与 site/manifest.webmanifest 的站点数字
   锚点（meta/OG/Twitter 描述、关于弹层、manifest 描述）同步校验；
   data/sites.csv、data/tombs.csv 按 scripts/export_csv.py
   的 COLUMNS/cell 规则复算比对。CHANGELOG 属历史记录，不做硬校验。
6. 人物线与事件别名（docs/08）：data/people.json 按 related_people 重算比对（scripts/gen_people.py
   build_people）；data/event_aliases.json 的 term 唯一、出自 related_events 词表、event_id 存在于
   data/events.json。
7. 媒体层（docs/09）：media[].type 枚举；url 须为站内相对路径 media/… 且文件存在于 site/；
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
from ledger_audit import LedgerAudit, audit_ledgers  # noqa: E402
from schema_common import (  # noqa: E402
    COORD_STATUSES,
    DATA_FILES,
    DATA_STEMS,
    MEDIA_LICENSE_PREFIXES,
    TIER1_EVIDENCE_LEVELS,
    TIMELINE_KEYS,
    has_qualifying_honor,
    has_quote_mark,
    has_tier1_honor,
    is_blank,
    is_int,
    is_number,
    read_json,
)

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

MEDIA_TYPES = {"photo", "restoration", "document"}

# tier=1 只接受原址类实体（docs/03 规则 2）
TIER1_ENTITY_NATURES = {"原址真迹", "原址重建"}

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

# 正式数据文件（统计与待办只看这两个；示例文件不计入）
CANONICAL_FILES = set(DATA_FILES)

CANDIDATE_DIR = Path("data/candidates")

# 历史州郡示意层（docs/10）：独立前端资产 site/hist/，不计入遗迹条数
HIST_DIR = Path("site/hist")
HIST_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
HIST_LNG_MIN, HIST_LNG_MAX = 70.0, 140.0
HIST_LAT_MIN, HIST_LAT_MAX = 0.0, 55.0
HIST_CMD_STATUSES = {"示意", "已核"}
HIST_STATE184 = {"司隶", "豫州", "冀州", "兖州", "徐州", "青州", "荆州", "扬州", "益州", "凉州", "并州", "幽州", "交州"}
HIST_STAGE_GROUPS = {
    "three": {"wei": 12, "shu": 1, "wu": 3},
    "wei_wu": {"wei": 13, "wu": 3},
    "jin_wu": {"jin": 13, "wu": 3},
    "jin": {"jin": 16},
}
HIST_STAGE_RANGES = {"three": (220, 263), "wei_wu": (264, 264), "jin_wu": (265, 279), "jin": (280, 280)}

# README 当前数字锚点：『当前 N 条，一级 A、二级 B』（2026-12-20 起只收一级/二级）
README_ANCHOR = re.compile(r"当前 (\d+) 条，一级 (\d+)、二级 (\d+)")
# README 其余可机读数字：名人墓主题座数 + 目录树分文件条数
README_GRAVES_ANCHOR = re.compile(r"「三国名人墓」[^\n]*?(\d+) 座墓")
README_SITES_ANCHOR = re.compile(r"sites\.geojson\s+#[^\n（]*（(\d+) 条）")
README_TOMBS_ANCHOR = re.compile(r"tombs\.geojson\s+#[^\n（]*（(\d+) 条）")
# 站点数字锚点（site/index.html 与 site/manifest.webmanifest）：总点位 / 名人墓座数
SITE_INDEX_DESC_ANCHOR = re.compile(r"收录 (\d+) 个点位")
SITE_META_TOTAL_ANCHOR = re.compile(r"(\d+) 个点位，证据分级")
SITE_ABOUT_ANCHOR = re.compile(r"当前共 (\d+) 个点位，其中名人墓 (\d+) 座")
SITE_MANIFEST_ANCHOR = re.compile(r"共 (\d+) 个点位")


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
        self.canonical_features: dict[str, list] = {}
        self.pending_coords: list[tuple[str, str, str]] = []
        self.candidate_counter: Counter = Counter()
        self.candidate_by_province: dict[str, Counter] = {}
        self.candidates_pending: list[tuple[str, str, str]] = []
        self.ab_missing: list[str] = []
        self.id_tiers: dict[str, object] = {}
        self.readme_summary: str = ""
        self.site_summary: str = ""
        self.events_stats: dict | None = None
        self.people_stats: dict | None = None
        self.alias_stats: dict | None = None
        self.hist_stats: dict | None = None

    def error(self, where: str, message: str) -> None:
        self.errors.append(f"{where}: {message}")

    def warn(self, where: str, message: str) -> None:
        self.warnings.append(f"{where}: {message}")


# ---------------------------------------------------------------------------
# 小工具
# ---------------------------------------------------------------------------


def check_enum(value: object, allowed: set[str], label: str, where: str, report: Report) -> None:
    if value not in allowed:
        report.error(where, f"{label} “{value}” 不在枚举内：{', '.join(sorted(allowed))}")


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
    check_enum(category, CATEGORIES, "category", where, report)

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


# 时间轴三件套合理公元年范围（docs/07 §2.1；公元前为负）
TIMELINE_YEAR_MIN, TIMELINE_YEAR_MAX = -3000, 3000
# 事件年表（docs/07 §3）：窗口 184—280，event_id 为小写短横线 slug
EVENTS_FILE = Path("data") / "events.json"
EVENT_YEAR_MIN, EVENT_YEAR_MAX = 184, 280
EVENT_ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
# 人物线索引与事件别名表（docs/08 §2、§3）
PEOPLE_FILE = Path("data") / "people.json"
ALIASES_FILE = Path("data") / "event_aliases.json"


def validate_year_fields(p: dict, where: str, report: Report) -> None:
    """时间轴三件套校验（docs/07 §2.1）：未迁移条目（三字段均无）不报，任一存在即按三件套校验。"""
    missing_keys = [k for k in TIMELINE_KEYS if k not in p]
    if len(missing_keys) == len(TIMELINE_KEYS):
        return
    if missing_keys:
        report.error(
            where,
            "时间轴字段应为三件套 year_start/year_end/year_basis（docs/07 §2.1），"
            f"缺少：{'、'.join(missing_keys)}",
        )
        return

    start, end, basis = p.get("year_start"), p.get("year_end"), p.get("year_basis")
    if not isinstance(basis, str) or not basis.strip():
        report.error(where, "year_basis 必填且不能为空（判定依据，docs/07 §2.1）")
    if start is None or end is None:
        if not (start is None and end is None):
            report.error(
                where,
                f"year_start 与 year_end 须同为 null 或同为整数（实际 {start!r}, {end!r}）",
            )
        return
    for label, value in (("year_start", start), ("year_end", end)):
        if not is_int(value):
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
    check_enum(nature, ENTITY_NATURES, "entity_nature", where, report)

    evidence = p.get("evidence_level")
    check_enum(evidence, EVIDENCE_LEVELS, "evidence_level", where, report)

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
            if not (evidence == "C方志" and has_tier1_honor(honors)):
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
                f"url 须为站内相对路径 media/<文件名> 且文件存在于 site/（docs/09 §2），实际 {url!r}",
            )
        # 规则 6：license 与 credit 不得为空；docs/09：许可须命中白名单
        license_text = item.get("license")
        if is_blank(license_text):
            report.error(loc, "license 不能为空")
        elif not isinstance(license_text, str) or not license_text.strip().startswith(
            MEDIA_LICENSE_PREFIXES
        ):
            report.error(
                loc,
                f"license={license_text!r} 不在白名单（CC BY / CC BY-SA / CC0 / Public Domain / "
                "自制 / 已授权，docs/09 §2）",
            )
        if is_blank(item.get("credit")):
            report.error(loc, "credit 不能为空")
        if is_blank(item.get("source")):
            report.error(loc, "source 必填（来源文件页 URL，docs/09 §2）")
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
    if status is not None:
        check_enum(status, REVIEW_STATUSES, "review_status", where, report)

    # 坐标核实状态（docs/00 口径，2026-12-13 起必填）
    coord = p.get("coord_status")
    if coord is None:
        report.error(
            where, "缺少必填字段 coord_status（枚举：已核 / 待复核 / 无法核实）"
        )
    else:
        check_enum(coord, COORD_STATUSES, "coord_status", where, report)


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
    data, err = read_json(path)
    if err:
        report.error(rel, err)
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
    if path.name in CANONICAL_FILES:
        report.canonical_features[path.name] = features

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
        if is_int(tier):
            stats["tiers"][tier] += 1
        if path.name in CANONICAL_FILES:
            site_id = props.get("id")
            if isinstance(site_id, str) and site_id.strip() and is_int(tier):
                report.id_tiers[site_id] = tier
            honors = props.get("honors")
            if not has_qualifying_honor(honors):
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
            if has_quote_mark(props.get("sources")):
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
# 候选池校验（data/candidates/*.json；规则在 scripts/ledger_audit.py，与 candidates.py verify 共用）
# ---------------------------------------------------------------------------


def load_candidate_ledgers(
    paths: list[Path], report: Report
) -> list[tuple[str, str, list]]:
    """读取候选账本并做文件级结构校验；返回 [(province, 显示路径, 行列表)]。"""
    ledgers: list[tuple[str, str, list]] = []
    for path in paths:
        rel = str(path)
        data, err = read_json(path)
        if err:
            report.error(rel, err)
            continue
        if not isinstance(data, dict):
            report.error(rel, "顶层应为对象 {note, candidates}")
            continue
        rows = data.get("candidates")
        if not isinstance(rows, list):
            report.error(rel, "缺少 candidates 数组")
            continue
        ledgers.append((path.stem, rel, rows))
    return ledgers


def formal_sites(report: Report) -> dict[str, dict]:
    """正式数据条目（sites / tombs）的 id → tier 映射，供候选回链校验。"""
    formal: dict[str, dict] = {}
    for site_id, where in report.ids.items():
        if Path(where.split(" features")[0]).name in CANONICAL_FILES:
            formal[site_id] = {"tier": report.id_tiers.get(site_id)}
    return formal


def apply_ledger_audit(report: Report, audit: LedgerAudit) -> None:
    for issue in audit.issues:
        if issue.level == "error":
            report.error(issue.where, issue.message)
        else:
            report.warn(issue.where, issue.message)
    report.candidate_counter = audit.candidate_counter
    report.candidate_by_province = audit.candidate_by_province
    report.candidates_pending = audit.candidates_pending


def check_nearby_refs(report: Report) -> None:
    for where, target, _owner in report.nearby_refs:
        if target not in report.ids:
            report.warn(where, f"nearby 引用了不存在的 id “{target}”")


def check_csv_sync(report: Report) -> None:
    """data/<stem>.csv 必须与 GeoJSON 按 scripts/export_csv.py 的 COLUMNS/cell 规则导出一致。"""
    for stem in DATA_STEMS:
        src = Path("data") / f"{stem}.geojson"
        dst = Path("data") / f"{stem}.csv"
        if not src.is_file():
            report.error(str(src), "缺少 GeoJSON 源文件，无法校验 CSV 同步")
            continue
        if not dst.is_file():
            report.error(str(dst), "缺少 CSV 文件（运行 scripts/export_csv.py 重新导出）")
            continue
        features = report.canonical_features.get(src.name)
        if features is None:
            raw, err = read_json(src)
            if err:
                report.error(str(dst), f"无法读取比对：{err}")
                continue
            features = raw.get("features") if isinstance(raw, dict) else None
        try:
            with dst.open(encoding="utf-8", newline="") as fh:
                rows = list(csv.reader(fh))
        except (OSError, ValueError) as exc:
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


def canonical_totals(report: Report) -> dict:
    """正式数据（sites / tombs）看板聚合：计数 / 分级 / 坐标 / 审校 / 省份 / A/B 引语 / 时间轴 / 媒体。"""
    totals = {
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
    for name, stats in report.file_stats.items():
        if Path(name).name not in CANONICAL_FILES:
            continue
        totals["count"] += stats["count"]
        for key in ("tiers", "coords", "reviews", "provinces"):
            totals[key].update(stats[key])
        for key in ("ab_total", "ab_quoted", "timeline", "media_points", "media_total"):
            totals[key] += stats.get(key, 0)
    return totals


def canonical_file_count(report: Report, filename: str) -> int | None:
    for name, stats in report.file_stats.items():
        if Path(name).name == filename:
            return stats["count"]
    return None


def canonical_feature_lists(report: Report) -> list[list] | None:
    """正式数据（sites / tombs）features 列表；优先复用 validate_file 已读入的结果。"""
    feature_lists: list[list] = []
    for stem in DATA_STEMS:
        name = f"{stem}.geojson"
        features = report.canonical_features.get(name)
        if features is None:
            raw, err = read_json(Path("data") / name)
            features = raw.get("features") if not err and isinstance(raw, dict) else None
        if not isinstance(features, list):
            return None
        feature_lists.append(features)
    return feature_lists


def check_readme(report: Report) -> None:
    path = Path("README.md")
    if not path.is_file():
        report.warn("README.md", "文件不存在，跳过数字一致性检查")
        report.readme_summary = "跳过（README.md 不存在）"
        return
    text = path.read_text(encoding="utf-8")
    totals = canonical_totals(report)
    total, tiers = totals["count"], totals["tiers"]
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


def check_site_counts(report: Report) -> None:
    """站点页面 / manifest 内嵌数字锚点的一致性（meta/OG/Twitter 描述、关于弹层、manifest）。"""
    index_path = Path("site/index.html")
    manifest_path = Path("site/manifest.webmanifest")
    if not index_path.is_file():
        report.warn("site/index.html", "文件不存在，跳过站点数字一致性检查")
        report.site_summary = "跳过（site/index.html 不存在）"
        return
    totals = canonical_totals(report)
    total = totals["count"]
    tombs_count = canonical_file_count(report, "tombs.geojson") or 0
    text = index_path.read_text(encoding="utf-8")
    ok = True

    match = SITE_INDEX_DESC_ANCHOR.search(text)
    if not match:
        report.error("site/index.html", "缺少『收录 N 个点位』数字锚点（meta description），无法做一致性校验")
        ok = False
    elif int(match.group(1)) != total:
        report.error(
            "site/index.html",
            f"meta description 数字漂移：写 {match.group(1)} 个点位，实际 {total} 个点位",
        )
        ok = False

    meta_hits = SITE_META_TOTAL_ANCHOR.findall(text)
    if len(meta_hits) != 2:
        report.error(
            "site/index.html",
            f"OG/Twitter 描述数字锚点『N 个点位，证据分级』应命中 2 处，实际 {len(meta_hits)} 处",
        )
        ok = False
    else:
        for claimed in meta_hits:
            if int(claimed) != total:
                report.error(
                    "site/index.html",
                    f"OG/Twitter 描述数字漂移：写 {claimed} 个点位，实际 {total} 个点位",
                )
                ok = False

    match = SITE_ABOUT_ANCHOR.search(text)
    if not match:
        report.error(
            "site/index.html",
            "缺少『当前共 N 个点位，其中名人墓 M 座』数字锚点（关于弹层），无法做一致性校验",
        )
        ok = False
    else:
        claimed_total, claimed_tombs = (int(g) for g in match.groups())
        if claimed_total != total or claimed_tombs != tombs_count:
            report.error(
                "site/index.html",
                f"关于弹层数字漂移：写 {claimed_total} 个点位 / 名人墓 {claimed_tombs} 座，"
                f"实际 {total} 个点位 / 名人墓 {tombs_count} 座",
            )
            ok = False

    if not manifest_path.is_file():
        report.warn("site/manifest.webmanifest", "文件不存在，跳过 manifest 数字一致性检查")
    else:
        match = SITE_MANIFEST_ANCHOR.search(manifest_path.read_text(encoding="utf-8"))
        if not match:
            report.error("site/manifest.webmanifest", "缺少『共 N 个点位』数字锚点，无法做一致性校验")
            ok = False
        elif int(match.group(1)) != total:
            report.error(
                "site/manifest.webmanifest",
                f"manifest 描述数字漂移：写 共 {match.group(1)} 个点位，实际 {total} 个点位",
            )
            ok = False

    if ok:
        report.site_summary = (
            f"一致（{total} 个点位 / 名人墓 {tombs_count} 座："
            "首页 meta/OG/Twitter、关于弹层、manifest）"
        )
    else:
        report.site_summary = "不一致（详见上方 ERROR）"


def check_events(report: Report) -> None:
    """事件年表 data/events.json 校验（docs/07 §3.4）：结构、event_id 唯一、年份窗内、sites 引用存在。"""
    path = EVENTS_FILE
    if not path.is_file():
        report.error(str(path), "缺少事件年表 data/events.json（docs/07 §3）")
        return
    data, err = read_json(path)
    if err:
        report.error(str(path), err)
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
        if is_int(year):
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
            if not has_quote_mark(sources):
                report.warn(where, "sources 未见含引号的原文短引（docs/07 §3.2）")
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
    """人物线索引 data/people.json 校验（docs/08 §2）：结构合法 + 按 related_people 重算一致。"""
    path = PEOPLE_FILE
    if not path.is_file():
        report.error(
            str(path), "缺少人物线索引 data/people.json（docs/08 §2；运行 scripts/gen_people.py 生成）"
        )
        return
    data, err = read_json(path)
    if err:
        report.error(str(path), err)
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
        if not is_int(item.get("count")) or item.get("count", 0) <= 0:
            report.error(where, "count 应为正整数")
        for key in ("year_start", "year_end"):
            value = item.get(key)
            if value is not None and not is_int(value):
                report.error(where, f"{key} 应为整数公元年或 null，实际 {value!r}")
        check_string_list(item.get("site_ids"), "site_ids", where, report, required=True)

    feature_lists = canonical_feature_lists(report)
    if feature_lists is None:
        report.error(str(path), "无法读取 sites/tombs 重算人物线")
        return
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
    """事件别名表 data/event_aliases.json 校验（docs/08 §3）：term 唯一且出自 related_events 词表，event_id 指向 events.json。"""
    path = ALIASES_FILE
    if not path.is_file():
        report.error(str(path), "缺少事件别名表 data/event_aliases.json（docs/08 §3）")
        return
    data, err = read_json(path)
    if err:
        report.error(str(path), err)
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
        events_doc, events_err = read_json(EVENTS_FILE)
        if not events_err and isinstance(events_doc, dict):
            for ev in events_doc.get("events") or []:
                if isinstance(ev, dict):
                    if isinstance(ev.get("event_id"), str):
                        event_ids.add(ev["event_id"])
                    if isinstance(ev.get("name"), str):
                        event_names.add(ev["name"])
    vocab: set[str] = set()
    feature_lists = canonical_feature_lists(report)
    if feature_lists is None:
        report.error(str(path), "无法读取 sites/tombs 校验 related_events 词表")
    else:
        for features in feature_lists:
            for feature in features:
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


def check_history(report: Report) -> None:
    """历史州郡示意层 site/hist/ 校验（docs/10）：两档基准 + 派生映射 + 色板/点位/边界闭合。"""
    def check_coord(coord: object, where: str) -> None:
        if isinstance(coord, (list, tuple)) and len(coord) == 2 and all(is_number(v) for v in coord):
            lon, lat = float(coord[0]), float(coord[1])
            if not (HIST_LNG_MIN <= lon <= HIST_LNG_MAX and HIST_LAT_MIN <= lat <= HIST_LAT_MAX):
                report.error(where, f"坐标超出历史示意范围：{coord}")
        else:
            report.error(where, f"坐标应为 [lon, lat]，实际 {coord!r}")

    def check_ring(ring: object, where: str, min_pts: int = 3) -> None:
        if not isinstance(ring, list) or len(ring) < min_pts:
            report.error(where, f"折线/环至少 {min_pts} 个点")
            return
        for i, pt in enumerate(ring):
            check_coord(pt, f"{where}[{i}]")

    def ring_self_intersects(ring: object) -> bool:
        if not isinstance(ring, list) or len(ring) < 4:
            return False
        pts = []
        for pt in ring:
            if not (isinstance(pt, (list, tuple)) and len(pt) == 2 and all(is_number(v) for v in pt)):
                return False
            pts.append((float(pt[0]), float(pt[1])))
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts.pop()
        if len(pts) < 4:
            return False
        n = len(pts)
        eps = 1e-12

        def cross(a: tuple, b: tuple, c: tuple) -> float:
            return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

        def on_seg(a: tuple, b: tuple, p: tuple) -> bool:
            return (min(a[0], b[0]) - eps <= p[0] <= max(a[0], b[0]) + eps
                    and min(a[1], b[1]) - eps <= p[1] <= max(a[1], b[1]) + eps)

        def seg_hit(a: tuple, b: tuple, c: tuple, d: tuple) -> bool:
            d1, d2 = cross(a, b, c), cross(a, b, d)
            d3, d4 = cross(c, d, a), cross(c, d, b)
            if ((d1 > eps and d2 < -eps) or (d1 < -eps and d2 > eps)) and (
                (d3 > eps and d4 < -eps) or (d3 < -eps and d4 > eps)
            ):
                return True
            if abs(d1) <= eps and on_seg(a, b, c): return True
            if abs(d2) <= eps and on_seg(a, b, d): return True
            if abs(d3) <= eps and on_seg(c, d, a): return True
            if abs(d4) <= eps and on_seg(c, d, b): return True
            return False

        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            if a == b:
                continue
            for j in range(i + 1, n):
                if j == i + 1 or (i == 0 and j == n - 1):
                    continue
                c, d = pts[j], pts[(j + 1) % n]
                if c == d:
                    continue
                if seg_hit(a, b, c, d):
                    return True
        return False

    def check_multipolygon(geom: object, where: str) -> int:
        if not isinstance(geom, dict) or geom.get("type") != "MultiPolygon":
            report.error(where, "geometry 应为 MultiPolygon")
            return 0
        coords = geom.get("coordinates")
        if not isinstance(coords, list) or not coords:
            report.error(where, "MultiPolygon coordinates 不能为空")
            return 0
        n = 0
        for i, poly in enumerate(coords):
            if not isinstance(poly, list) or not poly:
                report.error(f"{where}.coordinates[{i}]", "多边形不能为空")
                continue
            if len(poly) != 1:
                report.error(f"{where}.coordinates[{i}]", "每个 polygon 应仅含 1 个外环（多块请拆成多个 polygon）")
            n += 1
            for j, ring in enumerate(poly):
                rw = f"{where}.coordinates[{i}][{j}]"
                check_ring(ring, rw)
                if ring_self_intersects(ring):
                    report.error(rw, "外环存在自交")
        return n

    def point_in_geom(coord: object, geom: object) -> bool:
        if not (isinstance(coord, (list, tuple)) and len(coord) == 2 and all(is_number(v) for v in coord)):
            return False
        if not isinstance(geom, dict) or geom.get("type") != "MultiPolygon":
            return False
        x, y = float(coord[0]), float(coord[1])
        coords = geom.get("coordinates")
        if not isinstance(coords, list):
            return False
        for poly in coords:
            if not isinstance(poly, list) or not poly or not isinstance(poly[0], list):
                continue
            ring = poly[0]
            inside = False
            n = len(ring)
            for k in range(n):
                p1, p2 = ring[k], ring[(k + 1) % n]
                if not (isinstance(p1, (list, tuple)) and len(p1) == 2 and isinstance(p2, (list, tuple)) and len(p2) == 2):
                    continue
                x1, y1 = float(p1[0]), float(p1[1])
                x2, y2 = float(p2[0]), float(p2[1])
                if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                    inside = not inside
            if inside:
                return True
        return False

    for name in ("index.json", "184.json", "262.json"):
        if not (HIST_DIR / name).is_file():
            report.error(str(HIST_DIR / name), f"缺少历史州郡数据 {name}（docs/10）")
            return
    index, err = read_json(HIST_DIR / "index.json")
    if err:
        report.error(str(HIST_DIR / "index.json"), err); return
    data184, err = read_json(HIST_DIR / "184.json")
    if err:
        report.error(str(HIST_DIR / "184.json"), err); return
    data262, err = read_json(HIST_DIR / "262.json")
    if err:
        report.error(str(HIST_DIR / "262.json"), err); return
    if not isinstance(index, dict) or not isinstance(data184, dict) or not isinstance(data262, dict):
        report.error(str(HIST_DIR), "历史州郡 JSON 顶层应为对象"); return

    # index / 年份映射
    ip = str(HIST_DIR / "index.json")
    if is_blank(index.get("version")):
        report.error(ip, "缺少 version")
    if index.get("default") != "262":
        report.error(ip, "default 应为 262")
    snaps = index.get("snapshots")
    if not isinstance(snaps, dict) or snaps.get("184") != "184.json" or snaps.get("262") != "262.json":
        report.error(ip, "snapshots 应映射 184→184.json、262→262.json")
    yrows = index.get("yearMap")
    if not isinstance(yrows, list) or not yrows:
        report.error(ip, "yearMap 应为非空数组")
    else:
        covered: set[int] = set()
        expect_from = 184
        for i, row in enumerate(yrows):
            w = f"{ip} yearMap[{i}]"
            if not isinstance(row, dict):
                report.error(w, "应为对象"); continue
            fr, to = row.get("from"), row.get("to")
            if not (is_int(fr) and is_int(to)) or fr > to:
                report.error(w, f"from/to 非法：{fr!r}—{to!r}"); continue
            if fr != expect_from:
                report.error(w, f"年份映射应从 {expect_from} 连续开始，实际 {fr}")
            expect_from = to + 1
            snapshot, stage = row.get("snapshot"), row.get("stage")
            if snapshot not in {"184", "262"}:
                report.error(w, f"snapshot 非法：{snapshot!r}")
            elif snapshot == "184":
                if stage is not None or fr < 184 or to > 219 or row.get("baseYear") != 184:
                    report.error(w, "184 档应覆盖 184—219、stage 为 null、baseYear=184")
            else:
                if stage not in HIST_STAGE_GROUPS:
                    report.error(w, f"262 档 stage 非法：{stage!r}")
                else:
                    lo, hi = HIST_STAGE_RANGES[stage]
                    if fr < lo or to > hi:
                        report.error(w, f"stage {stage} 应覆盖 {lo}—{hi}，实际 {fr}—{to}")
                if row.get("baseYear") != 262:
                    report.error(w, "262 档 baseYear 应为 262")
            if is_blank(row.get("label")):
                report.error(w, "缺少 label")
        if expect_from != 281:
            report.error(ip, f"年份映射应覆盖至 280，实际止于 {expect_from - 1}")

    # 184
    p184 = str(HIST_DIR / "184.json")
    if data184.get("id") != "184" or data184.get("baseYear") != 184:
        report.error(p184, "id 应为 184、baseYear 应为 184")
    st184 = data184.get("states")
    if not isinstance(st184, list) or len(st184) != 13:
        report.error(p184, f"states 应为 13 个州，实际 {len(st184) if isinstance(st184, list) else type(st184).__name__}")
        st184 = st184 if isinstance(st184, list) else []
    names184 = [s.get("name") for s in st184 if isinstance(s, dict)]
    if set(names184) != HIST_STATE184 or len(names184) != 13:
        report.error(p184, f"十三州名单不全或重复：{sorted(names184)}")
    colors184 = [s.get("color") for s in st184 if isinstance(s, dict)]
    for i, c in enumerate(colors184):
        if not isinstance(c, str) or not HIST_HEX.match(c):
            report.error(f"{p184} states[{i}]", f"color 应为 #RRGGBB，实际 {c!r}")
    if len(set(colors184)) != len(colors184):
        report.error(p184, "十三州 color 存在重复")
    state_ids184: set[str] = set()
    state_geoms184: dict[str, object] = {}
    for i, s in enumerate(st184):
        if not isinstance(s, dict):
            report.error(f"{p184} states[{i}]", "应为对象"); continue
        w = f"{p184} states[{i}] ({s.get('name')})"
        sid = s.get("id")
        if is_blank(sid) or sid in state_ids184:
            report.error(w, f"id 缺失或重复：{sid!r}")
        else:
            state_ids184.add(sid)
            if isinstance(s.get("geometry"), dict):
                state_geoms184[str(sid)] = s.get("geometry")
        geom = s.get("geometry")
        check_multipolygon(geom, f"{w}.geometry")
        check_coord(s.get("label"), f"{w}.label")
        if not point_in_geom(s.get("label"), geom):
            report.error(w, "state.label 应落在本州界内")
        seat = s.get("seat")
        if not isinstance(seat, dict):
            report.error(w, "缺少 seat")
        else:
            if is_blank(seat.get("name")): report.error(w, "seat.name 缺失")
            if is_blank(seat.get("modern")): report.error(w, "seat.modern 缺失")
            check_coord(seat.get("coord"), f"{w}.seat.coord")
            if not point_in_geom(seat.get("coord"), geom):
                report.error(w, "seat.coord 应落在本州界内")
            if is_blank(seat.get("source")): report.error(w, "seat.source 缺失")
    cmds = data184.get("commanderies")
    if not isinstance(cmds, list) or len(cmds) != 105:
        report.error(p184, f"commanderies 应为 105 处可考郡国治所，实际 {len(cmds) if isinstance(cmds, list) else type(cmds).__name__}")
        cmds = cmds if isinstance(cmds, list) else []
    xiyu184 = data184.get("xiyu")
    if not isinstance(xiyu184, dict):
        report.error(p184, "缺少 xiyu")
    else:
        if is_blank(xiyu184.get("name")): report.error(p184, "xiyu.name 缺失")
        if not isinstance(xiyu184.get("color"), str) or not HIST_HEX.match(xiyu184["color"]):
            report.error(p184, f"xiyu.color 非法：{xiyu184.get('color')!r}")
        check_coord(xiyu184.get("label"), f"{p184} xiyu.label")
        check_multipolygon(xiyu184.get("geometry"), f"{p184} xiyu.geometry")
        if not point_in_geom(xiyu184.get("label"), xiyu184.get("geometry")):
            report.error(p184, "xiyu.label 应落在西域长史府范围内")
    cmd_keys: set[tuple[str, str]] = set()
    for i, c in enumerate(cmds):
        if not isinstance(c, dict):
            report.error(f"{p184} commanderies[{i}]", "应为对象"); continue
        w = f"{p184} commanderies[{i}] ({c.get('name')})"
        if is_blank(c.get("name")) or is_blank(c.get("seat")):
            report.error(w, "name / seat 不能为空")
        if c.get("state") not in state_ids184:
            report.error(w, f"state 引用不存在：{c.get('state')!r}")
        key = (str(c.get("state")), str(c.get("name")))
        if key in cmd_keys:
            report.error(w, "同州郡国名重复")
        cmd_keys.add(key)
        check_coord(c.get("coord"), f"{w}.coord")
        cstate = c.get("state")
        if isinstance(cstate, str) and cstate in state_geoms184 and not point_in_geom(c.get("coord"), state_geoms184[cstate]):
            report.error(w, "coord 应落在所属州界内")
        if c.get("status") not in HIST_CMD_STATUSES:
            report.error(w, f"status 应为 {sorted(HIST_CMD_STATUSES)}，实际 {c.get('status')!r}")
        if is_blank(c.get("source")):
            report.error(w, "source 缺失")

    # 262
    p262 = str(HIST_DIR / "262.json")
    if data262.get("id") != "262" or data262.get("baseYear") != 262:
        report.error(p262, "id 应为 262、baseYear 应为 262")
    regs = data262.get("regimes")
    reg_ids: set[str] = set()
    if not isinstance(regs, list):
        report.error(p262, "regimes 应为数组"); regs = []
    for i, r in enumerate(regs):
        w = f"{p262} regimes[{i}]"
        if not isinstance(r, dict) or is_blank(r.get("id")) or is_blank(r.get("name")):
            report.error(w, "regime 应有 id / name"); continue
        if r["id"] in reg_ids: report.error(w, f"regime id 重复：{r['id']}")
        reg_ids.add(r["id"])
        if not isinstance(r.get("color"), str) or not HIST_HEX.match(r["color"]):
            report.error(w, f"color 非法：{r.get('color')!r}")
    if not {"wei", "shu", "wu", "jin"} <= reg_ids:
        report.error(p262, "regimes 应包含 wei / shu / wu / jin")
    st262 = data262.get("states")
    if not isinstance(st262, list) or len(st262) != 16:
        report.error(p262, f"states 应为 16 个州域，实际 {len(st262) if isinstance(st262, list) else type(st262).__name__}")
        st262 = st262 if isinstance(st262, list) else []
    canon_counts: Counter = Counter()
    state_ids262: set[str] = set()
    state_geoms262: dict[str, object] = {}
    state_by_regime: Counter = Counter()
    seat_names: set[str] = set()
    for i, s in enumerate(st262):
        if not isinstance(s, dict):
            report.error(f"{p262} states[{i}]", "应为对象"); continue
        w = f"{p262} states[{i}] ({s.get('name')})"
        sid = s.get("id")
        if is_blank(sid) or sid in state_ids262:
            report.error(w, f"id 缺失或重复：{sid!r}")
        else:
            state_ids262.add(sid)
            if isinstance(s.get("geometry"), dict):
                state_geoms262[str(sid)] = s.get("geometry")
        if is_blank(s.get("name")) or is_blank(s.get("canonical")):
            report.error(w, "name / canonical 不能为空")
        canon_counts[str(s.get("canonical"))] += 1
        regime = s.get("regime")
        if regime not in {"wei", "shu", "wu"}:
            report.error(w, f"regime 应为 wei/shu/wu，实际 {regime!r}")
        else:
            state_by_regime[regime] += 1
        geom = s.get("geometry")
        check_multipolygon(geom, f"{w}.geometry")
        check_coord(s.get("label"), f"{w}.label")
        if not point_in_geom(s.get("label"), geom):
            report.error(w, "state.label 应落在本州域界内")
        seat = s.get("seat")
        if not isinstance(seat, dict):
            report.error(w, "缺少 seat")
        else:
            if is_blank(seat.get("name")): report.error(w, "seat.name 缺失")
            else: seat_names.add(str(seat.get("name")))
            check_coord(seat.get("coord"), f"{w}.seat.coord")
            if not point_in_geom(seat.get("coord"), geom):
                report.error(w, "seat.coord 应落在本州域界内")
            if not isinstance(seat.get("capital"), bool):
                report.error(w, "seat.capital 应为布尔")
    if dict(state_by_regime) != {"wei": 12, "shu": 1, "wu": 3}:
        report.error(p262, f"262 政权州域数应为 魏12/蜀1/吴3，实际 {dict(state_by_regime)}")
    if canon_counts.get("荆州") != 2 or canon_counts.get("扬州") != 2:
        report.error(p262, "262 应有 14 个州名、16 个州域（荆州/扬州各魏吴并置）")
    xiyu = data262.get("xiyu")
    aff = None
    if not isinstance(xiyu, dict):
        report.error(p262, "缺少 xiyu")
    else:
        if is_blank(xiyu.get("name")): report.error(p262, "xiyu.name 缺失")
        check_coord(xiyu.get("label"), f"{p262} xiyu.label")
        check_multipolygon(xiyu.get("geometry"), f"{p262} xiyu.geometry")
        if not point_in_geom(xiyu.get("label"), xiyu.get("geometry")):
            report.error(p262, "xiyu.label 应落在西域长史府范围内")
        aff = xiyu.get("affiliation")
        if not isinstance(aff, dict) or set(aff) != set(HIST_STAGE_GROUPS):
            report.error(p262, f"xiyu.affiliation 应覆盖 {sorted(HIST_STAGE_GROUPS)}")
            aff = None
    stages = data262.get("stages")
    if not isinstance(stages, dict) or set(stages) != set(HIST_STAGE_GROUPS):
        report.error(p262, f"stages 键应为 {sorted(HIST_STAGE_GROUPS)}")
        stages = stages if isinstance(stages, dict) else {}
    for key, expect in HIST_STAGE_GROUPS.items():
        st = stages.get(key)
        w = f"{p262} stages.{key}"
        if not isinstance(st, dict):
            report.error(w, "应为对象"); continue
        groups = st.get("groups")
        gmap = st.get("groupByState")
        if not isinstance(groups, list) or not groups:
            report.error(w, "groups 不能为空"); groups = []
        gids = {g.get("id") for g in groups if isinstance(g, dict)}
        for g in groups:
            if not isinstance(g, dict) or g.get("id") not in reg_ids or is_blank(g.get("name")):
                report.error(w, f"group 非法：{g!r}")
        if aff is not None and aff.get(key) not in gids:
            report.error(f"{p262} xiyu.affiliation.{key}", f"应归属本阶段政权分组 {sorted(gids)}")
        if not isinstance(gmap, dict) or set(gmap) != state_ids262:
            report.error(w, "groupByState 必须覆盖全部 16 个州域")
        else:
            cnt = Counter(gmap.values())
            bad = {g: cnt.get(g, 0) for g in gids if cnt.get(g, 0) != expect.get(g, -1)}
            if set(cnt) != set(expect) or bad:
                report.error(w, f"分组州域数应为 {expect}，实际 {dict(cnt)}")
        borders = st.get("borders")
        if not isinstance(borders, list) or not borders:
            report.error(w, "borders 不能为空")
        else:
            for i, chain in enumerate(borders):
                check_ring(chain, f"{w}.borders[{i}]", 2)
        labels = st.get("labels")
        if not isinstance(labels, list) or not labels:
            report.error(w, "labels 不能为空")
        else:
            for i, lb in enumerate(labels):
                if not isinstance(lb, dict) or is_blank(lb.get("text")) or lb.get("group") not in gids:
                    report.error(f"{w}.labels[{i}]", f"label 非法：{lb!r}")
                else:
                    check_coord(lb.get("coord"), f"{w}.labels[{i}].coord")
                    if isinstance(gmap, dict):
                        allowed = [sid for sid, gid in gmap.items() if gid == lb.get("group") and sid in state_geoms262]
                        if allowed and not any(point_in_geom(lb.get("coord"), state_geoms262[sid]) for sid in allowed):
                            report.error(f"{w}.labels[{i}]", "label 应落在所属政权州域范围内")
        caps = st.get("capitals")
        if not isinstance(caps, list) or not caps:
            report.error(w, "capitals 不能为空")
        else:
            for cap in caps:
                if cap not in seat_names:
                    report.error(w, f"capitals 引用不存在的州治/都城：{cap!r}")
    colors = data262.get("colors")
    if not isinstance(colors, dict):
        report.error(p262, "缺少 colors")
    else:
        for k in ("regimeLine", "stateLine"):
            if not isinstance(colors.get(k), str) or not HIST_HEX.match(colors[k]):
                report.error(p262, f"colors.{k} 应为 #RRGGBB")

    report.hist_stats = {
        "states184": len(st184),
        "commanderies": len(cmds),
        "states262": len(st262),
        "stages": len(stages),
    }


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

    totals = canonical_totals(report)
    total, tiers = totals["count"], totals["tiers"]
    print(
        f"  正式数据合计      {total:>3} 条｜一级 {tiers.get(1, 0)}"
        f"｜二级 {tiers.get(2, 0)}"
    )

    coords, reviews, provinces = totals["coords"], totals["reviews"], totals["provinces"]
    print(
        f"  坐标状态：已核 {coords.get('已核', 0)}｜待复核 {coords.get('待复核', 0)}"
        f"｜无法核实 {coords.get('无法核实', 0)}"
    )
    review_line = "｜".join(f"{k} {v}" for k, v in reviews.most_common())
    print(f"  内容审校：{review_line}")
    ab_total, ab_quoted = totals["ab_total"], totals["ab_quoted"]
    ab_line = (
        f"  A/B 引语标记：{ab_quoted}/{ab_total} 含（缺 {ab_total - ab_quoted}；"
        "只读统计，非校验门槛）"
    )
    if report.ab_missing:
        ab_line += "｜缺：" + "、".join(report.ab_missing)
    print(ab_line)
    print(
        f"  时间轴字段：已迁移 {totals['timeline']}/{total} 条"
        "（year_start/year_end/year_basis 三件套；docs/07 §2，只读统计）"
    )
    if report.events_stats:
        es = report.events_stats
        print(
            f"  事件年表：{es['count']} 条｜挂接点位 {es['links']} 次"
            f"｜年份 {es['min_year']}—{es['max_year']}（data/events.json，docs/07 §3）"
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
        print(f"  {'｜'.join(parts)}（data/people.json、data/event_aliases.json，docs/08）")
    print(
        f"  媒体层：{totals['media_points']} 条配图｜{totals['media_total']} 张"
        "（site/media/，docs/09 §2，只读统计）"
    )
    if report.hist_stats:
        hs = report.hist_stats
        print(
            f"  历史州郡：184 十三州 {hs['states184']} 州 / {hs['commanderies']} 郡国治所｜"
            f"262 十六州域 {hs['states262']} / {hs['stages']} 派生态（site/hist/，docs/10，只读统计）"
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
    if report.site_summary:
        print(f"站点数字一致性：{report.site_summary}")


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
            " + 媒体层 + README/站点数字锚点）"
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
        ledgers = load_candidate_ledgers(candidate_files, report)
        audit = audit_ledgers(
            ledgers, formal_sites(report), candidate_dir_label=str(CANDIDATE_DIR)
        )
        apply_ledger_audit(report, audit)
        check_csv_sync(report)
        check_events(report)
        check_people(report)
        check_event_aliases(report)
        check_readme(report)
        check_site_counts(report)
        check_history(report)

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
