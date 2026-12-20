const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const items=[];
for(const fn of ['data/sites.geojson','data/tombs.geojson']){
 const d=JSON.parse(fs.readFileSync(fn,'utf8'));
 for(const f of d.features){const p=f.properties;if(p.review_status==='待复核')items.push({fn,id:p.id,name:p.name,aliases:p.aliases||[],lat:p.lat,lng:p.lng});}
}
const skip=/^(官渡|赤壁|长坂坡|街亭|卧龙岗|白帝城|剑门关|亳州市博物馆|汉魏洛阳故城遗址博物馆|山阳故城|黎阳故城遗址|虎牢关|汉献帝禅陵|周瑜墓|阆中古城)$/;
(async()=>{
 const out=[];
 for(const it of items){
   if(skip.test(it.name))continue;
   const qs=[...new Set([it.name.replace(/（.*?）/g,''),...it.aliases])].slice(0,4);
   const all=[];
   for(const q of qs){
     const u=`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10`;
     let feats=[];
     for(let i=0;i<2;i++){try{const r=await fetch(u,{headers:{'User-Agent':'sanguo-atlas-coord-audit/0.1'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();feats=j.features||[];break}catch(e){await sleep(3000)}}
     for(const f of feats){const c={q,name:f.properties.name,osm_key:f.properties.osm_key,osm_value:f.properties.osm_value,city:f.properties.city,county:f.properties.county,lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]};const dLat=c.lat-it.lat,dLng=(c.lng-it.lng)*Math.cos(it.lat*Math.PI/180);c.km=Math.round(Math.sqrt(dLat*dLat+dLng*dLng)*111);all.push(c)}
     await sleep(1500);
   }
   const uniq=[];const seen=new Set();
   for(const c of all){const k=`${c.name}|${c.lat.toFixed(4)}|${c.lng.toFixed(4)}`;if(!seen.has(k)){seen.add(k);uniq.push(c)}}
   const near=uniq.filter(c=>c.km<=20).sort((a,b)=>a.km-b.km);
   out.push({...it,cands:near});
   console.error(it.id,'q:',qs.join('/'),'->',near.slice(0,4).map(c=>`${c.name}(${c.osm_value},${c.km}km)`).join(' / ')||'-');
 }
 fs.writeFileSync('.cache/photon_alias_results.json',JSON.stringify(out,null,1));
 console.log('done',out.length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
