#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""候选账本（data/candidates/*.json）校验共用逻辑。

validate_geojson.py（门槛 + 看板）与 candidates.py verify 共用同一套规则，避免口径漂移：
同文件重名 / 状态枚举 / tier_hint 范围与待核实禁 3 / 已入库 site_id 回链与 tier_hint==tier /
已入库缺 note 统计 / 跨账本同名活跃候选 / 正式条目无回链。
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field

from schema_common import ACTIVE_CANDIDATE_STATUSES, CANDIDATE_STATUSES, is_blank


@dataclass
class LedgerIssue:
    level: str  # "error" | "warn"
    where: str
    message: str


@dataclass
class LedgerAudit:
    issues: list[LedgerIssue] = field(default_factory=list)
    total_rows: int = 0
    candidate_counter: Counter = field(default_factory=Counter)
    candidate_by_province: dict[str, Counter] = field(default_factory=dict)
    candidates_pending: list[tuple[str, str, str]] = field(default_factory=list)
    candidate_entries: dict[str, list[tuple[str, str]]] = field(default_factory=dict)
    linked_ids: dict[str, str] = field(default_factory=dict)
    duplicate_links: set[str] = field(default_factory=set)
    missing_note: int = 0
    unlinked_ids: list[str] = field(default_factory=list)
    cross_active: list[str] = field(default_factory=list)
    abandoned_homonyms: list[str] = field(default_factory=list)

    def error(self, where: str, message: str) -> None:
        self.issues.append(LedgerIssue("error", where, message))

    def warn(self, where: str, message: str) -> None:
        self.issues.append(LedgerIssue("warn", where, message))


def audit_ledgers(
    ledgers: list[tuple[str, str, list]],
    formal: dict[str, dict],
    candidate_dir_label: str = "data/candidates",
) -> LedgerAudit:
    """校验全部候选账本。ledgers: [(province, 显示路径, 行列表)]；formal: {site_id: {"tier": int|None}}。"""
    audit = LedgerAudit()
    for province, rel, rows in ledgers:
        prov_counter: Counter = Counter()
        audit.candidate_by_province[province] = prov_counter
        seen_names: set[str] = set()
        for index, row in enumerate(rows):
            where = f"{rel} candidates[{index}]"
            if not isinstance(row, dict):
                audit.error(where, "应为对象")
                continue
            audit.total_rows += 1
            name = row.get("name")
            if is_blank(name):
                audit.error(where, "缺少 name")
            else:
                where = f"{where} ({name})"
                if name in seen_names:
                    audit.error(where, "同文件内重名")
                seen_names.add(name)

            status = row.get("status")
            if status not in CANDIDATE_STATUSES:
                audit.error(
                    where,
                    f"status “{status}” 不在枚举内：{', '.join(sorted(CANDIDATE_STATUSES))}",
                )
                continue
            audit.candidate_counter[status] += 1
            prov_counter[status] += 1
            if not is_blank(name):
                audit.candidate_entries.setdefault(str(name), []).append((province, status))

            tier_hint = row.get("tier_hint")
            if tier_hint is not None and (
                isinstance(tier_hint, bool)
                or not isinstance(tier_hint, int)
                or tier_hint not in (1, 2, 3)
            ):
                audit.error(where, f"tier_hint 应为 1/2/3，实际为 {tier_hint!r}")
            elif status == "待核实" and tier_hint == 3:
                audit.error(where, "待核实候选的 tier_hint 不得为 3（2026-12-20 起三级不再收录）")

            if status == "已入库":
                site_id = row.get("site_id")
                if is_blank(site_id):
                    audit.error(where, "已入库候选缺少 site_id")
                elif not isinstance(site_id, str) or site_id not in formal:
                    audit.error(where, f"site_id “{site_id}” 悬空（数据中不存在）")
                else:
                    if site_id in audit.linked_ids:
                        audit.duplicate_links.add(site_id)
                        audit.warn(
                            where,
                            f"site_id “{site_id}” 已被候选 “{audit.linked_ids[site_id]}” 回链",
                        )
                    else:
                        audit.linked_ids[site_id] = str(name)
                    actual_tier = formal[site_id].get("tier")
                    if tier_hint is None:
                        audit.error(
                            where, f"已入库候选缺少 tier_hint（对应条目 tier={actual_tier}）"
                        )
                    elif actual_tier is not None and tier_hint != actual_tier:
                        audit.error(
                            where,
                            f"已入库候选 tier_hint={tier_hint} 与正式条目 “{site_id}” 的"
                            f" tier={actual_tier} 不一致",
                        )
                if not str(row.get("note") or "").strip():
                    audit.missing_note += 1
            elif status == "待核实":
                audit.candidates_pending.append(
                    (province, str(name or "?"), str(row.get("loc") or ""))
                )

    for name, entries in sorted(audit.candidate_entries.items()):
        active_provinces = sorted(
            {prov for prov, status in entries if status in ACTIVE_CANDIDATE_STATUSES}
        )
        detail = "、".join(f"{prov}·{status}" for prov, status in entries)
        if len(active_provinces) >= 2:
            audit.cross_active.append(f"跨账本同名活跃候选「{name}」：{detail}")
            audit.error(
                f"{candidate_dir_label} ({name})",
                f"跨账本同名候选出现在多个省账本的活跃行（{detail}）；"
                "同名活跃候选只应保留在一省账本",
            )
            continue
        if len({prov for prov, _status in entries}) >= 2:
            audit.abandoned_homonyms.append(f"「{name}」（{detail}）")

    audit.unlinked_ids = sorted(
        sid for sid in formal if sid not in audit.linked_ids and not sid.startswith("example-")
    )
    for site_id in audit.unlinked_ids:
        audit.warn(
            site_id,
            "正式数据条目没有候选池回链（应在 data/candidates/<省>.json 补一条已入库候选）",
        )
    return audit
