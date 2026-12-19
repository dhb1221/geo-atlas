# 寰宇图志 · 文档索引

本目录是「寰宇图志」静态站点的过程、数据口径与质检文档。站点入口是上级目录的 `index.html`，文档内不再重复功能说明（见上级 `README.md`）。

## 在线版本

- 站点：<https://dhb1221.github.io/geo-atlas/>
- 仓库：<https://github.com/dhb1221/geo-atlas>（public，`main` 根目录发布）

## 本地预览

在项目根目录执行：

```bash
python3 -m http.server 8000
```

然后打开 `http://localhost:8000`，依次查看：

- 首页（`#/home`）：统计数字、精选地图、范围搜索。
- 地图目录（`#/catalog`）：四类/子类/常见度/精度筛选，卡片详情弹窗。
- 交互地图（`#/map`）：4 个 Esri 底图、22 个 GIBS 专题图层、15 个世界银行国家着色图层、时间/透明度/图例、USGS 地震。
- 城市气候（`#/city`）：本地城市 + 在线地理编码，NASA POWER 气候图，World Bank 国家背景指标。

## 最终截图

`screenshots/` 目录是 Chromium 验收截图（2026-12-19）：

- 桌面（1440×1000）：`desktop-home.png`、`desktop-catalog.png`、`desktop-map.png`、`desktop-city.png`。
- 手机（390×844，2× 像素密度，780×1688 文件）：`mobile-home.png`、`mobile-map.png`、`mobile-layers.png`、`mobile-city.png`。
- 第二轮世界银行图层（桌面 1440×1000 / 手机 390×844）：`desktop-map-wb.png`、`desktop-map-wb-popup.png`、`desktop-home-wb.png`、`mobile-map-wb.png`、`mobile-map-wb-layers.png`、`mobile-home-wb.png`。

## 最终状态（2026-12-19）

- 目录：**446** 条（自然地理 135、人文地理 239、技术形式 51、综合 21）；tier 1/2/3 = 37/194/215；34 个合法子类。
- 城市索引：35,906 条，覆盖 234 个国家和地区代码；24 个无世界银行数据的地区使用显式回退名。
- 国家背景：World Bank 15 个指标、217 个国家/地区，年份 2015–2025。
- 图层：4 个免 key 的 Esri 底图（浅灰底图含 `labelUrl` 注记层）+ 22 个 NASA GIBS 专题图层 + 15 个世界银行国家着色图层 + 1 个 USGS 实时地震要素（默认关闭）。
- 国家边界：`data/countries.js`（约 957 KB），241 个几何体（235 个 ISO3、4 个无 ISO3）+ 2 个补充要素（GIB、TUV）；另含 RUS/FJI 的 `antimeridianFix` 渲染修复几何（TopoJSON 原始数据不变）；来源与许可见 `data-sources.md`。
- 数据校验：`node scripts/validate_data.js` PASS，ERROR 0、WARN 1（6 个国家的 capital 为空）。
- 图层复核：`python3 scripts/verify_layers.py --json docs/layers-check.json` EXIT 0；GIBS overlays 22/22、World Bank overlays 15 个（结构校验）、bases 4/4、labels 1/1、features 1/1、domains 17/17。
- 浏览器验收：Chromium 无头浏览器，桌面 1440×1000、手机 390×844、低高度 844×390；第一轮四视图可用、控制台 0 报错（正常网络）；第二轮针对世界银行国家图层的桌面/手机回归通过（图例、国家弹窗、透明度、手机抽屉、390px 无横向溢出）；RUS/FJI 跨 180° 修复后已复测并重截世界银行图层截图。
- 发布状态：**已上线 GitHub Pages**（2026-12-19 用户明确同意后发布），站点 <https://dhb1221.github.io/geo-atlas/>、仓库 <https://github.com/dhb1221/geo-atlas>；项目级 LICENSE 仍未添加，由用户决定。

## 文档清单

| 文档 | 用途 |
| --- | --- |
| [`../README.md`](../README.md) | 站点功能、运行方式、数据口径和最终验收结论 |
| [`process-log.md`](process-log.md) | 建站全过程、关键决策、后续操作清单 |
| [`spec.md`](spec.md) | 页面、数据结构、视觉与交互契约 |
| [`data-sources.md`](data-sources.md) | 数据来源、许可、字段与覆盖范围 |
| [`layers-check.json`](layers-check.json) | 最终图层联网校验的完整证据（HTTP 状态/字节/瓦片） |
| [`worldbank-layers.md`](worldbank-layers.md) | 15 个世界银行国家着色图层的实现、口径、边界与验收 |
| [`deploy.md`](deploy.md) | 用户确认后的 GitHub Pages 发布步骤 |
| [`api-notes.md`](api-notes.md) | 外部接口探测笔记（阶段参考） |
| [`data-draft.md`](data-draft.md) | 数据组早期草稿（历史快照） |
| [`data-audit-notes.md`](data-audit-notes.md) | 最终数据一致性复核 |
| [`catalog-report.md`](catalog-report.md) | 目录组阶段报告（337 条快照；后续扩充至 446 条） |
| [`catalog-draft.md`](catalog-draft.md) | 337 条目录草稿（历史恢复资料；后续扩充至 446 条） |
| [`catalog-review.md`](catalog-review.md) | 目录质检报告（3 个缺项已补入） |
| [`layers-report.md`](layers-report.md) | GIBS 图层组验证报告（22 层；世界银行层见 `worldbank-layers.md`） |
| [`layers-review.md`](layers-review.md) | GIBS 图层配置复核（署名、注记、最大缩放；不含第二轮世界银行层） |
| [`ui-qa-1.md`](ui-qa-1.md) | 第 1 轮界面质检（app.js 实现前） |
| [`ui-qa-2.md`](ui-qa-2.md) | 第 2 轮界面/无障碍质检（5 项 P1 已修复） |
| [`code-review.md`](code-review.md) | 前端代码独立审查（6 项 P1，1–5 修复，1 保留为已知限制） |

历史报告均带“阶段快照/后续处理”横幅，不代表当前状态；以本页、根目录 `README.md` 和实际数据文件为准。

## 数据与来源口径

- 城市气候：NASA POWER `temporal/monthly/point`，T2M（°C）与 PRECTOTCORR（mm/day），主口径 1991–2020；月降水由平均日率乘月天数，年降水为 12 个月之和。备用为 POWER climatology 接口（明确标注其实际 period）。
- 专题图层：NASA GIBS EPSG:3857 WMTS；时间范围与默认日期按 `data/layers.js` 的 `timeRange`/`defaultTime` 处理；静态图层按 `default` 请求。
- 世界银行国家图层：World Bank WDI 15 个年度指标（各经济体最新可得年份、五级分位数，GDP/人均 GDP/人口/人口密度为对数刻度）；边界为 Natural Earth 1:50m（world-atlas 2.0.2）+ world-countries 5.1.0 补充，topojson-client 转换；无数据灰色显示，弹窗标注国家口径。
- 底图：Esri World Street Map、World Imagery、World Topo Map、World Light Gray Base（+ Reference 注记）；不使用需要 API key 的 CARTO 瓦片。
- 国家背景：World Bank WDI，页面显式标注“国家背景，不代表城市自身数据”；无 WDI 数据的地区会显示不可用提示。
- 城市名录：GeoNames cities15000 + cities5000；中文名/别名仅用于展示清洗与搜索，原始数据保留。
- 地图目录：446 条为精选常用目录，不是全量测绘成果，也不声称覆盖到每个国家/城市/村庄/地块的实测地图。

## 已知限制

- `cleanCityZh` 对罕见长尾中文异体/日文新字体的展示清洗仍可能误删或漏删，不匹配时可在展示层以 override 补充（搜索本身仍用原始别名）。
- 城市页主要展示 1991–2020 月气候均值，不是逐年逐日气候序列；逐日/年度数据可由 POWER daily 接口后续扩展。
- 24 个无 WDI 数据的国家/地区只能展示城市气候，不展示国家背景指标。
- 世界银行着色图层按经济体最新可得年份着色，年份不统一；断点为静态配置，重抓数据后需重算；边界仅示意，不能用于测绘或边界主张。
- 外部 GIBS/Esri/World Bank/USGS 访问受网络影响；图层页有错误提示，校验脚本对瞬时失败带重试。
- GIBS 日更图层的 Domain 会随日期延长；若 `timeRange` 截止日落后于最新 Domain，校验会报不一致（2026-12-19 收尾时已按 `sst`/`sea-ice` 的最新 Domain 把截止日更新为 2026-12-18）。发布后维护时请按同一规则同步。
- 目录的“县/村/地块”等粒度是研究/参考级别，不代表有全球统一的大比例尺地图数据。

## 清理与发布记录

- 已移除的无效/临时文件：`data/catalog2.js`、`docs/catalog-from-transcript.js`、`docs/.catalog-*.txt`、`scripts/__pycache__/`。
- 保留的过程证据与索引：`gibs.xml`、`gibs_ids.txt`、`scripts/layers_caps.txt`、`data/samples/`、`scripts/*.py`、`docs/*.md`，用于复现和核对。
- 第二轮文档收尾时已将过程报告中的设备工作路径替换为 `/path/to/geo-atlas` 等通用占位符，并确认无 token、密码等凭据；仅保留通用 `/tmp` 临时文件引用。
- **发布前必须先让用户预览并取得明确同意**；不得擅自上传 GitHub，也不得擅自添加 LICENSE。
