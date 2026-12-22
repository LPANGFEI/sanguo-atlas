#!/usr/bin/env node
// 本地预览真实站点：把 data/ 同步进 site/data/ 后起静态服务（Leaflet CDN 与在线瓦片需联网）。
// 用法：node scripts/preview.mjs [--port 8000] [--open]（等价 npm start）
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyDataFiles, serveStatic } from "./static.mjs";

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

const server = http.createServer((req, res) => serveStatic(SITE, req, res, { cacheControl: "no-store" }));

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") console.error(`[preview] 端口 ${port} 已被占用，可用 --port <端口> 换一个`);
  else console.error(`[preview] 启动失败：${err.message}`);
  process.exit(1);
});

const synced = copyDataFiles(DATA, DATA_OUT);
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
