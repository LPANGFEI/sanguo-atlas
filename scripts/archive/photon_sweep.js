const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const items=[];
for(const fn of ['data/sites.geojson','data/tombs.geojson']){
 const d=JSON.parse(fs.readFileSync(fn,'utf8'));
 for(const f of d.features){const p=f.properties;if(p.review_status==='待复核')items.push({fn,id:p.id,name:p.name,clean:p.name.replace(/（.*?）/g,''),lat:p.lat,lng:p.lng});}
}
(async()=>{
 const out=[];
 for(const it of items){
   const u=`https://photon.komoot.io/api/?q=${encodeURIComponent(it.clean)}&limit=15`;
   let feats=[];
   for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:{'User-Agent':'sanguo-atlas-coord-audit/0.1'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();feats=j.features||[];break}catch(e){if(i===2)console.error('ERR',it.id,e.message);await sleep(4000)}}
   const cands=feats.map(f=>({name:f.properties.name,osm_key:f.properties.osm_key,osm_value:f.properties.osm_value,city:f.properties.city,county:f.properties.county,lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]}));
   for(const c of cands){const dLat=c.lat-it.lat,dLng=(c.lng-it.lng)*Math.cos(it.lat*Math.PI/180);c.km=Math.round(Math.sqrt(dLat*dLat+dLng*dLng)*111);}
   out.push({...it,cands});
   const near=cands.filter(c=>c.km<=30).sort((a,b)=>a.km-b.km);
   console.error(it.id,'hits:',near.slice(0,3).map(c=>`${c.name}(${c.osm_value},${c.km}km)`).join(' / ')||'-');
   await sleep(1500);
 }
 fs.writeFileSync('.cache/photon_results.json',JSON.stringify(out,null,1));
 console.log('done',out.length,'with<=30km:',out.filter(o=>o.cands.some(c=>c.km<=30)).length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
