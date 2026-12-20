# -*- coding: utf-8 -*-
import json, sys, subprocess, time

sys.stdout.reconfigure(encoding="utf-8")
EP = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"

def run(label, q, limit=40):
    print(f"=== {label}")
    for attempt in range(3):
        try:
            out = subprocess.run(["curl", "-s", "-m", "60", "-G", "--data-urlencode", "data=" + q, EP],
                                 capture_output=True, timeout=80).stdout.decode("utf-8", "replace")
            d = json.loads(out)
            break
        except Exception as e:
            print("  retry", attempt, str(e)[:80], "|", out[:120].replace("\n", " "))
            time.sleep(3)
    else:
        print("  FAILED"); return
    els = d.get("elements", [])
    if not els:
        print("  (none)"); return
    for el in els[:limit]:
        t = el.get("tags", {})
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lon = el.get("lon") or (el.get("center") or {}).get("lon")
        name = t.get("name", "")
        keys = {k: v for k, v in t.items() if k in ("amenity", "tourism", "historic", "building", "religion", "place", "highway", "leisure")}
        print(f"  {el['type']} {el['id']} | {name} | {keys} | {lat},{lon}")
        if name and ("关" in name or "姜" in name or "墓" in name or "庙" in name or "寺" in name):
            print("     tags:", json.dumps(t, ensure_ascii=False)[:500])

# Batang: separate simple queries
run("BATANG place_of_worship", '[out:json][timeout:30];nwr(around:5000,30.0066,99.1085)["amenity"="place_of_worship"];out center tags;', 30)
run("BATANG historic", '[out:json][timeout:30];nwr(around:5000,30.0066,99.1085)["historic"];out center tags;', 30)
run("BATANG name 关", '[out:json][timeout:30];nwr(around:8000,30.0066,99.1085)["name"~"关|庙|会馆"];out center tags;', 30)

# Ganluo: find center by photon first (hardcode approx 28.9667,102.7667 then check)
run("GANLUO place_of_worship", '[out:json][timeout:30];nwr(around:6000,28.9667,102.7667)["amenity"="place_of_worship"];out center tags;', 30)
run("GANLUO name 关|庙", '[out:json][timeout:30];nwr(around:8000,28.9667,102.7667)["name"~"关|庙"];out center tags;', 30)

# worldwide 姜维墓 / 姜维祠
run("WORLD 姜维墓", '[out:json][timeout:50];nwr["name"~"姜维"];out center tags;', 40)
