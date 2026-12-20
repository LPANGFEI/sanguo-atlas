# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess

sys.stdout.reconfigure(encoding="utf-8")

queries = [
    ("城坝", "城坝遗址"),
    ("城坝2", "土溪镇 城坝村"),
    ("桓侯宫", "桓侯宫 自贡"),
    ("资中文庙", "资中文庙"),
    ("资中武庙", "资中武庙"),
    ("金堂关圣宫", "关圣宫 金堂"),
    ("金堂关圣宫2", "金堂 关圣宫"),
    ("巴塘关帝庙", "巴塘关帝庙"),
    ("巴塘关帝庙2", "巴塘 关帝庙"),
    ("绵竹关帝庙", "绵竹关帝庙"),
    ("双凤武庙", "双凤武庙"),
    ("双凤武庙2", "双凤镇 西充"),
    ("飞龙武庙", "飞龙武庙"),
    ("飞龙武庙2", "飞龙镇 武胜"),
    ("甘洛关帝庙", "甘洛关帝庙"),
    ("甘洛关帝庙2", "甘洛县 关帝庙"),
    ("得胜营", "得胜营 攀枝花"),
    ("营盘山", "营盘山 仁和区"),
    ("得胜营2", "营盘山得胜营"),
    ("四川博物院", "四川博物院"),
    ("成都博物馆", "成都博物馆"),
    ("芦山姜维墓", "姜维墓 芦山"),
    ("芦山姜维墓2", "芦山 姜维墓"),
    ("芦山姜维墓3", "芦山县 墓"),
]
for label, q in queries:
    u = "https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=5"
    try:
        out = subprocess.run(["curl", "-s", "-m", "12", u], capture_output=True, timeout=20).stdout.decode("utf-8", "replace")
        d = json.loads(out)
    except Exception as e:
        print(f"=== {label} ERR {e}"); continue
    print(f"=== {label} [{q}]")
    for f in d.get("features", []):
        p = f.get("properties", {})
        c = f["geometry"]["coordinates"]
        print(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} {p.get('state','')} | {c[1]:.6f},{c[0]:.6f}")
