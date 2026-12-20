# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess

sys.stdout.reconfigure(encoding="utf-8")
EP = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"

def run(label, q, limit=12):
    print(f"=== {label}")
    try:
        out = subprocess.run(["curl", "-s", "-m", "60", "-G", "--data-urlencode", "data=" + q, EP],
                             capture_output=True, timeout=80).stdout.decode("utf-8", "replace")
        d = json.loads(out)
    except Exception as e:
        print("  ERR", e); return
    els = d.get("elements", [])
    if not els:
        print("  (none)"); return
    for el in els[:limit]:
        t = el.get("tags", {})
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lon = el.get("lon") or (el.get("center") or {}).get("lon")
        name = t.get("name", "")
        keys = {k: v for k, v in t.items() if k in ("amenity", "tourism", "historic", "building", "religion", "place", "highway", "leisure", "shop")}
        print(f"  {el['type']} {el['id']} | {name} | {keys} | {lat},{lon}")
        if label.startswith("BATANG") and name:
            print("     tags:", json.dumps(t, ensure_ascii=False)[:400])

# 1) Batang around county seat (30.0066,99.1085), 4km
run("BATANG all named around", '[out:json][timeout:30];(nwr(around:4000,30.0066,99.1085)["amenity"="place_of_worship"];nwr(around:4000,30.0066,99.1085)["historic"];nwr(around:4000,30.0066,99.1085)["tourism"];);out center tags 30;', 30)

# 2) Lushan around county seat (30.145,102.93), 4km, names
run("LUSHAN name~姜维|墓|龙尾", '[out:json][timeout:30];(nwr(around:5000,30.145,102.93)["name"~"姜维|墓|龙尾|胆"];nwr(around:5000,30.145,102.93)["historic"];nwr(around:5000,30.145,102.93)["tourism"="attraction"];);out center tags 30;', 30)

# 3) Mianzhu around 31.341,104.198, 3km: 关帝 | 剑南老街
run("MIANZHU name~关帝|剑南|老窖|酒坊", '[out:json][timeout:30];(nwr(around:4000,31.34173,104.19408)["name"~"关帝|剑南|酒坊|老街|武庙"];nwr(around:4000,31.34173,104.19408)["amenity"="place_of_worship"];);out center tags 30;', 30)

# 4) Ganluo county seat - find it
run("GANLUO town search", '[out:json][timeout:30];(nwr(around:5000,28.967,102.77)["name"~"关帝|武庙|庙"];);out center tags 30;', 30)

# 5) Shuangfeng / Feilong towns: place_of_worship
run("SHUANGFENG 关帝/武庙", '[out:json][timeout:30];(nwr(around:3000,30.9873,105.7432)["amenity"="place_of_worship"];nwr(around:3000,30.9873,105.7432)["name"~"庙|宫|观"];);out center tags 30;', 30)
run("FEILONG 关帝/武庙", '[out:json][timeout:30];(nwr(around:3000,30.4174,106.3895)["amenity"="place_of_worship"];nwr(around:3000,30.4174,106.3895)["name"~"庙|宫|观"];);out center tags 30;', 30)
