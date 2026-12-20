# -*- coding: utf-8 -*-
import json, subprocess, sys, collections, glob, os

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

removed = sorted(set(prev) - set(cur))

WB = ("文物保护单位", "重点文物保护单位")

def level(p):
    h = " ; ".join(p.get("honors", []))
    if any(k in h for k in WB):
        if "市" in h or "县" in h or "区" in h or "县级" in h:
            # 区分是否其实是省级/国家级
            if "省级" in h or "全国重点" in h:
                return "省国保?"
            return "市县级"
        return "其他文保?"
    return "无文保"

cnt = collections.Counter(level(prev[i][1]) for i in removed)
print("=== level classification ===")
print(dict(cnt))
print()
for i in removed:
    p = prev[i][1]
    lv = level(p)
    if lv in ("省国保?", "其他文保?"):
        print("  CHECK", i, p["name"], "|", " ; ".join(p.get("honors", [])))

print()
print("=== 市县级列表 honors ===")
for i in removed:
    p = prev[i][1]
    if level(p) == "市县级":
        print(" -", i, "|", p["name"], "|", " ; ".join(p.get("honors", [])))
print()
print("=== 无文保中 honors 非空（非文保荣誉）===")
for i in removed:
    p = prev[i][1]
    if level(p) == "无文保" and p.get("honors"):
        print(" -", i, "|", p["name"], "|", " ; ".join(p.get("honors", [])))

# ---- ledger audit ----
print()
print("=== ledger audit ===")
led = {}
for fn in glob.glob("data/candidates/*.json"):
    prov = os.path.basename(fn).replace(".json", "")
    d = load(fn)
    for c in d.get("candidates", []):
        c["_prov"] = prov
        led.setdefault(c.get("site_id"), []).append(c) if c.get("site_id") else None

# status counts
st = collections.Counter()
all_items = []
for fn in sorted(glob.glob("data/candidates/*.json")):
    d = load(fn)
    for c in d.get("candidates", []):
        st[c.get("status")] += 1
        all_items.append((fn, c))
print("ledger totals:", dict(st), "total", sum(st.values()))

# matched removed via site_id
matched_sid = {}
unmatched = []
for i in removed:
    cs = led.get(i, [])
    if cs:
        matched_sid[i] = cs
    else:
        unmatched.append(i)
print("removed matched by site_id:", len(matched_sid), "unmatched:", len(unmatched))
for i in unmatched:
    print("  UNMATCHED", i, prev[i][1]["name"], prev[i][1].get("province"))

# status of matched
st2 = collections.Counter()
for i, cs in matched_sid.items():
    for c in cs:
        st2[c.get("status")] += 1
print("matched removed candidates status:", dict(st2))

# note contains 收紧?
with_note = 0
without = []
for i, cs in matched_sid.items():
    c = cs[0]
    if "收紧" in c.get("note", ""):
        with_note += 1
    else:
        without.append((i, c.get("_prov"), prev[i][1]["name"], c.get("status"), c.get("note", "")[:60]))
print("removed candidates with 收紧 in note:", with_note, "without:", len(without))
for x in without:
    print("  NO-NOTE", x[0], "|", x[1], "|", x[2], "|", x[3], "|", x[4])

# per province: 放弃 total vs 收紧-containing
print()
print("=== per province 放弃 notes ===")
for fn in sorted(glob.glob("data/candidates/*.json")):
    prov = os.path.basename(fn).replace(".json", "")
    d = load(fn)
    ab = [c for c in d.get("candidates", []) if c.get("status") == "放弃"]
    y = sum(1 for c in ab if "收紧" in c.get("note", ""))
    if y:
        print("  %s: 放弃 %d, 含收紧 %d" % (prov, len(ab), y))

# site_id of 已入库 all exist in cur?
print()
missing_in_cur = []
for fn, c in all_items:
    if c.get("status") == "已入库":
        if c.get("site_id") not in cur:
            missing_in_cur.append((os.path.basename(fn), c.get("name"), c.get("site_id")))
print("已入库 candidates pointing to missing current entries:", len(missing_in_cur))
for x in missing_in_cur[:20]:
    print("  ", x)

# 放弃 entries carrying site_id of removed vs kept
ab_sid_cur = [c for fn, c in all_items if c.get("status") == "放弃" and c.get("site_id") in cur]
print("放弃 candidates whose site_id exists in current data:", len(ab_sid_cur))
for c in ab_sid_cur[:10]:
    print("  ", c.get("name"), c.get("site_id"))

# ---- nearby dangling check ----
print()
print("=== nearby references ===")
removed_names = {prev[i][1]["name"] for i in removed}
removed_ids = set(removed)
dangling = []
for i, (fn, p) in cur.items():
    for nb in p.get("nearby", []):
        s = nb if isinstance(nb, str) else json.dumps(nb, ensure_ascii=False)
        if any(n in s for n in removed_names) or any(rid in s for rid in removed_ids):
            dangling.append((i, p["name"], s))
print("current nearby referencing removed names/ids:", len(dangling))
for x in dangling[:20]:
    print("  ", x)

# count cleaned between prev and cur (common ids)
cleaned = 0
common = set(prev) & set(cur)
for i in common:
    pb = prev[i][1].get("nearby", [])
    cb = cur[i][1].get("nearby", [])
    for nb in pb:
        if nb not in cb:
            s = nb if isinstance(nb, str) else json.dumps(nb, ensure_ascii=False)
            if any(n in s for n in removed_names) or any(rid in s for rid in removed_ids):
                cleaned += 1
print("nearby refs to removed entries cleaned (prev->cur on kept entries):", cleaned)

# ---- retained 无文保 一级馆 ----
print()
print("=== retained no-heritage first-grade museums ===")
for key in ("南京六朝博物馆", "鄂州市博物馆", "长沙简牍博物馆"):
    hits = [i for i, (fn, p) in cur.items() if key in p["name"]]
    print(" ", key, hits)

# ---- provinces count prev vs cur ----
provs = sorted({p.get("province", "") for fn, p in prev.values()})
provs_c = sorted({p.get("province", "") for fn, p in cur.values()})
print()
print("province count prev/cur:", len(provs), len(provs_c))
print("prev-only:", set(provs) - set(provs_c), "cur-only:", set(provs_c) - set(provs))
