# 图层数据验证报告

> **后续状态（2026-12-19 收尾）**：脚本最终联网复测已通过（overlays 22/22、bases 4/4、labels 1/1、features 1/1、domains 17/17），完整 HTTP 状态与字节数见 `docs/layers-check.json`。文中的“待 lead 复测”、旧 CARTO 记录和历史 HTTP 数据均为阶段快照，最终以 `data/layers.js` 与校验 JSON 为准。

生成日期：2026-12-19  
修订日期：2026-12-19（底图替换、默认日期更新、验证状态复核）  
数据文件：`data/layers.js`（`window.GEO_LAYERS`）
验证脚本：`scripts/verify_layers.py`

## 0. 结论与复测说明

- 收录 **22 个 NASA GIBS 栅格专题图层**：png 20 个、jpg 2 个（真彩色影像、地形晕渲）；静态图层 5 个（夜间灯光、人口密度、建成区、地形晕渲、干旱灾害频率）。
- 收录 **4 个底图**：Esri World Street Map（街道）、Esri World Imagery（卫星）、Esri World Topo Map（地形）、Esri World Light Gray Base（浅灰，带 World Light Gray Reference 地名与边界注记 label 图层）。
- 收录 **1 个实时 GeoJSON 要素源**：USGS M2.5+ 近 24 小时地震。
- **验证状态**：本组没有 bash/curl 权限。旧版本（CARTO 底图、cloud-cover 2026-12-02、truecolor 2026-12-19）曾用 `web_fetch` 对真实瓦片 URL 逐个请求并得到图片响应（`unsupported content type "image/png"` 或 `"image/jpeg"`）；这些记录只对应旧配置，**不能作为当前配置的 HTTP 状态/字节证据**。当前配置（Esri 底图、cloud-cover 2026-12-01、truecolor 2026-12-18）已对个别瓦片做图片可访问性抽查，但 **HTTP 状态码与字节数（>1000）尚未由本组复测，均由 lead 重跑 `scripts/verify_layers.py` 后回填**；在回填前，相应列保留“待 lead 复测”。本报告不预写尚未发生的 HTTP 状态或字节数。
- 复测命令：

```bash
cd /path/to/geo-atlas
node --version    # verify_layers.py 用 Node 加载 layers.js 做语法与字段检查
python3 scripts/verify_layers.py --json /tmp/layers-check.json
```

  脚本会用 `curl -sS -L --connect-timeout 8 --max-time 25` 并发 4 逐个请求全部 GIBS 瓦片、底图瓦片、USGS GeoJSON，并调用 GIBS Domains 接口核对每个非静态层的 `timeRange` 首尾与 `defaultTime`。退出码 0 为全部通过；`--no-network` 只做离线核对。

## 1. 时间信息与元数据来源

- 图层能力元数据来自 `gibs.xml`（约 6.2 MB 的 WMTS Capabilities），由 lead 用 Python `xml.etree.ElementTree` 解析成 `scripts/layers_caps.txt`（507 行）。本组的 `scripts/verify_layers.py` 内置了 ElementTree 解析器（`parse_caps_layers()`），再次核对每个 `layer` 是否存在、`tms` 是否在 `TileMatrixSetLink` 中、`ext` 是否与 `Format`/`ResourceURL` 匹配；全程不对 6.2 MB XML 做整块正则。
- 每个非静态层的 `timeRange` 与 `defaultTime` 再用 GIBS Domains 接口核对：

```text
https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/{layer}/default/{tms}/all/all.xml
```

  该接口返回 `<Domain>1980-01-01/2025-04-01/P1M,...</Domain>` 形式的区间列表。很多层有缺测断档，`timeRange` 取所有区间的**最早开始日与最晚结束日**，`defaultTime` 取 `gibs.xml` 中该层的默认时间，并确认其落在某个真实区间内。月层统一使用 `YYYY-MM-01`。
- `maxNativeZoom` 取自 `GoogleMapsCompatible_LevelN` 的 N；数值与 capabilities 的 `tileMatrixSet` 一致。
- 夜间灯光（`VIIRS_Black_Marble`）的 capabilities `Time` 值为 `2012-01-01`、`2016-01-01`，按静态层约定请求 `default/default` 并已确认返回图片，因此写入 `defaultTime: "default"`、`timeKind: "static"`。其余静态层同理。
- 土地覆被 `MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual` 是**年度**数据，capabilities 的时间域为 `2001-01-01/2024-01-01/P1Y`。契约的时间类型只有 static/month/day，因此写为 `timeKind: "month"`、`timeRange: ["2001-01-01","2024-01-01"]`、`defaultTime: "2024-01-01"`；实测 `2024-06-01` 与 `2001-01-01` 也能返回图片，所以中间月份选择不会 400（2024-01-01 已在 Tile 测试中直接通过）。
- 专题图层的图例色标统一标注“近似示意”；底图本身没有图例色标。`scripts/verify_layers.py` 会检查专题图层图例的该注记与 stops 的 3–9 项、严格升序、颜色格式等。

## 2. 底图验证

| id | 名称 | 当前测试 URL（z=1, x=1, y=0） | web_fetch 结果 | 状态/字节数 | maxZoom |
|---|---|---|---|---|---|
| street | Esri World Street Map 街道 | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/1/0/1` | image/jpeg 图片响应（2026-12-19 复核） | 待 lead 复测 | 19 |
| satellite | Esri World Imagery 卫星 | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/1/0/1` | image/jpeg 图片响应（既有记录，URL 未变） | 待 lead 复测 | 19 |
| topo | Esri World Topo Map 地形 | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/1/0/1` | image/jpeg 图片响应（既有记录，URL 未变） | 待 lead 复测 | 19 |
| light | Esri World Light Gray Base 浅灰 | `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/1/0/1` | image/jpeg 图片响应（2026-12-19 复核） | 待 lead 复测 | 19 |
| light（labelUrl） | Esri World Light Gray Reference 地名与边界注记 | `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/1/0/1` | image/png 图片响应（2026-12-19 复核） | 待 lead 复测 | 同 light |

说明：

- 底图已由旧版 CARTO Voyager / CARTO light 替换为上述 Esri 服务；`light` 的 `labelUrl` 指向 World Light Gray Reference，`app.js` 在 base 之上加载 label 层，label 自身 attribution 为空以避免重复署名。
- 四个底图的 attribution 均按 Esri MapServer 当前 `copyrightText` 核对；`satellite` 为 "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community"，`topo` 为 Esri 当前提供方名单（见 §8）。
- `labelUrl` 目前尚不在 `docs/spec.md` 与 `scripts/verify_layers.py` 的校验范围内；label 瓦片的 web_fetch 抽查已记录在上表，契约和脚本由 lead 补齐（见 §8）。
- 上述 HTTP 状态码与字节数均待 lead 重跑 `verify_layers.py` 后回填；本报告不预写尚未发生的测量结果。

### 2.1 历史备选（已不采用）

旧版（本次修订前）使用 CARTO 底图，记录如下，仅供追溯：

| 旧 id | 旧底图 | 旧测试 URL（z=1, x=1, y=0） | 当时 web_fetch 结果 | 当时 maxZoom |
|---|---|---|---|---|
| street | CARTO Voyager 街道 | `https://basemaps.cartocdn.com/rastertiles/voyager/1/1/0.png` | image/png 图片响应 | 20 |
| light | CARTO light 极简 | `https://basemaps.cartocdn.com/light_all/1/1/0.png` | image/png 图片响应 | 20 |

- 旧 CARTO 模板使用 `https://basemaps.cartocdn.com/...`，**不含 `{s}` 子域**。当时 `https://a.basemaps.cartocdn.com/rastertiles/voyager/1/1/0.png` 与 `https://a.basemaps.cartocdn.com/light_all/1/1/0.png` 在 web_fetch 环境报 `web fetch failed: fetch failed`，而不带子域的官方主机名返回 image/png；为了当时网络稳定，采用无 `{s}` 模板。`{r}` 占位符保留（Leaflet 会用空串或 `@2x` 替换），当时的 `@2x` 版本也已实测返回图片。
- 当时其他底图备选：`https://tile.openstreetmap.org/1/1/0.png`、`https://a.tile.opentopomap.org/1/1/0.png` 均 `web fetch failed: fetch failed`，未采用；Esri Canvas `World_Light_Gray_Base` 当时作为极简备选记录，2026-12-19 复核后已正式采用并增加 `World_Light_Gray_Reference` label 层。
- 上述 CARTO/OSM/OpenTopoMap 内容均为旧版历史，不是当前选型结论；当前底图见本节上表。

## 3. GIBS 专题图层逐层实测

> 通用测试模板：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{layer}/default/{time}/{tms}/{z}/{y}/{x}.{ext}`，本次全部用 `z=1,y=0,x=1`。
> 结果列：`web_fetch 图片响应` 表示该 URL 成功返回 image/png 或 image/jpeg；HTTP 状态码与字节数标为“待 lead 复测”。

### 气候（6 个）

#### 1. air-temp 近地面气温（月）
- layer：`MERRA2_2m_Air_Temperature_Monthly`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_2m_Air_Temperature_Monthly/default/2026-10-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期（`{time}`）：`2026-10-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`1980-01-01` ~ `2026-10-01`；defaultTime：`2026-10-01`。

#### 2. precip 月降水量（月）
- layer：`MERRA2_Precipitation_Bias_Corrected_Monthly`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_Precipitation_Bias_Corrected_Monthly/default/2026-10-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-10-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`1980-01-01` ~ `2026-10-01`；defaultTime：`2026-10-01`。

#### 3. precip-daily 日降水率（日）
- layer：`IMERG_Precipitation_Rate`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/2026-12-17/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-12-17`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2000-06-01` ~ `2026-12-17`；defaultTime：`2026-12-17`。

#### 4. aerosol 气溶胶光学厚度（月）
- layer：`MERRA2_Aerosol_Optical_Depth_Analysis_Monthly`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_Aerosol_Optical_Depth_Analysis_Monthly/default/2026-10-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-10-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`1980-01-01` ~ `2026-10-01`；defaultTime：`2026-10-01`。

#### 5. co2 二氧化碳浓度（日）
- layer：`OCO-2_Carbon_Dioxide_Total_Column_Average`；tms：`GoogleMapsCompatible_Level8`；ext：`png`；maxNativeZoom：8。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OCO-2_Carbon_Dioxide_Total_Column_Average/default/2026-07-28/GoogleMapsCompatible_Level8/1/0/1.png`
- 测试日期：`2026-07-28`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2014-09-06` ~ `2026-07-28`；defaultTime：`2026-07-28`。该层时间域有 42 个区间、缺测较多，留白为卫星无有效反演。

#### 6. cloud-cover 云量（日）
- layer：`MODIS_Terra_Cloud_Fraction_Day`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Cloud_Fraction_Day/default/2026-12-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-12-01`（2026-12-19 复核时由 `2026-12-02` 调整）；结果：image/png 图片响应（2026-12-19 复核）；状态/字节数：待 lead 重跑后回填。
- timeRange：`2000-02-24` ~ `2026-12-02`；defaultTime：`2026-12-01`。

### 地表（7 个）

#### 7. truecolor 真彩色卫星影像（日）
- layer：`VIIRS_NOAA20_CorrectedReflectance_TrueColor`；tms：`GoogleMapsCompatible_Level9`；ext：`jpg`；maxNativeZoom：9。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/2026-12-18/GoogleMapsCompatible_Level9/1/0/1.jpg`
- 测试日期：`2026-12-18`（2026-12-19 复核时由 `2026-12-19` 调整）；结果：image/jpeg 图片响应（2026-12-19 复核）；状态/字节数：待 lead 重跑后回填。
- timeRange：`2018-01-05` ~ `2026-12-19`；defaultTime：`2026-12-18`。

#### 8. land-surface-temp 陆表温度（月）
- layer：`MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day/default/2026-11-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-11-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2000-03-01` ~ `2026-11-01`；defaultTime：`2026-11-01`。

#### 9. snow-cover 积雪覆盖率（月）
- layer：`MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct/default/2026-11-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-11-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2000-03-01` ~ `2026-11-01`；defaultTime：`2026-11-01`。Domain 分 7 段，存在缺测月份；首段为 `2000-03-01/2000-07-01`，末段为 `2022-11-01/2026-11-01`。

#### 10. land-cover 土地覆被（年度，契约按 month 建模）
- layer：`MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual`；tms：`GoogleMapsCompatible_Level8`；ext：`png`；maxNativeZoom：8。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual/default/2024-01-01/GoogleMapsCompatible_Level8/1/0/1.png`
- 测试日期：`2024-01-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- 额外测试：`2024-06-01`、`2001-01-01`、`default` 均返回 image/png，说明年度数据和中间月份请求都能出图。
- timeRange：`2001-01-01` ~ `2024-01-01`（P1Y）；defaultTime：`2024-01-01`。

#### 11. soil-moisture 土壤湿度（日）
- layer：`SMAP_L3_Passive_Day_Soil_Moisture`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/SMAP_L3_Passive_Day_Soil_Moisture/default/2026-12-16/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-12-16`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2015-03-31` ~ `2026-12-16`；defaultTime：`2026-12-16`。

#### 12. built-up 建成区（静态）
- layer：`Landsat_Human_Built-up_And_Settlement_Extent`；tms：`GoogleMapsCompatible_Level12`；ext：`png`；maxNativeZoom：12。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_Human_Built-up_And_Settlement_Extent/default/default/GoogleMapsCompatible_Level12/1/0/1.png`
- 测试日期：`default`（静态）；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：无（静态）；defaultTime：`default`。

#### 13. shaded-relief 地形晕渲（静态）
- layer：`ASTER_GDEM_Color_Shaded_Relief`；tms：`GoogleMapsCompatible_Level12`；ext：`jpg`；maxNativeZoom：12。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/ASTER_GDEM_Color_Shaded_Relief/default/default/GoogleMapsCompatible_Level12/1/0/1.jpg`
- 测试日期：`default`（静态）；结果：image/jpeg 图片响应；状态/字节数：待 lead 复测。
- timeRange：无（静态）；defaultTime：`default`。

### 海洋（4 个）

#### 14. sst 海表温度（日）
- layer：`GHRSST_L4_MUR_Sea_Surface_Temperature`；tms：`GoogleMapsCompatible_Level7`；ext：`png`；maxNativeZoom：7。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature/default/2026-12-17/GoogleMapsCompatible_Level7/1/0/1.png`
- 测试日期：`2026-12-17`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2002-06-01` ~ `2026-12-17`；defaultTime：`2026-12-17`。

#### 15. sea-ice 海冰密集度（日）
- layer：`GHRSST_L4_MUR_Sea_Ice_Concentration`；tms：`GoogleMapsCompatible_Level7`；ext：`png`；maxNativeZoom：7。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Ice_Concentration/default/2026-12-17/GoogleMapsCompatible_Level7/1/0/1.png`
- 测试日期：`2026-12-17`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2002-06-01` ~ `2026-12-17`；defaultTime：`2026-12-17`。

#### 16. sea-salinity 海表盐度（月）
- layer：`SMAP_L3_Sea_Surface_Salinity_CAP_Monthly`；tms：`GoogleMapsCompatible_Level6`；ext：`png`；maxNativeZoom：6。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/SMAP_L3_Sea_Surface_Salinity_CAP_Monthly/default/2026-09-01/GoogleMapsCompatible_Level6/1/0/1.png`
- 测试日期：`2026-09-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2015-04-01` ~ `2026-09-01`；defaultTime：`2026-09-01`。存在缺测月份。

#### 17. chlorophyll 叶绿素浓度（日）
- layer：`OCI_PACE_Chlorophyll_a`；tms：`GoogleMapsCompatible_Level7`；ext：`png`；maxNativeZoom：7。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OCI_PACE_Chlorophyll_a/default/2026-12-18/GoogleMapsCompatible_Level7/1/0/1.png`
- 测试日期：`2026-12-18`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2024-02-25` ~ `2026-12-18`；defaultTime：`2026-12-18`。

### 生态（1 个）

#### 18. ndvi NDVI 植被指数（月）
- layer：`MODIS_Terra_L3_NDVI_Monthly`；tms：`GoogleMapsCompatible_Level7`；ext：`png`；maxNativeZoom：7。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_L3_NDVI_Monthly/default/2026-11-01/GoogleMapsCompatible_Level7/1/0/1.png`
- 测试日期：`2026-11-01`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2000-03-01` ~ `2026-11-01`；defaultTime：`2026-11-01`。Domain 有 `2000-03-01/2025-03-01` 与 `2025-05-01/2026-11-01` 两段，中间缺测。

### 人口（2 个）

#### 19. night-lights 夜间灯光（静态）
- layer：`VIIRS_Black_Marble`；tms：`GoogleMapsCompatible_Level8`；ext：`png`；maxNativeZoom：8。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/default/GoogleMapsCompatible_Level8/1/0/1.png`
- 测试日期：`default`（静态；capabilities 的 Time 值为 2012/2016，本层实际按 default 请求）；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：无（静态）；defaultTime：`default`。

#### 20. population 人口密度（静态）
- layer：`GPW_Population_Density_2020`；tms：`GoogleMapsCompatible_Level7`；ext：`png`；maxNativeZoom：7。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GPW_Population_Density_2020/default/default/GoogleMapsCompatible_Level7/1/0/1.png`
- 测试日期：`default`（静态）；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：无（静态）；defaultTime：`default`。

### 灾害（2 个）

#### 21. flood 洪水淹没（日）
- layer：`MODIS_Combined_Flood_1-Day`；tms：`GoogleMapsCompatible_Level9`；ext：`png`；maxNativeZoom：9。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Combined_Flood_1-Day/default/2026-12-16/GoogleMapsCompatible_Level9/1/0/1.png`
- 测试日期：`2026-12-16`；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：`2021-01-01` ~ `2026-12-16`；defaultTime：`2026-12-16`。

#### 22. drought 干旱灾害频率（静态）
- layer：`NDH_Drought_Hazard_Frequency_Distribution_1980-2000`；tms：`GoogleMapsCompatible_Level7`；ext：`png`；maxNativeZoom：7。
- 测试 URL：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/NDH_Drought_Hazard_Frequency_Distribution_1980-2000/default/default/GoogleMapsCompatible_Level7/1/0/1.png`
- 测试日期：`default`（静态）；结果：image/png 图片响应；状态/字节数：待 lead 复测。
- timeRange：无（静态）；defaultTime：`default`；图层标题为 1980–2000 年基准期。图例单位/分级写为“相对指数”，颜色为近似示意，以 GIBS 产品说明为准。

## 4. 失败、弃用与否决的候选

底图相关的历史备选（CARTO、OpenStreetMap、OpenTopoMap）见 §2.1；本表只保留 GIBS 专题图层候选。

| 候选 | 尝试 | 结果/原因 | 处理 |
|---|---|---|---|
| `MODIS_Terra_NDSI_Snow_Cover` | 2024-12-01，`GoogleMapsCompatible_Level6` | HTTP 400（lead 已知失败记录） | 不收录；改用 `MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct`（已实测） |
| `MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual` | 2024-01-01，Level7 | HTTP 400（lead 已知失败记录） | 该层当前 capabilities 为 png、Level8；改为 Level8 后实测通过 |
| 火灾：`MODIS_Terra_Thermal_Anomalies_All` 等 | 查看 gibs_ids.txt / capabilities | 所有 `*_Thermal_Anomalies_*` 格式均为 `application/vnd.mapbox-vector-tile`（矢量），不是栅格；GOES 火点层不在该全球 WMTS 服务中 | 本次不收录“火灾”层；洪水与干旱已有栅格 |
| `AIRS_L3_Carbon_Dioxide_IR_Monthly` | 查看 capabilities 与 Domains | 月数据只到 2017-02-01（2010-01-01 起），过旧 | 不收录；用 OCO-2 日数据 |
| `AIRS_L3_Carbon_Dioxide_AIRS_AMSU_Monthly` | 查看 capabilities 与 Domains | 时间域为大量零碎区间、接近逐日，末端 2025-06-05，不符合干净的月层语义 | 不收录；用 OCO-2 日数据 |
| `AMSRU2_Sea_Ice_Concentration_12km` | 查看 capabilities / 已知可用 | 图层有效但时间止于 2025-09-01，较旧 | 替换为 `GHRSST_L4_MUR_Sea_Ice_Concentration`（到 2026-12-17） |
| 海洋叶绿素“月”层 | 在 gibs_ids.txt 与 capabilities 中找 | 没有合适的月尺度叶绿素层；候选 OCI_PACE、S3A、S3B、MERIS、SeaWiFS 等均为日尺度 | 收录 `OCI_PACE_Chlorophyll_a`（日），并在图例/说明中不声称是月数据 |

## 5. features 验证

- `usgs-quakes`：`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson`
- 验证结果：web_fetch 返回 HTTP 200，JSON 可读，`features` 列表存在（测试时 46 条）；`scripts/verify_layers.py` 会再次请求并检查 `features` 字段。
- 仅收录 USGS 实时地震 1 条；没有添加其他不稳定的第三方 GeoJSON 接口。

## 6. 图例与字段说明

- 每个 overlay 都包含契约要求的全部字段；`scripts/verify_layers.py` 检查：`id` 唯一且 kebab-case、`bases` 3–4 个、`overlays` 18–22 个、`tms` 与 `maxNativeZoom` 一致、`timeKind`/`timeRange`/`defaultTime` 合法、`desc` ≤ 60 字、`legend.stops` 3–9 个且 v 严格升序、`catalogNames` ≤ 4 个、`features` 含 USGS 接口。
- 图例单位：海表温度 °C、积雪覆盖 %、海冰密集度 %、人口密度 人/km²、夜间灯光 nW/cm²/sr、海表盐度 PSU、叶绿素 mg/m³、土壤湿度 m³/m³、气溶胶 AOD 无量纲、CO₂ ppm、NDVI 无量纲、气温/陆表温度 °C、降水 mm/day、CO₂ 浓度 ppm。
- 土地覆被、洪水、真彩色影像使用类别图例（标注类别标签，v 仅作顺序编号）；其余为连续色标。
- 所有图例 note 均写有“近似示意”，因为最终渲染色标以 GIBS 官方版本为准；`catalogNames` 只使用 `data/catalog.js` 中实际存在的目录图名。

## 7. 已知限制

1. 本组无法执行 curl；当前配置的 HTTP 状态码与字节数由 lead 重跑 `verify_layers.py` 后回填，相关位置标为“待 lead 复测”。旧版的 web_fetch 记录和旧配置结果不作为当前结论；本报告不预写尚未发生的测量值。
2. 多个 GIBS 图层（OCO-2、积雪、SST、叶绿素、土壤湿度、洪水等）的 `Domain` 是分段的，`timeRange` 只表示“最早可用—最晚可用”，不代表区间内每天都有数据。UI 选到缺测日期时瓦片可能返回空图或错误，这是 GIBS 数据本身的时间覆盖特征。
3. 土地覆被是年度产品，但契约没有 year 类型，故按 `month` + `timeRange` 建模；默认 2024-01-01。实测中间月份也可出图，但产品本身每年更新一次。
4. 干旱图层的单位与色标缺少权威图例说明，当前以“相对指数”+近似色标表达，建议后续核对 GIBS 产品页后再微调。
5. 2026-12-19 复核确认的三项待办均由 lead 另行处理：`light` 的 label 层改到专题层之上、`assets/app.js` 地图 `maxZoom` 改为 18、`docs/spec.md` 与 `scripts/verify_layers.py` 补 `labelUrl` 契约；本组未修改这些文件。详见 §8。

## 8. 复核与修订记录（2026-12-19）

复核记录另见 `docs/layers-review.md`。本轮修订如下：

- `data/layers.js`：`satellite` 的 attribution 由 `Maxar` 改为 `Vantor`；`topo` 的 attribution 更新为 Esri 当前提供方名单；`street`/`light` 已核对的准确署名保持不变。
- `docs/layers-report.md`：底图表改为当前四个 Esri 底图并单列 `light` 的 `labelUrl` 测试行；旧 CARTO 内容移入 §2.1“历史备选”；cloud-cover 的默认/测试日期改为 `2026-12-01`，truecolor 改为 `2026-12-18`；新旧验证状态已分开说明，当前配置的 HTTP 状态与字节数待 lead 回填；旧 CARTO/OSM 候选从当前失败候选表移出。
- 复核确认：22 个 overlay 的 `defaultTime` 均在各自 `timeRange` 内（17 个非静态层在闭区间内，5 个静态层为 `default`）。

以下事项均由 lead 处理（本组只读，未修改 `assets/app.js`、`docs/spec.md`、`scripts/verify_layers.py`）：

- `light` 的 label 图层当前 `zIndex=2`，低于专题层的 `zIndex=5`；将把 label 改到专题层之上，避免地名与边界注记被遮盖。
- `assets/app.js` 的地图 `maxZoom` 将改为 18（与 `docs/spec.md` 一致）。
- `docs/spec.md` 与 `scripts/verify_layers.py` 将补 `labelUrl` 契约与 label 瓦片验证。
- 重跑 `scripts/verify_layers.py` 并回填当前配置的 HTTP 状态码、content-type 与字节数；同时用 curl 核对 cloud-cover `2026-12-01` 与 truecolor `2026-12-18` 的状态与字节数。

旧配置的历史验证结果不适用于当前配置；当前配置的数据以 lead 重跑结果为准。
