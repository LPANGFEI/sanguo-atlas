const fs=require('fs');
const path='data/sites.geojson';
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const updates=[
 {id:'sc-nanchong-langzhong',oldLat:31.57877,oldLng:105.96415,newLat:31.57877,newLng:105.96415,oldSrc:'维基数据（坐标，待校核）',newSrcs:['维基数据 Q21018339（阆中古城古建筑群坐标，WGS-84）','OpenStreetMap（中天楼，约 19m 内互证）']},
 {id:'sc-guangyuan-jianmenguan',oldLat:32.2242,oldLng:105.5716,newLat:32.2150337,newLng:105.563513,oldSrc:'坐标由 GCJ-02 读数换算（关楼点位待实测）',newSrcs:['OpenStreetMap（剑门关关楼坐标，WGS-84）']},
 {id:'hubei-ezhou-wuwangcheng',oldLat:30.402485,oldLng:114.895687,newLat:30.40518,newLng:114.88788,oldSrc:'Trip.com POI 坐标（坐标系未注明，待复核）',newSrcs:['维基数据 Q133306164（吴王城遗址坐标，WGS-84）']},
 {id:'hubei-xianning-chibi',oldLat:29.8848,oldLng:113.6191,newLat:29.88469,newLng:113.61911,oldSrc:'坐标由 GCJ-02 读数换算（约数，待复核）',newSrcs:['维基数据 Q133306985（赤壁摩崖石刻坐标，WGS-84）','OpenStreetMap（赤壁之战古战场，约 80m 内互证）']},
 {id:'hubei-jingzhou-guandimiao',oldLat:30.3519,oldLng:112.1921,newLat:30.3519477,newLng:112.1920695,oldSrc:'坐标由 GCJ-02 读数换算（约数，待复核）',newSrcs:['OpenStreetMap（荆州关帝庙 POI，WGS-84）']},
 {id:'cq-fengjie-baidicheng',oldLat:31.0472,oldLng:109.57,newLat:31.045639,newLng:109.568782,oldSrc:'《中国文物地图集》式条目（坐标，坐标系未注明，待复核）',newSrcs:['维基数据 Q118030970（白帝城遗址坐标，WGS-84）','OpenStreetMap（白帝城·瞿塘峡风景区，约 120m 内互证）']},
];
let changed=0;
for(const u of updates){
 const f=data.features.find(x=>x.properties.id===u.id);
 if(!f)throw new Error('missing '+u.id);
 const p=f.properties;
 if(Math.abs(p.lat-u.oldLat)>1e-6||Math.abs(p.lng-u.oldLng)>1e-6)throw new Error('coord mismatch '+u.id+' '+p.lat+','+p.lng);
 if(!Array.isArray(p.data_sources)||!p.data_sources.includes(u.oldSrc))throw new Error('source mismatch '+u.id);
 p.data_sources=p.data_sources.map(s=>s===u.oldSrc?u.newSrcs:[]).flat();
 p.lat=u.newLat;p.lng=u.newLng;
 p.review_status='已核';p.updated_at='2026-12-12';
 f.geometry.coordinates=[u.newLng,u.newLat];
 changed++;
 console.log('OK',u.id,u.oldLat+','+u.oldLng,'->',u.newLat+','+u.newLng);
}
const out=JSON.stringify(data,null,2)+'\n';
fs.writeFileSync(path,out);
const back=JSON.parse(fs.readFileSync(path,'utf8'));
for(const u of updates){const p=back.features.find(x=>x.properties.id===u.id).properties;if(p.review_status!=='已核'||Math.abs(p.lat-u.newLat)>1e-9||Math.abs(p.lng-u.newLng)>1e-9)throw new Error('readback fail '+u.id);}
console.log('done',changed,'features updated');
