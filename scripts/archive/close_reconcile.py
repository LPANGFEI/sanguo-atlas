# -*- coding: utf-8 -*-
import json, sys, re, collections
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

sites = json.load(open("data/sites.geojson", encoding="utf-8"))["features"]
tombs = json.load(open("data/tombs.geojson", encoding="utf-8"))["features"]
allp = [f["properties"] for f in sites + tombs]
total = len(allp)
tiers = collections.Counter(p["tier"] for p in allp)
coords = collections.Counter(p["coord_status"] for p in allp)
print("ACTUAL: total", total, "sites", len(sites), "tombs", len(tombs), "tiers", dict(tiers), "coords", dict(coords))

led = collections.Counter()
prov_counts = {}
import glob, os
for fn in sorted(glob.glob("data/candidates/*.json")):
    d = json.load(open(fn, encoding="utf-8"))
    prov = os.path.basename(fn).replace(".json", "")
    c = collections.Counter(x["status"] for x in d["candidates"])
    for k, v in c.items():
        led[k] += v
    prov_counts[prov] = (c.get("待核实", 0), c.get("已入库", 0), c.get("放弃", 0))
print("ACTUAL LEDGER:", dict(led), "total", sum(led.values()))
for p in ("湖北", "江苏", "河北", "贵州"):
    print("  ", p, prov_counts[p])

README = open("README.md", encoding="utf-8").read()
D0 = open("docs/00-生产线.md", encoding="utf-8").read()
D5 = open("docs/05-路线图.md", encoding="utf-8").read()
TM = open("scripts/visual/test.mjs", encoding="utf-8").read()

diffs = []
def must(cond, msg):
    if not cond:
        diffs.append(msg)

# README
must("当前 336 条，一级 47、二级 99、三级 190" in README, "README 锚点不是 336/47/99/190")
must("sites.geojson         # 城址/遗址数据（284 条）" in README, "README sites 条数不是 284")
must("tombs.geojson         # 名人墓/陵墓数据（52 条）" in README, "README tombs 条数不是 52")
must("省保补漏 湖北 1 + 江苏 1 + 河北 1 共 3 条入库" in README, "README 缺省保补漏 3 条入库叙述")
for stale in ("当前 333 条", "281 条"):
    must(stale not in README, "README 残留旧数: " + stale)

# docs/00
must("省保补漏批 3 条入库 + 三池清空" in D0, "docs/00 缺入库行")
must("省保补漏候选池建池" in D0, "docs/00 缺建池行")
must("省保补漏批复审全修" in D0, "docs/00 缺复审全修行")
must("贵州候选账本 2 条县级收紧注记措辞统一" in D0, "docs/00 缺 B 行")
must("sites 281→284 + tombs 52，合计 333→336，一级 47、二级 99、三级 187→190" in D0, "docs/00 入库行计数不符")
must("坐标 已核 200→202 / 待复核 0 / 无法核实 133→134" in D0, "docs/00 坐标计数不符")
must("候选账本 768（已入库 336 / 待核实 0 / 放弃 432）" in D0, "docs/00 账本计数不符")
must("数据 336 条不变（一级 47、二级 99、三级 190）" in D0, "docs/00 复审行计数不符")
must("2026-03-25" in D0, "docs/00 缺 1982-03-25 复审记录")

# docs/05
must("- [x] 省保补漏候选池建池" in D5, "docs/05 缺建池行")
must("- [x] 省保补漏批 3 条入库 + 三池清空" in D5, "docs/05 缺入库行")
must("- [x] 省保补漏批复审全修" in D5, "docs/05 缺复审行")
must("sites 281→284 + tombs 52，合计 333→336，一级 47、二级 99、三级 187→190" in D5, "docs/05 入库行计数不符")

# test.mjs
must("s1.li === 336" in TM and '"v0.2 · 336 个点位 · 数据持续核实中"' in TM, "test.mjs 336 断言缺失")
must('"显示 336 / 336 个点位"' in TM, "test.mjs 显示 336 断言缺失")
must('"湖北省 · 显示 21 / 21 个点位"' in TM, "test.mjs 湖北 21 断言缺失")
must("333" not in TM, "test.mjs 残留 333")
must("显示 20" not in TM, "test.mjs 残留 显示 20")

# data
byname = {p["name"]: p for p in allp}
for nm in ("虎牙山盐运纤道", "石棚山摩崖题名石刻", "水岩寺遗址"):
    must(nm in byname, "sites 缺 " + nm)
must("江苏省文物保护单位（第三批，1982-03-25）" in byname["石棚山摩崖题名石刻"]["honors"], "石棚山 honors 日期未改")
must("1982-03-25 公布" in byname["石棚山摩崖题名石刻"]["summary"], "石棚山 summary 日期未改")
must(byname["虎牙山盐运纤道"]["coord_status"] == "已核", "虎牙山 coord 非已核")
must(byname["水岩寺遗址"]["coord_status"] == "已核", "水岩寺 coord 非已核")
must(byname["石棚山摩崖题名石刻"]["coord_status"] == "无法核实", "石棚山 coord 非无法核实")

# ledger provinces
must(prov_counts["湖北"] == (0, 21, 36), "湖北池计数不符 " + str(prov_counts["湖北"]))
must(prov_counts["江苏"] == (0, 14, 15), "江苏池计数不符 " + str(prov_counts["江苏"]))
must(prov_counts["河北"] == (0, 19, 15), "河北池计数不符 " + str(prov_counts["河北"]))
must(all(v[0] == 0 for v in prov_counts.values()), "仍有待核实池未清空")
must(dict(led) == {"已入库": 336, "放弃": 432} and sum(led.values()) == 768, "账本合计不符")

# actual vs claimed
must((total, tiers[1], tiers[2], tiers[3]) == (336, 47, 99, 190), "数据实际计数不符")
must((coords.get("已核", 0), coords.get("待复核", 0), coords.get("无法核实", 0)) == (202, 0, 134), "坐标实际计数不符")

print("\n=== 对账结果 ===")
if diffs:
    print("差异", len(diffs))
    for d in diffs:
        print("  -", d)
    sys.exit(1)
print("差异 0：README / docs/00 / docs/05 / test.mjs / sites / 账本 与校验器实跑逐项一致")
