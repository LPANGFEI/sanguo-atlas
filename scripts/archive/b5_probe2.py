# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=25, tries=4, pause=3.0):
    for i in range(tries):
        req = urllib.request.Request(url, headers=UA)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            err = str(e)
            time.sleep(pause)
    return {"__error__": err}

def wikidata_q(qid):
    u = (f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={qid}"
         "&props=labels|claims|descriptions|sitelinks&languages=zh|en&format=json")
    d = get(u)
    if "__error__" in d or "entities" not in d:
        return f"{qid} ERR {d.get('__error__')}"
    e = d["entities"][qid]
    lbl = e.get("labels", {}).get("zh", {}).get("value", "")
    desc = e.get("descriptions", {}).get("zh", {}).get("value",
           e.get("descriptions", {}).get("en", {}).get("value", ""))
    c = e.get("claims", {}).get("P625")
    coord = None
    if c:
        v = c[0]["mainsnak"].get("datavalue", {}).get("value", {})
        coord = (v.get("latitude"), v.get("longitude"))
    sl = e.get("sitelinks", {})
    return f"{qid} | {lbl} | {coord} | zhwiki:{sl.get('zhwiki', {}).get('title')} | {desc}"

print("==== WIKIDATA ENTITIES ====")
for q in ["Q142544268", "Q17062816", "Q48886575", "Q10885321"]:
    print(wikidata_q(q)); time.sleep(2.5)

print("\n==== WIKIDATA SEARCH (retry throttled) ====")
for n in ["仙鹤观六朝墓地", "溧阳古县遗址", "武圣宫 恩施", "蔡文姬墓", "蔡文姬纪念馆", "恩施武圣宫"]:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=4")
    d = get(u)
    print(f"[{n}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); time.sleep(3); continue
    for h in d.get("search", []):
        print("  ", h["id"], "|", h.get("label", ""), "|", h.get("description", ""))
    time.sleep(2.5)

print("\n==== WIKI SEARCH (list pages) ====")
for kw in ["第九批江苏省文物保护单位", "江苏省文物保护单位", "湖北省第四批文物保护单位", "第二批陕西省文物保护单位", "陕西省文物保护单位", "恩施市各级文物保护单位", "恩施州文物保护单位", "伏羲庙 (天水)", "襄阳市博物馆", "仙鹤观"]:
    u = ("https://zh.wikipedia.org/w/api.php?action=query&list=search&srsearch="
         + urllib.parse.quote(kw) + "&srlimit=5&format=json")
    d = get(u)
    print(f"[{kw}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); time.sleep(2); continue
    for h in d.get("query", {}).get("search", []):
        print("  ", h["title"])
    time.sleep(1.2)

print("\n==== PHOTON MORE ====")
queries = ["六角亭 恩施", "恩施市 关帝庙", "恩施 老城", "三里镇 蓝田", "蓝田县 蔡文姬",
           "蔡王村", "古县村 常州", "永平 溧阳", "伏羲庙 秦州", "昭明台 襄阳"]
for q in queries:
    u = "https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=5&lang=default"
    d = get(u, tries=2, pause=1.0)
    print(f"=== [{q}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); continue
    for f in d.get("features", []):
        p = f.get("properties", {})
        c = f["geometry"]["coordinates"]
        print(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} {p.get('state','')} | {c[1]:.6f},{c[0]:.6f}")
    time.sleep(0.5)

print("\n==== COMMONS SEARCH ====")
for kw in ["蔡文姬墓", "蔡文姬纪念馆", "仙鹤观六朝墓地", "武圣宫 恩施", "溧阳 古县遗址", "北马驹三结义庙"]:
    u = ("https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch="
         + urllib.parse.quote(kw) + "&srlimit=5&format=json")
    d = get(u, tries=2, pause=1.0)
    print(f"[{kw}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); continue
    for h in d.get("query", {}).get("search", []):
        print("  ", h["title"])
    time.sleep(0.5)
