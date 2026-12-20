const fs=require('fs');
const path='data/tombs.geojson';
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const updates=[
 {id:'ah-hefei-zhouyumu',oldLat:31.249026,oldLng:117.294011,newLat:31.2493433,newLng:117.2941062,oldSrc:'高德 POI GCJ-02 坐标经换算（约数，待复核）',newSrcs:['OpenStreetMap（周瑜墓点位，WGS-84）','OpenStreetMap（周瑜文化园，约 9m 内互证）']},
 {id:'gs-tianshui-jiangweimu',oldLat:34.730024,oldLng:105.374929,newLat:34.730024,newLng:105.374929,oldSrc:'携程 POI GCJ-02 坐标经换算（约数，待复核）',newSrcs:['维基共享资源照片坐标（天水市甘谷县姜维墓，WGS-84）']},
 {id:'sc-guangyuan-jiangweimu',oldLat:32.20662,oldLng:105.568745,newLat:32.20884,newLng:105.56572,oldSrc:'携程 POI 坐标（坐标系未注明，待复核）',newSrcs:['维基数据 Q21017465（姜维墓坐标，WGS-84）','OpenStreetMap（平襄侯祠，约 60m 内互证）']},
 {id:'ah-bozhou-caoshijiazumu',oldLat:33.8647,oldLng:115.78109,newLat:33.8647,newLng:115.78106,oldSrc:'高德地图 POI（曹腾墓，GCJ-02 换算为 WGS-84，待复核）',newSrcs:['维基数据 Q133232717（曹氏家族墓群坐标，WGS-84）']},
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
