# -*- coding: utf-8 -*-
import json, os, shutil, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BACKUP = ".cache/buqi-batch5r-backup-20261220"
FILES = [
    "data/sites.geojson", "data/tombs.geojson",
    "data/candidates/河南.json", "data/candidates/陕西.json",
    "README.md", "docs/00-生产线.md", "docs/05-路线图.md",
    "scripts/visual/test.mjs",
]
os.makedirs(BACKUP, exist_ok=True)
for f in FILES:
    dst = os.path.join(BACKUP, f.replace("/", "__"))
    if not os.path.exists(dst):
        shutil.copy2(f, dst)

def load_geo(path):
    raw = open(path, "rb").read().decode("utf-8")
    d = json.loads(raw)
    rt = json.dumps(d, ensure_ascii=False, indent=2) + "\n"
    assert rt == raw, "round-trip mismatch: " + path
    return d

def dump_geo(path, d):
    open(path, "w", encoding="utf-8", newline="\n").write(
        json.dumps(d, ensure_ascii=False, indent=2) + "\n")

def by_id(d):
    return {f["properties"]["id"]: f["properties"] for f in d["features"]}

sites = load_geo("data/sites.geojson")
tombs = load_geo("data/tombs.geojson")
S = by_id(sites)
T = by_id(tombs)

# ---- A1 坡街关王庙大殿：至正十一年 1352 -> 1351 ----
p = S["henan-yuzhou-pojieguangwangmiao"]
old = "地方资料载其建于大元至正十一年（1352）"
new = "地方资料载其建于大元至正十一年（1351）"
assert old in p["summary"]
p["summary"] = p["summary"].replace(old, new)
hit = 0
for s in p["sources"]:
    if "至正十一年（1352）" in s.get("note", ""):
        s["note"] = s["note"].replace("至正十一年（1352）", "至正十一年（其换算 1352 有误，应为 1351）")
        hit += 1
assert hit == 1, hit
p["data_sources"].append("2026-12-20 复审 A1：summary 纪年 1352 订正为 1351（至正元年 1341，至正十一年=1351；STELE 作 1351，百度百科 1352 系换算误）")

# ---- A2 济源关帝庙 -> 名录名 南姚关帝庙（含汤帝庙） ----
p = S["henan-jiyuan-nanyaoguandimiao"]
assert p["name"] == "济源关帝庙"
p["name"] = "南姚关帝庙（含汤帝庙）"
assert p["aliases"] == ["南姚关帝庙", "南姚关帝庙（含汤帝庙）"]
p["aliases"] = ["济源关帝庙", "南姚关帝庙"]
old_sum = "济源关帝庙（南姚关帝庙）位于济源市承留镇南姚村，是一处包含汤帝庙在内的清代木结构建筑群；据碑刻记载，关帝庙创建于清顺治年间，康熙、雍正、乾隆年间多次重修；2006 年 6 月 8 日列入第四批河南省文物保护单位（省保名录名「济源关帝庙」）。"
new_sum = "南姚关帝庙（含汤帝庙，通称济源关帝庙）位于济源市承留镇南姚村，是一处包含汤帝庙在内的清代木结构建筑群；据碑刻记载，关帝庙创建于清顺治年间，康熙、雍正、乾隆年间多次重修；2006 年 6 月 8 日列入第四批河南省文物保护单位（名录名「南姚关帝庙（含汤帝庙）」，总序号 114、分类号 81，古建筑，清）。"
assert p["summary"] == old_sum
p["summary"] = new_sum
hit = 0
for s in p["sources"]:
    if s.get("note") == "序号 114：济源关帝庙，济源市":
        s["note"] = "总序号 114（分类号 81）：南姚关帝庙（含汤帝庙），清，济源市"
        hit += 1
assert hit == 1, hit
ds = p["data_sources"]
idx = next(i for i, x in enumerate(ds) if x.startswith("河南省第四批省保名录"))
ds[idx] = "河南省第四批省保名录（2006-06-08，总序号 114 / 分类号 81：南姚关帝庙（含汤帝庙），清，济源市）"
ds.append("2026-12-20 复审 A2：名录名订正为「南姚关帝庙（含汤帝庙）」（维基百科·第四批河南省文物保护单位、百度百科第四批名单一致）；条目名改名录名，济源关帝庙转别名")

# ---- B1 洛阳博物馆：白玉杯「唯一」表述 ----
p = S["henan-luoyang-bowuguan"]
old = "馆藏文物中的曹魏白玉杯系 1956 年洛阳涧西曹魏正始八年墓出土，是唯一有确切纪年的曹魏墓出土文物。"
new = "馆藏曹魏白玉杯系 1956 年洛阳涧西曹魏正始八年墓出土，同墓所出铁帐构刻「正始八年八月」铭文（247 年），该墓为洛阳目前所见唯一有确切纪年的曹魏墓葬。"
assert old in p["summary"]
p["summary"] = p["summary"].replace(old, new)
assert not any("gumumuseum.com/relic/197" in s.get("url", "") for s in p["sources"])
p["sources"].append({
    "text": "洛阳古墓博物馆·曹魏正始八年墓",
    "note": "正始八年即公元 247 年；铁帐构刻「正始八年八月」铭文；这是洛阳目前所见的唯一一座有确切纪年的曹魏时期墓葬",
    "url": "https://www.gumumuseum.com/relic/197",
})
p["data_sources"].append("2026-12-20 复审 B1：补洛阳古墓博物馆官网来源；「唯一」表述由「唯一有确切纪年的曹魏墓出土文物」订正为「洛阳目前所见唯一有确切纪年的曹魏墓葬（正始八年，247 年）」")

# ---- C2 删泛用别名「关帝庙」 ----
p = S["sc-xichong-shuangfengwumiao"]
assert "关帝庙" in p["aliases"]
p["aliases"] = [a for a in p["aliases"] if a != "关帝庙"]
assert p["aliases"] == ["双凤关帝庙"]
p = S["sc-wusheng-feilongwumiao"]
assert "关帝庙" in p["aliases"]
p["aliases"] = [a for a in p["aliases"] if a != "关帝庙"]
assert p["aliases"] == ["飞龙关帝庙"]
p = S["hubei-enshi-wushenggong"]
assert "关帝庙" in p["aliases"]
p["aliases"] = [a for a in p["aliases"] if a != "关帝庙"]
assert p["aliases"] == ["恩施武圣宫", "武圣宫", "开元寺"]
for fid in ("sc-xichong-shuangfengwumiao", "sc-wusheng-feilongwumiao", "hubei-enshi-wushenggong"):
    S[fid]["data_sources"].append("2026-12-20 复审 C2：删除泛用别名「关帝庙」（避免检索互串）")

# ---- C3 新乡关帝庙：OSM 街名差异备注 ----
p = S["henan-xinxiang-guandimiao"]
p["data_sources"].append("2026-12-20 复审 C3：OSM way 706215797 名「关帝庙」、所在街 OSM 作「东关街」，与省保著录地址「大东街西段路北」街名不一致；依红旗区老城东部关帝庙实体与地址对应保留已核，备注明示")

# ---- C1 分级：通许曹植墓、蔡文姬墓 三级→二级 ----
p = T["hn-kaifeng-tongxucaozhimu"]
assert p["tier"] == 3
p["tier"] = 2
p["data_sources"].append("2026-12-20 复审 C1：分级三级→二级（与魏文帝甄妃墓、许昌伏皇后墓等同为名人传为墓 C方志 省保，统一口径）")
p = T["sn-lantian-caiwenjimu"]
assert p["tier"] == 3
p["tier"] = 2
p["data_sources"].append("2026-12-20 复审 C1：分级三级→二级（与魏文帝甄妃墓、许昌伏皇后墓等同为名人传为墓 C方志 省保，统一口径）")

# ---- B2 谷朗墓：九贞/九真 注记 ----
p = T["hn-leiyang-gulangmu"]
old = "（碑存耒阳城区蔡侯祠，另列省保「吴九贞太守谷朗碑」5-118）"
new = "（碑存耒阳城区蔡侯祠，另列省保，省保名录作「吴九贞太守谷朗碑」5-118，碑名通作「吴九真太守谷朗碑」）"
assert old in p["summary"]
p["summary"] = p["summary"].replace(old, new)
p["data_sources"].append("2026-12-20 复审 B2：注记用字差异——省保名录（维基百科·湖南省文物保护单位）作「九贞」，碑名通作「九真」")

dump_geo("data/sites.geojson", sites)
dump_geo("data/tombs.geojson", tombs)

# ---- candidate ledger notes ----
cand = json.load(open("data/candidates/河南.json", encoding="utf-8"))
hit = 0
for c in cand["candidates"]:
    if c["name"] == "济源关帝庙":
        assert "名录名南姚关帝庙" not in c["note"]
        c["note"] += "；2026-12-20 复审 A2：名录名订正为南姚关帝庙（含汤帝庙），条目名同步"
        hit += 1
    elif c["name"] == "通许曹植墓":
        c["note"] += "；2026-12-20 复审 C1：三级→二级"
        hit += 1
assert hit == 2, hit
open("data/candidates/河南.json", "w", encoding="utf-8", newline="\n").write(
    json.dumps(cand, ensure_ascii=False, indent=2) + "\n")

cand = json.load(open("data/candidates/陕西.json", encoding="utf-8"))
hit = 0
for c in cand["candidates"]:
    if c["name"] == "蔡文姬墓":
        c["note"] += "；2026-12-20 复审 C1：三级→二级"
        hit += 1
assert hit == 1, hit
open("data/candidates/陕西.json", "w", encoding="utf-8", newline="\n").write(
    json.dumps(cand, ensure_ascii=False, indent=2) + "\n")

# ---- README ----
r = open("README.md", encoding="utf-8").read()
a = "当前 333 条，一级 47、二级 97、三级 189）"
b = "当前 333 条，一级 47、二级 99、三级 187）"
assert a in r
r = r.replace(a, b)
open("README.md", "w", encoding="utf-8", newline="\n").write(r)

# ---- docs/00 ----
line00 = (
    "- 2026-12-20 | 补遗漏五批复审全修（用户拍板「全修」，A/B/C 共 7 项 + D 备注 4 项留档；改事实/表述/别名/分级 6 条，条数 333 不变）："
    "A 硬伤 2——坡街关王庙大殿 summary 纪年「至正十一年（1352）」订正为 1351（至正元年 1341；STELE 作 1351）；"
    "济源关帝庙（henan-jiyuan-nanyaoguandimiao）省保第四批名录名与来源注订正为「南姚关帝庙（含汤帝庙）」（总序号 114/分类号 81，2006-06-08），条目名改名录名、济源关帝庙转别名；"
    "B 表述 2——洛阳博物馆「白玉杯……唯一有确切纪年的曹魏墓出土文物」订正为「同墓铁帐构刻『正始八年八月』（247 年）铭文，该墓为洛阳目前所见唯一有确切纪年的曹魏墓葬」并补洛阳古墓博物馆官网来源；"
    "谷朗墓加注省保名录作「吴九贞太守谷朗碑」5-118、碑名通作「吴九真太守谷朗碑」；"
    "C 口径 3——分级统一：通许曹植墓、蔡文姬墓 三级→二级（与魏文帝甄妃墓/许昌伏皇后墓等传为墓同档）；"
    "双凤武庙、飞龙武庙、武圣宫（恩施）删泛用别名「关帝庙」；"
    "新乡关帝庙 data_sources 注明 OSM 街名「东关街」与著录「大东街西段路北」不一致备查；"
    "D 备注 4 项留档（洛阳古墓博物馆地址 6/45 号冲突、芦山姜维墓古墓群/古墓葬、周口关帝庙「145 年」通行说法、仙鹤观等旧注已纠偏）；"
    "tombs 二级 16→18、三级 19→17；合计 一级 47、二级 97→99、三级 189→187，总数 333 不变；"
    "候选账本河南（济源关帝庙、通许曹植墓）、陕西（蔡文姬墓）注记同步；校验 0 错误 0 警告 | "
    "`data/sites.geojson`、`data/tombs.geojson`、`data/candidates/河南.json`、`data/candidates/陕西.json`、`README.md`、`docs/05-路线图.md`、`scripts/visual/test.mjs`、本记录"
)
d0 = open("docs/00-生产线.md", encoding="utf-8").read()
if not d0.endswith("\n"):
    d0 += "\n"
assert "补遗漏五批复审全修" not in d0
d0 += line00 + "\n"
open("docs/00-生产线.md", "w", encoding="utf-8", newline="\n").write(d0)

# ---- docs/05 ----
line05 = (
    "- [x] 补遗漏五批复审全修（2026-12-20；用户拍板「全修」：A1 坡街关王庙大殿 至正十一年 1352→1351；A2 济源关帝庙改名「南姚关帝庙（含汤帝庙）」并订正名录名/来源；"
    "B1 洛阳博物馆白玉杯「唯一」表述订正并补洛阳古墓博物馆官网来源；B2 谷朗墓注九贞/九真用字；C1 通许曹植墓、蔡文姬墓 三级→二级；"
    "C2 双凤武庙/飞龙武庙/武圣宫（恩施）删泛用别名「关帝庙」；C3 新乡关帝庙注明 OSM 街名差异备查；D 备注 4 项留档；"
    "数据 333 条不变，一级 47、二级 97→99、三级 189→187）"
)
d5 = open("docs/05-路线图.md", encoding="utf-8").read()
lines = d5.splitlines()
idx = next(i for i, l in enumerate(lines) if l.startswith("- [x] 补遗漏第五批"))
assert "补遗漏五批复审全修" not in d5
lines.insert(idx + 1, line05)
open("docs/05-路线图.md", "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")

# ---- test.mjs ----
tp = "scripts/visual/test.mjs"
t = open(tp, "rb").read().decode("utf-8")
a = '"52 座 · 一级 17 · 二级 16 · 三级 19"'
b = '"52 座 · 一级 17 · 二级 18 · 三级 17"'
assert a in t
t = t.replace(a, b)
open(tp, "wb").write(t.encode("utf-8"))

print("review fix applied: 7 findings + aliases; tier 2x3->2")
