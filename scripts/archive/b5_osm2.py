# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, subprocess, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def out(*a):
    print(*a, flush=True)

out("==== PHOTON BIASED ====")
qs = [("武圣宫", 30.272, 109.483), ("关帝庙", 30.272, 109.483), ("六角亭", 30.272, 109.483),
      ("蔡文姬", 34.175, 109.30), ("蔡文姬纪念馆", 34.175, 109.30), ("蔡王村", 34.175, 109.30),
      ("三里镇", 34.16, 109.32), ("三结义庙", 36.236, 111.55), ("北马驹", 36.236, 111.55),
      ("古县遗址", 31.375, 119.464), ("永平小学", 31.375, 119.464)]
for q, lat, lon in qs:
    u = ("https://photon.komoot.io/api/?q=" + urllib.parse.quote(q)
         + f"&lat={lat}&lon={lon}&limit=6&lang=default")
    try:
        req = urllib.request.Request(u, headers=UA)
        with urllib.request.urlopen(req, timeout=15) as r:
            d = json.loads(r.read().decode("utf-8"))
    except Exception as e:
        out(f"[{q}] ERR {e}"); continue
    out(f"=== [{q}] @({lat},{lon})")
    for f in d.get("features", []):
        p = f.get("properties", {}); c = f["geometry"]["coordinates"]
        out(f"  {p.get('osm_type')}{p.get('osm_id')} | {p.get('name','')} | {p.get('osm_key')}={p.get('osm_value')} | {p.get('street','')} {p.get('district','')} {p.get('city','')} {p.get('county','')} | {c[1]:.6f},{c[0]:.6f}")
    time.sleep(0.3)

out("\n==== OVERPASS MIRRORS ====")
EPS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]
queries = [
    ("ENSHI", '[out:json][timeout:25];nwr(around:3000,30.272,109.483)["name"~"武圣宫|关帝|城乡"];out center tags;'),
    ("LANTAI", '[out:json][timeout:25];nwr(around:6000,34.175,109.30)["name"~"蔡文姬|蔡王|文姬"];out center tags;'),
    ("BEIMAJU", '[out:json][timeout:25];nwr(around:1500,36.236,111.55)["name"~"三结义|三义"];out center tags;'),
    ("GUXIAN", '[out:json][timeout:25];nwr(around:3000,31.375,119.464)["name"~"古县|永平"];out center tags;'),
]
for label, q in queries:
    done = False
    for ep in EPS:
        try:
            r = subprocess.run(["curl", "-s", "-m", "35", "-A", "san-guo-map-research/1.0",
                                "-G", "--data-urlencode", "data=" + q, ep],
                               capture_output=True, timeout=45).stdout.decode("utf-8", "replace")
            d = json.loads(r)
            out(f"=== {label} [{ep.split('/')[2]}]")
            els = d.get("elements", [])
            if not els:
                out("  (none)")
            for el in els[:25]:
                t = el.get("tags", {})
                lat = el.get("lat") or (el.get("center") or {}).get("lat")
                lon = el.get("lon") or (el.get("center") or {}).get("lon")
                keys = {k: v for k, v in t.items() if k in ("name", "amenity", "tourism", "historic", "building", "place", "religion", "highway")}
                out(f"  {el['type']} {el['id']} | {keys} | {lat},{lon}")
            done = True
            break
        except Exception as e:
            out(f"  [{ep.split('/')[2]}] fail: {str(e)[:60]}")
    if not done:
        out(f"=== {label}: ALL FAILED")
