# -*- coding: utf-8 -*-
import json, sys, urllib.parse, subprocess, re

sys.stdout.reconfigure(encoding="utf-8")

def get_source(title):
    u = "https://api.wikimedia.org/core/v1/wikipedia/zh/page/" + urllib.parse.quote(title)
    out = subprocess.run(["curl", "-s", "-m", "30", "-A", "san-guo-map-research/1.0", u], capture_output=True, timeout=40).stdout.decode("utf-8", "replace")
    try:
        d = json.loads(out)
    except Exception:
        return None
    return d.get("source")

def show_hits(title, src, kws, ctx=260):
    print(f"===== {title} (len {len(src) if src else 0})")
    if not src:
        print("  (no source)"); return
    for kw in kws:
        for m in re.finditer(re.escape(kw), src):
            s = max(0, m.start() - ctx); e = min(len(src), m.end() + ctx)
            print(f"  --[{kw}]-- " + src[s:e].replace("\n", " | "))
            break

def grab_coords(title):
    src = get_source(title)
    print(f"===== {title} (len {len(src) if src else 0})")
    if not src:
        print("  (no source)"); return
    # print coord lines at end of wikitext
    tail = src[-6000:]
    for line in tail.splitlines():
        if re.search(r"left|right|lat|lon|coord|°|N|E", line):
            print("  ", line[:300])

pages = [
    ("第七批四川省文物保护单位", ["姜维墓", "关圣宫", "巴塘", "关帝庙"]),
    ("第八批四川省文物保护单位", ["绵竹关帝庙", "双凤武庙", "飞龙武庙"]),
    ("第九批四川省文物保护单位", ["甘洛关帝庙", "营盘山得胜营", "关帝庙", "得胜营"]),
    ("自贡桓侯宫", ["坐标", "coord", "桓侯宫"]),
    ("綿竹關帝廟", ["coord", "坐标", "始建于", "剑南"]),
    ("雙鳳武廟", ["coord", "坐标", "清", "双凤"]),
    ("飛龍武廟", ["coord", "坐标", "乾隆", "飞龙"]),
    ("城壩遺址", ["coord", "坐标", "宕渠", "国保", "第六批"]),
    ("四川博物院", ["coord", "坐标", "一级", "1941", "秦汉", "三国"]),
    ("成都博物馆", ["coord", "坐标", "一级", "三国", "蜀汉", "2016"]),
    ("资中文庙和武庙", ["coord", "坐标", "国保", "第六批", "武庙"]),
    ("芦山姜维墓", ["coord", "坐标", "龙尾", "胆"]),
]
for t, kws in pages:
    src = get_source(t)
    if src is None:
        print(f"===== {t} FETCH FAIL"); continue
    if "四川省文物保护单位" in t and ("批" in t):
        show_hits(t, src, kws)
    else:
        show_hits(t, src, kws, 400)
