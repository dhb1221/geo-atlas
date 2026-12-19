# data/samples 说明

本目录保存 2026-12-19 数据接口组用 web_fetch 拿到的原始响应样例（外部数据，仅作事实记录与字段参考）。
每个文件都是对应 URL 的响应体原文（JSON 原样重排）；除下面注明的截断/补充外未做修改。

| 文件 | 来源 URL | 说明 |
| --- | --- | --- |
| `nasa-power-climatology-shanghai.json` | `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=121.47&latitude=31.23&format=JSON` | 上海；基准期 2001-01–2025-12（`header.range`） |
| `nasa-power-climatology-lhasa.json` | `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=91.1&latitude=29.65&format=JSON` | 拉萨 |
| `nasa-power-climatology-singapore.json` | `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=RE&longitude=103.82&latitude=1.35&format=JSON` | 新加坡 |
| `open-meteo-geocoding-shanghai.json` | `https://geocoding-api.open-meteo.com/v1/search?name=Shanghai&count=3&language=zh&format=json` | 3 条结果，首条为上海（中文）；`generationtime_ms` 每次会变 |
| `open-meteo-geocoding-shahe-empty.json` | `https://geocoding-api.open-meteo.com/v1/search?name=沙河市&count=3&language=zh&format=json` | **无 results**，只有 `generationtime_ms`；中文带「市」后缀查不到 |
| `open-meteo-archive-monthly-error.json` | `https://archive-api.open-meteo.com/v1/archive?latitude=31.23&longitude=121.47&start_date=2024-01-01&end_date=2024-12-31&monthly=temperature_2m_mean,precipitation_sum&timezone=auto` | HTTP 400 的错误体；1991–2020 的同一请求返回同样错误 |
| `photon-search-shanghai.json` | `https://photon.komoot.io/api/?q=上海&limit=5` | 5 条 GeoJSON；注意 `lang=zh` 会 400（见下） |
| `photon-search-shahe-city.json` | `https://photon.komoot.io/api/?q=沙河市&limit=3` | 首条即河北邢台 Shahe（English name） |
| `photon-lang-zh-error.json` | `https://photon.komoot.io/api/?q=上海&lang=zh&limit=5` | HTTP 400 的错误体 |
| `photon-reverse-shanghai.json` | `https://photon.komoot.io/reverse?lon=121.47&lat=31.23&limit=3` | 取回 2 条；以英文为主 |
| `bigdatacloud-reverse-shanghai-zh.json` | `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=31.23&longitude=121.47&localityLanguage=zh` | 中文；`locality` 为繁体「黃浦區」 |

未保存的样例：
- NASA POWER monthly `start=1991&end=2020` 响应体较大（30 年 × 13 键 × 2 参数），本次只验证结构与 HTTP 200，
  没有逐字保存；结构见 `docs/api-notes.md` §2.3。
- Open-Meteo archive 2024 日值响应很长（366 天），只验证字段；没有保存。
- Open-Meteo Climate API 30 年日值响应极大，没有保存。
- Photon `q=沙河市&limit=5` 的早期响应（5 条）没有单独保存；本目录保存的是后来 `limit=3` 的响应。

`generationtime_ms`、`times.data/process` 等是服务端每次请求动态返回的时间字段，重放时数值会变化。
