const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA={'User-Agent':'sanguo-atlas-coord-audit/0.1 (local research)'};
async function j(u){for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(25000)});if(r.status===429){await sleep(20000);continue}if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}catch(e){if(i===2)throw e;await sleep(15000)}}}
const items=[];
for(const fn of ['data/sites.geojson','data/tombs.geojson']){
  const d=JSON.parse(fs.readFileSync(fn,'utf8'));
  for(const f of d.features){const p=f.properties;if(p.review_status==='待复核')items.push({fn,id:p.id,name:p.name,city:p.city,county:p.county||'',lat:p.lat,lng:p.lng});}
}
(async()=>{
  const out=[];
  for(const it of items){
    const q=encodeURIComponent(it.name);
    let res;
    try{res=await j(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=zh&uselang=zh&type=item&limit=8&origin=*&search=${q}`)}catch(e){out.push({...it,error:String(e),cands:[]});await sleep(2000);continue}
    const cands=(res.search||[]).map(s=>({qid:s.id,label:s.label,desc:s.description||''}));
    out.push({...it,cands});
    console.error(`${it.id} -> ${cands.map(c=>c.qid).join(',')}`);
    await sleep(2000);
  }
  const qids=[...new Set(out.flatMap(o=>o.cands.map(c=>c.qid)))];
  const ent={};
  for(let i=0;i<qids.length;i+=45){
    const batch=qids.slice(i,i+45).join('|');
    const r=await j(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims%7Clabels%7Csitelinks&languages=zh&sitefilter=zhwiki&ids=${batch}&origin=*`);
    Object.assign(ent,r.entities||{});
    await sleep(1500);
  }
  for(const o of out){
    for(const c of o.cands){
      const e=ent[c.qid]||{};
      const cl=(e.claims||{}).P625;
      if(cl&&cl[0]&&cl[0].mainsnak&&cl[0].mainsnak.datavalue){
        const v=cl[0].mainsnak.datavalue.value;
        c.lat=v.latitude;c.lng=v.longitude;c.precision=v.precision;
        const dLat=c.lat-o.lat,dLng=(c.lng-o.lng)*Math.cos(o.lat*Math.PI/180);
        c.km=Math.round(Math.sqrt(dLat*dLat+dLng*dLng)*111);
      }
      const sl=(e.sitelinks||{}).zhwiki; if(sl)c.zhwiki=sl.title;
    }
    o.cands=o.cands.filter(c=>c.km!==undefined&&c.km<=80);
  }
  fs.writeFileSync('.cache/wd_candidates.json',JSON.stringify(out,null,1));
  console.log('done',out.length,'items; with <=80km coord:',out.filter(o=>o.cands.length).length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
