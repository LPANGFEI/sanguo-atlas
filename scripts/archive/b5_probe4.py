# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time, subprocess

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=15, tries=2, pause=2.0):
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

out("==== WIKIDATA SEARCH ====")
for n in ["仙鹤观六朝墓地", "仙鹤观", "蔡文姬墓", "武圣宫", "溧阳古县遗址", "古县遗址"]:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=5")
    d = get(u)
    out(f"[{n}]")
    if "__error__" in d:
        out("  ERR", d["__error__"]); continue
    for h in d.get("search", []):
        out("  ", h["id"], "|", h.get("label", ""), "|", h.get("description", ""))
    time.sleep(1.5)

out("\n==== COMMONS PHOTO GPS ====")
titles = ["File:Tomb of the Family of Gao Song in Xianheguan 2013-05.JPG"]
for t in titles:
    u = ("https://commons.wikimedia.org/w/api.php?action=query&titles="
         + urllib.parse.quote(t) + "&prop=coordinates|imageinfo&iiprop=extmetadata|url&format=json")
    d = get(u)
    out(t)
    if "__error__" in d:
        out("  ERR", d["__error__"]); continue
    for pid, page in d.get("query", {}).get("pages", {}).items():
        out("  coords:", page.get("coordinates"))
        em = (page.get("imageinfo") or [{}])[0].get("extmetadata", {})
        for k in ["GPSLatitude", "GPSLongitude", "DateTimeOriginal", "ImageDescription"]:
            if k in em:
                out("  ", k, "=", str(em[k].get("value"))[:160])

out("\n==== WIKISOURCE/OTHER PAGE: 湖北省第四批 ====")
for t in ["第四批湖北省文物保护单位", "湖北省第四批文物保护单位"]:
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(t, safe="")
    d = get(u)
    out(f"[{t}]", "ERR " + d.get("__error__", "") if "__error__" in d else f"len={len(d.get('source',''))}")
    if "source" in d:
        s = d["source"]
        i = s.find("武圣宫")
        out("  武圣宫 ctx:", s[max(0, i-200):i+200] if i >= 0 else "(not found)")
        out("  head:", s[:400])
    time.sleep(0.5)

out("\n==== OVERPASS SMALL QUERIES ====")
EP = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
def overpass(label, q):
    out(f"=== {label}")
    try:
        r = subprocess.run(["curl", "-s", "-m", "45", "-G", "--data-urlencode", "data=" + q, EP],
                           capture_output=True, timeout=60).stdout.decode("utf-8", "replace")
        d = json.loads(r)
    except Exception as e:
        out("  ERR", str(e)[:100], (r[:100] if 'r' in dir() else "")); return
    els = d.get("elements", [])
    if not els:
        out("  (none)"); return
    for el in els[:20]:
        t = el.get("tags", {})
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lon = el.get("lon") or (el.get("center") or {}).get("lon")
        keys = {k: v for k, v in t.items() if k in ("name", "amenity", "tourism", "historic", "building", "place", "religion", "highway", "leisure")}
        out(f"  {el['type']} {el['id']} | {keys} | {lat},{lon}")

overpass("ENSHI 武圣宫/关帝庙", '[out:json][timeout:30];nwr(around:3000,30.272,109.483)["name"~"武圣宫|关帝|城乡"];out center tags;')
overpass("LANTAI 蔡文姬", '[out:json][timeout:30];nwr(around:6000,34.175,109.30)["name"~"蔡文姬|蔡王|文姬"];out center tags;')
overpass("BEIMAJU 三结义", '[out:json][timeout:30];nwr(around:1500,36.236,111.550)["name"~"三结义|三义|北马驹"];out center tags;')
overpass("GUXIAN 古县/永平", '[out:json][timeout:30];nwr(around:3000,31.375,119.464)["name"~"古县|永平"];out center tags;')
overpass("XIANHEGUAN", '[out:json][timeout:30];nwr(around:800,32.1031,118.8993)["name"~"仙鹤观|高崧|六朝"];out center tags;')
