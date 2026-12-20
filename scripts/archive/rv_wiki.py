# -*- coding: utf-8 -*-
import json, sys, urllib.parse, urllib.request, time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
UA = {"User-Agent": "san-guo-map-research/1.0 (heritage verification)"}

def get(url, timeout=15, tries=2, pause=1.5):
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

pages = ["坡街关王庙大殿", "轵城关帝庙", "新乡关帝庙", "甘洛关帝庙", "谷朗墓", "吴九真太守谷朗碑",
         "芦山姜维墓", "周口关帝庙", "义勇武安王大殿", "通许曹植墓", "伏皇后墓", "洛阳博物馆",
         "洛阳古墓博物馆", "自贡桓侯宫", "资中文庙和武庙", "花戏楼", "城坝遗址"]
for t in pages:
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(t, safe="")
    d = get(u)
    print("\n=== [%s]" % t)
    if "__error__" in d:
        print("  ERR", d["__error__"]); continue
    s = d.get("source", "")
    print("  len", len(s))
    # strip refs/comments roughly
    import re
    s2 = re.sub(r"<ref[^>]*>[\s\S]*?</ref>|<ref[^>]*/>", "", s)
    print(s2[:1500].replace("\n", " ")[:1500])
    time.sleep(0.6)
