# -*- coding: utf-8 -*-
import json, sys, subprocess, time, urllib.parse

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
EP = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"

def overpass(label, q, limit=25):
    print(f"=== {label}")
    for attempt in range(3):
        try:
            out = subprocess.run(["curl", "-s", "-m", "60", "-G", "--data-urlencode", "data=" + q, EP],
                                 capture_output=True, timeout=80).stdout.decode("utf-8", "replace")
            d = json.loads(out)
            break
        except Exception as e:
            print("  retry", attempt, out[:90].replace("\n", " ")); time.sleep(3)
    else:
        print("  FAILED"); return
    els = d.get("elements", [])
    if not els:
        print("  (none)"); return
    for el in els[:limit]:
        t = el.get("tags", {})
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lon = el.get("lon") or (el.get("center") or {}).get("lon")
        keys = {k: v for k, v in t.items() if k in ("amenity", "tourism", "historic", "building", "religion", "place", "highway", "leisure", "natural")}
        print(f"  {el['type']} {el['id']} | {t.get('name','')} | {keys} | {lat},{lon}")

# 1) Yanshan county seat: temples
overpass("YANSHAN 武庙/关帝", '[out:json][timeout:30];nwr(around:4000,38.05123,117.2255)["name"~"武庙|关帝|关岳|大殿"];out center tags;')
# 2) Xiaheying / Xiayuan
overpass("XIHEYING 夏源/关帝", '[out:json][timeout:30];nwr(around:9000,39.946,114.758)["name"~"夏源|关帝|武庙"];out center tags;')
# 3) Loucun Fuoshui
overpass("LOUCUN 三义/娄村", '[out:json][timeout:30];nwr(around:15000,39.45,115.65)["name"~"三义|娄村"];out center tags 30;')
# 4) Gupicheng around Zhangsanbo village
overpass("ZHANGSANBO 古皮/皮城/遗址", '[out:json][timeout:30];(nwr(around:3000,38.07492,116.74785)["name"~"古皮|皮城|遗址"];nwr(around:3000,38.07492,116.74785)["historic"];);out center tags;')
# 5) Songshan tomb area
overpass("SONGSHAN 墓/遗址", '[out:json][timeout:30];(nwr(around:2500,31.663,118.468)["name"~"墓|遗址|宋山"];nwr(around:2500,31.663,118.468)["historic"];nwr(around:2500,31.663,118.468)["landuse"="cemetery"];);out center tags;')
# 6) Mufu mountain area (Pingjiang)
overpass("MUFU 幕阜/堆石", '[out:json][timeout:30];nwr(around:15000,29.02,113.78)["name"~"幕阜|堆石"];out center tags;')
# 7) Huaxilou Bozhou
overpass("BOZHOU 花戏楼", '[out:json][timeout:30];nwr(around:2000,33.8864,115.7675)["name"~"花戏楼|关帝|山陕|大关帝"];out center tags;')
# 8) Dutou / Fushi Linwu
overpass("LINWU 渡头/古城", '[out:json][timeout:30];nwr(around:20000,25.28,112.56)["name"~"渡头|古城"];out center tags;')
# 9) Liangyuan Leiyang / Gucun
overpass("LIANGYUAN 谷朗/睦村", '[out:json][timeout:30];nwr(around:10000,26.585,113.076)["name"~"谷朗|睦村|谷家"];out center tags;')
