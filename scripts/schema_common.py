#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《三国遗迹舆图》脚本共享常量与小工具：校验器 / 预检 / 候选账本 / CSV 导出 / 人物线共用。"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_STEMS = ("sites", "tombs")
DATA_FILES = tuple(f"{stem}.geojson" for stem in DATA_STEMS)

CANDIDATE_STATUSES = {"待核实", "已入库", "放弃"}
# 活跃候选状态：跨账本重名只对这两类报 ERROR，「放弃」留档行不参与判断
ACTIVE_CANDIDATE_STATUSES = ("待核实", "已入库")

COORD_STATUSES = {"已核", "待复核", "无法核实"}
TIER1_EVIDENCE_LEVELS = {"A考古实证", "B正史明确"}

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

QUOTE_MARK_PATTERN = re.compile(r"[「『“]")

# 媒体层许可白名单（docs/09 §2）：license 须以任一前缀开头
MEDIA_LICENSE_PREFIXES = ("CC BY", "CC0", "Public Domain", "自制", "已授权")

# 时间轴三件套（docs/07 §2.1；公元前为负）
TIMELINE_KEYS = ("year_start", "year_end", "year_basis")


def is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def is_blank(value: object) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def read_json(path: Path) -> tuple[object | None, str | None]:
    """读取 UTF-8 JSON；失败返回 (None, 错误文案)，文案与校验器既有输出一致。"""
    try:
        with path.open(encoding="utf-8") as fh:
            return json.load(fh), None
    except json.JSONDecodeError as exc:
        return None, f"JSON 解析失败：{exc}"
    except OSError as exc:
        return None, f"无法读取：{exc}"


def has_quote_mark(sources: object) -> bool:
    """sources[].note 是否含原文引语标记（docs/03 规则 8）。"""
    return isinstance(sources, list) and any(
        isinstance(item, dict)
        and isinstance(item.get("note"), str)
        and QUOTE_MARK_PATTERN.search(item["note"])
        for item in sources
    )


def qualifying_honors(honors: object) -> list[str]:
    """honors 中命中收录门槛达标身份的条目（docs/02 §一、§七）。"""
    if not isinstance(honors, list):
        return []
    return [
        h
        for h in honors
        if isinstance(h, str) and any(k in h for k in QUALIFYING_HONOR_KEYWORDS)
    ]


def has_qualifying_honor(honors: object) -> bool:
    return bool(qualifying_honors(honors))


def has_tier1_honor(honors: object) -> bool:
    """规则 2 通道二：honors 是否含全国/省级文保（C 级方志可定一级）。"""
    return isinstance(honors, list) and any(
        any(k in str(h) for k in TIER1_HONOR_KEYWORDS) for h in honors
    )
