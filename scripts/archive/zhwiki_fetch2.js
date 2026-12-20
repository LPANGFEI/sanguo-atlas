const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const titles=['五丈原','长坂坡','长坂坡之战','麦城','猇亭之战','夷陵之战','落凤坡','鲁肃墓','马超墓','谯周墓','丁奉','张昭','吕蒙','甘宁','邓艾','姜维墓','周瑜墓','曹氏家族墓群','曹腾墓','汉献帝禅陵','街亭','街亭之战','木门道','下邳故城','铁瓮城','南阳武侯祠','曹操运兵道','灵台遗址','太学遗址','毓秀台','魏文帝庙','射鹿台','司马氏祖茔','司马故里','汉桑城','蔡邕墓','徐晃','毛玠','贾诩','夏侯渊','郄虑','马腾','伏完'];
(async()=>{
 const out=[];
 for(const t of titles){
   const u=`https://api.wikimedia.org/core/v1/wikipedia/zh/page/${encodeURIComponent(t)}`;
   let rec={title:t,exists:false,status:null,source:''};
   for(let attempt=0;attempt<3;attempt++){
     try{
       const r=await fetch(u,{headers:{'User-Agent':'sanguo-atlas-coord-audit/0.1 (research)'},signal:AbortSignal.timeout(25000)});
       rec.status=r.status;
       if(r.ok){const j=await r.json();rec.exists=true;rec.source=j.source||'';rec.key=j.key;rec.id=j.id;break}
       if(r.status===429){await sleep(45000);continue}
       break;
     }catch(e){rec.error=e.message;await sleep(10000)}
   }
   out.push(rec);
   console.error(t,rec.exists?'OK':('MISS '+(rec.status||rec.error||'')),rec.source?rec.source.length+'b':'');
   await sleep(3000);
 }
 fs.writeFileSync('.cache/zhwiki_pages2.json',JSON.stringify(out,null,1));
 console.log('done',out.length,'exists',out.filter(x=>x.exists).length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
