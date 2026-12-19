# 数据接口组进度草稿（data-draft）

> **阶段草稿**：本文件是数据组早期草稿，最终实现以站点代码与 `README.md` 为准。气候主数据采用 NASA POWER 逐月接口 1991–2020（不是早期的 climatology 备用口径）；cities / worldbank 最终文件已由 `scripts/build_cities.py` 与 `scripts/fetch_worldbank_csv.py` 重建。

> 生成时间：2026-12-19（Asia/Shanghai）
> 作者：data 子代理
> 状态说明：本子代理会话**无法执行 bash/curl/python/node，也没有可用终端或浏览器**（沙箱拒绝；终端与浏览器启动均不可用）。因此：
> - 除特别标注外，本文件所有接口结论都来自内置 `web_fetch` 实测（拿到 HTTP 状态码与响应体）；
> - **CORS 响应头、真实墙钟耗时未测**；POWER 的 `times.data` / Open-Meteo 的 `generationtime_ms` 只是服务端内部耗时，不是网络总耗时；
> - 按 lead 最新指示，**没有写 `data/worldbank.js`、`data/cities.js`**，也没有创建 `data/samples/*`；目前只创建本文件。脚本草稿完整嵌在文末，供 data2/lead 取用；
> - 文中所有脚本均**未实际运行**。

## 0. 结论速览

| 项目 | 推荐 | 证据强度 |
|---|---|---|
| 正向地理编码 | 首选 **Open-Meteo geocoding**（`language=zh`）；备选 **Photon**（去掉 `lang=zh`）。中文搜索务必叠加本地 `GEO_CITIES`。 | 200 实测；CORS 未测 |
| 反向地理编码 | 首选 **BigDataCloud reverse-geocode-client**；备选 Photon reverse。 | 200 实测；CORS 未测 |
| 气候首选 | **NASA POWER monthly**（`start=1991&end=2020`，一次请求同时取 T2M + PRECTOTCORR，客户端算 12 月均值/月降水/年合计），基准期正好 1991–2020。 | 200 实测；CORS 未测；服务端 ~0.1 s |
| 气候备选 | Open-Meteo archive daily（推荐 2015–2024 十年，必须标注“2015–2024”；如需严格 1991–2020 则 30 年 daily，已知约 15 s）。 | 2015–2024 实测 200；30 年未测 |
| 不可用 | Open-Meteo monthly 聚合；Open-Meteo climate API `models=ERA5`；Nominatim；BigDataCloud forward；REST Countries v3.1。 | 见下文 |
| World Bank | 15 个指标已定义；`language=zh` 会 502，需自备中文国名映射；数据文件未生成。 | 英文接口 200；zh 502 |
| 城市索引 | GeoNames cities15000 + cities5000（可选 cities1000 只取首都）；数据文件未生成。 | 仅设计，未运行 |

年降水量实测（POWER monthly 1991–2020 年值，30 年平均 × 365.25 估算）：**上海≈1193 mm、拉萨≈430 mm、新加坡≈2277 mm**。用 2001–2025 气候态月度值换算则分别约 1285.5 / 460.6 / 2367.5 mm，二者基准期不同，不可混用。

---

## A. 接口测试与推荐

### A.1 正向地理编码

#### Open-Meteo geocoding — 推荐首选

- 端点：`https://geocoding-api.open-meteo.com/v1/search?name={encodeURIComponent(q)}&count=8&language=zh&format=json`
- 实测（全部 HTTP 200）：
  - `name=上海&count=2&language=zh`：`generationtime_ms: 0.235059`；第 1 条 `上海, 31.22222, 121.45806, 中国, 上海市/上海市, country_code CN, population 24874500`；第 2 条是浙江绍兴的一个同名小地方。**要按 population/行政级别挑第一条。**
  - `name=北京&count=3&language=zh`：Beijing 39.9075,116.39723，中国/北京市，population 18960744。
  - 英文 `name=Shanghai&language=en`、`name=Shanghai&language=zh` 均可用；用 `language=zh` 时 name/country/admin1 返回中文。
  - `name=沙河市&count=10&language=zh`：**0 条**。
  - `name=沙河&count=3&language=zh`：3 条，分别为广东深圳（22.55226,113.97912，37722 人）、重庆（30.82819,108.35033，24915 人）、重庆（30.28246,107.56644，6228 人）。**河北邢台沙河市缺失**。
  - `name=Shahe&count=3&language=zh`：同样只有上面 3 条，说明语言参数不影响地理覆盖。
- 结论：中文支持好、响应结构稳定，但**中文小城市/县级市覆盖不足**；查询建议：
  1. 先查本地 `GEO_CITIES`（这正是 cities.js 的价值，沙河这类地名本地有中文名就能命中）；
  2. 在线查询时若以“市/县/区/镇”结尾且无结果，去掉后缀重试（`沙河市`→`沙河`）；
  3. 若仍无符合 `country_code=CN` + 期望 `admin1` 的结果，标记“未找到”，不要强行取第一条。
- 映射到 `{name, lat, lon, country, admin1, source}`：

```js
const r = json.results?.[0];
const city = {
  name: r.name,
  lat: r.latitude,
  lon: r.longitude,
  country: r.country || "",        // language=zh 时是“中国”
  admin1: r.admin1 || "",          // 如“上海市”
  source: "open-meteo",
  // 建议保留的附加字段：
  cc: r.country_code || "",
  admin2: r.admin2 || "",
  population: r.population || 0
};
```

- CORS：未实测；Open-Meteo 是浏览器端常用服务，预期有 `Access-Control-Allow-Origin`，**上线前务必用文末 curl 检查**。

#### Photon — 备选

- 端点：`https://photon.komoot.io/api/?q={encodeURIComponent(q)}&limit=5`（**不要传 `lang=zh`**）。
- 实测：
  - `lang=zh` → HTTP 400，错误为 `{"lang":[{"message":"Language is not supported. Supported are: default, de, en, fr",...}]}`。
  - 不带 lang：`q=上海&limit=1` → HTTP 200；feature 的 `properties.name="Shanghai"`、`country="China"`、`countrycode="CN"`，`geometry.coordinates=[121.4700152,31.2312707]`。**查询支持中文，但结果名称/国家是英文。**
  - 反向：见 A.2。
- 映射：`name` 取 `properties.name`（或 `city`/`town`），`lat/lon` 取 `geometry.coordinates[1]/[0]`，`country` 取 `properties.country`，`admin1` 取 `properties.state`，`source: "photon"`。
- 结论：作为 Open-Meteo 失败/限流时的备份；结果字段是英文，中文 UI 需要自行补 country/admin1 的中文映射。

#### Nominatim — 放弃（本网络）

- 请求：`https://nominatim.openstreetmap.org/search?q=上海&format=jsonv2&limit=3&accept-language=zh-CN`。
- `web_fetch` 返回 `fetch failed`（没有 HTTP 状态码）。按任务要求记录为**网络不可达/放弃**，不建议上线依赖。
- 若以后网络恢复，需注意 Nominatim 使用政策（User-Agent、限速 1 req/s），且禁止重负载自动补全。

#### BigDataCloud forward — 不可用

- 端点：`https://api.bigdatacloud.net/data/forward-geocode-client?query=上海&localityLanguage=zh`。
- 实测 HTTP **403**：`{"status":403,"description":"access denied or your quota limit has been exceeded"}`。
- 不用于正向地理编码。

#### 其他渠道

- REST Countries v3.1 已废弃（见 B 节），不是地理编码，但说明“靠它补中文”的方案不可行。

### A.2 反向地理编码（地图点选）

#### BigDataCloud reverse — 推荐首选

- 端点：`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=31.23&longitude=121.47&localityLanguage=zh`
- 实测 HTTP 200，字段（节选）：

```json
{
  "latitude": 31.23, "longitude": 121.47, "lookupSource": "coordinates",
  "localityLanguageRequested": "zh",
  "continent": "亚洲", "continentCode": "AS",
  "countryName": "中华人民共和国", "countryCode": "CN",
  "principalSubdivision": "上海市", "principalSubdivisionCode": "CN-SH",
  "city": "上海市", "locality": "黃浦區", "postcode": "200003",
  "plusCode": "8Q336FJC+22",
  "localityInfo": { "administrative": [ "…", "…" ], "informative": [ "…" ] }
}
```

- 映射：

```js
const rev = await fetch(url).then(r => r.json());
const place = {
  name: rev.city || rev.locality || rev.principalSubdivision || rev.countryName || "",
  lat, lon,
  country: rev.countryName || "",
  admin1: rev.principalSubdivision || "",
  source: "bigdatacloud",
  locality: rev.locality || "",
  cc: rev.countryCode || ""
};
```

- 注意：`locality` 可能是繁体（示例为“黃浦區”），`city` 为“上海市”；若 UI 需要简体需自行转换或只显示 `city`。
- 免费 client 端点、无 key；但**同一域名 forward 端点 403**，不要混用。CORS 头未实测；该 client 接口本来就是给浏览器用的，风险较低。

#### Photon reverse — 备选

- 端点：`https://photon.komoot.io/reverse?lon=121.47&lat=31.23&limit=1`。
- 实测 HTTP 200；第一条是 POI `"name": "Dmall"`（南京东路/黄浦区/Shanghai/China），不是城市名。若使用，建议 `limit=3` 并优先筛 `osm_key=place`，或只把它当作兜底。结果是英文/本地语言，非中文。
- 映射同 Photon：`properties.name`、`properties.city`、`properties.state`、`properties.country`、`countrycode`；坐标取 geometry。

### A.3 气候数据（最重要）

#### Open-Meteo archive：monthly 聚合不可用

实测：

1. `monthly=temperature_2m_mean,precipitation_sum` → HTTP 400：
   `{"error":true,"reason":"Invalid value: Cannot initialize ForecastVariableMonthly from invalid String value precipitation_sum"}`
2. 把 `precipitation_sum` 换成 `precipitation`、`rain_sum`、`snowfall_sum`、`precipitation_hours`，或换 `temperature_2m_max`、`temperature_2m_min`，同样 400（错误里的非法值随之变化）。**月度变量里没有可用的降水聚合。**
3. `monthly=temperature_2m_mean` 单独请求 → HTTP 200，但响应只有 `latitude, longitude, generationtime_ms, utc_offset_seconds, timezone, timezone_abbreviation, elevation`，**根本没有 `monthly` 字段**；2020、1991–2020、2015–2024，以及同时带 `daily=` 或 `models=era5` 都是如此。
4. 历史预报端点 `https://historical-forecast-api.open-meteo.com/v1/forecast?...&monthly=temperature_2m_mean,precipitation_sum` → 同样 400。
5. Climate API `https://climate-api.open-meteo.com/v1/climate?...&models=ERA5...` → HTTP 400：
   `{"error":true,"reason":"Invalid value: Cannot initialize MultiDomains from invalid String value ERA5"}`。

**结论：此接口无法“一次请求拿 1991–2020 月均温+月降水”，30 年 daily 聚合也不适合作为唯一首选。**

#### Open-Meteo archive daily 实测

- 成功样例（2020-01-01..05，Shanghai）：`daily=temperature_2m_mean,precipitation_sum`，HTTP 200；`daily_units`：`temperature_2m_mean: "°C"`、`precipitation_sum: "mm"`；`generationtime_ms ≈ 0.1155`。
- 2015-01-01..2024-12-31，仅 `daily=precipitation_sum`，Shanghai：HTTP 200，`generationtime_ms: 2.6085376739501953`（服务端）；响应体很大（本会话输出被截断 16992 字节），**传输/解析墙钟耗时未测**。
- 1991–2020 的 30 年 daily：**本会话没有发起**（响应太大且不能计时）；lead 提供的已知经验值为约 15 秒。请求本身可用，但需要客户端超时 ≥ 30s、缓存和加载态。
- 如果一个请求要 daily 温度 + 降水 10 年，响应会更大（约 3653 天 × 两组数据），需评估移动端内存/带宽。

#### NASA POWER climatology（2001–2025）

- 端点（实测 200）：
  `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=121.47&latitude=31.23&format=JSON`
- 返回结构：

```json
{
  "type": "Feature",
  "geometry": { "type": "Point", "coordinates": [91.1, 29.65, 4316.71] },
  "properties": {
    "parameter": {
      "PRECTOTCORR": { "JAN": 0.03, "FEB": 0.06, "…": 0, "DEC": 0.03, "ANN": 1.26 },
      "T2M": { "JAN": -5.47, "FEB": -2.72, "…": 0, "DEC": -3.35, "ANN": 4.4 }
    }
  },
  "header": {
    "title": "NASA/POWER Source Native Resolution Climatology Climatologies",
    "api": { "version": "v2.10.2", "name": "POWER Climatology API" },
    "sources": ["MERRA2"],
    "fill_value": -999.0,
    "time_standard": "LST",
    "range": "25-year Meteorological and Solar Monthly & Annual Climatologies (January 2001 - December 2025)"
  },
  "parameters": {
    "PRECTOTCORR": { "units": "mm/day", "longname": "Precipitation Corrected" },
    "T2M": { "units": "C", "longname": "Temperature at 2 Meters" }
  },
  "times": { "data": 0.072, "process": 0.02 }
}
```

- 基准期 **2001–2025**（25 年），**不是 1991–2020**；单位：T2M °C、PRECTOTCORR **mm/day**；缺测为 -999。
- 月降水换算：`月降水量(mm) = 月均 PRECTOTCORR(mm/day) × 当月天数`。年合计 = 12 个月之和。2 月可按 28.25 天处理。
- 实测点：上海（121.47,31.23）、拉萨（91.10,29.65）、新加坡（103.82,1.35）均 200；`times.data` 分别为约 0.084/0.072/0.076 s。CORS 未测。

#### NASA POWER monthly（1991–2020，推荐首选）

- 端点（实测 200，参数也可只传 PRECTOTCORR 调试）：
  `https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=121.47&latitude=31.23&format=JSON&start=1991&end=2020`
- 返回结构（节选）：

```json
{
  "properties": {
    "parameter": {
      "PRECTOTCORR": {
        "199101": 0.05, "199102": 0.06, "…": 0,
        "199113": 1.1,
        "…": 0,
        "202012": 0.0, "202013": 1.38
      },
      "T2M": { "199101": -6.86, "…": 0 }
    }
  },
  "header": {
    "api": { "version": "v2.10.1", "name": "POWER Monthly and Annual API" },
    "sources": ["MERRA2"],
    "fill_value": -999.0,
    "start": "19910101", "end": "20201231"
  },
  "parameters": {
    "T2M": { "units": "C" },
    "PRECTOTCORR": { "units": "mm/day" }
  },
  "times": { "data": 0.112, "process": 0.01 }
}
```

- 键：`YYYYMM`（1991–2020 的月值），`YYYY13`（当年年均 mm/day / 年均 °C）；缺测为 -999。**基准期正好 1991–2020**，一次请求两个参数。
- 推荐算法（在浏览器里做）：
  - 月值：对每个自然月 m，把 1991–2020 年该月的 T2M 与 PRECTOTCORR 各自求平均（跳过 -999）。T2M 直接得到 12 个月的月均温（°C）；PRECTOTCORR 得到 12 个月的多年平均日降水强度（mm/day）。
  - 月降水量：`precip_mm[m] = mean(PRE[m]) × days_in_month(m)`，`days_in_month = [31,28.25,31,30,31,30,31,31,30,31,30,31]`。
  - 年降水量：`sum(precip_mm)`。注意 **不能**直接把 `YYYY13 × 365` 作为年降水（虽然误差很小）；若按年合计更精确，应对每年 `YYYY13 × 当年天数` 后再对 30 年求平均。
- 年合计实测（我用 YYYY13 年均值手工计算，30 年平均 × 365.25 估算）：

| 城市 | 坐标 | 1991–2020 年降水合计（约） | 依据 |
|---|---|---:|---|
| 上海 | 31.23, 121.47 | **1193 mm** | 30 年均值 3.2657 mm/day |
| 拉萨 | 29.65, 91.10 | **430 mm** | 30 年均值 1.176 mm/day |
| 新加坡 | 1.35, 103.82 | **2277 mm** | 30 年均值 6.235 mm/day |

- 作为交叉验证，POWER climatology（2001–2025，Σ 月均值×当月天数）得到：上海约 1285.5 mm、拉萨约 460.6 mm、新加坡约 2367.5 mm。基准期不同导致差异，报告/UI 必须写清用哪个基准期。
- CORS：未测；`times.data` 只是服务端耗时，不是墙钟。上线前必须用文末 curl 验证响应头；若 POWER 没有 CORS，则改用 Open-Meteo 备选。
- 数据性质：POWER 返回的是 MERRA2 再分析（`header.sources: ["MERRA2"]`），不是气象站观测；UI 里建议注明“NASA POWER / MERRA2”。

#### 气候推荐排序

1. **首选：POWER monthly 1991–2020** — 一次请求拿到月均温+月降水所需的 30 年逐月数据，基准期完全符合要求，客户端聚合逻辑简单，响应体积小（月值约 400+ 键）。唯一未验证项是 CORS。
2. **备选 1：Open-Meteo archive daily 2015–2024** — 请求快（服务端 generationtime ≈ 2.6 ms），实现简单；但**必须标注基准期 2015–2024**，且需要按天聚合到月/年。
3. **备选 2：Open-Meteo archive daily 1991–2020** — 严格满足基准期，但 30 年日值体积大、已知约 15 s（未实测本会话）；设置 30s 超时，且必须缓存/显示加载态。
4. **不建议**：POWER climatology 作为主数据（基准期为 2001–2025），可作补充或校验；Open-Meteo monthly / climate ERA5 不可用。

CORS/耗时的 curl 检查命令见文末。

---

## B. `data/worldbank.js` 草稿与数据源结论

### B.1 API 探测

- **World Bank 国家元数据**：
  - `https://api.worldbank.org/v2/country/CHN?format=json` → HTTP 200，例如
    `[{...,"name":"China","region":{"id":"EAS","value":"East Asia & Pacific"},"incomeLevel":{"id":"UMC","value":"Upper middle income"},"capitalCity":"Beijing",...}]`。
  - 同一 URL 加 `language=zh` → **HTTP 502**（World Bank 5xx 页面，含“Sorry, something went wrong. Please clear your browser cache and cookies...”）。国家列表接口 `?format=json&per_page=5&language=zh` 也 502。**不要依赖 `language=zh`。**
  - 英文接口正常，说明不是完全不可达；脚本要加浏览器 UA、重试、分页。
- **REST Countries**：
  - v3.1 `https://restcountries.com/v3.1/alpha/CHN?...` 被重定向到 legacy 端点并返回：
    `{"success":false,"errors":[{"message":"This API version has been deprecated. Please visit https://restcountries.com/docs/countries/legacy-api-deprecation to migrate to our new version (v5).","code":"countries.version_deprecated"}]}`。
  - 官方迁移文档确认 v1–v4 已下线；v5 需要注册账号并通过 `Authorization: Bearer YOUR_KEY` 传 key。**不能用它作为免 key 构建数据源。**
- 中文国名/首都的可行来源：
  - 国名：在构建时拉取 `mledoze/countries`（`translations.zho.common`，`cca2` 作为键），失败则退回已保存的静态映射。该数据源在本会话**未实测**（GitHub raw / jsDelivr）。
  - 首都中文名：最稳妥的是和 `build_cities.py` 联动——从 GeoNames 的 `PPLC`（国家首都）记录里产出一份 `data/samples/capitals-zh.json`；World Bank 脚本优先匹配 World Bank 的 `capitalCity` 英文名，匹配不到时退最高人口首都，最后退回英文。避免手写 200 多个首都名出错。
  - 区域/收入中文映射可直接固化（见脚本）。

### B.2 指标定义（15 个）

| WDI code | name（中文指标名） | short | unit |
|---|---|---|---|
| NY.GDP.MKTP.CD | GDP（现价美元） | GDP | US$ |
| NY.GDP.PCAP.CD | 人均GDP（现价美元） | 人均GDP | US$ |
| NY.GDP.MKTP.KD.ZG | GDP增长率（年，%） | GDP增速 | % |
| SP.POP.TOTL | 总人口 | 人口 | 人 |
| SP.URB.TOTL.IN.ZS | 城镇人口占比 | 城市化率 | % |
| SP.URB.GROW | 城镇人口年增长率 | 城镇人口增速 | % |
| EN.POP.DNST | 人口密度 | 人口密度 | 人/km² |
| NV.IND.TOTL.ZS | 工业增加值占GDP比重 | 工业占比 | % |
| NV.SRV.TOTL.ZS | 服务业增加值占GDP比重 | 服务业占比 | % |
| NV.AGR.TOTL.ZS | 农业增加值占GDP比重 | 农业占比 | % |
| SL.UEM.TOTL.ZS | 失业率（ILO估计，%） | 失业率 | % |
| SP.DYN.LE00.IN | 出生时预期寿命 | 预期寿命 | 岁 |
| IT.NET.USER.ZS | 互联网用户占比 | 互联网普及率 | % |
| AG.LND.AGRI.ZS | 农业用地占土地面积比重 | 农业用地占比 | % |
| SP.RUR.TOTL.ZS | 农村人口占比 | 农村人口占比 | % |

### B.3 契约与实现约定

- 输出：`window.GEO_WORLDBANK = { meta, countries, indicators }`；
  - `countries`：`{ [ISO3]: {name, iso2, region, income, capital} }`，国家集合过滤 World Bank 的 aggregates（`region.id === "NA"` 或 `region` 为空），目标约 217 个经济体。
  - `indicators`：`{ [code]: {name, short, unit, year, values} }`；`values` 为 `{ [ISO3]: [[year, value], ...] }`，年份降序、只保留有值年份、最多 10 个；`year` 为该指标所有国家中的最新年份。
- 拉取策略（草稿脚本已实现）：
  - 国家：`/v2/country?format=json&per_page=400&page=N`；
  - 指标：`/v2/country/all/indicator/{code}?format=json&per_page=1000&date=2010:{当前年+1}&page=N`；
  - Browser UA、最多 5 次重试、指数退避、页间 sleep 0.2s；HTTP 5xx 和 JSON 解析失败都重试；
  - 过滤非经济体、过滤 null/NaN/Infinity；按国家年份去重；指标失败不阻断其他指标，失败代码写入 `meta.failures`；
  - 输出紧凑 JSON（`ensure_ascii=False, separators=(",",":")`）；脚本末尾可调用 Node 校验。
- **数据尚未生成**：国家数、各指标国家数/最新年份、文件大小需要在有 shell 的环境跑脚本得到；预期 15 个指标、约 217 国、< 2.5MB。`meta.updated` 使用运行当天日期。
- 前端城市面板的国家背景数据要按 ISO2/ISO3 与地理编码结果关联；注意 `capital` 可能是英文（如果 lacks capitals-zh.json）。

---

## C. `data/cities.js` 草稿与构建方案

### C.1 数据源

- GeoNames 公开下载：`https://download.geonames.org/export/dump/`：
  - `cities15000.zip`（所有人口≥15000 的城市，作为基础候选，预计约 2–3 万行）；
  - `cities5000.zip`（补充有中文名的城镇、中国城镇、以及首都）；
  - `admin1CodesASCII.txt`（admin1 英文名）；
  - 可选 `cities1000.zip`：体量大，默认不下载；如发现部分人口极少的首都缺失，可只流式读取 PPLC 记录做补充（或手工补 Ngerulmud/Palikir/Yaren 等，需另行确认）。
- 不下载 `alternateNamesV2.zip`（很大）；从 cities 文件自带的 alternatenames 列抽中文。

### C.2 抽取与筛选规则

- 字段严格为 `["name","zh","lat","lon","cc","adm1","pop"]`。
- `name`：优先 GeoNames asciiname（便于英文/拼音检索），空则用 name；`zh`：从 alternatenames 抽 CJK 名。
- `zh` 抽取：
  - 只接受 2–8 个字符、含 `[\u3400-\u4dbf\u4e00-\u9fff]`、无拉丁字母/数字/括号/逗号等；
  - 去掉“市/县/区/镇/乡/村/州/盟/旗/地区/特别行政区/自治区/自治州/自治县/自治旗”后缀优先（如“上海”优先于“上海市”）；
  - 取最短的 1 个为主名，若存在第二个不同且非后缀变体的 ≤4 字名称，再以 `/` 连接（最多 2 个）。**该规则未实测，实际输出可能包含繁体/历史别名，需要在生成后抽查。**
- `adm1`：用 `admin1CodesASCII.txt` 的 `CC.admin1code` → 英文名；对中国（cc=CN）用脚本内置的省名英文→中文映射（Anhui→安徽等），其余国家保留英文。
- 坐标保留 5 位小数；`pop` 为整数。
- 候选：
  - cities15000 全部；
  - cities5000 中仅保留：有中文名、或中国（cc=CN）、或 PPLC 首都；
  - 评分：`pop + (首都?5,000,000:0) + (有中文?3,000,000:0) + (中国?1,000,000:0)`；按评分取前 N，最终输出再按人口降序。
- 行数/体积控制：
  - 目标 15,000–40,000 行且 ≤ 2.5 MB；脚本按评分排序后**二分查找**最大可装入字节预算（约 2.4 MB）的行数，避免超过 2.5 MB；
  - 若最少 15,000 行仍放不下，直接报错（需要减少字段或换更小的数据源），不要悄悄生成超限文件。
- 首都补充：收集 PPLC 记录，写 `data/samples/capitals-zh.json`（按 ISO2，条目含 `name`/`zh`/`pop`），供 fetch_worldbank 匹配中文首都；这个联动文件是本方案的建议，需要 data2/lead 同意。
- **数据尚未生成**：行数、`zh` 命中率、文件大小、中国县级市/镇覆盖需运行后统计。`cities15000` 很可能已经接近 15k 下限；`cities5000` 的中文/中国候选会决定能否达到理想覆盖。

---

## D. 建议保存的样例与 curl 验证命令（未执行）

建议 data2/lead 在联网 shell 里保存这些响应到 `data/samples/`：

- `open-meteo-geocode-shanghai.json`
- `bigdatacloud-reverse-shanghai.json`
- `photon-geocode-shanghai.json`
- `power-climatology-shanghai.json`
- `power-monthly-1991-2020-shanghai.json`
- `open-meteo-daily-2015-2024-shanghai.json`（可截断或只留元数据+前若干天）

同时校验 CORS/墙钟耗时（预期打印 `HTTP/2 200` 和 `access-control-allow-origin: *` 之类）：

```bash
for u in \
  'https://geocoding-api.open-meteo.com/v1/search?name=%E4%B8%8A%E6%B5%B7&count=1&language=zh' \
  'https://photon.komoot.io/api/?q=%E4%B8%8A%E6%B5%B7&limit=1' \
  'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=31.23&longitude=121.47&localityLanguage=zh' \
  'https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=121.47&latitude=31.23&format=JSON&start=1991&end=2020' \
  'https://archive-api.open-meteo.com/v1/archive?latitude=31.23&longitude=121.47&start_date=2015-01-01&end_date=2024-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=auto' \
; do
  echo "== $u"
  curl -m 30 --connect-timeout 8 -sS -D - -o /dev/null -w 'total=%{time_total}s size=%{size_download}\n' "$u" \
    | grep -iE '^(HTTP/|access-control-allow-origin|content-type|content-length|total=)'
done
```

原始响应样例（实测原文，便于写样本文件）：

**Open-Meteo geocode 上海：**

```json
{"results":[{"id":1796236,"name":"上海","latitude":31.22222,"longitude":121.45806,"elevation":12.0,"feature_code":"PPLA","country_code":"CN","admin1_id":1796231,"admin2_id":12324204,"timezone":"Asia/Shanghai","population":24874500,"country_id":1814991,"country":"中国","admin1":"上海市","admin2":"上海市"},{"id":7072498,"name":"上海","latitude":29.32955,"longitude":121.05804,"elevation":321.0,"feature_code":"PPL","country_code":"CN","admin1_id":1784764,"admin2_id":1795854,"timezone":"Asia/Shanghai","country_id":1814991,"country":"中国","admin1":"浙江","admin2":"绍兴市"}],"generationtime_ms":0.235059}
```

**Photon `q=上海&limit=1`：**

```json
{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"osm_type":"R","osm_id":913067,"osm_key":"place","osm_value":"state","type":"state","name":"Shanghai","country":"China","countrycode":"CN","extra":{"admin_level":"4"},"extent":[120.8508584,31.8720185,123.225706,30.6693672]},"geometry":{"type":"Point","coordinates":[121.4700152,31.2312707]}}]}
```

**BigDataCloud reverse：** 见 A.2 的字段节选；完整响应还包含约 10 条 `localityInfo.administrative/informative`，文件较长，可直接用上面的 curl 保存。

**POWER climatology 拉萨：**

```json
{"type":"Feature","geometry":{"type":"Point","coordinates":[91.1,29.65,4316.71]},"properties":{"parameter":{"PRECTOTCORR":{"JAN":0.03,"FEB":0.06,"MAR":0.12,"APR":0.32,"MAY":1.09,"JUN":2.7,"JUL":4.73,"AUG":3.84,"SEP":1.75,"OCT":0.31,"NOV":0.04,"DEC":0.03,"ANN":1.26},"T2M":{"JAN":-5.47,"FEB":-2.72,"MAR":0.73,"APR":4.6,"MAY":8.7,"JUN":12.22,"JUL":12.27,"AUG":11.34,"SEP":9.3,"OCT":4.57,"NOV":0.23,"DEC":-3.35,"ANN":4.4}}},"header":{"title":"NASA/POWER Source Native Resolution Climatology Climatologies","api":{"version":"v2.10.2","name":"POWER Climatology API"},"sources":["MERRA2"],"fill_value":-999.0,"time_standard":"LST","range":"25-year Meteorological and Solar Monthly & Annual Climatologies (January 2001 - December 2025)"},"messages":["The requested parameters are retrieved from a pre-computed climatological period (January 2001 - December 2025)"],"parameters":{"PRECTOTCORR":{"units":"mm/day","longname":"Precipitation Corrected"},"T2M":{"units":"C","longname":"Temperature at 2 Meters"}},"times":{"data":0.072,"process":0.02}}
```

**错误响应原样：**

- Open-Meteo monthly 降水：`{"error":true,"reason":"Invalid value: Cannot initialize ForecastVariableMonthly from invalid String value precipitation_sum"}`
- Open-Meteo climate：`{"error":true,"reason":"Invalid value: Cannot initialize MultiDomains from invalid String value ERA5"}`
- Photon lang：`{"lang":[{"message":"Language is not supported. Supported are: default, de, en, fr","args":{},"value":"zh"}]}`
- BigDataCloud forward：`{"status":403,"description":"access denied or your quota limit has been exceeded"}`

---

## E. 遗留与交接事项

1. **脚本未运行**：需要 data2/lead 执行 `python3 scripts/fetch_worldbank.py` 与 `python3 scripts/build_cities.py`；文末是脚本源码草稿，需要先保存为文件。产出后要用 Node 加载校验并统计（国家数、各指标国家数/最新年份、文件大小、cities 行数与 zh 命中率）。
2. **CORS 必须实测**：所有接口（尤其 POWER、Open-Meteo、BigDataCloud、Photon）都没有抓到响应头；curl 命令见 D 节。如果 POWER 无 CORS，气候首选要改为 Open-Meteo daily（先 2015–2024 标注，必要时 1991–2020 30 年）。
3. **真实耗时未测**：POWER 仅拿到 `times.data`（约 0.07–0.11 s），Open-Meteo 仅拿到 `generationtime_ms`（geocode ≈0.24 ms，2015–2024 daily ≈2.6 ms）。30 年 daily 约 15 s 为 lead 提供的经验值。
4. **Open-Meteo monthly 不可用**；若产品必须严格 1991–2020，只能 POWER monthly 或 Open-Meteo 30 年 daily。
5. **沙河市类中文小地名**：在线 Open-Meteo 无法命中河北沙河，需要本地 `GEO_CITIES` 先搜；若本地也没有，必须给出“未找到”而不是错结果。
6. **中文国名映射**：需 `mledoze/countries`（未实测）或静态映射；**中文首都映射**建议由 cities 构建生成 `capitals-zh.json` 后注入 worldbank 脚本，否则只能显示英文首都。
7. **World Bank `language=zh` 502、REST Countries 已废弃且 v5 需 key**：不要在这些方向继续投入。
8. **城市数据量/质量**：cities15000/cities5000 的实际行数、zh 抽取质量、文件大小需生成后调整评分/裁剪；本方案“优先 zh + 中国 + 首都 + 人口”可能让少数无中文名的大城市被裁掉，需看统计结果再调权重。
9. **样例文件未创建**：按 lead 指示本次只写本文件；D 节给出应保存的文件名与 curl，可直接补到 `data/samples/`。

---

## F. 脚本草稿（未运行）

### F.1 `scripts/fetch_worldbank.py`

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Fetch World Bank WDI + country metadata and write data/worldbank.js.

Run: python3 scripts/fetch_worldbank.py
Requires: Python 3.9+, network, optional node for validation.
Notes:
- World Bank API intermittently returns 5xx/WAF pages; browser UA + retries used.
- language=zh is avoided (observed HTTP 502).
- Chinese country names: mledoze/countries translations.zho (build-time fetch),
  fallback to previous worldbank.js names, then English.
- Chinese capitals: optional data/samples/capitals-zh.json produced by
  build_cities.py; otherwise World Bank capitalCity (English) is used.
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
import time
from datetime import date
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / ".cache"
OUT = ROOT / "data" / "worldbank.js"
CAPITALS_ZH = ROOT / "data" / "samples" / "capitals-zh.json"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
API = "https://api.worldbank.org/v2"
YEAR_FROM = 2010
YEAR_TO = date.today().year + 1
MAX_YEARS = 10
MAX_BYTES = 2_500_000

INDICATORS = [
    ("NY.GDP.MKTP.CD", "GDP（现价美元）", "GDP", "US$"),
    ("NY.GDP.PCAP.CD", "人均GDP（现价美元）", "人均GDP", "US$"),
    ("NY.GDP.MKTP.KD.ZG", "GDP增长率（年，%）", "GDP增速", "%"),
    ("SP.POP.TOTL", "总人口", "人口", "人"),
    ("SP.URB.TOTL.IN.ZS", "城镇人口占比", "城市化率", "%"),
    ("SP.URB.GROW", "城镇人口年增长率", "城镇人口增速", "%"),
    ("EN.POP.DNST", "人口密度", "人口密度", "人/km²"),
    ("NV.IND.TOTL.ZS", "工业增加值占GDP比重", "工业占比", "%"),
    ("NV.SRV.TOTL.ZS", "服务业增加值占GDP比重", "服务业占比", "%"),
    ("NV.AGR.TOTL.ZS", "农业增加值占GDP比重", "农业占比", "%"),
    ("SL.UEM.TOTL.ZS", "失业率（ILO估计，%）", "失业率", "%"),
    ("SP.DYN.LE00.IN", "出生时预期寿命", "预期寿命", "岁"),
    ("IT.NET.USER.ZS", "互联网用户占比", "互联网普及率", "%"),
    ("AG.LND.AGRI.ZS", "农业用地占土地面积比重", "农业用地占比", "%"),
    ("SP.RUR.TOTL.ZS", "农村人口占比", "农村人口占比", "%"),
]

REGION_ZH = {
    "EAS": "东亚与太平洋", "ECS": "欧洲与中亚", "LCN": "拉丁美洲与加勒比",
    "MEA": "中东与北非", "NAC": "北美", "SAS": "南亚", "SSF": "撒哈拉以南非洲",
}
INCOME_ZH = {
    "HIC": "高收入", "LIC": "低收入", "LMC": "中低收入",
    "UMC": "中高收入", "INX": "未分类",
}


def log(message: str) -> None:
    print(message, file=sys.stderr)


def get_json(url: str, tries: int = 5, timeout: int = 60):
    last = None
    for attempt in range(tries):
        try:
            req = Request(url, headers={
                "User-Agent": UA,
                "Accept": "application/json, text/plain, */*",
                "Accept-Language": "en-US,en;q=0.9",
                "Referer": "https://data.worldbank.org/",
            })
            with urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
            return json.loads(raw.decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
            last = exc
            log(f"HTTP {url} attempt {attempt + 1}/{tries}: {exc}")
            time.sleep(min(8.0, 1.5 * (2 ** attempt)))
    raise RuntimeError(f"failed to fetch {url}: {last}")


def fetch_countries():
    rows = []
    page = 1
    while True:
        url = f"{API}/country?format=json&per_page=400&page={page}"
        data = get_json(url)
        if not isinstance(data, list) or len(data) < 2:
            raise RuntimeError("unexpected country response")
        meta, chunk = data[0] or {}, data[1] or []
        rows.extend(chunk)
        if page >= int(meta.get("pages") or 1):
            break
        page += 1
    return rows


def load_zh_names():
    cache = CACHE / "countries-zh.json"
    if cache.exists():
        try:
            return json.loads(cache.read_text(encoding="utf-8"))
        except Exception:
            pass
    urls = [
        "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
        "https://cdn.jsdelivr.net/gh/mledoze/countries@master/countries.json",
    ]
    for url in urls:
        try:
            rows = get_json(url, tries=2, timeout=90)
        except Exception as exc:
            log(f"country zh source failed {url}: {exc}")
            continue
        if not isinstance(rows, list):
            continue
        mapping = {}
        for item in rows:
            cca2 = item.get("cca2")
            zho = (item.get("translations") or {}).get("zho") or {}
            name = zho.get("common") or ""
            if cca2 and name:
                mapping[cca2] = name
        if mapping:
            CACHE.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(mapping, ensure_ascii=False), encoding="utf-8")
            return mapping
    log("WARN: no Chinese country-name source; falling back to English names")
    return {}


def load_prev_names():
    if not OUT.exists():
        return {}
    try:
        text = OUT.read_text(encoding="utf-8")
        start = text.index("{", text.index("GEO_WORLDBANK"))
        data = json.loads(text[start:].rstrip().rstrip(";"))
    except Exception:
        return {}
    return {
        key: value.get("name")
        for key, value in (data.get("countries") or {}).items()
        if value.get("name")
    }


def pick_capital(capitals, iso2: str, wb_capital: str) -> str:
    entries = capitals.get(iso2)
    if not entries:
        return wb_capital or ""
    wanted = (wb_capital or "").strip().lower()
    for entry in entries:
        if (entry.get("name") or "").lower() == wanted and entry.get("zh"):
            return entry["zh"]
    for entry in entries:
        if wanted and wanted in (entry.get("name") or "").lower() and entry.get("zh"):
            return entry["zh"]
    zh_entries = [entry for entry in entries if entry.get("zh")]
    if zh_entries:
        return max(zh_entries, key=lambda entry: entry.get("pop", 0))["zh"]
    return wb_capital or ""


def fetch_indicator(code: str, valid_iso3) -> dict:
    by_country = {}
    page = 1
    while True:
        params = urlencode({
            "format": "json",
            "per_page": 1000,
            "date": f"{YEAR_FROM}:{YEAR_TO}",
            "page": page,
        })
        data = get_json(f"{API}/country/all/indicator/{code}?{params}")
        if not isinstance(data, list) or len(data) < 2:
            break
        meta, rows = data[0] or {}, data[1] or []
        for row in rows:
            iso3 = row.get("countryiso3code")
            if iso3 not in valid_iso3:
                continue
            value = row.get("value")
            if value is None or not isinstance(value, (int, float)) or not math.isfinite(value):
                continue
            by_country.setdefault(iso3, {})[int(row["date"])] = value
        if page >= int(meta.get("pages") or 1):
            break
        page += 1
        time.sleep(0.2)
    result = {}
    for iso3 in sorted(by_country):
        years = sorted(by_country[iso3], reverse=True)[:MAX_YEARS]
        if years:
            result[iso3] = [[year, by_country[iso3][year]] for year in years]
    return result


def node_validate(path: Path) -> None:
    script = r"""
global.window = global;
require(process.argv[1]);
const w = window.GEO_WORLDBANK;
const errors = [];
if (!w || !w.countries || !w.indicators) throw new Error('missing GEO_WORLDBANK');
for (const [code, ind] of Object.entries(w.indicators)) {
  let latest = 0;
  for (const [iso, pairs] of Object.entries(ind.values)) {
    if (!(iso in w.countries)) errors.push(`${code}: unknown country ${iso}`);
    if (!Array.isArray(pairs) || pairs.length > 10) {
      errors.push(`${code}: bad years for ${iso}`);
      continue;
    }
    pairs.forEach(([year, value], i) => {
      if (!Number.isInteger(year) || typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${code}: bad data ${iso}`);
      }
      if (i && pairs[i - 1][0] <= year) errors.push(`${code}: not descending ${iso}`);
      if (year > latest) latest = year;
    });
  }
  if (latest !== ind.year) errors.push(`${code}: year mismatch`);
}
if (errors.length) {
  console.error(errors.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(JSON.stringify({
  countries: Object.keys(w.countries).length,
  indicators: Object.keys(w.indicators).length,
  bytes: require('fs').statSync(process.argv[1]).size
}));
"""
    try:
        completed = subprocess.run(
            ["node", "-e", script, str(path)],
            capture_output=True, text=True,
        )
    except FileNotFoundError:
        log("node not found; skipped Node validation")
        return
    if completed.returncode != 0:
        log(completed.stdout)
        log(completed.stderr)
        raise SystemExit("Node validation failed")
    log(completed.stdout.strip())


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    capitals_zh = {}
    if CAPITALS_ZH.exists():
        try:
            capitals_zh = json.loads(CAPITALS_ZH.read_text(encoding="utf-8"))
        except Exception:
            log("WARN: bad capitals-zh.json")

    wb_rows = fetch_countries()
    zh_by_iso2 = load_zh_names()
    prev_names = load_prev_names()
    countries = {}

    for row in wb_rows:
        region = row.get("region") or {}
        if region.get("id") in (None, "", "NA"):
            continue
        iso3 = row.get("id") or ""
        iso2 = row.get("iso2Code") or ""
        if len(iso3) != 3 or not iso2:
            continue
        income = row.get("incomeLevel") or {}
        countries[iso3] = {
            "name": zh_by_iso2.get(iso2) or prev_names.get(iso3) or row.get("name") or iso3,
            "iso2": iso2,
            "region": REGION_ZH.get(region.get("id"), region.get("value", "")),
            "income": INCOME_ZH.get(income.get("id"), income.get("value", "")),
            "capital": pick_capital(capitals_zh, iso2, row.get("capitalCity") or ""),
        }

    indicators = {}
    failures = []
    for code, name, short, unit in INDICATORS:
        try:
            values = fetch_indicator(code, set(countries))
        except Exception as exc:
            log(f"FAILED indicator {code}: {exc}")
            failures.append(code)
            continue
        if not values:
            log(f"EMPTY indicator {code}")
            failures.append(code)
            continue
        latest = max(year for pairs in values.values() for year, _ in pairs)
        indicators[code] = {
            "name": name, "short": short, "unit": unit,
            "year": latest, "values": values,
        }
        log(f"{code}: {len(values)} countries, latest {latest}")

    meta = {
        "source": "World Bank WDI (api.worldbank.org/v2) + mledoze/countries translations.zho",
        "updated": date.today().isoformat(),
        "note": "国家口径指标；每个国家保留最近 10 个有值年份（年份降序，不写 null）。城市面板中作为城市所在国的背景展示。",
    }
    if failures:
        meta["failures"] = failures

    payload = {"meta": meta, "countries": countries, "indicators": indicators}
    js = "window.GEO_WORLDBANK = " + json.dumps(
        payload, ensure_ascii=False, separators=(",", ":")
    ) + ";\n"
    OUT.write_text(js, encoding="utf-8")
    size = OUT.stat().st_size
    log(f"wrote {OUT} ({size} bytes, {len(countries)} countries, {len(indicators)} indicators)")
    if size > MAX_BYTES:
        log("WARN: file exceeds 2.5MB target")
    if failures:
        log("failed indicators: " + ", ".join(failures))
    node_validate(OUT)


if __name__ == "__main__":
    main()
```

### F.2 `scripts/build_cities.py`

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build data/cities.js from GeoNames cities15000/cities5000.

Run: python3 scripts/build_cities.py
Downloads zips into scripts/.cache (use Python zipfile).
Also writes data/samples/capitals-zh.json for fetch_worldbank.py.
"""
from __future__ import annotations

import io
import json
import re
import subprocess
import sys
import time
import zipfile
from datetime import date
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / ".cache"
OUT = ROOT / "data" / "cities.js"
CAPITALS_ZH = ROOT / "data" / "samples" / "capitals-zh.json"
DUMP = "https://download.geonames.org/export/dump/"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
FIELDS = ["name", "zh", "lat", "lon", "cc", "adm1", "pop"]
MAX_BYTES = 2_400_000
MIN_ROWS = 15_000
MAX_ROWS = 40_000
CJK = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff]")
LATIN = re.compile(r"[A-Za-z0-9]")
ADMIN_SUFFIXES = (
    "特别行政区", "自治区", "自治州", "自治县", "自治旗",
    "地区", "市", "县", "区", "镇", "乡", "村", "州", "盟", "旗",
)
CN_ADMIN_ZH = {
    "Anhui": "安徽", "Beijing": "北京", "Chongqing": "重庆", "Fujian": "福建",
    "Gansu": "甘肃", "Guangdong": "广东", "Guangxi": "广西", "Guizhou": "贵州",
    "Hainan": "海南", "Hebei": "河北", "Heilongjiang": "黑龙江", "Henan": "河南",
    "Hubei": "湖北", "Hunan": "湖南", "Inner Mongolia": "内蒙古", "Nei Mongol": "内蒙古",
    "Hong Kong": "香港", "Jiangsu": "江苏", "Jiangxi": "江西", "Jilin": "吉林",
    "Liaoning": "辽宁", "Macau": "澳门", "Macao": "澳门", "Ningxia": "宁夏",
    "Qinghai": "青海", "Shaanxi": "陕西", "Shandong": "山东", "Shanghai": "上海",
    "Shanxi": "山西", "Sichuan": "四川", "Taiwan": "台湾", "Tianjin": "天津",
    "Tibet": "西藏", "Xizang": "西藏", "Xinjiang": "新疆", "Yunnan": "云南",
    "Zhejiang": "浙江",
}


def log(message: str) -> None:
    print(message, file=sys.stderr)


def download(name: str) -> Path:
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / name
    if target.exists() and target.stat().st_size > 1024:
        return target
    tmp = target.with_suffix(target.suffix + ".part")
    for attempt in range(3):
        try:
            req = Request(DUMP + name, headers={"User-Agent": UA})
            with urlopen(req, timeout=180) as resp, open(tmp, "wb") as fh:
                while True:
                    chunk = resp.read(1 << 20)
                    if not chunk:
                        break
                    fh.write(chunk)
            tmp.replace(target)
            return target
        except Exception as exc:
            log(f"download {name} attempt {attempt + 1} failed: {exc}")
            if tmp.exists():
                tmp.unlink()
            time.sleep(2 ** attempt)
    raise SystemExit(f"无法下载 {name}")


def iter_zip_tsv(path: Path):
    with zipfile.ZipFile(path) as zf:
        members = [name for name in zf.namelist() if name.lower().endswith(".txt")]
        if not members:
            raise RuntimeError(f"{path.name} 中没有 txt")
        with zf.open(members[0]) as fh:
            for line in io.TextIOWrapper(fh, encoding="utf-8", errors="replace"):
                if line.startswith("#"):
                    continue
                cols = line.rstrip("\n").split("\t")
                if len(cols) >= 19:
                    yield cols


def load_admin1():
    path = download("admin1CodesASCII.txt")
    result = {}
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 2:
                result[parts[0]] = parts[1]
    return result


def pick_zh(alternates: str, name: str) -> str:
    raw = []
    for value in (alternates + "," + name).split(","):
        candidate = value.strip()
        if not (2 <= len(candidate) <= 8):
            continue
        if not CJK.search(candidate) or LATIN.search(candidate):
            continue
        if any(ch in candidate for ch in " ()（）[]【】,，.。;；:：/\\、"):
            continue
        raw.append(candidate)
    unique = list(dict.fromkeys(raw))
    if not unique:
        return ""
    unique.sort(key=lambda value: (value.endswith(ADMIN_SUFFIXES), len(value)))
    primary = unique[0]
    selected = [primary]
    for value in unique[1:]:
        if value.endswith(ADMIN_SUFFIXES) and value.startswith(primary):
            continue
        if len(value) <= 4 and not value.startswith(primary):
            selected.append(value)
            break
    return "/".join(selected[:2])


def collect(admin1: dict):
    rows = {}
    capitals = {}
    for filename in ("cities15000.zip", "cities5000.zip"):
        for cols in iter_zip_tsv(download(filename)):
            gid = cols[0]
            if gid in rows:
                continue
            cc = (cols[8] or "").strip()
            if len(cc) != 2:
                continue
            try:
                lat = float(cols[4])
                lon = float(cols[5])
            except ValueError:
                continue
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                continue
            try:
                pop = int(cols[14] or 0)
            except ValueError:
                pop = 0
            feature = (cols[7] or "").strip()
            is_capital = feature == "PPLC"
            zh = pick_zh(cols[3] or "", cols[1] or "")
            if filename == "cities5000.zip" and not zh and cc != "CN" and not is_capital:
                continue
            name = (cols[2] or cols[1] or "").strip()
            if not name:
                continue
            adm1_name = admin1.get(f"{cc}.{cols[10]}", cols[10] or "").strip()
            if cc == "CN":
                adm1_name = CN_ADMIN_ZH.get(adm1_name, adm1_name)
            rows[gid] = {
                "name": name,
                "zh": zh,
                "lat": round(lat, 5),
                "lon": round(lon, 5),
                "cc": cc,
                "adm1": adm1_name,
                "pop": pop,
                "score": (
                    pop
                    + (5_000_000 if is_capital else 0)
                    + (3_000_000 if zh else 0)
                    + (1_000_000 if cc == "CN" else 0)
                ),
            }
            if is_capital and zh:
                capitals.setdefault(cc, []).append({
                    "name": name, "zh": zh, "pop": pop,
                })
    return list(rows.values()), capitals


def make_row(item: dict):
    return [
        item["name"], item["zh"], item["lat"], item["lon"],
        item["cc"], item["adm1"], item["pop"],
    ]


def payload_text(rows, updated: str) -> str:
    payload = {
        "meta": {
            "source": "GeoNames cities15000 + cities5000 (alternatenames) + admin1CodesASCII",
            "updated": updated,
            "note": "本地城市检索索引；zh 为 alternatenames 中抽取的 CJK 名（多名为 / 连接，最多 2 个），无中文为空串。",
        },
        "fields": FIELDS,
        "rows": rows,
    }
    return "window.GEO_CITIES = " + json.dumps(
        payload, ensure_ascii=False, separators=(",", ":")
    ) + ";\n"


def node_validate(path: Path) -> None:
    script = r"""
global.window = global;
require(process.argv[1]);
const c = window.GEO_CITIES;
const errors = [];
const fields = ["name", "zh", "lat", "lon", "cc", "adm1", "pop"];
if (!c || !Array.isArray(c.rows)) throw new Error('missing GEO_CITIES.rows');
if (JSON.stringify(c.fields) !== JSON.stringify(fields)) errors.push('fields mismatch');
c.rows.forEach((row, index) => {
  if (!Array.isArray(row) || row.length !== 7) {
    errors.push(`${index}: shape`);
    return;
  }
  const [name, zh, lat, lon, cc, adm1, pop] = row;
  if (typeof name !== 'string' || typeof zh !== 'string' || typeof adm1 !== 'string') {
    errors.push(`${index}: string type`);
  }
  if (typeof lat !== 'number' || lat < -90 || lat > 90) errors.push(`${index}: lat`);
  if (typeof lon !== 'number' || lon < -180 || lon > 180) errors.push(`${index}: lon`);
  if (typeof cc !== 'string' || cc.length !== 2) errors.push(`${index}: cc`);
  if (!Number.isInteger(pop) || pop < 0) errors.push(`${index}: pop`);
  if (zh.length > 16) errors.push(`${index}: zh too long`);
});
if (errors.length) {
  console.error(errors.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(JSON.stringify({
  rows: c.rows.length,
  withZh: c.rows.filter((r) => r[1]).length,
  bytes: require('fs').statSync(process.argv[1]).size
}));
"""
    try:
        completed = subprocess.run(
            ["node", "-e", script, str(path)],
            capture_output=True, text=True,
        )
    except FileNotFoundError:
        log("node not found; skipped Node validation")
        return
    if completed.returncode != 0:
        log(completed.stdout)
        log(completed.stderr)
        raise SystemExit("Node validation failed")
    log(completed.stdout.strip())


def main() -> None:
    admin1 = load_admin1()
    candidates, capitals = collect(admin1)
    log(f"candidates: {len(candidates)}, capitals with zh: {len(capitals)}")
    if len(candidates) < MIN_ROWS:
        raise SystemExit(f"候选仅 {len(candidates)} 行，少于 {MIN_ROWS}")
    candidates.sort(key=lambda item: (-item["score"], -item["pop"], item["name"]))

    updated = date.today().isoformat()
    lo, hi = MIN_ROWS, min(MAX_ROWS, len(candidates))
    best = None
    while lo <= hi:
        mid = (lo + hi) // 2
        text = payload_text([make_row(item) for item in candidates[:mid]], updated)
        if len(text.encode("utf-8")) <= MAX_BYTES:
            best = mid
            lo = mid + 1
        else:
            hi = mid - 1
    if best is None:
        raise SystemExit("最小行数也放不进大小限制；需要缩小字段或数据源")

    chosen = sorted(candidates[:best], key=lambda item: (-item["pop"], item["name"]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    text = payload_text([make_row(item) for item in chosen], updated)
    OUT.write_text(text, encoding="utf-8")
    log(f"wrote {OUT} ({OUT.stat().st_size} bytes, {len(chosen)} rows)")

    if capitals:
        CAPITALS_ZH.parent.mkdir(parents=True, exist_ok=True)
        CAPITALS_ZH.write_text(
            json.dumps(capitals, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        log(f"wrote {CAPITALS_ZH} ({len(capitals)} countries)")

    node_validate(OUT)


if __name__ == "__main__":
    main()
```

---

（本文件到此结束；行数/指标国家数等统计需 data2/lead 在可执行环境中运行上述脚本后回填。）