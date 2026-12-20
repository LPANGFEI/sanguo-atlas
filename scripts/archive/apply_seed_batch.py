# -*- coding: utf-8 -*-
import json, os, shutil, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BACKUP = ".cache/seed-batch-backup-20261220"
FILES = [
    "data/sites.geojson",
    "data/candidates/湖北.json", "data/candidates/江苏.json", "data/candidates/河北.json",
    "README.md", "docs/00-生产线.md", "docs/05-路线图.md", "scripts/visual/test.mjs",
]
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

# ============ 1. sites.geojson ============
sites = load_json("data/sites.geojson")
ids_now = {f["properties"]["id"] for f in sites["features"]}

E1 = {
    "id": "hubei-yichang-yanyunqiandao",
    "name": "虎牙山盐运纤道",
    "aliases": ["虎牙盐运纤道"],
    "category": "遗址",
    "tier": 3,
    "province": "湖北省",
    "city": "宜昌市",
    "county": "猇亭区",
    "address": "虎牙街道虎牙社区二组（虎牙滩村西约 100 米，猇亭古战场风景区内）",
    "lat": 30.573028,
    "lng": 111.3965,
    "related_people": ["刘备", "陆逊"],
    "related_events": ["夷陵之战", "猇亭之战"],
    "year": "222",
    "summary": "虎牙山盐运纤道位于宜昌市猇亭区虎牙街道虎牙滩（长江北岸虎牙山南麓，今猇亭古战场风景区内），湖北省文物保护单位（第三批，1992-12-16，古建筑，清）；清康熙五十三年（1714）荆州知府邱天英主持修建，同治十二年（1873）重修，全长约 1500 米，纤道西螺丝山存「重修宜昌府虎牙滩碑记」碑（宜昌市保第三批，2006）。三国关联：所在虎牙山—虎牙滩为章武二年（222）刘备伐吴、陆逊破蜀之猇亭之战地望（主战场位置有江北、江南诸说，见 disputes）；纤道本体为清代盐运设施，属地理位置关联（弱关联）。",
    "sources": [
        {
            "text": "《三国志·蜀书·先主传》",
            "note": "于夷道猇亭驻营……陆议大破先主军于猇亭，将军冯习、张南等皆没",
            "url": "https://zh.wikisource.org/wiki/三國志/卷32",
        },
        {
            "text": "《三国志·吴书·陆逊传》",
            "note": "敕各持一把茅，以火攻拔之……破其四十余营",
            "url": "https://zh.wikisource.org/wiki/三國志/卷58",
        },
        {
            "text": "湖北省第三批省级文物保护单位名录（湖北省文物局）",
            "note": "3-97 虎牙山盐运纤道，古建筑，清，宜昌市猇亭区；1992-12-16 公布",
            "url": "https://wwj.hubei.gov.cn/wwsource/bkydwwzy/index.html?group=provincial&batch=3",
        },
        {
            "text": "湖北省人民政府办公厅关于公布湖北省文物保护单位保护范围和建设控制地带的通知（2017年）",
            "note": "325．虎牙山盐运纤道（宜昌市猇亭区虎牙街道虎牙居委会二组猇亭古战场风景区内）；保护范围以中心点（北纬30°34′22.9″，东经111°23′47.4″）为基点，南抵长江东侧边，北以虎牙山为界，东、西两端起止点各向外延伸 30 米（西至狮子头，东至鹰子坳）",
            "url": "https://zh.wikisource.org/wiki/湖北省人民政府办公厅关于公布湖北省文物保护单位保护范围和建设控制地带的通知_(2017年)",
        },
        {
            "text": "百度百科·虎牙山盐运纤道",
            "note": "位于猇亭区虎牙滩村西 100 米；始建清康熙五十三年（1714 年），清同治十二年（1873 年）重修，全长约 1500 米；湖北省文物保护单位",
            "url": "https://baike.baidu.com/item/虎牙山盐运纤道/19860469",
        },
    ],
    "entity_nature": "原址真迹",
    "evidence_level": "C方志",
    "disputes": [
        {
            "topic": "猇亭主战场位置",
            "positions": [
                {
                    "claim": "江北虎牙山—古老背说",
                    "evidence": "《大清一统志》「猇亭在宜都县北三十里大江北岸，一名兴善坊，今名虎脑背」；上世纪 80 年代古老背更名猇亭",
                    "sources": ["曹宗国《夷陵之战“猇亭”原址应有学术认定》（2020）"],
                },
                {
                    "claim": "江南清江下游（长阳磨市）说",
                    "evidence": "《三国志·黄权传》「先主自在江南」；《资治通鉴》「自江南缘山截岭，军于夷道猇亭」；马鞍山在长阳磨市",
                    "sources": ["王前程《火烧连营说“猇亭”》", "曹宗国（2020）"],
                },
                {
                    "claim": "全峡江范围说",
                    "evidence": "夷陵之战战场自巫峡至夷道绵延数百里，单点“猇亭古战场”不能代表全役",
                    "sources": ["南方都市报（2010）"],
                },
            ],
            "mainstream": None,
        }
    ],
    "status": "省保「虎牙山盐运纤道」本体为清代石砌纤道，沿虎牙山南麓分布；纤道西螺丝山立「重修宜昌府虎牙滩碑记」碑（宜昌市保第三批，2006）；所在猇亭古战场风景区为仿古景区（2026 年已闭园）",
    "opening_hours": "景区闭园中（以当地公告为准）",
    "ticket": "以当地公告为准",
    "visitable": False,
    "nearby": [],
    "media": [],
    "honors": ["湖北省文物保护单位（第三批，1992-12-16）"],
    "data_sources": [
        "湖北省第三批省级文物保护单位名录（3-97 虎牙山盐运纤道，清，古建筑，宜昌市猇亭区）",
        "湖北省人民政府办公厅《关于公布湖北省文物保护单位保护范围和建设控制地带的通知》（2017年）：保护范围中心点北纬 30°34′22.9″、东经 111°23′47.4″（WGS-84，换算 30.573028,111.3965，已核）",
        "百度百科·虎牙山盐运纤道（始建 1714、同治十二年 1873 重修、全长约 1500 米；虎牙滩村西 100 米）",
        "2026-12-20 省保补漏入库：三国关联为虎牙山—猇亭之战地望（地理位置关联，弱关联； disputes 并列主战场三说），评三级",
    ],
    "updated_at": "2026-12-20",
    "review_status": "已核",
    "coord_status": "已核",
    "contributors": [],
}

E2 = {
    "id": "js-lianyungang-shipengshanmoya",
    "name": "石棚山摩崖题名石刻",
    "aliases": ["石棚山摩崖石刻", "石棚山石刻"],
    "category": "遗址",
    "tier": 3,
    "province": "江苏省",
    "city": "连云港市",
    "county": "海州区",
    "address": "朐阳街道石棚山（石棚山风景区，海州城南）",
    "lat": 34.56071,
    "lng": 119.14543,
    "related_people": ["糜竺"],
    "related_events": [],
    "year": "三国",
    "summary": "石棚山摩崖题名石刻位于连云港市海州区朐阳街道石棚山（海州城南，石棚山风景区内），江苏省文物保护单位（第三批，1982-03 公布；编号 248，石刻及其他，明清）；石棚山因天然巨石覆压如棚得名，山上存历代摩崖题名题刻（省保名录时代作明、清）。三国关联：石棚山传为东海朐人、蜀汉安汉将军糜竺归葬处（山北麓有按汉制重修的纪念性糜竺墓，未见文保著录，属地方传说，弱关联）；石刻本体为明清题名题刻。",
    "sources": [
        {
            "text": "《三国志·蜀书·糜竺传》",
            "note": "糜竺字子仲，东海朐人也；官至安汉将军；未载葬地",
            "url": "https://zh.wikisource.org/wiki/三國志/卷38",
        },
        {
            "text": "维基百科·石棚山摩崖题名石刻",
            "note": "江苏省第三批文物保护单位（1982 年 3 月公布）；明、清；连云港市海州区",
            "url": "https://zh.wikipedia.org/zh-cn/石棚山摩崖题名石刻",
        },
        {
            "text": "维基百科·连云港市境内的江苏省文物保护单位列表",
            "note": "序号 248 石棚山摩崖题名石刻，石刻及其他，明、清，海州区",
            "url": "https://zh.wikipedia.org/zh-cn/连云港市境内的江苏省文物保护单位列表",
        },
        {
            "text": "百度百科·海州区 41 处文物保护单位（2019-10-26）",
            "note": "位于连云港市海州区朐阳街道石棚山上；1982 年公布为第三批江苏省文物保护单位",
            "url": "https://wapbaike.baidu.com/tashuo/browse/content?id=0973544b878e8126d67cdc90",
        },
        {
            "text": "百度百科·石棚山风景区",
            "note": "位于连云港市海州区东风路 1 号；山因天然巨石覆压如棚得名；景区内有糜竺墓等景点",
            "url": "https://baike.baidu.com/item/石棚山风景区/4125141",
        },
    ],
    "entity_nature": "原址真迹",
    "evidence_level": "D地方传说",
    "disputes": [],
    "status": "省保本体为石棚山历代摩崖题名题刻（以明清为主）；石棚山为石棚山风景区（3A 级景区，海州区东风路 1 号）；山北麓有按汉制重修的纪念性糜竺墓（未见文保著录）",
    "opening_hours": "以石棚山景区公告为准",
    "ticket": "以石棚山景区公告为准",
    "visitable": True,
    "nearby": [],
    "media": [],
    "honors": ["江苏省文物保护单位（第三批，1982-03）"],
    "data_sources": [
        "江苏省第三批省保名单（1982-03；维基百科·连云港市境内的江苏省文物保护单位列表序号 248，石刻及其他，明、清，海州区）",
        "维基百科·石棚山摩崖题名石刻；百度百科·海州区 41 处文物保护单位（朐阳街道石棚山上）",
        "示意点：OpenStreetMap 石棚山 natural=peak node 13988094687（34.56071,119.14543，峰顶点，非刻石本体点位）",
        "2026-12-20 省保补漏入库：三国关联为糜竺归葬传说（D地方传说，弱关联），评三级；无刻石本体 WGS-84 点位，转无法核实",
    ],
    "updated_at": "2026-12-20",
    "review_status": "已核",
    "coord_status": "无法核实",
    "contributors": [],
}

E3 = {
    "id": "hebei-qinhuangdao-shuiyansi",
    "name": "水岩寺遗址",
    "aliases": ["水岩寺", "宝峰寺"],
    "category": "遗址",
    "tier": 3,
    "province": "河北省",
    "city": "秦皇岛市",
    "county": "昌黎县",
    "address": "碣石山主峰仙台顶南麓宝峰台（县城北偏西约 4.3 公里）",
    "lat": 39.743207,
    "lng": 119.144226,
    "related_people": ["曹操"],
    "related_events": ["北征乌桓", "观沧海"],
    "year": "207",
    "summary": "水岩寺遗址位于秦皇岛市昌黎县城北偏西约 4.3 公里的碣石山主峰仙台顶南麓宝峰台（北依仙台顶，东接香山，西连纱帽山，南临碣阳湖），河北省文物保护单位（第五批，2008，古遗址，辽）；遗址存断碑残碣、辽代石幢、古井及清代碑刻等，今宝峰台有水岩寺（宝峰寺）。三国关联：碣石山为建安十二年（207）曹操北征乌桓还师登临、作《步出夏门行·观沧海》「东临碣石，以观沧海」之地（碣石地望主流为昌黎碣石山说，见 disputes）；本体为辽代佛寺遗址，属地理位置关联（弱关联）。",
    "sources": [
        {
            "text": "曹操《步出夏门行·观沧海》",
            "note": "东临碣石，以观沧海……一般认为作于建安十二年（207）北征乌桓得胜回师途中",
            "url": "https://www.guwendao.net/gushiwen_0322dc2492.aspx",
        },
        {
            "text": "《三国志·魏书·武帝纪》（卷一）",
            "note": "建安十二年北征乌桓，九月还师（未载登碣石事）",
            "url": "https://zh.wikisource.org/wiki/三國志/卷01",
        },
        {
            "text": "河北省文物局《河北省第一至六批省级文物保护单位汇总表》",
            "note": "水岩寺遗址，古遗址，辽，秦皇岛市昌黎县，第五批，2008 年省政府公布",
            "url": "https://wenwu.hebei.gov.cn/system/2023/10/16/030257953.shtml",
        },
        {
            "text": "维基百科·第五批河北省文物保护单位",
            "note": "V—1—28 水岩寺遗址，辽，秦皇岛市昌黎县城北",
            "url": "https://zh.wikipedia.org/zh-hans/第五批河北省文物保护单位",
        },
        {
            "text": "百度百科·水岩寺遗址 / 水岩寺",
            "note": "位于昌黎县城北偏西 4.3 公里碣石山主峰仙台顶南麓宝峰台，北依仙台顶，东接香山，西连纱帽山，南临碣阳湖；断碑残碣存有「唐贞观元年」等字；遗址存辽代石幢、古井及清代碑刻；水岩寺又名宝峰寺，两柱辽代石幢立于殿前阶栏之内，其后有古井",
            "url": "https://baike.baidu.com/item/水岩寺遗址/24177454",
        },
        {
            "text": "澎湃新闻《两千多年前秦始皇曾登临的碣石到底在哪？》（2020-12-25）",
            "note": "谭其骧将古碣石山定在今昌黎县北碣石山，并为新版《中国历史地图集》采入",
            "url": "https://m.thepaper.cn/baijiahao_10537574",
        },
    ],
    "entity_nature": "原址真迹",
    "evidence_level": "C方志",
    "disputes": [
        {
            "topic": "碣石地望",
            "positions": [
                {
                    "claim": "昌黎碣石山说（主流）",
                    "evidence": "谭其骧《中国历史地图集》定古碣石山在今昌黎县北碣石山；主峰仙台顶海拔约 695 米，可俯瞰渤海；历代志书与地方政府、景区均采此说",
                    "sources": ["澎湃新闻（2020-12-25）", "百度百科·碣石山", "北京市旅游发展委员会·昌黎碣石山景区"],
                },
                {
                    "claim": "其他诸说",
                    "evidence": "碣石所在另有河北乐亭沿海、秦皇岛沿海及山东无棣马谷山等异说，亦有「碣石沦海」说；光明日报综述诸说并存，未定于一尊",
                    "sources": ["光明日报·中华读书报（2015-04-08）"],
                },
            ],
            "mainstream": None,
        }
    ],
    "status": "省保「水岩寺遗址」为辽代佛寺遗址；宝峰台存辽代石幢、古井及清代碑刻等；今宝峰台有水岩寺（宝峰寺），为碣石山景区景点",
    "opening_hours": "以碣石山景区公告为准",
    "ticket": "以景区公告为准",
    "visitable": True,
    "nearby": [],
    "media": [],
    "honors": ["河北省文物保护单位（第五批，2008）"],
    "data_sources": [
        "河北省文物局《河北省第一至六批省级文物保护单位汇总表》（第五批 2008，古遗址，辽，秦皇岛市昌黎县）",
        "维基百科·第五批河北省文物保护单位（V—1—28 水岩寺遗址）",
        "百度百科·水岩寺遗址 / 水岩寺（宝峰台位置与遗址存物）",
        "OpenStreetMap 水岩寺节点（node 11183756601，amenity=place_of_worship，39.743207,119.144226，WGS-84；位于仙台顶南约 1.3 公里宝峰台，与文献「水岩寺在仙台顶南麓」相合）",
        "2026-12-20 省保补漏入库：三国关联为碣石山—《观沧海》地望（C方志，弱关联；disputes 并列碣石地望诸说），评三级",
    ],
    "updated_at": "2026-12-20",
    "review_status": "已核",
    "coord_status": "已核",
    "contributors": [],
}

for e in (E1, E2, E3):
    assert e["id"] not in ids_now, e["id"]
    sites["features"].append({
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [e["lng"], e["lat"]]},
        "properties": e,
    })
dump_json("data/sites.geojson", sites)

# ============ 2. candidate ledgers ============
CAND = {
    "湖北": {
        "name": "虎牙山盐运纤道",
        "loc": "湖北省宜昌市猇亭区虎牙街道虎牙社区二组（虎牙滩村西约 100 米，猇亭古战场风景区内）",
        "tier_hint": 3,
        "status": "已入库",
        "origin": "省保补漏核对（BC 执行 2026-12-20）",
        "note": "2026-12-20 建池并核实入库 sites（三级，省保第三批 1992-12-16；3-97，古建筑，清；原址真迹；C方志〔猇亭之战虎牙山地望〕；清康熙五十三年〔1714〕邱天英建、同治十二年〔1873〕重修，全长约 1500 米；2017 省保护范围通知中心点 30°34′22.9″N、111°23′47.4″E 已核 30.573028,111.3965；三国关联为地理位置关联/弱关联）",
        "site_id": "hubei-yichang-yanyunqiandao",
    },
    "江苏": {
        "name": "石棚山摩崖题名石刻",
        "loc": "江苏省连云港市海州区朐阳街道石棚山（石棚山风景区）",
        "tier_hint": 3,
        "status": "已入库",
        "origin": "省保补漏核对（BC 执行 2026-12-20）",
        "note": "2026-12-20 建池并核实入库 sites（三级，省保第三批 1982-03；编号 248，石刻及其他，明、清；原址真迹；D地方传说〔糜竺归葬传说，弱关联〕；取 OSM 石棚山峰顶 node 13988094687 示意点 34.56071,119.14543，无法核实）",
        "site_id": "js-lianyungang-shipengshanmoya",
    },
    "河北": {
        "name": "水岩寺遗址",
        "loc": "河北省秦皇岛市昌黎县碣石山主峰仙台顶南麓宝峰台",
        "tier_hint": 3,
        "status": "已入库",
        "origin": "省保补漏核对（BC 执行 2026-12-20）",
        "note": "2026-12-20 建池并核实入库 sites（三级，省保第五批 2008；V-1-28，古遗址，辽；原址真迹；C方志〔碣石山—曹操《观沧海》地望，弱关联〕；OSM 水岩寺 node 11183756601 已核 39.743207,119.144226）",
        "site_id": "hebei-qinhuangdao-shuiyansi",
    },
}
for prov, c in CAND.items():
    p = "data/candidates/%s.json" % prov
    d = load_json(p)
    names = {x["name"] for x in d["candidates"]}
    assert c["name"] not in names, (prov, c["name"])
    d["candidates"].append(c)
    dump_json(p, d)

# ============ 3. README ============
r = open("README.md", encoding="utf-8").read()
a = "补遗漏第五批 江苏 2 + 湖北 2 + 山西 1 + 陕西 1 + 甘肃 1 共 7 条入库；当前 333 条，一级 47、二级 99、三级 187）"
b = "补遗漏第五批 江苏 2 + 湖北 2 + 山西 1 + 陕西 1 + 甘肃 1 共 7 条入库 + 省保补漏 湖北 1 + 江苏 1 + 河北 1 共 3 条入库；当前 336 条，一级 47、二级 99、三级 190）"
assert r.count(a) == 1
r = r.replace(a, b)
a2 = "│   ├── sites.geojson         # 城址/遗址数据（281 条）"
b2 = "│   ├── sites.geojson         # 城址/遗址数据（284 条）"
assert r.count(a2) == 1
r = r.replace(a2, b2)
open("README.md", "w", encoding="utf-8", newline="\n").write(r)

# ============ 4. test.mjs ============
tp = "scripts/visual/test.mjs"
t = open(tp, "rb").read().decode("utf-8")
reps = [
    ('check("initial list 333", s1.li === 333, String(s1.li));',
     'check("initial list 336", s1.li === 336, String(s1.li));'),
    ('"v0.2 · 333 个点位 · 数据持续核实中"', '"v0.2 · 336 个点位 · 数据持续核实中"'),
    ('s5.meta === "显示 333 / 333 个点位" && s5.li === 333',
     's5.meta === "显示 336 / 336 个点位" && s5.li === 336'),
    ('check("湖北 meta 20", s10.meta2 === "湖北省 · 显示 20 / 20 个点位", s10.meta2);',
     'check("湖北 meta 21", s10.meta2 === "湖北省 · 显示 21 / 21 个点位", s10.meta2);'),
]
for old, new in reps:
    assert old in t, old[:60]
    t = t.replace(old, new)
open(tp, "wb").write(t.encode("utf-8"))

# ============ 5. docs/00 ============
line_pool = (
    "- 2026-12-20 | 省保补漏候选池建池（用户令「入池核实」；依据 BC 省保补漏核对：3 条省保此前仅在移出条目摘要中提及、无独立条目）："
    "新增待核实 3 条——湖北 1：虎牙山盐运纤道（省保第三批 1992-12-16，3-97，古建筑，清，宜昌市猇亭区）；"
    "江苏 1：石棚山摩崖题名石刻（省保第三批 1982-03，编号 248，石刻及其他，明、清，连云港市海州区）；"
    "河北 1：水岩寺遗址（省保第五批 2008，V-1-28，古遗址，辽，秦皇岛市昌黎县）；"
    "候选账本 765→768（待核实 0→3，湖北/江苏/河北各 +1）；正式数据 333 条不变，校验 0 错误；建池不单独提交，与首批合并提交 | "
    "`data/candidates/湖北.json`、`data/candidates/江苏.json`、`data/candidates/河北.json`、`docs/05-路线图.md`、本记录"
)
line_in = (
    "- 2026-12-20 | 省保补漏批 3 条入库 + 三池清空（按文保级别降序，省保 3；三条均属三国地望/传说弱关联，评三级）："
    "虎牙山盐运纤道（湖北宜昌猇亭虎牙滩，省保第三批 3-97，清，古建筑；清康熙五十三年〔1714〕荆州知府邱天英建、同治十二年〔1873〕重修，全长约 1500 米；"
    "2017 省保护范围通知中心点 30°34′22.9″N、111°23′47.4″E 已核 30.573028,111.3965；三国关联为猇亭之战虎牙山地望，C方志，disputes 并列主战场三说）、"
    "石棚山摩崖题名石刻（江苏连云港海州朐阳街道石棚山，省保第三批 1982-03，编号 248，明、清；三国关联为糜竺归葬传说，D地方传说；"
    "取 OSM 石棚山峰顶 node 13988094687 示意点 34.56071,119.14543，无法核实）、"
    "水岩寺遗址（河北秦皇岛昌黎碣石山仙台顶南麓宝峰台，省保第五批 2008，V-1-28，辽，古遗址；三国关联为碣石山—曹操《观沧海》地望，C方志，disputes 并列碣石地望诸说；"
    "OSM 水岩寺 node 11183756601 已核 39.743207,119.144226）；"
    "sites 281→284 + tombs 52，合计 333→336，一级 47、二级 99、三级 187→190；坐标 已核 200→202 / 待复核 0 / 无法核实 133→134；"
    "候选账本 768（已入库 336 / 待核实 0 / 放弃 432），湖北/江苏/河北三池清空，待办① 清零；校验 0 错误、自检 44/44 | "
    "`data/sites.geojson`、`data/candidates/湖北.json`、`data/candidates/江苏.json`、`data/candidates/河北.json`、`README.md`、`scripts/visual/test.mjs`、`docs/05-路线图.md`、本记录"
)
d0 = open("docs/00-生产线.md", encoding="utf-8").read()
if not d0.endswith("\n"):
    d0 += "\n"
assert "省保补漏候选池建池" not in d0
d0 += line_pool + "\n" + line_in + "\n"
open("docs/00-生产线.md", "w", encoding="utf-8", newline="\n").write(d0)

# ============ 6. docs/05 ============
line5_pool = (
    "- [x] 省保补漏候选池建池（2026-12-20，用户令入池核实；机读账本 3 省各 +1 待核实：湖北 虎牙山盐运纤道（省保三批 1992，清，古建筑）、"
    "江苏 石棚山摩崖题名石刻（省保三批 1982，明、清）、河北 水岩寺遗址（省保五批 2008，辽）；候选账本 765→768，待核实 0→3；正式数据 333 条不变，校验 0 错误；"
    "建池不单独提交，与首批合并提交）"
)
line5_in = (
    "- [x] 省保补漏批 3 条入库 + 三池清空（2026-12-20；按文保级别降序，省保 3，均属三国地望/传说弱关联评三级："
    "虎牙山盐运纤道（湖北宜昌猇亭，省保三批 3-97，清，古建筑；康熙五十三年〔1714〕邱天英建、同治十二年〔1873〕重修；2017 省保护范围通知中心点 30°34′22.9″N、111°23′47.4″E 已核；"
    "三国关联为猇亭之战虎牙山地望，C方志，disputes 并列主战场三说）、"
    "石棚山摩崖题名石刻（江苏连云港海州，省保三批 1982-03，编号 248，明、清；三国关联为糜竺归葬传说，D地方传说；OSM 石棚山峰顶示意点，无法核实）、"
    "水岩寺遗址（河北秦皇岛昌黎，省保五批 2008，V-1-28，辽，古遗址；三国关联为碣石山—曹操《观沧海》地望，C方志，disputes 并列碣石地望诸说；OSM 水岩寺 node 已核）；"
    "sites 281→284 + tombs 52，合计 333→336，一级 47、二级 99、三级 187→190；坐标 已核 200→202 / 无法核实 133→134；"
    "候选账本 768=已入库 336/待核实 0/放弃 432，三池清空；待办① 清零；校验 0 错误、自检 44/44）"
)
d5 = open("docs/05-路线图.md", encoding="utf-8").read()
lines = d5.splitlines()
idx = next(i for i, l in enumerate(lines) if l.startswith("- [x] 补遗漏五批复审全修"))
assert "省保补漏候选池建池" not in d5
lines.insert(idx + 1, line5_pool)
lines.insert(idx + 2, line5_in)
open("docs/05-路线图.md", "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")

print("seed batch applied: sites +3, ledgers +3, README/test/docs updated")
