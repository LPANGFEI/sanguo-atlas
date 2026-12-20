# -*- coding: utf-8 -*-
import json, os, shutil

bk = ".cache/buqi-batch1-backup-20261219"
os.makedirs(bk, exist_ok=True)
for p in ["data/sites.geojson", "data/tombs.geojson", "data/candidates/河南.json", "README.md", "docs/00-生产线.md", "docs/05-路线图.md"]:
    dst = os.path.join(bk, p.replace("/", "__"))
    shutil.copyfile(p, dst)


def feat(lng, lat, props):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lng, lat]}, "properties": props}


site_zhuangkou = feat(114.639909, 33.633577, {
    "id": "henan-zhoukou-guandimiao", "name": "周口关帝庙",
    "aliases": ["周口山陕会馆", "山陕会馆（周口）"],
    "category": "祠庙", "tier": 3, "province": "河南省", "city": "周口市", "county": "川汇区",
    "address": "富强街", "lat": 33.633577, "lng": 114.639909,
    "related_people": ["关羽"], "related_events": [], "year": "1693",
    "summary": "周口关帝庙本名山陕会馆，位于周口市川汇区富强街，由山陕商人兴建，清康熙三十二年（1693，一说三十三年）始建，乾隆、嘉庆年间多次扩修，至道光十六年（1832）全部建成，历时 145 年；东西宽 105 米、南北长 158 米，占地约 12590 平方米，为豫东现存规模最大的清代关帝庙建筑群之一，集木雕、石雕、砖雕等装饰艺术于一体；1996 年列入第四批全国重点文物保护单位。",
    "sources": [
        {"text": "国务院关于公布第四批全国重点文物保护单位的通知（1996）", "note": "第四批，周口关帝庙，清，河南省周口市"},
        {"text": "周口关帝庙（山陕会馆）地方介绍（周口人网等）", "note": "本名山陕会馆，始建于康熙三十三年（1693），乾隆、嘉庆时多次扩修，至道光十六年（1832）全部建成，历时 145 年；东西宽 105 米，南北长 158 米，面积 12590 平方米"},
        {"text": "《三国志·蜀书·关羽传》", "note": "关羽生平；关帝庙系为后世关羽崇拜建筑", "url": "https://zh.wikisource.org/wiki/三國志/卷36"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
    "status": "国保单位；豫东现存规模最大的清代关帝庙建筑群之一，保存较完整，现对外开放参观",
    "opening_hours": "以景区公告为准", "ticket": "以景区公告为准", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["全国重点文物保护单位（第四批，1996）"],
    "data_sources": [
        "全国重点文物保护单位名录（第四批，1996）",
        "周口关帝庙地方介绍（山陕会馆沿革）",
        "OpenStreetMap 周口关帝庙 way 544442050（33.633577,114.639909，amenity=place_of_worship，川汇区文昌大道）",
        "维基数据 Q377054（33.63326,114.64011，与 OSM 约 35 米互证）",
        "2026-12-19 坐标核查：OSM 庙体与维基数据互证，已核"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "已核", "contributors": []
})

site_zhicheng = feat(112.598227, 35.039143, {
    "id": "henan-jiyuan-zhichengguandimiao", "name": "轵城关帝庙",
    "aliases": ["轵城关王庙", "关王庙（轵城）"],
    "category": "祠庙", "tier": 3, "province": "河南省", "city": "济源市", "county": "",
    "address": "轵城镇东轵城村（泥沟河东岸，毗邻大明寺）", "lat": 35.039143, "lng": 112.598227,
    "related_people": ["关羽"], "related_events": [], "year": "1162",
    "summary": "轵城关帝庙原名关王庙，位于济源市轵城镇东轵城村泥沟河东岸，始建于金大定二年（1162），坐北朝南、四合院布局，占地约 2000 平方米，现存山门、拜殿、关帝殿及西配殿；山门为保留金代构件与特征的单檐悬山建筑（面阔三间、进深四架椽），是豫西北地区现存较早的关羽崇拜祠庙建筑；2019 年列入第八批全国重点文物保护单位（8-0354-3-157，古建筑，金、清）。",
    "sources": [
        {"text": "国务院关于核定并公布第八批全国重点文物保护单位的通知（2019-10-07）", "note": "8-0354-3-157 轵城关帝庙，古建筑，金、清，河南省济源市"},
        {"text": "济源市各级文物保护单位列表（维基百科）", "note": "轵城关帝庙，8-0354-3-157，古建筑，金、清，济源市轵城镇"},
        {"text": "轵城关帝庙（百度百科）", "note": "原名关王庙，位于济源市轵城镇东轵城村泥沟河东岸，与大明寺毗邻，占地约 2000 平方米，始建于金大定二年（1162）；坐北朝南，四合院布局，现存山门、拜殿、关帝殿及西配殿；山门保留金代构件与特征"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
    "status": "国保单位；现存山门、拜殿、关帝殿及西配殿，山门存金代木构；保存现状与开放情况以现场为准",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["全国重点文物保护单位（第八批，2019，编号 8-0354-3-157）"],
    "data_sources": [
        "第八批全国重点文物保护单位名录（2019，8-0354-3-157）",
        "济源市各级文物保护单位列表（维基百科）",
        "百度百科·轵城关帝庙",
        "OpenStreetMap 轵城关帝庙 way 1385126485（35.039143,112.598227，landuse=religious，轵城镇）",
        "维基数据 Q133309405（35.03889,112.59823，与 OSM 约 28 米互证）",
        "2026-12-19 坐标核查：OSM 庙址与维基数据互证，已核"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "已核", "contributors": []
})

site_pojie = feat(113.29388, 34.21166, {
    "id": "henan-yuzhou-pojieguangwangmiao", "name": "坡街关王庙大殿",
    "aliases": ["坡街关王庙"],
    "category": "祠庙", "tier": 3, "province": "河南省", "city": "许昌市", "county": "禹州市",
    "address": "文殊镇坡街村（坡街中学内）", "lat": 34.21166, "lng": 113.29388,
    "related_people": ["关羽"], "related_events": [], "year": "元",
    "summary": "坡街关王庙大殿位于禹州市文殊镇坡街村（坡街中学内），元代建筑；地方资料载其建于大元至正十一年（1352），为国内少数有明确纪年的元代木构建筑之一；明清两代曾重修，现仅存大殿和殿前月台；2013 年列入第七批全国重点文物保护单位（7-1178-3-476，古建筑，元）。",
    "sources": [
        {"text": "国务院关于核定并公布第七批全国重点文物保护单位的通知（国发〔2013〕13号）", "note": "7-1178-3-476 坡街关王庙大殿，古建筑，元，河南省许昌市禹州市"},
        {"text": "许昌市第一批历史文化名城保护名录（许昌市住建局，2025-11-24）", "note": "坡街关王庙大殿，元，禹州市文殊镇坡街中学内，2013 年（七）公布，国家级"},
        {"text": "STELE 中国遗产地图·第七批国保", "note": "7-1178 坡街关王庙大殿，元，河南省许昌市禹州市文殊镇坡街村"},
        {"text": "坡街关王庙大殿（百度百科）", "note": "位于禹州市文殊镇坡街村；元代建筑，地方资料称建于至正十一年（1352）；明清重修，现仅存大殿和殿前月台"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
    "status": "国保单位；仅存大殿及殿前月台（坡街中学院内），明清曾重修",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["全国重点文物保护单位（第七批，2013，编号 7-1178-3-476）"],
    "data_sources": [
        "全国重点文物保护单位名录（第七批，2013，7-1178-3-476）",
        "许昌市第一批历史文化名城保护名录（2025-11-24）",
        "STELE 第七批国保名录",
        "维基数据 Q133306760（34.21166,113.29388，P131 禹州市）",
        "OpenStreetMap 坡街村 node 13566039214（34.212225,113.295408，与维基数据约 160 米互证）",
        "2026-12-19 坐标核查：维基数据点位与坡街村 OSM 节点村落范围一致，已核"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "已核", "contributors": []
})

site_yiyong = feat(113.254452, 34.327631, {
    "id": "henan-yuzhou-yiyongwuanwangdadian", "name": "义勇武安王大殿",
    "aliases": ["义勇武安王庙", "义勇武安王大殿（含附近石碑）"],
    "category": "祠庙", "tier": 3, "province": "河南省", "city": "许昌市", "county": "禹州市",
    "address": "花石镇白北村（白沙水库坝下）", "lat": 34.327631, "lng": 113.254452,
    "related_people": ["关羽"], "related_events": [], "year": "明",
    "summary": "义勇武安王大殿位于禹州市花石镇白北村白沙水库坝下，明代建筑；「义勇武安王」为北宋宣和五年（1123）加封关羽的封号，殿祀关羽；1963 年 6 月 20 日以「义勇武安王大殿（含附近石碑）」列入第一批河南省文物保护单位（古建筑及历史纪念建筑物，明）。地方传说称其原为西汉武安侯灌夫祭殿、后改祀关羽；殿宇明清沿革与保存现状待核。",
    "sources": [
        {"text": "第一批河南省文物保护单位名录（河南省人民委员会，1963-06-20，豫文字第 833 号）", "note": "序号 61：义勇武安王大殿（含附近石碑），明，禹县"},
        {"text": "STELE 中国遗产地图·河南省第一批省保", "note": "1-61 义勇武安王大殿，明，许昌市禹州"},
        {"text": "花石镇/白北村地方介绍（百度百科·花石镇、白沙水库）", "note": "位于禹州市西北花石镇白北村、白沙水库坝下；地方传说原为汉武安侯灌夫祭殿；大殿屋脊、瓦件、梁檩、斗拱等尚保留明代特征"},
        {"text": "《三国志·蜀书·关羽传》", "note": "关羽生平；后世封号与关羽崇拜", "url": "https://zh.wikisource.org/wiki/三國志/卷36"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志",
    "disputes": [
        {"topic": "主祀沿革（灌夫祭殿说）", "positions": [
            {"claim": "殿祀关羽：殿名「义勇武安王」即关羽封号", "evidence": "北宋宣和五年（1123）封关羽为义勇武安王；1963 年第一批河南省保名录定名「义勇武安王大殿」", "sources": ["第一批河南省文物保护单位名录", "关羽封号（宋宣和五年义勇武安王）"]},
            {"claim": "地方传说原为西汉武安侯灌夫祭殿，后改祀关羽", "evidence": "白沙水库、花石镇地方介绍称「原为汉朝武安侯灌夫的祭殿」，引《汉书》灌夫事", "sources": ["百度百科·白沙水库", "百度百科·花石镇"]}
        ], "mainstream": None}
    ],
    "status": "省保单位；大殿尚存，屋脊、瓦件、梁檩、斗拱等保留明代特征；现状与开放情况待核",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["河南省文物保护单位（第一批，1963）"],
    "data_sources": [
        "河南省第一批省保名录（1963-06-20，序号 61）",
        "STELE 河南省第一批省保名录",
        "百度百科·白沙水库/花石镇（沿革传说与建筑特征）",
        "示意点：OpenStreetMap 白北村 node 9733303893（34.327631,113.254452，place=village，村级示意点，非殿宇本体点位）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无义勇武安王大殿本体要素，取白北村节点示意，无法核实"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "无法核实", "contributors": []
})

site_sanyi = feat(113.21394, 34.965188, {
    "id": "henan-jiaozuo-wuzhisanyimiao", "name": "武陟三义庙",
    "aliases": ["赵庄三义庙"],
    "category": "祠庙", "tier": 3, "province": "河南省", "city": "焦作市", "county": "武陟县",
    "address": "大封镇赵庄村", "lat": 34.965188, "lng": 113.21394,
    "related_people": ["刘备", "关羽", "张飞"], "related_events": [], "year": "明",
    "summary": "武陟三义庙位于武陟县大封镇赵庄村，明代建筑，祀刘备、关羽、张飞（三义庙系）；2016 年 1 月 22 日列入第七批河南省文物保护单位（古建筑，明，序号 136）。建筑规模、保存现状与主祀沿革待核。",
    "sources": [
        {"text": "河南省人民政府关于公布第七批河南省文物保护单位的通知（2016-01-22）", "note": "第七批省保，三义庙，明，武陟县大封镇赵庄村（序号 136）"},
        {"text": "第七批河南省文物保护单位（维基百科）", "note": "三义庙，明，武陟县大封镇赵庄村"},
        {"text": "博雅地名网/超赞景点·武陟县文物古迹", "note": "三义庙位于武陟县大封镇赵庄村，年代为明，河南省第七批文物保护单位"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
    "status": "省保单位；明代建筑（三义庙系），现状待核",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["河南省文物保护单位（第七批，2016）"],
    "data_sources": [
        "河南省第七批省保名单（2016-01-22，序号 136）",
        "第七批河南省文物保护单位列表（维基百科）",
        "博雅地名网·武陟县文物古迹介绍",
        "示意点：OpenStreetMap 赵庄村 node 7138662781（34.965188,113.21394，place=village，武陟县大封镇；村级示意点，非庙址点位）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无三义庙本体要素，取赵庄村节点示意，无法核实"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "无法核实", "contributors": []
})

site_huatuo = feat(115.519, 33.7837, {
    "id": "henan-zhoukou-luyihuatuomiao", "name": "鹿邑华佗庙",
    "aliases": ["华佗庙（鹿邑）"],
    "category": "祠庙", "tier": 3, "province": "河南省", "city": "周口市", "county": "鹿邑县",
    "address": "王皮溜镇张斌营村", "lat": 33.7837, "lng": 115.519,
    "related_people": ["华佗"], "related_events": [], "year": "清",
    "summary": "鹿邑华佗庙位于鹿邑县王皮溜镇张斌营村，清代祠庙建筑，祀东汉神医华佗，地方传因庙旁「百医泉」泉水而得名；2016 年 1 月 22 日列入第七批河南省文物保护单位（古建筑，清，序号 216）。庙宇沿革与建筑现存状况待核。",
    "sources": [
        {"text": "河南省人民政府关于公布第七批河南省文物保护单位的通知（2016-01-22）", "note": "第七批省保，华佗庙，清，鹿邑县王皮溜镇张斌营村（序号 216）"},
        {"text": "第七批河南省文物保护单位（维基百科）", "note": "华佗庙，清，鹿邑县王皮溜镇张斌营村"},
        {"text": "百度百科·华佗庙（河南省周口市鹿邑县清代祠庙）", "note": "位于鹿邑县王皮溜镇张斌营村，清代古建筑；因「百医泉」泉水传说闻名"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
    "status": "省保单位；清代祠庙建筑（祀华佗），现状待核",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["河南省文物保护单位（第七批，2016）"],
    "data_sources": [
        "河南省第七批省保名单（2016-01-22，序号 216）",
        "第七批河南省文物保护单位列表（维基百科）",
        "百度百科·华佗庙（鹿邑）",
        "示意点：OpenStreetMap 王皮溜镇 node 6807558924（33.7837,115.519，place=town，乡镇级示意点，非庙址点位；张斌营村无 OSM 节点）",
        "2026-12-19 坐标复核：Wikidata 无条目、OSM/Nominatim/Photon 无张斌营村及华佗庙本体要素，取王皮溜镇节点示意，无法核实"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "无法核实", "contributors": []
})

tomb_xizhu = feat(112.63679, 34.54432, {
    "id": "hn-luoyang-xizhucuncaoweimu", "name": "西朱村曹魏墓",
    "aliases": [],
    "category": "陵墓", "tier": 2, "province": "河南省", "city": "洛阳市", "county": "洛龙区",
    "address": "寇店镇西朱村", "lat": 34.54432, "lng": 112.63679,
    "related_people": [], "related_events": [], "year": "三国",
    "summary": "西朱村曹魏墓位于洛阳市洛龙区寇店镇西朱村，为曹魏时期大型高等级墓葬群；2015—2016 年抢救性清理 M1（长斜坡墓道砖券多室墓，全长 52.1 米），出土石楬 327 件及陶、铁、铜、漆木、玉石器等文物 600 余件；M2 规模更大（全长 59.8 米）未发掘；入选中国社会科学院考古学论坛 2016 年度六大考古新发现，2019 年列入第八批全国重点文物保护单位（8-0184-2-017，古墓葬，三国）。墓主未见墓志等直接证据，发掘者推断 M2 或为魏明帝曹叡高平陵。",
    "sources": [
        {"text": "国务院关于核定并公布第八批全国重点文物保护单位的通知（2019-10-07）", "note": "8-0184-2-017 西朱村曹魏墓，古墓葬，三国，河南省洛阳市洛龙区"},
        {"text": "洛阳市文物考古研究院 2015—2016 年西朱村 M1 抢救性发掘资料", "note": "M1 为长斜坡墓道砖券多室墓，全长 52.1 米；出土石楬 327 件及陶、铁、铜、漆木、玉石器等 600 余件"},
        {"text": "中国社会科学院考古学论坛·2016 年度六大考古新发现", "note": "西朱村曹魏墓入选"},
        {"text": "维基百科·西朱村曹魏墓", "note": "位于洛阳市洛龙区寇店镇西朱村；M1/M2 规模；石楬内容与墓主推测"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "A考古实证",
    "disputes": [
        {"topic": "墓主与陵区归属", "positions": [
            {"claim": "西朱村陵区为魏明帝曹叡高平陵：M2 墓道宽逾 10 米、规模达帝陵级别，M1、M2 东西一线", "evidence": "发掘者据墓葬形制与规模推断 M2 为魏明帝高平陵，M1 亦属帝陵级别", "sources": ["洛阳西朱村曹魏墓发掘资料（2015—2016）", "维基百科·西朱村曹魏墓"]},
            {"claim": "M1 墓主为曹魏贵嫔、夫人、诸侯王妃或公主等皇室成员（或为孩童）", "evidence": "石楬「七钿蔽髻」「赤色绶带」「九旒旌旗」「银鸠车」等将墓主等级限定在贵嫔至诸侯王之间，并暗示或为孩童；未见墓志等直接证据", "sources": ["西朱村 M1 出土石楬释读", "维基百科·西朱村曹魏墓"]},
            {"claim": "魏明帝高平陵另有汝阳县大安乡茹店村说（国保「魏明帝高平陵」，第七批）", "evidence": "今「魏明帝高平陵」国保单位公布于洛阳市汝阳县大安乡茹店村，与西朱村陵区说并存", "sources": ["全国重点文物保护单位名录（第七批，7-0615-2-099）"]}
        ], "mainstream": None}
    ],
    "status": "国保单位；M1 已发掘清理（原址保护），M2 未发掘；田野可至，保护与展示情况以当地公告为准",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": ["hn-luoyang-gaopingling"], "media": [],
    "honors": ["全国重点文物保护单位（第八批，2019，编号 8-0184-2-017）"],
    "data_sources": [
        "第八批全国重点文物保护单位名录（2019，8-0184-2-017）",
        "维基百科·西朱村曹魏墓",
        "百度百科·西朱村曹魏墓",
        "维基数据 Q131522427（34.54432,112.63679，P131 洛龙区）",
        "2026-12-19 坐标核查：维基数据点位（寇店镇西朱村一带，邻近 OSM 西朱村公交站 34.5482,112.6371 约 430 米），已核"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "已核", "contributors": []
})

tomb_caozhi = feat(114.561, 34.4716, {
    "id": "hn-kaifeng-tongxucaozhimu", "name": "通许曹植墓",
    "aliases": ["曹植墓（通许）"],
    "category": "陵墓", "tier": 3, "province": "河南省", "city": "开封市", "county": "通许县",
    "address": "长智镇后七步村（七步村）", "lat": 34.4716, "lng": 114.561,
    "related_people": ["曹植"], "related_events": ["七步成诗传说"], "year": "三国",
    "summary": "通许曹植墓位于通许县长智镇后七步村（七步村），传为三国魏陈思王曹植墓，墓冢现存（约长 22 米、宽 22.5 米、高 3.4 米）；明成化六年（1470）黄河决口后墓冢显现，1982 年列通许县重点文物保护单位，2000 年 9 月 25 日列入第三批河南省文物保护单位（古墓葬，三国，序号 191）；曹植葬地另有山东东阿鱼山（国保）等说，此处为传为曹植墓的墓冢。",
    "sources": [
        {"text": "河南省第三批文物保护单位名录（2000-09-25）", "note": "序号 191：通许曹植墓，古墓葬，三国，通许县"},
        {"text": "开封党史方志网·曹植墓", "note": "位于通许县城东 7.5 公里的后七步村；2000 年 9 月公布为河南省文物保护单位"},
        {"text": "维基百科·七步村／百度百科·七步村", "note": "通许县长智镇，位于县城东 11 公里；1982 年 5 月 14 日列县保，2000 年 9 月列省保；村名源于曹植七步成诗典故"},
        {"text": "《三国志·魏书·陈思王植传》", "note": "曹植太和六年（232）封陈王，其年薨，遗令薄葬", "url": "https://zh.wikisource.org/wiki/三國志/卷19"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志",
    "disputes": [
        {"topic": "葬地", "positions": [
            {"claim": "山东东阿鱼山说（主说）", "evidence": "东阿鱼山曹植墓为第四批全国重点文物保护单位，1951 年清理发掘；《三国志·陈思王植传》载其遗令薄葬", "sources": ["全国重点文物保护单位名录（第四批，曹植墓）", "《三国志·魏书·陈思王植传》"]},
            {"claim": "河南通许后七步村说（传为墓）", "evidence": "明成化六年（1470）黄河决口后墓冢显现，1982 年列县保、2000 年列第三批河南省保（时代三国）；村名系于「七步成诗」传说", "sources": ["开封党史方志网·曹植墓", "河南省第三批省保名录"]},
            {"claim": "河南淮阳「思陵冢」说", "evidence": "淮阳亦存传为曹植墓的思陵冢（曹植曾封陈王，陈都在淮阳）", "sources": ["地方文献·淮阳思陵冢"]}
        ], "mainstream": None}
    ],
    "status": "省保单位；墓冢尚存（约 22×22.5 米、高 3.4 米），位于后七步村中；田野可至",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["河南省文物保护单位（第三批，2000）"],
    "data_sources": [
        "河南省第三批省保名录（2000-09-25，序号 191，通许曹植墓，三国）",
        "开封党史方志网·曹植墓",
        "百度百科·七步村",
        "示意点：OpenStreetMap 长智镇 node 6815618726（34.4716,114.561，place=town，乡镇级示意点，非墓址点位；后七步村无 OSM 节点）",
        "2026-12-19 坐标复核：Wikidata 仅东阿曹植墓（Q11091152），OSM/Nominatim/Photon 无通许曹植墓及后七步村要素，取长智镇节点示意，无法核实"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "无法核实", "contributors": []
})

tomb_fu = feat(113.835, 33.9401, {
    "id": "hn-xuchang-fuhuanghoumu", "name": "许昌伏皇后墓",
    "aliases": ["伏皇后墓"],
    "category": "陵墓", "tier": 2, "province": "河南省", "city": "许昌市", "county": "建安区",
    "address": "蒋李集镇刘庄村（冢刘村）东北", "lat": 33.9401, "lng": 113.835,
    "related_people": ["伏寿", "汉献帝"], "related_events": ["伏皇后之死"], "year": "214",
    "summary": "伏皇后墓位于许昌市建安区蒋李集镇刘庄村（冢刘村）东北，传为汉献帝皇后伏寿之墓；《后汉书·皇后纪下》载建安十九年（214）伏皇后为曹操废黜、幽禁而死，所生二皇子被鸩杀；墓冢现存（地方资料称高约 10 米、占地约 1730 平方米，冢前有二小冢，传为二皇子墓）；2016 年 1 月 22 日列入第七批河南省文物保护单位（古墓葬，东汉，序号 317）。墓主身份未见考古证实，依方志与地名「冢刘」相传。",
    "sources": [
        {"text": "《后汉书·皇后纪下·献帝伏皇后纪》", "note": "建安十九年，曹操废伏皇后，后以幽崩，所生二皇子皆鸩杀之"},
        {"text": "河南省第七批文物保护单位名录（2016-01-22）", "note": "伏皇后墓，古墓葬，东汉，许昌市建安区蒋李集镇刘庄村（序号 317）"},
        {"text": "许昌市第一批历史文化名城保护名录（许昌市住建局，2025-11-24）", "note": "伏皇后墓，东汉，建安区蒋李集镇刘庄村，2016 年（七）公布，省保"},
        {"text": "第七批河南省文物保护单位（维基百科）", "note": "伏皇后墓，东汉，建安区蒋李集镇刘庄村"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志", "disputes": [],
    "status": "省保单位；墓冢现存，位于冢刘村东北；田野可至",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["河南省文物保护单位（第七批，2016）"],
    "data_sources": [
        "河南省第七批省保名录（2016-01-22，序号 317）",
        "许昌市第一批历史文化名城保护名录（2025-11-24）",
        "第七批河南省文物保护单位列表（维基百科）",
        "《后汉书·皇后纪下》原文",
        "示意点：OpenStreetMap 蒋李集镇 node 4740451392（33.9401,113.835，place=town，乡镇级示意点，非墓址点位；冢刘村/刘庄村无 OSM 节点）",
        "2026-12-19 坐标复核：Wikidata 无伏皇后墓条目（伏寿 Q448098 无 P625），OSM/Nominatim/Photon 无墓址点位，取蒋李集镇节点示意，无法核实"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "无法核实", "contributors": []
})

tomb_zhen = feat(114.396343, 36.222032, {
    "id": "hn-anyang-zhenfeimu", "name": "魏文帝甄妃墓",
    "aliases": ["甄妃墓", "甄皇后墓", "朝阳陵"],
    "category": "陵墓", "tier": 2, "province": "河南省", "city": "安阳市", "county": "北关区",
    "address": "柏庄镇灵芝村东头（豫冀交界，京港澳高速收费站旁）", "lat": 36.222032, "lng": 114.396343,
    "related_people": ["甄宓", "曹丕", "曹叡"], "related_events": ["文昭甄皇后改葬朝阳陵"], "year": "230",
    "summary": "魏文帝甄妃墓又称朝阳陵，位于安阳市北关区柏庄镇灵芝村东头、豫冀交界处，传为魏文帝甄皇后（文昭甄后）改葬之朝阳陵；《三国志·魏书·文昭甄皇后传》载明帝太和四年（230）十二月辛未（231 年 2 月 17 日）以后旧陵庳下，改葬朝阳陵；乾隆《彰德府志》及《临漳县志》记朝阳陵在灵芝村；墓冢封土因历代取土已缩小；2021 年 12 月 17 日列入第八批河南省文物保护单位（古墓葬，三国，序号 339）。",
    "sources": [
        {"text": "《三国志·魏书·后妃传·文昭甄皇后》", "note": "太和四年十二月辛未，明帝以后旧陵庳下，改葬于朝阳陵", "url": "https://zh.wikisource.org/wiki/三國志/卷05"},
        {"text": "乾隆《彰德府志》", "note": "魏武帝陵与甄皇后朝阳陵同在灵芝村"},
        {"text": "河南省第八批文物保护单位名录（2021-12-17）", "note": "序号 339：魏文帝甄妃墓，古墓葬，三国，安阳市北关区"},
        {"text": "百度百科·魏文帝甄妃墓", "note": "又称朝阳陵，位于安阳市北关区柏庄镇灵芝村东头，紧临京港澳高速河南河北收费站；据《临漳县志》等载"}
    ],
    "entity_nature": "原址真迹", "evidence_level": "C方志",
    "disputes": [
        {"topic": "墓址与真伪", "positions": [
            {"claim": "灵芝村墓即朝阳陵（传统说）", "evidence": "乾隆《彰德府志》《临漳县志》记朝阳陵在灵芝村；2021 年公布为第八批河南省保（时代三国）", "sources": ["乾隆《彰德府志》", "河南省第八批省保名录"]},
            {"claim": "墓址尚待考古确认", "evidence": "有学者认为灵芝村地处漳河下游、地下水位偏高且易受洪涝，与「旧陵庳下」而迁葬朝阳陵的记载不尽相符，朝阳陵确切位置待考", "sources": ["学者公开讨论（豆瓣《曹魏帝后陵寝之文昭甄皇后朝阳陵》等）"]}
        ], "mainstream": None}
    ],
    "status": "省保单位；墓冢封土因历年取土已缩小，灵芝村东头；田野可至",
    "opening_hours": "", "ticket": "", "visitable": True,
    "nearby": [], "media": [],
    "honors": ["河南省文物保护单位（第八批，2021）"],
    "data_sources": [
        "河南省第八批省保名录（2021-12-17，序号 339）",
        "百度百科·魏文帝甄妃墓",
        "《三国志·魏书·文昭甄皇后传》",
        "示意点：OpenStreetMap 灵芝村 node 6765252388（36.222032,114.396343，place=village，柏庄镇北关区；村级示意点，非墓址点位）",
        "2026-12-19 坐标复核：Wikidata 无甄妃墓/朝阳陵条目，OSM/Nominatim/Photon 无墓址要素，取灵芝村节点示意，无法核实"
    ],
    "updated_at": "2026-12-19", "review_status": "已核", "coord_status": "无法核实", "contributors": []
})

sp = "data/sites.geojson"
tp = "data/tombs.geojson"
sd = json.load(open(sp, encoding="utf-8"))
td = json.load(open(tp, encoding="utf-8"))
ids = {f["properties"]["id"] for f in sd["features"]} | {f["properties"]["id"] for f in td["features"]}
new_sites = [site_zhuangkou, site_zhicheng, site_pojie, site_yiyong, site_sanyi, site_huatuo]
new_tombs = [tomb_xizhu, tomb_caozhi, tomb_fu, tomb_zhen]
for f in new_sites + new_tombs:
    assert f["properties"]["id"] not in ids, f["properties"]["id"]
sd["features"].extend(new_sites)
td["features"].extend(new_tombs)
with open(sp, "w", encoding="utf-8", newline="\n") as fh:
    fh.write(json.dumps(sd, ensure_ascii=False, indent=2) + "\n")
with open(tp, "w", encoding="utf-8", newline="\n") as fh:
    fh.write(json.dumps(td, ensure_ascii=False, indent=2) + "\n")

cp = "data/candidates/河南.json"
cd = json.load(open(cp, encoding="utf-8"))
upd = {
    "西朱村曹魏墓": ("hn-luoyang-xizhucuncaoweimu", "国保第八批（2019；8-0184-2-017，三国）；曹魏大型纪年墓群，M1 出土石楬 327 件，2016 年度六大考古新发现；归入 tombs；2026-12-19 入库二级（tombs）：A考古实证；原址真迹；维基数据 Q131522427 已核"),
    "周口关帝庙": ("henan-zhoukou-guandimiao", "国保第四批（1996，清）；关帝庙系，本名山陕会馆，山陕商人兴建，规模居全国前列；2026-12-19 入库三级：C方志；原址真迹；OSM way 544442050 + 维基数据 Q377054 互证已核"),
    "轵城关帝庙": ("henan-jiyuan-zhichengguandimiao", "国保第八批（2019；8-0354-3-157，金、清）；关帝庙系，原名关王庙，金大定二年（1162）建，山门存金代构件；2026-12-19 入库三级：C方志；原址真迹；OSM way 1385126485 + 维基数据 Q133309405 互证已核"),
    "义勇武安王大殿": ("henan-yuzhou-yiyongwuanwangdadian", "省保第一批（1963-06-20；序号 61，义勇武安王大殿（含附近石碑），明，禹州市花石镇白北村）；义勇武安王为关羽封号，主祀沿革灌夫祭殿传说并列；2026-12-19 入库三级：C方志；原址真迹；取白北村 OSM 节点示意，无法核实"),
    "坡街关王庙大殿": ("henan-yuzhou-pojieguangwangmiao", "原省保第三批（2000-09-25）；2013 年升国保第七批（7-1178-3-476，元）；关王庙即关帝庙系，禹州市文殊镇坡街村（坡街中学内）；2026-12-19 入库三级：C方志；原址真迹；维基数据 Q133306760 已核（与 OSM 坡街村节点约 160 米互证）"),
    "武陟三义庙": ("henan-jiaozuo-wuzhisanyimiao", "省保第七批（2016-01-22；序号 136，明，武陟县大封镇赵庄村）；三义庙系（祀刘关张）；2026-12-19 入库三级：C方志；原址真迹；取赵庄村 OSM 节点示意，无法核实"),
    "通许曹植墓": ("hn-kaifeng-tongxucaozhimu", "省保第三批（2000-09-25；序号 191，三国，通许县长智镇后七步村）；归入 tombs；2026-12-19 入库三级（tombs）：C方志；原址真迹；葬地多说出；取长智镇 OSM 节点示意，无法核实"),
    "许昌伏皇后墓": ("hn-xuchang-fuhuanghoumu", "省保第七批（2016-01-22；序号 317，东汉，建安区蒋李集镇刘庄村〔冢刘村〕）；汉献帝皇后伏寿墓；归入 tombs；2026-12-19 入库二级（tombs）：C方志；原址真迹；取蒋李集镇 OSM 节点示意，无法核实"),
    "魏文帝甄妃墓": ("hn-anyang-zhenfeimu", "省保第八批（2021-12-17；序号 339，三国，安阳市北关区柏庄镇灵芝村）；魏文帝甄皇后（甄宓）墓，又称朝阳陵；归入 tombs；2026-12-19 入库二级（tombs）：C方志；原址真迹；墓址真伪两说并列；取灵芝村 OSM 节点示意，无法核实"),
    "鹿邑华佗庙": ("henan-zhoukou-luyihuatuomiao", "省保第七批（2016-01-22；序号 216，清，鹿邑县王皮溜镇张斌营村）；祀华佗（同华佗墓、亳州华祖庵先例）；2026-12-19 入库三级：C方志；原址真迹；取王皮溜镇 OSM 节点示意，无法核实"),
}
hit = 0
for x in cd["candidates"]:
    if x["name"] in upd and x["status"] == "待核实":
        sid, note = upd[x["name"]]
        x["status"] = "已入库"
        x["site_id"] = sid
        x["note"] = note
        hit += 1
assert hit == 10, hit
with open(cp, "w", encoding="utf-8", newline="\n") as fh:
    fh.write(json.dumps(cd, ensure_ascii=False, indent=2) + "\n")

print("sites", len(sd["features"]), "tombs", len(td["features"]), "cand updated", hit)
