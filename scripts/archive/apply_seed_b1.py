# -*- coding: utf-8 -*-
import json, os, shutil, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BACKUP = ".cache/seed-review-backup-20261220"
FILES = ["data/sites.geojson", "data/candidates/江苏.json", "docs/00-生产线.md", "docs/05-路线图.md"]
os.makedirs(BACKUP, exist_ok=True)
for f in FILES:
    dst = os.path.join(BACKUP, f.replace("/", "__"))
    if not os.path.exists(dst):
        shutil.copy2(f, dst)

def load_json(path):
    raw = open(path, "rb").read().decode("utf-8")
    d = json.loads(raw)
    assert json.dumps(d, ensure_ascii=False, indent=2) + "\n" == raw, "round-trip mismatch: " + path
    return d

def dump_json(path, d):
    open(path, "w", encoding="utf-8", newline="\n").write(
        json.dumps(d, ensure_ascii=False, indent=2) + "\n")

# ---- sites.geojson: B1 ----
sites = load_json("data/sites.geojson")
p = None
for f in sites["features"]:
    if f["properties"]["id"] == "js-lianyungang-shipengshanmoya":
        p = f["properties"]; break
assert p is not None
assert p["honors"] == ["江苏省文物保护单位（第三批，1982-03）"]
p["honors"] = ["江苏省文物保护单位（第三批，1982-03-25）"]
old = "江苏省文物保护单位（第三批，1982-03 公布；编号 248，石刻及其他，明清）"
new = "江苏省文物保护单位（第三批，1982-03-25 公布；编号 248，石刻及其他，明清）"
assert old in p["summary"]
p["summary"] = p["summary"].replace(old, new)
old_ds = "江苏省第三批省保名单（1982-03；维基百科·连云港市境内的江苏省文物保护单位列表序号 248，石刻及其他，明、清，海州区）"
new_ds = "江苏省第三批省保名单（1982-03-25；维基百科·石棚山摩崖题名石刻 infobox 登录 1982年3月25日 + 连云港市境内的江苏省文物保护单位列表序号 248，石刻及其他，明、清，海州区）"
idx = p["data_sources"].index(old_ds)
p["data_sources"][idx] = new_ds
p["data_sources"].append("2026-12-20 复审 B1：省保公布日期 1982-03 精确为 1982-03-25（维基百科条目 infobox 与连云港省保列表一致）")
dump_json("data/sites.geojson", sites)

# ---- 江苏.json candidate note ----
d = load_json("data/candidates/江苏.json")
c = next(x for x in d["candidates"] if x["name"] == "石棚山摩崖题名石刻")
old = "省保第三批 1982-03；"
assert old in c["note"]
c["note"] = c["note"].replace(old, "省保第三批 1982-03-25；")
c["note"] += "；2026-12-20 复审 B1：公布日期 1982-03→1982-03-25"
dump_json("data/candidates/江苏.json", d)

# ---- docs/00 ----
line00 = (
    "- 2026-12-20 | 省保补漏批复审全修（用户拍板「全修」；B 类 1 项落改，D 备注 3 项留档；条数 336 不变）："
    "石棚山摩崖题名石刻（js-lianyungang-shipengshanmoya）省保公布日期 1982-03→1982-03-25"
    "（维基百科条目 infobox 登录 1982年3月25日、连云港市境内省保列表一致；sites 的 honors/summary/data_sources 与江苏候选账本 note 同步）；"
    "D 备注留档（D1 虎牙山 address 虎牙社区/2017 通知原文虎牙居委会同指、D2 水岩寺已核为 OSM 单节点已与方志方位相合、D3 石棚山嘉靖王同题刻可选增补）；"
    "数据 336 条不变（一级 47、二级 99、三级 190），校验 0 错误、自检 44/44 | "
    "`data/sites.geojson`、`data/candidates/江苏.json`、`docs/05-路线图.md`、本记录"
)
d0 = open("docs/00-生产线.md", encoding="utf-8").read()
if not d0.endswith("\n"):
    d0 += "\n"
assert "省保补漏批复审全修" not in d0
d0 += line00 + "\n"
open("docs/00-生产线.md", "w", encoding="utf-8", newline="\n").write(d0)

# ---- docs/05 ----
line05 = (
    "- [x] 省保补漏批复审全修（2026-12-20；用户拍板「全修」：B1 石棚山摩崖题名石刻省保公布日期 1982-03→1982-03-25；"
    "D1–D3 备注留档；数据 336 条不变，校验 0 错误、自检 44/44）"
)
d5 = open("docs/05-路线图.md", encoding="utf-8").read()
lines = d5.splitlines()
idx = next(i for i, l in enumerate(lines) if l.startswith("- [x] 省保补漏批 3 条入库"))
assert "省保补漏批复审全修" not in d5
lines.insert(idx + 1, line05)
open("docs/05-路线图.md", "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")

print("B1 applied: 石棚山日期 1982-03 -> 1982-03-25")
