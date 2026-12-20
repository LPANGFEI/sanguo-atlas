# -*- coding: utf-8 -*-
import json, os, shutil, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BACKUP = ".cache/audit-B-backup-20261220"
os.makedirs(BACKUP, exist_ok=True)
for f in ("data/candidates/贵州.json", "docs/00-生产线.md"):
    dst = os.path.join(BACKUP, f.replace("/", "__"))
    if not os.path.exists(dst):
        shutil.copy2(f, dst)

p = "data/candidates/贵州.json"
raw = open(p, "rb").read().decode("utf-8")
d = json.loads(raw)
assert json.dumps(d, ensure_ascii=False, indent=2) + "\n" == raw, "round-trip mismatch"

OLD = "2026-12-19 收录口径收紧（只收国保/省保及国家一级博物馆）：县级文物保护单位不再收录，由待核实转放弃；"
NEW = "收录口径收紧（2026-12-19：只收国保/省保及国家一级博物馆），由待核实转放弃（县级，未入正式数据）；"

hit = 0
for c in d["candidates"]:
    if c["name"] in ("贞丰孔明城遗址（者相古城）", "关索洞石刻"):
        assert c["status"] == "放弃"
        assert c["note"].startswith(OLD), c["name"] + " note prefix mismatch"
        c["note"] = NEW + c["note"][len(OLD):]
        hit += 1
assert hit == 2, hit

open(p, "w", encoding="utf-8", newline="\n").write(
    json.dumps(d, ensure_ascii=False, indent=2) + "\n")

line00 = (
    "- 2026-12-20 | 贵州候选账本 2 条县级收紧注记措辞统一（只改 note 措辞，不改状态与条数）："
    "贞丰孔明城遗址（者相古城）、关索洞石刻 的收紧说明由「2026-12-19 收录口径收紧（只收国保/省保及国家一级博物馆）：县级文物保护单位不再收录，由待核实转放弃」"
    "改为「收录口径收紧（2026-12-19：只收国保/省保及国家一级博物馆），由待核实转放弃（县级，未入正式数据）」，与 98 条移出注记同一句式（两条从未入正式数据，故不作「移出正式数据」）；"
    "数据 333 条、账本 765 条（已入库 333 / 待核实 0 / 放弃 432）不变，校验 0 错误 | "
    "`data/candidates/贵州.json`、本记录"
)
d0 = open("docs/00-生产线.md", encoding="utf-8").read()
if not d0.endswith("\n"):
    d0 += "\n"
assert "贵州候选账本 2 条县级收紧注记措辞统一" not in d0
open("docs/00-生产线.md", "w", encoding="utf-8", newline="\n").write(d0 + line00 + "\n")

print("B applied: 2 notes unified + docs/00 line appended")
