# -*- coding: utf-8 -*-
import json

# 1) 甄妃墓 related_people: 用「甄皇后」（站内阵营映射表收录）置首，墓主题图归魏
p = "data/tombs.geojson"
d = json.load(open(p, encoding="utf-8"))
hit = 0
for f in d["features"]:
    pr = f["properties"]
    if pr["id"] == "hn-anyang-zhenfeimu":
        assert pr["related_people"] == ["甄宓", "曹丕", "曹叡"]
        pr["related_people"] = ["甄皇后", "曹丕", "曹叡"]
        hit += 1
assert hit == 1
open(p, "w", encoding="utf-8", newline="\n").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")

# 2) test.mjs 计数断言
tp = "scripts/visual/test.mjs"
t = open(tp, "rb").read().decode("utf-8")
reps = [
    ('check("河南 label 24 in all mode", s1.opts.some((o) => o[0] === "河南省" && o[1] === "河南省 (24)"));',
     'check("河南 label 34 in all mode", s1.opts.some((o) => o[0] === "河南省" && o[1] === "河南省 (34)"));'),
    ('check("initial list 283", s1.li === 283, String(s1.li));',
     'check("initial list 293", s1.li === 293, String(s1.li));'),
    ('check("initial stats", s1.stats === "v0.2 · 283 个点位 · 数据持续核实中", s1.stats);',
     'check("initial stats", s1.stats === "v0.2 · 293 个点位 · 数据持续核实中", s1.stats);'),
    ('check("meta 河南省 24/24",', 'check("meta 河南省 34/34",'),
    ('check("provinceTotal 24", s2.provinceTotal === 24, String(s2.provinceTotal));',
     'check("provinceTotal 34", s2.provinceTotal === 34, String(s2.provinceTotal));'),
    ('check("list = 24", s2.li === 24, String(s2.li));',
     'check("list = 34", s2.li === 34, String(s2.li));'),
    ('check("visible = 24 all 河南", s2.visible === 24 && s2.allInProvince, String(s2.visible));',
     'check("visible = 34 all 河南", s2.visible === 34 && s2.allInProvince, String(s2.visible));'),
    ('check("markers on map = 24", s2.markersOnMap === 24, String(s2.markersOnMap));',
     'check("markers on map = 34", s2.markersOnMap === 34, String(s2.markersOnMap));'),
    ('"tier1 off keeps 河南 prefix & /24",\n    /^河南省 · 显示 (\\d+) \\/ 24 个点位$/.test(s3.meta) && Number(s3.meta.match(/显示 (\\d+) \\/ 24/)[1]) === s3.li && s3.li < 24 && s3.li > 0,',
     '"tier1 off keeps 河南 prefix & /34",\n    /^河南省 · 显示 (\\d+) \\/ 34 个点位$/.test(s3.meta) && Number(s3.meta.match(/显示 (\\d+) \\/ 34/)[1]) === s3.li && s3.li < 34 && s3.li > 0,'),
    ('s4.value === "河南省" && s4.meta.startsWith("河南省 · ") && s4.li === 24',
     's4.value === "河南省" && s4.meta.startsWith("河南省 · ") && s4.li === 34'),
    ('s5.meta === "显示 283 / 283 个点位" && s5.li === 283',
     's5.meta === "显示 293 / 293 个点位" && s5.li === 293'),
    ('s8.themeMeta === "42 座 · 一级 17 · 二级 13 · 三级 12"',
     's8.themeMeta === "46 座 · 一级 17 · 二级 16 · 三级 13"'),
    ('s8.chips.all === "42" && s8.chips.wei === "8" && s8.chips.shu === "11" && s8.chips.wu === "6" && s8.chips.other === "17"',
     's8.chips.all === "46" && s8.chips.wei === "10" && s8.chips.shu === "11" && s8.chips.wu === "6" && s8.chips.other === "19"'),
    ('s8.stats === "名人墓 42 座 · 魏 8 / 蜀 11 / 吴 6"',
     's8.stats === "名人墓 46 座 · 魏 10 / 蜀 11 / 吴 6"'),
    ('s8.hnLabel === "河南省 (6)"', 's8.hnLabel === "河南省 (10)"'),
    ('s9.stats === "v0.2 · 283 个点位 · 数据持续核实中"',
     's9.stats === "v0.2 · 293 个点位 · 数据持续核实中"'),
]
for a, b in reps:
    assert a in t, a[:50]
    t = t.replace(a, b)
open(tp, "wb").write(t.encode("utf-8"))
print("test.mjs updated; residual 283:", t.count("283"), "residual \"河南省 (24)\":", t.count("河南省 (24)"), "residual 42 座:", t.count("42 座"))
