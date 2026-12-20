# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess, time

sys.stdout.reconfigure(encoding="utf-8")
UA = "san-guo-map-research/1.0"

def curl(url):
    return subprocess.run(["curl", "-s", "-m", "35", "-A", UA, url], capture_output=True, timeout=45).stdout.decode("utf-8", "replace")

def page(title):
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(title)
    out = curl(u)
    try:
        d = json.loads(out)
    except Exception:
        return None
    return d.get("source")

for t in ["巴塘關帝廟", "关帝庙 (甘洛县)", "关帝庙 (巴塘县)", "雙鳳武廟", "飛龍武廟", "資中武廟", "四川博物院", "成都博物馆"]:
    s = page(t)
    print(f"===== {t}:", ("len " + str(len(s))) if s else "FAIL")
    if s:
        print(s[:1500].replace("\n", " | "))
    time.sleep(1.2)

print("===== COMMONS SEARCH")
for q in ["巴塘关帝庙", "巴塘關帝廟", "芦山姜维墓", "姜维墓 芦山", "甘洛关帝庙", "营盘山得胜营"]:
    u = ("https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" + urllib.parse.quote(q)
         + "&gsrnamespace=6&gsrlimit=8&prop=coordinates|imageinfo&iiprop=url&format=json")
    try:
        d = json.loads(curl(u))
    except Exception:
        print(q, "FAIL"); continue
    pages = d.get("query", {}).get("pages", {})
    print(f"[{q}]", len(pages), "results")
    for pid, pg in pages.items():
        c = pg.get("coordinates")
        print("   ", pg.get("title"), "|", (c[0]["lat"], c[0]["lon"]) if c else "no-coord")
    time.sleep(1.0)
