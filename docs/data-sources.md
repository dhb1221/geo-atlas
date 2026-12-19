# 数据源、署名与口径

> 核对日期：2026-12-19。外部服务与数据会更新，运行时的范围、默认时间和指标年份**以 `data/*.js` 的实际内容和原始来源为准**。本页不表示本站已经获得任何第三方图件的再分发许可。

## 1. 地图目录（`data/catalog.js`）

目录是把常见地图“是什么、怎么看、去哪里继续查”整理成的中文索引，包含名称、分类、粒度、tier、说明、读图提示、数据源线索和标签。条目数是动态的，以文件的 `meta.total` 为准。

当前数据（2026-12-19 第二轮：人文地理扩充）：`data/catalog.js` 共 446 条——自然地理 135、人文地理 239、技术形式 51、综合 21；tier 1/2/3 分别为 37/194/215 条；四类共 34 个合法子类。目录统计数据最终以文件内的 `meta.total` 与校验脚本输出为准。

- 参考来源概览（每条条目的 `sources` 字段为准，下面只是常见机构示例）：

| 领域 | 常见参考机构 / 图集（示例） | 在目录中的用途 |
| --- | --- | --- |
| 地质、构造、矿产 | 中国地质调查局、USGS National Geologic Map Database、OneGeology、ICGEM | 地质图、构造图、矿产图、地磁/重力图 |
| 地形、地貌、测绘 | USGS National Map、Natural Earth、OpenTopoMap、各国测绘机构 | 等高线、地形剖面、DEM、地貌类型 |
| 气候、气象、水文 | 中国气象局/国家气候中心、NOAA、ECMWF ERA5、WorldClim、HydroSHEDS、GEBCO | 气候类型、等温线、等降水量线、流域、海底地形 |
| 遥感、生态、灾害 | NASA（GIBS、SRTM）、ESA/Copernicus、USGS Landsat、CIESIN | 植被指数、土地覆被、遥感影像、灾害风险 |
| 人口、城市、社会经济 | World Bank、CIESIN、Natural Earth、各国统计机构 | 人口密度、城市体系、经济地图 |
| 图集、教学、专题 | 中国国家地图集、学校教材、专业学会与行业机构 | 综合图、教学示意图、专题图 |

- 用途：科普与读图学习；`read` 为读图提示，`sources` 为延伸阅读线索，**不是**本站已内嵌这些图件。
- 更新：手工维护，版本与日期见 `meta.version` / `meta.updated`。
- 许可与署名：目录文字为本项目整理；来源机构名称只作引用和检索线索。部分第三方图件受版权或使用条款限制，需要时请直接向原机构确认，不要从本目录“再分发”图件。
- 注意：目录中的名称、分类和读图提示可能存在整理误差，以原始图件/机构说明为准。

## 2. 交互地图

运行时使用的是 `data/layers.js`，截至核对日的配置为 **4 个 Esri 无密钥底图 + 22 个 NASA GIBS 栅格专题层 + 15 个世界银行国家着色图层 + 1 个 USGS 实时地震要素**（专题层共 37 个）。专题层一次只叠加一层（GIBS 或世界银行图层之一）；图例色标是近似示意，**以 GIBS 实际渲染为准**。

### 2.1 底图

| 配置 id | 名称 | 服务 | 最大缩放 | 署名 |
| --- | --- | --- | --- | --- |
| `street` | 街道 | Esri World Street Map | 19 | Tiles © Esri — Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, © OpenStreetMap contributors, and the GIS User Community |
| `satellite` | 卫星影像 | Esri World Imagery | 19 | Tiles © Esri — Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community |
| `topo` | 地形 | Esri World Topo Map | 19 | Tiles © Esri — Sources: Esri, HERE, Garmin, Intermap, increment P Corp., GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), (c) OpenStreetMap contributors, and the GIS User Community |
| `light` | 浅灰 | Esri World Light Gray Base（另加 Esri World Light Gray Reference 注记，配置在 `labelUrl`） | 19 | Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS User Community |

- 说明：当前 4 个底图均为无需密钥的 Esri 在线瓦片服务；**没有 OpenTopoMap，也没有 CARTO dark / 夜间底图**；地形底图是 **Esri World Topo Map**。`data/layers.js` 是最终依据。
- 瓦片地址保存在 `data/layers.js` 的 `url` 与 `labelUrl` 字段：街道/卫星/地形/浅灰分别为 `server.arcgisonline.com/ArcGIS/rest/services/` 下的 `World_Street_Map`、`World_Imagery`、`World_Topo_Map`、`Canvas/World_Light_Gray_Base`，注记层为 `Canvas/World_Light_Gray_Reference`，模板均为 `.../MapServer/tile/{z}/{y}/{x}`。
- 用途：作为栅格专题层和地震要素的地理底图；在地图控件中显示署名。
- 更新与可用性：由 Esri 提供，属于第三方在线瓦片服务，可能受网络、配额和服务条款影响；本项目仅使用带署名的公开瓦片接口，不批量下载。商业或高流量使用前请核对 Esri 的许可条款。

### 2.2 NASA GIBS 专题图层

服务：NASA EOSDIS GIBS WMTS（EPSG:3857，`GoogleMapsCompatible_LevelN`）。
通用瓦片模板：`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{layer}/default/{time}/{tms}/{z}/{y}/{x}.{ext}`。

| 名称（`id`） | 分组 | GIBS 产品图层 ID | 时间类型 | `timeRange` | `defaultTime` |
| --- | --- | --- | --- | --- | --- |
| 近地面气温（`air-temp`） | 气候 | `MERRA2_2m_Air_Temperature_Monthly` | 月 | 1980-01-01 ~ 2026-10-01 | 2026-10-01 |
| 月降水量（`precip`） | 气候 | `MERRA2_Precipitation_Bias_Corrected_Monthly` | 月 | 1980-01-01 ~ 2026-10-01 | 2026-10-01 |
| 日降水率（`precip-daily`） | 气候 | `IMERG_Precipitation_Rate` | 日 | 2000-06-01 ~ 2026-12-17 | 2026-12-17 |
| 气溶胶光学厚度（`aerosol`） | 气候 | `MERRA2_Aerosol_Optical_Depth_Analysis_Monthly` | 月 | 1980-01-01 ~ 2026-10-01 | 2026-10-01 |
| 二氧化碳浓度（`co2`） | 气候 | `OCO-2_Carbon_Dioxide_Total_Column_Average` | 日 | 2014-09-06 ~ 2026-07-28 | 2026-07-28 |
| 云量（`cloud-cover`） | 气候 | `MODIS_Terra_Cloud_Fraction_Day` | 日 | 2000-02-24 ~ 2026-12-02 | 2026-12-02 |
| NDVI 植被指数（`ndvi`） | 生态 | `MODIS_Terra_L3_NDVI_Monthly` | 月 | 2000-03-01 ~ 2026-11-01 | 2026-11-01 |
| 真彩色卫星影像（`truecolor`） | 地表 | `VIIRS_NOAA20_CorrectedReflectance_TrueColor` | 日（jpg） | 2018-01-05 ~ 2026-12-19 | 2026-12-19 |
| 陆表温度（`land-surface-temp`） | 地表 | `MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day` | 月 | 2000-03-01 ~ 2026-11-01 | 2026-11-01 |
| 积雪覆盖率（`snow-cover`） | 地表 | `MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct` | 月 | 2000-03-01 ~ 2026-11-01 | 2026-11-01 |
| 土地覆被（`land-cover`） | 地表 | `MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual` | 月（年度产品） | 2001-01-01 ~ 2024-01-01 | 2024-01-01 |
| 土壤湿度（`soil-moisture`） | 地表 | `SMAP_L3_Passive_Day_Soil_Moisture` | 日 | 2015-03-31 ~ 2026-12-16 | 2026-12-16 |
| 建成区（`built-up`） | 地表 | `Landsat_Human_Built-up_And_Settlement_Extent` | 静态 | — | `default` |
| 地形晕渲（`shaded-relief`） | 地表 | `ASTER_GDEM_Color_Shaded_Relief` | 静态（jpg） | — | `default` |
| 海表温度（`sst`） | 海洋 | `GHRSST_L4_MUR_Sea_Surface_Temperature` | 日 | 2002-06-01 ~ 2026-12-17 | 2026-12-17 |
| 海冰密集度（`sea-ice`） | 海洋 | `GHRSST_L4_MUR_Sea_Ice_Concentration` | 日 | 2002-06-01 ~ 2026-12-17 | 2026-12-17 |
| 海表盐度（`sea-salinity`） | 海洋 | `SMAP_L3_Sea_Surface_Salinity_CAP_Monthly` | 月 | 2015-04-01 ~ 2026-09-01 | 2026-09-01 |
| 叶绿素浓度（`chlorophyll`） | 海洋 | `OCI_PACE_Chlorophyll_a` | 日 | 2024-02-25 ~ 2026-12-18 | 2026-12-18 |
| 夜间灯光（`night-lights`） | 人口 | `VIIRS_Black_Marble` | 静态 | — | `default` |
| 人口密度（`population`） | 人口 | `GPW_Population_Density_2020` | 静态 | — | `default` |
| 洪水淹没（`flood`） | 灾害 | `MODIS_Combined_Flood_1-Day` | 日 | 2021-01-01 ~ 2026-12-16 | 2026-12-16 |
| 干旱灾害频率（`drought`） | 灾害 | `NDH_Drought_Hazard_Frequency_Distribution_1980-2000` | 静态 | — | `default` |

- 分组统计：气候 6、地表 7、海洋 4、生态 1、人口 2、灾害 2，共 22 个；文件类型 png 20、jpg 2；静态层 5 个。
- 来源与所属产品：MERRA-2、GPM IMERG、OCO-2、MODIS Terra/Combined、VIIRS NOAA-20 / Black Marble、SMAP、Landsat、ASTER GDEM、GHRSST MUR、PACE OCI、CIESIN GPW v4.11、CIESIN NDH。每条 `source` 字段均以 `NASA GIBS / …` 标注。
- 时间范围来自 GIBS WMTS Capabilities 的 time domain，瓦片 URL 已实测返回图片。**这些范围是配置时的快照，GIBS 会滚动更新；如需新的日期，需要更新 `data/layers.js` 的 `defaultTime`/`timeRange` 并重跑校验。** 年度土地覆被、静态层等产品的真实频率可能与时间输入控件的月/日粒度不同，以产品说明为准。
- 署名：NASA EOSDIS GIBS；引用时建议写“NASA EOSDIS GIBS / NASA POWER；数据产品作者见各产品页”。NASA 数据通常可公开使用，但具体产品可能包含其他机构数据（如 CIESIN），请以对应产品页为准，不要暗示 NASA 为本项目背书。
- 注意：图例数值与颜色是为阅读而做的近似映射，不是产品原始色标的精确复制；**以 GIBS 实际渲染为准**。部分产品存在缺测、云遮挡或日期间隔，属正常现象。
- 已验证后放弃的候选示例：`MODIS_Terra_NDSI_Snow_Cover`（瓦片 400）、早期土地覆被原分辨率（瓦片 400）、火点层（返回矢量瓦片格式，不适合作为栅格叠加）、AIRS CO₂（数据过旧）、AMSRU2 海冰（已停止更新）、月尺度叶绿素候选缺失等。详情见 `docs/layers-report.md`。

### 2.3 世界银行国家着色图层

- 配置：`data/layers.js` 的专题层中 15 个 `type: "worldbank"`、`group: "世界银行"` 图层，与 3.5 的 15 个 WDI 指标一一对应（GDP 总量、人均 GDP、GDP 增速、总人口、城镇化率、城镇人口增速、人口密度、工业占比、服务业占比、农业占比、失业率、预期寿命、互联网普及率、农业用地占比、农村人口占比）。时间类型固定为静态，不提供日期选择。
- 数据来源：复用 `data/worldbank.js` 的 15 个 WDI 年度指标，当前为 217 个经济体、2015–2025 年。每个经济体、每个指标取该指标最新可得年份，**不是统一的某一年**；图中可能同时混合 2015–2025 年间的不同年份，弹窗显示实际年份，缺失值不着色。
- 边界数据：`data/countries.js`（约 957 KB）提供 TopoJSON 国家边界。主数据为 Natural Earth 1:50m（由 `world-atlas` 2.0.2 打包，公有领域），并由 `world-countries` 5.1.0（ODbL 1.0）补充直布罗陀（GIB）与图瓦卢（TUV）；由 topojson-client 3.1.0（ISC）转换。文件含 241 个几何体（235 个唯一 ISO3 + 4 个无 ISO3 的地理单元）和 2 个补充要素，澳大利亚（AUS）、海峡群岛（CHI）各有 2 个同名分片。边界与名称仅用于着色示意，**不作为国界或领土主张依据**。
- 日期变更线修复：原始 Natural Earth 几何中俄罗斯（RUS）、斐济（FJI）的若干外环跨 180° 经线，直接在 Leaflet 中填充会形成横贯地图的条带。`data/countries.js` 因此增加可选的 `antimeridianFix`（`note`/`source`/`geometries`），保存 RUS/FJI 经 180° 裁切并拆成两片后的**仅渲染用** GeoJSON 几何；`assets/app.js` 在 `topojson.feature()` 后按 ISO3 替换这两个要素的 geometry。TopoJSON 原始数据、名称与国界主张不变。裁切使用 Shapely 2.2.0 离线生成，仅属构建期预处理，不是网站运行依赖；`scripts/validate_data.js` 会检查修复几何类型、坐标范围和每个环经度跨度 ≤180°。
- 数据口径：按指标值分为五级着色；GDP 总量、人均 GDP、总人口、人口密度使用对数刻度，其余指标为线性刻度。无数据（含无对应边界）显示为灰色 `#b8b8b0`。`breaks`/`legend.stops` 是配置时按当时 `data/worldbank.js` 计算的静态断点，重新抓取 `worldbank.js` 后如数值分布变化，需重算并同步更新。
- 图例与来源提示：`legend.note` 保留“灰色 = 暂无数据；年份取各经济体最新可用值”，来源提示标注 World Bank WDI。该层是**国家口径的年度背景数据，不代表城市自身数据**，也不是同一年的全球横截面。实现与验收细节见 `docs/worldbank-layers.md`。

### 2.4 USGS 实时地震

| 项目 | 内容 |
| --- | --- |
| 地址 | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson` |
| 内容 | 近 24 小时、震级 M2.5+ 的地震事件；随 USGS 更新 |
| 用途 | 交互地图上的实时点要素（圆点大小/颜色按震级）；默认关闭，可手动开启 |
| 署名 | U.S. Geological Survey（USGS），`attribution: "USGS"` |
| 注意 | 属于实时观测目录，不是地震预测；USGS 数据作为美国联邦政府作品通常属公有领域，但仍建议署名；接口不可用时应有清晰提示 |

## 3. 城市气候与经济（`#/city`）

### 3.1 城市地名索引 `data/cities.js`

- 来源：GeoNames 公开数据导出（`cities15000`、`cities5000`、`cities1000`，可选 `cities500`），网址 `https://download.geonames.org/export/dump/`。许可 **CC BY 4.0**，需署名 GeoNames。
- 生成脚本：`scripts/build_cities.py`。当前 `data/cities.js` 共 **35,906 行**（2026-12-19），覆盖 234 个国家和地区代码（`cc`）。字段：`name`（GeoNames 主名，多为英文/拼音）、`zh`（中文别名，最多 2 个，以 `/` 连接，可为空）、`lat`、`lon`、`cc`、`adm1`、`pop`；中国的省级名映射为中文，其他地区 `adm1` 为英文。
- 用途：本地城市搜索索引，避免每次搜索都请求外部服务；这是“优先本地索引”的数据基础。行数受约 1.5 万–4 万行及文件大小限制，因此**不是完整地名库**，可能漏掉小地名，中文名也可能出现繁简或不同译名。
- 展示与搜索：`assets/app.js` 展示时会把 `zh` 别名清洗为规范简体名（例如“上海”“深圳”“纽约”），但搜索仍匹配完整原始别名和主名；`zh` 原字段可能含繁体或简称。
- 更新：由脚本重新生成；当前数据日期看 `meta.updated`。重新生成后请检查行数、`meta.updated` 与新增/消失的城市。

### 3.2 正向地理编码（后备）

- 首选本地 `data/cities.js`。本地索引无结果或不可用时，才回退到外部地点搜索：
  - Photon：`https://photon.komoot.io/api/?q={q}&limit=8`（当前在线回退先请求；公开实例有速率限制，中文查询可能返回英文名）
  - Open-Meteo Geocoding：`https://geocoding-api.open-meteo.com/v1/search?name={q}&count=6&language=zh&format=json`（Photon 无结果时请求，并会去掉“市/县/区/镇/村/乡/街道”后缀再试）
- 用途：地名 → 经纬度/候选地点；只取查询所需字段，不批量抓取。
- 许可与注意：Open-Meteo 为非商业免费服务，署名和使用条款以官网为准；Photon 使用 OpenStreetMap 数据（ODbL），公开服务按尽力而为提供。任一接口失败或超时，界面应提示错误而不是编造坐标；具体回退顺序以 `assets/app.js` 为准。

### 3.3 反向地理编码

- BigDataCloud Reverse Geocode Client：`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude={lat}&longitude={lon}&localityLanguage=zh`，用于点选地图时获取国家/地区、城市等名称，并据此匹配 World Bank 经济体。无需密钥；返回地名的语言以实际响应为准。
- Photon Reverse：`https://photon.komoot.io/reverse?lon={lon}&lat={lat}&limit=1`，作为后备；实测可能优先返回 POI 而非城市名，因此只作兜底。
- 注意：两者都是在线的第三方服务，有可用性和速率限制，不承诺 SLA；失败或只返回粗略位置时，城市面板应保持国家背景与城市自身数据的区分，并给出说明。其返回名称不代表本站对边界或归属的主张。

### 3.4 气候：NASA POWER 月度平均（主）与气候态（回退）

- 主流程：NASA POWER Monthly API。
  `https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M,PRECTOTCORR&community=RE&longitude={lon}&latitude={lat}&format=JSON&start=1991&end=2020`
  前端对 1991–2020 年按自然月求多年平均，得到 12 个月气温 `T2M`（°C）和降水率 `PRECTOTCORR`（mm/day）；基于 MERRA-2 再分析。月值缺测/非数值（如 `-999`）会被跳过，基准期固定为 1991–2020。
- 回退：**仅当月度请求失败**（网络错误、超时或数据缺月份）时，才请求 NASA POWER Climatology API：
  `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=RE&longitude={lon}&latitude={lat}&format=JSON`
  当前响应基准期为 2001–2025（25 年），精确区间解析自响应 `header.range`；解析不到时页面显示默认的 2001–2025。回退后页面显示实际期间，不把它写成 1991–2020。
- 换算：`PRECTOTCORR` 是日均速率，展示为月降水量时需乘以当月天数（前端用 2 月 28.25 天等近似值），年降水量为 12 个月之和；`T2M` 为月平均气温。
- 口径：这些是多年气候平均，**不是某一年的实际天气、天气预报或气候预测**。1991–2020 与回退时可能出现的 2001–2025 基准期不同，不能混用或互换。
- 失败处理：月度与回退都失败、返回格式异常或缺少月份时，页面应显示明确错误，不展示伪造曲线。公开接口的参数、基准期、配额和可用性可能变化，以请求时的实际返回为准。
- 已评估但未用于气候主流程：Open-Meteo archive 的 `monthly=precipitation_sum` 实测不可用（400），不能提供月降水月值聚合；Open-Meteo archive 日值曾评估为备选，未接入当前流程。

### 3.5 国家背景：World Bank WDI

- 服务：World Bank API v2，`https://api.worldbank.org/v2/`；脚本抓取 `country/{ISO3}/indicator/{CODE}?format=json&per_page=1000`，数据来源为 World Development Indicators（WDI），年度数据。
- 当前数据（2026-12-19）：`data/worldbank.js` 含 **217 个经济体、15 个指标、2015–2025 年**；`meta.note` 说明来自 World Bank WDI 指标 CSV 批量下载，缺失年份不写入。
- 生成脚本：`scripts/fetch_worldbank.py` 默认抓取 2015–2025 年，最多保留每国每指标最近 10 年，逐国请求并带重试；其 meta 中记录 source 与日期。2026-12-19 实测：逐国 JSON 接口可用；批量 `country/all/indicator/...` 与 `language=zh` 参数在该网络返回 502（WAF），因此中国国家名由脚本内置的中文名表补全（该表来自 i18n-iso-countries，MIT），首都保留英文。
- CSV 通道：`scripts/fetch_worldbank_csv.py` 从 World Bank 指标 CSV 下载端点按指标取数并回填同一文件；它需要先用 `fetch_worldbank.py` 生成含国家名单和指标名称的基础 `data/worldbank.js`。当前文件即带 CSV 来源标注。两条通道都只保留 2015–2025 年、已有经济体；CSV 的数值可能比 JSON 更新或更旧，以文件 `meta.updated` 和校验为准。
- 15 个指标：

| WDI 代码 | 页面名称 | 单位 |
| --- | --- | --- |
| `NY.GDP.MKTP.CD` | GDP（现价美元） | 美元 |
| `NY.GDP.PCAP.CD` | 人均 GDP（现价美元） | 美元 |
| `NY.GDP.MKTP.KD.ZG` | GDP 年增长率 | % |
| `SP.POP.TOTL` | 总人口 | 人 |
| `SP.URB.TOTL.IN.ZS` | 城镇人口占比（城市化率） | % |
| `SP.URB.GROW` | 城镇人口年增长率 | % |
| `EN.POP.DNST` | 人口密度 | 人/km² |
| `NV.IND.TOTL.ZS` | 工业增加值占 GDP | % |
| `NV.SRV.TOTL.ZS` | 服务业增加值占 GDP | % |
| `NV.AGR.TOTL.ZS` | 农业增加值占 GDP | % |
| `SL.UEM.TOTL.ZS` | 失业率 | % |
| `SP.DYN.LE00.IN` | 人均预期寿命 | 岁 |
| `IT.NET.USER.ZS` | 互联网用户占比 | % |
| `AG.LND.AGRI.ZS` | 农业用地占比 | % |
| `SP.RUR.TOTL.ZS` | 农村人口占比 | % |

- 用途：城市所在国家的年度经济、人口、城市化与结构背景，同时供交互地图的 15 个世界银行国家着色图层使用（见 2.3）；页面会标注年份。
- **重要口径**：这些是“国家背景，不代表城市自身数据”，不能据此推断某城市的人均收入、失业率等。World Bank 指标可能来自估算、模型或代理口径，城市化率等在部分经济体使用代理/最新可得年份；不同国家/指标的 `year` 不同，以 `data/worldbank.js` 中的年份与 WDI 原始说明为准。World Bank 对国家/地区的名称和收入分组只是数据源标签，本站不因此表达任何政治主张。
- 许可：World Bank 开放数据通常以 CC BY 4.0 发布，具体以数据集页面为准；使用时应署名 World Bank / WDI。加载数据时保留 `meta.source`。
- 更新：重新运行脚本会覆盖 `data/worldbank.js` 并把 `meta.updated` 改为当天；接口失败时会保留已取得的数据并以退出码提醒。使用 CSV 兜底脚本时先确认基础文件存在，生成后请检查警告、缺失指标与 `meta.updated`。

## 4. 软件库

- Leaflet（`vendor/leaflet.js`、`vendor/leaflet.css`，BSD-2-Clause）、Apache ECharts（`vendor/echarts.min.js`，Apache-2.0）与 topojson-client 3.1.0（`vendor/topojson-client.min.js`，ISC）均本地 vendored，保留各自许可与版权声明，不依赖 CDN。
- Leaflet 与 ECharts 的 JS 由 `assets/app.js` 在进入地图/城市视图时动态加载；两者没有放进 `index.html` 的同步脚本。世界银行国家着色图层启用时，还会按需加载 topojson-client、`data/countries.js`（约 957 KB）与 `data/worldbank.js`，不随首屏同步加载。
- 站点本身不含服务端、数据库或统计/追踪代码；城市搜索与地图仍会把搜索词、坐标等发往上述外部服务，具体请求范围以 `assets/app.js` 为准。

## 5. 通用注意事项

- 所有地图边界、地名和区域名称仅用于定位与展示，**本站不表达任何政治边界主张**。
- 任何实时/在线接口均可能失败；界面应给出错误提示，不用演示数据冒充真实结果。
- 目录、图层、指标与气候数据只供学习参考，不构成导航、工程、投资或法律依据。
- 若上游数据更新、改名或下线，请在本地更新并验收，再经用户明确同意后上传。
