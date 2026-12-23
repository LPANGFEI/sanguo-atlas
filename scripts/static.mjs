// 共享静态文件服务与站点数据清单：scripts/preview.mjs（本地预览）与 scripts/visual/mirror.mjs（离线镜像）共用。
import fs from "node:fs";
import path from "node:path";

// 与 .github/workflows/pages.yml 打包步骤保持一致：geojson 全量 + 三份索引 JSON
export const EXTRA_DATA = new Set(["events.json", "people.json", "event_aliases.json"]);

export const TYPES = {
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
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".ico": "image/x-icon",
};

export function dataFiles(dataDir) {
  return fs.readdirSync(dataDir).filter((n) => n.endsWith(".geojson") || EXTRA_DATA.has(n));
}

export function copyDataFiles(dataDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const files = dataFiles(dataDir);
  for (const f of files) fs.copyFileSync(path.join(dataDir, f), path.join(destDir, f));
  return files.length;
}

// 把 URL 路径映射到 rootDir 内的静态文件；越界 / 不存在 / 目录返回 null
export function resolveStatic(rootDir, pathname) {
  const p = path.join(rootDir, pathname === "/" ? "/index.html" : pathname);
  if (!p.startsWith(rootDir + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return null;
  return p;
}

export function serveStatic(rootDir, req, res, { cacheControl } = {}) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  } catch {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    res.end("400");
    return;
  }
  const p = resolveStatic(rootDir, pathname);
  if (!p) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("404");
    return;
  }
  const headers = { "content-type": TYPES[path.extname(p).toLowerCase()] || "application/octet-stream" };
  if (cacheControl) headers["cache-control"] = cacheControl;
  res.writeHead(200, headers);
  fs.createReadStream(p).pipe(res);
}
