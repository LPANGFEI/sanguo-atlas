# -*- coding: utf-8 -*-
import subprocess, sys, re, os

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
os.makedirs(".cache/b5pages", exist_ok=True)

urls = {
    "wushenggong_tcmap": "http://www.tcmap.com.cn/landscape/65/enshiwushenggong.html",
    "wushenggong_list": "http://wap.tcmap.com.cn/view/wenwu/gi3w2448_list.html",
    "beimaju_tcmap": "http://wap.tcmap.com.cn/view/wenwu/gi3w1362_list.html",
    "enshi_gucheng": "http://wl.ezhou.gov.cn/ezwyl/contents/322/3459.html",
    "caiwenji_dswenhua": "https://m.dswenhua.com/landscape/ODg0MzE=.html",
    "caiwenji_sogou": "https://www.sohu.com/a/604445396_121124431",
    "xiangyang_wlj": "http://wlj.xiangyang.gov.cn/zxzx/tpxw/202505/t20250519_3812066.shtml",
    "xiangyang_new": "https://www.xyrx.com/thread-8764-1-1.html",
    "tianshui_ce": "http://www.ce.cn/culture/gd/202011/26/t20201126_36052344.shtml",
    "tianshui_gscn": "http://gansu.gscn.com.cn/system/2020/01/02/012297177.shtml",
    "tianshui_people": "http://paper.people.com.cn/rmrbhwb/html/2016-04/09/content_1669139.htm",
    "xymuseum": "http://www.xymuseum.cn/",
}

for name, url in urls.items():
    p = f".cache/b5pages/{name}.html"
    subprocess.run(["curl", "-s", "-L", "-m", "30", "-A",
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
                    url, "-o", p], timeout=45)
    size = os.path.getsize(p) if os.path.exists(p) else 0
    print(f"\n######## {name} ({size} bytes)")
    if not size:
        continue
    raw = open(p, "rb").read()
    txt = None
    m = re.search(rb'charset=["\']?([A-Za-z0-9_-]+)', raw[:3000])
    enc = (m.group(1).decode("ascii", "ignore").lower() if m else "")
    for cand in ([enc] if enc else []) + ["utf-8", "gb18030"]:
        try:
            txt = raw.decode(cand)
            break
        except Exception:
            continue
    if txt is None:
        txt = raw.decode("utf-8", "replace")
    txt = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", txt, flags=re.I)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"&nbsp;|&#160;", " ", txt)
    txt = re.sub(r"\s+", " ", txt)
    print(txt[:1800])
