# -*- coding: utf-8 -*-
"""2026-12-20 未覆盖省区边界 9 项拍板执行（一次性脚本，过期可删）。"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "boundary-backup-20261220"

FILES_TO_BACKUP = [
    "data/sites.geojson",
    "data/tombs.geojson",
    "data/sites.csv",
    "data/tombs.csv",
    "data/candidates/上海.json",
    "data/candidates/吉林.json",
    "README.md",
    "docs/02-收录与分级手册.md",
    "docs/05-路线图.md",
    "docs/11-修订记录.md",
]
if not CACHE.exists():
    CACHE.mkdir(parents=True)
    for rel in FILES_TO_BACKUP:
        src = ROOT / rel
        dst = CACHE / rel.replace("/", "__")
        shutil.copy2(src, dst)


def write_lf(path, text):
    with open(path, "w", encoding="utf-8", newline=chr(10)) as fh:
        fh.write(text)


def read_text(path):
    return path.read_text(encoding="utf-8")


TODAY = "2026-12-20"

# ------------------------------------------------------------------ sites.geojson
sites_path = ROOT / "data/sites.geojson"
sites = json.loads(read_text(sites_path))

DAJING = {
    "category": "祠庙",
    "tier": 2,
    "related_people": ["关羽"],
    "related_events": ["关帝信仰"],
    "year": "",
    "evidence_level": "C方志",
    "entity_nature": "原址真迹",
    "disputes": [],
    "opening_hours": "以管理方公告为准",
    "ticket": "以管理方公告为准",
    "visitable": True,
    "nearby": [],
    "media": [],
    "updated_at": TODAY,
    "review_status": "已核",
    "contributors": [],
    "id": "sh-huangpu-dajingguandimiao",
    "name": "大境关帝庙",
    "aliases": ["大境阁", "大境道观", "上海古城墙和大境道观"],
    "province": "上海市",
    "city": "上海市",
    "county": "黄浦区",
    "address": "大境路 269 号（人民路口）",
    "lat": 31.2265,
    "lng": 121.479,
    "summary": "大境关帝庙（大境阁、大境道观）位于上海市黄浦区大境路、人民路口，其地原为明嘉靖三十二年（1553）所筑上海县城墙的箭台，明万历年间于箭台上建关帝殿，主祀关羽；清道光十六年（1836）两江总督陈銮题「大千胜境」匾，故称大境阁。1912 年拆城时保留关帝庙所在城墙段；1984 年 5 月 4 日以「上海古城墙和大境道观」列入第三批上海市文物保护单位（时代明、清）。",
    "sources": [
        {
            "text": "上海市文物保护单位名录（第三批，1984-05-04）",
            "note": "上海古城墙和大境道观，明、清，黄浦区（大境路 269 号）",
            "url": "https://zh.wikipedia.org/wiki/上海市文物保护单位",
        },
        {
            "text": "维基百科·大境阁",
            "note": "又名大境道观、大境关帝庙，位于黄浦区大境路，部分建筑位于上海县城墙上；明万历年间始建；1984 年与上海县城墙以「上海古城墙和大境道观」一并重新列为上海市文物保护单位；坐标 31.2265,121.479",
            "url": "https://zh.wikipedia.org/wiki/大境阁",
        },
        {
            "text": "道教文化中心资料库《上海大境关帝庙》",
            "note": "位于上海市黄浦区大境路 259 号，其建筑原系上海城墙西门北城箭台，明代万历年间建庙，主要供奉关圣帝君",
            "url": "https://zh.daoinfo.org/index.php?title=上海大境关帝庙&variant=zh-hans",
        },
        {
            "text": "搜狐《读图｜镜头下的黄浦区经典历史建筑》（2019-01-19）",
            "note": "1984 年 5 月 4 日由上海市人民政府公布为上海市文物保护单位；大境阁主体建筑为关帝殿",
            "url": "https://www.sohu.com/a/290075098_260616",
        },
    ],
    "status": "上海市保单位；明代上海城墙残段箭台上的三层关帝殿楼阁（大境阁），主祀关帝；今底楼设上海老城厢史迹展",
    "honors": ["上海市文物保护单位（第三批，1984，上海古城墙和大境道观）"],
    "data_sources": [
        "上海市文物保护单位名录（第三批，1984-05-04，上海古城墙和大境道观）",
        "维基百科·大境阁；道教文化中心资料库；搜狐（2019-01-19）",
        "维基数据 Q5209879（31.2265,121.479，zhwiki 条目「大境閣」）单来源；地址名录作大境路 269 号（维基百科·大境阁作 259 号）",
        "2026-12-20 边界核对拍板入库（二级）：四维史实中/实体原址真迹/证据 C 方志/知名度中；对标先例 城厢文武庙、通淮关岳庙（省保关帝庙系，二级）",
    ],
    "coord_status": "已核",
}
assert all(f["properties"]["id"] != DAJING["id"] for f in sites["features"])
sites["features"].append(
    {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [DAJING["lng"], DAJING["lat"]]},
        "properties": DAJING,
    }
)

wando = next(f for f in sites["features"] if f["properties"]["id"] == "jl-tonghua-wandushangucheng")
wp = wando["properties"]
assert "国内城" not in wp["summary"]
wp["summary"] = wp["summary"].rstrip("。") + "。2001 年第五批全国重点文物保护单位公布时并入国内城，合并名称「丸都山城与国内城」。"
wp["honors"].append("全国重点文物保护单位（第五批，2001，并入国内城，合并名称「丸都山城与国内城」）")
wp["data_sources"].append(
    "国务院第五批全国重点文物保护单位合并项目：国内城（汉至魏晋，吉林省集安市）与丸都山城合并名称「丸都山城与国内城」（2026-12-20 边界处理补记；国内城不另立条）"
)
write_lf(sites_path, json.dumps(sites, ensure_ascii=False, indent=2) + "\n")

# ------------------------------------------------------------------ tombs.geojson
tombs_path = ROOT / "data/tombs.geojson"
tombs = json.loads(read_text(tombs_path))

HEPU = {
    "id": "gx-beihai-hepuhanmuqun",
    "name": "合浦汉墓群",
    "aliases": ["寮尾墓地", "岭脚村三国墓"],
    "category": "陵墓",
    "tier": 2,
    "province": "广西壮族自治区",
    "city": "北海市",
    "county": "合浦县",
    "address": "廉州镇（县城东南郊寮尾墓地等）",
    "lat": 21.64593,
    "lng": 109.18642,
    "related_people": [],
    "related_events": [],
    "year": "220-280",
    "summary": "合浦汉墓群位于广西壮族自治区北海市合浦县城区及近郊，为汉代合浦郡城周边的墓葬群，1996 年以「合浦汉墓群」列入第四批全国重点文物保护单位（时代汉）。保护范围含寮尾墓地，发掘东汉至三国墓（《考古学报》2012 年第 4 期）；2003 年廉州镇岭脚村发掘大型三国砖室墓，出土文物近百件，被称广西迄今规模最大、文物最丰富、器形最特殊的三国古墓，墓主生活年代约公元 220—280 年，时合浦属东吴。",
    "sources": [
        {
            "text": "国务院关于公布第四批全国重点文物保护单位的通知（1996-11-20）",
            "note": "4-0065-2-009 合浦汉墓群，汉，广西壮族自治区合浦县",
            "url": "https://zh.wikisource.org/wiki/国务院关于公布第四批全国重点文物保护单位的通知",
        },
        {
            "text": "《广西合浦县寮尾东汉至三国墓发掘报告》，《考古学报》2012 年第 4 期，第 489—545 页",
            "note": "广西文物考古研究所、合浦县博物馆、广西师范大学文旅学院；寮尾墓地位于合浦县城东南郊、廉州镇中站村，发掘东汉至三国墓；属合浦汉墓群分布范围",
        },
        {
            "text": "北海市图书馆《魏风吴韵传珠官》",
            "note": "2003 年 7 月 30 日廉州镇岭脚村发掘大型三国砖室墓，出土近百件文物，专家称为广西迄今发现规模最大、文物最丰富、器形最特殊的三国古墓；墓主生活时间约公元 220—280 年，时合浦为东吴属地",
            "url": "https://bhlib.cn/place/bhlswht/2202.html",
        },
        {
            "text": "维基百科·合浦汉墓群",
            "note": "坐标 21.64593,109.18642；1981-08-25 第二批广西壮族自治区文物保护单位，1996-11-20 第四批全国重点文物保护单位，时代汉",
            "url": "https://zh.wikipedia.org/wiki/合浦汉墓群",
        },
    ],
    "entity_nature": "原址真迹",
    "evidence_level": "A考古实证",
    "disputes": [],
    "status": "国保单位（合浦汉墓群）；保护范围内寮尾墓地经考古发掘东汉至三国墓；合浦为东吴合浦郡（珠官郡）属地",
    "opening_hours": "以管理方公告为准",
    "ticket": "以管理方公告为准",
    "visitable": True,
    "nearby": [],
    "media": [],
    "honors": ["全国重点文物保护单位（第四批，1996，合浦汉墓群）", "广西壮族自治区文物保护单位（第二批，1981）"],
    "data_sources": [
        "国务院第四批全国重点文物保护单位名录（4-0065-2-009，1996）",
        "《考古学报》2012 年第 4 期《广西合浦县寮尾东汉至三国墓发掘报告》；北海市图书馆《魏风吴韵传珠官》",
        "维基数据 Q10916888（21.64593,109.18642，zhwiki 条目「合浦汉墓群」）单来源；坐标为合浦汉墓群国保点位，非寮尾墓地单点",
        "2026-12-20 边界核对拍板入库（二级）：四维史实弱—中（A考古实证，墓主未定；东吴合浦郡高等级墓）/实体原址真迹/知名度中；对标先例 三国东吴墓（赣省保，二级）、吉水东吴墓（国保，二级）",
    ],
    "updated_at": TODAY,
    "review_status": "已核",
    "coord_status": "已核",
    "contributors": [],
}
assert all(f["properties"]["id"] != HEPU["id"] for f in tombs["features"])
tombs["features"].append(
    {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [HEPU["lng"], HEPU["lat"]]},
        "properties": HEPU,
    }
)
write_lf(tombs_path, json.dumps(tombs, ensure_ascii=False, indent=2) + "\n")

# ------------------------------------------------------------------ candidate pools
POOL_NOTE = "机读候选池（2026-12-13 第 0 批⓪A 自 docs/06–09 全量迁移，以本文件为准）。status：待核实 / 已入库 / 放弃（含暂缓，重启时改状态即可）；已入库行的 site_id 回链 data/sites.geojson 或 data/tombs.geojson；省份由文件名表达，文件内不设 province 字段。"
cand_dir = ROOT / "data/candidates"


def load_cand(name):
    return json.loads(read_text(cand_dir / name))


def save_cand(name, payload):
    write_lf(cand_dir / name, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


# 上海.json + 大境关帝庙
sh = load_cand("上海.json")
assert all(r["name"] != "大境关帝庙" for r in sh["candidates"])
sh["candidates"].append(
    {
        "name": "大境关帝庙",
        "loc": "上海市黄浦区大境路（人民路口）",
        "tier_hint": 2,
        "status": "已入库",
        "site_id": "sh-huangpu-dajingguandimiao",
        "origin": "2026-12-20 边界核对拍板入池（上海市保第三批 1984-05-04「上海古城墙和大境道观」）",
        "note": "定级四维：史实中（关羽信仰，非三国事件发生地）/ 实体原址真迹（明代上海城墙箭台上的关帝殿，明、清）/ 证据 C 方志 / 知名度中（上海老城厢地标大境阁）；对标先例：城厢文武庙、通淮关岳庙（省保关帝庙系，二级）；2026-12-20 边界核对拍板入池 → 核实入库二级（sites）：上海市保第三批（1984-05-04，上海古城墙和大境道观）；维基数据 Q5209879（31.2265,121.479）单来源已核",
    }
)
save_cand("上海.json", sh)

# 吉林.json + 北山寺庙群（放弃留档）+ 丸都山故城补记
jl = load_cand("吉林.json")
assert all(r["name"] != "北山寺庙群" for r in jl["candidates"])
jl["candidates"].append(
    {
        "name": "北山寺庙群",
        "loc": "吉林省吉林市船营区北山",
        "tier_hint": None,
        "status": "放弃",
        "origin": "2026-12-20 未覆盖省区遗漏审计边界（吉林省保第四批 1987-10-20）",
        "note": "吉林省保第四批（1987-10-20）；寺庙群含关帝庙（清康熙四十年〔1701〕，群内最早）、药王庙、玉皇阁，北山庙会为国家级非遗；文保单位为混合信仰综合寺庙群，关帝庙为群内子项且主祀非单一关刘张，按古建筑群子项不单列先例（白公祠古建筑群、通明堰遗址群）不入池；2026-12-20 用户拍板按建议留档（放弃，可重启）",
    }
)
for r in jl["candidates"]:
    if r["name"] == "丸都山故城":
        assert "国内城" not in r["note"]
        r["note"] += "；2026-12-20 边界处理：第五批国保并入国内城（合并名称「丸都山城与国内城」），国内城不另立条"
save_cand("吉林.json", jl)

# 新建账本文件
NEW_FILES = {
    "广西.json": [
        {
            "name": "合浦汉墓群",
            "loc": "广西壮族自治区北海市合浦县廉州镇",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "gx-beihai-hepuhanmuqun",
            "origin": "2026-12-20 边界核对拍板入池（国保第四批 1996-11-20，4-0065-2-009）",
            "note": "定级四维：史实弱—中（墓主未定；A考古实证的东吴合浦郡高等级墓，保护范围含寮尾东汉至三国墓，另 2003 年岭脚村大型三国墓）/ 实体原址真迹（国保）/ 证据 A 考古实证（《考古学报》2012 年第 4 期）/ 知名度中；对标先例：三国东吴墓（赣省保，二级）、吉水东吴墓（国保，二级）；2026-12-20 边界核对拍板入池 → 核实入库二级（tombs）：国保第四批（1996，4-0065-2-009，汉）；维基数据 Q10916888（21.64593,109.18642）单来源已核（为合浦汉墓群国保点位，非寮尾单点）",
        }
    ],
    "海南.json": [
        {
            "name": "珠崖岭城址",
            "loc": "海南省海口市琼山区龙塘镇博抚村、潭口村",
            "tier_hint": None,
            "status": "放弃",
            "origin": "2026-12-20 未覆盖省区遗漏审计边界（国保第七批 2013-03-05，7-0399-1-399）",
            "note": "国保第七批（2013，7-0399-1-399，名录时代汉至唐；海南省保第二批 2009-05-08）；1999、2022 年两次考古发掘初判为中晚唐至五代军事城堡、宋代废弃；三国吴赤乌五年（242）复置珠崖郡遥领徐闻（今广东徐闻），不在本址；非三国直接关联，2026-12-20 拍板留档（放弃，可重启）",
        }
    ],
    "黑龙江.json": [
        {
            "name": "三江平原汉魏时期遗址",
            "loc": "黑龙江省佳木斯市、双鸭山市（凤林城址、兴隆山遗址群、长胜遗址群等）",
            "tier_hint": None,
            "status": "放弃",
            "origin": "2026-12-20 未覆盖省区遗漏审计边界（国保第五批 2001-06-25）",
            "note": "国保第五批（2001-06-25；含凤林城址、兴隆山遗址群、长胜遗址群等；第六批并入东辉遗址、青龙山城址，汉至三国）；汉魏挹娄文化遗存，仅《三国志·东夷传》挹娄可作民族地理背景，无直接三国事件/人物，参照辽宁高句丽山城“与三国无直接关联不收”口径；2026-12-20 拍板留档（放弃，可重启）",
        }
    ],
    "天津.json": [
        {
            "name": "泉州故城遗址",
            "loc": "天津市武清区杨村街城上村北",
            "tier_hint": None,
            "status": "放弃",
            "origin": "2026-12-20 未覆盖省区遗漏审计边界（天津市文物保护单位）",
            "note": "天津市文物保护单位（武清区杨村街城上村北 500 米）；西汉初置泉州县故城；曹操泉州渠仅有渠名/沿革关联，故城本身无直接三国事件或人物，按泛泛沿革故城不报；2026-12-20 拍板留档（放弃，可重启）",
        }
    ],
    "香港.json": [
        {
            "name": "上环文武庙",
            "loc": "香港特别行政区中西区上环荷李活道 124–126 号",
            "tier_hint": None,
            "status": "放弃",
            "origin": "2026-12-20 未覆盖省区遗漏审计边界（香港法定古迹，2010-11-12）",
            "note": "香港法定古迹（2010-11-12 公布）；文武庙、列圣宫、公所三幢建筑组群，约 1847—1862 年落成，主祀文昌帝君与关圣帝君；属香港古迹体系，非国保/省保门槛；2026-12-20 拍板暂不入池留档（口径待定，放弃可重启；若纳入港台口径，对标文武庙系省保二级，可入池二级）",
        }
    ],
    "台湾.json": [
        {
            "name": "台南祀典武庙",
            "loc": "台湾 · 台南市中西区永福路二段 229 号",
            "tier_hint": None,
            "status": "放弃",
            "origin": "2026-12-20 未覆盖省区遗漏审计边界（台湾国定古迹）",
            "note": "台湾国定古迹；明郑郑经创建（永历十九年〔1665〕主流说，一说 1663），主祀关圣帝君、配祀关平周仓，后殿三代厅祀关公三代祖先，台湾官祀武庙；属台湾古迹体系，非国保/省保门槛；2026-12-20 拍板暂不入池留档（口径待定，放弃可重启；若纳入港台口径，可入池二级）",
        }
    ],
}
for fname, rows in NEW_FILES.items():
    target = cand_dir / fname
    assert not target.exists(), fname
    write_lf(target, json.dumps({"note": POOL_NOTE, "candidates": rows}, ensure_ascii=False, indent=2) + "\n")

# ------------------------------------------------------------------ docs/02 §七
d02_path = ROOT / "docs/02-收录与分级手册.md"
d02 = read_text(d02_path)
repls = [
    (
        "| 关帝 / 武庙 / 会馆系 | 达二级标准且非古建筑群子项 | 解州关帝庙、自贡桓侯宫、资中文庙和武庙、零陵文武双庙 | 普通关帝庙不报；古建筑群子项（关帝殿等）不单列（白公祠古建筑群、通明堰遗址群先例） |",
        "| 关帝 / 武庙 / 会馆系 | 达二级标准且非古建筑群子项 | 解州关帝庙、自贡桓侯宫、资中文庙和武庙、零陵文武双庙、大境关帝庙（上海古城墙和大境道观，上海市保，城墙箭台上的关帝殿；2026-12-20 入库二级） | 普通关帝庙不报；古建筑群 / 混合寺庙群子项不单列（白公祠古建筑群、通明堰遗址群、北山寺庙群先例） |",
    ),
    (
        "| 名人故里 / 故城 | 正史人物直接关联 | 曲城故城遗址、朱虚故城、瑜城村城址（周瑜城） | 泛泛沿革故城不报 |",
        "| 名人故里 / 故城 | 正史人物直接关联 | 曲城故城遗址、朱虚故城、瑜城村城址（周瑜城） | 泛泛沿革故城不报（泉州故城遗址等） |",
    ),
    (
        "| 时代 / 名录口径冲突 | 不入池留档 | — | 湖北万城遗址（1956 公告称三国东吴筑 vs 2023 名录时代宋） |",
        "| 时代 / 名录口径冲突 | 不入池留档 | — | 湖北万城遗址（1956 公告称三国东吴筑 vs 2023 名录时代宋）；珠崖岭城址（名录时代汉至唐 vs 1999/2022 考古初判中晚唐至五代军事城堡；三国吴珠崖郡遥领徐闻） |",
    ),
    (
        "| 跨时代崖墓群 | 按同一标准评级可入 `sites.geojson` | 郪江崖墓群、私渡崖墓群 | — |",
        "| 跨时代墓群 | 按同一标准评级；三国遗存可指认且达二级者收 | 合浦汉墓群（国保四批，保护范围含寮尾东汉至三国墓，A考古实证；2026-12-20 入库二级） | 郪江崖墓群、私渡崖墓群（原三级，2026-12-20 分级收紧移出转放弃） |\n| 合并项目 | 并入主条不另立条 | 国内城（第五批国保与丸都山城合并，名称「丸都山城与国内城」；并入丸都山故城条补记） | — |\n| 边疆民族考古遗址 | 须有正史直接事件或人物，仅时代/族名对应不报 | — | 三江平原汉魏时期遗址（挹娄文化；参照辽宁高句丽山城先例） |\n| 港澳台古迹 | 暂不入池留档（非国保 / 省保体系，口径待定） | — | 香港上环文武庙（法定古迹，2010）、台湾台南祀典武庙（国定古迹）等 |",
    ),
]
for old, new in repls:
    assert old in d02, old[:30]
    d02 = d02.replace(old, new, 1)
write_lf(d02_path, d02)

# ------------------------------------------------------------------ README
readme_path = ROOT / "README.md"
readme = read_text(readme_path)
assert "35 座墓按魏/蜀/吴/其他着色" in readme
readme = readme.replace("35 座墓按魏/蜀/吴/其他着色", "36 座墓按魏/蜀/吴/其他着色", 1)
old_anchor = "当前 160 条，一级 47、二级 113）"
new_anchor = "2026-12-20 未覆盖省区边界 9 项拍板：入库 2（大境关帝庙、合浦汉墓群，均二级）+ 留档转放弃 6（北山寺庙群、珠崖岭城址、三江平原汉魏时期遗址、泉州故城遗址、上环文武庙、台南祀典武庙）+ 国内城并入丸都山故城补记；当前 162 条，一级 47、二级 115）"
assert old_anchor in readme
readme = readme.replace(old_anchor, new_anchor, 1)
assert "sites.geojson         # 城址/遗址数据（125 条）" in readme
readme = readme.replace("sites.geojson         # 城址/遗址数据（125 条）", "sites.geojson         # 城址/遗址数据（126 条）", 1)
assert "tombs.geojson         # 名人墓/陵墓数据（35 条）" in readme
readme = readme.replace("tombs.geojson         # 名人墓/陵墓数据（35 条）", "tombs.geojson         # 名人墓/陵墓数据（36 条）", 1)
write_lf(readme_path, readme)

# ------------------------------------------------------------------ docs/05
roadmap_path = ROOT / "docs/05-路线图.md"
roadmap = read_text(roadmap_path)
anchor = "福建/广东/上海/吉林四省池清空。"
assert anchor in roadmap
roadmap = roadmap.replace(
    anchor,
    "福建/广东/上海/吉林四省池清空；2026-12-20 未覆盖省区边界 9 项拍板：入库 2（大境关帝庙、合浦汉墓群，均二级），国内城并入丸都山故城补记，6 项留档转放弃（北山寺庙群、珠崖岭城址、三江平原汉魏时期遗址、泉州故城遗址、上环文武庙、台南祀典武庙）。",
    1,
)
write_lf(roadmap_path, roadmap)

# ------------------------------------------------------------------ docs/11
rev_path = ROOT / "docs/11-修订记录.md"
rev = read_text(rev_path)
marker = "\n\n---\n\n## 附录 · 路线图历史批次清单"
assert marker in rev
record = (
    "\n- 2026-12-20 | 未覆盖省区边界 9 项拍板执行（用户令「按建议执行」）：入库 2——上海 大境关帝庙（名录名「上海古城墙和大境道观」，上海市保第三批 1984-05-04，大境路 269 号；C方志 原址真迹；维基数据 Q5209879 单来源已核；二级，sites 新增）、广西 合浦汉墓群（国保第四批 1996，4-0065-2-009，汉；保护范围含寮尾东汉至三国墓《考古学报》2012 年第 4 期，另 2003 年岭脚村大型三国墓；A考古实证 原址真迹；维基数据 Q10916888 单来源已核；二级，tombs 新增）；"
    "国内城（国保五批 2001 与丸都山城合并名称「丸都山城与国内城」）不另立条，并入丸都山故城条补记摘要/荣誉/数据源与吉林账本；"
    "留档转放弃 6 条（吉林 北山寺庙群、海南 珠崖岭城址、黑龙江 三江平原汉魏时期遗址、天津 泉州故城遗址、香港 上环文武庙、台湾 台南祀典武庙），新建候选账本 广西/海南/黑龙江/天津/香港/台湾 6 省；"
    "docs/02 §七 修正跨时代崖墓群行（郪江崖墓群、私渡崖墓群已移出转放弃）并补大境关帝庙、合浦汉墓群、国内城合并、边疆民族考古遗址、港澳台古迹、北山寺庙群/泉州故城遗址/珠崖岭城址先例；"
    "sites 125→126 + tombs 35→36，合计 160→162（一级 47、二级 115）；坐标 已核 127→129 / 无法核实 33；候选账本 788→796（已入库 162 / 待核实 0 / 放弃 628→634）；校验 0 错误 0 警告 | `data/sites.geojson`、`data/tombs.geojson`、`data/sites.csv`、`data/tombs.csv`、`data/candidates/上海.json`、`吉林.json`、`广西.json`、`海南.json`、`黑龙江.json`、`天津.json`、`香港.json`、`台湾.json`、`README.md`、`docs/02-收录与分级手册.md`、`docs/05-路线图.md`、本记录"
)
rev = rev.replace(marker, record + marker, 1)
write_lf(rev_path, rev)

print("OK")
