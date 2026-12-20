#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第 0 批 ⓪A：docs/06–09 候选池 → data/candidates/<省>.json 全量迁移。

一次性脚本（.cache 不入库）。迁移口径：
- 已入库 → status=已入库 + site_id 回链（脚本强制校验 id 存在）
- 明确不收/暂缓 → status=放弃 + note 记理由（暂缓也归此档，重启时改状态即可）
- 未决遗留 → status=待核实 + note 说明
"""
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "candidates"


def r(name, status, tier=None, site_id=None, loc=None, note=None, origin=None):
    d = {"name": name}
    if loc:
        d["loc"] = loc
    if tier is not None:
        d["tier_hint"] = tier
    d["status"] = status
    if site_id:
        d["site_id"] = site_id
    if note:
        d["note"] = note
    if origin:
        d["origin"] = origin
    return d


POOLS = {
    "河南": [
        r("曹操高陵", "已入库", 1, "hn-anyang-caocaogaoling", "河南省安阳市殷都区安丰乡西高穴村", origin="docs/06 §三.1"),
        r("关林（关羽首级冢）", "已入库", 1, "hn-luoyang-guanlin", "河南省洛阳市洛龙区关林镇", origin="docs/06 §三.6"),
        r("曹丕首阳陵", "已入库", 2, "hn-luoyang-shouyangling", "河南省洛阳市偃师区首阳山（陵位未确认）", origin="docs/06 §四.16"),
        r("曹休墓", "已入库", 1, "hn-luoyang-caoxiumu", "河南省洛阳市孟津区", origin="docs/06 §四.17"),
        r("司马懿高原陵", "已入库", 2, "hn-luoyang-gaoyuanling", "河南省洛阳市偃师区首阳山（陵位未确认）", origin="docs/06 §四.19"),
        r("吕布冢", "待核实", 3, loc="河南省焦作市修武县一带（说法不一）", note="第三梯队，传说性冢墓，未入库", origin="docs/06 §五.27"),
        r("官渡古战场遗址", "已入库", 2, "henan-zhengzhou-guandu", "河南 / 郑州 / 中牟", origin="docs/07 §三"),
        r("汉魏洛阳故城", "已入库", 1, "henan-luoyang-hanweiluoyang", "河南 / 洛阳 / 洛龙", origin="docs/07 §三"),
        r("汉魏许都故城", "已入库", 1, "henan-xuchang-xudu", "河南 / 许昌 / 建安", origin="docs/07 §三"),
        r("受禅台与受禅碑", "已入库", 1, "henan-luohe-shoushantai", "河南 / 漯河 / 临颍", origin="docs/07 §三"),
        r("南阳卧龙岗武侯祠", "已入库", 1, "hn-nanyang-wolonggang", "河南 / 南阳 / 卧龙", origin="docs/07 §三"),
        r("许昌春秋楼", "已入库", 2, "henan-xuchang-chunqiulou", "河南 / 许昌 / 魏都", origin="docs/07 §四"),
        r("许昌灞陵桥（关帝庙）", "已入库", 1, "henan-xuchang-balingqiao", "河南 / 许昌 / 魏都", origin="docs/07 §四"),
        r("博望坡遗址", "已入库", 2, "henan-nanyang-bowangpo", "河南 / 南阳 / 方城", origin="docs/07 §四"),
        r("汉魏洛阳故城遗址博物馆", "已入库", 2, "henan-luoyang-hanweimuseum", "洛阳市（汉魏洛阳故城遗址公园内）", origin="docs/08 §三.1"),
        r("灵台遗址", "已入库", 2, "henan-luoyang-lingtai", "洛阳市（汉魏故城南郊礼制区）", origin="docs/08 §三.1"),
        r("明堂遗址", "已入库", 2, "henan-luoyang-mingtang", "洛阳市（汉魏故城南郊礼制区）", origin="docs/08 §三.1"),
        r("太学遗址（熹平石经）", "已入库", 2, "henan-luoyang-taixue", "洛阳市（汉魏故城南郊礼制区）", origin="docs/08 §三.1"),
        r("辟雍碑", "已入库", 2, "henan-luoyang-piyongbei", "洛阳市偃师区东大郊村", origin="docs/08 §三.1"),
        r("魏明帝高平陵", "已入库", 2, "hn-luoyang-gaopingling", "洛阳市汝阳县茹店村", origin="docs/08 §三.1"),
        r("毓秀台", "已入库", 2, "henan-xuchang-yuxiutai", "许昌市建安区张潘镇古城村", origin="docs/08 §三.2"),
        r("华佗墓", "已入库", 2, "hn-xuchang-huatuomu", "许昌市建安区苏桥镇石寨村", origin="docs/08 §三.2"),
        r("魏文帝庙", "已入库", 2, "henan-xuchang-weiwendimiao", "许昌市建安区将官池镇郭集村", origin="docs/08 §三.2"),
        r("张公祠（张飞庙）", "已入库", 2, "henan-xuchang-zhanggongci", "许昌市建安区张潘镇门道张村", origin="docs/08 §三.2"),
        r("射鹿台遗址", "已入库", 2, "henan-xuchang-shelutai", "许昌市建安区陈曹乡许田村", origin="docs/08 §三.2"),
        r("山阳故城", "已入库", 2, "henan-jiaozuo-shanyang", "焦作市山阳区新城街道墙南村", origin="docs/08 §三.3"),
        r("司马氏祖茔", "已入库", 2, "henan-jiaozuo-simashizuying", "焦作市温县番田镇三陵村", origin="docs/08 §三.3"),
        r("司马故里旧址", "已入库", 2, "henan-jiaozuo-simaguli", "焦作市温县招贤乡安乐寨、古城一带", origin="docs/08 §三.3"),
        r("黎阳故城遗址", "已入库", 2, "henan-hebi-liyang", "鹤壁市浚县黎阳街道河道村", origin="docs/08 §三.4"),
        r("阮籍啸台与阮籍墓", "已入库", 2, "henan-kaifeng-ruanjixiaotai", "开封市尉氏县城小东门南", origin="docs/08 §三.4"),
        r("愍帝陵（献帝衣冠冢）", "已入库", 3, "hn-xuchang-minling", "许昌市建安区张潘镇政府院内", note="与汉献帝禅陵并列区分，衣冠冢", origin="docs/08 §四.1"),
        r("伏完墓", "已入库", 3, "hn-xuchang-fuwanmu", "许昌市建安区（村待核）", origin="docs/08 §四.1"),
        r("徐晃墓", "已入库", 3, "hn-xuchang-xuhuangmu", "许昌市建安区（村待核）", origin="docs/08 §四.1"),
        r("毛玠墓", "已入库", 3, "hn-xuchang-maojiamu", "许昌市建安区五女店镇毛王村", origin="docs/08 §四.1"),
        r("贾诩墓", "已入库", 3, "hn-xuchang-jiaxumu", "许昌市建安区（村待核）", origin="docs/08 §四.1"),
        r("夏侯渊墓", "已入库", 3, "hn-xuchang-xiahouyuanmu", "许昌市建安区（村待核）", origin="docs/08 §四.1"),
        r("郄虑墓", "已入库", 3, "hn-xuchang-xilvmu", "许昌市建安区张潘镇郄庄", origin="docs/08 §四.1"),
        r("马腾墓", "已入库", 3, "hn-xuchang-matengmu", "许昌市建安区苏桥镇中许村", origin="docs/08 §四.1"),
        r("蔡邕墓", "已入库", 3, "hn-kaifeng-caiyongmu", "开封市祥符区（杞县、尉氏另有说）", origin="docs/08 §四.2"),
        r("己吾城遗址", "已入库", 3, "henan-shangqiu-jiwucheng", "商丘市宁陵县黄岗镇己吾城村", origin="docs/08 §四.2"),
        r("虎牢关", "已入库", 3, "henan-zhengzhou-hulaoguan", "郑州市荥阳市汜水镇", origin="docs/08 §四.2"),
        r("汉桑城", "已入库", 3, "henan-nanyang-hansangcheng", "南阳市新野县城中心", origin="docs/08 §四.2"),
        r("新野议事台", "已入库", 3, "henan-nanyang-yishitai", "南阳市新野县政府对面", origin="docs/08 §四.2"),
        r("汉献帝禅陵", "已入库", 1, "hn-jiaozuo-chanling", "焦作市修武县七贤镇古汉村南", origin="docs/08 §五.30"),
        r("八龙冢（荀淑墓）", "放弃", loc="许昌", note="暂缓：东汉人物，非三国", origin="docs/08 §六"),
        r("张潘二妃墓", "放弃", loc="许昌市建安区张潘镇", note="暂缓：墓主待考", origin="docs/08 §六"),
        r("邓艾墓（许昌建安区）", "放弃", loc="许昌市建安区", note="暂缓：保护级别与墓主待核", origin="docs/08 §六"),
        r("白马坡", "放弃", loc="安阳市滑县", note="暂缓：未找到明确文保与地面实体", origin="docs/08 §六"),
        r("杨修墓", "放弃", loc="漯河市临颍县", note="暂缓：未见文保著录", origin="docs/08 §六"),
        r("袁绍故里", "放弃", note="暂缓：无明确实体", origin="docs/08 §六"),
        r("魏延故里", "放弃", note="暂缓：无明确实体", origin="docs/08 §六"),
        r("许昌关帝庙", "放弃", loc="许昌市魏都区", note="与灞陵桥条目同实体，不重复立条", origin="docs/08 §六"),
        r("许昌文庙", "放弃", loc="许昌市魏都区", note="与春秋楼条目同实体，不重复立条", origin="docs/08 §六"),
        r("西晋皇陵", "放弃", loc="洛阳市偃师区", note="与高原陵范围重叠，不单列", origin="docs/08 §六"),
    ],
    "湖北": [
        r("关陵（关羽身躯冢）", "已入库", 1, "hb-dangyang-guanling", "湖北省宜昌市当阳市", origin="docs/06 §三.7"),
        r("赤壁古战场", "已入库", 1, "hubei-xianning-chibi", "湖北 / 咸宁 / 赤壁", origin="docs/07 §三"),
        r("长坂坡", "已入库", 2, "hubei-yichang-changbanpo", "湖北 / 宜昌 / 当阳", origin="docs/07 §三"),
        r("麦城遗址", "已入库", 2, "hubei-yichang-maicheng", "湖北 / 宜昌 / 当阳", origin="docs/07 §三"),
        r("猇亭古战场", "已入库", 3, "hubei-yichang-xiaoting", "湖北 / 宜昌 / 猇亭", note="2026-12-12 由二级降三级（仿古新建）", origin="docs/07 §三"),
        r("襄阳古城", "已入库", 1, "hubei-xiangyang-gucheng", "湖北 / 襄阳 / 襄城", origin="docs/07 §三"),
        r("荆州古城", "已入库", 1, "hubei-jingzhou-gucheng", "湖北 / 荆州 / 荆州区", origin="docs/07 §三"),
        r("吴王城遗址", "已入库", 1, "hubei-ezhou-wuwangcheng", "湖北 / 鄂州 / 鄂城", origin="docs/07 §三"),
        r("古隆中", "已入库", 1, "hubei-xiangyang-gulongzhong", "湖北 / 襄阳 / 襄城", origin="docs/07 §三"),
        r("荆州关帝庙", "已入库", 2, "hubei-jingzhou-guandimiao", "湖北 / 荆州 / 荆州区", origin="docs/07 §三"),
        r("鄂州博物馆", "已入库", 2, "hubei-ezhou-bowuguan", "湖北 / 鄂州", origin="docs/07 §五"),
        r("水镜庄", "已入库", 2, "hubei-xiangyang-shuijingzhuang", "襄阳市南漳县城关镇", origin="docs/09 §三.1"),
        r("徐庶祠（徐庶庙、单公祠）", "已入库", 2, "hubei-xiangyang-xushuci", "襄阳市南漳县城北郊单家庄", origin="docs/09 §三.1"),
        r("鹿门寺", "已入库", 2, "hubei-xiangyang-lumensi", "襄阳市襄州区东津镇鹿门山", origin="docs/09 §三.1"),
        r("樊城城墙遗址", "已入库", 2, "hubei-xiangyang-fanchengchengqiang", "襄阳市樊城区老城区", origin="docs/09 §三.1"),
        r("玉泉寺及铁塔", "已入库", 2, "hubei-yichang-yuquansi", "宜昌市当阳市玉泉街道玉泉村", origin="docs/09 §三.2"),
        r("汉寿亭侯点军碑", "已入库", 2, "hubei-yichang-dianjunbei", "宜昌市点军区点军公园内", origin="docs/09 §三.2"),
        r("枝江烽燧遗址", "已入库", 2, "hubei-yichang-zhijiangfengsui", "宜昌市枝江市沿江 11 个行政村", origin="docs/09 §三.2"),
        r("水淹七军古战场（鏖战岗）", "已入库", 3, "hubei-xiangyang-shuiyanqijun", "襄阳市樊城区团山镇西北", origin="docs/09 §四.1"),
        r("仲宣楼", "已入库", 3, "hubei-xiangyang-zhongxuanlou", "襄阳市襄城区襄阳城东南角城墙之上", origin="docs/09 §四.1"),
        r("黄陵庙", "已入库", 3, "hubei-yichang-huanglingmiao", "宜昌市夷陵区三斗坪镇", origin="docs/09 §四.2"),
        r("娘娘井", "已入库", 3, "hubei-yichang-niangniangjing", "宜昌市当阳市玉泉街道雄风村", origin="docs/09 §四.2"),
        r("太子桥", "已入库", 3, "hubei-yichang-taiziqiao", "宜昌市当阳市玉阳街道太子桥街附近", note="原桥 2011 年拆除，实体性质已毁仅标识", origin="docs/09 §四.2"),
        r("周仓墓", "已入库", 3, "hb-dangyang-zhoucangmu", "宜昌市当阳市两河镇", origin="docs/09 §四.2"),
        r("糜城遗址", "已入库", 3, "hubei-yichang-micheng", "宜昌市当阳市两河镇糜城村", origin="docs/09 §四.2"),
        r("张翼德横矛处", "已入库", 3, "hubei-yichang-hengmaochu", "宜昌市当阳市城北文化公园", origin="docs/09 §四.2"),
        r("掇刀石遗址（含马刨泉等）", "已入库", 3, "hubei-jingmen-duodaoshi", "荆门市掇刀区掇刀石街道", origin="docs/09 §四.3"),
        r("春秋阁", "已入库", 3, "hubei-jingzhou-chunqiuge", "荆州市沙市区中山公园内", origin="docs/09 §四.4"),
        r("陆口·吴王行祠", "已入库", 3, "hubei-xianning-wuwangxingci", "咸宁市嘉鱼县陆溪镇界石村", origin="docs/09 §四.5"),
        r("鲁肃墓（汉阳）", "已入库", 3, "hb-wuhan-lusumu", "武汉市汉阳区龟山公园内", note="衣冠冢，异地搬迁；与岳阳鲁肃墓并列", origin="docs/09 §四.6"),
        r("祢衡墓", "已入库", 3, "hb-wuhan-mihengmu", "武汉市汉阳区龟山南麓", origin="docs/09 §四.6"),
        r("卓刀泉", "已入库", 3, "hubei-wuhan-zhuodaoquan", "武汉市洪山区卓刀泉路 27 号", origin="docs/09 §四.6"),
        r("黄鹤楼", "已入库", 3, "hubei-wuhan-huanghelou", "武汉市武昌区蛇山", note="仿古新建，仅作三国始建线索", origin="docs/09 §四.6"),
        r("西山吴王避暑宫", "已入库", 3, "hubei-ezhou-xishan", "鄂州市鄂城区西山风景区", origin="docs/09 §四.7"),
        r("上庸古建筑", "已入库", 3, "hubei-shiyan-shangyong", "十堰市竹山县上庸镇集镇西区", origin="docs/09 §四.8"),
        r("乌林（洪湖）", "放弃", loc="荆州市洪湖市", note="并入赤壁古战场 disputes，不单列", origin="docs/07 §六、docs/09 §六"),
        r("华容道（监利）", "放弃", loc="荆州市监利市", note="暂缓：无实体段，演义情节", origin="docs/07 §六、docs/09 §六"),
        r("黄州赤壁（东坡赤壁）", "放弃", loc="黄冈市黄州区", note="学界认为非三国赤壁，作为苏轼名胜不入三国池", origin="docs/09 §六"),
        r("公安刘备城 / 油江口", "放弃", loc="荆州市公安县", note="暂缓：仅地名与方志，无文保著录", origin="docs/09 §六"),
        r("刘封城遗址", "放弃", note="暂缓：景区纪念点，无独立文保", origin="docs/09 §六"),
        r("张飞擂鼓台（三游洞）", "放弃", loc="宜昌市夷陵区", note="暂缓：景区纪念点，无独立文保", origin="docs/09 §六"),
        r("刘表墓", "放弃", loc="襄阳市", note="暂缓：墓址多说不一，未见文保", origin="docs/09 §六"),
        r("马良墓", "放弃", note="暂缓：三国关联仅地名/传说", origin="docs/09 §六"),
        r("远安回马坡", "放弃", loc="宜昌市远安县", note="暂缓：三国关联仅地名", origin="docs/09 §六"),
        r("临沮城遗址", "放弃", loc="宜昌市远安县", note="暂缓：实体时代未核实", origin="docs/09 §六"),
        r("黄盖湖", "放弃", loc="咸宁市赤壁市", note="湖泊地名，无文物实体", origin="docs/09 §六"),
        r("夏口城", "放弃", loc="武汉市", note="暂缓：无地面实体；与黄鹤楼始建相关", origin="docs/09 §六"),
        r("却月城", "放弃", loc="武汉市", note="暂缓：无地面实体", origin="docs/09 §六"),
        r("鲁山城", "放弃", loc="武汉市汉阳区", note="暂缓：无地面实体", origin="docs/09 §六"),
        r("凤雏庵", "放弃", loc="咸宁市赤壁市", note="赤壁景区子项，并入赤壁主条目", origin="docs/09 §六"),
        r("拜风台", "放弃", loc="咸宁市赤壁市", note="赤壁景区子项，并入赤壁主条目", origin="docs/09 §六"),
        r("关公义园 / 关羽祠（荆州）", "放弃", loc="荆州市", note="仿古新建，不入二级", origin="docs/09 §六"),
        r("武圣宫（恩施）", "放弃", loc="恩施州", note="明清关庙，远离三国事件线", origin="docs/09 §六"),
        r("荆州博物馆", "放弃", loc="荆州市", note="非三国主题馆，不单列", origin="docs/09 §六"),
        r("阳新鲁肃墓", "放弃", loc="黄石市阳新县", note="并入岳阳鲁肃墓 disputes，不单列", origin="docs/06 §十.4、docs/09 §六"),
    ],
    "四川": [
        r("惠陵（刘备墓）", "已入库", 1, "sc-chengdu-huiling", "四川省成都市武侯区武侯祠内", origin="docs/06 §三.3"),
        r("诸葛瞻父子墓（诸葛双忠祠）", "已入库", 1, "sc-mianzhu-zhugezhanmu", "四川省德阳市绵竹市", origin="docs/06 §三.8"),
        r("庞统祠墓", "已入库", 1, "sc-luojiang-pangtongcimu", "四川省德阳市罗江区白马关", origin="docs/06 §三.9"),
        r("马超墓（新都）", "待核实", loc="四川省成都市新都区", note="与勉县马超墓两地并存，分条与否待定", origin="docs/06 §三.10"),
        r("赵云祠墓（赵云墓）", "已入库", 1, "sc-dayi-zhaoyunmu", "四川省成都市大邑县", origin="docs/06 §三.11"),
        r("张飞墓（桓侯祠）", "已入库", 1, "sc-langzhong-zhangfeimu", "四川省南充市阆中市", origin="docs/06 §三.12"),
        r("姜维墓（剑阁，分条）", "已入库", 2, "sc-guangyuan-jiangweimu", "四川省广元市剑阁县", note="2026-12-11 拍板分条立项", origin="docs/06 §十 20a"),
        r("邓艾墓（剑阁）", "已入库", 2, "sc-guangyuan-dengaimu", "四川省广元市剑阁县", note="纪念性建筑，碑刻与彰顺王庙沿革", origin="docs/06 §四.21"),
        r("谯周墓", "已入库", 2, "sc-nanchong-qiaozhoumu", "四川省南充市", origin="docs/06 §四.24"),
        r("费祎墓", "已入库", 2, "sc-guangyuan-feiyimu", "四川省广元市昭化区", note="候选池唯一墓类，按体例入 tombs", origin="docs/07 §四.41"),
        r("芦山姜维墓", "放弃", 3, loc="四川省雅安市芦山县", note="已并入 disputes（2007 四川省保）；如需收全可后补三级", origin="docs/06 §十.4"),
        r("鲍三娘墓", "待核实", 3, loc="四川省广元市昭化区", note="第三梯队，建议三级，未入库", origin="docs/06 §五.28"),
        r("阆中古城", "已入库", 1, "sc-nanchong-langzhong", "四川 / 南充 / 阆中", origin="docs/07 §三"),
        r("昭化古城（葭萌故地）", "已入库", 1, "sc-guangyuan-zhaohua", "四川 / 广元 / 昭化", origin="docs/07 §三"),
        r("成都武侯祠", "已入库", 1, "sc-chengdu-wuhouci", "四川 / 成都 / 武侯", origin="docs/07 §三"),
        r("剑门关", "已入库", 1, "sc-guangyuan-jianmenguan", "四川 / 广元 / 剑阁", origin="docs/07 §三"),
        r("白马关 / 落凤坡", "已入库", 2, "sc-luojiang-luofengpo", "四川 / 德阳 / 罗江", note="白马关并入庞统祠墓互链，落凤坡单列", origin="docs/07 §四.34"),
        r("雒城遗址", "已入库", 1, "sc-guanghan-luocheng", "四川省广汉市雒城街道房湖公园一带", origin="docs/07 §十三（清单外补遗）"),
        r("绵竹故城遗址", "已入库", 1, "sc-deyang-mianzhugucheng", "四川省德阳市旌阳区黄许镇", origin="docs/07 §十三（清单外补遗）"),
    ],
    "陕西": [
        r("武侯墓（诸葛亮墓）", "已入库", 1, "sn-hanzhong-wuhoumu", "陕西省汉中市勉县定军山", origin="docs/06 §三.2"),
        r("马超墓（勉县）", "已入库", 1, "sn-mianxian-machaomu", "陕西省汉中市勉县", note="两地并存主条；新都墓另列四川池", origin="docs/06 §三.10"),
        r("邓艾墓（蒲城，分条）", "已入库", 2, "sn-weinan-dengaimu", "陕西省渭南市蒲城县", note="2026-12-11 拍板分条立项", origin="docs/06 §十 21a"),
        r("五丈原诸葛亮庙", "已入库", 1, "sn-baoji-wuzhangyuan", "陕西 / 宝鸡 / 岐山", origin="docs/07 §三"),
        r("定军山", "已入库", 1, "sn-hanzhong-dingjunshan", "陕西 / 汉中 / 勉县", origin="docs/07 §三"),
        r("勉县武侯祠", "已入库", 1, "sn-hanzhong-wuhouci", "陕西 / 汉中 / 勉县", origin="docs/07 §三"),
        r("阳平关遗址", "已入库", 1, "sn-hanzhong-yangpingguan", "陕西 / 汉中 / 勉县", origin="docs/07 §四.35"),
        r("汉中市博物馆（古汉台）", "已入库", 2, "sn-hanzhong-bowuguan", "陕西 / 汉中", origin="docs/07 §五"),
        r("潼关（含汉潼关遗址）", "放弃", loc="渭南市潼关县", note="暂缓：关址历代迁移，三国关联薄", origin="docs/07 §六"),
    ],
    "江苏": [
        r("蒋陵（孙权墓）", "已入库", 1, "js-nanjing-jiangling", "江苏省南京市玄武区钟山南麓梅花山", origin="docs/06 §三.4"),
        r("丁奉墓", "已入库", 1, "js-nanjing-dingfengmu", "江苏省南京市（2020 年发掘）", origin="docs/06 §四.18"),
        r("张昭家族墓", "已入库", 1, "js-nanjing-zhangzhaomu", "江苏省南京市南部新城", note="未列文保，A + 原址真迹走通道一", origin="docs/07 §十三"),
        r("石头城", "已入库", 1, "js-nanjing-shitoucheng", "江苏 / 南京 / 鼓楼（清凉山）", origin="docs/07 §三"),
        r("下邳故城遗址", "已入库", 1, "js-xuzhou-xiapi", "江苏 / 徐州 / 睢宁", origin="docs/07 §三"),
        r("铁瓮城遗址", "已入库", 1, "js-zhenjiang-tiewengcheng", "江苏 / 镇江 / 京口", origin="docs/07 §四.38"),
        r("南京六朝博物馆", "已入库", 2, "js-nanjing-liuchao", "江苏 / 南京", origin="docs/07 §五"),
    ],
    "安徽": [
        r("朱然墓", "已入库", 1, "ah-maanshan-zhuranmu", "安徽省马鞍山市雨山区", origin="docs/06 §三.5"),
        r("周瑜墓", "已入库", 2, "ah-hefei-zhouyumu", "安徽省合肥市庐江县（主说）", note="苏州、岳阳等地另说并入 disputes", origin="docs/06 §四.14"),
        r("孙夫人墓（孙尚香）", "待核实", 3, loc="安徽芜湖、江苏镇江、湖北公安等均有说法", note="第三梯队，建议三级，多地并存未入库", origin="docs/06 §五.29"),
        r("合肥三国新城遗址", "已入库", 1, "ah-hefei-sanguoxincheng", "安徽 / 合肥 / 庐阳", origin="docs/07 §三"),
        r("逍遥津", "已入库", 2, "ah-hefei-xiaoyaojin", "安徽 / 合肥 / 庐阳", origin="docs/07 §三"),
        r("曹操运兵道", "已入库", 1, "ah-bozhou-yunbingdao", "安徽 / 亳州 / 谯城", origin="docs/07 §三"),
        r("曹氏家族墓群", "已入库", 1, "ah-bozhou-caoshijiazumu", "安徽省亳州市", note="按国保单位一条立项，不拆分条", origin="docs/07 §十三"),
        r("亳州市博物馆", "已入库", 2, "ah-bozhou-bowuguan", "安徽 / 亳州", origin="docs/07 §五"),
    ],
    "山东": [
        r("曹植墓", "已入库", 1, "sd-liaocheng-caozhimu", "山东省聊城市东阿县鱼山", origin="docs/06 §四.13"),
        r("诸葛亮故里（阳都故城）", "已入库", 1, "sd-linyi-yangdugucheng", "山东 / 临沂 / 沂南", origin="docs/07 §四.40"),
    ],
    "山西": [
        r("解州关帝庙", "已入库", 1, "sx-yuncheng-jiezhouguandimiao", "山西 / 运城 / 盐湖（解州）", origin="docs/07 §三"),
        r("常平关帝家庙", "已入库", 1, "sx-yuncheng-changpingguandijiamiao", "山西 / 运城 / 盐湖（常平）", origin="docs/07 §三"),
    ],
    "甘肃": [
        r("街亭遗址", "已入库", 2, "gs-tianshui-jieting", "甘肃 / 天水 / 秦安（另说张家川）", origin="docs/07 §三"),
        r("木门道遗址", "已入库", 2, "gs-tianshui-mumendao", "甘肃 / 天水 / 秦州牡丹镇木门村", note="行政区划已修正（原写麦积区）", origin="docs/07 §四.36"),
        r("祁山堡（祁山武侯祠）", "已入库", 1, "gs-lixian-qishanbao", "甘肃 / 陇南 / 礼县", origin="docs/07 §四.37"),
        r("姜维墓（甘谷）", "已入库", 2, "gs-tianshui-jiangweimu", "甘肃省天水市甘谷县", note="衣冠冢，D 级地方传说", origin="docs/06 §四.20"),
    ],
    "湖南": [
        r("鲁肃墓（岳阳）", "已入库", 2, "hn-yueyang-lusumu", "湖南省岳阳市", origin="docs/06 §四.15"),
        r("小乔墓", "待核实", 3, loc="湖南省岳阳市（安徽庐江、南陵另有）", note="第三梯队，建议三级，多地并存未入库", origin="docs/06 §五.25"),
    ],
    "重庆": [
        r("白帝城（含永安宫遗址）", "已入库", 1, "cq-fengjie-baidicheng", "重庆 / 奉节 / 夔门", note="国保白帝城不含永安宫，永安宫另列候选", origin="docs/07 §三"),
        r("甘宁墓", "已入库", 2, "cq-wanzhou-ganningmu", "重庆市万州区", note="故里衣冠冢主条；阳新、南京直渎山说并列", origin="docs/06 §四.22"),
        r("云阳张飞庙", "待核实", 3, loc="重庆市云阳县（三峡工程异地搬迁）", note="第三梯队，建议三级，异地搬迁未入库", origin="docs/06 §五.26"),
        r("八阵图遗址（奉节鱼复浦）", "待核实", loc="重庆市奉节县", note="无地面实体暂不立项；奉节/青白江/勉县诸说留待二级批次评估", origin="docs/07 §十三"),
        r("永安宫（夔州古建筑群）", "待核实", loc="重庆市奉节县", note="异地搬迁、证据 C 不达一级；建议 v0.2 二级批次另立", origin="docs/07 §十三"),
    ],
    "江西": [
        r("吕蒙墓", "已入库", 2, "jx-nanchang-lvmengmu", "江西省南昌市麻丘镇", note="主条改南昌麻丘；阜南故里说查无墓地实体", origin="docs/06 §四.23"),
    ],
    "河北": [
        r("邺城遗址（含铜雀台三台）", "已入库", 1, "hebei-handan-yecheng", "河北 / 邯郸 / 临漳", origin="docs/07 §三"),
        r("铜雀台", "放弃", loc="邯郸市临漳县", note="并入邺城遗址条目（同保护范围），不单列", origin="docs/07 §六"),
        r("涿州三义宫", "放弃", loc="保定市涿州市", note="暂缓：现代重建为主，最高三级", origin="docs/07 §六"),
    ],
    "全国": [
        r("貂蝉墓", "放弃", note="文学人物，无确证历史实体，各地附会", origin="docs/06 §六"),
        r("关羽衣冠冢（各地）", "放弃", note="已有洛阳关林、当阳关陵两条代表，其余并入 disputes/备注", origin="docs/06 §六"),
        r("曹操疑冢（七十二疑冢）", "放弃", note="暂缓：传说群，无具体点位；在曹操高陵 disputes 中提及", origin="docs/06 §六"),
    ],
}

HEADER_NOTE = (
    "机读候选池（2026-12-13 第 0 批⓪A 自 docs/06–09 全量迁移，以本文件为准）。"
    "status：待核实 / 已入库 / 放弃（含暂缓，重启时改状态即可）；"
    "已入库行的 site_id 回链 data/sites.geojson 或 data/tombs.geojson；"
    "省份由文件名表达，文件内不设 province 字段。"
)


def main():
    all_ids = set()
    for name in ("sites.geojson", "tombs.geojson"):
        data = json.loads((DATA / name).read_text(encoding="utf-8"))
        all_ids.update(f["properties"]["id"] for f in data["features"])

    OUT.mkdir(exist_ok=True)
    linked = set()
    grand = Counter()
    for province, rows in POOLS.items():
        seen = set()
        for row in rows:
            assert row["name"] not in seen, f"{province}: 重名 {row['name']}"
            seen.add(row["name"])
            if row["status"] == "已入库":
                sid = row.get("site_id")
                assert sid, f"{province}: 已入库缺 site_id：{row['name']}"
                assert sid in all_ids, f"{province}: site_id 悬空 {sid}（{row['name']}）"
                linked.add(sid)
            grand[row["status"]] += 1
        payload = {"note": HEADER_NOTE, "candidates": rows}
        text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
        with (OUT / f"{province}.json").open("w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)

    unlinked = all_ids - linked
    print("省份文件:", len(POOLS), "| 状态分布:", dict(grand))
    print("数据点位总数:", len(all_ids), "| 候选回链覆盖:", len(linked), "| 未覆盖:", sorted(unlinked) or "无")


if __name__ == "__main__":
    main()
