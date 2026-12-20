import json

def load(p):
    with open(p, encoding='utf-8') as fh:
        return json.load(fh)

def save(p, d):
    with open(p, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')

sites = load('data/sites.geojson')
tombs = load('data/tombs.geojson')
cand = load('data/candidates/河南.json')

S = {f['properties']['id']: f['properties'] for f in sites['features']}
T = {f['properties']['id']: f['properties'] for f in tombs['features']}
DATE = '2026-12-15'

# ---------- A-1 华佗墓 ----------
p = T['hn-xuchang-huatuomu']
assert '2001 年列为第五批全国重点文物保护单位' in p['summary']
p['summary'] = p['summary'].replace('2001 年列为第五批全国重点文物保护单位', '2008 年列为第五批河南省文物保护单位')
assert p['honors'] == ['全国重点文物保护单位（第五批，2001）']
p['honors'] = ['河南省文物保护单位（第五批，2008）']
src = p['sources']
for i, s in enumerate(src):
    if s.get('text') == '国务院关于公布第五批全国重点文物保护单位的通知':
        src[i] = {
            "text": "河南省第五批省级文物保护单位名单（2008-06-16）",
            "note": "华佗墓，汉，许昌县苏桥乡石寨村（省保编号 5-273）",
            "url": "https://zh.wikipedia.org/zh-cn/%E7%AC%AC%E4%BA%94%E6%89%B9%E6%B2%B3%E5%8D%97%E7%9C%81%E6%96%87%E7%89%A9%E4%BF%9D%E6%8A%A4%E5%8D%95%E4%BD%8D"
        }
        break
else:
    raise AssertionError('华佗墓国保 source not found')
pos0 = p['disputes'][0]['positions'][0]
assert pos0['claim'] == '许昌说：许昌华佗墓，国保第五批，清乾隆碑'
pos0['claim'] = '许昌说：许昌华佗墓，省保第五批，清乾隆碑'
assert pos0['sources'] == ['国务院第五批国保通知', '许昌学院魏晋文化研究所']
pos0['sources'] = ['河南省第五批省级文物保护单位名单', '许昌学院魏晋文化研究所']
assert p['data_sources'][0] == '国务院第五批国保通知'
p['data_sources'][0] = '河南省第五批省级文物保护单位名单'
p['data_sources'].append('建安区文广旅〔2020〕56号（建安区三国文物古迹清单：省保华佗墓）')
p['updated_at'] = DATE

# ---------- A-2 伏完墓 ----------
p = T['hn-xuchang-fuwanmu']
assert '建安十九年（214）伏氏之狱后被诛' in p['summary']
p['summary'] = p['summary'].replace(
    '伏完为汉献帝伏皇后之父，建安十九年（214）伏氏之狱后被诛。',
    '伏完为汉献帝伏皇后之父，建安十四年（209）卒（《后汉书·皇后纪下》）；建安十九年（214）伏皇后被弑、宗族被诛时已先卒。'
)
assert p['year'] == ''
p['year'] = '209'
p['sources'].append({
    "text": "《后汉书·皇后纪下》",
    "note": "完……寻迁屯骑校尉。十四年卒，子典嗣。至十九年，事乃露泄……",
    "url": "https://zh.wikisource.org/wiki/%E5%BE%8C%E6%BC%A2%E6%9B%B8/%E5%8D%B710%E4%B8%8B"
})
p['updated_at'] = DATE

# ---------- A-3 许昌春秋楼 ----------
p = S['henan-xuchang-chunqiulou']
assert p['coord_status'] == '已核'
p['coord_status'] = '待复核'
ds = p['data_sources']
assert '去哪儿 POI 坐标（与照片 EXIF 交叉核对）' in ds
i = ds.index('去哪儿 POI 坐标（与照片 EXIF 交叉核对）')
ds[i] = '去哪儿 POI 坐标（与照片 EXIF 交叉核对；仅商业平台点位，不属 docs/00 §三所列 WGS-84 来源，2026-12-15 复核转待复核）'
p['updated_at'] = DATE

# ---------- A-4 射鹿台遗址 ----------
p = S['henan-xuchang-shelutai']
assert p['address'] == '陈曹乡许田村西'
p['address'] = '陈曹乡袁庄村北（古许田一带）'
assert '许田村西的射鹿台遗址' in p['summary']
p['summary'] = p['summary'].replace('许田村西的射鹿台遗址', '陈曹乡袁庄村北（古许田一带）的射鹿台遗址')
p['sources'].append({
    "text": "许昌市建安区政府《射鹿台遗址》",
    "note": "遗址位于建安区陈曹乡袁庄村北，古时许田一带林木茂密",
    "url": "https://www.jianan.gov.cn/jagk/002003/20180711/d505c3e6-b408-412f-bb66-3fb54e8acc2a.html"
})
p['data_sources'].append('许昌市建安区政府《射鹿台遗址》（2018）')
p['updated_at'] = DATE

# ---------- A-5 汉献帝禅陵 国保编号 ----------
p = T['hn-jiaozuo-chanling']
assert p['sources'][1]['note'] == '汉献帝禅陵，7-0615-2-099'
p['sources'][1]['note'] = '汉献帝禅陵，7-0614-2-098'
p['updated_at'] = DATE

# ---------- B-1 首阳陵 summary ----------
p = T['hn-luoyang-shouyangling']
assert p['summary'].endswith('坐标为首阳山一带示意点。')
p['summary'] = p['summary'].replace('坐标为首阳山一带示意点。', '坐标为维基百科邙山陵墓群子项信息框点位（文献定位）。')
p['updated_at'] = DATE

# ---------- B-2 司马故里旧址 honors ----------
p = S['henan-jiaozuo-simaguli']
assert p['honors'] == ['河南省文物保护单位（2008，批次待核）']
p['honors'] = ['河南省文物保护单位（第五批，2008）']
p['updated_at'] = DATE

# ---------- C-1 官渡 honors ----------
p = S['henan-zhengzhou-guandu']
assert p['honors'] == []
p['honors'] = ['郑州市文物保护单位（官渡汉井，第四批，2026）']
p['updated_at'] = DATE

# ---------- C-2 灞陵桥 data_sources ----------
p = S['henan-xuchang-balingqiao']
assert '坐标经维基与高德互证' in p['data_sources']
i = p['data_sources'].index('坐标经维基与高德互证')
p['data_sources'][i] = '维基百科/维基数据坐标（WGS-84）经高德 POI 交叉核对'
p['updated_at'] = DATE

# ---------- C-3 阮籍啸台 data_sources ----------
p = S['henan-kaifeng-ruanjixiaotai']
assert '维基共享资源照片坐标（WGS-84）' in p['data_sources']
i = p['data_sources'].index('维基共享资源照片坐标（WGS-84）')
p['data_sources'][i] = '维基共享资源照片坐标（阮籍啸台/阮籍墓，WGS-84，2026-12 复核）'
p['updated_at'] = DATE

# ---------- C-4 蔡邕墓 ----------
p = T['hn-kaifeng-caiyongmu']
assert p['entity_nature'] == '原址真迹'
p['entity_nature'] = '纪念性建筑'
assert p['status'] == '墓址/墓碑存疑，封土现状待核'
p['status'] = '传为蔡邕墓；墓址/墓碑存疑，封土现状待核'
p['updated_at'] = DATE

# ---------- C-5 贾诩墓 address ----------
p = T['hn-xuchang-jiaxumu']
assert p['address'] == '尚集镇岗朱社区岗王村东（新元街道）'
p['address'] = '尚集镇岗朱社区岗王村东（新元街道；官方名录一作岗朱村霍门东村）'
p['updated_at'] = DATE

# ---------- B-3 候选池 loc 回填 ----------
rows = {r['name']: r for r in cand['candidates']}
r = rows['辟雍碑']
assert r['loc'] == '洛阳市偃师区东大郊村'
r['loc'] = '洛阳市洛龙区佃庄镇东大郊村'
r = rows['射鹿台遗址']
assert r['loc'] == '许昌市建安区陈曹乡许田村'
r['loc'] = '许昌市建安区陈曹乡袁庄村北（古许田一带）'

save('data/sites.geojson', sites)
save('data/tombs.geojson', tombs)
save('data/candidates/河南.json', cand)
print('saved')
