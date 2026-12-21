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

  // ---------- 人物线 / 事件线（v0.3 批 ⑦-2） ----------
  const peopleData = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "people.json"), "utf8")).people;
  const peopleByName = new Map(peopleData.map((p) => [p.name, p]));
  const guanyu = peopleByName.get("关羽");
  const gyIds = new Set(guanyu.site_ids);
  const gyCount = guanyu.count;
  const gy208 = allData.filter((f) => gyIds.has(f.properties.id) && f.properties.year_start != null && f.properties.year_start <= 208 && 208 <= f.properties.year_end).length;
  const gyHenan = allData.filter((f) => gyIds.has(f.properties.id) && f.properties.province === "河南省").length;
  const gyInWin = allData.filter((f) => {
    const p = f.properties;
    return gyIds.has(p.id) && p.year_start != null && p.year_start <= 280 && p.year_end >= 184;
  }).length;
  const kongzi = peopleByName.get("孔子");

  // 12.1 默认态：人物控件渲染完整、未选人物、事件线折叠
  await nav(BASE);
  const q1 = await ev(`(() => ({
    chips: [...document.querySelectorAll("#people-chips .people-chip")].map(b => b.dataset.person),
    chip0: document.querySelector("#people-chips .people-chip")?.textContent,
    datalist: document.querySelectorAll("#people-list option").length,
    eventsCount: document.getElementById("events-line-count").textContent,
    toggleExpanded: document.getElementById("events-line-toggle").getAttribute("aria-expanded"),
    listHidden: document.getElementById("events-line-list").hidden,
    lineHidden: document.getElementById("person-line").hidden,
    label: document.getElementById("person-label").textContent,
    resetHidden: document.getElementById("person-reset").hidden,
  }))()`);
  const expChips = peopleData.slice(0, 8).map((p) => p.name);
  check(`storylines default: no person & events line collapsed`, q1.label === "未选择人物" && q1.resetHidden === true && q1.lineHidden === true && q1.listHidden === true && q1.toggleExpanded === "false", `${q1.label}|${q1.toggleExpanded}`);
  check(`hot people chips = top 8 (${expChips.join("/")})`, q1.chips.length === 8 && q1.chips.join(",") === expChips.join(","), q1.chips.join(","));
  check("first chip 关羽 with count", q1.chips[0] === "关羽" && q1.chip0.includes("36"), q1.chip0);
  check(`people datalist = ${peopleData.length}`, q1.datalist === peopleData.length, String(q1.datalist));
  check(`events line count = ${eventsData.length}`, q1.eventsCount === String(eventsData.length), q1.eventsCount);

  // 12.2 ?person=关羽：过滤 / 人物线按年代升序 / 控件状态
  await nav(BASE + "?person=" + encodeURIComponent("关羽"));
  const q2 = await ev(`(() => {
    const want = new Set(${JSON.stringify(guanyu.site_ids)});
    const vis = allFeatures.filter(it => it.layer._visible);
    const rows = [...document.querySelectorAll("#person-line .pl-row")];
    return {
      param: new URLSearchParams(location.search).get("person"),
      label: document.getElementById("person-label").textContent,
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      visible: vis.length,
      allIn: vis.every(it => want.has(it.feature.properties.id)),
      lineHidden: document.getElementById("person-line").hidden,
      rowIds: rows.map(r => r.dataset.site),
      head: document.querySelector("#person-line .pl-head")?.textContent || "",
      resetHidden: document.getElementById("person-reset").hidden,
      searchVal: document.getElementById("person-search").value,
      chipActive: document.querySelector("#people-chips .people-chip.active")?.dataset.person || null,
      pressed: document.querySelector("#people-chips .people-chip.active")?.getAttribute("aria-pressed") || null,
    };
  })()`);
  check("?person=关羽 url/label/reset/search/chip", q2.param === "关羽" && q2.label === `关羽 · ${gyCount} 个点位` && q2.resetHidden === false && q2.searchVal === "关羽" && q2.chipActive === "关羽" && q2.pressed === "true", `${q2.param}|${q2.label}|${q2.chipActive}`);
  check(`?person=关羽 filter = ${gyCount}`, q2.meta === `关羽 · 显示 ${gyCount} / ${gyCount} 个点位` && q2.li === gyCount && q2.visible === gyCount && q2.allIn, `${q2.meta}|li=${q2.li}`);
  check(`person line rows = ${gyCount} chronological`, q2.lineHidden === false && q2.rowIds.length === gyCount && q2.rowIds.join(",") === guanyu.site_ids.join(","), `rows=${q2.rowIds.length}`);
  check("person line head count & in-window", q2.head.includes(`${gyCount} 个点位`) && q2.head.includes(`窗内（184—280）${gyInWin} 个`), q2.head);

  // 12.3 人物 + 年份叠加
  await nav(BASE + "?person=" + encodeURIComponent("关羽") + "&year=208");
  const q3 = await ev(`(() => {
    const want = new Set(${JSON.stringify(guanyu.site_ids)});
    const vis = allFeatures.filter(it => it.layer._visible);
    return {
      meta: document.getElementById("list-meta").textContent,
      li: document.querySelectorAll("#site-list li[data-id]").length,
      visible: vis.length,
      allIn: vis.every(it => { const p = it.feature.properties; return want.has(p.id) && p.year_start != null && p.year_start <= 208 && 208 <= p.year_end; }),
      param: new URLSearchParams(location.search).get("person"),
    };
  })()`);
  check("person+year stack (关羽 208)", q3.param === "关羽" && q3.meta === `公元 208 年 · 关羽 · 显示 ${gy208} / ${gyCount} 个点位` && q3.li === gy208 && q3.visible === gy208 && q3.allIn, `${q3.meta}|li=${q3.li}`);

  // 12.4 人物 + 省份叠加
  await nav(BASE + "?person=" + encodeURIComponent("关羽") + "&province=" + encodeURIComponent("河南省"));
  const q4 = await ev(`(() => {
    const want = new Set(${JSON.stringify(guanyu.site_ids)});
    const vis = allFeatures.filter(it => it.layer._visible);
    return {
      meta: document.getElementById("list-meta").textContent,
      visible: vis.length,
      allIn: vis.every(it => want.has(it.feature.properties.id) && it.feature.properties.province === "河南省"),
      prov: document.getElementById("province-filter").value,
    };
  })()`);
  check("person+province stack (关羽 河南)", q4.prov === "河南省" && gyHenan > 0 && q4.meta === `关羽 · 河南省 · 显示 ${gyHenan} / ${gyHenan} 个点位` && q4.visible === gyHenan && q4.allIn, `${q4.meta}|vis=${q4.visible}`);

  // 12.5 热门芯片点击选中/再点取消
  await nav(BASE);
  const q5 = await ev(`(() => {
    const find = () => [...document.querySelectorAll("#people-chips .people-chip")].find(b => b.dataset.person === "诸葛亮");
    find().click();
    const on = { param: new URLSearchParams(location.search).get("person"), meta: document.getElementById("list-meta").textContent, pressed: find().getAttribute("aria-pressed"), rows: document.querySelectorAll("#person-line .pl-row").length };
    find().click();
    const off = { param: new URLSearchParams(location.search).get("person"), meta: document.getElementById("list-meta").textContent, lineHidden: document.getElementById("person-line").hidden, label: document.getElementById("person-label").textContent };
    return { on, off };
  })()`);
  const zglCount = peopleByName.get("诸葛亮").count;
  check("chip click selects 诸葛亮", q5.on.param === "诸葛亮" && q5.on.meta === `诸葛亮 · 显示 ${zglCount} / ${zglCount} 个点位` && q5.on.pressed === "true" && q5.on.rows === zglCount, `${q5.on.meta}|rows=${q5.on.rows}`);
  check("chip click again clears person", q5.off.param === null && q5.off.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && q5.off.lineHidden === true && q5.off.label === "未选择人物", `${q5.off.param}|${q5.off.meta}`);

  // 12.6 人物搜索框：有效值选中 / 无效值回退 / 清除按钮
  const q6 = await ev(`(() => {
    const inp = document.getElementById("person-search");
    inp.value = "刘备"; inp.dispatchEvent(new Event("change", { bubbles: true }));
    const on = { param: new URLSearchParams(location.search).get("person"), meta: document.getElementById("list-meta").textContent };
    inp.value = "不存在的人"; inp.dispatchEvent(new Event("change", { bubbles: true }));
    const bad = { param: new URLSearchParams(location.search).get("person"), val: inp.value };
    document.getElementById("person-reset").click();
    const cleared = { param: new URLSearchParams(location.search).get("person"), meta: document.getElementById("list-meta").textContent, label: document.getElementById("person-label").textContent };
    return { on, bad, cleared };
  })()`);
  const lbCount = peopleByName.get("刘备").count;
  check("person search selects 刘备", q6.on.param === "刘备" && q6.on.meta === `刘备 · 显示 ${lbCount} / ${lbCount} 个点位`, q6.on.meta);
  check("person search invalid value reverts", q6.bad.param === "刘备" && q6.bad.val === "刘备", `${q6.bad.param}|${q6.bad.val}`);
  check("person reset clears to all", q6.cleared.param === null && q6.cleared.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && q6.cleared.label === "未选择人物", `${q6.cleared.param}|${q6.cleared.meta}`);

  // 12.7 事件线：展开 62 条按年 / 点击事件 → 年 + 事件卡 + URL
  const q7 = await ev(`(() => {
    const toggle = document.getElementById("events-line-toggle");
    toggle.click();
    const list = document.getElementById("events-line-list");
    const rows = [...list.querySelectorAll(".el-row")];
    const first = { expanded: toggle.getAttribute("aria-expanded"), hidden: list.hidden, order: rows.map(r => r.dataset.eventOpen), firstYear: rows[0]?.querySelector(".el-year")?.textContent || "" };
    rows.find(r => r.dataset.eventOpen === "chibi-zhizhan").click();
    return {
      first,
      year: new URLSearchParams(location.search).get("year"),
      event: new URLSearchParams(location.search).get("event"),
      label: document.getElementById("year-label").textContent,
      meta: document.getElementById("list-meta").textContent,
      open: document.querySelector('#timeline-events .tl-event-btn[aria-expanded="true"]')?.dataset.eventToggle || null,
      detail: !!document.querySelector("#timeline-events .tl-detail"),
      activeRow: document.querySelector("#events-line-list .el-row.active")?.dataset.eventOpen || null,
    };
  })()`);
  check(`events line expands all ${eventsData.length} in year order`, q7.first.expanded === "true" && q7.first.hidden === false && q7.first.order.length === eventsData.length && q7.first.order.join(",") === eventsData.map((e) => e.event_id).join(",") && q7.first.firstYear === String(eventsData[0].year), `n=${q7.first.order.length}`);
  check("events line click -> year 208 & event card open", q7.year === "208" && q7.event === "chibi-zhizhan" && q7.label === "公元 208 年" && q7.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位` && q7.open === "chibi-zhizhan" && q7.detail === true && q7.activeRow === "chibi-zhizhan", `${q7.year}|${q7.event}|${q7.open}`);

  // 12.8 ?event= 直达 + 无效 event 剔除
  await nav(BASE + "?event=chibi-zhizhan");
  const q8 = await ev(`({
    year: new URLSearchParams(location.search).get("year"),
    event: new URLSearchParams(location.search).get("event"),
    label: document.getElementById("year-label").textContent,
    meta: document.getElementById("list-meta").textContent,
    open: document.querySelector('#timeline-events .tl-event-btn[aria-expanded="true"]')?.dataset.eventToggle || null,
    detail: !!document.querySelector("#timeline-events .tl-detail"),
  })`);
  check("?event=chibi-zhizhan direct load", q8.event === "chibi-zhizhan" && q8.year === "208" && q8.label === "公元 208 年" && q8.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位` && q8.open === "chibi-zhizhan" && q8.detail === true, `${q8.event}|${q8.year}|${q8.open}`);
  await nav(BASE + "?year=220&event=nope");
  const q8b = await ev(`({ year: new URLSearchParams(location.search).get("year"), event: new URLSearchParams(location.search).get("event"), label: document.getElementById("year-label").textContent })`);
  check("invalid event stripped, year kept", q8b.event === null && q8b.year === "220" && q8b.label === "公元 220 年", `${q8b.event}|${q8b.year}|${q8b.label}`);

  // 12.9 弹窗 related_events 词：同名/别名可点直达事件；未归并词保持纯文本
  await nav(BASE);
  await ev(`(() => { allFeatures.find(it => it.feature.properties.id === "sc-guangyuan-jianmenguan").layer.openPopup(); return true; })()`);
  await sleep(150);
  const q9 = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup .popup");
    const links = pop ? [...pop.querySelectorAll(".popup-event-link")].map(b => ({ term: b.textContent, eid: b.dataset.eventLink })) : [];
    const target = pop && [...pop.querySelectorAll(".popup-event-link")].find(b => b.dataset.eventLink === "wei-mie-shu-zhizhan");
    if (target) target.click();
    return {
      links,
      year: new URLSearchParams(location.search).get("year"),
      event: new URLSearchParams(location.search).get("event"),
      open: document.querySelector('#timeline-events .tl-event-btn[aria-expanded="true"]')?.dataset.eventToggle || null,
      detail: !!document.querySelector("#timeline-events .tl-detail"),
    };
  })()`);
  check("popup 剑门关: 别名词 剑阁对峙/钟会伐蜀 可点", q9.links.length === 2 && q9.links.every((l) => l.eid === "wei-mie-shu-zhizhan") && q9.links.some((l) => l.term === "钟会伐蜀"), JSON.stringify(q9.links));
  check("alias popup link -> event 魏灭蜀之战 (263)", q9.year === "263" && q9.event === "wei-mie-shu-zhizhan" && q9.open === "wei-mie-shu-zhizhan" && q9.detail === true, `${q9.year}|${q9.event}`);
  await sleep(300);
  const q9b = await ev(`(() => {
    const item = allFeatures.find(it => it.feature.properties.id === "fj-quanzhou-tonghuaiguanyuemiao");
    const p = item.feature.properties;
    map.openPopup(popupHtml(item.feature), [p.lat, p.lng], { maxWidth: 360 });
    const pop = [...document.querySelectorAll(".leaflet-popup .popup")].find(el => el.querySelector("h3")?.textContent === p.name) || null;
    return { links: pop ? pop.querySelectorAll(".popup-event-link").length : -1, text: pop ? (pop.querySelector(".people")?.textContent || "") : "" };
  })()`);
  check("popup plain term 关帝信仰 stays text", q9b.links === 0 && q9b.text.includes("关帝信仰") && q9b.text.includes("相关事件"), `links=${q9b.links}`);

  // 12.10 无效 person 回退 + 重载保留 person=关羽
  await nav(BASE + "?person=" + encodeURIComponent("火星人"));
  const q10 = await ev(`({ param: new URLSearchParams(location.search).get("person"), label: document.getElementById("person-label").textContent, meta: document.getElementById("list-meta").textContent })`);
  check("invalid person falls back & stripped", q10.param === null && q10.label === "未选择人物" && q10.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, `${q10.param}|${q10.label}`);
  await nav(BASE + "?person=" + encodeURIComponent("关羽"));
  await send("Page.reload");
  await sleep(400);
  await waitReady();
  const q10b = await ev(`({ param: new URLSearchParams(location.search).get("person"), label: document.getElementById("person-label").textContent, meta: document.getElementById("list-meta").textContent, li: document.querySelectorAll("#site-list li[data-id]").length })`);
  check("reload keeps person=关羽", q10b.param === "关羽" && q10b.label === `关羽 · ${gyCount} 个点位` && q10b.meta === `关羽 · 显示 ${gyCount} / ${gyCount} 个点位` && q10b.li === gyCount, `${q10b.param}|${q10b.meta}`);

  // 12.11 人物 + 空年份 → 「该年无点位」（孔子 4 条全在窗外）
  await nav(BASE + "?person=" + encodeURIComponent("孔子") + "&year=208");
  const q11 = await ev(`({ meta: document.getElementById("list-meta").textContent, empty: document.querySelector("#site-list li.list-empty")?.textContent || null, li: document.querySelectorAll("#site-list li[data-id]").length })`);
  check("person+year empty shows 该年无点位", q11.meta === `公元 208 年 · 孔子 · 显示 0 / ${kongzi.count} 个点位` && q11.empty === "该年无点位" && q11.li === 0, `${q11.meta}|${q11.empty}`);

  // ---------- 媒体层（v0.3 批 ⑧-2） ----------
  const mediaEntries = allData.filter((f) => Array.isArray(f.properties.media) && f.properties.media.length);
  const wuhou = allData.find((f) => f.properties.id === "sc-chengdu-wuhouci");
  const wuhouMedia = (wuhou.properties.media || [])[0] || {};
  const baidi = allData.find((f) => f.properties.id === "cq-fengjie-baidicheng");
  const baidiMedia = (baidi.properties.media || [])[0] || {};
  const noMediaEntry = allData.find((f) => !(Array.isArray(f.properties.media) && f.properties.media.length));
  check(`media entries = ${mediaEntries.length} & local files exist`, mediaEntries.length >= 3 && mediaEntries.every((f) => f.properties.media.every((m) => m.url.startsWith("media/") && fs.existsSync(path.join(ROOT, "site", m.url)))), `n=${mediaEntries.length}`);

  // 13.1 ?site= 深链打开弹窗 + 首图加载 + 版权行
  await nav(BASE + "?site=sc-chengdu-wuhouci");
  await sleep(400);
  const x1 = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup .popup");
    const img = pop ? pop.querySelector("img.popup-media") : null;
    const meta = pop ? pop.querySelector(".popup-media-meta") : null;
    const a = meta ? meta.querySelector("a") : null;
    return {
      open: !!pop && pop.querySelector("h3")?.textContent === "成都武侯祠",
      src: img ? img.getAttribute("src") : "",
      alt: img ? img.getAttribute("alt") : "",
      loaded: img ? img.complete && img.naturalWidth > 0 : false,
      figs: pop ? pop.querySelectorAll("figure.popup-media-fig").length : -1,
      meta: meta ? meta.textContent : "",
      href: a ? a.getAttribute("href") : "",
      target: a ? a.getAttribute("target") : "",
      rel: a ? a.getAttribute("rel") : "",
    };
  })()`);
  check("?site= deep link opens popup with media image loaded", x1.open && x1.src === wuhouMedia.url && x1.alt.includes("成都武侯祠") && x1.loaded && x1.figs === 1, `${x1.src}|loaded=${x1.loaded}|figs=${x1.figs}`);
  check("media meta shows caption/credit/license link", x1.meta.includes(wuhouMedia.credit) && x1.meta.includes(wuhouMedia.license) && x1.meta.includes(wuhouMedia.caption) && x1.href === wuhouMedia.source && x1.target === "_blank" && x1.rel === "noopener", `${x1.meta}|${x1.href}`);

  // 13.2 第二张媒体图可加载（镜像复制 site/media）
  await nav(BASE + "?site=cq-fengjie-baidicheng");
  await sleep(400);
  const x2 = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup .popup");
    const img = pop ? pop.querySelector("img.popup-media") : null;
    const a = pop ? pop.querySelector(".popup-media-meta a") : null;
    return {
      src: img ? img.getAttribute("src") : "",
      loaded: img ? img.complete && img.naturalWidth > 0 : false,
      w: img ? img.naturalWidth : 0,
      license: a ? a.textContent : "",
    };
  })()`);
  check("media 白帝城 image loaded via mirror", x2.src === baidiMedia.url && x2.loaded && x2.w > 0 && x2.license === "CC BY 2.5", `${x2.src}|w=${x2.w}|${x2.license}`);

  // 13.3 无图条目弹窗不渲染媒体块 + 无效 ?site= 忽略
  await nav(BASE + "?site=" + noMediaEntry.properties.id);
  await sleep(200);
  const x3 = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup .popup");
    return {
      open: !!pop && pop.querySelector("h3")?.textContent === ${JSON.stringify(noMediaEntry.properties.name)},
      figs: pop ? pop.querySelectorAll(".popup-media-fig").length : -1,
      list: pop ? pop.querySelectorAll(".popup-media-list").length : -1,
    };
  })()`);
  check("no-media popup has no media block", x3.open && x3.figs === 0 && x3.list === 0, JSON.stringify(x3));
  await nav(BASE + "?site=nope");
  const x4 = await ev(`({ popup: document.querySelectorAll(".leaflet-popup .popup").length, li: document.querySelectorAll("#site-list li[data-id]").length })`);
  check("invalid ?site= ignored", x4.popup === 0 && x4.li === TOTAL, `popup=${x4.popup}|li=${x4.li}`);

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
