# -*- coding: utf-8 -*-
import json, math, sys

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

def dist(a, b):
    la1, lo1 = a; la2, lo2 = b
    return math.hypot((la1 - la2) * 111.32, (lo1 - lo2) * 111.32 * math.cos(math.radians((la1 + la2) / 2)))

print("== CLOSE PAIRS (<200m), scope vs others ==")
for idx, a in enumerate(ID):
    pa = data[a][1]
    for i, (fn, p) in data.items():
        if i == a or i in ID[:idx]:
            continue
        dd = dist((pa["lat"], pa["lng"]), (p["lat"], p["lng"]))
        if dd < 0.2:
            tag = "SCOPE" if i in ID else "other"
            print("%4.0fm %s (%s) <-> %s [%s] %s" % (dd * 1000, a, pa["name"], i, tag, p["name"]))

print()
out = []
for n, i in enumerate(ID, 1):
    fn, p = data[i]
    out.append("### %d. %s | %s | t%s | %s%s%s | %s" % (
        n, i, p["name"], p["tier"], p["province"], p.get("city", ""), p.get("county", ""), fn))
    out.append("- addr: %s | lat,lng: %s,%s | coord: %s" % (p.get("address", ""), p["lat"], p["lng"], p["coord_status"]))
    out.append("- %s | %s | %s | year=%s | rp=%s | re=%s" % (
        p["category"], p["entity_nature"], p["evidence_level"], p.get("year", ""),
        ",".join(p.get("related_people", [])), ",".join(p.get("related_events", []))))
    out.append("- honors: %s" % "; ".join(p.get("honors", [])))
    out.append("- summary: %s" % p.get("summary", ""))
    for d in p.get("disputes", []):
        out.append("- DISPUTE[%s]: " % d.get("topic"))
        for pos in d.get("positions", []):
            out.append("    * %s || %s || %s" % (pos.get("claim"), pos.get("evidence"), "; ".join(pos.get("sources", []))))
        out.append("    mainstream=%s" % d.get("mainstream"))
    out.append("- status: %s | hours=%s | ticket=%s | visitable=%s | nearby=%s" % (
        p.get("status", ""), p.get("opening_hours", ""), p.get("ticket", ""), p.get("visitable"), ",".join(p.get("nearby", []))))
    for s in p.get("sources", []):
        out.append("  - SRC: %s | %s | %s" % (s.get("text", ""), s.get("note", ""), s.get("url", "")))
    out.append("  - DS: %s" % " ; ".join(p.get("data_sources", [])))
    out.append("")

open(".cache/review_dump.txt", "w", encoding="utf-8", newline="\n").write("\n".join(out))
print("dump lines:", len(out))
