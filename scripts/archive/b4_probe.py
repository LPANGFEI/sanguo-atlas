# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

def curl_json(url, timeout=25):
    try:
        out = subprocess.run(["curl", "-s", "-m", str(timeout), "-A", "san-guo-map-research/1.0", url],
                             capture_output=True, timeout=timeout + 10).stdout.decode("utf-8", "replace")
        return json.loads(out)
    except Exception as e:
        return None

print("==== WIKIDATA SEARCH ====")
names = ["益阳故城遗址", "兔子山遗址", "渡头古城遗址", "谷朗墓", "幕阜山堆石遗址",
         "盐山武庙大殿", "夏源南堡关帝庙", "娄村三义庙", "古皮城遗址",
         "花戏楼", "洞阳东吴墓", "天子坟", "宋山古墓"]
for n in names:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=3")
    d = curl_json(u)
    if not d:
        print(f"[{n}] ERR"); time.sleep(3); continue
    print(f"[{n}]")
    for h in d.get("search", []):
        print("  ", h["id"], "|", h.get("label", ""), "|", h.get("description", ""))
    time.sleep(1.8)

print("==== PHOTON ====")
for label, q in [
    ("益阳兔子山", "兔子山遗址 益阳"),
    ("益阳故城", "益阳故城"),
    ("临武渡头", "渡头 临武"),
    ("渡头古城", "渡头古城遗址"),
    ("谷朗墓", "谷朗墓 耒阳"),
    ("幕阜山", "幕阜山 平江"),
    ("南江镇", "南江镇 平江县"),
    ("盐山武庙", "盐山 武庙"),
    ("盐山关帝", "盐山县 关帝庙"),
    ("夏源村", "夏源村 蔚县"),
    ("娄村", "娄村 涞水县"),
    ("张三拨", "张三拨 南皮"),
    ("古皮城", "古皮城"),
    ("花戏楼", "花戏楼 亳州"),
    ("洞阳村", "洞阳村 当涂"),
    ("天子坟", "天子坟 当涂"),
    ("宋山", "宋山 马鞍山"),
    ("宋山2", "宋山古墓"),
]:
    u = "https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=4"
    d = curl_json(u, 15)
    print(f"=== {label} [{q}]")
    if not d:
        print("  ERR"); continue
    for f in d.get("features", []):
        p = f.get("properties", {})
        c = f["geometry"]["coordinates"]
        print(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} {p.get('state','')} | {c[1]:.6f},{c[0]:.6f}")
    time.sleep(0.4)
