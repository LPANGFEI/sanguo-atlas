# -*- coding: utf-8 -*-
"""2026-12-20 未覆盖省区遗漏审计首批 6 条入库（一次性脚本，过期可删）。"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def write_lf(path, text):
    with open(path, "w", encoding="utf-8", newline=chr(10)) as fh:
        fh.write(text)
CACHE = ROOT / ".cache" / "uncovered-batch-backup-20261220"

FILES_TO_BACKUP = [
    "data/sites.geojson",
    "data/sites.csv",
    "README.md",
    "docs/05-路线图.md",
    "docs/11-修订记录.md",
]
CANDIDATE_FILES = ["福建.json", "广东.json", "上海.json", "吉林.json"]

if not CACHE.exists():
    CACHE.mkdir(parents=True)
    for rel in FILES_TO_BACKUP:
        src = ROOT / rel
        if src.exists():
            dst = CACHE / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
    for name in CANDIDATE_FILES:
        src = ROOT / "data" / "candidates" / name
        if src.exists():
            shutil.copy2(src, CACHE / f"candidates-{name}")

TODAY = "2026-12-20"

# ---------------------------------------------------------------- new sites
NEW_SITES = [
    {
        "category": "祠庙",
        "tier": 2,
        "related_people": ["关羽"],
        "related_events": ["关帝信仰"],
        "year": "",
        "evidence_level": "C方志",
        "entity_nature": "原址真迹",
        "disputes": [],
        "opening_hours": "以景区/管理方公告为准",
        "ticket": "以管理方公告为准",
        "visitable": True,
        "nearby": [],
        "media": [],
        "updated_at": TODAY,
        "review_status": "已核",
        "contributors": [],
        "id": "fj-zhangzhou-dongshanguandimiao",
        "name": "东山关帝庙",
        "aliases": ["铜陵关帝庙", "铜陵武庙"],
        "province": "福建省",
        "city": "漳州市",
        "county": "东山县",
        "address": "铜陵镇岵嵝山东麓",
        "lat": 23.736667,
        "lng": 117.531944,
        "summary": "东山关帝庙位于福建省漳州市东山县铜陵镇岵嵝山东麓，始建明洪武二十年（1387），现存明、清建筑（门楼、前殿、回廊、大殿等）；主祀关羽，是台湾众多关帝庙的香缘祖庙，1996 年以“东山关帝庙”列入第四批全国重点文物保护单位。",
        "sources": [
            {
                "text": "国务院关于公布第四批全国重点文物保护单位的通知（1996-11-20）",
                "note": "4-0144-3-066 东山关帝庙，明、清，福建省东山县",
                "url": "https://zh.wikisource.org/wiki/国务院关于公布第四批全国重点文物保护单位的通知",
            },
            {
                "text": "福建省文物局《绵延千年，关帝文化何以又“出圈”？》（2025-02-26）",
                "note": "“第四批全国重点文物保护单位，是全国首家‘国保级’关帝庙”“东山关帝庙与山西运城关帝庙、河南洛阳关帝庙、湖北当阳关帝庙并称中国四大关帝庙”",
                "url": "http://wwj.wlt.fj.gov.cn/xwzx/wbyw/202502/t20250226_6768512.htm",
            },
            {
                "text": "闽南日报《东山关帝庙“返老还童”记》（2024-12-08）",
                "note": "始建于 1387 年，台湾众多关帝庙的香缘祖庙，1996 年公布为第四批全国重点文物保护单位",
                "url": "http://zzpd.fjsen.com/wap/2024-12/08/content_31796812.htm",
            },
            {
                "text": "维基百科·东山关帝庙",
                "note": "坐标 23.73666667,117.53194444；又名铜陵关帝庙、铜陵武庙",
                "url": "https://zh.wikipedia.org/wiki/东山关帝庙",
            },
        ],
        "status": "国保单位；明清关帝庙建筑群，主祀关羽；台湾众多关帝庙的香缘祖庙",
        "honors": ["全国重点文物保护单位（第四批，1996）"],
        "data_sources": [
            "国务院第四批全国重点文物保护单位名录（4-0144-3-066，1996）",
            "福建省文物局（2025-02-26）、闽南日报（2024-12-08）",
            "维基数据 Q1424878（23.73666667,117.53194444，zhwiki 条目「东山关帝庙」）单来源",
            "2026-12-20 未覆盖省区遗漏审计入库（二级）：四维史实中/实体原址真迹/证据 C 方志/知名度高；对标先例 自贡桓侯宫、资中文庙和武庙（二级）",
        ],
        "coord_status": "已核",
    },
    {
        "category": "祠庙",
        "tier": 2,
        "related_people": ["关羽", "岳飞"],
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
        "id": "fj-quanzhou-tonghuaiguanyuemiao",
        "name": "通淮关岳庙",
        "aliases": ["泉州关岳庙", "通淮关帝庙", "涂门关帝庙"],
        "province": "福建省",
        "city": "泉州市",
        "county": "鲤城区",
        "address": "鲤中街道清华社区涂门街（通淮街）中段北侧",
        "lat": 24.904722,
        "lng": 118.588333,
        "summary": "通淮关岳庙位于泉州市鲤城区涂门街（旧称通淮街），始建年代不详，明代称关王庙、清代称关帝庙，民国三年（1914）增祀岳飞改称关岳庙；现存建筑为清同治六年（1867）及民国初年重建，主祀关羽；2005 年以“通淮关岳庙”列入第六批福建省文物保护单位（6-94，清）。",
        "sources": [
            {
                "text": "福建省人民政府关于公布第六批省级文物保护单位及其保护范围的通知（2005-05-11）",
                "note": "6-94 通淮关岳庙，清，泉州市鲤城区",
                "url": "https://zh.wikisource.org/wiki/福建省人民政府关于公布第六批省级文物保护单位及其保护范围的通知",
            },
            {
                "text": "泉州市人民政府·泉州旅游《通淮关岳庙》",
                "note": "位于泉州市鲤城区涂门街，俗称涂门关帝庙，主祀关羽；民国三年（1914）增祀岳飞，故改现名",
                "url": "https://www.quanzhou.gov.cn/lyb/lysy/zjsm/200808/t20080811_3510.htm",
            },
            {
                "text": "泉州市鲤城区人民政府《泉州通淮关岳庙》",
                "note": "民国三年增祀岳飞改称关岳庙；自明、清、民国以来多次重修，1927 年重修，1986—1990 年再次整修，今日三殿并峙",
                "url": "https://www.qzlc.gov.cn/zjlc/lcfq/ji/200804/t20080418_1279099.htm",
            },
            {
                "text": "维基百科·通淮关岳庙",
                "note": "坐标 24.90472221,118.58833313；始建年代不详，现存建筑为清同治六年及民国初年重建",
                "url": "https://zh.wikipedia.org/wiki/通淮关岳庙",
            },
        ],
        "status": "省保单位；三殿并峙的闽南古建筑庙群，主祀关羽（合祀岳飞）；泉州著名关帝庙",
        "honors": ["福建省文物保护单位（第六批，2005，编号 6-94）"],
        "data_sources": [
            "福建省第六批省级文物保护单位名录（2005-05-11，6-94）",
            "泉州市人民政府、泉州市鲤城区人民政府官网介绍",
            "维基数据 Q15934119（24.90472221,118.58833313，zhwiki 条目「通淮关岳庙」）单来源",
            "2026-12-20 未覆盖省区遗漏审计入库（二级）：四维史实中/实体原址真迹/证据 C 方志/知名度高（闽南香火与台湾分灵）；对标先例 城厢文武庙（省保）、自贡桓侯宫（国保），均二级",
        ],
        "coord_status": "已核",
    },
    {
        "category": "名胜",
        "tier": 2,
        "related_people": ["虞翻"],
        "related_events": ["虞翻谪居讲学"],
        "year": "",
        "evidence_level": "C方志",
        "entity_nature": "原址真迹",
        "disputes": [],
        "opening_hours": "以寺方公告为准",
        "ticket": "以寺方公告为准",
        "visitable": True,
        "nearby": [],
        "media": [],
        "updated_at": TODAY,
        "review_status": "已核",
        "contributors": [],
        "id": "gd-guangzhou-guangxiaosi",
        "name": "光孝寺",
        "aliases": ["光孝禅寺", "虞苑", "诃林"],
        "province": "广东省",
        "city": "广州市",
        "county": "越秀区",
        "address": "光孝路 109 号",
        "lat": 23.1321,
        "lng": 113.251,
        "summary": "光孝寺位于广州市越秀区光孝路，为岭南名刹。寺址初为西汉南越王赵建德故宅；三国吴骑都尉虞翻谪居于此，植诃子树、聚徒讲学，时称虞苑（诃林），虞翻卒后家人舍宅为寺；东晋昙摩耶舍于此建王园寺，南宋改称光孝寺；1961 年以“光孝寺”列入第一批全国重点文物保护单位（时代五代至明）。",
        "sources": [
            {
                "text": "《光孝寺志》",
                "note": "“光孝寺早期的寺址是西汉时末代南越王赵建德的故宅。三国时吴国虞翻精通易经，谪居于此，辟为苑囿，讲学授徒，多植蘋婆、苛子，时人称为虞苑，又名苛林。”",
                "url": "http://www.ssmuseum.net/mobile/learn.aspx?type=50&id=60",
            },
            {
                "text": "《三国志·吴书·虞翻传》",
                "note": "虞翻被孙权徙交州，“虽处罪放，而讲学不倦，门徒常数百人”",
                "url": "https://zh.wikisource.org/wiki/三國志/卷57",
            },
            {
                "text": "国务院关于公布第一批全国重点文物保护单位的通知（1961-03-04）",
                "note": "1-0083-3-036 光孝寺，五代至明，广东省广州市",
                "url": "https://zh.wikisource.org/wiki/国务院关于公布第一批全国重点文物保护单位名单的通知",
            },
            {
                "text": "维基百科·光孝寺 (广州)",
                "note": "坐标 23.1321,113.251；三国吴虞翻谪居讲学，称虞苑/诃林，死后家人施宅为寺",
                "url": "https://zh.wikipedia.org/wiki/光孝寺_(广州)",
            },
        ],
        "status": "国保单位；岭南名刹，存大雄宝殿、东西铁塔、瘗发塔、六祖殿等历代建筑与碑刻",
        "honors": ["全国重点文物保护单位（第一批，1961）"],
        "data_sources": [
            "国务院第一批全国重点文物保护单位名录（1-0083-3-036，1961）",
            "《光孝寺志》、维基百科·光孝寺 (广州)",
            "维基数据 Q985779（23.1321,113.251，zhwiki 条目「光孝寺 (广州)」）单来源",
            "2026-12-20 未覆盖省区遗漏审计入库（二级）：四维史实中（正史人物虞翻谪居讲学地）/实体原址真迹/证据 C 方志/知名度高；对标先例 正史人物直接关联类 曲城故城遗址、朱虚故城（均二级）",
        ],
        "coord_status": "已核",
    },
    {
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
        "id": "gd-jieyang-gurongwumiao",
        "name": "古榕武庙",
        "aliases": ["揭阳关帝庙", "北门关帝庙", "揭阳武庙"],
        "province": "广东省",
        "city": "揭阳市",
        "county": "榕城区",
        "address": "榕华街道天福路",
        "lat": 23.54356,
        "lng": 116.35517,
        "summary": "古榕武庙位于广东省揭阳市榕城区天福路，俗称揭阳关帝庙、北门关帝庙，始建于明代，历代重修，现存清代建筑，主祀关羽；2002 年公布为广东省文物保护单位，2013 年以“古榕武庙”列入第七批全国重点文物保护单位（7-1277-3-576，清）。",
        "sources": [
            {
                "text": "国务院关于核定并公布第七批全国重点文物保护单位的通知（2013-03-05）",
                "note": "7-1277-3-576 古榕武庙，清，广东省揭阳市榕城区",
                "url": "https://zh.wikisource.org/wiki/国务院关于核定并公布第七批全国重点文物保护单位的通知",
            },
            {
                "text": "揭阳市档案馆《古榕武庙》",
                "note": "古榕武庙也称武庙、揭阳关帝庙，位于榕城区天福路；2002 年 7 月被广东省人民政府公布为省级文物保护单位",
                "url": "http://www.jieyang.gd.cn/bumen/jydaj/jydaj_zjyd/detail/25068056AE81FA39",
            },
            {
                "text": "维基百科·古榕武庙",
                "note": "坐标 23.54356,116.35517；1993 年市保、2002 年省保、2013 年第七批国保",
                "url": "https://zh.wikipedia.org/wiki/古榕武庙",
            },
            {
                "text": "百度百科·古榕武庙",
                "note": "建于明万历二十九年（1601），历代均有重修，又称北门关帝庙",
            },
        ],
        "status": "国保单位；清代关帝庙建筑群（三间三进），主祀关羽；揭阳古城四国保之一",
        "honors": ["全国重点文物保护单位（第七批，2013）", "广东省文物保护单位（2002）"],
        "data_sources": [
            "国务院第七批全国重点文物保护单位名录（7-1277-3-576，2013）",
            "揭阳市档案馆、维基百科·古榕武庙、百度百科·古榕武庙",
            "维基数据 Q16078435（23.54356,116.35517，zhwiki 条目「古榕武庙」）单来源",
            "2026-12-20 未覆盖省区遗漏审计入库（二级）：四维史实中/实体原址真迹/证据 C 方志/知名度中（区域）；对标先例 自贡桓侯宫（国保关庙系，二级）",
        ],
        "coord_status": "已核",
    },
    {
        "category": "名胜",
        "tier": 2,
        "related_people": ["孙权"],
        "related_events": ["孙权为母建塔传说"],
        "year": "247",
        "evidence_level": "D地方传说",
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
        "id": "sh-xuhui-longhuata",
        "name": "龙华塔",
        "aliases": ["报恩塔", "龙华寺塔"],
        "province": "上海市",
        "city": "上海市",
        "county": "徐汇区",
        "address": "龙华路 2853 号（龙华寺前）",
        "lat": 31.175577,
        "lng": 121.447319,
        "summary": "龙华塔位于上海市徐汇区龙华路、龙华寺前，八角砖木楼阁式塔。相传始建于三国吴赤乌十年（247），孙权为报母恩而建，又名报恩塔（地方传说）；现存塔结构为北宋所建。1959 年、1977 年两次公布为上海市文物保护单位，2006 年以“龙华塔”（时代宋）列入第六批全国重点文物保护单位。",
        "sources": [
            {
                "text": "国务院关于核定并公布第六批全国重点文物保护单位的通知（国发〔2006〕19号）",
                "note": "6-0505-3-208 龙华塔，宋，上海市徐汇区",
                "url": "https://www.mct.gov.cn/whzx/ggtz/200606/t20060609_694678.htm",
            },
            {
                "text": "维基百科·龙华塔",
                "note": "据传最早建于三国时期，现存塔结构建成于北宋；1959-05-26、1977-12-07 两次公布为上海市文物保护单位，2006-05-25 第六批全国重点文物保护单位",
                "url": "https://zh.wikipedia.org/wiki/龙华塔",
            },
            {
                "text": "上海市徐汇区档案局《历史悠久的龙华寺、塔雄踞于镇中》（2015-12-07）",
                "note": "龙华寺、塔历史沿革与文物信息",
                "url": "https://www.xuhui.gov.cn/xhda/xhda/xhbl/xhqz/2015/12/07/d_105685.html",
            },
            {
                "text": "《徐汇区年鉴》历史人文（转引自乐上海《龙华塔：七层楼阁与滨江天际线》）",
                "note": "“龙华塔是境内最具历史的古迹，相传始建于三国吴赤乌年间（238—250年），是孙权为报母养育之恩而建。”",
                "url": "https://liveshanghai.com/places/topic-longhua-pagoda",
            },
        ],
        "status": "国保单位；八角七层砖木楼阁式塔，现存塔身为北宋结构，位于龙华寺前",
        "honors": ["全国重点文物保护单位（第六批，2006）", "上海市文物保护单位（1959、1977）"],
        "data_sources": [
            "国务院第六批全国重点文物保护单位名录（6-0505-3-208，2006）",
            "维基百科·龙华塔；上海市徐汇区政府档案局；《徐汇区年鉴》转引",
            "维基数据 Q19854145（31.17557716,121.44731903，zhwiki 条目「龙华塔」）单来源",
            "2026-12-20 未覆盖省区遗漏审计入库（二级）：四维史实弱（D 传说：孙权为母建报恩塔）/实体原址真迹（北宋塔）/证据 D 地方传说/知名度中；对标先例 玉泉寺及铁塔、甘露寺（D 级国保，均二级）",
        ],
        "coord_status": "已核",
    },
    {
        "category": "遗址",
        "tier": 2,
        "related_people": ["毌丘俭"],
        "related_events": ["曹魏征高句丽"],
        "year": "244",
        "evidence_level": "B正史明确",
        "entity_nature": "原址真迹",
        "disputes": [],
        "opening_hours": "以景区/管理方公告为准",
        "ticket": "以管理方公告为准",
        "visitable": True,
        "nearby": [],
        "media": [],
        "updated_at": TODAY,
        "review_status": "已核",
        "contributors": [],
        "id": "jl-tonghua-wandushangucheng",
        "name": "丸都山故城",
        "aliases": ["丸都山城", "丸都城"],
        "province": "吉林省",
        "city": "通化市",
        "county": "集安市",
        "address": "集安市区北 2.5 公里丸都山",
        "lat": 41.146527,
        "lng": 126.157111,
        "summary": "丸都山故城位于吉林省集安市城北 2.5 公里的丸都山，是高句丽都城的军事守备城，曾作为高句丽王都。三国魏正始年间，毌丘俭督军出玄菟征高句丽，“束马县车，以登丸都，屠句骊所都”（《三国志·魏书·毌丘俭传》）；1982 年以“丸都山故城”列入第二批全国重点文物保护单位，2004 年作为“高句丽王城、王陵及贵族墓葬”列入世界文化遗产。",
        "sources": [
            {
                "text": "《三国志·魏书·王毌丘诸葛邓钟传·毌丘俭传》",
                "note": "“正始中，俭以高句骊数侵叛，督诸军步骑万人出玄菟，从诸道讨之。句骊王宫将步骑二万人，进军沸流水上，大战梁口，宫连破走。俭遂束马县车，以登丸都，屠句骊所都，斩获首虏以千数。”",
                "url": "https://m.gushiwen.cn/guwen/bookv_1cef4871eee6.aspx",
            },
            {
                "text": "国务院关于公布第二批全国重点文物保护单位的通知（1982-02-23）",
                "note": "2-0052-1-007 丸都山故城，高句丽（公元前37—公元668年），吉林省集安县",
                "url": "https://zh.wikisource.org/wiki/国务院关于公布第二批全国重点文物保护单位的通知",
            },
            {
                "text": "维基百科·丸都城",
                "note": "坐标 41.146527,126.157111；高句丽都城，2004 年列入世界文化遗产",
                "url": "https://zh.wikipedia.org/wiki/丸都城",
            },
        ],
        "status": "国保单位、世界文化遗产；山城城墙、宫殿址、蓄水池、墓葬等遗迹尚存",
        "honors": ["全国重点文物保护单位（第二批，1982）", "世界文化遗产（高句丽王城、王陵及贵族墓葬，2004）"],
        "data_sources": [
            "国务院第二批全国重点文物保护单位名录（2-0052-1-007，1982）",
            "《三国志·魏书·毌丘俭传》原文；维基百科·丸都城",
            "维基数据 Q5371879（41.146527,126.157111，zhwiki 条目「丸都城」）单来源",
            "2026-12-20 未覆盖省区遗漏审计入库（二级）：四维史实强（正史明确曹魏破丸都）/实体原址真迹（国保二批、世界遗产）/证据 B 正史明确/知名度中（高句丽视角高、三国视角限专业圈）；对标先例 汉魏许都故城、阳平关遗址（正史明确国保）；因三国视角知名度判二级",
        ],
        "coord_status": "已核",
    },
]

sites_path = ROOT / "data/sites.geojson"
raw = sites_path.read_text(encoding="utf-8")
has_trailing_nl = raw.endswith("\n")
data = json.loads(raw)
existing_ids = {f["properties"]["id"] for f in data["features"]}
for props in NEW_SITES:
    assert props["id"] not in existing_ids, props["id"]
    feature = {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [props["lng"], props["lat"]]},
        "properties": props,
    }
    data["features"].append(feature)
out = json.dumps(data, ensure_ascii=False, indent=2)
if has_trailing_nl:
    out += "\n"
write_lf(sites_path, out)

# ---------------------------------------------------------------- candidate pools
POOL_NOTE = "机读候选池（2026-12-13 第 0 批⓪A 自 docs/06–09 全量迁移，以本文件为准）。status：待核实 / 已入库 / 放弃（含暂缓，重启时改状态即可）；已入库行的 site_id 回链 data/sites.geojson 或 data/tombs.geojson；省份由文件名表达，文件内不设 province 字段。"

CANDIDATES = {
    "福建.json": [
        {
            "name": "东山关帝庙",
            "loc": "福建省漳州市东山县铜陵镇岵嵝山东麓",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "fj-zhangzhou-dongshanguandimiao",
            "origin": "2026-12-20 未覆盖省区遗漏审计（国保第四批 1996-11-20）",
            "note": "定级四维：史实中（关羽信仰庙祀，非三国事件发生地）/ 实体原址真迹（明、清建筑群，国保）/ 证据 C 方志 / 知名度高（福建省文物局：与运城、洛阳、当阳并称中国四大关帝庙；台湾众多关帝庙香缘祖庙）；对标先例：自贡桓侯宫、资中文庙和武庙（国保关庙系，均二级）；2026-12-20 建池待核实 → 核实入库二级（sites）：国保第四批（1996，4-0144-3-066，明、清）；维基数据 Q1424878（23.73666667,117.53194444）单来源已核",
        },
        {
            "name": "通淮关岳庙",
            "loc": "福建省泉州市鲤城区涂门街（通淮街）",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "fj-quanzhou-tonghuaiguanyuemiao",
            "origin": "2026-12-20 未覆盖省区遗漏审计（福建省第六批省保 2005-05-11）",
            "note": "定级四维：史实中（关羽信仰，民国三年增祀岳飞改关岳庙）/ 实体原址真迹（存清同治六年及民国初年重建建筑）/ 证据 C 方志 / 知名度高（泉州香火与闽台、东南亚分灵）；对标先例：城厢文武庙（省保，二级）、自贡桓侯宫（国保，二级）；2026-12-20 建池待核实 → 核实入库二级（sites）：福建省第六批省保（2005-05-11，6-94，清）；维基数据 Q15934119（24.90472221,118.58833313）单来源已核",
        },
    ],
    "广东.json": [
        {
            "name": "光孝寺",
            "loc": "广东省广州市越秀区光孝路 109 号",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "gd-guangzhou-guangxiaosi",
            "origin": "2026-12-20 未覆盖省区遗漏审计（国保第一批 1961-03-04）",
            "note": "定级四维：史实中（正史人物虞翻谪居讲学地，非出生/卒地或重大事件发生地）/ 实体原址真迹（寺址延续虞苑旧地，存历代建筑与铁塔；国保首批）/ 证据 C 方志（《光孝寺志》载寺址为赵建德故宅、虞翻谪居称虞苑；《三国志·虞翻传》载徙交州讲学）/ 知名度高（岭南名刹）；对标先例：正史人物直接关联类 曲城故城遗址、朱虚故城（均二级）；2026-12-20 建池待核实 → 核实入库二级（sites）：国保第一批（1961，1-0083-3-036，五代至明）；维基数据 Q985779（23.1321,113.251）单来源已核",
        },
        {
            "name": "古榕武庙",
            "loc": "广东省揭阳市榕城区榕华街道天福路",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "gd-jieyang-gurongwumiao",
            "origin": "2026-12-20 未覆盖省区遗漏审计（国保第七批 2013-03-05）",
            "note": "定级四维：史实中（关羽信仰，俗称揭阳关帝庙）/ 实体原址真迹（明代始建、存清代建筑，国保）/ 证据 C 方志 / 知名度中（揭阳古城四国保之一，区域知名）；对标先例：自贡桓侯宫（国保关庙系，二级）；2026-12-20 建池待核实 → 核实入库二级（sites）：国保第七批（2013，7-1277-3-576，清）；2002 年广东省保；维基数据 Q16078435（23.54356,116.35517）单来源已核",
        },
    ],
    "上海.json": [
        {
            "name": "龙华塔",
            "loc": "上海市徐汇区龙华路 2853 号（龙华寺前）",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "sh-xuhui-longhuata",
            "origin": "2026-12-20 未覆盖省区遗漏审计（国保第六批 2006-05-25）",
            "note": "定级四维：史实弱（D 地方传说：孙权为报母恩建塔，赤乌十年〔247〕，又名报恩塔）/ 实体原址真迹（现存塔结构为北宋所建，国保）/ 证据 D 地方传说 / 知名度中（上海地标龙华塔）；对标先例：玉泉寺及铁塔、甘露寺（D 级国保，均二级）；2026-12-20 建池待核实 → 核实入库二级（sites）：国保第六批（2006，6-0505-3-208，宋）；上海市保 1959/1977；维基数据 Q19854145（31.17557716,121.44731903）单来源已核",
        }
    ],
    "吉林.json": [
        {
            "name": "丸都山故城",
            "loc": "吉林省通化市集安市城北丸都山",
            "tier_hint": 2,
            "status": "已入库",
            "site_id": "jl-tonghua-wandushangucheng",
            "origin": "2026-12-20 未覆盖省区遗漏审计（国保第二批 1982-02-23；世界文化遗产 2004）",
            "note": "定级四维：史实强（《三国志·魏书·毌丘俭传》正始中毌丘俭破丸都“屠句骊所都”）/ 实体原址真迹（国保二批、世界文化遗产）/ 证据 B 正史明确 / 知名度中（高句丽视角高，三国视角限区域与专业圈）；对标先例：汉魏许都故城、阳平关遗址（正史明确国保）；因三国视角知名度判二级；2026-12-20 建池待核实 → 核实入库二级（sites）：国保第二批（1982，2-0052-1-007，高句丽）；维基数据 Q5371879（41.146527,126.157111）单来源已核",
        }
    ],
}

cand_dir = ROOT / "data/candidates"
for fname, rows in CANDIDATES.items():
    payload = {"note": POOL_NOTE, "candidates": rows}
    target = cand_dir / fname
    assert not target.exists(), f"{fname} 已存在"
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    write_lf(target, text)

# ---------------------------------------------------------------- README
readme_path = ROOT / "README.md"
readme = readme_path.read_text(encoding="utf-8")
old_anchor = "当前 154 条，一级 47、二级 107）"
new_anchor = "2026-12-20 未覆盖省区遗漏审计首批入库 6 条（福建 2：东山关帝庙、通淮关岳庙；广东 2：光孝寺、古榕武庙；上海 1：龙华塔；吉林 1：丸都山故城，均二级）；当前 160 条，一级 47、二级 113）"
assert old_anchor in readme
readme = readme.replace(old_anchor, new_anchor, 1)
assert "sites.geojson         # 城址/遗址数据（119 条）" in readme
readme = readme.replace(
    "sites.geojson         # 城址/遗址数据（119 条）",
    "sites.geojson         # 城址/遗址数据（125 条）",
    1,
)
write_lf(readme_path, readme)

# ---------------------------------------------------------------- docs/05
roadmap_path = ROOT / "docs/05-路线图.md"
roadmap = roadmap_path.read_text(encoding="utf-8")
anchor = "二级候选池余 8 条入库（春秋祠、城厢文武庙、莒国故城、营陵故城址、临沮城遗址、零陵文武双庙、北五省会馆、梅城文武庙古建筑群），待核实清零。"
replacement = "二级候选池余 8 条入库（春秋祠、城厢文武庙、莒国故城、营陵故城址、临沮城遗址、零陵文武双庙、北五省会馆、梅城文武庙古建筑群），待核实清零；未覆盖省区遗漏审计首批 6 条入库（福建 2：东山关帝庙、通淮关岳庙；广东 2：光孝寺、古榕武庙；上海 1：龙华塔；吉林 1：丸都山故城，均二级），福建/广东/上海/吉林四省池清空。"
assert anchor in roadmap
roadmap = roadmap.replace(anchor, replacement, 1)
write_lf(roadmap_path, roadmap)

# ---------------------------------------------------------------- docs/11
rev_path = ROOT / "docs/11-修订记录.md"
rev = rev_path.read_text(encoding="utf-8")
marker = "\n\n---\n\n## 附录 · 路线图历史批次清单"
assert marker in rev
record = (
    "\n- 2026-12-20 | 未覆盖省区遗漏审计首批入库（扫描天津、上海、广东、广西、福建、海南、吉林、黑龙江、新疆、青海、宁夏、西藏、港澳台 13 省区；首批 6 条均二级："
    "福建 2——东山关帝庙（国保四批 1996，4-0144-3-066，明、清；C方志 原址真迹；维基数据 Q1424878 单来源已核）、通淮关岳庙（闽省保六批 2005，6-94，清；C方志 原址真迹；维基数据 Q15934119 单来源已核）；"
    "广东 2——光孝寺（国保一批 1961，1-0083-3-036，五代至明；三国吴虞翻谪居/虞苑；C方志 原址真迹；维基数据 Q985779 单来源已核）、古榕武庙（国保七批 2013，7-1277-3-576，清；C方志 原址真迹；维基数据 Q16078435 单来源已核）；"
    "上海 1——龙华塔（国保六批 2006，6-0505-3-208，宋；孙权为母建塔传说 D地方传说；原址真迹；维基数据 Q19854145 单来源已核）；"
    "吉林 1——丸都山故城（国保二批 1982，2-0052-1-007，高句丽；世界文化遗产 2004；B正史明确《三国志·魏书·毌丘俭传》破丸都；原址真迹；维基数据 Q5371879 单来源已核）；"
    "sites 119→125 + tombs 35，合计 154→160（一级 47、二级 113）；坐标 已核 121→127 / 无法核实 33；候选账本 782→788（已入库 160 / 待核实 0 / 放弃 628），新增候选账本 福建/广东/上海/吉林 4 省，四省池清空；"
    "天津/广西/海南/黑龙江/新疆/青海/宁夏/西藏/港澳台 0 条入池（边界与不报项见审计报告）；校验 0 错误 0 警告 | `data/sites.geojson`、`data/sites.csv`、`data/candidates/福建.json`、`广东.json`、`上海.json`、`吉林.json`、`README.md`、`docs/05-路线图.md`、本记录\n"
)
rev = rev.replace(marker, record + marker, 1)
write_lf(rev_path, rev)

print("OK:", len(NEW_SITES), "sites added;", len(CANDIDATES), "candidate files created")
