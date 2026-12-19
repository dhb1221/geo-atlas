# 寰宇图志 · 界面质检报告（第 1 轮）

> **阶段快照**：本报告写于 `assets/app.js` 尚未实现的早期。文中 2 个 P0（四视图动态加载、默认视图）已在实现阶段修复；之后的焦点、对比度、移动抽屉、短视口和 iOS 输入缩放修复见第 2 轮报告与 `README.md`。

- 检查对象：`index.html`、`assets/style.css`（项目根目录）
- 检查时状态：`assets/app.js` **尚未出现**（截至检查时）；`data/catalog.js`、`data/layers.js` 已存在；`vendor/leaflet.css`、`vendor/leaflet.js`、`vendor/echarts.min.js`、Leaflet 图片均存在；`data/worldbank.js`、`data/cities.js` 尚不存在。
- 方法：只用 read / grep / glob 做静态审查；JS 行为按 HTML/CSS 暴露的 id、class、`hidden`、ARIA 契约推演，不代表已运行验证。未修改任何源码。
- 结论：结构与视觉骨架质量不错（landmark、标题层级、表单 label、focus-visible 基线、响应式、暗色变量都齐），但存在 **2 个阻断级风险（脚本依赖 / 默认视图）**、**一批可稳定复现的布局与无障碍缺陷**。最关键的是：城市搜索下拉定位错了、移动端 `#aboutBtn` 失名、模态框 `aria-labelledby` 指向不存在的节点、暗色主题强调色白字对比度只有约 2.6:1、hero 下拉会被 `overflow:hidden` 裁掉、地图未引入 Leaflet/ECharts 脚本。

---

## 1. 结构语义 / 无障碍

### 1.1 ✅ 已通过
- Landmark 齐全：`<header class="topbar">`（banner，`index.html:45`）、`<nav aria-label="主导航">`（`index.html:53`）、`<main id="main">`（`index.html:70`）、`<footer class="site-footer">`（`index.html:402`）、`<nav aria-label="底部导航">`（`index.html:418`）、地图面板 `<aside aria-label="图层控制">`（`index.html:276`）。两个 nav 名称不重复。
- 视图标题：首页 `h1#home-title`（`index.html:96`）、目录 `h1#catalog-title`（`index.html:224`）、城市 `h1#city-title`（`index.html:330`），各自 `section` 通过 `aria-labelledby` 命名（`index.html:73,221,327`）。目录/首页 h2→h3 层级正常。
- 表单可访问名称：`#heroInput`（`:105`）、`#catalogSearch`（`:231`）、`#mapSearchInput`（`:264`）、`#cityInput`（`:337`）均有 `aria-label`；三个筛选 `select` 用包裹式 `<label><span>…</span><select>`（`:236-238`），`#layerTime`（`:295-296`）、`#opacityRange`（`:300-302`）有 `for` 关联，`<output for="opacityRange">` 正确。
- 图标按钮：`#themeBtn`（`:63`）、`#catalogClear`（`:232`）、`#map` 搜索提交（`:265`）、`#openSheetBtn`（`:269`）、`#closeSheetBtn`（`:279`）、`#shareBtn`（`:370`）、`#modalClose`（`:428`）均有 `aria-label`。
- 跳转链接 `skip-link` 存在（`index.html:43`，样式 `style.css:126-139`）。
- 装饰性 SVG 大部分已 `aria-hidden`；`prefers-reduced-motion` 已处理（`style.css:1942-1949`）。
- 全局 `:focus-visible` 存在（`style.css:107-110`），`button/input/select` 继承字体（`style.css:101`）。

### 1.2 🐞 A1（P1）移动端 `#aboutBtn` 失去可访问名称
- 证据：按钮文本在 `index.html:60-62` 是 `<span>数据说明</span>`，而 `@media (max-width:560px)` 中 `.about-link span { display: none; }`（`assets/style.css:1877`）。按钮上没有 `aria-label`，内部 SVG 也没有 `aria-hidden` 或 `<title>`。`display:none` 的文本不参与 accessible name 计算，移动端该按钮读出来是“按钮”而无名称。
- 最小修复（任选其一，推荐都做）：
  ```html
  <button class="link-btn about-link" type="button" id="aboutBtn" aria-label="数据说明">
    <svg class="icon" aria-hidden="true"><use href="#i-book"/></svg><span>数据说明</span>
  </button>
  ```
  或把 `.about-link span { display:none }` 换成视觉隐藏（`.sr-only`）而不是 `display:none`。

### 1.3 🐞 A2（P1）模态框 `aria-labelledby` 指向不存在的节点；焦点管理无预留
- 证据：`index.html:425-431` 的 `.modal-panel` 已有 `role="dialog" aria-modal="true"`（`:427`），但 `aria-labelledby="modalTitle"` 的目标 id 在静态 HTML 中不存在（已 grep，全文件无 `modalTitle`）。`#modalBody` 由 JS 注入，若注入的 `h2` 不带 `id="modalTitle"`（CSS `.modal-body > h2`、`.about-content h2` 说明确实会注入 h2），对话框就没有可访问名称。
- 焦点管理：`.modal-panel` 无 `tabindex="-1"`（`index.html:427`），HTML/CSS 无焦点陷阱/禁用背景/滚动锁的钩子（`.modal` 只有 `hidden` 切换，`style.css:1567-1584`；全文件无 `body.modal-open` 之类规则）。`aria-modal="true"` 不会自动阻止 Tab 跑到背景。
- 最小修复：
  - `index.html:427` 加 `tabindex="-1"`；`:426` 的 `.modal-backdrop` 加 `aria-hidden="true"`。
  - `style.css` 增补：`body.modal-open { overflow: hidden; }`。
  - `app.js` 打开时：记录 `document.activeElement`，注入内容后 `const h = modalBody.querySelector('h2'); if (h) h.id = 'modalTitle';`，`modal.hidden = false`，加 `modal-open`，把焦点移到关闭按钮或面板；关闭时还原焦点。
  - 键盘：`Escape` 关闭；`Tab` 在 `.modal-panel` 内循环（下面片段可直接用）。更彻底的做法是把弹窗改为原生 `<dialog>` + `showModal()`。
  ```js
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return closeModal();
    if (e.key !== 'Tab') return;
    const list = [...modalPanel.querySelectorAll(
      'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'
    )].filter((el) => el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  ```

### 1.4 🐞 A3（P1）暗色主题下强调色上的白字对比度严重不足
- 证据：`.btn.primary { background: var(--accent); color: #fff; }`（`style.css:182`）、`.search-submit`（`:486-487`）、`.popup-btn`（`:1363-1364`）、`.layer-item.is-active .layer-check`（`:1195`）、`::selection`（`:105`）、`.map-search-btn:hover`（`:1268`）。
  - 浅色：白字 on `--accent #c0602c`（`:20`）约 **4.24:1**（13px 正文未达 4.5:1）。
  - 暗色：白字 on `--accent #e88a52`（`:51`）约 **2.56:1**，文本与图形（图标需 3:1）都不达标。
- 最小修复：新增 `--on-accent` 变量并在上述选择器使用：
  ```css
  :root { --on-accent: #fff; }
  html[data-theme="dark"] { --on-accent: #0c1513; }
  .btn.primary, .search-submit, .popup-btn,
  .layer-item.is-active .layer-check, ::selection { color: var(--on-accent); }
  .map-search-btn:hover { color: var(--on-accent); }
  ```
  （`.popup-btn` 原为 `#fff !important`，需同步去掉写死的颜色。）

### 1.5 🐞 A4（P1）浅色主题的 muted / accent 小字对比度不足
- 证据（按颜色估算）：
  - `--muted #7d887f`（`style.css:17`）在 `--surface #fbf8f1`（`:13`）上约 **3.47:1**，在 `--bg #f4efe3`（`:11`）上约 **3.21:1**，在 `--surface-2 #f1ebde` 上约 **3.0:1**。低于正文 4.5:1。它被大量用于 9.5–12px 小字：`.hint`（`:1104`）、`.panel-note`（`:1227`）、`.legend-note`（`:1335`）、`.leaflet-control-attribution`（`:1342`）、`footer`（`:1668-1669`）、`.base-desc`（`:1142`）、`.map-card-src` 等；placeholder 还额外 `opacity:.85`（`:477`），更差。
  - `--accent #c0602c` 作为文本（`:20`）在 surface 上约 **4.0:1**，用于 `.eyebrow` 10.5px（`:152`）、`.text-btn`（`:228`）、`.text-link`（`:240`）、`.entry-link`（`:699`），小字未达 4.5:1。
  - 暗色 muted `#849189` 在 `#121e1b` 上约 5.2:1，通过；暗色 accent 文本约 6.7:1，通过。
- 最小修复：
  - 浅色 `--muted` 调深到 `#5f6b64`（surface ≈5.2:1、bg ≈4.8:1）；或在所有“小字”处改用 `--ink-2`（`:16`，约 6.8:1）。
  - 文本用途的 accent 统一改用已有 `--accent-ink #a94f1f`（`:21`，surface ≈5.2:1、bg ≈4.8:1），填充/图标仍用 `--accent`。
  - placeholder 去掉 `opacity:.85`，或改用 `--ink-2`。
  - 同时建议把小字下限提到 11–12px（当前多处 9.5/10px：`:1142,1104,1335,1342,1551`），muted 调深后也不能抵消字号过小。

### 1.6 🐞 A5（P1）键盘焦点可见性缺口
- 证据：
  - `.map-search input { outline: 0; }`（`style.css:1250`），而 `.map-search` 没有对应的 `:focus-within` 规则（对比 `.search-field:focus-within` 在 `:461-464`、`.catalog-search:focus-within` 在 `:882`）。地图搜索框键盘聚焦时**没有任何可见指示**。
  - `.suggest-row:hover, .suggest-row:focus-visible { background: var(--surface-2); outline: none; }`（`:599`）——只换底色，`#fbf8f1 → #f1ebde` 亮度差极小，焦点几乎不可见。
  - `.leaflet-bar { overflow: hidden; }`（`:1346`）会把全局 `outline-offset: 2px`（`:107-110`）的焦点框裁掉，Leaflet 缩放按钮焦点不可见。
  - 其余输入依靠容器边框变色（`.search-field`、`.catalog-search`）勉强可见；建议统一加高对比聚焦环。
- 最小修复：
  ```css
  .map-search:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft), var(--shadow); }
  .suggest-row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; background: var(--surface-2); }
  .leaflet-bar a:focus-visible { outline-offset: -2px; }
  ```
  也可在 `.search-field:focus-within, .catalog-search:focus-within` 上追加 `outline: 2px solid var(--accent); outline-offset: 2px;`，让键盘焦点更明确。

### 1.7 🐞 A6（P1/P2）移动端地图抽屉缺少对话框语义、焦点转移与 ARIA 状态
- 证据：`#openSheetBtn`（`index.html:269-272`）没有 `aria-expanded` / `aria-controls="mapPanel"`；`#mapPanel`（`:276`）在 ≤880px 是带遮罩的底部抽屉（`style.css:1801-1820,1835-1844`），但打开后没有把焦点移入、没有焦点陷阱、没有 Escape 关闭约定，遮罩 `.sheet-backdrop`（`:274`）无 `aria-hidden`。关闭态靠 CSS `visibility:hidden`（`:1817`）排除 Tab，这点是好的。
- 最小修复：`#openSheetBtn` 加 `aria-controls="mapPanel" aria-expanded="false"`；JS 打开时置 `aria-expanded="true"`、移除 backdrop 的 `hidden`、加 `is-show`、给面板加 `is-open`、把焦点移到 `#closeSheetBtn`（或面板 `tabindex="-1"`），关闭时反转并把焦点还给 FAB；`≤880px` 时给面板动态加 `role="dialog" aria-modal="true"`（或始终用 `role="dialog"` + `aria-labelledby="sheetTitle"`，给 `h2` 加 id），并加 Tab 循环与 Escape。
- **集成陷阱**：CSS 有 `[hidden] { display: none !important; }`（`style.css:89`），`#sheetBackdrop` 初始带 `hidden`（`index.html:274`）。JS 只加 `.is-show` **不会显示遮罩**，必须同时 `removeAttribute('hidden')`。`.modal`、`#mapLegend`、`#cityResult` 等所有条件 UI 同理。

### 1.8 🐞 A7（P2）地图视图缺 h1；skip-link 目标不可聚焦
- 证据：首页/目录/城市都有 h1（`index.html:96,224,330`），地图视图 `#view-map`（`:258-260`）只有 `aria-label`，没有 h1；`<main id="main">`（`:70`）无 `tabindex="-1"`，点击 `skip-link`（`:43`）后焦点通常仍停在链接上。
- 最小修复：加 `.sr-only` 工具类（目前没有）并在地图视图放 `<h1 class="sr-only">交互地图</h1>`；`<main id="main" tabindex="-1">`，CSS `#main:focus { outline: none; }`。

### 1.9 🐞 A8（P2）搜索建议的 combobox / listbox 语义不完整
- 证据：只有 `#heroSuggest` 有 `role="listbox"`（`index.html:110`）；`#mapSuggest`（`:266`）、`#citySuggest`（`:340`）没有。三个输入框都没有 `role="combobox"`、`aria-autocomplete="list"`、`aria-expanded`、`aria-controls`；生成的 `.suggest-row` 需要有 `role="option"`/`aria-selected`（由 JS 决定，目前看不到）。键盘上下键与 Enter 选择也依赖 JS。
- 最小修复：给三个输入框补 `role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="…Suggest"`；给 `#mapSuggest`、`#citySuggest` 补 `role="listbox"`；JS 渲染时用 `role="option"`，打开/关闭时同步 `aria-expanded`。若不想实现完整 ARIA 模式，至少保证建议项是真实 `<button>`、可 Tab 聚焦、Escape 关闭。

### 1.10 🐞 A9（P2）其他语义与小问题
- `index.html:112` 在普通 `<div class="hero-stats" aria-label="站内数据规模">` 上用 `aria-label`，generic div 不允许命名，会被读屏忽略。改成 `<dl aria-label="…">` 或给该 div 加 `role="group"`。
- 底部/顶部导航的激活项只有 CSS `.is-active`（`style.css:354,1729`），没有 `aria-current="page"`；JS 切换路由时应同步。
- `#cityLoading`（`index.html:350-359`）没有 `role="status"` / `aria-live`，加载和结果替换不会通知读屏；`#cityResult` 出现后也不移动焦点/不公告。建议给 loading 加 `role="status" aria-live="polite"`，结果区加 `aria-busy`，结果渲染后把焦点移到 `#cityName`（加 `tabindex="-1"`）。
- 图例按钮 `#legendToggle`（`index.html:314`）有 `aria-expanded="true"`，但 `.legend-body`（`:317`）没有 id，缺 `aria-controls`；JS 折叠时务必同步 `aria-expanded`（CSS 折叠样式 `style.css:1330-1332` 已齐）。
- 只有 `#heroInput`、`#cityInput` 有 `enterkeyhint="search"`（`index.html:105,337`），`#mapSearchInput`（`:264`）缺。
- `#map` 的 `role="application"`（`index.html:260`）会强制读屏进入应用模式；Leaflet 自身会加 `tabindex=0` 并支持方向键，但用 `role="region"` + 键盘说明会更稳妥。若保留，请在 `#map` 附近提供可见/隐藏的键盘操作提示。
- `#climateChart`（`index.html:379`）只有固定 `aria-label="月平均气温与月降水量组合图"`，ECharts canvas 内数据对读屏不可达；建议用 ECharts 的 `aria` 配置或提供可折叠的数据表/摘要段落。
- `#themeBtn` 的 `aria-label="切换深浅主题"`（`index.html:63`）不说明当前状态/下一步动作；可改为“切换到深色主题/浅色主题”或加 `aria-pressed`。同时图标在 HTML 里写死为 `#i-sun`（`:64`），暗色初始状态需由 JS 切成 `#i-moon`，否则暗色下显示太阳、语义误导。
- `#category chips`、`.scope-btn` 等激活态只有 `.is-active`，建议 JS 加 `aria-pressed`（`:99-102,234`）。
- 触控目标偏小（P2）：`.icon-btn` 40×40（`style.css:194-195`）、`.sheet-close` 在 ≤560px 仅 34px（`:1928`）、`.about-link` 上下 padding 6px（`:209-223,1876`）、`.input-clear` 实际约 23px（`:895-906`）、`.group-chip` 约 25px（`:1148-1157`）、`.legend-head` 无上下 padding（`:1312-1328`）实际高度约 16px。建议关键可点控件至少 44×44（宽高），`.legend-head` 加 `padding: 8px 0;`。

---

## 2. 布局与交互风险（只读 HTML/CSS 推演）

### 2.1 🐞 B1（P1）`#citySuggest` 定位错误——它不是 `.city-search-box` 的子元素，下拉会落在快捷城市下面
- 证据：HTML 中 `#citySuggest` 是 `form#citySearch` 的直接子元素，与 `.search-field.big`、`.quick-cities` 平级（`index.html:334-342`），并且页面里**不存在任何 `.city-search-box` 元素**。CSS 却有 `.city-search-box { position: relative; }`（`style.css:1378`，当前是死规则）。`.city-search` 设为 `position: relative`（`:1377`），`.suggest` 为绝对定位且 `top: calc(100% + 8px)`（`:561-575,1379`）。因此下拉的定位祖先是整个 `<form>`，`top:100%` = 表单底部 + 8px；`.quick-cities` 在表单内部、且在提示框之后（`index.html:341`），一旦 JS 填充了快捷城市，**下拉会被推到快捷城市下方约 40–55px**，与输入框脱节，还可能盖住/错位到下方内容。`#heroSuggest`（form 内最后一个元素，`:110`）和 `#mapSuggest`（`:266`）没有这个问题。
- 最小修复（利用现有 `.city-search-box` CSS）：
  ```html
  <form class="city-search" id="citySearch" role="search" autocomplete="off">
    <div class="city-search-box">
      <div class="search-field big">…</div>
      <div class="suggest city-suggest" id="citySuggest" role="listbox" hidden></div>
    </div>
    <div class="quick-cities" id="quickCities"></div>
  </form>
  ```
  `.suggest` 的 `left/right:0; top:calc(100% + 8px)` 会自动锚定到 `.search-field.big` 的高度；`z-index:200` 足以盖住 `.quick-cities`。同时建议给 `#citySuggest` 补 `role="listbox"`。

### 2.2 🐞 B2（P1）Hero 搜索下拉会被 `.hero { overflow: hidden }` 裁切
- 证据：`.hero { overflow: hidden; }`（`style.css:380`）；`#heroSuggest` 是 `.hero-search`（`:426`，`z-index:10`）内的绝对定位下拉（`index.html:110`），`max-height: min(58vh, 420px)`（`style.css:567`）。在 375×667 这类手机上估算：hero 内边距 + eyebrow + h1 + lead + 范围切换 + 搜索框约 380px，而 `.hero` 总高约 500px，下拉从搜索框底部（约 y=390）开始，最多可到 390+387=777px，**超出 hero 底部的部分会被直接裁掉**（并且 `#heroSuggest` 后面的 hero-stats 仍在 hero 内）。桌面较矮窗口也有同样风险。下拉项多时用户滚动不到后半段。
- 最小修复：
  ```css
  .hero { overflow: visible; overflow-x: clip; }
  .hero-bg { top: 0; } /* 原来靠 .hero overflow:hidden 裁掉 hero-bg 的 inset:-10% 上溢 */
  ```
  或给 `.hero-search` 单独设置不被裁剪的容器（需要 DOM 调整）。`.hero-copy` 已 `z-index:2`、`.hero-search` `z-index:10`，抬开后能压在后续 `.section`（静态定位）之上。`body { overflow-x: hidden }` 仍在，不会产生横向滚动。顺带建议把 body 的 `overflow-x: hidden` 换成 `overflow-x: clip`（`style.css:84`），避免某些 iOS Safari 上 sticky 顶部栏与 `overflow:hidden` 祖先的兼容问题。

### 2.3 🐞 B3（P1）短视口（横屏手机）地图底栏与 FAB 会被裁掉
- 证据：`.map-shell { height: calc(100vh - var(--header-h) - var(--bottom-nav-h)); height: calc(100dvh - …); min-height: 420px; }`（`style.css:1053-1058`），≤880px 又是 `min-height: 360px`（`:1799`），同时 `body.route-map { overflow: hidden }`（`:87`）。横屏 844×390 时可用高度 = 390-60-56 = 274px，但 map-shell 被 `min-height: 360px` 撑高，超出视口的 86px（含底部 FAB/图例/署名区域）**不可滚动、被 `overflow:hidden` 裁掉**。同理桌面矮窗口 <488px 高时 420px 的 min-height 也会溢出。
- 最小修复：`min-height: 0`（或 `min-height: min(360px, calc(100dvh - var(--header-h) - var(--bottom-nav-h)))`）；若想保留绝对下限，则给 `body.route-map` 在 `@media (max-height: 520px)` 下允许 `overflow-y: auto`，确保控件可滚到。另建议 `.map-shell` 的高度计算把顶部 1px 边框算进去或给 topbar 用 `box-shadow`/内边框，差异很小可忽略。

### 2.4 🐞 B4（P1/P2）移动端输入框字号 < 16px，iOS Safari 聚焦会触发自动放大
- 证据：≤560px 时 `#heroInput` 14.5px（`style.css:1882`）、`#cityInput` 14px（`:1905`）、`#mapSearchInput` 12.5px（`:1920`）；目录搜索 14px（`:892`）；筛选 select 12.5px（`:945`）；日期输入 12px（`:1207`）。iOS Safari 对 `<16px` 输入控件聚焦时会放大页面，地图页还叠加 `overflow:hidden`，体验很差。
- 最小修复：在小屏媒体查询里把所有可输入控件提到 16px，视觉字号可用行高/padding 保持紧凑：
  ```css
  @media (max-width: 560px) {
    .search-field input, .catalog-search input, .map-search input,
    .search-field.big input, .select-wrap select, .time-row input[type="date"] { font-size: 16px; }
  }
  ```
  （不要用 `maximum-scale=1` 来规避，会伤害可缩放性。）

### 2.5 🐞 B5（P2）`.metric-value` 不换行可能溢出手机两列指标卡
- 证据：`.metric-value { white-space: nowrap; }`（`style.css:1514`），≤720px `.metric-row` 变 2 列（`:1859`）。在 320px 宽屏下每张卡内容宽度约 108–134px，22px 字号下 GDP 之类长数字或“1.88 万亿美元”很容易超出卡片，由于 body `overflow-x:hidden` 会被直接裁掉/压到邻格。`.cmetric-value` 已有 `ellipsis`（`:1552`），`.metric-value` 没有。
- 最小修复：`.metric-value { white-space: normal; overflow-wrap: anywhere; }` 或加 `overflow:hidden; text-overflow:ellipsis;` 并让 JS 用紧凑单位；也可在 ≤380px 降低字号（当前仅 `.metric-value { font-size:22px }`，`:1913`）。

### 2.6 🐞 B6（P1，JS 协作项）地图缩放控件默认在左上，会被 `.map-search` 盖住；CSS 已假定在右下
- 证据：`.leaflet-control-zoom { margin-right: 14px !important; margin-bottom: 24px !important; }`（`style.css:1371`）与 `.leaflet-bottom.leaflet-right { z-index: 800; }`（`:1372`）明显是按“缩放在右下角”设计的；而 `.map-search` 固定在左上（`left:16px; top:16px; z-index:1200`，`:1229-1243`）。Leaflet 默认 `zoomControl` 位置是 `topleft`、容器 z-index 1000，位于 `.map-search` 下面，会被不透明的搜索框整个盖住，鼠标/触屏点不到缩放按钮。
- 最小修复：`app.js` 建图时显式设置 `zoomControl: false` 后 `L.control.zoom({ position: 'bottomright' }).addTo(map)`；或让 lead 明确改用默认左上并把 `.map-search` 移到右侧/上方避开。请在 app.js 合并时核对。

### 2.7 ✅ 无冲突 / 已正确的项
- **底部导航遮挡**：body 本身没有 `padding-bottom`，但 `.site-footer` 的 `padding-bottom` 包含 `var(--bottom-nav-h)`（`style.css:1651`），所有视图末尾都有 footer；地图视图 footer 隐藏（`:1655`），`.map-shell` 高度已减掉 `--bottom-nav-h`（`:1056-1057`）；`.toast` 的 `bottom` 也加了 `--bottom-nav-h`（`:1629`）。按当前结构不会遮挡内容（横屏问题见 B3）。
- **抽屉样式齐全**：`.map-panel` 手机端固定底部、`transform: translateY(105%)` + `visibility:hidden`（`style.css:1801-1819`），`.is-open` 复位（`:1820`）；`.sheet-backdrop.is-show` 仅在 ≤880px 生效（`:1835-1844`）；`.sheet-close` 仅手机显示（`:1298,1833`）；`.map-fab` 仅手机显示（`:1834`），默认 `display:none`（`:1278`）。JS 只需按 1.7 的契约切换 `is-open`、`is-show` 并移除 backdrop 的 `hidden`。
- **图例折叠**：`.map-legend.is-collapsed` 隐藏 `.legend-body` 并旋转箭头（`style.css:1330-1332`），初始 HTML 无折叠类、`aria-expanded="true"`（`index.html:314`）一致。
- **z-index 层级**：skip link 4000（`:130`）> toast 3000（`:1630`）> modal 2000（`:1567`）> 手机抽屉面板 1500（`:1806`）> 抽屉遮罩 1400（`:1839`）> 手机 FAB/地图搜索/底部导航 1200（`:1277,1233,1692`）> 地图图例 1150（`:1304`）> 桌面 topbar 1000（`:288`）> 桌面地图面板 900（`:1071`）> Leaflet 右下控件 800（`:1372`）。没有相互打架；唯一例外是 Leaflet 默认左上控件（见 B6）。
- **sticky 顶栏高度**：`--header-h: 68px`（桌面）/`60px`（≤880px，`style.css:1753-1755`）与 `.topbar { height: var(--header-h) }`（`:289`）、map-shell 高度计算一致，包含 `border-bottom`（`border-box`，`:68`）。缺少的是 `scroll-padding-top`（当前没有页内锚点导航，影响低，可在做“跳到结果”时再加）。
- **横向溢出**：`body { overflow-x: hidden }`（`:84`）兜底；`.featured-maps/.featured-layers` 手机端的负 margin + 横向滚动（`:1770-1794`）在 `.section` 有右 padding 的情况下是有意设计，目前无可见溢出（建议改 `clip`，见 B2）；`.chart`、`.map-search` 宽度都用 `min(…,100% - …)`，`.city-coords` 有 `overflow-wrap:anywhere`（`:1486`）。除 B5 外未发现必然溢出项。
- **站点滚动锁与路由类**：CSS 依赖 `body.route-map`（`:87,1655`），初始 HTML 是 `route-home`（`index.html:20`）；目前没有 `route-home` 相关样式，JS 必须在路由切换时把 body 的 route 类切对，否则地图页会出现 footer、背景可滚动。列入第 7 节契约。

---

## 3. 资源引用 / 表单 / 脚本

### 3.1 ❌ C1（P0，待 app.js 确认）页面的地图与图表库没有引入
- 证据：`index.html:435-437` 只引入了 `data/catalog.js`、`data/layers.js`、`assets/app.js`。`vendor/leaflet.js`、`vendor/echarts.min.js` 实际存在（且 `vendor/leaflet.css` 已引入，`index.html:17`），但**没有被任何 `<script>` 引用**。如果 `app.js` 直接使用全局 `L` / `echarts`，会立刻 `ReferenceError`，路由初始化失败，结合第 3.3 条会让整站主内容空白。
- 最小修复（若 app.js 不自行动态注入）：
  ```html
  <script src="vendor/leaflet.js" defer></script>
  <script src="vendor/echarts.min.js" defer></script>
  <script src="data/catalog.js" defer></script>
  <script src="data/layers.js" defer></script>
  <script src="assets/app.js" defer></script>
  ```
  全部 `defer` 时按文档顺序执行，Leaflet/ECharts 先于 app.js，数据先于 app.js。如果 lead 打算在 app.js 里动态插入 `<script>` 加载 vendor，请确认加载时序（城市面板可能首屏就要 ECharts）；无论哪种方案，请把 `leaflet.js` 放在 app.js 之前。顺手清理：`vendor/leaflet-src.js` 与 `vendor/leaflet.js` 重复，保留其一即可。
- 另：`data/worldbank.js`、`data/cities.js` 按 `docs/spec.md:11,152-196` 应由数据接口组提供，目前项目里都**不存在**，`index.html` 也没有引用。`data/catalog2.js` 存在但未引用（疑似临时文件）。等文件就位后请把它们加入脚本或由 app.js 懒加载；因为现在城市/国家指标没有静态兜底，若在线接口失败将没有降级路径。

### 3.2 ✅ 本地资源存在性对照表（检查时）
| 引用位置 | 资源 | 状态 |
|---|---|---|
| `index.html:17` | `vendor/leaflet.css` | ✅ 存在；其引用的 `images/layers.png`、`layers-2x.png`、`marker-icon.png`、`marker-icon-2x.png`、`marker-shadow.png` 均存在 |
| `index.html:18` | `assets/style.css` | ✅ 存在；CSS 内无本地 `url()`，只有 select 的 data URI（`style.css:940`） |
| `index.html:435` | `data/catalog.js` | ✅ 存在 |
| `index.html:436` | `data/layers.js` | ✅ 存在 |
| `index.html:437` | `assets/app.js` | ❌ 未就位（lead 编写中，已知） |
| 未引用 | `vendor/leaflet.js`、`vendor/echarts.min.js` | ⚠️ 存在但未加载（C1） |
| 未引用 | `data/worldbank.js`、`data/cities.js` | ❌ 不存在（数据组未就位，见 3.1） |
| 未引用 | `data/catalog2.js` | ⚠️ 存在，疑似临时/备用文件，部署前清理或确认用途 |

### 3.3 ❌ C2（P0）所有视图默认 `display:none`，HTML 没有任何 `is-active` —— 当前 app.js 缺失时主内容区全空
- 证据：`.view { display: none; } .view.is-active { display: block; }`（`style.css:362-363`），而四个视图 `#view-home/#view-catalog/#view-map/#view-city`（`index.html:73,221,258,327`）的 class 都只有 `view`。`assets/app.js` 当前不存在，页脚 CSS/HTML 正常但 `<main>` 中**没有任何可见内容**。即使 app.js 到位，它是 `defer`，浏览器可能在它执行前完成首绘（尤其慢网络/大文件时），用户会看到空白主区；任一前置脚本抛错或 404 都会永久白屏。没有 `<noscript>`。
- 最小修复：
  1. 给首页视图加默认激活：`<section class="view is-active" id="view-home" …>`（JS 路由会立即接管；若担心 `#/catalog` 深链闪一下，可在 `</head>` 前用早执行的小内联脚本按 `location.hash` 预先设置 `is-active`，或给 `html` 加 `data-route` 配合 CSS）。
  2. 在 `<noscript>` 里放明确说明（放在 `<main>` 开头或 `header` 后）：
     ```html
     <noscript><p class="noscript">本页的目录、交互地图与城市气候依赖 JavaScript，请启用后刷新。</p></noscript>
     ```
     并补 `.noscript` 的样式。
  3. 这同样适用于“app.js 报错”的兜底：至少首页静态内容（hero、三个入口卡片、数据来源）能不依赖 JS 可见。

### 3.4 ✅ 脚本顺序与主题初始化
- `data/catalog.js`、`data/layers.js` 在 body 末尾同步执行（`index.html:435-436`），`assets/app.js` 是 `defer`（`:437`）。普通脚本在 defer 之前执行，因此 `window.GEO_CATALOG` / `window.GEO_LAYERS` 先于 app.js 就绪，**当前顺序合理**；若按 C1 给数据脚本也加 `defer`，三者仍按文档顺序执行，依然合理。唯一注意点：若 catalog/layers 文件很大（截图外无法测大小），统一 `defer` 可避免尾端解析阻塞。
- 主题防闪烁：`index.html:10-16` 在 `<head>` 内先读 `localStorage['geo-theme']` 并回退 `prefers-color-scheme`，在样式加载前设置 `data-theme`，正确且包了 try/catch。未监听系统主题变化（仅初始一次），也没有把 `theme-color` meta 同步为暗色（见第 5 节）。

### 3.5 ✅ SVG sprite 引用完整
- 静态 HTML 中实际使用的 `<use href>` id 共 12 个：`#i-globe, #i-book, #i-sun, #i-search, #i-arrow, #i-map, #i-layers, #i-city, #i-close, #i-chevron, #i-pin, #i-share`，全部在 `index.html:22-41` 的 `<symbol>` 中定义，无悬空引用。
- 定义了但静态 HTML 未用的 6 个：`#i-moon, #i-info, #i-chart, #i-image, #i-grid, #i-check`；正好可给 JS 用（主题月亮、图表、空状态、图层勾选等）。app.js 若要用则无需再加 symbol。
- 部分纯装饰 `<svg class="icon">` 未加 `aria-hidden`（如 `index.html:61,64（已有 aria-label 的按钮内）,167,174,181,232,265,279,345,369,370,419-422,428`）。有文字或 `aria-label` 的按钮/链接名称不受影响，但建议统一补 `aria-hidden="true"` 避免个别读屏读出无意义图形。

### 3.6 ⚠️ C3（P1，JS 契约）表单默认行为必须由 app.js 拦截，且表单内生成的按钮要显式 `type="button"`
- 证据：三个表单都没有 `action`/`method`（`index.html:98,262,334`），提交按钮正常（`:106,265,338`）；未加载 app.js 时提交会刷新当前页。静态按钮类型都写对了（除 submit 外全部 `type="button"`，已逐个核对），但 JS 会在**表单内部**生成 `.quick-chip`（`#quickCities` 在 `#citySearch` 内，`:341`）、`.suggest-row`（`#citySuggest` 在表单内 `:340`；`#heroSuggest` `:110`；`#mapSuggest` `:266`）。这些动态按钮如果没有 `type="button"`，点击会触发所在表单的 submit 事件，可能带着当前输入框（或空值）重新查询，而不是使用被点的城市。
- 最小修复（app.js）：对 `#heroSearch`、`#mapSearch`、`#citySearch` 绑定 `submit` 并 `event.preventDefault()`，查询逻辑全走自己的处理函数；渲染 quick chip / suggest row 时一律 `type="button"`（或 click 里 `preventDefault()`）；给 `.suggest-row` 用 `<button>` 以保证键盘可 Tab。
- 表单控件目前都没有 `name` 属性（`index.html:105,231,264,337,296,301,236-238`）。JS 处理时不需要，但如果希望“无 JS 降级提交/浏览器自动填充”更有意义，建议给主搜索加 `name="q"` 等（P2）。

### 3.7 ⚠️ C4（P1，JS 协作项）隐藏视图内初始化 Leaflet/ECharts 的尺寸问题
- 证据：`.view { display:none }`（`style.css:362-363`），地图容器 `#map`（`index.html:260`）在 `#view-map` 内，图表容器 `#climateChart`（`:379`）在 `#cityResult[hidden]`（`:361`）内。若在页面加载时（视图不可见时）就 `L.map('map')` 初始化，Leaflet 会按 0×0 计算；切到 `#/map` 后必须 `map.invalidateSize()`。ECharts 在不可见容器上 `init` 会得到 0 宽，切到城市视图/结果出现后必须 `chart.resize()`（并且暗色切换后要重新设置 option 颜色，因为 `style.css` 的 CSS 变量不会自动进入 canvas）。
- 最小修复（app.js）：路由进入 map 后 `requestAnimationFrame(() => map.invalidateSize())` 再渲染图层；城市结果写入 DOM 并移除 `hidden` 后再 `echarts.init` / `resize`；`resize` 事件监听窗口变化；主题切换时对 ECharts 重新 `setOption` 色板。

### 3.8 ✅ 外链与 Leaflet 资源
- 页脚三个外链（`index.html:411-413`）都带 `target="_blank" rel="noopener"`，合格；可再加 `noreferrer`（非必须）。JS 生成的 `.source-line a`、Leaflet popup 里的外链（`.popup-btn`）由 JS 负责，请同样补 `rel="noopener"`。
- Leaflet CSS 的图片图标路径相对 `vendor/leaflet.css`（`vendor/images/*`）均存在，本地路径方式符合 `docs/spec.md:3-4` 的“全部相对路径、第三方库放 vendor”要求。

---

## 4. 设计一致性

### 4.1 ✅ 做得好的
- 颜色基本走 CSS 变量（`:root` 12-33，暗色 41-66）；背景、表面、文字、描边、强调色、圆角、阴影都有 token。字体三级 `--sans/--serif/--mono`（`:7-9`）。
- 卡片、按钮、表单圆角口径较一致（卡片 22/20/18、控件 10–20、胶囊 999）；阴影主用 `--shadow` / `--shadow-strong`；间距使用 `clamp()` 的节奏统一（section/page/card）。
- 组件状态名统一：`.is-active`（导航/筛选/图层）、`.is-open`（抽屉）、`.is-show`（toast/遮罩）、`.is-collapsed`（图例）、`hidden` 属性（条件 UI），契约清晰（相关行见第 2、7 节）。
- 响应式断点清晰（940/880/720/560/380），`prefers-reduced-motion` 有完整处理（`:1942-1949`），`color-scheme` 在亮/暗都声明（`:38,65`）。

### 4.2 🐞 D1（P2）未使用的 token / 规则
- `--radius: 18px`（`style.css:37`）从未被 `var(--radius)` 引用；所有圆角都是硬编码数字（全文件无 `var(--radius)`）。
- `--gold: #d19a3c`（`:25`）、暗色 `--gold: #d8a753`（`:56`）从未被引用（只有 `--sea`/`--leaf` 被 hero 装饰点用到）。
- `.city-search-box { position: relative; }`（`:1378`）无对应元素（同时是 B1 的修复落点）。
- `.city-error` 系列（`:1460-1472`）在静态 HTML 中不存在（可能由 JS 在城市查询失败时创建；若 app.js 不用请删除）。
- 建议：要么让 `--radius` 参与圆角、`--gold` 使用或删除，保持 token 表干净；`.city-error` 与 app.js 对齐命名（若 JS 用别的类名则会白写样式）。

### 4.3 🐞 D2（P2）硬编码颜色未跟随暗色主题
- 除 1.4 的 `#fff on accent` 外，还有一些写死颜色：`.brand-mark` 渐变与 `#f6eedf`、阴影（`:318-320`）、`.globe` 的 drop-shadow（`:530`）、`.layer-thumb-title` 的白色/文字阴影（`:780-792`，在图片上有暗渐变兜底可接受）、`.layer-thumb-badge`（`:772-773`）、`toString` 不一一列。多数是品牌/图片覆盖层，可接受；但凡是“文字在 `var(--accent)` 上”的（1.4 已列）以及 `::selection` 必须改用变量。
- `.site-footer` 的 `rgba(240,234,220,.62/.64/.84)`（`:1668-1679`）在暗色 footer 背景上对比度约 5:1 以上，可接受；只是写死颜色，不随主题微妙变化，P2。
- 主题切换时 ECharts 色板不会随 CSS 变量变化（见 C4）；Leaflet 底图为亮色影像，暗色模式不强制跟随（可在 `html[data-theme="dark"] .leaflet-tile-pane` 上做轻量 filter，但会改变真实色彩，需谨慎）。

### 4.4 🐞 D3（P2）字体：无网络字体可失败，但中文衬线回退不可控
- 证据：`--serif` 依次为 `"Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", Georgia, "Times New Roman", serif`（`style.css:8`）。页面没有任何 `@font-face` 或字体 CDN `<link>`，所以**不存在网络加载失败/FOUT 问题（好事）**；但 Android 原生通常没有 Songti/STSong/SimSun，也常没有 “Noto Serif SC” 这个家族名，中文字符会落到系统默认无衬线字体（Georgia 不含中文），标题的“纸感衬线”设计在 Android 上会消失。
- 最小修复（二选一）：接受现状并在设计评审里注明；或自托管 Noto Serif SC 的子集/可变字体（放 `vendor/fonts/`，用 `font-display: swap`），但注意中文子集体积（可按常用字裁剪或只用于标题）。这也补充了 `--sans`：Android 系统字体名通常是 `Noto Sans CJK SC`，已列在内，回退安全。
- 字体层级偏小的问题已并入 A4：`.brand-text small` 8.5px（`:328`）、`.cmetric-year` 9px（`:1551`）、`.base-desc` 9.5px（`:1142`）、`.hint` 10px（`:1104`）等，在手机上阅读吃力。

### 4.5 🐞 D4（P2）表单控件边框的非文本对比度偏低
- 证据：`--line-strong: rgba(24,52,48,.24)`（`style.css:19`）合成到 surface 后约为 1.6:1；`.search-field` 用该描边（`:455`），`.catalog-search` 默认无描边只在 focus 时变色（`:877,882`），`--line` 更低（`:18`）。WCAG 1.4.11 对输入边界/状态要求 3:1。输入框本身靠背景色和图标/placeholder 可辨识，但边界不清晰。
- 最小修复（有节制）：只对输入控件把描边提到约 `rgba(24,52,48,.45)`（或 `--ink-2`），暗色对应约 `rgba(236,229,215,.38)`；卡片装饰边框可保持现状。

---

## 5. 空元素 / 占位符 / 首屏 / SEO

### 5.1 占位符与 `hidden` 初态评估
- 合理项：`#statMaps/#statLayers/#statCountries` 用 `—`（`index.html:113-115`）、`#catalogCount` 用 `—`（`:241`）、`#cityResult` 内 `—`（`:364-366,385`）在 JS 填充前是合理的惰性占位；`#catalogEmpty`、`#catalogClear`、`#catalogEnd`、`#cityLoading`、`#cityResult`、`#modal`、`#mapLegend`、`#layerOptionsBlock`、`#timeRow`、`#structureWrap`、`.suggest`、`#sheetBackdrop` 初始 `hidden` 都与其条件渲染逻辑一致（前提是 JS 用 `hidden` 切换，CSS 的 `[hidden]{display:none!important}` 才会生效，`:89`）。
- 小问题（P2）：
  - `#loadMoreBtn` 所在 `.load-more-wrap` 一开始就可见（`index.html:250-253`），而在 JS 填充目录前网格是空的，会短暂出现“显示更多”孤立按钮；建议给按钮或包装器加初始 `hidden`，JS 有数据后再显示。
  - 三个筛选 `<select>` 初始无 `<option>`（`:236-238`），JS 填前是空下拉；可接受的毫秒级闪烁，若有异步失败需做禁用/隐藏处理。
  - `#layerTime` type=date 无初始值（`:296`），由 JS 设置；若 JS 失败显示空日期框。建议在 JS 中按 `timeRange` 设置 `min/max/value`（并在 app.js 里能力检测）。
  - `#cityLoading` 的骨架屏没有 `aria-hidden` 或状态语义（见 A9）。
- `#stat*` 的 `—` 若 JS 永久失败会一直显示；这与 C2 的无 JS 兜底同源，加 `<noscript>` 可缓解。

### 5.2 首屏体验
- 阻塞资源：`<head>` 里只有两份 CSS（Leaflet CSS + style.css）和一小段内联主题脚本（`index.html:10-18`）；无外部字体/分析/图片请求，**首屏网络阻塞很轻**。data 脚本在 body 末同步，app.js defer；如果 catalog/layers 体积大可考虑加 `defer`（顺序不受影响，见 3.4）。
- 主要首屏风险是 C2（主内容默认全隐藏，等 JS）而非资源加载；其次是 C1（若缺 Leaflet/ECharts 脚本，地图/图表不工作）。
- 主题首屏：内联脚本避免亮暗闪烁，正确；但 `#themeBtn` 只显示太阳图标（`index.html:64`），暗色首屏图标语义错误，直到 app.js 修正（A9）。

### 5.3 SEO / 分享 meta
- 已有：`charset`（`:4`）、viewport（`:5`）、`title`（`:6`）、`description`（`:7`）、`theme-color`（`:8`，仅亮色 `#f4efe3`）、内联 favicon（`:9`）、`lang="zh-CN"`。
- 缺失（P2）：
  - `og:title`、`og:description`、`og:type=website`、`og:site_name`、`og:locale=zh_CN`、`twitter:card`；`og:image` 需要静态图片资源（项目里暂无 og 图片），如果分享卡片要图需新增。
  - `theme-color` 只有亮色：建议 `index.html:8` 改为两条 media 版本，或在主题切换函数里同步更新（JS 手动切换优先时用单条带 id 的 meta + JS 更新）：
    ```html
    <meta name="theme-color" content="#f4efe3" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#0c1513" media="(prefers-color-scheme: dark)">
    ```
  - `canonical` 与其他页面级 meta：这是 hash 路由单页，canonical 基本只指向首页；部署域名确定后可加。
  - 无 `apple-touch-icon` / manifest（可选，P2）。
- 分享链接：城市/地图状态若在 hash 中，社交平台抓取只能拿到首页 meta，这是 hash SPA 的固有限制；至少首页 title/description 完整，可接受，不必为此改路由。

---

## 6. 优先级 Bug 清单

### P0（阻断）
1. **P0-1 默认无激活视图，主内容完全依赖 JS；当前 app.js 缺失 → 主区空白。**
   - 证据：`index.html:73,221,258,327`（四视图均无 `is-active`）；`assets/style.css:362-363`；`index.html:435-437`；`assets/app.js` 当前不存在；无 `<noscript>`。
   - 修：给 `#view-home` 加 `is-active`（或 head 内联路由预激活）；加 `<noscript>` 说明；app.js 路由切换负责其余视图。
2. **P0-2 地图/图表库脚本未引入（需 lead 确认 app.js 是否动态加载）。**
   - 证据：`index.html:435-437` 仅三个 script；`vendor/leaflet.js`、`vendor/echarts.min.js` 存在但未被引用；`vendor/leaflet.css` 仅在 `index.html:17` 引入。若 app.js 使用全局 `L` / `echarts` 则为必现崩溃，整站不可用。
   - 修：在 app.js 之前以 `defer` 引入 `vendor/leaflet.js`、`vendor/echarts.min.js`（顺序见 3.1）；若走动态注入，在 app.js 中显式实现并验证时序。

### P1（应修）
1. **B1 城市搜索下拉错位。** 证据：`index.html:334-342`（`#citySuggest` 不在 `.city-search-box` 内，页面根本没有该元素）；`assets/style.css:1377-1379,1386`；`.quick-cities` 增高表单 → 下拉掉到快捷城市下方。修：用 `.city-search-box` 包住 `.search-field.big` + `#citySuggest`（代码见 2.1）。
2. **A1 移动端 `#aboutBtn` 无名。** 证据：`index.html:60-62`；`assets/style.css:1877`。修：加 `aria-label="数据说明"` + `aria-hidden` 图标，或改视觉隐藏。
3. **A2 模态框 `aria-labelledby` 悬空、无焦点管理/滚动锁。** 证据：`index.html:425-431`（`modalTitle` 不存在，panel 无 `tabindex`）；`assets/style.css:1567-1584` 无 `modal-open` 规则。修：JS 给注入的 h2 设 `id="modalTitle"`、panel 加 `tabindex="-1"`、实现焦点陷阱 + Escape + 焦点还原，加 `body.modal-open{overflow:hidden}`。
4. **A3 暗色主题强调色白字对比度 ≈2.56:1。** 证据：`assets/style.css:182,486-487,1363-1364,1195,105` + 暗色 `--accent` `:51`。修：新增 `--on-accent`（暗色用深色）替换写死的 `#fff`。
5. **A4 浅色 muted（≈3.2–3.5:1）与 accent 小字（≈4.0:1）对比不足。** 证据：`assets/style.css:17,20,152,228,240,699,1104,1142,1227,1335,1342,1668-1669`。修：`--muted` 调深为 `#5f6b64`；文本 accent 改用 `--accent-ink`（`:21`）；placeholder 去 opacity。
6. **B2 Hero 下拉被 `overflow:hidden` 裁切。** 证据：`assets/style.css:380,426,567`；`index.html:110`。修：`.hero { overflow: visible; overflow-x: clip; } .hero-bg { top: 0; }`。
7. **A5 地图搜索框键盘无焦点指示；建议项 focus 仅换底色；Leaflet 控件焦点框被裁。** 证据：`assets/style.css:1250,599,1346,107-110`。修：补 `.map-search:focus-within`、`.suggest-row:focus-visible` 描边、`.leaflet-bar a:focus-visible { outline-offset:-2px }`。
8. **B3 横屏/短视口地图底栏不可达。** 证据：`assets/style.css:1056-1058,1799,87`。修：`min-height:0` 或按可用高度计算下限；必要时允许短视口滚动。
9. **B6 Leaflet 默认缩放控件与 `.map-search` 重叠。** 证据：`assets/style.css:1371-1372` 假定 bottomright；`:1229-1243` 搜索框占左上。修：app.js 用 `zoomControl:false` + `L.control.zoom({position:'bottomright'})`。
10. **C3 表单必须 `preventDefault`；表单内动态 quick-chip/suggest 按钮必须 `type="button"`。** 证据：`index.html:98,262,334,341,340,110,266`。修：见 3.6（否则点击城市快捷项可能触发表单提交/刷新）。
11. **A6 手机地图抽屉无焦点转移/Escape/`aria-expanded`，且 backdrop 的 `hidden` 与 `.is-show` 存在集成陷阱。** 证据：`index.html:269-279,274`；`assets/style.css:89,1801-1844`。修：见 1.7（`hidden` 必须移除，不能只加类）。
12. **C4 隐藏视图中的 Leaflet/ECharts 初始化尺寸与主题重绘。** 证据：`assets/style.css:362-363`；`index.html:260,379`。修：进入地图后 `invalidateSize()`；结果可见后初始化/`resize()` 图表；主题切换重设 ECharts 色板。
13. **B4 iOS 输入框 <16px 自动放大。** 证据：`assets/style.css:1882,1905,1920,892,945,1207`。修：见 2.4 的 16px 媒体查询。
14. **资源依赖：`data/worldbank.js`、`data/cities.js` 尚未就位且未被引用（静态兜底缺失）。** 证据：`docs/spec.md:11,152-196`；项目 `data/` 下无这两个文件；`index.html:435-437`。修：文件就位后加入引用/懒加载，或明确本次上线不带该兜底。

### P2（可选/打磨）
1. **A7** 地图视图缺 h1；`main` 无 `tabindex="-1"`：`index.html:258-260,70,43`。修：`.sr-only` h1 + `<main id="main" tabindex="-1">` + `#main:focus{outline:none}`。
2. **A8** 搜索建议 `role=listbox` 不统一、缺 combobox/aria-expanded/aria-controls：`index.html:105,110,264,266,337,340`。
3. **A9** `hero-stats` generic div 上用 aria-label（`index.html:112`）；导航缺 `aria-current`（`index.html:54-57,419-422`）；loading/结果无 aria-live（`:350-361`）；图例缺 `aria-controls`（`:314,317`）；`mapSearchInput` 缺 enterkeyhint（`:264`）；`role=application` 风险（`:260`）；ECharts 数据对读屏不可达（`:379`）；主题按钮状态/图标（`:63-65`）；触控目标偏小（`assets/style.css:194-195,1928,895-906,1148-1157,1312-1328`）。
4. **B5** `.metric-value` nowrap 溢出风险：`assets/style.css:1514,1859,1913`。
5. **D1** 死 token/规则：`--radius`（`:37`）、`--gold`（`:25,56`）、`.city-search-box`（`:1378`，修复 B1 后启用）、`.city-error`（`:1460-1472`，待确认 JS 是否使用）。
6. **D2** 其余硬编码颜色/阴影：`assets/style.css:318-320,530,772-792,1668-1679`；主题切换时 ECharts 重绘（并入 C4）。
7. **D3** 中文字体衬线在 Android 回退不确定：`assets/style.css:8`；整体字号偏小（`:328,1104,1142,1551`）。方案见 4.4。
8. **D4** 输入控件描边非文本对比约 1.6:1：`assets/style.css:18-19,455,877`。
9. **安全区**：`viewport-fit=cover`（`index.html:5`）但 topbar 没有 `env(safe-area-inset-top)`（`assets/style.css:285-294`，`--header-h` 固定 68/60 也不含安全区），刘海屏/独立模式可能顶到状态栏；modal 也没有安全区 padding：`assets/style.css:1567`。修：给 topbar 加 `padding-top: env(safe-area-inset-top)`，并将 `--header-h` 改为 `calc(68px + env(safe-area-inset-top))`（≤880px 同步），modal 加安全区 padding。
10. **SEO/meta**：补 og/twitter 标签、暗色 `theme-color`（`index.html:6-9`）。见 5.3。
11. **空态闪动**：`#loadMoreBtn` / 空 select 初始可见（`index.html:250-253,236-238`）。见 5.1。
12. **`body { overflow-x: hidden }` → `clip`**（`assets/style.css:84`），避免 iOS Safari 上 sticky 兼容问题（并入 B2）。
13. **`.modal`/抽屉/图例等条件 UI 的 `hidden` 切换契约**（`assets/style.css:89`）：JS 一律 `el.hidden = true/false`，不要只切 class（否则 `!important` 会压住 display）。已并入 A6。
14. **`data/catalog2.js` 清理**（存在但未引用），`vendor/leaflet-src.js` 与 `leaflet.js` 去重。见 3.1。

---

## 7. 供 app.js 对齐的契约清单（从 CSS/HTML 反推）

| 项 | 证据 | app.js 必须做什么 |
|---|---|---|
| 路由 | `.view{display:none}` / `.view.is-active`（`style.css:362-363`）；`body.route-*`（`:87,1655`）；`#view-*`（`index.html:73,221,258,327`） | 切换 `.is-active` 的目标视图；`document.body.className` 设 `route-home/catalog/map/city`；地图页让 footer 隐藏、body 滚动锁定；补导航 `.is-active` + `aria-current="page"` |
| 主题 | `html[data-theme]`（`style.css:41`）；`localStorage['geo-theme']`（`index.html:12`）；`#themeBtn`（`:63`） | 点击切换 dataset.theme、写 localStorage、换 `#themeBtn` 内 `<use href>`（sun/moon）、同步 `aria-label`/`theme-color`；ECharts 在主题变更后重设颜色 |
| 条件 UI | `[hidden]{display:none!important}`（`style.css:89`） | 所有显隐用 `el.hidden = true/false`；遮罩需先移除 `hidden` 再加 `.is-show`（A6）；`#mapPanel` + backdrop 用 `is-open`/`is-show` |
| 搜索建议 | `.suggest` 绝对定位（`style.css:561-575`）；`#heroSuggest/#mapSuggest/#citySuggest`（`index.html:110,266,340`） | 城市建议依赖 B1 的 DOM 修复；动态项 `type="button"`（在表单内）且加 `role="option"`；支持键盘上下/Enter/Escape（A8） |
| 表单提交 | 三个 form 无 action（`index.html:98,262,334`） | `submit` 上 `preventDefault()`；quick-chip/suggest 不触发表单提交（C3） |
| 模态框 | `#modal` hidden、`#modalBody`、`#modalTitle` 引用（`index.html:425-431`） | 注入内容时给 h2 设 `id="modalTitle"`；焦点陷阱/Escape/焦点还原/滚动锁（A2） |
| 地图抽屉 | `.map-fab` 仅 ≤880 显示（`style.css:1834`）；`#openSheetBtn/#closeSheetBtn`（`index.html:269,279`） | `aria-expanded` 切换；打开移入焦点；关闭还原；匹配 `matchMedia('(max-width: 880px)')`；断点变化时重置状态 |
| 图例 | `.map-legend` hidden 初态（`index.html:313`）；`.is-collapsed`（`style.css:1330-1332`） | 移除 `hidden` 显示；点击切 `.is-collapsed` + `aria-expanded` + `aria-controls` |
| 地图初始化 | `.view{display:none}`（`style.css:362`）；`#map`（`index.html:260`）；`.leaflet-control-zoom` 边距（`style.css:1371`） | 进入地图视图后 `invalidateSize()`；`zoomControl:false` + 右下角缩放控件（B6）；空/错数据时给出状态提示（现无专用样式，可用 `.empty-state`） |
| 城市结果 | `#cityLoading/#cityResult/#cityEmpty`（`index.html:344-361`）；`.city-error` 样式（`style.css:1460-1472`） | 三态互斥显隐（`hidden`）；结果移除 hidden 后再初始化/`resize()` ECharts；失败时用 `.city-error` 或删掉该无用样式；loading 用 `role=status`（A9） |
| 地图图层 | `#layerOptionsBlock/#timeRow/#structureWrap/#mapLegend` 初态 hidden（`index.html:291,294,389,313`）；`#opacityOut`（`:302`） | 显隐用 `hidden`；`timeRow` 仅 timeKind month/day 显示；`#layerTime` 设 `min/max/value`；opacity input 绑 output 与图层透明度；图例用 stops 渲染 |
| 脚本顺序 | 数据/脚本引用（`index.html:435-437`） | 确认 C1；数据脚本若改 `defer`，app.js 仍最后执行 |

---

*（本报告只提出发现与最小修复建议，没有改动 index.html、assets/style.css 或其它源码。报告路径：`docs/ui-qa-1.md`。）*
