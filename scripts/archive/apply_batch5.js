const fs=require('fs');
const updates=[
 {file:'data/sites.geojson',id:'henan-zhengzhou-hulaoguan',oldLat:34.852,oldLng:113.205,newLat:34.847153,newLng:113.198972,oldSrc:'示意坐标（汜水镇虎牢关村，待复核）',newSrcs:['维基数据 Q841965（虎牢关坐标，WGS-84）','维基共享资源照片坐标（虎牢关三义庙，约 0m 互证）']},
 {file:'data/sites.geojson',id:'henan-xuchang-yuxiutai',oldLat:33.987,oldLng:114.0165,newLat:33.989089,newLng:114.019394,oldSrc:'示意坐标（许都故城内，待复核）',newSrcs:['维基共享资源照片坐标（Yuxiu Platform，WGS-84）','OpenStreetMap（汉魏许都故城，约 0.37km 内互证）']},
 {file:'data/tombs.geojson',id:'hn-jiaozuo-chanling',oldLat:35.36315,oldLng:113.43582,newLat:35.36315,newLng:113.43582,oldSrc:'维基百科·汉禅陵（WGS-84；高德读数偏东约 600 米）',newSrcs:['维基数据 Q15902145（汉禅陵坐标，WGS-84）','OpenStreetMap（汉献帝禅陵公园，约 15m 内互证）']},
];
const byFile={};
for(const u of updates){(byFile[u.file]??=[]).push(u)}
let total=0;
for(const [file,ups] of Object.entries(byFile)){
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 for(const u of ups){
  const f=data.features.find(x=>x.properties.id===u.id);
  if(!f)throw new Error('missing '+u.id);
  const p=f.properties;
  if(Math.abs(p.lat-u.oldLat)>1e-6||Math.abs(p.lng-u.oldLng)>1e-6)throw new Error('coord mismatch '+u.id+' '+p.lat+','+p.lng);
  if(!Array.isArray(p.data_sources))throw new Error('no sources '+u.id);
  const idx=p.data_sources.indexOf(u.oldSrc);
  if(idx<0)throw new Error('source mismatch '+u.id+' '+JSON.stringify(p.data_sources));
  p.data_sources.splice(idx,1,...u.newSrcs);
  p.lat=u.newLat;p.lng=u.newLng;
  p.review_status='已核';p.updated_at='2026-12-12';
  f.geometry.coordinates=[u.newLng,u.newLat];
  total++;
  console.log('OK',u.id,u.oldLat+','+u.oldLng,'->',u.newLat+','+u.newLng,'sources='+p.data_sources.length);
 }
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
 const back=JSON.parse(fs.readFileSync(file,'utf8'));
 for(const u of ups){const p=back.features.find(x=>x.properties.id===u.id).properties;if(p.review_status!=='已核'||Math.abs(p.lat-u.newLat)>1e-9||Math.abs(p.lng-u.newLng)>1e-9)throw new Error('readback fail '+u.id);}
}
console.log('done',total,'features updated');
