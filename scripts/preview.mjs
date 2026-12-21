#!/usr/bin/env node
// 本地预览真实站点：把 data/ 同步进 site/data/ 后起静态服务（Leaflet CDN 与在线瓦片需联网）。
// 用法：node scripts/preview.mjs [--port 8000] [--open]（等价 npm start）
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(ROOT, "site");
const DATA = path.join(ROOT, "data");
const DATA_OUT = path.join(SITE, "data");

const args = process.argv.slice(2);
let port = 8000;
let open = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--open") open = true;
  else if (a === "--port") port = Number(args[++i]);
  else if (a.startsWith("--port=")) port = Number(a.slice("--port=".length));
  else {
    console.error(`[preview] 未知参数：${a}（支持 --port <端口> 与 --open）`);
    process.exit(1);
  }
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`[preview] 端口无效：${port}`);
  process.exit(1);
}

// 与 .github/workflows/pages.yml 打包步骤保持一致：geojson 全量 + 三份索引 JSON
const EXTRA_DATA = new Set(["events.json", "people.json", "event_aliases.json"]);
function syncData() {
  fs.mkdirSync(DATA_OUT, { recursive: true });
  const files = fs.readdirSync(DATA).filter((n) => n.endsWith(".geojson") || EXTRA_DATA.has(n));
  for (const f of files) fs.copyFileSync(path.join(DATA, f), path.join(DATA_OUT, f));
  return files.length;
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    res.end("400");
    return;
  }
  const rel = pathname === "/" ? "/index.html" : pathname;
  const p = path.join(SITE, rel);
  if (!p.startsWith(SITE + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("404");
    return;
  }
  res.writeHead(200, {
    "content-type": TYPES[path.extname(p).toLowerCase()] || "application/octet-stream",
    "cache-control": "no-store",
  });
  fs.createReadStream(p).pipe(res);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") console.error(`[preview] 端口 ${port} 已被占用，可用 --port <端口> 换一个`);
  else console.error(`[preview] 启动失败：${err.message}`);
  process.exit(1);
});

const synced = syncData();
server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${port}/index.html`;
  console.log(`[preview] 已同步 ${synced} 个数据文件到 site/data/（不入库）`);
  console.log(`[preview] 本地站点：${url}（Ctrl+C 停止；离线占位瓦片镜像用 npm run mirror）`);
  if (!open) return;
  const cmd = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]]
    : process.platform === "darwin" ? ["open", [url]]
    : ["xdg-open", [url]];
  spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
});
