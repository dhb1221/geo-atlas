# 寰宇图志 · 工程规范（团队共享）

站点名：**寰宇图志**（副标题：全球地理地图图鉴）。纯静态站，部署 GitHub Pages，
手机和电脑都要好看好用。所有资源用相对路径（Pages 子路径也能跑），第三方库放 `vendor/` 本地。

## 分工与文件所有权

- lead（主代理）：`index.html`、`assets/style.css`、`assets/app.js`、`vendor/`、最终整合与部署。
- 目录组：`data/catalog.js`、`docs/catalog-report.md`。**只写这两个文件。**
- 图层组：`data/layers.js`、`docs/layers-report.md`、`scripts/verify_layers.py`（可留）。**不改其他文件。**
- 数据接口组：`data/worldbank.js`、`data/cities.js`、`docs/api-notes.md`、`data/samples/`、`scripts/fetch_*.py`（可留）。
- QA 组：只读与验收，问题写 `docs/qa-report.md`，不直接改代码。

规范文件是唯一契约；如果发现契约有问题，在报告里说明，不要擅自改字段名。

## 页面视图（供数据组理解用途）

- `#/home`：首页，搜索入口、精选地图/图层、数据说明。
- `#/catalog`：地图目录。按 常见度 tier → 分类 排序；可按 自然/人文/技术/综合、子类、粒度（背景/市/镇/村/块）、关键词筛选。
- `#/map`：交互地图。Leaflet 在线底图 + NASA GIBS 专题图层 + 世界银行国家着色图层 + 时间选择 + 不透明度 + 图例 + 地震图层；点地图取经纬度，可送去城市面板。
- `#/city`：城市面板。搜索城市/村镇（中英文）→ 年气温曲线 + 月降水量柱状图 + 年降水量 + 国家经济/城市化指标；明确标注“国家口径、城市代理”和数据年份。

## data/catalog.js 契约

```js
window.GEO_CATALOG = {
  meta: {
    version: "2026-12",
    updated: "2026-12-19",
    total: 446,
    tiers: { "1": "高频核心", "2": "常用进阶", "3": "专业延伸" }
  },
  items: [
    {
      id: "contour-map",              // 全站唯一，kebab-case 英文
      name: "等高线地形图",            // 唯一，简洁规范中文名
      en: "Contour topographic map",  // 可选
      cat: "自然地理",                // 只能是：自然地理 | 人文地理 | 技术形式 | 综合
      sub: "地形地貌",                // 必须用下面给出的合法子类
      tier: 1,                        // 1 | 2 | 3
      levels: ["背景", "市", "镇", "村", "块"], // 非空，只能取这五个，按此顺序
      desc: "用等高线表达地表起伏、坡度与高程形态的基础地形图。", // ≤48 字
      read: "看等高线疏密判断陡缓，看闭合、弯曲与示坡线判断山顶、山谷、鞍部。", // ≤75 字，实用读图/用途要点
      sources: ["各国测绘机构大比例尺地形图", "USGS National Map", "OpenTopoMap"], // 1–3 个具体数据源/机构
      live: null,                     // 暂时一律 null；lead 之后按 catalogNames 自动关联
      tags: ["高中", "基础"]           // 可选 1–3 个，如 高中/大学/考研/规划/工程/科研/全球
    }
  ]
}
```

类别与合法子类（全部要覆盖，四类共 34 个合法子类，每个子类至少 4 条）：

- 自然地理：地质地球、地形地貌、气候气象、水文、海洋、土壤、植被生态、冰冻圈、自然灾害、资源环境
- 人文地理：人口、聚落城市、农业、工业、交通、商业服务、旅游、文化、政治、社会、历史地理、行为感知、规划区域、新兴人文、健康与疾病、教育与科研
- 技术形式：地图类型与投影、统计制图、遥感与测绘、三维与新兴、专用地图
- 综合：世界与全球、中国与区域、图集与教学

质量要求：

1. **440–460 条**（当前 446 条：自然地理 135、人文地理 239、技术形式 51、综合 21；tier 1/2/3 = 37/194/215），宁多勿漏；覆盖高中地理、大学地理、城乡规划/测绘/GIS 常见地图，以及新兴/专业地图。名称不能重复，同义地图合并（如“城市热岛图”只留一条，不要“城市热岛效应分布图”再写一条）。
2. tier 1（高频核心）**30–38 条**：必须包含 等高线地形图、地形剖面图、分层设色地形图、世界地形图、中国地形图、气候类型图、气温分布图、降水量分布图、气压带风带图、季风图、洋流图、自然带图、板块构造图、地震带图、火山分布图、水系图、流域图、世界政区图、中国政区图、人口密度图、人口金字塔、农业地域类型图、工业分布图、交通分布图、城市功能区图、土地利用图、遥感影像、GIS 图层、夜间灯光图、世界气候类型图。
3. tier 2（常用进阶）约 190–200 条（当前 194 条）；其余 tier 3。分层要合理：tier 1 是高中/通识最常考最常见的，tier 2 是大学和行业常用，tier 3 是细分专业/新兴。
4. desc 写“是什么/怎么表达”，read 写“怎么读/用来干什么”，不要空话套话；sources 用具体数据源名（如 NASA SRTM、Copernicus DEM、WorldPop、GADM、World Bank、USGS、FAOSTAT、ERA5、WorldClim、Sentinel-2、Google Open Buildings、Natural Earth 等）或具体机构/地图，不要只写“网络”“政府数据”。
5. levels 按数据可得的细化程度如实填写：宏观专题图（如世界气候类型图）通常只有“背景”，可局部到市镇；地籍/宗地图通常“村、块”；不要为了好看全填五级。
6. 文件必须是合法 JS，UTF-8，中文标点正常，无尾逗号。结尾可加 `// end`，不加 `module.exports`。
7. 用 Node 自检：能加载 `window = {}` 后 eval；统计 total、各 cat/sub 数量、tier 分布、重复 id/name、非法字段、levels 合法性；把统计写入 `docs/catalog-report.md`。

## data/layers.js 契约

```js
window.GEO_LAYERS = {
  meta: { updated: "2026-12-19", note: "..." },
  bases: [
    {
      id: "street",
      name: "街道",
      desc: "Esri World Street Map 街道与地名底图，清晰显示道路、城市与区域名称。",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      maxZoom: 19,
      attribution: "Tiles © Esri — Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, © OpenStreetMap contributors, and the GIS User Community"
    },
    {
      id: "light",
      name: "浅灰",
      desc: "Esri 浅灰极简底图（带地名与边界注记），突出专题图层而不抢画面。",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      labelUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", // 可选：叠加注记层
      maxZoom: 19,
      attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS User Community"
    }
  ],
  overlays: [
    {
      id: "air-temp",                  // 唯一 kebab-case
      name: "近地面气温",
      group: "气候",                   // 气候 | 地表 | 海洋 | 生态 | 人口 | 灾害 | 世界银行 | 其他
      type: "gibs",                    // gibs | worldbank
      layer: "MERRA2_2m_Air_Temperature_Monthly",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",                      // png | jpg
      defaultTime: "2024-12-01",       // GIBS URL 的 {Time} 段；静态层写 "default"
      timeKind: "month",               // static | month | day
      timeRange: ["1980-01-01", "2025-04-01"], // month/day 时必填，必须真实来自 capabilities；static 可省略
      opacity: 0.65,
      desc: "……（≤60字，说明图层是什么、适合看什么）",
      source: "NASA GIBS / MERRA-2",
      legend: {
        title: "2 米气温",
        unit: "°C",
        stops: [ { v: -40, c: "#313695", label: "-40" }, { v: 0, c: "#ffffbf", label: "0" }, { v: 40, c: "#a50026", label: "40" } ],
        note: "色标为近似示意，以 GIBS 实际渲染为准"
      },
      catalogNames: ["气温分布图", "等温线图"] // 关联的目录图名（可空）；lead 用它做“在目录中查看”
    },
    {
      id: "wb-gdp-total",              // 唯一 kebab-case
      name: "GDP 总量国家着色图",
      group: "世界银行",                // 世界银行图层固定用该分组
      type: "worldbank",               // gibs | worldbank
      indicator: "NY.GDP.MKTP.CD",      // 15 个 WDI 指标代码之一（见数据接口 B 节）
      valueKind: "gdp",                // gdp | percap | growth | pct | pop | density | years
      scale: "log",                    // log | linear；GDP、人均 GDP、总人口、人口密度用 log
      timeKind: "static",              // 世界银行图层固定 static
      defaultTime: "default",          // 固定 "default"
      opacity: 0.7,
      desc: "按现价美元 GDP 给各国上色，观察世界经济总量的分布。", // ≤60 字
      source: "World Bank WDI · GDP",
      legend: {
        title: "GDP",
        unit: "US$",
        stops: [ // 5 个分箱/色级，数量必须等于 breaks.length + 1；无数据另设灰色
          { v: 5289230000, c: "#ffffb2", label: "≤ 53 亿美元" },
          { v: 23369100000, c: "#fecc5c", label: "53 亿美元–234 亿美元" },
          { v: 84670200000, c: "#fd8d3c", label: "234 亿美元–847 亿美元" },
          { v: 380507000000, c: "#f03b20", label: "847 亿美元–3805 亿美元" },
          { v: 30769700000000, c: "#bd0026", label: "> 3805 亿美元" }
        ],
        note: "五级分位数分级（对数刻度）；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [5289230000, 23369100000, 84670200000, 380507000000], // 4 个严格递增断点，静态写入
      catalogNames: ["世界贸易流地图", "夜间灯光图"]
    }
  ],
  features: [
    {
      id: "usgs-quakes",
      name: "近 24 小时地震 M2.5+",
      type: "geojson",                 // 仅 geojson 点要素
      group: "灾害",
      url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",
      desc: "USGS 实时地震目录，圆点大小/颜色按震级。",
      source: "USGS Earthquake Hazards Program",
      attribution: "USGS",
      defaultOn: false,
      catalogNames: ["地震带图", "地震风险图"]
    }
  ]
}
```

图层组要求：

1. **底图 3–4 个**：当前采用 4 个**无需 API key** 的 Esri 服务——`street` = World Street Map、`satellite` = World Imagery、`topo` = World Topo Map、`light` = World Light Gray Base + World Light Gray Reference 注记。底图 `url` 必填；`labelUrl` 可选，用于在底图之上叠加注记（模板占位符同 `url`，`{s}` 需配 `subdomains`；app 会按同一 z/x/y 添加并置于底图之上、专题图层之下）。CARTO 现需 API key，已弃用。逐个用 curl 验证真实瓦片（不是 200 空壳），含 `labelUrl` 注记瓦片，记录 HTTP 状态与 content-type/大小。
2. **GIBS 专题图层 18–22 个（当前 22 个）**，覆盖：真彩色卫星（VIIRS NOAA-20 日）、近地面气温（月）、降水量（月；可再加 IMERG 日）、NDVI（月）、陆表温度（月）、积雪覆盖率（月）、海表温度（日）、海冰密集度（日）、海面盐度（月，若有）、叶绿素（月）、土壤湿度、气溶胶（月）、二氧化碳（月，若有）、云量、洪水/火灾/干旱（能拿到栅格层的）、夜间灯光（静态）、人口密度（静态）、建成区（静态）、地形晕渲（静态）、土地覆被（若有可用日期）。**必须逐个实测**：用真实的 `tms`、`time`、`ext` 拼出 `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{layer}/default/{time}/{tms}/{z}/{y}/{x}.{ext}`，z=1,y=0,x=1 或更高 zoom，校验返回 200 且 content-type 是 image/* 且字节数合理（>1KB）。失败的换日期/换 tms/换层，仍不行就不收进最终列表。**不要凭猜测把 400 的层写进去。** 用 xml.etree 解析 `gibs.xml`，不要整块正则（会卡死）。验证脚本可留 `scripts/verify_layers.py`。
3. **世界银行国家着色图层 15 个**（`type: "worldbank"`、`group: "世界银行"`；当前 overlays 共 37 个 = GIBS 22 + 世界银行 15）。字段为通用字段 `id/name/group/type/timeKind/defaultTime/opacity/desc/source/legend/catalogNames` 加专用字段 `indicator/valueKind/scale/breaks`，没有 `layer/tms/maxNativeZoom/ext/timeRange`。`indicator` 只能取下方数据接口 B 节的 15 个 WDI 指标代码；`valueKind` 取 `gdp | percap | growth | pct | pop | density | years`；`scale` 取 `log | linear`（GDP、人均 GDP、总人口、人口密度用 `log`，其余用 `linear`）；`breaks` 必须为 4 个严格递增数字，`legend.stops` 为 5 个分箱/色级（数量 = `breaks.length + 1`），另设“无数据”灰色；`timeKind` 固定 `static`、`defaultTime` 固定 `default`。数据取 `data/worldbank.js` 中各经济体的**最新可得年份**，不是统一截面；断点为按本次数据分位数静态写入，重抓数据后必须重算 `breaks` 与图例标签。国家边界来自 `data/countries.js`（Natural Earth 1:50m / world-atlas 2.0.2 + world-countries 5.1.0 补充 GIB/TUV；`meta` 含 `source/license/updated/note`，`topology.objects.countries` 为 TopoJSON `GeometryCollection` 且 `properties` 含 `iso3/name`，`extras` 为补充 Feature），浏览器端由 `vendor/topojson-client.min.js`（topojson-client 3.1.0）转换。`data/countries.js` 另含可选的 `antimeridianFix`（`note`、`source`、`geometries` 以 ISO3 为键的 Polygon/MultiPolygon GeoJSON）。当前对 RUS、FJI 保存按 180° 经线裁切后的**仅渲染用**几何；浏览器在 TopoJSON 转换后按 ISO3 替换 geometry，原始 TopoJSON 不改。校验要求修复代码存在于几何列表、类型为 Polygon/MultiPolygon、坐标经度 [-180,180]、纬度 [-90,90]、每个环经度跨度 ≤180°。运行时懒加载 `data/worldbank.js`、`data/countries.js`、`vendor/topojson-client.min.js`，不写入 `index.html` 初始脚本。
4. `timeRange` 必须来自 capabilities 的真实起始/结束日期，month/day 层才可让用户选择；month 层用 YYYY-MM-01 格式。`timeKind` 为 static 的写 `defaultTime:"default"`。
5. `maxNativeZoom` 从能力和实测确定；`tms` 字符串必须与 capabilities 一致。UI 会把图层放大显示（maxZoom 18）。
6. 图例要合理美观，stops 至少 3 个、最多 9 个（世界银行图层固定 5 个，见第 3 条），从低值到高值，配 `label`（带数值）和 `unit`。没有权威色标的注明“近似示意”。图例 title/unit 要正确（如 海表温度 °C、积雪覆盖 %、人口密度 人/km²、夜间灯光 nW/cm²/sr）。
7. `catalogNames` 用规范里的目录常见名（如 气温分布图、降水量分布图、人口密度图、夜间灯光图、土地覆被图、海冰图、海表温度图、叶绿素浓度图、积雪覆盖率图、地形晕渲图、建成区图、洪水淹没图、火灾分布图、气溶胶光学厚度图），最多 4 个。
8. `features` 至少 USGS 实时地震 1 条；如还有稳定的免费地震/火山/气旋 GeoJSON 接口可加，不要强求。
9. 写 `docs/layers-report.md`：每个图层的测试 URL/日期/HTTP 状态/字节数、timeRange、失败被弃用的候选与原因；底图 URL 验证结果；时间信息来自 capabilities 的说明。

## 数据接口组契约

### A. 地理编码与气候
写 `docs/api-notes.md`，必须实测并给出结论、准确 URL、耗时、CORS 头、响应字段和推荐方案：
- **地理编码（正向）**：至少测试 Open-Meteo geocoding 中文/英文（如 上海、沙河市、Shanghai、Shahe）、Photon（`https://photon.komoot.io/api/?q=...&lang=zh&limit=5`）、Nominatim（5–10 秒超时就放弃，记录卡顿）、BigDataCloud（若可用）。找到在本网络下稳定、支持中文或中英混合的 1–2 个方案，给出返回字段映射建议。
- **地理编码（反向，点地图用）**：测试 BigDataCloud reverse-geocode-client（中文 localityLanguage=zh）、Photon reverse；给出推荐与字段。
- **气候**：目标是用一次请求拿到某坐标 **1991–2020 多年平均的 12 个月平均气温（°C）和 12 个月降水量（mm）**及年合计，或接近的替代方案。实测：
  1. Open-Meteo archive 是否支持 `monthly=` 月度聚合（如 `monthly=temperature_2m_mean,precipitation_sum`；先测 1 年、再测 1991–2020）；若不支持记录报错。
  2. Open-Meteo 1991–2020 daily 实际耗时（已知约 15 秒）；10 年 2015–2024 的耗时。
  3. NASA POWER climatology 接口（`power.larc.nasa.gov/api/temporal/climatology/point`）是否可用、CORS、响应字段、耗时、气候基准期、单位（T2M 月均 °C；PRECTOTCORR 月均 mm/day 需乘当月天数）。
  4. 其他免费无需 key、支持 CORS 且快的方案（如 Open-Meteo 的其他端点）也可测。
  推荐首选（稳定、快、基准期明确）+ 备选，并写清楚单位换算和“该选哪个字段”的解析建议；把代表性响应存到 `data/samples/`（脱敏、截断到必要部分即可）。
- Open-Meteo 实测样例城市：上海（31.23,121.47）、拉萨（29.65,91.1）、哈尔滨（45.75,126.65）、新加坡（1.35,103.82）、布宜诺斯艾利斯（-34.6,-58.38）任选 2–3 个，记录耗时和年降水量合计。

### B. `data/worldbank.js`（静态兜底数据，按需懒加载）
```js
window.GEO_WORLDBANK = {
  meta: { source: "World Bank WDI", updated: "2026-12-19", note: "指标为国家口径，年份见数据；城市面板中作为城市所在国的国家背景展示。" },
  countries: {
    "CHN": { name: "中国", iso2: "CN", region: "东亚与太平洋", income: "中高收入", capital: "北京" }
    // 尽量覆盖全部 World Bank 经济体（≈217）
  },
  indicators: {
    "NY.GDP.MKTP.CD": {
      name: "GDP（现价美元）", short: "GDP", unit: "US$", year: 2024,
      values: { "CHN": [[2024, 18775279342664], [2023, 17794782437072]] }
      // 每个国家按年份降序、最近 10 年；value 可为 null 的年份不写；缺失国家可省略
    }
  }
}
```
运行时由 `assets/app.js` 按需懒加载，不写入 `index.html` 初始脚本。

需要指标（15 个，都用 World Bank WDI 代码）：
- `NY.GDP.MKTP.CD` GDP 现价美元
- `NY.GDP.PCAP.CD` 人均 GDP 现价美元
- `NY.GDP.MKTP.KD.ZG` GDP 年增长率
- `SP.POP.TOTL` 总人口
- `SP.URB.TOTL.IN.ZS` 城镇人口占比（城市化率）
- `SP.URB.GROW` 城镇人口年增长率
- `EN.POP.DNST` 人口密度（人/km²）
- `NV.IND.TOTL.ZS` 工业增加值占 GDP
- `NV.SRV.TOTL.ZS` 服务业增加值占 GDP
- `NV.AGR.TOTL.ZS` 农业增加值占 GDP
- `SL.UEM.TOTL.ZS` 失业率（ILO 估算）
- `SP.DYN.LE00.IN` 预期寿命
- `IT.NET.USER.ZS` 互联网使用者占比
- `AG.LND.AGRI.ZS` 农业用地占比
- `SP.RUR.TOTL.ZS` 农村人口占比

要求：脚本带重试（World Bank 偶发 5xx/WAF，加浏览器 UA，必要时换时间范围/逐指标拉取）；用 `format=json` 和 `per_page=1000`（或分页）；抓不到时记录失败，但能把已拿到的写出来。`countries` 中文名/地区/收入组通过 World Bank country 接口（`language=zh` 若可用）或 REST Countries translations 补全；拿不到就留英文名并注明。最终用 Node 校验 JS 可加载、指标齐全、无 NaN，统计每个指标国家数/最新年份，写入 `docs/api-notes.md`。数据量控制：15 指标 × ~217 国家 × 最多 10 年 ≈ 合理，不要超过约 2.5MB。

### C. `data/cities.js`（本地中文城市/城镇检索索引，懒加载）
```js
window.GEO_CITIES = {
  meta: { source: "GeoNames cities1000/cities5000/cities15000 + alternatenames", updated: "2026-12-19", note: "本地索引用于快速中文搜索；更细的村/镇走在线地理编码。" },
  fields: ["name", "zh", "lat", "lon", "cc", "adm1", "pop"],
  rows: [["Beijing", "北京", 39.9075, 116.39723, "CN", "北京市", 11716620], ...]
}
```
数据源：GeoNames 公开下载（`https://download.geonames.org/export/dump/cities5000.zip` / `cities15000.zip` / `cities1000.zip`），alternatenames 字段里抽出中文名（CJK 字符，选最常用一个，多个用 `/` 连接上限 2 个）。优先级：有中文名 + 人口大的先收；目标 15,000–40,000 行，文件尽量 ≤ 2.5MB（压缩前）。人口阈值可自定，但必须覆盖：中国所有地级市、县级市、常见县/镇（有中文名优先），全球首都和主要城市。字段中 `zh` 无则空字符串；`adm1` 用 GeoNames admin1 名称（可英文）；`pop` 数字。若 cities1000 太大，可以只留有人口中 zh 或 pop≥50000 的行。写脚本 `scripts/build_cities.py` 可留。用 Node 校验行数、字段长度、经纬度范围、文件大小，并写进 `docs/api-notes.md`。

## 附录：地图词表（供目录组逐类覆盖，不要求逐词一个不少，但不要缺类）

- 自然：地质图、岩性图、地层图、构造图、板块构造图、地震带图、火山分布图、地磁图、重力异常图、地热图、矿产图、能源资源图、古地理图、第四纪地质图、地质灾害图、地面沉降图、工程地质图、地震小区划图、地应力图、地下水资源图；等高线地形图、分层设色地形图、世界/中国地形图、地形剖面图、地貌类型图、地貌区划图、坡度图、坡向图、起伏度图、切割深度图、流水/喀斯特/黄土/风沙/丹霞/雅丹/冰川/冻土/海岸/火山/重力地貌图、海底地形图、等深线图、三维地形图、DEM、数字高程模型；气候类型图、气候区划图、气温分布图、等温线图、气温距平图、降水分布图、等降水量线图、气压图、等压线图、风场图、季风图、气压带风带图、干湿区图、积温图、无霜期图、日照图、太阳辐射图、气候资源图、天气图、卫星云图、雷达回波图、台风路径图、寒潮路径图、暴雨洪涝图、干旱分布图、热浪图、沙尘暴路径图、空气质量图、气候风险图、气候情景图；水系图、流域图、分水岭图、流量图、径流模数图、汛期图、含沙量图、结冰期图、流速图、河流补给类型图、湖泊/沼泽/水库/湿地分布图、地下水图、等水位线图、地下水埋深图、水资源图、水能资源图、洪涝风险图、干旱风险图、水质图、水污染图、水循环示意图；海图、水深图、等深线图、海温图、盐度图、海水密度图、洋流图、潮汐图、海浪图、海冰图、海洋生态图、珊瑚礁图、渔业分布图、海洋资源图、海洋污染图、海洋保护区图、专属经济区图、海岸带图、海岸线变化图、风暴潮图、海啸风险图、赤潮图；土壤类型图、土壤区划图、土壤质地分布图、土壤 pH 图、土壤有机碳图、土壤侵蚀图、水土流失图、土地退化图、盐碱化图、沙漠化图、土壤污染图、土壤肥力图；植被类型图、自然带图、森林/草原/荒漠分布图、生物群系图、生态区图、物种分布图、生物多样性图、自然保护区图、生态功能区图、生态脆弱性图、生态修复图、病虫害图、外来物种图、森林火灾风险图、碳储量图、碳循环图；冰川分布图、冰盖图、海冰图、积雪图、冻土图、冰川变化图、海平面上升影响图；地震风险图、火山灾害图、滑坡风险图、泥石流风险图、灾害风险图、易损性图、避灾场所图、应急设施图；土地利用图、土地覆被图、土地利用变化图、矿产/能源/土地/森林资源图、生态足迹图、全球气候变化图、碳排放图、环境污染图、环境质量图、可持续发展图。
- 人文：人口密度/分布/增长/出生率/死亡率/自然增长率/年龄结构/人口金字塔/性别比/劳动力/迁移/流动/容量/承载力/民族/语言/宗教/教育/贫困/健康医疗/老龄化图；城市分布/规模/体系/城市群/都市圈/城市土地利用/功能区/地价/城市扩张/城中村/城市交通/通勤/城市热岛/城市灾害/城市体检/村落/传统村落/乡村振兴/夜间灯光/贫民窟图；农业类型/农业地域类型/作物分布/耕地/粮食产量/农业产值/农业区位/农业现代化/农业灾害/农业生态/精准农业/设施农业/灌溉/化肥农药/畜牧/渔业/面源污染图；工业分布/工业基地/工业类型/制造业/资源型城市/老工业基地/高新技术产业/产业园区/产业转移/产业链/工业区位/工业污染/企业分布/工业用地规划图；铁路图、公路图、高速公路图、水运图、航空图、管道图、港口图、机场图、枢纽图、交通网密度图、可达性图、客流量图、物流图、交通规划图、交通灾害图、地铁轻轨图、公交线路图、航线图、航道图、物流节点图；商业中心/商圈/服务业/金融网点/电子商务/物流配送/消费市场/商业网点/POI图；旅游资源/景点/线路/收入/环境容量/影响/规划/民宿/乡村旅游图；文化区/文化景观/文化遗产/文化产业/文化扩散/风俗/非遗/历史街区图；行政区划图、边界图、领土图、世界政区图、中国政区图、地缘政治图、国际组织图、选举图、政策分区图、军事图、安全图、海洋权益图、冲突热点图；教育/医疗/卫生/贫困/住房/福利/犯罪/社区/公共服务/性别/儿童/老年/疫情/社会福利图；历史政区/历史人口/历史城市/历史交通/历史土地利用/历史贸易图、古地图、历史灾害图、历史环境变化图、历史地名图；心理地图、认知地图、出行/通勤/休闲/消费行为图、感知评价图；国土空间规划图、城市规划图、土地利用规划图、主体功能区图、生态红线图、乡村振兴规划图、区域地图、流域地图、经济区图、城市群规划图、三区三线图、控制性详细规划图、修建性详细规划图、村庄规划图、城市更新图；健康地理图、体育地理图、媒体地理图、信息地理图、数字地理图、网络空间图、犯罪地理图、选举地理图、军事地理图、海洋地缘图、极地地缘图、太空地理图、供应链风险图、全球地缘经济图。
- 技术/综合：普通地图、专题地图、统计地图（分级统计图、点值图、符号图、饼图、柱状图、玫瑰图、人口金字塔、三角坐标图）、等值线图、剖面图、示意图、三维地形图、DEM、遥感影像、航空影像、正射影像 DOM、数字线划图 DLG、地籍图/宗地图、街景图、建筑轮廓图、实景三维/数字孪生、地下管线图、行政区划边界数据、普查小区图、基层治理网格图、邮政编码图、选区图、统计区划图、热力图、流地图、变形地图、小多图、交互地图、电子地图、实景地图、手绘地图、心理地图、古地图、GIS 图层、叠加分析图、缓冲区图、网络分析图、空间插值图、地形图分幅、航海图、航空图、工程图、规划图、旅游图。

（目录组同时参考 `docs/spec.md` 的类别/子类/字段约束；数据源可用 NASA、USGS、ESA、Copernicus、World Bank、FAO、WorldPop、GADM、Natural Earth、OpenStreetMap、各国测绘/统计机构等。）
