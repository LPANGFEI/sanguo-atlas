// 三国遗迹舆图 · 前端
// 数据来源：仓库 data/ 目录（部署时随站点打包）。新增 GeoJSON 文件后在 DATA_FILES 里加一行即可。

const DATA_FILES = ["data/tombs.geojson", "data/sites.geojson"];
const EVENTS_FILE = "data/events.json";
const PEOPLE_FILE = "data/people.json";
const ALIASES_FILE = "data/event_aliases.json";
const YEAR_MIN = 184;
const YEAR_MAX = 280;

const TIER_NAMES = { 1: "核心", 2: "区域核心" };
const POPUP_OPTS = { maxWidth: 500, closeButton: false };
const SITE_POPUP_OPTS = { maxWidth: 500, autoPan: false, closeButton: false };

const FACTION_BY_PERSON = {
  曹操: "wei", 曹丕: "wei", 曹植: "wei", 曹休: "wei", 曹腾: "wei", 曹嵩: "wei",
  曹叡: "wei", 司马懿: "wei", 邓艾: "wei",
  徐晃: "wei", 毛玠: "wei", 贾诩: "wei", 夏侯渊: "wei", 郄虑: "wei",
  张郃: "wei", 甄皇后: "wei", 管宁: "wei",
  诸葛亮: "shu", 刘备: "shu", 关羽: "shu", 张飞: "shu", 赵云: "shu", 马超: "shu",
  庞统: "shu", 姜维: "shu", 诸葛瞻: "shu", 谯周: "shu", 费祎: "shu", 蒋琬: "shu", 魏延: "shu",
  邓芝: "shu", 张松: "shu", 严颜: "shu", 韩玄: "shu", 糜竺: "shu",
  孙权: "wu", 朱然: "wu", 周瑜: "wu", 鲁肃: "wu", 丁奉: "wu", 甘宁: "wu",
  吕蒙: "wu", 张昭: "wu", 小乔: "wu", 孙夫人: "wu", 孙氏宗室: "wu", 孙坚: "wu", 太史慈: "wu", 吕岱: "wu", 谷朗: "wu", 虞氏家族: "wu",
};
const FACTION_NAMES = { wei: "魏", shu: "蜀", wu: "吴", other: "其他" };

// ---------- 行程 / 搜索历史 / 列表偏好（本地存储） ----------
const TRIP_FAVORITES_KEY = "sanguo-atlas:trip-favorites";
const TRIP_VISITED_KEY = "sanguo-atlas:trip-visited";
const SEARCH_HISTORY_KEY = "sanguo-atlas:search-history";
const TRIP_FILTER_NAMES = { favorites: "只看收藏", visited: "只看去过" };
function loadIdSet(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set(Array.isArray(raw) ? raw.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}
function saveIdSet(key, set) {
  storeLocal(key, JSON.stringify([...set]));
}
const tripFavorites = loadIdSet(TRIP_FAVORITES_KEY);
const tripVisited = loadIdSet(TRIP_VISITED_KEY);
let tripFilter = null;
let userLocation = null;
let listSort = "name";
let listSortBeforeNearby = "name";
function loadSearchHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((v) => typeof v === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}
let searchHistory = loadSearchHistory();
function saveSearchHistory() {
  try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory)); } catch {}
}
function pushSearchHistory(term) {
  const q = String(term || "").trim();
  if (!q) return;
  searchHistory = [q, ...searchHistory.filter((v) => v !== q)].slice(0, 8);
  saveSearchHistory();
}
function haversineKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));
}

const map = L.map("map", { zoomControl: false, minZoom: 4 }).setView([34.5, 110.5], 5);
const zoomControl = L.control.zoom({ position: "topright", zoomInTitle: "放大", zoomOutTitle: "缩小" });

// 默认底图走 OSM 德版（主站 tile.openstreetmap.org 在部分网络不可达）；OSM 日版作备用
const osm = L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
});
const osmJp = L.tileLayer("https://tile.openstreetmap.jp/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
});
const light = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
  maxZoom: 16,
  attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — Esri, DeLorme, NAVTEQ',
});
const TILE_WARNING = document.getElementById("tile-warning");
const TILE_WARNING_SWITCH = document.getElementById("tile-warning-switch");
const tileLayers = { "OpenStreetMap 德版": osm, "OpenStreetMap 日版": osmJp, "浅色底图": light };
let baseLayerName = "OpenStreetMap 德版";
let tileErrorCount = 0;
function showTileWarning() {
  if (!TILE_WARNING || !TILE_WARNING.hidden) return;
  TILE_WARNING.hidden = false;
}
function hideTileWarning() {
  if (!TILE_WARNING) return;
  TILE_WARNING.hidden = true;
  tileErrorCount = 0;
}
Object.values(tileLayers).forEach((layer) => {
  layer.on("tileerror", () => {
    tileErrorCount += 1;
    if (tileErrorCount >= 6) showTileWarning();
  });
  layer.on("tileload", hideTileWarning);
});
if (TILE_WARNING_SWITCH) {
  TILE_WARNING_SWITCH.addEventListener("click", () => {
    const names = Object.keys(tileLayers);
    const next = names[(names.indexOf(baseLayerName) + 1) % names.length];
    map.removeLayer(tileLayers[baseLayerName]);
    tileLayers[next].addTo(map);
    baseLayerName = next;
    hideTileWarning();
    map.fire("baselayerchange", { layer: tileLayers[next], name: next });
  });
}
osm.addTo(map);
map.on("baselayerchange", (e) => {
  const hit = Object.entries(tileLayers).find(([, layer]) => layer === e.layer);
  if (hit) baseLayerName = hit[0];
  hideTileWarning();
});
const HIST_LAYER_NAME = "历史州郡示意（参考）";
const HIST_DATA_VERSION = "20261226g";
const HIST_CMD_DOT_ZOOM = 6;
const HIST_CMD_LABEL_ZOOM = 7;
const histLayer = L.layerGroup();
const histCmdDots = L.layerGroup();
const histCmdLabels = L.layerGroup();
const histLoad = { status: "idle", index: null, d184: null, d262: null, error: "" };
let histWanted = false;
let histRenderKey = "";
let histContext = null;

function histLatLng(c) { return [c[1], c[0]]; }
function histRings(geometry) {
  if (!geometry || geometry.type !== "MultiPolygon") return [];
  return geometry.coordinates.map((poly) => (poly[0] || []).map(([lon, lat]) => [lat, lon]));
}
function histIcon(text, cls) {
  return L.divIcon({
    className: "hist-icon",
    html: `<span class="hist-label ${cls}">${esc(text)}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}
function histAddLabel(coord, text, cls) {
  histLayer.addLayer(L.marker(histLatLng(coord), { icon: histIcon(text, cls), interactive: false, keyboard: false }));
}
function histContextForYear(year) {
  const idx = histLoad.index;
  if (!idx || !Array.isArray(idx.yearMap)) return null;
  const rows = idx.yearMap;
  if (year === null || year === undefined) {
    const row = rows.find((r) => r.snapshot === "262" && r.stage === "three") || rows[0];
    return row ? { ...row, year: null } : null;
  }
  const n = Number(year);
  const row = rows.find((r) => n >= r.from && n <= r.to) || rows.find((r) => r.snapshot === "262");
  return row ? { ...row, year: n } : null;
}
function histKey(ctx) { return ctx ? `${ctx.snapshot}:${ctx.stage || ""}` : ""; }

function histRender184(d) {
  d.states.forEach((state) => {
    histRings(state.geometry).forEach((ring) => {
      histLayer.addLayer(L.polygon(ring, {
        color: state.color,
        weight: 1.05,
        opacity: 0.7,
        fillColor: state.color,
        fillOpacity: 0.15,
        dashArray: "5 4",
        interactive: false,
      }));
    });
    histAddLabel(state.label, state.name, "hist-state-label");
    const seat = state.seat;
    histLayer.addLayer(L.circleMarker(histLatLng(seat.coord), {
      radius: 3.8,
      color: "#6f665b",
      weight: 1.4,
      fillColor: "#fafaf8",
      fillOpacity: 1,
      interactive: false,
    }));
    histAddLabel(seat.coord, seat.name, "hist-seat-label");
  });
  if (d.xiyu) {
    const xiyuColor = d.xiyu.color || "#8c877c";
    histRings(d.xiyu.geometry).forEach((ring) => {
      histLayer.addLayer(L.polygon(ring, {
        color: xiyuColor,
        weight: 1.05,
        opacity: 0.7,
        fillColor: xiyuColor,
        fillOpacity: 0.15,
        dashArray: "4 3",
        interactive: false,
      }));
    });
    histAddLabel(d.xiyu.label, `汉 · ${d.xiyu.name}`, "hist-xiyu-label");
  }
  (d.commanderies || []).forEach((c) => {
    histCmdDots.addLayer(L.circleMarker(histLatLng(c.coord), {
      radius: 2.0,
      color: "#7a6a58",
      weight: 0.8,
      fillColor: "#8a7a66",
      fillOpacity: 0.82,
      interactive: false,
    }));
    histCmdLabels.addLayer(L.marker(histLatLng(c.coord), {
      icon: histIcon(c.name, "hist-cmd-label"),
      interactive: false,
      keyboard: false,
    }));
  });
}

function histRender262(d, stageKey) {
  const stage = d.stages && d.stages[stageKey];
  if (!stage) return;
  const regimeColors = Object.fromEntries((d.regimes || []).map((r) => [r.id, r.color]));
  const regimeNames = Object.fromEntries((stage.groups || []).map((g) => [g.id, g.name]));
  const isThree = stageKey === "three";
  d.states.forEach((state) => {
    const gid = stage.groupByState[state.id];
    const color = regimeColors[gid] || "#8c877c";
    histRings(state.geometry).forEach((ring) => {
      histLayer.addLayer(L.polygon(ring, {
        stroke: isThree,
        color: isThree ? (d.colors.stateLine || "#6f665b") : color,
        weight: isThree ? 1.0 : 0,
        opacity: isThree ? 0.55 : 0,
        fillColor: color,
        fillOpacity: isThree ? 0.11 : 0.13,
        dashArray: isThree ? "5 4" : null,
        interactive: false,
      }));
    });
    if (isThree) histAddLabel(state.label, state.name, "hist-state-label");
  });
  const xiyuGroup = (d.xiyu.affiliation || {})[stageKey] || "wei";
  const xiyuColor = regimeColors[xiyuGroup] || "#8c877c";
  histRings(d.xiyu.geometry).forEach((ring) => {
    histLayer.addLayer(L.polygon(ring, {
      stroke: isThree,
      color: isThree ? (d.colors.stateLine || "#6f665b") : xiyuColor,
      weight: isThree ? 1.0 : 0,
      opacity: isThree ? 0.55 : 0,
      fillColor: xiyuColor,
      fillOpacity: isThree ? 0.11 : 0.13,
      dashArray: isThree ? "5 4" : null,
      interactive: false,
    }));
  });
  const xiyuName = regimeNames[xiyuGroup];
  histAddLabel(d.xiyu.label, xiyuName ? `${xiyuName} · ${d.xiyu.name}` : d.xiyu.name, "hist-xiyu-label");
  (stage.borders || []).forEach((chain) => {
    histLayer.addLayer(L.polyline(chain.map(histLatLng), {
      color: d.colors.regimeLine || "#5c5348",
      weight: 2.2,
      opacity: 0.72,
      dashArray: "8 6",
      lineCap: "round",
      lineJoin: "round",
      interactive: false,
    }));
  });
  (stage.labels || []).forEach((l) => histAddLabel(l.coord, l.text, "hist-regime-label"));
  const capNames = new Set(stage.capitals || []);
  d.states.forEach((state) => {
    const seat = state.seat;
    const isCap = capNames.has(seat.name);
    histLayer.addLayer(L.circleMarker(histLatLng(seat.coord), {
      radius: isCap ? 4.2 : 2.6,
      color: "#3f3a33",
      weight: isCap ? 1.8 : 1,
      fillColor: isCap ? "#fafaf8" : "#6f665b",
      fillOpacity: 1,
      interactive: false,
    }));
    histAddLabel(seat.coord, seat.name, isCap ? "hist-cap-label" : "hist-seat-label");
  });
}

function histSyncZoom() {
  if (!map.hasLayer(histLayer)) return;
  const is184 = histContext && histContext.snapshot === "184";
  const z = map.getZoom();
  const wantDots = is184 && z >= HIST_CMD_DOT_ZOOM;
  const wantLabels = is184 && z >= HIST_CMD_LABEL_ZOOM;
  if (wantDots && !histLayer.hasLayer(histCmdDots)) histLayer.addLayer(histCmdDots);
  if (!wantDots && histLayer.hasLayer(histCmdDots)) histLayer.removeLayer(histCmdDots);
  if (wantLabels && !histLayer.hasLayer(histCmdLabels)) histLayer.addLayer(histCmdLabels);
  if (!wantLabels && histLayer.hasLayer(histCmdLabels)) histLayer.removeLayer(histCmdLabels);
}

function histNoteText(ctx) {
  const yearTag = ctx.year === null ? "全部年代" : `公元 ${ctx.year} 年`;
  if (ctx.snapshot === "184") return `历史州郡示意 · ${yearTag} · 184 基准（汉末十三州）· 史实参照自绘，非精确疆界`;
  if (ctx.stage === "three") return `历史州郡示意 · ${yearTag} · 262 基准（三国鼎立）· 史实参照自绘，非精确疆界`;
  const tail = ctx.stage === "wei_wu" ? "264 魏/吴" : ctx.stage === "jin_wu" ? "265—279 晋/吴" : "280 晋统一";
  return `历史州郡示意 · ${yearTag} · ${tail}（262 派生示意）· 史实参照自绘，非精确疆界`;
}

function histLegendHtml(ctx) {
  const chip = (color, name) => `<span class="hist-chip"><i style="background:${esc(color)}"></i>${esc(name)}</span>`;
  if (ctx.snapshot === "184" && histLoad.d184) {
    const d184 = histLoad.d184;
    const xiyuChip = d184.xiyu
      ? `<div class="hist-rule"><span class="hist-chip"><i style="background:${esc(d184.xiyu.color || "#8c877c")}"></i>西域长史府（非州，隶汉）</span></div>`
      : "";
    return `<div class="hist-legend-title">历史州郡 · 184 基准</div>`
      + `<div class="hist-legend-grid">${d184.states.map((s) => chip(s.color, s.name)).join("")}</div>`
      + `<div class="hist-rule"><span class="hist-rule-line thin"></span>细虚线＝州界</div>`
      + xiyuChip
      + `<div class="hist-legend-note">6 级显郡治点 · 7 级显郡治名；史实参照自绘，非精确疆界</div>`;
  }
  const d = histLoad.d262;
  if (!d) return "";
  const stage = d.stages[ctx.stage] || d.stages.three;
  const regimeColors = Object.fromEntries((d.regimes || []).map((r) => [r.id, r.color]));
  const groups = (stage.groups || []).map((g) => chip(regimeColors[g.id] || "#8c877c", g.name)).join("");
  const xiyuGroup = (d.xiyu.affiliation || {})[ctx.stage] || "wei";
  const xiyuName = ((stage.groups || []).find((g) => g.id === xiyuGroup) || {}).name || "";
  if (ctx.stage === "three") {
    return `<div class="hist-legend-title">历史州郡 · 262 基准</div>`
      + `<div class="hist-legend-grid">${groups}</div>`
      + `<div class="hist-rule"><span class="hist-rule-line thick"></span>粗虚线＝政权界　<span class="hist-rule-line thin"></span>细虚线＝州界</div>`
      + `<div class="hist-rule"><span class="hist-symbol-cap"></span>都城　<span class="hist-symbol-seat"></span>州治点／州域</div>`
      + `<div class="hist-legend-note">220—263 按 262 基准示意（非逐年）；荆扬魏吴并置；西域长史府隶${esc(xiyuName)}；史实参照自绘，非精确疆界</div>`;
  }
  const tail = ctx.stage === "wei_wu" ? "264 魏／吴" : ctx.stage === "jin_wu" ? "265—279 晋／吴" : "280 晋统一";
  return `<div class="hist-legend-title">历史州郡 · ${tail}</div>`
    + `<div class="hist-legend-grid">${groups}</div>`
    + `<div class="hist-rule"><span class="hist-rule-line thick"></span>粗虚线＝政权界</div>`
    + `<div class="hist-legend-note">由 262 基准块面归并派生，不画州界与州名；西域长史府隶${esc(xiyuName)}；非精确疆界</div>`;
}

function syncHistCheckbox() {
  const cb = document.querySelector('input[data-hist-toggle]');
  if (cb) cb.checked = histLoad.status === "loading" ? histWanted : map.hasLayer(histLayer);
}
function syncHistLegend(show) {
  const html = show && histContext ? histLegendHtml(histContext) : "";
  document.querySelectorAll("[data-hist-legend]").forEach((el) => {
    el.hidden = !show;
    el.innerHTML = html;
  });
  if (typeof syncSheetLegend === "function") syncSheetLegend();
}
function syncHistNote() {
  const el = document.getElementById("hist-note");
  if (!el) return;
  const on = map.hasLayer(histLayer);
  if (!histWanted && !on) {
    el.classList.remove("error");
    el.hidden = true;
    el.textContent = "";
    syncHistLegend(false);
    syncHistCheckbox();
    return;
  }
  if (histLoad.status === "loading") {
    el.hidden = false;
    el.classList.remove("error");
    el.textContent = "历史州郡数据加载中…";
    syncHistLegend(false);
    syncHistCheckbox();
    return;
  }
  if (histLoad.status === "error") {
    el.hidden = false;
    el.classList.add("error");
    el.innerHTML = '历史州郡数据加载失败，<button type="button" data-hist-retry>重试</button>';
    syncHistLegend(false);
    syncHistCheckbox();
    return;
  }
  el.classList.remove("error");
  el.hidden = !on;
  if (on && histContext) el.textContent = histNoteText(histContext);
  syncHistLegend(on);
  syncHistCheckbox();
}

function histRenderForContext(ctx, force = false) {
  if (histLoad.status !== "ready" || !ctx) return;
  histContext = ctx;
  const key = histKey(ctx);
  if (force || key !== histRenderKey) {
    histRenderKey = key;
    histLayer.clearLayers();
    histCmdDots.clearLayers();
    histCmdLabels.clearLayers();
    if (ctx.snapshot === "184" && histLoad.d184) histRender184(histLoad.d184);
    else if (ctx.snapshot === "262" && histLoad.d262) histRender262(histLoad.d262, ctx.stage || "three");
  }
  histSyncZoom();
  syncHistNote();
}
function syncHistForTimeline() {
  if (histLoad.status !== "ready") return;
  const ctx = histContextForYear(timelineYear);
  if (!ctx) return;
  histContext = ctx;
  if (map.hasLayer(histLayer)) histRenderForContext(ctx);
  else syncHistNote();
}

function histJsonOrThrow(r) {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
function setHistWanted(on) {
  histWanted = !!on;
  if (!histWanted) {
    if (map.hasLayer(histLayer)) map.removeLayer(histLayer);
    syncHistNote();
    return;
  }
  if (histLoad.status === "ready") {
    const ctx = histContextForYear(timelineYear);
    if (ctx) histRenderForContext(ctx);
    if (!map.hasLayer(histLayer)) histLayer.addTo(map);
    syncHistNote();
    return;
  }
  if (histLoad.status === "loading") { syncHistNote(); return; }
  histLoad.status = "loading";
  histLoad.error = "";
  syncHistNote();
  const v = encodeURIComponent(HIST_DATA_VERSION);
  Promise.all([
    fetch(`hist/index.json?v=${v}`).then(histJsonOrThrow),
    fetch(`hist/184.json?v=${v}`).then(histJsonOrThrow),
    fetch(`hist/262.json?v=${v}`).then(histJsonOrThrow),
  ]).then(([index, d184, d262]) => {
    histLoad.index = index;
    histLoad.d184 = d184;
    histLoad.d262 = d262;
    histLoad.status = "ready";
    if (histWanted) {
      const ctx = histContextForYear(timelineYear);
      if (ctx) histRenderForContext(ctx, true);
      if (!map.hasLayer(histLayer)) histLayer.addTo(map);
    }
    syncHistNote();
  }).catch((err) => {
    histLoad.status = "error";
    histLoad.error = String((err && err.message) || err);
    syncHistNote();
  });
}

document.addEventListener("click", (e) => {
  const btn = e.target && e.target.closest && e.target.closest("[data-hist-retry]");
  if (!btn) return;
  histLoad.status = "idle";
  setHistWanted(true);
});
map.on("layeradd layerremove", (e) => {
  if (e.layer !== histLayer) return;
  if (map.hasLayer(histLayer) && histLoad.status === "ready") {
    const ctx = histContextForYear(timelineYear);
    if (ctx) histRenderForContext(ctx);
  }
  syncHistNote();
});

const layersControl = L.control({ position: "topright" });
layersControl.onAdd = () => {
  const div = L.DomUtil.create("div", "leaflet-control-layers leaflet-control");
  const baseInputs = Object.keys(tileLayers).map((name) =>
    `<label><span><input type="radio" name="sanguo-base-layer" class="leaflet-control-layers-selector" value="${esc(name)}"${name === baseLayerName ? " checked" : ""}><span> ${esc(name)}</span></span></label>`
  ).join("");
  div.innerHTML = `
    <button type="button" class="leaflet-control-layers-toggle" title="图层" aria-label="图层" aria-expanded="false" aria-controls="map-layers-panel"></button>
    <section class="leaflet-control-layers-list" id="map-layers-panel" aria-label="图层选择">
      <div class="leaflet-control-layers-base">${baseInputs}</div>
      <div class="leaflet-control-layers-separator"></div>
      <div class="leaflet-control-layers-overlays"><label><span><input type="checkbox" data-hist-toggle class="leaflet-control-layers-selector"${map.hasLayer(histLayer) ? " checked" : ""}><span> ${esc(HIST_LAYER_NAME)}</span></span></label></div>
    </section>`;
  const btn = div.querySelector(".leaflet-control-layers-toggle");
  const list = div.querySelector(".leaflet-control-layers-list");
  const setOpen = (open) => {
    div.classList.toggle("leaflet-control-layers-expanded", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  };
  L.DomEvent.disableClickPropagation(div);
  L.DomEvent.disableScrollPropagation(div);
  btn.addEventListener("click", () => setOpen(!div.classList.contains("leaflet-control-layers-expanded")));
  div.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { setOpen(false); btn.focus(); }
  });
  list.addEventListener("change", (e) => {
    const input = e.target;
    if (!input || !input.classList.contains("leaflet-control-layers-selector")) return;
    if (input.type === "radio") {
      const name = input.value;
      if (name === baseLayerName || !tileLayers[name]) return;
      map.removeLayer(tileLayers[baseLayerName]);
      tileLayers[name].addTo(map);
      baseLayerName = name;
      hideTileWarning();
      map.fire("baselayerchange", { layer: tileLayers[name], name });
    } else if (input.type === "checkbox") {
      setHistWanted(input.checked);
    }
  });
  map.on("click", () => setOpen(false));
  document.addEventListener("click", (e) => {
    if (!div.contains(e.target)) setOpen(false);
  });
  map.on("baselayerchange", () => {
    list.querySelectorAll('input[type="radio"]').forEach((input) => { input.checked = input.value === baseLayerName; });
  });
  return div;
};
layersControl.addTo(map);
zoomControl.addTo(map);
const personLineLayer = L.layerGroup().addTo(map);

const resetViewControl = L.control({ position: "topright" });
resetViewControl.onAdd = () => {
  const div = L.DomUtil.create("div", "leaflet-bar leaflet-control-reset-view");
  const btn = L.DomUtil.create("button", "", div);
  btn.type = "button";
  btn.title = "复位";
  btn.setAttribute("aria-label", "复位视野");
  btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  L.DomEvent.disableClickPropagation(div);
  L.DomEvent.on(btn, "click", () => resetView());
  return div;
};
resetViewControl.addTo(map);

// 动效统一入口：尊重减少动态偏好；容器尺寸为 0 时禁用 flyTo（Leaflet 会抛 Invalid LatLng）
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
function canAnimate() {
  const size = map.getSize();
  return !reducedMotion.matches && size.x > 0 && size.y > 0;
}

// ---------- 工具 ----------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function list(arr, sep = "、") {
  return Array.isArray(arr) && arr.length ? arr.map(esc).join(sep) : "";
}

function scrollIntoCenter(container, el) {
  if (!el) return;
  const top = el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
  container.scrollTop = Math.max(0, top - (container.clientHeight - el.offsetHeight) / 2);
}

function scrollMenuToActive(menu) {
  scrollIntoCenter(menu, menu.querySelector(".people-option.active"));
}

const COORD_NOTE = {
  "无法核实": "示意点（坐标无法核实，仅定位到乡镇/村/道路等，非本体点位）",
  "待复核": "示意点（坐标待复核，非本体精确点位）",
};

function isApprox(p) {
  return p.coord_status === "无法核实" || p.coord_status === "待复核";
}

function coordNote(p) {
  return COORD_NOTE[p.coord_status] || "示意点（坐标未核实）";
}

function factionOf(p) {
  const person = (p.related_people || [])[0];
  return FACTION_BY_PERSON[person] || "other";
}

function tombGlyph(p) {
  const person = (p.related_people || [])[0] || p.name || "";
  return person.charAt(0);
}

function yearValue(y) {
  const n = Number(y);
  return y !== null && y !== undefined && y !== "" && Number.isFinite(n) ? n : 9999;
}

// ---------- 弹窗 ----------
function termEventId(term) {
  return eventIdByName.get(term) || eventIdByAlias.get(term) || null;
}

function relatedEventsHtml(terms) {
  if (!Array.isArray(terms) || !terms.length) return "";
  return terms.map((term) => {
    const eid = termEventId(term);
    return eid
      ? `<button type="button" class="popup-event-link" data-event-link="${esc(eid)}">${esc(term)}</button>`
      : esc(term);
  }).join("、");
}

function sourcesListHtml(sources) {
  return (Array.isArray(sources) ? sources : [])
    .map((s) => `<li>${esc(s.text)}${s.note ? ` <span class="src-note">（${esc(s.note)}）</span>` : ""}</li>`)
    .join("");
}

function mediaHtml(f) {
  const p = f.properties;
  const items = Array.isArray(p.media) ? p.media : [];
  if (!items.length) return "";
  const figs = items.map((m) => {
    const cap = m.caption ? `<span class="popup-media-cap">${esc(m.caption)}</span>` : "";
    const lic = m.source
      ? `<a href="${esc(m.source)}" target="_blank" rel="noopener">${esc(m.license)}</a>`
      : esc(m.license);
    const alt = m.caption && m.caption !== p.name ? `${p.name} ${m.caption}` : p.name;
    const capText = [m.caption, m.credit, m.license].filter(Boolean).join(" · ");
    return `<figure class="popup-media-fig">
      <button type="button" class="popup-media-btn" data-lightbox-src="${esc(m.url)}" data-lightbox-alt="${esc(alt)}" data-lightbox-cap="${esc(capText)}" aria-label="放大查看：${esc(alt)}">
        <img class="popup-media" src="${esc(m.url)}" alt="${esc(alt)}" loading="lazy">
      </button>
      <figcaption class="popup-media-meta">${cap}${esc(m.credit)} · ${lic}</figcaption>
    </figure>`;
  }).join("");
  return `<div class="popup-media-list">${figs}</div>`;
}

function popupHtml(f) {
  const p = f.properties;
  const tier = Number(p.tier) || 2;
  const badges = [
    isApprox(p)
      ? `<span class="badge approx">示意点</span>`
      : `<span class="badge tier${tier}">${TIER_NAMES[tier] ?? esc(tier)}</span>`,
    p.category ? `<span class="badge">${esc(p.category)}</span>` : "",
    p.entity_nature ? `<span class="badge">${esc(p.entity_nature)}</span>` : "",
    p.evidence_level ? `<span class="badge">${esc(p.evidence_level)}</span>` : "",
  ].join("");

  const loc = [p.province, p.city, p.county, p.address].filter(Boolean).map(esc).join("");
  const people = list(p.related_people);
  const events = relatedEventsHtml(p.related_events);

  const facts = [
    p.year ? `<div><b>纪年</b>${esc(p.year)}</div>` : "",
    p.status ? `<div><b>现状</b>${esc(p.status)}</div>` : "",
    p.visitable != null ? `<div><b>可参观</b>${p.visitable ? "是" : "否"}</div>` : "",
    p.opening_hours ? `<div><b>开放</b>${esc(p.opening_hours)}</div>` : "",
    p.honors ? `<div><b>荣誉</b>${esc(p.honors)}</div>` : "",
    isApprox(p) ? `<div><b>坐标</b>${esc(coordNote(p))}</div>` : "",
  ].join("");

  const sources = Array.isArray(p.sources) && p.sources.length
    ? `<details class="popup-section"><summary>出处（${p.sources.length}）</summary><div class="src-block"><b>出处</b><ul>${sourcesListHtml(p.sources)}</ul></div></details>`
    : "";

  let disputes = "";
  if (Array.isArray(p.disputes) && p.disputes.length) {
    const items = p.disputes.map((d) => {
      const claims = (d.positions || []).map((pos) => `
        <div class="claim">
          <div>${esc(pos.claim)}</div>
          <div class="evidence">${esc(pos.evidence || "")}</div>
          ${Array.isArray(pos.sources) && pos.sources.length
            ? `<div class="evidence">依据：${pos.sources.map(esc).join("；")}</div>` : ""}
        </div>`).join("");
      return `<div class="dispute"><div class="topic">${esc(d.topic || "争议")}</div>${claims}</div>`;
    }).join("");
    disputes = `<details class="popup-section"><summary>争议并列（${p.disputes.length}）</summary>${items}</details>`;
  }

  const fav = tripFavorites.has(p.id);
  const visited = tripVisited.has(p.id);
  const tripRow = `<div class="popup-trip-row">
    <button type="button" class="popup-trip-btn${fav ? " active" : ""}" data-trip-toggle="favorites" data-id="${esc(p.id)}" aria-pressed="${fav}">${fav ? "★ 已收藏" : "☆ 收藏"}</button>
    <button type="button" class="popup-trip-btn${visited ? " active" : ""}" data-trip-toggle="visited" data-id="${esc(p.id)}" aria-pressed="${visited}">${visited ? "✓ 已去过" : "○ 标记去过"}</button>
  </div>`;

  return `
  <div class="popup">
    <h3>${esc(p.name)}</h3>
    ${mediaHtml(f)}
    ${p.aliases ? `<div class="aliases">又名 ${list(p.aliases)}</div>` : ""}
    ${tripRow}
    <div class="badges">${badges}</div>
    ${loc ? `<div class="loc">${loc}</div>` : ""}
    ${p.summary ? `<div class="summary">${esc(p.summary)}</div>` : ""}
    ${people || events ? `<details class="popup-section"><summary>相关人物与事件</summary><div class="people">${people ? `<b>相关人物</b>${people}<br>` : ""}${events ? `<b>相关事件</b>${events}` : ""}</div></details>` : ""}
    <div class="facts">${facts}</div>
    ${sources}
    ${disputes}
    <div class="popup-feedback"><button type="button" class="popup-copy-link" data-copy-link="${esc(p.id)}" aria-live="polite">复制链接</button><span class="popup-feedback-sep"> · </span><a href="${issueUrl(p)}" target="_blank" rel="noopener">发现错误或要补充来源？点此纠错 ↗</a></div>
    <div class="popup-scroll-hint" aria-hidden="true">向下滚动查看更多 ↓</div>
  </div>`;
}

// ---------- 弹窗滚动提示 / 图片灯箱 / 数据口径弹层 ----------
const popupScrollUpdates = new WeakMap();
function setupPopupScroll(node) {
  if (!node) return;
  const scroller = node.closest(".mobile-card-body") || node;
  const update = () => {
    const overflow = scroller.scrollHeight > scroller.clientHeight + 4;
    node.classList.toggle("scrollable", overflow);
    node.classList.toggle("at-end", scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4);
  };
  popupScrollUpdates.set(scroller, update);
  if (!scroller._popupScrollBound) {
    scroller._popupScrollBound = true;
    scroller.addEventListener("scroll", () => popupScrollUpdates.get(scroller)?.(), { passive: true });
  }
  requestAnimationFrame(update);
  setTimeout(update, 120);
}

const aboutModalEl = document.getElementById("about-modal");
const mediaLightboxEl = document.getElementById("media-lightbox");
const mediaLightboxImgEl = document.getElementById("media-lightbox-img");
const mediaLightboxCapEl = document.getElementById("media-lightbox-cap");
let aboutReturnFocus = null;
function openAboutModal() {
  if (!aboutModalEl) return;
  aboutReturnFocus = document.activeElement;
  aboutModalEl.hidden = false;
  const closeBtn = document.getElementById("about-close");
  if (closeBtn) closeBtn.focus({ preventScroll: true });
}
function closeAboutModal() {
  if (!aboutModalEl || aboutModalEl.hidden) return;
  aboutModalEl.hidden = true;
  if (aboutReturnFocus && typeof aboutReturnFocus.focus === "function") {
    aboutReturnFocus.focus({ preventScroll: true });
  }
  aboutReturnFocus = null;
}
function openLightbox(src, alt, cap) {
  if (!mediaLightboxEl || !mediaLightboxImgEl) return;
  mediaLightboxImgEl.src = src || "";
  mediaLightboxImgEl.alt = alt || "";
  if (mediaLightboxCapEl) mediaLightboxCapEl.textContent = cap || "";
  mediaLightboxEl.hidden = false;
  const closeBtn = document.getElementById("media-lightbox-close");
  if (closeBtn) closeBtn.focus({ preventScroll: true });
}
function closeLightbox() {
  if (!mediaLightboxEl || mediaLightboxEl.hidden) return;
  mediaLightboxEl.hidden = true;
  if (mediaLightboxImgEl) mediaLightboxImgEl.src = "";
}

function issueUrl(p) {
  const base = "https://github.com/LPANGFEI/sanguo-atlas/issues/new";
  const title = "【纠错】" + (p.name || "") + (p.id ? `（${p.id}）` : "");
  return `${base}?template=correction.yml&title=${encodeURIComponent(title)}`;
}

function shareUrlFor(id) {
  const url = new URL(location.href);
  url.searchParams.set("site", id);
  return url.toString();
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

async function handleCopyLink(btn) {
  const ok = await copyText(shareUrlFor(btn.dataset.copyLink));
  btn.textContent = ok ? "已复制" : "复制失败";
  btn.classList.toggle("copied", ok);
  clearTimeout(btn._copyTimer);
  btn._copyTimer = setTimeout(() => {
    btn.textContent = "复制链接";
    btn.classList.remove("copied");
  }, 1500);
}

// ---------- 数据加载与渲染 ----------
const allFeatures = [];   // { feature, layer, themeLayer }
const itemById = new Map();
const markers = L.layerGroup().addTo(map);
const siteClusters = L.layerGroup();
const themeMarkers = L.layerGroup();
let themeMode = false;
let factionFilter = "all";
let tierFilter = "all";
let popupOpen = false;
let popupSiteId = null;
let popupLatLng = null;
let pendingUnboundSiteId = null;
let popupCloseIntent = null;
let sheetBeforePopup = null;
let themeRenderPending = false;
let siteRenderPending = false;
let timelineYear = null;
let activeEventId = null;
let eventsData = [];
let peopleData = [];
const peopleByName = new Map();
const eventIdByName = new Map();
const eventIdByAlias = new Map();
let activePerson = null;
let activePersonSites = null;

function siteClusterActive() {
  return map.getZoom() <= 6;
}

function siteClusterNeedsRender() {
  return narrowLayout() || siteClusterActive() || siteClusters.getLayers().length > 0;
}

function renderMarkers() {
  markers.clearLayers();
  siteClusters.clearLayers();
  themeMarkers.clearLayers();

  if (themeMode) {
    if (map.hasLayer(markers)) map.removeLayer(markers);
    if (map.hasLayer(siteClusters)) map.removeLayer(siteClusters);
    if (!map.hasLayer(themeMarkers)) themeMarkers.addTo(map);
    renderThemeMarkers();
    return;
  }

  if (map.hasLayer(themeMarkers)) map.removeLayer(themeMarkers);
  if (!map.hasLayer(markers)) markers.addTo(map);
  if (siteClusterActive()) {
    if (!map.hasLayer(siteClusters)) siteClusters.addTo(map);
    renderSiteClusters();
  } else {
    if (map.hasLayer(siteClusters)) map.removeLayer(siteClusters);
    allFeatures.forEach(({ layer }) => {
      if (layer._visible) markers.addLayer(layer);
    });
  }
  applyActivePin();
}

function renderSiteClusters() {
  siteClusters.clearLayers();
  const visible = allFeatures.filter((item) => item.layer._visible);
  const zoom = map.getZoom();
  const threshold = zoom <= 5 ? 34 : zoom <= 6 ? 26 : 0;
  const clusters = [];

  visible.forEach((item) => {
    const p = item.feature.properties;
    const pt = map.latLngToContainerPoint([p.lat, p.lng]);
    let cluster = clusters.find((c) => c.pt.distanceTo(pt) <= threshold);
    if (!cluster) {
      cluster = { pt: pt.clone(), count: 0, items: [], latlngs: [] };
      clusters.push(cluster);
    }
    cluster.count += 1;
    cluster.items.push(item);
    cluster.latlngs.push([p.lat, p.lng]);
    cluster.pt = L.point(
      cluster.pt.x + (pt.x - cluster.pt.x) / cluster.count,
      cluster.pt.y + (pt.y - cluster.pt.y) / cluster.count
    );
  });

  clusters.forEach((c) => {
    if (c.items.length === 1) {
      markers.addLayer(c.items[0].layer);
      return;
    }
    const center = L.latLng(
      c.latlngs.reduce((sum, ll) => sum + ll[0], 0) / c.latlngs.length,
      c.latlngs.reduce((sum, ll) => sum + ll[1], 0) / c.latlngs.length
    );
    const hasCore = c.items.some((it) => Number(it.feature.properties.tier) === 1);
    const marker = L.marker(center, {
      icon: siteClusterIcon(c.items.length, hasCore),
      zIndexOffset: 800,
      title: `${c.items.length} 个点位`,
      alt: `${c.items.length} 个点位`,
      keyboard: true,
    }).bindPopup(siteClusterPopupHtml(c.items), SITE_POPUP_OPTS);
    marker._siteClusterItems = c.items;
    siteClusters.addLayer(marker);
  });
}

function siteClusterIcon(count, hasCore) {
  return L.divIcon({
    className: "site-cluster-icon",
    html: `<div class="site-cluster${hasCore ? " has-core" : ""}"><span class="cluster-count">${count}</span><span class="cluster-unit">处</span></div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
  });
}

function siteClusterPopupHtml(items) {
  const rows = [...items]
    .sort((a, b) => (Number(a.feature.properties.tier) || 2) - (Number(b.feature.properties.tier) || 2)
      || String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh"))
    .map(({ feature }) => {
      const p = feature.properties;
      const tier = Number(p.tier) || 2;
      const sub = p.category || "";
      const badge = isApprox(p)
        ? `<span class="badge approx">示意点</span>`
        : `<span class="badge tier${tier}">${TIER_NAMES[tier] ?? esc(tier)}</span>`;
      return `<li><button type="button" class="cluster-item" data-id="${esc(p.id)}">
        <span class="dot t${tier}${tier === 2 ? " bullseye" : ""}"></span>
        <span class="cluster-item-name">${esc(p.name)}</span>
        ${badge}
        ${sub ? `<span class="cluster-item-sub">${esc(sub)}</span>` : ""}
      </button></li>`;
    }).join("");
  return `<div class="popup cluster-popup">
    <h3>此处 ${items.length} 个点位</h3>
    <div class="cluster-hint">点击查看点位详情</div>
    <ul class="cluster-list">${rows}</ul>
  </div>`;
}

function scheduleSiteRender() {
  if (siteRenderPending) return;
  siteRenderPending = true;
  setTimeout(() => {
    siteRenderPending = false;
    if (!themeMode && !popupOpen) renderMarkers();
  }, 0);
}

// 重绘统一延后一拍：popupclose 回调里同步 clearLayers 会让 Leaflet 在标记半移除状态下报错
function scheduleThemeRender() {
  if (themeRenderPending) return;
  themeRenderPending = true;
  setTimeout(() => {
    themeRenderPending = false;
    if (themeMode && !popupOpen) renderThemeMarkers();
  }, 0);
}

function renderThemeMarkers() {
  if (popupOpen) map.closePopup();
  themeMarkers.clearLayers();
  if (!themeMode) return;

  const visible = allFeatures.filter((item) => item.themeLayer && item.layer._visible);
  const zoom = map.getZoom();
  const threshold = zoom <= 5 ? 44 : zoom <= 7 ? 34 : 24;
  const clusters = [];

  visible.forEach((item) => {
    const p = item.feature.properties;
    const pt = map.latLngToContainerPoint([p.lat, p.lng]);
    let cluster = clusters.find((c) => c.pt.distanceTo(pt) <= threshold);
    if (!cluster) {
      cluster = { pt: pt.clone(), count: 0, items: [], latlngs: [] };
      clusters.push(cluster);
    }
    cluster.count += 1;
    cluster.items.push(item);
    cluster.latlngs.push([p.lat, p.lng]);
    cluster.pt = L.point(
      cluster.pt.x + (pt.x - cluster.pt.x) / cluster.count,
      cluster.pt.y + (pt.y - cluster.pt.y) / cluster.count
    );
  });

  clusters.forEach((c) => {
    if (c.items.length === 1) {
      themeMarkers.addLayer(c.items[0].themeLayer);
      return;
    }
    const center = L.latLng(
      c.latlngs.reduce((sum, ll) => sum + ll[0], 0) / c.latlngs.length,
      c.latlngs.reduce((sum, ll) => sum + ll[1], 0) / c.latlngs.length
    );
    const marker = L.marker(center, {
      icon: clusterIcon(c.items),
      zIndexOffset: 1000,
      title: `${c.items.length} 座墓`,
      alt: `${c.items.length} 座墓`,
      keyboard: true,
    }).bindPopup(clusterPopupHtml(c.items), POPUP_OPTS);
    themeMarkers.addLayer(marker);
  });

  applyActivePin();
}

function clusterPopupHtml(items) {
  const rows = [...items]
    .sort((a, b) => (Number(a.feature.properties.tier) || 2) - (Number(b.feature.properties.tier) || 2)
      || yearValue(a.feature.properties.year_start) - yearValue(b.feature.properties.year_start)
      || String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh"))
    .map(({ feature }) => {
      const p = feature.properties;
      const tier = Number(p.tier) || 2;
      const sub = [p.year, (p.related_people || []).slice(0, 2).join("、")].filter(Boolean).join(" · ");
      const badge = isApprox(p)
        ? `<span class="badge approx">示意点</span>`
        : `<span class="badge tier${tier}">${TIER_NAMES[tier] ?? esc(tier)}</span>`;
      return `<li><button type="button" class="cluster-item" data-id="${esc(p.id)}">
        <span class="dot ${factionOf(p)}"></span>
        <span class="cluster-item-name">${esc(p.name)}</span>
        ${badge}
        ${sub ? `<span class="cluster-item-sub">${esc(sub)}</span>` : ""}
      </button></li>`;
    }).join("");
  return `<div class="popup cluster-popup">
    <h3>此处 ${items.length} 座墓</h3>
    <div class="cluster-hint">点击墓主查看详情卡</div>
    <ul class="cluster-list">${rows}</ul>
  </div>`;
}

function clusterIcon(items) {
  const factions = [...new Set(items.map((it) => factionOf(it.feature.properties)))];
  const ticks = factions.map((f) => `<span class="tick ${f}"></span>`).join("");
  return L.divIcon({
    className: "tomb-cluster-icon",
    html: `<div class="tomb-cluster"><span class="cluster-count">${items.length}</span><span class="cluster-unit">座</span><span class="cluster-ticks">${ticks}</span></div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function applyActivePin() {
  document.querySelectorAll(".tomb-pin.active, .site-pin.active, .site-cluster.active").forEach((el) => el.classList.remove("active"));
  if (!activeId) return;
  const item = itemById.get(activeId);
  const themeEl = item?.themeLayer?.getElement()?.querySelector(".tomb-pin");
  if (themeEl) themeEl.classList.add("active");
  const siteEl = item?.layer?.getElement()?.querySelector(".site-pin");
  if (siteEl) siteEl.classList.add("active");
  siteClusters.eachLayer((layer) => {
    if (layer._siteClusterItems?.some((it) => it.feature.properties.id === activeId)) {
      const el = layer.getElement()?.querySelector(".site-cluster");
      if (el) el.classList.add("active");
    }
  });
}

function clearMapHover() {
  map.getContainer().classList.remove("province-hovering");
  document.querySelectorAll(".leaflet-marker-icon.prov-hover, .leaflet-marker-icon.list-hover").forEach((el) => {
    el.classList.remove("prov-hover", "list-hover");
  });
}

function hoverProvinceOnMap(name) {
  clearMapHover();
  if (!name) return;
  map.getContainer().classList.add("province-hovering");
  allFeatures.forEach((item) => {
    if (!item.layer._visible) return;
    if (item.feature.properties.province !== name) return;
    const el = themeMode ? item.themeLayer?.getElement() : item.layer.getElement();
    if (el) el.classList.add("prov-hover");
  });
  if (!themeMode) {
    siteClusters.eachLayer((layer) => {
      const hit = layer._siteClusterItems?.some((it) => it.layer._visible && it.feature.properties.province === name);
      if (hit) layer.getElement()?.classList.add("prov-hover");
    });
  }
}

function hoverItemOnMap(id) {
  document.querySelectorAll(".leaflet-marker-icon.list-hover").forEach((el) => el.classList.remove("list-hover"));
  if (!id) return;
  const item = itemById.get(id);
  if (!item) return;
  const el = themeMode ? item.themeLayer?.getElement() : item.layer.getElement();
  if (el) {
    el.classList.add("list-hover");
    return;
  }
  if (!themeMode) {
    siteClusters.eachLayer((layer) => {
      if (layer._siteClusterItems?.some((it) => it.feature.properties.id === id)) {
        layer.getElement()?.classList.add("list-hover");
      }
    });
  }
}

function makeMarker(f) {
  const p = f.properties;
  const tier = Number(p.tier) || 2;
  const approx = isApprox(p);
  const size = 20;
  const icon = L.divIcon({
    className: "site-icon",
    html: `<span class="site-pin t${tier}${approx ? " approx" : ""}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
  return L.marker([p.lat, p.lng], {
    icon,
    title: p.name,
    alt: p.name,
    keyboard: true,
  }).bindPopup(popupHtml(f), SITE_POPUP_OPTS);
}

function makeThemeMarker(f) {
  const p = f.properties;
  const tier = Number(p.tier) || 2;
  const faction = factionOf(p);
  const major = tier === 1;
  const approx = isApprox(p);
  const w = major ? 32 : 28;
  const h = major ? 40 : 36;
  const icon = L.divIcon({
    className: "tomb-icon",
    html: `<div class="tomb-pin ${faction}${major ? " major" : ""}${approx ? " approx" : ""}"><span>${esc(tombGlyph(p))}</span></div>`,
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
    popupAnchor: [0, -h + 4],
  });
  return L.marker([p.lat, p.lng], {
    icon,
    title: p.name,
    alt: p.name,
    keyboard: true,
  }).bindPopup(popupHtml(f), SITE_POPUP_OPTS);
}

// ---------- 侧栏 ----------
const listEl = document.getElementById("site-list");
const metaEl = document.getElementById("list-meta");
const listResetEl = document.getElementById("list-reset");
const searchEl = document.getElementById("search");
const searchClearEl = document.getElementById("search-clear");
const categoryEl = document.getElementById("category-filter");
const provinceEl = document.getElementById("province-filter");
const statsEl = document.getElementById("stats");
const factionEl = document.getElementById("faction-filter");
const themeMetaEl = document.getElementById("theme-meta");
const filterChipsEl = document.getElementById("filter-chips");
const moreFiltersEl = document.getElementById("more-filters");
const moreFiltersToggleEl = document.getElementById("more-filters-toggle");
const moreFiltersSummaryEl = document.getElementById("more-filters-summary");
const moreFiltersCountEl = document.getElementById("more-filters-count");
const listSortEl = document.getElementById("list-sort");
const sortDisplayEl = document.getElementById("sort-display");
const tripToolsEl = document.getElementById("trip-tools");
const tripDisplayEl = document.getElementById("trip-display");
const tripStatusEl = document.getElementById("trip-status");
const tripStatusRowEl = document.getElementById("trip-status-row");
const tripCancelEl = document.getElementById("trip-cancel");
let sortPicker = null;
let tripPicker = null;
const listPreviewEl = document.getElementById("list-preview");
const searchHistoryEl = document.getElementById("search-history");
const viewLinks = [...document.querySelectorAll(".view-switch a")];
let activeId = null;
let filterCounts = { shown: 0, total: 0 };

function yearVisible(p) {
  if (timelineYear === null) return true;
  const ys = p.year_start;
  const ye = p.year_end;
  return ys != null && ye != null && ys <= timelineYear && timelineYear <= ye;
}

function currentFilters() {
  return {
    tier: tierFilter,
    category: categoryEl.value,
    province: provinceEl.value,
    q: searchEl.value.trim().toLowerCase(),
    year: timelineYear,
  };
}

function matches(item, { tier, category, province, q }) {
  const p = item.feature.properties;
  if (activePerson && !activePersonSites.has(p.id)) return false;
  if (tripFilter === "favorites" && !tripFavorites.has(p.id)) return false;
  if (tripFilter === "visited" && !tripVisited.has(p.id)) return false;
  if (!yearVisible(p)) return false;
  if (province && p.province !== province) return false;
  if (themeMode) {
    if (!item.isTomb) return false;
    if (factionFilter !== "all" && factionOf(p) !== factionFilter) return false;
  } else {
    if (tier !== "all" && String(Number(p.tier) || 2) !== tier) return false;
    if (category && p.category !== category) return false;
  }
  if (q) {
    const hay = [p.name, ...(p.aliases || []), ...(p.related_people || []),
      p.province, p.city, p.county, p.summary]
      .filter(Boolean).join(" ").toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function hasActiveFilters() {
  return !!(searchEl.value.trim() || provinceEl.value || categoryEl.value || tierFilter !== "all"
    || (themeMode && factionFilter !== "all") || activePerson || timelineYear !== null || tripFilter);
}

function tripScopeOk(p) {
  if (tripFilter === "favorites" && !tripFavorites.has(p.id)) return false;
  if (tripFilter === "visited" && !tripVisited.has(p.id)) return false;
  return true;
}

function applyFilter() {
  const filters = currentFilters();
  searchClearEl.hidden = !searchEl.value;
  listResetEl.hidden = !hasActiveFilters();
  document.body.classList.toggle("has-active-filters", hasActiveFilters());
  clearMapHover();
  let shown = 0;
  let scopeTotal = 0;
  const { province } = filters;
  allFeatures.forEach((item) => {
    const p = item.feature.properties;
    item.layer._visible = matches(item, filters);
    if (item.layer._visible) shown++;
    if ((!themeMode || item.isTomb) && (!province || p.province === province)
      && (!activePerson || activePersonSites.has(p.id)) && tripScopeOk(p)) scopeTotal++;
  });
  filterCounts = { shown, total: scopeTotal };
  renderMarkers();
  renderPersonLine();
  renderList(filters);
  const yearPrefix = timelineYear !== null ? `公元 ${timelineYear} 年 · ` : "";
  const personPrefix = activePerson ? `${activePerson} · ` : "";
  const prefix = province ? `${province} · ` : "";
  metaEl.textContent = themeMode
    ? `${yearPrefix}${personPrefix}${prefix}显示 ${shown} / ${scopeTotal} 座名人墓`
    : `${yearPrefix}${personPrefix}${prefix}显示 ${shown} / ${scopeTotal} 个点位`;
  if (themeMode) {
    const stats = tombStats();
    renderThemeMeta(stats);
    updateStats(stats);
  }
  updateFilterBadge();
  updateSheetLabel();
  syncHistForTimeline();
}

function thumbUrlFor(p) {
  const m = Array.isArray(p.media) ? p.media[0] : null;
  if (!m || !m.url) return null;
  const file = String(m.url).split("/").pop() || "";
  const base = file.replace(/\.[^.]+$/, "");
  return base ? `media/thumbs/${base}-160.webp` : null;
}

function highlightText(text, q) {
  const s = String(text ?? "");
  if (!q) return esc(s);
  const lower = s.toLowerCase();
  const needle = q.toLowerCase();
  let idx = lower.indexOf(needle);
  if (idx < 0) return esc(s);
  let out = "";
  let from = 0;
  while (idx >= 0) {
    out += `${esc(s.slice(from, idx))}<mark>${esc(s.slice(idx, idx + needle.length))}</mark>`;
    from = idx + needle.length;
    idx = lower.indexOf(needle, from);
  }
  return out + esc(s.slice(from));
}

function listItemHtml({ feature }) {
  const p = feature.properties;
  const tier = Number(p.tier) || 2;
  const faction = factionOf(p);
  const q = searchEl.value.trim();
  const dot = themeMode
    ? `<span class="dot ${faction}"></span>`
    : `<span class="dot t${tier}${tier === 2 ? " bullseye" : ""}"></span>`;
  const approx = isApprox(p);
  const tierBadge = approx
    ? `<span class="badge approx">示意点</span>`
    : `<span class="badge tier${tier}">${TIER_NAMES[tier] || ""}</span>`;
  const categoryBadge = themeMode ? "" : `<span class="badge">${esc(p.category || "")}</span>`;
  const sub = themeMode
    ? [p.year, [p.province, p.city].filter(Boolean).join(" · "), (p.related_people || []).join("、")]
        .filter(Boolean).join(" · ")
    : `${[p.province, p.city].filter(Boolean).join(" · ")}${p.related_people ? " · " + p.related_people.join("、") : ""}`;
  const subHtml = `${tierBadge}${categoryBadge}${highlightText(sub, q)}`;
  const thumb = thumbUrlFor(p);
  const tripTags = `${tripFavorites.has(p.id) ? `<span class="item-trip-tag" title="已收藏">★</span>` : ""}${tripVisited.has(p.id) ? `<span class="item-trip-tag" title="已去过">✓</span>` : ""}`;
  return `
    <li data-id="${esc(p.id)}" tabindex="-1" role="button" class="${p.id === activeId ? "active" : ""}">
      <div class="item-row">
        ${thumb ? `<span class="item-thumb-wrap"><img class="item-thumb" src="${esc(thumb)}" alt="" loading="lazy" decoding="async"></span>` : ""}
        <div class="item-main">
          <div class="item-head">
            ${dot}
            <span class="item-name">${highlightText(p.name, q)}</span>
            ${tripTags}
          </div>
          <div class="item-sub">${subHtml}</div>
        </div>
      </div>
    </li>`;
}

function emptyStateHtml(filters) {
  let text = "无匹配点位";
  if (!filters.q) {
    if (timelineYear !== null) text = "该年无点位";
    else if (activePerson) text = "该人物无点位";
    else if (tripFilter) text = "行程筛选下暂无点位";
  }
  const hint = filters.q
    ? "可尝试更短的关键词，或检查别名、人物、地点写法"
    : "可尝试放宽年份 / 省份 / 级别筛选，或清除全部条件";
  return `<li class="list-empty"><span class="list-empty-text">${text}</span><span class="list-empty-hint">${hint}</span><button type="button" class="list-empty-reset" data-reset-filters>清除筛选</button></li>`;
}

function listCompare() {
  const ref = userLocation || { lat: map.getCenter().lat, lng: map.getCenter().lng };
  const byName = (a, b) => String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh");
  if (listSort === "tier") {
    return (a, b) => (Number(a.feature.properties.tier) || 2) - (Number(b.feature.properties.tier) || 2)
      || byName(a, b);
  }
  if (listSort === "province") {
    return (a, b) => String(a.feature.properties.province || "").localeCompare(String(b.feature.properties.province || ""), "zh")
      || byName(a, b);
  }
  if (listSort === "year") {
    return (a, b) => yearValue(a.feature.properties.year_start) - yearValue(b.feature.properties.year_start)
      || byName(a, b);
  }
  if (listSort === "distance") {
    const dist = (it) => {
      const p = it.feature.properties;
      return haversineKm(ref, { lat: p.lat, lng: p.lng });
    };
    return (a, b) => dist(a) - dist(b) || byName(a, b);
  }
  return byName;
}

function syncListSortLabels() {
  if (!listSortEl) return;
  const first = listSortEl.options[0];
  if (first) first.textContent = themeMode ? "年代（默认）" : "拼音";
  const cur = listSortEl.options[listSortEl.selectedIndex];
  if (sortDisplayEl) sortDisplayEl.value = listSort === "distance" ? "距离" : (cur ? cur.textContent : "");
}

function renderList(filters) {
  syncListSortLabels();
  const items = allFeatures.filter((item) => item.layer._visible);
  if (!items.length) {
    listEl.innerHTML = emptyStateHtml(filters);
    return;
  }

  if (themeMode) {
    const compare = listCompare();
    if (listSort === "name") {
      items.sort((a, b) => {
        const pa = a.feature.properties;
        const pb = b.feature.properties;
        const ya = yearValue(pa.year_start);
        const yb = yearValue(pb.year_start);
        if (ya !== yb) return ya - yb;
        const ta = Number(pa.tier) || 2;
        const tb = Number(pb.tier) || 2;
        if (ta !== tb) return ta - tb;
        return String(pa.name).localeCompare(String(pb.name), "zh");
      });
    } else {
      items.sort(compare);
    }
    const order = ["wei", "shu", "wu", "other"];
    const groups = new Map(order.map((f) => [f, []]));
    items.forEach((it) => groups.get(factionOf(it.feature.properties)).push(it));
    listEl.innerHTML = order.filter((f) => groups.get(f).length).map((f) => `
      <li class="list-group-head ${f}" role="presentation">
        <span class="group-bar"></span>${FACTION_NAMES[f]}
        <span class="group-count">${groups.get(f).length} 座</span>
      </li>
      ${groups.get(f).map((it) => listItemHtml(it)).join("")}
    `).join("");
    syncListTabStop();
    return;
  }

  if (listSort === "province") {
    const groups = new Map();
    items.forEach((it) => {
      const prov = it.feature.properties.province || "未标省份";
      if (!groups.has(prov)) groups.set(prov, []);
      groups.get(prov).push(it);
    });
    const provs = [...groups.keys()].sort((a, b) => String(a).localeCompare(String(b), "zh"));
    const byName = (a, b) => String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh");
    listEl.innerHTML = provs.map((prov) => {
      const rows = groups.get(prov).sort(byName);
      return `<li class="list-group-head province" role="presentation"><span class="group-bar"></span>${esc(prov)}<span class="group-count">${rows.length} 个</span></li>`
        + rows.map((it) => listItemHtml(it)).join("");
    }).join("");
    syncListTabStop();
    return;
  }

  // 全域舆图默认按名称拼音排序；其余排序由列表工具条选择
  items.sort(listCompare());
  listEl.innerHTML = items.map((it) => listItemHtml(it)).join("");
  syncListTabStop();
}

// 漫游式 tab 停靠：整个列表只留一个可 Tab 进入的条目（选中项优先，否则第一行），其余靠 ↑↓/Home/End 移动
function syncListTabStop() {
  const rows = [...listEl.querySelectorAll("li[data-id]")];
  const chosen = rows.find((li) => li.classList.contains("active")) || rows[0] || null;
  rows.forEach((li) => { li.tabIndex = li === chosen ? 0 : -1; });
}

function setActiveList(id) {
  activeId = id;
  syncSiteUrl();
  let target = null;
  listEl.querySelectorAll("li[data-id]").forEach((li) => {
    const on = li.dataset.id === id;
    li.classList.toggle("active", on);
    if (on) target = li;
  });
  syncListTabStop();
  updateSheetLabel();
  if (target) target.scrollIntoView({ block: "nearest" });
  if (narrowLayout()) sidebarEl.scrollTop = 0;
}

// 弹窗打开后把「弹窗 + 点位」整体居中：按弹窗实际外框与视口中心的偏移平移地图
function centerMapForPopup({ animate = false, duration = 0.25 } = {}) {
  const mr = map.getContainer().getBoundingClientRect();
  if (narrowLayout()) {
    let ll = popupLatLng;
    if (!ll && popupSiteId) {
      const item = itemById.get(popupSiteId);
      if (item) ll = L.latLng(item.feature.properties.lat, item.feature.properties.lng);
    }
    if (!ll) return;
    const cardEl = document.getElementById("mobile-card");
    const cardH = cardEl && !cardEl.hidden ? cardEl.getBoundingClientRect().height : 0;
    const sheetH = sidebarEl ? sidebarEl.getBoundingClientRect().height : 0;
    const topInset = Math.max(0, Math.min(mr.height, topbarEl.getBoundingClientRect().bottom - mr.top));
    const bottomLimit = mr.height - sheetH - cardH;
    const pt = map.latLngToContainerPoint(ll);
    const desiredX = mr.width / 2;
    const desiredY = topInset + Math.max(30, bottomLimit - topInset) / 2;
    const dx = pt.x - desiredX;
    const dy = pt.y - desiredY;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    const zoom = map.getZoom();
    const cw = map.project(map.getCenter(), zoom);
    const next = map.unproject(L.point(cw.x + dx, cw.y + dy), zoom);
    map.panTo(next, { animate, duration });
    return;
  }
  const popupEl = map.getContainer().querySelector(".leaflet-popup");
  if (!popupEl) return;
  const pr = popupEl.getBoundingClientRect();
  // 用逻辑宽度而非 getBoundingClientRect：侧栏展开过渡期间 transform 仍在滑入，矩形宽度会偏小
  const sidebarInset = document.body.classList.contains("sidebar-collapsed")
    ? 0
    : Math.max(0, Math.min(mr.width, sidebarEl.offsetWidth));
  const topInset = Math.max(0, Math.min(mr.height, topbarEl.getBoundingClientRect().bottom - mr.top));
  const visibleLeft = mr.left + sidebarInset;
  const visibleTop = mr.top + topInset;
  const dx = (visibleLeft + mr.right) / 2 - (pr.left + pr.right) / 2;
  const dy = (visibleTop + mr.bottom) / 2 - (pr.top + pr.bottom) / 2;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  const zoom = map.getZoom();
  const cw = map.project(map.getCenter(), zoom);
  const target = map.unproject(L.point(cw.x - dx, cw.y - dy), zoom);
  map.panTo(target, { animate, duration });
}

// 地图定位统一入口：可动效时 flyTo 到位（moveend）后再回调，否则瞬移后立即回调
function flyOrJump(latlng, zoom, done, { skipIfThere = false } = {}) {
  map.closePopup();
  const already = skipIfThere && map.getZoom() === zoom && map.getCenter().distanceTo(latlng) < 1;
  if (!already && canAnimate()) {
    map.once("moveend", done);
    map.flyTo(latlng, zoom, { duration: 0.6 });
  } else {
    map.setView(latlng, zoom, { animate: false });
    done();
  }
}

function focusOn(item) {
  const p = item.feature.properties;
  const targetZoom = themeMode ? Math.max(map.getZoom(), 12) : Math.max(map.getZoom(), 8);
  flyOrJump([p.lat, p.lng], targetZoom, () => {
    if (themeMode) renderThemeMarkers();
    else renderMarkers();
    const layer = themeMode ? item.themeLayer : item.layer;
    if (layer) layer.openPopup();
    applyActivePin();
  }, { skipIfThere: true });
}

listEl.addEventListener("click", (e) => {
  if (e.target.closest("button[data-reset-filters]")) {
    resetAllFilters();
    return;
  }
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  const item = itemById.get(li.dataset.id);
  if (!item) return;
  setActiveList(li.dataset.id);
  applyActivePin();
  if (narrowLayout() && sheetState !== "peek") {
    if (!sheetBeforePopup) sheetBeforePopup = sheetState;
    setSheetState("peek", { after: () => focusOn(item) });
  } else {
    focusOn(item);
  }
});

listEl.addEventListener("keydown", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    li.click();
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const rows = [...listEl.querySelectorAll("li[data-id]")];
  const i = rows.indexOf(li);
  if (i < 0) return;
  let next = i;
  if (e.key === "ArrowDown") next = Math.min(rows.length - 1, i + 1);
  else if (e.key === "ArrowUp") next = Math.max(0, i - 1);
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = rows.length - 1;
  const target = rows[next];
  if (!target) return;
  rows.forEach((row) => { row.tabIndex = row === target ? 0 : -1; });
  target.focus();
});
function showListPreview(li) {
  if (!listPreviewEl || narrowLayout()) return;
  const item = itemById.get(li.dataset.id);
  if (!item) return;
  const p = item.feature.properties;
  const m = Array.isArray(p.media) ? p.media[0] : null;
  if (!m || !m.url) {
    hideListPreview();
    return;
  }
  const file = String(m.url).split("/").pop() || "";
  const base = file.replace(/\.[^.]+$/, "");
  const src = base ? `media/thumbs/${base}-480.webp` : m.url;
  listPreviewEl.innerHTML = `<span class="list-preview-cap">${esc(p.name)}</span><img src="${esc(src)}" alt="" loading="lazy" decoding="async">`;
  listPreviewEl.hidden = false;
  const r = li.getBoundingClientRect();
  const sr = document.getElementById("sidebar")?.getBoundingClientRect();
  const pw = 340;
  const ph = listPreviewEl.offsetHeight || 260;
  let left = Math.max(r.right, sr ? sr.right : r.right) + 12;
  if (left + pw > window.innerWidth - 8) left = Math.max(8, r.left - pw - 10);
  const anchor = r.height > 0 ? r : (sr && sr.height > 0 ? sr : { top: 0, height: window.innerHeight });
  let top = anchor.top + (anchor.height - ph) / 2;
  top = Math.max(8, Math.min(top, window.innerHeight - ph - 12));
  listPreviewEl.style.left = `${Math.round(left)}px`;
  listPreviewEl.style.top = `${Math.round(top)}px`;
}

function hideListPreview() {
  if (!listPreviewEl) return;
  listPreviewEl.hidden = true;
  listPreviewEl.innerHTML = "";
}

listEl.addEventListener("mouseover", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li || li.contains(e.relatedTarget)) return;
  hoverItemOnMap(li.dataset.id);
  showListPreview(li);
});
listEl.addEventListener("mouseout", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li || li.contains(e.relatedTarget)) return;
  hoverItemOnMap(null);
  hideListPreview();
});
listEl.addEventListener("scroll", hideListPreview, { passive: true });
listResetEl.addEventListener("click", () => resetAllFilters());

map.on("popupopen", (e) => {
  popupOpen = true;
  if (timelineOpen) setTimelineOpen(false);
  const popupNode = e.popup.getElement()?.querySelector(".popup");
  const isCluster = !!popupNode?.classList.contains("cluster-popup");
  if (narrowLayout() && popupNode) showMobileCard(popupNode);
  else setupPopupScroll(popupNode);
  const forcedId = pendingUnboundSiteId;
  pendingUnboundSiteId = null;
  const item = allFeatures.find((it) => it.layer.getPopup() === e.popup || it.themeLayer?.getPopup() === e.popup)
    || (forcedId ? itemById.get(forcedId) : null);
  popupSiteId = item ? item.feature.properties.id : (isCluster ? null : (activeId || null));
  const ll = typeof e.popup.getLatLng === "function" ? e.popup.getLatLng() : null;
  popupLatLng = ll && typeof ll.lat === "number" && typeof ll.lng === "number" ? ll : null;
  if (item) {
    setActiveList(item.feature.properties.id);
    applyActivePin();
    if (narrowLayout() && sheetState !== "peek") {
      if (!sheetBeforePopup) sheetBeforePopup = sheetState;
      setSheetState("peek");
    } else {
      centerMapForPopup({ animate: canAnimate() });
    }
  } else if (narrowLayout()) {
    if (sheetState !== "peek") {
      if (!sheetBeforePopup) sheetBeforePopup = sheetState;
      setSheetState("peek");
    } else {
      syncMobileCardHeight();
      centerMapForPopup({ animate: canAnimate() });
    }
  } else if (isCluster) {
    centerMapForPopup({ animate: canAnimate() });
  }
});

map.on("popupclose", () => {
  popupOpen = false;
  popupSiteId = null;
  popupLatLng = null;
  hideMobileCard();
  const intent = popupCloseIntent;
  popupCloseIntent = null;
  const restoreTo = intent === "restore" && narrowLayout() && !filtersOpen ? sheetBeforePopup : null;
  sheetBeforePopup = null;
  if (activeId) {
    setActiveList(null);
    applyActivePin();
  }
  if (themeMode) scheduleThemeRender();
  else if (siteClusterNeedsRender()) scheduleSiteRender();
  if (restoreTo && restoreTo !== "peek" && restoreTo !== sheetState) {
    setTimeout(() => {
      if (!popupOpen) setSheetState(restoreTo);
    }, 0);
  }
});

map.on("dragstart zoomstart", () => {
  if (narrowLayout() && popupOpen) map.closePopup();
});

// 写地址栏参数（null / "" 删除）：保留 history.state（?site= 手动选中标记靠它跨刷新区分，见启动段）
function syncUrlParams(params, extraState = null) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") url.searchParams.delete(key);
    else url.searchParams.set(key, String(value));
  }
  const prev = history.state && typeof history.state === "object" ? history.state : {};
  history.replaceState(extraState ? { ...prev, ...extraState } : prev, "", url);
}

function syncProvinceUrl() {
  syncUrlParams({ province: provinceEl.value || null });
}

function syncSiteUrl() {
  syncUrlParams({ site: activeId || null }, activeId ? { sitePicked: true } : null);
}

function readViewParams(params) {
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const z = Number(params.get("z"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(z)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180 || z < 4 || z > 19) return null;
  return { lat, lng, z };
}

// 首屏 fitBounds / 深链定位也会触发 moveend：只在真实用户交互之后才把视野写进地址栏
let viewUrlArmed = false;
const viewUrlArmEvents = ["pointerdown", "mousedown", "touchstart", "wheel", "keydown"];
function armViewUrl(e) {
  if (!e || !e.isTrusted) return;
  viewUrlArmed = true;
  for (const type of viewUrlArmEvents) document.removeEventListener(type, armViewUrl, true);
}
for (const type of viewUrlArmEvents) document.addEventListener(type, armViewUrl, { capture: true, passive: true });

// 复位视野清掉 lat/lng/z 后，跳过复位 fitBounds 收尾的 moveend / zoomend 回写（Leaflet 同任务连发，事件链结束后即解除）
let resetViewUrlPending = false;
let resetViewUrlTimer = 0;

function syncViewUrl() {
  if (!viewUrlArmed) return;
  if (resetViewUrlPending) {
    syncUrlParams({ lat: null, lng: null, z: null });
    return;
  }
  const c = map.getCenter();
  syncUrlParams({
    lat: c.lat.toFixed(4),
    lng: c.lng.toFixed(4),
    z: map.getZoom(),
  });
}
map.on("moveend zoomend", syncViewUrl);

searchEl.addEventListener("input", () => {
  applyFilter();
  renderSearchHistory();
});
searchEl.addEventListener("focus", renderSearchHistory);
searchEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    pushSearchHistory(searchEl.value);
    hideSearchHistory();
    return;
  }
  if (e.key !== "Escape" || !searchEl.value) {
    if (e.key === "Escape") hideSearchHistory();
    return;
  }
  e.preventDefault();
  searchEl.value = "";
  applyFilter();
  renderSearchHistory();
  searchEl.focus();
});
searchEl.addEventListener("change", () => {
  pushSearchHistory(searchEl.value);
  hideSearchHistory();
});
searchClearEl.addEventListener("click", () => {
  searchEl.value = "";
  applyFilter();
  hideSearchHistory();
  searchEl.focus();
});
function hideSearchHistory() {
  if (!searchHistoryEl) return;
  searchHistoryEl.hidden = true;
  searchHistoryEl.innerHTML = "";
}
function renderSearchHistory() {
  if (!searchHistoryEl) return;
  if (searchEl.value.trim() || !searchHistory.length) {
    hideSearchHistory();
    return;
  }
  searchHistoryEl.hidden = false;
  searchHistoryEl.innerHTML = `<div class="search-history-head"><span>最近搜索</span><button type="button" class="search-history-clear">清除记录</button></div>`
    + searchHistory.map((term) => `<button type="button" class="search-history-item" role="option" data-search-history="${esc(term)}">${esc(term)}</button>`).join("");
}
if (searchHistoryEl) {
  searchHistoryEl.addEventListener("mousedown", (e) => e.preventDefault());
  searchHistoryEl.addEventListener("click", (e) => {
    const clear = e.target.closest(".search-history-clear");
    if (clear) {
      searchHistory = [];
      saveSearchHistory();
      hideSearchHistory();
      return;
    }
    const item = e.target.closest("[data-search-history]");
    if (!item) return;
    searchEl.value = item.dataset.searchHistory;
    hideSearchHistory();
    applyFilter();
    searchEl.focus();
  });
}
document.addEventListener("click", (e) => {
  if (!e.target.closest("#search-picker")) hideSearchHistory();
});
categoryEl.addEventListener("change", applyFilter);
provinceEl.addEventListener("change", () => {
  syncProvinceUrl();
  map.closePopup();
  applyFilter();
  fitToVisible();
});
const tierFilterEl = document.getElementById("tier-filter");
function setPressed(container, dataKey, activeValue) {
  container.querySelectorAll(`button[data-${dataKey}]`).forEach((btn) => {
    const on = btn.dataset[dataKey] === activeValue;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}
function updateTierButtons() {
  setPressed(tierFilterEl, "tier", tierFilter);
}
tierFilterEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-tier]");
  if (!btn) return;
  tierFilter = btn.dataset.tier;
  updateTierButtons();
  applyFilter();
});

factionEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-faction]");
  if (!btn) return;
  factionFilter = btn.dataset.faction;
  updateFactionChips();
  applyFilter();
  fitToVisible();
});

map.on("zoomend moveend", scheduleThemeRender);
map.on("zoomend", () => {
  if (!themeMode && siteClusterNeedsRender()) scheduleSiteRender();
  histSyncZoom();
});
map.on("resize", () => {
  scheduleThemeRender();
  if (!themeMode && siteClusterNeedsRender()) scheduleSiteRender();
});

function tombStats() {
  const province = provinceEl.value;
  const tombs = allFeatures.filter((it) =>
    it.isTomb && (!province || it.feature.properties.province === province)
      && (!activePerson || activePersonSites.has(it.feature.properties.id))
      && yearVisible(it.feature.properties)
  );
  const counts = { all: tombs.length, wei: 0, shu: 0, wu: 0, other: 0 };
  const tiers = { 1: 0, 2: 0 };
  tombs.forEach((it) => {
    const p = it.feature.properties;
    counts[factionOf(p)] += 1;
    const t = Number(p.tier) || 2;
    tiers[t] = (tiers[t] || 0) + 1;
  });
  return { tombs, counts, tiers };
}

function renderThemeMeta(stats = tombStats()) {
  const { tombs, counts, tiers } = stats;
  const prefix = provinceEl.value ? `${provinceEl.value} · ` : "";
  themeMetaEl.textContent = `${prefix}${tombs.length} 座 · 核心 ${tiers[1] || 0} · 区域核心 ${tiers[2] || 0}`;
  factionEl.querySelectorAll("button[data-faction]").forEach((btn) => {
    const f = btn.dataset.faction;
    const b = btn.querySelector("b");
    if (b) b.textContent = f === "all" ? counts.all : (counts[f] ?? 0);
  });
}

function updateFactionChips() {
  setPressed(factionEl, "faction", factionFilter);
}

function updateStats(stats = null) {
  if (!themeMode) {
    statsEl.textContent = `v0.3 · ${allFeatures.length} 个点位 · 数据持续核实中`;
    return;
  }
  const { tombs, counts } = stats || tombStats();
  const prefix = provinceEl.value ? `${provinceEl.value} · ` : "";
  statsEl.textContent = `${prefix}名人墓 ${tombs.length} 座 · 魏 ${counts.wei} / 蜀 ${counts.shu} / 吴 ${counts.wu}`;
}

function updateProvinceOptions() {
  const counts = new Map();
  allFeatures.forEach((it) => {
    const name = it.feature.properties.province;
    if (!name) return;
    let n = 1;
    if (themeMode && !it.isTomb) n = 0;
    if (activePerson && !activePersonSites.has(it.feature.properties.id)) n = 0;
    counts.set(name, (counts.get(name) || 0) + n);
  });
  const current = provinceEl.value;
  const options = [...counts.entries()]
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), "zh"));
  provinceEl.innerHTML = `<option value="">全部省份</option>` + options
    .map(([name, count]) => `<option value="${esc(name)}">${esc(name)} (${count})</option>`)
    .join("");
  provinceEl.value = current;
  provincePicker.refresh();
}

// 视野复位到可见点位：省份 / 人物 / 年份等筛选后最多到省级视野（maxZoom 7），不放大到单个市街
function fitToVisible({ maxZoom = 7, animate = canAnimate() } = {}) {
  const visible = allFeatures.filter((it) => it.layer._visible);
  if (!visible.length) return false;
  const bounds = L.latLngBounds(visible.map((it) => [it.feature.properties.lat, it.feature.properties.lng]));
  if (!bounds.isValid()) return false;
  map.invalidateSize();
  const narrow = narrowLayout();
  const topH = narrow ? Math.round(topbarEl.getBoundingClientRect().height) : 0;
  const sheetH = narrow ? Math.round(sidebarEl.getBoundingClientRect().height) : 0;
  if (narrow && map.getContainer().clientHeight - topH - sheetH < 240) {
    pendingMobileFit = true;
    pendingFitZoom = maxZoom;
    pendingFitAnimate = animate;
    return false;
  }
  const pad = themeMode ? 36 : 24;
  const opts = narrow
    ? {
        paddingTopLeft: [16, 16 + topH],
        paddingBottomRight: [16, 56 + sheetH],
        maxZoom,
        animate,
        duration: 0.5,
      }
    : { padding: [pad, pad], maxZoom, animate, duration: 0.5 };
  map.fitBounds(bounds, opts);
  return true;
}

// 复位视野：收起点位弹窗 / 移动端卡片（恢复打开前抽屉态），清掉 ?site= 与视野参数；筛选参数保留
function resetView() {
  if (popupOpen) popupCloseIntent = "restore";
  map.closePopup();
  if (activeId) {
    setActiveList(null);
    applyActivePin();
  }
  syncUrlParams({ site: null, lat: null, lng: null, z: null });
  resetViewUrlPending = true;
  clearTimeout(resetViewUrlTimer);
  let fitStarted = false;
  const cleanupViewUrlReset = () => {
    resetViewUrlPending = false;
    clearTimeout(resetViewUrlTimer);
    map.off("movestart", onFitStart);
    map.off("moveend", onFitEnd);
  };
  const onFitStart = () => { fitStarted = true; };
  const onFitEnd = () => {
    if (!fitStarted) return;
    syncUrlParams({ lat: null, lng: null, z: null });
    cleanupViewUrlReset();
  };
  map.on("movestart", onFitStart);
  map.on("moveend", onFitEnd);
  resetViewUrlTimer = setTimeout(cleanupViewUrlReset, 900);
  if (!fitToVisible()) cleanupViewUrlReset();
}

function setThemeMode(on, { fit = true, fitAnimate = canAnimate() } = {}) {
  themeMode = on;
  activeId = null;
  syncSiteUrl();
  map.closePopup();
  document.body.classList.toggle("theme-tombs", on);
  updateProvinceOptions();
  viewLinks.forEach((a) => {
    const active = (a.dataset.view === "tombs") === on;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (on) {
    searchEl.value = "";
    categoryEl.value = "";
    categoryPicker.refresh();
    tierFilter = "all";
    updateTierButtons();
    factionFilter = "all";
  }
  searchEl.placeholder = on
    ? "搜索墓主 / 名称 / 地点"
    : "搜索名称 / 别名 / 人物 / 地点";
  updateFactionChips();
  applyFilter();
  syncSheetLegend();
  if (fit) fitToVisible({ animate: fitAnimate });
  if (!on) updateStats();
  document.title = on ? "三国名人墓 · 三国遗迹舆图" : "三国遗迹舆图 · sanguo-atlas";
}

window.addEventListener("hashchange", () => {
  const on = location.hash === "#tombs";
  if (on !== themeMode) setThemeMode(on);
});

// 顶栏浮层：高度写入 CSS 变量，侧栏与地图控件据此让位（地图本体延伸至顶栏下方）
const topbarEl = document.getElementById("topbar");
function syncTopbarHeight() {
  const h = Math.round(topbarEl.getBoundingClientRect().height);
  document.documentElement.style.setProperty("--topbar-h", `${h}px`);
}
syncTopbarHeight();
window.addEventListener("resize", syncTopbarHeight);
if (window.ResizeObserver) new ResizeObserver(syncTopbarHeight).observe(topbarEl);

// ---------- 侧栏收起 ----------
const sidebarEl = document.getElementById("sidebar");
const sidebarToggleEl = document.getElementById("sidebar-toggle");
const SIDEBAR_COLLAPSED_KEY = "sanguo-atlas:sidebar-collapsed";
const narrowLayout = () => window.matchMedia("(max-width: 760px)").matches;

function storeLocal(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

// 收起 / 展开按钮统一维护 aria-expanded 与 label（title + aria-label）
function setToggleButton(btn, collapsed, labels) {
  btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
  const label = collapsed ? labels.expand : labels.collapse;
  btn.title = label;
  btn.setAttribute("aria-label", label);
}

function setSidebarCollapsed(collapsed, { persist = true } = {}) {
  document.body.classList.toggle("sidebar-collapsed", collapsed);
  setToggleButton(sidebarToggleEl, collapsed, { expand: "展开", collapse: "收起" });
  if (persist) {
    try { sessionStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0"); } catch {}
  }
}

let sidebarAutoCollapsed = false;

function setSidebarForTimeline(open) {
  if (open) {
    if (narrowLayout() || sidebarAutoCollapsed || document.body.classList.contains("sidebar-collapsed")) return;
    sidebarAutoCollapsed = true;
    setSidebarCollapsed(true, { persist: false });
  } else if (sidebarAutoCollapsed) {
    sidebarAutoCollapsed = false;
    if (document.body.classList.contains("sidebar-collapsed")) setSidebarCollapsed(false, { persist: false });
  }
}

sidebarToggleEl.addEventListener("click", () => {
  sidebarAutoCollapsed = false;
  setSidebarCollapsed(!document.body.classList.contains("sidebar-collapsed"));
});

try {
  if (!narrowLayout() && sessionStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1") setSidebarCollapsed(true, { persist: false });
} catch {}

// ---------- 移动端底部抽屉（bottom sheet）与筛选抽屉 ----------
const sheetHandleEl = document.getElementById("sheet-handle");
const sheetLabelEl = document.getElementById("sheet-label");
const filterToggleEl = document.getElementById("filter-toggle");
const filterCountEl = document.getElementById("filter-count");
const sheetLegendBodyEl = document.getElementById("sheet-legend-body");
let sheetState = "peek";
let filtersOpen = false;
let pendingMobileFit = false;
let pendingFitZoom = 7;
let pendingFitAnimate = false;
let sheetQueue = [];
let sheetTimer = 0;
let sheetDrag = null;
let sheetSuppressClick = false;
const mobileCardEl = document.getElementById("mobile-card");
const mobileCardBodyEl = document.getElementById("mobile-card-body");
const mobileCardCloseEl = document.getElementById("mobile-card-close");
let markerNarrow = narrowLayout();

function syncMobileCardHeight() {
  if (!mobileCardEl || mobileCardEl.hidden) return;
  const h = Math.round(mobileCardEl.getBoundingClientRect().height);
  if (h > 0) document.documentElement.style.setProperty("--card-h", `${h}px`);
}

function showMobileCard(node) {
  if (!mobileCardEl || !mobileCardBodyEl) return;
  mobileCardBodyEl.innerHTML = node.outerHTML;
  mobileCardEl.hidden = false;
  document.body.classList.add("mobile-card-open");
  mobileCardBodyEl.scrollTop = 0;
  syncMobileCardHeight();
  setupPopupScroll(mobileCardBodyEl.querySelector(".popup"));
  mobileCardBodyEl.querySelectorAll("img").forEach((img) => {
    if (img.complete) return;
    img.addEventListener("load", () => {
      syncMobileCardHeight();
      centerMapForPopup({ animate: canAnimate() });
    }, { once: true });
  });
  if (!mobileCardEl.contains(document.activeElement)) mobileCardCloseEl.focus({ preventScroll: true });
}

function hideMobileCard() {
  if (!mobileCardEl || mobileCardEl.hidden) return;
  const hadFocus = mobileCardEl.contains(document.activeElement);
  mobileCardEl.hidden = true;
  mobileCardBodyEl.innerHTML = "";
  document.body.classList.remove("mobile-card-open");
  document.documentElement.style.removeProperty("--card-h");
  if (hadFocus && narrowLayout()) sheetHandleEl.focus({ preventScroll: true });
}

mobileCardCloseEl.addEventListener("click", () => {
  if (popupOpen) {
    popupCloseIntent = "restore";
    map.closePopup();
  } else hideMobileCard();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !popupOpen) return;
  if (e.target.closest && e.target.closest("input, textarea, select")) return;
  popupCloseIntent = "restore";
  map.closePopup();
});
if (window.ResizeObserver) new ResizeObserver(() => syncMobileCardHeight()).observe(mobileCardEl);

function safeBottomInset() {
  let probe = document.getElementById("safe-probe");
  if (!probe) {
    probe = document.createElement("div");
    probe.id = "safe-probe";
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;left:0;bottom:0;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
  }
  return parseFloat(getComputedStyle(probe).paddingBottom) || 0;
}

function sheetDetents() {
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const topH = topbarEl.getBoundingClientRect().height || 52;
  const peekBase = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sheet-peek")) || 46;
  const peek = Math.round(peekBase + safeBottomInset());
  const half = Math.max(peek + 120, Math.round(vh * 0.45));
  const full = Math.max(half + 80, Math.round(vh - topH));
  return { peek: Math.min(peek, full), half: Math.min(half, full), full };
}

function syncKeyboardInset() {
  const vv = window.visualViewport;
  const active = document.activeElement;
  const editing = !!(active && active.matches && active.matches("input, textarea, select"));
  if (!narrowLayout() || !vv || (vv.scale && vv.scale > 1.05) || !editing) {
    document.documentElement.style.removeProperty("--kb-h");
    return;
  }
  const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
  if (kb > 24) document.documentElement.style.setProperty("--kb-h", `${kb}px`);
  else document.documentElement.style.removeProperty("--kb-h");
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncKeyboardInset);
  window.visualViewport.addEventListener("scroll", syncKeyboardInset);
}
document.addEventListener("focusin", syncKeyboardInset);
document.addEventListener("focusout", () => setTimeout(syncKeyboardInset, 60));

function applySheetHeight(h) {
  document.documentElement.style.setProperty("--sheet-h", `${Math.round(h)}px`);
}

function syncFiltersUi() {
  document.body.classList.toggle("filters-open", filtersOpen);
  filterToggleEl.setAttribute("aria-expanded", filtersOpen ? "true" : "false");
  filterToggleEl.setAttribute("aria-label", filtersOpen ? "收起高级筛选" : "展开高级筛选");
}

function setFiltersOpen(open) {
  if (filtersOpen === open) return;
  filtersOpen = open;
  syncFiltersUi();
  if (!narrowLayout()) return;
  if (open) {
    setSheetState("full");
  } else if (sheetState === "full") {
    setSheetState("half");
  }
}

function updateTripUi() {
  if (tripDisplayEl) tripDisplayEl.placeholder = `收藏 ${tripFavorites.size} · 去过 ${tripVisited.size}`;
  document.querySelectorAll("[data-trip-filter]").forEach((btn) => {
    const on = btn.dataset.tripFilter === tripFilter;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  tripPicker?.refresh();
}

function syncTripStatusUi() {
  if (tripCancelEl) tripCancelEl.hidden = !userLocation;
  if (tripStatusRowEl) tripStatusRowEl.hidden = !(tripStatusEl && tripStatusEl.textContent) && (!tripCancelEl || tripCancelEl.hidden);
}

function setTripStatus(text) {
  if (tripStatusEl) tripStatusEl.textContent = text || "";
  syncTripStatusUi();
}

function updateTripButtons(id) {
  document.querySelectorAll("[data-trip-toggle]").forEach((btn) => {
    if (btn.dataset.id !== id) return;
    const kind = btn.dataset.tripToggle;
    const on = (kind === "favorites" ? tripFavorites : tripVisited).has(id);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = kind === "favorites" ? (on ? "★ 已收藏" : "☆ 收藏") : (on ? "✓ 已去过" : "○ 标记去过");
  });
}

function toggleTrip(kind, id) {
  const set = kind === "favorites" ? tripFavorites : tripVisited;
  const key = kind === "favorites" ? TRIP_FAVORITES_KEY : TRIP_VISITED_KEY;
  if (set.has(id)) set.delete(id);
  else set.add(id);
  saveIdSet(key, set);
  updateTripUi();
  updateTripButtons(id);
  if (tripFilter) applyFilter();
  else {
    renderList(currentFilters());
    updateFilterBadge();
  }
}

function exportTrip() {
  const items = allFeatures.filter((it) => it.layer._visible);
  if (!items.length) {
    setTripStatus("当前列表没有可导出的点位");
    return;
  }
  const quote = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["名称", "省份", "城市", "经度", "纬度", "纪年", "收藏", "去过"]];
  items.forEach(({ feature }) => {
    const p = feature.properties;
    rows.push([p.name, p.province, p.city, p.lng, p.lat, p.year,
      tripFavorites.has(p.id) ? "是" : "否", tripVisited.has(p.id) ? "是" : "否"].map(quote).join(","));
  });
  const blob = new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sanguo-atlas-trip.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setTripStatus(`已导出 ${items.length} 个点位（CSV）`);
}

if (listSortEl) {
  listSortEl.addEventListener("change", () => {
    if (listSort === "distance" && listSortEl.value !== "distance") {
      userLocation = null;
      setTripStatus("");
    }
    listSort = listSortEl.value;
    applyFilter();
  });
}

function locateNearby() {
  if (!navigator.geolocation) {
    setTripStatus("当前浏览器不支持定位");
    return;
  }
  setTripStatus("正在定位…");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (listSort !== "distance") listSortBeforeNearby = listSort;
      listSort = "distance";
      syncListSortLabels();
      sortPicker?.refresh();
      setTripStatus("已定位，列表按距离由近到远排序");
      applyFilter();
    },
    () => {
      setTripStatus("无法获取当前位置，请检查浏览器定位权限");
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
  );
}

function cancelNearby() {
  userLocation = null;
  if (listSort === "distance") {
    const restore = listSortBeforeNearby && listSortBeforeNearby !== "distance" ? listSortBeforeNearby : "name";
    listSort = restore;
    if (listSortEl) listSortEl.value = restore;
  }
  syncListSortLabels();
  sortPicker?.refresh();
  setTripStatus("");
  applyFilter();
}

function handleTripChoice(v) {
  if (v !== TRIP_FILTER_NAMES.favorites && v !== TRIP_FILTER_NAMES.visited) return;
  const next = v === TRIP_FILTER_NAMES.favorites ? "favorites" : "visited";
  tripFilter = tripFilter === next ? null : next;
  updateTripUi();
  applyFilter();
}
document.getElementById("trip-nearby")?.addEventListener("click", locateNearby);
document.getElementById("trip-export")?.addEventListener("click", exportTrip);
tripCancelEl?.addEventListener("click", cancelNearby);

function filterChipItems() {
  const chips = [];
  const q = searchEl.value.trim();
  if (q) chips.push({ key: "search", label: `搜索：${q}` });
  if (provinceEl.value) chips.push({ key: "province", label: `省份：${provinceEl.value}` });
  if (!themeMode && categoryEl.value) chips.push({ key: "category", label: `类别：${categoryEl.value}` });
  if (!themeMode && tierFilter !== "all") chips.push({ key: "tier", label: `分级：${TIER_NAMES[tierFilter] || tierFilter}` });
  if (themeMode && factionFilter !== "all") chips.push({ key: "faction", label: `阵营：${FACTION_NAMES[factionFilter] || factionFilter}` });
  if (activePerson) chips.push({ key: "person", label: `人物：${activePerson}` });
  const activeEvent = activeEventId ? eventsData.find((e) => e.event_id === activeEventId) : null;
  if (activeEvent) chips.push({ key: "event", label: `事件：${activeEvent.name}` });
  if (timelineYear !== null) chips.push({ key: "year", label: `年份：公元 ${timelineYear} 年` });
  if (tripFilter) chips.push({ key: "trip", label: TRIP_FILTER_NAMES[tripFilter] || `行程：${tripFilter}` });
  return chips;
}

function renderFilterChips() {
  if (!filterChipsEl) return;
  const chips = filterChipItems();
  filterChipsEl.hidden = chips.length === 0;
  filterChipsEl.innerHTML = chips.map((c) =>
    `<button type="button" class="filter-chip" data-chip="${esc(c.key)}" aria-label="移除筛选：${esc(c.label)}">${esc(c.label)}<span class="chip-x" aria-hidden="true">×</span></button>`
  ).join("");
}

if (filterChipsEl) {
  filterChipsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-chip]");
    if (!btn) return;
    const key = btn.dataset.chip;
    if (key === "search") {
      searchEl.value = "";
      applyFilter();
    } else if (key === "province") {
      provinceEl.value = "";
      provincePicker.refresh();
      syncProvinceUrl();
      applyFilter();
      fitToVisible();
    } else if (key === "category") {
      categoryEl.value = "";
      categoryPicker.refresh();
      applyFilter();
    } else if (key === "tier") {
      tierFilter = "all";
      updateTierButtons();
      applyFilter();
    } else if (key === "faction") {
      factionFilter = "all";
      updateFactionChips();
      applyFilter();
      fitToVisible();
    } else if (key === "person") {
      selectPerson(null);
    } else if (key === "event") {
      clearActiveEvent();
    } else if (key === "year") {
      setTimelineYear(null, { fit: true });
    } else if (key === "trip") {
      tripFilter = null;
      updateTripUi();
      applyFilter();
    }
  });
}

function syncMoreFiltersUi() {
  if (!moreFiltersEl) return;
  const parts = [];
  if (provinceEl.value) parts.push(provinceEl.value);
  if (!themeMode && categoryEl.value) parts.push(categoryEl.value);
  if (activePerson) parts.push(activePerson);
  const activeEvent = activeEventId ? eventsData.find((e) => e.event_id === activeEventId) : null;
  if (activeEvent) parts.push(activeEvent.name);
  const n = parts.length;
  if (moreFiltersSummaryEl) {
    moreFiltersSummaryEl.textContent = parts.join(" · ");
    moreFiltersSummaryEl.hidden = n === 0;
  }
  if (moreFiltersCountEl) {
    moreFiltersCountEl.hidden = n === 0;
    moreFiltersCountEl.textContent = String(n);
  }
  moreFiltersEl.classList.toggle("has-active", n > 0);
  if (moreFiltersToggleEl) moreFiltersToggleEl.title = n ? `更多筛选：${parts.join("、")}` : "更多筛选";
}

function updateFilterBadge() {
  updateTripUi();
  syncMoreFiltersUi();
  if (!filterCountEl) return;
  const n = [
    tierFilter !== "all",
    provinceEl.value,
    categoryEl.value,
    activePerson,
    activeEventId,
    themeMode && factionFilter !== "all",
    tripFilter,
  ].filter(Boolean).length;
  filterCountEl.hidden = n === 0;
  filterCountEl.textContent = String(n);
  renderFilterChips();
}

function syncSheetLegend() {
  if (!sheetLegendBodyEl) return;
  const src = document.getElementById(themeMode ? "theme-legend-body" : "legend-body");
  sheetLegendBodyEl.innerHTML = src ? src.innerHTML : "";
}

function updateSheetLabel() {
  if (!sheetLabelEl) return;
  const base = themeMode ? "名人墓" : "点位";
  let text = themeMode ? "名人墓列表" : "点位列表";
  if (filterCounts.total > 0 || filterCounts.shown > 0) {
    text = filterCounts.shown === filterCounts.total
      ? `${base} · ${filterCounts.shown}`
      : `${base} · ${filterCounts.shown}/${filterCounts.total}`;
  }
  if (activeId && itemById.has(activeId)) text = itemById.get(activeId).feature.properties.name;
  if (sheetLabelEl.textContent !== text) sheetLabelEl.textContent = text;
}

function flushSheetQueue() {
  clearTimeout(sheetTimer);
  sheetTimer = 0;
  map.invalidateSize();
  if (pendingMobileFit && narrowLayout()) {
    const visibleH = map.getContainer().clientHeight - topbarEl.getBoundingClientRect().height - sidebarEl.getBoundingClientRect().height;
    if (visibleH >= 240) {
      pendingMobileFit = false;
      fitToVisible({ maxZoom: pendingFitZoom, animate: pendingFitAnimate });
    }
  }
  if (popupOpen) centerMapForPopup({ animate: canAnimate() });
  const fns = sheetQueue.splice(0);
  fns.forEach((fn) => fn());
}

function queueAfterSheet(fn) {
  if (typeof fn === "function") sheetQueue.push(fn);
  if (reducedMotion.matches) {
    flushSheetQueue();
    return;
  }
  if (!sheetTimer) sheetTimer = setTimeout(flushSheetQueue, 340);
}

function setSheetState(state, { after = null } = {}) {
  if (!["peek", "half", "full"].includes(state)) state = "half";
  if (state !== "full" && filtersOpen) {
    filtersOpen = false;
    syncFiltersUi();
  }
  if (!narrowLayout()) return;
  if (state !== "peek" && popupOpen && mobileCardEl && !mobileCardEl.hidden) {
    popupCloseIntent = null;
    map.closePopup();
  }
  sheetState = state;
  document.body.dataset.sheet = state;
  applySheetHeight(sheetDetents()[state]);
  sheetHandleEl.setAttribute("aria-expanded", state === "peek" ? "false" : "true");
  const label = state === "peek" ? "展开列表" : state === "full" ? "收起列表到半屏" : "收起列表";
  sheetHandleEl.setAttribute("aria-label", label);
  sheetHandleEl.title = label;
  queueAfterSheet(after);
}

sheetHandleEl.addEventListener("click", () => {
  if (sheetSuppressClick) {
    sheetSuppressClick = false;
    return;
  }
  if (!narrowLayout()) return;
  if (sheetState === "peek") setSheetState("half");
  else if (sheetState === "full") setSheetState("half");
  else setSheetState("peek");
});

sheetHandleEl.addEventListener("pointerdown", (e) => {
  if (!narrowLayout() || e.button > 0) return;
  sheetSuppressClick = false;
  const d = sheetDetents();
  sheetDrag = { id: e.pointerId, startY: e.clientY, startH: sidebarEl.getBoundingClientRect().height, moved: false, d, raf: 0 };
  document.body.classList.add("sheet-dragging");
  try { sheetHandleEl.setPointerCapture(e.pointerId); } catch {}
});
sheetHandleEl.addEventListener("pointermove", (e) => {
  if (!sheetDrag || e.pointerId !== sheetDrag.id) return;
  const dy = sheetDrag.startY - e.clientY;
  if (Math.abs(dy) > 6) sheetDrag.moved = true;
  if (!sheetDrag.moved) return;
  const h = Math.max(sheetDrag.d.peek, Math.min(sheetDrag.d.full, sheetDrag.startH + dy));
  applySheetHeight(h);
  if (!sheetDrag.raf) {
    sheetDrag.raf = requestAnimationFrame(() => {
      if (!sheetDrag) return;
      sheetDrag.raf = 0;
      map.invalidateSize();
    });
  }
});
function endSheetDrag(e) {
  if (!sheetDrag || (e && e.pointerId !== sheetDrag.id)) return;
  const drag = sheetDrag;
  sheetDrag = null;
  if (drag.raf) cancelAnimationFrame(drag.raf);
  document.body.classList.remove("sheet-dragging");
  try { sheetHandleEl.releasePointerCapture(drag.id); } catch {}
  if (!drag.moved) return;
  if (e && e.type === "pointerup") {
    sheetSuppressClick = true;
    // 兜底：拖拽后若浏览器没有派发 click，避免残留标记吞掉下一次把手点击
    setTimeout(() => { sheetSuppressClick = false; }, 350);
  }
  const cur = sidebarEl.getBoundingClientRect().height;
  let best = "half";
  let bestDist = Infinity;
  for (const k of ["peek", "half", "full"]) {
    const dist = Math.abs(cur - drag.d[k]);
    if (dist < bestDist) {
      bestDist = dist;
      best = k;
    }
  }
  setSheetState(best);
}
sheetHandleEl.addEventListener("pointerup", endSheetDrag);
sheetHandleEl.addEventListener("pointercancel", endSheetDrag);

filterToggleEl.addEventListener("click", () => setFiltersOpen(!filtersOpen));

function initMobileSheet() {
  syncFiltersUi();
  syncSheetLegend();
  updateFilterBadge();
  syncKeyboardInset();
  if (narrowLayout()) {
    document.body.dataset.sheet = "peek";
    applySheetHeight(sheetDetents().peek);
    setSheetState("peek");
  } else {
    document.body.removeAttribute("data-sheet");
  }
}

window.addEventListener("resize", () => {
  const nowNarrow = narrowLayout();
  if (nowNarrow !== markerNarrow) {
    markerNarrow = nowNarrow;
    scheduleSiteRender();
    if (nowNarrow && popupOpen) {
      const node = map.getContainer().querySelector(".leaflet-popup .popup");
      if (node) showMobileCard(node);
      queueAfterSheet(() => centerMapForPopup({ animate: false }));
    } else if (!nowNarrow) {
      hideMobileCard();
    }
  }
  if (!nowNarrow) {
    if (filtersOpen) {
      filtersOpen = false;
      syncFiltersUi();
    }
    sheetState = "peek";
    document.body.removeAttribute("data-sheet");
    syncKeyboardInset();
    return;
  }
  syncKeyboardInset();
  if (sheetDrag) return;
  if (!document.body.dataset.sheet) {
    setSheetState(filtersOpen ? "full" : sheetState);
    return;
  }
  applySheetHeight(sheetDetents()[filtersOpen ? "full" : sheetState]);
  queueAfterSheet(null);
});
window.addEventListener("orientationchange", () => {
  if (!narrowLayout()) return;
  applySheetHeight(sheetDetents()[filtersOpen ? "full" : sheetState]);
  queueAfterSheet(null);
});
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    if (!narrowLayout() || sheetDrag || !document.body.dataset.sheet) return;
    applySheetHeight(sheetDetents()[filtersOpen ? "full" : sheetState]);
  }).observe(topbarEl);
}

initMobileSheet();

// ---------- 右下角图例宽度同步 / 收起 / 展开 ----------
const LEGEND_COLLAPSED_KEY = "sanguo-atlas:legend-collapsed";
const LEGEND_MORE_KEY = "sanguo-atlas:legend-more-open";
const legendEls = ["legend", "theme-legend"].map((id) => document.getElementById(id));
const legendMoreEls = () => document.querySelectorAll(".legend-more");
const pendingLegendMoreToggle = new WeakMap();
function setLegendMoreOpen(open, { persist = true } = {}) {
  legendMoreEls().forEach((d) => {
    if (d.open !== open) pendingLegendMoreToggle.set(d, open);
    d.open = open;
  });
  if (persist) {
    try { sessionStorage.setItem(LEGEND_MORE_KEY, open ? "1" : "0"); } catch {}
  }
}
document.addEventListener("toggle", (e) => {
  const d = e.target;
  if (!d || !d.classList || !d.classList.contains("legend-more")) return;
  if (pendingLegendMoreToggle.has(d)) {
    const expected = pendingLegendMoreToggle.get(d);
    pendingLegendMoreToggle.delete(d);
    if (d.open === expected) return;
  }
  const open = d.open;
  legendMoreEls().forEach((el) => {
    if (el !== d && el.open !== open) {
      pendingLegendMoreToggle.set(el, open);
      el.open = open;
    }
  });
  try { sessionStorage.setItem(LEGEND_MORE_KEY, open ? "1" : "0"); } catch {}
}, true);
function syncLegendWidth() {
  const attrEl = document.querySelector(".leaflet-control-attribution");
  if (!attrEl) return;
  const w = Math.round(attrEl.getBoundingClientRect().width);
  if (w > 0) document.documentElement.style.setProperty("--legend-w", `${w}px`);
}
syncLegendWidth();
window.addEventListener("resize", syncLegendWidth);
map.on("baselayerchange", () => requestAnimationFrame(syncLegendWidth));
function setLegendCollapsed(collapsed, { persist = true } = {}) {
  for (const el of legendEls) {
    el.classList.toggle("collapsed", collapsed);
    setToggleButton(el.querySelector(".legend-toggle"), collapsed, { expand: "展开", collapse: "收起" });
  }
  if (collapsed) setLegendMoreOpen(false, { persist });
  if (persist) storeLocal(LEGEND_COLLAPSED_KEY, collapsed ? "1" : "0");
}
for (const el of legendEls) {
  el.querySelector(".legend-toggle").addEventListener("click", () => {
    legendAutoCollapsed = false;
    setLegendCollapsed(!el.classList.contains("collapsed"));
  });
}
try {
  const storedMore = sessionStorage.getItem(LEGEND_MORE_KEY);
  if (storedMore === "0") setLegendMoreOpen(false, { persist: false });
} catch {}
try {
  const storedLegend = localStorage.getItem(LEGEND_COLLAPSED_KEY);
  if (storedLegend === "0") setLegendCollapsed(false, { persist: false });
} catch {}

// ---------- 下拉选择框（省份 / 类别 / 人物共用；可见层自定义菜单，隐藏原生 select 作省份/类别的状态源） ----------
function setupPicker({
  root, select, input, clear, chevron, menu, emptyText, onOptionHover,
  rows, getValue, onChoose, itemAttr = "value",
}) {
  const state = { open: false, kb: -1 };
  const itemValue = (btn) => btn.dataset[itemAttr];
  const renderMenu = () => {
    const q = input.value.trim().toLowerCase();
    const selected = getValue();
    const filtering = q && q !== (selected || "").toLowerCase();
    const list = rows().filter((r) => !filtering || r.name.toLowerCase().includes(q));
    menu.innerHTML = list.length
      ? list.map((r, i) => `<button type="button" class="people-option${r.value && r.value === selected ? " active" : ""}${i === state.kb ? " kb" : ""}" data-${itemAttr}="${esc(r.value)}"${r.attrs ? " " + r.attrs : ""} role="option" aria-selected="${r.value === selected}"><span class="po-name">${esc(r.name)}</span>${r.count != null ? `<span class="po-count">${r.count} 个点位</span>` : ""}</button>`).join("")
      : `<div class="people-empty">${esc(emptyText)}</div>`;
  };
  const sync = () => {
    const value = getValue();
    input.value = value || "";
    if (clear) clear.hidden = !value;
  };
  const setOpen = (open) => {
    state.open = open;
    menu.hidden = !open;
    root.classList.toggle("open", open);
    input.setAttribute("aria-expanded", open ? "true" : "false");
    chevron.setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) onOptionHover?.(null);
    if (open) { state.kb = -1; renderMenu(); scrollMenuToActive(menu); }
  };
  const choose = (v) => {
    onChoose(v);
    sync();
    setOpen(false);
  };
  root.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  if (select) {
    select.addEventListener("change", () => { sync(); if (state.open) renderMenu(); });
  }
  input.addEventListener("focus", () => {
    if (!state.open) setOpen(true);
  });
  input.addEventListener("mousedown", () => { state.openAtDown = state.open; });
  input.addEventListener("click", () => {
    const wasOpen = state.openAtDown;
    state.openAtDown = false;
    if (wasOpen) { setOpen(false); input.blur(); return; }
    if (!state.open) setOpen(true);
  });
  input.addEventListener("input", () => {
    if (!state.open) setOpen(true);
    else { state.kb = -1; renderMenu(); onOptionHover?.(null); }
  });
  input.addEventListener("change", () => {
    const v = input.value.trim();
    if (!v) { if (getValue()) choose(""); return; }
    const hit = rows().find((r) => r.value && r.value === v);
    if (hit) { if (getValue() !== hit.value) choose(hit.value); else { sync(); setOpen(false); } }
    else input.value = getValue() || "";
  });
  chevron.addEventListener("click", () => {
    const open = !state.open;
    setOpen(open);
    if (open) {
      input.focus();
      const end = input.value.length;
      try { input.setSelectionRange(end, end); } catch {}
    } else input.blur();
  });
  if (clear) clear.addEventListener("click", () => { choose(""); input.blur(); });
  menu.addEventListener("click", (e) => {
    const btn = e.target.closest(`button[data-${itemAttr}]`);
    if (btn) { choose(itemValue(btn)); input.blur(); }
  });
  if (onOptionHover) {
    menu.addEventListener("mouseover", (e) => {
      const btn = e.target.closest(`button[data-${itemAttr}]`);
      if (btn) onOptionHover(itemValue(btn) || null);
    });
    menu.addEventListener("mouseleave", () => onOptionHover(null));
  }
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!state.open) setOpen(true);
      const opts = [...menu.querySelectorAll(".people-option")];
      if (!opts.length) return;
      state.kb = (state.kb + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      renderMenu();
      const kb = menu.querySelector(".people-option.kb");
      if (kb) kb.scrollIntoView({ block: "nearest" });
      return;
    }
    if (e.key === "Escape") { setOpen(false); input.blur(); return; }
    if (e.key !== "Enter") return;
    e.preventDefault();
    const kb = menu.querySelector(".people-option.kb");
    if (state.open && kb) choose(itemValue(kb));
    else input.dispatchEvent(new Event("change"));
  });
  document.addEventListener("click", (e) => { if (state.open && !root.contains(e.target)) setOpen(false); });
  sync();
  renderMenu();
  return {
    refresh: () => { sync(); renderMenu(); },
    close: () => setOpen(false),
  };
}

function selectPickerOptions(select) {
  return {
    select,
    rows: () => [...select.options].map((o, i) => {
      const m = /\((\d+)\)\s*$/.exec(o.textContent);
      return { value: o.value, name: i === 0 ? o.textContent : o.value, count: m ? Number(m[1]) : null };
    }),
    getValue: () => select.value,
    onChoose: (v) => {
      if (select.value !== v) {
        select.value = v;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    },
  };
}

const provincePicker = setupPicker({
  ...selectPickerOptions(provinceEl),
  root: document.getElementById("province-picker"),
  input: document.getElementById("province-display"),
  clear: document.getElementById("province-clear"),
  chevron: document.getElementById("province-chevron"),
  menu: document.getElementById("province-list"),
  emptyText: "无匹配省份",
  onOptionHover: (value) => hoverProvinceOnMap(value),
});
const categoryPicker = setupPicker({
  ...selectPickerOptions(categoryEl),
  root: document.getElementById("category-picker"),
  input: document.getElementById("category-display"),
  clear: document.getElementById("category-clear"),
  chevron: document.getElementById("category-chevron"),
  menu: document.getElementById("category-list"),
  emptyText: "无匹配类别",
});
sortPicker = setupPicker({
  root: document.getElementById("sort-picker"),
  select: listSortEl,
  input: sortDisplayEl,
  clear: null,
  chevron: document.getElementById("sort-chevron"),
  menu: document.getElementById("sort-list"),
  emptyText: "无匹配排序",
  rows: () => [...listSortEl.options].map((o) => ({ value: o.textContent, name: o.textContent })),
  getValue: () => {
    if (listSort === "distance") return "距离";
    const o = listSortEl.options[listSortEl.selectedIndex];
    return o ? o.textContent : "";
  },
  onChoose: (label) => {
    const opt = [...listSortEl.options].find((o) => o.textContent === label);
    if (!opt) return;
    if (listSort === "distance" || opt.value !== listSortEl.value) {
      listSortEl.value = opt.value;
      listSortEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  },
});
tripPicker = setupPicker({
  root: tripToolsEl,
  input: tripDisplayEl,
  clear: null,
  chevron: document.getElementById("trip-chevron"),
  menu: document.getElementById("trip-list"),
  emptyText: "无匹配行程项",
  rows: () => [
    { value: TRIP_FILTER_NAMES.favorites, name: `${TRIP_FILTER_NAMES.favorites} · ${tripFavorites.size}`, attrs: `data-trip-filter="favorites" aria-pressed="${tripFilter === "favorites" ? "true" : "false"}"` },
    { value: TRIP_FILTER_NAMES.visited, name: `${TRIP_FILTER_NAMES.visited} · ${tripVisited.size}`, attrs: `data-trip-filter="visited" aria-pressed="${tripFilter === "visited" ? "true" : "false"}"` },
  ],
  getValue: () => (tripFilter ? TRIP_FILTER_NAMES[tripFilter] : ""),
  onChoose: (v) => handleTripChoice(v),
});

// ---------- 时间线 ----------
const timelineEl = document.getElementById("timeline");
const sliderEl = document.getElementById("year-slider");
const yearLabelEl = document.getElementById("year-label");
const yearResetEl = document.getElementById("year-reset");
const ticksEl = document.getElementById("timeline-ticks");
const timelineEventsEl = document.getElementById("timeline-events");
const timelineToggleEl = document.getElementById("timeline-toggle");
const timelineCloseEl = document.getElementById("timeline-close");
const eventResetEl = document.getElementById("event-reset");
const capsuleValueEl = document.getElementById("capsule-value");
const tlPrevYearEl = document.getElementById("tl-prev-year");
const tlPlayEl = document.getElementById("tl-play");
const tlNextYearEl = document.getElementById("tl-next-year");
const tlPrevEventEl = document.getElementById("tl-prev-event");
const tlNextEventEl = document.getElementById("tl-next-event");
let timelineOpen = false;
let legendAutoCollapsed = false;
let timelineTimer = 0;
let timelinePlaying = false;

function eventNavList() {
  return eventsData.slice().sort((a, b) =>
    (a.year - b.year) || String(a.name || "").localeCompare(String(b.name || ""), "zh"));
}

function syncTimelinePlayUi() {
  if (!tlPlayEl) return;
  tlPlayEl.classList.toggle("playing", timelinePlaying);
  tlPlayEl.textContent = timelinePlaying ? "⏸ 暂停" : "▶ 播放";
  tlPlayEl.setAttribute("aria-label", timelinePlaying ? "暂停历史年份播放" : "播放历史年份");
}

function setTimelinePlaying(on) {
  if (timelineTimer) {
    clearInterval(timelineTimer);
    timelineTimer = 0;
  }
  timelinePlaying = !!on;
  syncTimelinePlayUi();
  if (!timelinePlaying) return;
  if (timelineYear === null) setTimelineYear(YEAR_MIN, { fit: false });
  timelineTimer = setInterval(() => {
    if (timelineYear === null) {
      setTimelinePlaying(false);
      return;
    }
    const cur = timelineYear;
    if (cur >= YEAR_MAX) {
      setTimelinePlaying(false);
      return;
    }
    setTimelineYear(cur + 1, { fit: false });
    if (cur + 1 >= YEAR_MAX) setTimelinePlaying(false);
  }, 700);
}

function stepTimelineYear(delta) {
  const base = timelineYear === null ? (delta > 0 ? YEAR_MIN - 1 : YEAR_MAX + 1) : timelineYear;
  const next = Math.max(YEAR_MIN, Math.min(YEAR_MAX, base + delta));
  setTimelineYear(next, { fit: true });
}

function stepTimelineEvent(dir) {
  const evs = eventNavList();
  if (!evs.length) return;
  let idx = activeEventId ? evs.findIndex((e) => e.event_id === activeEventId) : -1;
  if (idx >= 0) {
    const next = (idx + dir + evs.length) % evs.length;
    openEventById(evs[next].event_id);
    return;
  }
  if (timelineYear !== null) {
    const after = dir > 0
      ? evs.find((e) => e.year > timelineYear)
      : [...evs].reverse().find((e) => e.year < timelineYear);
    const target = after || (dir > 0 ? evs[0] : evs[evs.length - 1]);
    if (target) openEventById(target.event_id);
    return;
  }
  const target = dir > 0 ? evs[0] : evs[evs.length - 1];
  if (target) openEventById(target.event_id);
}

function setLegendForTimeline(open) {
  if (narrowLayout() || !legendEls.length) return;
  if (open) {
    if (!legendAutoCollapsed && !legendEls.some((el) => el.classList.contains("collapsed"))) {
      setLegendCollapsed(true, { persist: false });
      legendAutoCollapsed = true;
    }
  } else if (legendAutoCollapsed) {
    if (legendEls.some((el) => el.classList.contains("collapsed"))) setLegendCollapsed(false, { persist: false });
    legendAutoCollapsed = false;
  }
}

function setTimelineOpen(open) {
  const next = !!open;
  const changed = next !== timelineOpen;
  timelineOpen = next;
  document.body.classList.toggle("timeline-open", timelineOpen);
  timelineEl.classList.toggle("open", timelineOpen);
  timelineToggleEl.setAttribute("aria-expanded", timelineOpen ? "true" : "false");
  if (changed) setSidebarForTimeline(timelineOpen);
  setLegendForTimeline(timelineOpen);
  if (!timelineOpen) {
    if (timelinePlaying) setTimelinePlaying(false);
    return;
  }
  if (popupOpen) map.closePopup();
  if (narrowLayout() && sheetState !== "peek") setSheetState("peek");
}

timelineToggleEl.addEventListener("click", () => setTimelineOpen(!timelineOpen));
timelineCloseEl.addEventListener("click", () => setTimelineOpen(false));
if (tlPrevYearEl) tlPrevYearEl.addEventListener("click", () => stepTimelineYear(-1));
if (tlNextYearEl) tlNextYearEl.addEventListener("click", () => stepTimelineYear(1));
if (tlPlayEl) tlPlayEl.addEventListener("click", () => setTimelinePlaying(!timelinePlaying));
if (tlPrevEventEl) tlPrevEventEl.addEventListener("click", () => stepTimelineEvent(-1));
if (tlNextEventEl) tlNextEventEl.addEventListener("click", () => stepTimelineEvent(1));
eventResetEl.addEventListener("click", () => clearActiveEvent());

function eventsForYear(year) {
  return eventsData.filter((ev) => ev.year === year);
}

function renderTimelineTicks() {
  const years = [...new Set(eventsData.map((ev) => ev.year))].sort((a, b) => a - b);
  const span = YEAR_MAX - YEAR_MIN;
  const decades = [];
  for (let y = Math.ceil(YEAR_MIN / 10) * 10; y < YEAR_MAX; y += 10) decades.push(y);
  const decadeHtml = decades.map((y) =>
    `<span class="timeline-decade" aria-hidden="true" style="left:${(((y - YEAR_MIN) / span) * 100).toFixed(2)}%">${y}</span>`
  ).join("");
  ticksEl.innerHTML = decadeHtml + years.map((year) => {
    const evs = eventsForYear(year);
    const label = `公元 ${year} 年：${evs.map((ev) => ev.name).join("、")}`;
    const left = ((year - YEAR_MIN) / span) * 100;
    return `<button type="button" class="timeline-tick" data-year="${year}" style="left:${left.toFixed(2)}%" title="${esc(label)}" aria-label="${esc(label)}"></button>`;
  }).join("");
  timelineEl.dataset.eventYears = String(years.length);
}

function eventDetailHtml(ev) {
  const sites = (ev.sites || []).map((sid) => {
    const item = itemById.get(sid);
    const name = item ? item.feature.properties.name : sid;
    return `<button type="button" class="tl-site" data-site="${esc(sid)}">${esc(name)}</button>`;
  }).join("");
  const sources = sourcesListHtml(ev.sources);
  return `<div class="tl-detail">
    <p class="tl-summary">${esc(ev.summary || "")}</p>
    <div class="tl-block"><b>出处</b><ul>${sources}</ul></div>
    <div class="tl-block"><b>关联点位</b><div class="tl-sites">${sites}</div></div>
  </div>`;
}

function renderYearEvents() {
  if (timelineYear === null || !eventsForYear(timelineYear).length) {
    timelineEventsEl.hidden = true;
    timelineEventsEl.innerHTML = "";
    return;
  }
  const evs = eventsForYear(timelineYear);
  timelineEventsEl.hidden = false;
  timelineEventsEl.innerHTML = `<div class="tl-event-head">公元 ${timelineYear} 年 · ${evs.length} 个事件</div>`
    + evs.map((ev) => {
      const open = ev.event_id === activeEventId;
      return `<div class="tl-event${open ? " open" : ""}">
        <button type="button" class="tl-event-btn" data-event-toggle="${esc(ev.event_id)}" aria-expanded="${open}">
          <span class="tl-event-name">${esc(ev.name)}</span>${ev.year_note ? `<span class="tl-event-note">${esc(ev.year_note)}</span>` : ""}
        </button>
        ${open ? eventDetailHtml(ev) : ""}
      </div>`;
    }).join("");
}

function syncTimelineCapsule() {
  const ev = activeEventId ? eventsData.find((e) => e.event_id === activeEventId) : null;
  let text;
  if (ev) text = ev.name;
  else if (timelineYear === null) text = "全部年代";
  else text = `公元 ${timelineYear} 年`;
  capsuleValueEl.textContent = text;
  timelineEl.classList.toggle("event-active", !!ev);
  eventResetEl.hidden = !ev;
  yearResetEl.hidden = timelineYear === null || !!ev;
  timelineToggleEl.setAttribute("aria-label", `时间线：${text}`);
}

function clearActiveEvent() {
  if (!activeEventId) return;
  // 事件与年份一起清：事件卡挂在年份上，年份被清时事件本就随之清掉，两边保持对称
  setTimelineYear(null, { fit: true });
}

function syncTimelineState() {
  yearLabelEl.textContent = timelineYear === null ? "全部年代" : `公元 ${timelineYear} 年`;
  timelineEl.classList.toggle("active", timelineYear !== null);
  ticksEl.querySelectorAll(".timeline-tick").forEach((btn) => {
    btn.classList.toggle("active", timelineYear !== null && Number(btn.dataset.year) === timelineYear);
  });
  if (timelineYear !== null) sliderEl.value = String(timelineYear);
  else sliderEl.value = String(YEAR_MIN);
  sliderEl.setAttribute("aria-valuetext", timelineYear === null ? "全部年代" : `公元 ${timelineYear} 年`);
  syncTimelineCapsule();
  renderYearEvents();
  syncEventLineUi();
}

function syncYearUrl() {
  syncUrlParams({ year: timelineYear, event: activeEventId });
}

function setTimelineYear(year, { fit = false } = {}) {
  if (year === null && timelinePlaying) setTimelinePlaying(false);
  pendingSliderYear = null;
  timelineYear = year;
  activeEventId = null;
  syncTimelineState();
  syncYearUrl();
  applyFilter();
  if (fit) fitToVisible();
}

function focusSiteById(sid) {
  const item = itemById.get(sid);
  if (!item) return;
  activeId = sid;
  if (item.layer._visible) {
    focusOn(item);
  } else {
    const p = item.feature.properties;
    flyOrJump([p.lat, p.lng], Math.max(map.getZoom(), 8), () => {
      if (!themeMode) renderMarkers();
      pendingUnboundSiteId = sid;
      map.openPopup(popupHtml(item.feature), [p.lat, p.lng], SITE_POPUP_OPTS);
      centerMapForPopup({ animate: canAnimate() });
      applyActivePin();
    });
  }
  setActiveList(sid);
}

function resetAllFilters() {
  if (timelinePlaying) setTimelinePlaying(false);
  tripFilter = null;
  searchEl.value = "";
  provinceEl.value = "";
  categoryEl.value = "";
  tierFilter = "all";
  factionFilter = "all";
  activePerson = null;
  activePersonSites = null;
  timelineYear = null;
  activeEventId = null;
  personPicker.close();
  provincePicker.close();
  categoryPicker.close();
  eventPicker.close();
  sortPicker?.close();
  tripPicker?.close();
  if (filtersOpen) setFiltersOpen(false);
  personPicker.refresh();
  map.closePopup();
  updateTierButtons();
  updateFactionChips();
  syncPersonUi();
  syncProvinceUrl();
  syncPersonUrl();
  syncYearUrl();
  syncTimelineState();
  updateProvinceOptions();
  categoryPicker.refresh();
  applyFilter();
  fitToVisible();
}

// 拖动滑杆合帧：同一帧内多次 input 只按最新年份应用一次，松手（change）先冲刷再适配视野
let sliderRaf = 0;
let pendingSliderYear = null;
function flushSliderYear() {
  if (sliderRaf) {
    cancelAnimationFrame(sliderRaf);
    sliderRaf = 0;
  }
  if (pendingSliderYear === null) return;
  const year = pendingSliderYear;
  pendingSliderYear = null;
  timelineYear = year;
  activeEventId = null;
  syncTimelineState();
  syncYearUrl();
  applyFilter();
}
sliderEl.addEventListener("input", () => {
  pendingSliderYear = Number(sliderEl.value);
  if (!sliderRaf) sliderRaf = requestAnimationFrame(flushSliderYear);
});
sliderEl.addEventListener("change", () => {
  flushSliderYear();
  fitToVisible();
});
yearResetEl.addEventListener("click", () => setTimelineYear(null, { fit: true }));
ticksEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-year]");
  if (!btn) return;
  setTimelineYear(Number(btn.dataset.year), { fit: true });
});
timelineEventsEl.addEventListener("click", (e) => {
  const siteBtn = e.target.closest("button[data-site]");
  if (siteBtn) {
    focusSiteById(siteBtn.dataset.site);
    return;
  }
  const evBtn = e.target.closest("button[data-event-toggle]");
  if (!evBtn) return;
  const id = evBtn.dataset.eventToggle;
  activeEventId = activeEventId === id ? null : id;
  renderYearEvents();
  syncTimelineCapsule();
  syncEventLineUi();
  syncYearUrl();
});

// ---------- 人物线 / 事件线 ----------
const storylinesEl = document.getElementById("storylines");
const personPickerEl = document.getElementById("person-picker");
const personSearchEl = document.getElementById("person-search");
const peopleListEl = document.getElementById("people-list");
const personChevronEl = document.getElementById("person-chevron");
const personLabelEl = document.getElementById("person-label");
const personResetEl = document.getElementById("person-reset");
const eventsLineEl = document.getElementById("events-line");
const eventPickerEl = document.getElementById("event-picker");
const eventSearchEl = document.getElementById("event-search");
const eventListEl = document.getElementById("event-list");
const eventChevronEl = document.getElementById("event-chevron");
const eventLabelEl = document.getElementById("event-label");
const eventClearEl = document.getElementById("event-clear");

function eventDisplayName(ev) {
  return `${ev.year} · ${ev.name}`;
}

function syncEventLineUi() {
  const ev = activeEventId ? eventsData.find((e) => e.event_id === activeEventId) : null;
  eventsLineEl.classList.toggle("active", !!ev);
  if (eventLabelEl) {
    eventLabelEl.hidden = !ev;
    eventLabelEl.textContent = ev ? `公元 ${ev.year} 年` : "";
  }
  eventPicker.refresh();
  syncMoreFiltersUi();
}

function renderPeopleControls() {
  personPicker.refresh();
  syncEventLineUi();
}

function syncPersonUrl() {
  syncUrlParams({ person: activePerson });
}

function syncPersonUi() {
  storylinesEl.classList.toggle("active", !!activePerson);
  if (!activePerson) {
    personLabelEl.hidden = true;
    personLabelEl.textContent = "";
    personResetEl.hidden = true;
    return;
  }
  const person = peopleByName.get(activePerson);
  personLabelEl.hidden = false;
  personLabelEl.textContent = `${activePerson} · ${person.count} 个点位`;
  personResetEl.hidden = false;
}

function renderPersonLine() {
  if (!personLineLayer) return;
  personLineLayer.clearLayers();
  if (!activePerson || !activePersonSites) return;
  const items = allFeatures.filter((it) =>
    it.layer._visible && activePersonSites.has(it.feature.properties.id));
  const pts = items.slice().sort((a, b) =>
    yearValue(a.feature.properties.year_start) - yearValue(b.feature.properties.year_start)
    || String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh"));
  if (!pts.length) return;
  const latlngs = pts.map((it) => [it.feature.properties.lat, it.feature.properties.lng]);
  if (latlngs.length >= 2) {
    L.polyline(latlngs, {
      color: "#b23a2e",
      weight: 2,
      opacity: 0.72,
      dashArray: "7 6",
      interactive: false,
    }).addTo(personLineLayer);
  }
  pts.forEach((it) => {
    const p = it.feature.properties;
    L.circleMarker([p.lat, p.lng], {
      radius: 5,
      color: "#b23a2e",
      weight: 2,
      fillColor: "#fafaf8",
      fillOpacity: 1,
      interactive: false,
    }).addTo(personLineLayer);
  });
  const seen = new Set();
  eventsData.forEach((ev) => {
    if (!Array.isArray(ev.sites)) return;
    const sid = ev.sites.find((id) => activePersonSites.has(id));
    if (!sid || seen.has(sid)) return;
    const item = itemById.get(sid);
    if (!item || !item.layer._visible) return;
    const p = item.feature.properties;
    seen.add(sid);
    L.circleMarker([p.lat, p.lng], {
      radius: 9,
      color: "#2f6f8f",
      weight: 2,
      fillColor: "rgba(47,111,143,.18)",
      fillOpacity: 1,
      interactive: false,
    }).addTo(personLineLayer);
  });
}

function selectPerson(name, { fit = true } = {}) {
  if (name && !peopleByName.has(name)) name = null;
  activePerson = name || null;
  activePersonSites = activePerson ? new Set(peopleByName.get(activePerson).site_ids) : null;
  personPicker.refresh();
  syncPersonUrl();
  syncPersonUi();
  updateProvinceOptions();
  map.closePopup();
  applyFilter();
  if (fit) fitToVisible();
}

function openEventById(evId, { fit = true, openPanel = true } = {}) {
  const ev = eventsData.find((e) => e.event_id === evId);
  if (!ev || !(ev.year >= YEAR_MIN && ev.year <= YEAR_MAX)) return;
  map.closePopup();
  timelineYear = ev.year;
  activeEventId = ev.event_id;
  syncTimelineState();
  if (openPanel) setTimelineOpen(true);
  syncYearUrl();
  applyFilter();
  if (fit) fitToVisible();
}

// 人物下拉：与省份 / 类别同一套选择器（无原生 select，状态源为 activePerson）
const personPicker = setupPicker({
  root: personPickerEl,
  input: personSearchEl,
  clear: personResetEl,
  chevron: personChevronEl,
  menu: peopleListEl,
  emptyText: "无匹配人物",
  itemAttr: "person",
  rows: () => peopleData.slice()
    .sort((a, b) => a.name.localeCompare(b.name, "zh"))
    .map((p) => ({ value: p.name, name: p.name, count: p.count })),
  getValue: () => activePerson || "",
  onChoose: (v) => selectPerson(v || null),
});
// 事件下拉：与人物同一套选择器；选中即跳到事件年份并高亮，时间线面板不自动展开
const eventPicker = setupPicker({
  root: eventPickerEl,
  input: eventSearchEl,
  clear: eventClearEl,
  chevron: eventChevronEl,
  menu: eventListEl,
  emptyText: "无匹配事件",
  rows: () => eventNavList().map((ev) => ({ value: eventDisplayName(ev), name: eventDisplayName(ev) })),
  getValue: () => {
    const ev = activeEventId ? eventsData.find((e) => e.event_id === activeEventId) : null;
    return ev ? eventDisplayName(ev) : "";
  },
  onChoose: (label) => {
    if (!label) {
      if (activeEventId) clearActiveEvent();
      return;
    }
    const ev = eventsData.find((e) => eventDisplayName(e) === label);
    if (!ev || ev.event_id === activeEventId) return;
    openEventById(ev.event_id, { openPanel: false });
  },
});
moreFiltersToggleEl?.addEventListener("click", () => {
  const collapsed = moreFiltersEl.classList.toggle("collapsed");
  moreFiltersToggleEl.setAttribute("aria-expanded", collapsed ? "false" : "true");
  if (collapsed) {
    provincePicker.close();
    categoryPicker.close();
    personPicker.close();
    eventPicker.close();
  }
});
document.addEventListener("click", (e) => {
  const copyBtn = e.target.closest(".popup-copy-link[data-copy-link]");
  if (copyBtn) {
    handleCopyLink(copyBtn);
    return;
  }
  const link = e.target.closest(".popup-event-link[data-event-link]");
  if (link) {
    openEventById(link.dataset.eventLink);
    return;
  }
  const clusterItem = e.target.closest(".cluster-item[data-id]");
  if (clusterItem) {
    const item = itemById.get(clusterItem.dataset.id);
    if (item) {
      setActiveList(item.feature.properties.id);
      applyActivePin();
      focusOn(item);
    }
    return;
  }
  const aboutOpen = e.target.closest("[data-about-open]");
  if (aboutOpen) {
    e.preventDefault();
    openAboutModal();
    return;
  }
  if (e.target.closest("#about-close") || e.target === aboutModalEl) {
    closeAboutModal();
    return;
  }
  const mediaBtn = e.target.closest(".popup-media-btn[data-lightbox-src]");
  if (mediaBtn) {
    openLightbox(mediaBtn.dataset.lightboxSrc, mediaBtn.dataset.lightboxAlt, mediaBtn.dataset.lightboxCap);
    return;
  }
  if (e.target.closest("#media-lightbox-close") || e.target === mediaLightboxEl || e.target.closest(".media-lightbox-fig")) {
    if (e.target.closest("#media-lightbox-close") || e.target === mediaLightboxEl) closeLightbox();
    return;
  }
  const tripBtn = e.target.closest("[data-trip-toggle][data-id]");
  if (tripBtn) {
    toggleTrip(tripBtn.dataset.tripToggle, tripBtn.dataset.id);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (mediaLightboxEl && !mediaLightboxEl.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeLightbox();
  } else if (aboutModalEl && !aboutModalEl.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeAboutModal();
  }
}, true);

// ---------- 启动 ----------
(async () => {
  const loading = document.getElementById("loading");
  try {
    const jsonOr = (url, fallback) => fetch(url)
      .then((r) => (r.ok ? r.json() : fallback)).catch(() => fallback);
    const [collections, eventsDoc, peopleDoc, aliasesDoc] = await Promise.all([
      Promise.all(
        DATA_FILES.map((url) => fetch(url).then((r) => {
          if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
          return r.json();
        }))
      ),
      jsonOr(EVENTS_FILE, { events: [] }),
      jsonOr(PEOPLE_FILE, { people: [] }),
      jsonOr(ALIASES_FILE, { aliases: [] }),
    ]);
    eventsData = Array.isArray(eventsDoc.events) ? eventsDoc.events : [];
    eventsData.forEach((ev) => { if (ev && ev.name && ev.event_id) eventIdByName.set(ev.name, ev.event_id); });
    (Array.isArray(aliasesDoc.aliases) ? aliasesDoc.aliases : []).forEach((a) => {
      if (a && a.term && a.event_id && !eventIdByAlias.has(a.term)) eventIdByAlias.set(a.term, a.event_id);
    });
    peopleData = Array.isArray(peopleDoc.people) ? peopleDoc.people : [];
    peopleData.forEach((p) => { if (p && p.name) peopleByName.set(p.name, p); });
    renderTimelineTicks();
    renderPeopleControls();
    collections.forEach((fc, idx) => {
      const isTomb = DATA_FILES[idx]?.includes("tombs");
      (fc.features || []).forEach((f) => {
        if (!f.geometry || f.geometry.type !== "Point") return;
        const layer = makeMarker(f);
        const themeLayer = isTomb ? makeThemeMarker(f) : null;
        const item = { feature: f, layer, themeLayer, isTomb };
        allFeatures.push(item);
        itemById.set(f.properties.id, item);
      });
    });

    const categories = [...new Set(allFeatures.map((it) => it.feature.properties.category).filter(Boolean))]
      .sort((a, b) => String(a).localeCompare(String(b), "zh"));
    categoryEl.innerHTML += categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    categoryPicker.refresh();

    updateProvinceOptions();
    const params = new URLSearchParams(location.search);
    const knownProvinces = new Set(allFeatures.map((it) => it.feature.properties.province).filter(Boolean));
    const wantProvince = params.get("province");
    if (wantProvince && knownProvinces.has(wantProvince)) {
      provinceEl.value = wantProvince;
    } else if (wantProvince) {
      syncProvinceUrl();
    }
    provincePicker.refresh();
    const wantPerson = params.get("person");
    if (wantPerson !== null) {
      if (peopleByName.has(wantPerson)) selectPerson(wantPerson, { fit: false });
      else syncPersonUrl();
    }
    const rawYear = params.get("year");
    if (rawYear !== null) {
      const y = Number(rawYear);
      if (Number.isInteger(y) && y >= YEAR_MIN && y <= YEAR_MAX) timelineYear = y;
      else syncYearUrl();
    }
    const rawEvent = params.get("event");
    if (rawEvent !== null) {
      const ev = eventsData.find((e) => e.event_id === rawEvent);
      if (ev && ev.year >= YEAR_MIN && ev.year <= YEAR_MAX) {
        timelineYear = ev.year;
        activeEventId = ev.event_id;
      } else {
        activeEventId = null;
      }
      syncYearUrl();
    }
    syncTimelineState();
    if (timelineYear !== null && !activeEventId) setTimelineOpen(true);

    renderThemeMeta();
    updateFactionChips();
    const wantSite = params.get("site");
    const sitePicked = !!(history.state && history.state.sitePicked);
    const deepLink = !!(wantSite && !sitePicked && itemById.has(wantSite));
    const savedView = !deepLink ? readViewParams(params) : null;
    // 深链直达时跳过初始 fitBounds，避免与 flyTo 抢 moveend 导致弹窗居中失效
    setThemeMode(location.hash === "#tombs", { fit: !deepLink && !savedView, fitAnimate: false });
    if (savedView) map.setView([savedView.lat, savedView.lng], savedView.z, { animate: false });
    if (deepLink) {
      focusSiteById(wantSite);
    } else if (wantSite) {
      // 手动点开过的点位刷新后不再自动展开，并清掉地址栏里的 ?site=
      syncUrlParams({ site: null });
    }
    loading.classList.add("hidden");
    document.body.classList.add("data-ready");
  } catch (err) {
    loading.textContent = "数据加载失败：" + err.message;
  }
})();
