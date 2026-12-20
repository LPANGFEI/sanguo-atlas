const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const titles=['鲁肃墓 (岳阳市)','马超墓 (勉县)','丁奉家族墓地','张昭家族墓地','谯周墓'];
(async()=>{for(const t of titles){const u=`https://api.wikimedia.org/core/v1/wikipedia/zh/page/${encodeURIComponent(t)}`;try{const r=await fetch(u,{headers:{'User-Agent':'sanguo-atlas-coord-audit/0.1'},signal:AbortSignal.timeout(20000)});if(r.ok){const j=await r.json();console.log('\n##',t,j.source.slice(0,700))}else console.log('\n##',t,'HTTP',r.status)}catch(e){console.log('\n##',t,'ERR',e.message)}await sleep(3000)}})();
