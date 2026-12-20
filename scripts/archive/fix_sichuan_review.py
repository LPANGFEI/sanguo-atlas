import json

def load(p):
    with open(p, encoding='utf-8') as fh:
        return json.load(fh)

def save(p, d):
    with open(p, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')

sites = load('data/sites.geojson')
tombs = load('data/tombs.geojson')
cand = load('data/candidates/四川.json')

S = {f['properties']['id']: f['properties'] for f in sites['features']}
T = {f['properties']['id']: f['properties'] for f in tombs['features']}
DATE = '2026-12-15'

# ---------- B-1 费祎墓 ----------
p = T['sc-guangyuan-feiyimu']
assert p['evidence_level'] == 'B正史明确'
p['evidence_level'] = 'C方志'
assert '葬于汉寿城西' in p['summary']
p['summary'] = ('蜀汉大将军费祎于延熙十六年（253）正月岁首大会在汉寿（今昭化）遇刺身亡、谥敬侯；'
                '旧志与祠墓沿革称葬于汉寿城西，今昭化古城西门外存墓祠合一的敬侯祠与费祎墓，'
                '2007 年列为四川省第七批文物保护单位。')
p['sources'].append({
    "text": "敬侯祠费祎墓明清墓碑与祠庙沿革",
    "note": "墓在汉寿城西（今昭化古城西门外）；墓碑两块（清乾隆/光绪两说）"
})
p['updated_at'] = DATE

# ---------- B-2 惠陵 ----------
p = T['sc-chengdu-huiling']
assert len(p['disputes'][0]['positions']) == 2
p['disputes'][0]['positions'].extend([
    {
        "claim": "彭山莲花坝说",
        "evidence": "地方传说，无考古实证",
        "sources": ["凤凰网（2010-02-07）"]
    },
    {
        "claim": "衣冠冢（弓剑）说",
        "evidence": "南宋绍兴年间维修刘备陵庙时已见“弓剑”之说",
        "sources": ["中新网（2010-01-30）"]
    }
])
p['updated_at'] = DATE

# ---------- B-3 八阵图遗址 ----------
p = S['sc-qingbaijiang-bazhentu']
assert p['disputes'] == []
p['disputes'] = [{
    "topic": "八阵图地点",
    "positions": [
        {
            "claim": "成都青白江弥牟镇（旱八阵，本条）",
            "evidence": "《明一统志》载在四川新都县北三十里牟弥阵（转引）；今遗址存土垒数座，1981 年列成都市文物保护单位",
            "sources": ["《明一统志》（转引）", "成都市文物保护单位名录（1981）"]
        },
        {
            "claim": "重庆奉节鱼复浦（水八阵）",
            "evidence": "《太平寰宇记》所记奉节八阵图说流传最广（转引）；三峡蓄水后原址已无地面实体（docs/07 §十三）",
            "sources": ["《太平寰宇记》（转引）", "docs/07-一级点位候选清单.md §十三"]
        },
        {
            "claim": "陕西勉县（沔县）说",
            "evidence": "《水经注》等载八阵图在沔县（今勉县）诸葛亮墓东（转引）",
            "sources": ["《水经注》（转引）", "中文维基百科·八阵图"]
        }
    ],
    "mainstream": None
}]
p['updated_at'] = DATE

# ---------- C-1 雒城 ----------
p = S['sc-guanghan-luocheng']
assert '东汉末刘璋所置雒城' in p['summary']
p['summary'] = p['summary'].replace('东汉末刘璋所置雒城', '东汉末刘璋据守的雒城（汉雒县，广汉郡治）')
p['updated_at'] = DATE

# ---------- C-2 昭化古城 ----------
p = S['sc-guangyuan-zhaohua']
pos = p['disputes'][0]['positions']
assert len(pos) == 3 and '本条不单列' in pos[2]['evidence']
del pos[2]
p['updated_at'] = DATE

# ---------- C-3 朝天峡 ----------
p = S['sc-guangyuan-chaotianxia']
assert p['evidence_level'] == 'B正史明确'
p['evidence_level'] = 'C方志'
assert '编号 6-181' in p['summary']
p['summary'] = p['summary'].replace('编号 6-181', '编号 Ⅰ-181')
assert p['sources'][0]['note'].startswith('6-181')
p['sources'][0]['note'] = p['sources'][0]['note'].replace('6-181', 'Ⅰ-181', 1)
p['updated_at'] = DATE

# ---------- C-4 剑门蜀道遗址 ----------
p = S['sc-guangyuan-jianmenshudao']
p['data_sources'].append("坐标取剑门关口（线性遗址代表点，与剑门关条约 220 米）")
p['updated_at'] = DATE

# ---------- C-6 蒋琬墓 ----------
p = T['sc-mianyang-jiangwanmu']
assert '中国遗产地图（STELE）蒋琬墓条目' in p['data_sources']
p['data_sources'].remove('中国遗产地图（STELE）蒋琬墓条目')
p['updated_at'] = DATE

# ---------- C-8 姜维墓（剑阁）status 统一 ----------
p = T['sc-guangyuan-jiangweimu']
assert '2009 年原址重建平襄侯祠' in p['status']
p['status'] = p['status'].replace('2009 年原址重建平襄侯祠', '2009 年重建平襄侯祠、2010 年墓再迁建')
p['updated_at'] = DATE

# ---------- B-4 候选池 note 回填 5 条 ----------
rows = {r['name']: r for r in cand['candidates']}
r = rows['鲍三娘墓']
assert r['note'] == '第三梯队，建议三级，未入库'
r['note'] = '第三梯队，已入库三级（2026-12-15 首批）'
r = rows['马超墓（新都）']
assert r['note'] == '与勉县马超墓两地并存，分条与否待定'
r['note'] = '与勉县马超墓两地并存，已分条入库（2026-12-15 第二批）'
r = rows['朝天峡古栈道遗址（明月峡）']
assert r['note'] == '嘉陵云栈遗存，含筹笔驿遗迹；国保/省保说法不一，批次待核'
r['note'] = '嘉陵云栈遗存，含筹笔驿遗迹；国保第六批（剑门蜀道遗址子项，Ⅰ-181）+ 省保第三批（1991）已核'
r = rows['火井遗址（临邛火井）']
assert r['note'] == '汉代天然气火井煮盐（《华阳国志》）；诸葛亮视察火井系后世传说；文保级别待核'
r['note'] = '汉代天然气火井煮盐（《华阳国志》）；诸葛亮视察火井系后世传说；国保第七批「茶马古道·邛崃段」子项（油榨古火（盐）井遗址）已核'
r = rows['阴平古道（摩天岭段）']
assert r['note'] == '邓艾偷渡阴平灭蜀路线；2020 四川蜀道考古调查确认走向；文保级别待核'
r['note'] = '邓艾偷渡阴平灭蜀路线；2020 四川蜀道考古调查确认走向；青川县保（阴平道遗址，2022）已核'

save('data/sites.geojson', sites)
save('data/tombs.geojson', tombs)
save('data/candidates/四川.json', cand)
print('saved')
