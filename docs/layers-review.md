# 图层配置复核（底图替换与时间配置）

> **后续处理**：本报告复核项已在收尾阶段处理——注记层 `zIndex` 调为 6（不遮挡专题层）、地图 `maxZoom` 按规范设为 18、底图新增 `labelUrl` 并同步到 `docs/spec.md` 与 `scripts/verify_layers.py`；最终验证见 `docs/layers-check.json`。

复核日期：2026-12-19  
复核范围：只读 `data/layers.js`、`assets/app.js`、`docs/layers-report.md` 及相关文档；未修改数据或代码（本文件除外）。  
方法：用 `web_fetch` 抽查 Esri/GIBS 真实瓦片、读取 Esri MapServer 元数据；另只读检查 `/tmp/layers-check.json`。本会话无 bash，**没有执行 curl，因此本文不含新的 HTTP 状态码/字节数测量**。

## 结论摘要

- 22 个 overlay 的时间配置 **全部通过**：17 个非静态层的 `defaultTime` 均在 `timeRange` 闭区间内（15 个等于结束日，`cloud-cover` 与 `truecolor` 早于结束日 1 天）；5 个静态层均为 `defaultTime: "default"`、无 `timeRange`。
- 底图替换已在 `data/layers.js:12–44` 完成，`street`/`light` 已改为 Esri World Street Map / World Light Gray Base（`light` 带 `labelUrl`），`satellite`/`topo` URL 保持原样。
- **剩余问题**：① `light` 的 label 瓦片 zIndex=2，低于专题层 zIndex=5，专题层开启时地名注记会被压在下面；② `satellite` 与 `topo` 的 attribution 仍是旧的 Esri 数据提供方名单；③ `labelUrl` 不在 spec 契约中，验证脚本也不检查/不测 label 瓦片；④ 地图 `maxZoom` 固定 12，与 spec 的 18 不一致，底图 `maxZoom: 19` 实际只作为 `maxNativeZoom`；⑤ `docs/layers-report.md` 多处仍是 CARTO 旧底图和旧日期，且其中“待复测”未反映已有的一次 curl 结果（见 §4）。
- `docs/layers-report.md` 的 **22 层数量、5 个静态层、各层 layer/tms/ext 和 timeRange/defaultTime（除 cloud-cover、truecolor）仍与当前 data 一致**；过期内容集中在底图章节、两条默认日期和验证状态。

## 1. 底图核对

| id | 当前 URL / labelUrl | maxZoom | 本次抽查（`z=1,y=0,x=1`） | attribution 核对 |
|---|---|---|---|---|
| street | `.../World_Street_Map/MapServer/tile/{z}/{y}/{x}` | 19 | 图片响应 `image/jpeg` | 与 Esri 当前 `copyrightText` 一致；服务标注 mature support |
| satellite | `.../World_Imagery/MapServer/tile/{z}/{y}/{x}` | 19 | 既有记录为 `image/jpeg` | **过时**：Esri 当前写 `Vantor`，文件仍写 `Maxar` |
| topo | `.../World_Topo_Map/MapServer/tile/{z}/{y}/{x}` | 19 | 既有记录为 `image/jpeg` | **过时**：文件写 `DeLorme, NAVTEQ, … TomTom`；Esri 当前名单已不同；服务标注 mature support |
| light | `.../Canvas/World_Light_Gray_Base/...`，`labelUrl` 为 `.../World_Light_Gray_Reference/...` | 19 | base `image/jpeg`；label `image/png` | base 与 Esri 当前 `copyrightText` 一致；label 层 attribution 为空，避免重复署名；两个服务均标注 mature support |

Esri REST 元数据（`?f=json`，本次均 HTTP 200）当前值：

- World_Imagery `copyrightText`：`Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community`。
- World_Topo_Map `copyrightText`：`Sources: Esri, HERE, Garmin, Intermap, increment P Corp., GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), (c) OpenStreetMap contributors, and the GIS User Community`。
- World_Street_Map 与 World_Light_Gray_Base/Reference 的名单与当前 attribution 基本一致（`Tiles © Esri —` 前缀为站点补充格式）。

建议（不满足“只读”要求，本次不改）：

- `satellite` 的 `Maxar` 改为 `Vantor`（`data/layers.js:26`）。
- `topo` 的署名改用上面的 Esri 当前名单（`data/layers.js:34`）。
- World_Street_Map / World_Topo_Map / Light Gray 均标为 mature support、不再更新。这是既有选型的事实，不是 URL 失效；若要求底图长期更新，需要在后续选型中考虑。

### maxZoom

- 4 个底图的 `maxZoom` 现为 19；`assets/app.js:2090–2105` 把它传给 Leaflet 的 `maxNativeZoom`，同时地图 `L.map` 的 `maxZoom` 固定为 12（`assets/app.js:2075–2081`）。因此当前 UI **最高只能到 12 级**，底图的 19 与 spec 第 132 行“UI 会把图层放大显示（maxZoom 18）”不一致；若地图上限就是 12，应同步修正 spec 文案。
- Light Gray 数据覆盖为全球 L0–13、选定区域 L14–16；写 `maxZoom: 19` 在当前 12 级上限下无影响，但若以后放开地图缩放，会在 17–19 级出现空瓦片/过度放大。建议降为 16，或在契约中说明 `maxZoom` 实际是 `maxNativeZoom` 的语义。
- 底图 `maxZoom: 19` 与 Esri 服务的 LOD 列表（到 23）不冲突；没有在该字段发现运行时错误。

## 2. labelUrl 与 zIndex 在 app.js 中的使用

已实现部分（逻辑本身可用）：

- `labelUrl` 仅在 `assets/app.js:2098` 读取；`sanitizeBaseUrl`（`assets/app.js:860–862`）会处理 `{r}`/`{s}`，Esri URL 不含这些占位符，模板能正常生成 z/y/x URL。
- label 使用单独的 `L.tileLayer`，与 base 放在同一个 `L.layerGroup` 内；切底图时整组移除，label 不会残留。label 的 `attribution` 为空，base 的 attribution 保留，署名不重复（`assets/app.js:2090–2105`）。
- base 与 label 都设 `maxZoom: 12`、`maxNativeZoom: Number(base.maxZoom) || 18`；底图 `maxZoom` 若为 0/缺失才回退 18。此逻辑正常。
- `setBase` 中的 `layer.setZIndex(1)` 对 `L.layerGroup` 是空操作（`assets/app.js:1980` 附近），无害但是死代码；实际 zIndex 由两个子瓦片图层的 1 和 2 生效。

**主要问题（可见层序）**：

- base tileLayer `zIndex: 1`、label `zIndex: 2`（`assets/app.js:2090–2104`），专题 overlay `zIndex: 5`（`assets/app.js:1959–1966`）。这些图层都进入 Leaflet 默认 `tilePane`，同一 pane 内按 z-index 叠放。
- 结果是专题层永远盖在 label 之上。`truecolor` 的 opacity 为 1（`data/layers.js:271`），会 **完全遮住** light 底图的地名和边界注记；其他专题层 opacity 多为 0.65 左右，注记也会明显变暗或被覆盖。`light` 的描述“带地名与边界注记”（`data/layers.js:39`）在叠加专题层时名不副实。
- 这是层序设计问题，不是 `labelUrl` 加载错误。需要产品/lead 决策：若希望注记在专题层之上，可把 label 放到更高 zIndex（如 6）或独立 pane，并相应把专题层放 4；若希望专题层优先，则应修改 `light` 的描述和底图说明，避免承诺“带注记”。仅从当前实现无法判断原意图，因此列为待确认项。
- 验证脚本 `scripts/verify_layers.py` 只验证 base 的 `id/name/desc/url/attribution/maxZoom`（206–237 行），不要求 `labelUrl`，联网也只测 `base_tile_url(base)`（129–141 行），不测 label 瓦片；`docs/spec.md` 的 bases 契约也没有 `labelUrl` 字段。建议扩展 spec、脚本和报告（否则未来改坏 label URL 不会被发现）。

## 3. 22 个 overlay 的 defaultTime 核对

17 个非静态层全部在 `[timeRange[0], timeRange[1]]` 内：

| id | defaultTime | timeRange | 结论 |
|---|---|---|---|
| air-temp | 2026-10-01 | 1980-01-01 ~ 2026-10-01 | 在区间端点 |
| precip | 2026-10-01 | 1980-01-01 ~ 2026-10-01 | 在区间端点 |
| precip-daily | 2026-12-17 | 2000-06-01 ~ 2026-12-17 | 在区间端点 |
| aerosol | 2026-10-01 | 1980-01-01 ~ 2026-10-01 | 在区间端点 |
| co2 | 2026-07-28 | 2014-09-06 ~ 2026-07-28 | 在区间端点 |
| cloud-cover | 2026-12-01 | 2000-02-24 ~ 2026-12-02 | 在区间内，距结束 1 天（已由 12-02 调整） |
| ndvi | 2026-11-01 | 2000-03-01 ~ 2026-11-01 | 在区间端点 |
| truecolor | 2026-12-18 | 2018-01-05 ~ 2026-12-19 | 在区间内，距结束 1 天（已由 12-19 调整） |
| land-surface-temp | 2026-11-01 | 2000-03-01 ~ 2026-11-01 | 在区间端点 |
| snow-cover | 2026-11-01 | 2000-03-01 ~ 2026-11-01 | 在区间端点 |
| land-cover | 2024-01-01 | 2001-01-01 ~ 2024-01-01 | 在区间端点（年度产品按 month 建模） |
| soil-moisture | 2026-12-16 | 2015-03-31 ~ 2026-12-16 | 在区间端点 |
| sst | 2026-12-17 | 2002-06-01 ~ 2026-12-17 | 在区间端点 |
| sea-ice | 2026-12-17 | 2002-06-01 ~ 2026-12-17 | 在区间端点 |
| sea-salinity | 2026-09-01 | 2015-04-01 ~ 2026-09-01 | 在区间端点 |
| chlorophyll | 2026-12-18 | 2024-02-25 ~ 2026-12-18 | 在区间端点 |
| flood | 2026-12-16 | 2021-01-01 ~ 2026-12-16 | 在区间端点 |

5 个静态层（`built-up`、`shaded-relief`、`night-lights`、`population`、`drought`）均为 `timeKind: "static"`、`defaultTime: "default"`、无 `timeRange`，与当前契约一致。

补充：本次 `web_fetch` 抽查 cloud-cover 2026-12-01 与 2026-12-02、truecolor 2026-12-18 与 2026-12-19 的瓦片，均返回图片（分别是 `image/png` 和 `image/jpeg`）。这只证明当时可访问，**不能替代 curl 的 HTTP 状态和字节数验证**（见 §4）。

## 4. docs/layers-report.md 与已有验证结果

### 4.1 `/tmp/layers-check.json`（旧运行，必须注意）

仓库内未找到新的检查结果文件；`/tmp/layers-check.json` 是唯一找到的结果，但它的 URL 仍是**旧配置**：底图是 CARTO `basemaps.cartocdn.com/...`；cloud-cover 用 2026-12-02；truecolor 用 2026-12-19。因此它不能证明当前配置通过。该文件内容：

- `structure_ok: true`、`caps_ok: true`；
- 22 个 overlay 中 20 个 curl 通过，`usgs-quakes` HTTP 200、46 条 features，17 个 Domain 首尾检查全部通过；
- **失败/异常两项**：`cloud-cover` 为 `HTTP 200, content-type=image/png, bytes=934`（低于任务要求的 >1000）；`truecolor` 为 `HTTP 502, content-type=text/html, bytes=122`。
- 这两项正好是后来被改成 2026-12-01 / 2026-12-18 的层。旧失败结果说明：**defaultTime 落在 capabilities 时间域内不等于该日瓦片一定可用**，修改日期后仍需重新 curl 验证。
- 旧结果的底图部分也仍是 CARTO，不能证明新的 Esri street/light（尤其 label）或新 attribution 通过。

### 4.2 具体过时项

| 报告位置 | 现状（过时/不完整） | 建议 |
|---|---|---|
| 第 10 行 | 4 个底图仍写 CARTO Voyager、CARTO light | 改为 Esri World Street Map、World Imagery、World Topo Map、World Light Gray Base（+ Reference label） |
| 第 12 行、第 232 行 | “本会话无法 curl，待 lead 复测”；未吸收 §4.1 的旧 curl 结果 | 说明已有一次针对旧配置的 curl（含 2 项失败），并注明当前配置的新复测是否完成 |
| 第 40–45 行底图表 | street/light 仍是 CARTO URL、maxZoom 20；light 未体现 label | 更新 URL/名称/字节状态；增加 labelUrl 与 Reference 测试行；maxZoom 改为 19 |
| 第 49–51 行 | “最终保留 CARTO light”、CARTO `{s}` 讨论；把 Esri Light Gray 当“备选” | 按当前选型改写；历史失败可移到附录，不再作为当前结论 |
| 第 90–94 行 cloud-cover | 测试 URL 和 defaultTime 仍为 2026-12-02 | 改为 2026-12-01 并补新 curl 结果；timeRange 结束日仍是 2026-12-02 |
| 第 98–102 行 truecolor | 测试 URL 和 defaultTime 仍为 2026-12-19 | 改为 2026-12-18 并补新 curl 结果；timeRange 结束日仍是 2026-12-19 |
| 第 214–215 行失败备选表 | CARTO 子域/OSM/OpenTopoMap 的旧结论放在现行表内 | 标为历史备选或移出当前结论；当前底图已是 Esri |
| 第 236 行限制 5 | 仍围绕 CARTO 无子域的选择 | 删除或改为对 Esri 服务（mature support / attribution / label 层序）的说明 |
| 第 25–36 行 | 底图“图例色标”表述不准确；底图没有色标 | 改为署名/图例说明，避免“底图图例” |
| 全文“待 lead 复测” | 对旧日期/旧底图已不再准确；当前新配置尚未有记录 | 由 lead 决定：重跑后回填真实状态/字节数，或明确标注“仅有旧配置结果” |

第 22 层 layer/tms/ext、timeRange 首尾、静态层约定、features 和第 25–35 行的 capabilities 说明，除上述两处日期及底图章节外仍然与当前 data 一致。

## 5. 其他相关文档（建议同步）

这些不在本次允许修改范围内，但会与当前配置矛盾：

- `README.md:25–29` 四底图仍列 CARTO Voyager/CARTO Light；`README.md:96` 署名仍写 CARTO。
- `docs/data-sources.md:27,33–41` 仍写 CARTO street/light 与旧 Esri 署名。
- `docs/process-log.md:29` 的底图列表仍是 CARTO（第 31 行引用本报告/验证脚本）。
- `docs/deploy.md:25` 仍要求核对 CARTO 署名。
- `docs/spec.md:129` 仍规定街道 = CARTO Voyager/OSM、极简 = CARTO light；当前实现已偏离，需 lead 决定“更新 spec”还是“回退底图”。同时 spec 的 bases 契约应补 `labelUrl`（如果保留）。
- `scripts/verify_layers.py`：未校验/未实测 `labelUrl`，也不会发现 label 的层序问题；建议在 spec 更新后同步扩展。

## 6. 剩余问题（按优先级）

1. **高**：`light` 的 label 被 zIndex=5 的专题层覆盖（§2）。需确认注记是否应在专题层之上；若是，修正层序并加验证。
2. **高**：`satellite`/`topo` attribution 过时（Maxar→Vantor；Topo 提供方名单变更），涉及署名准确性和许可展示（§1）。
3. **中**：当前配置没有新的 curl 验证记录；`/tmp/layers-check.json` 是旧配置且含两项失败。修改 cloud-cover/truecolor 默认日期后应重新跑全套验证，尤其是 cloud-cover 的字节数 >1000 和 truecolor 的 HTTP 200（§4）。
4. **中**：`docs/layers-report.md` 与 README/data-sources/process-log/deploy 的 CARTO 旧信息；以及 spec 的基名/`labelUrl` 契约（§4、§5）。
5. **中**：`labelUrl` 未纳入契约与验证脚本，标签瓦片没有网络检查（§2）。
6. **低**：地图 `maxZoom` 12 与 spec 的 18 不一致；base `maxZoom` 只是 `maxNativeZoom`，Light Gray 的 19 高于其 16 级有效覆盖（§1）。
7. **低**：`setBase` 对 group 调用 `setZIndex` 无效；Street/Topo/Light Gray 为 mature support（内容不再更新）。

## 7. 复测建议

```bash
cd /path/to/geo-atlas
node --version
python3 scripts/verify_layers.py --json /tmp/layers-check.json
```

建议在脚本/报告层面补上：

- 新配置的整跑结果（记录运行时间、当前 git commit/文件修改时间；22 个 overlay、4 个底图、USGS）；
- 单独测 `light` 的 `labelUrl` 瓦片；
- 新 defaultTime 对应的 cloud-cover（期望 HTTP 200、image/png、>1000 字节）和 truecolor（期望 HTTP 200、image/jpeg、>1000 字节）；
- 验证 label 与 overlay 的可见层序（至少人工/截图确认），并据此更新 `light` 的描述或 app 层序。

（本文件只做复核记录，未改 data/app/报告；上述“建议”均待 lead 授权后由相应当事人执行。）
