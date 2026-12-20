# -*- coding: utf-8 -*-
import json, sys, urllib.request, urllib.parse, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def fetch(url, timeout=40, ua=UA):
    try:
        req = urllib.request.Request(url, headers=ua)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read().decode("utf-8", "replace")
    except Exception as e:
        return "__ERR__ " + str(e)

def out(*a):
    print(*a, flush=True)

out("==== WIKIDATA Q15933911 ====")
u = ("https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q15933911"
     "&props=labels|claims|descriptions|sitelinks&languages=zh|en&format=json")
t = fetch(u)
try:
    d = json.loads(t)
    e = d["entities"]["Q15933911"]
    out("labels:", e.get("labels", {}).get("zh", {}).get("value"), e.get("labels", {}).get("en", {}).get("value"))
    c = e.get("claims", {}).get("P625")
    out("P625:", c[0]["mainsnak"]["datavalue"]["value"] if c else None)
    out("sitelinks:", {k: v["title"] for k, v in e.get("sitelinks", {}).items()})
except Exception as ex:
    out("ERR", ex, t[:200])

out("\n==== OSM API bbox scans ====")
boxes = [
    ("enshi_oldtown", 109.465, 30.255, 109.505, 30.295, ["武圣宫", "关帝", "城乡", "六角亭"]),
    ("lantian", 109.28, 34.145, 109.35, 34.205, ["蔡文姬", "蔡王", "文姬", "三里镇"]),
    ("beimaju", 111.525, 36.215, 111.58, 36.26, ["三结义", "三义", "北马驹", "龙马"]),
    ("guxian", 119.435, 31.345, 119.50, 31.40, ["古县", "永平"]),
    ("xianheguan", 118.885, 32.09, 118.915, 32.115, ["仙鹤", "高崧", "六朝", "墓"]),
]
for label, l, b, r, t_, kws in boxes:
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={l},{b},{r},{t_}"
    txt = fetch(url)
    if txt.startswith("__ERR__"):
        out(f"=== {label}: {txt[:160]}")
        continue
    out(f"=== {label}: {len(txt)} chars")
    # parse elements crudely
    import re
    for m in re.finditer(r"<(node|way|relation)\b([^>]*)>(.*?)</\1>|<(node|way|relation)\b([^>]*)/>", txt, flags=re.S):
        attrs = m.group(2) or m.group(5) or ""
        body = m.group(3) or ""
        joined = attrs + " " + body
        if any(k in joined for k in kws):
            idm = re.search(r'id="([^"]+)"', attrs)
            lat = re.search(r'lat="([^"]+)"', attrs)
            lon = re.search(r'lon="([^"]+)"', attrs)
            names = re.findall(r'k="([^"]+)" v="([^"]+)"', body)
            tagstr = " ".join(f"{k}={v}" for k, v in names if k in ("name", "place", "amenity", "tourism", "historic", "building", "highway", "boundary", "religion"))
            out(f"  {m.group(1) or m.group(4)} {idm.group(1) if idm else '?'} lat={lat.group(1) if lat else ''} lon={lon.group(1) if lon else ''} | {tagstr[:200]}")
    time.sleep(1.0)
