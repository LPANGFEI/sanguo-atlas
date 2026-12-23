# Leaflet 1.9.4（仓库内 vendor）

本目录存放 Leaflet 1.9.4 分发文件，站点运行时（`site/index.html`）、本地离线镜像（`scripts/visual/mirror.mjs`）与站点功能自检 / 视觉回归（`scripts/visual/test.mjs`、`run.mjs`）共用这一份；随仓库入库并随 GitHub Pages 部署，运行期不联网从 CDN 下载。

- 版本：Leaflet 1.9.4
- 许可：BSD-2-Clause（全文见同目录 `LICENSE`）
- 版权（取自 `leaflet.js` 文件头）：(c) 2010-2023 Vladimir Agafonkin, (c) 2010-2011 CloudMade
- 上游：https://leafletjs.com ；发布页 https://github.com/Leaflet/Leaflet/releases/tag/v1.9.4 ；分发文件原取自 jsDelivr `https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/`

## 文件清单

| 文件 | 大小（字节） | 说明 |
|---|---:|---|
| `leaflet.js` | 147552 | Leaflet 1.9.4 压缩版脚本 |
| `leaflet.css` | 14806 | Leaflet 1.9.4 样式表 |
| `images/layers.png` | 696 | 图层控件图标（1x） |
| `images/layers-2x.png` | 1259 | 图层控件图标（2x） |

- 文件按上游 `dist/` 原样复制，保留 `images/` 子目录，内容未作修改。
- 升级 Leaflet 时整目录替换，并同步更新本清单、`LICENSE` 与 `scripts/visual/mirror.mjs` 中的 `LEAFLET_VERSION`。
