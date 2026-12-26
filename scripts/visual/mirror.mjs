#!/usr/bin/env node
// 本地离线镜像：复制 site/ 与 data/ 到 .cache/visual/mirror，CDN 的 Leaflet 换成本地 vendor
// （Leaflet 1.9.4 以站点自托管的 site/vendor/ 为唯一正本，BSD-2-Clause，运行期不联网下载），
// 瓦片换成占位透明图（本机可能访问不到 OSM），保证无头截图确定可复现。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copyDataFiles, serveStatic } from "../static.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PORT = 8766;
export const CACHE = path.join(ROOT, ".cache", "visual");
export const VENDOR = path.join(ROOT, "site", "vendor");
export const MIRROR = path.join(CACHE, "mirror");

const LEAFLET_VERSION = "1.9.4";
const VENDOR_FILES = ["leaflet.js", "leaflet.css", "images/layers.png", "images/layers-2x.png"];
// 1×1 透明 PNG：占位瓦片，地图区域保留 var(--paper-dark) 底色
const TILE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==",
  "base64"
);
const TILE_PREFIXES = ["/tiles/", "/tiles-jp/", "/tiles-light/"];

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
    const p = path.join(VENDOR, file);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) continue;
    throw new Error(
      `Leaflet vendor 缺失或为空：${p}（site/vendor/ 应随仓库提供 Leaflet ${LEAFLET_VERSION} 的 4 个文件，请从版本库恢复该目录后重试）`
    );
  }
}

export function buildMirror() {
  fs.rmSync(MIRROR, { recursive: true, force: true });
  fs.mkdirSync(MIRROR, { recursive: true });
  for (const f of ["app.js", "style.css", "index.html", "favicon.svg", "manifest.webmanifest", "og-image.png"]) {
    const src = path.join(ROOT, "site", f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(MIRROR, f));
  }
  copyDataFiles(path.join(ROOT, "data"), path.join(MIRROR, "data"));

  const htmlPath = path.join(MIRROR, "index.html");
  let html = fs.readFileSync(htmlPath, "utf8");
  const cssUrl = `https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
  const jsUrl = `https://cdn.jsdelivr.net/npm/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
  const usesLocalVendor = html.includes("vendor/leaflet.css") && html.includes("vendor/leaflet.js");
  if (!usesLocalVendor && (!html.includes(cssUrl) || !html.includes(jsUrl))) {
    throw new Error("index.html 里找不到 Leaflet 引用（本地 vendor 或 CDN），mirror 重写规则需同步更新");
  }
  html = html
    .replace(cssUrl, "vendor/leaflet.css")
    .replace(jsUrl, "vendor/leaflet.js")
    .replace(/\s+integrity="[^"]*"/g, "")
    .replace(/\s+crossorigin="anonymous"/g, "");
  fs.writeFileSync(htmlPath, html);

  const appPath = path.join(MIRROR, "app.js");
  let appJs = fs.readFileSync(appPath, "utf8");
  const osmDe = "https://tile.openstreetmap.de/{z}/{x}/{y}.png";
  const osmJp = "https://tile.openstreetmap.jp/{z}/{x}/{y}.png";
  const esri =
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
  if (!appJs.includes(osmDe) || !appJs.includes(osmJp) || !appJs.includes(esri)) {
    throw new Error("app.js 里找不到瓦片 URL，mirror 重写规则需同步更新");
  }
  appJs = appJs
    .replace(osmDe, "tiles/{z}/{x}/{y}.png")
    .replace(osmJp, "tiles-jp/{z}/{x}/{y}.png")
    .replace(esri, "tiles-light/{z}/{y}/{x}");
  fs.writeFileSync(appPath, appJs);

  const mediaSrc = path.join(ROOT, "site", "media");
  if (fs.existsSync(mediaSrc)) copyDir(mediaSrc, path.join(MIRROR, "media"));

  const histSrc = path.join(ROOT, "site", "hist");
  if (fs.existsSync(histSrc)) copyDir(histSrc, path.join(MIRROR, "hist"));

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
    const { pathname } = new URL(req.url, "http://127.0.0.1");
    if (TILE_PREFIXES.some((p) => pathname.startsWith(p))) {
      res.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=3600" });
      res.end(TILE_PNG);
      return;
    }
    serveStatic(MIRROR, req, res);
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
