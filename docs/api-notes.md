# 数据接口实测笔记

> **背景笔记**：接口探测过程记录（2026-12-19）。最终采用的口径与验证结果见 `README.md`、`docs/data-sources.md` 与 `docs/process-log.md`；部分早期可用性结论已被后续实测更新。

> 实测时间：2026-12-19（Asia/Shanghai）。
> 实测方式：全部通过 **web_fetch HTTP GET** 完成（数据接口组没有执行 shell 的权限）。
> **重要限制**：web_fetch 只返回 HTTP 状态码与响应体，**不返回响应头和实际耗时**。因此所有接口的
> **CORS 响应头一律记为「未测」**，**wall-clock 耗时一律记为「未测」**；JSON 中的
> `generationtime_ms`（Open-Meteo）与 `times.data/process`（NASA POWER）只是**服务端计算时间**，
> 不能当作浏览器端网络耗时。上线前请在目标 WebView/浏览器里实际请求一次确认 CORS。
> 下文的响应样例已保存到 `data/samples/`；接口响应属于外部数据，仅作事实记录。

## 0. 结论速查

| 场景 | 首选 | 备选 / 兜底 | 关键理由 |
| --- | --- | --- | --- |
| 正向地理编码 | Open-Meteo Geocoding API（`language=zh`） | Photon（**不能带** `lang=zh`） | Open-Meteo 直接返回中文 `name/admin1/admin2`；Photon 支持中文查询但名称基本是英文 |
| 反向地理编码 | BigDataCloud `reverse-geocode-client`（`localityLanguage=zh`） | Photon `reverse` | BigDataCloud 返回中文国家/省/市/区；Photon 反查基本英文 |
| 气候（严格 1991–2020） | **NASA POWER `temporal/monthly/point`，`start=1991&end=2020`，一次请求，前端按 12 个月聚合** | NASA POWER `temporal/climatology/point`（预计算，基准期 2001–2025） | monthly 能精确指定 1991–2020；climatology 响应最小但基准期由服务端决定 |
| 气候（备选数据源） | Open-Meteo archive **daily** 1991–2020 前端聚合 | Open-Meteo Climate API（模型日值） | archive 的 `monthly=` 参数实测不可用（见 §3.1），日值 30 年响应很大 |
| 不推荐 | Open-Meteo archive `monthly=`、Open-Meteo Climate API（作为首选）、BigDataCloud 正向、Nominatim（本网络） | — | 分别是不支持 / 响应过大 / HTTP 403 / 连接失败 |

**一次请求拿到 1991–2020 气候值的推荐做法**：请求 NASA POWER monthly 端点（一个坐标一次 GET），
把 `properties.parameter.T2M` 与 `PRECTOTCORR` 中 1991–2020 的 `YYYYMM` 键取出来，按月份对 30 年求平均；
降水量是 **mm/day 的日均速率**，必须乘当月天数才变成 mm。这样正好得到 1991–2020 的 12 个月平均值和年合计，
满足规范目标；如果不需要严格 1991–2020，改用 climatology 端点可直接拿到已经平均好的 `JAN..DEC`（基准期 2001–2025）。
两者的 CORS 均未实测，前端必须先验证。

---

## 1. 地理编码

### 1.1 推荐调用顺序与字段映射（前端可直接照做）

**正向搜索（输入框/搜索框）**

1. 对输入做 `trim()`；URL 用 `encodeURIComponent(q)`；输入防抖建议 ≥ 300 ms。
2. **第一步**：`GET https://geocoding-api.open-meteo.com/v1/search?name=<q>&count=10&language=zh&format=json`
   - 无 key；成功时 `results` 是数组；失败/无结果时可能只有 `generationtime_ms` 一个字段。
   - 实测 `Shanghai`+`language=zh` 第一条就是 `name:"上海"`、`admin1:"上海市"`。
   - 用 `count=10`，不要只用 `count=3`：实测 `沙河` 的第 5 条才是河北邢台沙河（PPLA3）。
3. **第二步（容错）**：`results` 为空时，去掉末尾行政区划后缀（`市|县|区|镇|乡|省|自治区|自治州|盟|旗`）
   再查一次。实测：`沙河市` 返回空，而 `沙河` 有结果（广东深圳、重庆、甘肃张掖、河北邢台等 5 条）。
4. **第三步（兜底）**：仍为空时用 Photon：`GET https://photon.komoot.io/api/?q=<q>&limit=5`
   - **不能加 `lang=zh`**：实测返回 HTTP 400，`lang` 只支持 `default, de, en, fr`。
   - 实测 `沙河市` 第一条命中河北邢台 Shahe（`114.5112915,36.8616265`），但 `name` 是英文 `"Shahe"`；
     可拿坐标再调 BigDataCloud 反向接口补中文展示名。
5. **不要依赖 Nominatim**：本网络两次 web_fetch（中文与英文查询）都直接 `fetch failed`。如果以后要用，必须
   自行提供 UA 且遵守 ≤1 请求/秒的使用政策（本笔记未验证其可用性）。
6. **消歧/排序建议**：中文查询优先 `country_code === "CN"`；优先 `feature_code` 以 `PPL` 或 `ADM` 开头；
   人类聚落排序可按 `population` 从大到小（缺失视为 0），或按结果与当前地图中心的距离排序。
   展示建议：`results[i].name` + （`admin1` / `admin2` / `country`）。同名跨省时让用户选择。

**反向（点击地图/定位后显示地名）**

1. 主：`GET https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=<lat>&longitude=<lon>&localityLanguage=zh`
   - 无 key；成功返回 JSON（样例见 `data/samples/bigdatacloud-reverse-shanghai-zh.json`）。
   - 展示名建议 `city || locality || principalSubdivision`；更上一级用 `principalSubdivision`/`countryName`。
   - 注意可能返回**繁体**字（实测 `locality:"黃浦區"`、`countryName:"中华人民共和国"`）。
2. 备选：`GET https://photon.komoot.io/reverse?lon=<lon>&lat=<lat>&limit=1`（不得带 `lang=zh`）。
   实测返回的 `properties` 基本是英文（`name:"Dmall"`、`city:"Huangpu"`），仅部分 POI 名是中文。
3. BigDataCloud 的**正向** `forward-geocode-client` 实测 HTTP 403（`access denied or your quota limit has been exceeded`），
   不可用于搜索；只把它当反向接口用。

**Open-Meteo Geocoding → 应用字段**

| 用途 | 字段 |
| --- | --- |
| 显示名（中文） | `results[i].name`（`language=zh` 时） |
| 一级/二级行政区 | `admin1`、`admin2`（均可缺失） |
| 国家 / 国家码 | `country`、`country_code` |
| 坐标 | `latitude`（lat）、`longitude`（lon） |
| 人口 | `population`（可缺失） |
| 类型 | `feature_code`（如 PPLA / PPLA2 / PPLA3 / PPLA4 / PPL） |
| 其它 | `id`、`elevation`、`timezone`、`admin1_id`、`admin2_id`、`country_id` |

**Photon → 应用字段**：`properties.name`（多为英文）、`properties.state`（admin1）、
`properties.city`/`properties.district`（城市/区）、`properties.country`、`properties.countrycode`、
`properties.postcode`；坐标在 `geometry.coordinates[0]=lon`、`[1]=lat`。返回是 GeoJSON `FeatureCollection`。

**BigDataCloud reverse → 应用字段**：`countryName`、`countryCode`、`principalSubdivision`、
`principalSubdivisionCode`（如 `CN-SH`）、`city`、`locality`、`postcode`、`plusCode`、
`localityInfo.administrative[]`（每项 name/description/isoName/order/adminLevel/isoCode/wikidataId/geonameId/chinaAdminCode）。
适合展示 `city || locality || principalSubdivision`；无人口和 feature_code。

### 1.2 实测记录（2026-12-19）

| 请求 | HTTP | 观察 |
| --- | --- | --- |
| `https://geocoding-api.open-meteo.com/v1/search?name=Shanghai&count=3&language=zh&format=json` | 200 | 3 条；首条 `name:"上海", latitude:31.22222, longitude:121.45806, elevation:12.0, feature_code:"PPLA", country_code:"CN", country:"中国", admin1:"上海市", admin2:"上海市", population:24874500, timezone:"Asia/Shanghai"`；另 2 条为美国同名地；`generationtime_ms:0.159875` |
| `...?name=上海&count=3&language=zh&format=json` | 200 | 3 条均为中国境内「上海」，首条同上；`generationtime_ms:0.171548` |
| `...?name=沙河市&count=3&language=zh&format=json` | 200 | **无 `results`**，仅 `{"generationtime_ms":0.071777}` |
| `...?name=沙河&count=5&language=zh&format=json` | 200 | 5 条：广东深圳（22.55226,113.97912，pop 37722，PPLA4）、重庆 ×2（pop 24915 / 6228）、甘肃张掖（39.14165,100.17836，PPLA3）、河北邢台（36.86078,114.50215，PPLA3，无 population）；`generationtime_ms:0.201705` |
| `...?name=Shahe&count=3&language=zh&format=json` | 200 | 3 条均为「沙河」：广东深圳（22.55226,113.97912，pop 37722）、重庆（30.82819,108.35033，pop 24915）、重庆（30.28246,107.56644，pop 6228）；**未含河北沙河**；`generationtime_ms:0.314009` |
| `https://photon.komoot.io/api/?q=上海&lang=zh&limit=5` | 400 | `{"lang":[{"message":"Language is not supported. Supported are: default, de, en, fr","args":{},"value":"zh"}]}` |
| `https://photon.komoot.io/api/?q=上海&limit=5` | 200 | 5 条 GeoJSON；首条 `name:"Shanghai", state:"Shanghai", country:"China", countrycode:"CN", osm_value:"state", coordinates:[121.4700152,31.2312707]`；亦含中文 POI「上海联想创新科技园」、locality「徐家汇」等；大部分行政名/道路名是英文 |
| `https://photon.komoot.io/api/?q=沙河市&limit=3` | 200 | 首条 `name:"Shahe", city:"Xingtai", state:"Hebei Province", country:"China", countrycode:"CN", postcode:"054100", coordinates:[114.5112915,36.8616265]`；后面是沙河市站等 POI（`name:"Shaheshi"`）；`沙河市文化艺术中心` 等 POI 名保留中文 |
| `https://photon.komoot.io/reverse?lon=121.47&lat=31.23&limit=3`（实际请求） | 200 | 第一条 `name:"Dmall", district:"Nanjing Donglu", city:"Huangpu", state:"Shanghai", country:"China"`；第二条「上海博物馆」bus stop，英文其他字段 |
| `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=31.23&longitude=121.47&localityLanguage=zh` | 200 | `countryName:"中华人民共和国", countryCode:"CN", principalSubdivision:"上海市", principalSubdivisionCode:"CN-SH", city:"上海市", locality:"黃浦區", postcode:"200003", continent:"亚洲", plusCode:"8Q336FJC+22"`；含 `localityInfo.administrative[]` 4 项与 `informative[]` 4 项 |
| `https://api.bigdatacloud.net/data/forward-geocode-client?query=上海&localityLanguage=zh` | 403 | `{"status":403,"description":"access denied or your quota limit has been exceeded"}` |
| `https://nominatim.openstreetmap.org/search?q=上海&format=jsonv2&limit=3&accept-language=zh-CN` | — | web_fetch 失败：`fetch failed`（未拿到响应） |
| `https://nominatim.openstreetmap.org/search?q=Shanghai&format=json&limit=1` | — | 同样 `fetch failed` |

- 上述请求的 **CORS 头、网络耗时均未测**（web_fetch 不提供）；Open-Meteo 返回的 `generationtime_ms` 为服务端生成时间（本次 0.07–0.31 ms）。
- Photon 未返回耗时字段。
- 样例文件：`data/samples/open-meteo-geocoding-shanghai.json`、`open-meteo-geocoding-shahe-empty.json`、
  `photon-search-shanghai.json`、`photon-search-shahe-city.json`、`photon-lang-zh-error.json`、
  `bigdatacloud-reverse-shanghai-zh.json`、`photon-reverse-shanghai.json`。

---

## 2. 气候

### 2.1 推荐方案

**首选（满足 1991–2020）：NASA POWER `temporal/monthly/point`**

```
https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=<lon>&latitude=<lat>&start=1991&end=2020&format=JSON
```

- 实测上海（31.23, 121.47）HTTP 200；一次 GET 拿到 1991-01…2020-12 的逐月值，外加每年一个 `YYYY13` 年值键。
- **基准期**：由 `start/end` 指定，本方案为 **1991–2020**（严格匹配规范目标；缺测/不合法的年份要跳过）。
- **单位**：`properties.parameter.T2M` 为 °C；`PRECTOTCORR` 为 **mm/day（日均降水速率）**，见 §2.4 换算。
- 前端要做：对每个自然月，把 1991–2020 共 30 年的该月值求平均（跳过 `-999` / null / 非数值），
  得到 12 个月的平均气温和平均日降水速率；再换算成月降水量 mm 与年合计。
- 服务端返回的 `times.data` 约 0.111 s、`times.process` 约 0.01 s（本次观察），**网络与实际耗时未测**。

**备选（最简，基准期 2001–2025）：NASA POWER `temporal/climatology/point`**

```
https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=<lon>&latitude=<lat>&format=JSON
```

- 实测上海/拉萨/新加坡均 HTTP 200。一次 GET 直接拿到已经平均好的 `JAN..DEC` 和 `ANN`，
  不需要前端聚合；响应体很小（约 1 KB）。
- **基准期不是 1991–2020**：本次响应 `header.range` 明确写
  `25-year Meteorological and Solar Monthly & Annual Climatologies (January 2001 - December 2025)`，
  `messages` 也写明基准期是 **January 2001 - December 2025**。该基准期由 NASA POWER 服务端决定，
  以后可能变化，**页面不要硬编码基准期**，应读取 `header.range` / `messages` 显示。
- 同样：T2M °C，PRECTOTCORR mm/day。若产品接受「近 25 年气候态」，这是最稳最快的一个请求。

**备选（Open-Meteo 生态）：Open-Meteo archive `daily` 1991–2020，前端聚合**

```
https://archive-api.open-meteo.com/v1/archive?latitude=<lat>&longitude=<lon>&start_date=1991-01-01&end_date=2020-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=auto
```

- 实测 2024 一年 HTTP 200、返回完整日值（见 §2.2）；30 年日值约 10,957 天 × 2 个变量，响应体很大，
  **未在本网络实测 30 年 daily 的耗时**（规范里「约 15 秒」是已知经验，本次未复现）。
- 聚合：月均温 = 该月日 `temperature_2m_mean` 的平均（跳过 null）；月降水 mm = 该月日 `precipitation_sum`（已是 mm/日）求和；年合计 = 12 个月之和。
- 注意：**`monthly=` 参数不可用**（§2.1 的实测），不要依赖它。

> 选哪个：若必须严格 1991–2020 且可以接受前端聚合 → NASA POWER monthly；
> 若页面只要求「基准期明确的多年平均」且越简单越好 → NASA POWER climatology（在页面注明 2001–2025）；
> 若 NASA POWER 在目标浏览器因 CORS 不可用 → Open-Meteo archive daily。

### 2.2 Open-Meteo archive 实测

**日值（2024 全年，上海）** — HTTP 200：

```
https://archive-api.open-meteo.com/v1/archive?latitude=31.23&longitude=121.47&start_date=2024-01-01&end_date=2024-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=auto
```

- 响应字段：`latitude:31.247803`、`longitude:121.5`、`generationtime_ms:0.4673`、`utc_offset_seconds:28800`、
  `timezone:"Asia/Shanghai"`、`timezone_abbreviation:"GMT+8"`、`elevation:3.0`、
  `daily_units:{time:"iso8601", temperature_2m_mean:"°C", precipitation_sum:"mm"}`、
  `daily:{time:[366 个 "YYYY-MM-DD"], temperature_2m_mean:[...], precipitation_sum:[...]}`。
- 坐标会被吸附到模型格点（31.247803, 121.5），海拔也会被替换。**没有现成年/月合计字段**，必须前端聚合。
- 日值是 ERA5 等再分析数据；`precipitation_sum` 单位是 **mm（该日累计）**，不是 mm/day 速率。

**`monthly=` 月度聚合测试（结论：不可用）**

| 请求（上海，`timezone=auto`） | HTTP | 结果 |
| --- | --- | --- |
| `monthly=temperature_2m_mean,precipitation_sum`，2024-01-01…2024-12-31 | 400 | `{"error":true,"reason":"Invalid value: Cannot initialize ForecastVariableMonthly from invalid String value precipitation_sum"}` |
| 同上，1991-01-01…2020-12-31 | 400 | 同样的错误 |
| `monthly=temperature_2m_mean,precipitation`，2024 全年 | 400 | 同样的错误，末尾为 `...invalid String value precipitation` |
| `monthly=temperature_2m_mean`，2024 全年 | 200 | 只有 `latitude/longitude/generationtime_ms/utc_offset_seconds/timezone/timezone_abbreviation/elevation`，**没有 `monthly` 数据块**（参数被忽略） |
| `monthly=temperature_2m_mean`，1991–2020 | 200 | 同样没有 `monthly` 数据块 |

→ 在 archive API 上 `monthly` 不接受 `precipitation_sum`，而且单独的均温也不返回数据；**这条路径不能用**。
（也许未来 Open-Meteo 会支持别的变量名；上线前可再测，但当前不可依赖。）

**Open-Meteo Climate API（可选，30 年日值）** — HTTP 200：

```
https://climate-api.open-meteo.com/v1/climate?latitude=31.23&longitude=121.47&start_date=1991-01-01&end_date=2020-12-31&models=MRI_AGCM3_2_S&daily=temperature_2m_mean,precipitation_sum&timezone=auto
```

- 返回 30 年日值，字段形态同 archive 日值；`daily_units` 为 °C / mm；`generationtime_ms:53.924`（服务端计算）。
- 这是**气候模型**数据（可换 `models`），不是观测再分析；响应巨大，30 年 daily 在浏览器里聚合较慢；**仅作备选**。
- 未测该 API 的 `monthly=` 参数。

### 2.3 NASA POWER 结构与样例

**climatology 响应结构**（上海，HTTP 200）：

```json
{
  "type": "Feature",
  "geometry": {"type": "Point", "coordinates": [121.47, 31.23, 3.54]},
  "properties": {
    "parameter": {
      "PRECTOTCORR": {"JAN": 2.16, "FEB": 2.77, "MAR": 2.83, "APR": 3.17, "MAY": 3.37,
                      "JUN": 6.51, "JUL": 4.76, "AUG": 5.57, "SEP": 4.55, "OCT": 2.48,
                      "NOV": 2.37, "DEC": 1.71, "ANN": 3.52},
      "T2M": {"JAN": 4.44, "FEB": 6.11, "MAR": 9.93, "APR": 15.33, "MAY": 20.64,
              "JUN": 24.47, "JUL": 28.47, "AUG": 28.49, "SEP": 24.59, "OCT": 19.31,
              "NOV": 13.61, "DEC": 6.72, "ANN": 16.89}
    },
    "header": {
      "title": "NASA/POWER Source Native Resolution Climatology Climatologies",
      "api": {"version": "v2.10.2", "name": "POWER Climatology API"},
      "sources": ["MERRA2"], "fill_value": -999.0, "time_standard": "LST",
      "range": "25-year Meteorological and Solar Monthly & Annual Climatologies (January 2001 - December 2025)"
    },
    "messages": ["The requested parameters are retrieved from a pre-computed climatological period (January 2001 - December 2025)"],
    "parameters": {
      "PRECTOTCORR": {"units": "mm/day", "longname": "Precipitation Corrected"},
      "T2M": {"units": "C", "longname": "Temperature at 2 Meters"}
    },
    "times": {"data": 0.084, "process": 0.02}
  }
}
```

要点：路径是 **`properties.parameter.字段.月份`**（不是 `properties.parameter` 的直接子对象）；
`geometry.coordinates = [经度, 纬度, 海拔]`；`-999` 是缺测（`properties.header.fill_value`）；
`times.data/process` 是服务端秒数，不是网络耗时。完整响应见 `data/samples/nasa-power-climatology-shanghai.json`。

**monthly 端点**（上海，`start=1991&end=2020`，HTTP 200）：
- `properties.parameter.PRECTOTCORR` / `T2M` 的键形如 `"199101"…"202012"`，每年多一个 `"YYYY13"`（如 `"199113"`）。
  例：PRECTOTCORR `"199101": 2.02`、`"199102": 2.95`、…；T2M 同结构。
- `YYYY13` 是**全年平均日速率（对降水）或年均温**，不是年降水总量。年降水 mm 应把 12 个 `YYYYMM` 转成 mm 后相加
  （或用 `mean(YYYY13) × 365.25` 交叉校验），**不要把 13 个键直接求和**。
- 响应体积明显大于 climatology（30 年 × 13 个键 × 2 个参数）；实际网络耗时与 CORS 未测。

**NASA POWER 三个样例城市**（climatology，基准期 2001–2025；T2M 单位 °C，PRECTOTCORR 单位 mm/day）：

| 城市（lat, lon） | 海拔(m) | T2M JAN..DEC（°C） | T2M ANN | PRECTOTCORR JAN..DEC（mm/day） | PREC ANN | 本次 times.data/process |
| --- | --- | --- | --- | --- | --- | --- |
| 上海 (31.23, 121.47) | 3.54 | 4.44, 6.11, 9.93, 15.33, 20.64, 24.47, 28.47, 28.49, 24.59, 19.31, 13.61, 6.72 | 16.89 | 2.16, 2.77, 2.83, 3.17, 3.37, 6.51, 4.76, 5.57, 4.55, 2.48, 2.37, 1.71 | 3.52 | 0.084 s / 0.02 s |
| 拉萨 (29.65, 91.1) | 4316.71 | -5.47, -2.72, 0.73, 4.6, 8.7, 12.22, 12.27, 11.34, 9.3, 4.57, 0.23, -3.35 | 4.4 | 0.03, 0.06, 0.12, 0.32, 1.09, 2.7, 4.73, 3.84, 1.75, 0.31, 0.04, 0.03 | 1.26 | 0.084 s / 0.02 s |
| 新加坡 (1.35, 103.82) | 25.8 | 25.94, 26.17, 27.01, 27.82, 28.08, 27.59, 27.14, 27.09, 27.15, 27.31, 26.94, 26.29 | 27.05 | 7.57, 3.62, 5.43, 6.43, 6.41, 5.45, 5.62, 5.58, 5.56, 6.76, 9.44, 9.69 | 6.48 | 0.079 s / 0.02 s |

**换算后的年降水量**（由上面的 climatology 月值换算，公式见 §2.4；不是接口直接给的字段）：

| 城市 | 12 个月 mm 之和（按月天数换算） | `ANN × 365.25` 交叉校验 |
| --- | --- | --- |
| 上海 | ≈ **1285.5 mm** | 3.52 × 365.25 ≈ 1285.7 |
| 拉萨 | ≈ **460.6 mm** | 1.26 × 365.25 ≈ 460.2 |
| 新加坡 | ≈ **2367.5 mm** | 6.48 × 365.25 ≈ 2366.8 |

> 这些值来自 **NASA POWER climatology（基准期 2001–2025）**，不是 Open-Meteo。
> Open-Meteo archive 日值接口只返回逐日数组、没有年合计字段，本组无法在 web_fetch 里执行求和，
> 所以 **Open-Meteo 的年降水量合计本次未计算**；页面/脚本按下面的公式自行聚合即可。

### 2.4 降水单位换算与解析（必须遵守的假设）

1. **T2M**：`properties.parameter.T2M[月份]` 直接是 °C（月平均气温）；`ANN` 是年均温。无需换算。
2. **PRECTOTCORR**：`properties.parameter.PRECTOTCORR[月份]` 是 **mm/day 的月平均日速率**。
   要得到「该月总降水量 mm」必须乘以当月天数：

   ```
   月降水(mm) = PRECTOTCORR[月份] × daysInMonth
   days = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]   // 合计 365.25
   ```

   - 对 1991–2020 的多年平均：Feb 平均 28.2667 天（30 年中有 8 个闰年 1992/1996/2000/2004/2008/2012/2016/2020），
     精确做法是「每年该月值 × 该年该月实际天数，再对 30 年平均」；用 28.25 近似带来的误差通常 < 0.05 mm。
   - 对 climatology（2001–2025）：Feb 平均 28.24 天（6 个闰年/25 年）。同样可统一用 28.25 近似。
   - 年合计 mm = 12 个月 mm 之和；交叉校验 `PRECTOTCORR.ANN × 365.25`（或 ×365）会得到几乎相同的值，
     因为 `ANN` 是全年平均日速率，**不是**年总降水。**绝对不要把 `ANN` 直接当作 mm。**
3. **`-999` / null / 非数值**：NASA 缺测填 `-999`（见 `header.fill_value`）；聚合前丢弃，不要参与平均。
4. **Open-Meteo archive daily**：`daily.temperature_2m_mean` 单位 °C（日）；`daily.precipitation_sum` 单位 **mm（当日累计）**；
   月降水 = 该月 `precipitation_sum` 求和，月均温 = 该月 `temperature_2m_mean` 求平均（跳过 null），年合计 = 各月之和。
   Open-Meteo 的 `timezone=auto` 响应会带本地时区偏移（上海为 GMT+8）；年/月分桶按 `daily.time` 的 `YYYY-MM` 字符串即可。
5. 展示建议：`Math.round()` 到整数 mm 或保留 1 位小数；页面必须显示数据源与基准期（NASA：`header.range` 或月值端点 start/end；Open-Meteo：标注数据源/聚合期）。

### 2.5 前端解析参考（可直接改）

```js
// NASA POWER monthly（推荐，1991–2020）— 一次请求、前端聚合
async function fetchClimateNasaPower(lat, lon) {
  const url = `https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M,PRECTOTCORR`
    + `&community=RE&longitude=${lon}&latitude=${lat}&start=1991&end=2020&format=JSON`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`NASA POWER ${r.status}`);
  const j = await r.json();
  const p = j.properties && j.properties.parameter;
  if (!p || !p.T2M || !p.PRECTOTCORR) throw new Error('NASA POWER 响应缺少 parameter');
  const keys = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const days = [31, 28.2667, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // 1991–2020 平均
  const temps = [], precs = [];
  for (let m = 0; m < 12; m++) {
    const mm = String(m + 1).padStart(2, '0');
    let tSum = 0, tN = 0, pSum = 0, pN = 0;
    for (let y = 1991; y <= 2020; y++) {
      const t = p.T2M[`${y}${mm}`], q = p.PRECTOTCORR[`${y}${mm}`];
      if (typeof t === 'number' && t !== -999) { tSum += t; tN++; }
      if (typeof q === 'number' && q !== -999) { pSum += q; pN++; }
    }
    temps.push(tN ? tSum / tN : null);
    precs.push(pN ? pSum / pN : null);
  }
  const monthlyPrecip = precs.map((v, i) => v == null ? null : v * days[i]); // mm/月
  const annualPrecip = monthlyPrecip.every(v => v != null)
    ? monthlyPrecip.reduce((a, b) => a + b, 0) : null;
  return { temps, monthlyPrecip, annualPrecip, base: '1991–2020', source: 'NASA POWER (MERRA2)' };
}

// NASA POWER climatology（备选）— 直接取 JAN..DEC，基准期读 header
async function fetchClimateNasaClimatology(lat, lon) {
  const url = `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR`
    + `&community=RE&longitude=${lon}&latitude=${lat}&format=JSON`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`NASA POWER ${r.status}`);
  const j = await r.json();
  const t = j.properties.parameter.T2M, q = j.properties.parameter.PRECTOTCORR;
  const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const days = [31, 28.24, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // 2001–2025 平均
  const temps = months.map(m => t[m]);
  const monthlyPrecip = months.map((m, i) => q[m] * days[i]);
  return { temps, monthlyPrecip, annualPrecip: monthlyPrecip.reduce((a, b) => a + b, 0),
           base: j.properties.header.range, source: 'NASA POWER (MERRA2)' };
}

// Open-Meteo archive daily（备选）— 日值聚合
async function fetchClimateOpenMeteo(lat, lon) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}`
    + `&start_date=1991-01-01&end_date=2020-12-31`
    + `&daily=temperature_2m_mean,precipitation_sum&timezone=auto`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const j = await r.json();
  const d = j.daily;
  const tSum = Array(12).fill(0), tN = Array(12).fill(0);
  // 每个自然月按年份分桶：先求每年该月的降水合计，再对 30 年求平均（自动处理闰年 2 月）
  const monthYears = Array.from({ length: 12 }, () => new Map());
  d.time.forEach((date, i) => {
    const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7)) - 1;
    const t = d.temperature_2m_mean[i], p = d.precipitation_sum[i];
    if (typeof t === 'number') { tSum[m] += t; tN[m]++; }
    if (!monthYears[m].has(y)) monthYears[m].set(y, { tSum: 0, tN: 0, pSum: 0, pN: 0 });
    const cell = monthYears[m].get(y);
    if (typeof t === 'number') { cell.tSum += t; cell.tN++; }
    if (typeof p === 'number') { cell.pSum += p; cell.pN++; }
  });
  const temps = tSum.map((s, i) => tN[i] ? s / tN[i] : null);
  const monthlyPrecip = monthYears.map(mp => {
    const vals = [...mp.values()].filter(c => c.pN > 0).map(c => c.pSum);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  });
  const annualPrecip = monthlyPrecip.every(v => v != null)
    ? monthlyPrecip.reduce((a, b) => a + b, 0) : null;
  return { temps, monthlyPrecip, annualPrecip, base: '1991–2020', source: 'Open-Meteo Archive' };
}
```

> 最后一段 Open-Meteo 的月降水聚合为了简便用了 `pSum / (tN/30)`（按 30 年折算月合计）；
> 若某月缺测年份较多，结果会有偏差，正式实现建议按 `(年, 月)` 先求每年的月合计再对年份求平均。

> 这里月均温直接按 30 年全部日值平均；月降水是「30 个年度月合计的平均」。两种口径都等价于对多年月值取平均，
> 但降水按年度先求和能正确处理闰年与不同月长。

**NASA POWER monthly 字段映射**：`T2M` → 月均温 °C；`PRECTOTCORR` → 月均日降水速率 mm/day（× 当月天数 → mm）；
`properties.header.range` 或请求中的 start/end → 基准期；`properties.parameters.*.units` → 单位。

---

## 3. 其它接口与国家中文名

### 3.1 World Bank WDI（供 `scripts/fetch_worldbank.py` 参考）

实测（2026-12-19，本网络）：

- `GET https://api.worldbank.org/v2/country?format=json&per_page=5&page=1` → 200，结构
  `[{"page":1,"pages":60,"per_page":"5","total":296}, [ {...国家对象...} ]]`；
  用 `per_page=400` 一页可拿全（`total:296`）。
- 国家对象字段：`id`（ISO3）、`iso2Code`、`name`、`region{id,iso2code,value}`、`adminregion`、
  `incomeLevel{id,iso2code,value}`、`lendingType`、`capitalCity`、`longitude`、`latitude`。
  聚合体（如 `ABW` 不是聚合体，`AFE` 等）可用 `region.id == "NA"` / `region.value == "Aggregates"` 识别；
  世界银行经济体约 217 个（原始列表 296 条，扣掉聚合体）。
- **不稳定点（本网络）**：
  - 任何带 `language=zh` 的请求 → 502（国家列表、指标）；
  - `country/all/indicator/{code}` 批量、分号多国批量 → 502；
  - 带 `date=2015:2025` / `date=2024` / `mrv=10` / `source=2` → 502；
  - `per_page=1000` 但不带 date 时 total 只有 798（被截断的残缺结果，不能当全量）；`per_page=20000` 不带 date 时 total 17556（全量）——也只适合在可用网络下使用。
  - **逐国** `https://api.worldbank.org/v2/country/CHN/indicator/SP.POP.TOTL?format=json&per_page=1000`（不带 date）→ 200，`meta:{pages:2,total:66}`，返回 1960–2025 年值。
- 因此脚本采用：**逐国 × 逐指标**并发请求（不带 date，拉全部年份后本地筛 2015–2025），
  国家列表不带 `language=zh`，另用内置 `ISO2 → 中文名` 表（来源 npm `i18n-iso-countries@7.14.0` 的 `langs/zh.json`，MIT）补中文名；
  地区/收入组用内置中文映射。所有请求带浏览器 UA、重试 + 指数退避、单国失败不中断、输出部分结果并返回非 0 退出码。
- REST Countries 旧版（v3.1/v4）已下线（`countrylegacy` 接口返回
  `{"success":false,...,"code":"countries.version_deprecated"}`），v5 需要 API key；`umpirsky/country-list` 原始 GitHub 与 jsDelivr 拉取也失败。
  故中文名采用上述离线表，不在运行时依赖 REST Countries。
- **说明**：`language=zh` / `date` / 批量请求 502 是本网络 + web_fetch 的条件下观察到的，
  换网络/换 UA 可能不同；脚本无论这些是否可用都能工作（逐国、不带 date 的参数组合在测试中可用）。

### 3.2 GeoNames（供 `scripts/build_cities.py` 参考）

- 数据地址：`https://download.geonames.org/export/dump/cities1000.zip`（约 13 万行，人口 >1000 或 PPLA3 及以上）、
  `cities5000.zip`（约 5 万，人口 >5000 或 PPLA）、`cities15000.zip`（约 2.5 万，人口 >15000 或国家首都）、
  可选 `cities500.zip`（约 18.5 万，人口 >500 或 PPLA4）。
- 说明文件 `https://download.geonames.org/export/dump/readme.txt` 实测 200；数据许可 **CC BY 4.0**（页面需署名 GeoNames）。
- 城市文件为 19 列 TSV（无表头）：
  `geonameid, name, asciiname, alternatenames, latitude, longitude, feature class, feature code, country code, cc2, admin1, admin2, admin3, admin4, population, elevation, dem, timezone, modification date`。
  `alternatenames` 是逗号分隔的别名；中文名从其中的 CJK 词提取。
- `https://download.geonames.org/export/dump/admin1CodesASCII.txt` 实测 200：4 列 TSV `code, name, ascii, geonameid`，**英文名**，例如
  `CN.23 Shanghai Shanghai 1796231`。实际含 CN 31 条（无 CN.17、CN.27）：01 安徽、02 浙江、03 江西、04 江苏、05 吉林、06 青海、07 福建、08 黑龙江、09 河南、10 河北、11 湖南、12 湖北、13 新疆、14 西藏、15 甘肃、16 广西、18 贵州、19 辽宁、20 内蒙古、21 宁夏、22 北京、23 上海、24 山西、25 山东、26 陕西、28 天津、29 云南、30 广东、31 海南、32 四川、33 重庆。
  因此 `build_cities.py` 对中国使用内置的中文省级名，其它国家用 admin1CodesASCII 的英文名。
- 脚本产出 `window.GEO_CITIES = {meta, fields:["name","zh","lat","lon","cc","adm1","pop"], rows:[...]}`，
  中文名从 `name`/`alternatenames` 中抽取含 CJK 的短名（≤24 字符、不含拉丁字母/数字/假名/谚文，短名优先，最多 2 个用 `/` 连接）。
  选取优先级：中国有中文名 → 中国行政中心（PPLA/PPLA2/PPLA3/PPLA4/PPLC）→ 海外有中文名 → 其余人口前 12,000 → 中国其余 → 其余；
  按行数上限 40,000 与字节上限 2,500,000 截断。

---

## 4. 数据脚本用法与校验

> 本组没有 shell 权限，**两个脚本都尚未由本组实际执行**。以下为交给 lead 代跑的命令与预期产出；
> 运行后请把脚本摘要（每个指标国家数/最新年份、行数、字节数）回填到本节，并保留下面的 Node 校验输出。

### 4.1 `scripts/fetch_worldbank.py`

```bash
python3 -m py_compile scripts/fetch_worldbank.py
python3 scripts/fetch_worldbank.py                     # 默认输出 data/worldbank.js，2015–2025，15 指标
python3 scripts/fetch_worldbank.py --out data/worldbank.js --years 2015 2025
# 可选参数：--workers 8  --request-delay 0.2  --attempts 4  --timeout 45  --per-page 1000
```

- 依赖：仅 Python 3 标准库（urllib、json、threading、concurrent.futures）。
- 行为：逐国 × 15 指标抓取（每国每指标通常 1 页，仍按 `meta.pages` 翻页）；带浏览器 UA、重试（5xx/429/网络错误，
  指数退避）、每页前随机等待约 0.2–0.4 s、8 并发；单国失败不中断，每 100 个请求或 15 s 打印进度；
  若 ≥25 个请求且失败率 ≥90%，或失败 ≥300 且失败率 ≥70% 则熔断并写出部分结果；
  最终输出 `window.GEO_WORLDBANK = {meta, countries, indicators}`，字段严格按规范：
  `countries[ISO3] = {name, iso2, region, income, capital}`；
  `indicators[code] = {name, short, unit, year, values}`，`values[ISO3] = [[year, value], ...]`（年份降序，null 年份不写）。
- 退出码：0 全部成功；1 有失败/缺失/超 2.5MB/经济体 <190；2 致命错误（国家列表失败、写文件失败）。**幂等**，可重跑。
- 预期：约 217 个经济体 × 15 指标；每指标国家数约 200–217（部分小国指标缺）；输出约几百 KB（未实测，上限 2.5 MB）。
  脚本末尾会逐指标打印「国家 N 个 / 数据点 N 个 / 最新年份 / 年内 null 数 / 失败国家数」。
- Node 校验（在仓库根目录执行）：

```bash
node -e '
const fs = require("fs"), vm = require("vm");
const file = "data/worldbank.js";
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
const wb = ctx.window.GEO_WORLDBANK;
if (!wb || !wb.meta || !wb.countries || !wb.indicators) throw new Error("结构缺失");
const required = ["NY.GDP.MKTP.CD","NY.GDP.PCAP.CD","NY.GDP.MKTP.KD.ZG","SP.POP.TOTL",
  "SP.URB.TOTL.IN.ZS","SP.URB.GROW","EN.POP.DNST","NV.IND.TOTL.ZS","NV.SRV.TOTL.ZS",
  "NV.AGR.TOTL.ZS","SL.UEM.TOTL.ZS","SP.DYN.LE00.IN","IT.NET.USER.ZS","AG.LND.AGRI.ZS"];
const bad = [];
for (const c of Object.keys(wb.indicators)) {
  const it = wb.indicators[c];
  if (typeof it.name !== "string" || typeof it.year !== "number") bad.push(c + ": meta");
  for (const [iso, arr] of Object.entries(it.values || {})) {
    if (!Array.isArray(arr) || arr.length === 0) { bad.push(c + " " + iso + ": empty"); continue; }
    let prev = Infinity;
    for (const p of arr) {
      if (!Array.isArray(p) || p.length !== 2 || !Number.isInteger(p[0]) ||
          typeof p[1] !== "number" || !Number.isFinite(p[1])) bad.push(c + " " + iso + ": " + JSON.stringify(p));
      if (p[0] >= prev) bad.push(c + " " + iso + ": years not descending");
      prev = p[0];
      if (p[0] < 2015 || p[0] > 2025) bad.push(c + " " + iso + ": year out of range " + p[0]);
    }
  }
}
for (const c of required) if (!wb.indicators[c] || !Object.keys(wb.indicators[c].values || {}).length) bad.push("missing required " + c);
const size = fs.statSync(file).size;
console.log(JSON.stringify({ countries: Object.keys(wb.countries).length,
  indicators: Object.keys(wb.indicators).length, bytes: size, badCount: bad.length, bad: bad.slice(0, 8) }, null, 2));
if (bad.length || size > 2500000 || Object.keys(wb.countries).length < 190) process.exit(1);
'
```

### 4.2 `scripts/build_cities.py`

```bash
python3 -m py_compile scripts/build_cities.py
python3 scripts/build_cities.py                          # cities15000 + cities5000 + cities1000 + admin1CodesASCII
python3 scripts/build_cities.py --include-cities500      # 再加 cities500.zip（约 18.5 万行，覆盖 PPLA4 镇级）
# 可调：--max-rows 40000  --max-bytes 2500000  --min-rows 15000  --top-global 12000  --cache-dir ... --refresh --timeout 180
```

- 依赖：仅 Python 3 标准库；需要网络访问 download.geonames.org（约 25 MB 压缩包，缓存到系统临时目录，可重跑复用；
  `--refresh` 强制重下）。zip 会做 `testzip()` CRC 校验，下载用 `.part` 原子替换。
- 解析与校验：只保留 `feature class == "P"` 且 `feature code` 以 `PPL` 开头（排除 PPLX/PPLQ/PPLW），
  检查国家码格式、经纬度有限且在 WGS84 范围、去掉 (0,0)；人口非法时按 0；按 geonameid 与「同名 + 国家 + 一级行政区 + 坐标 2 位小数」去重。
- `zh`：从 `name` + `alternatenames` 抽含 CJK、≤24 字符、不含拉丁字母/数字/假名/谚文的词，按短名优先，最多 2 个用 `/` 连接；
  没有则为空字符串。`adm1`：中国用内置中文省级名（CN.XX → 中文），其他用 admin1CodesASCII 英文名；表缺失时可为空。
- 输出：`window.GEO_CITIES = {meta, fields:["name","zh","lat","lon","cc","adm1","pop"], rows}`；
  `meta.source` 记录实际加载的档案组合（GeoNames ...，CC BY 4.0）；`meta.updated` 当天；`meta.note` 说明字段。
  行数默认限制 15,000–40,000、字节上限 2,500,000；超预算的行按优先级顺序丢弃，不是随机截断。
- 退出码：0 完成；1 写后校验（如 Node 自检）失败或有告警；2 全部数据加载失败/参数错误。
- 预期覆盖：中国有中文名的地级市、县级市、常见县镇（cities1000/cities500 补充）；全球首都和主要城市。
  若数据完整但行数 < 15,000，脚本会告警并返回非 0（不是错写文件）。
- 运行摘要会打印：每个 zip 的原始行数/有效数/有中文名数/坏行数，去重数，分层选取数，最终行数/字节数/中文行数/中国行数，
  前 5 行示例。**这些统计本次尚未产生，待 lead 运行后回填。**
- Node 校验：

```bash
node -e '
const fs = require("fs"), vm = require("vm");
const file = "data/cities.js";
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
const c = ctx.window.GEO_CITIES;
if (!c || !c.meta || !Array.isArray(c.rows)) throw new Error("结构缺失");
const want = ["name","zh","lat","lon","cc","adm1","pop"];
if (JSON.stringify(c.fields) !== JSON.stringify(want)) throw new Error("fields 不符: " + JSON.stringify(c.fields));
const bad = [];
for (let i = 0; i < c.rows.length; i++) {
  const r = c.rows[i];
  if (!Array.isArray(r) || r.length !== 7) { bad.push(i + ":len"); continue; }
  const [name, zh, lat, lon, cc, adm1, pop] = r;
  if (typeof name !== "string" || !name) bad.push(i + ":name");
  if (typeof zh !== "string" || (!zh ? false : !/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(zh))) bad.push(i + ":zh");
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) bad.push(i + ":lat");
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) bad.push(i + ":lon");
  if (!/^[A-Z]{2}$/.test(cc)) bad.push(i + ":cc");
  if (typeof adm1 !== "string") bad.push(i + ":adm1");
  if (!Number.isFinite(pop) || pop < 0) bad.push(i + ":pop");
}
const size = fs.statSync(file).size;
console.log(JSON.stringify({ rows: c.rows.length, bytes: size,
  zhRows: c.rows.filter(r => r[1]).length, cnRows: c.rows.filter(r => r[4] === "CN").length,
  badCount: bad.length, bad: bad.slice(0, 8) }, null, 2));
if (bad.length || c.rows.length < 15000 || c.rows.length > 40000 || size > 2500000) process.exit(1);
'
```

---

## 5. 未验证项 / 风险清单（如实记录）

1. **CORS 头全部未测**：web_fetch 不返回响应头。Open-Meteo（archive、Climate、Geocoding）、NASA POWER、
   Photon、BigDataCloud、Nominatim 都需要在目标浏览器/WebView 中实际 fetch 一次确认；若被 CORS 拦截，
   气候首选/备选要按上表切换或改用同源代理（本组无法验证）。
2. **wall-clock 耗时全部未测**：只记录了服务端计算时间（Open-Meteo `generationtime_ms`、NASA `times.data/process`）。
   规范里 Open-Meteo 1991–2020 daily「约 15 秒」和 10 年 2015–2024 的耗时**本次未复现**；
   Open-Meteo archive 30 年 daily 本次未直接测试（Climate API 30 年 daily 返回了 `generationtime_ms:53.924`）。
3. **Open-Meteo archive monthly 参数不可用**：本次只测了 `monthly=temperature_2m_mean,precipitation_sum`、
   `monthly=temperature_2m_mean,precipitation`、`monthly=temperature_2m_mean`；不排除其它变量名或未来版本可用。
4. **Open-Meteo 年降水量未计算**：日值接口没有合计字段，web_fetch 不能执行求和；
   给出的 1285.5 / 460.6 / 2367.5 mm 来自 NASA POWER climatology 月值换算（2001–2025），不是 Open-Meteo 数据。
5. **NASA POWER**：climatology 当前基准期为 **2001–2025**，不是规范目标的 1991–2020，且基准期可能随服务端更新而变化；
   monthly 端点 1991–2020 的 30 年聚合结果本次未实际计算（只验证了 HTTP 200 与结构），CORS/配额未测；
   缺测 `-999` 与单位换算见 §2.4。`monthly` 响应中的 `YYYY13` 键不要求和，它不是年总降水。
6. **地理编码**：Open-Meteo `沙河市` 带后缀无结果、`沙河` 第 5 条才是河北沙河、`Shahe` 前 3 条不含河北沙河——
   中文地名必须做后缀归一化 + `count=10` + 人工消歧，不能假设第一条一定正确；
   Open-Meteo `language=zh` 对英文查询返回中文名只在 Shanghai 上验证过，不保证所有地名都有中文；
   Photon `lang=zh` 不支持（400），其他语言仅 `default, de, en, fr`；
   Photon 结果名多为英文；BigDataCloud 反向中文含繁体；BigDataCloud 正向 403、配额未知；
   Nominatim 本网络两次 `fetch failed`，未验证连通性与超时。以上接口的 CORS、耗时均未测。
7. **World Bank**：本网络 `language=zh` / `date` / `mrv` / `source=2` / 批量（含分号多国、`country/all/indicator`）均 502；
   这些现象与网络/UA 有关，换环境可能不同。脚本尚未执行，实际耗时（3255 个请求）、被限流概率、
   最终文件大小与国家数均为预期而非实测。若 lead 运行后某指标仍大量失败，请查看脚本摘要与错误样例，
   并考虑降低 `--workers`、增大 `--request-delay` 或重跑（幂等）。REST Countries v5 需 API key，未采用。
8. **GeoNames**：脚本尚未执行；cities1000/cities5000/cities15000 的实际下载大小、行数、中文覆盖率、
   覆盖中国所有地级市/县级市/常见县镇的程度、最终行数（15,000–40,000）与是否超 2.5 MB 字节上限，
   都需 lead 运行后以脚本打印的统计和 Node 校验为准。`admin1CodesASCII.txt` 为英文名，中国用内置 31 省映射；
   若需要其它国家的中文一级行政区名，本脚本未提供。`meta.source` 需保留 CC BY 4.0 署名（页面也需显示 GeoNames 来源）。