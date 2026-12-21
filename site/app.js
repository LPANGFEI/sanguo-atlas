// 三国遗迹舆图 · 前端
// 数据来源：仓库 data/ 目录（部署时随站点打包）。新增 GeoJSON 文件后在 DATA_FILES 里加一行即可。

const DATA_FILES = ["data/tombs.geojson", "data/sites.geojson"];
const EVENTS_FILE = "data/events.json";
const PEOPLE_FILE = "data/people.json";
const ALIASES_FILE = "data/event_aliases.json";
const YEAR_MIN = 184;
const YEAR_MAX = 280;
const HOT_PEOPLE = 8;

const TIER_COLORS = { 1: "#b23a2e", 2: "#c26a12" };
const TIER_NAMES = { 1: "一级", 2: "二级" };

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

// 默认底图走 OSM 德版（主站 tile.openstreetmap.org 在部分网络不可达）
const osm = L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
});
const light = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
  maxZoom: 16,
  attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — Esri, DeLorme, NAVTEQ',
});
osm.addTo(map);
L.control.layers({ "OpenStreetMap": osm, "浅色底图": light }, null, { position: "topright" }).addTo(map);

// ---------- 工具 ----------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function list(arr, sep = "、") {
  return Array.isArray(arr) && arr.length ? arr.map(esc).join(sep) : "";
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
    <div class="popup-feedback"><a href="${issueUrl(p)}" target="_blank" rel="noopener">发现错误或要补充来源？点此纠错 ↗</a></div>
  </div>`;
}

function issueUrl(p) {
  const base = "https://github.com/LPANGFEI/sanguo-atlas/issues/new";
  const title = "【纠错】" + (p.name || "");
  return `${base}?template=correction.yml&title=${encodeURIComponent(title)}`;
}

// ---------- 数据加载与渲染 ----------
const allFeatures = [];   // { feature, layer, themeLayer }
const markers = L.layerGroup().addTo(map);
const themeMarkers = L.layerGroup();
let themeMode = false;
let factionFilter = "all";
let popupOpen = false;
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
}

function renderThemeMarkers() {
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
    });
    marker.on("click", () => {
      const bounds = L.latLngBounds(c.latlngs);
      const ne = bounds.getNorthEast();
      const sw = bounds.getSouthWest();
      if (Math.abs(ne.lat - sw.lat) < 1e-6 && Math.abs(ne.lng - sw.lng) < 1e-6) {
        map.setView(center, Math.min(map.getZoom() + 2, 13), { animate: false });
      } else {
        map.fitBounds(bounds.pad(0.6), { maxZoom: 10, animate: false });
      }
    });
    themeMarkers.addLayer(marker);
  });

  applyActivePin();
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
  document.querySelectorAll(".tomb-pin.active").forEach((el) => el.classList.remove("active"));
  if (!activeId) return;
  const item = allFeatures.find((it) => it.feature.properties.id === activeId);
  const el = item?.themeLayer?.getElement()?.querySelector(".tomb-pin");
  if (el) el.classList.add("active");
}

function makeMarker(f) {
  const tier = Number(f.properties.tier) || 2;
  const color = TIER_COLORS[tier] || TIER_COLORS[2];
  const approx = isApprox(f.properties);
  return L.circleMarker([f.properties.lat, f.properties.lng], {
    radius: tier === 1 ? 9 : 7,
    color: "#171717",
    weight: approx ? 1.4 : 1.2,
    dashArray: approx ? "3 2" : null,
    fillColor: color,
    fillOpacity: approx ? 0.12 : 0.88,
  }).bindPopup(popupHtml(f), { maxWidth: 360 });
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
  }).bindPopup(popupHtml(f), { maxWidth: 360 });
}

// ---------- 侧栏 ----------
const listEl = document.getElementById("site-list");
const metaEl = document.getElementById("list-meta");
const searchEl = document.getElementById("search");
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
  const tiers = new Set(
    [...document.querySelectorAll("#tier-filter input:checked")].map((i) => Number(i.value))
  );
  return {
    tiers,
    category: categoryEl.value,
    province: provinceEl.value,
    q: searchEl.value.trim().toLowerCase(),
    year: timelineYear,
  };
}

function matches(item, { tiers, category, province, q }) {
  const p = item.feature.properties;
  if (activePerson && !activePersonSites.has(p.id)) return false;
  if (!yearVisible(p)) return false;
  if (province && p.province !== province) return false;
  if (themeMode) {
    if (!item.isTomb) return false;
    if (factionFilter !== "all" && factionOf(p) !== factionFilter) return false;
  } else {
    if (!tiers.has(Number(p.tier) || 2)) return false;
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

function applyFilter() {
  const filters = currentFilters();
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
    <li data-id="${esc(p.id)}" tabindex="0" role="button" class="${p.id === activeId ? "active" : ""}">
      <div class="item-head">
        ${dot}
        <span class="item-name">${esc(p.name)}</span>
        ${badge}
      </div>
      <div class="item-sub">${subHtml}</div>
    </li>`;
}

function renderList(filters) {
  const items = allFeatures.filter((item) => item.layer._visible);
  if (!items.length && (timelineYear !== null || activePerson)) {
    const emptyText = timelineYear !== null ? "该年无点位" : "该人物无点位";
    listEl.innerHTML = `<li class="list-empty" role="presentation">${emptyText}</li>`;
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
    return;
  }

  items.sort((a, b) => ((Number(a.feature.properties.tier) || 2) - (Number(b.feature.properties.tier) || 2))
    || String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh"));
  listEl.innerHTML = items.map(listItemHtml).join("");
}

function focusOn(item) {
  const p = item.feature.properties;
  const targetZoom = themeMode ? Math.max(map.getZoom(), 12) : Math.max(map.getZoom(), 8);
  map.closePopup();
  map.setView([p.lat, p.lng], targetZoom, { animate: false });
  if (themeMode) renderThemeMarkers();
  const layer = themeMode ? item.themeLayer : item.layer;
  if (layer) layer.openPopup();
  applyActivePin();
}

listEl.addEventListener("click", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  const item = allFeatures.find((it) => it.feature.properties.id === li.dataset.id);
  if (!item) return;
  activeId = li.dataset.id;
  focusOn(item);
  renderList(currentFilters());
});

listEl.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  e.preventDefault();
  li.click();
});

map.on("popupopen", (e) => {
  popupOpen = true;
  const item = allFeatures.find((it) => it.layer === e.layer || it.themeLayer === e.layer);
  if (item) {
    activeId = item.feature.properties.id;
    renderList(currentFilters());
    applyActivePin();
  }
});

map.on("popupclose", () => {
  popupOpen = false;
  if (themeMode) renderThemeMarkers();
});

function syncProvinceUrl() {
  const url = new URL(location.href);
  if (provinceEl.value) url.searchParams.set("province", provinceEl.value);
  else url.searchParams.delete("province");
  history.replaceState(null, "", url);
}

searchEl.addEventListener("input", applyFilter);
categoryEl.addEventListener("change", applyFilter);
provinceEl.addEventListener("change", () => {
  syncProvinceUrl();
  map.closePopup();
  applyFilter();
  fitToVisible();
});
document.querySelectorAll("#tier-filter input").forEach((i) => i.addEventListener("change", applyFilter));

factionEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-faction]");
  if (!btn) return;
  factionFilter = btn.dataset.faction;
  updateFactionChips();
  applyFilter();
  fitToVisible();
});

map.on("zoomend moveend", () => {
  if (themeMode && !popupOpen) renderThemeMarkers();
});

map.on("resize", () => {
  if (themeMode && !popupOpen) renderThemeMarkers();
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

function renderThemeMeta() {
  const { tombs, counts, tiers } = tombStats();
  const prefix = provinceEl.value ? `${provinceEl.value} · ` : "";
  themeMetaEl.textContent = `${prefix}${tombs.length} 座 · 一级 ${tiers[1] || 0} · 二级 ${tiers[2] || 0}`;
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
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "zh"));
  provinceEl.innerHTML = `<option value="">全部省份</option>` + options
    .map(([name, count]) => `<option value="${esc(name)}">${esc(name)} (${count})</option>`)
    .join("");
  provinceEl.value = current;
}

function fitToVisible() {
  const visible = allFeatures.filter((it) => it.layer._visible);
  if (!visible.length) return;
  const bounds = L.latLngBounds(visible.map((it) => [it.feature.properties.lat, it.feature.properties.lng]));
  if (bounds.isValid()) {
    map.invalidateSize();
    map.fitBounds(bounds, { padding: themeMode ? [36, 36] : [24, 24], animate: false });
  }
}

function setThemeMode(on, { fit = true } = {}) {
  themeMode = on;
  activeId = null;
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
    document.querySelectorAll("#tier-filter input").forEach((i) => { i.checked = true; });
    factionFilter = "all";
  }
  searchEl.placeholder = on
    ? "搜索墓主 / 名称 / 地点…"
    : "搜索名称 / 别名 / 人物 / 地点…";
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

// ---------- 时间轴 ----------
const timelineEl = document.getElementById("timeline");
const sliderEl = document.getElementById("year-slider");
const yearLabelEl = document.getElementById("year-label");
const yearResetEl = document.getElementById("year-reset");
const ticksEl = document.getElementById("timeline-ticks");
const timelineEventsEl = document.getElementById("timeline-events");

function eventsForYear(year) {
  return eventsData.filter((ev) => ev.year === year);
}

function renderTimelineTicks() {
  const years = [...new Set(eventsData.map((ev) => ev.year))].sort((a, b) => a - b);
  ticksEl.innerHTML = years.map((year) => {
    const evs = eventsForYear(year);
    const label = `公元 ${year} 年：${evs.map((ev) => ev.name).join("、")}`;
    const left = ((year - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * 100;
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

function syncTimelineState() {
  yearLabelEl.textContent = timelineYear === null ? "全部年代" : `公元 ${timelineYear} 年`;
  yearResetEl.hidden = timelineYear === null;
  timelineEl.classList.toggle("active", timelineYear !== null);
  if (timelineYear !== null) sliderEl.value = String(timelineYear);
  else sliderEl.value = String(YEAR_MIN);
  renderYearEvents();
}

function syncYearUrl() {
  const url = new URL(location.href);
  if (timelineYear !== null) url.searchParams.set("year", String(timelineYear));
  else url.searchParams.delete("year");
  if (activeEventId) url.searchParams.set("event", activeEventId);
  else url.searchParams.delete("event");
  history.replaceState(null, "", url);
}

function setTimelineYear(year, { fit = false } = {}) {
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
    map.closePopup();
    map.setView([p.lat, p.lng], Math.max(map.getZoom(), 8), { animate: false });
    map.openPopup(popupHtml(item.feature), [p.lat, p.lng], { maxWidth: 360 });
  }
  renderList(currentFilters());
}

sliderEl.addEventListener("input", () => {
  timelineYear = Number(sliderEl.value);
  activeEventId = null;
  syncTimelineState();
  syncYearUrl();
  applyFilter();
});
sliderEl.addEventListener("change", () => fitToVisible());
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
  syncYearUrl();
  if (!eventsLineListEl.hidden) renderEventLine();
});

// ---------- 人物线 / 事件线 ----------
const storylinesEl = document.getElementById("storylines");
const personSearchEl = document.getElementById("person-search");
const peopleListEl = document.getElementById("people-list");
const peopleChipsEl = document.getElementById("people-chips");
const personLineEl = document.getElementById("person-line");
const personLabelEl = document.getElementById("person-label");
const personResetEl = document.getElementById("person-reset");
const eventsLineToggleEl = document.getElementById("events-line-toggle");
const eventsLineCountEl = document.getElementById("events-line-count");
const eventsLineListEl = document.getElementById("events-line-list");

function renderPeopleControls() {
  peopleListEl.innerHTML = peopleData
    .map((p) => `<option value="${esc(p.name)}">${p.count} 个点位</option>`)
    .join("");
  peopleChipsEl.innerHTML = peopleData.slice(0, HOT_PEOPLE).map((p) =>
    `<button type="button" class="people-chip" data-person="${esc(p.name)}" aria-pressed="false">${esc(p.name)}<b>${p.count}</b></button>`
  ).join("");
  eventsLineCountEl.textContent = String(eventsData.length);
}

function updatePersonChips() {
  peopleChipsEl.querySelectorAll("button[data-person]").forEach((btn) => {
    const on = btn.dataset.person === activePerson;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function syncPersonUrl() {
  const url = new URL(location.href);
  if (activePerson) url.searchParams.set("person", activePerson);
  else url.searchParams.delete("person");
  history.replaceState(null, "", url);
}

function renderPersonLine() {
  storylinesEl.classList.toggle("active", !!activePerson);
  if (!activePerson) {
    personLineEl.hidden = true;
    personLineEl.innerHTML = "";
    personLabelEl.textContent = "未选择人物";
    personResetEl.hidden = true;
    return;
  }
  const person = peopleByName.get(activePerson);
  personLabelEl.textContent = `${activePerson} · ${person.count} 个点位`;
  personResetEl.hidden = false;
  let inWindow = 0;
  const rows = person.site_ids.map((sid) => {
    const item = allFeatures.find((it) => it.feature.properties.id === sid);
    const p = item ? item.feature.properties : { name: sid };
    const ys = p.year_start;
    if (ys != null && p.year_end != null && ys <= YEAR_MAX && p.year_end >= YEAR_MIN) inWindow += 1;
    const yl = ys != null ? String(ys) : "—";
    return `<button type="button" class="pl-row" data-site="${esc(sid)}"><span class="pl-year">${esc(yl)}</span><span class="pl-name">${esc(p.name || sid)}</span></button>`;
  }).join("");
  personLineEl.hidden = false;
  personLineEl.innerHTML = `<div class="pl-head">按年代升序 · ${person.count} 个点位 · 窗内（184—280）${inWindow} 个</div>${rows}`;
}

function selectPerson(name, { fit = true } = {}) {
  if (name && !peopleByName.has(name)) name = null;
  activePerson = name || null;
  activePersonSites = activePerson ? new Set(peopleByName.get(activePerson).site_ids) : null;
  personSearchEl.value = activePerson || "";
  syncPersonUrl();
  renderPersonLine();
  updatePersonChips();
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

function openEventById(evId, { fit = true } = {}) {
  const ev = eventsData.find((e) => e.event_id === evId);
  if (!ev || !(ev.year >= YEAR_MIN && ev.year <= YEAR_MAX)) return;
  map.closePopup();
  timelineYear = ev.year;
  activeEventId = ev.event_id;
  syncTimelineState();
  if (!eventsLineListEl.hidden) renderEventLine();
  syncYearUrl();
  applyFilter();
  if (fit) fitToVisible();
}

personSearchEl.addEventListener("change", () => {
  const value = personSearchEl.value.trim();
  if (!value) {
    if (activePerson) selectPerson(null);
    return;
  }
  if (peopleByName.has(value)) selectPerson(value);
  else personSearchEl.value = activePerson || "";
});
personSearchEl.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  personSearchEl.dispatchEvent(new Event("change"));
});
peopleChipsEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-person]");
  if (!btn) return;
  const name = btn.dataset.person;
  selectPerson(activePerson === name ? null : name);
});
personResetEl.addEventListener("click", () => selectPerson(null));
personLineEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-site]");
  if (btn) focusSiteById(btn.dataset.site);
});
eventsLineToggleEl.addEventListener("click", () => {
  const open = eventsLineListEl.hidden;
  eventsLineListEl.hidden = !open;
  eventsLineToggleEl.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) renderEventLine();
});
eventsLineListEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-event-open]");
  if (btn) openEventById(btn.dataset.eventOpen);
});
document.addEventListener("click", (e) => {
  const link = e.target.closest(".popup-event-link[data-event-link]");
  if (link) openEventById(link.dataset.eventLink);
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

    updateProvinceOptions();
    const params = new URLSearchParams(location.search);
    const knownProvinces = new Set(allFeatures.map((it) => it.feature.properties.province).filter(Boolean));
    const wantProvince = params.get("province");
    if (wantProvince && knownProvinces.has(wantProvince)) {
      provinceEl.value = wantProvince;
    } else if (wantProvince) {
      syncProvinceUrl();
    }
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

    renderThemeMeta();
    updateFactionChips();
    setThemeMode(location.hash === "#tombs", { fit: true });
    const wantSite = params.get("site");
    if (wantSite && allFeatures.some((it) => it.feature.properties.id === wantSite)) {
      focusSiteById(wantSite);
    }
    loading.classList.add("hidden");
  } catch (err) {
    loading.textContent = "数据加载失败：" + err.message;
  }
})();
