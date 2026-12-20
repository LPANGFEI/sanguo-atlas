import fs from "node:fs";
const t = JSON.parse(fs.readFileSync("data/tombs.geojson", "utf-8"));
const s = JSON.parse(fs.readFileSync("data/sites.geojson", "utf-8"));
const src = fs.readFileSync("site/app.js", "utf-8");
const m = src.match(/const FACTION_BY_PERSON\s*=\s*(\{[\s\S]*?\});/);
const FACTION_BY_PERSON = m ? eval("(" + m[1] + ")") : {};
const factionOf = (p) => FACTION_BY_PERSON[(p.related_people || [])[0]] || "other";
const fc = { wei: 0, shu: 0, wu: 0, other: 0 };
const tiers = { 1: 0, 2: 0, 3: 0 };
const byProv = {};
for (const f of t.features) {
  const p = f.properties;
  fc[factionOf(p)] += 1;
  tiers[Number(p.tier) || 3] += 1;
  byProv[p.province] = (byProv[p.province] || 0) + 1;
}
console.log("tombs total", t.features.length, "fc", fc, "tiers", tiers);
console.log("henan tombs", { total: byProv["河南省"], ...Object.fromEntries(t.features.filter(f=>f.properties.province==="河南省").map(f=>{const p=f.properties; return [p.name, factionOf(p) + "/tier" + p.tier];})) });
console.log("FACTION keys", Object.keys(FACTION_BY_PERSON).length);
// province all counts
const allProv = {};
for (const f of [...s.features, ...t.features]) { const pr = f.properties.province; allProv[pr] = (allProv[pr] || 0) + 1; }
console.log("total", s.features.length + t.features.length, "henan all", allProv["河南省"]);
console.log("sorted", Object.entries(allProv).sort((a,b)=> b[1]-a[1]).slice(0,5));
// tomb labels for 河南
const tombProv = {};
for (const f of t.features) { const pr = f.properties.province; tombProv[pr] = (tombProv[pr] || 0) + 1; }
console.log("tomb provinces sorted", Object.entries(tombProv).sort((a,b)=> b[1]-a[1] || a[0].localeCompare(b[0],"zh")));
