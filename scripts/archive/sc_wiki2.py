# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess, time

sys.stdout.reconfigure(encoding="utf-8")
UA = "san-guo-map-research/1.0"

def curl_json(url):
    out = subprocess.run(["curl", "-s", "-m", "40", "-A", UA, url], capture_output=True, timeout=50).stdout.decode("utf-8", "replace")
    try:
        return json.loads(out)
    except Exception:
        return {"__raw__": out[:200]}

print("=== WIKIDATA COORDS for new QIDs ===")
for q in ["Q21017465", "Q21018350", "Q21017539", "Q21018375", "Q21018418", "Q21018059"]:
    d = curl_json(f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={q}&props=labels|claims|descriptions|sitelinks&languages=zh|en&format=json")
    e = d.get("entities", {}).get(q)
    if not e:
        print(q, "ERR", str(d)[:200]); time.sleep(2); continue
    lbl = e.get("labels", {}).get("zh", {}).get("value", "")
    c = e.get("claims", {}).get("P625")
    coord = None
    if c:
        v = c[0]["mainsnak"].get("datavalue", {}).get("value", {})
        coord = (v.get("latitude"), v.get("longitude"))
    sl = e.get("sitelinks", {})
    print(q, lbl, "|", coord, "|", sl.get("zhwiki", {}).get("title"))
    time.sleep(2)

print("=== WIKISOURCE PAGES RETRY ===")
for title in ["第八批四川省文物保护单位", "第九批四川省文物保护单位", "綿竹關帝廟", "雙鳳武廟", "飛龍武廟", "自贡桓侯宫", "資中文廟和武廟", "資中文廟", "蘆山姜維墓"]:
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(title)
    d = curl_json(u)
    src = d.get("source")
    print(f"--- {title}:", "OK len " + str(len(src)) if src else "FAIL " + str(d)[:120])
    if src:
        open(".cache/wiki_" + title.replace("/", "_") + ".txt", "w", encoding="utf-8").write(src)
    time.sleep(1.5)
