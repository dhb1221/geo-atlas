/* 寰宇图志 · 交互地图图层与数据源
 * 所有 GIBS 图层的 layer / tms / ext / maxNativeZoom / 时间范围均来自
 * gibs.xml（WMTS Capabilities）核对，并用真实瓦片 URL 实测过。
 * 实测记录与失败候选见 docs/layers-report.md。
 */
window.GEO_LAYERS = {
  meta: {
    updated: "2026-12-19",
    note: "22 个 NASA GIBS 栅格专题图层、15 个世界银行国家着色图层与 4 个底图；GIBS 瓦片已验证为图片响应，时间范围与 time domain 核对一致。"
  },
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
      id: "satellite",
      name: "卫星影像",
      desc: "Esri World Imagery 高分辨率卫星影像，适合观察地表纹理与城市形态。",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      maxZoom: 19,
      attribution: "Tiles © Esri — Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community"
    },
    {
      id: "topo",
      name: "地形",
      desc: "Esri World Topo Map 地形与地名底图，适合查看地貌与区域位置。",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      maxZoom: 19,
      attribution: "Tiles © Esri — Sources: Esri, HERE, Garmin, Intermap, increment P Corp., GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), (c) OpenStreetMap contributors, and the GIS User Community"
    },
    {
      id: "light",
      name: "浅灰",
      desc: "Esri 浅灰极简底图（带地名与边界注记），突出专题图层而不抢画面。",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      labelUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      maxZoom: 19,
      attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS User Community"
    }
  ],
  overlays: [
    {
      id: "air-temp",
      name: "近地面气温",
      group: "气候",
      type: "gibs",
      layer: "MERRA2_2m_Air_Temperature_Monthly",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-10-01",
      timeKind: "month",
      timeRange: ["1980-01-01", "2026-10-01"],
      opacity: 0.7,
      desc: "MERRA-2 月均 2 米气温，观察全球冷热格局与季节变化。",
      source: "NASA GIBS / MERRA-2",
      legend: {
        title: "2 米气温",
        unit: "°C",
        stops: [
          { v: -40, c: "#313695", label: "-40" },
          { v: -20, c: "#4575b4", label: "-20" },
          { v: 0, c: "#ffffbf", label: "0" },
          { v: 20, c: "#fdae61", label: "20" },
          { v: 40, c: "#a50026", label: "40" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["气温分布图", "等温线图"]
    },
    {
      id: "precip",
      name: "月降水量",
      group: "气候",
      type: "gibs",
      layer: "MERRA2_Precipitation_Bias_Corrected_Monthly",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-10-01",
      timeKind: "month",
      timeRange: ["1980-01-01", "2026-10-01"],
      opacity: 0.7,
      desc: "MERRA-2 偏差校正月降水率，适合看全球降水带与干湿分布。",
      source: "NASA GIBS / MERRA-2",
      legend: {
        title: "月降水率",
        unit: "mm/day",
        stops: [
          { v: 0, c: "#f7fbff", label: "0" },
          { v: 1, c: "#c6dbef", label: "1" },
          { v: 2, c: "#6baed6", label: "2" },
          { v: 5, c: "#41ab5d", label: "5" },
          { v: 10, c: "#fec44f", label: "10" },
          { v: 20, c: "#d7301f", label: "20" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["降水量分布图", "等降水量线图"]
    },
    {
      id: "precip-daily",
      name: "日降水率",
      group: "气候",
      type: "gibs",
      layer: "IMERG_Precipitation_Rate",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-12-18",
      timeKind: "day",
      timeRange: ["2000-06-01", "2026-12-18"],
      opacity: 0.7,
      desc: "GPM IMERG 日降水率，适合追踪强降水过程与热带对流。",
      source: "NASA GIBS / GPM IMERG",
      legend: {
        title: "日降水率",
        unit: "mm/day",
        stops: [
          { v: 0, c: "#f7fbff", label: "0" },
          { v: 1, c: "#c6dbef", label: "1" },
          { v: 5, c: "#6baed6", label: "5" },
          { v: 10, c: "#41ab5d", label: "10" },
          { v: 25, c: "#fe9929", label: "25" },
          { v: 50, c: "#a50f15", label: "50" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["降水量分布图", "洪涝风险图"]
    },
    {
      id: "aerosol",
      name: "气溶胶光学厚度",
      group: "气候",
      type: "gibs",
      layer: "MERRA2_Aerosol_Optical_Depth_Analysis_Monthly",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-10-01",
      timeKind: "month",
      timeRange: ["1980-01-01", "2026-10-01"],
      opacity: 0.65,
      desc: "MERRA-2 月均气溶胶光学厚度，反映沙尘、烟霾与大气浑浊度。",
      source: "NASA GIBS / MERRA-2",
      legend: {
        title: "气溶胶光学厚度",
        unit: "无量纲",
        stops: [
          { v: 0, c: "#f7fbff", label: "0" },
          { v: 0.2, c: "#c6dbef", label: "0.2" },
          { v: 0.5, c: "#fdae6b", label: "0.5" },
          { v: 1, c: "#e6550d", label: "1" },
          { v: 1.5, c: "#a63603", label: "1.5" },
          { v: 2, c: "#67000d", label: "2" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["空气质量图"]
    },
    {
      id: "co2",
      name: "二氧化碳浓度",
      group: "气候",
      type: "gibs",
      layer: "OCO-2_Carbon_Dioxide_Total_Column_Average",
      tms: "GoogleMapsCompatible_Level8",
      maxNativeZoom: 8,
      ext: "png",
      defaultTime: "2026-07-28",
      timeKind: "day",
      timeRange: ["2014-09-06", "2026-07-28"],
      opacity: 0.7,
      desc: "OCO-2 大气二氧化碳柱平均浓度，观察排放源与季节波动。",
      source: "NASA GIBS / OCO-2",
      legend: {
        title: "二氧化碳柱平均浓度",
        unit: "ppm",
        stops: [
          { v: 400, c: "#313695", label: "400" },
          { v: 405, c: "#4575b4", label: "405" },
          { v: 410, c: "#74add1", label: "410" },
          { v: 415, c: "#abd9e9", label: "415" },
          { v: 420, c: "#fee090", label: "420" },
          { v: 425, c: "#fdae61", label: "425" },
          { v: 430, c: "#d73027", label: "430" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准；留白为卫星无有效反演。"
      },
      catalogNames: ["碳排放图", "全球气候变化图"]
    },
    {
      id: "cloud-cover",
      name: "云量",
      group: "气候",
      type: "gibs",
      layer: "MODIS_Terra_Cloud_Fraction_Day",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-12-01",
      timeKind: "day",
      timeRange: ["2000-02-24", "2026-12-02"],
      opacity: 0.65,
      desc: "MODIS 日云量（云覆盖率），适合观察云系分布与天气系统。",
      source: "NASA GIBS / MODIS Terra",
      legend: {
        title: "云量（云覆盖率）",
        unit: "%",
        stops: [
          { v: 0, c: "#08306b", label: "0" },
          { v: 20, c: "#4292c6", label: "20" },
          { v: 40, c: "#9ecae1", label: "40" },
          { v: 60, c: "#deebf7", label: "60" },
          { v: 80, c: "#f7fbff", label: "80" },
          { v: 100, c: "#ffffff", label: "100" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["卫星云图"]
    },
    {
      id: "ndvi",
      name: "NDVI 植被指数",
      group: "生态",
      type: "gibs",
      layer: "MODIS_Terra_L3_NDVI_Monthly",
      tms: "GoogleMapsCompatible_Level7",
      maxNativeZoom: 7,
      ext: "png",
      defaultTime: "2026-11-01",
      timeKind: "month",
      timeRange: ["2000-03-01", "2026-11-01"],
      opacity: 0.75,
      desc: "MODIS 月均归一化植被指数，反映植被覆盖与生长状况。",
      source: "NASA GIBS / MODIS Terra",
      legend: {
        title: "归一化植被指数（NDVI）",
        unit: "无量纲",
        stops: [
          { v: -0.2, c: "#8c510a", label: "-0.2" },
          { v: -0.1, c: "#bf812d", label: "-0.1" },
          { v: 0, c: "#dfc27d", label: "0" },
          { v: 0.1, c: "#f6e8c3", label: "0.1" },
          { v: 0.2, c: "#c7eae5", label: "0.2" },
          { v: 0.4, c: "#80cdc1", label: "0.4" },
          { v: 0.6, c: "#35978f", label: "0.6" },
          { v: 0.8, c: "#01665e", label: "0.8" }
        ],
        note: "NDVI 低于 0 多为水体；色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["植被类型图", "森林资源图"]
    },
    {
      id: "truecolor",
      name: "真彩色卫星影像",
      group: "地表",
      type: "gibs",
      layer: "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
      tms: "GoogleMapsCompatible_Level9",
      maxNativeZoom: 9,
      ext: "jpg",
      defaultTime: "2026-12-18",
      timeKind: "day",
      timeRange: ["2018-01-05", "2026-12-19"],
      opacity: 1,
      desc: "VIIRS 每日真彩色影像，可清楚看到陆地、海洋、云雪与海冰。",
      source: "NASA GIBS / VIIRS NOAA-20",
      legend: {
        title: "真彩色影像",
        unit: "类别",
        stops: [
          { v: 0, c: "#1f4e79", label: "0 水体/阴影" },
          { v: 1, c: "#5a8f3c", label: "1 植被/陆地" },
          { v: 2, c: "#f2f2f2", label: "2 云/雪/冰" }
        ],
        note: "真彩色为 RGB 合成，无定量色标；此处为影像判读的近似示意。"
      },
      catalogNames: ["卫星云图"]
    },
    {
      id: "land-surface-temp",
      name: "陆表温度",
      group: "地表",
      type: "gibs",
      layer: "MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-11-01",
      timeKind: "month",
      timeRange: ["2000-03-01", "2026-11-01"],
      opacity: 0.7,
      desc: "MODIS 月均白天陆表温度，反映地表受热与城市热岛差异。",
      source: "NASA GIBS / MODIS Terra",
      legend: {
        title: "白天陆表温度",
        unit: "°C",
        stops: [
          { v: -40, c: "#313695", label: "-40" },
          { v: -20, c: "#4575b4", label: "-20" },
          { v: 0, c: "#ffffbf", label: "0" },
          { v: 20, c: "#fdae61", label: "20" },
          { v: 40, c: "#d73027", label: "40" },
          { v: 60, c: "#a50026", label: "60" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["气温分布图"]
    },
    {
      id: "snow-cover",
      name: "积雪覆盖率",
      group: "地表",
      type: "gibs",
      layer: "MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-11-01",
      timeKind: "month",
      timeRange: ["2000-03-01", "2026-11-01"],
      opacity: 0.75,
      desc: "MODIS 月均积雪覆盖率，适合查看北半球积雪范围季节变化。",
      source: "NASA GIBS / MODIS Terra",
      legend: {
        title: "积雪覆盖率",
        unit: "%",
        stops: [
          { v: 0, c: "#1f4e79", label: "0" },
          { v: 10, c: "#3b6ea5", label: "10" },
          { v: 20, c: "#6baed6", label: "20" },
          { v: 40, c: "#9ecae1", label: "40" },
          { v: 60, c: "#c6dbef", label: "60" },
          { v: 80, c: "#e6f2ff", label: "80" },
          { v: 100, c: "#ffffff", label: "100" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["积雪图"]
    },
    {
      id: "land-cover",
      name: "土地覆被",
      group: "地表",
      type: "gibs",
      layer: "MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual",
      tms: "GoogleMapsCompatible_Level8",
      maxNativeZoom: 8,
      ext: "png",
      defaultTime: "2024-01-01",
      timeKind: "month",
      timeRange: ["2001-01-01", "2024-01-01"],
      opacity: 0.75,
      desc: "MODIS IGBP 年度土地覆被分类，展示森林、农田、城市与荒漠。",
      source: "NASA GIBS / MODIS Combined",
      legend: {
        title: "IGBP 土地覆被类型",
        unit: "类别",
        stops: [
          { v: 0, c: "#0000ff", label: "0 水体" },
          { v: 1, c: "#006400", label: "1 常绿针叶林" },
          { v: 2, c: "#00cc00", label: "2 灌丛" },
          { v: 3, c: "#ffcc00", label: "3 草原" },
          { v: 4, c: "#ffff00", label: "4 农田" },
          { v: 5, c: "#ff0000", label: "5 城市" },
          { v: 6, c: "#ffffff", label: "6 冰雪" },
          { v: 7, c: "#cc9966", label: "7 荒漠" }
        ],
        note: "类别配色为近似示意；完整 IGBP 分类以 GIBS 色标为准。该层按年更新，可用日期为每年 1 月 1 日。"
      },
      catalogNames: ["土地利用图", "植被类型图"]
    },
    {
      id: "soil-moisture",
      name: "土壤湿度",
      group: "地表",
      type: "gibs",
      layer: "SMAP_L3_Passive_Day_Soil_Moisture",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-12-16",
      timeKind: "day",
      timeRange: ["2015-03-31", "2026-12-16"],
      opacity: 0.7,
      desc: "SMAP 表层土壤湿度，适合观察旱涝、灌溉与地表水分变化。",
      source: "NASA GIBS / SMAP",
      legend: {
        title: "表层土壤湿度",
        unit: "m³/m³",
        stops: [
          { v: 0.02, c: "#8c510a", label: "0.02" },
          { v: 0.05, c: "#bf812d", label: "0.05" },
          { v: 0.1, c: "#dfc27d", label: "0.1" },
          { v: 0.2, c: "#f6e8c3", label: "0.2" },
          { v: 0.3, c: "#c7eae5", label: "0.3" },
          { v: 0.4, c: "#5ab4ac", label: "0.4" },
          { v: 0.5, c: "#01665e", label: "0.5" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["干旱风险图", "土壤类型图"]
    },
    {
      id: "built-up",
      name: "建成区",
      group: "地表",
      type: "gibs",
      layer: "Landsat_Human_Built-up_And_Settlement_Extent",
      tms: "GoogleMapsCompatible_Level12",
      maxNativeZoom: 12,
      ext: "png",
      defaultTime: "default",
      timeKind: "static",
      opacity: 0.75,
      desc: "Landsat 全球建成区与聚落范围，用于识别城市扩展与人口密集区。",
      source: "NASA GIBS / Landsat",
      legend: {
        title: "建成区覆盖度",
        unit: "%",
        stops: [
          { v: 0, c: "#f7f7f7", label: "0" },
          { v: 10, c: "#fee5d9", label: "10" },
          { v: 20, c: "#fcbba1", label: "20" },
          { v: 40, c: "#fc9272", label: "40" },
          { v: 60, c: "#fb6a4a", label: "60" },
          { v: 80, c: "#de2d26", label: "80" },
          { v: 100, c: "#a50f15", label: "100" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["建成区图", "城市群分布图"]
    },
    {
      id: "shaded-relief",
      name: "地形晕渲",
      group: "地表",
      type: "gibs",
      layer: "ASTER_GDEM_Color_Shaded_Relief",
      tms: "GoogleMapsCompatible_Level12",
      maxNativeZoom: 12,
      ext: "jpg",
      defaultTime: "default",
      timeKind: "static",
      opacity: 1,
      desc: "ASTER GDEM 地形晕渲，清晰呈现山脉、高原与盆地起伏。",
      source: "NASA GIBS / ASTER GDEM",
      legend: {
        title: "地形高程（晕渲）",
        unit: "m",
        stops: [
          { v: 0, c: "#1a9641", label: "0" },
          { v: 200, c: "#a6d96a", label: "200" },
          { v: 500, c: "#ffffbf", label: "500" },
          { v: 1000, c: "#d9b38c", label: "1000" },
          { v: 2000, c: "#8c510a", label: "2000" },
          { v: 3000, c: "#bf812d", label: "3000" },
          { v: 5000, c: "#f5f5f5", label: "5000" }
        ],
        note: "高程色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["数字高程模型 DEM"]
    },
    {
      id: "sst",
      name: "海表温度",
      group: "海洋",
      type: "gibs",
      layer: "GHRSST_L4_MUR_Sea_Surface_Temperature",
      tms: "GoogleMapsCompatible_Level7",
      maxNativeZoom: 7,
      ext: "png",
      defaultTime: "2026-12-17",
      timeKind: "day",
      timeRange: ["2002-06-01", "2026-12-18"],
      opacity: 0.7,
      desc: "GHRSST MUR 日海表温度，适合观察洋流、暖池与海洋热浪。",
      source: "NASA GIBS / GHRSST MUR",
      legend: {
        title: "海表温度",
        unit: "°C",
        stops: [
          { v: -2, c: "#313695", label: "-2" },
          { v: 2, c: "#4575b4", label: "2" },
          { v: 8, c: "#74add1", label: "8" },
          { v: 14, c: "#abd9e9", label: "14" },
          { v: 20, c: "#fee090", label: "20" },
          { v: 26, c: "#fdae61", label: "26" },
          { v: 30, c: "#d73027", label: "30" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["海表温度图"]
    },
    {
      id: "sea-ice",
      name: "海冰密集度",
      group: "海洋",
      type: "gibs",
      layer: "GHRSST_L4_MUR_Sea_Ice_Concentration",
      tms: "GoogleMapsCompatible_Level7",
      maxNativeZoom: 7,
      ext: "png",
      defaultTime: "2026-12-17",
      timeKind: "day",
      timeRange: ["2002-06-01", "2026-12-18"],
      opacity: 0.75,
      desc: "GHRSST MUR 日海冰密集度，观察南北极海冰范围与边缘冰区。",
      source: "NASA GIBS / GHRSST MUR",
      legend: {
        title: "海冰密集度",
        unit: "%",
        stops: [
          { v: 0, c: "#08306b", label: "0" },
          { v: 15, c: "#2171b5", label: "15" },
          { v: 30, c: "#4292c6", label: "30" },
          { v: 50, c: "#6baed6", label: "50" },
          { v: 70, c: "#9ecae1", label: "70" },
          { v: 85, c: "#c6dbef", label: "85" },
          { v: 100, c: "#ffffff", label: "100" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["海冰图"]
    },
    {
      id: "sea-salinity",
      name: "海表盐度",
      group: "海洋",
      type: "gibs",
      layer: "SMAP_L3_Sea_Surface_Salinity_CAP_Monthly",
      tms: "GoogleMapsCompatible_Level6",
      maxNativeZoom: 6,
      ext: "png",
      defaultTime: "2026-09-01",
      timeKind: "month",
      timeRange: ["2015-04-01", "2026-09-01"],
      opacity: 0.7,
      desc: "SMAP 月均海表盐度，反映降水、蒸发与洋流混合特征。",
      source: "NASA GIBS / SMAP",
      legend: {
        title: "海表盐度",
        unit: "PSU",
        stops: [
          { v: 30, c: "#4a2386", label: "30" },
          { v: 32, c: "#2b6cb0", label: "32" },
          { v: 34, c: "#2c7fb8", label: "34" },
          { v: 35, c: "#41b6c4", label: "35" },
          { v: 36, c: "#a1d99b", label: "36" },
          { v: 37, c: "#fdae6b", label: "37" },
          { v: 38, c: "#e34a33", label: "38" },
          { v: 40, c: "#7f0000", label: "40" }
        ],
        note: "色标为近似示意，以 GIBS 实际渲染为准。"
      },
      catalogNames: ["海水盐度图"]
    },
    {
      id: "chlorophyll",
      name: "叶绿素浓度",
      group: "海洋",
      type: "gibs",
      layer: "OCI_PACE_Chlorophyll_a",
      tms: "GoogleMapsCompatible_Level7",
      maxNativeZoom: 7,
      ext: "png",
      defaultTime: "2026-12-18",
      timeKind: "day",
      timeRange: ["2024-02-25", "2026-12-18"],
      opacity: 0.75,
      desc: "PACE OCI 日叶绿素 a 浓度，指示浮游植物与海洋生产力。",
      source: "NASA GIBS / PACE OCI",
      legend: {
        title: "叶绿素 a 浓度",
        unit: "mg/m³",
        stops: [
          { v: 0.01, c: "#440154", label: "0.01" },
          { v: 0.05, c: "#414487", label: "0.05" },
          { v: 0.1, c: "#2a788e", label: "0.1" },
          { v: 0.3, c: "#22a884", label: "0.3" },
          { v: 1, c: "#7ad151", label: "1" },
          { v: 3, c: "#fde725", label: "3" },
          { v: 10, c: "#fdae61", label: "10" },
          { v: 30, c: "#d73027", label: "30" }
        ],
        note: "浓度色标为近似示意，以 GIBS 实际渲染为准；留白为云或无效反演。"
      },
      catalogNames: ["渔业分布图", "海洋污染图"]
    },
    {
      id: "night-lights",
      name: "夜间灯光",
      group: "人口",
      type: "gibs",
      layer: "VIIRS_Black_Marble",
      tms: "GoogleMapsCompatible_Level8",
      maxNativeZoom: 8,
      ext: "png",
      defaultTime: "default",
      timeKind: "static",
      opacity: 0.9,
      desc: "VIIRS 夜间灯光辐射，展示城市灯光、人口与人类活动强度。",
      source: "NASA GIBS / VIIRS Black Marble",
      legend: {
        title: "夜间灯光辐亮度",
        unit: "nW/cm²/sr",
        stops: [
          { v: 0, c: "#000000", label: "0" },
          { v: 0.1, c: "#0b1a3a", label: "0.1" },
          { v: 0.5, c: "#3b1c6b", label: "0.5" },
          { v: 1, c: "#8c2d8c", label: "1" },
          { v: 2, c: "#d95f0e", label: "2" },
          { v: 5, c: "#fdae61", label: "5" },
          { v: 10, c: "#ffffcc", label: "10" },
          { v: 30, c: "#ffffff", label: "30" }
        ],
        note: "色标为近似示意；高密度城市辐亮度可能超出图例上限。"
      },
      catalogNames: ["夜间灯光图"]
    },
    {
      id: "population",
      name: "人口密度",
      group: "人口",
      type: "gibs",
      layer: "GPW_Population_Density_2020",
      tms: "GoogleMapsCompatible_Level7",
      maxNativeZoom: 7,
      ext: "png",
      defaultTime: "default",
      timeKind: "static",
      opacity: 0.7,
      desc: "GPW v4.11 2020 年人口密度，适合查看全球人口分布格局。",
      source: "NASA GIBS / CIESIN GPW v4.11",
      legend: {
        title: "人口密度",
        unit: "人/km²",
        stops: [
          { v: 0, c: "#fff7bc", label: "0" },
          { v: 1, c: "#fee391", label: "1" },
          { v: 5, c: "#fec44f", label: "5" },
          { v: 10, c: "#fe9929", label: "10" },
          { v: 50, c: "#ec7014", label: "50" },
          { v: 100, c: "#cc4c02", label: "100" },
          { v: 500, c: "#993404", label: "500" },
          { v: 1000, c: "#662506", label: "1000+" }
        ],
        note: "按 GPW v4.11 2020 年密度分级，色标为近似示意。"
      },
      catalogNames: ["人口密度图"]
    },
    {
      id: "flood",
      name: "洪水淹没",
      group: "灾害",
      type: "gibs",
      layer: "MODIS_Combined_Flood_1-Day",
      tms: "GoogleMapsCompatible_Level9",
      maxNativeZoom: 9,
      ext: "png",
      defaultTime: "2026-12-16",
      timeKind: "day",
      timeRange: ["2021-01-01", "2026-12-16"],
      opacity: 0.85,
      desc: "MODIS 日洪水淹没范围，快速识别江河洪涝与滞洪区。",
      source: "NASA GIBS / MODIS Flood",
      legend: {
        title: "洪水淹没范围",
        unit: "类别",
        stops: [
          { v: 0, c: "#1f78b4", label: "0 常年水体" },
          { v: 1, c: "#41b6c4", label: "1 季节性/混合水体" },
          { v: 2, c: "#e41a1c", label: "2 洪水" }
        ],
        note: "类别配色为近似示意；完整淹没分类以 GIBS 产品色标为准。"
      },
      catalogNames: ["洪涝风险图", "水系图"]
    },
    {
      id: "drought",
      name: "干旱灾害频率",
      group: "灾害",
      type: "gibs",
      layer: "NDH_Drought_Hazard_Frequency_Distribution_1980-2000",
      tms: "GoogleMapsCompatible_Level7",
      maxNativeZoom: 7,
      ext: "png",
      defaultTime: "default",
      timeKind: "static",
      opacity: 0.7,
      desc: "1980–2000 年基准期全球干旱灾害频率，用于评估区域干旱风险。",
      source: "NASA GIBS / CIESIN NDH",
      legend: {
        title: "干旱灾害频率",
        unit: "相对指数",
        stops: [
          { v: 0, c: "#ffffcc", label: "0（低）" },
          { v: 0.5, c: "#ffeda0", label: "0.5" },
          { v: 1, c: "#fed976", label: "1" },
          { v: 1.5, c: "#feb24c", label: "1.5" },
          { v: 2, c: "#fd8d3c", label: "2" },
          { v: 2.5, c: "#f03b20", label: "2.5" },
          { v: 3, c: "#bd0026", label: "3（高）" }
        ],
        note: "基于 1980–2000 年基准期的相对频率，色标为近似示意；单位与分级以 GIBS 产品说明为准。"
      },
      catalogNames: ["干旱风险图"]
    },
    {
      id: "wb-gdp-total",
      name: "GDP 总量国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "NY.GDP.MKTP.CD",
      valueKind: "gdp",
      scale: "log",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按现价美元 GDP 给各国上色，观察世界经济总量的分布。",
      source: "World Bank WDI · GDP",
      legend: {
        title: "GDP",
        unit: "US$",
        stops: [
          { v: 5289230000, c: "#ffffb2", label: "≤ 53 亿美元" },
          { v: 23369100000, c: "#fecc5c", label: "53 亿美元–234 亿美元" },
          { v: 84670200000, c: "#fd8d3c", label: "234 亿美元–847 亿美元" },
          { v: 380507000000, c: "#f03b20", label: "847 亿美元–3805 亿美元" },
          { v: 30769700000000, c: "#bd0026", label: "> 3805 亿美元" }
        ],
        note: "五级分位数分级（对数刻度）；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [5289230000, 23369100000, 84670200000, 380507000000],
      catalogNames: ["世界贸易流地图", "夜间灯光图"]
    },
    {
      id: "wb-gdp-percap",
      name: "人均 GDP 国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "NY.GDP.PCAP.CD",
      valueKind: "percap",
      scale: "log",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按人均 GDP 给各国上色，比较经济发展水平。",
      source: "World Bank WDI · 人均GDP",
      legend: {
        title: "人均GDP",
        unit: "US$",
        stops: [
          { v: 2626.28, c: "#ffffb2", label: "≤ US$ 2626" },
          { v: 6582.4, c: "#fecc5c", label: "US$ 2626–US$ 6582" },
          { v: 15095.8, c: "#fd8d3c", label: "US$ 6582–US$ 15096" },
          { v: 39573.2, c: "#f03b20", label: "US$ 15096–US$ 39573" },
          { v: 312316.9532, c: "#bd0026", label: "> US$ 39573" }
        ],
        note: "五级分位数分级（对数刻度）；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [2626.28, 6582.4, 15095.8, 39573.2],
      catalogNames: ["收入与财富分布图", "消费能力图"]
    },
    {
      id: "wb-gdp-growth",
      name: "GDP 增速国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "NY.GDP.MKTP.KD.ZG",
      valueKind: "growth",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按 GDP 年增长率给各国上色，观察增长快慢与波动。",
      source: "World Bank WDI · GDP 增速",
      legend: {
        title: "GDP 增速",
        unit: "%",
        stops: [
          { v: 1.20242, c: "#ffffb2", label: "≤ 1.2%" },
          { v: 2.5851, c: "#fecc5c", label: "1.2%–2.6%" },
          { v: 3.86012, c: "#fd8d3c", label: "2.6%–3.9%" },
          { v: 5.3789, c: "#f03b20", label: "3.9%–5.4%" },
          { v: 19.3095, c: "#bd0026", label: "> 5.4%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [1.20242, 2.5851, 3.86012, 5.3789],
      catalogNames: ["世界贸易流地图"]
    },
    {
      id: "wb-population",
      name: "总人口国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "SP.POP.TOTL",
      valueKind: "pop",
      scale: "log",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按总人口给各国上色，观察全球人口规模分布。",
      source: "World Bank WDI · 人口",
      legend: {
        title: "人口",
        unit: "人",
        stops: [
          { v: 431269, c: "#ffffb2", label: "≤ 43 万" },
          { v: 3711900, c: "#fecc5c", label: "43 万–371 万" },
          { v: 10978300, c: "#fd8d3c", label: "371 万–1098 万" },
          { v: 36327200, c: "#f03b20", label: "1098 万–3633 万" },
          { v: 1463865525, c: "#bd0026", label: "> 3633 万" }
        ],
        note: "五级分位数分级（对数刻度）；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [431269, 3711900, 10978300, 36327200],
      catalogNames: ["人口分布图", "人口密度图"]
    },
    {
      id: "wb-urban-share",
      name: "城镇化率国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "SP.URB.TOTL.IN.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按城镇人口占比给各国上色，比较城镇化水平。",
      source: "World Bank WDI · 城镇化率",
      legend: {
        title: "城镇化率",
        unit: "%",
        stops: [
          { v: 39.5491, c: "#ffffb2", label: "≤ 39.5%" },
          { v: 59.3082, c: "#fecc5c", label: "39.5%–59.3%" },
          { v: 70.6992, c: "#fd8d3c", label: "59.3%–70.7%" },
          { v: 85.9149, c: "#f03b20", label: "70.7%–85.9%" },
          { v: 100, c: "#bd0026", label: "> 85.9%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [39.5491, 59.3082, 70.6992, 85.9149],
      catalogNames: ["城市分布图", "人口分布图"]
    },
    {
      id: "wb-urban-growth",
      name: "城镇人口增速国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "SP.URB.GROW",
      valueKind: "growth",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按城镇人口年增长率给各国上色，观察城镇化速度。",
      source: "World Bank WDI · 城镇增速",
      legend: {
        title: "城镇增速",
        unit: "%",
        stops: [
          { v: 0.22262, c: "#ffffb2", label: "≤ 0.2%" },
          { v: 0.89842, c: "#fecc5c", label: "0.2%–0.9%" },
          { v: 1.56912, c: "#fd8d3c", label: "0.9%–1.6%" },
          { v: 2.946, c: "#f03b20", label: "1.6%–2.9%" },
          { v: 5.7991, c: "#bd0026", label: "> 2.9%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [0.22262, 0.89842, 1.56912, 2.946],
      catalogNames: ["城市扩张图", "城市群分布图"]
    },
    {
      id: "wb-population-density",
      name: "人口密度国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "EN.POP.DNST",
      valueKind: "density",
      scale: "log",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按人口密度给各国上色，辨认人口稠密与稀疏地区。",
      source: "World Bank WDI · 人口密度",
      legend: {
        title: "人口密度",
        unit: "人/km²",
        stops: [
          { v: 29.2682, c: "#ffffb2", label: "≤ 29 人/km²" },
          { v: 76.8667, c: "#fecc5c", label: "29 人/km²–77 人/km²" },
          { v: 128.261, c: "#fd8d3c", label: "77 人/km²–128 人/km²" },
          { v: 286.368, c: "#f03b20", label: "128 人/km²–286 人/km²" },
          { v: 20630.6306, c: "#bd0026", label: "> 286 人/km²" }
        ],
        note: "五级分位数分级（对数刻度）；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [29.2682, 76.8667, 128.261, 286.368],
      catalogNames: ["人口密度图"]
    },
    {
      id: "wb-industry-share",
      name: "工业占比国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "NV.IND.TOTL.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按工业增加值占 GDP 比重给各国上色。",
      source: "World Bank WDI · 工业占比",
      legend: {
        title: "工业占比",
        unit: "%",
        stops: [
          { v: 15.3926, c: "#ffffb2", label: "≤ 15.4%" },
          { v: 20.9355, c: "#fecc5c", label: "15.4%–20.9%" },
          { v: 25.4413, c: "#fd8d3c", label: "20.9%–25.4%" },
          { v: 33.7129, c: "#f03b20", label: "25.4%–33.7%" },
          { v: 75.2922, c: "#bd0026", label: "> 33.7%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [15.3926, 20.9355, 25.4413, 33.7129],
      catalogNames: ["工业分布图", "工业类型图"]
    },
    {
      id: "wb-services-share",
      name: "服务业占比国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "NV.SRV.TOTL.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按服务业增加值占 GDP 比重给各国上色。",
      source: "World Bank WDI · 服务业占比",
      legend: {
        title: "服务业占比",
        unit: "%",
        stops: [
          { v: 47.356, c: "#ffffb2", label: "≤ 47.4%" },
          { v: 55.0515, c: "#fecc5c", label: "47.4%–55.1%" },
          { v: 60.1662, c: "#fd8d3c", label: "55.1%–60.2%" },
          { v: 68.049, c: "#f03b20", label: "60.2%–68.0%" },
          { v: 95.1658, c: "#bd0026", label: "> 68.0%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [47.356, 55.0515, 60.1662, 68.049],
      catalogNames: ["服务业分布图"]
    },
    {
      id: "wb-agriculture-share",
      name: "农业占比国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "NV.AGR.TOTL.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按农业增加值占 GDP 比重给各国上色。",
      source: "World Bank WDI · 农业占比",
      legend: {
        title: "农业占比",
        unit: "%",
        stops: [
          { v: 1.6221, c: "#ffffb2", label: "≤ 1.6%" },
          { v: 3.80014, c: "#fecc5c", label: "1.6%–3.8%" },
          { v: 8.74858, c: "#fd8d3c", label: "3.8%–8.7%" },
          { v: 18.7183, c: "#f03b20", label: "8.7%–18.7%" },
          { v: 45.9108, c: "#bd0026", label: "> 18.7%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [1.6221, 3.80014, 8.74858, 18.7183],
      catalogNames: ["农业地域类型图", "农业产值图"]
    },
    {
      id: "wb-unemployment",
      name: "失业率国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "SL.UEM.TOTL.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按失业率给各国上色，比较就业压力。",
      source: "World Bank WDI · 失业率",
      legend: {
        title: "失业率",
        unit: "%",
        stops: [
          { v: 2.9688, c: "#ffffb2", label: "≤ 3.0%" },
          { v: 4.5586, c: "#fecc5c", label: "3.0%–4.6%" },
          { v: 6.0952, c: "#fd8d3c", label: "4.6%–6.1%" },
          { v: 10.222, c: "#f03b20", label: "6.1%–10.2%" },
          { v: 34.202, c: "#bd0026", label: "> 10.2%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [2.9688, 4.5586, 6.0952, 10.222],
      catalogNames: ["劳动力分布图"]
    },
    {
      id: "wb-life-expectancy",
      name: "预期寿命国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "SP.DYN.LE00.IN",
      valueKind: "years",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按人均预期寿命给各国上色，观察健康水平的空间差异。",
      source: "World Bank WDI · 预期寿命",
      legend: {
        title: "预期寿命",
        unit: "岁",
        stops: [
          { v: 67.3782, c: "#ffffb2", label: "≤ 67.4 岁" },
          { v: 72.5408, c: "#fecc5c", label: "67.4 岁–72.5 岁" },
          { v: 76.719, c: "#fd8d3c", label: "72.5 岁–76.7 岁" },
          { v: 81.268, c: "#f03b20", label: "76.7 岁–81.3 岁" },
          { v: 86.497, c: "#bd0026", label: "> 81.3 岁" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [67.3782, 72.5408, 76.719, 81.268],
      catalogNames: ["健康地理图", "人口老龄化图"]
    },
    {
      id: "wb-internet-users",
      name: "互联网普及率国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "IT.NET.USER.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按互联网用户占比给各国上色，观察数字接入的差异。",
      source: "World Bank WDI · 互联网普及率",
      legend: {
        title: "互联网普及率",
        unit: "%",
        stops: [
          { v: 45.5804, c: "#ffffb2", label: "≤ 45.6%" },
          { v: 74.6938, c: "#fecc5c", label: "45.6%–74.7%" },
          { v: 86.7342, c: "#fd8d3c", label: "74.7%–86.7%" },
          { v: 93.7239, c: "#f03b20", label: "86.7%–93.7%" },
          { v: 100, c: "#bd0026", label: "> 93.7%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [45.5804, 74.6938, 86.7342, 93.7239],
      catalogNames: ["网络空间图", "卫星互联网覆盖图"]
    },
    {
      id: "wb-agricultural-land",
      name: "农业用地占比国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "AG.LND.AGRI.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按农业用地占比给各国上色，观察土地利用结构。",
      source: "World Bank WDI · 农业用地",
      legend: {
        title: "农业用地",
        unit: "%",
        stops: [
          { v: 13.5662, c: "#ffffb2", label: "≤ 13.6%" },
          { v: 29.3182, c: "#fecc5c", label: "13.6%–29.3%" },
          { v: 43.2731, c: "#fd8d3c", label: "29.3%–43.3%" },
          { v: 59.0308, c: "#f03b20", label: "43.3%–59.0%" },
          { v: 100, c: "#bd0026", label: "> 59.0%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [13.5662, 29.3182, 43.2731, 59.0308],
      catalogNames: ["耕地分布图", "土地利用图"]
    },
    {
      id: "wb-rural-share",
      name: "农村人口占比国家着色图",
      group: "世界银行",
      type: "worldbank",
      indicator: "SP.RUR.TOTL.ZS",
      valueKind: "pct",
      scale: "linear",
      timeKind: "static",
      defaultTime: "default",
      opacity: 0.7,
      desc: "按农村人口占比给各国上色，比较城乡人口结构。",
      source: "World Bank WDI · 农村人口占比",
      legend: {
        title: "农村人口占比",
        unit: "%",
        stops: [
          { v: 14.0851, c: "#ffffb2", label: "≤ 14.1%" },
          { v: 29.3008, c: "#fecc5c", label: "14.1%–29.3%" },
          { v: 40.6918, c: "#fd8d3c", label: "29.3%–40.7%" },
          { v: 60.4509, c: "#f03b20", label: "40.7%–60.5%" },
          { v: 85.3701, c: "#bd0026", label: "> 60.5%" }
        ],
        note: "五级分位数分级；灰色 = 暂无数据；年份取各经济体最新可用值。"
      },
      breaks: [14.0851, 29.3008, 40.6918, 60.4509],
      catalogNames: ["人口迁移图", "人口分布图"]
    }
  ],
  features: [
    {
      id: "usgs-quakes",
      name: "近 24 小时地震 M2.5+",
      type: "geojson",
      group: "灾害",
      url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",
      desc: "USGS 实时地震目录，圆点大小与颜色按震级，适合查看最新地震分布。",
      source: "USGS Earthquake Hazards Program",
      attribution: "USGS",
      defaultOn: false,
      catalogNames: ["地震带图", "地震风险图"]
    }
  ]
};
