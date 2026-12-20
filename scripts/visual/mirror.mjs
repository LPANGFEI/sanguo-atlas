#!/usr/bin/env node
// 本地离线镜像：复制 site/ 与 data/ 到 .cache/visual/mirror，CDN 的 Leaflet 换成本地 vendor，
// 瓦片换成占位透明图（本机可能访问不到 jsdelivr / OSM），保证无头截图确定可复现。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PORT = 8766;
export const CACHE = path.join(ROOT, ".cache", "visual");
export const VENDOR = path.join(CACHE, "vendor");
export const MIRROR = path.join(CACHE, "mirror");

const LEAFLET_VERSION = "1.9.4";
const VENDOR_FILES = ["leaflet.js", "leaflet.css", "images/layers.png", "images/layers-2x.png"];
const SOURCES = [
  (f) => `https://registry.npmmirror.com/leaflet/${LEAFLET_VERSION}/files/dist/${f}`,
  (f) => `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/${f}`,
  (f) => `https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/${f}`,
];
// 1×1 透明 PNG：占位瓦片，地图区域保留 var(--paper-dark) 底色
const TILE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==",
  "base64"
);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".geojson": "application/json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
};

export function findChrome() {
  return [
    process.env.CHROME_BIN,
    // Windows
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    // Linux（GitHub Actions ubuntu-latest 等）
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
  ].filter(Boolean).find((p) => fs.existsSync(p));
}

export async function ensureVendor() {
  for (const file of VENDOR_FILES) {
    const dest = path.join(VENDOR, file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    let ok = false;
    for (const src of SOURCES) {
      try {
        const res = await fetch(src(file), { signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.length) throw new Error("empty body");
        fs.writeFileSync(dest, buf);
        ok = true;
        break;
      } catch {}
    }
    if (!ok) throw new Error(`Leaflet vendor 下载失败：${file}（首次运行需联网下载到 .cache/visual/vendor）`);
  }
}

export function buildMirror() {
  fs.rmSync(MIRROR, { recursive: true, force: true });
  fs.mkdirSync(path.join(MIRROR, "data"), { recursive: true });
  for (const f of ["app.js", "style.css", "index.html"]) {
    fs.copyFileSync(path.join(ROOT, "site", f), path.join(MIRROR, f));
  }
  for (const f of fs.readdirSync(path.join(ROOT, "data")).filter((n) => n.endsWith(".geojson"))) {
    fs.copyFileSync(path.join(ROOT, "data", f), path.join(MIRROR, "data", f));
  }

  const htmlPath = path.join(MIRROR, "index.html");
  let html = fs.readFileSync(htmlPath, "utf8");
  const cssUrl = `https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
  const jsUrl = `https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
  if (!html.includes(cssUrl) || !html.includes(jsUrl)) {
    throw new Error("index.html 里找不到 Leaflet CDN 引用，mirror 重写规则需同步更新");
  }
  html = html
    .replace(cssUrl, "vendor/leaflet.css")
    .replace(jsUrl, "vendor/leaflet.js")
    .replace(/\s+integrity="[^"]*"/g, "")
    .replace(/\s+crossorigin="anonymous"/g, "");
  fs.writeFileSync(htmlPath, html);

  const appPath = path.join(MIRROR, "app.js");
  let appJs = fs.readFileSync(appPath, "utf8");
  const osm = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const esri =
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
  if (!appJs.includes(osm) || !appJs.includes(esri)) {
    throw new Error("app.js 里找不到瓦片 URL，mirror 重写规则需同步更新");
  }
  appJs = appJs.replace(osm, "tiles/{z}/{x}/{y}.png").replace(esri, "tiles-light/{z}/{y}/{x}");
  fs.writeFileSync(appPath, appJs);

  copyDir(VENDOR, path.join(MIRROR, "vendor"));
  return MIRROR;
}

// 不用 fs.cpSync：Node 24 Windows 下递归 cpSync 会触发进程崩溃（0xC0000409）
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

export function createMirrorServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith("/tiles/") || pathname.startsWith("/tiles-light/")) {
      res.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=3600" });
      res.end(TILE_PNG);
      return;
    }
    const rel = pathname === "/" ? "/index.html" : pathname;
    const p = path.join(MIRROR, rel);
    if (!p.startsWith(MIRROR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
      res.writeHead(404);
      res.end("404");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await ensureVendor();
  buildMirror();
  createMirrorServer().listen(PORT, "127.0.0.1", () => {
    console.log(`[visual] 本地镜像已就绪：http://127.0.0.1:${PORT}/index.html（Ctrl+C 停止）`);
  });
}
