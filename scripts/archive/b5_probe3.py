# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=12, tries=2, pause=1.5):
    err = ""
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            err = str(e)
            time.sleep(pause)
    return {"__error__": err}

def out(*a):
    print(*a, flush=True)

out("==== WIKI PAGE SOURCES ====")
for t in ["陕西省文物保护单位", "湖北省文物保护单位", "江苏省文物保护单位", "山西省文物保护单位"]:
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(t, safe="")
    d = get(u)
    if "__error__" in d:
        out(f"[{t}] ERR {d['__error__']}")
        continue
    src = d.get("source", "")
    out(f"[{t}] len={len(src)}")
    for kw in ["蔡文姬", "武圣宫", "北马驹", "古县遗址", "仙鹤观", "第二批"]:
        i = src.find(kw)
        if i >= 0:
            out(f"  <{kw}> ...{src[max(0, i-200):i+260].replace(chr(10),' ')}")
    time.sleep(0.5)

out("\n==== WIKIDATA ====")
for q in ["Q142544268", "Q17062816", "Q48886575", "Q10885321"]:
    u = (f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={q}"
         "&props=labels|claims|descriptions&languages=zh|en&format=json")
    d = get(u)
    if "__error__" in d or "entities" not in d:
        out(q, "ERR", d.get("__error__")); continue
    e = d["entities"][q]
    lbl = e.get("labels", {}).get("zh", {}).get("value", "")
    c = e.get("claims", {}).get("P625")
    coord = None
    if c:
        v = c[0]["mainsnak"].get("datavalue", {}).get("value", {})
        coord = (v.get("latitude"), v.get("longitude"))
    out(q, "|", lbl, "|", coord)
    time.sleep(1.2)

out("\n==== PHOTON ====")
for q in ["六角亭 恩施", "恩施市 关帝庙", "恩施 武圣宫", "城乡街 恩施", "三里镇 蓝田", "蓝田县 三里镇",
          "蔡王村", "文姬路 蓝田", "蓝田 蔡文姬", "永平小学 溧阳", "古县 溧阳", "古县村 溧阳"]:
    u = "https://photon.komoot.io/api/?q=" + urllib.parse.quote(q) + "&limit=5"
    d = get(u)
    out(f"=== [{q}]")
    if "__error__" in d:
        out("  ERR", d["__error__"]); continue
    for f in d.get("features", []):
        p = f.get("properties", {}); c = f["geometry"]["coordinates"]
        out(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} | {c[1]:.6f},{c[0]:.6f}")
    time.sleep(0.3)

out("\n==== COMMONS GEOSEARCH ====")
geo = [("caiwenji", 34.16, 109.32, 9000), ("enshi", 30.272, 109.483, 4000),
       ("guxian", 31.375, 119.464, 3500), ("xianheguan", 32.103, 118.899, 600),
       ("beimaju", 36.236, 111.550, 800), ("xiangyang_new", 31.994, 112.163, 600)]
for label, lat, lon, rad in geo:
    u = ("https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gscoord="
         f"{lat}%7C{lon}&gsradius={rad}&gslimit=20&gsnamespace=6&format=json")
    d = get(u)
    out(f"--- {label} ({lat},{lon} r={rad})")
    if "__error__" in d:
        out("  ERR", d["__error__"]); continue
    for g in d.get("query", {}).get("geosearch", []):
        out(f"  {g['title']} | {g['lat']:.6f},{g['lon']:.6f} | {g.get('dist',0):.0f}m")
    time.sleep(0.3)

out("\n==== WIKI SEARCH ====")
for kw in ["蔡文姬墓", "恩施 武圣宫", "溧阳 古县遗址", "仙鹤观六朝墓地", "北马驹三结义庙"]:
    u = ("https://zh.wikipedia.org/w/api.php?action=query&list=search&srsearch="
         + urllib.parse.quote(kw) + "&srlimit=6&format=json")
    d = get(u)
    out(f"[{kw}]")
    if "__error__" in d:
        out("  ERR", d["__error__"]); continue
    for h in d.get("query", {}).get("search", []):
        out("  ", h["title"])
    time.sleep(0.5)
