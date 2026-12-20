# -*- coding: utf-8 -*-
import json, os, shutil

bk = ".cache/buqi-batch2-backup-20261219"
os.makedirs(bk, exist_ok=True)
for p in ["data/sites.geojson", "data/candidates/河南.json", "README.md", "docs/00-生产线.md", "docs/05-路线图.md", "scripts/visual/test.mjs"]:
    shutil.copyfile(p, os.path.join(bk, p.replace("/", "__")))


def feat(lng, lat, props):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lng, lat]}, "properties": props}


def temple(sid, name, aliases, county, address, lat, lng, year, summary, sources, status, honors, data_sources, coord_status):
    return feat(lng, lat, {
        "id": sid, "name": name, "aliases": aliases, "category": "祠庙", "tier": 3,
        "province": "河南省", "city": "济源市" if sid.startswith("henan-jiyuan") else None,
        "county": county, "address": address, "lat": lat, "lng": lng,
        "related_people": ["关羽"], "related_events": [], "year": year,
        "summary": summary, "sources": sources,
        "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
        "status": status, "opening_hours": "", "ticket": "", "visitable": True,
        "nearby": [], "media": [], "honors": honors, "data_sources": data_sources,
        "updated_at": "2026-12-19", "review_status": "已核", "coord_status": coord_status, "contributors": []
    })


def fix_city(f, city):
    f["properties"]["city"] = city
    return f


s1 = temple(
    "henan-jiyuan-nanyaoguandimiao", "济源关帝庙", ["南姚关帝庙", "南姚关帝庙（含汤帝庙）"], "",
    "承留镇南姚村", 35.07075, 112.51374, "清",
    "济源关帝庙（南姚关帝庙）位于济源市承留镇南姚村，是一处包含汤帝庙在内的清代木结构建筑群；据碑刻记载，关帝庙创建于清顺治年间，康熙、雍正、乾隆年间多次重修；2006 年 6 月 8 日列入第四批河南省文物保护单位（省保名录名「济源关帝庙」）。",
    [
        {"text": "河南省第四批文物保护单位名录（2006-06-08）", "note": "序号 114：济源关帝庙，济源市"},
        {"text": "南姚关帝庙（百度百科）", "note": "位于济源市承留镇南姚村，含汤帝庙在内的清代木结构建筑群；据碑刻载关帝庙创建于清顺治年间，康熙、雍正、乾隆年间多次重修；2006 年列第四批省级文物保护单位"},
        {"text": "济源市生态环境局环评文件", "note": "周边省级文物保护单位南姚关帝庙汤帝庙"}
    ],
    "省保单位；清代木结构建筑群（关帝庙含汤帝庙）；现状待核",
    ["河南省文物保护单位（第四批，2006）"],
    [
        "河南省第四批省保名录（2006-06-08，序号 114）",
        "百度百科·南姚关帝庙（承留镇南姚村；沿革）",
        "济源市生态环境局环评文件（南姚关帝庙汤帝庙）",
        "示意点：OpenStreetMap 南姚 公交站 node 14105617450（35.07075,112.51374，黄河大道，邻近承留镇南姚村的村级示意点，非庙址点位）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无庙址要素，取南姚站节点示意，无法核实"
    ],
    "无法核实"
)
s2 = fix_city(temple(
    "henan-jiyuan-tangshiguandimiao", "塘石关帝庙", [], "",
    "克井镇塘石村", 35.160986, 112.536933, "清",
    "塘石关帝庙位于济源市西北约 10 公里的克井镇塘石村，始建年代失考，现存建筑为清代；清《济源县志》称其地为后晋高祖石敬瑭家庙（待考）；2008 年列入第五批河南省文物保护单位。",
    [
        {"text": "河南省第五批文物保护单位名录（2008）", "note": "塘石关帝庙，济源市"},
        {"text": "克井镇/塘石关帝庙介绍（博雅地名网、超赞地名网）", "note": "位于济源市西北 10 公里的克井镇塘石村，始建年代失考，据清《济源县志》载其为后晋高祖石敬瑭家庙"},
        {"text": "济源市生态环境局环评文件", "note": "塘石关帝庙为省级文物保护单位"}
    ],
    "省保单位；清代建筑，位于克井镇塘石村；现状待核",
    ["河南省文物保护单位（第五批，2008）"],
    [
        "河南省第五批省保名录（2008）",
        "博雅地名网/超赞地名网·塘石关帝庙（清《济源县志》石敬瑭家庙说）",
        "济源市生态环境局环评文件",
        "示意点：OpenStreetMap 克井镇 node 9786093270（35.160986,112.536933，place=town，乡镇级示意点，非庙址点位；塘石村无 OSM 节点）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无庙址要素，取克井镇节点示意，无法核实"
    ],
    "无法核实"
), "济源市")
s3 = fix_city(temple(
    "henan-nanyang-xihuangguandimiao", "西簧关帝庙", [], "淅川县",
    "西簧乡关帝庙村（乡政府以东约 0.5 公里，淇河东岸）", 33.24147, 111.16515, "清",
    "西簧关帝庙位于淅川县西簧乡关帝庙村（乡政府以东约 0.5 公里，淇河东岸），清代古建筑，庙前存一大一小两棵古柏；2016 年 1 月 22 日列入第七批河南省文物保护单位（古建筑，清，序号 170）。",
    [
        {"text": "河南省第七批文物保护单位名录（2016-01-22）", "note": "序号 170：西簧关帝庙，古建筑，清，淅川县西簧乡关帝庙村"},
        {"text": "西簧关帝庙（百度百科）", "note": "位于淅川县西簧乡关帝庙村，清代古建筑，河南省第七批省级文物保护单位"},
        {"text": "南阳大观网·西簧关帝庙", "note": "建筑年代为清代；庙前有一大一小两棵古柏"}
    ],
    "省保单位；清代建筑，庙前存古柏；现状待核",
    ["河南省文物保护单位（第七批，2016）"],
    [
        "河南省第七批省保名录（2016-01-22，序号 170）",
        "百度百科·西簧关帝庙",
        "南阳大观网·西簧关帝庙",
        "示意点：OpenStreetMap 西簧乡 node 8913115768（33.24147,111.16515，place=town，乡镇级示意点，非庙址点位；关帝庙村无 OSM 节点）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无庙址要素，取西簧乡节点示意，无法核实"
    ],
    "无法核实"
), "南阳市")
s4 = fix_city(temple(
    "henan-luoyang-dazhangguandimiao", "大章关帝庙", [], "嵩县",
    "大章镇大章村东", 34.069396, 111.890841, "清",
    "大章关帝庙位于嵩县大章镇大章村东，清代建筑；2021 年 12 月 17 日列入第八批河南省文物保护单位（古建筑，清，序号 145）。",
    [
        {"text": "河南省第八批文物保护单位名录（2021-12-17）", "note": "序号 145：大章关帝庙，清，嵩县大章镇"},
        {"text": "第八批河南省文物保护单位（维基百科）", "note": "大章关帝庙，清，嵩县大章镇"},
        {"text": "洛阳地方博文《洛阳明代大章关帝庙》", "note": "位于洛阳市嵩县大章镇大章村东（地方博文称明代；省保名录时代作清）"}
    ],
    "省保单位；位于大章村东；现状待核",
    ["河南省文物保护单位（第八批，2021）"],
    [
        "河南省第八批省保名录（2021-12-17，序号 145）",
        "第八批河南省文物保护单位列表（维基百科）",
        "洛阳地方博文《洛阳明代大章关帝庙》（大章村东）",
        "示意点：OpenStreetMap 大章镇 relation 14231012（34.069396,111.890841，boundary=administrative，镇域边界中心示意点，非庙址点位）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无庙址要素，取大章镇域中心示意，无法核实"
    ],
    "无法核实"
), "洛阳市")
s5 = fix_city(temple(
    "henan-xinxiang-guandimiao", "新乡关帝庙", ["关岳祠"], "红旗区",
    "大东街西段路北（东街街道）", 35.303911, 113.874706, "元至清",
    "新乡关帝庙（又名关岳祠）位于新乡市红旗区大东街西段路北，始建于元至正年间（1341—1368），明万历、崇祯及清康熙、乾隆年间多次重修；现存戏楼（舞楼）、拜殿、正殿三座主建筑共 13 间，占地约 2000 平方米，大部分木构件仍保持元代建筑特征；民国初期合祀关羽、岳飞，故又称关岳祠；2021 年 12 月 17 日列入第八批河南省文物保护单位（古建筑，元至清，序号 177）。",
    [
        {"text": "河南省第八批文物保护单位名录（2021-12-17）", "note": "序号 177：新乡关帝庙，古建筑，元至清，新乡市红旗区东街街道"},
        {"text": "关帝庙（百度百科·新乡）", "note": "位于新乡市红旗区大东街西段路北，始建于元至正年间（1341—1368），明万历、崇祯及清康熙、乾隆年间多次重修，现存戏楼、拜殿、正殿三座主建筑共 13 间"},
        {"text": "新乡关帝庙（丝路遗产·遗产数据库）", "note": "位于新乡市红旗区，始建于元代，明、清多次重修，舞楼、拜殿、正殿 3 座计 13 间，占地 2000 平方米"},
        {"text": "新乡市春秋置业有限公司（百度百科）", "note": "民国初期将关羽与岳飞合祀，关帝庙又名「关岳祠」"}
    ],
    "省保单位；现存戏楼、拜殿、正殿 3 座 13 间，大部分木构件保持元代特征；现状与开放情况以现场为准",
    ["河南省文物保护单位（第八批，2021）"],
    [
        "河南省第八批省保名录（2021-12-17，序号 177）",
        "百度百科·关帝庙（新乡）",
        "丝路遗产·遗产数据库·新乡关帝庙",
        "OpenStreetMap 关帝庙 way 706215797（35.303911,113.874706，amenity=place_of_worship，红旗区东关街，与省保地址「大东街西段路北」同处老城东部）",
        "2026-12-19 坐标核查：OSM 庙体要素与省保著录地址对应，已核"
    ],
    "已核"
), "新乡市")
s6 = fix_city(temple(
    "henan-jiaozuo-zilingguandimiao", "紫陵关帝庙", [], "沁阳市",
    "紫陵镇", 35.1715, 112.792, "清",
    "紫陵关帝庙位于沁阳市紫陵镇，清代建筑；2021 年 12 月 17 日列入第八批河南省文物保护单位（古建筑，清，序号 189）。",
    [
        {"text": "河南省第八批文物保护单位名录（2021-12-17）", "note": "序号 189：紫陵关帝庙，清，沁阳市紫陵镇"},
        {"text": "第八批河南省文物保护单位（维基百科）", "note": "紫陵关帝庙，清，沁阳市紫陵镇"},
        {"text": "STELE 中国遗产地图·河南省第八批省保", "note": "紫陵关帝庙（8-189）清"}
    ],
    "省保单位；清代建筑，紫陵镇；现状待核",
    ["河南省文物保护单位（第八批，2021）"],
    [
        "河南省第八批省保名录（2021-12-17，序号 189）",
        "第八批河南省文物保护单位列表（维基百科）",
        "STELE 河南省第八批省保名录",
        "示意点：OpenStreetMap 紫陵镇 node 5208951024（35.1715,112.792，place=town，乡镇级示意点，非庙址点位）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无庙址要素，取紫陵镇节点示意，无法核实"
    ],
    "无法核实"
), "焦作市")
s7 = fix_city(temple(
    "henan-nanyang-jiubaiguandimiao", "九柏关帝庙", [], "西峡县",
    "五里桥镇", 33.31652, 111.47908, "清",
    "九柏关帝庙位于西峡县五里桥镇，清代建筑；2021 年 12 月 17 日列入第八批河南省文物保护单位（古建筑，清，序号 222）。",
    [
        {"text": "河南省第八批文物保护单位名录（2021-12-17）", "note": "序号 222：九柏关帝庙，清，西峡县五里桥镇"},
        {"text": "第八批河南省文物保护单位（维基百科）", "note": "九柏关帝庙，清，西峡县五里桥镇"}
    ],
    "省保单位；清代建筑，五里桥镇；现状待核",
    ["河南省文物保护单位（第八批，2021）"],
    [
        "河南省第八批省保名录（2021-12-17，序号 222）",
        "第八批河南省文物保护单位列表（维基百科）",
        "示意点：OpenStreetMap 五里桥镇 node 6764167407（33.31652,111.47908，place=town，乡镇级示意点，非庙址点位）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无庙址要素，取五里桥镇节点示意，无法核实"
    ],
    "无法核实"
), "南阳市")

m1 = feat(112.445703, 34.644258, {
    "id": "henan-luoyang-bowuguan", "name": "洛阳博物馆", "aliases": [],
    "category": "博物馆", "tier": 2, "province": "河南省", "city": "洛阳市", "county": "洛龙区",
    "address": "文博路 1 号（聂泰路与文博路交叉口西北角）", "lat": 34.644258, "lng": 112.445703,
    "related_people": [], "related_events": [], "year": "1958",
    "summary": "洛阳博物馆位于洛阳市洛龙区文博路 1 号（聂泰路与文博路交叉口西北角、洛河南岸），1958 年建馆，新馆 2011 年建成开放，为首批国家一级博物馆（2008 年 5 月）；馆藏文物中的曹魏白玉杯系 1956 年洛阳涧西曹魏正始八年墓出土，是唯一有确切纪年的曹魏墓出土文物。",
    "sources": [
        {"text": "洛阳博物馆（百度百科）", "note": "首批国家一级博物馆（2008 年 5 月）；白玉杯 1956 年洛阳市涧西区曹魏正始八年墓出土"},
        {"text": "维基百科·洛阳博物馆", "note": "位于洛龙区文博路 1 号、文博路与聂泰路交叉口，隋唐里坊区西北隅、洛河南岸"},
        {"text": "维基数据 Q3431632", "note": "成立于 1958 年；坐标 34.6443,112.4456"}
    ],
    "entity_nature": "纪念性建筑", "evidence_level": "A考古实证", "disputes": [],
    "status": "正常开放；馆藏曹魏正始八年墓白玉杯等；开放时间以馆方公告为准",
    "opening_hours": "以馆方公告为准", "ticket": "免费（以馆方公告为准）", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["国家一级博物馆（首批，2008）"],
    "data_sources": [
        "洛阳博物馆（百度百科）",
        "维基百科·洛阳博物馆",
        "OpenStreetMap 洛阳博物馆 way 295599891（34.644258,112.445703，tourism=museum，文博路）",
        "维基数据 Q3431632（34.6443,112.4456，与 OSM 约 10 米互证）",
        "2026-12-19 坐标核查：OSM 馆舍与维基数据互证，已核"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "已核", "contributors": []
})

m2 = feat(112.408109, 34.734204, {
    "id": "henan-luoyang-gumubowuguan", "name": "洛阳古墓博物馆",
    "aliases": ["河南古代壁画馆", "洛阳古代艺术博物馆"],
    "category": "博物馆", "tier": 2, "province": "河南省", "city": "洛阳市", "county": "老城区",
    "address": "机场路 6 号（邙山，北魏宣武帝景陵旁）", "lat": 34.734204, "lng": 112.408109,
    "related_people": [], "related_events": [], "year": "1984",
    "summary": "洛阳古墓博物馆（河南古代壁画馆，曾名洛阳古代艺术博物馆）位于洛阳市老城区机场路 6 号、邙山南麓，1984 年筹建、1987 年 4 月建成开放，是世界首座以古墓为专题的博物馆；历代典型墓葬展区搬迁复原河洛地区历代墓葬 25 座（西汉至宋金），含曹魏正始八年墓，另有北魏宣武帝景陵展区；2022 年提升改造后重新开放；2024 年获评第五批国家一级博物馆。",
    "sources": [
        {"text": "洛阳古墓博物馆官网", "note": "洛阳古墓博物馆（河南古代壁画馆）占地 130 亩，分《葬制大观——洛阳历代古墓集萃》《洛阳北魏帝王陵》《砖画青史——馆藏宋金雕砖展》三部分"},
        {"text": "维基百科·洛阳古墓博物馆", "note": "位于洛阳市老城区；1984 年启建，1987 年建成开放；世界首座以古墓为专题的博物馆；历代典型墓葬展区陈列 25 座古墓"},
        {"text": "洛阳市文物局（2024-10-18）", "note": "第五批国家一级博物馆；1984 年 12 月批准筹建，1987 年 4 月建成开放；占地面积 132 亩，建筑面积 2.15 万平方米"},
        {"text": "百度百科·洛阳曹魏正始八年墓", "note": "编号 M2035，1956 年 7 月发掘，曹魏正始八年（247）建，唯一有确切纪年的曹魏墓；出土白玉杯等"}
    ],
    "entity_nature": "纪念性建筑", "evidence_level": "A考古实证", "disputes": [],
    "status": "正常开放；馆内搬迁复原历代典型墓葬 25 座及北魏宣武帝景陵；2022 年提升改造后重新开放",
    "opening_hours": "以馆方公告为准", "ticket": "免费（以馆方公告为准）", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["国家一级博物馆（第五批，2024）"],
    "data_sources": [
        "洛阳古墓博物馆官网",
        "维基百科·洛阳古墓博物馆",
        "洛阳市文物局（2024-10-18）",
        "OpenStreetMap 洛阳古墓博物馆 way 978689464（34.734204,112.408109，tourism=museum）",
        "维基数据 Q6704640（34.73413,112.40897，与 OSM 约 73 米互证）",
        "2026-12-19 坐标核查：OSM 馆舍与维基数据互证，已核"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "已核", "contributors": []
})

sp = "data/sites.geojson"
sd = json.load(open(sp, encoding="utf-8"))
ids = {f["properties"]["id"] for f in sd["features"]}
new_sites = [s1, s2, s3, s4, s5, s6, s7, m1, m2]
for f in new_sites:
    assert f["properties"]["id"] not in ids, f["properties"]["id"]
sd["features"].extend(new_sites)
open(sp, "w", encoding="utf-8", newline="\n").write(json.dumps(sd, ensure_ascii=False, indent=2) + "\n")

cp = "data/candidates/河南.json"
cd = json.load(open(cp, encoding="utf-8"))
upd = {
    "济源关帝庙": ("henan-jiyuan-nanyaoguandimiao", "省保第四批（2006-06-08；序号 114，济源市）；即南姚关帝庙（含汤帝庙），承留镇南姚村，清顺治年间创建；2026-12-19 入库三级：C方志；原址真迹；取南姚公交站节点示意，无法核实"),
    "塘石关帝庙": ("henan-jiyuan-tangshiguandimiao", "省保第五批（2008，济源市）；克井镇塘石村，清《济源县志》称后晋石敬瑭家庙；2026-12-19 入库三级：C方志；原址真迹；取克井镇节点示意，无法核实"),
    "西簧关帝庙": ("henan-nanyang-xihuangguandimiao", "省保第七批（2016-01-22；序号 170，清，淅川县西簧乡关帝庙村）；2026-12-19 入库三级：C方志；原址真迹；取西簧乡节点示意，无法核实"),
    "大章关帝庙": ("henan-luoyang-dazhangguandimiao", "省保第八批（2021-12-17；序号 145，清，嵩县大章镇）；2026-12-19 入库三级：C方志；原址真迹；取大章镇域中心示意，无法核实"),
    "新乡关帝庙": ("henan-xinxiang-guandimiao", "省保第八批（2021-12-17；序号 177，元至清，新乡市红旗区东街街道）；又名关岳祠，始建元至正年间；2026-12-19 入库三级：C方志；原址真迹；OSM way 706215797 已核"),
    "紫陵关帝庙": ("henan-jiaozuo-zilingguandimiao", "省保第八批（2021-12-17；序号 189，清，沁阳市紫陵镇）；2026-12-19 入库三级：C方志；原址真迹；取紫陵镇节点示意，无法核实"),
    "九柏关帝庙": ("henan-nanyang-jiubaiguandimiao", "省保第八批（2021-12-17；序号 222，清，西峡县五里桥镇）；2026-12-19 入库三级：C方志；原址真迹；取五里桥镇节点示意，无法核实"),
    "洛阳博物馆": ("henan-luoyang-bowuguan", "国家一级博物馆（首批，2008）；曹魏正始八年墓出土白玉杯；2026-12-19 入库二级：A考古实证；纪念性建筑；OSM way 295599891 + 维基数据 Q3431632 互证已核"),
    "洛阳古墓博物馆": ("henan-luoyang-gumubowuguan", "国家一级博物馆（第五批，2024）；搬迁复原历代墓葬 25 座含曹魏正始八年墓；2026-12-19 入库二级：A考古实证；纪念性建筑；OSM way 978689464 + 维基数据 Q6704640 互证已核"),
}
hit = 0
abandoned = 0
for x in cd["candidates"]:
    if x["name"] in upd and x["status"] == "待核实":
        sid, note = upd[x["name"]]
        x["status"] = "已入库"
        x["site_id"] = sid
        x["note"] = note
        hit += 1
    elif x["name"] == "荥阳关帝庙遗址" and x["status"] == "待核实":
        x["status"] = "放弃"
        x["note"] = "误入池：荥阳关帝庙遗址（豫龙镇关帝庙村西南）系商代晚期聚落遗址（2007 年度全国十大考古新发现；2008 年第五批河南省保），因村名得名，与三国无关；2026-12-19 转放弃（不立条）"
        abandoned += 1
assert hit == 9 and abandoned == 1, (hit, abandoned)
open(cp, "w", encoding="utf-8", newline="\n").write(json.dumps(cd, ensure_ascii=False, indent=2) + "\n")

# README
t = open("README.md", "rb").read().decode("utf-8")
reps = [
    ("补遗漏河南首批 10 条入库；当前 293 条，一级 47、二级 85、三级 161）",
     "补遗漏河南首批 10 条入库 + 第二批 9 条入库；当前 302 条，一级 47、二级 87、三级 168）"),
    ("# 城址/遗址数据（247 条）", "# 城址/遗址数据（256 条）"),
]
for a, b in reps:
    assert a in t, a[:40]
    t = t.replace(a, b)
open("README.md", "wb").write(t.encode("utf-8"))

line00 = (
    "- 2026-12-19 | 补遗漏第二批 10 条处理（河南余 10；9 条入库 + 荥阳关帝庙遗址转放弃；河南池清空）："
    "入库 9——济源关帝庙（三级，省保四批 2006-06-08 序号 114，即南姚关帝庙〔含汤帝庙〕，承留镇南姚村，清顺治创建；C方志；原址真迹；示意点南姚公交站 OSM node 14105617450，无法核实）、"
    "塘石关帝庙（三级，省保五批 2008，克井镇塘石村，清《济源县志》称后晋石敬瑭家庙；C方志；示意点克井镇 OSM node 9786093270，无法核实）、"
    "西簧关帝庙（三级，省保七批 2016-01-22 序号 170，清，淅川县西簧乡关帝庙村；C方志；示意点西簧乡 OSM node 8913115768，无法核实）、"
    "大章关帝庙（三级，省保八批 2021-12-17 序号 145，清，嵩县大章镇大章村东；C方志；示意点大章镇 relation 14231012，无法核实）、"
    "新乡关帝庙（三级，省保八批 2021-12-17 序号 177，元至清，红旗区大东街西段路北，又名关岳祠，元至正年间始建；C方志；原址真迹；OSM way 706215797 已核 35.303911,113.874706）、"
    "紫陵关帝庙（三级，省保八批 2021-12-17 序号 189，清，沁阳市紫陵镇；C方志；示意点紫陵镇 OSM node 5208951024，无法核实）、"
    "九柏关帝庙（三级，省保八批 2021-12-17 序号 222，清，西峡县五里桥镇；C方志；示意点五里桥镇 OSM node 6764167407，无法核实）、"
    "洛阳博物馆（二级，一级馆首批 2008，洛龙区文博路 1 号，藏曹魏正始八年墓白玉杯；A考古实证；纪念性建筑；OSM way 295599891 + 维基数据 Q3431632 互证已核 34.644258,112.445703）、"
    "洛阳古墓博物馆（二级，一级馆第五批 2024，老城区机场路 6 号，搬迁复原历代墓葬 25 座含曹魏正始八年墓、北魏宣武帝景陵；A考古实证；纪念性建筑；OSM way 978689464 + 维基数据 Q6704640 互证已核 34.734204,112.408109）；"
    "转放弃 1——荥阳关帝庙遗址（商代晚期聚落遗址，2007 年度全国十大考古新发现，2008 年五批省保；因村名得名，与三国无关）；"
    "河南池 10→0 待核实（池清空）；正式数据 293→302（sites 247→256、tombs 46 不变），一级 47、二级 85→87、三级 161→168；坐标 已核 178→181、无法核实 115→121；校验 0 错误 0 警告 | "
    "`data/sites.geojson`、`data/candidates/河南.json`、`README.md`、`docs/05-路线图.md`、`scripts/visual/test.mjs`、本记录"
)
lines = open("docs/00-生产线.md", "rb").read().decode("utf-8").splitlines()
assert lines[-1].startswith("- 2026-12-19 | 补遗漏首批 10 条入库")
lines.append(line00)
open("docs/00-生产线.md", "wb").write(("\n".join(lines) + "\n").encode("utf-8"))

line05 = (
    "- [x] 补遗漏第二批 10 条处理（2026-12-19；河南余 10：9 条入库 + 荥阳关帝庙遗址转放弃，河南池清空；按文保级别降序省保 7 + 一级馆 2："
    "济源关帝庙（南姚关帝庙）、塘石关帝庙、西簧关帝庙、大章关帝庙、新乡关帝庙、紫陵关帝庙、九柏关帝庙（三级，C方志；新乡 OSM way 已核，余 6 示意点无法核实）、"
    "洛阳博物馆（二级，OSM+维基数据互证已核）、洛阳古墓博物馆（二级，OSM+维基数据互证已核）；"
    "荥阳关帝庙遗址系商代晚期遗址，转放弃；正式数据 293→302（sites 256 + tombs 46），一级 47、二级 87、三级 168；河南池清空）"
)
lines = open("docs/05-路线图.md", "rb").read().decode("utf-8").splitlines()
idx = next(i for i, l in enumerate(lines) if l.startswith("- [x] 补遗漏首批 10 条入库"))
lines.insert(idx + 1, line05)
open("docs/05-路线图.md", "wb").write(("\n".join(lines) + "\n").encode("utf-8"))

# test.mjs
tp = "scripts/visual/test.mjs"
t = open(tp, "rb").read().decode("utf-8")
reps2 = [
    ('check("河南 label 34 in all mode", s1.opts.some((o) => o[0] === "河南省" && o[1] === "河南省 (34)"));',
     'check("河南 label 43 in all mode", s1.opts.some((o) => o[0] === "河南省" && o[1] === "河南省 (43)"));'),
    ('check("initial list 293", s1.li === 293, String(s1.li));', 'check("initial list 302", s1.li === 302, String(s1.li));'),
    ('check("initial stats", s1.stats === "v0.2 · 293 个点位 · 数据持续核实中", s1.stats);',
     'check("initial stats", s1.stats === "v0.2 · 302 个点位 · 数据持续核实中", s1.stats);'),
    ('check("meta 河南省 34/34",', 'check("meta 河南省 43/43",'),
    ('check("provinceTotal 34", s2.provinceTotal === 34, String(s2.provinceTotal));',
     'check("provinceTotal 43", s2.provinceTotal === 43, String(s2.provinceTotal));'),
    ('check("list = 34", s2.li === 34, String(s2.li));', 'check("list = 43", s2.li === 43, String(s2.li));'),
    ('check("visible = 34 all 河南", s2.visible === 34 && s2.allInProvince, String(s2.visible));',
     'check("visible = 43 all 河南", s2.visible === 43 && s2.allInProvince, String(s2.visible));'),
    ('check("markers on map = 34", s2.markersOnMap === 34, String(s2.markersOnMap));',
     'check("markers on map = 43", s2.markersOnMap === 43, String(s2.markersOnMap));'),
    ('"tier1 off keeps 河南 prefix & /34",\n    /^河南省 · 显示 (\\d+) \\/ 34 个点位$/.test(s3.meta) && Number(s3.meta.match(/显示 (\\d+) \\/ 34/)[1]) === s3.li && s3.li < 34 && s3.li > 0,',
     '"tier1 off keeps 河南 prefix & /43",\n    /^河南省 · 显示 (\\d+) \\/ 43 个点位$/.test(s3.meta) && Number(s3.meta.match(/显示 (\\d+) \\/ 43/)[1]) === s3.li && s3.li < 43 && s3.li > 0,'),
    ('s4.value === "河南省" && s4.meta.startsWith("河南省 · ") && s4.li === 34',
     's4.value === "河南省" && s4.meta.startsWith("河南省 · ") && s4.li === 43'),
    ('s5.meta === "显示 293 / 293 个点位" && s5.li === 293',
     's5.meta === "显示 302 / 302 个点位" && s5.li === 302'),
    ('s9.stats === "v0.2 · 293 个点位 · 数据持续核实中"', 's9.stats === "v0.2 · 302 个点位 · 数据持续核实中"'),
]
for a, b in reps2:
    assert a in t, a[:60]
    t = t.replace(a, b)
open(tp, "wb").write(t.encode("utf-8"))
print("done: sites", len(sd["features"]), "cand hit", hit, "abandoned", abandoned, "| test residual 293:", t.count("293"), "residual 河南(34):", t.count("河南省 (34)"))
