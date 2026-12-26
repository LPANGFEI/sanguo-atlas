# 参与贡献（CONTRIBUTING）

感谢参与《三国遗迹舆图》。本项目开源共建，但**可信度高于一切**——请务必遵守数据规范。

## 三步上手

1. 读三份文档：
   - `docs/02-收录与分级手册.md`（什么该收、怎么定级）
   - `docs/03-数据字段规范.md`（每个字段怎么填）
   - `docs/04-数据来源与版权红线.md`（哪些不能碰）
2. 在 `data/` 下按规范补充 / 修改点位数据（GeoJSON）。
3. 提交前先跑数据校验（零依赖）：
   ```bash
   python3 scripts/validate_geojson.py
   ```
4. 提 Pull Request，并在描述里写清**每条数据的来源**。

## 数据提交要求

- 每条点位必须含 `entity_nature`、`evidence_level`、`disputes`（可为空数组）。
- 所有史实结论必须能被 `sources` / `data_sources` 支撑。**查无来源，不予收录。**
- 争议问题一律**并列呈现**，不替用户下结论。
- 坐标使用 **WGS-84**；若为 GCJ-02/BD-09，请注明并说明转换方式。
- 图片必须标注 `license` 与 `credit`；来源不明者不得提交。

## 纠错

发现错漏（尤其门票、开放时间），请通过 Issue 表单提交（`.github/ISSUE_TEMPLATE/correction.yml`，站点弹窗底部与顶栏右上的「报错 / 纠错」入口直达）：标题前缀为【纠错】+点位名称（站点弹窗生成的链接会附带点位 ID），手动新建 Issue 时请沿用同一前缀。

## 前端 / 页面改动自检（视觉回归）

改 `site/` 下的页面、样式或交互后，建议跑一次无头截图对照，避免无意改版：

```bash
node scripts/visual/run.mjs              # 截图并与基线对比（首次运行自动建基线）
node scripts/visual/run.mjs --seed       # 看过 diff 图、确认是有意改版后，更新基线
node scripts/visual/run.mjs --page home-desktop  # 只跑某一页（页面名见 .visual-check.json，按视口拆为 -desktop / -mobile）
```

功能自检（分省筛选 / 主题计数口径 / URL 同步 / `#tombs` 正交 / 地图缩放 / 时间轴年份与事件卡 / 人物线与事件线 / 媒体弹窗 / 悬浮时间轴与侧栏收起（固定宽、贴边钮、侧栏收起态 sessionStorage 缓存与首帧还原） / 碑丛列表卡 / 分级分段筛选与标记 / 自定义下拉（重开不选文字） / 更多筛选手风琴折叠摘要（带标签字段 + 事件选择器）/ 搜索清除 / 顶栏页脚 / 图例折叠 / 列表联动与空态 / 地图定位动效 / 清除全部筛选与复制链接 / 滑杆合帧 / 面板进入过渡 / 移动端触控热区 / 统一玻璃与层级（下拉菜单与搜索历史为实底不透明） / 刷新不重开与弹窗居中 / 悬停联动高亮与复位视野（清弹窗与 URL 视图/点位参数、移动端恢复抽屉） / 列表键盘遍历 / 无障碍与移动端补漏 / 省份视野上限 / 顶栏浮层与全站毛玻璃 / 移动端默认 peek 与玻璃抽屉 / 统一时间线面板（时间轴单面板、页眉对齐、清除钮按需显示） / 移动端点位聚合与底部详情卡片 / 关闭详情清选中与恢复抽屉 / 点位弹窗玻璃统一（桌面无关闭钮，点地图 / ESC 关闭；移动卡片保留关闭钮） / 事件线与人物线并列更多筛选（按年排序搜索下拉、摘要计数、清除联动） / 图例避让 / 线 token 与控件玻璃第二档（徽章玻璃、hover·active 反馈、touch 控件描边、地图缩放/复位按钮墨黑图标、图层按钮点击向下展开玻璃下拉并位于右上角、缩放/复位排在其下方同列居中且面板层级压过缩放/复位） / iOS 键盘让位 / 320px 页眉 / 默认 peek 提示 / 时间线自动临时收起侧栏 / 桌面弹窗按可见地图区域居中（扣除侧栏、顶栏与侧栏恢复过渡） / 桌面点位聚合（低缩放聚合、成员跳转、阈值散开、筛选与悬停联动） / 默认底图瓦片轻度弱化 / 列表与搜索增强（懒加载缩略图、侧栏列表红色滚动条、毛玻璃悬停预览（放大 340px、名称上方居中、与悬停行垂直居中、预览在侧栏外不撑出滚动条）、关键词高亮、最近搜索、空结果引导） / 筛选 chips 与行程筛选 / 列表排序（自定义下拉）、省份分组与副行徽章（核心红框 / 示意点替换分级） / 地图视野 URL 持久化（用户交互后写入、复位清参） / 时间线播放与逐年逐事件步进 / 人物线时间顺序节点 / 数据与口径弹层 / SEO 与自托管 Leaflet / 瓦片失败提示与备选底图 / 弹窗折叠与图片灯箱 / 历史州郡示意（184 汉末十三州 / 262 三国鼎立两档＋264—280 派生） / 图例默认收起与口径说明 sessionStorage 缓存（默认收起、缓存首帧还原、收起钮居中跟随、收起后悬停不展开） / 行程收藏与 CSV 导出（行程下拉菜单、附近定位与取消定位） / 响应式缩略图（160/480 WebP）），223 条 CDP 断言）：

```bash
node scripts/visual/test.mjs
```

- 需要本机装有 Chrome 或 Edge（`test.mjs` 仅此一项；截图回归另需共享脚本 `~/.agents/skills/visual-check/scripts/visual-check.mjs`，可用环境变量 `VISUAL_CHECK_SCRIPT` 指路径；多会话并行自检可用环境变量 `SANGUO_CDP_PORT` 覆盖调试端口，默认 9341）。
- `test.mjs` 在 CI 也会运行（`.github/workflows/pages.yml`，Node 22；Linux 下自动探测 Chrome / Chromium 路径），断言失败会阻止部署。
- Leaflet 1.9.4 以 `site/vendor/` 为唯一正本（BSD-2-Clause，含 LICENSE，随仓库提供并随站点部署），站点运行时与离线镜像 / 自检共用这一份；`run.mjs` / `test.mjs` 运行期不再联网从 CDN 下载 Leaflet；OSM 瓦片可能在离线环境不可达，`run.mjs` / `test.mjs` 会先在 `.cache/visual/` 生成离线镜像（本地 Leaflet vendor + 占位瓦片，数据取 `data/` 最新 GeoJSON 与 `events.json` / `people.json` / `event_aliases.json`），不改动仓库内 `site/` 文件。
- `.cache/visual/` 只放生成物（镜像 / 截图 / 基线），可随时删除重建（下次运行自动生成）。
- 截图、基线与 diff 图存放在 `.cache/visual/{baseline,current,diff}`（不入库）；页面清单与视口见根目录 `.visual-check.json`。清单里每页按视口拆成两条并各带 `vp` 参数：共享脚本对同一 URL 的再次导航不会刷新页面，拆开可保证移动端是独立加载而非桌面态缩放结果。
- 本地预览真实站点：`npm start`（即 `node scripts/preview.mjs`，支持 `--port <端口>`、`--open` 自动开浏览器）——自动把 `data/` 同步进 `site/data/`（不入库）并起 http://127.0.0.1:8000/index.html；Leaflet 本地自托管（`site/vendor/`）、底图走在线瓦片，需联网。Ctrl+C 停止。
- 只想手动浏览离线镜像：`node scripts/visual/mirror.mjs`（或 `npm run mirror`；启动后访问 http://127.0.0.1:8766/index.html）。

## 禁止事项

- 禁止提交抓取自高德 / 百度等平台的 POI 数据。
- 禁止提交无版权或来源不明的图片、地图。
- 禁止在争议问题上强行"站队下结论"。
