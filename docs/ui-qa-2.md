# 寰宇图志 · 界面质检报告（第 2 轮）

> **后续处理**：本报告的 5 项 P1（模态 Shift+Tab 焦点泄漏、浅色 accent 文本对比度、移动抽屉对话框/焦点、低高度视口裁切、iOS 输入缩放）均已在收尾阶段修复并进行回归验证；P2 中有多项一并处理，未处理项作为后续可选改进。最终状态见 `README.md` 与本轮验证记录。

- 审查对象：`index.html`（441 行）、`assets/app.js`（2422 行）、`assets/style.css`（1961 行）及 `data/`、`vendor/` 引用关系。
- 审查时间：2026-12-19 15:56–16:05（Asia/Shanghai）。
- 审查方式：只读静态推演（read / grep / glob），**未运行浏览器、未修改任何源码、未使用 bash**。
- 说明：审查期间文件仍在变化（`app.js` 2418→2422 行、`style.css` 1952→1961 行，可能是 lead 在并行编辑）。本报告行号以 16:05 左右的快照为准，修复时请先复核行号。
- 结论：**本轮无 P0**；第 1 轮的两个 P0 已全部修复。P1 共 5 项（见第二章）；第 1 轮遗留的焦点环、搜索 ARIA、触控尺寸、短视口、iOS 输入缩放仍在 P1/P2 中。

## 结论摘要

- **P0 阻断：0 项。**
- **P1 应修：5 项**——模态框 Shift+Tab 焦点泄漏、浅色主题小号 `--accent` 文本对比度、移动端图层抽屉缺对话框/焦点管理、低高度视口裁切地图底部控件、iOS 输入框聚焦放大。
- **390×844 手机竖屏**：静态推演未发现必然横向溢出；主要风险是 iOS 输入缩放、浅色 accent 文本对比度、图层面板焦点管理，以及 16px 触控目标。
- **1440×900 桌面**：未发现阻断性布局问题（城市四列指标、地图面板与图例均无遮挡）；仅低高度桌面（高度 < 约 488px）受 `min-height` 影响。
- **动态加载（Leaflet/ECharts）与焦点行为**仍需 lead 在浏览器里做一次运行验证，静态检查只能确认代码路径和本地资源存在。

## 一、第 1 轮问题复核

- **P0 默认视图**：✅ 已修。`index.html:73` 的首页视图带 `is-active`；隐藏视图规则在 `assets/style.css:364-365`。
- **P0 Leaflet/ECharts 动态加载**：✅ 已修。`app.js:188-219` 为 `loadScript/loadLeaflet/loadECharts`；`ensureMap` 在 `app.js:2070`，初始化时关闭默认缩放并添加右下角控件（`app.js:2080`、`2087`）；城市结果在显示后 `await loadECharts` 再绘制（`app.js:1659-1663`）。`vendor/leaflet.js`、`vendor/echarts.min.js` 都存在。**仍建议在浏览器确认加载失败路径的 UI 提示**。
- **P0 数据文件缺失**：✅ 已修。`ensureWorldBank` 在 `app.js:232`，`ensureCityIndex` 在 `app.js:276`，`data/worldbank.js`、`data/cities.js` 已存在；初始化时预取世界银行数据（`app.js:2415-2416`）。
- **搜索建议定位（B1）**：✅ 已修。`.city-search-box` 包住输入框和建议框（`index.html:334-344`，建议框 `index.html:341`），`quick-cities` 位于盒外（`index.html:343`）；相对定位在 `assets/style.css:1381-1382`。
- **#aboutBtn 移动端可访问名称**：✅ 已修。`index.html:60` 保留 `aria-label="数据说明"`；移动端只隐藏文字 `assets/style.css:1889`。
- **Modal 角色与焦点管理**：⚠️ 大部分已修。`role="dialog" aria-modal="true" aria-labelledby="modalTitle"` 在 `index.html:429`；打开记录焦点、`tabindex=-1` 并聚焦面板（`app.js:307-325`），关闭还原焦点（`app.js:326-339`）；Tab 循环在 `app.js:436-457`；标题 id 注入在 `app.js:477`、`520`。**残留 P1：面板自身持有焦点时按 Shift+Tab 会逃出对话框**，详见 Q2-P1-1。
- **浅色主题对比度**：⚠️ 部分修复。已新增 `--accent-ink: #a94f1f`、`--on-accent`（`assets/style.css:21-22`；暗色值在 `52-54`），主按钮和部分选中态已改用 `--on-accent`/`--accent-ink`，placeholder 透明度已设为 1（`assets/style.css:479`）。仍有多处 10.5–13px 文本用 `--accent` 作字色，详见 Q2-P1-2。
- **Hero 裁切**：✅ 已修。`assets/style.css:380-382` 放开 `overflow: visible`，`388-394` 的 `.hero-bg` 用 `inset: 0`，`428` 的 `.hero-search` 提高 `z-index: 10`。
- **Leaflet 缩放控件**：✅ 已修。`app.js:2080` `zoomControl: false`，`app.js:2087` 添加 `bottomright` 控件；CSS 基础/移动边距在 `assets/style.css:1374`、`1852`。
- **图层面板 backdrop**：✅ 已修。打开时移除 `hidden`、加 `is-show`（`app.js:1993-2005`），关闭时反向处理（`app.js:2006-2021`）；样式在 `assets/style.css:1838-1847`。**注意实现名是 `is-show` 而非 `is-open`**，与本轮检查项一致。
- **表单默认提交**：✅ 已拦截。hero/city/map 三个 submit 的 `preventDefault` 分别在 `app.js:993`、`1753`、`2277`；JS 生成的建议按钮为 `type="button"`（`app.js:371`、`378`）。
- **隐藏视图初始化与尺寸同步**：✅ 已修。城市结果先显示再创建图表（`app.js:1650-1663`）；窗口 resize 处理在 `app.js:459-462`；`showView` 后触发地图尺寸更新（`app.js:2360` 附近）。
- **地图短视口**：❌ 未修完，且移动端底部控件间距加大后裁切更明显，详见 Q2-P1-4。
- **iOS 输入框聚焦放大**：❌ 仍在，详见 Q2-P1-5。
- **z-index 层级**：✅ 自洽。跳过链接 4000（`assets/style.css:132`）> toast 3000（`1633`）> modal 2000（`1570`）> 移动端面板 1500（`1809`）/backdrop 1400（`1842`）> 底部导航 1200（`1695`）> 地图搜索 1200（`1235`）/图例 1150（`1307`）> 顶栏 1000（`290`）> Leaflet 控件 800（`1375`）。未发现层级冲突。
- **头部 sticky 高度**：✅ 自洽。`--header-h` 默认 68px（`assets/style.css:36`），顶栏 `position: sticky`（`287-291`），移动端改为 60px（`1757`）；地图高度用同一变量计算（`1058-1059`）。
- **底部导航遮挡**：✅ 已处理。`--bottom-nav-h` 在 `assets/style.css:37`、移动端 `56px + safe-area`（`1758`）；页脚底部额外留出导航高度（`1654`），地图区域高度扣除了底部导航（`1058-1059`），toast 也做了偏移（`1632`）。

## 二、P1 应修清单（按优先级）

### Q2-P1-1 模态框初始焦点在面板时，Shift+Tab 会逃出对话框

- 证据：`index.html:429` 已声明 `role="dialog"`；`app.js:320-323` 把焦点放到 `tabindex="-1"` 的面板本身。`app.js:447` 只在焦点不在对话框内时处理；`app.js:450` 只在 `active === first` 时拦截 Shift+Tab；`app.js:453` 只拦截最后一个元素上的 Tab。佩戴键盘时，若焦点仍在面板上（打开瞬间最常见），Shift+Tab 会落到对话框外的背景元素。
- 最小修复（`app.js:447-456`）：把第 450 行条件扩为 include panel，并在边界分支按方向回退：
  ```js
  if (!panel || !panel.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && (active === first || active === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
  ```
- 建议补一条手工测试：打开“关于”弹窗后不按 Tab、直接按 Shift+Tab，焦点应落到弹窗的关闭按钮/最后一个可聚焦元素，而不是页面背景。

### Q2-P1-2 浅色主题下 `--accent` 作为小号正文的字色对比不足

- 证据：`assets/style.css:20` `--accent: #c0602c`；浅色背景见 `assets/style.css:13-14`（`--surface: #fbf8f1`、`--surface-2: #f1ebde`）。按颜色估算，#c0602c 在两种背景上的对比度约为 **4.0:1 / 3.6:1**，而下列文本的字号在 10.5–13px 之间，低于普通文本 4.5:1 的门槛。相关选择器：
  - `assets/style.css:154`、`230`、`242`、`266`、`283`、`701`、`924`、`1161`、`1403`、`1564`、`1609`、`1624`、`1732`；hover 状态另有 `207`、`224`。
- 最小修复：文本用途统一改用已存在的 `--accent-ink`（浅色 #a94f1f，估算对比度约 5.2:1 / 4.6:1），装饰边框、图标和背景保留 `--accent`。例如：
  ```css
  .eyebrow, .text-btn, .text-link, .entry-link,
  .source-line a, .about-content a,
  .tier-1, .pill.warn, .level-pill.is-capable,
  .bottom-nav a.is-active,
  .chip:hover, .quick-chip:hover, .group-chip:hover {
    color: var(--accent-ink);
  }
  ```
  上述选择器名称请以当前文件为准，重点是替换“字色为 `var(--accent)` 且字号 ≤13px”的位置，而不是全局替换 `--accent`。

### Q2-P1-3 移动端图层抽屉没有被当作对话框管理

- 证据：`index.html:269-272` 的 `#openSheetBtn` 没有 `aria-controls="mapPanel"`，初始也没有 `aria-expanded="false"`；`index.html:276` 的抽屉是 `<aside aria-label="图层控制">`，标题 `<h2>图层与时间</h2>`（`index.html:278`）没有 id；`app.js:1993-2005` 打开后只做显示，不移动焦点；`app.js:2006-2021` 关闭不还原焦点；`index.html:427-429` 的 modal 有 `role/aria-modal`，但这个抽屉没有；`assets/style.css:1805-1847` 已具备移动端固定定位与 backdrop，`1819-1823` 用 `visibility: hidden` 隐藏关闭状态，但打开时背景其余部分仍可被 Tab 到，且没有 inert / aria-hidden 处理。
- 影响：键盘和读屏用户点开 FAB 后焦点仍在按钮上，不知道出现了一个需要交互的面板；Tab 顺序会继续走到页面背后的内容。
- 最小修复（`index.html:269-280`）：
  ```html
  <button id="openSheetBtn" type="button"
          aria-controls="mapPanel" aria-expanded="false"
          aria-label="打开图层与时间面板">…</button>
  <aside id="mapPanel" class="map-panel"
         role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
    <div class="panel-head">
      <div><p class="eyebrow">LAYERS</p><h2 id="sheetTitle">图层与时间</h2></div>
      …
  ```
  `app.js` 里打开时保存 `document.activeElement`，用 `requestAnimationFrame` 把焦点放到 `#closeSheetBtn`（或 `#mapPanel`，加 `tabindex="-1"`）；关闭时还原到 `#openSheetBtn`；并把 `app.js:436-457` 的 Tab 陷阱抽成可复用函数同时覆盖抽屉。若只在 ≤880px 才把它当对话框，可用 `matchMedia('(max-width: 880px)')` 动态切换 `role`/`aria-modal`，桌面端保留 `aside` 语义。打开时再给主内容、顶栏、底部导航加 `inert`（或临时 `aria-hidden`）。Escape 关闭已经由 `app.js:430-435` 提供，无需重复实现。

### Q2-P1-4 低高度视口下地图底部控件被裁切

- 证据：`assets/style.css:89` `body.route-map { overflow: hidden; }`；`.map-shell` 的高度按 `100dvh - header - bottom-nav` 计算（`1058-1059`），但被 `min-height: 420px`（`1060`）和 ≤880px 下的 `min-height: 360px`（`1802`）兜底。844×390 横屏时地图区域仅约 270px，高 360px 的 `min-height` 会被 `overflow: hidden` 裁掉约 90px；此时 FAB 距底 42px、图例距底 102px、Leaflet 缩放控件距底 108px（`1850-1852`），正好落在被裁掉的底部。桌面高度低于约 488px 时，`min-height: 420px` 同样造成裁切。
- 最小修复（先止血，再按需精修控件位置）：
  ```css
  @media (max-height: 560px) {
    .map-shell { min-height: 0; }
    body.route-map { overflow-y: auto; }
    .map-fab { bottom: 14px; }
    .map-legend { bottom: 66px; }
    .leaflet-control-zoom { margin-bottom: 72px !important; }
  }
  ```
  如果低高度下图例与搜索框重叠，可进一步在该媒体查询里隐藏 `.legend-note` 或压缩图例宽度。修复后请用 844×390 与 1440×480 各验证一次：FAB、图例头部、Leaflet 缩放按钮和 attribution 都应完整可见。

### Q2-P1-5 iOS Safari 聚焦输入框触发页面放大

- 证据：以下输入/选择控件的字号低于 16px 且没有移动端覆盖规则：`.catalog-search input` 14px（`assets/style.css:894`）、`select` 12.5px（`947`）、日期输入 12px（`1209`）、`.map-search input` 13px（`1256`）、≤560 的搜索框 14.5px（`1894`）、城市大搜索框 14px（`1917`）、地图搜索 12.5px（`1932`）。CSS 中未见 `@supports` / `(pointer: coarse)` 的 16px 规则；iOS Safari 对小于 16px 的输入框聚焦时会缩放页面。
- 最小修复（不要用 `maximum-scale=1` 禁用缩放）：
  ```css
  @media (hover: none) and (pointer: coarse) {
    .search-field input,
    .search-field.big input,
    .map-search input,
    .catalog-search input,
    select,
    input[type="date"] {
      font-size: 16px;
    }
  }
  ```
  同时复核 390px 宽度下日期筛选和排序控件是否会因 16px 换行；如有必要可只对 iOS 生效（`@supports (-webkit-touch-callout: none)`）。

## 三、P2 可选问题

1. **搜索建议 SEMANTICS / 键盘操作**：`index.html:105` 的 hero 输入框有 `enterkeyhint`，但 `index.html:264` 的地图搜索没有；`index.html:110` 的 `#heroSuggest` 有 `role="listbox"`，而 `#mapSuggest`（`index.html:266`）和 `#citySuggest`（`index.html:341`）没有；三个输入框都没有 `role="combobox"`、`aria-expanded`、`aria-controls`，`app.js` 里也没有方向键选择/`aria-activedescendant` 逻辑。生成的选项虽然用 `role="option"`（`app.js:371`、`378`），但键盘只能 Tab 逐个走，不能用上下键。最小改法：给三个输入框加 `role="combobox" aria-autocomplete="list" aria-controls="...Suggest" aria-expanded="false"`，给两个建议框补 `role="listbox"`，打开/关闭时同步 `aria-expanded`，并在输入框上处理 ArrowDown/ArrowUp/Enter/Escape；若暂时不实现下拉键盘操作，至少补 `aria-expanded`。
2. **加载中的动态内容没有播报**：`index.html:352-361` 的 `#cityLoading` 没有 `role="status"`/`aria-live`；`#cityResult`（`index.html:363`）也没有。`app.js:1650-1663` 只是切换 `hidden`。建议在 `#cityLoading` 上加 `role="status" aria-live="polite"`，加载结果出现后把焦点移到 `#cityName`（加 `tabindex="-1"`）或用一个带文本的 live region 播报。
3. **图例折叠缺 `aria-controls`**：按钮已有 `aria-expanded` 且初始为 `true`（`index.html:314`、`app.js:2255`），但 `.legend-body`（`index.html:317`）没有 id。补 `id="legendBody"` 与按钮上的 `aria-controls="legendBody"` 即可。
4. **其余 focus-visible 缺口**：`.suggest-row:focus-visible` 仅换底色并 `outline: none`（`assets/style.css:601`）；`.leaflet-bar` 的 `overflow: hidden`（`1349`）会裁掉链接的焦点框；`.catalog-search:focus-within`（`884`）只改边框颜色，键盘焦点不够明显。建议：
   ```css
   .suggest-row:focus-visible { outline: 2px solid var(--accent-ink); outline-offset: -2px; }
   .leaflet-bar a:focus-visible { outline: 2px solid var(--accent-ink); outline-offset: -2px; }
   .catalog-search:focus-within { box-shadow: 0 0 0 2px var(--accent-ink); }
   ```
   同时确认 `.leaflet-bar` 的 overflow 不会截断焦点环（如改为 `overflow: visible` 或给内部链接加 inset 阴影）。
5. **触控目标偏小**：`.icon-btn` 为 40×40（`assets/style.css:192-206`），移动端 `.sheet-close` 为 34×34（`1940`），`.legend-head` 没有纵向 padding（`1321`），实际高度约 16px（图标 16px，`1332`）；快捷城市/分组 chip 也只有约 23–27px。建议移动端把这些可点击区域提到至少 44px（至少 24px），例如 `.legend-head { min-height: 44px; }`、`.sheet-close { width: 44px; height: 44px; }`；chip 用 `min-height: 36–44px` 并保留现有内边距。
6. **地图语义细节**：地图视图没有页级 `<h1>`（`index.html:258-260`）；`#map` 用 `role="application"`（`260`），屏幕阅读器会进入应用模式，需要确认 Leaflet 的键盘平移/缩放行为在目标读屏下可接受；`.hero-stats` 是普通 div 加 `aria-label`（`112`），没有角色，读屏可能忽略该标签（可用 `role="group"` 或 `aria-labelledby`）；首屏搜索范围按钮（`index.html:99-102`）激活状态只有 `.is-active`，JS 只给 catalog 的 chip、底图、分组、图层同步了 `aria-pressed`（`app.js:656`、`1831`、`1846`、`1861`），没有给 `.scope-btn` 同步。建议为 scope 按钮补 `aria-pressed`。
7. **截断指标无法在触屏查看全文**：`app.js:1393` 仅通过 `title` 属性提供 `.cmetric-value` 的完整值，`assets/style.css:1555` 用 nowrap + ellipsis 截断；城市指标 `.metric-value`（`assets/style.css:1511-1517`）也是 nowrap。标题属性在触屏不可用。建议给 `aria-label` 或允许换行。
8. **地图卡片按钮内含块级内容**：`app.js:707-713` 把 `h3`、`p` 放在 `<button class="map-card">` 内，button 的内容模型只允许 phrasing content；可访问名称也会变成整张卡片的标题+摘要。建议改成 `div` 卡片 + 内部可聚焦链接/按钮，或改用链接并保留标题层级。
9. **meta/分享信息**：`index.html:6-9` 已有 title、description、theme-color、favicon；但 theme-color 固定为 `#f4efe3`（第 8 行），`applyTheme`（`app.js:141-150`）切换暗色时没有同步它；也没有 Open Graph/Twitter 卡片和 `<noscript>`。建议在主题切换时更新 `<meta name="theme-color">`，并补 `og:title`、`og:description`、`twitter:card`；如果无法保证无 JS 可用，至少给出 `<noscript>` 提示。分享面板用 hash 路由时 URL 不会包含城市参数，城市详情分享到社交平台只会预览首页，可考虑 `history.replaceState` 同步城市状态。
10. **设计 token 的遗留细节**：选择框下拉箭头在 `assets/style.css:942` 的 data URI 里写死颜色 `%237d887f`，不会随暗色主题变化；可拆成主题变量或使用 `currentColor` 的 mask 实现。`.map-legend` 的 `bottom: 66px`（`1848`）被紧接着的 `bottom: 102px`（`1851`）覆盖，建议合并为一条规则，避免后续改错。
11. **微字与首屏**：attribution 移动端降到 9px（`assets/style.css:1858`），图例标签/说明 10px（`1337-1338`）、底部导航 10px（`1714`），在手机上偏小。首屏方面：head 里只有内联主题脚本（`index.html:10-16`）会阻塞，但代码很短且用于防止主题闪烁；app.js 用 `defer`（`439`），数据脚本在 body 末尾（`437-438`），Leaflet/ECharts 动态加载，CSS 本地，字体全为系统栈，无网络字体 FOIT 问题，整体加载路径合理。

## 四、首屏、占位符、资源与无障碍抽查

### 4.1 占位符与初态

- `index.html:113-115` 的 `—`、`366-368` 的 `—` 是 JS 初始化前的占位值，加载后会被数据替换；隐藏的建议框、`#cityLoading`、`#cityResult` 初态为 `hidden`（如 `110`、`352`、`363`），`#cityEmpty` 初始可见（`346`），与 `app.js` 的切换逻辑一致。这些空元素/占位符本身合理。
- `#cityLoading` 缺少加载状态的语义播报，见 P2-2。建议至少让 `#cityEmpty` 在开始查询时隐藏，并给 `#cityResult` 加 `aria-busy`，避免“占位值—”被读屏当成最终值。

### 4.2 资源引用

- 本地资源引用均存在：`vendor/leaflet.css`、`assets/style.css`（`index.html:17-18`）；`data/catalog.js`、`data/layers.js`、`assets/app.js`（`index.html:437-439`）；`app.js` 动态加载的 `vendor/leaflet.js`、`vendor/echarts.min.js`，以及 `data/worldbank.js`、`data/cities.js`（`app.js:188-219`、`232`、`276`）。未发现缺失的本地引用。
- 外链共 3 个（`index.html:413-415`：NASA GIBS、NASA POWER、World Bank），均有 `target="_blank"` 和 `rel="noopener"`，安全处理到位；可再补 `noreferrer` 减少来源信息泄露，但不是必须。
- SVG sprite：`index.html:23-40` 的 symbol 与 `49`–`430` 的 `<use href="#...">` 逐一对照，未发现缺失的 symbol id。
- 脚本顺序：数据脚本在未延迟的同步脚本中先执行（`437-438`），`app.js` 用 `defer`（`439`），符合 data 先于 app 的依赖顺序；Leaflet/ECharts 运行期动态加载。

### 4.3 结构语义/无障碍抽查

- landmark：`header`（`index.html:45`）、`nav`（`53`）、`main`（`70`）、`footer`（`404`）、移动端底部 `nav`（`420`）齐全；跳过链接在 `43`。
- 按钮可访问名称：HTML 内 20 个静态 `<button>` 均有可见文本或 `aria-label`（icon-only 按钮 `index.html:63`、`232`、`265`、`279`、`372`、`430` 等都有标签）；JS 动态生成的按钮需以运行时为准。
- 表单：4 个搜索输入框都有 `aria-label`（`index.html:105`、`231`、`264`、`338`），表单有 `role="search"` 和 `autocomplete="off"`（`98`、`262`、`334`），并已拦截提交。
- 对话框：modal 有 `role=dialog`/`aria-modal`/`aria-labelledby`（`index.html:429`），焦点陷阱与关闭焦点还原已实现，剩余 Shift+Tab 问题见 P1-1；打开 modal 时背景元素没有 `inert`/`aria-hidden`，建议补上。
- 标题层级：首页有唯一 `<h1>`（`index.html:96`），城市结果用 `<h2>`（`367`），弹窗用 `<h2>`（`app.js:477`、`520`）；地图视图缺页级 `<h1>`（`index.html:258-260`），属 P2 语义项。
- 键盘可达性：FAB、关闭按钮、图例头都是原生 button（`index.html:269`、`279`、`314`），可 Tab/Enter；Leaflet 地图容器有 `role="application"`（`260`）并依赖 Leaflet 自带键盘处理；搜索建议还没有方向键导航（P2-1）。移动端图层面板打开后不接管焦点（P1-3）。
- 触控目标：见 P2-5；`aria-expanded` 的初始值缺失见 P1-3。

### 4.4 设计一致性

- 颜色：变量体系完整（浅/暗主题均有 surface/ink/muted/accent/on-accent 等），按钮与选中态已统一使用 `--on-accent` / `--accent-ink`；剩余小号 accent 文本和选择框箭头写死颜色是主要偏差。
- 字体：`--serif`、`--sans`、`--mono` 走系统字体栈，无网络字体加载与 FOUT/FOIT 风险；微字较多（9–10px）是移动端可读性问题。
- 圆角/阴影/间距：卡片、按钮、面板大多复用 `--radius`/`--shadow` 等变量，整体节奏一致；未发现系统性的圆角或阴影漂移。重复的 `.map-legend` 规则可清理。
- focus-visible：全局焦点规则已覆盖大多数按钮，残留集中在建议项、目录搜索框和 Leaflet 控件（P2-4）；暗色主题变量引用总体完整，但 `theme-color` 和 select 箭头未跟随主题（P2-9/10）。

## 五、建议的回归验证步骤

1. 浏览器打开首页：确认 Leaflet/ECharts 无控制台报错；检查地图第一次进入时尺寸正确，缩放控件在右下角。
2. 键盘测试：打开“关于”弹窗后，不移动焦点直接按 Shift+Tab；焦点应留在弹窗内，并把焦点还回触发按钮。
3. 手机 390×844：打开图层面板，确认焦点进入 `#closeSheetBtn`、Tab 不落到背景、Esc 关闭后回到 FAB；检查四类输入框聚焦时页面不放大。
4. 844×390 横屏与 1440×480 窗口：检查地图底部 FAB、图例、缩放按钮、attribution 是否完整可见。
5. 暗色主题下抽查小号链接、警告 pill、底部导航激活态，以及 select 下拉箭头和 `meta[name=theme-color]`。
6. 选一个城市查询：确认加载区有读屏播报、结果出现后焦点/播报合理，指标截断在触屏也能查看。

---
*本报告只提出问题和最小修复建议，未改动 `index.html`、`assets/app.js`、`assets/style.css` 或 `data/` 下任何文件。*