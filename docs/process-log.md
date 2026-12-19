# 寰宇图志 · 过程记录

> 记录日期：2026-12-19；**2026-12-19 晚间已同步第二轮扩充（人文地理 + 世界银行国家着色图层）**。路径均相对项目根目录。当前状态：目录以 `data/catalog.js` 的 `meta.total` 为准，**446 条**（自然地理 135、人文地理 239、技术形式 51、综合 21；tier 1/2/3 = 37/194/215；34 个合法子类）；图层 **4 底图 + 37 专题（22 GIBS + 15 世界银行）+ 1 个 USGS 要素**；国家边界 `data/countries.js` **241 几何体 + 2 补充要素**（另有 RUS/FJI 的 `antimeridianFix` 渲染修复几何）；世界银行 **217 国/15 指标/2015–2025**；城市 **35,906 行**。此前“337 条”“340 条”等都是第一轮阶段快照，保留作历史记录。未完成的检查和发布步骤列在“验收清单”，没有把计划写成结果。第二轮文档已按 8.6 节同步，**过程记录以本文件为最新口径**。

> **上线状态（2026-12-19）**：已按用户明确同意上线 GitHub Pages：站点 <https://dhb1221.github.io/geo-atlas/>，仓库 <https://github.com/dhb1221/geo-atlas>；发布与线上冒烟记录见第 9 节。发布前“尚未上传”的表述均属阶段快照。

## 1. 需求演进

1. 最初需求是整理一批“常用地理地图”，重点在选出适合学习、教学使用的地图与说明。
2. 随后范围扩大为四类地图体系：自然地理、人文地理、技术形式、综合。每类再分子类，每条地图带层级（背景 / 市 / 镇 / 村 / 块）、tier（1–3）、说明、读图提示、数据源与标签；第一轮目录总规模目标 280–340 条（第二轮已扩充至 446 条）。
3. 在静态目录之外增加交互地图：Leaflet 底图切换、NASA GIBS 遥感专题图层、色标近似示意，并严格限制为一次叠加一个专题图层。
4. 增加城市视图：按城市查看多年气候并给出国家背景指标；用户要的是“气候 + 经济”联动理解，不是城市自身 GDP 等并不存在的数据。
5. 用户要求把它做成“全联网网页”，最终上传 GitHub；但增加硬约束：**完成前先给用户看，用户明确同意后才能上传**。
6. 收尾要求：把成果与过程整理进新文件夹“寰宇图志”，文档写相对路径。用户偏好是尽快完成但不牺牲质量，文档简明实用。
7. **第二轮（2026-12-19 晚间）**：用户要求补充更多人文地理内容，并授权使用子代理生成候选；同时新增“世界银行国家着色图层”（World Bank 指标按国家填色）。

## 2. 方案取舍

- **纯静态、无构建**：HTML + CSS + 原生 JS；Leaflet、ECharts 全部放 `vendor/`，不从 CDN 取库。原因是部署目标 GitHub Pages 只有静态文件，且避免第三方 CDN 可用性影响；JS 库按需动态载入，减少首屏负担。
- **数据即 JS 文件**：目录、图层、国家指标、城市索引分别保存为 `window.GEO_*` 全局数据，页面无需后端和数据库，便于本地直接检查。生成文件受体积约束，`data/cities.js` 约 2.5 MB 级别。
- **底图不用密钥**：当前统一采用 4 个无需 key 的 Esri 在线瓦片服务；此前方案中的 CARTO 街道/浅色已替换为 Esri 对应服务，最终以 `data/layers.js` 为准。
- **数据分为手写与生成两类**：`data/catalog.js`、`data/layers.js` 手工维护并纳入校验；`data/worldbank.js`、`data/cities.js` 由脚本从外部数据生成，原始抓取文件和样例留在仓库里便于复核。
- **浏览器直连外部 API**：城市气候用 NASA POWER；在线地理编码用 Photon / Open-Meteo；反向地理用 BigDataCloud / Photon。无后端代理，因此接口失败必须由前端明确提示，不编造坐标或数值。
- **静态校验脚本**：`scripts/validate_data.js`（Node，零依赖）做结构和口径校验，避免“数据文件存在但字段/引用/数量不对”被带到发布版。
- **世界银行国家着色图层**：`data/countries.js` 保存国家边界（TopoJSON 几何体），`assets/app.js` 按需懒加载 `topojson-client`，把 World Bank 指标与国家几何体匹配后填色；仍是纯静态方案，未引入在线瓦片或后端。15 个世界银行专题层与 22 个 GIBS 栅格专题层并列，地图一次仍只叠加一个专题层。

## 3. 数据源验证

### GIBS 与底图

- 先抓取 GIBS WMTS capabilities，`gibs.xml` 中共有 1360 个 layer id；解析出 `gibs_ids.txt` 与候选表 `scripts/layers_caps.txt`（507 行候选），逐个核对图层名、时间域与瓦片 URL，最终保留 **22 个 NASA GIBS 栅格专题图层**（气候 6、地表 7、海洋 4、生态 1、人口 2、灾害 2；PNG 20、JPG 2，静态层 5 个）。
- 底图为 **4 个无需 key 的 Esri 服务**：`street` = Esri World Street Map、`satellite` = Esri World Imagery、`topo` = Esri World Topo Map、`light` = Esri World Light Gray Base + Light Gray Reference 注记（`labelUrl`）。**没有 OpenTopoMap，也没有 CARTO dark / 夜间底图**；实现阶段已把早期 CARTO 方案全部替换，文档同步为 Esri。
- 实时要素 1 个：USGS“近 24 小时地震 M2.5+”，GeoJSON 端点，默认关闭。
- 复核细节与被剔除的候选见 `docs/layers-report.md`；报告已经复核修订，其中早期 CARTO 段落仅作历史记录。最终联网验证证据见 `docs/layers-check.json`。GIBS 能力快照会过期，发布后仍应定期复核图层、时间域和 URL。收尾复测时 GHRSST `sst` / `sea-ice` 的 Domain 截止日延至 2026-12-18，已把 `data/layers.js` 中两者的 `timeRange` 同步到 2026-12-18 并复测恢复全过。
- 图例只作近似示意；原始色标可能随 GIBS 图例或渲染方式变化，页面和文档都保留“**色标近似示意、以 GIBS 实际渲染为准**”。

### 地理编码、气候与国家指标

- 2026-12-19 用 `web_fetch` 抽查接口（无法取 CORS 头和耗时，笔记见 `docs/api-notes.md`、`docs/data-draft.md`）：
  - **POWER**：月度接口（`start=1991&end=2020`，`T2M`、`PRECTOTCORR`）按 12 个自然月聚合，是当前气候主流程；**只有月度请求失败**时才回退到气候态接口（当前基准期 2001–2025，精确区间由 `header.range` 解析，解析失败默认显示 2001–2025）。两种基准期不能混用，页面显示实际期间。此前的验证确认气候态可用；桌面端主流程已验证月度链路。
  - **Open-Meteo archive monthly** 实测不支持 `monthly=precipitation_sum`（返回 400），不能提供月降水月值聚合；Open-Meteo 日值仅评估为备选，未接入当前主流程。
  - 正向搜索：本地 `data/cities.js` 优先；本地无结果时先请求 Photon，无结果后再请求 Open-Meteo Geocoding；两种在线搜索都会尝试去掉“市 / 县 / 区 / 镇 / 村 / 乡 / 街道”后缀。Open-Meteo 对“沙河市”返回空、对“沙河”有结果，所以需要这一重试。
  - Photon 不支持 `lang=zh`（返回 400），只能不带语言参数查询；结果可能为英文或 POI。BigDataCloud 前向接口返回 403，反向接口可用且可返回中文（可能为繁体），所以反向地理用“BigDataCloud 为主、Photon 后备”。
  - 地名服务返回的国家、行政区和坐标仅用于定位展示；接口与项目其它数据可能不一致，不能据此表达边界主张。
- **World Bank**：
  - 当前 `data/worldbank.js` 含 **217 个经济体、15 个指标、2015–2025 年**；`meta.note` 标注由 World Bank WDI 指标 CSV 批量下载生成，缺失年份不写入。
  - 接口实测：国家列表和逐国 JSON 可用；带 `language=zh`、批量 `country/all/indicator`、部分 `date`/`mrnev` 查询出现 502（WAF/HTML）。因此为逐国 JSON 抓取与 WDI 指标 CSV 两条生成通道都保留脚本；国家中文名由内置表补全（i18n-iso-countries，MIT），首都保留英文。
  - 指标是国家口径：缺失值为空，近期可能使用最新可得年份，部分指标是估算/模型或代理口径。页面明确“**国家背景，不代表城市自身数据**”。
- **国家边界（第二轮）**：`data/countries.js` 当前含 **241 个几何体 + 2 个补充要素**，用于世界银行国家着色层与国界弹窗；结构由 `validate_data.js` 校验。边界数据仅用于展示，不表达边界主张。2026-12-19 夜补充仅渲染用 `antimeridianFix`：RUS/FJI 的跨 180° 外环按经线裁切并拆片，TopoJSON 原始几何不变，校验器检查修复几何与环经度跨度。
- **GeoNames**：`scripts/build_cities.py` 以 `cities15000`、`cities5000`、`cities1000`（可选 `cities500`）与 `admin1CodesASCII.txt` 生成。当前 `data/cities.js` 共 **35,906 行**；数据许可 CC BY 4.0；`zh` 是最多 2 个中文别名（`/` 连接、可能含繁体和简称）。
- 以上“当时实测”只代表相应日期与服务端表现；失败场景和样例留在 `data/samples/`，不能据一次成功断言永久可用。

## 4. 目录数据事故与整改

- 扩充目录期间，对 `data/catalog.js` 存在并行写入/整文件覆盖，导致部分已写条目丢失；中间版本还出现 `meta.total` 与实际条目数不一致、个别子类为空、源文件残留占位标记的情况。这是数据质量问题，不是格式审美问题。
- 处理方式：从已有会话记录中找回较早的目录内容（恢复用的原始文本在过程阶段保留，交付版已清理转储），与后续新增内容重新合并；由一次写入负责最终版本；合并后统一检查 id/name 重复、四大类与子类覆盖、`meta.total` 一致性、层级与 tier 约束。
- **第一轮恢复与最终结果（阶段快照）**：目录先恢复为 337 条（自然 134、人文 132、技术 51、综合 20；tier 35/149/153）；目录质检后又补入 3 个条目（中国气候类型图、中国人口分布图（胡焕庸线）、中国四大地理区域图），当时最终为 **340 条**——自然地理 135、人文地理 133、技术形式 51、综合 21；tier 1/2/3 分别为 37/150/153 条；四类 32 个合法子类均覆盖，`meta.total = 340` 与实际条目数一致，已无 `__MORE__` 等占位标记。**上述 337/340 均为第一轮阶段快照，不是当前总数。**
- 后续整改：大规模写入前备份；禁止“小文件补丁”与“整文件重写”交错操作；发布前跑 `node scripts/validate_data.js`；目录条目数只从 `meta.total` 读取，文档中的数字须标注“当前”。
- **当前校验状态（第二轮，2026-12-19 晚间）**：`node scripts/validate_data.js --verbose` 实测 PASS，ERROR=0、WARN=1（仅 6 个经济体 capital 为空：CHI、GIB、HKG、ISR、MAC、PSE）。当前目录 **446 条**、**34 个合法子类**、`meta.total` 与实际条目数一致。第一轮 340 条时的校验结果作为阶段结果保留。`docs/catalog-report.md`、`docs/catalog-review.md`、`docs/data-audit-notes.md` 中的部分统计仍是事故期/质检期/第一轮快照，不是当前验收结论。

## 5. 过程节点与界面/功能

- ① 需求由常用地图扩展到四类目录、交互地图、城市气候/经济；确定“先预览、经用户明确同意再上传 GitHub”。
- ② 确定纯静态方案（Leaflet + ECharts + NASA GIBS/POWER + World Bank），放弃需要密钥的底图服务；库全部 vendored，无构建步骤。
- ③ 第一轮抓取并解析 GIBS capabilities，逐层核对后形成 4 个底图、22 个专题图层、1 个 USGS 实时要素的 `data/layers.js`；底图最终替换为 Esri 无 key 方案（第二轮新增 15 个世界银行专题层）。
- ④ 接口验证：POWER 月度 1991–2020 与气候态 2001–2025 均可用（月度为主、气候态仅在失败时回退）；World Bank 逐国接口可用而批量/中文参数 502，后补 CSV 兜底；Open-Meteo 月降水接口不支持；目录数据事故恢复与合并。
- ⑤ 第一轮目录数据按四大类扩充、校验、去重；当时 340 条（阶段快照）的分布与 tier 统计见第 4 节。
- ⑥ 第一轮前端实现完成：`assets/app.js` 已落地，动态加载 Leaflet/ECharts 与城市数据，实现 hash 路由（`#/home`、`#/catalog`、`#/map`、`#/city`）、目录筛选与 URL 同步、详情弹窗、首页与城市搜索建议、城市搜索与气候图表、地图底图/专题层/时间/不透明度、移动端图层面板和分享链接。**第一轮桌面与手机视口验收、数据校验和图层联网复核均已完成；尚未上传 GitHub。**
- ⑦ 用户要求把成果与过程集中到新文件夹“寰宇图志”：交付时执行；文档与页面均用相对路径，不写死机器绝对路径。
- ⑧ **第二轮（2026-12-19 晚间）**：人文地理扩充到 446 条并新增世界银行国家着色图层，详见第 8 节；第二轮桌面/手机回归通过；**仍未上传 GitHub**。

### 实现期修复与文档同步（补充）

- **城市名别名修复**：`app.js` 展示时通过 `cityLabel` / `cleanCityZh` 从 GeoNames 的 `zh` 别名中挑选规范简体显示名（如“上海”“深圳”“纽约”），并处理呼和浩特、乌鲁木齐、西安、伊斯坦布尔、迪拜等覆盖项；搜索仍匹配完整原始 `name` 与 `zh` 别名。
- **底图替换**：从早期 CARTO/OSM 方案改为 4 个 Esri 无 key 底图；`light` 同时使用浅灰底图与 `labelUrl` 注记层。相关 URL、署名和 `maxZoom` 以 `data/layers.js` 为准。
- **第一轮文档同步（阶段）**：当时 README、data-sources 与 process-log 已按当时实现修正 POWER 主/备流程、Esri 底图、340 条目录、35,906 行城市索引、217 国/15 指标/2015–2025 与功能状态；部署文档保留“先本地验收、用户同意后才上传”的门槛。第二轮已更新根 `README.md`、`docs/README.md`、`docs/spec.md`、`docs/data-sources.md`、`docs/worldbank-layers.md`、`docs/deploy.md` 与本文件；阶段报告保留当时的阶段快照和说明。

当前实现清单（详见 `README.md`）：首页地图/城市搜索与精选、四类地图目录与筛选/URL 同步（446 条、34 子类）、条目详情弹窗、交互地图（4 个底图 + 37 个专题层 = 22 GIBS + 15 世界银行，另 1 个 USGS 实时要素；时间/不透明度/图例）、世界银行国家着色与国界弹窗、城市搜索与气候图表、World Bank 国家背景、主题切换、数据说明、分享链接、手机底部导航与地图面板。未完成的复验项只按下方清单处理。

## 6. 校验、测试与记录

- **当前可用校验（第二轮）**：
  - `node scripts/validate_data.js` 实测 PASS，ERROR=0、WARN=1（6 个 capital 为空）；已支持 `data/countries.js` 与世界银行国家着色层；目录 446 条、图层 4 底图 + 37 专题 + 1 要素、World Bank 217 国/15 指标/2015–2025、城市 35,906 行、国家边界 241 几何体 + 2 补充要素以及 RUS/FJI 的 2 个日期变更线修复几何均通过。
  - `python3 scripts/verify_layers.py --json docs/layers-check.json` 实测 EXIT 0：GIBS overlays 22/22、World Bank overlays 15 结构校验、bases 4/4、labels 1/1、features 1/1、domains 17/17。已支持 worldbank 结构与 GIBS 联网校验；网络检查带瞬时失败重试（最多 3 次）。
  - 第一轮阶段结果（当时仅 22 个 GIBS 专题 + 1 个 USGS 要素）：overlays 22/22、bases 4/4、labels 1/1、features 1/1、domains 17/17。
- 已知测试状态：第一轮桌面与手机视口（390×844、844×390）验收完成；首页、目录、交互地图、城市气候、移动抽屉初始焦点与关闭后焦点归还、24 个无 WDI 地区回退显示、城市简繁别名与低高度布局均已复测，页面级控制台错误为 0。第二轮桌面/手机回归通过：37 个专题层、国家弹窗、图例、不透明度、手机抽屉、390px 无横向溢出；截图在 `screenshots/desktop-map-wb.png`、`desktop-map-wb-popup.png`、`desktop-home-wb.png`、`mobile-map-wb.png`、`mobile-map-wb-layers.png`、`mobile-home-wb.png`（第一轮截图仍保留为 `desktop-*.png`、`mobile-*.png`）。2026-12-19 夜修复 RUS/FJI 跨日期变更线后重跑了世界银行图层桌面/手机回归，无页面级控制台错误，并重截上述 6 张第二轮截图（去除临时加载提示；地图上不再有横贯全球的条带）。本地验收使用 Chromium 1140 + Playwright，仅作测试工具，不是站点依赖；仓库不附自动化浏览器测试结果文件。
- 记录文件：`docs/spec.md`（工程/数据规范）、`docs/api-notes.md`（接口实测）、`docs/data-draft.md`（数据调研）、`docs/layers-report.md`（图层抓取与候选验证）、`docs/layers-review.md`、`docs/layers-check.json`（联网证据）、`docs/worldbank-layers.md`（世界银行国家着色图层设计与实现）、`docs/catalog-report.md`、`docs/catalog-review.md`、`docs/data-audit-notes.md`、`docs/ui-qa-1.md`、`docs/ui-qa-2.md`、`docs/code-review.md`。
- 图层与目录报告中的“待复测”“接口偶发失败”“337 条/340 条阶段”等均为阶段状态；第二轮当前证据为 `docs/layers-check.json`、本文第 4/6/8 节与根目录 `README.md`、`docs/README.md` 的当前验收状态。第二轮文档已按 8.6 节完成同步；阶段报告保留当时快照及阶段说明，若与本文件冲突，以本文件和 `data/*.js` 的实际数据为准。

## 7. 待办项与验收清单

以下为**交付前收尾状态**，未勾选即未完成：

- [x] 需求范围与“先本地预览/验收、用户明确同意后上传”的发布约束已确认；第二轮用户要求扩充人文内容和新增世界银行国家着色层，并授权使用子代理。
- [x] 纯静态方案、库本地化、无构建工具已确定；第二轮沿用，仅懒加载 `topojson-client`。
- [x] GIBS 能力抓取、22 个 GIBS 专题图层、4 个 Esri 无 key 底图、1 个 USGS 实时要素写入 `data/layers.js`（第一轮，保留）。
- [x] **世界银行国家着色图层（第二轮）**：`data/layers.js` 新增 15 个 worldbank 专题层；`data/countries.js` 241 几何体 + 2 补充要素；`assets/app.js` 实现国家着色、国界与弹窗；2026-12-19 夜补充 RUS/FJI 的 `antimeridianFix` 渲染修复并重跑回归。
- [x] 接口调研与样例留档（`docs/api-notes.md`、`docs/data-draft.md`、`data/samples/`）。
- [x] 第一轮目录恢复并合并入 `data/catalog.js`：当时 340 条，四类 135/133/51/21，tier 37/150/153（阶段快照）。
- [x] **第二轮人文地理扩充**：106 条候选并入，目录当前 446 条（自然 135、人文 239、技术 51、综合 21；tier 37/194/215；34 个子类，含新增“健康与疾病”“教育与科研”）；`meta.total` 一致、无占位标记。
- [x] `data/worldbank.js` 已生成：217 国、15 指标、2015–2025 年。
- [x] `data/cities.js` 已生成并接入页面：35,906 行；展示名别名清洗已实现。
- [x] `assets/app.js` 已实现动态加载 Leaflet/ECharts、路由、目录筛选与 URL 同步、详情弹窗、首页与城市搜索、气候图表、地图图层/时间/透明度、移动端面板和分享；已加入世界银行着色相关 `buildWorldBankLayer`、`ensureTopojson`、`ensureCountryBoundaries` 等。
- [x] 底图替换为 Esri 无 key 方案（street/satellite/topo/light；light 含注记层）。
- [x] 主要文档已按第二轮同步：根 `README.md`、`docs/README.md`、`docs/worldbank-layers.md`、`docs/process-log.md`（本文件）。
- [ ] 其余文档（`docs/data-sources.md`、`docs/deploy.md`、`docs/spec.md`、`docs/layers-report.md` 等）待最终核对第二轮数字后再标记“全部文档同步”。
- [x] 第一轮桌面端主流程已验证；第二轮桌面端回归通过。
- [x] **当前数据校验（第二轮）**：`node scripts/validate_data.js --verbose` 实测 PASS，ERROR=0、WARN=1（6 个 capital 为空）；目录 446、图层 4+37+1、World Bank 217/15/2015–2025、城市 35,906 行、国家边界 241+2 通过。
- [x] 图层结构与网络复核（第二轮）：`python3 scripts/verify_layers.py --json docs/layers-check.json` 实测 EXIT 0（GIBS 22/22、World Bank 15 结构校验、4/4、1/1、1/1、17/17），证据已留档。
- [x] **手机视口验收（第二轮）**：37 层、国家弹窗、图例、透明度、手机抽屉、390px 无横向溢出通过；截图在 `screenshots/*-wb*.png`。第一轮 390×844/844×390 验收亦已完成。
- [x] **第一轮最终打包**：已清理无效/重复过程文件，确认 `index.html`、`assets/`、`data/`、`vendor/`、`scripts/` 与文档齐全；调研缓存保留供复核。
- [ ] 用户本地预览（第二轮更新后）；获得明确的“可以上传 GitHub”答复。
- [ ] 创建 GitHub 仓库（暂定 `geo-atlas`，以用户确认为准）、推送、开启 GitHub Pages、验证实际 URL。
- [x] 已清理不公开的过程文件（`data/catalog2.js`、`docs/catalog-from-transcript.js`、`docs/.catalog-*`）；`gibs.xml`、`gibs_ids.txt`、`scripts/layers_caps.txt`、目录/数据草稿与样例作为调研缓存保留，上传前可再决定是否精简。
- [ ] 项目级 LICENSE：当前**无 LICENSE，待用户决定**；不擅自添加。
- [x] 按用户要求集中到新文件夹“寰宇图志”，移动后再次启动确认相对路径正常。
- [ ] 将 GitHub Pages 实际 URL 和最终验收结果补回 README 与本文件。

## 8. 第二轮工作记录（2026-12-19 晚间）

### 8.1 人文地理扩充

- **触发**：用户要求目录补充更多人文地理内容，并授权使用子代理生成候选。
- **生成与草稿**：子代理生成 106 条人文地理候选，按主题分批写入 `data/human-addons/part-1.json` 至 `part-8.json`；每条含 id/name/cat/sub/tier/levels/desc/read/sources/live/tags 等字段。`scripts/validate_data.js` 的合法子类表新增 **健康与疾病**、**教育与科研**（人文地理子类由 14 个增至 16 个，全目录合法子类共 34 个）。
- **合并与去重**：将 8 个分批文件合并进 `data/catalog.js`，按 id/name 去重并与已有条目核对，最终目录由第一轮的 **340 条增至 446 条**（新增 106 条）：
  - 自然地理 135、人文地理 239、技术形式 51、综合 21；
  - tier 1/2/3 = 37/194/215；
  - 34 个合法子类均覆盖，`meta.total = 446`。
- 历史 337/340 条等数字为第一轮阶段快照，已在第 4 节标明。

### 8.2 世界银行国家着色图层

- `data/layers.js` 新增 **15 个 worldbank 指标专题层**（GDP、人均 GDP、GDP 增速、人口、城镇化率、城镇增速、人口密度、工业占比、服务业占比、农业占比、失业率、预期寿命、互联网普及率、农业用地、农村人口占比等），与 22 个 GIBS 栅格专题层并列；地图专题层合计 **37 个**，仍为一次叠加一个专题层。
- `data/countries.js`：生成/补充国家边界数据（TopoJSON），当前 **241 个几何体 + 2 个补充要素**；另含仅渲染用的 `antimeridianFix`（RUS/FJI）。
- `assets/app.js`：新增 `buildWorldBankLayer`、`ensureTopojson`、`ensureCountryBoundaries` 等逻辑；**`topojson-client` 懒加载**，按指标给国家填色，点击国家显示指标弹窗，配有图例与透明度控制；无世界银行数据的地区保留回退显示。
- 图层数据源：`data/worldbank.js`（217 个经济体、15 个指标、2015–2025 年），页面明确为国家背景口径。
- 设计说明与实现记录写入 `docs/worldbank-layers.md`。

### 8.3 校验脚本更新与验证结果

- `scripts/validate_data.js`：加载范围新增 `data/countries.js`，支持世界银行层的结构校验；第二轮实测 **PASS，ERROR 0、WARN 1**（6 个经济体 capital 为空：CHI、GIB、HKG、ISR、MAC、PSE）。
- `scripts/verify_layers.py`：支持 `worldbank` 层的结构校验，并保留/更新 GIBS 联网校验；第二轮实测 **EXIT 0**：
  - GIBS overlays 22/22；
  - World Bank overlays 15 项结构校验通过；
  - bases 4/4、labels 1/1、features 1/1、domains 17/17。
- 第一轮的 22 专题 + 1 USGS 要素、340 条目录等验证结果保留为阶段记录。

### 8.4 浏览器回归与截图

- 桌面端第二轮回归通过：37 个专题层全部列出，世界银行国家着色与弹窗、图例、透明度控制正常；截图 `screenshots/desktop-map-wb.png`、`screenshots/desktop-map-wb-popup.png`、`screenshots/desktop-home-wb.png`。
- 手机端第二轮回归通过：手机抽屉图层列表、国家弹窗/图例/透明度可用，**390px 无横向溢出**；截图 `screenshots/mobile-map-wb.png`、`screenshots/mobile-map-wb-layers.png`、`screenshots/mobile-home-wb.png`。
- 页面级控制台错误为 0。
- 修复 RUS/FJI 跨 180° 经线填充条带后，重新执行桌面/手机回归与上述截图（无错误，条带消失）。

### 8.5 仍未完成 / 待同步

- 本小节为发布前状态：当时尚未上传；用户已于 2026-12-19 明确同意，上线记录见第 9 节。项目级 LICENSE 仍未确定。
- 项目级 LICENSE 仍未确定。
- 截至 2026-12-19 夜，根 `README.md`、`docs/README.md`、`docs/spec.md`、`docs/data-sources.md`、`docs/deploy.md`、`docs/worldbank-layers.md` 与本文件均已同步第二轮最终状态；`docs/layers-report.md`、`docs/layers-review.md`、`docs/catalog-report.md` 等阶段报告保留当时快照及阶段说明，不冒充当前状态。

### 8.6 日期变更线修复与最终收尾（2026-12-19 夜）

- **问题**：世界银行图层世界地图上出现横贯全球的橙红条带。用 Node + topojson-client 检查 `/tmp/countries_features.json`：RUS 的多边形 17（4894 点）与 28（43 点）外环、FJI 的多边形 15（10 点）外环经度跨度接近 360°，是跨 180° 经线的几何；ATA 也有极地特殊环，本次不动。
- **方案**：现成 npm `geojson-antimeridian-cut@0.1.0` 在 ATA 单 crossing 环上抛错，不采用。改用 Shapely 2.2.0 离线对 RUS/FJI 的跨线外环 unwrap、平移 -360/0/+360 后与 [-180,180] 矩形相交、按面积守恒拆片；结果写入 `data/countries.js` 的可选 `antimeridianFix.geometries`（RUS/FJI），TopoJSON 原始几何不改。RUS 由 99 个多边形变为 101，FJI 由 20 变为 21；数据文件从 763,058 字节增至 980,407 字节（957.4 KB）。
- **前端**：`ensureCountryBoundaries()` 在 `topojson.feature()` 生成并追加 extras 后，按要素 `properties.iso3` 用 `antimeridianFix.geometries` 替换 geometry；只影响浏览器渲染，不修改 TopoJSON 原始数据。
- **校验**：`scripts/validate_data.js` 增加 `antimeridianFix` 校验：ISO3 存在、类型为 Polygon/MultiPolygon、经纬度范围有效、每个环经度跨度 ≤180°；当前输出 `跨日期变更线渲染修复: 2 个（RUS、FJI）`。实测 `node scripts/validate_data.js` 为 PASS，ERROR 0、WARN 1（仍为 6 个 capital 为空）。
- **浏览器回归**：桌面世界银行图层（世界银行分组、37 层、图例、弹窗“阿尔及利亚 75.8% / 城镇化率 · 2025 年”、透明度）通过；手机 390×844（图例、抽屉、无横向溢出、焦点归还）通过；RUS/FJI 修复后检查 122 个环全部 ≤180°，无控制台错误；`screenshots/` 下 6 张第二轮截图（desktop-map-wb、desktop-map-wb-popup、desktop-home-wb、mobile-map-wb、mobile-map-wb-layers、mobile-home-wb）已重截，条带消失、无临时加载提示。
- **文档**：同步更新根 `README.md`、`docs/README.md`、`docs/spec.md`、`docs/data-sources.md`、`docs/worldbank-layers.md` 与本文件；阶段报告保留阶段快照说明。**2026-12-19 晚间用户明确同意后已上传 GitHub 并上线 Pages（见第 9 节）；项目级 LICENSE 仍未添加，由用户决定。**

## 9. 上线记录（2026-12-19）

- **授权**：用户在本地预览后于 2026-12-19 晚间直接回复“上传吧”，明确同意上传 GitHub；项目级 LICENSE 未添加（用户未要求）。
- **本地仓库**：清理 `scripts/__pycache__` 后在项目根目录初始化 Git（`main`），提交 `c77aef0`（81 个文件，34,162 行插入）；未把任何令牌写入仓库。
- **仓库与 Pages**：创建公开仓库 <https://github.com/dhb1221/geo-atlas>；推送 `main`；通过 API 启用 GitHub Pages（source branch `main`、path `/`）。站点：<https://dhb1221.github.io/geo-atlas/>。发布前隐私清理：全仓设备路径 `/sdcard/...` 已替换为 `/path/to/geo-atlas` 等占位符，`scripts/verify_layers.py` 的 `layers_js` 输出改为相对路径 `data/layers.js`，同步更新 `docs/layers-check.json`。
- **发布验证**：首次构建时线上 URL 先返回 404，第四次轮询返回 200（index 27,229 字节，title `寰宇图志 · 全球地理地图图鉴`）；Pages API `status=built`。线上关键资源 `assets/app.js`、`assets/style.css`、`data/catalog.js`、`data/layers.js`、`data/cities.js`、`data/worldbank.js`、`data/countries.js`、`vendor/leaflet.js`、`vendor/echarts.min.js` 均返回 HTTP 200。
- **线上浏览器冒烟（Chromium 无头，桌面 1280×900）**：首页显示 446 / 37 / 217，精选地图 8 张、精选图层 8 个；目录首屏 24 张卡片、“共 446 张”；`#/map?layer=wb-urban-share` 激活“城镇化率国家着色图”，37 个图层项、8 个分组、地图 canvas 存在；`#/city` 城市索引加载成功（12 个快捷城市）；四步全部通过，控制台错误 0，耗时 32 秒。检查中三个较大文件（cities/countries/echarts）在 20 秒命令行下载里只拿到部分字节但 HTTP 状态为 200；无头浏览器完整加载验证了城市索引与图层资源。
- **未决**：项目级 LICENSE 仍未添加；后续内容更新仍需先本地预览、再按需推送，GitHub Pages 会随 `main` 自动重建。
