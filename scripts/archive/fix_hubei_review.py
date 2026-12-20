import json

def load(p):
    with open(p, encoding='utf-8') as fh:
        return json.load(fh)

def save(p, d):
    with open(p, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')

sites = load('data/sites.geojson')
tombs = load('data/tombs.geojson')
cand = load('data/candidates/湖北.json')

S = {f['properties']['id']: f['properties'] for f in sites['features']}
T = {f['properties']['id']: f['properties'] for f in tombs['features']}
DATE = '2026-12-15'

# ---------- A-1 太子桥 ----------
p = S['hubei-yichang-taiziqiao']
assert p['entity_nature'] == '原址重建'
p['entity_nature'] = '已毁仅标识'
p['updated_at'] = DATE

# ---------- A-2 + A-3 上庸古建筑 ----------
p = S['hubei-shiyan-shangyong']
assert p['entity_nature'] == '原址真迹' and p['coord_status'] == '已核'
p['entity_nature'] = '异地搬迁'
p['coord_status'] = '待复核'
assert p['summary'].startswith('清嘉庆年间古建筑群')
p['summary'] = ('清嘉庆年间古建筑群（三盛院局部、黄州会馆），2008—2009 年因潘口水电站建设，'
                '由原田家坝集镇整体拆迁至新集镇上庸镇按原样复建（修旧如旧）；与三国上庸郡同名，'
                '但建筑本体为清代，非三国遗存。2014 年列入第六批湖北省文物保护单位。')
p['status'] = ('清嘉庆年间建筑群（三盛院局部、黄州会馆）；2008—2009 年因潘口水电站迁建复建于上庸镇（异地搬迁）；'
               '上庸文化旅游区（黄州路 299 号）；约 2100 平方米')
p['sources'].append({
    "text": "百度百科「上庸古建筑」「三盛院」；《人民长江》彭经纬《浅谈潘口电站田家坝集镇古村落复建与发展》",
    "note": "2008-10-31 至 2009-09-15，为配合潘口水电站建设，三盛院、黄州会馆拆迁至上庸镇按原样复建"
})
p['data_sources'] = [
    "湖北省文物保护单位名录（第六批）",
    "竹山县公开资料",
    "百度百科「上庸古建筑」「三盛院」；《人民长江》彭经纬《浅谈潘口电站田家坝集镇古村落复建与发展》（2008—2009 迁建复建）",
    "OpenStreetMap 上庸镇（WGS-84，镇区示意点，非建筑群本体）",
    "Trip.com 上庸文化旅游区（WGS-84 坐标，黄州路 299 号；仅商业平台点位，不属 docs/00 §三所列 WGS-84 来源，2026-12-15 复核转待复核）"
]
p['updated_at'] = DATE

# ---------- A-3 娘娘井 ----------
p = S['hubei-yichang-niangniangjing']
assert p['coord_status'] == '已核'
p['coord_status'] = '待复核'
p['data_sources'] = [
    "宜昌市文物保护单位名录（第四批）",
    "当阳市玉泉街道公开资料",
    "OpenStreetMap 雄风路（WGS-84，道路示意点，非井体点位）",
    "高德 POI 当阳娘娘井（GCJ-02→WGS-84 换算，约数，仅参考；仅换算值，不属 docs/00 §三所列 WGS-84 来源，2026-12-15 复核转待复核）"
]
p['updated_at'] = DATE

# ---------- A-3 张翼德横矛处 ----------
p = S['hubei-yichang-hengmaochu']
assert p['coord_status'] == '已核'
p['coord_status'] = '待复核'
assert '示意坐标（当阳城北，待复核）' in p['data_sources']
p['data_sources'] = [
    "当阳市文物保护资料",
    "当阳市城北文化公园公开资料",
    "Trip.com 张翼德横矛处（WGS-84 坐标，坝陵桥一路；仅商业平台点位，不属 docs/00 §三所列 WGS-84 来源，2026-12-15 复核转待复核）"
]
p['updated_at'] = DATE

# ---------- A-3 西山吴王避暑宫 ----------
p = S['hubei-ezhou-xishan']
assert p['coord_status'] == '已核'
p['coord_status'] = '待复核'
p['data_sources'] = [
    "鄂州市西山风景区公开资料",
    "鄂州市公开资料",
    "OpenStreetMap 西山风景区（WGS-84，风景区范围示意点，非避暑宫本体）",
    "Trip.com 西山风景区-吴王避暑宫（WGS-84 坐标；仅商业平台点位，不属 docs/00 §三所列 WGS-84 来源，2026-12-15 复核转待复核）"
]
p['updated_at'] = DATE

# ---------- B-1 仲宣楼 ----------
p = S['hubei-xiangyang-zhongxuanlou']
assert '在襄阳作《登楼赋》而建' in p['summary'] and p['disputes'] == []
p['summary'] = ('为纪念东汉末文学家王粲（建安七子）而建，位于襄阳城东南角城墙之上；'
                '相传王粲曾登襄阳城楼作《登楼赋》（登楼处另有当阳、江陵等说，见 disputes）。'
                '原楼早毁，1993 年原址重建，现为纪念性楼阁。')
p['disputes'] = [{
    "topic": "《登楼赋》作地（仲宣楼定点）",
    "positions": [
        {
            "claim": "襄阳说（今仲宣楼所本）",
            "evidence": "襄阳城东南角旧有仲宣楼，后世以此附会王粲登楼作赋处；湖北日报 2024 年称《登楼赋》创作于王粲寓居襄阳期间",
            "sources": ["湖北日报《再识仲宣楼》（2024-02-29）", "襄阳古城公开资料"]
        },
        {
            "claim": "当阳说",
            "evidence": "王粲依刘表客居荆州，传登当阳城楼作《登楼赋》",
            "sources": ["《当阳麦城与王粲〈登楼赋〉》（论文）"]
        },
        {
            "claim": "江陵（荆州）说",
            "evidence": "康熙《荆州府志》载仲宣楼在城东南隅；荆州日报 2023 年称王粲登楼处有襄阳、荆州、当阳三说",
            "sources": ["荆州日报（2023-03-29）"]
        }
    ],
    "mainstream": None
}]
p['data_sources'] = [
    "襄阳古城公开资料",
    "OpenStreetMap 仲宣楼（WGS-84，tourism=attraction）",
    "高德 POI 仲宣楼（GCJ-02→WGS-84，交叉核对）"
]
p['updated_at'] = DATE

# ---------- B-2 水淹七军 ----------
p = S['hubei-xiangyang-shuiyanqijun']
assert '传统定点在樊城区团山镇鏖战岗一带' in p['summary']
p['summary'] = ('建安二十四年（219）关羽围樊城，汉水暴涨，于禁七军皆没，关羽擒于禁、斩庞德，威震华夏。'
                '具体地点诸说并存（乾隆《襄阳府志》赵家桥说、《三国演义》罾口川说、今团山镇鏖战岗—团山铺说，见 disputes）；'
                '地面遗存少，现有鏖战岗路、关圣古镇等现代地名与仿古景区。')
p['disputes'] = [{
    "topic": "水淹七军战场定点",
    "positions": [
        {
            "claim": "赵家桥（罩口川）说",
            "evidence": "乾隆《襄阳府志》卷五：关壮缪擒于禁于罩口川，为今赵家桥地，去樊城西少北十里（识典古籍 OCR，原刻本待核）",
            "sources": ["乾隆《襄阳府志》卷五", "docs/10-湖北五条待复核点公开信息检索.md §三"]
        },
        {
            "claim": "罾口川说（樊城北十里）",
            "evidence": "《三国演义》第七十四回：樊城北十里山谷即罾口川；属文学地名，非正史",
            "sources": ["《三国演义》第七十四回"]
        },
        {
            "claim": "鏖战岗—团山铺一带（现代传统与文旅叙事）",
            "evidence": "今襄阳高新区团山镇鏖战岗社区、鏖战岗路及关圣古镇等文旅项目所指；正史只记汉水泛溢、七军皆没，未记具体地名",
            "sources": ["docs/10-湖北五条待复核点公开信息检索.md §三", "襄阳市地方志"]
        }
    ],
    "mainstream": None
}]
p['sources'].extend([
    {"text": "乾隆《襄阳府志》卷五", "note": "罩口川，为今赵家桥地，去樊城西少北十里（据识典古籍 OCR，原刻本待核）"},
    {"text": "《三国演义》第七十四回", "note": "樊城北十里山谷，地名罾口川（文学地名，非正史）"}
])
p['data_sources'].append("docs/10-湖北五条待复核点公开信息检索.md（水淹七军三说考据：赵家桥／罾口川／鏖战岗—团山铺）")
p['updated_at'] = DATE

# ---------- B-3 樊城城墙遗址 ----------
p = S['hubei-xiangyang-fanchengchengqiang']
assert p['entity_nature'] == '原址真迹'
p['entity_nature'] = '原址重建'
p['updated_at'] = DATE

# ---------- C-6 长坂坡 ----------
p = S['hubei-yichang-changbanpo']
assert '明万历立、1947 年重刻' in p['summary']
p['summary'] = ('建安十三年（208）曹操追刘备于当阳长坂，赵云抱护后主与甘夫人得免，张飞据水断桥退敌；'
                '今当阳城区长坂坡公园存“长阪雄风”碑与赵子龙塑像——碑明万历始立、清乾隆重刻，抗战时期被掠，1947 年重制——'
                '为当阳市文物保护单位，战场遗址本体未列入省级以上文保。')
p['updated_at'] = DATE

# ---------- C-5 糜城去重 ----------
p = S['hubei-yichang-micheng']
assert 'OpenStreetMap 糜城遗址（WGS-84）' in p['data_sources']
p['data_sources'] = [
    "湖北省文物保护单位名录（第三批）",
    "OpenStreetMap 糜城遗址（WGS-84，historic=archaeological_site）",
    "当阳市两河镇公开资料"
]
p['updated_at'] = DATE

# ---------- C-5 卓刀泉去重 ----------
p = S['hubei-wuhan-zhuodaoquan']
assert 'OpenStreetMap 卓刀泉寺（WGS-84）' in p['data_sources']
p['data_sources'] = [
    "武汉市文物保护单位名录",
    "OpenStreetMap 卓刀泉寺（WGS-84，amenity=place_of_worship）",
    "卓刀泉寺公开资料"
]
p['updated_at'] = DATE

# ---------- C-4 黄陵庙说明 ----------
p = S['hubei-yichang-huanglingmiao']
p['data_sources'].append("坐标复核说明：可追溯来源为维基百科条目坐标与 OSM 庙体互证两源；docs/00 §五所记「照片」一源无独立文件记录")
p['updated_at'] = DATE

# ---------- C-6 关陵 ----------
p = T['hb-dangyang-guanling']
assert '陵园始建于东汉末年' in p['summary']
p['summary'] = ('相传关羽身骸葬于当阳；墓前祭亭始建于南宋淳熙十五年（1188），明成化三年（1467）始修庙宇、'
                '嘉靖十五年（1536）名关陵，现存祠庙为明清重建；2006 年列入第六批全国重点文物保护单位。'
                '与洛阳关林并称关羽“身、首”分葬之地，属传统说法。')
p['sources'].append({"text": "北京日报《湖北宜昌、当阳三国遗迹巡礼》",
                     "note": "2026-10-27：祭亭南宋淳熙十五年始建、明成化三年始修庙宇、嘉靖十五年名关陵",
                     "url": "https://peking.bjd.com.cn/content/s6ae04155e4b0e42f8f021c3f.html"})
p['data_sources'].append("北京日报《湖北宜昌、当阳三国遗迹巡礼》（2026-10-27）")
p['updated_at'] = DATE

# ---------- C-2 鲁肃墓（汉阳） ----------
p = T['hb-wuhan-lusumu']
assert p['disputes'] == []
p['disputes'] = [{
    "topic": "墓址",
    "positions": [
        {
            "claim": "湖南岳阳（主说，省保所在地）",
            "evidence": "鲁肃建安十九年驻防巴丘；《湖南通志》《巴陵县志》载墓在城东门内；清光绪十五年重修立碑",
            "sources": ["新浪《在岳阳、武汉和南京等地，有五座鲁肃墓》（2019）", "湖南省文物局"]
        },
        {
            "claim": "湖北汉阳（龟山，本条）",
            "evidence": "清嘉庆《湖北通志》、明《汉阳府志》载龟山（曾名鲁肃山）鲁肃祠与墓；或系其子鲁淑迁葬或衣冠冢；1955 年建长江大桥时迁至龟山南腰",
            "sources": ["新浪（2019）", "武汉市文物保护单位名录（第五批）"]
        },
        {
            "claim": "江苏丹徒（镇江）",
            "evidence": "宋《太平寰宇记》引《续搜神记》「京口有鲁肃墓」，明《丹徒县志》载墓在江边；清代江岸冲毁无存",
            "sources": ["新浪（2019）"]
        },
        {
            "claim": "江苏江宁／句容",
            "evidence": "明《江宁县志》《句容县志》载葬两县交界，清代江水泛滥无存",
            "sources": ["新浪（2019）"]
        }
    ],
    "mainstream": None
}]
p['updated_at'] = DATE

# ---------- C-1 周仓墓 ----------
p = T['hb-dangyang-zhoucangmu']
assert '墓前有清同治七年（1868）「汉武烈侯周将军讳仓之墓」碑' in p['summary']
p['summary'] = ('相传关羽部将周仓于麦城殉难后葬此；周仓不见于正史，为后世小说、戏曲人物。'
                '现存墓、亭、庙为 1997 年重修，墓前有「汉武烈侯周将军讳仓之墓」碑，立碑年代有清同治七年（1868）与抗日战争时期重立两说。')
p['status'] = '墓、亭、庙三重建筑；1997 年重修；墓碑年代两说（清同治七年／抗日战争时期重立）'
for s in p['sources']:
    if s.get('text') == '清同治七年周仓墓碑':
        s['text'] = '周仓墓碑（「汉武烈侯周将军讳仓之墓」，年代见 disputes）'
        break
else:
    raise AssertionError('周仓墓 source not found')
p['disputes'] = [{
    "topic": "墓碑年代",
    "positions": [
        {
            "claim": "清同治七年（1868）立碑",
            "evidence": "北京日报 2026-10-27 巡礼文：墓前有碑，上刻「汉武烈侯周将军讳仓之墓」，立于清同治七年（1868）",
            "sources": ["北京日报《湖北宜昌、当阳三国遗迹巡礼》（2026-10-27）"]
        },
        {
            "claim": "现存墓碑为抗日战争时期重立",
            "evidence": "百度百科「周仓庙」：周仓坟经勘探为砖室墓，现存墓碑为抗日战争时期重立；清乾隆二十年（1755）县令苗肇岱曾修墓勒碑，后毁（docs/10 §2.2 同引）",
            "sources": ["百度百科·周仓庙", "docs/10-湖北五条待复核点公开信息检索.md §2.2"]
        }
    ],
    "mainstream": None
}]
p['data_sources'].extend([
    "北京日报《湖北宜昌、当阳三国遗迹巡礼》（2026-10-27）",
    "百度百科·周仓庙"
])
p['updated_at'] = DATE

# ---------- C-3 + C-5 祢衡墓 ----------
p = T['hb-wuhan-mihengmu']
assert p['summary'].startswith('东汉末名士祢衡墓。')
p['summary'] = ('东汉末名士祢衡墓（祢衡卒于建安三年，属东汉末，非严格三国纪年）。'
                '祢衡因作《鹦鹉赋》闻名，建安三年（198）为黄祖所杀，原葬汉阳鹦鹉洲；'
                '原墓文革期间被毁，现址新建衣冠冢，1983 年列入武汉市第二批文物保护单位。')
assert 'OpenStreetMap 祢衡墓（WGS-84）' in p['data_sources']
p['data_sources'] = [
    "武汉市文物保护单位名录（第二批）",
    "OpenStreetMap 祢衡墓（WGS-84，tourism=attraction）",
    "汉阳区公开资料"
]
p['updated_at'] = DATE

# ---------- 候选池：上庸古建筑 note ----------
for row in cand['candidates']:
    if row.get('site_id') == 'hubei-shiyan-shangyong':
        row['note'] = '2026-12-15 审查更正：2008—2009 因潘口水电站迁建复建于上庸镇，实体性质异地搬迁（原记原址真迹有误）'
        break
else:
    raise AssertionError('上庸 candidate not found')

save('data/sites.geojson', sites)
save('data/tombs.geojson', tombs)
save('data/candidates/湖北.json', cand)
print('saved')
