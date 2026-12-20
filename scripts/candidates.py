#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《三国遗迹舆图》候选账本工具（data/candidates/*.json；只读为主，写操作需显式 --write）。

子命令：
  list    按省 / 状态统计与列表（只读）
  verify  只读校验：同文件重名、跨账本重名（仅活跃行：待核实 / 已入库 跨省才报错，
          放弃留档行不参与，与 scripts/validate_geojson.py 同口径）、已入库 tier_hint==tier、
          site_id 回链（存在 / 重复）、已入库缺 note 统计、正式条目无回链；发现问题退出码 1
  set     候选流转（从简）：改 status / site_id / tier_hint / 追加 note；
          默认 dry-run，确认后加 --write 才落盘（保留原文件换行风格与缩进）

用法（在仓库根目录或任意目录执行均可）：
    py scripts/candidates.py list                         # 分省汇总
    py scripts/candidates.py list --province 河南         # 该省候选逐条
    py scripts/candidates.py list --status 待核实         # 按状态筛选（可与 --province 组合）
    py scripts/candidates.py verify                       # 只读核验
    py scripts/candidates.py set --province 河南 --name 某候选 --status 已入库 --site-id xx  # dry-run
    py scripts/candidates.py set --province 河南 --name 某候选 --status 已入库 --site-id xx --write

退出码：0 正常；1 verify/set 发现问题；2 用法或文件错误。
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))

from validate_geojson import (  # noqa: E402
    ACTIVE_CANDIDATE_STATUSES,
    CANDIDATE_STATUSES,
)

CANDIDATE_DIR = _ROOT / "data" / "candidates"
FORMAL_FILES = ("sites.geojson", "tombs.geojson")
STATUS_ORDER = ("待核实", "已入库", "放弃")


def load_formal() -> dict[str, dict]:
    formal: dict[str, dict] = {}
    for filename in FORMAL_FILES:
        path = _ROOT / "data" / filename
        data = json.loads(path.read_text(encoding="utf-8"))
        for feature in data.get("features", []):
            props = feature.get("properties") or {}
            sid = props.get("id")
            if isinstance(sid, str) and sid.strip():
                formal[sid] = {
                    "tier": props.get("tier"),
                    "file": filename,
                    "name": props.get("name"),
                }
    return formal


def load_ledgers() -> dict[str, tuple[Path, dict]]:
    ledgers: dict[str, tuple[Path, dict]] = {}
    for path in sorted(CANDIDATE_DIR.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        ledgers[path.stem] = (path, data)
    return ledgers


def cmd_list(args: argparse.Namespace) -> int:
    ledgers = load_ledgers()
    if not ledgers:
        print(f"未找到候选账本：{CANDIDATE_DIR}", file=sys.stderr)
        return 2
    if args.province and args.province not in ledgers:
        print(f"找不到省份账本：{args.province}", file=sys.stderr)
        return 2

    if args.province or args.status:
        rows_out = []
        for province, (_path, data) in ledgers.items():
            if args.province and province != args.province:
                continue
            for row in data.get("candidates") or []:
                if not isinstance(row, dict):
                    continue
                if args.status and row.get("status") != args.status:
                    continue
                rows_out.append((province, row))
        title = "｜".join(x for x in (args.province, args.status) if x)
        print(f"候选逐条（筛选：{title}；共 {len(rows_out)} 条）")
        print("省 | 名称 | 状态 | tier_hint | site_id | 地点 / 来历")
        for province, row in rows_out:
            note = str(row.get("loc") or row.get("origin") or "").replace("\n", " ")
            if len(note) > 60:
                note = note[:60] + "…"
            print(
                f"{province} | {row.get('name')} | {row.get('status')} | "
                f"{row.get('tier_hint', '')} | {row.get('site_id', '')} | {note}"
            )
        return 0

    print("分省候选账本汇总（待核实 / 已入库 / 放弃）")
    print("省 | 待核实 | 已入库 | 放弃 | 合计")
    totals = {status: 0 for status in STATUS_ORDER}
    summary_rows = []
    for province, (_path, data) in ledgers.items():
        counter = {status: 0 for status in STATUS_ORDER}
        for row in data.get("candidates") or []:
            status = row.get("status") if isinstance(row, dict) else None
            if status in counter:
                counter[status] += 1
        for status in STATUS_ORDER:
            totals[status] += counter[status]
        summary_rows.append((province, counter))
    summary_rows.sort(key=lambda item: (-item[1]["待核实"], -item[1]["已入库"], item[0]))
    for province, counter in summary_rows:
        print(
            f"{province} | {counter['待核实']} | {counter['已入库']} | "
            f"{counter['放弃']} | {sum(counter.values())}"
        )
    print(
        f"合计 | {totals['待核实']} | {totals['已入库']} | {totals['放弃']} | "
        f"{sum(totals.values())}"
    )
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    formal = load_formal()
    ledgers = load_ledgers()
    issues: list[str] = []
    name_entries: dict[str, list[tuple[str, str]]] = {}
    linked: dict[str, str] = {}
    counts = {status: 0 for status in STATUS_ORDER}
    total_rows = 0
    missing_note = 0
    duplicate_site_ids: set[str] = set()

    for province, (_path, data) in ledgers.items():
        rows = data.get("candidates")
        if not isinstance(rows, list):
            issues.append(f"{province}: 账本缺少 candidates 数组")
            continue
        seen: set[str] = set()
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                issues.append(f"{province}[{index}]: 应为对象")
                continue
            total_rows += 1
            name = row.get("name")
            where = f"{province}[{index}] {name}"
            if not isinstance(name, str) or not name.strip():
                issues.append(f"{province}[{index}]: 缺少 name")
            elif name in seen:
                issues.append(f"{where}: 同文件重名")
            else:
                seen.add(name)
            status = row.get("status")
            if status not in CANDIDATE_STATUSES:
                issues.append(f"{where}: status “{status}” 不在枚举内")
                continue
            counts[status] += 1
            if isinstance(name, str) and name.strip():
                name_entries.setdefault(name, []).append((province, status))

            tier_hint = row.get("tier_hint")
            if tier_hint is not None and (
                isinstance(tier_hint, bool)
                or not isinstance(tier_hint, int)
                or tier_hint not in (1, 2, 3)
            ):
                issues.append(f"{where}: tier_hint {tier_hint!r} 应为 1/2/3")

            if status == "已入库":
                site_id = row.get("site_id")
                if not isinstance(site_id, str) or not site_id.strip():
                    issues.append(f"{where}: 已入库缺 site_id")
                elif site_id not in formal:
                    issues.append(f"{where}: site_id “{site_id}” 悬空（正式数据中不存在）")
                else:
                    if site_id in linked:
                        duplicate_site_ids.add(site_id)
                        issues.append(f"{where}: site_id “{site_id}” 重复回链（另见 {linked[site_id]}）")
                    else:
                        linked[site_id] = f"{province}/{name}"
                    formal_tier = formal[site_id]["tier"]
                    if tier_hint is None:
                        issues.append(f"{where}: 已入库缺 tier_hint（对应条目 tier={formal_tier}）")
                    elif tier_hint != formal_tier:
                        issues.append(
                            f"{where}: tier_hint={tier_hint} 与正式条目 “{site_id}” tier={formal_tier} 不一致"
                        )
                if not str(row.get("note") or "").strip():
                    missing_note += 1

    cross_active: list[str] = []
    abandoned_homonyms: list[str] = []
    for name, entries in sorted(name_entries.items()):
        provinces_all = {province for province, _status in entries}
        if len(provinces_all) < 2:
            continue
        active_provinces = sorted(
            {province for province, status in entries if status in ACTIVE_CANDIDATE_STATUSES}
        )
        detail = "、".join(f"{province}·{status}" for province, status in entries)
        if len(active_provinces) >= 2:
            cross_active.append(f"跨账本同名活跃候选「{name}」：{detail}")
        else:
            abandoned_homonyms.append(f"「{name}」（{detail}）")
    issues.extend(cross_active)

    unlinked = sorted(
        sid for sid in formal if sid not in linked and not sid.startswith("example-")
    )
    for sid in unlinked:
        issues.append(f"{sid}: 正式数据条目无候选池回链")

    print("候选账本只读校验（verify）")
    print(f"  账本文件：{len(ledgers)} 个｜候选 {total_rows} 条" + "（" + f"待核实 {counts['待核实']} / 已入库 {counts['已入库']} / 放弃 {counts['放弃']}" + "）")
    print(f"  site_id 回链：{len(linked)}/{len(formal)}（重复 {len(duplicate_site_ids)} 见问题清单）｜正式数据无回链 {len(unlinked)}")
    print(f"  已入库缺 note：{missing_note} 条（历史存量统计，仅提示不阻断）")
    print(f"  跨账本同名活跃候选：{len(cross_active)} 条｜放弃留档同名对（不阻断）：{len(abandoned_homonyms)} 条")
    for item in abandoned_homonyms:
        print(f"    · {item}")
    if issues:
        print(f"\n发现问题 {len(issues)} 条：")
        for item in issues:
            print(f"  - {item}")
        return 1
    print("\n通过 ✓")
    return 0


def cmd_set(args: argparse.Namespace) -> int:
    ledger_path = CANDIDATE_DIR / f"{args.province}.json"
    if not ledger_path.is_file():
        print(f"找不到省份账本：{ledger_path}", file=sys.stderr)
        return 2
    if not any(
        value is not None
        for value in (args.status, args.site_id, args.tier_hint, args.append_note)
    ):
        print("没有给出任何修改项（--status / --site-id / --tier-hint / --append-note）", file=sys.stderr)
        return 2
    raw = ledger_path.read_bytes()
    eol = "\r\n" if b"\r\n" in raw else "\n"
    data = json.loads(raw.decode("utf-8"))
    rows = data.get("candidates") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        print("账本缺少 candidates 数组", file=sys.stderr)
        return 2
    matches = [row for row in rows if isinstance(row, dict) and row.get("name") == args.name]
    if not matches:
        print(f"未找到候选：{args.province} / {args.name}", file=sys.stderr)
        return 1
    if len(matches) > 1:
        print(f"同名候选不唯一（{len(matches)} 条），拒绝修改", file=sys.stderr)
        return 1
    row = matches[0]
    final = dict(row)
    if args.status is not None:
        final["status"] = args.status
    if args.site_id is not None:
        final["site_id"] = args.site_id
    if args.tier_hint is not None:
        final["tier_hint"] = args.tier_hint
    if args.append_note:
        old_note = str(row.get("note") or "").rstrip()
        if old_note and old_note[-1] in "。；;":
            final["note"] = f"{old_note}{args.append_note}"
        else:
            final["note"] = f"{old_note}；{args.append_note}" if old_note else args.append_note

    status = final.get("status")
    if status not in CANDIDATE_STATUSES:
        print(f"目标 status 非法：{status!r}", file=sys.stderr)
        return 1
    if status == "已入库":
        site_id = final.get("site_id")
        if not site_id:
            print("已入库需要 --site-id 回链正式条目", file=sys.stderr)
            return 1
        formal = load_formal()
        if site_id not in formal:
            print(f"site_id “{site_id}” 悬空（正式数据中不存在）", file=sys.stderr)
            return 1
        formal_tier = formal[site_id]["tier"]
        if final.get("tier_hint") is None:
            final["tier_hint"] = formal_tier
        elif final.get("tier_hint") != formal_tier:
            print(
                f"tier_hint={final.get('tier_hint')} 与正式条目 “{site_id}” tier={formal_tier} 不一致",
                file=sys.stderr,
            )
            return 1
    elif status == "待核实" and final.get("tier_hint") == 3:
        print("待核实候选的 tier_hint 不得为 3（三级不再收录）", file=sys.stderr)
        return 1

    changes = [
        (key, row.get(key), final.get(key))
        for key in ("status", "site_id", "tier_hint", "note")
        if final.get(key) != row.get(key)
    ]
    if not changes:
        print("无变化")
        return 0
    print(f"候选：{args.province} / {args.name}")
    for key, old, new in changes:
        print(f"  {key}: {old!r} → {new!r}")
    if not args.write:
        print("[dry-run] 未写入；确认无误后加 --write 落盘")
        return 0
    for key, _old, new in changes:
        row[key] = new
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    ledger_path.write_bytes(text.replace("\n", eol).encode("utf-8"))
    print(f"已写入 {ledger_path.relative_to(_ROOT)}")
    return 0


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    parser = argparse.ArgumentParser(
        description=(
            "《三国遗迹舆图》候选账本工具：list 统计/列表、verify 只读校验、set 状态流转"
            "（默认 dry-run，需 --write 才落盘）。跨账本重名口径与 validate_geojson.py 一致："
            "忽略放弃留档行后，同名活跃行（待核实/已入库）跨省才报错。"
        ),
        epilog=(
            "示例：py scripts/candidates.py list --province 河南 --status 已入库 ｜ "
            "py scripts/candidates.py verify ｜ "
            "py scripts/candidates.py set --province 河南 --name 某候选 --status 已入库 --site-id <id> --write"
        ),
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_list = sub.add_parser("list", help="按省 / 状态统计与列表（只读）")
    p_list.add_argument("--province", help="省份账本名（不含 .json，如 河南）")
    p_list.add_argument("--status", choices=list(STATUS_ORDER), help="按状态筛选（需配合 --province 或单独使用即列全部该状态）")
    p_list.set_defaults(func=cmd_list)

    p_verify = sub.add_parser("verify", help="只读校验账本一致性（同文件重名/跨账本活跃重名/tier_hint/site_id/note 统计）")
    p_verify.set_defaults(func=cmd_verify)

    p_set = sub.add_parser("set", help="候选流转（默认 dry-run，加 --write 落盘）")
    p_set.add_argument("--province", required=True, help="省份账本名（不含 .json，如 河南）")
    p_set.add_argument("--name", required=True, help="候选名称（须在该账本内唯一）")
    p_set.add_argument("--status", choices=list(STATUS_ORDER), help="目标状态")
    p_set.add_argument("--site-id", help="已入库回链的正式条目 id")
    p_set.add_argument("--tier-hint", type=int, choices=(1, 2, 3), help="目标 tier_hint（已入库可省略，自动取正式 tier）")
    p_set.add_argument("--append-note", help="在 note 末尾追加说明（以「；」连接）")
    p_set.add_argument("--write", action="store_true", help="确认落盘（缺省只打印计划改动）")
    p_set.set_defaults(func=cmd_set)

    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except (OSError, ValueError) as exc:
        print(f"读取 / 写入失败：{exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
