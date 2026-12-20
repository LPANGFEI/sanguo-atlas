const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA={'User-Agent':'sanguo-atlas-coord-audit/0.1 (local research)'};
const items=[];
for(const fn of ['data/sites.geojson','data/tombs.geojson']){
 const d=JSON.parse(fs.readFileSync(fn,'utf8'));
 for(const f of d.features){const p=f.properties;if(p.review_status==='待复核')items.push({fn,id:p.id,name:p.name,lat:p.lat,lng:p.lng});}
}
async function gs(lat,lng,radius,ns){
  const u=`https://commons.wikimedia.org/w/api.php?action=query&format=json&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=${radius}&gslimit=20&gsnamespace=${ns}&origin=*`;
  for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();return j.query?.geosearch||[]}catch(e){if(i===2){console.error('ERR',lat,lng,ns,e.message);return[]}await sleep(3000)}}
}
(async()=>{
 const out=[];
 for(const it of items){
   const cats=await gs(it.lat,it.lng,4000,14); await sleep(250);
   const files=await gs(it.lat,it.lng,2000,6); await sleep(250);
   out.push({...it,cats,files});
   const c=cats.map(x=>x.title.replace('Category:','')).filter(t=>/三國|三国|曹|刘|孙|诸葛|关|张|赵|马|姜|邓|周|鲁|吕|甘|谯|夏|伏|贾|毛|徐|郄|蔡|禅|愍|陵|墓|城|台|关|庙|祠|遗址|战场|坡|桥|馆/.test(t)).slice(0,6);
   console.error(it.id, 'cats:',cats.length,'hits:',c.join(' / '));
 }
 fs.writeFileSync('.cache/commons_results.json',JSON.stringify(out,null,1));
 console.log('done',out.length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
