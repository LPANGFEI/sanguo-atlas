# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess

sys.stdout.reconfigure(encoding="utf-8")

def fetch(url):
    try:
        out = subprocess.run(["curl", "-s", "-m", "12", url], capture_output=True, timeout=20).stdout.decode("utf-8", "replace")
        return json.loads(out)
    except Exception as e:
        return None

def show(label, d, limit=5):
    print(f"=== {label}")
    if not d:
        print("  (no data)"); return
    for f in d.get("features", [])[:limit]:
        p = f.get("properties", {})
        c = f["geometry"]["coordinates"]
        print(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} {p.get('state','')} | {c[1]:.6f},{c[0]:.6f}")

# searches
for label, q in [
    ("姜维墓 全国", "姜维墓"),
    ("芦山 龙尾山", "龙尾山 芦山"),
    ("芦山 姜维", "芦山姜维墓"),
    ("甘洛 关帝庙", "甘洛关帝庙"),
    ("甘洛 关帝", "甘洛县 关帝"),
    ("啊喇彝族乡", "啊喇彝族乡"),
    ("啊喇村", "啊喇村"),
    ("绵竹 关帝庙", "绵竹 关帝庙"),
    ("绵竹 剑南", "绵竹市 剑南镇"),
    ("西充 双凤", "双凤镇 西充县"),
    ("武胜 飞龙", "飞龙镇 武胜县"),
    ("巴塘 夏邛", "夏邛镇"),
    ("巴塘 孔打伙", "孔打伙"),
    ("资中 状元街", "资中县 状元街"),
]:
    d = fetch("https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=5")
    show(f"search [{q}]", d)

# reverse checks
for label, lat, lon in [
    ("绵竹关帝庙 wikidata点 reverse", 31.34173, 104.19408),
    ("双凤武庙 wikidata点 reverse", 30.98821, 105.74204),
    ("飞龙武庙 wikidata点 reverse", 30.41584, 106.38824),
    ("营盘山OSM ruins reverse", 26.258044, 101.698738),
    ("资中文庙OSM reverse", 29.783580, 104.848960),
]:
    d = fetch(f"https://photon.komoot.io/reverse?lat={lat}&lon={lon}&limit=4")
    show(label, d)
