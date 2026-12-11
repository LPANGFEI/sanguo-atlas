// 三国遗迹舆图 · 前端
// 数据来源：仓库 data/ 目录（部署时随站点打包）。新增 GeoJSON 文件后在 DATA_FILES 里加一行即可。

const DATA_FILES = ["data/tombs.geojson", "data/sites.geojson"];

const TIER_COLORS = { 1: "#b3261e", 2: "#c26a12", 3: "#7a7a6d" };
const TIER_NAMES = { 1: "一级", 2: "二级", 3: "三级" };

const map = L.map("map", { zoomControl: true, minZoom: 4 }).setView([34.5, 110.5], 5);

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
});
const carto = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
});
osm.addTo(map);
L.control.layers({ "OpenStreetMap": osm, "浅色底图": carto }, null, { position: "topright" }).addTo(map);

// ---------- 工具 ----------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function list(arr, sep = "、") {
  return Array.isArray(arr) && arr.length ? arr.map(esc).join(sep) : "";
}

// ---------- 弹窗 ----------
function popupHtml(f) {
  const p = f.properties;
  const tier = Number(p.tier) || 3;
  const badges = [
    `<span class="badge tier${tier}">${TIER_NAMES[tier] ?? esc(tier)}</span>`,
    p.category ? `<span class="badge">${esc(p.category)}</span>` : "",
    p.entity_nature ? `<span class="badge">${esc(p.entity_nature)}</span>` : "",
    p.evidence_level ? `<span class="badge">${esc(p.evidence_level)}</span>` : "",
  ].join("");

  const loc = [p.province, p.city, p.county, p.address].filter(Boolean).map(esc).join("");
  const people = list(p.related_people);
  const events = list(p.related_events);

  const facts = [
    p.year ? `<div><b>纪年</b>${esc(p.year)}</div>` : "",
    p.status ? `<div><b>现状</b>${esc(p.status)}</div>` : "",
    p.visitable != null ? `<div><b>可参观</b>${p.visitable ? "是" : "否"}</div>` : "",
    p.opening_hours ? `<div><b>开放</b>${esc(p.opening_hours)}</div>` : "",
    p.honors ? `<div><b>荣誉</b>${esc(p.honors)}</div>` : "",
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
    ${p.aliases ? `<div class="aliases">又名 ${list(p.aliases)}</div>` : ""}
    <div class="badges">${badges}</div>
    ${loc ? `<div class="loc">${loc}</div>` : ""}
    ${p.summary ? `<div class="summary">${esc(p.summary)}</div>` : ""}
    ${people || events ? `<div class="people">${people ? `<b>相关人物</b>${people}<br>` : ""}${events ? `<b>相关事件</b>${events}` : ""}</div>` : ""}
    <div class="facts">${facts}</div>
    ${sources}
    ${disputes}
  </div>`;
}

// ---------- 数据加载与渲染 ----------
const allFeatures = [];   // { feature, layer }
const markers = L.layerGroup().addTo(map);

function renderMarkers() {
  markers.clearLayers();
  allFeatures.forEach(({ feature, layer }) => {
    if (layer._visible) markers.addLayer(layer);
  });
}

function makeMarker(f) {
  const tier = Number(f.properties.tier) || 3;
  const color = TIER_COLORS[tier] || TIER_COLORS[3];
  return L.circleMarker([f.properties.lat, f.properties.lng], {
    radius: tier === 1 ? 9 : 7,
    color: "#2c2417",
    weight: 1.2,
    fillColor: color,
    fillOpacity: 0.88,
  }).bindPopup(popupHtml(f), { maxWidth: 360 });
}

// ---------- 侧栏 ----------
const listEl = document.getElementById("site-list");
const metaEl = document.getElementById("list-meta");
const searchEl = document.getElementById("search");
const categoryEl = document.getElementById("category-filter");
let activeId = null;

function currentFilters() {
  const tiers = new Set(
    [...document.querySelectorAll("#tier-filter input:checked")].map((i) => Number(i.value))
  );
  return {
    tiers,
    category: categoryEl.value,
    q: searchEl.value.trim().toLowerCase(),
  };
}

function matches(f, { tiers, category, q }) {
  const p = f.properties;
  if (!tiers.has(Number(p.tier) || 3)) return false;
  if (category && p.category !== category) return false;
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
    item.layer._visible = matches(item.feature, filters);
    if (item.layer._visible) shown++;
  });
  renderMarkers();
  renderList(filters);
  metaEl.textContent = `显示 ${shown} / ${allFeatures.length} 个点位`;
}

function renderList(filters) {
  const items = allFeatures
    .filter((item) => item.layer._visible)
    .sort((a, b) => (a.feature.properties.tier - b.feature.properties.tier)
      || String(a.feature.properties.name).localeCompare(String(b.feature.properties.name), "zh"));
  listEl.innerHTML = items.map(({ feature }) => {
    const p = feature.properties;
    const tier = Number(p.tier) || 3;
    return `
      <li data-id="${esc(p.id)}" class="${p.id === activeId ? "active" : ""}">
        <div class="item-head">
          <span class="dot t${tier}"></span>
          <span class="item-name">${esc(p.name)}</span>
          <span class="badge">${esc(p.category || "")}</span>
        </div>
        <div class="item-sub">${esc([p.province, p.city].filter(Boolean).join(" · "))}${p.related_people ? " · " + esc(p.related_people.join("、")) : ""}</div>
      </li>`;
  }).join("");
}

listEl.addEventListener("click", (e) => {
  const li = e.target.closest("li[data-id]");
  if (!li) return;
  const item = allFeatures.find((it) => it.feature.properties.id === li.dataset.id);
  if (!item) return;
  activeId = li.dataset.id;
  map.setView([item.feature.properties.lat, item.feature.properties.lng], Math.max(map.getZoom(), 8));
  item.layer.openPopup();
  renderList(currentFilters());
});

map.on("popupopen", (e) => {
  const latlng = e.popup.getLatLng();
  const item = allFeatures.find((it) =>
    it.feature.properties.lat === latlng.lat && it.feature.properties.lng === latlng.lng);
  if (item) {
    activeId = item.feature.properties.id;
    renderList(currentFilters());
  }
});

searchEl.addEventListener("input", applyFilter);
categoryEl.addEventListener("change", applyFilter);
document.querySelectorAll("#tier-filter input").forEach((i) => i.addEventListener("change", applyFilter));

// ---------- 启动 ----------
(async () => {
  const loading = document.getElementById("loading");
  try {
    const collections = await Promise.all(
      DATA_FILES.map((url) => fetch(url).then((r) => {
        if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
        return r.json();
      }))
    );
    collections.forEach((fc) => {
      (fc.features || []).forEach((f) => {
        if (!f.geometry || f.geometry.type !== "Point") return;
        const layer = makeMarker(f);
        allFeatures.push({ feature: f, layer });
      });
    });

    const categories = [...new Set(allFeatures.map((it) => it.feature.properties.category).filter(Boolean))]
      .sort((a, b) => String(a).localeCompare(String(b), "zh"));
    categoryEl.innerHTML += categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");

    applyFilter();

    const bounds = L.latLngBounds(allFeatures.map((it) => [it.feature.properties.lat, it.feature.properties.lng]));
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.15));

    document.getElementById("stats").textContent =
      `v0.1 · ${allFeatures.length} 个点位 · 数据持续核实中`;
    loading.classList.add("hidden");
  } catch (err) {
    loading.textContent = "数据加载失败：" + err.message;
  }
})();
