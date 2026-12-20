# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:
        return {"__error__": str(e)}

print("######## WIKI PAGES ########")
pages = ["北马驹三结义庙", "仙鹤观六朝墓地", "溧阳古县遗址", "古县遗址", "武圣宫", "襄阳市博物馆",
         "蔡文姬墓", "蔡文姬纪念馆", "天水市博物馆", "伏羲庙", "洪洞县各级文物保护单位列表"]
for t in pages:
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(t, safe="")
    d = get(u)
    print(f"\n=== PAGE [{t}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); time.sleep(1); continue
    src = d.get("source", "")
    print("  title:", d.get("title"), "| len:", len(src))
    print(src[:2500])
    time.sleep(0.8)

print("\n######## WIKIDATA SEARCH ########")
names = ["仙鹤观六朝墓地", "北马驹三结义庙", "溧阳古县遗址", "古县遗址", "武圣宫", "恩施武圣宫",
         "襄阳市博物馆", "蔡文姬墓", "蔡文姬纪念馆", "天水市博物馆", "伏羲庙"]
for n in names:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=4")
    d = None
    for attempt in range(4):
        d = get(u)
        if "__error__" not in d and d.get("search") is not None:
            break
        time.sleep(3)
    print(f"[{n}]")
    if not d or "__error__" in d:
        print("  ERR", d); continue
    for h in d.get("search", []):
        print("  ", h["id"], "|", h.get("label", ""), "|", h.get("description", ""))
    time.sleep(2)

print("\n######## PHOTON ########")
queries = ["北马驹村", "北马驹 洪洞", "仙鹤观 南京", "仙鹤门 南京", "仙鹤山 南京",
           "古县村 溧阳", "古县街道 溧阳", "武圣宫 恩施", "城乡街 恩施",
           "襄阳市博物馆", "蔡王村 蓝田", "蔡文姬墓", "蔡文姬纪念馆", "伏羲庙 天水", "天水市博物馆"]
for q in queries:
    u = "https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=5&lang=default"
    d = get(u)
    print(f"=== [{q}]")
    if "__error__" in d:
        print("  ERR", d["__error__"]); continue
    for f in d.get("features", []):
        p = f.get("properties", {})
        c = f["geometry"]["coordinates"]
        print(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} {p.get('state','')} | {c[1]:.6f},{c[0]:.6f}")
    time.sleep(0.5)
