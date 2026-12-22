// 三国遗迹舆图 · 前端
// 数据来源：仓库 data/ 目录（部署时随站点打包）。新增 GeoJSON 文件后在 DATA_FILES 里加一行即可。

const DATA_FILES = ["data/tombs.geojson", "data/sites.geojson"];
const EVENTS_FILE = "data/events.json";
const PEOPLE_FILE = "data/people.json";
const ALIASES_FILE = "data/event_aliases.json";
const YEAR_MIN = 184;
const YEAR_MAX = 280;

const TIER_NAMES = { 1: "核心", 2: "区域核心" };
const POPUP_OPTS = { maxWidth: 500 };
const SITE_POPUP_OPTS = { maxWidth: 500, autoPan: false };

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

const map = L.map("map", { zoomControl: true, minZoom: 4 }).setView([34.5, 110.5], 5);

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
osm.addTo(map);
L.control.layers({ "OpenStreetMap 德版": osm, "OpenStreetMap 日版": osmJp, "浅色底图": light }, null, { position: "topright" }).addTo(map);

const resetViewControl = L.control({ position: "topleft" });
resetViewControl.onAdd = () => {
  const div = L.DomUtil.create("div", "leaflet-bar leaflet-control-reset-view");
  const btn = L.DomUtil.create("button", "", div);
  btn.type = "button";
  btn.title = "复位视野";
  btn.setAttribute("aria-label", "复位视野");
  btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  L.DomEvent.disableClickPropagation(div);
  L.DomEvent.on(btn, "click", () => fitToVisible());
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

function scrollMenuToActive(menu) {
  const el = menu.querySelector(".people-option.active");
  if (!el) return;
  const top = el.getBoundingClientRect().top - menu.getBoundingClientRect().top + menu.scrollTop;
  menu.scrollTop = Math.max(0, top - (menu.clientHeight - el.offsetHeight) / 2);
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
    return `<figure class="popup-media-fig">
      <img class="popup-media" src="${esc(m.url)}" alt="${esc(alt)}" loading="lazy">
      <figcaption class="popup-media-meta">${cap}${esc(m.credit)} · ${lic}</figcaption>
    </figure>`;
  }).join("");
  return `<div class="popup-media-list">${figs}</div>`;
}

function popupHtml(f) {
  const p = f.properties;
  const tier = Number(p.tier) || 2;
  const badges = [
    `<span class="badge tier${tier}">${TIER_NAMES[tier] ?? esc(tier)}</span>`,
    p.category ? `<span class="badge">${esc(p.category)}</span>` : "",
    p.entity_nature ? `<span class="badge">${esc(p.entity_nature)}</span>` : "",
    p.evidence_level ? `<span class="badge">${esc(p.evidence_level)}</span>` : "",
    isApprox(p) ? `<span class="badge approx">示意点</span>` : "",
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
    ? `<div class="src-block"><b>出处</b><ul>${p.sources.map((s) =>
        `<li>${esc(s.text)}${s.note ? ` <span class="src-note">（${esc(s.note)}）</span>` : ""}</li>`
      ).join("")}</ul></div>`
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
    disputes = `<details><summary>争议并列（${p.disputes.length}）</summary>${items}</details>`;
  }

  return `
  <div class="popup">
    <h3>${esc(p.name)}</h3>
    ${mediaHtml(f)}
    ${p.aliases ? `<div class="aliases">又名 ${list(p.aliases)}</div>` : ""}
    <div class="badges">${badges}</div>
    ${loc ? `<div class="loc">${loc}</div>` : ""}
    ${p.summary ? `<div class="summary">${esc(p.summary)}</div>` : ""}
    ${people || events ? `<div class="people">${people ? `<b>相关人物</b>${people}<br>` : ""}${events ? `<b>相关事件</b>${events}` : ""}</div>` : ""}
    <div class="facts">${facts}</div>
    ${sources}
    ${disputes}
    <div class="popup-feedback"><button type="button" class="popup-copy-link" data-copy-link="${esc(p.id)}" aria-live="polite">复制链接</button><span class="popup-feedback-sep"> · </span><a href="${issueUrl(p)}" target="_blank" rel="noopener">发现错误或要补充来源？点此纠错 ↗</a></div>
  </div>`;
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
const markers = L.layerGroup().addTo(map);
const themeMarkers = L.layerGroup();
let themeMode = false;
let factionFilter = "all";
let tierFilter = "all";
let popupOpen = false;
let themeRenderPending = false;
let timelineYear = null;
let activeEventId = null;
let eventsData = [];
let peopleData = [];
const peopleByName = new Map();
const eventIdByName = new Map();
const eventIdByAlias = new Map();
let activePerson = null;
let activePersonSites = null;

function renderMarkers() {
  markers.clearLayers();
  themeMarkers.clearLayers();

  if (themeMode) {
    if (map.hasLayer(markers)) map.removeLayer(markers);
    if (!map.hasLayer(themeMarkers)) themeMarkers.addTo(map);
    renderThemeMarkers();
    return;
  }

  if (map.hasLayer(themeMarkers)) map.removeLayer(themeMarkers);
  if (!map.hasLayer(markers)) markers.addTo(map);
  allFeatures.forEach(({ feature, layer }) => {
    if (layer._visible) markers.addLayer(layer);
  });
  applyActivePin();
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
      return `<li><button type="button" class="cluster-item" data-id="${esc(p.id)}">
        <span class="dot ${factionOf(p)}"></span>
        <span class="cluster-item-name">${esc(p.name)}</span>
        <span class="badge tier${tier}">${TIER_NAMES[tier] ?? esc(tier)}</span>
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
  document.querySelectorAll(".tomb-pin.active, .site-pin.active").forEach((el) => el.classList.remove("active"));
  if (!activeId) return;
  const item = allFeatures.find((it) => it.feature.properties.id === activeId);
  const themeEl = item?.themeLayer?.getElement()?.querySelector(".tomb-pin");
  if (themeEl) themeEl.classList.add("active");
  const siteEl = item?.layer?.getElement()?.querySelector(".site-pin");
  if (siteEl) siteEl.classList.add("active");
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
}

function hoverItemOnMap(id) {
  document.querySelectorAll(".leaflet-marker-icon.list-hover").forEach((el) => el.classList.remove("list-hover"));
  if (!id) return;
  const item = allFeatures.find((it) => it.feature.properties.id === id);
  if (!item) return;
  const el = themeMode ? item.themeLayer?.getElement() : item.layer.getElement();
  if (el) el.classList.add("list-hover");
}

function makeMarker(f) {
  const p = f.properties;
  const tier = Number(p.tier) || 2;
  const approx = isApprox(p);
  const size = tier === 1 ? 20 : 14;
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
const viewLinks = [...document.querySelectorAll(".view-switch a")];
let activeId = null;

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
    || (themeMode && factionFilter !== "all") || activePerson || timelineYear !== null);
}

function applyFilter() {
  const filters = currentFilters();
  searchClearEl.hidden = !searchEl.value;
  listResetEl.hidden = !hasActiveFilters();
  clearMapHover();
  let shown = 0;
  allFeatures.forEach((item) => {
    item.layer._visible = matches(item, filters);
    if (item.layer._visible) shown++;
  });
  renderMarkers();
  renderList(filters);
  const { province } = filters;
  const scopeTotal = allFeatures.filter((it) =>
    (!themeMode || it.isTomb) && (!province || it.feature.properties.province === province)
      && (!activePerson || activePersonSites.has(it.feature.properties.id))
  ).length;
  const yearPrefix = timelineYear !== null ? `公元 ${timelineYear} 年 · ` : "";
  const personPrefix = activePerson ? `${activePerson} · ` : "";
  const prefix = province ? `${province} · ` : "";
  metaEl.textContent = themeMode
    ? `${yearPrefix}${personPrefix}${prefix}显示 ${shown} / ${scopeTotal} 座名人墓`
    : `${yearPrefix}${personPrefix}${prefix}显示 ${shown} / ${scopeTotal} 个点位`;
  if (themeMode) {
    renderThemeMeta();
    updateStats();
  }
}

function listItemHtml({ feature }) {
  const p = feature.properties;
  const tier = Number(p.tier) || 2;
  const faction = factionOf(p);
  const dot = themeMode
    ? `<span class="dot ${faction}"></span>`
    : `<span class="dot t${tier}"></span>`;
  const badge = themeMode
    ? `<span class="badge tier${tier}">${TIER_NAMES[tier] || ""}</span>`
    : `<span class="badge">${esc(p.category || "")}</span>`;
  const sub = themeMode
    ? [p.year, [p.province, p.city].filter(Boolean).join(" · "), (p.related_people || []).join("、")]
        .filter(Boolean).join(" · ")
    : `${[p.province, p.city].filter(Boolean).join(" · ")}${p.related_people ? " · " + p.related_people.join("、") : ""}`;
  const subHtml = `${esc(sub)}${isApprox(p) ? ` <span class="approx-tag">示意点</span>` : ""}`;
  return `
    <li data-id="${esc(p.id)}" tabindex="-1" role="button" class="${p.id === activeId ? "active" : ""}">
      <div class="item-head">
        ${dot}
        <span class="item-name">${esc(p.name)}</span>
        ${badge}
      </div>
      <div class="item-sub">${subHtml}</div>
    </li>`;
}

function emptyStateHtml(filters) {
  let text = "无匹配点位";
  if (!filters.q) {
    if (timelineYear !== null) text = "该年无点位";
    else if (activePerson) text = "该人物无点位";
  }
  return `<li class="list-empty"><span class="list-empty-text">${text}</span><button type="button" class="list-empty-reset" data-reset-filters>清除筛选</button></li>`;
}

function renderList(filters) {
  const items = allFeatures.filter((item) => item.layer._visible);
  if (!items.length) {
    listEl.innerHTML = emptyStateHtml(filters);
    return;
  }

  if (themeMode) {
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
    const order = ["wei", "shu", "wu", "other"];
    const groups = new Map(order.map((f) => [f, []]));
    items.forEach((it) => groups.get(factionOf(it.feature.properties)).push(it));
    listEl.innerHTML = order.filter((f) => groups.get(f).length).map((f) => `
      <li class="list-group-head ${f}" role="presentation">
        <span class="group-bar"></span>${FACTION_NAMES[f]}
        <span class="group-count">${groups.get(f).length} 座</span>
      </li>
      ${groups.get(f).map(listItemHtml).join("")}
    `).join("");
    syncListTabStop();
    return;
  }

  // 全域舆图：点位一律按名称字母序（中文用 zh 拼音排序），不随级别或人物线改变
  items.sort((a, b) => String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh"));
  listEl.innerHTML = items.map(listItemHtml).join("");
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
  if (target) target.scrollIntoView({ block: "nearest" });
}

// 弹窗打开后把「弹窗 + 点位」整体居中：按弹窗实际外框与视口中心的偏移平移地图
function centerMapForPopup({ animate = false, duration = 0.25 } = {}) {
  const popupEl = map.getContainer().querySelector(".leaflet-popup");
  if (!popupEl) return;
  const mr = map.getContainer().getBoundingClientRect();
  const pr = popupEl.getBoundingClientRect();
  const dx = (mr.left + mr.right) / 2 - (pr.left + pr.right) / 2;
  const dy = (mr.top + mr.bottom) / 2 - (pr.top + pr.bottom) / 2;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  const zoom = map.getZoom();
  const cw = map.project(map.getCenter(), zoom);
  const target = map.unproject(L.point(cw.x - dx, cw.y - dy), zoom);
  map.panTo(target, { animate, duration });
}

function focusOn(item) {
  const p = item.feature.properties;
  const targetZoom = themeMode ? Math.max(map.getZoom(), 12) : Math.max(map.getZoom(), 8);
  const reveal = () => {
    if (themeMode) renderThemeMarkers();
    const layer = themeMode ? item.themeLayer : item.layer;
    if (layer) layer.openPopup();
    applyActivePin();
  };
  map.closePopup();
  const already = map.getZoom() === targetZoom && map.getCenter().distanceTo([p.lat, p.lng]) < 1;
  if (!already && canAnimate()) {
    map.once("moveend", reveal);
    map.flyTo([p.lat, p.lng], targetZoom, { duration: 0.6 });
  } else {
    map.setView([p.lat, p.lng], targetZoom, { animate: false });
    reveal();
  }
}

listEl.addEventListener("click", (e) => {
  if (e.target.closest("button[data-reset-filters]")) {
    resetAllFilters();
    return;
  }
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  const item = allFeatures.find((it) => it.feature.properties.id === li.dataset.id);
  if (!item) return;
  setActiveList(li.dataset.id);
  applyActivePin();
  focusOn(item);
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
listEl.addEventListener("mouseover", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li || li.contains(e.relatedTarget)) return;
  hoverItemOnMap(li.dataset.id);
});
listEl.addEventListener("mouseout", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li || li.contains(e.relatedTarget)) return;
  hoverItemOnMap(null);
});
listResetEl.addEventListener("click", () => resetAllFilters());

map.on("popupopen", (e) => {
  popupOpen = true;
  if (activePanel) setActivePanel(null);
  const item = allFeatures.find((it) => it.layer.getPopup() === e.popup || it.themeLayer?.getPopup() === e.popup);
  if (item) {
    setActiveList(item.feature.properties.id);
    applyActivePin();
    const p = item.feature.properties;
    centerMapForPopup({ animate: canAnimate() });
  }
});

map.on("popupclose", () => {
  popupOpen = false;
  if (themeMode) scheduleThemeRender();
});

// 写地址栏时保留 history.state（?site= 手动选中标记靠它跨刷新区分，见启动段）
function replaceUrl(url, extraState = null) {
  const prev = history.state && typeof history.state === "object" ? history.state : {};
  history.replaceState(extraState ? { ...prev, ...extraState } : prev, "", url);
}

function syncProvinceUrl() {
  const url = new URL(location.href);
  if (provinceEl.value) url.searchParams.set("province", provinceEl.value);
  else url.searchParams.delete("province");
  replaceUrl(url);
}

function syncSiteUrl() {
  const url = new URL(location.href);
  if (activeId) url.searchParams.set("site", activeId);
  else url.searchParams.delete("site");
  replaceUrl(url, activeId ? { sitePicked: true } : null);
}

searchEl.addEventListener("input", applyFilter);
searchEl.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !searchEl.value) return;
  e.preventDefault();
  searchEl.value = "";
  applyFilter();
  searchEl.focus();
});
searchClearEl.addEventListener("click", () => {
  searchEl.value = "";
  applyFilter();
  searchEl.focus();
});
categoryEl.addEventListener("change", applyFilter);
provinceEl.addEventListener("change", () => {
  syncProvinceUrl();
  map.closePopup();
  applyFilter();
  fitToVisible();
});
const tierFilterEl = document.getElementById("tier-filter");
function updateTierButtons() {
  tierFilterEl.querySelectorAll("button[data-tier]").forEach((btn) => {
    const on = btn.dataset.tier === tierFilter;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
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

map.on("resize", scheduleThemeRender);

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

function renderThemeMeta() {
  const { tombs, counts, tiers } = tombStats();
  const prefix = provinceEl.value ? `${provinceEl.value} · ` : "";
  themeMetaEl.textContent = `${prefix}${tombs.length} 座 · 核心 ${tiers[1] || 0} · 区域核心 ${tiers[2] || 0}`;
  factionEl.querySelectorAll("button[data-faction]").forEach((btn) => {
    const f = btn.dataset.faction;
    const b = btn.querySelector("b");
    if (b) b.textContent = f === "all" ? counts.all : (counts[f] ?? 0);
  });
}

function updateFactionChips() {
  factionEl.querySelectorAll("button[data-faction]").forEach((btn) => {
    const active = btn.dataset.faction === factionFilter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function updateStats() {
  if (!themeMode) {
    statsEl.textContent = `v0.3 · ${allFeatures.length} 个点位 · 数据持续核实中`;
    return;
  }
  const { tombs, counts } = tombStats();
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
function fitToVisible({ maxZoom = 7 } = {}) {
  const visible = allFeatures.filter((it) => it.layer._visible);
  if (!visible.length) return;
  const bounds = L.latLngBounds(visible.map((it) => [it.feature.properties.lat, it.feature.properties.lng]));
  if (bounds.isValid()) {
    map.invalidateSize();
    map.fitBounds(bounds, { padding: themeMode ? [36, 36] : [24, 24], maxZoom, animate: canAnimate(), duration: 0.5 });
  }
}

function setThemeMode(on, { fit = true } = {}) {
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
  if (fit) fitToVisible();
  updateStats();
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

// ---------- 侧栏宽度 / 收起 ----------
const sidebarEl = document.getElementById("sidebar");
const sidebarResizerEl = document.getElementById("sidebar-resizer");
const sidebarToggleEl = document.getElementById("sidebar-toggle");
const SIDEBAR_KEY = "sanguo-atlas:sidebar-width";
const SIDEBAR_COLLAPSED_KEY = "sanguo-atlas:sidebar-collapsed";
const SIDEBAR_MIN = 240;
const SIDEBAR_MAX = 620;
const SIDEBAR_DEFAULT = 320;
const narrowLayout = () => window.matchMedia("(max-width: 760px)").matches;

function storeLocal(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

function setSidebarWidth(width, { persist = false } = {}) {
  const w = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, Math.round(width)));
  document.documentElement.style.setProperty("--sidebar-w", `${w}px`);
  sidebarResizerEl.setAttribute("aria-valuenow", String(w));
  if (persist) storeLocal(SIDEBAR_KEY, String(w));
  map.invalidateSize();
  return w;
}

function setSidebarCollapsed(collapsed, { persist = true } = {}) {
  document.body.classList.toggle("sidebar-collapsed", collapsed);
  sidebarToggleEl.setAttribute("aria-expanded", collapsed ? "false" : "true");
  const label = collapsed ? "展开侧栏" : "收起侧栏";
  sidebarToggleEl.title = label;
  sidebarToggleEl.setAttribute("aria-label", label);
  if (persist) storeLocal(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
}

let sidebarDrag = null;
sidebarResizerEl.addEventListener("pointerdown", (e) => {
  if (narrowLayout()) return;
  e.preventDefault();
  sidebarDrag = { x: e.clientX, w: sidebarEl.getBoundingClientRect().width };
  document.body.classList.add("resizing-sidebar");
  try { sidebarResizerEl.setPointerCapture(e.pointerId); } catch {}
});
sidebarResizerEl.addEventListener("pointermove", (e) => {
  if (sidebarDrag) setSidebarWidth(sidebarDrag.w + (e.clientX - sidebarDrag.x));
});
function endSidebarDrag() {
  if (!sidebarDrag) return;
  sidebarDrag = null;
  document.body.classList.remove("resizing-sidebar");
  storeLocal(SIDEBAR_KEY, String(Math.round(sidebarEl.getBoundingClientRect().width)));
}
sidebarResizerEl.addEventListener("pointerup", endSidebarDrag);
sidebarResizerEl.addEventListener("pointercancel", endSidebarDrag);
sidebarResizerEl.addEventListener("dblclick", () => setSidebarWidth(SIDEBAR_DEFAULT, { persist: true }));
sidebarResizerEl.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home") return;
  e.preventDefault();
  const cur = sidebarEl.getBoundingClientRect().width;
  const next = e.key === "Home" ? SIDEBAR_DEFAULT : cur + (e.key === "ArrowRight" ? 16 : -16);
  setSidebarWidth(next, { persist: true });
});
sidebarToggleEl.addEventListener("click", () => {
  setSidebarCollapsed(!document.body.classList.contains("sidebar-collapsed"));
});

(() => {
  let stored = NaN;
  try { stored = Number(localStorage.getItem(SIDEBAR_KEY)); } catch {}
  if (Number.isFinite(stored) && stored >= SIDEBAR_MIN) {
    const w = Math.min(SIDEBAR_MAX, Math.round(stored));
    document.documentElement.style.setProperty("--sidebar-w", `${w}px`);
    sidebarResizerEl.setAttribute("aria-valuenow", String(w));
  } else {
    sidebarResizerEl.setAttribute("aria-valuenow", String(SIDEBAR_DEFAULT));
  }
  try {
    if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1") setSidebarCollapsed(true, { persist: false });
  } catch {}
})();

// ---------- 右下角图例收起 / 展开 ----------
const LEGEND_COLLAPSED_KEY = "sanguo-atlas:legend-collapsed";
const legendEls = ["legend", "theme-legend"].map((id) => document.getElementById(id));
function setLegendCollapsed(collapsed, { persist = true } = {}) {
  for (const el of legendEls) {
    el.classList.toggle("collapsed", collapsed);
    const btn = el.querySelector(".legend-toggle");
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    const label = collapsed ? "展开图例" : "收起图例";
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }
  if (persist) storeLocal(LEGEND_COLLAPSED_KEY, collapsed ? "1" : "0");
}
for (const el of legendEls) {
  el.querySelector(".legend-toggle").addEventListener("click", () => {
    setLegendCollapsed(!el.classList.contains("collapsed"));
  });
}
try {
  if (localStorage.getItem(LEGEND_COLLAPSED_KEY) === "1") setLegendCollapsed(true, { persist: false });
} catch {}

// ---------- 省份 / 类别下拉（可见层同人物线，隐藏原生 select 作状态源） ----------
function setupPicker({ root, select, input, clear, chevron, menu, emptyText, onOptionHover }) {
  const state = { open: false, kb: -1 };
  const rows = () => [...select.options].map((o, i) => {
    const m = /\((\d+)\)\s*$/.exec(o.textContent);
    return { value: o.value, name: i === 0 ? o.textContent : o.value, count: m ? Number(m[1]) : null };
  });
  const renderMenu = () => {
    const q = input.value.trim().toLowerCase();
    const filtering = q && q !== (select.value || "").toLowerCase();
    const list = rows().filter((r) => !filtering || r.name.toLowerCase().includes(q));
    menu.innerHTML = list.length
      ? list.map((r, i) => `<button type="button" class="people-option${r.value && r.value === select.value ? " active" : ""}${i === state.kb ? " kb" : ""}" data-value="${esc(r.value)}" role="option" aria-selected="${r.value === select.value}"><span class="po-name">${esc(r.name)}</span>${r.count != null ? `<span class="po-count">${r.count} 个点位</span>` : ""}</button>`).join("")
      : `<div class="people-empty">${esc(emptyText)}</div>`;
  };
  const sync = () => {
    input.value = select.value || "";
    clear.hidden = !select.value;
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
    if (select.value !== v) {
      select.value = v;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    sync();
    setOpen(false);
  };
  root.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  select.addEventListener("change", () => { sync(); if (state.open) renderMenu(); });
  input.addEventListener("focus", () => { if (!state.open) setOpen(true); if (select.value && input.value === select.value) input.select(); });
  input.addEventListener("mousedown", () => { state.openAtDown = state.open; });
  input.addEventListener("click", () => {
    const wasOpen = state.openAtDown;
    state.openAtDown = false;
    if (wasOpen) { setOpen(false); input.blur(); return; }
    if (!state.open) setOpen(true);
    if (select.value && input.value === select.value) input.select();
  });
  input.addEventListener("input", () => { if (!state.open) setOpen(true); else { state.kb = -1; renderMenu(); onOptionHover?.(null); } });
  input.addEventListener("change", () => {
    const v = input.value.trim();
    if (!v) { if (select.value) choose(""); return; }
    const hit = rows().find((r) => r.value && r.value === v);
    if (hit) { if (select.value !== hit.value) choose(hit.value); else { sync(); setOpen(false); } }
    else input.value = select.value || "";
  });
  chevron.addEventListener("click", () => {
    const open = !state.open;
    setOpen(open);
    if (open) { input.focus(); if (select.value && input.value === select.value) input.select(); }
    else input.blur();
  });
  clear.addEventListener("click", () => { choose(""); input.blur(); });
  menu.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-value]");
    if (btn) { choose(btn.dataset.value); input.blur(); }
  });
  if (onOptionHover) {
    menu.addEventListener("mouseover", (e) => {
      const btn = e.target.closest("button[data-value]");
      if (btn) onOptionHover(btn.dataset.value || null);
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
    if (state.open && kb) choose(kb.dataset.value);
    else input.dispatchEvent(new Event("change"));
  });
  document.addEventListener("click", (e) => { if (state.open && !root.contains(e.target)) setOpen(false); });
  sync();
  return { refresh: () => { sync(); if (state.open) renderMenu(); } };
}

const provincePicker = setupPicker({
  root: document.getElementById("province-picker"),
  select: provinceEl,
  input: document.getElementById("province-display"),
  clear: document.getElementById("province-clear"),
  chevron: document.getElementById("province-chevron"),
  menu: document.getElementById("province-list"),
  emptyText: "无匹配省份",
  onOptionHover: (value) => hoverProvinceOnMap(value),
});
const categoryPicker = setupPicker({
  root: document.getElementById("category-picker"),
  select: categoryEl,
  input: document.getElementById("category-display"),
  clear: document.getElementById("category-clear"),
  chevron: document.getElementById("category-chevron"),
  menu: document.getElementById("category-list"),
  emptyText: "无匹配类别",
});

// ---------- 时间轴 ----------
const timelineEl = document.getElementById("timeline");
const sliderEl = document.getElementById("year-slider");
const yearLabelEl = document.getElementById("year-label");
const yearResetEl = document.getElementById("year-reset");
const ticksEl = document.getElementById("timeline-ticks");
const timelineEventsEl = document.getElementById("timeline-events");
const timelineToggleEl = document.getElementById("timeline-toggle");
const timelineCloseEl = document.getElementById("timeline-close");
const eventsCapsuleEl = document.getElementById("events-capsule");
const eventsCapsuleValueEl = document.getElementById("events-capsule-value");
const eventResetEl = document.getElementById("event-reset");
const eventsPanelCloseEl = document.getElementById("events-panel-close");
const capsuleValueEl = document.getElementById("capsule-value");
let activePanel = null; // "timeline" | "events" | null：底部同一时刻只开一块面板

function setActivePanel(panel) {
  activePanel = panel;
  timelineEl.classList.toggle("open", panel === "timeline");
  timelineEl.classList.toggle("events-open", panel === "events");
  timelineToggleEl.setAttribute("aria-expanded", panel === "timeline" ? "true" : "false");
  eventsCapsuleEl.setAttribute("aria-expanded", panel === "events" ? "true" : "false");
  if (panel && popupOpen) map.closePopup();
  if (panel === "events") {
    renderEventLine();
    scrollActiveEventIntoView();
  }
}
timelineToggleEl.addEventListener("click", () => setActivePanel(activePanel === "timeline" ? null : "timeline"));
timelineCloseEl.addEventListener("click", () => setActivePanel(null));
eventsCapsuleEl.addEventListener("click", () => setActivePanel(activePanel === "events" ? null : "events"));
eventsPanelCloseEl.addEventListener("click", () => setActivePanel(null));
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
    const item = allFeatures.find((it) => it.feature.properties.id === sid);
    const name = item ? item.feature.properties.name : sid;
    return `<button type="button" class="tl-site" data-site="${esc(sid)}">${esc(name)}</button>`;
  }).join("");
  const sources = (ev.sources || []).map((s) =>
    `<li>${esc(s.text)}${s.note ? ` <span class="src-note">（${esc(s.note)}）</span>` : ""}</li>`
  ).join("");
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

function syncEventsCapsule() {
  const ev = activeEventId ? eventsData.find((e) => e.event_id === activeEventId) : null;
  eventsCapsuleValueEl.textContent = ev ? ev.name : `${eventsData.length} 条`;
  timelineEl.classList.toggle("event-active", !!ev);
  eventResetEl.hidden = !ev;
}

function clearActiveEvent() {
  if (!activeEventId) return;
  // 事件与年份一起清：事件卡挂在年份上，年份被清时事件本就随之清掉，两边保持对称
  setTimelineYear(null, { fit: true });
  if (activePanel === "events") renderEventLine();
}

function syncTimelineState() {
  const count = timelineYear === null ? 0 : eventsForYear(timelineYear).length;
  yearLabelEl.textContent = timelineYear === null ? "全部年代" : `公元 ${timelineYear} 年`;
  capsuleValueEl.textContent = timelineYear === null
    ? "全部年代"
    : `公元 ${timelineYear} 年${count ? ` · ${count} 个事件` : ""}`;
  yearResetEl.hidden = timelineYear === null;
  timelineEl.classList.toggle("active", timelineYear !== null);
  ticksEl.querySelectorAll(".timeline-tick").forEach((btn) => {
    btn.classList.toggle("active", timelineYear !== null && Number(btn.dataset.year) === timelineYear);
  });
  if (timelineYear !== null) sliderEl.value = String(timelineYear);
  else sliderEl.value = String(YEAR_MIN);
  sliderEl.setAttribute("aria-valuetext", timelineYear === null ? "全部年代" : `公元 ${timelineYear} 年`);
  syncEventsCapsule();
  renderYearEvents();
}

function syncYearUrl() {
  const url = new URL(location.href);
  if (timelineYear !== null) url.searchParams.set("year", String(timelineYear));
  else url.searchParams.delete("year");
  if (activeEventId) url.searchParams.set("event", activeEventId);
  else url.searchParams.delete("event");
  replaceUrl(url);
}

function setTimelineYear(year, { fit = false } = {}) {
  pendingSliderYear = null;
  timelineYear = year;
  activeEventId = null;
  syncTimelineState();
  syncYearUrl();
  applyFilter();
  if (fit) fitToVisible();
}

function focusSiteById(sid) {
  const item = allFeatures.find((it) => it.feature.properties.id === sid);
  if (!item) return;
  activeId = sid;
  if (item.layer._visible) {
    focusOn(item);
  } else {
    const p = item.feature.properties;
    const zoom = Math.max(map.getZoom(), 8);
    const open = () => {
      map.openPopup(popupHtml(item.feature), [p.lat, p.lng], SITE_POPUP_OPTS);
      centerMapForPopup({ animate: canAnimate() });
      applyActivePin();
    };
    map.closePopup();
    if (canAnimate()) {
      map.once("moveend", open);
      map.flyTo([p.lat, p.lng], zoom, { duration: 0.6 });
    } else {
      map.setView([p.lat, p.lng], zoom, { animate: false });
      open();
    }
  }
  setActiveList(sid);
}

function resetAllFilters() {
  searchEl.value = "";
  provinceEl.value = "";
  categoryEl.value = "";
  tierFilter = "all";
  factionFilter = "all";
  activePerson = null;
  activePersonSites = null;
  timelineYear = null;
  activeEventId = null;
  personSearchEl.value = "";
  setPeopleMenuOpen(false);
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
  syncEventsCapsule();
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
const eventsLineCountEl = document.getElementById("events-line-count");
const eventsLineListEl = document.getElementById("events-line-list");
let peopleMenuOpen = false;
let peopleMenuAtDown = false;
let peopleMenuKb = -1;

function renderPeopleMenu() {
  const q = personSearchEl.value.trim().toLowerCase();
  const filtering = q && q !== (activePerson || "").toLowerCase();
  const sorted = peopleData.slice().sort((a, b) => a.name.localeCompare(b.name, "zh"));
  const rows = filtering ? sorted.filter((p) => p.name.toLowerCase().includes(q)) : sorted;
  peopleListEl.innerHTML = rows.length
    ? rows.map((p, i) => `<button type="button" class="people-option${p.name === activePerson ? " active" : ""}${i === peopleMenuKb ? " kb" : ""}" data-person="${esc(p.name)}" role="option" aria-selected="${p.name === activePerson}"><span class="po-name">${esc(p.name)}</span><span class="po-count">${p.count} 个点位</span></button>`).join("")
    : `<div class="people-empty">无匹配人物</div>`;
}

function setPeopleMenuOpen(open) {
  peopleMenuOpen = open;
  peopleListEl.hidden = !open;
  personSearchEl.setAttribute("aria-expanded", open ? "true" : "false");
  personChevronEl.setAttribute("aria-expanded", open ? "true" : "false");
  personPickerEl.classList.toggle("open", open);
  if (open) {
    peopleMenuKb = -1;
    renderPeopleMenu();
    scrollMenuToActive(peopleListEl);
  }
}

function renderPeopleControls() {
  renderPeopleMenu();
  eventsLineCountEl.textContent = String(eventsData.length);
}

function syncPersonUrl() {
  const url = new URL(location.href);
  if (activePerson) url.searchParams.set("person", activePerson);
  else url.searchParams.delete("person");
  replaceUrl(url);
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

function selectPerson(name, { fit = true } = {}) {
  if (name && !peopleByName.has(name)) name = null;
  activePerson = name || null;
  activePersonSites = activePerson ? new Set(peopleByName.get(activePerson).site_ids) : null;
  personSearchEl.value = activePerson || "";
  setPeopleMenuOpen(false);
  syncPersonUrl();
  syncPersonUi();
  updateProvinceOptions();
  map.closePopup();
  applyFilter();
  if (fit) fitToVisible();
}

function renderEventLine() {
  eventsLineListEl.innerHTML = eventsData.map((ev) =>
    `<button type="button" class="el-row${ev.event_id === activeEventId ? " active" : ""}" data-event-open="${esc(ev.event_id)}"><span class="el-year">${ev.year}</span><span class="el-name">${esc(ev.name)}</span></button>`
  ).join("");
}

function scrollActiveEventIntoView() {
  const row = eventsLineListEl.querySelector(".el-row.active");
  if (!row) return;
  const top = row.getBoundingClientRect().top - eventsLineListEl.getBoundingClientRect().top + eventsLineListEl.scrollTop;
  eventsLineListEl.scrollTop = Math.max(0, top - (eventsLineListEl.clientHeight - row.offsetHeight) / 2);
}

function openEventById(evId, { fit = true } = {}) {
  const ev = eventsData.find((e) => e.event_id === evId);
  if (!ev || !(ev.year >= YEAR_MIN && ev.year <= YEAR_MAX)) return;
  map.closePopup();
  timelineYear = ev.year;
  activeEventId = ev.event_id;
  syncTimelineState();
  setActivePanel("timeline");
  syncYearUrl();
  applyFilter();
  if (fit) fitToVisible();
}

// 下拉按钮 mousedown 不让输入框失焦，避免 input 的 change 抢在 click 前回退输入值
personPickerEl.addEventListener("mousedown", (e) => {
  if (e.target.closest("button")) e.preventDefault();
});
personSearchEl.addEventListener("change", () => {
  const value = personSearchEl.value.trim();
  if (!value) {
    if (activePerson) selectPerson(null);
    return;
  }
  if (peopleByName.has(value)) {
    if (value !== activePerson) selectPerson(value);
    else setPeopleMenuOpen(false);
  } else {
    personSearchEl.value = activePerson || "";
  }
});
function focusPeopleInput() {
  personSearchEl.focus();
  if (activePerson && personSearchEl.value === activePerson) personSearchEl.select();
}
personSearchEl.addEventListener("focus", () => {
  if (!peopleMenuOpen) setPeopleMenuOpen(true);
  if (activePerson && personSearchEl.value === activePerson) personSearchEl.select();
});
personSearchEl.addEventListener("mousedown", () => { peopleMenuAtDown = peopleMenuOpen; });
personSearchEl.addEventListener("click", () => {
  const wasOpen = peopleMenuAtDown;
  peopleMenuAtDown = false;
  if (wasOpen) {
    setPeopleMenuOpen(false);
    personSearchEl.blur();
    return;
  }
  if (!peopleMenuOpen) setPeopleMenuOpen(true);
  if (activePerson && personSearchEl.value === activePerson) personSearchEl.select();
});
personSearchEl.addEventListener("input", () => {
  if (!peopleMenuOpen) setPeopleMenuOpen(true);
  else {
    peopleMenuKb = -1;
    renderPeopleMenu();
  }
});
personChevronEl.addEventListener("click", () => {
  const open = !peopleMenuOpen;
  setPeopleMenuOpen(open);
  if (open) focusPeopleInput();
  else personSearchEl.blur();
});
peopleListEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-person]");
  if (btn) { selectPerson(btn.dataset.person); personSearchEl.blur(); }
});
personSearchEl.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (!peopleMenuOpen) setPeopleMenuOpen(true);
    const opts = [...peopleListEl.querySelectorAll(".people-option")];
    if (!opts.length) return;
    peopleMenuKb = (peopleMenuKb + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
    renderPeopleMenu();
    const kb = peopleListEl.querySelector(".people-option.kb");
    if (kb) kb.scrollIntoView({ block: "nearest" });
    return;
  }
  if (e.key === "Escape") {
    setPeopleMenuOpen(false);
    personSearchEl.blur();
    return;
  }
  if (e.key !== "Enter") return;
  e.preventDefault();
  const kb = peopleListEl.querySelector(".people-option.kb");
  if (peopleMenuOpen && kb) selectPerson(kb.dataset.person);
  else personSearchEl.dispatchEvent(new Event("change"));
});
document.addEventListener("click", (e) => {
  if (peopleMenuOpen && !personPickerEl.contains(e.target)) setPeopleMenuOpen(false);
});
personResetEl.addEventListener("click", () => { selectPerson(null); personSearchEl.blur(); });
eventsLineListEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-event-open]");
  if (!btn) return;
  if (btn.dataset.eventOpen === activeEventId) clearActiveEvent();
  else openEventById(btn.dataset.eventOpen);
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
    const item = allFeatures.find((it) => it.feature.properties.id === clusterItem.dataset.id);
    if (item) {
      setActiveList(item.feature.properties.id);
      applyActivePin();
      focusOn(item);
    }
  }
});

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
        allFeatures.push({ feature: f, layer, themeLayer, isTomb });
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
    if (timelineYear !== null) setActivePanel("timeline");

    renderThemeMeta();
    updateFactionChips();
    const wantSite = params.get("site");
    const sitePicked = !!(history.state && history.state.sitePicked);
    const deepLink = !!(wantSite && !sitePicked && allFeatures.some((it) => it.feature.properties.id === wantSite));
    // 深链直达时跳过初始 fitBounds，避免与 flyTo 抢 moveend 导致弹窗居中失效
    setThemeMode(location.hash === "#tombs", { fit: !deepLink });
    if (deepLink) {
      focusSiteById(wantSite);
    } else if (wantSite) {
      // 手动点开过的点位刷新后不再自动展开，并清掉地址栏里的 ?site=
      const url = new URL(location.href);
      url.searchParams.delete("site");
      replaceUrl(url);
    }
    loading.classList.add("hidden");
  } catch (err) {
    loading.textContent = "数据加载失败：" + err.message;
  }
})();
