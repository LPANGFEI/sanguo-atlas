import json
from pathlib import Path

p = Path("data/sites.geojson")
d = json.loads(p.read_text(encoding="utf-8"))
new_ids = {
    "sc-luzhou-chunqiuci", "sc-chengdu-chengxiangwenwumiao", "sd-rizhao-juguogucheng",
    "sd-weifang-yinglinggucheng", "hubei-xiangyang-linjuchengyizhi",
    "hn-yongzhou-linglingwenwushuangmiao", "hn-xiangtan-beiwushenghuiguan",
    "hn-yiyang-meichengwenwumiao",
}
assert not ({f["properties"]["id"] for f in d["features"]} & new_ids)


def feat(props):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [props["lng"], props["lat"]]}, "properties": props}


def base(**kw):
    props = {
        "category": "祠庙", "tier": 2, "related_people": [], "related_events": [], "year": "",
        "evidence_level": "C方志", "entity_nature": "原址真迹", "disputes": [],
        "opening_hours": "以管理方公告为准", "ticket": "以管理方公告为准", "visitable": True,
        "nearby": [], "media": [], "updated_at": "2026-12-20", "review_status": "已核", "contributors": [],
    }
    props.update(kw)
    return props


entries = [
    base(
        id="sc-luzhou-chunqiuci", name="春秋祠", aliases=["叙永春秋祠", "陕西会馆"],
        province="四川省", city="泸州市", county="叙永县",
        address="叙永镇中城社区南大街 4 号", lat=28.17212, lng=105.4374,
        related_people=["关羽"],
        summary="春秋祠位于泸州市叙永县叙永镇南大街，前身明天启年间关帝庙，清光绪二十六年（1900）山陕盐商拆建为会馆（别名陕西会馆），主祀关羽（关公好读《春秋左氏传》故名）；为全国重点文物保护单位（第六批，2006，6-0719）。",
        sources=[
            {"text": "国务院关于核定并公布第六批全国重点文物保护单位的通知（国发〔2006〕19号）", "note": "6-0719 春秋祠，清，四川省叙永县", "url": "https://www.mct.gov.cn/whzx/ggtz/200606/t20060609_694678.htm"},
            {"text": "维基百科·春秋祠", "note": "条目坐标 28.17212,105.4374", "url": "https://zh.wikipedia.org/wiki/春秋祠"},
            {"text": "百度百科·春秋祠", "note": "前身明天启关帝庙，清光绪二十六年山陕盐商拆建，别名陕西会馆，主祀关羽"},
        ],
        status="国保单位；清代会馆建筑群（前身明天启关帝庙），主祀关羽",
        honors=["全国重点文物保护单位（第六批，2006）"],
        data_sources=[
            "国务院第六批全国重点文物保护单位名录（6-0719）",
            "维基百科·春秋祠；百度百科·春秋祠",
            "维基数据 Q21017669（28.17212,105.4374，zhwiki 条目「春秋祠」）单来源；OSM/Photon 无对应实体",
            "2026-12-20 新口径二级候选池入库核实：对标先例 自贡桓侯宫（二级）",
        ],
    ),
    base(
        id="sc-chengdu-chengxiangwenwumiao", name="城厢文武庙", aliases=["城厢文庙", "城厢武庙", "金堂文武庙"],
        province="四川省", city="成都市", county="青白江区",
        address="城厢镇（文庙；武庙正殿在城厢中学内）", lat=30.860936, lng=104.315999,
        related_people=["孔子", "关羽", "岳飞"],
        summary="城厢文武庙位于成都市青白江区城厢镇，由文庙（始建北宋嘉祐二年〔1057〕，2025 年修缮重开）与武庙（清嘉庆年间迁建，正殿在城厢中学内，祀关羽，民国四年合祀岳飞改关岳庙）合称；为四川省文物保护单位（第八批，2012，序号 94）。",
        sources=[
            {"text": "四川省人民政府关于公布第八批省级文物保护单位的通知（2012-07-16）", "note": "序号 94 城厢文武庙，古建筑，清，成都市青白江区"},
            {"text": "维基百科·金堂文武庙", "note": "条目坐标 30.860936,104.315999", "url": "https://zh.wikipedia.org/wiki/金堂文武廟"},
            {"text": "百度百科·城厢文武庙", "note": "文庙始建北宋嘉祐二年，2025 年修缮重开；武庙清嘉庆迁建城厢中学内，民国四年合祀岳飞改关岳庙"},
        ],
        status="省保单位；文庙、武庙两庙合称；文庙 2025 年修缮重开，武庙正殿在城厢中学内",
        honors=["四川省文物保护单位（第八批，2012，序号 94）", "成都市文物保护单位（1981）"],
        data_sources=[
            "四川省第八批省级文物保护单位名录（序号 94）",
            "维基百科·金堂文武庙；百度百科·城厢文武庙",
            "OpenStreetMap way 1539762502 文庙（30.860876,104.316063）与维基数据 Q21018304（30.860936,104.315999）约 7 米互证已核；坐标取文庙，武庙正殿在城厢中学内另址",
            "2026-12-20 新口径二级候选池入库核实：对标先例 资中文庙和武庙（二级）",
        ],
    ),
    base(
        id="sd-rizhao-juguogucheng", name="莒国故城", aliases=[],
        category="遗址", province="山东省", city="日照市", county="莒县",
        address="县城城区（外城西北角城子口残墙约 200 米）", lat=35.582134, lng=118.833275,
        related_people=["徐盛"], evidence_level="B正史明确", coord_status="无法核实",
        summary="莒国故城位于日照市莒县县城城区，东周至汉代故城；汉魏莒县沿此城，三国吴将徐盛为琅邪莒人（《三国志·徐盛传》）；外城西北角城子口残存城墙约 200 米，为山东省文物保护单位（第一批，1977 年重新公布）。",
        sources=[
            {"text": "《三国志·吴书·徐盛传》", "note": "徐盛字文向，琅邪莒人也", "url": "https://zh.wikisource.org/wiki/三國志/卷55"},
            {"text": "山东省第一批省级文物保护单位名单（1977-12-23 重新公布）", "note": "1-87 莒国故城，古遗址"},
            {"text": "维基百科·莒国故城", "note": "故城位于莒县县城城区，2016 年起遗址内建莒国古城文旅项目", "url": "https://zh.wikipedia.org/wiki/莒国故城"},
        ],
        status="省保单位；故城遗址，外城西北角城子口残墙约 200 米；2016 年起遗址内建莒国古城文旅项目",
        honors=["山东省文物保护单位（第一批，1977 年重新公布）"],
        data_sources=[
            "山东省第一批省保名录（1-87）",
            "《三国志·吴书·徐盛传》；维基百科·莒国故城",
            "示意点：OpenStreetMap way 1018944803「莒国故城」（35.582134,118.833275，leisure=park，莒国古城文旅项目位于故城遗址内，非城墙本体；故城本体无公开 WGS-84 点位）",
            "2026-12-20 坐标复核：维基数据 Q6298685 无 P625，OSM/Photon 仅文旅项目面要素，取示意点，无法核实",
            "2026-12-20 新口径二级候选池入库核实：对标先例 曲城故城遗址（二级）",
        ],
    ),
    base(
        id="sd-weifang-yinglinggucheng", name="营陵故城址", aliases=["营陵故城", "营陵故城址（含窦公渠）"],
        category="遗址", province="山东省", city="潍坊市", county="昌乐县",
        address="营丘镇古城村（省保名单原作昌乐县河头乡古城村）", lat=36.5257, lng=118.986,
        related_people=["是仪"], evidence_level="B正史明确", coord_status="无法核实",
        summary="营陵故城址位于潍坊市昌乐县营丘镇古城村（省保名单原作河头乡古城村），东周、汉、唐故城；汉北海国营陵县治，三国吴尚书仆射是仪为北海营陵人（《三国志·是仪传》）；外城周长约 4.5 公里，内城湮没压于古城村下，内城东北角外存唐嗣圣元年窦公渠碑；为山东省文物保护单位（第二批，1992，序号 197）。",
        sources=[
            {"text": "《三国志·吴书·是仪传》", "note": "是仪字子羽，北海营陵人也", "url": "https://zh.wikisource.org/wiki/三國志/卷62"},
            {"text": "山东省第二批省级文物保护单位名单（1992-06，鲁政发〔1992〕77 号）", "note": "序号 197、分类号 118 营陵故城址，东周、汉、唐，昌乐县河头乡古城村"},
            {"text": "维基百科·营陵故城址", "note": "条目载故城沿革与窦公渠碑", "url": "https://zh.wikipedia.org/wiki/营陵故城址"},
        ],
        status="省保单位；故城遗址（外城周长约 4.5 公里，内城湮没于古城村下；存唐嗣圣元年窦公渠碑）",
        honors=["山东省文物保护单位（第二批，1992，序号 197）"],
        data_sources=[
            "山东省第二批省保名录（1992，序号 197）",
            "《三国志·吴书·是仪传》；维基百科·营陵故城址",
            "示意点：OpenStreetMap node 3980448199 营丘镇（36.5257,118.986，place=town，镇级示意点，非城址本体）",
            "2026-12-20 坐标复核：维基数据 Q17033205 无 P625，OSM/Photon 无本体要素，取营丘镇示意，无法核实",
            "2026-12-20 新口径二级候选池入库核实：对标先例 朱虚故城、曲城故城遗址（均二级）",
        ],
    ),
    base(
        id="hubei-xiangyang-linjuchengyizhi", name="临沮城遗址", aliases=["临沮城"],
        category="遗址", province="湖北省", city="襄阳市", county="南漳县",
        address="胡营镇临沮岗村杨家洲东北（清凉河与蛮河交汇台地）", lat=31.776921, lng=111.833177,
        related_people=["关羽", "关平"], related_events=["关羽败走临沮"],
        evidence_level="B正史明确", coord_status="无法核实",
        disputes=[{
            "topic": "临沮地望",
            "positions": [
                {"claim": "南漳临沮岗说", "evidence": "湖北省保名录（第三批，1992）载临沮城遗址位于襄阳市南漳县胡营镇临沮岗村；《三国志·关羽传》「斩羽及子平于临沮」", "sources": ["湖北省文物局省保名录", "《三国志·蜀书·关羽传》"]},
                {"claim": "远安说（旧说）", "evidence": "旧资料曾将临沮城系于远安县境；2026-12-20 省保名录核对订正为南漳县（同名不同县）", "sources": ["docs/09 旧行", "2026-12-20 省保名录核对"]},
            ],
            "mainstream": None,
        }],
        summary="临沮城遗址位于襄阳市南漳县胡营镇临沮岗村杨家洲东北、清凉河与蛮河交汇台地，面积约 60 万平方米的汉代遗址，采集泥质灰陶、绳纹筒瓦板瓦等；《三国志·关羽传》载「斩羽及子平于临沮」，地望有南漳、远安诸说（并列）；为湖北省文物保护单位（第三批，1992，公布时代周、汉）。",
        sources=[
            {"text": "《三国志·蜀书·关羽传》", "note": "斩羽及子平于临沮", "url": "https://zh.wikisource.org/wiki/三國志/卷36"},
            {"text": "湖北省第三批省级文物保护单位名单（1992-12-16）", "note": "临沮城遗址，古文化遗址，公布时代周、汉，襄阳市南漳县"},
            {"text": "湖北省文物局·省级文物保护单位名录", "note": "临沮城遗址属襄阳市南漳县（同名不同县，省名录仅南漳 1 条）"},
        ],
        status="省保单位；汉代城址（面积约 60 万平方米，采集泥质灰陶、绳纹筒瓦板瓦等）",
        honors=["湖北省文物保护单位（第三批，1992）"],
        data_sources=[
            "湖北省第三批省保名录（1992）",
            "《三国志·蜀书·关羽传》",
            "示意点：OpenStreetMap 南漳县 relation 3216585（31.776921,111.833177，place=city，县级示意点；胡营镇临沮岗村无 OSM 节点）",
            "2026-12-20 坐标复核：Wikidata 无条目、OSM/Photon 无遗址要素，取县级示意，无法核实",
            "2026-12-20 边界核对：旧 docs/09 误记宜昌市远安县（同名不同县），订正属地为襄阳市南漳县",
            "2026-12-20 新口径二级候选池入库核实：对标先例 瑜城村城址、朱虚故城、曲城故城遗址（均二级）",
        ],
    ),
    base(
        id="hn-yongzhou-linglingwenwushuangmiao", name="零陵文武双庙", aliases=["零陵文庙", "零陵武庙", "零陵关帝庙"],
        province="湖南省", city="永州市", county="零陵区",
        address="零陵区（文庙在城内东门巷；武庙在古城东山景区）", lat=26.22048, lng=111.61477,
        related_people=["孔子", "关羽"],
        summary="零陵文武双庙位于永州市零陵区，文庙在城内东门巷（宋嘉定元年〔1208〕始建，清乾隆四十年重建，祀孔子），武庙在古城东山景区（又名关帝庙，祀关羽，现存正殿清光绪十年〔1884〕建，2017 年陈列布展），两庙合称；为全国重点文物保护单位（第七批，2013，7-1258-3-556）。",
        sources=[
            {"text": "国务院关于核定并公布第七批全国重点文物保护单位的通知（国发〔2013〕13号）", "note": "7-1258-3-556 零陵文武双庙，清，湖南省永州市", "url": "https://zh.wikisource.org/wiki/国务院关于核定并公布第七批全国重点文物保护单位的通知"},
            {"text": "百度百科·零陵文武双庙", "note": "文庙在城内东门巷，武庙在古城东山景区；武庙又名关帝庙，祀关羽，现存正殿清光绪十年建"},
        ],
        status="国保单位；文庙、武庙两处（分处城内东门巷与古城东山景区）；武庙正殿存清光绪十年建",
        honors=["全国重点文物保护单位（第七批，2013，7-1258-3-556）"],
        data_sources=[
            "国务院第七批全国重点文物保护单位名录（7-1258-3-556）",
            "百度百科·零陵文武双庙",
            "OpenStreetMap way 1251051317 零陵武庙（26.220387,111.614431）与维基数据 Q133306863（26.22048,111.61477）约 35 米互证已核；文庙 OSM way 1449537614（26.215427,111.61591，东门巷，约 560 米外另址）；坐标取武庙",
            "2026-12-20 新口径二级候选池入库核实：对标先例 资中文庙和武庙（二级）",
        ],
    ),
    base(
        id="hn-xiangtan-beiwushenghuiguan", name="北五省会馆", aliases=["关圣殿", "湘潭关圣殿"],
        province="湖南省", city="湘潭市", county="雨湖区",
        address="雨湖区平政路 392 号", lat=27.85918, lng=112.90617,
        related_people=["关羽"],
        summary="北五省会馆（俗称关圣殿）位于湘潭市雨湖区平政路 392 号，清康熙初晋、陕、甘、豫、鲁商民建，主祀关帝，为湖南保存最完整、规模最大的关庙建筑群；为全国重点文物保护单位（第七批，2013，7-1256-3-554）。",
        sources=[
            {"text": "国务院关于核定并公布第七批全国重点文物保护单位的通知（国发〔2013〕13号）", "note": "7-1256-3-554 北五省会馆，清，湖南省湘潭市", "url": "https://zh.wikisource.org/wiki/国务院关于核定并公布第七批全国重点文物保护单位的通知"},
            {"text": "维基百科·北五省会馆", "note": "清康熙初五省商民建，主祀关帝，正门额题「关圣殿」", "url": "https://zh.wikipedia.org/wiki/北五省会馆"},
            {"text": "百度百科·北五省会馆", "note": "位于湘潭市雨湖区平政路 392 号，湖南保存最完整最大关庙"},
        ],
        status="国保单位；清代会馆/关庙建筑群，主祀关帝，正门额题「关圣殿」",
        honors=["全国重点文物保护单位（第七批，2013，7-1256-3-554）"],
        data_sources=[
            "国务院第七批全国重点文物保护单位名录（7-1256-3-554）",
            "维基百科·北五省会馆；百度百科·北五省会馆",
            "维基数据 Q117437452（27.85918,112.90617，zhwiki 条目「北五省会馆」）单来源；OSM/Photon 无对应实体",
            "2026-12-20 新口径二级候选池入库核实：对标先例 自贡桓侯宫（二级）",
        ],
    ),
    base(
        id="hn-yiyang-meichengwenwumiao", name="梅城文武庙古建筑群", aliases=["梅城文武庙"],
        province="湖南省", city="益阳市", county="安化县",
        address="梅城镇安化一中校园内", lat=28.14195, lng=111.64016,
        related_people=["孔子", "关羽"],
        summary="梅城文武庙古建筑群位于益阳市安化县梅城镇安化一中校园内，含文庙（祀孔子，清乾隆十二年〔1747〕迁现址）、武庙（关圣祠，祀关羽，清道光二十一年〔1841〕移建现址）、培英堂、安化县立简易乡村师范学校旧址 4 项，约 7000 平方米；为全国重点文物保护单位（第八批，2019，8-0400-3-203）。",
        sources=[
            {"text": "国家文物局·第八批全国重点文物保护单位名单（2019）", "note": "8-0400-3-203 梅城文武庙古建筑群，清至民国，湖南省安化县", "url": "http://www.ncha.gov.cn/art/2019/10/18/art_2289_157100.html"},
            {"text": "百度百科·梅城文武庙古建筑群", "note": "含文庙、武庙（关圣祠）、培英堂、安化县立简易乡村师范学校旧址 4 项约 7000 平方米，在安化一中校园内"},
        ],
        status="国保单位；文庙、武庙、培英堂、安化县立简易乡村师范学校旧址 4 项（约 7000 平方米），位于安化一中校园内",
        honors=["全国重点文物保护单位（第八批，2019，8-0400-3-203）"],
        data_sources=[
            "国家文物局·第八批全国重点文物保护单位名单（8-0400-3-203）",
            "百度百科·梅城文武庙古建筑群",
            "维基数据 Q133309233（28.14195,111.64016，国保实体，无 zhwiki 链接）单来源；OSM/Photon 无对应要素",
            "2026-12-20 新口径二级候选池入库核实：对标先例 资中文庙和武庙、零陵文武双庙（均二级）",
        ],
    ),
]

ids = {"sc-luzhou-chunqiuci", "sc-chengdu-chengxiangwenwumiao", "sd-rizhao-juguogucheng", "sd-weifang-yinglinggucheng", "hubei-xiangyang-linjuchengyizhi", "hn-yongzhou-linglingwenwushuangmiao", "hn-xiangtan-beiwushenghuiguan", "hn-yiyang-meichengwenwumiao"}
assert len(entries) == 8
for props in entries:
    assert props["id"] in ids
    d["features"].append(feat(props))
with open("data/sites.geojson", "w", encoding="utf-8", newline="\n") as fh:
    fh.write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
print("features now", len(d["features"]))


def edit_cand(fn, name, sid, extra):
    fp = Path("data/candidates") / fn
    dd = json.loads(fp.read_text(encoding="utf-8"))
    hit = 0
    for c in dd["candidates"]:
        if c["name"] == name:
            assert c["status"] == "待核实", (c["name"], c["status"])
            c["status"] = "已入库"
            c["site_id"] = sid
            c["note"] = (c.get("note", "") + "；" if c.get("note") else "") + extra
            hit += 1
    assert hit == 1, (fn, name, hit)
    with open(fp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(dd, ensure_ascii=False, indent=2) + "\n")


edit_cand("四川.json", "叙永春秋祠", "sc-luzhou-chunqiuci", "2026-12-20 入库二级（sites）：B/祠庙 原址真迹；坐标维基数据 Q21017669 单来源已核；对标先例 自贡桓侯宫")
edit_cand("四川.json", "城厢文武庙", "sc-chengdu-chengxiangwenwumiao", "2026-12-20 入库二级（sites）：C方志/祠庙 原址真迹；坐标 OSM 文庙 + 维基数据 Q21018304 约 7 米互证已核；对标先例 资中文庙和武庙")
edit_cand("山东.json", "莒国故城", "sd-rizhao-juguogucheng", "2026-12-20 入库二级（sites）：B正史（徐盛传）/遗址 原址真迹；坐标无法核实，示意点 OSM 莒国故城 park；对标先例 曲城故城遗址")
edit_cand("山东.json", "营陵故城址（含窦公渠）", "sd-weifang-yinglinggucheng", "2026-12-20 入库二级（sites）：B正史（是仪传）/遗址 原址真迹；坐标无法核实，示意点 OSM 营丘镇 node；对标先例 朱虚故城、曲城故城遗址")
edit_cand("湖北.json", "临沮城遗址", "hubei-xiangyang-linjuchengyizhi", "2026-12-20 入库二级（sites）：B正史（关羽传）/遗址 原址真迹；地望南漳/远安并列入 disputes；坐标无法核实，示意点 OSM 南漳县；对标先例 瑜城村城址、朱虚故城、曲城故城遗址")
edit_cand("湖南.json", "零陵文武双庙", "hn-yongzhou-linglingwenwushuangmiao", "2026-12-20 入库二级（sites）：C方志/祠庙 原址真迹；坐标 OSM 武庙 + 维基数据 Q133306863 约 35 米互证已核（文庙另址）；对标先例 资中文庙和武庙")
edit_cand("湖南.json", "北五省会馆", "hn-xiangtan-beiwushenghuiguan", "2026-12-20 入库二级（sites）：C方志/祠庙 原址真迹；坐标维基数据 Q117437452 单来源已核；对标先例 自贡桓侯宫")
edit_cand("湖南.json", "梅城文武庙古建筑群", "hn-yiyang-meichengwenwumiao", "2026-12-20 入库二级（sites）：C方志/祠庙 原址真迹；坐标维基数据 Q133309233 单来源已核；对标先例 资中文庙和武庙、零陵文武双庙")
print("candidates updated")
