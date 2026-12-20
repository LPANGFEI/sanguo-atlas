# -*- coding: utf-8 -*-
import json, subprocess, sys, collections

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

def load(fn):
    return json.load(open(fn, encoding="utf-8"))

def prev_geo(fn):
    out = subprocess.run(["git", "show", "81b123a:" + fn], capture_output=True, check=True)
    return json.loads(out.stdout.decode("utf-8"))

cur = {}
for fn in ("data/sites.geojson", "data/tombs.geojson"):
    for f in load(fn)["features"]:
        cur[f["properties"]["id"]] = (fn, f["properties"])

prev = {}
for fn in ("data/sites.geojson", "data/tombs.geojson"):
    for f in prev_geo(fn)["features"]:
        prev[f["properties"]["id"]] = (fn, f["properties"])

print("prev", len(prev), "cur", len(cur))
removed = sorted(set(prev) - set(cur))
added = sorted(set(cur) - set(prev))
print("removed", len(removed), "added", len(added))

# 按文件分
rem_sites = [i for i in removed if prev[i][0] == "data/sites.geojson"]
rem_tombs = [i for i in removed if prev[i][0] == "data/tombs.geojson"]
add_sites = [i for i in added if cur[i][0] == "data/sites.geojson"]
add_tombs = [i for i in added if cur[i][0] == "data/tombs.geojson"]
print("removed sites/tombs:", len(rem_sites), len(rem_tombs), "| added sites/tombs:", len(add_sites), len(add_tombs))

# 省级分布
prov = collections.Counter(prev[i][1].get("province", "?") for i in removed)
print("removed by province:", dict(prov.most_common()))

# tier 分布
tier = collections.Counter(prev[i][1].get("tier") for i in removed)
print("removed by tier:", dict(tier))
# prev 各省数量 vs cur 各省数量
for p in sorted(set([v[1].get("province", "?") for v in prev.values()] + [v[1].get("province", "?") for v in cur.values()])):
    a = sum(1 for v in prev.values() if v[1].get("province") == p)
    b = sum(1 for v in cur.values() if v[1].get("province") == p)
    if a != b:
        print("  province delta %s: %d -> %d (%+d)" % (p, a, b, b - a))

# 输出 98 条精简清单到文件
lines = []
for n, i in enumerate(removed, 1):
    fn, p = prev[i]
    lines.append("### %d. %s | %s | %s | %s | t%s | %s%s%s" % (
        n, i, p.get("name"), fn.replace("data/", ""), p.get("category"), p.get("tier"),
        p.get("province", ""), p.get("city", ""), p.get("county", "")))
    lines.append("- honors: %s" % " ; ".join(p.get("honors", [])))
    lines.append("- entity: %s | evid: %s | coord: %s | year: %s" % (
        p.get("entity_nature"), p.get("evidence_level"), p.get("coord_status"), p.get("year", "")))
    lines.append("- summary: %s" % p.get("summary", ""))
    lines.append("- ds: %s" % " ; ".join(p.get("data_sources", [])))
    lines.append("")
open(".cache/audit98_removed.txt", "w", encoding="utf-8", newline="\n").write("\n".join(lines))
open(".cache/audit98_removed_ids.json", "w", encoding="utf-8", newline="\n").write(
    json.dumps(removed, ensure_ascii=False, indent=2))
print("wrote .cache/audit98_removed.txt lines", len(lines))

# honors 粗分类
def cls(p):
    h = " ".join(p.get("honors", []))
    if "全国重点" in h or "国保" in h:
        return "国保?"
    if "省级" in h or "省保" in h:
        return "省保?"
    if "市" in h or "县" in h or "区" in h:
        return "市县?"
    return "无?"
c = collections.Counter(cls(prev[i][1]) for i in removed)
print("honors coarse:", dict(c))
for i in removed:
    p = prev[i][1]
    if cls(p) in ("国保?", "省保?"):
        print("  CHECK", i, p.get("name"), "|", " ; ".join(p.get("honors", [])))
