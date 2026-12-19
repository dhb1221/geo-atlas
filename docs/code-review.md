# geo-atlas 前端代码审查

> **后续处理**：6 项 P1 中第 1–5 项（跳转链接、变音/撇号搜索、加载失败缓存与地图容器复用、地图路由 token、国家数据首屏懒加载与城市并行请求）已修复并复测通过；第 6 项 `cleanCityZh` 长尾字符黑名单保留为已知限制（常见城市由 `CITY_DISPLAY_OVERRIDES` 与 24 个无 WDI 地区回退名兜底）。P2 为后续可选改进。

- 审查方式：只读。完整阅读 `index.html`、`assets/app.js`（2422 行）、`assets/style.css`（1961 行）；核对 `data/catalog.js`、`data/layers.js`、`data/worldbank.js`、`data/cities.js` 的结构、meta 与关键字段，并参考 `docs/spec.md`、`docs/api-notes.md`、`docs/data-sources.md`、`docs/process-log.md`、`docs/data-audit-notes.md` 中的契约。未运行站点/浏览器（环境不允许 bash），复现路径来自代码推演。
- 结论：**未发现 P0**（无必然崩溃、数据损坏或 DOM XSS）。发现 6 项 P1、12 项 P2。核心业务（四视图路由、气候/国家数据、Leaflet/ECharts 懒加载）整体完成度较高，主要风险集中在异常恢复、路由竞态、城市名清洗和首屏无谓加载。

---

## P0（必须修）

无。

未发现以下问题：
- DOM XSS：所有 `innerHTML` 插值（`app.js` 的卡片/建议/弹窗/图例/城市/世界银行模板）都经过 `escapeHTML`/`escapeAttr`，或使用 `textContent`；从 URL、Photon/Open-Meteo/BigDataCloud、USGS 进入的字符串均按不可信数据处理。
- 加载 `data/*.js` 失败、`fetch` 失败、localStorage 不可用、ECharts/Leaflet 加载失败都有降级分支（个别恢复路径有缺陷，见 P1-3、P2-2）。

---

## P1（应该修，建议发布前处理）

### P1-1 「跳到主要内容」被 hash 路由劫持，焦点也不落位
- 位置：`index.html:43`（`<a class="skip-link" href="#main">`）、`index.html:70`（`<main id="main">` 无 `tabindex`）；`assets/app.js:2336-2342`（`parseHash` 未知路径一律当 `home`）、`assets/app.js:2373-2393`（`route`）。
- 复现/原因：在目录/地图/城市页按 Tab 到第一个链接「跳到主要内容」并回车，hash 变为 `#main`，`hashchange` 触发 `route()`；`parseHash` 把 `main` 判为未知视图并映射到 `home`，`showView('home')` 把用户带离当前页；随后 `window.scrollTo(0, 0)`。即使留在原页，`<main>` 没有 `tabindex="-1"`，焦点也无法移入。
- 最小修复：在 `setupGlobalUI()` 中拦截 `a[href="#main"]` 的点击：`event.preventDefault(); const main = $('#main'); main.setAttribute('tabindex', '-1'); main.focus();`。并在 `route()` 开头对 `location.hash === '#main'` 直接返回，避免被当成视图路由。

### P1-2 城市搜索不折叠变音符号/撇号，本地召回率下降
- 位置：`assets/app.js:61-63`（`normalizeText` 只有 NFKC + 小写 + 空白规整）；使用方 `app.js:271`（`_hay` 构建）、`app.js:669/697`、`app.js:1070-1079`（`searchCityRows`）、`app.js:694`。
- 复现/原因：GeoNames 的 `name` 常带变音符号（`Zürich`、`São Paulo`、`Málaga`、`Kraków`、`Łódź`、`Ürümqi` 等），用户用 ASCII 键盘输入 `zurich` / `sao paulo`：`row._hay.includes('zurich')` 为 false，本地索引零命中，只显示「本地地名库没有匹配，按回车联网搜索」；回车走在线接口后才出现结果。`Xi'an` 的直/弯撇号也有同类问题（`CITY_DISPLAY_OVERRIDES` 只解决展示）。
- 最小修复：在 `normalizeText` 中先 `NFKD` 再 `replace(/\p{M}+/gu, '')`，并把 `’ ‘ \`` 统一成 `'`；`_hay` 在运行时由 `normalizeText` 构建，改一处即可覆盖查询与索引。另可把 `geocodeOnline` 的 Open-Meteo `count=6` 提到 10（`app.js:1251`），提高「沙河」这类短名的召回。

### P1-3 地图/图表加载失败后重试路径会永久失效
- 位置：
  - `assets/app.js:188-205`：`loadScript` 只在 `script.onerror` 时 `scriptPromises.delete(src)`；脚本加载成功（onload）但全局对象校验失败时（`loadLeaflet` 206-212、`loadECharts` 213-219 抛错），缓存里仍留着**已 fulfilled** 的 Promise，后续所有重试都直接返回成功但 `window.L`/`window.echarts` 仍不存在。
  - `assets/app.js:2070-2134`：`ensureMap` 在 `L.map(container)`（2079）之后发生的任何异常都会进入 2128-2132 的 catch，只把 `mapState.promise/instance` 置空，没有销毁 Leaflet 实例或清理容器。`#map` 容器已被加上 `_leaflet_id`，下次 `L.map(container)` 会抛 `Map container is already initialized`，而 `showMapError`（2062-2069）又把容器 `innerHTML` 换掉，重试永远失败直到整页刷新。
- 复现/原因：网络返回 200 但内容损坏/被拦截的 Leaflet/ECharts 脚本；或 `baseList()` 中某条数据异常使 `L.tileLayer` 等在 `L.map` 之后抛错。前者导致图表重试无效，后者导致地图彻底不可恢复。
- 最小修复：
  - `loadLeaflet`/`loadECharts` 校验失败时 `scriptPromises.delete(src)` 并移除对应 `<script>`（或在 `loadScript` 的 onload 后立即校验全局）；保证下次会重新请求。
  - `ensureMap` 的 catch 中：若 `mapState.instance` 存在则 `mapState.instance.remove()`；清空 `mapState.bases`；`container.innerHTML = ''`；递归删除容器上 Leaflet 留下的 `_leaflet_id`（`delete container._leaflet_id`）；再置空 promise/instance。`showMapError` 仅在 map 尚未创建成功时改容器，或统一走上述清理。

### P1-4 `handleMapRoute` 的 token 在 `await` 之后才递增，跨视图竞态保护失效
- 位置：`assets/app.js:2291-2331`（`const token = ++mapState.routeToken` 在 2294，位于 2293 的 `await ensureMap()` 之后）；`assets/app.js:2296-2325` 先执行全部副作用，2326 才检查 token；`assets/app.js:2384-2385` 在离开地图时递增 token。
- 复现/原因：在慢网络下打开带 `#/map?lat=...&name=...` 的链接后立刻切到「城市」。`route()` 在离开时 `mapState.routeToken += 1`；但旧 `handleMapRoute` 等 `ensureMap()` 完成后又执行 `++mapState.routeToken`，于是 2326 的检查恒等通过，继续在隐藏的地图上 `setBase`、`activateOverlay`、`setView`、`dropLocationMarker`，并请求 GIBS/POWER 之外的瓦片。连续改 hash 时旧请求也可能覆盖新请求状态（当前 `ensureMap` 已 resolved 时影响小，但与 `toggleFeature` 等并发时仍会错序）。
- 最小修复：进函数第一行（`await` 之前）就 `const token = ++mapState.routeToken;`；`await ensureMap()` 后先 `if (token !== mapState.routeToken) return;` 再操作；在节点切换类副作用后再检查一次。`route()` 离开地图时递增 token 的逻辑保留。

### P1-5 `data/worldbank.js` 在每次页面加载都被无条件完整加载（首屏性能）
- 位置：`assets/app.js:2414-2416`（`init()` 里 `ensureWorldBank()` 无条件触发）、`assets/app.js:232-248`（加载整包）、`assets/app.js:925-935`（首页统计）、`assets/app.js:468-474`（关于弹窗）。
- 复现/原因：无论访问首页、目录还是地图，初始化都会动态加载 `data/worldbank.js`。首页/关于只用到两个数字：`Object.keys(state.countries).length`（`updateHomeStats:928`、`aboutHTML:471`）。该文件是 `window.GEO_WORLDBANK` 单行 JS，含 **217 个经济体 × 15 个指标 × 2015–2025 各年**（`docs/data-sources.md:132`；`docs/api-notes.md:440` 预估数百 KB，第 438 行说明每国最多 10 年），实际只取每个指标的最新一年（`latestWBPoint:1353-1367`）；前端只渲染 13 个指标（`COUNTRY_METRICS:35-46` 10 个 + `STRUCTURE_METRICS:47-51` 3 个）。城市页里它还被串行排在气候请求之后（`loadAndRenderCity:1638` → `1646`），气候最坏 20+15 秒后还要再等它。
- 对比确认：Leaflet 只在 `ensureMap` 首次进入地图时加载，ECharts 只在城市数据就绪后加载（`loadAndRenderCity:1660`），`data/cities.js`（约 2.5 MB，`docs/process-log.md:17`；35,906 行，`docs/data-sources.md:97`）只在 `ensureCityIndex` 首次搜索时加载——这三项懒加载是正确的；只有 `worldbank.js` 不属于任何懒加载路径。
- 最小修复：
  1. 从 `init()` 删除无条件 `ensureWorldBank()`；首页「今日收录 217 个经济体」改用数据包 meta 里的计数，或干脆在 `layers.js`/`catalog.js` 的 meta 中写常量，或只在首页空闲时加载极小 meta。
  2. 城市页把国家数据加载与气候请求并行：在 `await fetchClimate` 前先 `const wbPromise = ensureWorldBank().catch(() => null);`，气候返回后 `await wbPromise`。
  3. 进一步把 worldbank 导出塑形为「每指标每国仅最新 (year, value)」，可把文件缩小约一个数量级；或按指标懒加载。

### P1-6 城市展示名清洗依赖字符黑名单，存在误杀/漏杀（搜索召回不受影响）
- 位置：`assets/app.js:1010-1012`（`TRADITIONAL_CHARS` 常量）、`1026-1036`（`cleanCityZh`）、`1037-1042`（`cityLabel`）、`1178-1188`（BigDataCloud 反查）。
- 复现/原因：
  - 用「字符是否在黑名单」判断繁体，而不是转换。黑名单包含一些**简体中同样合法的字**，例如 `乾`（陕西乾县、吉林乾安均为规范简体写法）、`於`（姓氏/地名可用）、`佈`、`沖` 等；当同一行 `zh` 还有一个不含黑名单字的别名时，`pool.filter(...)` 会把合法中文别名丢掉（`app.js:1031-1032`）。
  - 反向漏杀：日文新字体（`仏`、`済`、`広`、`沢` 等）不在表内。GeoNames 的中文别名可能同时给出「佛山/仏山市」这类条目（`docs/process-log.md:45` 注明 `zh` 可能含繁体/简称），清洗后是相同长度的「佛山」「仏山」，`names.sort` 只按长度、等长时保留数据顺序，展示名可能变成 `仏山`；原始 `zh` 仍参与搜索，所以用户搜「佛山」能搜到，但看到的名字是错的。
  - 所有别名都是繁体时（如 BigDataCloud 反查只返回一个繁体地名），`simplified` 为空后直接回退 `pool`，展示仍是繁体；函数并没有真正做繁→简转换。
  - 搜索召回：`searchCityRows` 的 `names` 同时包含 `cityLabel(row)`、`row.name` 和原始 `zh` 的全部别名（`1080-1086`），`_hay` 也拼入原始 `zh`（`271`），所以展示名清洗错误**不会**导致搜索不到；问题限于展示。
- 最小修复：
  - 把繁简转换放进数据构建脚本（`scripts/build_cities.py` 预先给规范化 `zh_display` 字段），或前端内嵌小型常用字转换表；不要用「含黑名单字就整条丢弃」。
  - 至少把 `乾`、`於` 等简体合法字移出名单，并加入日文新字体黑名单（`仏済広沢…`）；构建时过滤假名/日文别名。
  - 反查地名只有一种写法时，用 `TRADITIONAL_CHARS` 对应的映射转成简体后再展示；不要把繁体原名作为最终展示。

---

## P2（建议修）

### P2-1 世界银行指标展示的边界处理
- 位置：`assets/app.js:1353-1367`（`latestWBPoint`）、`1386-1395`（`countryMetricHTML`）、`1396-1452`（`renderCountryContext`，尤其是 1408-1414、1434-1451）。
- 问题：
  1. **null → 0**：`const value = Number(point[1])`，当值为 `null` 时 `Number(null) === 0`，会显示「0」和一个年份。当前 `data/worldbank.js` 经 grep 核对**没有 null**（也无 `-999`），但契约/校验脚本明确允许 `null`（`docs/data-audit-notes.md:25`），重新生成数据后就会踩中。修复：`if (point[1] === null || point[1] === undefined || point[1] === '') return null;`。
  2. 年序依赖：只取 `values[0]`，依赖「年份严格降序」契约（`docs/spec.md:164`、`docs/data-audit-notes.md:25`）。建议防御性地取最大年份，防数据再生成时排序变化。
  3. **三种情况同一句提示**：`!wb || wbFailed || !iso3`（1408）共用「世界银行 WDI 数据未加载。」。当 `cc` 为空（地图反查失败的点）、或城市所在经济体不在 217 国清单中时，会误导用户以为数据加载失败。修复：分别提示「加载中/加载失败」「该国家/地区暂无 WDI 背景数据」「无国家代码」；只有 `!wb` 时才写「未加载」。
  4. **产业结构不完整却归一化到 100%**（1434-1451）：农业/工业/服务业中只要有 2 项就能显示，`part.value / sum * 100` 会把这 2 项放大成 100%，图例也看不出缺项，容易被误读。修复：仅当三项都有值时显示，或在标题/脚注标注「部分指标缺失，按可得项归一化」。
  5. 「最新 maxYear」胶囊（1425-1426）取各指标最大年份，但每张卡各自显示年份；可能让用户以为所有数字都是该年。可改成「各指标最新可得年份」。
  6. 15 个指标只展示 13 个，其余仍随整包加载（见 P1-5）。

### P2-2 ECharts 生命周期与主题
- 位置：`assets/app.js:1460-1471`（`renderClimateChart`）、`1659-1667`（`loadAndRenderCity` 的 ECharts 分支）、`151-154`（`redrawChartForTheme`）、`2356-2371`（`showView`）。
- 问题：
  1. **失败提示残留**：首次 ECharts 脚本失败时 1665-1666 把 `#climateChart` 的 `innerHTML` 写成 `<p class="chart-note">图表库加载失败…</p>`；用户重试/换城市且 ECharts 加载成功后，`renderClimateChart` 直接 `echarts.init(container)`（1471），没有先清空容器，旧的错误文字会永久留在图表上方。修复：init 前 `container.innerHTML = ''`；失败分支里若 `state.chart` 存在先 `dispose()` 再写提示。
  2. **catch 未做 token 校验**：1664-1667 的 catch 没检查 `token === state.cityToken`。若旧城市的 `loadECharts()` 失败较晚发生，而新城市已渲染图表，旧 catch 会覆盖新城市的 `#climateChart` DOM，使 `state.chart` 指向被破坏的容器。修复：catch 开头加 token 判断；成功路径每次 init 前也清空容器。
  3. **主题切换后回到城市页不重绘**：`redrawChartForTheme` 只在 `currentView === 'city'` 时执行（152）；在城市页以外切换深浅色后回到城市，`showView` 只做 `chart.resize()`（2370），配色还是旧主题。修复：记录 `chartTheme`/脏标记，进入城市视图时调用 `redrawChartForTheme()`；或在 `showView` 的 city 分支里按当前主题重绘。
  4. 城市查询失败/清空时没有 dispose 旧图（`showCityEmpty` 1620-1630），长期使用会保留一个隐藏实例；低优先。

### P2-3 清空搜索框时未递增建议 token，异步结果回填已隐藏的下拉
- 位置：`assets/app.js:1734-1750`（城市建议，1736 空输入仅 `hideSuggestions`）、`967-989`（首页建议，969）、`2258-2274`（地图建议，2260）。
- 复现/原因：首次输入城市名触发 `ensureCityIndex()`（2.5 MB 脚本加载）；在加载完成前清空输入框，`hideSuggestions` 把下拉隐藏；加载完成后 `if (token !== state.citySuggestToken)` 不会拦住（token 未被递增），`searchCityRows('')` 返回空，随后 `renderSuggestNote(..., '本地地名库没有匹配，按回车联网搜索。')` 把空输入下的「无匹配」提示重新显示出来。
- 最小修复：`if (!q) { state.citySuggestToken += 1; hideSuggestions(suggest); return; }`（首页/地图分别用各自的 token）。

### P2-4 快速反复勾选地震要素会重复请求并叠加图层
- 位置：`assets/app.js:2135-2176`（`toggleFeature`）。
- 复现/原因：勾选时 `featureLayers[featureId]` 只在 `await fetchJSON` 完成后才赋值（2170）。在第一次请求未返回时取消再勾选，会发起第二次请求；两个 `L.geoJSON` 图层都会在 `input.checked` 为真时 `addTo`（2171），`featureLayers` 只保留后者，前者永久留在图上（重复圆点），取消勾选也只移除后者。
- 最小修复：为每个 feature 保存进行中的 Promise（或递增 token）；若已有 pending 请求，取消时设置「期望状态」并在返回后按最终 checkbox 决定是否加图；缓存 `featureLayers` 前检查是否已存在。

### P2-5 `setBase` 先移除旧底图，再发现新底图不可用
- 位置：`assets/app.js:1980-1992`（1984 先 `removeLayer`，1985-1986 才判断 `mapState.bases[base.id]` 是否存在）。
- 原因：若 `layers.js` 中某底图缺 `url`（`ensureMap` 的 2092 会跳过它）但仍在 `baseList()` 里，通过 `#/map?base=xxx` 选择该底图时，`baseList().find` 能找到它，代码先移除当前底图，随后因 `layer` 不存在返回 `false`，导致地图空白无提示。修复：先判断 `mapState.bases[base.id]` 存在再移除旧底图，失败时保留原底图并 toast。

### P2-6 URL 传入的时间参数校验过弱；瓦片失败无提示
- 位置：`assets/app.js:1795-1811`（`normalizeOverlayTime`）、`2303-2307`、`2228-2237`；`activateOverlay:1963-1971`。
- 原因：`normalizeOverlayTime` 只做 `slice(0,10)` 和字符串比较；`#/map?layer=air-temp&time=2024-13-45` 这类值在区间内会原样拼进 GIBS URL 返回 404，页面显示空白专题层而没有报错。`layer.timeKind === 'month'` 时 `time=2024` 也会产出 `2024-01-01` 之类的非法值（`2024-01-01` 恰好合法但 `2024` 截断逻辑不严）。另外 GIBS 瓦片 4xx/断网没有 `tileerror` 监听，用户无法区分「图层本身无数据」和「URL/网络错误」。修复：按 `timeKind` 用正则校验（日 `/^\d{4}-\d{2}-\d{2}$/`、月 `/^\d{4}-\d{2}$/`），不合法回退 `defaultTime`；给专题层加 `tileerror` 一次性提示。

### P2-7 移动端图层面板没有焦点管理/对话框语义
- 位置：`assets/app.js:1993-2005`（`openSheet`）、`assets/app.js:2006-2021`（`closeSheet`）、`index.html:276`（`<aside class="map-panel" id="mapPanel" aria-label="图层控制">`）、`assets/style.css:1804-1823`、`1936`。
- 原因：打开面板时焦点仍停留在 `#openSheetBtn`（被遮罩/面板盖住的背景中），没有 `role="dialog"`/`aria-modal`、没有 `inert` 或焦点陷阱；Tab 会跑到背景的底图/地图控件。ESC 可关闭（`app.js:430-433`），但关闭后焦点也不在面板内。视觉动画（transform + visibility、300ms 延时）以及定时器防重入（2019 判断 `sheetOpen`）本身没问题。
- 最小修复：`openSheet` 时给面板加 `role="dialog" aria-modal="true"` 或 `aria-hidden=false`，把焦点移到首个可交互控件；打开期间给背景区域设 `inert`/`aria-hidden` 或复用 modal 的焦点陷阱；关闭时把焦点还给 `#openSheetBtn`。

### P2-8 键盘可达性细节：hero 范围按钮、建议列表
- 位置：`assets/app.js:950-966`（`setScope` 只切 `is-active`，没有 `aria-pressed`）、`index.html:100-101`；`index.html:110`（hero 有 `role="listbox"`）但 `index.html:266`（`#mapSuggest`）和 `index.html:341`（`#citySuggest`）没有；`assets/app.js:371-382`（行是 `role="option"` 的 `<button>`）、`398-410`（只处理 click）。
- 原因/复现：hero 两个范围按钮没有选中态语义（目录 chip 在 `app.js:656` 有正确的 `aria-pressed` 可参照）；标注为 listbox 的列表没有 `aria-activedescendant`、没有上下方向键/Enter 选项逻辑，建议项只能 Tab 到按钮再 Enter。这超出简单 ARIA 修复，属于可用性缺口。
- 最小修复：范围按钮同步 `aria-pressed`；统一给三个 suggest 容器加 `role="listbox"` 与 `aria-expanded`，或在没有键盘导航实现时改用普通按钮列表（去掉 listbox/option 角色），并为输入框加 `aria-controls`；如做完整支持则补方向键/Enter/Escape 逻辑。

### P2-9 移动端 CSS 边界风险
- `assets/style.css:1511-1518`（`.metric-value { white-space: nowrap; }`）+ `1871`（≤720px 两列）+ `1925`（≤560px 字号 22px）：320px 宽设备上城市指标卡只有约 139px 可用宽度，若数值较长（如带 `人/km²` 的大城市人口、五位数的年降水）会溢出卡片而不是换行。建议允许 `overflow-wrap`/降字号或对数值容器加 `overflow: hidden; text-overflow: ellipsis`。
- `assets/style.css:1055-1069` 的 `.map-shell` 用 `calc(100dvh - header - bottomnav)`，但 420px/`1802` 的 `min-height: 360px` 在横屏小高度手机上会超过可用高度，出现页面滚动并与地图拖拽争夺手势；建议在短视口 `@media (max-height:…)` 降低或去掉 min-height。
- `.topbar`、`.map-fab`（`1850` `bottom: 50px`）未处理 `env(safe-area-inset-*)`；面板/底栏有做，这里属于一致性提醒。

### P2-10 首屏/地图初始化主动请求大量 GIBS 缩略图
- 位置：`assets/app.js:910-922`（首页精选 8 个专题图层）、`1826-1836`（4 个底图色块）、`1849-1866`（`renderLayerList` 为全部 22 个图层设置 `background-image:url(...)` 缩略图）、`2117-2120`（进入地图即渲染，含移动端未展开的面板）。
- 原因：CSS `background-image` 不会因为面板被 `visibility:hidden`/移到视口外而延迟加载；首页和多页面打开就会发出 8 + 4 + 22 个 GIBS 瓦片请求（每个 `z=1,y=0,x=1` 的小图）。在移动网络下是明显额外开销。
- 最小修复：改用 `<img loading="lazy" decoding="async">` 或 IntersectionObserver，只在缩略图进入视口时设置 URL；移动端面板关闭时延后到 `openSheet` 再设；`map` 页可按 group 分页延迟。

### P2-11 2.5 MB 城市索引首次搜索在主线程同步解析与建索引
- 位置：`assets/app.js:276-292`（动态加载）、`249-275`（`buildCityIndex`，对 35,906 行逐行 `normalizeText` 建 `_hay`）。
- 原因：`docs/process-log.md:17` 与 `docs/data-sources.md:97` 显示 `data/cities.js` 约 2.5 MB / 35,906 行；首次在 hero 城市模式或城市/地图输入框键入字符就会加载并同步构建 35,906 个对象的 `_hay`（每行多个字符串归一化），低端手机可能卡顿数百毫秒，并且此时可能还叠加着 P1-5 的 worldbank 解析。
- 最小修复：在构建脚本里预生成 `_hay`（或拼音/前缀索引），或把索引构建放进 Web Worker；至少把 `display` 结果与 `_hay` 预计算进数据文件，前端只解析；并保证首页不预加载。

### P2-12 图例颜色字符串直接拼进内联 CSS（数据可控时需二次确认）
- 位置：`assets/app.js:1888-1896`（`updateLegend` 的 `stops.map(stop => stop.c).join(', ')` 直接赋给 `style.background`）、`919` 处同源数据虽经 `escapeHTML` 但仍是 CSS 上下文。
- 原因：目前 `data/layers.js` 是仓库内静态可信数据，不构成漏洞；若以后图层数据改为远程/可编辑，颜色字段可以注入任意 CSS（如 `url(...)`）。建议用白名单校验颜色（`/^#[0-9a-f]{3,8}$/i`、`rgb()` 正则或只接受预定义色板）后再拼接。

---

## 已核查正常/符合预期的点

- DOM 转义：`escapeHTML`/`escapeAttr`（`app.js:55-60`）覆盖所有动态字符串；卡片/建议/弹窗/图例/城市/国家指标模板均转义；Leaflet/地图弹窗（`2022-2028`、`2165-2167`）与 USGS 属性均转义；`toast` 使用 `textContent`。ECharts tooltip 的月份标题静态，`escapeHTML(title)` 亦安全（`1490-1498`）。
- 城市异步竞态：`handleCityRoute` 在入口递增 token（`1670`），`loadAndRenderCity` 在气候、世界银行、ECharts 各 `await` 后检查 token（`1631-1668`）；气候失败也检查 token（`1640`）。
- 路由：`parseHash` 白名单视图（`2336-2342`）；`showView` 用 `display:none` 正确隐藏非活动视图并同步 `aria-current`（`2356-2367`）；同 hash 手动触发 `route()`（`2347-2351`）。
- Leaflet：`ensureMap` 有单例守卫（`2071-2072`）；底图/专题层切换前移除旧层（`1960`、`1984`）；时间输入根据 `timeKind` 切换 `type/month/date` 并正确设置 `min/max`（`1929-1932`）；透明度 UI 限制 20%–100%（`2239-2245`）；地图点选有 marker 身份竞态保护（`2038-2060`）。
- ECharts：初始化前 dispose（`1464`），在结果可见后的 rAF 中初始化（`1650-1663`），窗口 resize 有防抖（`459-462`），视图切换有 rAF resize（`2368-2371`）。
- 弹窗：焦点陷阱、ESC、焦点归还、恢复 `body.overflow` 实现完整（`307-345`、`427-457`）。
- 城市/首页/地图搜索建议：debounce 与 token 管理基本正确（除 P2-3 的空输入分支）；本地优先、失败回退在线的顺序与 `docs/process-log.md:38` 一致。
- 数据：`data/catalog.js` meta 337 条与 `meta.total` 一致；`data/layers.js` 有 4 底图（含 `street`）、22 个专题层（含 `air-temp`），USGS 要素默认关闭；`data/worldbank.js` 无 null 值、meta 注明 217 国 15 指标；`data/cities.js` 字段 7 列 35,906 行（文档数字）。
- CSS：`.view{display:none}` / `.view.is-active{display:block}`（`style.css:364-365`）；移动端底栏/面板处理了 `env(safe-area-inset-bottom)`、`100dvh` 回退、`prefers-reduced-motion`；未见会阻断主要操作的移动端样式错误。
- 错误处理：`fetchJSON` 超时与 `!response.ok` 抛出、调用方普遍 try/catch；localStorage、剪贴板（含 `execCommand` 回退）、外部接口失败均有降级；`data/catalog.js`/`layers.js` 缺失时首页/目录有降级文案。

## 未验证项与限制

- 未运行浏览器/Node，以上复现均为静态推演；建议在 Chrome DevTools 手机模拟下按 P1-1/2/3/4 复现路径各验证一次。
- 外部接口 CORS：`docs/api-notes.md:550` 与 `docs/data-draft.md:403` 明确 POWER/Open-Meteo/Photon/BigDataCloud 的 CORS 尚未实测。若 POWER 月度接口 CORS 失败，前端会静默回退到 clim atology（2001–2025 基准期，代码 `1337-1339` 与文档 `docs/process-log.md:36` 一致，页面会显示实际期间）；但两类基准期不可互换，若回退频繁出现，建议在产品说明中告知，或直接改用已确认 CORS 的接口。
- `data/worldbank.js` 和 `data/cities.js` 是单行超大 JS，未实际运行统计其精确字节数；本报告的体积/数量来自文档与文件 meta。`data/worldbank.js` 的 null 检查通过 grep 验证（无 `,null]` / `-999`）。