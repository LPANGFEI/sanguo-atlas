const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const titles=['五丈原','五丈原诸葛亮庙','阳都故城','亳州市博物馆','官渡之战','官渡古战场','博望坡','博望坡之战','博望故城','阳平关','古阳平关','木门道','街亭','街亭之战','下邳故城','下邳','铁瓮城','南阳武侯祠','曹操运兵道','亳州古地道','长坂坡','长坂坡之战','麦城','猇亭','猇亭之战','夷陵之战','落凤坡','庞统祠墓','庞统','鲁肃墓','马超墓','谯周墓','丁奉','张昭','吕蒙','甘宁','邓艾','姜维墓','周瑜墓','曹氏家族墓群','曹腾墓','汉献帝禅陵','愍帝陵','灵台遗址','明堂','太学遗址','辟雍碑','毓秀台','魏文帝庙','张公祠','射鹿台','司马氏祖茔','司马故里','山阳故城','黎阳故城','虎牢关','汉桑城','议事台','蔡邕墓','徐晃','毛玠','贾诩','夏侯渊','郄虑','马腾','伏完','伏寿','许昌','汉魏洛阳故城','汉魏许都故城','南阳卧龙岗','博望镇','麦城遗址','猇亭古战场','阳平关遗址','街亭遗址','木门道遗址'];
(async()=>{
 const out=[];
 for(const t of titles){
   const u=`https://api.wikimedia.org/core/v1/wikipedia/zh/page/${encodeURIComponent(t)}`;
   let rec={title:t,exists:false,source:''};
   try{
     const r=await fetch(u,{headers:{'User-Agent':'sanguo-atlas-coord-audit/0.1 (research)'},signal:AbortSignal.timeout(20000)});
     if(r.ok){const j=await r.json();rec.exists=true;rec.source=j.source||'';rec.key=j.key;rec.id=j.id;}
     else rec.status=r.status;
   }catch(e){rec.error=e.message}
   out.push(rec);
   console.error(t,rec.exists?'OK':'MISS',rec.source?rec.source.length+'b':'');
   await sleep(600);
 }
 fs.writeFileSync('.cache/zhwiki_pages.json',JSON.stringify(out,null,1));
 console.log('done',out.length,'exists',out.filter(x=>x.exists).length);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
