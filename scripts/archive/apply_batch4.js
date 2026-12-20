const fs=require('fs');
const path='data/sites.geojson';
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const updates=[
 {id:'henan-luoyang-hanweimuseum',oldLat:34.721076,oldLng:112.608275,newLat:34.723882,newLng:112.608812,oldSrc:'高德公交站坐标（GCJ-02 换算，约数，待复核）',newSrcs:['维基数据 Q136759077（博物馆坐标，WGS-84）','OpenStreetMap（博物馆 POI，约 0m 互证）']},
 {id:'henan-luoyang-piyongbei',oldLat:34.7028,oldLng:112.64,newLat:34.68719,newLng:112.6343,oldSrc:'示意坐标（东大郊村，待复核）',newSrcs:['维基数据 Q133276428（辟雍碑坐标，WGS-84）','OpenStreetMap（东大郊村，约 0.25km 内互证）']},
 {id:'henan-jiaozuo-shanyang',oldLat:35.243606,oldLng:113.271125,newLat:35.24389,newLng:113.27125,oldSrc:'百度百科坐标（坐标系未注明，待复核）',newSrcs:['维基数据 Q133276073（山阳故城坐标，WGS-84）']},
 {id:'henan-hebi-liyang',oldLat:35.67,oldLng:114.564,newLat:35.66811,newLng:114.56426,oldSrc:'河道村 POI 坐标（约数，待复核）',newSrcs:['维基数据 Q133309318（黎阳故城遗址坐标，WGS-84）']},
];
let changed=0;
for(const u of updates){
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
 changed++;
 console.log('OK',u.id,u.oldLat+','+u.oldLng,'->',u.newLat+','+u.newLng,'sources='+p.data_sources.length);
}
fs.writeFileSync(path,JSON.stringify(data,null,2)+'\n');
const back=JSON.parse(fs.readFileSync(path,'utf8'));
for(const u of updates){const p=back.features.find(x=>x.properties.id===u.id).properties;if(p.review_status!=='已核'||Math.abs(p.lat-u.newLat)>1e-9||Math.abs(p.lng-u.newLng)>1e-9)throw new Error('readback fail '+u.id);}
console.log('done',changed,'features updated');
