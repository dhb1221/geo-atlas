# 寰宇图志

纯静态中文地理网站：按“自然地理、人文地理、技术形式、综合”四类浏览地图，在 Leaflet 交互地图上叠加 NASA GIBS 遥感专题图层与 15 个世界银行国家背景着色图层，并按城市查看 NASA POWER 多年气候平均（1991–2020 月度聚合，失败时回退气候态）与世界银行国家背景指标。

项目无构建步骤、无后端，所有库与数据都在仓库内；已部署到 GitHub Pages。

**在线站点**：<https://dhb1221.github.io/geo-atlas/> ｜ **源代码**：<https://github.com/dhb1221/geo-atlas>

## 功能

### 首页

- 网站定位与四类地图入口。
- 首页搜索可切换“地图 / 城市”范围：输入时给出本地建议，选中地图打开详情弹窗，选中城市进入城市气候视图。
- 展示精选地图、专题图层和数据来源概览；下方数据条说明气候、遥感专题与国家背景指标的来源。

### 地图目录

- 四大类：自然地理、人文地理、技术形式、综合；每类下分若干子类。
- 每条包含名称、层级（背景 / 市 / 镇 / 村 / 块）、tier（1–3）、说明、读图提示、数据源与标签。
- 支持按类别、子类、tier、层级和关键词筛选。
- 筛选条件同步写入地址栏 hash（`#/catalog?q=…&cat=…`），刷新或分享链接可恢复；点击条目打开详情弹窗。
- 条目总数为动态数据，以 `data/catalog.js` 的 `meta.total` 为准。当前为 446 条：自然地理 135、人文地理 239、技术形式 51、综合 21；tier 1/2/3 分别为 37/194/215 条；四类共 34 个合法子类。

### 交互地图

- Leaflet，本地 vendored，无 CDN 依赖。
- 4 个无需密钥的 Esri 底图（以 `data/layers.js` 为准）：
  - `street`：Esri World Street Map（街道）
  - `satellite`：Esri World Imagery（卫星影像）
  - `topo`：Esri World Topo Map（地形）
  - `light`：Esri World Light Gray Base（浅灰极简），叠加 Light Gray Reference 地名注记层
- 22 个 NASA GIBS 栅格专题图层，分为气候、地表、海洋、生态、人口、灾害等组；另有 15 个世界银行国家背景着色图层（“世界银行”组）和 1 个 USGS“近 24 小时地震 M2.5+”实时 GeoJSON 要素。
- GIBS 专题图层按自身时间域名（静态 / 月 / 日）提供日期选择、图例、不透明度控制；图例为**色标近似示意，以 GIBS 实际渲染为准**。
- 世界银行图层把 15 个 WDI 指标按“各经济体最新可得年份”做五级分位数着色（GDP、人均 GDP、总人口、人口密度为对数刻度）；点击国家弹出数值、年份和指标说明，无数据以灰色显示。着色是**国家口径的年度背景数据，不代表城市自身数据**。
- **一次只叠加一个专题图层**（GIBS 或世界银行图层之一）；USGS 实时要素可单独开关。
- GIBS 图层的时间范围、默认时间和 URL 以 `data/layers.js`（来源为 WMTS capabilities）为准，不使用固定的“最新日期”假设。
- 地图图层支持按分组筛选；窄屏下图层面板使用底部面板，保持地图可操作。

### 城市气候与经济

- 城市搜索：项目内含的城市地名索引（`data/cities.js`，当前 35,906 行）优先；本地无结果时先请求 Photon，再请求 Open-Meteo Geocoding，并会尝试去掉“市 / 县 / 区 / 镇 / 村 / 乡 / 街道”后缀。
- 展示名从 GeoNames 中文别名中选取规范简体名（如“上海”“深圳”“纽约”），搜索仍匹配原始别名。
- 反向地理（点击地图或使用定位得到的坐标）：BigDataCloud 为主，Photon 为后备。
- 气候：优先请求 NASA POWER 月度接口的 1991–2020 年 `T2M`（气温）与 `PRECTOTCORR`（降水率），按 12 个自然月求多年平均；**只有月度请求失败时**才回退到 NASA POWER 气候态接口（当前响应基准期为 2001–2025，精确区间解析自 `header.range`，页面显示实际期间）。降水率按当月天数换算为毫米；不做天气预报或气候预测。
- 国家背景：世界银行 WDI 15 个年度指标（GDP、人均 GDP、GDP 增速、人口、城市化率、城市人口增速、人口密度、三次产业占比、失业率、预期寿命、互联网普及率、农业用地占比等；当前数据含 217 个经济体、2015–2025 年）。页面明确标注**“国家背景，不代表城市自身数据”**；部分国家/年份为代理指标或最新可得值，不能当作城市自身的统计。
- 任一实时请求失败时给出明确错误提示，不用估算值冒充实测数据。

### 界面与适配

- 桌面与手机两种屏幕自适应；小屏使用底部导航。
- 浅色/深色主题切换（首次跟随系统，之后记住选择）。
- 页眉提供“数据说明”面板，展示数据来源、口径与使用限制。
- 四个视图使用 hash 路由（`#/home`、`#/catalog`、`#/map`、`#/city`）；页头分享按钮复制当前页面链接（含视图参数）。
- Leaflet 与 ECharts 由 `assets/app.js` 在需要时动态加载（均为本地 vendored）；`data/cities.js` 在搜索时懒加载；世界银行国家着色图层需要时再加载 `data/worldbank.js`、`data/countries.js` 与 `vendor/topojson-client.min.js`。

## 快速开始

在项目根目录执行：

```bash
python3 -m http.server 8000
```

浏览器打开 <http://localhost:8000>。手机和桌面均使用同一地址；如在手机上访问电脑启动的服务，请改用电脑的局域网 IP 并确保网络可达。

- 请通过 HTTP 访问，不要直接双击或用 `file://` 打开 `index.html`；部分浏览器的本地文件跨域策略会阻止数据文件与外部请求。
- 需要联网才能加载底图、GIBS 图层、USGS 地震、城市气候与国家指标；离线时页面应显示相应错误，而不是空白或伪造数据。
- 修改源码或数据后刷新页面即可，无需编译或打包。

## 目录结构

```text
（项目根目录）
├── index.html              四个视图的单页入口
├── assets/
│   ├── style.css           样式与响应式布局
│   └── app.js              视图、地图、图层、城市搜索与图表逻辑
├── data/
│   ├── catalog.js          地图目录数据（window.GEO_CATALOG）
│   ├── layers.js           底图、GIBS 专题图层、实时要素（window.GEO_LAYERS）
│   ├── countries.js        国家边界 TopoJSON（window.GEO_COUNTRIES，Natural Earth/world-atlas；含 RUS/FJI 日期变更线渲染修复）
│   ├── worldbank.js        世界银行年度指标（window.GEO_WORLDBANK，由脚本生成）
│   ├── cities.js           城市地名索引（window.GEO_CITIES，由脚本生成）
│   ├── human-addons/       人文地理扩充条目的分批原始草稿（开发核对用）
│   └── samples/            接口与数据结构样例（开发核对用）
├── vendor/                 Leaflet、ECharts、topojson-client 及图片资源（本地化，不带 CDN 引用）
├── scripts/
│   ├── validate_data.js    数据文件结构与约束校验
│   ├── fetch_worldbank.py  拉取世界银行指标并生成 data/worldbank.js
│   ├── fetch_worldbank_csv.py  JSON 接口失败时从 WDI CSV 端点回填指标（兜底）
│   ├── build_cities.py     从 GeoNames 生成 data/cities.js
│   ├── verify_layers.py    校验 data/layers.js，可选联网实测瓦片
│   └── layers_caps.txt、caps_report.py 等 GIBS 能力文件处理产物
├── docs/                   规格、数据源、过程记录、部署说明
├── gibs.xml、gibs_ids.txt  GIBS WMTS capabilities 原始缓存（溯源用，不参与页面加载）
└── README.md
```

`data/worldbank.js`（当前 217 国、15 指标、2015–2025 年）、`data/countries.js`（约 957 KB，241 个几何体 + 2 个补充要素，另含 RUS/FJI 的 `antimeridianFix` 渲染修复几何）与 `data/cities.js`（当前 35,906 行）是数据文件，重新生成方法见“更新数据”。所有路径均为相对路径，整个目录改名或移动后仍可使用。

## 数据来源、署名与许可

完整说明见 [docs/data-sources.md](docs/data-sources.md)。

- **底图**：Esri World Street Map、Esri World Imagery、Esri World Topo Map、Esri World Light Gray Base（另加 Light Gray Reference 注记）；© Esri 及各自数据提供方，完整署名见 `data/layers.js` 对应条目的 `attribution`。全部为无需密钥的在线瓦片服务。
- **遥感专题图层**：NASA EOSDIS GIBS（WMTS），逐层来源与时间范围见 `data/layers.js`；图例基于 GIBS 图例整理，仅作近似示意。
- **实时地震**：USGS Earthquake Hazards Program（24 小时 GeoJSON 源）。
- **城市气候**：NASA POWER 月度接口（主流程，1991–2020）与气候态接口（仅失败回退，当前基准期 2001–2025，以 `header.range` 为准）。
- **国家背景指标**：World Bank World Development Indicators，加载时保留 `meta.source`；通常按 CC BY 4.0 发布，具体以其数据集页面为准。
- **国家着色图层**：复用上述 World Bank WDI 15 个年度指标；国界来自 Natural Earth 1:50m（`world-atlas` 2.0.2 打包，公有领域）+ `world-countries` 5.1.0 补充（ODbL 1.0）；TopoJSON 由 topojson-client 3.1.0（ISC）转换。Natural Earth 原始几何中俄罗斯、斐济的外环跨 180° 经线，渲染前按 `antimeridianFix` 裁切（仅渲染用，TopoJSON 原始数据不变）。边界仅用于专题着色示意。详见 [docs/worldbank-layers.md](docs/worldbank-layers.md)。
- **城市地名**：GeoNames（CC BY 4.0）；当前索引 35,906 行，中国省级名称使用项目内置中文映射；`zh` 为别名集合（可能含繁体或简称），页面展示时清洗为规范中文名。
- **在线搜索/反向地理**：Open-Meteo Geocoding、Photon（OpenStreetMap 数据）、BigDataCloud；各自许可和服务条款以官网为准。
- **前端库**：Leaflet（BSD-2-Clause，`vendor/leaflet.*`）、Apache ECharts（Apache-2.0，`vendor/echarts.min.js`）、topojson-client 3.1.0（ISC，`vendor/topojson-client.min.js`），许可证与版权声明随库保留。

地图目录条目的文字为项目整理，其中的“数据源”是进一步查证的线索，不代表项目已获得第三方图件的再分发许可。需要复制、出版或商用任何图件时，请向原始机构确认。仓库目前没有项目级 LICENSE；是否添加及许可方式由用户决定。

## 数据口径与局限

- **多年平均不等于实时/预报**：默认值是 NASA POWER 1991–2020 的逐月多年平均；仅当月度请求失败时才回退到当前 2001–2025 气候态。两者基准期不同，不能混用，页面会显示实际期间；均不能回答“今天/下周天气”，也不描述某一个具体年份。
- **国家不等于城市**：城市化率、GDP、失业率等均为国家层级背景指标，仅用于解释城市所处的大环境；不能据此推断城市自身的统计值。缺失年份留空，近期年份可能为最新可得值或代理指标。
- **图层为近似示意**：GIBS 栅格数据有分辨率、时间覆盖与合成周期差异；色标只是近似示意，具体颜色、单位与覆盖以 GIBS 实际渲染为准。一次只叠加一个专题图层，不支持多专题合成分析。
- **世界银行图层为国家年度背景**：按各经济体最新可得年份着色，图中可能混合 2015–2025 年间的不同年份；它是国家级别背景指标，不是城市自身数据，也不是同一年份截面。断点为配置时按本地数据计算的静态值。
- **边界中立**：站点出现的国家、地区、行政区、城市和地理单元名称仅用于数据定位与说明，不表示对任何边界、主权或领土主张的立场；相关数据由第三方机构提供。
- **用途限制**：本站为学习、教学与浏览用途，不是测绘、导航、工程、应急决策或法定地理信息的权威来源。
- **在线服务会变化**：瓦片、接口、配额、字段、时间域和统计口径都可能更新；运行时以 `data/*.js` 和原始来源的实际返回为准。

## 质量校验

在项目根目录（也可在任意目录）运行：

```bash
node scripts/validate_data.js
```

脚本零依赖，会检查 `data/catalog.js`、`data/layers.js`、`data/worldbank.js`、`data/cities.js`、`data/countries.js` 的存在性、结构、字段、计数、分类/子类覆盖、tier 与层级约束、图层时间域与图例（含世界银行断点/图例）、国家/年份引用、城市行数、国家边界几何体、重复 ISO3 与日期变更线修复环（经度跨度 ≤180°）等；文件缺失或结构错误会以 ERROR 列出并返回非零退出码。若重跑结果与下文不一致，以最新实际输出为准。

**当前验收状态（2026-12-19 第二轮：人文目录扩充 + 世界银行国家着色图层）**：数据校验、图层联网复核、日期变更线渲染修复和针对新图层的桌面/手机回归已完成；**已上线 GitHub Pages**（仓库 `dhb1221/geo-atlas`，页面 <https://dhb1221.github.io/geo-atlas/>）。上线后线上冒烟验证：首页、目录首屏、世界银行城镇化率图层、城市数据加载均通过，控制台错误 0。

- `node scripts/validate_data.js`：结果 PASS，ERROR=0、WARN=1；唯一 WARN 是 6 个经济体的 `capital` 为空（CHI、GIB、HKG、ISR、MAC、PSE）。目录 446 条（自然 135、人文 239、技术 51、综合 21；tier 37/194/215）、World Bank 217 经济体/15 指标、城市 35,906 行、图层 4 个底图 + 37 个专题层（22 GIBS + 15 世界银行）+ 1 个实时要素、国家边界 241 个几何体 + 2 个补充要素、RUS/FJI 的 2 个日期变更线修复几何均通过结构校验。
- `python3 scripts/verify_layers.py --json docs/layers-check.json`：GIBS overlays 22/22、World Bank overlays 15 个（本地指标，仅结构校验）、bases 4/4、labels 1/1、features 1/1、domains 17/17，EXIT 0。
- 浏览器验收：上一轮四视图桌面/手机验收通过；第二轮针对世界银行图层的桌面与手机回归通过（37 层、世界银行分组、图例、国家弹窗、透明度、首页统计 446/37，手机抽屉和 390px 无横向溢出）。修复 RUS/FJI 跨经线填充条带后已复测并重截证据截图，见 `screenshots/desktop-map-wb*.png`、`screenshots/mobile-map-wb*.png`、`screenshots/*home-wb.png`。详见 [docs/worldbank-layers.md](docs/worldbank-layers.md)、[docs/process-log.md](docs/process-log.md) 与 [docs/layers-check.json](docs/layers-check.json)。
- `docs/` 下的质检/评审报告是各阶段的过程快照，其中的历史数字（如 337 条）和当时未完成项不代表当前状态；以 `data/*.js`、`README.md` 与脚本输出为准。

图层数据可选再做结构与联网核对：

```bash
python3 scripts/verify_layers.py --no-network   # 结构与 gibs.xml 对照
python3 scripts/verify_layers.py                 # 再用 curl 实测瓦片/时间域/GeoJSON
```

`verify_layers.py` 需要 Python 3 与 Node.js，联网模式还依赖 `curl`；退出码 0 表示全部通过，1 表示有错误。

## 更新数据

- **世界银行（15 个年度指标）**

  ```bash
  python3 scripts/fetch_worldbank.py
  ```

  默认输出 `data/worldbank.js`、年份窗口 2015–2025，其他参数（并发、重试、超时、输出路径、请求间隔等）见脚本头部注释或 `--help`。世界银行接口可能返回 502 或限流，脚本会重试并按“国家 × 指标”逐国请求；**部分失败时仍会写文件**，请阅读终端输出并重新校验，缺失值保留为空，不能手填补数据。

  若 JSON 接口持续返回 502，可在已有 `data/worldbank.js`（含国家名单和指标名称）的基础上运行兜底脚本：

  ```bash
  python3 scripts/fetch_worldbank_csv.py
  ```

  它按指标下载 World Bank WDI CSV 并回填 2015–2025 年数值，用法与缓存选项见脚本头部或 `--help`。两条通道生成的是同一数据文件，完成后同样要校验并检查 `meta.updated`。

- **城市索引**

  ```bash
  python3 scripts/build_cities.py
  ```

  从 GeoNames 的 `cities15000`、`cities5000`、`cities1000`（可选 `--include-cities500`）和 `admin1CodesASCII.txt` 生成；当前 `data/cities.js` 为 35,906 行，默认限制 15,000–40,000 行、文件不超过 2.5 MB，行数与优先级规则见脚本头部或 `--help`。重新生成后应检查 `meta.updated` 与新增/消失的重要城市。

- **专题图层**

  修改 `data/layers.js` 前先核对 GIBS 的 WMTS capabilities（`gibs.xml` 为抓取时的原始快照）；新增或改动图层后运行 `verify_layers.py`，并确认 GIBS 图例包含“色标近似示意”、世界银行图例包含“灰色 = 暂无数据”。GIBS 会调整图层集合与时间域，旧 URL 可能失效。重新抓取 `data/worldbank.js` 后，若数值分布变化，还需重算 15 个世界银行图层的 `breaks`/`legend.stops`，否则静态分级断点会过时。

- **地图目录**

  直接编辑 `data/catalog.js`，保持 `meta.total` 与 `items.length` 一致，新增条目后运行 `validate_data.js`。正文、tags 和数据源要避免把动态事实写成永久结论。

- **国家边界**

  `data/countries.js` 以 Natural Earth 1:50m（`world-atlas` 2.0.2 打包）为基础，用 `world-countries` 5.1.0 补充 GIB/TUV，经 topojson-client 3.1.0 转为 TopoJSON，并含中文名与 2 个 `extras` 要素；项目内暂无自动重建脚本。文件还内嵌仅渲染用的 `antimeridianFix`（RUS/FJI 跨 180° 裁切后的几何，用 Shapely 2.2.0 离线生成，方法见 [docs/worldbank-layers.md](docs/worldbank-layers.md)）。如果重建或替换 `countries.js`，必须重新生成并保留 `antimeridianFix`，随后运行 `validate_data.js`；丢失该字段会让世界地图重新出现横贯全球的条带。边界来源与许可见 [docs/data-sources.md](docs/data-sources.md)。

- **重新生成后的文件需要提交**：GitHub Pages 只提供仓库中的静态文件，不运行 Python/Node 脚本。

## 部署

部署目标是 **GitHub Pages**，仓库名可先按 `geo-atlas` 准备，最终以用户确认为准。

**发布流程（必须遵守）**：先在本地预览并把预览地址/结果交给用户，**只有用户明确同意后才上传 GitHub**。创建仓库、`git push`、开启 Pages 等步骤见 [docs/deploy.md](docs/deploy.md)。本项目文档编写期间未执行任何建库或上传操作。

## 免责声明

本站是静态信息页面，不提供账号、支付、上传或其他交互式服务；源码和公开数据中不应包含个人隐私、密钥、Cookie 或非公开资料。部署前请检查仓库是否误带本地临时文件、后台地址、令牌等敏感内容。站点会直接向上述第三方请求数据，用户的搜索词和坐标会发送给相应服务，请自行判断是否输入敏感位置。详细数据声明见 [docs/data-sources.md](docs/data-sources.md)。
