# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            err = str(e)
            if "429" in err:
                time.sleep(5); continue
            return {"__error__": err}
    return {"__error__": err}

qids = ["Q21017395", "Q18436681", "Q117350182", "Q21018059", "Q21018375", "Q21018418"]
print("==== WIKIDATA COORDS ====")
for q in qids:
    u = f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={q}&props=labels|claims|descriptions|sitelinks&languages=zh|en&format=json"
    d = get(u)
    if "__error__" in d:
        print(q, "ERR", d["__error__"]); time.sleep(2); continue
    ent = d.get("entities", {}).get(q, {})
    lbl = ent.get("labels", {}).get("zh", {}).get("value", "")
    desc = ent.get("descriptions", {}).get("zh", {}).get("value", ent.get("descriptions", {}).get("en", {}).get("value", ""))
    c = ent.get("claims", {}).get("P625")
    coord = None
    if c:
        v = c[0]["mainsnak"].get("datavalue", {}).get("value", {})
        coord = (v.get("latitude"), v.get("longitude"))
    sl = ent.get("sitelinks", {})
    wiki = sl.get("zhwiki", {}).get("title") or sl.get("enwiki", {}).get("title") or ""
    print(q, lbl, "|", desc, "| coord:", coord, "| wiki:", wiki)
    time.sleep(2.0)

print("==== WIKIDATA SEARCH (remaining) ====")
for n in ["甘洛关帝庙", "营盘山得胜营遗址", "营盘山得胜营", "四川博物院", "成都博物馆", "芦山姜维墓", "金堂关圣宫", "巴塘关帝庙"]:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=4")
    d = get(u)
    if "__error__" in d:
        print(n, "ERR", d["__error__"]); time.sleep(4); continue
    print(f"[{n}]")
    for h in d.get("search", []):
        print("  ", h["id"], h.get("label", ""), "|", h.get("description", ""))
    time.sleep(2.0)
