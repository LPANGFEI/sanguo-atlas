const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const titles=['鲁肃墓 (岳阳市)','鲁肃墓 (镇江市)','周瑜墓 (庐江县)','周瑜墓 (庐江)','马超墓 (勉县)','马超墓祠','姜维墓 (甘谷县)','姜维墓 (剑阁县)','邓艾墓 (剑阁县)','邓艾墓 (蒲城县)','丁奉家族墓地','丁奉墓','张昭家族墓地','张昭墓','谯周墓','甘宁墓','吕蒙墓','首阳陵','高原陵','曹操宗族墓群','曹氏家族墓群','汉献帝禅陵','漢禪陵','愍帝陵'];
(async()=>{
 const out=[];
 for(const t of titles){
   const u=`https://api.wikimedia.org/core/v1/wikipedia/zh/page/${encodeURIComponent(t)}`;
   let rec={title:t,exists:false,status:null,source:''};
   for(let attempt=0;attempt<3;attempt++){
     try{const r=await fetch(u,{headers:{'User-Agent':'sanguo-atlas-coord-audit/0.1 (research)'},signal:AbortSignal.timeout(25000)});rec.status=r.status;
       if(r.ok){const j=await r.json();rec.exists=true;rec.source=j.source||'';rec.key=j.key;rec.id=j.id;break}
       if(r.status===429){await sleep(30000);continue}
       break;
     }catch(e){rec.error=e.message;await sleep(8000)}
   }
   out.push(rec);
   console.error(t,rec.exists?'OK':('MISS '+(rec.status||rec.error||'')),rec.source?rec.source.length+'b':'');
   await sleep(2500);
 }
 fs.writeFileSync('.cache/zhwiki_tombs.json',JSON.stringify(out,null,1));
 console.log('done',out.length,'exists',out.filter(x=>x.exists).length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
