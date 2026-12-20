import json
from pathlib import Path

p = Path("data/sites.geojson")
d = json.loads(p.read_text(encoding="utf-8"))
new_ids = {"bj-dongcheng-guojia-bowuguan", "bj-dongcheng-gugong-bowuyuan", "zj-hangzhou-zhejiangbowuguan"}
assert not ({f["properties"]["id"] for f in d["features"]} & new_ids)


def feat(props):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [props["lng"], props["lat"]]}, "properties": props}


guobo = {
    "id": "bj-dongcheng-guojia-bowuguan", "name": "中国国家博物馆", "aliases": ["国博"],
    "category": "博物馆", "tier": 2, "province": "北京市", "city": "北京市", "county": "东城区",
    "address": "东长安街 16 号（天安门广场东侧）", "lat": 39.903711, "lng": 116.395444,
    "related_people": [], "related_events": [], "year": "",
    "summary": "中国国家博物馆位于北京市东城区东长安街 16 号、天安门广场东侧，为首批国家一级博物馆（2008）；基本陈列「古代中国」按王朝脉络设「三国两晋南北朝」单元；藏三国吴「赤乌十四年」（251）款青釉虎子（1955 年南京赵士岗吴墓出土，国家一级文物、第三批禁止出境展览文物）。",
    "sources": [
        {"text": "北京市文物局《第三批禁止出境展览文物目录》（文物博函〔2013〕1320号）", "note": "吴“赤乌十四年”款青釉虎子，三国吴，中国国家博物馆，1955 年江苏省南京出土", "url": "http://wwj.beijing.gov.cn/bjww/362760/362767/556574/556644/bwgjcjzl/557087/index.html"},
        {"text": "维基百科·禁止出境展览文物", "note": "禁止出境展览文物均为国家一级文物；“赤乌十四年”款青釉虎子藏中国国家博物馆", "url": "https://zh.wikipedia.org/zh-cn/%E7%A6%81%E6%AD%A2%E5%87%BA%E5%A2%83%E5%B1%95%E8%A7%88%E6%96%87%E7%89%A9"},
        {"text": "经济观察网《国宝中的国宝，195件禁止出境文物系列（1）探宝篇》（2023-08-18）", "note": "吴“赤乌十四年”款青釉虎子刻「赤乌十四年会稽上虞师袁宜作」铭，三国吴", "url": "http://www.eeo.com.cn/2023/0818/601837.shtml"},
        {"text": "北京旅游网·中国国家博物馆", "note": "基本陈列“古代中国”按王朝更替分远古、夏商西周、春秋战国、秦汉、三国两晋南北朝等时期", "url": "https://s.visitbeijing.com.cn/attraction/118030"},
    ],
    "entity_nature": "纪念性建筑", "evidence_level": "A考古实证", "disputes": [],
    "status": "国家一级博物馆；基本陈列「古代中国」设三国两晋南北朝单元；藏吴「赤乌十四年」款青釉虎子等",
    "opening_hours": "以馆方公告为准", "ticket": "免费（预约入馆，以馆方公告为准）", "visitable": True,
    "nearby": [], "media": [], "honors": ["国家一级博物馆（首批，2008）"],
    "data_sources": [
        "北京市文物局 第三批禁止出境展览文物目录（文物博函〔2013〕1320号）",
        "维基百科·禁止出境展览文物",
        "经济观察网 2023-08-18；北京旅游网·中国国家博物馆",
        "OpenStreetMap relation 8607825（39.903711,116.395444，tourism=museum）与维基数据 Q1074318（39.903611,116.395）约 12 米互证已核",
        "2026-12-20 新口径博物馆预筛：达（①《古代中国》三国两晋南北朝单元；②赤乌十四年青釉虎子，一级文物），入库二级",
    ],
    "updated_at": "2026-12-20", "review_status": "已核", "coord_status": "已核", "contributors": [],
}
gugong = {
    "id": "bj-dongcheng-gugong-bowuyuan", "name": "故宫博物院", "aliases": ["故宫", "紫禁城"],
    "category": "博物馆", "tier": 2, "province": "北京市", "city": "北京市", "county": "东城区",
    "address": "景山前街 4 号（紫禁城内，武英殿陶瓷馆等）", "lat": 39.917431, "lng": 116.390782,
    "related_people": [], "related_events": [], "year": "",
    "summary": "故宫博物院位于北京市东城区景山前街 4 号紫禁城内，为首批国家一级博物馆（2008）、世界文化遗产（1987）；武英殿陶瓷馆常设展出三国两晋南北朝陶瓷；藏三国吴「永安三年」（260）款青釉堆塑楼阁人物鸟兽谷仓罐（1935 年浙江绍兴出土，国家一级文物、第三批禁止出境展览文物）。",
    "sources": [
        {"text": "文汇报《故宫新陶瓷馆在武英殿揭开面纱 千余件文物展现中国陶瓷发展历程》（2021-04-30）", "note": "青釉堆塑楼阁人物鸟兽谷仓罐，三国（吴）永安三年（260），武英殿陶瓷馆展出", "url": "https://wenhui.whb.cn/third/jinri/202104/30/402869.html"},
        {"text": "人民网《94件一级文物禁止出境展出 含子龙鼎和四羊方尊等》（2013-08-21）", "note": "三国吴，故宫博物院，1935 年浙江绍兴出土（吴“永安三年”款青釉堆塑谷仓罐）", "url": "http://culture.people.com.cn/n/2013/0821/c87423-22636671-2.html"},
        {"text": "腾讯新闻《不止是皇家宫殿，也是顶级艺术殿堂——故宫参观全指南》（2026-07-13）", "note": "禁止出国文物、一级文物：三国吴永安三年青釉堆塑楼阁人物鸟兽谷仓罐，出土于绍兴", "url": "https://news.qq.com/rain/a/20260713A0A2CB00"},
    ],
    "entity_nature": "纪念性建筑", "evidence_level": "A考古实证", "disputes": [],
    "status": "国家一级博物馆；武英殿陶瓷馆常设展出三国两晋南北朝陶瓷；藏吴「永安三年」款青釉堆塑楼阁人物鸟兽谷仓罐等",
    "opening_hours": "以馆方公告为准", "ticket": "以馆方公告为准", "visitable": True,
    "nearby": [], "media": [], "honors": ["世界文化遗产（1987）", "国家一级博物馆（首批，2008）"],
    "data_sources": [
        "文汇报 2021-04-30（武英殿陶瓷馆）",
        "人民网 2013-08-21（一级文物禁止出境名单）；腾讯新闻 2026-07-13",
        "OpenStreetMap node 3884441391 故宫博物院（39.917431,116.390782，tourism=museum）与维基数据 Q2047427（39.915556,116.390833）同院区内约 208 米互证已核",
        "2026-12-20 新口径博物馆预筛：达（②永安三年青釉堆塑楼阁人物鸟兽谷仓罐，一级文物），入库二级",
    ],
    "updated_at": "2026-12-20", "review_status": "已核", "coord_status": "已核", "contributors": [],
}
zhebo = {
    "id": "zj-hangzhou-zhejiangbowuguan", "name": "浙江省博物馆", "aliases": ["浙博"],
    "category": "博物馆", "tier": 2, "province": "浙江省", "city": "杭州市", "county": "西湖区",
    "address": "孤山路 25 号（孤山馆区；之江馆区位于江涵路 300 号之江文化中心）", "lat": 30.253531, "lng": 120.138783,
    "related_people": [], "related_events": [], "year": "",
    "summary": "浙江省博物馆位于杭州市西湖区，有孤山馆区（孤山路 25 号）与之江馆区（之江文化中心，2023 年 8 月开放）等馆区，为首批国家一级博物馆（2008）；之江馆设《浙江一万年》通史与青瓷文化专题展；藏三国吴青瓷洗（1965 年绍兴出土，国家一级文物）。",
    "sources": [
        {"text": "百度百科·青瓷洗", "note": "1965 年绍兴县嘉会乡叶江村出土三国吴青瓷洗，国家一级文物，现藏浙江省博物馆", "url": "https://baike.baidu.com/item/%E9%9D%92%E7%93%B7%E6%B4%97/9508754"},
        {"text": "杭州网《浙江省博物馆：“一眼万年”感受浙江历史》（2025-09-05）", "note": "开放馆区含孤山馆区、之江馆区等，全年免费开放", "url": "https://edu.hangzhou.com.cn/2024rdzt/zdagzyjd/content/content_8768438.html?k=12"},
        {"text": "浙江省博物馆参观攻略（2026）", "note": "之江馆区位于西湖区文景路与碧波路交叉口之江文化中心，2023-08-29 开放；孤山馆区孤山路 25 号", "url": "https://kuku.baidu.com/landing/tscp_doc/aec394ac085060a21311d88d50139bcf"},
    ],
    "entity_nature": "纪念性建筑", "evidence_level": "A考古实证", "disputes": [],
    "status": "国家一级博物馆；孤山、之江两馆区；之江馆《浙江一万年》通史与青瓷文化专题展；藏三国吴青瓷洗（一级文物）等",
    "opening_hours": "以馆方公告为准", "ticket": "免费（预约入馆，以馆方公告为准）", "visitable": True,
    "nearby": [], "media": [], "honors": ["国家一级博物馆（首批，2008）"],
    "data_sources": [
        "百度百科·青瓷洗；杭州网 2025-09-05",
        "OpenStreetMap node 775020312 浙江省博物馆（30.253531,120.138783，孤山馆区）与维基数据 Q1278762（30.253472,120.138611）约 17 米互证已核；坐标取孤山馆区，之江馆区坐标待补",
        "2026-12-20 新口径博物馆预筛：达（②三国吴青瓷洗，一级文物），入库二级",
    ],
    "updated_at": "2026-12-20", "review_status": "已核", "coord_status": "已核", "contributors": [],
}
for props in (guobo, gugong, zhebo):
    d["features"].append(feat(props))
with open("data/sites.geojson", "w", encoding="utf-8", newline="\n") as fh:
    fh.write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
print("features now", len(d["features"]))


def edit_cand(fn, name, fn_edit):
    fp = Path("data/candidates") / fn
    dd = json.loads(fp.read_text(encoding="utf-8"))
    hit = 0
    for c in dd["candidates"]:
        if c["name"] == name:
            fn_edit(c)
            hit += 1
    assert hit == 1, (fn, name, hit)
    with open(fp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(dd, ensure_ascii=False, indent=2) + "\n")


def in_lib(sid, extra):
    def f(c):
        assert c["status"] == "待核实", (c["name"], c["status"])
        c["status"] = "已入库"
        c["site_id"] = sid
        c["note"] = (c.get("note", "") + "；" if c.get("note") else "") + extra
    return f


def drop(extra):
    def f(c):
        assert c["status"] == "待核实", (c["name"], c["status"])
        c["status"] = "放弃"
        c["note"] = (c.get("note", "") + "；" if c.get("note") else "") + extra
    return f


edit_cand("北京.json", "中国国家博物馆", in_lib("bj-dongcheng-guojia-bowuguan", "2026-12-20 新口径一级馆预筛：达（①《古代中国》三国两晋南北朝单元；②吴“赤乌十四年”款青釉虎子，一级文物、第三批禁止出境展览文物），2026-12-20 入库二级（sites）"))
edit_cand("北京.json", "故宫博物院", in_lib("bj-dongcheng-gugong-bowuyuan", "2026-12-20 新口径一级馆预筛：达（②吴“永安三年”款青釉堆塑楼阁人物鸟兽谷仓罐，一级文物、第三批禁止出境展览文物），2026-12-20 入库二级（sites）"))
edit_cand("浙江.json", "浙江省博物馆", in_lib("zj-hangzhou-zhejiangbowuguan", "2026-12-20 新口径一级馆预筛：达（②三国吴青瓷洗，国家一级文物），2026-12-20 入库二级（sites）"))
edit_cand("湖北.json", "宜昌博物馆", drop("新口径一级馆预筛（2026-12-20）：不达（基本陈列 4 个无独立三国单元，三国仅见地方通史；无三国珍贵文物证据），转放弃"))
edit_cand("山西.json", "运城博物馆", drop("新口径一级馆预筛（2026-12-20）：不达（《大河之东》6 专题无三国专题/单元，地灵人杰仅列关公为河东先贤；无三国珍贵文物证据），转放弃"))
edit_cand("河南.json", "南阳市博物院", drop("新口径一级馆预筛（2026-12-20）：不达（《文明在宛》通史+专题无独立三国单元；仅 1 件三国红釉四系罐未见珍贵文物定级），转放弃"))
edit_cand("浙江.json", "绍兴博物馆", drop("新口径一级馆预筛（2026-12-20）：不达（《越地春秋》会稽郡段为通史段；三国吴青瓷堆塑罐未见定级证据，「建安十年」镜为东汉纪年），转放弃"))
print("candidates updated")
