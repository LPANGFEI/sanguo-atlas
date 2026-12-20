# -*- coding: utf-8 -*-
import json, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ORIGIN = "新口径二级候选池·边界拍板（2026-12-20）"


def load_json(path):
    raw = open(path, encoding="utf-8").read()
    d = json.loads(raw)
    assert json.dumps(d, ensure_ascii=False, indent=2) + "\n" == raw, "round-trip mismatch: " + path
    return d


def dump_json(path, d):
    open(path, "w", encoding="utf-8", newline="\n").write(
        json.dumps(d, ensure_ascii=False, indent=2) + "\n"
    )


# 1. 四川：城厢文武庙
p = "data/candidates/四川.json"
d = load_json(p)
names = {c.get("name") for c in d["candidates"]}
row = {
    "name": "城厢文武庙",
    "loc": "四川省成都市青白江区城厢镇",
    "tier_hint": 2,
    "status": "待核实",
    "origin": ORIGIN,
    "note": "省保第八批（2012-07-16，序号 94，古建筑，清）；成都市青白江区城厢镇；文庙（始建北宋嘉祐二年 1057，2025 年修缮重开）与武庙（清嘉庆年间迁建，正殿在城厢中学内；武庙祀关羽，民国四年合祀岳飞改关岳庙）合称；1981 成都市保；对标先例：资中文庙和武庙、零陵文武双庙、梅城文武庙古建筑群（均二级）；按新口径列为二级候选，待核实主祀与两庙现存范围",
}
assert row["name"] not in names
d["candidates"].append(row)
dump_json(p, d)
print("四川 appended ->", len(d["candidates"]))

# 2. 北京：故宫博物院
p = "data/candidates/北京.json"
d = load_json(p)
names = {c.get("name") for c in d["candidates"]}
row = {
    "name": "故宫博物院",
    "loc": "北京市东城区",
    "tier_hint": 2,
    "status": "待核实",
    "origin": ORIGIN,
    "note": "国家一级博物馆首批（2008）；北京市东城区景山前街 4 号；藏三国吴「永安三年」（260）青釉堆塑楼阁人物鸟兽谷仓罐（第三批禁止出境展览文物，绍兴三国吴墓出土），武英殿陶瓷馆（2021-04-30 重开）常设展出三国两晋南北朝陶瓷；无三国专题，按重要馆藏入池；对标先例：洛阳博物馆（单件曹魏白玉杯，二级）；按新口径列为二级候选，待复核定级",
}
assert row["name"] not in names
d["candidates"].append(row)
dump_json(p, d)
print("北京 appended ->", len(d["candidates"]))

# 3. 湖北：临沮城遗址（旧行订正）
p = "data/candidates/湖北.json"
d = load_json(p)
idx = [i for i, c in enumerate(d["candidates"]) if c.get("name") == "临沮城遗址"]
assert len(idx) == 1, idx
i = idx[0]
old = d["candidates"][i]
assert old["loc"] == "宜昌市远安县" and old["status"] == "放弃", old
d["candidates"][i] = {
    "name": "临沮城遗址",
    "loc": "湖北省襄阳市南漳县胡营镇临沮岗村",
    "tier_hint": 2,
    "status": "待核实",
    "origin": ORIGIN,
    "note": "省保第三批（1992-12-16，古文化遗址，公布时代周、汉；湖北省文物局名录：襄阳市南漳县）；位于南漳县胡营镇临沮岗村杨家洲东北，清凉河与蛮河交汇台地，面积约 60 万平方米汉代遗址，采集泥质灰陶、绳纹筒瓦板瓦等；《三国志·关羽传》「斩羽及子平于临沮」正史明确，地望有南漳/远安诸说；对标先例：瑜城村城址（周瑜城）、朱虚故城、曲城故城遗址（均二级）；2026-12-20 边界核对：原 docs/09 §六旧行误记宜昌市远安县放弃（同名不同县，省名录仅南漳 1 条），订正属地并由放弃改待核实；按新口径列为二级候选，待核实时代与地望",
}
dump_json(p, d)
print("湖北 临沮城遗址 updated at index", i)

# docs/00 revision line
p00 = "docs/00-生产线.md"
t = open(p00, encoding="utf-8").read()
line = (
    "- 2026-12-20 | 新口径二级候选池边界拍板（用户令「按建议：入池 3 条」）："
    "入池 3 条——城厢文武庙（川保八批，文庙+武庙合称）、临沮城遗址（鄂保三批，湖北账本旧行远安县放弃改南漳县待核实，同名不同县订正）、故宫博物院（首批一级馆，藏三国吴永安三年青釉堆塑谷仓罐，武英殿陶瓷馆常设）；"
    "寨子城及武庙（川保七批，咸丰寨堡+1993 异地搬迁关帝庙）、湖北万城遗址（1956 公告三国东吴筑 vs 2023 名录时代宋）不入池留档；"
    "候选账本 780→782（已入库 146 / 待核实 15 / 放弃 621）；正式数据 146 条不变；校验 0 错误 | "
    "data/candidates/四川.json、data/candidates/湖北.json、data/candidates/北京.json、本记录"
)
assert "新口径二级候选池边界拍板" not in t
if not t.endswith("\n"):
    t += "\n"
t += line + "\n"
open(p00, "w", encoding="utf-8", newline="\n").write(t)
print("docs/00 updated")

# docs/05 roadmap line
p05 = "docs/05-路线图.md"
t5 = open(p05, encoding="utf-8").read()
anchor = "- [x] 新口径二级候选池建池（2026-12-20，用户令按新口径开下一轮遗漏审计/建二级候选池，止于建池阶段）：7 省账本追加待核实 11 条（较稳 6：叙永春秋祠、莒国故城、营陵故城址（含窦公渠）、零陵文武双庙、北五省会馆、梅城文武庙古建筑群；一级馆 5：宜昌博物馆、运城博物馆、南阳市博物院、浙江省博物馆、绍兴博物馆）+ 本轮新审计高把握 1 条（中国国家博物馆）；新增 data/candidates/北京.json；候选账本 768→780（已入库 146 / 待核实 12 / 放弃 622）；正式数据 146 条不变；旧边界 3 条与新增边界未入池待拍板；校验 0 错误）"
assert t5.count(anchor) == 1, t5.count(anchor)
new5 = "- [x] 新口径二级候选池边界拍板（2026-12-20，用户令按建议入池 3 条）：城厢文武庙、临沮城遗址（远安县旧行订正为南漳县）、故宫博物院入池；寨子城及武庙、湖北万城遗址不入池留档；候选账本 780→782（已入库 146 / 待核实 15 / 放弃 621）；正式数据 146 条不变；校验 0 错误）"
t5 = t5.replace(anchor, anchor + "\n" + new5)
open(p05, "w", encoding="utf-8", newline="\n").write(t5)
print("docs/05 updated")
