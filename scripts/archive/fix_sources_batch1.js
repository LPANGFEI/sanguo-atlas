const fs=require('fs');
const path='data/sites.geojson';
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const fixes=[
 {id:'sc-nanchong-langzhong',expect:['维基数据 Q21018339（阆中古城古建筑群坐标，WGS-84）','OpenStreetMap（中天楼，约 19m 内互证）'],fixed:['国家历史文化名城名录（第二批）','维基数据 Q21018339（阆中古城古建筑群坐标，WGS-84）','OpenStreetMap（中天楼，约 19m 内互证）','阆中市政府保护名录']},
 {id:'sc-guangyuan-jianmenguan',expect:['OpenStreetMap（剑门关关楼坐标，WGS-84）'],fixed:['全国重点文物保护单位名录（第六批）','剑门关景区官网','OpenStreetMap（剑门关关楼坐标，WGS-84）']},
 {id:'hubei-ezhou-wuwangcheng',expect:['维基数据 Q133306164（吴王城遗址坐标，WGS-84）'],fixed:['全国重点文物保护单位名录（第七批）','维基数据 Q133306164（吴王城遗址坐标，WGS-84）','鄂州市博物馆']},
 {id:'hubei-xianning-chibi',expect:['维基数据 Q133306985（赤壁摩崖石刻坐标，WGS-84）','OpenStreetMap（赤壁之战古战场，约 80m 内互证）'],fixed:['全国重点文物保护单位名录（第七批）','湖北省文旅厅省保名录','维基数据 Q133306985（赤壁摩崖石刻坐标，WGS-84）','OpenStreetMap（赤壁之战古战场，约 80m 内互证）']},
 {id:'hubei-jingzhou-guandimiao',expect:['OpenStreetMap（荆州关帝庙 POI，WGS-84）'],fixed:['万历《荆州志》考述','湖北省文旅厅（2022）','OpenStreetMap（荆州关帝庙 POI，WGS-84）','保护级别经查省保名录无此条，市区级名录待核']},
 {id:'cq-fengjie-baidicheng',expect:['维基数据 Q118030970（白帝城遗址坐标，WGS-84）','OpenStreetMap（白帝城·瞿塘峡风景区，约 120m 内互证）'],fixed:['全国重点文物保护单位名录（第六批）','维基数据 Q118030970（白帝城遗址坐标，WGS-84）','OpenStreetMap（白帝城·瞿塘峡风景区，约 120m 内互证）','奉节县文旅委']},
];
for(const f of fixes){
 const p=data.features.find(x=>x.properties.id===f.id).properties;
 if(JSON.stringify(p.data_sources)!==JSON.stringify(f.expect))throw new Error('unexpected current sources '+f.id+' '+JSON.stringify(p.data_sources));
 p.data_sources=f.fixed;
 p.updated_at='2026-12-12';
 console.log('fixed',f.id,p.data_sources.length,'sources');
}
fs.writeFileSync(path,JSON.stringify(data,null,2)+'\n');
const back=JSON.parse(fs.readFileSync(path,'utf8'));
for(const f of fixes){const p=back.features.find(x=>x.properties.id===f.id).properties;if(JSON.stringify(p.data_sources)!==JSON.stringify(f.fixed))throw new Error('readback fail '+f.id);}
console.log('readback ok');
