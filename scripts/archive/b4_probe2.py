# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

def curl_json(url, timeout=25):
    try:
        out = subprocess.run(["curl", "-s", "-m", str(timeout), "-A", "san-guo-map-research/1.0", url],
                             capture_output=True, timeout=timeout + 10).stdout.decode("utf-8", "replace")
        return json.loads(out)
    except Exception:
        return None

print("==== QID DETAILS ====")
for q in ["Q133309341", "Q15913014", "Q11632932", "Q142542727", "Q133309379"]:
    u = f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={q}&props=labels|claims|descriptions|sitelinks&languages=zh|en&format=json"
    d = curl_json(u)
    if not d or "entities" not in d:
        print(q, "ERR"); time.sleep(2); continue
    e = d["entities"][q]
    lbl = e.get("labels", {}).get("zh", {}).get("value", "")
    desc = e.get("descriptions", {}).get("zh", {}).get("value", e.get("descriptions", {}).get("en", {}).get("value", ""))
    c = e.get("claims", {}).get("P625")
    coord = None
    if c:
        v = c[0]["mainsnak"].get("datavalue", {}).get("value", {})
        coord = (v.get("latitude"), v.get("longitude"))
    sl = e.get("sitelinks", {})
    print(q, lbl, "|", coord, "| zhwiki:", sl.get("zhwiki", {}).get("title"), "| desc:", desc)
    time.sleep(2)

print("==== WIKIDATA SEARCH RETRY ====")
for n in ["渡头古城遗址", "渡头古城", "盐山武庙", "盐山武庙大殿", "夏源南堡关帝庙", "夏源关帝庙",
          "娄村三义庙", "娄村三义庙大殿", "古皮城遗址", "古皮城", "花戏楼", "亳州花戏楼", "宋山古墓"]:
    u = ("https://www.wikidata.org/w/api.php?action=wbsearchentities&search="
         + urllib.parse.quote(n) + "&language=zh&uselang=zh&format=json&limit=3")
    d = curl_json(u)
    if not d:
        print(f"[{n}] ERR"); time.sleep(3); continue
    print(f"[{n}]")
    for h in d.get("search", []):
        print("  ", h["id"], "|", h.get("label", ""), "|", h.get("description", ""))
    time.sleep(2)
