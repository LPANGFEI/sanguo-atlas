#!/usr/bin/env node
// 站点功能自检（无头 Chrome CDP 断言）：分省筛选、主题计数口径、URL 同步、#tombs 正交共存、地图缩放。
// 自带本地离线镜像（复用 mirror.mjs）；用法：node scripts/visual/test.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, ensureVendor, buildMirror, createMirrorServer, findChrome } from "./mirror.mjs";

const CHROME = findChrome();
if (!CHROME) {
  console.error("[test] 找不到 Chrome/Edge，可设环境变量 CHROME_BIN");
  process.exit(1);
}
const CDP_PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, cond, detail = "") {
  results.push({ name, ok: !!cond });
  console.log((cond ? "PASS" : "FAIL") + " " + name + (detail ? "  [" + detail + "]" : ""));
}

const readFeatures = (file) =>
  (JSON.parse(fs.readFileSync(path.join(ROOT, "data", file), "utf8")).features || [])
    .filter((f) => f.geometry && f.geometry.type === "Point");
const siteFeatures = readFeatures("sites.geojson");
const tombFeatures = readFeatures("tombs.geojson");
const allData = [...siteFeatures, ...tombFeatures];
const TOTAL = allData.length;
const TOMB_TOTAL = tombFeatures.length;
const provCount = (name) => allData.filter((f) => f.properties.province === name).length;
const tombProvCount = (name) => tombFeatures.filter((f) => f.properties.province === name).length;
const provinceNames = new Set(allData.map((f) => f.properties.province).filter(Boolean));
const tombProvinces = new Set(tombFeatures.map((f) => f.properties.province).filter(Boolean));
const topProvince = [...provinceNames]
  .map((n) => [n, provCount(n)])
  .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "zh"))[0];
const henanTotal = provCount("河南省");
const sichuanTotal = provCount("四川省");
const hubeiTotal = provCount("湖北省");
const henanTombTotal = tombProvCount("河南省");

await ensureVendor();
buildMirror();
const server = createMirrorServer();
await new Promise((res) => server.listen(0, "127.0.0.1", res));
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;

// Chrome 配置目录放系统临时目录并在结束时清理，避免向 .cache/visual/ 累积 profile
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "sanguo-visual-chrome-"));
const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${profileDir}`,
  "--window-size=1440,1100", "about:blank",
], { stdio: "ignore" });

let code = 0;
try {
  let target;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      target = list.find((t) => t.type === "page");
      if (target) break;
    } catch {}
    await sleep(250);
  }
  if (!target) throw new Error("CDP connect failed");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res);
    ws.addEventListener("error", () => rej(new Error("ws err")));
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, { resolve: res, reject: rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || "page error");
    return r.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");

  const waitReady = async () => {
    for (let i = 0; i < 80; i++) {
      await sleep(200);
      try {
        const ready = await ev(`(() => { const l = document.getElementById("loading"); return !!(l && l.classList.contains("hidden") && (document.querySelectorAll("#site-list li[data-id]").length > 0 || document.querySelector("#site-list li.list-empty"))); })()`);
        if (ready) return;
      } catch {}
    }
    throw new Error("page not ready");
  };
  const nav = async (url) => {
    await send("Page.navigate", { url });
    await waitReady();
  };

  // 1. initial state (all mode)
  await nav(BASE);
  const s1 = await ev(`(() => {
    const el = document.getElementById("province-filter");
    const opts = [...el.options].map(o => [o.value, o.textContent]);
    return { opts, value: el.value, meta: document.getElementById("list-meta").textContent, li: document.querySelectorAll("#site-list li[data-id]").length, stats: document.getElementById("stats").textContent };
  })()`);
  check(`options count = 1+${provinceNames.size}`, s1.opts.length === provinceNames.size + 1, String(s1.opts.length));
  check("first option 全部省份", s1.opts[0][0] === "" && s1.opts[0][1] === "全部省份", s1.opts[0][1]);
  check(
    `second option ${topProvince[0]} (${topProvince[1]})`,
    s1.opts[1][0] === topProvince[0] && s1.opts[1][1] === `${topProvince[0]} (${topProvince[1]})`,
    s1.opts[1][1]
  );
  check(
    `四川 label ${sichuanTotal} in all mode`,
    s1.opts.some((o) => o[0] === "四川省" && o[1] === `四川省 (${sichuanTotal})`),
    String(s1.opts.find((o) => o[0] === "四川省")?.[1])
  );
  const counts = s1.opts.slice(1).map((o) => Number(o[1].match(/\((\d+)\)$/)[1]));
  check("options sorted count desc", counts.every((n, i) => i === 0 || counts[i - 1] >= n), counts.join(","));
  check("initial meta", s1.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, s1.meta);
  check(`initial list = ${TOTAL}`, s1.li === TOTAL, String(s1.li));
  check("initial stats", s1.stats === `v0.3 · ${TOTAL} 个点位 · 数据持续核实中`, s1.stats);

  // 2. select 河南省
  const s2 = await ev(`(() => {
    const el = document.getElementById("province-filter");
    el.value = "河南省";
    el.dispatchEvent(new Event("change", { bubbles: true }));
    const vis = allFeatures.filter(it => it.layer._visible);
    const b = map.getBounds();
    return {
      param: new URLSearchParams(location.search).get("province"),
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      visible: vis.length,
      allInProvince: vis.every(it => it.feature.properties.province === "河南省"),
      provinceTotal: allFeatures.filter(it => it.feature.properties.province === "河南省").length,
      bounds: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()],
      markersOnMap: markers.getLayers().length,
    };
  })()`);
  check("url ?province=河南省", s2.param === "河南省", String(s2.param));
  check(`meta 河南省 ${henanTotal}/${henanTotal}`, s2.meta === `河南省 · 显示 ${henanTotal} / ${henanTotal} 个点位`, s2.meta);
  check(`provinceTotal ${henanTotal}`, s2.provinceTotal === henanTotal, String(s2.provinceTotal));
  check(`list = ${henanTotal}`, s2.li === henanTotal, String(s2.li));
  check(`visible = ${henanTotal} all 河南`, s2.visible === henanTotal && s2.allInProvince, String(s2.visible));
  check(`markers on map = ${henanTotal}`, s2.markersOnMap === henanTotal, String(s2.markersOnMap));
  check(
    "map fitted to 河南",
    s2.bounds[0] > 28 && s2.bounds[0] < 33 && s2.bounds[2] > 35 && s2.bounds[2] < 40 &&
      s2.bounds[1] > 105 && s2.bounds[1] < 112 && s2.bounds[3] > 115 && s2.bounds[3] < 120,
    s2.bounds.map((n) => n.toFixed(2)).join(",")
  );

  // 3. combine with tier filter
  const s3 = await ev(`(() => {
    const cb = document.querySelector('#tier-filter input[value="1"]');
    cb.checked = false; cb.dispatchEvent(new Event("change", { bubbles: true }));
    const meta = document.getElementById("list-meta").textContent;
    const li = document.querySelectorAll("#site-list li[data-id]").length;
    cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true }));
    return { meta, li };
  })()`);
  const m3 = s3.meta.match(/^河南省 · 显示 (\d+) \/ (\d+) 个点位$/);
  check(
    `tier1 off keeps 河南 prefix & /${henanTotal}`,
    !!m3 && Number(m3[2]) === henanTotal && Number(m3[1]) === s3.li && s3.li < henanTotal && s3.li > 0,
    `${s3.meta} li=${s3.li}`
  );

  // 4. reload preserves province
  await send("Page.reload");
  await sleep(500);
  await waitReady();
  const s4 = await ev(`({ value: document.getElementById("province-filter").value, meta: document.getElementById("list-meta").textContent, li: document.querySelectorAll("#site-list li[data-id]").length })`);
  check("reload keeps 河南", s4.value === "河南省" && s4.meta.startsWith("河南省 · ") && s4.li === henanTotal, `${s4.value} | ${s4.meta} | ${s4.li}`);

  // 5. invalid province
  await nav(BASE + "?province=" + encodeURIComponent("火星省"));
  const s5 = await ev(`({ value: document.getElementById("province-filter").value, meta: document.getElementById("list-meta").textContent, param: new URLSearchParams(location.search).get("province"), li: document.querySelectorAll("#site-list li[data-id]").length })`);
  check("invalid province falls back", s5.value === "" && s5.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && s5.li === TOTAL, `${s5.value}|${s5.meta}|li=${s5.li}`);
  check("invalid param stripped from URL", s5.param === null, String(s5.param));

  // 6. ?province=河南#tombs — 主题计数口径：下拉计数、阵营按钮、主题头、topbar 统计
  await nav(BASE + "?province=" + encodeURIComponent("河南省") + "#tombs");
  const s6 = await ev(`(() => {
    const prov = "河南省";
    const tombs = allFeatures.filter(it => it.isTomb && it.feature.properties.province === prov);
    const fc = { wei: 0, shu: 0, wu: 0, other: 0 };
    const tiers = { 1: 0, 2: 0 };
    tombs.forEach(it => {
      const p = it.feature.properties;
      fc[factionOf(p)] += 1;
      tiers[Number(p.tier) || 2] += 1;
    });
    const chips = {};
    document.querySelectorAll("#faction-filter button").forEach(b => { chips[b.dataset.faction] = b.querySelector("b").textContent; });
    const optMap = Object.fromEntries([...document.getElementById("province-filter").options].map(o => [o.value, o.textContent]));
    const optList = [...document.getElementById("province-filter").options].map(o => [o.value, o.textContent]);
    const provTomb = {};
    allFeatures.forEach(it => {
      const name = it.feature.properties.province;
      if (!name) return;
      provTomb[name] = (provTomb[name] || 0) + (it.isTomb ? 1 : 0);
    });
    const expOrder = Object.keys(provTomb).sort((a, b) => provTomb[b] - provTomb[a] || a.localeCompare(b, "zh"));
    const expOptList = [["", "全部省份"], ...expOrder.map(n => [n, n + " (" + provTomb[n] + ")"])];
    const optsMatch = JSON.stringify(optList) === JSON.stringify(expOptList);
    const expMeta = prov + " · " + tombs.length + " 座 · 一级 " + tiers[1] + " · 二级 " + tiers[2];
    const expStats = prov + " · 名人墓 " + tombs.length + " 座 · 魏 " + fc.wei + " / 蜀 " + fc.shu + " / 吴 " + fc.wu;
    return {
      theme: document.body.classList.contains("theme-tombs"),
      value: document.getElementById("province-filter").value,
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      tombInProvince: tombs.length,
      chips, expChips: { all: String(tombs.length), wei: String(fc.wei), shu: String(fc.shu), wu: String(fc.wu), other: String(fc.other) },
      themeMeta: document.getElementById("theme-meta").textContent, expMeta,
      stats: document.getElementById("stats").textContent, expStats,
      optsMatch, optSample: [optMap["河南省"], optMap["山西省"], optMap["湖南省"], optList.length],
    };
  })()`);
  check("tombs+河南 theme on & province kept", s6.theme && s6.value === "河南省", `${s6.theme}|${s6.value}`);
  check("tombs+河南 list-meta", s6.meta === `河南省 · 显示 ${s6.tombInProvince} / ${s6.tombInProvince} 座名人墓`, s6.meta);
  check("tombs+河南 list count", s6.li === s6.tombInProvince && s6.tombInProvince > 0, `li=${s6.li} tombInProvince=${s6.tombInProvince}`);
  check(`tombs mode province labels = tomb counts, desc, ${tombProvinces.size} kept`, s6.optsMatch, s6.optSample.join(" | "));
  check("tombs+河南 faction chips scoped", JSON.stringify(s6.chips) === JSON.stringify(s6.expChips), JSON.stringify(s6.chips));
  check("tombs+河南 theme-meta scoped with prefix", s6.themeMeta === s6.expMeta, s6.themeMeta);
  check("tombs+河南 topbar stats scoped", s6.stats === s6.expStats, s6.stats);

  // 7. switch province while in #tombs → 四川
  const s7 = await ev(`(() => {
    const el = document.getElementById("province-filter");
    el.value = "四川省"; el.dispatchEvent(new Event("change", { bubbles: true }));
    const tombs = allFeatures.filter(it => it.isTomb && it.feature.properties.province === "四川省");
    const fc = { wei: 0, shu: 0, wu: 0, other: 0 };
    tombs.forEach(it => { fc[factionOf(it.feature.properties)] += 1; });
    return {
      hash: location.hash, param: new URLSearchParams(location.search).get("province"),
      meta: document.getElementById("list-meta").textContent, theme: document.body.classList.contains("theme-tombs"),
      themeMeta: document.getElementById("theme-meta").textContent,
      expMetaPrefix: "四川省 · " + tombs.length + " 座",
      stats: document.getElementById("stats").textContent,
      expStats: "四川省 · 名人墓 " + tombs.length + " 座 · 魏 " + fc.wei + " / 蜀 " + fc.shu + " / 吴 " + fc.wu,
    };
  })()`);
  check("tombs+四川 keeps hash & updates param", s7.hash === "#tombs" && s7.param === "四川省" && s7.theme, `${s7.hash}|${s7.param}`);
  check("tombs+四川 meta prefix", s7.meta.startsWith("四川省 · 显示 ") && s7.meta.endsWith("座名人墓"), s7.meta);
  check("tombs+四川 theme-meta prefix", s7.themeMeta.startsWith(s7.expMetaPrefix), s7.themeMeta);
  check("tombs+四川 topbar scoped", s7.stats === s7.expStats, s7.stats);

  // 8. back to all provinces in #tombs → national counts restored, labels stay tomb-scoped
  const s8 = await ev(`(() => {
    const el = document.getElementById("province-filter");
    el.value = ""; el.dispatchEvent(new Event("change", { bubbles: true }));
    const tombs = allFeatures.filter(it => it.isTomb);
    const tombTotal = tombs.length;
    const fc = { wei: 0, shu: 0, wu: 0, other: 0 };
    const tiers = { 1: 0, 2: 0 };
    tombs.forEach(it => {
      const p = it.feature.properties;
      fc[factionOf(p)] += 1;
      const t = Number(p.tier) || 2;
      tiers[t] = (tiers[t] || 0) + 1;
    });
    const b = map.getBounds();
    const chips = {};
    document.querySelectorAll("#faction-filter button").forEach(btn => { chips[btn.dataset.faction] = btn.querySelector("b").textContent; });
    const hn = [...el.options].find(o => o.value === "河南省");
    return {
      param: new URLSearchParams(location.search).get("province"),
      meta: document.getElementById("list-meta").textContent, tombTotal,
      themeMeta: document.getElementById("theme-meta").textContent,
      expThemeMeta: tombTotal + " 座 · 一级 " + (tiers[1] || 0) + " · 二级 " + (tiers[2] || 0),
      stats: document.getElementById("stats").textContent,
      expStats: "名人墓 " + tombTotal + " 座 · 魏 " + fc.wei + " / 蜀 " + fc.shu + " / 吴 " + fc.wu,
      chips, expChips: { all: String(tombTotal), wei: String(fc.wei), shu: String(fc.shu), wu: String(fc.wu), other: String(fc.other) },
      hnLabel: hn && hn.textContent,
      bounds: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()],
    };
  })()`);
  check("back to all in tombs: param removed", s8.param === null, String(s8.param));
  check("back to all in tombs list-meta", s8.meta === `显示 ${TOMB_TOTAL} / ${TOMB_TOTAL} 座名人墓`, s8.meta);
  check("back to all in tombs theme-meta national", s8.themeMeta === s8.expThemeMeta, `${s8.themeMeta} vs ${s8.expThemeMeta}`);
  check("back to all in tombs chips national", JSON.stringify(s8.chips) === JSON.stringify(s8.expChips), JSON.stringify(s8.chips));
  check("back to all in tombs stats national", s8.stats === s8.expStats, s8.stats);
  check("labels remain tomb-scoped in tombs mode", s8.hnLabel === `河南省 (${henanTombTotal})`, String(s8.hnLabel));
  check("back to all fits national", s8.bounds[0] < 30 && s8.bounds[0] > 10 && s8.bounds[2] > 38 && s8.bounds[2] < 52 && s8.bounds[1] < 105 && s8.bounds[1] > 80 && s8.bounds[3] > 118 && s8.bounds[3] < 145, s8.bounds.map((n) => n.toFixed(1)).join(","));

  // 9. leave tombs view → labels revert to all-mode counts, selection kept
  await nav(BASE + "?province=" + encodeURIComponent("四川省") + "#tombs");
  const s9 = await ev(`(() => {
    location.hash = "";
    return new Promise((res) => setTimeout(() => {
      const el = document.getElementById("province-filter");
      const sichuan = [...el.options].find(o => o.value === "四川省");
      res({
        theme: document.body.classList.contains("theme-tombs"),
        value: el.value,
        meta: document.getElementById("list-meta").textContent,
        sichuanLabel: sichuan && sichuan.textContent,
        stats: document.getElementById("stats").textContent,
      });
    }, 300));
  })()`);
  check("leave tombs: theme off & province kept", !s9.theme && s9.value === "四川省", `${s9.theme}|${s9.value}`);
  check("leave tombs: labels back to all counts", s9.sichuanLabel === `四川省 (${sichuanTotal})`, String(s9.sichuanLabel));
  check(`leave tombs: list-meta 四川 ${sichuanTotal}/${sichuanTotal}`, s9.meta === `四川省 · 显示 ${sichuanTotal} / ${sichuanTotal} 个点位`, s9.meta);
  check("leave tombs: stats back to all mode", s9.stats === `v0.3 · ${TOTAL} 个点位 · 数据持续核实中`, s9.stats);

  // 10. replaceState no history growth; multiple switches
  await nav(BASE);
  const s10 = await ev(`(() => {
    const el = document.getElementById("province-filter");
    const h0 = history.length;
    el.value = "河南省"; el.dispatchEvent(new Event("change", { bubbles: true }));
    const meta1 = document.getElementById("list-meta").textContent;
    el.value = "湖北省"; el.dispatchEvent(new Event("change", { bubbles: true }));
    const meta2 = document.getElementById("list-meta").textContent;
    return { meta1, meta2, hist: [h0, history.length] };
  })()`);
  check(`河南 meta ${henanTotal}`, s10.meta1 === `河南省 · 显示 ${henanTotal} / ${henanTotal} 个点位`, s10.meta1);
  check(`湖北 meta ${hubeiTotal}`, s10.meta2 === `湖北省 · 显示 ${hubeiTotal} / ${hubeiTotal} 个点位`, s10.meta2);
  check("replaceState no history growth", s10.hist[0] === s10.hist[1], `${s10.hist[0]}->${s10.hist[1]}`);

  // ---------- 时间轴（v0.3 批 ⑤） ----------
  const eventsData = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "events.json"), "utf8")).events;
  const eventYears = [...new Set(eventsData.map((e) => e.year))];
  const yearCount = (y, prov) => allData.filter((f) => {
    const p = f.properties;
    return p.year_start != null && p.year_start <= y && y <= p.year_end && (!prov || p.province === prov);
  }).length;
  const nullYearCount = allData.filter((f) => f.properties.year_start == null).length;

  // 11.1 默认全量 + 滑杆/刻度存在
  await nav(BASE);
  const t1 = await ev(`(() => {
    const s = document.getElementById("year-slider");
    return {
      slider: !!s, min: s.min, max: s.max, step: s.step,
      ticks: document.querySelectorAll("#timeline-ticks .timeline-tick").length,
      label: document.getElementById("year-label").textContent,
      resetHidden: document.getElementById("year-reset").hidden,
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      eventsHidden: document.getElementById("timeline-events").hidden,
    };
  })()`);
  check("timeline slider 184-280 step 1", t1.slider && t1.min === "184" && t1.max === "280" && t1.step === "1", `${t1.min}-${t1.max}/${t1.step}`);
  check(`timeline ticks = distinct event years (${eventYears.length})`, t1.ticks === eventYears.length, String(t1.ticks));
  check("timeline default all (label/reset/meta/list)", t1.label === "全部年代" && t1.resetHidden === true && t1.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && t1.li === TOTAL && t1.eventsHidden === true, `${t1.label}|${t1.meta}`);

  // 11.2 ?year=208 过滤数正确 + 事件卡渲染
  const exp208 = yearCount(208);
  await nav(BASE + "?year=208");
  const t2 = await ev(`(() => {
    const vis = allFeatures.filter(it => it.layer._visible);
    return {
      param: new URLSearchParams(location.search).get("year"),
      label: document.getElementById("year-label").textContent,
      sliderVal: document.getElementById("year-slider").value,
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      visible: vis.length,
      allIn: vis.every(it => { const p = it.feature.properties; return p.year_start != null && p.year_start <= 208 && 208 <= p.year_end; }),
      evBtns: document.querySelectorAll("#timeline-events .tl-event-btn").length,
      eventsHidden: document.getElementById("timeline-events").hidden,
      resetHidden: document.getElementById("year-reset").hidden,
    };
  })()`);
  check("?year=208 url/label/slider", t2.param === "208" && t2.label === "公元 208 年" && t2.sliderVal === "208" && t2.resetHidden === false, `${t2.param}|${t2.label}|${t2.sliderVal}`);
  check(`?year=208 filter count = ${exp208}`, t2.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位` && t2.li === exp208 && t2.visible === exp208 && t2.allIn, `${t2.meta}|li=${t2.li}`);
  check(`year mode excludes null-year museums (${nullYearCount})`, t2.allIn && nullYearCount === 6, String(nullYearCount));
  const ev208 = eventsData.filter((e) => e.year === 208);
  check("year 208 event card rendered", t2.eventsHidden === false && t2.evBtns === ev208.length, `${t2.evBtns} vs ${ev208.length}`);

  // 11.3 点击事件 → 详情（summary / 出处 / 关联点位）
  const t3 = await ev(`(() => {
    const btn = document.querySelector("#timeline-events .tl-event-btn");
    btn.click();
    const fresh = document.querySelector("#timeline-events .tl-event-btn");
    const d = document.querySelector("#timeline-events .tl-detail");
    return {
      open: fresh.getAttribute("aria-expanded") === "true",
      hasSummary: !!d && d.querySelector(".tl-summary").textContent.length > 5,
      sources: d ? d.querySelectorAll(".tl-block ul li").length : 0,
      sites: d ? d.querySelectorAll(".tl-site").length : 0,
    };
  })()`);
  check("event click expands detail", t3.open && t3.hasSummary && t3.sources === ev208[0].sources.length && t3.sites === ev208[0].sites.length, `src=${t3.sources} sites=${t3.sites}`);

  // 11.4 点击刻度 → 跳到该年并列出事件
  const exp228 = yearCount(228);
  const t4 = await ev(`(() => {
    const tick = document.querySelector('#timeline-ticks .timeline-tick[data-year="228"]');
    tick.click();
    return {
      param: new URLSearchParams(location.search).get("year"),
      label: document.getElementById("year-label").textContent,
      meta: document.getElementById("list-meta").textContent,
      evNames: [...document.querySelectorAll("#timeline-events .tl-event-name")].map(e => e.textContent),
    };
  })()`);
  check("tick click -> year 228 & events listed", t4.param === "228" && t4.label === "公元 228 年" && t4.meta === `公元 228 年 · 显示 ${exp228} / ${TOTAL} 个点位` && t4.evNames.length === eventsData.filter((e) => e.year === 228).length, `${t4.meta}|${t4.evNames.join("/")}`);

  // 11.5 与省筛选叠加
  const exp208hn = yearCount(208, "河南省");
  await nav(BASE + "?province=" + encodeURIComponent("河南省") + "&year=208");
  const t5 = await ev(`(() => {
    const vis = allFeatures.filter(it => it.layer._visible);
    return {
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      visible: vis.length,
      allIn: vis.every(it => it.feature.properties.province === "河南省"),
      prov: document.getElementById("province-filter").value,
      year: new URLSearchParams(location.search).get("year"),
    };
  })()`);
  check("province+year stack (河南 208)", t5.prov === "河南省" && t5.year === "208" && t5.meta === `公元 208 年 · 河南省 · 显示 ${exp208hn} / ${henanTotal} 个点位` && t5.li === exp208hn && t5.visible === exp208hn && t5.allIn, `${t5.meta}|li=${t5.li}`);

  // 11.6 空结果文案「该年无点位」
  let zeroCase = null;
  outer: for (const prov of provinceNames) {
    for (let y = 184; y <= 280; y++) {
      if (yearCount(y, prov) === 0) { zeroCase = { prov, y }; break outer; }
    }
  }
  await nav(BASE + "?province=" + encodeURIComponent(zeroCase.prov) + "&year=" + zeroCase.y);
  const t6 = await ev(`(() => {
    const empty = document.querySelector("#site-list li.list-empty");
    return {
      empty: empty ? empty.textContent : null,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      meta: document.getElementById("list-meta").textContent,
    };
  })()`);
  check("empty year shows 该年无点位", t6.empty === "该年无点位" && t6.li === 0 && t6.meta.includes("显示 0 / "), `${zeroCase.prov} ${zeroCase.y} | ${t6.meta}`);

  // 11.7 无效 year 回退 + 重载保留 + 滑杆 input 同步 URL（不增长历史）+ 清除
  await nav(BASE + "?year=999");
  const t7 = await ev(`({ param: new URLSearchParams(location.search).get("year"), label: document.getElementById("year-label").textContent, meta: document.getElementById("list-meta").textContent })`);
  check("invalid year falls back & stripped", t7.param === null && t7.label === "全部年代" && t7.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, `${t7.param}|${t7.label}`);

  await nav(BASE + "?year=208");
  await send("Page.reload");
  await sleep(400);
  await waitReady();
  const t8a = await ev(`({ label: document.getElementById("year-label").textContent, param: new URLSearchParams(location.search).get("year"), meta: document.getElementById("list-meta").textContent })`);
  check("reload keeps year=208", t8a.label === "公元 208 年" && t8a.param === "208" && t8a.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位`, `${t8a.label}|${t8a.meta}`);
  const t8 = await ev(`(() => {
    const h0 = history.length;
    const s = document.getElementById("year-slider");
    s.value = "220"; s.dispatchEvent(new Event("input", { bubbles: true }));
    const after = { param: new URLSearchParams(location.search).get("year"), label: document.getElementById("year-label").textContent, meta: document.getElementById("list-meta").textContent, hist: [h0, history.length] };
    document.getElementById("year-reset").click();
    return { after, reset: { param: new URLSearchParams(location.search).get("year"), label: document.getElementById("year-label").textContent, meta: document.getElementById("list-meta").textContent } };
  })()`);
  const exp220 = yearCount(220);
  check("slider input -> year 220 meta & url, no history growth", t8.after.param === "220" && t8.after.label === "公元 220 年" && t8.after.meta === `公元 220 年 · 显示 ${exp220} / ${TOTAL} 个点位` && t8.after.hist[0] === t8.after.hist[1], `${t8.after.param}|${t8.after.label}|${t8.after.hist.join("->")}`);
  check("reset clears year to all", t8.reset.param === null && t8.reset.label === "全部年代" && t8.reset.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, `${t8.reset.label}|${t8.reset.meta}`);

  const fails = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fails.length}/${results.length} passed`);
  code = fails.length ? 1 : 0;
} finally {
  proc.kill();
  server.close();
  server.closeAllConnections?.();
  await sleep(500);
  try {
    fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {}
}
process.exitCode = code;
