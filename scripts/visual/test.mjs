#!/usr/bin/env node
// 站点功能自检（无头 Chrome CDP 断言）：分省筛选、主题计数口径、URL 同步、#tombs 正交共存、地图缩放、时间轴、人物线、媒体弹窗、底部时间轴与侧栏、碑丛列表卡。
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
const CDP_PORT = Number(process.env.SANGUO_CDP_PORT) || 9341;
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
const firstProvince = [...provinceNames].sort((a, b) => String(a).localeCompare(String(b), "zh"))[0];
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
  // 页内 helper：跨导航常驻，供各 ev 片段复用（参数读取 / 原生 select 触发 / 盒尺寸 / 玻璃 token 判定）
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__T = {
      param: (name) => new URLSearchParams(location.search).get(name),
      meta: () => document.getElementById("list-meta").textContent,
      setSelect: (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event("change", { bubbles: true })); return el; },
      size: (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; },
      glassBg: (cs) => /rgba\\([^)]*0\\.45\\)/.test(cs.backgroundColor),
      glassStyle: (cs) => window.__T.glassBg(cs) && (cs.backdropFilter || cs.webkitBackdropFilter || "").includes("blur(24px)"),
      glass: (el) => el ? window.__T.glassStyle(getComputedStyle(el)) : null,
      listCount: () => document.querySelectorAll("#site-list li[data-id]").length,
      waitFor: async (fn, ms = 1200) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return true; await new Promise((r) => setTimeout(r, 25)); } return !!fn(); },
    };`,
  });
  const setMotion = (value) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });
  const setMobile = (width, height) => width
    ? send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true })
    : send("Emulation.clearDeviceMetricsOverride");
  // 默认按「减少动态」跑，地图跳转为同步瞬移，既有断言时序保持确定；A4 动效用例内临时切回 no-preference
  await setMotion("reduce");

  const waitReady = async () => {
    for (let i = 0; i < 80; i++) {
      await sleep(200);
      try {
        const ready = await ev(`(() => { const l = document.getElementById("loading"); return !!(l && l.classList.contains("hidden") && (__T.listCount() > 0 || document.querySelector("#site-list li.list-empty"))); })()`);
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
    return { opts, value: el.value, meta: __T.meta(), li: __T.listCount(), stats: document.getElementById("stats").textContent };
  })()`);
  check(`options count = 1+${provinceNames.size}`, s1.opts.length === provinceNames.size + 1, String(s1.opts.length));
  check("first option 全部省份", s1.opts[0][0] === "" && s1.opts[0][1] === "全部省份", s1.opts[0][1]);
  check(
    `second option ${firstProvince} (${provCount(firstProvince)})`,
    s1.opts[1][0] === firstProvince && s1.opts[1][1] === `${firstProvince} (${provCount(firstProvince)})`,
    s1.opts[1][1]
  );
  check(
    `四川 label ${sichuanTotal} in all mode`,
    s1.opts.some((o) => o[0] === "四川省" && o[1] === `四川省 (${sichuanTotal})`),
    String(s1.opts.find((o) => o[0] === "四川省")?.[1])
  );
  const optNames = s1.opts.slice(1).map((o) => o[0]);
  check("province options sorted alphabetically", optNames.every((n, i) => i === 0 || String(optNames[i - 1]).localeCompare(String(n), "zh") <= 0), optNames.join(","));
  check("initial meta", s1.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, s1.meta);
  check(`initial list = ${TOTAL}`, s1.li === TOTAL, String(s1.li));
  check("initial stats", s1.stats === `v0.3 · ${TOTAL} 个点位 · 数据持续核实中`, s1.stats);

  // 2. select 河南省
  await ev(`(() => { __T.setSelect("province-filter", "河南省"); return true; })()`);
  await sleep(120);
  const s2 = await ev(`(() => {
    const vis = allFeatures.filter(it => it.layer._visible);
    const b = map.getBounds();
    return {
      param: __T.param("province"),
      meta: __T.meta(),
      li: __T.listCount(),
      visible: vis.length,
      allInProvince: vis.every(it => it.feature.properties.province === "河南省"),
      provinceTotal: allFeatures.filter(it => it.feature.properties.province === "河南省").length,
      bounds: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()],
      zoom: map.getZoom(),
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
    "map fitted to 河南 (province-level, maxZoom 7)",
    s2.zoom >= 5 && s2.zoom <= 7 && s2.bounds[0] < 32.5 && s2.bounds[2] > 35.5 && s2.bounds[1] < 111.5 && s2.bounds[3] > 115 &&
      s2.bounds[0] > 25 && s2.bounds[2] < 43 && s2.bounds[1] > 100 && s2.bounds[3] < 127,
    `${s2.zoom}|` + s2.bounds.map((n) => n.toFixed(2)).join(",")
  );

  // 3. 分级三态分段：只看核心 / 回到全部
  const henanTier1 = allData.filter((f) => f.properties.province === "河南省" && (Number(f.properties.tier) || 2) === 1).length;
  const s3 = await ev(`(() => {
    const btns = [...document.querySelectorAll("#tier-filter button")];
    const core = btns.find(b => b.dataset.tier === "1");
    core.click();
    const meta = __T.meta();
    const li = __T.listCount();
    const vis = allFeatures.filter(it => it.layer._visible);
    const state = { pressed: core.getAttribute("aria-pressed"), active: core.classList.contains("active"), allT1: vis.every(it => (Number(it.feature.properties.tier) || 2) === 1) };
    btns.find(b => b.dataset.tier === "all").click();
    return { meta, li, state, restored: __T.meta(), pinsAll: document.querySelectorAll(".site-icon .site-pin").length, pressedAll: btns.find(b => b.dataset.tier === "all").getAttribute("aria-pressed") };
  })()`);
  check("tier 核心 only keeps 河南 prefix & /total", s3.state.pressed === "true" && s3.state.active && s3.state.allT1 && s3.meta === `河南省 · 显示 ${henanTier1} / ${henanTotal} 个点位` && s3.li === henanTier1 && henanTier1 > 0 && henanTier1 < henanTotal, `${s3.meta} li=${s3.li}`);
  check("tier 全部 restores both tiers & all pins", s3.restored === `河南省 · 显示 ${henanTotal} / ${henanTotal} 个点位` && s3.pinsAll === henanTotal && s3.pressedAll === "true", `${s3.restored} pins=${s3.pinsAll}`);

  // 4. reload preserves province
  await send("Page.reload");
  await sleep(500);
  await waitReady();
  const s4 = await ev(`({ value: document.getElementById("province-filter").value, meta: __T.meta(), li: __T.listCount() })`);
  check("reload keeps 河南", s4.value === "河南省" && s4.meta.startsWith("河南省 · ") && s4.li === henanTotal, `${s4.value} | ${s4.meta} | ${s4.li}`);

  // 5. invalid province
  await nav(BASE + "?province=" + encodeURIComponent("火星省"));
  const s5 = await ev(`({ value: document.getElementById("province-filter").value, meta: __T.meta(), param: __T.param("province"), li: __T.listCount() })`);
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
    const expOrder = Object.keys(provTomb).sort((a, b) => a.localeCompare(b, "zh"));
    const expOptList = [["", "全部省份"], ...expOrder.map(n => [n, n + " (" + provTomb[n] + ")"])];
    const optsMatch = JSON.stringify(optList) === JSON.stringify(expOptList);
    const expMeta = prov + " · " + tombs.length + " 座 · 核心 " + tiers[1] + " · 区域核心 " + tiers[2];
    const expStats = prov + " · 名人墓 " + tombs.length + " 座 · 魏 " + fc.wei + " / 蜀 " + fc.shu + " / 吴 " + fc.wu;
    return {
      theme: document.body.classList.contains("theme-tombs"),
      value: document.getElementById("province-filter").value,
      meta: __T.meta(),
      li: __T.listCount(),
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
    __T.setSelect("province-filter", "四川省");
    const tombs = allFeatures.filter(it => it.isTomb && it.feature.properties.province === "四川省");
    const fc = { wei: 0, shu: 0, wu: 0, other: 0 };
    tombs.forEach(it => { fc[factionOf(it.feature.properties)] += 1; });
    return {
      hash: location.hash, param: __T.param("province"),
      meta: __T.meta(), theme: document.body.classList.contains("theme-tombs"),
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
    const el = __T.setSelect("province-filter", "");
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
      param: __T.param("province"),
      meta: __T.meta(), tombTotal,
      themeMeta: document.getElementById("theme-meta").textContent,
      expThemeMeta: tombTotal + " 座 · 核心 " + (tiers[1] || 0) + " · 区域核心 " + (tiers[2] || 0),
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
        meta: __T.meta(),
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
    const h0 = history.length;
    __T.setSelect("province-filter", "河南省");
    const meta1 = __T.meta();
    __T.setSelect("province-filter", "湖北省");
    const meta2 = __T.meta();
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
      meta: __T.meta(),
      li: __T.listCount(),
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
      param: __T.param("year"),
      label: document.getElementById("year-label").textContent,
      sliderVal: document.getElementById("year-slider").value,
      meta: __T.meta(),
      li: __T.listCount(),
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
      param: __T.param("year"),
      label: document.getElementById("year-label").textContent,
      meta: __T.meta(),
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
      meta: __T.meta(),
      li: __T.listCount(),
      visible: vis.length,
      allIn: vis.every(it => it.feature.properties.province === "河南省"),
      prov: document.getElementById("province-filter").value,
      year: __T.param("year"),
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
    const btn = empty ? empty.querySelector("button[data-reset-filters]") : null;
    return {
      empty: empty ? empty.textContent : null,
      btn: btn ? btn.textContent.trim() : null,
      li: __T.listCount(),
      meta: __T.meta(),
    };
  })()`);
  check("empty year shows 该年无点位 + clear button", t6.empty.includes("该年无点位") && t6.btn === "清除筛选" && t6.li === 0 && t6.meta.includes("显示 0 / "), `${zeroCase.prov} ${zeroCase.y} | ${t6.meta}`);

  // 11.7 无效 year 回退 + 重载保留 + 滑杆 input 同步 URL（不增长历史）+ 清除
  await nav(BASE + "?year=999");
  const t7 = await ev(`({ param: __T.param("year"), label: document.getElementById("year-label").textContent, meta: __T.meta() })`);
  check("invalid year falls back & stripped", t7.param === null && t7.label === "全部年代" && t7.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, `${t7.param}|${t7.label}`);

  await nav(BASE + "?year=208");
  await send("Page.reload");
  await sleep(400);
  await waitReady();
  const t8a = await ev(`({ label: document.getElementById("year-label").textContent, param: __T.param("year"), meta: __T.meta() })`);
  check("reload keeps year=208", t8a.label === "公元 208 年" && t8a.param === "208" && t8a.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位`, `${t8a.label}|${t8a.meta}`);
  const t8 = await ev(`(async () => {
    const h0 = history.length;
    const s = document.getElementById("year-slider");
    s.value = "220"; s.dispatchEvent(new Event("input", { bubbles: true }));
    await __T.waitFor(() => __T.param("year") === "220" && document.getElementById("year-label").textContent === "公元 220 年" && __T.meta().startsWith("公元 220 年"), 1500);
    const after = { param: __T.param("year"), label: document.getElementById("year-label").textContent, meta: __T.meta(), hist: [h0, history.length] };
    document.getElementById("year-reset").click();
    return { after, reset: { param: __T.param("year"), label: document.getElementById("year-label").textContent, meta: __T.meta() } };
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
  const kongzi = peopleByName.get("孔子");

  // 12.1 默认态：更多筛选折叠；人物与事件选择器都在更多筛选内；时间线胶囊只含时间轴
  await nav(BASE);
  const q1 = await ev(`(() => {
    const more = {
      collapsed: document.getElementById("more-filters").classList.contains("collapsed"),
      expanded: document.getElementById("more-filters-toggle").getAttribute("aria-expanded"),
      panelHidden: getComputedStyle(document.getElementById("more-filters-panel")).display === "none",
      summaryHidden: document.getElementById("more-filters-summary").hidden,
      countHidden: document.getElementById("more-filters-count").hidden,
    };
    document.body.classList.remove("data-ready");
    const initHiding = [".list-meta-row", ".list-tools", ".filter-chips", "#site-list"].every((sel) => getComputedStyle(document.querySelector(sel)).display === "none");
    document.body.classList.add("data-ready");
    const out = {
      peopleOptions: document.querySelectorAll("#people-list .people-option").length,
      peopleAlpha: (() => { const ns = [...document.querySelectorAll("#people-list .people-option .po-name")].map(e => e.textContent); return ns.length > 0 && ns.every((n, i) => i === 0 || String(ns[i - 1]).localeCompare(String(n), "zh") <= 0); })(),
      menuHidden: document.getElementById("people-list").hidden,
      searchType: document.getElementById("person-search").type,
      hasListAttr: document.getElementById("person-search").hasAttribute("list"),
      eventOptions: document.querySelectorAll("#event-list .people-option").length,
      eventPlaceholder: document.getElementById("event-search").placeholder,
      eventInSidebar: !!document.querySelector("#sidebar #events-line #event-picker"),
      eventInMoreFilters: document.getElementById("more-filters-panel").contains(document.getElementById("event-picker")),
      linesTitle: document.querySelector("#storylines .timeline-title")?.textContent || "",
      personAfterCategory: (document.getElementById("category-picker").compareDocumentPosition(document.getElementById("person-picker")) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      timelineTabs: document.querySelectorAll(".timeline-tabs, .timeline-tab").length,
      label: document.getElementById("person-label").textContent,
      labelHidden: document.getElementById("person-label").hidden,
      chipPreset: !!document.getElementById("people-chips"),
      personLineBox: !!document.getElementById("person-line"),
      resetHidden: document.getElementById("person-reset").hidden,
      resetDisplay: getComputedStyle(document.getElementById("person-reset")).display,
      eventClearHidden: document.getElementById("event-clear").hidden,
      eventLabelHidden: document.getElementById("event-label").hidden,
      more,
      initHiding,
      evCap: {
        inTimeline: document.getElementById("timeline").contains(document.getElementById("timeline-toggle")),
        label: document.querySelector("#timeline-toggle .capsule-label").textContent,
        value: document.getElementById("capsule-value").textContent,
        expanded: document.getElementById("timeline-toggle").getAttribute("aria-expanded"),
        panelShown: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
        title: document.querySelector("#timeline-panel .timeline-title")?.textContent || "",
        body: !!document.querySelector("#timeline-panel .timeline-body"),
        tabs: document.querySelectorAll(".timeline-tabs").length,
        yearResetHidden: document.getElementById("year-reset").hidden,
        eventResetHidden: document.getElementById("event-reset").hidden,
        capsuleClears: document.querySelectorAll(".timeline-capsule-clear").length,
      },
    };
    const toggle = document.getElementById("more-filters-toggle");
    toggle.click();
    out.opened = {
      collapsed: document.getElementById("more-filters").classList.contains("collapsed"),
      expanded: toggle.getAttribute("aria-expanded"),
      panelShown: getComputedStyle(document.getElementById("more-filters-panel")).display !== "none",
    };
    return out;
  })()`);
  check(`storylines default: no person, no 人物线 heading, person picker under category, more-filters collapsed default & expands on click, list area hidden before data-ready`, q1.labelHidden === true && q1.label === "" && q1.resetHidden === true && q1.resetDisplay === "none" && q1.linesTitle === "" && q1.personAfterCategory && q1.more.collapsed && q1.more.expanded === "false" && q1.more.panelHidden && q1.more.summaryHidden && q1.more.countHidden && q1.initHiding && !q1.opened.collapsed && q1.opened.expanded === "true" && q1.opened.panelShown && q1.eventInSidebar && q1.eventInMoreFilters && q1.timelineTabs === 0, `${q1.label}|${q1.linesTitle}|${q1.personAfterCategory}|${JSON.stringify({ more: q1.more, opened: q1.opened, ev: [q1.eventInSidebar, q1.eventInMoreFilters, q1.timelineTabs], initHiding: q1.initHiding })}`);
  check("no preset people chips & no separate person-line box (dropdown only)", !q1.chipPreset && !q1.personLineBox, `${q1.chipPreset}|${q1.personLineBox}`);
  check(`people dropdown options = ${peopleData.length} (custom list, alphabetical, no native datalist)`, q1.peopleOptions === peopleData.length && q1.peopleAlpha && q1.menuHidden === true && q1.searchType === "text" && !q1.hasListAttr, `${q1.peopleOptions}|alpha=${q1.peopleAlpha}|${q1.searchType}|${q1.hasListAttr}`);
  check(`events picker inside more-filters lists all ${eventsData.length} events; placeholder reads 请选择事件`, q1.eventOptions === eventsData.length && q1.eventPlaceholder === "请选择事件", `${q1.eventOptions}|${q1.eventPlaceholder}`);
  check(`unified timeline capsule at bottom bar shows all years only (no event line/count), panel closed`, q1.evCap.inTimeline && q1.evCap.label === "时间线" && q1.evCap.value === "全部年代" && q1.evCap.expanded === "false" && !q1.evCap.panelShown && q1.evCap.tabs === 0 && q1.evCap.title === "时间轴" && q1.evCap.body, JSON.stringify(q1.evCap));
  check("timeline reset buttons & event picker clear hidden by default, no capsule clear buttons", q1.evCap.yearResetHidden && q1.evCap.eventResetHidden && q1.evCap.capsuleClears === 0 && q1.eventClearHidden && q1.eventLabelHidden, JSON.stringify({ ...q1.evCap, ec: q1.eventClearHidden, el: q1.eventLabelHidden }));

  // 12.1b 人物下拉：点开菜单、输入过滤、点选、键盘上下选中、清除 × 与箭头都在输入框右侧
  const q1b = await ev(`(() => {
    const inp = document.getElementById("person-search");
    const menu = document.getElementById("people-list");
    const chev = document.getElementById("person-chevron");
    const clear = document.getElementById("person-reset");
    const picker = document.getElementById("person-picker");
    const ir = inp.getBoundingClientRect();
    chev.click();
    const mr = menu.getBoundingClientRect();
    const opened = { hidden: menu.hidden, expanded: chev.getAttribute("aria-expanded"), below: mr.top >= ir.bottom - 1 && Math.abs(mr.left - ir.left) <= 1 && Math.abs(mr.width - ir.width) <= 1, inPicker: picker.contains(menu), count: menu.querySelectorAll(".people-option").length };
    inp.value = "诸"; inp.dispatchEvent(new Event("input", { bubbles: true }));
    const filtered = { names: [...menu.querySelectorAll(".people-option .po-name")].map(e => e.textContent), count: menu.querySelectorAll(".people-option").length };
    inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true }));
    const allCount = menu.querySelectorAll(".people-option").length;
    [...menu.querySelectorAll(".people-option")].find(b => b.dataset.person === "诸葛亮").click();
    const sel = { param: __T.param("person"), val: inp.value, label: document.getElementById("person-label").textContent, labelHidden: document.getElementById("person-label").hidden, menuHidden: menu.hidden, chevExpanded: chev.getAttribute("aria-expanded"), clearHidden: clear.hidden };
    const ar = inp.getBoundingClientRect();
    const cr = clear.getBoundingClientRect();
    const vr = chev.getBoundingClientRect();
    const geom = { clearInInput: cr.left > ar.left && cr.right <= ar.right && cr.right <= vr.left + 1 && vr.right <= ar.right + 1 && Math.abs((cr.top + cr.bottom) / 2 - (vr.top + vr.bottom) / 2) <= 1 };
    inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const kbName = menu.querySelector(".people-option.kb .po-name")?.textContent || "";
    inp.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const kbSel = { param: __T.param("person"), val: inp.value, menuHidden: menu.hidden, kbName };
    return { opened, filtered, allCount, sel, geom, kbSel };
  })()`);
  const zglCountP = peopleByName.get("诸葛亮").count;
  check("person picker opens dropdown menu under input (not a side list)", q1b.opened.hidden === false && q1b.opened.expanded === "true" && q1b.opened.below && q1b.opened.inPicker && q1b.opened.count === peopleData.length, JSON.stringify(q1b.opened));
  check("typing filters dropdown (诸 → 诸葛亮)", q1b.filtered.count >= 1 && q1b.filtered.names.includes("诸葛亮") && q1b.filtered.count === q1b.filtered.names.length && q1b.allCount === peopleData.length, JSON.stringify(q1b.filtered));
  check("dropdown option click selects 诸葛亮 & closes menu", q1b.sel.param === "诸葛亮" && q1b.sel.val === "诸葛亮" && q1b.sel.label === `诸葛亮 · ${zglCountP} 个点位` && q1b.sel.labelHidden === false && q1b.sel.menuHidden === true && q1b.sel.chevExpanded === "false" && q1b.sel.clearHidden === false, JSON.stringify(q1b.sel));
  check("picker clear × & chevron sit inside input right side", q1b.geom.clearInInput, JSON.stringify(q1b.geom));
  check("keyboard ArrowDown+Enter selects first alphabetical option", q1b.kbSel.kbName.length > 0 && q1b.kbSel.param === q1b.kbSel.kbName && q1b.kbSel.val === q1b.kbSel.kbName && q1b.kbSel.menuHidden === true, JSON.stringify(q1b.kbSel));

  // 12.1c 选中后点箭头：输入框获焦但不全选（光标落在末尾），打字仍可过滤；只读排序下拉同样不触发选择
  await nav(BASE + "?person=" + encodeURIComponent("曹操"));
  const q1c = await ev(`(() => {
    document.getElementById("more-filters-toggle").click();
    const inp = document.getElementById("person-search");
    const menu = document.getElementById("people-list");
    const chev = document.getElementById("person-chevron");
    chev.click();
    const focused = document.activeElement === inp;
    const noSelect = inp.value === "曹操" && inp.selectionStart === inp.selectionEnd && inp.selectionStart === inp.value.length;
    inp.value = "诸"; inp.dispatchEvent(new Event("input", { bubbles: true }));
    const names = [...menu.querySelectorAll(".people-option .po-name")].map(e => e.textContent);
    const sortInp = document.getElementById("sort-display");
    document.getElementById("sort-chevron").click();
    const sortNoSelect = document.activeElement === sortInp && sortInp.selectionStart === sortInp.selectionEnd && sortInp.selectionStart === sortInp.value.length && !document.getElementById("sort-list").hidden;
    document.getElementById("sort-chevron").click();
    return { focused, noSelect, names, count: names.length, sortNoSelect };
  })()`);
  check("chevron opens & focuses input at caret end without selecting text; typing filters; readonly sort picker same", q1c.focused && q1c.noSelect && q1c.count >= 1 && q1c.names.includes("诸葛亮") && !q1c.names.includes("曹操") && q1c.sortNoSelect, JSON.stringify(q1c));

  // 12.1d 搜索框 + 省份/类别选择器：与人物线选择框等高、叠加各占一行、原生 select 隐藏、清除 ×
  await nav(BASE);
  const q1d = await ev(`(() => {
    document.getElementById("more-filters-toggle").click();
    const s = document.getElementById("search");
    const sc = document.getElementById("search-clear");
    const pd = document.getElementById("province-display");
    const cd = document.getElementById("category-display");
    const ps = document.getElementById("province-filter");
    const h = (el) => Math.round(el.getBoundingClientRect().height);
    const pr = document.getElementById("province-picker").getBoundingClientRect();
    const cr = document.getElementById("category-picker").getBoundingClientRect();
    const labels = [...document.querySelectorAll("#more-filters-panel .filter-label")].map(e => e.textContent.trim());
    const labelRows = [...document.querySelectorAll("#more-filters-panel .filter-field")].map(f => {
      const l = f.querySelector(".filter-label").getBoundingClientRect();
      const p = f.querySelector(".person-picker").getBoundingClientRect();
      return { sameRow: Math.abs((l.top + l.height / 2) - (p.top + p.height / 2)) <= 2 && l.right <= p.left };
    });
    const pickerShadow = [pd, cd, document.getElementById("person-search"), document.getElementById("event-search")].map(el => getComputedStyle(el).boxShadow);
    const placeholders = [pd, cd, document.getElementById("person-search"), document.getElementById("event-search")].map(el => el.placeholder);
    const before = {
      type: s.type,
      heights: [h(s), h(document.getElementById("person-search")), h(pd), h(cd)],
      stacked: cr.top >= pr.bottom && Math.abs(pr.left - cr.left) <= 1 && Math.abs(pr.width - cr.width) <= 1 && pr.width > 100,
      labels,
      labelsInline: labelRows.length === 4 && labelRows.every(x => x.sameRow),
      placeholders,
      noShadow: pickerShadow.every(x => x === "none"),
      nativeHidden: h(ps) <= 1 && getComputedStyle(ps).opacity === "0",
      clearDisplay: getComputedStyle(sc).display,
      provClearDisplay: getComputedStyle(document.getElementById("province-clear")).display,
    };
    s.value = "武侯"; s.dispatchEvent(new Event("input", { bubbles: true }));
    const typed = { clearDisplay: getComputedStyle(sc).display, li: __T.listCount() };
    sc.click();
    const cleared = { val: s.value, li: __T.listCount(), clearDisplay: getComputedStyle(sc).display };
    return { before, typed, cleared };
  })()`);
  check("search & province/category pickers equal height (32px), inline labels 省份/类别/人物/事件, placeholders 请选择…, stacked one per row, no input shadow, native selects hidden", q1d.before.type === "text" && q1d.before.heights.every((x) => x === q1d.before.heights[0]) && q1d.before.heights[0] === 32 && q1d.before.stacked && q1d.before.labels.join("|") === "省份|类别|人物|事件" && q1d.before.labelsInline && q1d.before.placeholders.join("|") === "请选择省份|请选择类别|请选择人物|请选择事件" && q1d.before.noShadow && q1d.before.nativeHidden, JSON.stringify(q1d.before));
  check("search clear × shows when typing, clears text & restores list", q1d.before.clearDisplay === "none" && q1d.typed.clearDisplay !== "none" && q1d.typed.li < TOTAL && q1d.cleared.val === "" && q1d.cleared.li === TOTAL && q1d.cleared.clearDisplay === "none", JSON.stringify({ typed: q1d.typed, cleared: q1d.cleared }));

  // 12.1e 省份/类别下拉：菜单在输入框下方、数据字母序、可搜索、可清除、选中态同人物线
  const q1e = await ev(`(async () => {
    const disp = document.getElementById("province-display");
    const menu = document.getElementById("province-list");
    const chev = document.getElementById("province-chevron");
    const clear = document.getElementById("province-clear");
    const sel = document.getElementById("province-filter");
    const ir = disp.getBoundingClientRect();
    chev.click();
    await new Promise(r => setTimeout(r, 160));
    const mr = menu.getBoundingClientRect();
    const names = [...menu.querySelectorAll(".people-option .po-name")].map(e => e.textContent);
    const rest = names.slice(1);
    const opened = { hidden: menu.hidden, expanded: chev.getAttribute("aria-expanded"), below: mr.top >= ir.bottom - 1 && Math.abs(mr.left - ir.left) <= 1 && Math.abs(mr.width - ir.width) <= 1, count: names.length, first: names[0], alpha: rest.every((n, i) => i === 0 || String(rest[i - 1]).localeCompare(String(n), "zh") <= 0), openBorder: getComputedStyle(disp).borderTopColor, openShadow: getComputedStyle(disp).boxShadow };
    disp.value = "河"; disp.dispatchEvent(new Event("input", { bubbles: true }));
    const filtered = [...menu.querySelectorAll(".people-option .po-name")].map(e => e.textContent);
    [...menu.querySelectorAll(".people-option")].find(b => b.querySelector(".po-name").textContent === "河南省").click();
    const picked = { selVal: sel.value, dispVal: disp.value, menuHidden: menu.hidden, clearDisplay: getComputedStyle(clear).display, param: __T.param("province"), meta: __T.meta(), li: __T.listCount() };
    chev.click();
    const activeRow = menu.querySelector(".people-option.active .po-name")?.textContent || null;
    const ar = menu.querySelector(".people-option.active")?.getBoundingClientRect();
    const mr2 = menu.getBoundingClientRect();
    const activeInView = !!ar && ar.top >= mr2.top - 1 && ar.bottom <= mr2.bottom + 1;
    disp.value = ""; disp.dispatchEvent(new Event("input", { bubbles: true }));
    clear.click();
    const cleared = { selVal: sel.value, dispVal: disp.value, clearDisplay: getComputedStyle(clear).display, param: __T.param("province"), meta: __T.meta() };
    document.getElementById("category-chevron").click();
    const catNames = [...document.getElementById("category-list").querySelectorAll(".people-option .po-name")].map(e => e.textContent);
    const catRest = catNames.slice(1);
    return { opened, filtered, picked, activeRow, activeInView, cleared, cat: { first: catNames[0], count: catNames.length, alpha: catRest.every((n, i) => i === 0 || String(catRest[i - 1]).localeCompare(String(n), "zh") <= 0), menuBelow: document.getElementById("category-list").getBoundingClientRect().top >= document.getElementById("category-display").getBoundingClientRect().bottom - 1 } };
  })()`);
  check("province picker opens menu below input with alphabetic options under 全部省份, open state = red border only (no shadow)", q1e.opened.hidden === false && q1e.opened.expanded === "true" && q1e.opened.below && q1e.opened.first === "全部省份" && q1e.opened.count === provinceNames.size + 1 && q1e.opened.alpha && q1e.opened.openBorder === "rgb(178, 58, 46)" && q1e.opened.openShadow === "none", JSON.stringify(q1e.opened));
  check("province search filters (河 → includes 河南省)", q1e.filtered.length >= 1 && q1e.filtered.includes("河南省") && q1e.filtered.every((n) => n.includes("河")), JSON.stringify(q1e.filtered));
  check("province option click selects: hidden select, display, URL, list & clear ×", q1e.picked.selVal === "河南省" && q1e.picked.dispVal === "河南省" && q1e.picked.menuHidden === true && q1e.picked.clearDisplay !== "none" && q1e.picked.param === "河南省" && q1e.picked.meta === `河南省 · 显示 ${henanTotal} / ${henanTotal} 个点位` && q1e.picked.li === henanTotal, JSON.stringify(q1e.picked));
  check("reopened province menu highlights active option & scrolls it into view", q1e.activeRow === "河南省" && q1e.activeInView, `${q1e.activeRow}|inView=${q1e.activeInView}`);
  check("province clear × resets filter, placeholder & URL", q1e.cleared.selVal === "" && q1e.cleared.dispVal === "" && q1e.cleared.clearDisplay === "none" && q1e.cleared.param === null && q1e.cleared.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, JSON.stringify(q1e.cleared));
  check("category picker menu below input, 全部类别 first & alphabetic", q1e.cat.first === "全部类别" && q1e.cat.count >= 2 && q1e.cat.alpha && q1e.cat.menuBelow, JSON.stringify(q1e.cat));

  // 12.1f 分级展示统一（B）：三态分段按钮 + 核心红实心 / 区域核心红空心同尺寸 + 徽标/图例/主题文案
  await nav(BASE);
  const q1f = await ev(`(() => {
    map.setView([34.5, 110.5], 8, { animate: false });
    renderMarkers();
    const labels = [...document.querySelectorAll("#tier-filter button")].map(b => b.textContent.trim());
    const pinsAll = [...document.querySelectorAll(".site-icon .site-pin")];
    const t1 = pinsAll.filter(p => p.classList.contains("t1") && !p.classList.contains("approx"));
    const t2 = pinsAll.filter(p => p.classList.contains("t2") && !p.classList.contains("approx"));
    const approx = pinsAll.filter(p => p.classList.contains("approx"));
    const a1 = t1[0] ? getComputedStyle(t1[0], "::after") : null;
    const a2 = t2[0] ? getComputedStyle(t2[0], "::after") : null;
    const legend = document.getElementById("legend").textContent;
    const themeLegend = document.getElementById("theme-legend").textContent;
    const lead = document.querySelector(".theme-lead").textContent;
    const r1 = t1[0] ? t1[0].getBoundingClientRect() : null;
    const r2 = t2[0] ? t2[0].getBoundingClientRect() : null;
    const box1 = t1[0]?.closest(".site-icon")?.getBoundingClientRect();
    const box2 = t2[0]?.closest(".site-icon")?.getBoundingClientRect();
    return {
      labels,
      pins: { total: pinsAll.length, t1: t1.length, t2: t2.length, approx: approx.length },
      coreSolid: !!a1 && (a1.content === "none" || a1.display === "none"),
      regionHollow: !!a2 && a2.content !== "none" && a2.backgroundColor === "rgb(255, 255, 255)" && parseFloat(a2.width) >= 4,
      sameSize: !!r1 && !!r2 && Math.abs(r1.width - r2.width) <= 0.5 && Math.abs(r1.height - r2.height) <= 0.5,
      sameBox: !!box1 && !!box2 && Math.abs(box1.width - box2.width) <= 0.5 && Math.abs(box1.height - box2.height) <= 0.5,
      legend: { core: legend.includes("核心 · 全国招牌"), region: legend.includes("区域核心 · 考据党专程"), note: legend.includes("红色实心点") && legend.includes("红色空心点") },
      themeLegend: themeLegend.includes("大碑为核心，小碑为区域核心"),
      lead: lead.includes("核心墓以朱线标出"),
      tierNames: [TIER_NAMES[1], TIER_NAMES[2]],
    };
  })()`);
  check("tier segmented buttons: 全部 / 核心 / 区域核心", q1f.labels.join("|") === "全部|核心|区域核心", q1f.labels.join("|"));
  check("map pins: 核心 solid red, 区域核心 red hollow, same size & marker box, approx dashed", q1f.pins.total === TOTAL && q1f.pins.t1 > 0 && q1f.pins.t2 > 0 && q1f.pins.t1 + q1f.pins.t2 + q1f.pins.approx === TOTAL && q1f.coreSolid && q1f.regionHollow && q1f.sameSize && q1f.sameBox, JSON.stringify({ pins: q1f.pins, coreSolid: q1f.coreSolid, regionHollow: q1f.regionHollow, sameSize: q1f.sameSize, sameBox: q1f.sameBox }));
  check("tier wording unified: TIER_NAMES, legends & theme lead", q1f.tierNames.join("|") === "核心|区域核心" && q1f.legend.core && q1f.legend.region && q1f.legend.note && q1f.themeLegend && q1f.lead, JSON.stringify(q1f));

  // 12.1g 三个下拉框点输入框：第一次展开，再点一次收起并失焦（去掉聚焦红框）
  const q1g = await ev(`(() => {
    if (document.getElementById("more-filters").classList.contains("collapsed")) document.getElementById("more-filters-toggle").click();
    const seq = (inp) => { inp.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); inp.click(); };
    const res = {};
    for (const [key, inpId, menuId] of [["person", "person-search", "people-list"], ["province", "province-display", "province-list"], ["category", "category-display", "category-list"]]) {
      const inp = document.getElementById(inpId);
      const menu = document.getElementById(menuId);
      seq(inp);
      const first = menu.hidden === false;
      inp.focus();
      seq(inp);
      const second = menu.hidden === true && document.activeElement !== inp;
      res[key] = { first, second };
    }
    return res;
  })()`);
  check("clicking picker input opens menu, clicking again collapses it & blurs (no lingering focus ring)", q1g.person.first && q1g.person.second && q1g.province.first && q1g.province.second && q1g.category.first && q1g.category.second, JSON.stringify(q1g));

  // 12.1h 版权/纠错文案移至顶栏右上角（统计与 GitHub 下方），侧栏不再有 footer
  const q1h = await ev(`(() => {
    const topbar = document.getElementById("topbar");
    const foot = topbar.querySelector(".topbar-foot");
    const repo = topbar.querySelector(".repo-link");
    const stats = document.getElementById("stats");
    const fr = foot ? foot.getBoundingClientRect() : null;
    const rr = repo.getBoundingClientRect();
    const sr = stats.getBoundingClientRect();
    const tb = topbar.getBoundingClientRect();
    return {
      inTopbar: !!foot && topbar.contains(foot) && !document.querySelector("#sidebar .side-foot") && !document.querySelector("#sidebar footer"),
      text: foot ? foot.textContent.replace(/\\s+/g, " ").trim() : "",
      below: !!fr && fr.top >= Math.max(rr.bottom, sr.bottom) - 1 && fr.bottom <= tb.bottom + 1,
      rightAligned: !!fr && Math.abs(fr.right - tb.right) <= 24,
      links: foot ? foot.querySelectorAll("a").length : 0,
      sizes: [stats, repo, foot].map((el) => (el ? getComputedStyle(el).fontSize : null)),
    };
  })()`);
  check("credit/correction footer moved under top-right stats/GitHub (not in sidebar), top-right texts share one font size", q1h.inTopbar && q1h.text.includes("CC BY-SA 4.0") && q1h.text.includes("报错 / 纠错") && q1h.text.includes("sanguo-atlas") && q1h.text.includes("数据与口径说明") && q1h.below && q1h.rightAligned && q1h.links === 2 && q1h.sizes.every((s) => s === "12px"), JSON.stringify(q1h));

  // 12.2 ?person=关羽：过滤 / 主列表按名称字母序（标准点位行样式）/ 控件状态
  await nav(BASE + "?person=" + encodeURIComponent("关羽"));
  const q2 = await ev(`(() => {
    const want = new Set(${JSON.stringify(guanyu.site_ids)});
    const vis = allFeatures.filter(it => it.layer._visible);
    const rows = [...document.querySelectorAll("#site-list li[data-id]")];
    const first = rows[0];
    const names = rows.map(r => r.querySelector(".item-name").textContent);
    return {
      param: __T.param("person"),
      label: document.getElementById("person-label").textContent,
      meta: __T.meta(),
      li: rows.length,
      visible: vis.length,
      allIn: vis.every(it => want.has(it.feature.properties.id)),
      rowIds: rows.map(r => r.dataset.id),
      alphabetical: names.every((n, i) => i === 0 || String(names[i - 1]).localeCompare(String(n), "zh") <= 0),
      rowStyled: !!first && !!first.querySelector(".item-head .dot") && !!first.querySelector(".item-head .item-name") && !first.querySelector(".item-head .badge") && !!first.querySelector(".item-sub .badge") && !!first.querySelector(".item-sub"),
      subTierBadges: rows.map(r => {
        const dot = r.querySelector(".item-head .dot");
        const tier = dot && dot.className.includes("t1") ? 1 : 2;
        const sub = r.querySelector(".item-sub");
        const badges = sub ? [...sub.querySelectorAll(".badge")] : [];
        const b = badges[0] || null;
        const cat = badges[1] || null;
        return {
          id: r.dataset.id, tier, cls: b ? b.className : "", text: b ? b.textContent : "",
          beforeText: !!(b && sub.firstElementChild === b),
          badgeCount: badges.length,
          catCls: cat ? cat.className : "", catText: cat ? cat.textContent : "",
        };
      }),
      resetHidden: document.getElementById("person-reset").hidden,
      searchVal: document.getElementById("person-search").value,
      moreSummary: document.getElementById("more-filters-summary").textContent,
      moreCount: document.getElementById("more-filters-count").textContent,
      moreCountHidden: document.getElementById("more-filters-count").hidden,
      moreCollapsed: document.getElementById("more-filters").classList.contains("collapsed"),
    };
  })()`);
  check("?person=关羽 url/label/reset/search", q2.param === "关羽" && q2.label === `关羽 · ${gyCount} 个点位` && q2.resetHidden === false && q2.searchVal === "关羽", `${q2.param}|${q2.label}`);
  check("more-filters summary & count show active person while collapsed", q2.moreSummary === "关羽" && q2.moreCount === "1" && !q2.moreCountHidden && q2.moreCollapsed, JSON.stringify({ summary: q2.moreSummary, count: q2.moreCount, hidden: q2.moreCountHidden, collapsed: q2.moreCollapsed }));
  check(`?person=关羽 filter = ${gyCount}`, q2.meta === `关羽 · 显示 ${gyCount} / ${gyCount} 个点位` && q2.li === gyCount && q2.visible === gyCount && q2.allIn, `${q2.meta}|li=${q2.li}`);
  check(`person list rows = ${gyCount} alphabetical in standard site-row style`, q2.rowIds.length === gyCount && q2.rowIds.every((id) => guanyu.site_ids.includes(id)) && q2.alphabetical && q2.rowStyled, `rows=${q2.rowIds.length}|alpha=${q2.alphabetical}`);
  const subBadgeOk = q2.subTierBadges.length === gyCount && q2.subTierBadges.every((b) => {
    const f = allData.find((x) => x.properties.id === b.id);
    const p = f ? f.properties : {};
    const cat = p.category || "";
    const approx = p.coord_status === "无法核实" || p.coord_status === "待复核";
    const firstOk = approx
      ? (b.cls.includes("approx") && b.text === "示意点")
      : (b.tier === 1 ? (b.cls.includes("tier1") && b.text === "核心") : (b.cls.includes("tier2") && b.text === "区域核心"));
    return firstOk && b.beforeText && b.badgeCount === 2 && b.catCls === "badge" && b.catText === cat;
  });
  check("name row drops badges; sub-line starts with tier badge (示意点 replaces tier for approx points) + category matching data", q2.rowStyled && subBadgeOk, JSON.stringify(q2.subTierBadges.slice(0, 5)));

  // 12.3 人物 + 年份叠加
  await nav(BASE + "?person=" + encodeURIComponent("关羽") + "&year=208");
  const q3 = await ev(`(() => {
    const want = new Set(${JSON.stringify(guanyu.site_ids)});
    const vis = allFeatures.filter(it => it.layer._visible);
    return {
      meta: __T.meta(),
      li: __T.listCount(),
      visible: vis.length,
      allIn: vis.every(it => { const p = it.feature.properties; return want.has(p.id) && p.year_start != null && p.year_start <= 208 && 208 <= p.year_end; }),
      param: __T.param("person"),
    };
  })()`);
  check("person+year stack (关羽 208)", q3.param === "关羽" && q3.meta === `公元 208 年 · 关羽 · 显示 ${gy208} / ${gyCount} 个点位` && q3.li === gy208 && q3.visible === gy208 && q3.allIn, `${q3.meta}|li=${q3.li}`);

  // 12.4 人物 + 省份叠加
  await nav(BASE + "?person=" + encodeURIComponent("关羽") + "&province=" + encodeURIComponent("河南省"));
  const q4 = await ev(`(() => {
    const want = new Set(${JSON.stringify(guanyu.site_ids)});
    const vis = allFeatures.filter(it => it.layer._visible);
    return {
      meta: __T.meta(),
      visible: vis.length,
      allIn: vis.every(it => want.has(it.feature.properties.id) && it.feature.properties.province === "河南省"),
      prov: document.getElementById("province-filter").value,
      moreSummary: document.getElementById("more-filters-summary").textContent,
      moreCount: document.getElementById("more-filters-count").textContent,
    };
  })()`);
  check("person+province stack (关羽 河南)", q4.prov === "河南省" && gyHenan > 0 && q4.meta === `关羽 · 河南省 · 显示 ${gyHenan} / ${gyHenan} 个点位` && q4.visible === gyHenan && q4.allIn && q4.moreSummary === "河南省 · 关羽" && q4.moreCount === "2", `${q4.meta}|vis=${q4.visible}|${q4.moreSummary}|${q4.moreCount}`);

  // 12.5 选中人物 → 主列表按名称字母序；点 × 清除后恢复全量字母序列表
  await nav(BASE);
  const q5 = await ev(`(() => {
    const inp = document.getElementById("person-search");
    inp.value = "诸葛亮"; inp.dispatchEvent(new Event("change", { bubbles: true }));
    const rows = [...document.querySelectorAll("#site-list li[data-id]")];
    const names = rows.map(r => r.querySelector(".item-name").textContent);
    const on = {
      param: __T.param("person"),
      meta: __T.meta(),
      ids: rows.map(li => li.dataset.id),
      alphabetical: names.every((n, i) => i === 0 || String(names[i - 1]).localeCompare(String(n), "zh") <= 0),
      label: document.getElementById("person-label").textContent,
      clearHidden: document.getElementById("person-reset").hidden,
      clearDisplay: getComputedStyle(document.getElementById("person-reset")).display,
    };
    document.getElementById("person-reset").click();
    const rows2 = [...document.querySelectorAll("#site-list li[data-id]")];
    const names2 = rows2.map(r => r.querySelector(".item-name").textContent);
    const off = {
      param: __T.param("person"),
      meta: __T.meta(),
      li: rows2.length,
      alphabetical: names2.every((n, i) => i === 0 || String(names2[i - 1]).localeCompare(String(n), "zh") <= 0),
      label: document.getElementById("person-label").textContent,
      labelHidden: document.getElementById("person-label").hidden,
      clearDisplay: getComputedStyle(document.getElementById("person-reset")).display,
    };
    return { on, off };
  })()`);
  const zglCount = peopleByName.get("诸葛亮").count;
  const zglIds = peopleByName.get("诸葛亮").site_ids;
  check("person selected: main list = person's points alphabetical in site-row style", q5.on.param === "诸葛亮" && q5.on.meta === `诸葛亮 · 显示 ${zglCount} / ${zglCount} 个点位` && q5.on.label === `诸葛亮 · ${zglCount} 个点位` && q5.on.clearHidden === false && q5.on.clearDisplay !== "none" && q5.on.ids.length === zglCount && q5.on.ids.every((id) => zglIds.includes(id)) && q5.on.alphabetical, `${q5.on.meta}|rows=${q5.on.ids.length}|alpha=${q5.on.alphabetical}`);
  check("clear × restores full list (alphabetical) & hides label", q5.off.param === null && q5.off.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && q5.off.li === TOTAL && q5.off.alphabetical && q5.off.labelHidden === true && q5.off.label === "" && q5.off.clearDisplay === "none", `${q5.off.param}|${q5.off.meta}|alpha=${q5.off.alphabetical}|${q5.off.clearDisplay}`);

  // 12.6 人物搜索框：有效值选中 / 无效值回退 / 清除按钮
  const q6 = await ev(`(() => {
    const inp = document.getElementById("person-search");
    inp.value = "刘备"; inp.dispatchEvent(new Event("change", { bubbles: true }));
    const on = { param: __T.param("person"), meta: __T.meta() };
    inp.value = "不存在的人"; inp.dispatchEvent(new Event("change", { bubbles: true }));
    const bad = { param: __T.param("person"), val: inp.value };
    document.getElementById("person-reset").click();
    const cleared = { param: __T.param("person"), meta: __T.meta(), label: document.getElementById("person-label").textContent, labelHidden: document.getElementById("person-label").hidden };
    return { on, bad, cleared };
  })()`);
  const lbCount = peopleByName.get("刘备").count;
  check("person search selects 刘备", q6.on.param === "刘备" && q6.on.meta === `刘备 · 显示 ${lbCount} / ${lbCount} 个点位`, q6.on.meta);
  check("person search invalid value reverts", q6.bad.param === "刘备" && q6.bad.val === "刘备", `${q6.bad.param}|${q6.bad.val}`);
  check("person reset clears to all", q6.cleared.param === null && q6.cleared.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && q6.cleared.labelHidden === true && q6.cleared.label === "", `${q6.cleared.param}|${q6.cleared.meta}`);

  // 12.7 事件线收进侧栏更多筛选：可搜索下拉按年份排序；选中跳年、更新胶囊与摘要；时间线面板不自动展开
  await nav(BASE);
  const chibiEv = eventsData.find((e) => e.event_id === "chibi-zhizhan");
  const chibiLabel = `${chibiEv.year} · ${chibiEv.name}`;
  const expectedEventLabels = eventsData.slice()
    .sort((a, b) => (a.year - b.year) || String(a.name || "").localeCompare(String(b.name || ""), "zh"))
    .map((e) => `${e.year} · ${e.name}`);
  const q7 = await ev(`(() => {
    const toggle = document.getElementById("more-filters-toggle");
    if (document.getElementById("more-filters").classList.contains("collapsed")) toggle.click();
    const inp = document.getElementById("event-search");
    const menu = document.getElementById("event-list");
    const chev = document.getElementById("event-chevron");
    const ir = inp.getBoundingClientRect();
    chev.click();
    const mr = menu.getBoundingClientRect();
    const opened = {
      hidden: menu.hidden,
      expanded: chev.getAttribute("aria-expanded"),
      below: mr.top >= ir.bottom - 1 && Math.abs(mr.left - ir.left) <= 1 && Math.abs(mr.width - ir.width) <= 1,
      count: menu.querySelectorAll(".people-option").length,
      names: [...menu.querySelectorAll(".people-option .po-name")].map(e => e.textContent),
    };
    inp.value = "赤壁"; inp.dispatchEvent(new Event("input", { bubbles: true }));
    const filtered = [...menu.querySelectorAll(".people-option .po-name")].map(e => e.textContent);
    inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true }));
    [...menu.querySelectorAll(".people-option")].find(b => b.textContent.includes(${JSON.stringify(chibiEv.name)})).click();
    const sel = {
      paramYear: __T.param("year"),
      paramEvent: __T.param("event"),
      yearLabel: document.getElementById("year-label").textContent,
      meta: __T.meta(),
      val: inp.value,
      clearHidden: document.getElementById("event-clear").hidden,
      menuHidden: menu.hidden,
      eventLabel: document.getElementById("event-label").textContent,
      eventLabelHidden: document.getElementById("event-label").hidden,
      summary: document.getElementById("more-filters-summary").textContent,
      summaryHidden: document.getElementById("more-filters-summary").hidden,
      count: document.getElementById("more-filters-count").textContent,
      capsule: document.getElementById("capsule-value").textContent,
      panelShown: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      sidebarCollapsed: document.body.classList.contains("sidebar-collapsed"),
      expandedEvents: [...document.querySelectorAll('#timeline-events .tl-event-btn[aria-expanded="true"]')].map(b => b.dataset.eventToggle),
      detail: !!document.querySelector("#timeline-events .tl-detail"),
      eventChip: document.querySelector('#filter-chips .filter-chip[data-chip="event"]')?.textContent || "",
      filterCount: document.getElementById("filter-count").hidden ? null : document.getElementById("filter-count").textContent,
    };
    document.getElementById("timeline-toggle").click();
    const panel = {
      shown: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      expanded: document.getElementById("timeline-toggle").getAttribute("aria-expanded"),
      open: document.querySelector('#timeline-events .tl-event-btn[aria-expanded="true"]')?.dataset.eventToggle || null,
      detail: !!document.querySelector("#timeline-events .tl-detail"),
      sidebarCollapsed: document.body.classList.contains("sidebar-collapsed"),
    };
    return { opened, filtered, sel, panel };
  })()`);
  check(`event picker opens dropdown under input, lists all ${eventsData.length} chronologically, typing 赤壁 filters`, q7.opened.hidden === false && q7.opened.expanded === "true" && q7.opened.below && q7.opened.count === eventsData.length && q7.opened.names.join(",") === expectedEventLabels.join(",") && q7.filtered.length >= 1 && q7.filtered.some((n) => n.includes("赤壁之战")), `n=${q7.opened.count}|filtered=${q7.filtered.length}`);
  check("picking event sets year/event, picker & clear, event label, more-filters summary/count, capsule; timeline panel stays closed & sidebar open", q7.sel.paramEvent === "chibi-zhizhan" && q7.sel.paramYear === "208" && q7.sel.yearLabel === "公元 208 年" && q7.sel.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位` && q7.sel.val === chibiLabel && q7.sel.clearHidden === false && q7.sel.menuHidden === true && q7.sel.eventLabel === "公元 208 年" && q7.sel.eventLabelHidden === false && q7.sel.summary === chibiEv.name && q7.sel.summaryHidden === false && q7.sel.count === "1" && q7.sel.capsule === "赤壁之战" && !q7.sel.panelShown && !q7.sel.sidebarCollapsed && q7.sel.expandedEvents.includes("chibi-zhizhan") && q7.sel.detail && q7.sel.eventChip.includes("事件：赤壁之战") && q7.sel.filterCount === "1", `${q7.sel.paramYear}|${q7.sel.paramEvent}|${q7.sel.summary}|${q7.sel.count}|${q7.sel.capsule}|${q7.sel.eventChip}|${q7.sel.filterCount}`);
  check("capsule click opens timeline panel with active event expanded & auto-collapses sidebar", q7.panel.shown && q7.panel.expanded === "true" && q7.panel.open === "chibi-zhizhan" && q7.panel.detail && q7.panel.sidebarCollapsed, JSON.stringify(q7.panel));

  // 12.7b 胶囊收起时间线面板并恢复侧栏；再开事件下拉时选中项高亮且在视口内
  const q7b = await ev(`(() => {
    document.getElementById("timeline-toggle").click();
    const closed = {
      panelOpen: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      expanded: document.getElementById("timeline-toggle").getAttribute("aria-expanded"),
      sidebarCollapsed: document.body.classList.contains("sidebar-collapsed"),
    };
    if (document.getElementById("more-filters").classList.contains("collapsed")) document.getElementById("more-filters-toggle").click();
    document.getElementById("event-chevron").click();
    const menu = document.getElementById("event-list");
    const active = menu.querySelector(".people-option.active");
    const mr = menu.getBoundingClientRect();
    const ar = active ? active.getBoundingClientRect() : null;
    const reopened = {
      menuShown: !menu.hidden,
      activeText: active?.querySelector(".po-name")?.textContent || "",
      selectedAttr: active?.getAttribute("aria-selected") || "",
      inView: !!ar && ar.top >= mr.top - 1 && ar.bottom <= mr.bottom + 1,
    };
    document.getElementById("event-chevron").click();
    return { closed, reopened };
  })()`);
  check("capsule toggle closes timeline panel & restores sidebar", !q7b.closed.panelOpen && q7b.closed.expanded === "false" && !q7b.closed.sidebarCollapsed, JSON.stringify(q7b.closed));
  check("event picker reopens with active option highlighted & scrolled into view", q7b.reopened.menuShown && q7b.reopened.activeText === chibiLabel && q7b.reopened.selectedAttr === "true" && q7b.reopened.inView, JSON.stringify(q7b.reopened));

  // 12.7c 换年清掉选中事件：胶囊回到「全部年代」，选择器与摘要同步清空
  const q7c = await ev(`(async () => {
    document.getElementById("timeline-toggle").click();
    const s = document.getElementById("year-slider");
    s.value = "220"; s.dispatchEvent(new Event("input", { bubbles: true }));
    await __T.waitFor(() => document.getElementById("capsule-value").textContent === "公元 220 年" && __T.param("year") === "220" && __T.param("event") === null && document.getElementById("event-search").value === "", 1500);
    return {
      cap: document.getElementById("capsule-value").textContent,
      eventParam: __T.param("event"),
      yearParam: __T.param("year"),
      tlOpen: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      pickerVal: document.getElementById("event-search").value,
      clearHidden: document.getElementById("event-clear").hidden,
      eventLabelHidden: document.getElementById("event-label").hidden,
      summaryHidden: document.getElementById("more-filters-summary").hidden,
      countHidden: document.getElementById("more-filters-count").hidden,
      eventResetHidden: document.getElementById("event-reset").hidden,
    };
  })()`);
  check("year change clears active event/picker/summary & capsule shows year only", q7c.cap === "公元 220 年" && q7c.eventParam === null && q7c.yearParam === "220" && q7c.tlOpen && q7c.pickerVal === "" && q7c.clearHidden && q7c.eventLabelHidden && q7c.summaryHidden && q7c.countHidden && q7c.eventResetHidden, JSON.stringify(q7c));

  // 12.7d ?event 直达不展开面板；弹窗一开保持年份/事件状态；开面板反向收弹窗并展开事件卡
  await nav(BASE + "?event=chibi-zhizhan");
  const q7d = await ev(`(() => {
    const deep = {
      panelOpen: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      sidebarCollapsed: document.body.classList.contains("sidebar-collapsed"),
      capsule: document.getElementById("capsule-value").textContent,
      pickerVal: document.getElementById("event-search").value,
      summary: document.getElementById("more-filters-summary").textContent,
    };
    const item = allFeatures.find(it => it.layer._visible);
    map.setView([item.feature.properties.lat, item.feature.properties.lng], 8, { animate: false });
    renderMarkers();
    item.layer.openPopup();
    const afterPopup = {
      popup: popupOpen,
      tlOpen: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      tlExpanded: document.getElementById("timeline-toggle").getAttribute("aria-expanded"),
      capsule: document.getElementById("capsule-value").textContent,
      label: document.getElementById("year-label").textContent,
      eventParam: __T.param("event"),
      activeEventId, timelineYear,
      pickerVal: document.getElementById("event-search").value,
    };
    document.getElementById("timeline-toggle").click();
    const afterOpen = {
      popup: popupOpen,
      tlOpen: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      openEvent: document.querySelector('#timeline-events .tl-event-btn[aria-expanded="true"]')?.dataset.eventToggle || null,
      detail: !!document.querySelector("#timeline-events .tl-detail"),
    };
    return { deep, afterPopup, afterOpen };
  })()`);
  check("?event= deep link restores state without collapsing sidebar; popup open keeps year/event state & capsule", !q7d.deep.panelOpen && !q7d.deep.sidebarCollapsed && q7d.deep.capsule === "赤壁之战" && q7d.deep.pickerVal === chibiLabel && q7d.deep.summary === chibiEv.name && q7d.afterPopup.popup && !q7d.afterPopup.tlOpen && q7d.afterPopup.tlExpanded === "false" && q7d.afterPopup.capsule === "赤壁之战" && q7d.afterPopup.label === "公元 208 年" && q7d.afterPopup.eventParam === "chibi-zhizhan" && q7d.afterPopup.activeEventId === "chibi-zhizhan" && q7d.afterPopup.timelineYear === 208 && q7d.afterPopup.pickerVal === chibiLabel, JSON.stringify(q7d.deep) + "|" + JSON.stringify(q7d.afterPopup));
  check("opening timeline closes popup & shows active event expanded", !q7d.afterOpen.popup && q7d.afterOpen.tlOpen && q7d.afterOpen.openEvent === "chibi-zhizhan" && q7d.afterOpen.detail, JSON.stringify(q7d.afterOpen));

  // 12.7e 时间线页眉「清除事件」：有选中事件才显示、位于右上（× 左侧）；点击清空事件、年份与选择器
  const q7e = await ev(`(() => {
    const clr = document.getElementById("event-reset");
    const close = document.getElementById("timeline-close");
    const panel = document.getElementById("timeline-panel");
    const cr = clr.getBoundingClientRect();
    const xr = close.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    const before = {
      hidden: clr.hidden,
      text: clr.textContent,
      topRight: cr.width > 0 && cr.right <= xr.left + 0.5 && Math.abs((cr.top + cr.bottom) / 2 - (xr.top + xr.bottom) / 2) <= 2 && cr.left > pr.left + pr.width / 2 && xr.right <= pr.right + 0.5,
    };
    clr.click();
    return {
      before,
      after: {
        cap: document.getElementById("capsule-value").textContent,
        hidden: clr.hidden,
        yearResetHidden: document.getElementById("year-reset").hidden,
        activeEventId,
        eventParam: __T.param("event"),
        yearParam: __T.param("year"),
        label: document.getElementById("year-label").textContent,
        meta: __T.meta(),
        pickerVal: document.getElementById("event-search").value,
        clearHidden: document.getElementById("event-clear").hidden,
        eventLabelHidden: document.getElementById("event-label").hidden,
        summaryHidden: document.getElementById("more-filters-summary").hidden,
        countHidden: document.getElementById("more-filters-count").hidden,
        panelOpen: getComputedStyle(panel).display !== "none",
      },
    };
  })()`);
  check("timeline header clear-event at top right; click resets capsule, year, picker & summary to all", q7e.before.hidden === false && q7e.before.text === "清除事件" && q7e.before.topRight && q7e.after.cap === "全部年代" && q7e.after.hidden === true && q7e.after.yearResetHidden === true && q7e.after.activeEventId === null && q7e.after.eventParam === null && q7e.after.yearParam === null && q7e.after.label === "全部年代" && q7e.after.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && q7e.after.pickerVal === "" && q7e.after.clearHidden && q7e.after.eventLabelHidden && q7e.after.summaryHidden && q7e.after.countHidden && q7e.after.panelOpen, JSON.stringify(q7e));

  // 12.7f 下拉选中事件 = 事件 chip 与筛选徽标计入；选择器 × / 事件 chip 清除事件并回到全部年代
  const q7f = await ev(`(() => {
    const openMore = () => {
      const mf = document.getElementById("more-filters");
      if (mf.classList.contains("collapsed")) document.getElementById("more-filters-toggle").click();
    };
    const pickChibi = () => {
      openMore();
      document.getElementById("event-chevron").click();
      [...document.querySelectorAll("#event-list .people-option")].find(b => b.textContent.includes("赤壁之战")).click();
    };
    pickChibi();
    const mid = {
      eventParam: __T.param("event"),
      yearParam: __T.param("year"),
      pickerVal: document.getElementById("event-search").value,
      activeEventId,
      chip: document.querySelector('#filter-chips .filter-chip[data-chip="event"]')?.textContent || "",
      filterCount: document.getElementById("filter-count").hidden ? null : document.getElementById("filter-count").textContent,
    };
    document.getElementById("event-clear").click();
    const readCleared = () => ({
      cap: document.getElementById("capsule-value").textContent,
      activeEventId,
      pickerVal: document.getElementById("event-search").value,
      clearHidden: document.getElementById("event-clear").hidden,
      eventLabelHidden: document.getElementById("event-label").hidden,
      yearParam: __T.param("year"),
      eventParam: __T.param("event"),
      label: document.getElementById("year-label").textContent,
      summaryHidden: document.getElementById("more-filters-summary").hidden,
      countHidden: document.getElementById("more-filters-count").hidden,
      chipGone: !document.querySelector('#filter-chips .filter-chip[data-chip="event"]'),
      filterCountHidden: document.getElementById("filter-count").hidden,
    });
    const cleared = readCleared();
    pickChibi();
    document.querySelector('#filter-chips .filter-chip[data-chip="event"]').click();
    const chipCleared = readCleared();
    return { mid, cleared, chipCleared };
  })()`);
  const q7fClearedOk = (x) => x.cap === "全部年代" && x.activeEventId === null && x.pickerVal === "" && x.clearHidden && x.eventLabelHidden && x.yearParam === null && x.eventParam === null && x.label === "全部年代" && x.summaryHidden && x.countHidden && x.chipGone && x.filterCountHidden;
  check("picking event via dropdown selects it (+ event chip & filter count); picker × / event chip clear event + year in place", q7f.mid.eventParam === "chibi-zhizhan" && q7f.mid.yearParam === "208" && q7f.mid.pickerVal === chibiLabel && q7f.mid.activeEventId === "chibi-zhizhan" && q7f.mid.chip.includes("事件：赤壁之战") && q7f.mid.filterCount === "1" && q7fClearedOk(q7f.cleared) && q7fClearedOk(q7f.chipCleared), JSON.stringify(q7f));

  // 12.8 ?event= 直达 + 无效 event 剔除
  await nav(BASE + "?event=chibi-zhizhan");
  const q8 = await ev(`(() => {
    const initial = {
      year: __T.param("year"),
      event: __T.param("event"),
      label: document.getElementById("year-label").textContent,
      meta: __T.meta(),
      capsule: document.getElementById("capsule-value").textContent,
      pickerVal: document.getElementById("event-search").value,
      summary: document.getElementById("more-filters-summary").textContent,
      collapsed: document.getElementById("more-filters").classList.contains("collapsed"),
      panelShown: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      sidebarCollapsed: document.body.classList.contains("sidebar-collapsed"),
    };
    document.getElementById("timeline-toggle").click();
    const opened = {
      panelShown: getComputedStyle(document.getElementById("timeline-panel")).display !== "none",
      open: document.querySelector('#timeline-events .tl-event-btn[aria-expanded="true"]')?.dataset.eventToggle || null,
      detail: !!document.querySelector("#timeline-events .tl-detail"),
      yearEvents: document.querySelectorAll("#timeline-events .tl-event").length,
    };
    return { initial, opened };
  })()`);
  check("?event=chibi-zhizhan direct load: state, picker, summary & capsule synced; panel stays closed until capsule opened", q8.initial.event === "chibi-zhizhan" && q8.initial.year === "208" && q8.initial.label === "公元 208 年" && q8.initial.meta === `公元 208 年 · 显示 ${exp208} / ${TOTAL} 个点位` && q8.initial.capsule === "赤壁之战" && q8.initial.pickerVal === chibiLabel && q8.initial.summary === chibiEv.name && q8.initial.collapsed && !q8.initial.panelShown && !q8.initial.sidebarCollapsed && q8.opened.panelShown && q8.opened.open === "chibi-zhizhan" && q8.opened.detail && q8.opened.yearEvents >= 1, `${q8.initial.event}|${q8.initial.year}|${q8.opened.open}|${q8.initial.capsule}`);
  await nav(BASE + "?year=220&event=nope");
  const q8b = await ev(`({ year: __T.param("year"), event: __T.param("event"), label: document.getElementById("year-label").textContent, capsule: document.getElementById("capsule-value").textContent })`);
  const ev220 = eventsData.filter((e) => e.year === 220).length;
  check("invalid event stripped, year kept", q8b.event === null && q8b.year === "220" && q8b.label === "公元 220 年" && q8b.capsule === "公元 220 年", `${q8b.event}|${q8b.year}|${q8b.label}|${q8b.capsule}`);

  // 12.9 弹窗 related_events 词：同名/别名可点直达事件；未归并词保持纯文本
  await nav(BASE);
  await ev(`(() => {
    const item = allFeatures.find(it => it.feature.properties.id === "sc-guangyuan-jianmenguan");
    map.setView([item.feature.properties.lat, item.feature.properties.lng], 8, { animate: false });
    renderMarkers();
    item.layer.openPopup();
    return true;
  })()`);
  await sleep(150);
  const q9 = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup .popup");
    const links = pop ? [...pop.querySelectorAll(".popup-event-link")].map(b => ({ term: b.textContent, eid: b.dataset.eventLink })) : [];
    const target = pop && [...pop.querySelectorAll(".popup-event-link")].find(b => b.dataset.eventLink === "wei-mie-shu-zhizhan");
    if (target) target.click();
    return {
      links,
      year: __T.param("year"),
      event: __T.param("event"),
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
  const q10 = await ev(`({ param: __T.param("person"), label: document.getElementById("person-label").textContent, labelHidden: document.getElementById("person-label").hidden, meta: __T.meta() })`);
  check("invalid person falls back & stripped", q10.param === null && q10.labelHidden === true && q10.label === "" && q10.meta === `显示 ${TOTAL} / ${TOTAL} 个点位`, `${q10.param}|${q10.label}`);
  await nav(BASE + "?person=" + encodeURIComponent("关羽"));
  await send("Page.reload");
  await sleep(400);
  await waitReady();
  const q10b = await ev(`({ param: __T.param("person"), label: document.getElementById("person-label").textContent, meta: __T.meta(), li: __T.listCount() })`);
  check("reload keeps person=关羽", q10b.param === "关羽" && q10b.label === `关羽 · ${gyCount} 个点位` && q10b.meta === `关羽 · 显示 ${gyCount} / ${gyCount} 个点位` && q10b.li === gyCount, `${q10b.param}|${q10b.meta}`);

  // 12.11 人物 + 空年份 → 「该年无点位」（孔子 4 条全在窗外）
  await nav(BASE + "?person=" + encodeURIComponent("孔子") + "&year=208");
  const q11 = await ev(`({ meta: __T.meta(), empty: document.querySelector("#site-list li.list-empty")?.textContent || null, btn: !!document.querySelector("#site-list li.list-empty button[data-reset-filters]"), li: __T.listCount() })`);
  check("person+year empty shows 该年无点位", q11.meta === `公元 208 年 · 孔子 · 显示 0 / ${kongzi.count} 个点位` && q11.empty.includes("该年无点位") && q11.btn && q11.li === 0, `${q11.meta}|${q11.empty}`);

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
  const x4 = await ev(`({ popup: document.querySelectorAll(".leaflet-popup .popup").length, li: __T.listCount(), siteParam: __T.param("site") })`);
  check("invalid ?site= ignored & stripped", x4.popup === 0 && x4.li === TOTAL && x4.siteParam === null, `popup=${x4.popup}|li=${x4.li}|site=${x4.siteParam}`);

  // ---------- 布局与交互（底部时间轴 / 侧栏收起与拖宽 / 碑丛列表卡 / 弹窗放大） ----------
  // 14.1 时间轴为地图内悬浮胶囊（默认收起面板，点胶囊展开/收起，不占布局高度）；展开后测刻度
  await nav(BASE);
  const y1 = await ev(`(() => {
    const tl = document.getElementById("timeline");
    const wrap = document.getElementById("map-wrap");
    const mapRect = wrap.getBoundingClientRect();
    const cap = document.getElementById("timeline-toggle");
    const panel = document.getElementById("timeline-panel");
    const cr = cap.getBoundingClientRect();
    const tlr = tl.getBoundingClientRect();
    const closedVisible = getComputedStyle(panel).display !== "none";
    const lg = document.getElementById("legend");
    const lgTg = lg.querySelector(".legend-toggle");
    const legendDefaultCollapsed = lg.classList.contains("collapsed") && lgTg.getAttribute("aria-expanded") === "false";
    if (legendDefaultCollapsed) lgTg.click();
    cap.click();
    const opened = { shown: getComputedStyle(panel).display !== "none", expanded: cap.getAttribute("aria-expanded"), panelW: Math.round(panel.getBoundingClientRect().width), legendAutoCollapsed: document.getElementById("legend").classList.contains("collapsed") };
    const decadeCount = document.querySelectorAll("#timeline-ticks .timeline-decade").length;
    const tick = document.querySelector("#timeline-ticks .timeline-tick");
    const tb = tick ? tick.getBoundingClientRect() : null;
    const tickDiamondW = tick ? getComputedStyle(tick, "::before").width : "";
    document.getElementById("timeline-close").click();
    const reclosed = getComputedStyle(panel).display === "none" && cap.getAttribute("aria-expanded") === "false";
    const legendRestored = !document.getElementById("legend").classList.contains("collapsed");
    localStorage.removeItem("sanguo-atlas:legend-collapsed");
    return {
      inMap: wrap.contains(tl) && !document.getElementById("sidebar").contains(tl),
      overlay: cr.top > mapRect.top && cr.bottom <= mapRect.bottom + 1 && tlr.left >= mapRect.left && tlr.right <= mapRect.right + 1 && Math.abs(tlr.left + tlr.width / 2 - (mapRect.left + mapRect.width / 2)) < 2,
      mapFullHeight: Math.round(wrap.getBoundingClientRect().height) === Math.round(document.getElementById("layout").getBoundingClientRect().height),
      capsuleText: cap.innerText,
      closedVisible, openState: opened, decadeCount,
      tickHit: tb ? Math.min(tb.width, tb.height) : 0,
      tickDiamondW,
      reclosed, legendRestored, legendDefaultCollapsed,
    };
  })()`);
  check("timeline floats inside map as capsule, panel closed by default", y1.inMap && y1.overlay && y1.mapFullHeight && !y1.closedVisible && y1.capsuleText.includes("全部年代"), JSON.stringify({ inMap: y1.inMap, overlay: y1.overlay, full: y1.mapFullHeight, closed: y1.closedVisible, text: y1.capsuleText }));
  check("capsule click opens panel, auto-collapses overlapping expanded legend & restores on close (legend collapsed by default)", y1.legendDefaultCollapsed && y1.openState.shown && y1.openState.expanded === "true" && y1.openState.legendAutoCollapsed && y1.reclosed && y1.legendRestored, JSON.stringify({ open: y1.openState, reclosed: y1.reclosed, restored: y1.legendRestored, defCollapsed: y1.legendDefaultCollapsed }));
  check("timeline panel widened (>=1000px) & tick diamonds small (6px)", y1.openState.panelW >= 1000 && y1.tickDiamondW === "6px", JSON.stringify({ panelW: y1.openState.panelW, diamond: y1.tickDiamondW }));
  check("timeline decade marks = 9 (190-270)", y1.decadeCount === 9, String(y1.decadeCount));
  check("timeline tick hit area >= 16px", y1.tickHit >= 16, String(y1.tickHit));
  await nav(BASE + "?year=208");
  await sleep(150);
  const y1b = await ev(`(() => {
    const reset = document.getElementById("year-reset");
    const close = document.getElementById("timeline-close");
    const panel = document.getElementById("timeline-panel");
    const rr = reset.getBoundingClientRect();
    const cr = close.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    return {
      capsule: document.getElementById("timeline-toggle").innerText,
      open: document.getElementById("timeline").classList.contains("open"),
      eventsShown: !document.getElementById("timeline-events").hidden && getComputedStyle(panel).display !== "none",
      clearShown: !reset.hidden,
      capsuleClears: document.querySelectorAll(".timeline-capsule-clear").length,
      headerRight: rr.width > 0 && rr.right <= cr.left + 0.5 && Math.abs((rr.top + rr.bottom) / 2 - (cr.top + cr.bottom) / 2) <= 6 && rr.left > pr.left + pr.width / 2 && cr.right <= pr.right + 0.5,
    };
  })()`);
  check("?year=208 capsule shows year only (no event count) & panel auto-opens", y1b.capsule.includes("公元 208 年") && !y1b.capsule.includes("个事件") && y1b.open && y1b.eventsShown && y1b.clearShown, JSON.stringify(y1b));
  check("clear-year button at panel header top-right (left of ×), no capsule clear buttons", y1b.capsuleClears === 0 && y1b.headerRight, JSON.stringify(y1b));
  // 14.1b 滑杆滑块与事件年刻度对齐（滑块行程左右各内缩 10px）＋ 相邻刻度间距
  await nav(BASE + "?year=194");
  await sleep(150);
  const y1c = await ev(`(() => {
    const s = document.getElementById("year-slider");
    const sr = s.getBoundingClientRect();
    const ticks = [...document.querySelectorAll("#timeline-ticks .timeline-tick")].map(b => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; }).sort((a, b) => a - b);
    const ar = document.querySelector("#timeline-ticks .timeline-tick.active").getBoundingClientRect();
    const activeC = ar.left + ar.width / 2;
    const f = (194 - 184) / (280 - 184);
    const expected = sr.left + 10 + f * (sr.width - 20);
    let minGap = Infinity;
    for (let i = 1; i < ticks.length; i++) minGap = Math.min(minGap, ticks[i] - ticks[i - 1]);
    return { diff: Math.abs(activeC - expected), minGap, sliderW: sr.width };
  })()`);
  check("slider thumb & active tick aligned (10px inset both sides)", y1c.diff <= 1, JSON.stringify(y1c));
  check("event-year ticks not crowded (center gap >= 9px)", y1c.minGap >= 9, String(y1c.minGap));

  // 14.2 详情弹窗放大
  await nav(BASE + "?site=sc-chengdu-wuhouci");
  await sleep(300);
  const y2 = await ev(`(() => { const p = document.querySelector(".leaflet-popup .popup"); return p ? Math.round(p.getBoundingClientRect().width) : 0; })()`);
  check("popup enlarged (width 420-460)", y2 >= 420 && y2 <= 460, String(y2));

  // 14.3 侧栏浮层半透明 + 固定宽不可拖拽 + 墨黑边线 + 贴边收起钮 + 收起/展开
  const y3 = await ev(`(async () => {
    const sb = document.getElementById("sidebar");
    const tg = document.getElementById("sidebar-toggle");
    const layout = document.getElementById("layout");
    const w0 = Math.round(sb.getBoundingClientRect().width);
    const mapW0 = Math.round(document.getElementById("map-wrap").getBoundingClientRect().width);
    const layoutW0 = Math.round(layout.getBoundingClientRect().width);
    const csb = getComputedStyle(sb);
    const m = csb.backgroundColor.match(/rgba?\\(([^)]+)\\)/);
    const rgba = m ? m[1].split(",").map(Number) : [0, 0, 0, 1];
    const bgAlpha = rgba.length === 4 ? rgba[3] : 1;
    const overlay = csb.position === "absolute";
    const blur = (csb.backdropFilter || csb.webkitBackdropFilter || "").includes("blur");
    const anim = csb.transitionProperty.includes("transform") && parseFloat(csb.transitionDuration) > 0;
    const tg0 = tg.getBoundingClientRect();
    const sb0 = sb.getBoundingClientRect();
    const cst = getComputedStyle(tg);
    const fixed = {
      noResizer: !document.getElementById("sidebar-resizer"),
      cursor: csb.cursor,
      noEdge: csb.borderRightWidth === "0px",
      toggleBorder: cst.borderTopWidth === "1px" && cst.borderTopColor === "rgba(23, 23, 23, 0.2)",
      flush: Math.abs(tg0.left - sb0.right) <= 1,
    };
    tg.click();
    await __T.waitFor(() => document.body.classList.contains("sidebar-collapsed") && sb.getBoundingClientRect().right <= 0.5 && getComputedStyle(sb).visibility === "hidden", 1500);
    const collapsed = { cls: document.body.classList.contains("sidebar-collapsed"), offLeft: sb.getBoundingClientRect().right <= 0.5, visHidden: getComputedStyle(sb).visibility === "hidden", mapW: Math.round(document.getElementById("map-wrap").getBoundingClientRect().width), label: tg.getAttribute("aria-label"), expandedAttr: tg.getAttribute("aria-expanded"), tgLeft: Math.round(tg.getBoundingClientRect().left) };
    tg.click();
    await __T.waitFor(() => !document.body.classList.contains("sidebar-collapsed") && getComputedStyle(sb).visibility === "visible" && Math.abs(sb.getBoundingClientRect().width - w0) <= 1, 1500);
    const expanded = { cls: document.body.classList.contains("sidebar-collapsed"), w: Math.round(sb.getBoundingClientRect().width), mapW: Math.round(document.getElementById("map-wrap").getBoundingClientRect().width), vis: getComputedStyle(sb).visibility, label: tg.getAttribute("aria-label"), expandedAttr: tg.getAttribute("aria-expanded") };
    sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed");
    return { w0, mapW0, layoutW0, overlay, bgAlpha, blur, anim, fixed, collapsed, expanded };
  })()`);
  check("sidebar translucent overlay & map fills full layout width", y3.overlay && y3.bgAlpha < 1 && y3.blur && y3.mapW0 === y3.layoutW0, JSON.stringify({ overlay: y3.overlay, bgAlpha: y3.bgAlpha, blur: y3.blur, mapW0: y3.mapW0, layoutW0: y3.layoutW0 }));
  check("sidebar collapse slides out without map reflow (animated)", y3.anim && y3.collapsed.cls && y3.collapsed.offLeft && y3.collapsed.visHidden && y3.collapsed.mapW === y3.mapW0 && y3.collapsed.label === "展开" && y3.collapsed.expandedAttr === "false" && Math.abs(y3.collapsed.tgLeft) <= 1, JSON.stringify({ anim: y3.anim, collapsed: y3.collapsed }));
  check("sidebar expand restores width & label", !y3.expanded.cls && y3.expanded.w === y3.w0 && y3.expanded.mapW === y3.mapW0 && y3.expanded.vis === "visible" && y3.expanded.label === "收起" && y3.expanded.expandedAttr === "true", JSON.stringify(y3.expanded));
  check("sidebar fixed 420 / non-resizable, no edge line & flush light-bordered toggle", y3.w0 === 420 && y3.fixed.noResizer && y3.fixed.cursor !== "col-resize" && y3.fixed.noEdge && y3.fixed.toggleBorder && y3.fixed.flush, JSON.stringify({ w0: y3.w0, fixed: y3.fixed }));

  // 14.4 名人墓碑丛：数字点 → 列表卡 → 点墓主开详情卡；详情卡开着时点碑丛不再报错
  await nav(BASE + "#tombs");
  await sleep(200);
  const y4 = await ev(`(() => new Promise(res => {
    const errs = [];
    window.addEventListener("error", (e) => errs.push(String(e.message)));
    const clickEl = (el) => {
      const r = el.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
      el.dispatchEvent(new MouseEvent("mousedown", o));
      el.dispatchEvent(new MouseEvent("mouseup", o));
      el.dispatchEvent(new MouseEvent("click", o));
    };
    const out = { startClusters: document.querySelectorAll(".tomb-cluster-icon").length, startPins: document.querySelectorAll(".tomb-pin").length };
    clickEl(document.querySelector(".leaflet-marker-icon.tomb-icon"));
    setTimeout(() => {
      const cl = document.querySelector(".tomb-cluster-icon");
      out.label = cl ? cl.querySelector(".cluster-count").textContent : "";
      clickEl(cl);
      setTimeout(() => {
        const pop = document.querySelector(".cluster-popup");
        out.clusterPopup = !!pop;
        out.clusterTitle = pop ? pop.querySelector("h3").textContent : "";
        out.items = pop ? [...pop.querySelectorAll(".cluster-item")].map(b => b.querySelector(".cluster-item-name").textContent) : [];
        out.clustersAfter = document.querySelectorAll(".tomb-cluster-icon").length;
        const first = document.querySelector(".cluster-item");
        if (first) clickEl(first);
        setTimeout(() => {
          const h3 = document.querySelector(".leaflet-popup-content h3");
          out.detail = h3 ? h3.textContent : "";
          out.detailZoom = map.getZoom();
          out.clusterPopupGone = !document.querySelector(".cluster-popup");
          out.errs = errs;
          res(out);
        }, 900);
      }, 900);
    }, 600);
  }))()`);
  check("cluster click opens list popup (title & member count)", y4.startClusters > 0 && y4.clusterPopup && y4.clusterTitle === `此处 ${y4.label} 座墓` && y4.items.length === Number(y4.label), `${y4.clusterTitle}|items=${y4.items.length}|label=${y4.label}`);
  check("cluster member click zooms in & opens detail popup", !!y4.detail && y4.items.includes(y4.detail) && y4.detailZoom >= 12 && y4.clusterPopupGone, `${y4.detail}|zoom=${y4.detailZoom}`);
  check("popup-open then cluster-click: no error & no duplicate clusters", y4.errs.length === 0 && y4.clustersAfter === y4.startClusters, JSON.stringify({ errs: y4.errs, after: y4.clustersAfter, start: y4.startClusters }));

  const y4c = await ev(`(() => {
    const mf = document.getElementById("more-filters");
    const toggle = document.getElementById("more-filters-toggle");
    if (mf.classList.contains("collapsed")) toggle.click();
    const fields = [...document.querySelectorAll("#more-filters-panel .filter-field")];
    const visibleLabels = fields
      .filter((f) => getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0)
      .map((f) => f.querySelector(".filter-label")?.textContent.trim());
    const catField = document.getElementById("category-field");
    const catLabel = catField ? catField.querySelector(".filter-label") : null;
    const out = {
      theme: document.body.classList.contains("theme-tombs"),
      categoryFieldDisplay: catField ? getComputedStyle(catField).display : null,
      categoryLabelWidth: catLabel ? Math.round(catLabel.getBoundingClientRect().width) : -1,
      visibleLabels,
    };
    if (!mf.classList.contains("collapsed")) toggle.click();
    return out;
  })()`);
  check("tombs theme hides category filter field together with its label in more-filters", y4c.theme && y4c.categoryFieldDisplay === "none" && y4c.categoryLabelWidth === 0 && y4c.visibleLabels.join("|") === "省份|人物|事件", JSON.stringify(y4c));

  // 14.5 右下角图例折叠/展开（默认收起；名人墓 #theme-legend 与全域 #legend 共用收起态，状态持久化）
  const y5t = await ev(`(async () => {
    const lg = document.getElementById("theme-legend");
    const panel = lg.querySelector(".legend-panel");
    const tg = lg.querySelector(".legend-toggle");
    const body = lg.querySelector(".legend-body");
    const shown0 = getComputedStyle(lg).display !== "none";
    const title0 = lg.querySelector(".legend-title").textContent;
    const initCollapsed = lg.classList.contains("collapsed") && tg.getAttribute("aria-expanded") === "false" && panel.getBoundingClientRect().height <= 2;
    tg.click();
    await __T.waitFor(() => !lg.classList.contains("collapsed") && getComputedStyle(body).visibility === "visible" && panel.getBoundingClientRect().height > 50);
    const e = { cls: lg.classList.contains("collapsed"), bodyShown: getComputedStyle(body).visibility === "visible" && panel.getBoundingClientRect().height > 50, shared: !document.getElementById("legend").classList.contains("collapsed") };
    tg.click();
    await __T.waitFor(() => lg.classList.contains("collapsed") && getComputedStyle(body).visibility === "hidden" && panel.getBoundingClientRect().height <= 2);
    const c = { cls: lg.classList.contains("collapsed"), bodyHidden: getComputedStyle(body).visibility === "hidden", collapsedHeight: panel.getBoundingClientRect().height <= 2, shared: document.getElementById("legend").classList.contains("collapsed"), label: tg.getAttribute("aria-label") };
    localStorage.removeItem("sanguo-atlas:legend-collapsed");
    return { shown0, title0, initCollapsed, c, e };
  })()`);
  check("theme legend starts collapsed by default, toggle expands then collapses downward & shares state", y5t.shown0 && y5t.title0 === "墓主阵营" && y5t.initCollapsed && !y5t.e.cls && y5t.e.bodyShown && y5t.e.shared && y5t.c.cls && y5t.c.bodyHidden && y5t.c.collapsedHeight && y5t.c.shared && y5t.c.label === "展开", JSON.stringify(y5t));
  await nav(BASE);
  await sleep(200);
  const y5 = await ev(`(async () => {
    const lg = document.getElementById("legend");
    const panel = lg.querySelector(".legend-panel");
    const tg = lg.querySelector(".legend-toggle");
    const body = lg.querySelector(".legend-body");
    const initCollapsed = lg.classList.contains("collapsed") && tg.getAttribute("aria-expanded") === "false" && panel.getBoundingClientRect().height <= 2;
    if (initCollapsed) {
      tg.click();
      await __T.waitFor(() => !lg.classList.contains("collapsed") && getComputedStyle(body).visibility === "visible" && panel.getBoundingClientRect().height > 50, 1500);
      await new Promise((r) => setTimeout(r, 380));
    }
    const br0 = tg.getBoundingClientRect();
    const lr0 = panel.getBoundingClientRect();
    const attrR = document.querySelector(".leaflet-control-attribution").getBoundingClientRect();
    const title0 = lg.querySelector(".legend-title").textContent;
    const cs = getComputedStyle(panel);
    const tcs = getComputedStyle(tg);
    const sbToggleCs = getComputedStyle(document.querySelector(".sidebar-toggle"));
    const arrow0 = getComputedStyle(tg.querySelector("svg")).transform;
    const edge = {
      flushTop: Math.abs(br0.bottom - lr0.top) <= 2,
      centered: Math.abs((br0.left + br0.right) / 2 - (lr0.left + lr0.right) / 2) <= 2,
      wide: br0.width > br0.height * 1.5,
      anim: cs.transitionProperty.includes("grid-template-rows") && parseFloat(cs.transitionDuration) > 0,
      widthMatches: Math.abs(lr0.width - attrR.width) <= 1 && Math.abs(lr0.right - attrR.right) <= 1,
      sameLook: tcs.color === sbToggleCs.color && tcs.borderTopColor === sbToggleCs.borderTopColor && tcs.boxShadow === sbToggleCs.boxShadow,
      arrowDown: arrow0 !== "none",
    };
    tg.click();
    await __T.waitFor(() => lg.classList.contains("collapsed") && panel.getBoundingClientRect().height <= 2 && getComputedStyle(body).visibility === "hidden");
    const br1 = tg.getBoundingClientRect();
    const lr1 = panel.getBoundingClientRect();
    const arrow1 = getComputedStyle(tg.querySelector("svg")).transform;
    const c = { cls: lg.classList.contains("collapsed"), collapsed: lr1.height <= 2, followed: Math.abs(br1.bottom - lr1.top) <= 2 && Math.abs(br1.left - br0.left) <= 1 && br1.top - br0.top >= lr0.height - 2, arrowUp: arrow1 !== "none" && arrow1 !== arrow0, bodyHidden: getComputedStyle(body).visibility === "hidden", expanded: tg.getAttribute("aria-expanded"), label: tg.getAttribute("aria-label"), stored: localStorage.getItem("sanguo-atlas:legend-collapsed") };
    tg.click();
    await __T.waitFor(() => !lg.classList.contains("collapsed") && getComputedStyle(body).visibility === "visible" && Math.abs(panel.getBoundingClientRect().top - lr0.top) <= 1);
    const lr2 = panel.getBoundingClientRect();
    const br2 = tg.getBoundingClientRect();
    const e = { cls: lg.classList.contains("collapsed"), restored: Math.abs(lr2.left - lr0.left) <= 1 && Math.abs(lr2.top - lr0.top) <= 1 && Math.abs(lr2.width - lr0.width) <= 1 && Math.abs(br2.top - br0.top) <= 1, bodyShown: getComputedStyle(body).visibility === "visible", expanded: tg.getAttribute("aria-expanded"), label: tg.getAttribute("aria-label"), stored: localStorage.getItem("sanguo-atlas:legend-collapsed") };
    localStorage.removeItem("sanguo-atlas:legend-collapsed");
    return { edge, c, e, title0, icon: !!tg.querySelector("svg"), initCollapsed };
  })()`);
  check("legend toggle sits centered on top edge of panel with down arrow, same look as sidebar toggle & chip width matches attribution bar", y5.edge.flushTop && y5.edge.centered && y5.edge.wide && y5.edge.anim && y5.edge.widthMatches && y5.edge.sameLook && y5.edge.arrowDown, JSON.stringify(y5.edge));
  check("legend collapsed by default; panel collapses downward with toggle following its top edge (arrow up) & restores", y5.initCollapsed && y5.icon && y5.title0 === "分级" && y5.c.cls && y5.c.collapsed && y5.c.followed && y5.c.arrowUp && y5.c.bodyHidden && y5.c.expanded === "false" && y5.c.label === "展开" && y5.c.stored === "1" && !y5.e.cls && y5.e.restored && y5.e.bodyShown && y5.e.expanded === "true" && y5.e.label === "收起" && y5.e.stored === "0", JSON.stringify(y5));

  // 14.5b 图例默认收起，口径说明默认展开；展开后收起同步关闭并写 sessionStorage，再展开保持收起；同会话刷新保持缓存状态
  await ev(`localStorage.removeItem("sanguo-atlas:legend-collapsed"); sessionStorage.removeItem("sanguo-atlas:legend-more-open"); true`);
  await nav(BASE);
  const y5b = await ev(`(async () => {
    const lg = document.getElementById("legend");
    const tg = lg.querySelector(".legend-toggle");
    const more = () => lg.querySelector("details.legend-more");
    const initialCollapsed = lg.classList.contains("collapsed");
    const initialOpen = more().open && document.querySelector("#theme-legend details.legend-more").open && document.querySelector("#sheet-legend-body details.legend-more")?.open !== false;
    tg.click();
    await __T.waitFor(() => !lg.classList.contains("collapsed") && more().open, 1500);
    const openOnExpand = more().open;
    tg.click();
    await __T.waitFor(() => lg.classList.contains("collapsed") && !more().open, 1500);
    const closedOnCollapse = !more().open;
    const storedClosed = sessionStorage.getItem("sanguo-atlas:legend-more-open");
    tg.click();
    await __T.waitFor(() => !lg.classList.contains("collapsed"), 1500);
    const staysClosedOnExpand = !more().open;
    return { initialCollapsed, initialOpen, openOnExpand, closedOnCollapse, storedClosed, staysClosedOnExpand };
  })()`);
  await nav(BASE);
  const y5bReloadClosed = await ev(`(async () => {
    const lg = document.getElementById("legend");
    const more = lg.querySelector("details.legend-more");
    const closedFromCache = !more.open && sessionStorage.getItem("sanguo-atlas:legend-more-open") === "0";
    more.querySelector("summary").click();
    await __T.waitFor(() => more.open, 800);
    await new Promise((r) => setTimeout(r, 40));
    const reopened = more.open && document.querySelector("#theme-legend details.legend-more").open;
    const storedOpen = sessionStorage.getItem("sanguo-atlas:legend-more-open");
    return { closedFromCache, reopened, storedOpen };
  })()`);
  await nav(BASE);
  const y5bReloadOpen = await ev(`(() => { const d = document.querySelector("#legend details.legend-more"); return { open: d.open, stored: sessionStorage.getItem("sanguo-atlas:legend-more-open") }; })()`);
  const y5bTimeline = await ev(`(async () => {
    sessionStorage.removeItem("sanguo-atlas:legend-more-open");
    const lg = document.getElementById("legend");
    const more = lg.querySelector("details.legend-more");
    setLegendForTimeline(true);
    await __T.waitFor(() => lg.classList.contains("collapsed") && !more.open, 1500);
    const closedVisual = !more.open;
    const storedAfterAuto = sessionStorage.getItem("sanguo-atlas:legend-more-open");
    setLegendForTimeline(false);
    await __T.waitFor(() => !lg.classList.contains("collapsed"), 1500);
    return { closedVisual, storedAfterAuto, legendRestored: !lg.classList.contains("collapsed"), detailsStillClosed: !more.open };
  })()`);
  await ev(`sessionStorage.removeItem("sanguo-atlas:legend-more-open"); localStorage.removeItem("sanguo-atlas:legend-collapsed"); true`);
  check("14.5b legend collapsed by default, details open on expand, close with legend collapse, stay closed on re-expand, sessionStorage cache survives reload & auto-collapse does not persist", y5b.initialCollapsed && y5b.initialOpen && y5b.openOnExpand && y5b.closedOnCollapse && y5b.storedClosed === "0" && y5b.staysClosedOnExpand && y5bReloadClosed.closedFromCache && y5bReloadClosed.reopened && y5bReloadClosed.storedOpen === "1" && y5bReloadOpen.open && y5bReloadOpen.stored === "1" && y5bTimeline.closedVisual && y5bTimeline.storedAfterAuto === null && y5bTimeline.legendRestored && y5bTimeline.detailsStillClosed, JSON.stringify({ y5b, y5bReloadClosed, y5bReloadOpen, y5bTimeline }));

  // ---------- 15. 交互打磨批①（A 类：列表联动 / 站点标记选中态 / 空态 / 地图动效） ----------
  await nav(BASE);

  // 15.1 A1 列表点击：只切 active 不重建列表 DOM，弹窗打开，当前项滚入视口
  const a1 = await ev(`(() => {
    const list = document.getElementById("site-list");
    const rows = [...list.querySelectorAll("li[data-id]")];
    window.__listProbe = rows[0];
    const target = rows[rows.length - 1];
    target.click();
    const active = [...list.querySelectorAll("li[data-id].active")];
    const lr = list.getBoundingClientRect();
    const ar = active[0] ? active[0].getBoundingClientRect() : null;
    return {
      popup: document.querySelectorAll(".leaflet-popup .popup").length,
      activeId: active[0]?.dataset.id || null,
      targetId: target.dataset.id,
      activeCount: active.length,
      refConnected: window.__listProbe.isConnected,
      inView: !!ar && ar.top >= lr.top - 1 && ar.bottom <= lr.bottom + 1,
    };
  })()`);
  check("A1 list click: single active row, popup opens, list DOM not rebuilt, row scrolled into view", a1.popup === 1 && a1.activeId === a1.targetId && a1.activeCount === 1 && a1.refConnected && a1.inView, JSON.stringify(a1));

  // 15.2 A1b 地图直接开弹窗：列表 active 跟随并滚到当前项（不重建），站点标记高亮
  const a1b = await ev(`(() => {
    const list = document.getElementById("site-list");
    const rows = [...list.querySelectorAll("li[data-id]")];
    const wantId = rows[0].dataset.id;
    allFeatures.find(it => it.feature.properties.id === wantId).layer.openPopup();
    const active = [...list.querySelectorAll("li[data-id].active")];
    const lr = list.getBoundingClientRect();
    const ar = active[0] ? active[0].getBoundingClientRect() : null;
    return {
      activeId: active[0]?.dataset.id || null,
      expectId: wantId,
      activeCount: active.length,
      refConnected: window.__listProbe.isConnected,
      inView: !!ar && ar.top >= lr.top - 3 && ar.bottom <= lr.bottom + 3,
      pinActive: document.querySelectorAll(".site-pin.active").length,
    };
  })()`);
  check("A1 map popup: list active row follows & scrolls into view (no rebuild), pin highlighted", a1b.activeId === a1b.expectId && a1b.activeCount === 1 && a1b.refConnected && a1b.inView && a1b.pinActive === 1, JSON.stringify(a1b));

  // 15.3 A2 选中站点标记的朱砂选中环
  const a2 = await ev(`(() => {
    const pin = document.querySelector(".site-pin.active");
    const cs = pin ? getComputedStyle(pin) : null;
    return { has: !!pin, outlineStyle: cs?.outlineStyle, outlineWidth: cs?.outlineWidth };
  })()`);
  check("A2 active site pin shows accent ring", a2.has && a2.outlineStyle === "solid" && parseFloat(a2.outlineWidth) >= 2, JSON.stringify(a2));

  // 15.4 A3 搜索词+年份无结果：「无匹配点位」不再误报「该年无点位」，清除筛选一键复原
  await nav(BASE + "?province=" + encodeURIComponent("河南省") + "&year=208");
  const a3 = await ev(`(() => {
    const s = document.getElementById("search");
    s.value = "zzzzzz"; s.dispatchEvent(new Event("input", { bubbles: true }));
    const empty = document.querySelector("#site-list li.list-empty");
    const btn = empty ? empty.querySelector("button[data-reset-filters]") : null;
    const before = { text: empty ? empty.textContent : null, btn: btn ? btn.textContent.trim() : null, li: __T.listCount() };
    if (btn) btn.click();
    const after = {
      search: s.value,
      province: document.getElementById("province-filter").value,
      provinceDisplay: document.getElementById("province-display").value,
      year: __T.param("year"),
      provinceParam: __T.param("province"),
      label: document.getElementById("year-label").textContent,
      meta: __T.meta(),
      li: __T.listCount(),
      empty: document.querySelectorAll("#site-list li.list-empty").length,
    };
    return { before, after };
  })()`);
  check("A3 search+year zero hits says 无匹配点位 with clear button", a3.before.text.includes("无匹配点位") && !a3.before.text.includes("该年无点位") && a3.before.btn === "清除筛选" && a3.before.li === 0, JSON.stringify(a3.before));
  check("A3 clear-filters resets search/province/year & restores full list", a3.after.search === "" && a3.after.province === "" && a3.after.provinceDisplay === "" && a3.after.year === null && a3.after.provinceParam === null && a3.after.label === "全部年代" && a3.after.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && a3.after.li === TOTAL && a3.after.empty === 0, JSON.stringify(a3.after));

  // 15.5 A3b 纯搜索无结果也出空态（旧版列表空白）
  const a3b = await ev(`(() => {
    const s = document.getElementById("search");
    s.value = "zzzzzz"; s.dispatchEvent(new Event("input", { bubbles: true }));
    const empty = document.querySelector("#site-list li.list-empty");
    const out = { text: empty ? empty.textContent : null, btn: !!empty && !!empty.querySelector("button[data-reset-filters]") };
    s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true }));
    return out;
  })()`);
  check("A3 plain search zero hits shows empty state (was blank list)", !!a3b.text && a3b.text.includes("无匹配点位") && a3b.btn, JSON.stringify(a3b));

  // 15.6 A4 动效：no-preference 下点位定位走 flyTo（非瞬移，到位后开弹窗），站点标记 hover 放大有过渡
  await setMotion("no-preference");
  const hoverPos = await ev(`(() => {
    for (const pin of document.querySelectorAll(".site-icon .site-pin")) {
      const r = pin.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const el = document.elementFromPoint(x, y);
      if (el && el.closest(".site-pin") === pin) return { x, y };
    }
    return null;
  })()`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: hoverPos ? hoverPos.x : 1, y: hoverPos ? hoverPos.y : 1, button: "none" });
  await ev(`__T.waitFor(() => {
    const el = document.elementFromPoint(${hoverPos ? hoverPos.x : 1}, ${hoverPos ? hoverPos.y : 1});
    const pin = el ? el.closest(".site-pin") : null;
    if (!pin) return false;
    const tr = getComputedStyle(pin).transform;
    const m = tr && tr !== "none" ? tr.match(/matrix\\(([^,]+)/) : null;
    return !!(m && parseFloat(m[1]) > 1.05);
  }, 1500)`);
  const hov = await ev(`(() => {
    const el = document.elementFromPoint(${hoverPos ? hoverPos.x : 1}, ${hoverPos ? hoverPos.y : 1});
    const pin = el ? el.closest(".site-pin") : null;
    const probe = document.querySelector(".site-icon .site-pin");
    const cs = probe ? getComputedStyle(probe) : null;
    return {
      transform: pin ? getComputedStyle(pin).transform : null,
      transProp: cs?.transitionProperty || "",
      transDur: cs?.transitionDuration || "0s",
    };
  })()`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1, button: "none" });
  const hovScale = hov.transform && hov.transform !== "none" ? parseFloat((hov.transform.match(/matrix\(([^,]+)/) || [])[1] || "1") : 1;
  check("A2 site pin hover scales up with transition", !!hoverPos && hovScale > 1.05 && hovScale < 1.3 && hov.transProp.includes("transform") && parseFloat(hov.transDur) > 0, JSON.stringify({ hoverPos, ...hov, hovScale }));

  const a4 = await ev(`(async () => {
    const list = document.getElementById("site-list");
    const rows = [...list.querySelectorAll("li[data-id]")];
    const center = map.getCenter();
    const items = rows.map(r => ({ r, it: allFeatures.find(x => x.feature.properties.id === r.dataset.id) })).filter(x => x.it);
    items.sort((a, b) => map.distance([b.it.feature.properties.lat, b.it.feature.properties.lng], center) - map.distance([a.it.feature.properties.lat, a.it.feature.properties.lng], center));
    const pick = items[0];
    const p = pick.it.feature.properties;
    const targetZoom = Math.max(map.getZoom(), 8);
    const centered = () => {
      const pop = document.querySelector(".leaflet-popup");
      if (!pop) return false;
      const mr = map.getContainer().getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      const sb = document.getElementById("sidebar").getBoundingClientRect();
      const collapsed = document.body.classList.contains("sidebar-collapsed");
      const sidebarInset = collapsed ? 0 : Math.max(0, Math.min(mr.width, sb.right - mr.left));
      const topInset = Math.max(0, Math.min(mr.height, document.getElementById("topbar").getBoundingClientRect().bottom - mr.top));
      return Math.abs((pr.left + pr.right) / 2 - (mr.left + sidebarInset + mr.right) / 2) <= 3 && Math.abs((pr.top + pr.bottom) / 2 - (mr.top + topInset + mr.bottom) / 2) <= 3;
    };
    const t0 = performance.now();
    pick.r.click();
    const immediate = {
      popup: document.querySelectorAll(".leaflet-popup .popup").length,
      far: map.distance(map.getCenter(), [p.lat, p.lng]) > 50000,
    };
    let ok = false;
    const trace = { tPop: -1, tZoom: -1, tCenter: -1 };
    for (let i = 0; i < 80; i++) {
      await new Promise(r => setTimeout(r, 50));
      const t = Math.round(performance.now() - t0);
      const pop = document.querySelector(".leaflet-popup .popup");
      if (pop && trace.tPop < 0) trace.tPop = t;
      if (map.getZoom() === targetZoom && trace.tZoom < 0) trace.tZoom = t;
      if (pop && centered() && trace.tCenter < 0) trace.tCenter = t;
      if (pop && centered() && map.getZoom() === targetZoom) { ok = true; break; }
    }
    const elapsed = performance.now() - t0;
    const pop = document.querySelector(".leaflet-popup .popup");
    return {
      immediate, ok, elapsed, targetZoom, trace,
      centered: centered(),
      finalPopup: !!pop && pop.querySelector("h3")?.textContent === p.name,
      zoom: map.getZoom(),
      activeId: list.querySelector("li[data-id].active")?.dataset.id || null,
      expectId: pick.r.dataset.id,
    };
  })()`);
  check("A4 site focus flies smoothly then opens popup centered with pin", a4.immediate.popup === 0 && a4.immediate.far && a4.ok && a4.centered && a4.finalPopup && a4.zoom === a4.targetZoom && a4.activeId === a4.expectId && a4.elapsed >= 300 && a4.elapsed <= 5000, JSON.stringify(a4));

  // 15.7 A4b 减少动态偏好下保持瞬移（reduce 为测试默认档，验证即时同步定位）
  // 注意 Leaflet 淡出动画在移除弹窗 DOM 前有 200ms 延迟，同步瞬间旧弹窗仍留在 DOM，需等淡出后再核对可见弹窗。
  await setMotion("reduce");
  const a4b = await ev(`(async () => {
    const list = document.getElementById("site-list");
    const rows = [...list.querySelectorAll("li[data-id]")];
    const other = rows.find(r => r.dataset.id !== activeId);
    const p = allFeatures.find(x => x.feature.properties.id === other.dataset.id).feature.properties;
    const targetZoom = Math.max(map.getZoom(), 8);
    other.click();
    const c = map.getCenter();
    const popNow = map._popup ? map._popup.getElement() : null;
    const mr = map.getContainer().getBoundingClientRect();
    const pr = popNow ? popNow.getBoundingClientRect() : null;
    const sb = document.getElementById("sidebar").getBoundingClientRect();
    const collapsed = document.body.classList.contains("sidebar-collapsed");
    const sidebarInset = collapsed ? 0 : Math.max(0, Math.min(mr.width, sb.right - mr.left));
    const topInset = Math.max(0, Math.min(mr.height, document.getElementById("topbar").getBoundingClientRect().bottom - mr.top));
    const instant = {
      centerOk: !!pr && Math.abs((pr.left + pr.right) / 2 - (mr.left + sidebarInset + mr.right) / 2) <= 3 && Math.abs((pr.top + pr.bottom) / 2 - (mr.top + topInset + mr.bottom) / 2) <= 3,
      zoomOk: map.getZoom() === targetZoom,
      mapPopupOk: !!map._popup && map._popup.getElement()?.querySelector("h3")?.textContent === p.name,
    };
    const readPops = () => {
      const pops = [...document.querySelectorAll(".leaflet-popup .popup")];
      const live = pops.filter(el => {
        const host = el.closest(".leaflet-popup");
        return host && getComputedStyle(host).opacity !== "0" && getComputedStyle(host).display !== "none";
      });
      return { pops, live };
    };
    // Leaflet 旧弹窗淡出 200ms 后才移出 DOM、新弹窗 onAdd 带透明度过渡：按稳定态轮询，避免固定等待在 CI 慢机读到淡出中的旧节点 / 过渡中的新节点
    await __T.waitFor(() => {
      const { pops, live } = readPops();
      return pops.length === 1 && live.length === 1 && live[0].querySelector("h3")?.textContent === p.name;
    }, 1200);
    const { pops, live } = readPops();
    return {
      canAnimate: canAnimate(),
      instant,
      livePopup: live.length === 1 && live[0].querySelector("h3")?.textContent === p.name,
      liveCount: live.length,
      totalPopups: pops.length,
    };
  })()`);
  check("A4 reduced-motion keeps instant focus (popup + composition center + zoom synchronous)", a4b.canAnimate === false && a4b.instant.mapPopupOk && a4b.instant.centerOk && a4b.instant.zoomOk && a4b.livePopup && a4b.totalPopups === 1, JSON.stringify(a4b));

  // ---------- 16. 交互打磨批②（B 类：清除全部筛选入口 / ?site= 回链与复制链接 / 滑杆 rAF / 面板进入过渡 / 移动端触控热区） ----------
  // 16.1 B1 一键清除全部筛选：默认隐藏，有筛选时出现在计数行右侧，点击复位
  await nav(BASE);
  const b1 = await ev(`(() => {
    const btn = document.getElementById("list-reset");
    const row = btn.closest(".list-meta-row");
    const meta = document.getElementById("list-meta");
    const initial = { hidden: btn.hidden, display: getComputedStyle(btn).display };
    document.querySelector('#tier-filter button[data-tier="1"]').click();
    const br = btn.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    const mr = meta.getBoundingClientRect();
    const shown = {
      hidden: btn.hidden, label: btn.textContent.trim(),
      display: getComputedStyle(btn).display !== "none",
      inRow: br.width > 0 && br.top >= rr.top - 1 && br.bottom <= rr.bottom + 1,
      rightOfMeta: br.left >= mr.right - 1 && br.right <= rr.right + 1,
    };
    btn.click();
    const after = {
      hidden: btn.hidden,
      pressedAll: document.querySelector('#tier-filter button[data-tier="all"]').getAttribute("aria-pressed"),
      meta: meta.textContent,
      li: __T.listCount(),
    };
    return { initial, shown, after };
  })()`);
  check("B1 reset-all button hidden by default; shown at meta row right when filtering; click restores all", b1.initial.hidden === true && b1.initial.display === "none" && b1.shown.hidden === false && b1.shown.label === "清除全部筛选" && b1.shown.display && b1.shown.inRow && b1.shown.rightOfMeta && b1.after.hidden === true && b1.after.pressedAll === "true" && b1.after.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && b1.after.li === TOTAL, JSON.stringify(b1));

  await nav(BASE + "?province=" + encodeURIComponent("河南省") + "&year=208");
  const b1b = await ev(`({ hidden: document.getElementById("list-reset").hidden, label: document.getElementById("list-reset").textContent.trim() })`);
  check("B1 reset button visible with URL filters (province+year)", b1b.hidden === false && b1b.label === "清除全部筛选", JSON.stringify(b1b));

  // 16.2 B2 选中点位回写 ?site=、弹窗「复制链接」、切视图清掉 ?site=
  await nav(BASE);
  const b2 = await ev(`(async () => {
    const list = document.getElementById("site-list");
    const rows = [...list.querySelectorAll("li[data-id]")];
    const id0 = rows[0].dataset.id;
    rows[0].click();
    const url1 = __T.param("site");
    const pop = document.querySelector(".leaflet-popup .popup");
    const copyBtn = pop ? pop.querySelector(".popup-copy-link[data-copy-link]") : null;
    const label0 = copyBtn ? copyBtn.textContent.trim() : null;
    let copied = null;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { copied = t; } }, configurable: true });
    const expect = location.href;
    if (copyBtn) copyBtn.click();
    await new Promise(r => setTimeout(r, 60));
    const label1 = copyBtn ? copyBtn.textContent.trim() : null;
    const otherId = rows[rows.length - 1].dataset.id;
    allFeatures.find(it => it.feature.properties.id === otherId).layer.openPopup();
    const url2 = __T.param("site");
    location.hash = "#tombs";
    await new Promise(r => setTimeout(r, 320));
    const siteAfterTheme = __T.param("site");
    return { id0, url1, otherId, url2, label0, label1, copied, expect, siteAfterTheme, theme: document.body.classList.contains("theme-tombs") };
  })()`);
  check("B2 selection writes ?site= (list click & map popup) and copy-link copies the deep link", b2.url1 === b2.id0 && b2.url2 === b2.otherId && b2.label0 === "复制链接" && b2.label1 === "已复制" && b2.copied === b2.expect && b2.copied.includes("site=" + b2.id0), JSON.stringify(b2));
  check("B2 switching view clears ?site= (activeId reset)", b2.theme && b2.siteAfterTheme === null, JSON.stringify({ theme: b2.theme, site: b2.siteAfterTheme }));

  // 16.3 B4 年份滑杆 rAF 合帧：同一帧连发只应用一次；change 同步冲刷
  await nav(BASE);
  const b4 = await ev(`(async () => {
    const s = document.getElementById("year-slider");
    const orig = applyFilter;
    let calls = 0;
    window.applyFilter = function (...args) { calls++; return orig.apply(this, args); };
    for (const y of ["200", "205", "210", "215", "220"]) {
      s.value = y;
      s.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const syncState = { year: timelineYear, param: __T.param("year"), calls };
    await new Promise(r => setTimeout(r, 110));
    const afterFrame = { calls, year: timelineYear, param: __T.param("year"), label: document.getElementById("year-label").textContent };
    s.value = "225";
    s.dispatchEvent(new Event("input", { bubbles: true }));
    s.dispatchEvent(new Event("change", { bubbles: true }));
    const afterChange = { calls, year: timelineYear, param: __T.param("year") };
    window.applyFilter = orig;
    return { syncState, afterFrame, afterChange };
  })()`);
  check("B4 slider input coalesces to one apply per frame; change flushes synchronously", b4.syncState.year === null && b4.syncState.param === null && b4.syncState.calls === 0 && b4.afterFrame.calls === 1 && b4.afterFrame.year === 220 && b4.afterFrame.param === "220" && b4.afterFrame.label === "公元 220 年" && b4.afterChange.calls === 2 && b4.afterChange.year === 225 && b4.afterChange.param === "225", JSON.stringify(b4));

  // 16.4 B5 下拉菜单与底部面板进入过渡（no-preference 生效；关闭保持即时）
  await setMotion("no-preference");
  await nav(BASE);
  const b5 = await ev(`(() => {
    if (document.getElementById("more-filters").classList.contains("collapsed")) document.getElementById("more-filters-toggle").click();
    const chev = document.getElementById("person-chevron");
    chev.click();
    const menu = document.getElementById("people-list");
    const mcs = getComputedStyle(menu);
    const menuAnim = { name: mcs.animationName, dur: mcs.animationDuration, shown: !menu.hidden };
    chev.click();
    document.getElementById("timeline-toggle").click();
    const panel = document.getElementById("timeline-panel");
    const pcs = getComputedStyle(panel);
    const panelAnim = { name: pcs.animationName, dur: pcs.animationDuration, shown: pcs.display !== "none" };
    document.getElementById("timeline-toggle").click();
    const closed = getComputedStyle(panel).display === "none";
    return { menuAnim, panelAnim, closed };
  })()`);
  const durOk = (d) => { const v = parseFloat(d); return v >= 0.1 && v <= 0.25; };
  check("B5 dropdown & bottom panel animate in (160-180ms) while close stays instant", b5.menuAnim.shown && b5.menuAnim.name === "menu-in" && durOk(b5.menuAnim.dur) && b5.panelAnim.shown && b5.panelAnim.name === "panel-in" && durOk(b5.panelAnim.dur) && b5.closed, JSON.stringify(b5));
  await setMotion("reduce");

  // 16.5 B3 移动端触控热区（390×844 视口）
  await setMobile(390, 844);
  await nav(BASE + "?year=208");
  await sleep(150);
  const m3 = await ev(`(() => {
    const h = __T.size;
    const cap = h("#timeline-toggle");
    const close = h("#timeline-close");
    const reset = h("#year-reset");
    const tick = h(".timeline-tick");
    const evBtn0 = document.querySelector("#timeline-events .tl-event-btn");
    if (evBtn0) evBtn0.click();
    const evBtn = h("#timeline-events .tl-event-btn");
    const tlSite = h("#timeline-events .tl-site");
    document.getElementById("filter-toggle").click();
    document.getElementById("event-chevron").click();
    const evOpt = h("#event-list .people-option");
    document.getElementById("person-chevron").click();
    const opt = h("#people-list .people-option");
    return { vw: window.innerWidth, cap, close, reset, tick, evBtn, tlSite, evOpt, opt };
  })()`);
  check("B3 mobile (390px) touch targets: tick>=16, close>=32, reset/capsule/tl-site>=32, event options>=36", m3.vw === 390 && !!m3.tick && Math.min(m3.tick.w, m3.tick.h) >= 16 && !!m3.close && m3.close.w >= 32 && m3.close.h >= 32 && !!m3.reset && m3.reset.h >= 32 && !!m3.cap && m3.cap.h >= 32 && !!m3.tlSite && m3.tlSite.h >= 32 && !!m3.evBtn && m3.evBtn.h >= 36 && !!m3.evOpt && m3.evOpt.h >= 36 && !!m3.opt && m3.opt.h >= 36, JSON.stringify(m3));

  // 16.6 统一玻璃材质与层级：侧栏无右缘边线、图例/时间轴/事件线/弹窗同款玻璃（.45 + blur24）、下拉与搜索历史实底不透明、时间轴压在侧栏之上、弹层统一 panel-in
  await setMobile();
  await setMotion("no-preference");
  await nav(BASE);
  await sleep(250);
  const g1 = await ev(`(() => {
    const sb = getComputedStyle(document.getElementById("sidebar"));
    const lg = getComputedStyle(document.querySelector("#legend .legend-panel"));
    const menu = getComputedStyle(document.getElementById("people-list"));
    const hist = getComputedStyle(document.getElementById("search-history"));
    const blurOf = (s) => s.backdropFilter || s.webkitBackdropFilter || "";
    return { edge: sb.borderRightColor, edgeW: sb.borderRightWidth, legend: __T.glassStyle(lg), menuBg: menu.backgroundColor, menuBlur: blurOf(menu), histBg: hist.backgroundColor, histBlur: blurOf(hist) };
  })()`);
  check("glass panels: sidebar no edge line, legend glass, dropdown/search-history opaque without blur", g1.edgeW === "0px" && g1.legend && g1.menuBg === "rgb(250, 250, 248)" && g1.histBg === "rgb(250, 250, 248)" && g1.menuBlur === "none" && g1.histBlur === "none", JSON.stringify(g1));
  await nav(BASE + "?year=208");
  await sleep(300);
  const g2 = await ev(`(() => {
    const p = document.getElementById("timeline-panel");
    const r = p.getBoundingClientRect();
    const top = document.elementFromPoint(250, Math.round(r.top + r.height / 2));
    const cs = getComputedStyle(p);
    return { z: Number(getComputedStyle(document.getElementById("timeline")).zIndex), sidebarZ: Number(getComputedStyle(document.getElementById("sidebar")).zIndex), above: !!(top && top.closest("#timeline-panel")), glass: __T.glassStyle(cs), anim: cs.animationName === "panel-in" };
  })()`);
  check("timeline panel sits above sidebar & uses unified glass + panel-in", g2.z > g2.sidebarZ && g2.above && g2.glass && g2.anim, JSON.stringify(g2));
  await nav(BASE);
  const g2b = await ev(`(() => {
    if (document.getElementById("more-filters").classList.contains("collapsed")) document.getElementById("more-filters-toggle").click();
    document.getElementById("event-chevron").click();
    const menu = document.getElementById("event-list");
    const cs = getComputedStyle(menu);
    const blurOf = (s) => s.backdropFilter || s.webkitBackdropFilter || "";
    return { shown: !menu.hidden, count: menu.querySelectorAll(".people-option").length, bg: cs.backgroundColor, blur: blurOf(cs) };
  })()`);
  check("sidebar event picker opens opaque dropdown (no blur) listing all events", g2b.shown && g2b.count === eventsData.length && g2b.bg === "rgb(250, 250, 248)" && g2b.blur === "none", JSON.stringify(g2b));
  await nav(BASE + "?site=sc-zigong-huanhougong");
  await sleep(1200);
  const g3 = await ev(`(() => {
    const w = document.querySelector(".leaflet-popup-content-wrapper");
    if (!w) return { missing: true };
    const cs = getComputedStyle(w);
    const tip = getComputedStyle(document.querySelector(".leaflet-popup-tip"));
    return { glass: __T.glassStyle(cs), anim: cs.animationName === "panel-in", tip: __T.glassBg(tip) };
  })()`);
  check("popup card uses unified glass + panel-in (tip matches)", g3.glass && g3.anim && g3.tip, JSON.stringify(g3));
  await setMotion("reduce");

  // ---------- 17. 交互打磨批③（悬停联动高亮 / 复位视野 / 列表键盘遍历 / 搜索与读屏无障碍 / 弹窗无障碍 / 移动端补漏热区） ----------
  // 17.1 悬停联动高亮：省份下拉选项 hover → 该省可见点位强调 + 其余淡化；离开清空；列表项 hover → 单点强调
  await nav(BASE);
  const h1 = await ev(`(async () => {
    const chev = document.getElementById("province-chevron");
    const menu = document.getElementById("province-list");
    chev.click();
    const opt = [...menu.querySelectorAll("button[data-value]")].find(b => b.dataset.value === "河南省");
    const before = { hovering: map.getContainer().classList.contains("province-hovering"), provCount: document.querySelectorAll(".leaflet-marker-icon.prov-hover").length };
    if (opt) opt.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await new Promise(r => setTimeout(r, 220));
    const dimEl = document.querySelector(".leaflet-marker-icon.site-icon:not(.prov-hover)");
    const hiEl = document.querySelector(".leaflet-marker-icon.prov-hover .site-pin, .leaflet-marker-icon.prov-hover .site-cluster");
    const directExpect = allFeatures.filter(it => it.layer._visible && it.feature.properties.province === "河南省" && it.layer.getElement()).length;
    const clusterExpect = siteClusters.getLayers().filter(layer => layer._siteClusterItems?.some(it => it.layer._visible && it.feature.properties.province === "河南省")).length;
    const during = {
      hovering: map.getContainer().classList.contains("province-hovering"),
      provCount: document.querySelectorAll(".leaflet-marker-icon.prov-hover").length,
      expect: directExpect + clusterExpect,
      dimOpacity: dimEl ? parseFloat(getComputedStyle(dimEl).opacity) : null,
      hiTransform: hiEl ? getComputedStyle(hiEl).transform : "",
    };
    menu.dispatchEvent(new MouseEvent("mouseleave"));
    const afterLeave = { hovering: map.getContainer().classList.contains("province-hovering"), provCount: document.querySelectorAll(".leaflet-marker-icon.prov-hover").length };
    const li = document.querySelector("#site-list li[data-id]");
    li.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await new Promise(r => setTimeout(r, 60));
    const listHover = { count: document.querySelectorAll(".leaflet-marker-icon.list-hover").length, id: li.dataset.id };
    li.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
    const listAfter = document.querySelectorAll(".leaflet-marker-icon.list-hover").length;
    chev.click();
    return { before, during, afterLeave, listHover, listAfter };
  })()`);
  const hiScale = parseFloat((h1.during.hiTransform.match(/matrix\(([^,]+)/) || [])[1] || "1");
  check("17.1 hover province option highlights its pins/clusters & dims others; leave clears; list hover highlights one marker", !h1.before.hovering && h1.before.provCount === 0 && h1.during.hovering && h1.during.expect > 0 && h1.during.provCount === h1.during.expect && h1.during.dimOpacity !== null && h1.during.dimOpacity < 0.5 && hiScale > 1.05 && !h1.afterLeave.hovering && h1.afterLeave.provCount === 0 && h1.listHover.count === 1 && h1.listAfter === 0, JSON.stringify({ ...h1, hiScale }));

  // 17.2 复位视野控件：右上角图层按钮下方依次为放大/缩小与复位；点击后回到可见点位全览
  const rv = await ev(`(() => {
    const btn = document.querySelector(".leaflet-control-reset-view button");
    if (!btn) return { missing: true };
    const rect = btn.getBoundingClientRect();
    const zoomRect = document.querySelector(".leaflet-control-zoom").getBoundingClientRect();
    const zoomBtnRect = document.querySelector(".leaflet-control-zoom-in").getBoundingClientRect();
    const layersRect = document.querySelector(".leaflet-control-layers").getBoundingClientRect();
    const resetCtrlRect = document.querySelector(".leaflet-control-reset-view").getBoundingClientRect();
    map.setView([40, 100], 10, { animate: false });
    const before = { zoom: map.getZoom() };
    btn.click();
    const b = map.getBounds();
    return {
      rect: { w: Math.round(rect.width), h: Math.round(rect.height), belowZoom: rect.top >= zoomRect.bottom - 1, leftAligned: Math.abs(rect.left - zoomBtnRect.left) <= 1 },
      stack: {
        layersAboveZoom: zoomRect.top >= layersRect.bottom - 1,
        zoomAboveReset: resetCtrlRect.top >= zoomRect.bottom - 1,
        centered: Math.abs((layersRect.left + layersRect.right) / 2 - (zoomRect.left + zoomRect.right) / 2) <= 1 && Math.abs((zoomRect.left + zoomRect.right) / 2 - (resetCtrlRect.left + resetCtrlRect.right) / 2) <= 1,
        rightSide: layersRect.left > window.innerWidth / 2 && zoomRect.left > window.innerWidth / 2 && resetCtrlRect.left > window.innerWidth / 2,
      },
      title: btn.title, aria: btn.getAttribute("aria-label"),
      zoomInTitle: document.querySelector(".leaflet-control-zoom-in").title,
      zoomOutTitle: document.querySelector(".leaflet-control-zoom-out").title,
      zoomInAria: document.querySelector(".leaflet-control-zoom-in").getAttribute("aria-label"),
      zoomOutAria: document.querySelector(".leaflet-control-zoom-out").getAttribute("aria-label"),
      before, afterZoom: map.getZoom(), bounds: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()],
    };
  })()`);
  check("17.2 reset-view & zoom controls sit below top-right layers button in one centered column, reset fits visible points, zoom tooltips in Chinese", !rv.missing && rv.rect.w >= 26 && rv.rect.h >= 26 && rv.rect.belowZoom && rv.rect.leftAligned && rv.stack.layersAboveZoom && rv.stack.zoomAboveReset && rv.stack.centered && rv.stack.rightSide && rv.title === "复位" && rv.aria === "复位视野" && rv.zoomInTitle === "放大" && rv.zoomOutTitle === "缩小" && rv.zoomInAria === "放大" && rv.zoomOutAria === "缩小" && rv.before.zoom === 10 && rv.afterZoom < 10 && rv.bounds[0] > 10 && rv.bounds[0] < 30 && rv.bounds[2] > 38 && rv.bounds[2] < 52, JSON.stringify(rv));

  // 17.3 列表键盘遍历：roving tabindex（仅一档 0）、↑↓/Home/End 移动焦点、Enter 选中
  const k1 = await ev(`(() => {
    const list = document.getElementById("site-list");
    const rows = [...list.querySelectorAll("li[data-id]")];
    const t0 = { tab0: rows.filter(li => li.tabIndex === 0).length, firstTab: rows.findIndex(li => li.tabIndex === 0), total: rows.length };
    rows[0].focus();
    const focused0 = document.activeElement === rows[0];
    rows[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const down = { eq: document.activeElement === rows[1], tab0: rows.filter(li => li.tabIndex === 0).length };
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    const end = { eq: document.activeElement === rows[rows.length - 1] };
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    const home = { eq: document.activeElement === rows[0] };
    rows[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    const upStay = { eq: document.activeElement === rows[0] };
    rows[0].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const entered = { popup: document.querySelectorAll(".leaflet-popup .popup").length, active: list.querySelector("li[data-id].active")?.dataset.id || null };
    document.activeElement.blur();
    return { t0, focused0, down, end, home, upStay, entered, firstId: rows[0].dataset.id };
  })()`);
  check("17.3 list roving tabindex (single tab stop) & arrow/Home/End focus + Enter selects", k1.t0.tab0 === 1 && k1.t0.firstTab === 0 && k1.t0.total === TOTAL && k1.focused0 && k1.down.eq && k1.down.tab0 === 1 && k1.end.eq && k1.home.eq && k1.upStay.eq && k1.entered.popup === 1 && k1.entered.active === k1.firstId, JSON.stringify(k1));

  // 17.4 弹窗无障碍：复制链接按钮 aria-live、纠错链接标题带点位 ID（Issue Form 不能预填正文，改预填标题）
  const popA = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup .popup");
    const btn = pop ? pop.querySelector(".popup-copy-link") : null;
    const link = pop ? pop.querySelector(".popup-feedback a") : null;
    return { live: btn?.getAttribute("aria-live") || null, href: link ? decodeURIComponent(link.getAttribute("href")) : "", activeId: document.querySelector("#site-list li[data-id].active")?.dataset.id || null };
  })()`);
  check("17.4 popup copy button aria-live=polite & correction link title carries site id", popA.live === "polite" && popA.href.includes("【纠错】") && !!popA.activeId && popA.href.includes(popA.activeId) && popA.activeId === k1.firstId, JSON.stringify(popA));

  // 17.5 搜索框属性 + Esc 清空还原 + 读屏播报（#list-meta role=status、滑杆 aria-valuetext）
  const a11 = await ev(`(() => {
    const s = document.getElementById("search");
    const slider = document.getElementById("year-slider");
    const out = {
      attrs: { ac: s.getAttribute("autocomplete"), sp: s.getAttribute("spellcheck"), ek: s.getAttribute("enterkeyhint") },
      role: document.getElementById("list-meta").getAttribute("role"),
      vt0: slider.getAttribute("aria-valuetext"),
    };
    s.value = "武侯"; s.dispatchEvent(new Event("input", { bubbles: true }));
    out.typed = { li: __T.listCount(), clearHidden: document.getElementById("search-clear").hidden };
    s.focus();
    s.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    out.afterEsc = { val: s.value, li: __T.listCount(), focused: document.activeElement === s, clearHidden: document.getElementById("search-clear").hidden };
    document.querySelector('#timeline-ticks .timeline-tick[data-year="208"]').click();
    out.vt1 = slider.getAttribute("aria-valuetext");
    document.getElementById("year-reset").click();
    out.vt2 = slider.getAttribute("aria-valuetext");
    return out;
  })()`);
  check("17.5 search attrs + Esc clears & keeps focus; list-meta role=status; slider aria-valuetext follows year", a11.attrs.ac === "off" && a11.attrs.sp === "false" && a11.attrs.ek === "search" && a11.role === "status" && a11.vt0 === "全部年代" && a11.typed.li > 0 && a11.typed.li < TOTAL && !a11.typed.clearHidden && a11.afterEsc.val === "" && a11.afterEsc.li === TOTAL && a11.afterEsc.focused && a11.afterEsc.clearHidden && a11.vt1 === "公元 208 年" && a11.vt2 === "全部年代", JSON.stringify(a11));

  // 17.6 移动端补漏热区：弹窗关闭钮 / 复制链接 / 空态清除筛选 / 复位视野（390×844）
  await setMobile(390, 844);
  await nav(BASE + "?site=sc-chengdu-wuhouci");
  await sleep(250);
  const m4 = await ev(`(() => {
    const h = __T.size;
    const card = document.getElementById("mobile-card");
    const pop = document.querySelector(".leaflet-popup");
    return { vw: window.innerWidth, close: h(".mobile-card-close"), copy: h(".mobile-card .popup-copy-link"), cardShown: !card.hidden, floatingHidden: !pop || getComputedStyle(pop).display === "none", resetView: h(".leaflet-control-reset-view button") };
  })()`);
  await nav(BASE + "?province=" + encodeURIComponent(zeroCase.prov) + "&year=" + zeroCase.y);
  const m4b = await ev(`(() => { const el = document.querySelector("#site-list li.list-empty .list-empty-reset"); const r = el ? el.getBoundingClientRect() : null; return r ? { w: Math.round(r.width), h: Math.round(r.height) } : null; })()`);
  await setMobile();
  check("17.6 mobile extra touch targets: bottom card close>=40, copy link>=30, empty reset>=32, reset-view>=32", m4.vw === 390 && m4.cardShown && m4.floatingHidden && !!m4.close && m4.close.w >= 40 && m4.close.h >= 40 && !!m4.copy && m4.copy.h >= 30 && !!m4.resetView && m4.resetView.w >= 32 && m4.resetView.h >= 32 && !!m4b && m4b.h >= 32, JSON.stringify({ ...m4, emptyReset: m4b }));

  // 16.7 刷新不自动重开上次手动点开的点位（history.state.sitePicked 标记 + 清理 ?site=）；新开深链仍直达并整体居中
  await setMotion("reduce");
  await nav(BASE);
  await sleep(200);
  const u1 = await ev(`(() => {
    const row = document.querySelector("#site-list li[data-id]");
    row.click();
    return { id: row.dataset.id, search: location.search, picked: !!(history.state && history.state.sitePicked) };
  })()`);
  await sleep(600);
  await send("Page.reload");
  await waitReady();
  await sleep(200);
  const u2 = await ev(`(() => ({ popups: document.querySelectorAll(".leaflet-popup").length, search: location.search, active: document.querySelectorAll("#site-list li.active").length }))()`);
  check("reload after picking a site does not auto-open popup & cleans ?site=", /site=/.test(u1.search) && u1.picked && u2.popups === 0 && !/site=/.test(u2.search) && u2.active === 0, JSON.stringify({ u1, u2 }));
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  await nav(BASE + "?site=" + encodeURIComponent(u1.id));
  await sleep(450);
  const u3 = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup");
    const mr = map.getContainer().getBoundingClientRect();
    const pr = pop ? pop.getBoundingClientRect() : null;
    const sb = document.getElementById("sidebar").getBoundingClientRect();
    const collapsed = document.body.classList.contains("sidebar-collapsed");
    const sidebarInset = collapsed ? 0 : Math.max(0, Math.min(mr.width, sb.right - mr.left));
    const topInset = Math.max(0, Math.min(mr.height, document.getElementById("topbar").getBoundingClientRect().bottom - mr.top));
    const visCx = (mr.left + sidebarInset + mr.right) / 2;
    const visCy = (mr.top + topInset + mr.bottom) / 2;
    return {
      open: !!pop, collapsed,
      dx: pr ? Math.round((pr.left + pr.right) / 2 - visCx) : null,
      dy: pr ? Math.round((pr.top + pr.bottom) / 2 - visCy) : null,
      clearsSidebar: !pr || collapsed || pr.left >= sb.right - 1,
      sidebarRight: Math.round(sb.right),
      popupLeft: pr ? Math.round(pr.left) : null,
    };
  })()`);
  check("fresh deep link ?site= centers popup in visible map area (below topbar, right of sidebar) without covering sidebar", u3.open && !u3.collapsed && Math.abs(u3.dx) <= 3 && Math.abs(u3.dy) <= 3 && u3.clearsSidebar, JSON.stringify(u3));

  // 16.7b 侧栏收起时弹窗按整屏地图可见区域居中
  await nav(BASE);
  await ev(`sessionStorage.setItem("sanguo-atlas:sidebar-collapsed", "1")`);
  await nav(BASE + "?site=" + encodeURIComponent(u1.id));
  await sleep(450);
  const u3b = await ev(`(() => {
    const pop = document.querySelector(".leaflet-popup");
    const mr = map.getContainer().getBoundingClientRect();
    const pr = pop ? pop.getBoundingClientRect() : null;
    const topInset = Math.max(0, Math.min(mr.height, document.getElementById("topbar").getBoundingClientRect().bottom - mr.top));
    return {
      open: !!pop,
      collapsed: document.body.classList.contains("sidebar-collapsed"),
      dx: pr ? Math.round((pr.left + pr.right) / 2 - (mr.left + mr.right) / 2) : null,
      dy: pr ? Math.round((pr.top + pr.bottom) / 2 - (mr.top + topInset + mr.bottom) / 2) : null,
    };
  })()`);
  check("fresh deep link with collapsed sidebar centers popup in full map viewport (below topbar)", u3b.open && u3b.collapsed && Math.abs(u3b.dx) <= 3 && Math.abs(u3b.dy) <= 3, JSON.stringify(u3b));
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);

  // 16.7c 时间轴展开（自动收起侧栏）时打开点位：关时间轴、恢复侧栏，弹窗按恢复后的可见区域居中（不受侧栏滑入过渡影响）
  await nav(BASE);
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  const u3c = await ev(`(async () => {
    document.getElementById("timeline-toggle").click();
    const opened = await __T.waitFor(() => document.body.classList.contains("timeline-open") && document.body.classList.contains("sidebar-collapsed"));
    document.querySelector("#site-list li[data-id]").click();
    await __T.waitFor(() => !!document.querySelector(".leaflet-popup"), 800);
    const pr = document.querySelector(".leaflet-popup")?.getBoundingClientRect();
    const mr = map.getContainer().getBoundingClientRect();
    const sw = document.getElementById("sidebar").offsetWidth;
    const topInset = Math.max(0, Math.min(mr.height, document.getElementById("topbar").getBoundingClientRect().bottom - mr.top));
    const out = {
      opened,
      collapsedAfter: document.body.classList.contains("sidebar-collapsed"),
      timelineAfter: document.body.classList.contains("timeline-open"),
      popup: !!pr,
      dx: pr ? Math.round((pr.left + pr.right) / 2 - (mr.left + sw + mr.right) / 2) : null,
      dy: pr ? Math.round((pr.top + pr.bottom) / 2 - (mr.top + topInset + mr.bottom) / 2) : null,
      sw,
    };
    map.closePopup();
    return out;
  })()`);
  check("opening popup while timeline auto-collapsed restores sidebar and centers popup in restored visible area", u3c.opened && !u3c.collapsedAfter && !u3c.timelineAfter && u3c.popup && u3c.sw >= 240 && Math.abs(u3c.dx) <= 3 && Math.abs(u3c.dy) <= 3, JSON.stringify(u3c));

  // 16.8 选择省份只定位到省级视野（fitBounds maxZoom 7），小直辖市不放大到街级
  await setMotion("reduce");
  await nav(BASE + "?province=" + encodeURIComponent("北京市"));
  await sleep(150);
  const pz1 = await ev(`(() => { const b = map.getBounds(); return { zoom: map.getZoom(), shown: __T.listCount(), inView: allFeatures.filter(it => it.layer._visible).every(it => b.contains([it.feature.properties.lat, it.feature.properties.lng])) }; })()`);
  await nav(BASE);
  await sleep(150);
  await ev(`!!__T.setSelect("province-filter", "浙江省")`);
  await sleep(200);
  const pz2 = await ev(`(() => ({ zoom: map.getZoom(), shown: __T.listCount() }))()`);
  check("province selection fits province view with maxZoom 7 (no street-level zoom)", pz1.shown >= 1 && pz1.zoom >= 5 && pz1.zoom <= 7 && pz1.inView && pz2.shown > 0 && pz2.zoom <= 7, JSON.stringify({ pz1, pz2 }));

  // ---------- 18. 交互打磨批④：全站毛玻璃（顶栏浮层玻璃 + 地图延伸至顶栏下方 + 地图控件玻璃化） ----------
  await nav(BASE);
  await sleep(150);
  const g5 = await ev(`(() => {
    const tbEl = document.getElementById("topbar");
    const cs = getComputedStyle(tbEl);
    const mr = document.getElementById("map-wrap").getBoundingClientRect();
    const lr = document.getElementById("layout").getBoundingClientRect();
    const tb = tbEl.getBoundingClientRect();
    const sb = document.getElementById("sidebar").getBoundingClientRect();
    const zoom = document.querySelector(".leaflet-control-zoom").getBoundingClientRect();
    const resetv = document.querySelector(".leaflet-control-reset-view").getBoundingClientRect();
    const layers = document.querySelector(".leaflet-control-layers").getBoundingClientRect();
    const rootVar = getComputedStyle(document.documentElement).getPropertyValue("--topbar-h").trim();
    const earlyScript = document.querySelector("#topbar + script");
    const listScroll = getComputedStyle(document.getElementById("site-list")).scrollbarColor;
    return {
      pos: cs.position, glass: __T.glassStyle(cs), z: Number(cs.zIndex),
      vh: window.innerHeight,
      earlyTopbar: !!earlyScript && /--topbar-h/.test(earlyScript.textContent || ""),
      earlySidebar: !!earlyScript && /sanguo-atlas:sidebar-collapsed/.test(earlyScript.textContent || ""),
      listScroll,
      mapTop: Math.round(mr.top), layoutH: Math.round(lr.height), mapH: Math.round(mr.height),
      overlap: tb.bottom > mr.top + 10,
      sidebarTop: Math.round(sb.top), tbBottom: Math.round(tb.bottom), tbH: Math.round(tb.height),
      zoomTop: Math.round(zoom.top), resetTop: Math.round(resetv.top), layersTop: Math.round(layers.top),
      rootVar,
    };
  })()`);
  check("18.1 topbar is glass overlay above full-height map (map starts y=0, sidebar & leaflet controls offset below topbar, list scrollbar red)", g5.pos === "absolute" && g5.glass && g5.z > 1500 && g5.mapTop === 0 && g5.layoutH === g5.vh && g5.mapH === g5.vh && g5.overlap && g5.earlyTopbar && g5.listScroll.includes("rgb(178, 58, 46)") && Math.abs(g5.sidebarTop - g5.tbBottom) <= 1 && parseInt(g5.rootVar) >= g5.tbH - 1 && parseInt(g5.rootVar) <= g5.tbH + 1 && g5.zoomTop >= g5.tbBottom - 1 && g5.resetTop >= g5.tbBottom - 1 && g5.layersTop >= g5.tbBottom - 1, JSON.stringify(g5));

  // 18.1b 刷新首帧即恢复侧栏收起状态（内联脚本位于侧栏之前，先于 app.js 生效；避免先展开再滑出）
  await ev(`sessionStorage.setItem("sanguo-atlas:sidebar-collapsed", "1")`);
  await send("Page.reload");
  await waitReady();
  const g5b = await ev(`(() => {
    const earlyScript = document.querySelector("#topbar + script");
    const sb = document.getElementById("sidebar");
    const toggleScript = document.getElementById("sidebar-toggle")?.nextElementSibling;
    return {
      beforeSidebar: !!earlyScript && !!(earlyScript.compareDocumentPosition(sb) & Node.DOCUMENT_POSITION_FOLLOWING),
      earlySidebar: !!earlyScript && /sanguo-atlas:sidebar-collapsed/.test(earlyScript.textContent || "") && /sessionStorage/.test(earlyScript.textContent || "") && /max-width: 760px/.test(earlyScript.textContent || ""),
      toggleScript: !!toggleScript && toggleScript.tagName === "SCRIPT" && /aria-expanded/.test(toggleScript.textContent || ""),
      collapsed: document.body.classList.contains("sidebar-collapsed"),
      label: document.getElementById("sidebar-toggle").getAttribute("aria-label"),
      expanded: document.getElementById("sidebar-toggle").getAttribute("aria-expanded"),
    };
  })()`);
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  check("18.1b collapsed sidebar restored before first paint (early inline script precedes sidebar; reload keeps collapsed & toggle label synced)", g5.earlySidebar && g5b.beforeSidebar && g5b.earlySidebar && g5b.toggleScript && g5b.collapsed && g5b.label === "展开" && g5b.expanded === "false", JSON.stringify(g5b));

  // 18.1b2 旧版 localStorage 残留收起标记不生效（升级路径：无 sessionStorage 记录即展开）
  await ev(`localStorage.setItem("sanguo-atlas:sidebar-collapsed", "1")`);
  await send("Page.reload");
  await waitReady();
  const g5b2 = await ev(`({ collapsed: document.body.classList.contains("sidebar-collapsed"), storedSession: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed"), storedLocal: localStorage.getItem("sanguo-atlas:sidebar-collapsed"), label: document.getElementById("sidebar-toggle").getAttribute("aria-label"), expanded: document.getElementById("sidebar-toggle").getAttribute("aria-expanded") })`);
  await ev(`localStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  check("18.1b2 legacy localStorage sidebar flag ignored (no sessionStorage record expands with toggle label 收起)", !g5b2.collapsed && g5b2.storedSession === null && g5b2.storedLocal === "1" && g5b2.label === "收起" && g5b2.expanded === "true", JSON.stringify(g5b2));

  // 18.1c 侧栏收起态只存 sessionStorage：无记录展开 → 收起记住并刷新保持 → 展开记住并刷新保持
  await send("Page.reload");
  await waitReady();
  const g5c0 = await ev(`({ collapsed: document.body.classList.contains("sidebar-collapsed"), stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed"), legacy: localStorage.getItem("sanguo-atlas:sidebar-collapsed") })`);
  await ev(`document.getElementById("sidebar-toggle").click()`);
  const g5c1 = await ev(`({ collapsed: document.body.classList.contains("sidebar-collapsed"), stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed"), legacy: localStorage.getItem("sanguo-atlas:sidebar-collapsed") })`);
  await send("Page.reload");
  await waitReady();
  const g5c2 = await ev(`({ collapsed: document.body.classList.contains("sidebar-collapsed"), stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed") })`);
  await ev(`document.getElementById("sidebar-toggle").click()`);
  const g5c3 = await ev(`({ collapsed: document.body.classList.contains("sidebar-collapsed"), stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed") })`);
  await send("Page.reload");
  await waitReady();
  const g5c4 = await ev(`({ collapsed: document.body.classList.contains("sidebar-collapsed"), stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed") })`);
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed"); localStorage.removeItem("sanguo-atlas:sidebar-collapsed"); true`);
  check("18.1c sidebar collapse persisted in sessionStorage only (fresh expands; collapse stores 1 & survives reload; expand stores 0 & survives reload)", !g5c0.collapsed && g5c0.stored === null && g5c0.legacy === null && g5c1.collapsed && g5c1.stored === "1" && g5c1.legacy === null && g5c2.collapsed && g5c2.stored === "1" && !g5c3.collapsed && g5c3.stored === "0" && !g5c4.collapsed && g5c4.stored === "0", JSON.stringify({ g5c0, g5c1, g5c2, g5c3, g5c4 }));

  const g6 = await ev(`(() => {
    const glass = __T.glass;
    return {
      zoom: glass(document.querySelector(".leaflet-control-zoom-in")),
      zoomOut: glass(document.querySelector(".leaflet-control-zoom-out")),
      reset: glass(document.querySelector(".leaflet-control-reset-view button")),
      layers: glass(document.querySelector(".leaflet-control-layers-toggle")),
      attribution: glass(document.querySelector(".leaflet-control-attribution")),
    };
  })()`);
  check("18.2 map controls (zoom / reset / layers / attribution) share unified glass", g6.zoom && g6.zoomOut && g6.reset && g6.layers && g6.attribution, JSON.stringify(g6));

  await send("DOM.enable");
  await send("CSS.enable");
  const docNode = (await send("DOM.getDocument")).root.nodeId;
  const forceStates = async (selector, states) => {
    const { nodeId } = await send("DOM.querySelector", { nodeId: docNode, selector });
    await send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: states });
  };
  await forceStates(".leaflet-control-zoom-in", ["hover", "focus"]);
  await forceStates(".leaflet-control-zoom-out", ["focus"]);
  await forceStates(".leaflet-control-reset-view button", ["hover", "focus"]);
  const g6b = await ev(`(() => {
    const style = (sel) => {
      const cs = getComputedStyle(document.querySelector(sel));
      return {
        glass: __T.glassStyle(cs),
        bg: cs.backgroundColor,
        blur: cs.backdropFilter || cs.webkitBackdropFilter || "",
        color: cs.color,
        tap: cs.webkitTapHighlightColor,
      };
    };
    const zIn = style(".leaflet-control-zoom-in");
    const zOut = style(".leaflet-control-zoom-out");
    const rst = style(".leaflet-control-reset-view button");
    const el = document.querySelector(".leaflet-control-zoom-out");
    el.classList.add("leaflet-disabled");
    const disabledGlass = __T.glass(el);
    el.classList.remove("leaflet-disabled");
    return {
      zoom: zIn.glass,
      zoomOut: zOut.glass,
      reset: rst.glass,
      disabledGlass,
      colors: [zIn.color, zOut.color, rst.color],
      tap: [zIn, zOut, rst].every((s) => s.tap === "rgba(0, 0, 0, 0)"),
    };
  })()`);
  // :active 按设计把底色换为 --glass-press-bg(.62)，与 hover/focus 的 .45 玻璃分开强开：先验 .45 玻璃，再验按压反馈
  await forceStates(".leaflet-control-zoom-in", ["hover", "focus", "active"]);
  await forceStates(".leaflet-control-reset-view button", ["hover", "focus", "active"]);
  const g6bActive = await ev(`(() => {
    const style = (sel) => {
      const cs = getComputedStyle(document.querySelector(sel));
      return { bg: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter || "", color: cs.color };
    };
    return { zoom: style(".leaflet-control-zoom-in"), reset: style(".leaflet-control-reset-view button") };
  })()`);
  await forceStates(".leaflet-control-zoom-in", []);
  await forceStates(".leaflet-control-zoom-out", []);
  await forceStates(".leaflet-control-reset-view button", []);
  const g6bActiveOk = [g6bActive.zoom, g6bActive.reset].every((s) => s.bg === "rgba(250, 250, 248, 0.62)" && s.blur.includes("blur(24px)") && s.color === "rgb(23, 23, 23)");
  const g6bHoverInk = g6b.colors.every((c) => c === "rgb(23, 23, 23)");
  check("18.2b zoom / reset controls keep unified glass on hover / focus / disabled, no tap highlight & slight active glass feedback (no white/blue flash)", g6b.zoom && g6b.zoomOut && g6b.reset && g6b.disabledGlass && g6bActiveOk && g6bHoverInk && g6b.tap, JSON.stringify({ hover: g6b, active: g6bActive }));

  await forceStates(".sidebar-toggle", ["hover"]);
  await forceStates("#legend .legend-toggle", ["hover"]);
  // hover 背景 / 边框 / 字色均走 .15s 过渡：按全部目标值轮询到位再读，避免固定 sleep 在慢机上读到过渡中间值（如边框 alpha 0.996、字色 24）
  await ev(`__T.waitFor(() => [".sidebar-toggle", "#legend .legend-toggle"].every((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const s = getComputedStyle(el);
    return s.backgroundColor === "rgba(250, 250, 248, 0.58)"
      && s.borderTopColor === "rgb(178, 58, 46)"
      && s.borderBottomColor === "rgb(178, 58, 46)"
      && s.color === "rgb(23, 23, 23)";
  }), 1500)`);
  const g6c = await ev(`(() => {
    const cs = (el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, blur: s.backdropFilter || s.webkitBackdropFilter || "", shadow: s.boxShadow, border: s.borderTopColor, bw: s.borderTopWidth, borderB: s.borderBottomColor, color: s.color, radius: s.borderRadius }; };
    const el = (sel) => document.querySelector(sel);
    const mapEl = document.getElementById("map");
    mapEl.classList.add("leaflet-touch");
    const bar = cs(el(".leaflet-bar"));
    const layers = cs(el(".leaflet-control-layers-toggle"));
    const reset = cs(el(".leaflet-control-reset-view button"));
    mapEl.classList.remove("leaflet-touch");
    const probe = document.createElement("span");
    document.body.appendChild(probe);
    probe.className = "badge tier1"; const t1 = cs(probe);
    probe.className = "badge tier2"; const t2 = cs(probe);
    probe.className = "badge approx"; const approxBadge = cs(probe);
    probe.remove();
    const root = getComputedStyle(document.documentElement);
    return {
      tokens: ["--line", "--line-soft", "--line-strong", "--glass-ctl-bg", "--glass-ctl-blur", "--glass-badge-bg", "--glass-badge-blur", "--hover-bg", "--glass-press-bg"].map((k) => root.getPropertyValue(k).trim()),
      search: cs(el("#search")),
      tierBtn: cs(el('#tier-filter button[data-tier="1"]')),
      listRow: cs(el("#site-list li")),
      badge: cs(el("#site-list li .item-sub .badge:not(.tier1):not(.tier2):not(.approx)")),
      approxBadge,
      sideToggle: cs(el(".sidebar-toggle")),
      legendToggle: cs(el("#legend .legend-toggle")),
      zoomFirst: (() => { const s = getComputedStyle(el(".leaflet-control-zoom-in")); return { tl: s.borderTopLeftRadius, tr: s.borderTopRightRadius, bl: s.borderBottomLeftRadius, br: s.borderBottomRightRadius }; })(),
      zoomLast: (() => { const s = getComputedStyle(el(".leaflet-control-zoom-out")); return { tl: s.borderTopLeftRadius, tr: s.borderTopRightRadius, bl: s.borderBottomLeftRadius, br: s.borderBottomRightRadius }; })(),
      t1, t2, bar, layers, reset,
    };
  })()`);
  await forceStates(".sidebar-toggle", []);
  await forceStates("#legend .legend-toggle", []);
  const toneOk = /23, 23, 23, \.12/.test(g6c.tokens[0]) && /23, 23, 23, \.07/.test(g6c.tokens[1]) && /23, 23, 23, \.20/.test(g6c.tokens[2]) && /250, 250, 248, \.58/.test(g6c.tokens[3]) && /blur\(12px\)/.test(g6c.tokens[4]) && /255, 255, 255, \.34/.test(g6c.tokens[5]) && /blur\(8px\)/.test(g6c.tokens[6]) && /23, 23, 23, \.06/.test(g6c.tokens[7]) && /250, 250, 248, \.62/.test(g6c.tokens[8]);
  const ctlGlass = [g6c.search, g6c.tierBtn].every((s) => s.bg === "rgba(250, 250, 248, 0.58)" && s.blur.includes("blur(12px)") && s.blur.includes("saturate(1.4)") && s.shadow.includes("inset") && s.border === "rgba(23, 23, 23, 0.2)");
  const badgeGlass = g6c.badge.bg === "rgba(255, 255, 255, 0.34)" && g6c.badge.blur.includes("blur(8px)") && g6c.badge.shadow.includes("inset") && g6c.t1.bg === "rgba(255, 255, 255, 0.34)" && g6c.t1.border === "rgb(178, 58, 46)" && g6c.t1.color === "rgb(178, 58, 46)" && g6c.t2.bg === "rgba(255, 255, 255, 0.34)" && g6c.t2.border === "rgba(23, 23, 23, 0.1)" && g6c.t2.color === "rgb(119, 119, 111)" && g6c.approxBadge.bg === "rgba(255, 255, 255, 0.34)" && g6c.approxBadge.blur.includes("blur(8px)");
  const hoverGlass = [g6c.sideToggle, g6c.legendToggle].every((s) => s.bg === "rgba(250, 250, 248, 0.58)" && s.blur.includes("blur(24px)") && s.border === "rgb(178, 58, 46)" && s.color === "rgb(23, 23, 23)");
  const linesOk = g6c.listRow.borderB === "rgba(23, 23, 23, 0.07)" && g6c.bar.border === "rgba(23, 23, 23, 0.2)" && g6c.bar.bw === "1px" && g6c.bar.shadow !== "none" && g6c.layers.border === "rgba(23, 23, 23, 0.2)" && g6c.layers.shadow !== "none" && g6c.reset.radius === "6px" && g6c.zoomFirst.tl === "5px" && g6c.zoomFirst.tr === "5px" && g6c.zoomLast.bl === "5px" && g6c.zoomLast.br === "5px";
  check("18.2c unified line tokens / control glass tier / badge glass / touch map-bar outline+shadow / no white hover on toggles", toneOk && ctlGlass && badgeGlass && hoverGlass && linesOk, JSON.stringify({ toneOk, ctlGlass, badgeGlass, hoverGlass, linesOk, g6c }));

  // 18.2d 右上角图层按钮：仅点击展开/收起正下方玻璃下拉面板，悬浮不触发展开或收起
  const lcBase = await ev(`(() => {
    const t = document.querySelector(".leaflet-control-layers-toggle");
    const r = t.getBoundingClientRect();
    const sr = document.getElementById("stats").getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), sx: Math.round(sr.left + sr.width / 2), sy: Math.round(sr.top + sr.height / 2) };
  })()`);
  const clickAt = async (x, y) => {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  };
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: lcBase.x, y: lcBase.y });
  await sleep(250);
  const lcHoverNoOpen = await ev(`!document.querySelector(".leaflet-control-layers").classList.contains("leaflet-control-layers-expanded")`);
  await clickAt(lcBase.x, lcBase.y);
  const lcOpen = await ev(`(async () => {
    await __T.waitFor(() => document.querySelector(".leaflet-control-layers").classList.contains("leaflet-control-layers-expanded"), 1500);
    const c = document.querySelector(".leaflet-control-layers");
    const t = c.querySelector(".leaflet-control-layers-toggle");
    const l = c.querySelector(".leaflet-control-layers-list");
    const br = t.getBoundingClientRect();
    const lr = l.getBoundingClientRect();
    const ls = getComputedStyle(l);
    const panelOnTop = [".leaflet-control-zoom-in", ".leaflet-control-reset-view button"].every((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && !!hit.closest(".leaflet-control-layers-list");
    });
    return {
      expanded: c.classList.contains("leaflet-control-layers-expanded"),
      ariaExpanded: t.getAttribute("aria-expanded"),
      toggleShown: getComputedStyle(t).display !== "none" && br.width > 0 && br.height > 0,
      below: lr.top >= br.bottom + 4,
      rightAligned: Math.abs(lr.right - br.right) <= 1,
      listShown: ls.display !== "none" && lr.height > 40,
      glass: ls.backgroundColor === "rgba(250, 250, 248, 0.45)" && (ls.backdropFilter || ls.webkitBackdropFilter || "").includes("blur(24px)"),
      title: t.title,
      panelOnTop,
    };
  })()`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 600, y: 500 });
  await sleep(250);
  const lcStaysOpen = await ev(`document.querySelector(".leaflet-control-layers").classList.contains("leaflet-control-layers-expanded")`);
  await clickAt(lcBase.x, lcBase.y);
  const lcToggleClosed = await ev(`__T.waitFor(() => !document.querySelector(".leaflet-control-layers").classList.contains("leaflet-control-layers-expanded") && document.querySelector(".leaflet-control-layers-toggle").getAttribute("aria-expanded") === "false", 1500)`);
  await clickAt(lcBase.x, lcBase.y);
  const lcReopened = await ev(`__T.waitFor(() => document.querySelector(".leaflet-control-layers").classList.contains("leaflet-control-layers-expanded"), 1500)`);
  await clickAt(lcBase.sx, lcBase.sy);
  const lcOutsideClosed = await ev(`__T.waitFor(() => !document.querySelector(".leaflet-control-layers").classList.contains("leaflet-control-layers-expanded"), 1500)`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 600, y: 500 });
  check("18.2d layers button opens glass dropdown below only on click (panel above zoom/reset; hover does not open/collapse; click toggle/outside closes)", lcHoverNoOpen && lcOpen.expanded && lcOpen.ariaExpanded === "true" && lcOpen.toggleShown && lcOpen.below && lcOpen.rightAligned && lcOpen.listShown && lcOpen.glass && lcOpen.panelOnTop && lcOpen.title === "图层" && lcStaysOpen && lcToggleClosed && lcReopened && lcOutsideClosed, JSON.stringify({ lcBase, lcHoverNoOpen, lcOpen, lcStaysOpen, lcToggleClosed, lcReopened, lcOutsideClosed }));

  await setMobile(390, 844);
  await nav(BASE);
  await sleep(150);
  const g7 = await ev(`(() => {
    const tbEl = document.getElementById("topbar");
    const tb = tbEl.getBoundingClientRect();
    const mr = document.getElementById("map-wrap").getBoundingClientRect();
    const lr = document.getElementById("layout").getBoundingClientRect();
    const zoom = document.querySelector(".leaflet-control-zoom").getBoundingClientRect();
    const layers = document.querySelector(".leaflet-control-layers").getBoundingClientRect();
    const rootVar = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--topbar-h"));
    const cs = getComputedStyle(tbEl);
    const tcs = getComputedStyle(document.getElementById("topbar").querySelector(".subtitle"));
    const tabs = document.getElementById("topbar").querySelector(".view-switch").getBoundingClientRect();
    return { tbH: Math.round(tb.height), rootVar, tbBottom: Math.round(tb.bottom), tabsInline: tabs.top >= tb.top - 1 && tabs.bottom <= tb.bottom + 1, subtitleHidden: tcs.display === "none", mapTop: Math.round(mr.top), layoutH: Math.round(lr.height), vh: window.innerHeight, zoomTop: Math.round(zoom.top), layersTop: Math.round(layers.top), glass: __T.glassStyle(cs) };
  })()`);
  await setMobile();
  check("18.3 mobile: topbar glass stays single-row compact, map starts y=0 & controls sit below floating topbar", g7.mapTop === 0 && g7.layoutH === g7.vh && g7.tbH >= 44 && g7.tbH <= 60 && g7.tabsInline && g7.subtitleHidden && Math.abs(g7.rootVar - g7.tbH) <= 1 && g7.zoomTop >= g7.tbBottom - 1 && g7.layersTop >= g7.tbBottom - 1 && g7.glass, JSON.stringify(g7));

  await setMobile(390, 844);
  await nav(BASE);
  await sleep(120);
  const g7b = await ev(`(() => {
    const mapEl = document.getElementById("map");
    mapEl.classList.add("leaflet-touch");
    const pick = (sel) => { const s = getComputedStyle(document.querySelector(sel)); return { border: s.borderTopColor, bw: s.borderTopWidth, shadow: s.boxShadow, radius: s.borderRadius }; };
    const out = { zoomBar: pick(".leaflet-control-zoom"), resetBar: pick(".leaflet-control-reset-view"), resetBtn: pick(".leaflet-control-reset-view button"), layers: pick(".leaflet-control-layers-toggle") };
    const corners = (sel) => { const s = getComputedStyle(document.querySelector(sel)); return { tl: s.borderTopLeftRadius, tr: s.borderTopRightRadius, bl: s.borderBottomLeftRadius, br: s.borderBottomRightRadius }; };
    out.zoomFirst = corners(".leaflet-control-zoom-in");
    out.zoomLast = corners(".leaflet-control-zoom-out");
    out.zoomH = Math.round(document.querySelector(".leaflet-control-zoom").getBoundingClientRect().height);
    mapEl.classList.remove("leaflet-touch");
    return out;
  })()`);
  await setMobile();
  check("18.3b mobile map controls (leaflet-touch) keep 1px strong outline, corner radii aligned & 6px radius", [g7b.zoomBar, g7b.resetBar, g7b.layers].every((s) => s.border === "rgba(23, 23, 23, 0.2)" && s.bw === "1px" && s.shadow !== "none" && s.shadow.includes("0.08")) && g7b.resetBtn.radius === "6px" && g7b.zoomFirst.tl === "5px" && g7b.zoomFirst.tr === "5px" && g7b.zoomLast.bl === "5px" && g7b.zoomLast.br === "5px" && g7b.zoomH >= 80, JSON.stringify(g7b));

  // 18.4 移动端 bottom sheet / 筛选抽屉 / 叠压与触控：默认半屏可看列表，筛选收抽屉带计数，选点自动收成 peek，胶囊不压版权行
  await setMobile(390, 844);
  await nav(BASE);
  await sleep(150);
  const m5 = await ev(`(async () => {
    const h = __T.size;
    const vh = window.innerHeight;
    const sbEl = document.getElementById("sidebar");
    const list = document.getElementById("site-list");
    const attr = document.querySelector(".leaflet-control-attribution").getBoundingClientRect();
    const bar = document.querySelector(".timeline-bar").getBoundingClientRect();
    const search = document.getElementById("search");
    const scs = getComputedStyle(search);
    const toggleBtn = document.getElementById("sidebar-toggle").getBoundingClientRect();
    const initial = {
      sheetH: Math.round(sbEl.getBoundingClientRect().height), sheetState: document.body.dataset.sheet,
      handle: h("#sheet-handle"),
      sheetGlass: (() => { const cs = getComputedStyle(sbEl); const m = cs.backgroundColor.match(/rgba?\\(([^)]+)\\)/); const a = m ? Number(m[1].split(",")[3] ?? 1) : 1; const bf = cs.backdropFilter || cs.webkitBackdropFilter || ""; return a >= 0.5 && /blur\\((1[6-9]|2[0-4])px\\)/.test(bf); })(),
      topbarGlass: __T.glassStyle(getComputedStyle(document.getElementById("topbar"))),
      hintShown: getComputedStyle(document.querySelector(".sheet-hint")).display !== "none",
      hintText: document.getElementById("sheet-hint").textContent,
      mapH: Math.round(document.getElementById("map-wrap").getBoundingClientRect().height),
      layoutH: Math.round(document.getElementById("layout").getBoundingClientRect().height),
      capClearsAttr: Math.round(bar.bottom) <= Math.round(attr.top) + 0.5,
      toggleHidden: toggleBtn.width === 0 && toggleBtn.height === 0,
      searchH: Math.round(search.getBoundingClientRect().height), searchFont: parseFloat(scs.fontSize),
      tierH: Math.round(document.querySelector("#tier-filter button").getBoundingClientRect().height),
      attrH: Math.round(attr.height),
    };
    document.getElementById("sheet-handle").click();
    await new Promise(r => setTimeout(r, 30));
    const half = {
      sheetState: document.body.dataset.sheet,
      sheetH: Math.round(sbEl.getBoundingClientRect().height),
      listH: Math.round(list.getBoundingClientRect().height),
      expanded: document.getElementById("sheet-handle").getAttribute("aria-expanded"),
      hintHidden: getComputedStyle(document.querySelector(".sheet-hint")).display === "none",
    };
    return { vh, initial, half };
  })()`);
  const m5b = await ev(`(async () => {
    const sb = document.getElementById("sidebar");
    const vt = document.getElementById("filter-toggle");
    vt.click();
    await new Promise(r => setTimeout(r, 30));
    const provChev = document.getElementById("province-chevron");
    provChev.click();
    const opts = document.querySelectorAll("#province-list .people-option");
    opts[1].click();
    const open = {
      cls: document.body.classList.contains("filters-open"),
      sheetH: Math.round(sb.getBoundingClientRect().height),
      provVisible: document.getElementById("province-picker").getBoundingClientRect().height > 0,
      countShown: !document.getElementById("filter-count").hidden,
      countText: document.getElementById("filter-count").textContent,
      province: document.getElementById("province-filter").value,
      personInputH: Math.round(document.getElementById("province-display").getBoundingClientRect().height),
      personFont: parseFloat(getComputedStyle(document.getElementById("province-display")).fontSize),
      legendShown: document.getElementById("sheet-legend").getBoundingClientRect().height > 0,
      legendText: document.getElementById("sheet-legend-body").textContent,
    };
    vt.click();
    await new Promise(r => setTimeout(r, 30));
    const closed = {
      cls: document.body.classList.contains("filters-open"),
      sheetH: Math.round(sb.getBoundingClientRect().height),
      countShown: !document.getElementById("filter-count").hidden,
      meta: document.getElementById("list-meta").textContent,
    };
    const row = document.querySelector("#site-list li[data-id]");
    const name = row.querySelector(".item-name").textContent;
    row.click();
    await new Promise(r => setTimeout(r, 30));
    const peek = {
      state: document.body.dataset.sheet,
      sheetH: Math.round(sb.getBoundingClientRect().height),
      expanded: document.getElementById("sheet-handle").getAttribute("aria-expanded"),
      label: document.getElementById("sheet-label").textContent,
      name,
      cardShown: !document.getElementById("mobile-card").hidden,
      cardTitle: document.querySelector("#mobile-card h3")?.textContent || "",
      cardAboveHandle: Math.round(document.getElementById("mobile-card").getBoundingClientRect().bottom) <= Math.round(document.getElementById("sheet-handle").getBoundingClientRect().top) + 1,
      floatingHidden: (() => { const p = document.querySelector(".leaflet-popup"); return !p || getComputedStyle(p).display === "none"; })(),
      listHidden: getComputedStyle(document.getElementById("site-list")).visibility === "hidden",
    };
    document.getElementById("sheet-handle").click();
    await new Promise(r => setTimeout(r, 30));
    const back = {
      state: document.body.dataset.sheet,
      sheetH: Math.round(sb.getBoundingClientRect().height),
      expanded: document.getElementById("sheet-handle").getAttribute("aria-expanded"),
      cardHidden: document.getElementById("mobile-card").hidden,
      label: document.getElementById("sheet-label").textContent,
      activeRows: document.querySelectorAll("#site-list li.active").length,
      siteParam: new URLSearchParams(location.search).get("site"),
    };
    const handle = document.getElementById("sheet-handle");
    const hr = handle.getBoundingClientRect();
    const mk = (type, y) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, button: 0, clientX: 120, clientY: y });
    handle.dispatchEvent(mk("pointerdown", hr.top + 20));
    handle.dispatchEvent(mk("pointermove", hr.top + 20 - 250));
    handle.dispatchEvent(mk("pointerup", hr.top + 20 - 250));
    await new Promise(r => setTimeout(r, 30));
    const dragged = { state: document.body.dataset.sheet, sheetH: Math.round(sb.getBoundingClientRect().height) };
    return { open, closed, peek, back, dragged, vh: window.innerHeight };
  })()`);
  await ev(`sessionStorage.setItem("sanguo-atlas:sidebar-collapsed", "1")`);
  await nav(BASE);
  await sleep(150);
  const m5c = await ev(`(() => ({
    collapsed: document.body.classList.contains("sidebar-collapsed"),
    state: document.body.dataset.sheet,
    sheetH: Math.round(document.getElementById("sidebar").getBoundingClientRect().height),
    vh: window.innerHeight,
    stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed"),
  }))()`);
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  await nav(BASE);
  await sleep(200);
  const m6 = await ev(`(async () => {
    const clickEl = (el) => {
      const r = el.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
      el.dispatchEvent(new MouseEvent("mousedown", o));
      el.dispatchEvent(new MouseEvent("mouseup", o));
      el.dispatchEvent(new MouseEvent("click", o));
    };
    const out = {
      vw: window.innerWidth,
      zoom0: map.getZoom(),
      clusters0: document.querySelectorAll(".site-cluster-icon").length,
      pins0: document.querySelectorAll(".site-icon").length,
      attr0: getComputedStyle(document.querySelector(".leaflet-bottom.leaflet-right")).bottom,
    };
    const cl = document.querySelector(".site-cluster-icon");
    out.label = cl ? cl.querySelector(".cluster-count").textContent : "";
    if (cl) clickEl(cl);
    await new Promise(r => setTimeout(r, 80));
    const card = document.getElementById("mobile-card");
    out.cardShown = !card.hidden;
    out.cardTitle = card.querySelector("h3")?.textContent || "";
    out.cardItems = card.querySelectorAll(".cluster-item").length;
    out.sheetState = document.body.dataset.sheet;
    out.attrLifted = getComputedStyle(document.querySelector(".leaflet-bottom.leaflet-right")).bottom;
    const first = card.querySelector(".cluster-item");
    out.firstName = first ? first.querySelector(".cluster-item-name").textContent : "";
    if (first) clickEl(first);
    await new Promise(r => setTimeout(r, 150));
    out.zoom1 = map.getZoom();
    out.clusters1 = document.querySelectorAll(".site-cluster-icon").length;
    out.pins1 = document.querySelectorAll(".site-icon").length;
    out.detailTitle = document.querySelector("#mobile-card-body h3")?.textContent || "";
    out.cardShown2 = !card.hidden;
    out.attrLifted2 = getComputedStyle(document.querySelector(".leaflet-bottom.leaflet-right")).bottom;
    return out;
  })()`);
  await nav(BASE);
  await sleep(200);
  const m7 = await ev(`(async () => {
    const sb = document.getElementById("sidebar");
    document.getElementById("sheet-handle").click();
    await new Promise(r => setTimeout(r, 30));
    const row0 = document.querySelector("#site-list li[data-id]");
    const name = row0.querySelector(".item-name").textContent;
    row0.click();
    await new Promise(r => setTimeout(r, 40));
    const opened = {
      state: document.body.dataset.sheet,
      label: document.getElementById("sheet-label").textContent,
      cardShown: !document.getElementById("mobile-card").hidden,
      urlSite: new URLSearchParams(location.search).get("site"),
      activeRows: document.querySelectorAll("#site-list li.active").length,
    };
    document.getElementById("mobile-card-close").click();
    await new Promise(r => setTimeout(r, 80));
    const closed = {
      state: document.body.dataset.sheet,
      sheetH: Math.round(sb.getBoundingClientRect().height),
      label: document.getElementById("sheet-label").textContent,
      cardShown: !document.getElementById("mobile-card").hidden,
      cardBody: document.getElementById("mobile-card-body").innerHTML.length,
      urlSite: new URLSearchParams(location.search).get("site"),
      activeRows: document.querySelectorAll("#site-list li.active").length,
      activePins: document.querySelectorAll(".site-pin.active, .site-cluster.active, .tomb-pin.active").length,
      capsulesVisible: getComputedStyle(document.querySelector(".timeline-capsule")).visibility !== "hidden",
      bodyCardOpen: document.body.classList.contains("mobile-card-open"),
      vh: window.innerHeight,
    };
    document.querySelector("#site-list li[data-id]").click();
    await new Promise(r => setTimeout(r, 40));
    map.fire("dragstart");
    await new Promise(r => setTimeout(r, 40));
    const gest = {
      state: document.body.dataset.sheet,
      sheetH: Math.round(sb.getBoundingClientRect().height),
      label: document.getElementById("sheet-label").textContent,
      cardShown: !document.getElementById("mobile-card").hidden,
      urlSite: new URLSearchParams(location.search).get("site"),
      activeRows: document.querySelectorAll("#site-list li.active").length,
      vh: window.innerHeight,
    };
    return { opened, closed, gest, name, vh: window.innerHeight };
  })()`);
  const m8 = await ev(`(async () => {
    const cap = document.getElementById("timeline-toggle");
    cap.click();
    await new Promise(r => setTimeout(r, 30));
    const panel = document.getElementById("timeline-panel");
    const pr = panel.getBoundingClientRect();
    const title = document.querySelector("#timeline-panel .timeline-title").getBoundingClientRect();
    const close = document.getElementById("timeline-close").getBoundingClientRect();
    const yr = document.getElementById("year-reset");
    const er = document.getElementById("event-reset");
    const out = {
      vw: window.innerWidth,
      open: getComputedStyle(panel).display !== "none",
      state: document.body.dataset.sheet,
      titleY: Math.round(title.top + title.height / 2),
      closeY: Math.round(close.top + close.height / 2),
      yearDisplay: getComputedStyle(yr).display,
      eventDisplay: getComputedStyle(er).display,
      noTabs: document.querySelectorAll(".timeline-tabs, .timeline-tab").length === 0,
      fits: close.right <= pr.right - 8 && title.right <= close.left,
      capsuleText: document.getElementById("capsule-value").textContent,
    };
    document.getElementById("timeline-toggle").click();
    out.closed = getComputedStyle(panel).display === "none";
    document.documentElement.style.setProperty("--kb-h", "300px");
    const kbcs = getComputedStyle(document.getElementById("sidebar"));
    out.kbBottom = kbcs.bottom;
    out.kbMaxH = parseFloat(kbcs.maxHeight);
    document.documentElement.style.removeProperty("--kb-h");
    document.documentElement.style.setProperty("--kb-h", "300px");
    syncKeyboardInset();
    out.kbClearedNonInput = document.documentElement.style.getPropertyValue("--kb-h") === "";
    return out;
  })()`);
  check("18.4 mobile sheet: defaults to peek (maps full behind glass topbar/sheet, hint shown), handle expands to half with list, no capsule/attribution overlap, touch inputs >=44/16px, tier>=40px", m5.initial.sheetState === "peek" && m5.initial.sheetH <= 60 && m5.initial.handle && m5.initial.handle.h >= 44 && m5.initial.sheetGlass && m5.initial.topbarGlass && m5.initial.hintShown && m5.initial.hintText.includes("展开") && m5.initial.mapH === m5.initial.layoutH && m5.initial.capClearsAttr && m5.initial.toggleHidden && m5.initial.searchH >= 44 && m5.initial.searchFont >= 16 && m5.initial.tierH >= 40 && m5.half.sheetState === "half" && m5.half.sheetH >= Math.round(m5.vh * 0.35) && m5.half.sheetH <= Math.round(m5.vh * 0.55) && m5.half.listH >= 120 && m5.half.expanded === "true" && m5.half.hintHidden, JSON.stringify(m5));
  check("18.4 mobile filter drawer: opens full sheet with badge/legend/16px inputs, closes back to half with active badge, select item peeks sheet with bottom card & label, handle expands & closes card, drag snaps to full", m5b.open.cls && m5b.open.sheetH >= Math.round(m5b.vh * 0.8) && m5b.open.provVisible && m5b.open.countShown && m5b.open.countText === "1" && m5b.open.province.length > 0 && m5b.open.personInputH >= 44 && m5b.open.personFont >= 16 && m5b.open.legendShown && m5b.open.legendText.includes("核心") && !m5b.closed.cls && m5b.closed.sheetH <= Math.round(m5b.vh * 0.55) && m5b.closed.countShown && m5b.closed.meta.includes(m5b.open.province) && m5b.peek.state === "peek" && m5b.peek.sheetH <= 60 && m5b.peek.expanded === "false" && m5b.peek.cardShown && m5b.peek.cardTitle === m5b.peek.name && m5b.peek.cardAboveHandle && m5b.peek.floatingHidden && m5b.peek.listHidden && m5b.peek.label === m5b.peek.name && m5b.back.state === "half" && m5b.back.sheetH >= Math.round(m5b.vh * 0.35) && m5b.back.expanded === "true" && m5b.back.cardHidden && m5b.back.label.startsWith("点位 · ") && m5b.back.activeRows === 0 && m5b.back.siteParam === null && m5b.dragged.state === "full" && m5b.dragged.sheetH >= Math.round(m5b.vh * 0.8), JSON.stringify({ open: m5b.open, closed: m5b.closed, peek: m5b.peek, back: m5b.back, dragged: m5b.dragged }));
  check("18.5 mobile ignores desktop sidebar-collapsed state (defaults to peek)", !m5c.collapsed && m5c.state === "peek" && m5c.sheetH <= 60 && m5c.stored === "1", JSON.stringify(m5c));
  check("18.6 mobile site clustering: low-zoom clusters replace loose pins, cluster opens bottom card & lifts attribution, member click zooms in, dissolves clusters and opens detail card", m6.vw === 390 && m6.clusters0 > 0 && m6.pins0 < TOTAL && Number(m6.label) > 1 && m6.cardShown && m6.cardTitle === `此处 ${m6.label} 个点位` && m6.cardItems === Number(m6.label) && m6.sheetState === "peek" && m6.attrLifted !== m6.attr0 && m6.firstName.length > 0 && m6.zoom1 >= 8 && m6.clusters1 === 0 && m6.pins1 > 0 && m6.detailTitle === m6.firstName && m6.cardShown2 && m6.attrLifted2 !== "0px", JSON.stringify(m6));
  check("18.7 closing detail clears selection everywhere (handle label/list highlight/pin ring/?site=); X restores half sheet, map gesture keeps peek", m7.opened.state === "peek" && m7.opened.label === m7.name && m7.opened.cardShown && !!m7.opened.urlSite && m7.opened.activeRows === 1 && m7.closed.state === "half" && m7.closed.sheetH >= Math.round(m7.vh * 0.35) && m7.closed.sheetH <= Math.round(m7.vh * 0.55) && m7.closed.label.startsWith("点位 · ") && !m7.closed.label.includes(m7.name) && !m7.closed.cardShown && m7.closed.cardBody === 0 && m7.closed.urlSite === null && m7.closed.activeRows === 0 && m7.closed.activePins === 0 && m7.closed.capsulesVisible && !m7.closed.bodyCardOpen && m7.gest.state === "peek" && m7.gest.sheetH <= 60 && m7.gest.label.startsWith("点位 · ") && !m7.gest.cardShown && m7.gest.urlSite === null && m7.gest.activeRows === 0, JSON.stringify(m7));
  check("18.8 mobile unified timeline: opens on peek, header title/close vertically aligned, hidden resets display none, no tabs, closes; keyboard inset lifts sidebar & clears without focused input", m8.vw === 390 && m8.open && m8.state === "peek" && Math.abs(m8.titleY - m8.closeY) <= 2 && m8.yearDisplay === "none" && m8.eventDisplay === "none" && m8.noTabs && m8.fits && m8.capsuleText.includes("全部年代") && m8.closed && m8.kbBottom === "300px" && m8.kbMaxH > 0 && m8.kbMaxH <= 500 && m8.kbClearedNonInput, JSON.stringify(m8));

  // 18.9 点位卡片弹窗材质统一：移动底部卡片与底部抽屉同档玻璃（--sheet-glass-bg 0.58 + blur18）、桌面悬浮弹窗为全站玻璃（0.45 + blur24）；双端无左侧朱砂边；移动底部卡片关闭钮为玻璃圆钮 + 线描 × + 中文 aria；桌面弹窗无关闭钮，点地图或 ESC 关闭
  await setMobile(390, 844);
  await nav(BASE + "?site=nmg-byne-shuofangjungucheng");
  await sleep(300);
  const pcM = await ev(`(() => {
    const card = document.getElementById("mobile-card");
    const btn = document.getElementById("mobile-card-close");
    if (!card || card.hidden || !btn) return { missing: true };
    const cs = getComputedStyle(card);
    const b = getComputedStyle(btn);
    const line = getComputedStyle(btn, "::before");
    const r = btn.getBoundingClientRect();
    return {
      glass: __T.glassStyle(cs),
      bg: cs.backgroundColor,
      blur: cs.backdropFilter || cs.webkitBackdropFilter || "",
      left: cs.borderLeftWidth + " " + cs.borderLeftColor,
      top: cs.borderTopWidth + " " + cs.borderTopColor,
      btn: { w: Math.round(r.width), h: Math.round(r.height), bg: b.backgroundColor, blur: b.backdropFilter || b.webkitBackdropFilter || "", radius: b.borderRadius, fontSize: b.fontSize, lineW: line.width, lineBg: line.backgroundColor, color: b.color, content: line.content, aria: btn.getAttribute("aria-label"), title: btn.getAttribute("title") },
    };
  })()`);
  await setMobile();
  // 同 URL 再导航不会刷新页面，加 pc=1 强制桌面态重载
  await nav(BASE + "?site=nmg-byne-shuofangjungucheng&pc=1");
  await sleep(400);
  const pcD = await ev(`(() => {
    const wrap = document.querySelector(".leaflet-popup-content-wrapper");
    if (!wrap) return { missing: true };
    const cs = getComputedStyle(wrap);
    return {
      glass: __T.glassStyle(cs),
      bg: cs.backgroundColor,
      blur: cs.backdropFilter || cs.webkitBackdropFilter || "",
      left: cs.borderLeftWidth + " " + cs.borderLeftColor,
      top: cs.borderTopWidth + " " + cs.borderTopColor,
      closeBtn: !!document.querySelector(".leaflet-popup-close-button"),
    };
  })()`);
  const sheetGlassOk = (c) => c.bg === "rgba(250, 250, 248, 0.58)" && c.blur.includes("blur(18px)") && c.blur.includes("saturate(1.6)");
  const panelGlassOk = (c) => c.glass;
  const popupCardOk = (c, size, glassOk) => !!c && !!c.btn && glassOk(c) && !/2px/.test(c.left) && !/178, 58, 46/.test(c.left + " " + c.top) && c.btn.w === size && c.btn.h === size && c.btn.bg === "rgba(250, 250, 248, 0.58)" && c.btn.blur.includes("blur(12px)") && c.btn.radius === "50%" && c.btn.fontSize === "0px" && c.btn.lineW === "14px" && c.btn.lineBg === c.btn.color && c.btn.content === '""' && c.btn.aria === "关闭详情" && c.btn.title === "关闭";
  check("18.9 mobile bottom card uses sheet glass (0.58 + blur18) & no left accent border; close btn is 40px glass round with line X icon + zh aria", popupCardOk(pcM, 40, sheetGlassOk), JSON.stringify(pcM));
  check("18.9 desktop popup uses unified panel glass (0.45 + blur24), no left accent border, no close button", !!pcD && !pcD.missing && panelGlassOk(pcD) && !/2px/.test(pcD.left) && !/178, 58, 46/.test(pcD.left + " " + pcD.top) && pcD.closeBtn === false, JSON.stringify(pcD));
  const pcEsc = await ev(`(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await __T.waitFor(() => !document.querySelector(".leaflet-popup"), 800);
    return {
      popups: document.querySelectorAll(".leaflet-popup").length,
      activeRows: document.querySelectorAll("#site-list li.active").length,
      site: __T.param("site"),
    };
  })()`);
  check("18.9b desktop popup closes on ESC & clears selection/?site=", pcEsc.popups === 0 && pcEsc.activeRows === 0 && pcEsc.site === null, JSON.stringify(pcEsc));

  // 18.10 320px 极窄屏：时间线页眉隐藏标题、无溢出、清除年份可见
  await setMobile(320, 700);
  await nav(BASE + "?year=204");
  await sleep(150);
  const m9 = await ev(`(() => {
    const head = document.querySelector("#timeline-panel .timeline-panel-head");
    const panel = document.getElementById("timeline-panel");
    const pr = panel.getBoundingClientRect();
    const hr = head.getBoundingClientRect();
    const close = document.getElementById("timeline-close").getBoundingClientRect();
    const actions = document.querySelector(".timeline-head-actions").getBoundingClientRect();
    return {
      vw: window.innerWidth,
      open: getComputedStyle(panel).display !== "none",
      titleDisplay: getComputedStyle(document.querySelector("#timeline-panel .timeline-title")).display,
      headOverflow: head.scrollWidth - head.clientWidth,
      actionsFit: actions.right <= pr.right && close.right <= pr.right - 4,
      headInPanel: hr.left >= pr.left && hr.right <= pr.right,
      resetShown: !document.getElementById("year-reset").hidden,
    };
  })()`);
  await setMobile();
  check("18.10 320px narrow: timeline header hides title, fits panel without overflow while clear-year visible", m9.vw === 320 && m9.open && m9.titleDisplay === "none" && m9.headOverflow <= 1 && m9.actionsFit && m9.headInPanel && m9.resetShown, JSON.stringify(m9));

  // 18.11 桌面时间轴展开自动临时收起侧栏，关闭恢复；手动展开侧栏时面板让位不叠压
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  await nav(BASE);
  const s11a = await ev(`(async () => {
    document.getElementById("timeline-toggle").click();
    const collapsed = await __T.waitFor(() => document.body.classList.contains("sidebar-collapsed") && document.body.classList.contains("timeline-open") && getComputedStyle(document.getElementById("sidebar")).visibility === "hidden");
    const pr = document.getElementById("timeline-panel").getBoundingClientRect();
    const sr = document.getElementById("sidebar").getBoundingClientRect();
    const stored = sessionStorage.getItem("sanguo-atlas:sidebar-collapsed");
    document.getElementById("timeline-close").click();
    const restored = await __T.waitFor(() => !document.body.classList.contains("sidebar-collapsed") && !document.body.classList.contains("timeline-open") && getComputedStyle(document.getElementById("sidebar")).visibility !== "hidden");
    return { collapsed, panelLeft: Math.round(pr.left), sidebarRight: Math.round(sr.right), centerDelta: Math.abs((pr.left + pr.right) / 2 - window.innerWidth / 2), stored, restored, label: document.getElementById("sidebar-toggle").getAttribute("aria-label") };
  })()`);
  check("18.11 desktop timeline auto-collapse sidebar without persisting, panel centered, close restores sidebar", s11a.collapsed && s11a.panelLeft >= 0 && s11a.centerDelta <= 2 && s11a.stored === null && s11a.restored && s11a.label === "收起", JSON.stringify(s11a));

  const s11b = await ev(`(async () => {
    document.getElementById("sidebar-toggle").click();
    const before = sessionStorage.getItem("sanguo-atlas:sidebar-collapsed");
    document.getElementById("timeline-toggle").click();
    await __T.waitFor(() => document.body.classList.contains("timeline-open"));
    const openCollapsed = document.body.classList.contains("sidebar-collapsed");
    document.getElementById("timeline-close").click();
    await __T.waitFor(() => !document.body.classList.contains("timeline-open"));
    const after = { collapsed: document.body.classList.contains("sidebar-collapsed"), stored: sessionStorage.getItem("sanguo-atlas:sidebar-collapsed") };
    document.getElementById("sidebar-toggle").click();
    sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed");
    return { before, openCollapsed, after };
  })()`);
  check("18.11b manually collapsed sidebar stays collapsed after timeline close (preference preserved)", s11b.before === "1" && s11b.openCollapsed && s11b.after.collapsed && s11b.after.stored === "1", JSON.stringify(s11b));

  const s11c = await ev(`(async () => {
    document.getElementById("timeline-toggle").click();
    await __T.waitFor(() => document.body.classList.contains("sidebar-collapsed") && document.body.classList.contains("timeline-open"));
    document.getElementById("sidebar-toggle").click();
    const expanded = await __T.waitFor(() => !document.body.classList.contains("sidebar-collapsed") && document.getElementById("sidebar").getBoundingClientRect().right >= 300);
    const pr = document.getElementById("timeline-panel").getBoundingClientRect();
    const sr = document.getElementById("sidebar").getBoundingClientRect();
    const mr = document.getElementById("map-wrap").getBoundingClientRect();
    const layout = { gap: Math.round(pr.left - sr.right), rightGap: Math.round(mr.right - pr.right), width: Math.round(pr.width) };
    document.getElementById("timeline-close").click();
    const closed = await __T.waitFor(() => !document.body.classList.contains("timeline-open"));
    const staysExpanded = !document.body.classList.contains("sidebar-collapsed");
    const stored = sessionStorage.getItem("sanguo-atlas:sidebar-collapsed");
    sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed");
    return { expanded, layout, closed, staysExpanded, stored };
  })()`);
  check("18.11c manually reopening sidebar during timeline shifts/constrains panel beside sidebar and keeps user choice", s11c.expanded && s11c.layout.width >= 600 && s11c.layout.gap >= 8 && s11c.layout.rightGap >= 8 && s11c.closed && s11c.staysExpanded && s11c.stored === "0", JSON.stringify(s11c));

  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  await nav(BASE + "?year=208");
  const s11d = await ev(`(async () => {
    const collapsed = await __T.waitFor(() => document.body.classList.contains("sidebar-collapsed"));
    const open = document.body.classList.contains("timeline-open");
    const stored = sessionStorage.getItem("sanguo-atlas:sidebar-collapsed");
    document.getElementById("timeline-close").click();
    const restored = await __T.waitFor(() => !document.body.classList.contains("sidebar-collapsed"));
    return { collapsed, open, stored, restored };
  })()`);
  check("18.11d ?year deep link auto-collapses sidebar without persisting and restores on close", s11d.collapsed && s11d.open && s11d.stored === null && s11d.restored, JSON.stringify(s11d));

  // 18.12 桌面端点位聚合：低缩放聚合、聚合弹窗居中与成员跳转、阈值散开、筛选联动
  await setMotion("reduce");
  await ev(`sessionStorage.removeItem("sanguo-atlas:sidebar-collapsed")`);
  await nav(BASE);
  await sleep(150);
  const d12a = await ev(`(async () => {
    const clickEl = (el) => {
      const r = el.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
      el.dispatchEvent(new MouseEvent("mousedown", o));
      el.dispatchEvent(new MouseEvent("mouseup", o));
      el.dispatchEvent(new MouseEvent("click", o));
    };
    const clusterSum = () => [...document.querySelectorAll(".site-cluster .cluster-count")].reduce((n, el) => n + Number(el.textContent), 0);
    const start = {
      zoom: map.getZoom(),
      clusters: document.querySelectorAll(".site-cluster-icon").length,
      pins: document.querySelectorAll(".site-icon").length,
    };
    start.clusterSum = clusterSum();
    const cl = document.querySelector(".site-cluster-icon");
    const label = cl ? cl.querySelector(".cluster-count").textContent : "";
    if (cl) clickEl(cl);
    const popupOpened = await __T.waitFor(() => !!document.querySelector(".leaflet-popup .popup.cluster-popup"), 800);
    const pop = document.querySelector(".leaflet-popup .popup.cluster-popup");
    const wrap = pop ? pop.closest(".leaflet-popup") : null;
    const pr = wrap ? wrap.getBoundingClientRect() : null;
    const mr = map.getContainer().getBoundingClientRect();
    const sidebarInset = document.body.classList.contains("sidebar-collapsed") ? 0 : document.getElementById("sidebar").offsetWidth;
    const topInset = Math.max(0, Math.min(mr.height, document.getElementById("topbar").getBoundingClientRect().bottom - mr.top));
    const title = pop?.querySelector("h3")?.textContent || "";
    const items = pop ? pop.querySelectorAll(".cluster-item").length : 0;
    const first = pop?.querySelector(".cluster-item");
    const firstName = first?.querySelector(".cluster-item-name")?.textContent || "";
    const firstId = first?.dataset.id || null;
    const dx = pr ? Math.round((pr.left + pr.right) / 2 - (mr.left + sidebarInset + mr.right) / 2) : null;
    const dy = pr ? Math.round((pr.top + pr.bottom) / 2 - (mr.top + topInset + mr.bottom) / 2) : null;
    if (first) clickEl(first);
    const detail = await __T.waitFor(() => map.getZoom() >= 8 && !!document.querySelector(".leaflet-popup .popup:not(.cluster-popup)"), 1200);
    const after = {
      zoom: map.getZoom(),
      clusters: document.querySelectorAll(".site-cluster-icon").length,
      pins: document.querySelectorAll(".site-icon").length,
      detailTitle: document.querySelector(".leaflet-popup .popup:not(.cluster-popup) h3")?.textContent || "",
      activeRow: document.querySelector("#site-list li[data-id].active")?.dataset.id || null,
      activePin: document.querySelectorAll(".site-pin.active, .site-cluster.active").length,
    };
    map.closePopup();
    return { start, label, popupOpened, title, items, firstName, firstId, dx, dy, detail, after };
  })()`);
  check("18.12a desktop overview clusters sites (counts + singles = total), cluster popup opens centered in visible map area with member list, member click zooms in dissolves clusters & opens detail", d12a.start.clusters > 0 && d12a.start.pins < TOTAL && d12a.start.clusterSum + d12a.start.pins === TOTAL && d12a.popupOpened && d12a.title === `此处 ${d12a.label} 个点位` && d12a.items === Number(d12a.label) && Math.abs(d12a.dx) <= 3 && Math.abs(d12a.dy) <= 3 && d12a.detail && d12a.after.zoom >= 8 && d12a.after.clusters === 0 && d12a.after.pins === TOTAL && d12a.after.detailTitle === d12a.firstName && d12a.after.activeRow === d12a.firstId && d12a.after.activePin === 1, JSON.stringify(d12a));

  await nav(BASE);
  await sleep(150);
  const d12b = await ev(`(async () => {
    const clusterSum = () => [...document.querySelectorAll(".site-cluster .cluster-count")].reduce((n, el) => n + Number(el.textContent), 0);
    map.setView([34.5, 110.5], 7, { animate: false });
    const ok7 = await __T.waitFor(() => document.querySelectorAll(".site-cluster-icon").length === 0 && document.querySelectorAll(".site-icon").length === allFeatures.length, 800);
    const at7 = { zoom: map.getZoom(), clusters: document.querySelectorAll(".site-cluster-icon").length, pins: document.querySelectorAll(".site-icon").length };
    map.setView([34.5, 110.5], 6, { animate: false });
    const ok6 = await __T.waitFor(() => {
      const cl = document.querySelectorAll(".site-cluster-icon").length;
      return cl > 0 && clusterSum() + document.querySelectorAll(".site-icon").length === allFeatures.length;
    }, 800);
    const at6 = { zoom: map.getZoom(), clusters: document.querySelectorAll(".site-cluster-icon").length, pins: document.querySelectorAll(".site-icon").length };
    at6.clusterSum = clusterSum();
    return { ok7, at7, ok6, at6 };
  })()`);
  check("18.12b desktop clusters dissolve at zoom 7 into all individual pins and recluster at zoom 6 (counts + singles = total)", d12b.ok7 && d12b.at7.zoom === 7 && d12b.at7.clusters === 0 && d12b.at7.pins === TOTAL && d12b.ok6 && d12b.at6.zoom === 6 && d12b.at6.clusters > 0 && d12b.at6.pins < TOTAL && d12b.at6.clusterSum + d12b.at6.pins === TOTAL, JSON.stringify(d12b));

  const d12c = await ev(`(async () => {
    const btns = [...document.querySelectorAll("#tier-filter button")];
    const sumNow = () => [...document.querySelectorAll(".site-cluster .cluster-count")].reduce((n, el) => n + Number(el.textContent), 0) + document.querySelectorAll(".site-icon").length;
    btns.find((b) => b.dataset.tier === "1").click();
    const ok = await __T.waitFor(() => {
      const visible = allFeatures.filter((it) => it.layer._visible).length;
      return visible < allFeatures.length && sumNow() === visible;
    }, 800);
    const core = { visible: allFeatures.filter((it) => it.layer._visible).length, clusters: document.querySelectorAll(".site-cluster-icon").length, pins: document.querySelectorAll(".site-icon").length, sum: sumNow() };
    btns.find((b) => b.dataset.tier === "all").click();
    const restored = await __T.waitFor(() => sumNow() === allFeatures.length, 800);
    return { ok, core, restored };
  })()`);
  check("18.12c desktop cluster counts follow tier filters and restore", d12c.ok && d12c.core.visible < TOTAL && d12c.core.clusters > 0 && d12c.core.sum === d12c.core.visible && d12c.restored, JSON.stringify(d12c));

  // 18.13 底图轻度弱化：瓦片轻度降饱和并轻微淡化，保留绿意；点位层不受影响；名人墓主题更深一档
  await nav(BASE);
  await sleep(150);
  const b13 = await ev(`(() => {
    const root = getComputedStyle(document.documentElement);
    const cs = getComputedStyle(document.querySelector(".leaflet-tile-pane"));
    const mcs = getComputedStyle(document.querySelector(".leaflet-marker-pane"));
    const pin = document.querySelector(".site-cluster, .site-pin");
    return {
      tokens: ["--tile-filter", "--tile-opacity", "--tile-filter-theme", "--tile-opacity-theme"].map((k) => root.getPropertyValue(k).trim()),
      filter: cs.filter,
      opacity: cs.opacity,
      markerFilter: mcs.filter,
      markerOpacity: mcs.opacity,
      pinFilter: pin ? getComputedStyle(pin).filter : "none",
    };
  })()`);
  check("18.13 basemap tiles lightly washed (25% grayscale, light fade), marker layer unaffected", b13.tokens[0] === "grayscale(.25) brightness(1.02) contrast(.92)" && b13.tokens[1] === ".88" && b13.filter.includes("grayscale(0.25)") && b13.filter.includes("brightness(1.02)") && b13.filter.includes("contrast(0.92)") && b13.opacity === "0.88" && b13.markerFilter === "none" && b13.markerOpacity === "1" && b13.pinFilter === "none", JSON.stringify(b13));

  await nav(BASE + "#tombs");
  await ev(`__T.waitFor(() => document.body.classList.contains("theme-tombs"), 1200)`);
  const b13b = await ev(`(() => {
    const root = getComputedStyle(document.documentElement);
    const cs = getComputedStyle(document.querySelector(".leaflet-tile-pane"));
    return {
      token: root.getPropertyValue("--tile-filter-theme").trim(),
      opToken: root.getPropertyValue("--tile-opacity-theme").trim(),
      filter: cs.filter,
      opacity: cs.opacity,
      theme: document.body.classList.contains("theme-tombs"),
    };
  })()`);
  check("18.13b tombs theme deepens basemap wash (grayscale + lower contrast/opacity)", b13b.theme && b13b.token === "grayscale(1) brightness(1.1) contrast(.72)" && b13b.opToken === ".66" && b13b.filter.includes("brightness(1.1)") && b13b.filter.includes("contrast(0.72)") && b13b.opacity === "0.66", JSON.stringify(b13b));

  // ---------- 19. ⑤–⑳ 新增能力自检 ----------
  await nav(BASE);
  const n1 = await ev(`(() => ({
    desc: (document.querySelector('meta[name="description"]')?.content || "").length,
    og: !!document.querySelector('meta[property="og:image"]'),
    tw: !!document.querySelector('meta[name="twitter:card"]'),
    icon: document.querySelector('link[rel="icon"]')?.getAttribute("href") || "",
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href") || "",
    localLeaflet: !!document.querySelector('script[src="vendor/leaflet.js"]') && !!document.querySelector('link[href="vendor/leaflet.css"]'),
    cdn: [...document.querySelectorAll("script[src],link[href]")].some((el) => /unpkg|jsdelivr|cdnjs/.test(el.getAttribute("src") || el.getAttribute("href") || "")),
  }))()`);
  check("19.1 meta/OG/Twitter/favicon/manifest present & Leaflet self-hosted (no CDN)", n1.desc > 40 && n1.og && n1.tw && n1.icon.includes("favicon") && n1.manifest.includes("manifest") && n1.localLeaflet && !n1.cdn, JSON.stringify(n1));

  const n2 = await ev(`(() => {
    const img = document.querySelector("#site-list img.item-thumb");
    const thumbs = document.querySelectorAll("#site-list img.item-thumb").length;
    const approxRows = [...document.querySelectorAll("#site-list li[data-id]")].filter((li) => li.querySelector(".item-sub .badge.approx"));
    const approxOk = approxRows.length > 0 && approxRows.every((li) => {
      const bs = [...li.querySelectorAll(".item-sub .badge")];
      return bs.length === 2 && bs[0].classList.contains("approx") && bs[0].textContent === "示意点" && !li.querySelector(".badge.tier1, .badge.tier2");
    });
    const imgRows = [...document.querySelectorAll("#site-list li[data-id]")].filter((li) => li.querySelector("img.item-thumb"));
    const row = imgRows.reduce((best, li) => {
      const r = li.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2);
      return !best || d < best.d ? { li, d } : best;
    }, null)?.li;
    const sb = document.getElementById("sidebar");
    const sbBefore = { sw: sb.scrollWidth, cw: sb.clientWidth, sh: sb.scrollHeight, ch: sb.clientHeight };
    if (row) row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    const preview = document.getElementById("list-preview");
    const previewShown = !preview.hidden && /-480\\.webp$/.test(preview.querySelector("img")?.getAttribute("src") || "");
    const previewOut = !preview.closest("#sidebar");
    const previewRight = preview.getBoundingClientRect().left >= sb.getBoundingClientRect().right - 1;
    const cap = preview.querySelector(".list-preview-cap");
    const imgEl = preview.querySelector("img");
    const pRect = preview.getBoundingClientRect();
    const rowRect = row ? row.getBoundingClientRect() : pRect;
    const capRect = cap ? cap.getBoundingClientRect() : null;
    const imgRect = imgEl ? imgEl.getBoundingClientRect() : null;
    const previewCapAbove = !!cap && !!imgEl && preview.firstElementChild === cap && !!capRect && !!imgRect && capRect.bottom <= imgRect.top + 1;
    const previewCapCentered = cap ? getComputedStyle(cap).textAlign === "center" : false;
    const previewBig = pRect.width >= 320 && !!imgRect && imgRect.height >= 200;
    const previewCenteredY = Math.abs((pRect.top + pRect.bottom) / 2 - (rowRect.top + rowRect.bottom) / 2) <= 2;
    const previewCs = getComputedStyle(preview);
    const previewGlass = previewCs.backgroundColor === "rgba(250, 250, 248, 0.45)" && (previewCs.backdropFilter || previewCs.webkitBackdropFilter || "").includes("blur(24px)");
    const sbAfter = { sw: sb.scrollWidth, cw: sb.clientWidth, sh: sb.scrollHeight, ch: sb.clientHeight };
    const sbNoOverflow = sbAfter.sw <= sbBefore.sw && sbAfter.sh <= sbBefore.sh && sbAfter.sw <= sbAfter.cw && sbAfter.sh <= sbAfter.ch;
    if (row) row.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
    const previewHidden = preview.hidden;
    const s = document.getElementById("search");
    s.value = "成都"; s.dispatchEvent(new Event("input", { bubbles: true }));
    const marks = [...document.querySelectorAll("#site-list mark")].map((m) => m.textContent);
    const li = __T.listCount();
    s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true }));
    return { thumbs, thumbSrc: img ? img.getAttribute("src") : "", lazy: img ? img.getAttribute("loading") : "", marks, li, previewShown, previewHidden, previewOut, previewRight, previewCapAbove, previewCapCentered, previewBig, previewCenteredY, previewGlass, sbNoOverflow, sbBefore, sbAfter, approxCount: approxRows.length, approxOk };
  })()`);
  const approxExpected = allData.filter((f) => f.properties.coord_status === "无法核实" || f.properties.coord_status === "待复核").length;
  check("19.2 list thumbnails (lazy) + enlarged glass hover preview (480, name centered above image, outside sidebar & vertically centered on hovered row) + keyword highlight + approx rows use 示意点 badge", n2.thumbs > 0 && /^media\/thumbs\/.+-160\.webp$/.test(n2.thumbSrc) && n2.lazy === "lazy" && n2.previewShown && n2.previewHidden && n2.previewOut && n2.previewRight && n2.previewCapAbove && n2.previewCapCentered && n2.previewBig && n2.previewCenteredY && n2.previewGlass && n2.sbNoOverflow && n2.approxOk && n2.approxCount === approxExpected && n2.marks.length > 0 && n2.marks.every((m) => m === "成都") && n2.li > 0 && n2.li < TOTAL, JSON.stringify({ ...n2, img: undefined }));

  const n3 = await ev(`(() => {
    const s = document.getElementById("search");
    s.value = "武侯"; s.dispatchEvent(new Event("input", { bubbles: true }));
    s.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true }));
    s.focus();
    const box = document.getElementById("search-history");
    const item = box.querySelector(".search-history-item");
    const shown = !box.hidden && !!item && item.textContent === "武侯";
    if (item) item.click();
    const after = { value: s.value, hidden: box.hidden, li: __T.listCount() };
    s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true }));
    s.blur();
    localStorage.removeItem("sanguo-atlas:search-history");
    return { shown, after };
  })()`);
  check("19.3 recent search history appears on empty focus & fills query", n3.shown && n3.after.value === "武侯" && n3.after.hidden && n3.after.li > 0 && n3.after.li < TOTAL, JSON.stringify(n3));

  const n4 = await ev(`(() => {
    __T.setSelect("province-filter", "河南省");
    const chips = [...document.querySelectorAll("#filter-chips .filter-chip")].map((b) => b.textContent);
    const chip = document.querySelector('#filter-chips .filter-chip[data-chip="province"]');
    if (chip) chip.click();
    return { chips, after: { province: document.getElementById("province-filter").value, meta: __T.meta(), hidden: document.getElementById("filter-chips").hidden } };
  })()`);
  check("19.4 removable filter chips reset individual filters", n4.chips.some((t) => t.includes("省份：河南省")) && n4.after.province === "" && n4.after.meta === `显示 ${TOTAL} / ${TOTAL} 个点位` && n4.after.hidden, JSON.stringify(n4));

  const n5 = await ev(`(() => {
    const sel = document.getElementById("list-sort");
    sel.value = "province"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    const heads = [...document.querySelectorAll("#site-list li.list-group-head.province")];
    const sticky = heads[0] ? getComputedStyle(heads[0]).position : "";
    const firstHead = heads[0] ? heads[0].textContent : "";
    const li = __T.listCount();
    sel.value = "tier"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    const tiers = [...document.querySelectorAll("#site-list li[data-id] .item-head .dot")].map((d) => d.className.includes("t1") ? 1 : 2);
    const tierSorted = tiers.every((t, i) => i === 0 || tiers[i - 1] <= t);
    sel.value = "name"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    return { headCount: heads.length, sticky, firstHead, li, tierSorted, tierN: tiers.length, sortDisplay: document.getElementById("sort-display").value, sortMenu: document.querySelectorAll("#sort-list .people-option").length };
  })()`);
  check("19.5 list sorting: sticky province groups & tier ascending, restores name, custom sort dropdown synced", n5.headCount > 2 && n5.sticky === "sticky" && n5.firstHead.includes("个") && n5.li === TOTAL && n5.tierSorted && n5.tierN === TOTAL && n5.sortDisplay === "拼音" && n5.sortMenu === 4, JSON.stringify(n5));

  const n6pre = await ev(`({ lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z") })`);
  await ev(`(() => { map.setView([29.5, 103.5], 8, { animate: false }); return true; })()`);
  await sleep(80);
  const n6prog = await ev(`({ lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z") })`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16 });
  await ev(`(() => { map.setView([30.1234, 104.5678], 9, { animate: false }); return true; })()`);
  await sleep(80);
  const n6a = await ev(`({ lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z") })`);
  await send("Page.reload");
  await sleep(400);
  await waitReady();
  const n6 = await ev(`(() => {
    const c = map.getCenter();
    return { lat: Number(__T.param("lat")), zoom: map.getZoom(), dist: Math.abs(c.lat - 30.1234) + Math.abs(c.lng - 104.5678), paramOk: !!__T.param("lat") && !!__T.param("z") };
  })()`);
  check("19.6 map view URL: silent before user interaction, written after interaction & restored on reload", !n6pre.lat && !n6pre.lng && !n6pre.z && !n6prog.lat && !n6prog.z && n6a.lat && n6a.z === "9" && n6.paramOk && n6.zoom === 9 && n6.dist < 0.02, JSON.stringify({ n6pre, n6prog, n6a, n6 }));

  await nav(BASE + "?province=" + encodeURIComponent("四川省") + "&site=sc-chengdu-wuhouci");
  await ev(`__T.waitFor(() => !!document.querySelector(".leaflet-popup .popup"), 2000)`);
  const n6bPre = await ev(`({
    site: __T.param("site"), province: __T.param("province"),
    popup: document.querySelectorAll(".leaflet-popup").length,
    active: document.querySelectorAll("#site-list li.active").length,
    lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z"),
    btn: (() => { const r = document.querySelector(".leaflet-control-reset-view button").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })(),
  })`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: n6bPre.btn.x, y: n6bPre.btn.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: n6bPre.btn.x, y: n6bPre.btn.y, button: "left", clickCount: 1 });
  await ev(`__T.waitFor(() => !document.querySelector(".leaflet-popup"), 800)`);
  await sleep(80);
  const n6b = await ev(`({
    site: __T.param("site"), province: __T.param("province"),
    lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z"),
    popup: document.querySelectorAll(".leaflet-popup").length,
    activeId: activeId, activeRows: document.querySelectorAll("#site-list li.active").length,
    cardHidden: document.getElementById("mobile-card")?.hidden !== false,
    armed: viewUrlArmed,
  })`);
  check("19.6b reset-view closes popup/card, clears site & view params (keeps filters), reset fit does not re-write view", n6bPre.site === "sc-chengdu-wuhouci" && n6bPre.province === "四川省" && n6bPre.popup === 1 && n6bPre.active === 1 && !n6bPre.lat && n6bPre.btn.y > 0 && n6b.site === null && n6b.province === "四川省" && !n6b.lat && !n6b.lng && !n6b.z && n6b.popup === 0 && n6b.activeId === null && n6b.activeRows === 0 && n6b.cardHidden && n6b.armed === true, JSON.stringify({ n6bPre: { ...n6bPre, btn: undefined }, n6b }));

  await ev(`(() => { map.setView([31.5, 104.2], 8, { animate: false }); return true; })()`);
  await sleep(80);
  const n6c = await ev(`({ lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z") })`);
  check("19.6c view writes resume immediately after reset (no leftover suppression window)", n6c.lat === "31.5000" && n6c.lng === "104.2000" && n6c.z === "8", JSON.stringify(n6c));

  await setMobile(390, 844);
  await nav(BASE);
  const n6dPre = await ev(`(async () => {
    document.getElementById("sheet-handle").click();
    await new Promise((r) => setTimeout(r, 40));
    document.querySelector("#site-list li[data-id]").click();
    await new Promise((r) => setTimeout(r, 80));
    const btn = document.querySelector(".leaflet-control-reset-view button").getBoundingClientRect();
    return {
      state: document.body.dataset.sheet,
      restoreTarget: sheetBeforePopup,
      cardShown: !document.getElementById("mobile-card").hidden,
      site: __T.param("site"),
      btn: { x: btn.left + btn.width / 2, y: btn.top + btn.height / 2 },
    };
  })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: n6dPre.btn.x, y: n6dPre.btn.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: n6dPre.btn.x, y: n6dPre.btn.y, button: "left", clickCount: 1 });
  await ev(`__T.waitFor(() => document.getElementById("mobile-card").hidden && !document.body.classList.contains("mobile-card-open"), 800)`);
  await sleep(80);
  const n6d = await ev(`({
    state: document.body.dataset.sheet,
    cardHidden: document.getElementById("mobile-card").hidden,
    popupOpen: popupOpen,
    site: __T.param("site"), lat: __T.param("lat"), lng: __T.param("lng"), z: __T.param("z"),
    activeId: activeId,
    activeRows: document.querySelectorAll("#site-list li.active").length,
  })`);
  await setMobile();
  check("19.6d mobile reset closes bottom card, restores pre-detail sheet (half), clears site & view params", n6dPre.state === "peek" && n6dPre.restoreTarget === "half" && n6dPre.cardShown && !!n6dPre.site && n6dPre.btn.y > 0 && n6d.state === "half" && n6d.cardHidden && !n6d.popupOpen && n6d.site === null && !n6d.lat && !n6d.lng && !n6d.z && n6d.activeId === null && n6d.activeRows === 0, JSON.stringify({ n6dPre: { ...n6dPre, btn: undefined }, n6d }));

  await nav(BASE + "?year=208");
  const n7 = await ev(`(async () => {
    const y0 = timelineYear;
    document.getElementById("tl-next-year").click();
    const y1 = timelineYear;
    document.getElementById("tl-prev-year").click();
    const y2 = timelineYear;
    document.getElementById("tl-next-event").click();
    const ev1 = activeEventId;
    document.getElementById("tl-prev-event").click();
    const ev2 = activeEventId;
    document.getElementById("tl-play").click();
    const playing = document.getElementById("tl-play").classList.contains("playing");
    const yearBefore = timelineYear;
    const advanced = await __T.waitFor(() => timelineYear > yearBefore, 1800);
    document.getElementById("tl-play").click();
    const label = document.getElementById("tl-play").textContent;
    return { y0, y1, y2, ev1, ev2, playing, advanced, label, paused: !document.getElementById("tl-play").classList.contains("playing") };
  })()`);
  check("19.7 timeline controls: year step, event step, play advances year & pause restores", n7.y0 === 208 && n7.y1 === 209 && n7.y2 === 208 && !!n7.ev1 && n7.ev2 !== n7.ev1 && n7.playing && n7.advanced && n7.label.includes("播放") && n7.paused, JSON.stringify(n7));

  await nav(BASE + "?person=" + encodeURIComponent("诸葛亮"));
  const n8 = await ev(`(() => {
    const layers = personLineLayer.getLayers();
    const lines = layers.filter((l) => l instanceof L.Polyline && !(l instanceof L.CircleMarker));
    const nodes = layers.filter((l) => l instanceof L.CircleMarker);
    return { total: layers.length, lines: lines.length, nodes: nodes.length, sites: activePersonSites.size, visible: allFeatures.filter((it) => it.layer._visible).length };
  })()`);
  check("19.8 person line draws route polyline + chronological nodes (+ event rings)", n8.lines === 1 && n8.nodes >= n8.sites && n8.visible === n8.sites && n8.sites >= 2, JSON.stringify(n8));

  await nav(BASE);
  const n9 = await ev(`(() => {
    const aboutBtn = document.querySelector(".topbar-foot [data-about-open]");
    const aboutLabel = aboutBtn ? aboutBtn.textContent.trim() : "";
    aboutBtn.click();
    const modal = document.getElementById("about-modal");
    const open = !modal.hidden && modal.querySelector("#about-title").textContent.includes("数据与口径");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    const closed = modal.hidden;
    const legendDetails = !!document.querySelector("#legend-body details.legend-more") && !document.querySelector("#legend-body .legend-about-btn") && !document.querySelector("#legend .legend-about-btn") && !document.querySelector("#theme-legend .legend-about-btn");
    const legendPoints = document.querySelectorAll("#legend-body .legend-note li").length;
    const sheetAbout = !!document.querySelector("#sheet-legend [data-about-open]");
    const sidebarAbout = !!document.querySelector("#sidebar .about-link");
    return { open, closed, legendDetails, legendPoints, sheetAbout, sidebarAbout, aboutLabel };
  })()`);
  check("19.9 topbar 数据与口径说明 opens modal & Esc closes; legend help split into points without duplicate about link; mobile sheet keeps entry", n9.open && n9.closed && n9.legendDetails && n9.legendPoints >= 3 && n9.sheetAbout && !n9.sidebarAbout && n9.aboutLabel === "数据与口径说明", JSON.stringify(n9));

  await nav(BASE + "?site=sc-chengdu-wuhouci");
  await sleep(300);
  const n10 = await ev(`(async () => {
    const pop = document.querySelector(".leaflet-popup .popup");
    const sections = pop.querySelectorAll("details.popup-section").length;
    const btn = pop.querySelector(".popup-media-btn");
    const img = pop.querySelector("img.popup-media");
    const src = img?.getAttribute("src");
    const scrollable = pop.scrollHeight > pop.clientHeight + 4;
    const scrollClass = pop.classList.contains("scrollable");
    pop.scrollTop = pop.scrollHeight;
    pop.dispatchEvent(new Event("scroll"));
    const atEnd = pop.classList.contains("at-end");
    pop.scrollTop = 0;
    if (btn) btn.click();
    await new Promise((r) => setTimeout(r, 80));
    const lb = document.getElementById("media-lightbox");
    const lbImg = document.getElementById("media-lightbox-img");
    const lbOpen = !lb.hidden && lbImg.getAttribute("src") === src;
    document.getElementById("media-lightbox-close").click();
    const lbClosed = lb.hidden;
    const tripBtn = pop.querySelector('.popup-trip-btn[data-trip-toggle="favorites"]');
    const id = tripBtn?.dataset.id;
    if (tripBtn) tripBtn.click();
    const favOn = tripBtn.classList.contains("active") && JSON.parse(localStorage.getItem("sanguo-atlas:trip-favorites") || "[]").includes(id);
    const cs = getComputedStyle(pop);
    const noScrollbar = cs.scrollbarWidth === "none";
    const noHScroll = pop.scrollWidth <= pop.clientWidth;
    return { sections, hasBtn: !!btn, hasHint: !!pop.querySelector(".popup-scroll-hint"), scrollable, scrollClass, atEnd, lbOpen, lbClosed, favOn, id, noScrollbar, noHScroll };
  })()`);
  check("19.10 popup sections fold, scroll hint tracks overflow, scrollbar hidden & no horizontal overflow, image lightbox opens/closes, trip favorite persists", n10.sections >= 2 && n10.hasBtn && n10.hasHint && n10.scrollClass === n10.scrollable && n10.atEnd && n10.lbOpen && n10.lbClosed && n10.favOn && n10.noScrollbar && n10.noHScroll, JSON.stringify(n10));
  await ev(`(() => { const b = document.querySelector('.popup-trip-btn[data-trip-toggle="favorites"]'); if (b) b.click(); localStorage.removeItem("sanguo-atlas:trip-favorites"); return true; })()`);

  await nav(BASE);
  const n11 = await ev(`(async () => {
    const row = document.querySelector("#site-list li[data-id]");
    row.click();
    await new Promise((r) => setTimeout(r, 80));
    const favBtn = document.querySelector('.leaflet-popup .popup-trip-btn[data-trip-toggle="favorites"]');
    if (favBtn) favBtn.click();
    document.getElementById("trip-tools").open = true;
    document.querySelector('#trip-tools [data-trip-filter="favorites"]').click();
    const listN = __T.listCount();
    const chip = document.querySelector('#filter-chips .filter-chip[data-chip="trip"]')?.textContent || "";
    document.querySelector('#filter-chips .filter-chip[data-chip="trip"]')?.click();
    const restored = __T.listCount();
    document.querySelector('#trip-tools [data-trip-filter="favorites"]').click();
    const refiltered = __T.listCount();
    document.getElementById("list-reset").click();
    const reset = {
      n: __T.listCount(),
      chip: !!document.querySelector('#filter-chips .filter-chip[data-chip="trip"]'),
      pressed: document.querySelector('#trip-tools [data-trip-filter="favorites"]').getAttribute("aria-pressed"),
      tripVal: document.getElementById("trip-display").value,
    };
    localStorage.removeItem("sanguo-atlas:trip-favorites");
    return { listN, chip, restored, refiltered, reset };
  })()`);
  check("19.11 trip favorites filter + removable trip chip + reset-all restore list", n11.listN === 1 && n11.chip.includes("只看收藏") && n11.restored === TOTAL && n11.refiltered === 1 && n11.reset.n === TOTAL && !n11.reset.chip && n11.reset.pressed === "false" && n11.reset.tripVal === "", JSON.stringify(n11));

  await nav(BASE);
  const n12 = await ev(`(() => {
    const sel = document.getElementById("list-sort");
    const noDistanceOption = !sel.querySelector('option[value="distance"]');
    const origGeo = navigator.geolocation.getCurrentPosition;
    navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 39.9042, longitude: 116.4074 } });
    document.getElementById("trip-nearby").click();
    navigator.geolocation.getCurrentPosition = origGeo;
    const rows = [...document.querySelectorAll("#site-list li[data-id]")];
    const dist = rows.map((r) => {
      const p = itemById.get(r.dataset.id).feature.properties;
      return haversineKm(userLocation, { lat: p.lat, lng: p.lng });
    });
    const sorted = dist.every((d, i) => i === 0 || dist[i - 1] <= d + 1e-6);
    const nearest = itemById.get(rows[0].dataset.id).feature.properties.province;
    const near = {
      sortDisplay: document.getElementById("sort-display").value,
      cancelShown: !document.getElementById("trip-cancel").hidden,
      cancelText: document.getElementById("trip-cancel").textContent,
      status: document.getElementById("trip-status").textContent,
      rowHidden: document.getElementById("trip-status-row").hidden,
    };
    document.getElementById("trip-cancel").click();
    const canceled = {
      sortDisplay: document.getElementById("sort-display").value,
      sortVal: sel.value,
      cancelHidden: document.getElementById("trip-cancel").hidden,
      status: document.getElementById("trip-status").textContent,
      rowHidden: document.getElementById("trip-status-row").hidden,
      located: userLocation !== null,
    };
    document.getElementById("trip-export").click();
    const status = document.getElementById("trip-status").textContent;
    const tripMenu = document.getElementById("trip-list");
    const exportOutside = !tripMenu.contains(document.getElementById("trip-export")) && !tripMenu.contains(document.getElementById("trip-nearby"));
    return { sorted, n: rows.length, nearest, noDistanceOption, near, canceled, status, exportOutside };
  })()`);
  check("19.12 nearby locate sorts by distance, cancel restores sort, distance option removed, trip action buttons outside dropdown & CSV export", n12.sorted && n12.n === TOTAL && n12.nearest === "北京市" && n12.noDistanceOption && n12.near.sortDisplay === "距离" && n12.near.cancelShown && n12.near.cancelText === "取消定位" && n12.near.status.includes("已定位") && !n12.near.rowHidden && n12.canceled.sortDisplay === "拼音" && n12.canceled.sortVal === "name" && n12.canceled.cancelHidden && n12.canceled.status === "" && n12.canceled.rowHidden && !n12.canceled.located && n12.status.includes("已导出") && n12.exportOutside, JSON.stringify(n12));

  const n13 = await ev(`(async () => {
    const cb = document.querySelector('input[data-hist-toggle]');
    const initial = {
      on: map.hasLayer(histLayer),
      noteHidden: document.getElementById('hist-note').hidden,
      status: histLoad.status,
      checkbox: !!cb,
      checked: cb ? cb.checked : null,
      legendHidden: [...document.querySelectorAll('[data-hist-legend]')].every((el) => el.hidden),
      legendCount: document.querySelectorAll('[data-hist-legend]').length,
    };
    cb.click();
    const loaded = await __T.waitFor(() => histLoad.status === 'ready' && map.hasLayer(histLayer) && document.querySelectorAll('.hist-state-label').length === 16, 2500);
    const d262 = {
      loaded,
      on: map.hasLayer(histLayer),
      stateLabels: document.querySelectorAll('.hist-state-label').length,
      regimeLabels: [...document.querySelectorAll('.hist-regime-label')].map((e) => e.textContent),
      capLabels: [...document.querySelectorAll('.hist-cap-label')].map((e) => e.textContent),
      polygons: histLayer.getLayers().filter((l) => l instanceof L.Polygon).length,
      borders: histLayer.getLayers().filter((l) => l instanceof L.Polyline && !(l instanceof L.Polygon)).length,
      note: document.getElementById('hist-note').textContent,
      legendShown: [...document.querySelectorAll('[data-hist-legend]')].filter((el) => !el.hidden).length,
      legendHtmlOk: [...document.querySelectorAll('[data-hist-legend]')].every((el) => !el.hidden && el.textContent.includes('262 基准') && el.textContent.includes('粗虚线') && el.textContent.includes('西域长史府隶魏')),
      xiyuLabel: (document.querySelector('.hist-xiyu-label') || {}).textContent,
      regimeStyle: (() => { const el = document.querySelector('.hist-regime-label'); if (!el) return null; const cs = getComputedStyle(el); return { color: cs.color, fontSize: parseFloat(cs.fontSize) }; })(),
      checked: cb.checked,
      stateNames: [...document.querySelectorAll('.hist-state-label')].map((e) => e.textContent),
    };
    setTimelineYear(200, { fit: false });
    const ok184 = await __T.waitFor(() => document.querySelectorAll('.hist-state-label').length === 13, 1200);
    const d184 = {
      ok: ok184,
      stateLabels: document.querySelectorAll('.hist-state-label').length,
      seatLabels: document.querySelectorAll('.hist-seat-label').length,
      stateNames: [...document.querySelectorAll('.hist-state-label')].map((e) => e.textContent),
      note: document.getElementById('hist-note').textContent,
      legend: (document.querySelectorAll('.hist-legend:not([hidden])')[0] || {}).textContent || '',
      polygons: histLayer.getLayers().filter((l) => l instanceof L.Polygon).length,
      xiyuLabel: (document.querySelector('.hist-xiyu-label') || {}).textContent,
    };
    map.setView([35, 110], 6, { animate: false });
    const okZ6 = await __T.waitFor(() => histLayer.hasLayer(histCmdDots) && !histLayer.hasLayer(histCmdLabels), 1200);
    const z6 = { ok: okZ6, dots: histCmdDots.getLayers().length, hasDots: histLayer.hasLayer(histCmdDots), hasNames: histLayer.hasLayer(histCmdLabels) };
    map.setView([35, 110], 7, { animate: false });
    const okZ7 = await __T.waitFor(() => histLayer.hasLayer(histCmdLabels) && document.querySelectorAll('.hist-cmd-label').length === 105, 1200);
    const z7 = { ok: okZ7, cmdLabels: document.querySelectorAll('.hist-cmd-label').length, hasNames: histLayer.hasLayer(histCmdLabels) };
    setTimelineYear(264, { fit: false });
    const ok264 = await __T.waitFor(() => document.querySelectorAll('.hist-state-label').length === 0 && document.querySelectorAll('.hist-regime-label').length === 2, 1200);
    const t264 = { ok: ok264, regimes: [...document.querySelectorAll('.hist-regime-label')].map((e) => e.textContent), xiyuLabel: (document.querySelector('.hist-xiyu-label') || {}).textContent, note: document.getElementById('hist-note').textContent, marks: histLayer.getLayers().filter((l) => l instanceof L.CircleMarker).length };
    setTimelineYear(270, { fit: false });
    const ok270 = await __T.waitFor(() => [...document.querySelectorAll('.hist-regime-label')].some((e) => e.textContent === '晋'), 1200);
    const t270 = { ok: ok270, regimes: [...document.querySelectorAll('.hist-regime-label')].map((e) => e.textContent), xiyuLabel: (document.querySelector('.hist-xiyu-label') || {}).textContent };
    setTimelineYear(280, { fit: false });
    const ok280 = await __T.waitFor(() => document.querySelectorAll('.hist-regime-label').length === 1, 1200);
    const t280 = { ok: ok280, regimes: [...document.querySelectorAll('.hist-regime-label')].map((e) => e.textContent), xiyuLabel: (document.querySelector('.hist-xiyu-label') || {}).textContent, note: document.getElementById('hist-note').textContent };
    setTimelineYear(null, { fit: false });
    const okDefault = await __T.waitFor(() => document.querySelectorAll('.hist-state-label').length === 16, 1200);
    const back = { ok: okDefault, note: document.getElementById('hist-note').textContent };
    const inGeom = (pt, geom) => {
      const [x, y] = pt;
      return geom.coordinates.some((poly) => {
        const r = poly[0];
        let inside = false;
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const [x1, y1] = r[i], [x2, y2] = r[j];
          if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) inside = !inside;
        }
        return inside;
      });
    };
    const s262 = Object.fromEntries(histLoad.d262.states.map((s) => [s.id, s]));
    const s184 = Object.fromEntries(histLoad.d184.states.map((s) => [s.id, s]));
    const geo = {
      yongRings: s262.wei_yong.geometry.coordinates.length,
      jiaoRings: s262.wu_jiao.geometry.coordinates.length,
      longyouInYong: inGeom([106.0, 35.0], s262.wei_yong.geometry),
      hainanInJiao: inGeom([109.8, 19.4], s262.wu_jiao.geometry),
      wuchangWu: inGeom([114.89, 30.4], s262.wu_yang.geometry) && !inGeom([114.89, 30.4], s262.wei_yang.geometry),
      hefeiWei: inGeom([117.28, 31.86], s262.wei_yang.geometry),
      fuzhou184: inGeom([119.3, 26.08], s184.yang.geometry),
      fuzhou262: inGeom([119.3, 26.08], s262.wu_yang.geometry),
      ningbo184: inGeom([121.55, 29.87], s184.yang.geometry),
      wenzhou184: inGeom([120.7, 28.0], s184.yang.geometry),
      hanshou: s184.jing.seat.coord,
      longbian: s184.jiao.seat.coord,
      xiyuKashgar: inGeom([75.99, 39.47], histLoad.d262.xiyu.geometry),
      xiyuTurpan: inGeom([89.19, 42.95], histLoad.d262.xiyu.geometry),
      xiyuHami: inGeom([93.51, 42.82], histLoad.d262.xiyu.geometry),
      dunhuangNotXiyu: !inGeom([94.66, 40.14], histLoad.d262.xiyu.geometry),
      xiyu184Kashgar: inGeom([75.99, 39.47], histLoad.d184.xiyu.geometry),
      shanghaiWu: inGeom([121.5, 31.2], s262.wu_yang.geometry),
      nampoWei: inGeom([125.2, 38.8], s262.wei_you.geometry),
      hainanSouth: inGeom([109.5, 18.4], s262.wu_jiao.geometry),
    };
    cb.click();
    const off = await __T.waitFor(() => !map.hasLayer(histLayer) && document.getElementById('hist-note').hidden && [...document.querySelectorAll('[data-hist-legend]')].every((el) => el.hidden), 800);
    cb.click();
    const on2 = await __T.waitFor(() => map.hasLayer(histLayer) && document.querySelectorAll('.hist-state-label').length === 16, 1200);
    return { initial, d262, d184, z6, z7, t264, t270, t280, back, geo, re: { off, on2, checked: cb.checked } };
  })()`);
  const n13ok = !n13.initial.on && n13.initial.noteHidden && n13.initial.status === "idle" && n13.initial.checkbox && n13.initial.checked === false && n13.initial.legendHidden && n13.initial.legendCount >= 2
    && n13.d262.loaded && n13.d262.on && n13.d262.stateLabels === 16 && n13.d262.polygons === 19 && n13.d262.borders >= 5
    && n13.d262.regimeLabels.length === 3 && n13.d262.capLabels.length === 3 && n13.d262.note.includes("262 基准") && n13.d262.note.includes("非精确疆界")
    && n13.d262.legendShown >= 2 && n13.d262.legendHtmlOk && n13.d262.checked && n13.d262.stateNames.includes("魏荆州") && n13.d262.stateNames.includes("吴扬州")
    && n13.d262.xiyuLabel === "魏 · 西域长史府" && n13.d262.regimeStyle && n13.d262.regimeStyle.color === "rgb(178, 58, 46)" && n13.d262.regimeStyle.fontSize >= 26
    && n13.d184.ok && n13.d184.stateLabels === 13 && n13.d184.stateNames.includes("司隶") && n13.d184.polygons === 15 && n13.d184.seatLabels === 13
    && n13.d184.note.includes("184 基准") && n13.d184.legend.includes("州界") && n13.d184.legend.includes("西域长史府") && n13.d184.xiyuLabel === "汉 · 西域长史府"
    && n13.z6.ok && n13.z6.dots === 105 && n13.z6.hasDots && !n13.z6.hasNames
    && n13.z7.ok && n13.z7.cmdLabels === 105 && n13.z7.hasNames
    && n13.t264.ok && n13.t264.regimes.includes("魏") && n13.t264.regimes.includes("孙吴") && n13.t264.xiyuLabel === "魏 · 西域长史府" && n13.t264.note.includes("264 魏/吴") && n13.t264.marks === 16
    && n13.t270.ok && n13.t270.regimes.includes("晋") && n13.t270.regimes.includes("孙吴") && n13.t270.xiyuLabel === "晋 · 西域长史府"
    && n13.t280.ok && n13.t280.regimes[0] === "晋" && n13.t280.xiyuLabel === "晋 · 西域长史府" && n13.t280.note.includes("晋统一")
    && n13.back.ok && n13.back.note.includes("262 基准")
    && n13.geo.yongRings === 2 && n13.geo.jiaoRings === 2 && n13.geo.longyouInYong && n13.geo.hainanInJiao
    && n13.geo.wuchangWu && n13.geo.hefeiWei && n13.geo.fuzhou184 && n13.geo.fuzhou262 && n13.geo.ningbo184 && n13.geo.wenzhou184
    && n13.geo.hanshou[0] === 112.0 && n13.geo.hanshou[1] === 28.95 && n13.geo.longbian[0] === 105.95
    && n13.geo.xiyuKashgar && n13.geo.xiyuTurpan && n13.geo.xiyuHami && n13.geo.dunhuangNotXiyu
    && n13.geo.xiyu184Kashgar && n13.geo.shanghaiWu && n13.geo.nampoWei && n13.geo.hainanSouth
    && n13.re.off && n13.re.on2 && n13.re.checked;
  check("19.13 history layer: off by default + lazy load, 262 base/184 base/tail derived, state/commandery zoom thresholds, legend & note & toggle, geometry fixes (multi-poly/魏扬/沿海/汉寿/龙编), xiyu affiliation & red regime labels, 184 xiyu & coast alignment", n13ok, JSON.stringify(n13));

  await setMobile(390, 844);
  await nav(BASE);
  const n13b = await ev(`(async () => {
    const cb = document.querySelector('input[data-hist-toggle]');
    cb.click();
    const loaded = await __T.waitFor(() => histLoad.status === 'ready' && map.hasLayer(histLayer) && document.querySelectorAll('.hist-state-label').length === 16, 2500);
    const noteEl = document.getElementById('hist-note');
    const shown = !noteEl.hidden;
    const rect = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const note = rect("#hist-note");
    const cap = rect(".timeline-capsule");
    const overlap = note.l < cap.r && note.r > cap.l && note.t < cap.b && note.b > cap.t;
    cb.click();
    const off = await __T.waitFor(() => !map.hasLayer(histLayer) && noteEl.hidden, 800);
    return { loaded, shown, off, note: [Math.round(note.l), Math.round(note.t), Math.round(note.r), Math.round(note.b)], cap: [Math.round(cap.l), Math.round(cap.t), Math.round(cap.r), Math.round(cap.b)], overlap };
  })()`);
  await setMobile();
  check("19.13b mobile hist note sits above timeline capsule without overlap", n13b.loaded && n13b.shown && n13b.off && !n13b.overlap && n13b.note[1] < n13b.cap[1], JSON.stringify(n13b));

  await ev(`localStorage.removeItem("sanguo-atlas:legend-collapsed"); sessionStorage.removeItem("sanguo-atlas:legend-more-open"); true`);
  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 700, deviceScaleFactor: 1, mobile: false });
  await nav(BASE);
  const n14 = await ev(`(async () => {
    const lg = document.getElementById("legend");
    const tg = lg.querySelector(".legend-toggle");
    const body = lg.querySelector(".legend-body-wrap");
    const panel = lg.querySelector(".legend-panel");
    const collapsed0 = lg.classList.contains("collapsed") && tg.getAttribute("aria-expanded") === "false";
    const stored0 = localStorage.getItem("sanguo-atlas:legend-collapsed");
    const bodyHidden0 = getComputedStyle(body).visibility === "hidden";
    const collapsedH0 = panel.getBoundingClientRect().height;
    tg.dispatchEvent(new MouseEvent("mouseenter"));
    await new Promise((r) => setTimeout(r, 350));
    const noPeek = lg.classList.contains("collapsed") && getComputedStyle(body).visibility === "hidden" && panel.getBoundingClientRect().height <= 2;
    tg.click();
    await __T.waitFor(() => !lg.classList.contains("collapsed") && getComputedStyle(body).visibility === "visible" && panel.getBoundingClientRect().height > 50, 1500);
    const expandedH = Math.round(panel.getBoundingClientRect().height);
    const storedExpanded = localStorage.getItem("sanguo-atlas:legend-collapsed");
    tg.click();
    await __T.waitFor(() => lg.classList.contains("collapsed") && panel.getBoundingClientRect().height <= 2, 1500);
    const reCollapsed = lg.classList.contains("collapsed") && panel.getBoundingClientRect().height <= 2;
    localStorage.removeItem("sanguo-atlas:legend-collapsed");
    sessionStorage.removeItem("sanguo-atlas:legend-more-open");
    return { collapsed0, stored0, bodyHidden0, collapsedH0, noPeek, expandedH, storedExpanded, reCollapsed };
  })()`);
  await setMobile();
  check("legend collapsed by default; hover does not expand & click expands/collapses", n14.collapsed0 && n14.stored0 === null && n14.bodyHidden0 && n14.collapsedH0 <= 2 && n14.noPeek && n14.expandedH > 50 && n14.storedExpanded === "0" && n14.reCollapsed, JSON.stringify(n14));

  await setMobile(390, 844);
  await nav(BASE);
  const n15 = await ev(`(() => {
    const pin = document.querySelector(".site-icon .site-pin, .site-cluster, .tomb-pin");
    const cs = pin ? getComputedStyle(pin, "::before") : null;
    const linkH = Math.round(document.querySelector(".view-switch a").getBoundingClientRect().height);
    const repoH = Math.round(document.querySelector(".repo-link").getBoundingClientRect().height);
    return { w: cs ? parseFloat(cs.width) : 0, h: cs ? parseFloat(cs.height) : 0, linkH, repoH };
  })()`);
  await setMobile();
  check("19.15 mobile marker transparent hit area >=40px & topbar links touch height >=40", n15.w >= 40 && n15.h >= 40 && n15.linkH >= 40 && n15.repoH >= 40, JSON.stringify(n15));

  const thumbEntries = mediaEntries.filter((f) => f.properties.media.every((m) => {
    const base = String(m.url).split("/").pop().replace(/\.[^.]+$/, "");
    return ["-160.webp", "-480.webp"].every((sfx) => fs.existsSync(path.join(ROOT, "site", "media", "thumbs", base + sfx)));
  }));
  check(`19.16 generated responsive thumbnails (160/480 WebP) for ${mediaEntries.length} media entries`, mediaEntries.length >= 3 && thumbEntries.length === mediaEntries.length, `${thumbEntries.length}/${mediaEntries.length}`);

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
