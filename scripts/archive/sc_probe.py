# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:
        return {"__error__": str(e)}

names = [
    "城坝遗址", "自贡桓侯宫", "资中文庙", "资中武庙", "金堂关圣宫", "巴塘关帝庙",
    "绵竹关帝庙", "双凤武庙", "飞龙武庙", "甘洛关帝庙", "营盘山得胜营遗址",
    "四川博物院", "成都博物馆", "芦山姜维墓", "姜维墓",
]
print("==== WIKIDATA SEARCH ====")
for n in names:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=4")
    d = get(u)
    if "__error__" in d:
        print(n, "ERR", d["__error__"]); continue
    hits = d.get("search", [])
    print(f"[{n}]")
    for h in hits:
        print("  ", h["id"], h.get("label", ""), "|", h.get("description", ""), "|", h.get("match", {}).get("text", ""))
    time.sleep(0.3)

print("==== WIKIDATA COORDS (known QIDs) ====")
qids = ["Q21017395"]
for q in qids:
    u = f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={q}&props=labels|claims|descriptions&languages=zh|en&format=json"
    d = get(u)
    if "__error__" in d:
        print(q, "ERR", d["__error__"]); continue
    ent = d.get("entities", {}).get(q, {})
    lbl = ent.get("labels", {}).get("zh", {}).get("value", "")
    desc = ent.get("descriptions", {}).get("zh", {}).get("value", ent.get("descriptions", {}).get("en", {}).get("value", ""))
    coord = None
    c = ent.get("claims", {}).get("P625")
    if c:
        v = c[0]["mainsnak"].get("datavalue", {}).get("value", {})
        coord = (v.get("latitude"), v.get("longitude"))
    print(q, lbl, "|", desc, "| coord:", coord)
    time.sleep(0.3)
