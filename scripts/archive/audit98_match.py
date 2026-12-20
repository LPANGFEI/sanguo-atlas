# -*- coding: utf-8 -*-
import json, subprocess, sys, collections, glob, os, re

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

ledgers = {}
for fn in glob.glob("data/candidates/*.json"):
    prov = os.path.basename(fn).replace(".json", "")
    ledgers[prov] = load(fn)["candidates"]

def core(name):
    return re.split(r"[（(]", name)[0].strip()

# exact phrase stats
PHRASE = "收录口径收紧（2026-12-19：只收国保/省保及国家一级博物馆），移出正式数据"
ph = []
for prov, cs in ledgers.items():
    for c in cs:
        if PHRASE in c.get("note", ""):
            ph.append((prov, c["name"], c["status"]))
print("exact phrase count:", len(ph))
non_ab = [x for x in ph if x[2] != "放弃"]
print("phrase but not 放弃:", non_ab)
# which phrase entries are NOT among removed 98
rem_cores = collections.defaultdict(list)
for i in removed:
    p = prev[i][1]
    rem_cores[p.get("province", "").rstrip("省市")].append((i, p["name"], core(p["name"])))
extra = []
for prov, name, st in ph:
    hit = False
    for i, rn, rc in rem_cores.get(prov, []):
        if name == rn or core(name) == rc or rc in name or core(name) in rn:
            hit = True
            break
    if not hit:
        extra.append((prov, name, st))
print("phrase entries not matching removed 98 (by name):", len(extra))
for x in extra:
    print("  EXTRA", x)

# match each removed to ledger candidate (same province)
print()
unmatched = []
multi = []
match_kind = collections.Counter()
for i in removed:
    p = prev[i][1]
    prov = p.get("province", "").rstrip("省市")
    rc = core(p["name"])
    cands = ledgers.get(prov, [])
    # 1 exact name
    m = [c for c in cands if c["name"] == p["name"]]
    kind = "exact"
    if not m:
        m = [c for c in cands if core(c["name"]) == rc]
        kind = "core"
    if not m:
        m = [c for c in cands if (rc in c["name"] or core(c["name"]) in p["name"])]
        kind = "substr"
    m2 = [c for c in m if c.get("status") == "放弃"]
    if m2:
        m = m2
    if not m:
        unmatched.append((i, p["name"], prov))
        continue
    if len(m) > 1:
        multi.append((i, p["name"], [c["name"] for c in m]))
    c = m[0]
    match_kind[kind] += 1
    if c.get("status") != "放弃":
        print("  STATUS!", i, p["name"], c["status"])
    if PHRASE not in c.get("note", ""):
        print("  NOTE-MISSING", i, p["name"], "|", c.get("note", "")[:80])
print("match kinds:", dict(match_kind))
print("unmatched removed:", len(unmatched))
for x in unmatched:
    print("  UNMATCHED", x)
print("multi matches:", len(multi))
for x in multi:
    print("  MULTI", x)

# 放弃 note check for all 98 via province counts (complement)
print()
print("=== 放弃 entries total ===")
tot_ab = sum(1 for cs in ledgers.values() for c in cs if c.get("status") == "放弃")
print("放弃 total:", tot_ab, "期望 432 = 334(历史放弃) + 98(收紧移出)")
# 放弃 without 收紧 phrase = older 放弃
no_ph = [(prov, c["name"]) for prov, cs in ledgers.items() for c in cs if c.get("status") == "放弃" and PHRASE not in c.get("note", "")]
print("放弃 without 收紧 phrase:", len(no_ph))
# any non-放弃 entry mentioning 收紧 in note?
odd = [(prov, c["name"], c["status"]) for prov, cs in ledgers.items() for c in cs if c.get("status") != "放弃" and "收紧" in c.get("note", "")]
print("non-放弃 entries mentioning 收紧:", odd)

# check other 收紧 mentions in 放弃 notes (not exact phrase)
other_ph = [(prov, c["name"], c.get("note", "")) for prov, cs in ledgers.items() for c in cs if c.get("status") == "放弃" and "收紧" in c.get("note", "") and PHRASE not in c.get("note", "")]
print("放弃 with 收紧 but different phrasing:", len(other_ph))
for x in other_ph[:10]:
    print("  OTHER", x[0], x[1], "|", x[2][-100:])

# retained 一级馆 no-wenbao check
print()
for i in ("js-nanjing-liuchao", "hubei-ezhou-bowuguan", "hn-changsha-jiandubowuguan"):
    fn, p = cur[i]
    print("KEEP", i, p["name"], "| honors:", " ; ".join(p.get("honors", [])))
