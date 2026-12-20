import json

def load(p):
    with open(p, encoding='utf-8') as fh:
        return json.load(fh)

def save(p, d):
    with open(p, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')

tombs = load('data/tombs.geojson')
cand = load('data/candidates/河南.json')

# 防重复
assert all(f['properties']['id'] != 'hn-jiaozuo-lvbuzhong' for f in tombs['features'])

props = {
    "id": "hn-jiaozuo-lvbuzhong",
    "name": "吕布冢",
    "aliases": ["吕布墓", "修武吕布冢"],
    "category": "陵墓",
    "tier": 3,
    "province": "河南省",
    "city": "焦作市",
    "county": "修武县",
    "address": "郇封镇兰封村（小兰封村）西北角田野",
    "lat": 35.1446346,
    "lng": 113.4329796,
    "related_people": ["吕布"],
    "related_events": ["吕布败亡"],
    "year": "198",
    "summary": ("传为东汉末吕布之冢，位于修武县郇封镇兰封村西北田野，现存荒冢长约 15 米、宽约 8 米、高约 4 米；"
                "修武县文物局 2014 年称「吕布冢」已列为县级文物保护单位。吕布建安三年（198）于下邳兵败被缢杀，"
                "正史仅载「枭首送许，然后葬之」，未载葬地；修武说以吕布封温侯、食邑含温县与修武一带为据，"
                "属传说性纪念冢，无考古发掘报告。"),
    "sources": [
        {
            "text": "《三国志·魏书·吕布传》",
            "note": "于是缢杀布。布与宫、顺等皆枭首送许，然后葬之（不载葬地）",
            "url": "https://zh.wikisource.org/wiki/三國志/卷07"
        },
        {
            "text": "中国新闻网转河南商报《“三国第一猛将”吕布因出身受诟病 被群雄合力缢死》（2014-07-02）",
            "note": "修武县文物局工作人员：墓冢在郇封镇兰封村附近，“吕布冢”已列为县级文物保护单位；兰封村西北荒冢长约 15 米、宽约 8 米、高约 4 米；村民称多次被盗挖，墓门曾裸露后回填",
            "url": "https://www.chinanews.com.cn/cul/2014/07-02/6342992.shtml"
        },
        {
            "text": "百度百科·吕布墓",
            "note": "墓在修武县郇封镇小兰封村西北角田野，为修武县重点文物保护单位",
            "url": "https://baike.baidu.com/item/吕布墓/7482385"
        },
        {
            "text": "搜狐《河南修武三国时期第一猛将“三姓家奴”吕布墓》（2018-09-24）",
            "note": "墓在郇封乡兰封村西北角田野",
            "url": "https://www.sohu.com/a/255818823_100084052"
        }
    ],
    "entity_nature": "纪念性建筑",
    "evidence_level": "D地方传说",
    "disputes": [
        {
            "topic": "墓主与葬地",
            "positions": [
                {
                    "claim": "修武县郇封镇兰封村说（传统定点）",
                    "evidence": "兰封村西北田野存荒冢（长约 15 米、宽约 8 米、高约 4 米，多次被盗挖）；修武县文物局 2014 年称「吕布冢」已列为县级文物保护单位；当地以吕布封温侯、食邑含温县与修武一带为说",
                    "sources": ["中国新闻网（2014-07-02）", "百度百科·吕布墓"]
                },
                {
                    "claim": "正史不载葬地，修武冢属传说/纪念冢",
                    "evidence": "《三国志·吕布传》仅记缢杀吕布、「枭首送许，然后葬之」，未载葬地（下邳白门楼在今江苏睢宁一带）；修武冢未经科学考古发掘，网传「2007 年发掘出土长矛/墓志」仅见自媒体，无考古报告或文物部门通报",
                    "sources": ["《三国志·魏书·吕布传》", "百度百科·吕布"]
                }
            ],
            "mainstream": None
        }
    ],
    "status": "兰封村西北田野荒冢，长约 15 米、宽约 8 米、高约 4 米，顶上杂草树木；多次被盗挖，墓门曾裸露后回填；无考古发掘报告",
    "opening_hours": "",
    "ticket": "",
    "visitable": True,
    "nearby": ["hn-jiaozuo-chanling"],
    "media": [],
    "honors": ["修武县文物保护单位（批次待核）"],
    "data_sources": [
        "《三国志》原文（维基文库）",
        "中国新闻网（2014-07-02）",
        "百度百科·吕布墓；搜狐（2018）",
        "维基百科·吕布条目（墓葬节：修武县郇封镇小兰封村）",
        "示意点：OpenStreetMap 兰封村节点（node 7130492332，WGS-84，村级示意点，非冢体点位；Photon 检索）",
        "2026-12-15 桌面复核：Wikidata/维基百科/共享资源/OSM-Photon 穷尽，无冢体 WGS-84 点位，转无法核实"
    ],
    "updated_at": "2026-12-15",
    "review_status": "已核",
    "coord_status": "无法核实",
    "contributors": []
}

feature = {
    "type": "Feature",
    "geometry": {"type": "Point", "coordinates": [113.4329796, 35.1446346]},
    "properties": props
}
tombs['features'].append(feature)

old_note = tombs['note']
assert old_note.startswith('三国名人墓 v0.2（49 条：一级 18、二级 15、三级 16；')
tombs['note'] = old_note.replace(
    '三国名人墓 v0.2（49 条：一级 18、二级 15、三级 16；含分条 2、费祎墓 1、一级补缺 2、禅陵 1、河南第二批 10、湖北首批 1、湖北第二批 2、四川首批 2、四川第二批 3）',
    '三国名人墓 v0.2（50 条：一级 18、二级 15、三级 17；含分条 2、费祎墓 1、一级补缺 2、禅陵 1、河南第二批 10、湖北首批 1、湖北第二批 2、四川首批 2、四川第二批 3、吕布冢 1）'
)
assert '50 条' in tombs['note']

# 候选池：待核实 -> 已入库
for row in cand['candidates']:
    if row['name'] == '吕布冢':
        assert row['status'] == '待核实'
        row['status'] = '已入库'
        row['site_id'] = 'hn-jiaozuo-lvbuzhong'
        row['note'] = '第三梯队，传说性冢墓；2026-12-15 核实入库三级（修武县保，coord_status=无法核实）'
        break
else:
    raise AssertionError('吕布冢 candidate not found')

save('data/tombs.geojson', tombs)
save('data/candidates/河南.json', cand)
print('saved')
