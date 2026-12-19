# 寰宇图志 · 最终数据一致性复核

> **最终状态**：本报告基于 337 条目录快照；最终数据为目录 340 条（135/133/51/21，tier 37/150/153）、城市索引 35,906 条、WDI 15 指标 217 国。`node scripts/validate_data.js` 最终 PASS、ERROR 0、WARN 1（6 个国家 capital 为空）；`python3 scripts/verify_layers.py --json docs/layers-check.json` 全部通过。

> 复核时间：2026-12-19 16:20（Asia/Shanghai）
> 复核对象：`docs/spec.md`、`data/catalog.js`、`data/layers.js`、`data/worldbank.js`、`data/cities.js`、`scripts/validate_data.js`（只读）。
> 方式：静态读取 + 针对性 grep，未做全量手工解析。本子任务无 bash，**未执行任何命令**；校验基线引用 lead 提供的运行结果（`validate_data.js`：ERROR=0、WARN=1，6 个国家 capital 为空），其余结论为本次静态核对。未修改任何数据或代码，只更新本文件。
> 注意：数据和契约在复核期间仍有改动（目录已从 lead 所述 337 变为 340），本记录是快照；发布前请以重新运行的结果为准。

## 1. 结论与当前阻塞项

1. **校验基线可能已过期**：lead 提供的结果对应“目录 337 条”版本；截至 16:11 我读到 `data/catalog.js` 已是 `meta.total=340`、382 行、分节注释合计 340（较上一版多 3 行）。请先重跑 `node scripts/validate_data.js`，确认新增条目仍为 ERROR=0 / WARN=1；若实际条目仍为 337，则脚本会重新报 `meta.total` 不一致。
2. **catalogNames 跨文件断链（本次新发现）**：`data/layers.js` 的 22 个 overlay + 1 个 feature 共 23 组 `catalogNames`（29 个不同名称）。按 `data/catalog.js` 的 `name` 精确匹配，只有 19 个存在；**12 处引用、10 个名称找不到目录条目**（见 §3.2）。`scripts/validate_data.js` 不检查这种存在性（只查数组/非空字符串/overlay ≤4），所以 ERROR=0 不覆盖此风险；`docs/layers-report.md:244` 仍写“catalogNames 只使用实际存在的目录图名”，与当前数据不符。
3. **图层 HTTP 证据未闭环**：`docs/layers-report.md` 说明当前配置（4 个 Esri 底图含 labelUrl、cloud-cover 2026-12-01、truecolor 2026-12-18 等）的 HTTP 状态码与字节数（>1000）待 lead 重跑 `scripts/verify_layers.py` 后回填；离线校验替代不了在线瓦片验证。
4. 其余静态可检项在 337 条版本上通过；但 340 条版本、World Bank 是否存在 `null` 值/是否严格为最近 10 年、城市 `cc` 是否都能关联到国家等，仍需 lead 复跑或执行 §4 的额外检查。

## 2. 当前快照

### 2.1 `data/catalog.js`

- 文件 382 行；meta 含 version/updated/total/tiers；`meta.total=340`。分节注释合计：自然地理 **135**、人文地理 **133**、技术形式 **51**、综合 **21**，合计 340；32 个允许子类各有分节且均 ≥4 条。四个分类都在，文件无 `__MORE__`/`__PLACEHOLDER__`。
- 目录总量目标 280–340：现在自称 340，已在**上限**；如实际条目为 340，再加条目就会越界。
- 上述 340 来自 meta 与分节注释，不是本次实际对象计数；lead 给的 337 与它冲突。**真实条目数、唯一性、字段合法性需以重跑脚本为准。**
- 337 条版本在 `validate_data.js` 上已通过（唯一 WARN 是 World Bank capital 空值），意味着当时的 id/name 唯一、必需字段、tier ∈ {1,2,3}、levels 合法且有序、tier1 在 30–38 并含 30 个必备名称、desc/read 长度、sources、子类 ≥4、meta.total 一致性均过。340 条版本需重跑复核。
- **live**：`data/catalog.js` 中未发现任何非 `null` 的 live 值；符合 spec“暂时一律 null”。因此没有可验证的 live 端点引用。
- `data/catalog2.js` 仍存在：`window.GEO_CATALOG`、`meta.total=234`，是旧合并中间产物；脚本与站点未引用（`docs/deploy.md:27`、`docs/process-log.md:102`、`docs/ui-qa-1.md:191` 也列为可清理）。确认无引用后可随发布清理；未纳入本次四文件校验。
- 精确的 tier1/tier2/tier3 当前分布需重跑脚本打印；旧 `docs/catalog-report.md` 的 337 条统计不能直接代表当前 340 条。

### 2.2 `data/layers.js`

- 730 行；**4 个 bases、22 个 overlays、1 个 feature（usgs-quakes）**；overlays 数量已在上限 22。无 `live` 字段（spec 未定义该字段，因此无 live 引用需要校验）。
- 底图已是 4 个 Esri 服务（street/satellite/topo/light），`light` 带 `labelUrl`（`data/layers.js:41`），无 CARTO。最新 `docs/spec.md` 已含 4 个 Esri 与 `labelUrl` 契约，`scripts/verify_layers.py` 也已校验并请求 labelUrl（脚本行 240–249、789–798）；此前“spec 缺 labelUrl”的问题已解决。`assets/app.js` 同样使用 labelUrl。
- 时间：22 个 overlay 中 17 个非静态、5 个静态；当前 defaultTime 与 timeRange：
  - cloud-cover：`timeKind=day`，defaultTime `2026-12-01`（`data/layers.js:206`），timeRange `["2000-02-24","2026-12-02"]`（:208，末端一致）。
  - truecolor：`timeKind=day`，defaultTime `2026-12-18`（:268），timeRange `["2018-01-05","2026-12-19"]`（:270，末端一致）。
  - 所有 defaultTime 均在各自 timeRange 内（337 条版本运行未报时间 WARN；本脚本的越界为 WARN）。month 类型图层的区间端点均为 `YYYY-MM-01`。
- legend：22 个 overlay 均有 `title/unit/note/stops`；337 条版本运行无图例相关 WARN/ERROR（字段非空、stops 3–9、每项 `{v,c,label}`、v 严格递增均由脚本检查）。脚本对 unit 只检查“非空字符串”，不验证物理单位是否正确；当前单位由 `docs/layers-report.md` §6 人工核对（温度 °C、覆盖/密集度 %、人口 人/km²、AOD/NDVI 无量纲、CO₂ ppm 等），这不是硬性自动保证。
- `catalogNames` 存在断链，见 §3.2。每个 overlay 的 id/group/catalogNames 数量会在重跑 `validate_data.js` 时逐行打印。

### 2.3 `data/worldbank.js`

- 单行 JSON；meta.source="World Bank WDI"、updated="2026-12-19"；15 个指标（14 个必需 + `SP.RUR.TOTL.ZS` 可选）；countries 数 ≥180（337 条版本无 country-count WARN，spec 预期约 217）。
- 337 条版本通过国家字段、ISO3 键、iso2 格式、国家引用、指标字段 name/short/unit/year/values、年份整数且严格降序、单国年份数组 ≤10、值为数字或 null 等检查；ERROR=0。
- 唯一 WARN=1 对应 **6 个国家的 capital 为空**（空字符串被脚本视为 WARN 而非 ERROR）。空 capital 名单可用 §4 命令列出。
- 残余风险：脚本不检查 `values` 中是否仍有 `null`（spec 要求缺年份不写入），也不证明每个数组恰好是“最近 10 年”；需要 §4 命令复核。数据已按 lead 说明裁到最近 10 年，脚本只保障 ≤10。
- 未联网核对 World Bank 官方数据/指标元数据，属离线校验边界。

### 2.4 `data/cities.js`

- 单行 JSON；fields 严格等于 `["name","zh","lat","lon","cc","adm1","pop"]`；**35,906 行**（lead 与 `docs/data-sources.md` 数字；本机未逐行计数）；文件无超过 2.5MB 的 WARN。
- 337 条版本基线通过行级检查：每行 7 列、name 非空、zh/adm1 类型、经纬度范围、pop 数字或 null、cc 非空且为两位大写、无完全重复行（否则会另计 WARN，而 WARN=1 只来自 capital）。ERROR=0。
- 残余风险：`cc` 只做格式检查，**未与 `data/worldbank.js` 的 iso2 或 ISO 国家表交叉核对**；是否存在“格式正确但无对应国家/指标”的国家码需 §4 命令确认。另外 `zh` 可空、adm1 英文/中文混用是 spec 允许范围，不影响校验。

## 3. 重点核对

### 3.1 spec ↔ 校验脚本 ↔ 数据

- `docs/spec.md` 的底图章节已更新为四个 Esri 服务并加入 labelUrl 契约（底图 schema 及“图层要求”两处）；数据 `bases` 与 `verify_layers.py` 已对齐。本轮没有发现比数据更新的硬契约缺口。
- `scripts/validate_data.js`（1128 行）自身只校验静态 JSON 结构、枚举、数量与自洽性；**不校验**：URL/GIBS 可达性与 HTTP 状态/字节、`catalogNames` 是否存在、城市 `cc` 是否属于国家表、World Bank 的 `null`/最近 10 年/官方元数据、图例物理单位、catalog 内容质量。前两项不是本次数据新缺陷（HTTP 待 lead 验证），第 2 项是当前实实在在的断链。
- `docs/layers-report.md` 仍是值得同步的旧结论：`:244` 的“catalogNames 只使用实际存在目录图名”已不成立；HTTP 状态与字节数列多处写着“待 lead 复测”。响应 body 的 `web_fetch` 图片可用记录只证明当时请求得到 image 响应，不等同于当前配置的 HTTP 200 / >1000 字节证明。

### 3.2 catalogNames 断链明细（按精确 name 匹配）

共 23 组 catalogNames、29 个不同名称，19 个命中，缺 10 个。缺名出现 12 处（暴雨洪涝图、干旱分布图各出现 2 次）。行号为 16:0x 快照；候选名是目录中当前真实存在的条目，供修名参考，不代表语义一定正确。

| 图层（`data/layers.js` 行） | 缺失的 catalogNames | 目录中可用的精确名（若存在） |
| --- | --- | --- |
| precip-daily（:134） | 暴雨洪涝图 | 无含“暴雨/洪涝”的精确名；可考虑改用 `洪涝风险图` |
| aerosol（:164） | 气溶胶光学厚度图 | 无直接候选；同层已有 `空气质量图` |
| co2（:195） | 二氧化碳浓度图 | 无直接候选（目录无二氧化碳/温室气体/碳循环名） |
| ndvi（:257） | 森林分布图 | `森林资源图`；同层已有 `植被类型图` |
| snow-cover（:345） | 积雪覆盖率图 | `积雪图` |
| soil-moisture（:408） | 干旱分布图 | `干旱风险图`（该层是土壤湿度，语义需负责人确认） |
| shaded-relief（:468） | 地形晕渲图 | `地形起伏度图`、`三维地形图` 等；spec 示例曾用“地形晕渲图” |
| sea-salinity（:562） | 盐度图 | `海水盐度图` |
| chlorophyll（:594） | 赤潮图 | 无直接候选；同层已有 `渔业分布图` |
| flood（:683） | 洪水淹没图、暴雨洪涝图 | 无这两项；可对应 `洪涝风险图`（一项） |
| drought（:713） | 干旱分布图 | `干旱风险图` |

- 上述目录候选名均已在当前 `data/catalog.js` 中核对存在（如 `海水盐度图` :87、`积雪图` :125、`洪涝风险图` :135、`干旱风险图` :136、`森林资源图` :146、`地形起伏度图` :34、`三维地形图` :341）。
- 修法由 lead/负责人选：① 把 `data/layers.js` 的 catalogNames 改成精确存在的目录名；② 或给 `data/catalog.js` 补这些条目（会改动总数/子类配额，当前总量已在上限 340）；③ 或删掉无法对应的引用。**不要两边同时改而不重跑**。修后应把“catalogNames 存在性”加入 `validate_data.js` 或至少运行 §4 的检查。
- 这 19 个命中之外，其余 19 个名称均精确命中；`usgs-quakes` 的 `["地震带图","地震风险图"]` 都存在。

### 3.3 live 引用

- `data/catalog.js`：正则检查未发现非 null 的 live 值；全部为 null，符合 spec 的临时约定。无 live 端点/引用可核。
- `data/layers.js`：不存在 live 字段；spec 也未定义该字段。若今后加入，`scripts/validate_data.js` 仅在“存在且非 null”时给 WARN（见脚本 644–650 注释与检查）。

## 4. 必须由 lead 执行的命令

在项目根目录下执行：

```bash
cd /path/to/geo-atlas
# 1) 复核最新 340 条目录版：预期重跑输出（若新增条目无问题应仍为 ERROR=0 / WARN=1）
node scripts/validate_data.js

# 2) 在线核对当前图层配置（Esri 底图+labelUrl、cloud-cover 2026-12-01、truecolor 2026-12-18）
#    并回填 docs/layers-report.md 的 HTTP 状态码/字节数
python3 scripts/verify_layers.py
```

额外跨文件检查（只读，不改数据）：

```bash
cd /path/to/geo-atlas
node - <<'NODE'
const fs=require('fs'), vm=require('vm');
const load=(f,g)=>{const s={window:{}}; vm.runInNewContext(fs.readFileSync(f,'utf8'), s); return s.window[g];};
const catalog=load('data/catalog.js','GEO_CATALOG');
const layers=load('data/layers.js','GEO_LAYERS');
const names=new Set(catalog.items.map(x=>x.name));
for (const o of [...layers.overlays, ...layers.features]) for (const n of o.catalogNames||[]) if (!names.has(n)) console.log('MISSING', o.id, '->', n);
console.log('catalog items:', catalog.items.length, 'meta.total:', catalog.meta.total);
NODE
```

```bash
cd /path/to/geo-atlas
node - <<'NODE'
const fs=require('fs'), vm=require('vm');
const load=(f,g)=>{const s={window:{}}; vm.runInNewContext(fs.readFileSync(f,'utf8'), s); return s.window[g];};
const wb=load('data/worldbank.js','GEO_WORLDBANK');
const city=load('data/cities.js','GEO_CITIES');
for (const [k,c] of Object.entries(wb.countries)) for (const f of ['name','iso2','region','income','capital']) if (typeof c[f] !== 'string' || !c[f].trim()) console.log('EMPTY', k, f);
let nulls=0, maxLen=0;
for (const [code,ind] of Object.entries(wb.indicators)) for (const [iso,arr] of Object.entries(ind.values)) { maxLen=Math.max(maxLen,arr.length); for (const p of arr) if (p[1]===null) nulls++; }
const iso2=new Set(Object.values(wb.countries).map(c=>c.iso2));
const ccs=new Set(city.rows.map(r=>r[4]));
console.log({countries:Object.keys(wb.countries).length, indicators:Object.keys(wb.indicators).length, maxLen, nulls, cityCC:ccs.size});
console.log('cityCC not in WB iso2:', [...ccs].filter(x=>!iso2.has(x)).sort().join(',') || '(none)');
NODE
```

- 若第 1 条命令报错或 WARN 数变化：先处理新增 3 条目录条目，再发布。
- 第二个脚本是检查 World Bank 是否有空年份 `null`、每国数组是否 ≤10，以及城市国家码与 World Bank iso2 的差集；差集中的孤立码不一定是错（也可能是无城市或无 World Bank 指标的地区），需要人工确认。
- 建议把 `catalogNames` 存在性检查并入 validate_data.js；本次任务只读，未改脚本。

## 5. 本次未做

- 未执行 bash/node，未复跑 `validate_data.js` 或 `verify_layers.py`，未联网验证瓦片。
- 未逐条人工检查 340 条目录和 35,906 行城市数据；依据 lead 提供运行结果与针对性 grep。
- 未修改任何数据、脚本或契约；仅写本记录。
