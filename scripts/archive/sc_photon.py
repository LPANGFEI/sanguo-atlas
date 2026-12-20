# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:
        return {"__error__": str(e)}

queries = [
    ("城坝遗址", "城坝遗址"),
    ("城坝遗址 2", "土溪镇 渠县 城坝"),
    ("自贡桓侯宫", "桓侯宫 自贡"),
    ("资中文庙武庙", "资中武庙"),
    ("资中文庙", "资中文庙"),
    ("金堂关圣宫", "关圣宫 金堂"),
    ("巴塘关帝庙", "巴塘 关帝庙"),
    ("绵竹关帝庙", "绵竹关帝庙"),
    ("双凤武庙", "双凤武庙"),
    ("双凤武庙 2", "双凤镇 武庙 西充"),
    ("飞龙武庙", "飞龙武庙"),
    ("飞龙武庙 2", "飞龙镇 武胜"),
    ("甘洛关帝庙", "甘洛 关帝庙"),
    ("营盘山得胜营遗址", "得胜营 攀枝花"),
    ("营盘山得胜营 2", "营盘山 仁和区"),
    ("四川博物院", "四川博物院"),
    ("成都博物馆", "成都博物馆"),
    ("芦山姜维墓", "姜维墓 芦山"),
    ("芦山姜维墓 2", "芦山县 姜维墓"),
]
for label, q in queries:
    u = "https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=5&lang=default"
    d = get(u)
    print(f"=== {label} [{q}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); continue
    for f in d.get("features", []):
        p = f.get("properties", {})
        c = f["geometry"]["coordinates"]
        print(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} {p.get('state','')} | {c[1]:.6f},{c[0]:.6f}")
    time.sleep(0.5)
