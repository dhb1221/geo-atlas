# 地图目录质检报告（data/catalog.js）

> **后续处理**：本报告基于 337 条快照；指出的 3 个缺项已补入（中国气候类型图、中国人口分布图（胡焕庸线）、中国四大地理区域图），最终 `data/catalog.js` 为 340 条；sources 共修订 23 行。最终状态以 `data/catalog.js` 与 `README.md` 为准。

- 质检日期：2026-12-19
- 质检对象：`data/catalog.js`（只读），共 337 条
- 参考契约：`docs/spec.md` 的 `data/catalog.js` 契约与地图词表
- 范围：静态检查重复 id/名称、必填字段、desc/read 长度、sources/tags、tier 合法性、子类齐全、live 值、错位/重名，以及高中地理惯例与常见世界地图的缺项
- 结论摘要：**未发现 P0 阻断项**；发现 P1 级 `sources` 规范性问题（17 行把制图工具/软件写进 sources）和若干泛化 sources；有 3 项较明显的高中/世界地图缺项建议。**未修改 data/ 或代码**。

> 环境限制：本机沙箱不可用，无法启动 bash/node，本轮未能执行 `node` 运行时 eval 校验。下面“已通过”指用 grep/read 做的静态核对；“待复核”项需要由 lead 用文末命令跑一次。该验证缺口本身属于流程风险，不是数据缺陷。

## 一、检查结果总表

| 项目 | 结果 | 依据/说明 |
|---|---|---|
| 加载/eval | **待复核** | 无 node 环境；文件结构、末条无尾逗号已静态确认 |
| 总数 | 337（meta.total=337，一致） | 32 个分节标题括号数字求和：134+132+51+20=337 |
| 类别数量 | 自然 134 / 人文 132 / 技术 51 / 综合 20 | 逐节标题行号差减 1 核对，与 lead 提供一致 |
| 子类数量 | 32 个，每个 ≥4 条（最少为“行为感知”4 条） | 分节标题计数与文件注释一致 |
| tier 1 数量 | 35 条（30–38 合规） | grep `tier: 1,` 命中 35 行 |
| spec 点名 tier1 的 30 条 | **全部存在** | 见第五节映射 |
| tier 2 / tier 3 | 149 / 153（待独立复核） | tier1=35 已核对；149/153 为 lead 统计，本环境未独立计数 |
| tier 合法性 | 合法（仅 1/2/3） | grep 非法 tier 值无匹配 |
| id / 名称唯一性 | 抽样未发现重复；**全量待 node 复核** | 32 节抽查 + 人工对照；已知历史重名“航空图”已处理（交通类改“航空运输图” L210，专用图保留“航空图” L349） |
| 必填字段 | 抽样齐全；`live:null` 全量 337/337 | grep `live: null,` 命中 337 行（工具仅截断显示前 250 行） |
| desc / read 长度 | desc ≤48、read ≤75，无超长 | grep `desc: "[^"]{49,}"`、`read: "[^"]{76,}"` 无匹配 |
| sources / tags 数量 | 无 >3、无空值 | grep 空值/>3 项无匹配 |
| cat / sub 合法性 | 抽样均合法，与分节一致 | 32 个合法子类标题齐全；全量逐条比对待 node |
| levels 合法性/顺序 | 抽样均为 背景/市/镇/村/块 子集且顺序正确 | 静态抽读；全量待 node 校验 |
| 文件语法/尾逗号 | 末条 wall-map（L377）无尾逗号；`]`、`};` 正常收尾 | 待 node 实际 eval |

## 二、P0（阻断发布）

无。

说明：未发现重复 id/名称、缺字段、非法 tier/levels、live 非空等会阻断加载或违背硬契约的问题。前提是 lead 用文末 Node 命令复核通过。

## 三、P1（建议本轮修正或明确决策）

### P1-1 sources 写成制图工具/软件，不符合“具体数据源/机构/地图名”

共 17 行。其中 10 行的 sources 全部是工具/软件、没有任何数据源；其余 7 行为工具与数据源混列（至少还保留了一个可用来源）：

| 行号 | id | sources |
|---|---|---|
| L302 | map-projection-map | Cartopy, d3-geo（全工具） |
| L309 | gis-layer-map | QGIS, ArcGIS（全工具） |
| L310 | overlay-analysis-map | QGIS, ArcGIS（全工具） |
| L311 | buffer-analysis-map | QGIS, GeoPandas（全工具） |
| L312 | network-analysis-map | QGIS, OSMnx（全工具） |
| L313 | spatial-interpolation-map | QGIS, GDAL（全工具） |
| L315 | choropleth-map | QGIS, 中国统计年鉴（混列） |
| L316 | dot-density-map | QGIS, Census 数据（混列，且“Census 数据”泛化） |
| L317 | proportional-symbol-map | QGIS, d3（全工具） |
| L318 | pie-chart-map | QGIS, Excel（全工具） |
| L319 | bar-chart-map | QGIS, Datawrapper（全工具） |
| L320 | rose-diagram-map | QGIS, 气象资料（混列） |
| L322 | isopleth-map | 气象局, QGIS（混列） |
| L323 | cartogram | go-cart.io, World Bank（混列） |
| L325 | small-multiple-map | QGIS, Datawrapper（全工具） |
| L328 | remote-sensing-image | Sentinel Hub, USGS EarthExplorer（平台/目录，可接受但非“数据产品”本身） |
| L334 | image-map | Sentinel Hub, Google Earth Engine（平台） |

建议：保留工具名到 tags 或说明文字；sources 换成具体数据集/机构/地图名，例如：
- L309 GIS 图层：`OSM PBF`、`中国国土空间基础信息平台` 或 `Natural Earth`；
- L310/L311/L313 等分析类：写输入数据源（如 `WorldPop`、`ESA WorldCover`、`中国第三次国土调查`），不要写处理软件；
- L315：`中国统计年鉴` + `China Statistical Yearbook` 保留；L323 保留 `World Bank`；L328/L334 可写 `Landsat 8/9`、`Sentinel-2`、`USGS EarthExplorer`。

### P1-2 部分 sources 泛化或同义反复

已确认的例子（非穷尽）：

| 行号 | name | 问题来源 |
|---|---|---|
| L344 | 地下管线图 | “管线普查”“地方城建部门”泛化 |
| L348 | 工程图 | “CAD/GIS 图纸”“地方测绘”泛化 |
| L350 | 旅游图 | “文旅部门”泛化 |
| L351 | 邮政编码图 | “邮政局”泛化 |
| L352 | 普查小区图 | “人口普查区划”泛化 |
| L353 | 公用设施图 | “地方市政部门”泛化 |
| L375 | 专题地图集 | “专题图集”同义反复 |
| L377 | 教学挂图 | “教学挂图”同义反复 |

建议替换为具体机构全称、标准或公开数据集，例如 `住房和城乡建设部城市建设统计年鉴`、`教育部教育统计数据`、`国家邮政局邮编库`、`应急管理部`、`中国地图出版社《中华人民共和国地图集》` 等；确实没有公开数据源时，用“纸本/主管部门”但要写清具体单位名。

### P1-3 高中地理惯例与常见世界地图缺项

现状：已有世界地形图、世界气候类型图、世界政区图、世界时区图、世界贸易流地图、全球可持续发展目标图、北极/南极图等；但缺下列**世界尺度的独立条目**（通用图名不能完全替代“世界/中国”专题地图）：

**A. 优先（中学教材直接对应，建议在 3 个空位中优先安排或替换低价值 tier3）**
1. **中国四大地理区域图**（南方/北方/西北/青藏地区）：初高中高频，`综合·中国与区域`，建议 tier2，levels 背景/市/镇。
2. **中国人口分布图（胡焕庸线）**：黑河—腾冲线是经典考点；当前只有通用“人口密度图”（L154），建议 `人文地理·人口` 或 `综合·中国与区域`，tier2。
3. **中国气候类型图**：当前只有通用“气候类型图”（L46），高中常用中国气候类型分布；建议 `自然地理·气候气象`，tier2。
4. **世界自然带图**：当前“自然带图”（L111）为通用图，缺世界尺度；tier2。
5. **世界洋流图**：当前“洋流图”（L84）为通用图，缺世界尺度；tier2。

**B. 常见世界专题地图补充候选（可选）**
- 世界人口分布图
- 世界农业地域类型图 / 世界工业分布图 / 世界交通图
- 世界语言分布图、世界宗教分布图（当前只有通用“文化区图”）
- 世界主要渔场图（当前“渔业分布图”为通用图）
- 世界主要航线图 / 世界主要港口图
- 中国水资源分布图（或中国干湿地区图）、中国主要山脉/地形区图；后者已被“中国地形图”（L29）部分覆盖，建议合并而非新增
- 中国主要农业区/工业基地/铁路干线图：通用农业地域类型（L183）、工业基地、铁路线路已覆盖，不建议再增同义条目

**C. 不建议新增（已有覆盖，避免同义重复）**
- 世界板块构造图（“板块构造图” L14 即全球图）
- 世界地震带/火山带图（L15/L16 为全球图）
- 世界地形图（L28 已有）
- 世界气候类型图（L47 已有）
- 世界时区图（L358 已有）
- 中国地形图（L29 已有）、中国政区图（L364 已有）

> 注意：目前总数 337，距契约上限 340 只有 3 个名额。建议先补 A 组的 3 条（中国四大地理区域图、中国人口分布图、中国气候类型图），其余通过替换低价值 tier3（如邮政编码图、普查小区图等）或合并实现，总数保持在 280–340。

### P1-4 验证缺口

- 本轮无法运行 `node`，以下未做全量程序化验证：全量 id/name 唯一、所有条目字段齐全且类型正确、levels 顺序、cat/sub 逐项匹配、JS 语法可加载。需要在合并/发布前跑一次文末命令。
- tier2=149 / tier3=153 未独立计数（只验证了 tier1=35 和总数 337）。

## 四、P2（可接受，建议后续润色）

1. **desc/read 偏短（37 条）**：长度合法，但部分读法信息量偏薄（如 `parcel-map` 的 read “看界址点、面积与四至。”）。涉及条目（行号）：
   - 60 sunshine-map、62 satellite-cloud-map、71 watershed-divide-map、86 sea-salinity-map、88 sea-ice-map、95 coastal-zone-map、104 soil-ph-map、159 sex-ratio-map、257 healthcare-facility-map、262 public-service-map、265 community-map、271 historical-land-use-map、273 antique-map、285 three-zones-three-lines-map、287 construction-detailed-plan-map、289 rural-revitalization-plan-map、296 supply-chain-risk-map、315 choropleth-map、317 proportional-symbol-map、319 bar-chart-map、320 rose-diagram-map、322 isopleth-map、323 cartogram、325 small-multiple-map、333 parcel-map、334 image-map、335 street-view-map、340 3d-building-map、341 reality-3d-map、343 building-outline-map、345 indoor-map、353 utility-map、358 world-time-zone-map、360 sdg-map、367 yangtze-economic-belt-map、369 yangtze-delta-map、375 thematic-atlas。
   - 建议：read 至少补上“看什么→说明什么/如何判断”，desc 补足表达方式或范围。
2. **tier1 中有 5 条超出 spec 点名名单**：地质图（L10）、等温线图（L50）、等压线图（L54）、天气图（L61）、土地覆被图（L142）。等温线/等压线/天气图属高中高频，合理；**地质图**是专业门槛较高的图种，作为“高频核心”略勉强，建议考虑降 tier2（不影响 tier1 30–38 合规）。
3. **近义条目复核**：
   - 人口金字塔（L157）与人口年龄结构图（L158）：前者为年龄—性别条形图，后者为区域三类年龄组比重类型图，表达不同、可保留；若追求严格去重可在 read 中强化区别。
   - 人口密度图（L154）与人口分布图（L155）、土地利用图（L141）与土地覆被图（L142）：分别偏密度/分布、利用/覆被，语义可区分，保留即可。
4. **命名小问题**：“土壤 pH 图”“GIS 图层”中英文间空格风格不统一，不影响使用。
5. **“人类地理”**：任务消息中的“人类地理”应为“人文地理”，目录中实际类别正确（人文地理 132 条）。

## 五、tier1 核对清单（35 条）

spec 点名 30 条全部在列（括号为行号）：
等高线地形图(25)、地形剖面图(26)、分层设色地形图(27)、世界地形图(28)、中国地形图(29)、气候类型图(46)、世界气候类型图(47)、气温分布图(49)、降水量分布图(52)、季风图(56)、气压带风带图(57)、洋流图(84)、自然带图(111)、板块构造图(14)、地震带图(15)、火山分布图(16)、水系图(69)、流域图(70)、世界政区图(356)、中国政区图(364)、人口密度图(154)、人口金字塔(157)、农业地域类型图(183)、工业分布图(195)、交通分布图(205)、城市功能区图(166)、土地利用图(141)、遥感影像(328)、GIS 图层(309)、夜间灯光图(180)。

额外 5 条：地质图(10)、等温线图(50)、等压线图(54)、天气图(61)、土地覆被图(142)。

## 六、32 个子类数量

自然地理（134）：地质地球 14、地形地貌 20、气候气象 22、水文 14、海洋 16、土壤 8、植被生态 11、冰冻圈 7、自然灾害 10、资源环境 12。
人文地理（132）：人口 11、聚落城市 16、农业 11、工业 9、交通 13、商业服务 7、旅游 8、文化 8、政治 10、社会 10、历史地理 7、行为感知 4、规划区域 12、新兴人文 6。
技术形式（51）：地图类型与投影 14、统计制图 12、遥感与测绘 10、三维与新兴 8、专用地图 7。
综合（20）：世界与全球 7、中国与区域 7、图集与教学 6。

每子类 ≥4 条，达标。

## 七、建议的 Node 复核命令

```bash
cd /path/to/geo-atlas && node -e '
global.window = {};
eval(require("fs").readFileSync("data/catalog.js", "utf8"));
const c = window.GEO_CATALOG, items = c.items;
const cats = ["自然地理","人文地理","技术形式","综合"];
const subs = ["地质地球","地形地貌","气候气象","水文","海洋","土壤","植被生态","冰冻圈","自然灾害","资源环境","人口","聚落城市","农业","工业","交通","商业服务","旅游","文化","政治","社会","历史地理","行为感知","规划区域","新兴人文","地图类型与投影","统计制图","遥感与测绘","三维与新兴","专用地图","世界与全球","中国与区域","图集与教学"];
const lv = ["背景","市","镇","村","块"];
const dup = a => a.filter((v,i,arr) => arr.indexOf(v) !== i);
const idDup = dup(items.map(x => x.id)), nameDup = dup(items.map(x => x.name));
const errs = [];
items.forEach((x,i) => {
  const need = x.id && x.name && x.en && x.cat && x.sub && x.desc && x.read && Array.isArray(x.levels) && x.levels.length && Array.isArray(x.sources) && x.sources.length >= 1 && x.sources.length <= 3 && Array.isArray(x.tags) && x.tags.length >= 1 && x.tags.length <= 3 && x.live === null && [1,2,3].includes(x.tier);
  if (!need) errs.push([i, x.id, "字段"]);
  if (!cats.includes(x.cat)) errs.push([i, x.id, "cat"]);
  if (!subs.includes(x.sub)) errs.push([i, x.id, "sub"]);
  if (!x.levels || x.levels.some(l => !lv.includes(l)) || x.levels.join() !== [...new Set(x.levels)].sort((a,b) => lv.indexOf(a)-lv.indexOf(b)).join()) errs.push([i, x.id, "levels"]);
  if ([...x.desc].length > 48) errs.push([i, x.id, "desc长"]);
  if ([...x.read].length > 75) errs.push([i, x.id, "read长"]);
});
const by = k => items.reduce((m,x) => (m[x[k]] = (m[x[k]] || 0) + 1, m), {});
console.log(JSON.stringify({ total: items.length, metaTotal: c.meta.total, idDup, nameDup, errs, tiers: by("tier"), cats: by("cat"), subs: by("sub") }, null, 2));
const ok = !idDup.length && !nameDup.length && !errs.length && items.length === c.meta.total && subs.every(s => items.filter(x => x.sub === s).length >= 4);
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
'
```

预期关键值：`total=337`、`tiers={"1":35,"2":149,"3":153}`、`cats={"自然地理":134,"人文地理":132,"技术形式":51,"综合":20}`；idDup/nameDup/errs 均为空则 PASS。

## 八、只读声明

本轮仅读取 `data/catalog.js`、`docs/spec.md`，未改动 `data/` 下任何文件、`index.html`、`style.css`、`app.js` 等代码；仅新增本报告 `docs/catalog-review.md`。
