# -*- coding: utf-8 -*-
import json, math, collections, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ID = ["hn-luoyang-xizhucuncaoweimu","henan-zhoukou-guandimiao","henan-jiyuan-zhichengguandimiao","henan-yuzhou-yiyongwuanwangdadian","henan-yuzhou-pojieguangwangmiao","hn-kaifeng-tongxucaozhimu","henan-jiyuan-nanyaoguandimiao","henan-jiyuan-tangshiguandimiao","henan-jiaozuo-wuzhisanyimiao","henan-nanyang-xihuangguandimiao","henan-zhoukou-luyihuatuomiao","hn-xuchang-fuhuanghoumu","henan-luoyang-dazhangguandimiao","henan-xinxiang-guandimiao","henan-jiaozuo-zilingguandimiao","henan-nanyang-jiubaiguandimiao","hn-anyang-zhenfeimu","henan-luoyang-bowuguan","henan-luoyang-gumubowuguan",
"sc-lushan-jiangweimu","sc-quxian-chengbayizhi","sc-zigong-huanhougong","sc-zizhong-wenmiaowumiao","sc-jintang-guanshenggong","sc-batang-guandimiao","sc-mianzhu-guandimiao","sc-xichong-shuangfengwumiao","sc-wusheng-feilongwumiao","sc-ganluo-guandimiao","sc-renhe-yingpanshandeshengying","sc-chengdu-sichuanbowuyuan","sc-chengdu-chengdubowuguan",
"hn-yiyang-yiyangguchengyizhi","hn-linwu-dutouguchengyizhi","hn-leiyang-gulangmu","hn-pingjiang-mufushanduishiyizhi",
"hebei-cangzhou-yanshanwumiadadian","hebei-zhangjiakou-yuxianxiayuanguandimiao","hebei-baoding-laishui-loucunsanyimiaodadian","hebei-cangzhou-nanpi-gupichengyizhi",
"ah-bozhou-huaxilou","ah-maanshan-dongyangdongwumu","ah-maanshan-songshangumu",
"js-nanjing-xianheguanliuchaomudi","js-liyang-guxianyizhi","hubei-enshi-wushenggong","hubei-xiangyang-bowuguan","sx-linfen-beimajusanjieyimiao","sn-lantian-caiwenjimu","gs-tianshui-bowuguan"]

data = {}
for fn in ["data/sites.geojson", "data/tombs.geojson"]:
    d = json.load(open(fn, encoding="utf-8"))
    for f in d["features"]:
        data[f["properties"]["id"]] = (fn, f["properties"])

missing = [i for i in ID if i not in data]
print("scope", len(ID), "missing", missing)
names = collections.defaultdict(list)
for i, (fn, p) in data.items():
    for n in [p["name"]] + p.get("aliases", []):
        names[n].append(i)
scope = set(ID)
print("\n== NAME/ALIAS COLLISIONS involving scope ==")
for n, ids in names.items():
    if len(ids) > 1 and any(x in scope for x in ids):
        print(n, ids)

def dist(a, b):
    la1, lo1 = a; la2, lo2 = b
    return math.hypot((la1 - la2) * 111.32, (lo1 - lo2) * 111.32 * math.cos(math.radians((la1 + la2) / 2)))

pts = [(i, p["lat"], p["lng"]) for i, (fn, p) in data.items()]
print("\n== CLOSE PAIRS (<200m) within scope or scope-other ==")
for idx, a in enumerate(ID):
    for b in pts:
        if b[0] in ID[:idx]:
            continue
        d = dist((data[a][1]["lat"], data[a][1]["lng"]), (b[1], b[2]))
        if d < 0.2:
            print(f"{d*1000:.0f}m", a, "<->", b[0], data[b[0]][1]["name"])

print("\n== FIELD ANOMALIES ==")
for i in ID:
    fn, p = data[i]
    if p.get("review_status") != "已核":
        print("review_status", i, p.get("review_status"))
    if p.get("updated_at") != "2026-12-20":
        print("updated_at", i, p.get("updated_at"))
    if p["evidence_level"] == "D地方传说" and p["tier"] < 3:
        print("D tier<3", i, p["tier"])
    if p["tier"] == 1:
        print("tier1 in scope", i, p["name"])
    if p["coord_status"] == "待复核":
        print("待复核", i)
    ds = " ".join(p.get("data_sources", []))
    if p["coord_status"] == "已核" and not any(k in ds for k in ["Q", "OSM", "OpenStreetMap", "维基", "坐标", "共享资源", "node", "way", "relation"]):
        print("已核 no coord source?", i)
    if p["coord_status"] == "无法核实" and "示意" not in ds:
        print("无法核实 no 示意 note?", i)

prov_bounds = {"河南省": (31, 36.5, 110, 116.7), "四川省": (26, 34.5, 97, 109), "湖南省": (24.5, 30.2, 108.7, 114.3), "河北省": (36, 42.7, 113.4, 119.9), "安徽省": (29.3, 34.7, 114.8, 119.7), "江苏省": (30.7, 35.2, 116.3, 121.9), "湖北省": (29, 33.3, 108.2, 116.2), "山西省": (34.5, 40.8, 110.2, 114.6), "陕西省": (31.6, 39.6, 105.4, 111.3), "甘肃省": (32.5, 42.8, 92, 108.8)}
print("\n== COORD OUT OF PROVINCE BOUNDS ==")
for i in ID:
    fn, p = data[i]
    la, lo = p["lat"], p["lng"]; b = prov_bounds[p["province"]]
    if not (b[0] <= la <= b[1] and b[2] <= lo <= b[3]):
        print("OUT", i, p["province"], la, lo)

print("\n== TIER / HONORS SUMMARY ==")
for i in ID:
    p = data[i][1]
    print("%s | %s | t%s | %s | %s | %s | %s | %s | %s" % (
        i, p["name"], p["tier"], p["category"], p["evidence_level"], p["entity_nature"],
        p["coord_status"], p.get("year", ""), ";".join(p.get("honors", []))))
