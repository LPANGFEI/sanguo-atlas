const fs=require('fs');
const path='data/sites.geojson';
const data=JSON.parse(fs.readFileSync(path,'utf8'));
const updates=[
 {id:'js-xuzhou-xiapi',oldLat:34.117614,oldLng:117.877226,newLat:34.13368,newLng:117.8727,oldSrc:'OpenStreetMap（古邳镇区节点，示意坐标，待复核）',newSrcs:['维基数据 Q133309287（下邳故城遗址坐标，WGS-84）']},
 {id:'js-zhenjiang-tiewengcheng',oldLat:32.21497,oldLng:119.4545,newLat:32.2157,newLng:119.45391,oldSrc:'OpenStreetMap（区位点，待实测）',newSrcs:['维基数据 Q133305737（铁瓮城遗址坐标，WGS-84）']},
 {id:'gs-tianshui-jieting',oldLat:34.9962,oldLng:105.9836,newLat:34.9961747,newLng:105.9836054,oldSrc:'OpenStreetMap（纪念广场坐标）',newSrcs:['OpenStreetMap（街亭古战场遗址纪念广场，WGS-84）']},
 {id:'hn-nanyang-wolonggang',oldLat:32.981343,oldLng:112.501284,newLat:32.98019167,newLng:112.50157778,oldSrc:'坐标由 GCJ-02 读数换算（约数，待复核）',newSrcs:['维基数据 Q11123828（南阳武侯祠坐标，WGS-84）','OpenStreetMap（关张殿等祠内 POI，约 50m 内互证）']},
 {id:'ah-bozhou-yunbingdao',oldLat:33.87314,oldLng:115.77114,newLat:33.873138,newLng:115.771145,oldSrc:'高德地图 POI（GCJ-02 换算为 WGS-84，待复核）',newSrcs:['维基数据 Q142271240（曹操运兵道坐标，WGS-84）','维基数据 Q10883407（亳州古地道，约 50m 内互证）']},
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
