# 世界银行国家着色图层（第二轮扩充）

> 完成日期：2026-12-19。本文记录 `#/map` 中 15 个“世界银行”分组图层的实现、口径与验收结果。图层配置在 `data/layers.js`，指标数据在 `data/worldbank.js`，国家边界在 `data/countries.js`。

## 1. 概览

地图视图除 22 个 NASA GIBS 栅格图层外，新增 15 个**世界银行国家着色图层（choropleth）**。它们复用城市视图中已有的 World Bank WDI 年度数据，将各国按指标值分为五级着色；点击国家弹出数值、年份与指标名称，鼠标悬停不额外加载网络数据。

- 分组：`世界银行`（`data/layers.js` 的 `overlays[].group`）。
- 类型：`worldbank`；时间类型固定 `static`，`defaultTime` 为 `default`。
- 数据：`data/worldbank.js` 的 15 个 WDI 指标（217 个经济体，2015–2025 年）。
- 边界：`data/countries.js`，Natural Earth 1:50m（`world-atlas` 2.0.2）+ `world-countries` 5.1.0 补充。
- 当前总数：4 个底图 + 37 个专题图层（22 GIBS + 15 世界银行）+ 1 个 USGS 实时地震要素。

国家着色图层与 GIBS 图层同属“专题图层”，**一次仍然只叠加一个专题图层**；切换到底图、时间或不透明度控件的交互保持原逻辑。

## 2. 15 个图层

| id | 名称 | WDI 代码 | 值类型 | 刻度 | 单位 |
| --- | --- | --- | --- | --- | --- |
| `wb-gdp-total` | GDP 总量国家着色图 | `NY.GDP.MKTP.CD` | gdp | 对数 | US$ |
| `wb-gdp-percap` | 人均 GDP 国家着色图 | `NY.GDP.PCAP.CD` | percap | 对数 | US$ |
| `wb-gdp-growth` | GDP 增速国家着色图 | `NY.GDP.MKTP.KD.ZG` | growth | 线性 | % |
| `wb-population` | 总人口国家着色图 | `SP.POP.TOTL` | pop | 对数 | 人 |
| `wb-urban-share` | 城镇化率国家着色图 | `SP.URB.TOTL.IN.ZS` | pct | 线性 | % |
| `wb-urban-growth` | 城镇人口增速国家着色图 | `SP.URB.GROW` | growth | 线性 | % |
| `wb-population-density` | 人口密度国家着色图 | `EN.POP.DNST` | density | 对数 | 人/km² |
| `wb-industry-share` | 工业占比国家着色图 | `NV.IND.TOTL.ZS` | pct | 线性 | % |
| `wb-services-share` | 服务业占比国家着色图 | `NV.SRV.TOTL.ZS` | pct | 线性 | % |
| `wb-agriculture-share` | 农业占比国家着色图 | `NV.AGR.TOTL.ZS` | pct | 线性 | % |
| `wb-unemployment` | 失业率国家着色图 | `SL.UEM.TOTL.ZS` | pct | 线性 | % |
| `wb-life-expectancy` | 预期寿命国家着色图 | `SP.DYN.LE00.IN` | years | 线性 | 岁 |
| `wb-internet-users` | 互联网普及率国家着色图 | `IT.NET.USER.ZS` | pct | 线性 | % |
| `wb-agricultural-land` | 农业用地占比国家着色图 | `AG.LND.AGRI.ZS` | pct | 线性 | % |
| `wb-rural-share` | 农村人口占比国家着色图 | `SP.RUR.TOTL.ZS` | pct | 线性 | % |

“值类型”（`valueKind`）用于前端的数值格式与单位换算；`scale` 决定分级前是否取对数。这些字段由 `scripts/validate_data.js` 校验。

## 3. 取值、分级与图例

- **取值年份**：每个经济体取 `data/worldbank.js` 中该指标**最新可得年份**，并非统一取 2025 年。不同国家、不同年份的数据可能同时出现在一张图上，弹窗显示实际年份。指标缺失的经济体显示为无数据，不用估算值补齐。
- **分级**：每个图层有 4 个 `breaks`（覆盖当前数据分布的四分位断点），形成 5 个分箱；`legend.stops` 与断点对应，另有第 6 个灰色色块表示无数据。GDP、人均 GDP、总人口、人口密度按对数刻度分级，其余按线性刻度。
- **色标**：每个图层的具体颜色在 `data/layers.js` 的 `legend.stops` 中；图例由 `#legendBar` 着色并显示分箱标签。灰色 `#b8b8b0` 表示无数据/不参与着色；无数据国家以较低的填充不透明度显示，仍可看到边界。
- **断点维护**：`breaks` 是配置时按当时 `data/worldbank.js` 计算并写入 `data/layers.js` 的静态数字。重新运行世界银行抓取脚本后如数值分布明显变化，需要重新计算并更新 15 个图层的 `breaks` 和 `legend.stops`；不能只换 `worldbank.js` 而沿用旧断点。当前验收时断点与数据一致，`scripts/validate_data.js` 校验 `stops.length = breaks.length + 1`、断点严格递增等结构约束。
- **图例文案**：世界银行图层的 `legend.note` 包含“灰色 = 暂无数据；年份取各经济体最新可用值”，与 GIBS 的“色标近似示意”区分。`scripts/verify_layers.py` 对两种类型分别检查必要提示语。

## 4. 边界、匹配与许可

`data/countries.js` 提供 TopoJSON 国家边界：

- 主数据：Natural Earth 1:50m（由 `world-atlas` 2.0.2 打包，公有领域）。
- 补充：`world-countries` 5.1.0（ODbL 1.0）补充直布罗陀（GIB）与图瓦卢（TUV）的边界/名称。
- TopoJSON 对象包含 `topology.objects.countries`（241 个几何体：235 个 ISO3 代码、4 个无 ISO3 的地理单元）和 `extras` 2 个补充要素。其中澳大利亚、海峡群岛的同名几何体各被拆成两片，校验器按“同名分片”允许。
- 匹配：按 `properties.iso3`（以及 `extras` 中的 ISO3）与 `data/worldbank.js` 的经济体代码关联。世界银行有 217 个经济体；一些非世界银行经济体的边界会以灰色显示，反之个别世界银行经济体若没有对应边界则不会出现在图上。弹窗使用中文国家名（来自边界属性），因此英文 WDI 名称不会直接露出。
- 许可与署名：Natural Earth 公有领域；`world-countries` 数据 ODbL 1.0；`topojson-client` v3.1.0 为 ISC 许可（`vendor/topojson-client.min.js`）；World Bank WDI 数据通常按 CC BY 4.0 发布，具体以其数据集页面为准。所有边界仅用于数据定位和着色示意，**不代表本站对国界、主权或领土主张的立场**。
- **日期变更线渲染修复（2026-12-19 补充）**：Natural Earth 原始几何中俄罗斯（RUS）和斐济（FJI）的部分外环跨 180° 经线，Leaflet 直接填充会在地图上画出横贯全球的彩色条带。`data/countries.js` 现含可选 `antimeridianFix`（`note`/`source`/`geometries`），为 RUS/FJI 保存按 180° 经线裁切并拆成两片后的**仅渲染用** GeoJSON；`ensureCountryBoundaries()` 在 `topojson.feature()` 之后按 ISO3 替换这两个要素的 geometry。TopoJSON 原始几何与官方边界主张不变。裁切用 Shapely 2.2.0 离线完成，不是运行时依赖；`scripts/validate_data.js` 会检查修复几何、坐标范围与每个环经度跨度 ≤180°。

## 5. 前端实现与交互

- `assets/app.js` 在进入世界银行图层时懒加载 `data/countries.js`、`data/worldbank.js` 与 `vendor/topojson-client.min.js`（均为本地文件），并用 `topojson.feature()` 转成 GeoJSON，再用 Leaflet GeoJSON 图层渲染。失败时显示错误提示，不展示空着色。
- 由于图层为异步构造，切换图层和离开地图时使用 `mapState.activationToken` 防止旧请求回写当前状态；重复切换不会叠加两个专题图层。
- `getOverlayOpacity`/`setOverlayOpacity` 对 GIBS 使用图层 `setOpacity`，对世界银行图层重设 GeoJSON 的 `fill-opacity` 样式；面板的不透明度滑块仍然生效。
- 缩略图：世界银行图层没有 GIBS 瓦片，`layerThumbStyle()` 依据该层 `legend.stops` 生成渐变缩略图（与地图图例一致）；这使图层列表在无网络时也能显示。
- 时间控件：世界银行图层为静态最新年份，不显示 GIBS 的日期输入；`#timeHint` 显示“年份取各经济体最新可得值”。
- 交互：进入图层后点击/点按国家打开 Leaflet 弹窗：
  - 标题：中文国家名；
  - 数值：按单位格式化（例如 `75.8%`、`US$ 1.2 万亿` 等由格式化器决定；弹窗源在 `worldBankPopupHTML()`）；
  - 说明：指标名 · 年份；
  - 明确标注“国家口径年度背景，不代表城市自身数据”。
- 首页的“精选图层”包含世界银行城镇化率图层与 GDP 总量图层，数据条/“关于”面板区分数出 GIBS 与 15 个世界银行图层。
- 限制：不做多指标叠加、不做地区下钻；对指标数值采用线性/对数分级的静态断点。边界仅用于示意，不保证每个小岛屿都可见。

## 6. 验收

**静态与数据校验**

- `node scripts/validate_data.js`：PASS，ERROR=0、WARN=1（6 个经济体 capital 为空，属已知空字段）。校验内容包括 `worldbank` 图层字段、indicator、valueKind、scale、breaks 与 legend.stops 数量/递增、图例必要提示语，以及目录关联图名。
- `python3 scripts/verify_layers.py --json docs/layers-check.json`：EXIT 0。GIBS overlays 22/22 瓦片通过；World Bank overlays 15 个（本地指标，仅结构校验）；bases 4/4；labels 1/1；features 1/1；domains 17/17。
- 特别地，`precip-daily` 的 `timeRange` 已在 2026-12-19 按最新 GIBS Domain 更新为 `2026-12-18`，`defaultTime` 同步更新。
- 日期变更线修复验证：`data/countries.js` 957.4 KB（980,407 字节）；`validate_data.js` 输出 `跨日期变更线渲染修复: 2 个（RUS、FJI）`，修复几何共 122 个环，全部经度跨度 ≤180°、0 个超限环。浏览器复测后 RUS/FJI 周边不再出现横贯条带，图例、弹窗与透明度控制正常；六张第二轮截图已重截为无临时加载提示的最终版本。

**浏览器验收（Chromium 无头，本地 HTTP 服务）**

- 桌面 1440×1000：首页显示 446 种地图类型、37 个交互图层、217 个国家·经济体；地图面板显示 37 个图层项和“世界银行”分组；激活“城镇化率国家着色图”后图例显示 5 个分箱，其中可见 `≤ 39.5%`、`59.3%–70.7%`、`> 85.9%`；点击阿尔及利亚弹窗显示 `75.8%`、`城镇化率 · 2025 年`；不透明度 45% 后样式更新。桌面截图：`screenshots/desktop-map-wb.png`、`screenshots/desktop-map-wb-popup.png`、`screenshots/desktop-home-wb.png`。
- 手机 390×844（2× 像素密度）：激活“总人口国家着色图”后图例标题为“人口”并显示 3 个可见标签；面板初始关闭，点击 `#openSheetBtn` 后打开底部抽屉（y≈151.9，h≈692.1）；页面无横向溢出；首页统计显示 446/37；控制台 0 个错误。截图：`screenshots/mobile-map-wb.png`、`screenshots/mobile-map-wb-layers.png`、`screenshots/mobile-home-wb.png`。
- 测试脚本（临时，不随项目发布）：`/tmp/test_wb.js`（桌面）、`/tmp/test_wb_mobile.js`（手机）。手机测试使用 `waitUntil:'domcontentloaded'` 并等待图例外层渲染；不使用网络拦截来伪造结果。

## 7. 已知限制

- 世界银行图层是**国家层级的年度背景数据**，不是城市自身数据，也不是同一年的全球横截面；由于各经济体最新可得年份不同，图中混合了 2015–2025 年间的不同年份。
- `breaks` 为静态配置，不随 `data/worldbank.js` 自动重算；重新抓取数据后需要维护，否则分箱标签会过时。分类器当前不提供自动分位计算。
- 边界数据为国家轮廓示意，缺小岛、无 ISO3 的争议/非主权单元、非世界银行经济体显示灰边或灰面；不能用于测绘、导航或边界主张。
- 日期变更线修复只覆盖 RUS、FJI 的普通跨线环；南极点附近的 ATA 极地几何有特殊环结构，本次未裁切（当前默认世界视口不显示其异常）。
- 运行时仍需要联网获取底图瓦片（Esri）；世界银行图层本身的数据和边界全部在本地，离线时仍可着色，但无底图。

## 8. 相关文件

- `data/layers.js`：15 个 `type:"worldbank"` overlay 的定义、breaks、legend 与 catalogNames。
- `data/worldbank.js`：217 个经济体 × 15 指标 × 2015–2025 年。
- `data/countries.js`：TopoJSON 边界与名称，`window.GEO_COUNTRIES`（含仅渲染用的 `antimeridianFix`）。
- `assets/app.js`：`ensureTopojson`、`ensureCountryBoundaries`、`worldBankColor`、`worldBankPopupHTML`、`buildWorldBankLayer`、`activateOverlay`。
- `scripts/validate_data.js`、`scripts/verify_layers.py`：结构/联网校验。
- `README.md` 的“交互地图”“质量校验”与 `docs/process-log.md` 的最新补记。
- 截图：`screenshots/desktop-map-wb*.png`、`screenshots/mobile-map-wb*.png`、`screenshots/desktop-home-wb.png`、`screenshots/mobile-home-wb.png`。
