/* ==========================================================================
   寰宇图志 · 前端脚本
   纯静态、无构建步骤；数据来自 data/catalog.js、data/layers.js 以及懒加载的
   data/worldbank.js、data/cities.js。地图与图表库在需要时才载入。
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     基础工具
     ------------------------------------------------------------------------ */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const LEVELS = ['背景', '市', '镇', '村', '块'];
  const CATEGORY_ORDER = ['自然地理', '人文地理', '技术形式', '综合'];
  const PAGE_SIZE = 24;
  const GIBS_BASE = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';
  const POWER_MONTHLY = 'https://power.larc.nasa.gov/api/temporal/monthly/point';
  const POWER_CLIMATOLOGY = 'https://power.larc.nasa.gov/api/temporal/climatology/point';
  const CLIMATE_START_YEAR = 1991;
  const CLIMATE_END_YEAR = 2020;
  const MONTH_DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTH_NAMES = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
  const FEATURED_MAP_NAMES = ['等高线地形图', '气候类型图', '中国地形图', '世界地形图', '人口密度图', '洋流图', '世界政区图', '土地利用图'];
  const FEATURED_LAYER_IDS = ['air-temp', 'precip-daily', 'ndvi', 'truecolor', 'sst', 'night-lights', 'wb-urban-share', 'wb-gdp-total'];
  const DEFAULT_BASE_ID = 'street';
  const DEFAULT_OVERLAY_ID = 'air-temp';
  const QUICK_CITY_NAMES = ['上海', '北京', '广州', '拉萨', '乌鲁木齐', '哈尔滨', '海口', '成都', '纽约', '伦敦', '东京', '开罗'];
  const VIEW_TITLES = {
    home: '寰宇图志 · 全球地理地图图鉴',
    catalog: '地图目录 · 寰宇图志',
    map: '交互地图 · 寰宇图志',
    city: '城市气候与经济 · 寰宇图志'
  };
  const COUNTRY_METRICS = [
    { code: 'NY.GDP.MKTP.CD', label: 'GDP（现价美元）', kind: 'gdp' },
    { code: 'NY.GDP.PCAP.CD', label: '人均 GDP', kind: 'percap' },
    { code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP 年增长率', kind: 'growth' },
    { code: 'SP.POP.TOTL', label: '总人口', kind: 'pop' },
    { code: 'SP.URB.TOTL.IN.ZS', label: '城镇化率', kind: 'pct' },
    { code: 'SP.URB.GROW', label: '城镇人口年增长率', kind: 'pct' },
    { code: 'EN.POP.DNST', label: '人口密度', kind: 'density' },
    { code: 'SL.UEM.TOTL.ZS', label: '失业率', kind: 'pct' },
    { code: 'SP.DYN.LE00.IN', label: '预期寿命', kind: 'years' },
    { code: 'IT.NET.USER.ZS', label: '互联网普及率', kind: 'pct' }
  ];
  const STRUCTURE_METRICS = [
    { code: 'NV.AGR.TOTL.ZS', label: '农业', color: 'var(--leaf, #6f9e5a)' },
    { code: 'NV.IND.TOTL.ZS', label: '工业', color: 'var(--gold, #c79a4a)' },
    { code: 'NV.SRV.TOTL.ZS', label: '服务业', color: 'var(--sea, #3d7f97)' }
  ];
  const RECENT_CITY_KEY = 'geo-atlas-recent-cities';
  const RECENT_CITY_LIMIT = 8;

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }
  function escapeAttr(value) { return escapeHTML(value); }
  function normalizeText(value) {
    return String(value == null ? '' : value)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[’'`´]/g, '')
      .replace(/[‐‑‒–—−]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function formatInt(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('zh-CN') : '—';
  }
  function formatFixed(value, digits = 1) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—';
  }
  function escapeCSSUrl(url) {
    return String(url).replace(/["'()\\]/g, encodeURIComponent);
  }
  function icon(name, className = '') {
    return `<svg class="icon${className ? ' ' + className : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }
  function debounce(fn, wait) {
    let timer = null;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  }
  function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  /* ------------------------------------------------------------------------
     全局状态
     ------------------------------------------------------------------------ */
  const state = {
    catalog: null,
    catalogInfo: null,
    layers: null,
    worldbank: null,
    countries: {},
    iso2to3: new Map(),
    cityRows: null,
    cityToken: 0,
    heroScope: 'map',
    heroSuggestToken: 0,
    citySuggestToken: 0,
    mapSuggestToken: 0,
    mapSearchToken: 0,
    currentCity: null,
    currentClimate: null,
    chart: null,
    map: {
      instance: null,
      promise: null,
      bases: {},
      baseId: null,
      overlayId: null,
      overlayLayer: null,
      overlayRenderer: null,
      time: null,
      opacity: 0.65,
      group: 'all',
      featureLayers: {},
      clickMarker: null,
      locationMarker: null,
      sheetOpen: false,
      sheetTimer: null,
      initializedDefault: false,
      activationToken: 0,
      routeToken: 0
    }
  };
  const catalogState = { q: '', cat: 'all', sub: 'all', tier: 'all', level: 'all', limit: PAGE_SIZE };
  let currentView = null;
  let wbPromise = null;
  let countriesPromise = null;
  let topojsonPromise = null;
  let countryBoundaries = null;
  let cityIndexPromise = null;
  let modalPreviousFocus = null;
  let modalPreviousOverflow = '';
  let sheetPreviousFocus = null;
  let sheetPreviousOverflow = '';
  let sheetMediaQuery = null;
  const suggestionCache = new WeakMap();
  const scriptPromises = new Map();

  /* ------------------------------------------------------------------------
     主题
     ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
    const btn = $('#themeBtn');
    if (btn) {
      btn.setAttribute('aria-label', resolved === 'dark' ? '切换到浅色主题' : '切换到深色主题');
      const use = btn.querySelector('use');
      if (use) use.setAttribute('href', resolved === 'dark' ? '#i-sun' : '#i-moon');
    }
  }
  function redrawChartForTheme() {
    if (currentView !== 'city' || !state.currentClimate || !state.chart) return;
    try { renderClimateChart(state.currentClimate); } catch (err) { console.warn('图表重绘失败', err); }
  }
  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem('geo-theme'); } catch (err) { /* 忽略 */ }
    if (saved !== 'dark' && saved !== 'light') {
      saved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    applyTheme(saved);
    const btn = $('#themeBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem('geo-theme', next); } catch (err) { /* 忽略 */ }
        redrawChartForTheme();
      });
    }
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = (event) => {
        let stored = null;
        try { stored = localStorage.getItem('geo-theme'); } catch (err) { /* 忽略 */ }
        if (stored) return;
        applyTheme(event.matches ? 'dark' : 'light');
        redrawChartForTheme();
      };
      if (mq.addEventListener) mq.addEventListener('change', listener);
      else if (mq.addListener) mq.addListener(listener);
    }
  }

  /* ------------------------------------------------------------------------
     动态脚本与懒加载数据
     ------------------------------------------------------------------------ */
  function loadScript(src) {
    if (scriptPromises.has(src)) return scriptPromises.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.dynamic = 'true';
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromises.delete(src);
        script.remove();
        reject(new Error('脚本加载失败：' + src));
      };
      document.head.appendChild(script);
    });
    scriptPromises.set(src, promise);
    return promise;
  }
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    return loadScript('vendor/leaflet.js').then(() => {
      if (!window.L) {
        discardScript('vendor/leaflet.js');
        throw new Error('地图引擎未就绪');
      }
      return window.L;
    });
  }
  function loadECharts() {
    if (window.echarts) return Promise.resolve(window.echarts);
    return loadScript('vendor/echarts.min.js').then(() => {
      if (!window.echarts) {
        discardScript('vendor/echarts.min.js');
        throw new Error('图表库未就绪');
      }
      return window.echarts;
    });
  }
  function discardScript(src) {
    scriptPromises.delete(src);
    $$('script[data-dynamic="true"]').forEach((script) => {
      if (script.getAttribute('src') === src) script.remove();
    });
  }
  function applyWorldBank(wb) {
    if (!wb) return;
    state.worldbank = wb;
    state.countries = wb.countries || {};
    const map = new Map();
    Object.keys(state.countries).forEach((iso3) => {
      const iso2 = state.countries[iso3] && state.countries[iso3].iso2;
      if (iso2) map.set(String(iso2).toUpperCase(), iso3);
    });
    state.iso2to3 = map;
    updateHomeStats();
  }
  function ensureWorldBank() {
    if (state.worldbank) return Promise.resolve(state.worldbank);
    if (window.GEO_WORLDBANK) {
      applyWorldBank(window.GEO_WORLDBANK);
      return Promise.resolve(state.worldbank);
    }
    if (!wbPromise) {
      wbPromise = loadScript('data/worldbank.js')
        .then(() => {
          if (!window.GEO_WORLDBANK) throw new Error('国家指标数据无效');
          applyWorldBank(window.GEO_WORLDBANK);
          return state.worldbank;
        })
        .catch((err) => { wbPromise = null; throw err; });
    }
    return wbPromise;
  }
  function ensureTopojson() {
    if (window.topojson && typeof window.topojson.feature === 'function') return Promise.resolve(window.topojson);
    if (!topojsonPromise) {
      topojsonPromise = loadScript('vendor/topojson-client.min.js')
        .then(() => {
          if (!window.topojson || typeof window.topojson.feature !== 'function') throw new Error('TopoJSON 转换库未就绪');
          return window.topojson;
        })
        .catch((err) => { topojsonPromise = null; throw err; });
    }
    return topojsonPromise;
  }
  function ensureCountryBoundaries() {
    if (countryBoundaries) return Promise.resolve(countryBoundaries);
    if (!countriesPromise) {
      countriesPromise = Promise.all([loadScript('data/countries.js'), ensureTopojson()])
        .then(() => {
          const raw = window.GEO_COUNTRIES;
          const topo = window.topojson;
          if (!raw || !raw.topology || !topo) throw new Error('国家边界数据无效');
          const object = raw.topology.objects && raw.topology.objects.countries;
          if (!object) throw new Error('国家边界几何缺失');
          const converted = topo.feature(raw.topology, object);
          const features = Array.isArray(converted.features) ? converted.features.slice() : [];
          (Array.isArray(raw.extras) ? raw.extras : []).forEach((feature) => features.push(feature));
          const renderFixes = raw.antimeridianFix && raw.antimeridianFix.geometries ? raw.antimeridianFix.geometries : {};
          if (Object.keys(renderFixes).length) {
            features.forEach((feature) => {
              const iso3 = feature.properties && feature.properties.iso3;
              if (iso3 && renderFixes[iso3] && renderFixes[iso3].type) feature.geometry = renderFixes[iso3];
            });
          }
          if (!features.length) throw new Error('国家边界为空');
          countryBoundaries = { type: 'FeatureCollection', features };
          return countryBoundaries;
        })
        .catch((err) => { countriesPromise = null; throw err; });
    }
    return countriesPromise;
  }
  function buildCityIndex(raw) {
    const rows = [];
    if (!raw || !Array.isArray(raw.rows)) return rows;
    const fields = Array.isArray(raw.fields) && raw.fields.length >= 7
      ? raw.fields
      : ['name', 'zh', 'lat', 'lon', 'cc', 'adm1', 'pop'];
    const at = {};
    fields.forEach((field, index) => { at[field] = index; });
    for (const row of raw.rows) {
      if (!Array.isArray(row)) continue;
      const lat = Number(row[at.lat]);
      const lon = Number(row[at.lon]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const name = String(row[at.name] || '').trim();
      const zh = String(row[at.zh] || '').trim();
      if (!name && !zh) continue;
      const cc = String(row[at.cc] || '').toUpperCase();
      const adm1 = String(row[at.adm1] || '').trim();
      const pop = Number(row[at.pop]) || 0;
      const display = cityLabel({ name, zh, cc });
      rows.push({
        name: name || zh, zh, lat, lon, cc, adm1, pop,
        _hay: normalizeText([name, zh, display, cc, adm1].join(' '))
      });
    }
    return rows;
  }
  function ensureCityIndex() {
    if (state.cityRows) return Promise.resolve(state.cityRows);
    if (window.GEO_CITIES) {
      state.cityRows = buildCityIndex(window.GEO_CITIES);
      return Promise.resolve(state.cityRows);
    }
    if (!cityIndexPromise) {
      cityIndexPromise = loadScript('data/cities.js')
        .then(() => {
          if (!window.GEO_CITIES) throw new Error('地名数据无效');
          state.cityRows = buildCityIndex(window.GEO_CITIES);
          return state.cityRows;
        })
        .catch((err) => { cityIndexPromise = null; throw err; });
    }
    return cityIndexPromise;
  }

  /* ------------------------------------------------------------------------
     提示、弹窗与通用 UI
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2600);
  }

  function openModal(html) {
    const modal = $('#modal');
    if (!modal) return;
    if (state.map.sheetOpen) closeSheet(true);
    if (modal.hidden) {
      modalPreviousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      modalPreviousOverflow = document.body.style.overflow;
    }
    const body = $('#modalBody');
    if (body) body.innerHTML = html;
    modal.hidden = false;
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    setModalBackgroundInert(true);
    const panel = modal.querySelector('.modal-panel');
    if (panel) panel.setAttribute('tabindex', '-1');
    requestAnimationFrame(() => {
      modal.classList.add('is-visible');
      if (panel) panel.focus({ preventScroll: true });
    });
  }
  function closeModal(restoreFocus = true) {
    const modal = $('#modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.classList.remove('is-open', 'is-visible');
    const body = $('#modalBody');
    if (body) body.innerHTML = '';
    document.body.style.overflow = modalPreviousOverflow || '';
    setModalBackgroundInert(false);
    const previous = modalPreviousFocus;
    modalPreviousFocus = null;
    if (restoreFocus && previous && document.contains(previous)) {
      try { previous.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
    }
  }
  function setInert(selectors, on) {
    selectors.forEach((selector) => {
      $$(selector).forEach((el) => {
        if (on) el.setAttribute('inert', '');
        else el.removeAttribute('inert');
      });
    });
  }
  function setModalBackgroundInert(on) {
    setInert(['.topbar', '#main', '.bottom-nav', '.site-footer'], on);
  }
  function setSheetBackgroundInert(on) {
    setInert(['.topbar', '.bottom-nav', '.site-footer', '#openSheetBtn', '.map-search', '#map', '#mapLegend'], on);
  }
  function isSheetMode() {
    return !!(sheetMediaQuery && sheetMediaQuery.matches);
  }
  function focusableWithin(panel) {
    if (!panel) return [];
    return $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', panel)
      .filter((el) => !el.hidden && el.offsetParent !== null);
  }
  function trapFocusWithin(event, panel) {
    if (!panel) return;
    const focusable = focusableWithin(panel);
    if (!focusable.length) {
      event.preventDefault();
      if (panel.hasAttribute('tabindex')) panel.focus({ preventScroll: true });
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (!panel.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
  function getModalFocusable() {
    return focusableWithin($('#modal .modal-panel'));
  }
  function syncSheetSemantics() {
    const panel = $('#mapPanel');
    const fab = $('#openSheetBtn');
    if (!panel) return;
    if (isSheetMode()) {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-labelledby', 'sheetTitle');
      panel.setAttribute('tabindex', '-1');
    } else {
      panel.removeAttribute('role');
      panel.removeAttribute('aria-modal');
      panel.removeAttribute('aria-labelledby');
      panel.removeAttribute('tabindex');
      if (mapState.sheetOpen) closeSheet(true);
    }
    if (fab) fab.setAttribute('aria-expanded', mapState.sheetOpen ? 'true' : 'false');
  }

  function setSuggestLoading(container, title, message) {
    if (!container) return;
    suggestionCache.delete(container);
    container.innerHTML = `<div class="suggest-head">${escapeHTML(title)}</div><div class="suggest-row is-loading"><span class="spinner" aria-hidden="true"></span><span class="suggest-main"><span class="suggest-name">${escapeHTML(message)}</span></span></div>`;
    container.hidden = false;
  }
  function renderSuggestNote(container, title, message) {
    if (!container) return;
    suggestionCache.delete(container);
    container.innerHTML = `<div class="suggest-head">${escapeHTML(title)}</div><div class="suggest-note">${escapeHTML(message)}</div>`;
    container.hidden = false;
  }
  function renderSuggestions(container, entries, title) {
    if (!container) return;
    if (!entries.length) {
      suggestionCache.delete(container);
      container.innerHTML = '';
      container.hidden = true;
      return;
    }
    suggestionCache.set(container, entries);
    const rows = entries.map((entry, index) => {
      if (entry.kind === 'map') {
        const item = entry.item;
        return `<button type="button" class="suggest-row" data-suggest-index="${index}" role="option">
          <span class="s-icon">${icon('map')}</span>
          <span class="suggest-main"><span class="suggest-name">${escapeHTML(item.name)}</span><span class="suggest-sub">${escapeHTML(item.cat)} · ${escapeHTML(item.sub)}</span></span>
          <span class="suggest-tag">${escapeHTML(tierLabel(item.tier))}</span>
        </button>`;
      }
      const city = entry.city;
      return `<button type="button" class="suggest-row" data-suggest-index="${index}" role="option">
        <span class="s-icon">${icon('pin')}</span>
        <span class="suggest-main"><span class="suggest-name">${escapeHTML(cityLabel(city))}</span><span class="suggest-sub">${escapeHTML(citySubtitle(city))}</span></span>
        <span class="suggest-tag">${escapeHTML(cityKind(city))}</span>
      </button>`;
    }).join('');
    container.innerHTML = `<div class="suggest-head"><span>${escapeHTML(title)}</span><span>${entries.length} 条</span></div>${rows}`;
    container.hidden = false;
  }
  function hideSuggestions(container) {
    if (!container) return;
    container.hidden = true;
    container.innerHTML = '';
    suggestionCache.delete(container);
  }
  function hideAllSuggestions() {
    hideSuggestions($('#heroSuggest'));
    hideSuggestions($('#citySuggest'));
    hideSuggestions($('#mapSuggest'));
  }
  function attachSuggestionPicker(container, onPick) {
    if (!container) return;
    container.addEventListener('click', (event) => {
      const row = event.target.closest('.suggest-row[data-suggest-index]');
      if (!row || !container.contains(row)) return;
      event.preventDefault();
      const entries = suggestionCache.get(container) || [];
      const entry = entries[Number(row.dataset.suggestIndex)];
      if (!entry) return;
      hideSuggestions(container);
      onPick(entry);
    });
  }

  function setupGlobalUI() {
    const modalClose = $('#modalClose');
    if (modalClose) modalClose.addEventListener('click', () => closeModal());
    const skipLink = document.querySelector('.skip-link');
    if (skipLink) {
      skipLink.addEventListener('click', (event) => {
        event.preventDefault();
        const main = $('#main');
        if (main) {
          main.focus({ preventScroll: true });
          main.scrollIntoView({ block: 'start' });
        }
      });
    }
    document.addEventListener('click', (event) => {
      const about = event.target.closest('[data-open-about]');
      if (about) { event.preventDefault(); openAbout(); return; }
      const close = event.target.closest('[data-close-modal]');
      if (close) { event.preventDefault(); closeModal(); return; }
      const mapButton = event.target.closest('[data-map-id]');
      if (mapButton) openMapDetail(mapButton.dataset.mapId);
    });
    document.addEventListener('click', (event) => {
      if (event.target.closest('.suggest') || event.target.closest('input')) return;
      hideAllSuggestions();
    });
    document.addEventListener('keydown', (event) => {
      const modal = $('#modal');
      const modalOpen = modal && !modal.hidden;
      if (event.key === 'Escape') {
        if (modalOpen) { closeModal(); event.preventDefault(); return; }
        if (state.map.sheetOpen) { closeSheet(); return; }
        hideAllSuggestions();
        return;
      }
      if (event.key === 'Tab') {
        if (modalOpen) { trapFocusWithin(event, $('#modal .modal-panel')); return; }
        if (state.map.sheetOpen && isSheetMode()) { trapFocusWithin(event, $('#mapPanel')); return; }
      }
    });
    if (!sheetMediaQuery) {
      sheetMediaQuery = window.matchMedia('(max-width: 880px)');
      const onSheetMediaChange = () => syncSheetSemantics();
      if (sheetMediaQuery.addEventListener) sheetMediaQuery.addEventListener('change', onSheetMediaChange);
      else if (sheetMediaQuery.addListener) sheetMediaQuery.addListener(onSheetMediaChange);
    }
    syncSheetSemantics();
    window.addEventListener('resize', debounce(() => {
      if (state.map.instance) state.map.instance.invalidateSize();
      if (state.chart) state.chart.resize();
    }, 180));
  }

  /* ------------------------------------------------------------------------
     数据说明、地图详情弹窗
     ------------------------------------------------------------------------ */
  function aboutHTML() {
    const maps = state.catalogInfo ? state.catalogInfo.total : 0;
    const gibsLayers = overlayList().filter((overlay) => overlay.type === 'gibs').length;
    const wbLayers = overlayList().filter((overlay) => overlay.type === 'worldbank').length;
    const countries = Object.keys(state.countries || {}).length;
    const mapText = maps ? `${formatInt(maps)} 种` : '—';
    const layerText = gibsLayers ? `${formatInt(gibsLayers)} 个` : '—';
    const wbText = wbLayers ? `${formatInt(wbLayers)} 个` : '—';
    const countryText = countries ? `${formatInt(countries)} 个` : '—';
    return `<div class="about-content">
      <p class="eyebrow">ABOUT</p>
      <h2 id="modalTitle">关于这份图志</h2>
      <p class="about-lead">寰宇图志把地理学里最常用的地图类型，按常见度收进一份可检索的图鉴；再给每一种图配上一层能直接看的在线底图，以及按经纬度查询的气候与国家背景。</p>
      <div class="callout"><strong>今天收录：</strong>${escapeHTML(mapText)}地图类型 · ${escapeHTML(layerText)} NASA GIBS 在线专题图层 · ${escapeHTML(wbText)} 世界银行国家着色图层 · ${escapeHTML(countryText)} 个世界银行经济体。</div>
      <h3>数据从哪里来</h3>
      <ul>
        <li><strong>地图目录</strong>：按自然地理、人文地理、技术形式与综合图集整理；常见度分 1–3 级，粒度为背景、市、镇、村、块。每条都附读图要点和参考来源。</li>
        <li><strong>在线图层</strong>：NASA EOSDIS GIBS 的近实时地球观测与专题栅格；世界银行 WDI 的 15 个人文经济指标按国家边界做五级分位数着色（灰色 = 暂无数据）；底图来自 Esri 的街道、卫星影像、地形与浅灰底图；地震要素来自 USGS。</li>
        <li><strong>城市气候</strong>：NASA POWER 的 1991–2020 年逐月气候平均（T2M 气温、PRECTOTCORR 降水率）；降水率按当月天数换算成毫米。</li>
        <li><strong>国家背景</strong>：世界银行世界发展指标（WDI）的年度国家口径数据；年份因指标而异，不代表城市自身统计。</li>
        <li><strong>地名检索</strong>：本地 GeoNames 索引优先；找不到时再使用 Photon / Open-Meteo 地理编码，坐标旁注会写明数据来源。</li>
      </ul>
      <h3>怎么理解这些数字</h3>
      <p>“气候态”是多年平均，不是某一年的天气；月降水柱状图和月气温曲线表达的是典型年份的年内节奏。国家 GDP、城镇化率、预期寿命等指标用于理解城市所在的大环境，不能被当成城市本身的统计。</p>
      <div class="callout">本图鉴用于学习、教学与快速查数。数据随时会更新，正式引用请回到 NASA GIBS、NASA POWER 和世界银行 WDI 的原始页面核对。</div>
      <h3>技术与许可</h3>
      <p>站点是纯静态页面：Leaflet 负责地图，Apache ECharts 负责图表；图层瓦片与外部接口只做浏览器端请求，不在本站保存个人位置。数据说明与来源清单见项目 <code>docs/data-sources.md</code>。</p>
    </div>`;
  }
  function openAbout() {
    openModal(aboutHTML());
  }
  function tierLabel(tier) {
    const map = (state.catalog && state.catalog.meta && state.catalog.meta.tiers) || { 1: '高频核心', 2: '常用进阶', 3: '专业延伸' };
    return map[String(tier)] || map[tier] || ('第 ' + tier + ' 级');
  }
  function levelText(item) {
    const levels = Array.isArray(item.levels) && item.levels.length ? item.levels : ['背景'];
    const last = levels[levels.length - 1];
    return last === '背景' ? '宏观背景' : `可到 ${last}`;
  }
  function openMapDetail(id) {
    const info = state.catalogInfo;
    const item = info ? info.items.find((candidate) => candidate.id === id) : null;
    if (!item) { toast('没有找到这张地图类型'); return; }
    const levels = Array.isArray(item.levels) ? item.levels : [];
    const sources = Array.isArray(item.sources) ? item.sources : [];
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const related = sortCatalogItems(info.items.filter((candidate) => candidate.cat === item.cat && candidate.id !== item.id)).slice(0, 6);
    const liveButton = typeof item.live === 'string' && overlayList().some((overlay) => overlay.id === item.live)
      ? `<a class="btn primary" href="#/map?layer=${encodeURIComponent(item.live)}">查看在线图层</a>`
      : '';
    const html = `<div class="detail-head">
      <p class="detail-kicker">${escapeHTML(item.cat)} · ${escapeHTML(item.sub)}</p>
      <h2 id="modalTitle">${escapeHTML(item.name)}</h2>
      ${item.en ? `<p class="detail-en">${escapeHTML(item.en)}</p>` : ''}
      <p class="detail-desc">${escapeHTML(item.desc || '')}</p>
      <div class="detail-tags"><span class="tag">${escapeHTML(tierLabel(item.tier))}</span>${tags.map((tag) => `<span class="tag">${escapeHTML(tag)}</span>`).join('')}</div>
    </div>
    <div class="detail-section">
      <p class="detail-kicker">可细化粒度</p>
      <div class="detail-levels">${LEVELS.map((level) => `<span class="level-pill${levels.includes(level) ? ' is-capable' : ''}">${level}</span>`).join('')}</div>
      <p class="detail-read">这张图在真实数据中通常可以细化到「${escapeHTML(levels[levels.length - 1] || '背景')}」层级。</p>
    </div>
    <div class="detail-section">
      <h3>怎么读图</h3>
      <p class="detail-read">${escapeHTML(item.read || '暂无读图说明。')}</p>
    </div>
    <div class="detail-section">
      <h3>数据来源参考</h3>
      <ul class="detail-sources">${sources.map((source) => `<li>${escapeHTML(source)}</li>`).join('')}</ul>
    </div>
    ${related.length ? `<div class="detail-section"><h3>相关地图类型</h3><div class="detail-related">${related.map((relatedItem) => `<button type="button" class="chip" data-map-id="${escapeAttr(relatedItem.id)}">${escapeHTML(relatedItem.name)}</button>`).join('')}</div></div>` : ''}
    <div class="detail-actions">${liveButton}<a class="btn${liveButton ? '' : ' primary'}" href="#/map">在地图中探索</a><button type="button" class="btn ghost" data-close-modal>关闭</button></div>`;
    openModal(html);
  }

  /* ------------------------------------------------------------------------
     地图目录：数据整理、筛选与渲染
     ------------------------------------------------------------------------ */
  function isValidSubcat(cat, sub) {
    const info = state.catalogInfo;
    if (!info || !sub) return false;
    if (cat === 'all') return info.cats.some((c) => (info.subcats[c] || []).includes(sub));
    return (info.subcats[cat] || []).includes(sub);
  }
  function normalizeCatalogState() {
    const info = state.catalogInfo;
    if (info) {
      if (catalogState.cat !== 'all' && !info.cats.includes(catalogState.cat)) catalogState.cat = 'all';
      if (catalogState.sub !== 'all' && !isValidSubcat(catalogState.cat, catalogState.sub)) catalogState.sub = 'all';
    } else {
      catalogState.cat = 'all';
      catalogState.sub = 'all';
    }
    catalogState.tier = String(catalogState.tier || 'all');
    if (!['all', '1', '2', '3'].includes(catalogState.tier)) catalogState.tier = 'all';
    if (catalogState.level !== 'all' && !LEVELS.includes(catalogState.level)) catalogState.level = 'all';
    catalogState.q = String(catalogState.q || '').trim();
    catalogState.limit = Math.max(PAGE_SIZE, Number(catalogState.limit) || PAGE_SIZE);
  }
  function initCatalogData() {
    const raw = window.GEO_CATALOG;
    if (!raw || !Array.isArray(raw.items)) throw new Error('地图目录数据未加载');
    const items = raw.items.filter((item) => item && typeof item.name === 'string');
    items.forEach((item, index) => {
      item._order = index;
      item._hay = normalizeText([
        item.name, item.en, item.cat, item.sub, item.desc, item.read,
        (item.sources || []).join(' '), (item.tags || []).join(' '), (item.levels || []).join(' ')
      ].join(' '));
    });
    const cats = [];
    CATEGORY_ORDER.forEach((cat) => { if (items.some((item) => item.cat === cat)) cats.push(cat); });
    items.forEach((item) => { if (item.cat && !cats.includes(item.cat)) cats.push(item.cat); });
    const subcats = {};
    cats.forEach((cat) => { subcats[cat] = []; });
    items.forEach((item) => {
      if (item.cat && item.sub && subcats[item.cat] && !subcats[item.cat].includes(item.sub)) subcats[item.cat].push(item.sub);
    });
    const catRank = new Map(cats.map((cat, index) => [cat, index]));
    const subRank = new Map();
    let rank = 0;
    cats.forEach((cat) => subcats[cat].forEach((sub) => { subRank.set(cat + '\u0000' + sub, rank++); }));
    state.catalog = raw;
    state.catalogInfo = {
      items, cats, subcats, catRank, subRank, total: items.length,
      tiers: (raw.meta && raw.meta.tiers) || { 1: '高频核心', 2: '常用进阶', 3: '专业延伸' }
    };
    normalizeCatalogState();
    buildCatalogSelects();
    renderCategoryChips();
    syncCatalogControls();
    renderCatalog();
  }
  function buildCatalogSelects() {
    const info = state.catalogInfo;
    if (!info) return;
    const tierSelect = $('#tierSelect');
    if (tierSelect) {
      const tiers = info.tiers || {};
      tierSelect.innerHTML = `<option value="all">全部常见度</option>` +
        ['1', '2', '3'].map((value) => `<option value="${value}">${escapeHTML(tiers[value] || ('第 ' + value + ' 级'))}</option>`).join('');
    }
    const levelSelect = $('#levelSelect');
    if (levelSelect) {
      levelSelect.innerHTML = `<option value="all">全部粒度</option>` +
        LEVELS.map((level) => `<option value="${level}">${level === '背景' ? '背景（宏观）' : level}</option>`).join('');
    }
  }
  function populateSubSelect(cat, selected) {
    const select = $('#subSelect');
    const info = state.catalogInfo;
    if (!select) return;
    if (!info) { select.innerHTML = '<option value="all">全部子类</option>'; return; }
    const allOption = `<option value="all">全部子类</option>`;
    if (cat === 'all') {
      const groups = info.cats.map((category) => {
        const subs = info.subcats[category] || [];
        if (!subs.length) return '';
        return `<optgroup label="${escapeAttr(category)}">${subs.map((sub) => `<option value="${escapeAttr(sub)}"${sub === selected ? ' selected' : ''}>${escapeHTML(sub)}</option>`).join('')}</optgroup>`;
      }).join('');
      select.innerHTML = allOption + groups;
    } else {
      select.innerHTML = allOption + (info.subcats[cat] || []).map((sub) => `<option value="${escapeAttr(sub)}"${sub === selected ? ' selected' : ''}>${escapeHTML(sub)}</option>`).join('');
    }
    select.value = selected || 'all';
  }
  function renderCategoryChips() {
    const box = $('#catChips');
    if (!box) return;
    box.innerHTML = `<button type="button" class="chip is-active" data-cat="all">全部</button>`;
    const info = state.catalogInfo;
    if (!info) return;
    const counts = new Map();
    info.items.forEach((item) => counts.set(item.cat, (counts.get(item.cat) || 0) + 1));
    const chips = [`<button type="button" class="chip${catalogState.cat === 'all' ? ' is-active' : ''}" data-cat="all">全部<span class="chip-count">${formatInt(info.total)}</span></button>`];
    info.cats.forEach((cat) => {
      chips.push(`<button type="button" class="chip${catalogState.cat === cat ? ' is-active' : ''}" data-cat="${escapeAttr(cat)}">${escapeHTML(cat)}<span class="chip-count">${formatInt(counts.get(cat) || 0)}</span></button>`);
    });
    box.innerHTML = chips.join('');
  }
  function syncCatalogControls() {
    const search = $('#catalogSearch');
    if (search && search.value !== catalogState.q) search.value = catalogState.q;
    const clear = $('#catalogClear');
    if (clear) clear.hidden = !catalogState.q;
    $$('#catChips .chip').forEach((chip) => {
      const active = (chip.dataset.cat || 'all') === catalogState.cat;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    populateSubSelect(catalogState.cat, catalogState.sub);
    const subSelect = $('#subSelect');
    if (subSelect) subSelect.value = catalogState.sub || 'all';
    const tierSelect = $('#tierSelect');
    if (tierSelect) tierSelect.value = catalogState.tier || 'all';
    const levelSelect = $('#levelSelect');
    if (levelSelect) levelSelect.value = catalogState.level || 'all';
  }
  function filterCatalog(filters) {
    const info = state.catalogInfo;
    if (!info) return [];
    const tokens = normalizeText(filters.q || '').split(' ').filter(Boolean);
    return info.items.filter((item) => {
      if (filters.cat && filters.cat !== 'all' && item.cat !== filters.cat) return false;
      if (filters.sub && filters.sub !== 'all' && item.sub !== filters.sub) return false;
      if (filters.tier && filters.tier !== 'all' && String(item.tier) !== String(filters.tier)) return false;
      if (filters.level && filters.level !== 'all' && !(item.levels || []).includes(filters.level)) return false;
      return tokens.every((token) => item._hay.includes(token));
    });
  }
  function sortCatalogItems(items) {
    const info = state.catalogInfo;
    if (!info) return items.slice();
    return items.slice().sort((a, b) => {
      const tierDiff = (Number(a.tier) || 9) - (Number(b.tier) || 9);
      if (tierDiff) return tierDiff;
      const catDiff = (info.catRank.get(a.cat) ?? 99) - (info.catRank.get(b.cat) ?? 99);
      if (catDiff) return catDiff;
      const subDiff = (info.subRank.get(a.cat + '\u0000' + a.sub) ?? 999) - (info.subRank.get(b.cat + '\u0000' + b.sub) ?? 999);
      if (subDiff) return subDiff;
      return a._order - b._order;
    });
  }
  function catalogSuggestions(q) {
    const info = state.catalogInfo;
    if (!info) return [];
    const query = normalizeText(q);
    if (!query) return [];
    const tokens = query.split(' ');
    const matches = info.items.filter((item) => tokens.every((token) => item._hay.includes(token)));
    return matches.map((item) => {
      const name = normalizeText(item.name);
      const score = name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : 3;
      return { item, score };
    }).sort((a, b) => a.score - b.score || (Number(a.item.tier) || 9) - (Number(b.item.tier) || 9) || a.item._order - b.item._order)
      .slice(0, 7).map((entry) => entry.item);
  }
  function mapCardHTML(item) {
    const sources = Array.isArray(item.sources) ? item.sources : [];
    return `<button type="button" class="map-card" data-map-id="${escapeAttr(item.id)}">
      <span class="map-card-top"><span class="map-card-cat">${escapeHTML(item.cat)} · ${escapeHTML(item.sub)}</span><span class="tier-badge tier-${Number(item.tier) || 3}">${escapeHTML(tierLabel(item.tier))}</span></span>
      <h3>${escapeHTML(item.name)}</h3>
      <p class="map-card-desc">${escapeHTML(item.desc || '')}</p>
      <p class="map-card-read"><span>读图</span>${escapeHTML(item.read || '')}</p>
      <span class="map-card-foot"><span class="map-card-src">来源：${escapeHTML(sources[0] || '—')}</span><span class="map-card-level">${escapeHTML(levelText(item))}</span></span>
    </button>`;
  }
  function catalogNote() {
    const bits = [];
    if (catalogState.q) bits.push(`关键词“${catalogState.q}”`);
    if (catalogState.cat !== 'all') bits.push(catalogState.cat);
    if (catalogState.sub !== 'all') bits.push(catalogState.sub);
    if (catalogState.tier !== 'all') bits.push(tierLabel(catalogState.tier));
    if (catalogState.level !== 'all') bits.push(`可到「${catalogState.level}」`);
    return bits.length ? `筛选：${bits.join(' · ')}` : '按常见度排序';
  }
  function renderCatalog() {
    const grid = $('#catalogGrid');
    const empty = $('#catalogEmpty');
    const more = $('#loadMoreBtn');
    const end = $('#catalogEnd');
    const count = $('#catalogCount');
    const note = $('#catalogActiveNote');
    if (!grid) return;
    const info = state.catalogInfo;
    if (!info) {
      grid.innerHTML = '';
      if (count) count.textContent = '目录数据暂时不可用';
      if (note) note.textContent = '';
      if (empty) empty.hidden = true;
      if (more) more.hidden = true;
      if (end) end.hidden = true;
      return;
    }
    const filtered = sortCatalogItems(filterCatalog(catalogState));
    const shown = filtered.slice(0, catalogState.limit);
    grid.innerHTML = shown.map(mapCardHTML).join('');
    const hasFilter = Boolean(catalogState.q || catalogState.cat !== 'all' || catalogState.sub !== 'all' || catalogState.tier !== 'all' || catalogState.level !== 'all');
    if (count) count.textContent = hasFilter ? `${formatInt(filtered.length)} / ${formatInt(info.total)} 张` : `共 ${formatInt(info.total)} 张`;
    if (note) note.textContent = catalogNote();
    if (empty) empty.hidden = filtered.length !== 0;
    if (more) {
      more.hidden = filtered.length === 0 || filtered.length <= catalogState.limit;
      more.textContent = `显示更多（剩余 ${formatInt(Math.max(filtered.length - catalogState.limit, 0))} 张）`;
    }
    if (end) end.hidden = filtered.length === 0 || filtered.length > catalogState.limit;
  }
  function catalogParamsFromState() {
    const params = new URLSearchParams();
    if (catalogState.q) params.set('q', catalogState.q);
    if (catalogState.cat !== 'all') params.set('cat', catalogState.cat);
    if (catalogState.sub !== 'all') params.set('sub', catalogState.sub);
    if (catalogState.tier !== 'all') params.set('tier', catalogState.tier);
    if (catalogState.level !== 'all') params.set('level', catalogState.level);
    return params;
  }
  function syncCatalogHash() {
    if (currentView !== 'catalog') return;
    replaceHash('catalog', catalogParamsFromState());
  }
  function applyCatalogParams(params) {
    catalogState.q = (params.get('q') || '').trim();
    catalogState.cat = params.get('cat') || 'all';
    catalogState.sub = params.get('sub') || 'all';
    catalogState.tier = params.get('tier') || 'all';
    catalogState.level = params.get('level') || 'all';
    catalogState.limit = PAGE_SIZE;
    normalizeCatalogState();
    renderCategoryChips();
    syncCatalogControls();
    renderCatalog();
  }
  function updateCatalogState(patch, options = {}) {
    if (currentView !== 'catalog') return;
    Object.assign(catalogState, patch);
    if (options.resetLimit !== false) catalogState.limit = PAGE_SIZE;
    normalizeCatalogState();
    renderCategoryChips();
    syncCatalogControls();
    renderCatalog();
    if (options.sync !== false) syncCatalogHash();
  }
  function resetCatalogFilters() {
    updateCatalogState({ q: '', cat: 'all', sub: 'all', tier: 'all', level: 'all' });
  }
  function setupCatalogControls() {
    const search = $('#catalogSearch');
    const clear = $('#catalogClear');
    const runSearch = debounce(() => {
      if (currentView !== 'catalog') return;
      updateCatalogState({ q: ($('#catalogSearch') && $('#catalogSearch').value || '').trim() });
    }, 180);
    if (search) search.addEventListener('input', runSearch);
    if (clear) {
      clear.addEventListener('click', () => {
        if (search) search.value = '';
        updateCatalogState({ q: '' });
        if (search) search.focus();
      });
    }
    const chips = $('#catChips');
    if (chips) {
      chips.addEventListener('click', (event) => {
        const chip = event.target.closest('.chip[data-cat]');
        if (!chip) return;
        updateCatalogState({ cat: chip.dataset.cat || 'all' });
      });
    }
    ['subSelect', 'tierSelect', 'levelSelect'].forEach((id) => {
      const select = $('#' + id);
      if (!select) return;
      select.addEventListener('change', () => {
        if (id === 'subSelect') updateCatalogState({ sub: select.value || 'all' });
        else if (id === 'tierSelect') updateCatalogState({ tier: select.value || 'all' });
        else updateCatalogState({ level: select.value || 'all' });
      });
    });
    const reset = $('#resetFilters');
    if (reset) reset.addEventListener('click', resetCatalogFilters);
    const emptyReset = $('#emptyReset');
    if (emptyReset) emptyReset.addEventListener('click', resetCatalogFilters);
    const more = $('#loadMoreBtn');
    if (more) {
      more.addEventListener('click', () => {
        if (currentView !== 'catalog') return;
        catalogState.limit += PAGE_SIZE;
        renderCatalog();
      });
    }
  }
  function handleCatalogRoute(params) {
    applyCatalogParams(params);
  }

  /* ------------------------------------------------------------------------
     首页精选
     ------------------------------------------------------------------------ */
  function overlayList() {
    return state.layers && Array.isArray(state.layers.overlays) ? state.layers.overlays : [];
  }
  function baseList() {
    return state.layers && Array.isArray(state.layers.bases) ? state.layers.bases : [];
  }
  function featureList() {
    return state.layers && Array.isArray(state.layers.features) ? state.layers.features : [];
  }
  function overlayTileUrl(overlay, time, z, y, x) {
    const tileTime = time || (overlay.timeKind === 'static' ? 'default' : overlay.defaultTime) || 'default';
    const tms = overlay.tms || `GoogleMapsCompatible_Level${overlay.maxNativeZoom || 6}`;
    const ext = overlay.ext || 'png';
    return `${GIBS_BASE}/${encodeURIComponent(overlay.layer)}/default/${tileTime}/${tms}/${z}/${y}/${x}.${ext}`;
  }
  function sanitizeBaseUrl(url) {
    return String(url || '').replace(/\{r\}/g, '').replace(/\{s\}/g, 'a');
  }
  function baseSwatchUrl(base) {
    return sanitizeBaseUrl(base.url)
      .replace(/\{z\}/g, '1').replace(/\{x\}/g, '1').replace(/\{y\}/g, '0');
  }
  function layerLegendGradient(overlay) {
    const stops = overlay && overlay.legend && Array.isArray(overlay.legend.stops) ? overlay.legend.stops.slice() : [];
    if (!stops.length) return 'linear-gradient(90deg, var(--sea, #3d7f97), var(--leaf, #6f9e5a))';
    stops.sort((a, b) => Number(a.v) - Number(b.v));
    return `linear-gradient(90deg, ${stops.map((stop) => stop.c).join(', ')})`;
  }
  function shortSource(source) {
    const text = String(source || 'NASA GIBS');
    const cut = text.indexOf('·');
    return cut > 0 ? text.slice(0, cut).trim() : text;
  }
  function renderFeaturedMaps() {
    const box = $('#featuredMaps');
    if (!box) return;
    const info = state.catalogInfo;
    if (!info) { box.innerHTML = '<p class="muted-line">目录数据暂时不可用。</p>'; return; }
    const picked = [];
    FEATURED_MAP_NAMES.forEach((name) => {
      const item = info.items.find((candidate) => candidate.name === name);
      if (item && !picked.includes(item)) picked.push(item);
    });
    sortCatalogItems(info.items).forEach((item) => {
      if (picked.length < 8 && !picked.includes(item)) picked.push(item);
    });
    box.innerHTML = picked.slice(0, 8).map((item) => `<button type="button" class="mini-map-card" data-map-id="${escapeAttr(item.id)}">
      <span class="mini-cat">${escapeHTML(item.cat)} · ${escapeHTML(item.sub)}</span>
      <span class="mini-name">${escapeHTML(item.name)}</span>
      <span class="mini-foot"><span class="mini-level">${escapeHTML(levelText(item))}</span>${icon('arrow')}</span>
    </button>`).join('');
  }
  function renderFeaturedLayers() {
    const box = $('#featuredLayers');
    if (!box) return;
    const overlays = overlayList();
    if (!overlays.length) { box.innerHTML = '<p class="muted-line">图层数据暂时不可用。</p>'; return; }
    const picked = [];
    FEATURED_LAYER_IDS.forEach((id) => {
      const overlay = overlays.find((candidate) => candidate.id === id);
      if (overlay && !picked.includes(overlay)) picked.push(overlay);
    });
    overlays.forEach((overlay) => {
      if (picked.length < 8 && !picked.includes(overlay)) picked.push(overlay);
    });
    box.innerHTML = picked.slice(0, 8).map((overlay) => {
      return `<a class="layer-card" href="#/map?layer=${encodeURIComponent(overlay.id)}">
        <span class="layer-thumb" style="${escapeAttr(layerThumbStyle(overlay))}">
          <span class="layer-thumb-badge">${escapeHTML(overlay.group || '专题')}</span>
          <span class="layer-thumb-title">${escapeHTML(overlay.name)}</span>
        </span>
        <span class="layer-card-body">
          <span class="layer-card-desc">${escapeHTML(overlay.desc || '')}</span>
          <span class="layer-legend-bar" style="background:${escapeHTML(layerLegendGradient(overlay))}"></span>
          <span class="layer-card-foot"><span>${escapeHTML(shortSource(overlay.source))}</span>${icon('arrow')}</span>
        </span>
      </a>`;
    }).join('');
  }
  function updateHomeStats() {
    const maps = state.catalogInfo ? state.catalogInfo.total : 0;
    const layers = overlayList().length;
    const countries = Object.keys(state.countries || {}).length;
    const mapEl = $('#statMaps');
    const layerEl = $('#statLayers');
    const countryEl = $('#statCountries');
    if (mapEl) mapEl.textContent = maps ? formatInt(maps) : '—';
    if (layerEl) layerEl.textContent = layers ? formatInt(layers) : '—';
    if (countryEl && countries) countryEl.textContent = formatInt(countries);
  }
  function initHomeContent() {
    renderFeaturedMaps();
    renderFeaturedLayers();
    updateHomeStats();
  }

  /* ------------------------------------------------------------------------
     首页搜索
     ------------------------------------------------------------------------ */
  function setupHero() {
    const form = $('#heroSearch');
    const input = $('#heroInput');
    const suggest = $('#heroSuggest');
    if (!form || !input) return;
    const scopes = $$('.scope-btn', form);
    const setScope = (scope) => {
      state.heroScope = scope === 'city' ? 'city' : 'map';
      scopes.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.scope === state.heroScope));
      input.placeholder = state.heroScope === 'city' ? '如：上海 / 拉萨 / 沙河' : '如：等高线 / 人口密度 / 气候类型';
      input.setAttribute('aria-label', state.heroScope === 'city' ? '搜索城市或地点' : '搜索地图类型');
      hideSuggestions(suggest);
    };
    scopes.forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        if (btn.dataset.scope === state.heroScope) return;
        setScope(btn.dataset.scope);
        if (input.value.trim()) runHeroLookup();
        input.focus();
      });
    });
    async function runHeroLookup() {
      const q = input.value.trim();
      if (!q) { hideSuggestions(suggest); return; }
      if (state.heroScope === 'map') {
        const matches = catalogSuggestions(q);
        if (!matches.length) renderSuggestNote(suggest, '地图类型', '没有匹配的图鉴条目，按回车进入目录搜索。');
        else renderSuggestions(suggest, matches.map((item) => ({ kind: 'map', item })), '地图类型');
        return;
      }
      const token = ++state.heroSuggestToken;
      if (!state.cityRows) {
        setSuggestLoading(suggest, '地点', '正在加载地名库…');
        try { await ensureCityIndex(); } catch (err) {
          if (token !== state.heroSuggestToken) return;
          renderSuggestNote(suggest, '地点', '地名库暂时不可用，按回车联网搜索。');
          return;
        }
      }
      if (token !== state.heroSuggestToken) return;
      const matches = searchCityRows(q, 7);
      if (!matches.length) renderSuggestNote(suggest, '地点', '本地地名库没有匹配，按回车联网搜索。');
      else renderSuggestions(suggest, matches.map((city) => ({ kind: 'city', city })), '地点');
    }
    const lookup = debounce(runHeroLookup, 160);
    input.addEventListener('input', lookup);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const q = input.value.trim();
      if (!q) { input.focus(); return; }
      hideSuggestions(suggest);
      if (state.heroScope === 'city') go('city', { q });
      else go('catalog', { q });
    });
    attachSuggestionPicker(suggest, (entry) => {
      if (entry.kind === 'map') openMapDetail(entry.item.id);
      else if (entry.kind === 'city') openCity(entry.city);
    });
    setScope('map');
  }

  /* ------------------------------------------------------------------------
     地点搜索、地理编码与城市列表
     ------------------------------------------------------------------------ */
  // GeoNames 的中文别名常把简称、别称和繁体并列（如“沪/上海”“紐約/紐約市”）。
  // 展示层只挑一个规范的简体名；原始 zh 字段仍完整保留给搜索使用。
  const TRADITIONAL_CHARS = new Set('乾亞佈佔來侖俁倉倫側傑備兌內凱別則劉劍動務勝勞勢勻匯區參叢吳呂員唄啟喫喬噴國圍園圓圖堅堯場塚塢壟壢壩壺壽夢奧婁孫學宮實寧寶將尋對岡峯峴島峽崑崗崙嵐嶺巖師幹幾庫廈廠廣張強彎後徑徹恆愛慶懷戶捨掃掛揚撫攝敘數斷於時晉曇曉書會東條棗棟棧楊楓榮槤樂樓標樞樹橋檮檳櫚櫻欖欞欽歐歲歷歸氣氷沖涼淚淵淺湊湧湯溝溫滄滿漢澤濃濟濰濱瀋瀘瀝瀨灘灣烏無煙熱燈營爛爾獎獨現瑤瑪環瓊瓏產産畝畢當發盤盧砲硤碼磯礦礫祕禮種穀積窩窪竈筆節範築篠篤簡籠紀約紅紋納紐紗紮細紹結給絨統絲綏綠維網綾綿緒線緣緬縉縣總績繆羅義習聖聞聯聰聲聶脇脫腳臘臨臺與興舊舖舘茲荊莊華萊萬葉蓋蓮蔭蕪蕭薔薩藍蘆蘇蘭虜號蟲衛衞裏補裡覇見覺觀記訥訪設許訶詩詰誇誕語調諏論諫諸諾謝謨謬譚護讓豎豐貝貞貢貫貴買費賀賈賓賴賽贊贛車軍軒輋輔輕輪農連進遊達遜遠遺遼邁邊鄉鄒鄧鄭鄲醫針釧鈴鉾銀銅銚錢錦錫鍋鎌鎭鎮鐘鐵鑼鑽長門開閒間闊關陰陸陽際隨隴雙雜雞雲電霧靈靜韃韋韮頂頃順須頓領頭額顎顏風飛飯飾餅養館饒馬駒騎騰騷驪鬆鬚鬥魚魯鮑鯖鰂鰍鰐鰺鱷鳥鳩鳳鳴鴉鴛鴨鴻鴿鵜鶯鶴鷄鷲鷹鹽麗麥黃點齊齋龍龐龜');
  const CITY_DISPLAY_OVERRIDES = {
    shanghai: ['上海', 'CN'],
    chengdu: ['成都', 'CN'],
    shenzhen: ['深圳', 'CN'],
    hohhot: ['呼和浩特', 'CN'],
    'ürümqi': ['乌鲁木齐', 'CN'],
    urumqi: ['乌鲁木齐', 'CN'],
    'xi’an': ['西安', 'CN'],
    "xi'an": ['西安', 'CN'],
    'new york city': ['纽约', 'US'],
    istanbul: ['伊斯坦布尔', 'TR'],
    dubai: ['迪拜', 'AE']
  };
  // 世界银行没有独立经济体条目的国家/地区代码；用于城市页与列表的中文显示。
  const CC_FALLBACK_NAMES = {
    AI: '安圭拉', AX: '奥兰群岛', BL: '圣巴泰勒米', BQ: '荷兰加勒比区', CK: '库克群岛',
    CX: '圣诞岛', EH: '西撒哈拉', FK: '福克兰群岛', GF: '法属圭亚那', GG: '根西岛',
    GP: '瓜德罗普', GS: '南乔治亚和南桑威奇群岛', MQ: '马提尼克', MS: '蒙特塞拉特',
    NF: '诺福克岛', NU: '纽埃', PN: '皮特凯恩群岛', RE: '留尼汪', SH: '圣赫勒拿',
    SJ: '斯瓦尔巴和扬马延', TF: '法属南部领地', TW: '中国台湾', WF: '瓦利斯和富图纳',
    YT: '马约特'
  };
  function cleanCityZh(zh) {
    const aliases = String(zh || '').split(/[\/／]/).map((s) => s.trim()).filter(Boolean);
    if (!aliases.length) return '';
    const usable = aliases.filter((s) => s.length >= 2);
    const pool = usable.length ? usable : aliases;
    let simplified = pool.filter((s) => !Array.from(s).some((ch) => TRADITIONAL_CHARS.has(ch)));
    if (!simplified.length) simplified = pool;
    const names = simplified.map((s) => (s.length > 2 && s.endsWith('市') ? s.slice(0, -1) : s));
    names.sort((a, b) => a.length - b.length);
    return names[0];
  }
  function cityLabel(city) {
    if (!city) return '未知地点';
    const key = String(city.name || '').toLowerCase();
    const override = CITY_DISPLAY_OVERRIDES[key];
    if (override && (!city.cc || String(city.cc).toUpperCase() === override[1])) return override[0];
    return cleanCityZh(city.zh) || city.zh || city.name || '未知地点';
  }
  function cityKind(city) {
    const pop = Number(city && city.pop) || 0;
    if (pop >= 300000) return '城市';
    if (pop >= 50000) return '城镇';
    return '村镇';
  }
  function countryByCc(cc) {
    if (!cc) return null;
    const info = state.iso2to3.get(String(cc).toUpperCase());
    return info ? state.countries[info] : null;
  }
  function countryName(cc) {
    const direct = state.countries[String(cc || '').toUpperCase()];
    const country = direct || countryByCc(cc);
    return (country && country.name) || CC_FALLBACK_NAMES[String(cc || '').toUpperCase()] || '';
  }
  function adm1Name(city) {
    if (!city) return '';
    if (String(city.cc || '').toUpperCase() === 'TW' && String(city.adm1 || '').toLowerCase() === 'taiwan') return '台湾';
    return city.adm1 || '';
  }
  function citySubtitle(city) {
    const parts = [];
    const adm1 = adm1Name(city);
    if (adm1) parts.push(adm1);
    const name = countryName(city.cc) || city.countryName || city.cc || '';
    if (name) parts.push(name);
    return parts.join(' · ') || '地点';
  }
  function searchCityRows(q, limit = 8) {
    const rows = state.cityRows || [];
    if (!rows.length) return [];
    const base = normalizeText(q);
    if (!base) return [];
    const variants = [base];
    const stripped = base.replace(/(市|县|区|镇|村|乡|街道)$/u, '').trim();
    if (stripped && stripped !== base) variants.push(stripped);
    for (const variant of variants) {
      const tokens = variant.split(' ').filter(Boolean);
      const hits = [];
      for (const row of rows) {
        if (!tokens.every((token) => row._hay.includes(token))) continue;
        const names = [cityLabel(row), row.name]
          .concat(String(row.zh || '').split(/[\/／]/))
          .map((part) => normalizeText(part || ''))
          .filter(Boolean);
        const score = names.includes(variant) ? 0
          : names.some((part) => part.startsWith(variant)) ? 1
          : names.some((part) => part.includes(variant)) ? 2 : 3;
        hits.push({ row, score });
      }
      if (hits.length) {
        hits.sort((a, b) => a.score - b.score || (b.row.pop || 0) - (a.row.pop || 0) || cityLabel(a.row).localeCompare(cityLabel(b.row), 'zh'));
        return hits.slice(0, limit).map((hit) => hit.row);
      }
    }
    return [];
  }
  function cityParams(city) {
    const params = new URLSearchParams();
    const display = cityLabel(city);
    params.set('name', display);
    if (city.name && city.name !== display) params.set('name_en', city.name);
    params.set('lat', Number(city.lat).toFixed(5));
    params.set('lon', Number(city.lon).toFixed(5));
    if (city.cc) params.set('cc', String(city.cc).toUpperCase());
    if (city.adm1) params.set('adm1', city.adm1);
    if (city.pop) params.set('pop', String(Math.round(Number(city.pop))));
    return params;
  }
  function cityFromParams(params) {
    const lat = Number(params.get('lat'));
    const lon = Number(params.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    const display = params.get('name') || params.get('name_en') || '所选位置';
    const nameEn = params.get('name_en') || '';
    return {
      name: nameEn || display,
      zh: display,
      lat, lon,
      cc: (params.get('cc') || '').toUpperCase(),
      adm1: params.get('adm1') || '',
      pop: Number(params.get('pop')) || 0
    };
  }
  function openCity(city) {
    if (!city) return;
    go('city', cityParams(city));
  }
  function loadRecentCities() {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_CITY_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter((city) => city && Number.isFinite(Number(city.lat)) && Number.isFinite(Number(city.lon))).slice(0, RECENT_CITY_LIMIT);
    } catch (err) { return []; }
  }
  function saveRecentCity(city) {
    if (!city) return;
    try {
      const compact = { name: city.name || '', zh: city.zh || '', lat: Number(city.lat), lon: Number(city.lon), cc: city.cc || '', adm1: city.adm1 || '', pop: Number(city.pop) || 0 };
      const list = loadRecentCities().filter((item) => Math.abs(Number(item.lat) - compact.lat) > 0.0001 || Math.abs(Number(item.lon) - compact.lon) > 0.0001);
      list.unshift(compact);
      localStorage.setItem(RECENT_CITY_KEY, JSON.stringify(list.slice(0, RECENT_CITY_LIMIT)));
    } catch (err) { /* 隐私模式下忽略 */ }
  }
  function renderQuickCities() {
    const box = $('#quickCities');
    if (!box) return;
    const entries = [];
    let html = '';
    const recents = loadRecentCities();
    const recentLabels = new Set(recents.slice(0, 5).map((city) => normalizeText(cityLabel(city))));
    if (recents.length) {
      html += '<span class="quick-label">最近</span>';
      recents.slice(0, 5).forEach((city) => {
        const index = entries.push({ city }) - 1;
        html += `<button type="button" class="quick-chip is-recent" data-quick-index="${index}">${escapeHTML(cityLabel(city))}</button>`;
      });
    }
    const remainingQuick = QUICK_CITY_NAMES.filter((name) => !recentLabels.has(normalizeText(name)));
    if (remainingQuick.length) {
      html += '<span class="quick-label">试试</span>';
      remainingQuick.forEach((name) => {
        const index = entries.push({ q: name }) - 1;
        html += `<button type="button" class="quick-chip" data-quick-index="${index}">${escapeHTML(name)}</button>`;
      });
    }
    state.quickEntries = entries;
    box.innerHTML = html;
  }
  function fetchJSON(url, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
      .then((response) => {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .finally(() => clearTimeout(timer));
  }
  async function reverseGeocode(lat, lon) {
    try {
      const data = await fetchJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=zh`, 8000);
      const name = data.city || data.locality || data.principalSubdivision || data.countryName || '所选位置';
      return {
        name, zh: name, lat, lon,
        cc: (data.countryCode || '').toUpperCase(),
        adm1: data.principalSubdivision || '',
        pop: 0,
        countryName: data.countryName || ''
      };
    } catch (err) { /* 继续尝试 Photon */ }
    try {
      const data = await fetchJSON(`https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, 8000);
      const feature = data.features && data.features[0];
      const props = (feature && feature.properties) || {};
      const coords = feature && feature.geometry && feature.geometry.coordinates;
      if (feature && coords) {
        const name = props.name || props.city || props.town || props.village || props.county || '所选位置';
        return {
          name, zh: /[\u3400-\u9fff]/.test(name) ? name : '',
          lat: Number(coords[1]), lon: Number(coords[0]),
          cc: (props.countrycode || '').toUpperCase(),
          adm1: props.state || props.city || '',
          pop: 0
        };
      }
    } catch (err) { /* 地名服务均不可用 */ }
    return { name: '所选位置', zh: '所选位置', lat, lon, cc: '', adm1: '', pop: 0 };
  }
  function mapPhotonFeature(feature) {
    if (!feature) return null;
    const props = feature.properties || {};
    const coords = feature.geometry && feature.geometry.coordinates;
    if (!coords) return null;
    const lat = Number(coords[1]);
    const lon = Number(coords[0]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const name = props.name || props.city || props.town || props.village || props.county || props.locality;
    if (!name) return null;
    const kind = props.osm_value || props.type || '';
    if (['house', 'building', 'street', 'road', 'path', 'footway', 'postcode', 'country', 'state', 'region'].includes(kind)) return null;
    const isChinese = /[\u3400-\u9fff]/.test(name);
    return {
      name, zh: isChinese ? name : '', lat, lon,
      cc: (props.countrycode || '').toUpperCase(),
      adm1: props.state || props.county || props.city || '',
      pop: 0
    };
  }
  async function geocodeOnline(q) {
    const results = [];
    const seen = new Set();
    const add = (city) => {
      if (!city || !Number.isFinite(city.lat) || !Number.isFinite(city.lon)) return;
      const key = `${city.name}|${city.lat.toFixed(3)}|${city.lon.toFixed(3)}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push(city);
    };
    try {
      const data = await fetchJSON(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8`, 9000);
      (data.features || []).forEach((feature) => {
        const city = mapPhotonFeature(feature);
        add(city);
      });
    } catch (err) { /* 尝试下一个服务 */ }
    if (!results.length) {
      const variants = [q];
      const stripped = q.replace(/(市|县|区|镇|村|乡|街道)$/u, '').trim();
      if (stripped && stripped !== q) variants.push(stripped);
      for (const variant of variants) {
        try {
          const data = await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(variant)}&count=6&language=zh&format=json`, 9000);
          (data.results || []).forEach((result) => {
            const name = result.name || '';
            if (!name) return;
            add({
              name, zh: name,
              lat: Number(result.latitude), lon: Number(result.longitude),
              cc: (result.country_code || '').toUpperCase(),
              adm1: result.admin1 || '',
              pop: Number(result.population) || 0,
              countryName: result.country || ''
            });
          });
          if (results.length) break;
        } catch (err) { /* 下一个变体 */ }
      }
    }
    return results.slice(0, 8);
  }
  async function resolveCityQuery(q) {
    const query = String(q || '').trim();
    if (!query) return null;
    try {
      await ensureCityIndex();
      const local = searchCityRows(query, 1);
      if (local.length) return local[0];
    } catch (err) { /* 本地索引不可用时继续联网 */ }
    const online = await geocodeOnline(query);
    return online[0] || null;
  }

  /* ------------------------------------------------------------------------
     气候与国家指标
     ------------------------------------------------------------------------ */
  async function fetchClimateMonthly(lat, lon) {
    const url = `${POWER_MONTHLY}?parameters=T2M,PRECTOTCORR&community=RE&longitude=${encodeURIComponent(lon.toFixed(4))}&latitude=${encodeURIComponent(lat.toFixed(4))}&format=JSON&start=${CLIMATE_START_YEAR}&end=${CLIMATE_END_YEAR}`;
    const data = await fetchJSON(url, 20000);
    const parameter = data && data.properties && data.properties.parameter;
    if (!parameter || !parameter.T2M || !parameter.PRECTOTCORR) throw new Error('气候接口返回格式异常');
    const temperatureByMonth = Array.from({ length: 12 }, () => []);
    const precipByMonth = Array.from({ length: 12 }, () => []);
    Object.keys(parameter.T2M).forEach((key) => {
      const match = /^(\d{4})(\d{2})$/.exec(key);
      if (!match) return;
      const year = Number(match[1]);
      const month = Number(match[2]);
      if (year < CLIMATE_START_YEAR || year > CLIMATE_END_YEAR || month < 1 || month > 12) return;
      const value = Number(parameter.T2M[key]);
      if (Number.isFinite(value) && value > -900) temperatureByMonth[month - 1].push(value);
    });
    Object.keys(parameter.PRECTOTCORR).forEach((key) => {
      const match = /^(\d{4})(\d{2})$/.exec(key);
      if (!match) return;
      const year = Number(match[1]);
      const month = Number(match[2]);
      if (year < CLIMATE_START_YEAR || year > CLIMATE_END_YEAR || month < 1 || month > 12) return;
      const value = Number(parameter.PRECTOTCORR[key]);
      if (Number.isFinite(value) && value > -900) precipByMonth[month - 1].push(value);
    });
    const months = [];
    for (let index = 0; index < 12; index += 1) {
      const temps = temperatureByMonth[index];
      const precip = precipByMonth[index];
      if (!temps.length || !precip.length) throw new Error('气候接口缺少部分月份数据');
      const meanTemp = temps.reduce((sum, value) => sum + value, 0) / temps.length;
      const meanRate = precip.reduce((sum, value) => sum + value, 0) / precip.length;
      months.push({ month: index + 1, t: meanTemp, p: meanRate * MONTH_DAYS[index] });
    }
    const annualTemp = months.reduce((sum, month) => sum + month.t, 0) / 12;
    const annualPrecip = months.reduce((sum, month) => sum + month.p, 0);
    return { months, annualTemp, annualPrecip, period: `${CLIMATE_START_YEAR}–${CLIMATE_END_YEAR}`, kind: 'monthly', source: 'NASA POWER' };
  }
  async function fetchClimateClimatology(lat, lon) {
    const url = `${POWER_CLIMATOLOGY}?parameters=T2M,PRECTOTCORR&community=RE&longitude=${encodeURIComponent(lon.toFixed(4))}&latitude=${encodeURIComponent(lat.toFixed(4))}&format=JSON`;
    const data = await fetchJSON(url, 15000);
    const parameter = data && data.properties && data.properties.parameter;
    if (!parameter || !parameter.T2M || !parameter.PRECTOTCORR) throw new Error('气候态接口返回格式异常');
    const keys = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const months = keys.map((key, index) => {
      const t = Number(parameter.T2M[key]);
      const rate = Number(parameter.PRECTOTCORR[key]);
      if (!Number.isFinite(t) || !Number.isFinite(rate)) throw new Error('气候态接口缺少月份数据');
      return { month: index + 1, t, p: rate * MONTH_DAYS[index] };
    });
    const annualTemp = months.reduce((sum, month) => sum + month.t, 0) / 12;
    const annualPrecip = months.reduce((sum, month) => sum + month.p, 0);
    const range = String((data.header && data.header.range) || '');
    const periodMatch = range.match(/(\d{4})\s*[-–]\s*(\d{4})/);
    const period = periodMatch ? `${periodMatch[1]}–${periodMatch[2]}` : '2001–2025';
    return { months, annualTemp, annualPrecip, period, kind: 'climatology', source: 'NASA POWER' };
  }
  async function fetchClimate(lat, lon) {
    try { return await fetchClimateMonthly(lat, lon); }
    catch (err) { return fetchClimateClimatology(lat, lon); }
  }
  function resolveCountryByCc(cc) {
    if (!cc) return { iso3: null, country: null };
    const key = String(cc).toUpperCase();
    if (state.countries[key]) return { iso3: key, country: state.countries[key] };
    const iso3 = state.iso2to3.get(key);
    return iso3 && state.countries[iso3] ? { iso3, country: state.countries[iso3] } : { iso3: null, country: null };
  }
  function latestWBPoint(indicator, iso3) {
    if (!indicator || !iso3) return null;
    const values = indicator.values && indicator.values[iso3];
    if (!values) return null;
    let point = null;
    if (Array.isArray(values)) {
      if (Array.isArray(values[0])) point = values[0];
      else if (values.length >= 2) point = values;
    }
    if (!point) return null;
    const year = Number(point[0]);
    const value = Number(point[1]);
    if (!Number.isFinite(year) || !Number.isFinite(value)) return null;
    return { year, value };
  }
  function formatWBMetricValue(kind, value) {
    if (!Number.isFinite(value)) return '—';
    if (kind === 'gdp') {
      if (Math.abs(value) >= 1e12) return `${formatFixed(value / 1e12, 1)} 万亿美元`;
      if (Math.abs(value) >= 1e8) return `${formatInt(Math.round(value / 1e8))} 亿美元`;
      return `${formatInt(Math.round(value / 1e4))} 万美元`;
    }
    if (kind === 'percap') return `US$ ${formatInt(Math.round(value))}`;
    if (kind === 'growth' || kind === 'pct') return `${formatFixed(value, 1)}%`;
    if (kind === 'pop') {
      if (Math.abs(value) >= 1e8) return `${formatFixed(value / 1e8, 2)} 亿`;
      if (Math.abs(value) >= 1e4) return `${formatInt(Math.round(value / 1e4))} 万`;
      return formatInt(Math.round(value));
    }
    if (kind === 'density') return `${formatInt(Math.round(value))} 人/km²`;
    if (kind === 'years') return `${formatFixed(value, 1)} 岁`;
    return formatFixed(value, 1);
  }
  function countryMetricHTML(code, label, kind, iso3, wb) {
    const indicator = wb && wb.indicators && wb.indicators[code];
    const point = latestWBPoint(indicator, iso3);
    const year = point ? point.year : '';
    const value = point ? formatWBMetricValue(kind, point.value) : '—';
    return `<div class="cmetric">
      <div class="cmetric-label"><span>${escapeHTML(label)}</span><span class="cmetric-year">${escapeHTML(year || '—')}</span></div>
      <div class="cmetric-value" title="${escapeAttr(point ? `${label} · ${year} · ${value}` : label + ' 暂无数据')}">${escapeHTML(value)}</div>
    </div>`;
  }
  function renderCountryContext(city, wb, wbFailed) {
    const title = $('#countryTitle');
    const yearPill = $('#countryYearPill');
    const proxyNote = $('#proxyNote');
    const metrics = $('#countryMetrics');
    const structureWrap = $('#structureWrap');
    const stackBar = $('#stackBar');
    const stackLegend = $('#stackLegend');
    const foot = $('#countryFoot');
    const { iso3, country } = resolveCountryByCc(city.cc);
    const countryDisplay = (country && country.name) || countryName(city.cc) || city.countryName || city.cc || '未知国家';
    if (title) title.textContent = `${countryDisplay} · 国家背景`;
    if (!wb || wbFailed) {
      if (yearPill) yearPill.textContent = '—';
      if (proxyNote) proxyNote.textContent = '国家年度指标暂时不可用；上方的城市气候仍可参考。';
      if (metrics) metrics.innerHTML = '<p class="muted-line">世界银行 WDI 数据未加载。</p>';
      if (structureWrap) structureWrap.hidden = true;
      if (foot) foot.textContent = '数据来源：World Bank WDI（暂不可用）';
      return;
    }
    if (!iso3) {
      if (yearPill) yearPill.textContent = '—';
      if (proxyNote) proxyNote.textContent = '世界银行 WDI 未收录该经济体，暂无可展示的国家背景指标；上方的城市气候仍可参考。';
      if (metrics) metrics.innerHTML = '<p class="muted-line">该经济体没有世界银行年度指标。</p>';
      if (structureWrap) structureWrap.hidden = true;
      if (foot) foot.textContent = '数据来源：World Bank WDI（未收录该经济体）';
      return;
    }
    const years = [];
    if (metrics) {
      metrics.innerHTML = COUNTRY_METRICS.map((metric) => {
        const indicator = wb.indicators && wb.indicators[metric.code];
        const point = latestWBPoint(indicator, iso3);
        if (point) years.push(point.year);
        return countryMetricHTML(metric.code, metric.label, metric.kind, iso3, wb);
      }).join('');
    }
    const maxYear = years.length ? Math.max(...years) : '';
    if (yearPill) yearPill.textContent = maxYear ? `最新 ${maxYear}` : '—';
    if (proxyNote) {
      proxyNote.textContent = `以下为${countryDisplay}的世界银行年度指标（国家口径），仅作城市背景参考，不代表城市自身数据。`;
    }
    if (foot) {
      const source = (wb.meta && wb.meta.source) || 'World Bank WDI';
      foot.innerHTML = `数据来源：<a href="https://data.worldbank.org/" target="_blank" rel="noopener">${escapeHTML(source)}</a> · 国家口径 · 各指标年份不同`;
    }
    const parts = [];
    STRUCTURE_METRICS.forEach((metric) => {
      const indicator = wb.indicators && wb.indicators[metric.code];
      const point = latestWBPoint(indicator, iso3);
      if (point && point.value > 0) parts.push({ label: metric.label, value: point.value, color: metric.color, year: point.year });
    });
    const sum = parts.reduce((total, part) => total + part.value, 0);
    if (structureWrap && stackBar && stackLegend) {
      if (parts.length >= 2 && sum > 0) {
        structureWrap.hidden = false;
        stackBar.innerHTML = parts.map((part) => `<span class="stack-seg" style="width:${(part.value / sum * 100).toFixed(2)}%;background:${part.color}" title="${escapeAttr(part.label + ' ' + formatFixed(part.value, 1) + '%')}"></span>`).join('');
        stackLegend.innerHTML = parts.map((part) => `<span><i class="stack-dot" style="background:${part.color}"></i>${escapeHTML(part.label)} ${formatFixed(part.value, 1)}%</span>`).join('');
      } else {
        structureWrap.hidden = true;
        stackBar.innerHTML = '';
        stackLegend.innerHTML = '';
      }
    }
  }
  function metricHTML(label, value, unit, sub) {
    return `<div class="metric">
      <div class="metric-label">${escapeHTML(label)}</div>
      <div class="metric-value">${escapeHTML(value)}${unit ? `<small>${escapeHTML(unit)}</small>` : ''}</div>
      <div class="metric-sub">${escapeHTML(sub)}</div>
    </div>`;
  }
  function renderClimateChart(climate) {
    const container = $('#climateChart');
    if (!container) return;
    if (!window.echarts) throw new Error('图表库未加载');
    if (state.chart) { state.chart.dispose(); state.chart = null; }
    const ink = cssVar('--ink', '#1c3330');
    const muted = cssVar('--muted', '#6c7a77');
    const accent = cssVar('--accent', '#c0602c');
    const sea = cssVar('--sea', '#3d7f97');
    const line = cssVar('--line', 'rgba(28,51,48,.12)');
    const surface = cssVar('--surface', '#fffdf8');
    const chart = window.echarts.init(container);
    const months = climate.months.map((month) => MONTH_NAMES[month.month - 1]);
    const temps = climate.months.map((month) => Number(month.t.toFixed(2)));
    const precs = climate.months.map((month) => Math.round(month.p));
    const narrow = window.innerWidth < 620;
    chart.setOption({
      animationDuration: 500,
      color: [sea, accent],
      grid: { left: narrow ? 38 : 46, right: narrow ? 40 : 52, top: 52, bottom: 28, containLabel: false },
      legend: {
        top: 6, itemWidth: 14, itemHeight: 8, itemGap: 14, textStyle: { color: muted, fontSize: 11 },
        data: ['月降水量', '月平均气温']
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: surface,
        borderColor: line,
        textStyle: { color: ink, fontSize: 12 },
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const title = params[0] ? params[0].axisValue : '';
          const rows = params.map((param) => {
            const value = Array.isArray(param.value) ? param.value[1] : param.value;
            const unit = param.seriesName === '月降水量' ? ' mm' : ' °C';
            return `${param.marker}${param.seriesName}：${param.seriesName === '月降水量' ? formatInt(value) : formatFixed(value, 1)}${unit}`;
          });
          return `<div style="font-weight:600;margin-bottom:4px">${escapeHTML(title)}</div>${rows.join('<br>')}`;
        }
      },
      xAxis: {
        type: 'category', data: months, boundaryGap: true,
        axisLine: { lineStyle: { color: line } }, axisTick: { show: false },
        axisLabel: { color: muted, fontSize: 10, interval: narrow ? 1 : 0 }
      },
      yAxis: [
        {
          type: 'value', name: '°C', nameTextStyle: { color: muted, fontSize: 10, padding: [0, 0, 0, -18] },
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: muted, fontSize: 10 },
          splitLine: { lineStyle: { color: line, type: 'dashed' } }
        },
        {
          type: 'value', name: 'mm', nameTextStyle: { color: muted, fontSize: 10, padding: [0, -16, 0, 0] },
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: muted, fontSize: 10 }, splitLine: { show: false }
        }
      ],
      series: [
        {
          name: '月降水量', type: 'bar', yAxisIndex: 1, data: precs,
          barMaxWidth: 18, itemStyle: { color: sea, borderRadius: [4, 4, 0, 0] }
        },
        {
          name: '月平均气温', type: 'line', yAxisIndex: 0, data: temps,
          smooth: true, symbol: 'circle', symbolSize: 5, lineStyle: { width: 2.2, color: accent },
          itemStyle: { color: accent, borderColor: surface, borderWidth: 1.5 }
        }
      ]
    });
    state.chart = chart;
  }
  function renderCityResult(city, climate, wb, wbFailed) {
    const countryLine = $('#cityCountryLine');
    const cityName = $('#cityName');
    const cityMeta = $('#cityMeta');
    const metrics = $('#cityMetrics');
    const pill = $('#climateSourcePill');
    const chart = $('#climateChart');
    const note = $('#climateNote');
    const footnote = $('#cityFootnote');
    const { country } = resolveCountryByCc(city.cc);
    const displayCountry = (country && country.name) || countryName(city.cc) || city.countryName || city.cc || '—';
    if (countryLine) countryLine.textContent = [adm1Name(city), displayCountry].filter(Boolean).join(' · ');
    if (cityName) cityName.textContent = cityLabel(city);
    const lat = city.lat;
    const lon = city.lon;
    const coord = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lon).toFixed(4)}°${lon >= 0 ? 'E' : 'W'}`;
    if (cityMeta) {
      let meta = coord;
      if (city.pop) {
        const pop = Number(city.pop);
        meta += ` · 人口约 ${pop >= 1e8 ? formatFixed(pop / 1e8, 2) + ' 亿' : pop >= 1e4 ? formatInt(Math.round(pop / 1e4)) + ' 万' : formatInt(pop)}`;
      }
      cityMeta.textContent = meta;
    }
    const warm = climate.months.reduce((best, month) => (month.t > best.t ? month : best), climate.months[0]);
    const cold = climate.months.reduce((best, month) => (month.t < best.t ? month : best), climate.months[0]);
    if (metrics) {
      metrics.innerHTML = [
        metricHTML('年均气温', formatFixed(climate.annualTemp, 1), '°C', `NASA POWER ${climate.period} 平均`),
        metricHTML('年降水量', formatInt(Math.round(climate.annualPrecip)), 'mm', `逐月降水率 × 当月天数，${climate.period}`),
        metricHTML('最暖月', MONTH_NAMES[warm.month - 1], '', `月均温 ${formatFixed(warm.t, 1)} °C`),
        metricHTML('最冷月', MONTH_NAMES[cold.month - 1], '', `月均温 ${formatFixed(cold.t, 1)} °C`)
      ].join('');
    }
    if (pill) pill.textContent = `NASA POWER · ${climate.period}`;
    if (chart) chart.setAttribute('aria-label', `${cityLabel(city)} 的月平均气温与月降水量图`);
    if (note) note.textContent = `柱为月降水量（mm），线为月平均气温（°C）。数据为 NASA POWER ${climate.period} 的逐月多年平均，不是某一年的天气。`;
    if (footnote) footnote.textContent = `气候：NASA POWER 月平均态（${climate.period}）；国家指标：世界银行 WDI 国家口径，仅作背景参考。地名与坐标来自 GeoNames / Photon / BigDataCloud。`;
    renderCountryContext(city, wb, wbFailed);
  }

  /* ------------------------------------------------------------------------
     城市页面交互
     ------------------------------------------------------------------------ */
  function ensureCityErrorBox() {
    let box = $('#cityError');
    if (box) return box;
    box = document.createElement('div');
    box.id = 'cityError';
    box.className = 'city-error';
    box.setAttribute('role', 'alert');
    box.hidden = true;
    const empty = $('#cityEmpty');
    if (empty && empty.parentNode) empty.parentNode.insertBefore(box, empty);
    box.addEventListener('click', (event) => {
      if (event.target.closest('[data-city-retry]')) route();
    });
    return box;
  }
  function hideCityError() {
    const box = ensureCityErrorBox();
    box.hidden = true;
    box.innerHTML = '';
  }
  function showCityError(message, retry = true) {
    const box = ensureCityErrorBox();
    box.innerHTML = `<p>${escapeHTML(message)}</p>${retry ? '<button type="button" class="btn ghost small" data-city-retry>重试</button>' : ''}`;
    box.hidden = false;
    const loading = $('#cityLoading');
    const result = $('#cityResult');
    const empty = $('#cityEmpty');
    if (loading) loading.hidden = true;
    if (result) result.hidden = true;
    if (empty) empty.hidden = true;
  }
  function setCityLoading(title, text) {
    hideCityError();
    const empty = $('#cityEmpty');
    const loading = $('#cityLoading');
    const result = $('#cityResult');
    if (empty) empty.hidden = true;
    if (result) result.hidden = true;
    if (loading) loading.hidden = false;
    const titleEl = $('#loadingTitle');
    const textEl = $('#loadingText');
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
  }
  function showCityEmpty() {
    hideCityError();
    const empty = $('#cityEmpty');
    const loading = $('#cityLoading');
    const result = $('#cityResult');
    if (empty) empty.hidden = false;
    if (loading) loading.hidden = true;
    if (result) result.hidden = true;
    state.currentCity = null;
    state.currentClimate = null;
  }
  async function loadAndRenderCity(city, token) {
    if (token !== state.cityToken) return;
    const input = $('#cityInput');
    if (input) input.value = cityLabel(city);
    setCityLoading(`正在读取「${cityLabel(city)}」的气候…`, 'NASA POWER 月平均气候 + 世界银行国家指标');
    const wbRequest = ensureWorldBank().catch(() => null);
    let climate;
    try {
      climate = await fetchClimate(city.lat, city.lon);
    } catch (err) {
      if (token === state.cityToken) showCityError('气候数据读取失败：' + (err && err.message ? err.message : '网络错误') + '。可以稍后重试。');
      return;
    }
    if (token !== state.cityToken) return;
    const wb = await wbRequest;
    const wbFailed = !wb;
    if (token !== state.cityToken) return;
    state.currentCity = city;
    state.currentClimate = climate;
    renderCityResult(city, climate, wb, wbFailed);
    const loading = $('#cityLoading');
    const result = $('#cityResult');
    const empty = $('#cityEmpty');
    if (loading) loading.hidden = true;
    if (result) result.hidden = false;
    if (empty) empty.hidden = true;
    saveRecentCity(city);
    renderQuickCities();
    try {
      await loadECharts();
      if (token !== state.cityToken) return;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      renderClimateChart(climate);
    } catch (err) {
      const chart = $('#climateChart');
      if (chart) chart.innerHTML = '<p class="chart-note">图表库加载失败，暂时不能绘制气温降水图；上方数字仍可使用。</p>';
    }
  }
  async function handleCityRoute(params) {
    const token = ++state.cityToken;
    state.currentCity = null;
    hideCityError();
    const query = (params.get('q') || '').trim();
    const input = $('#cityInput');
    if (query) {
      if (input) input.value = query;
      setCityLoading(`正在查找「${query}」…`, '先查本地地名库，再做在线地理编码');
      try {
        const city = await resolveCityQuery(query);
        if (token !== state.cityToken) return;
        if (!city) {
          showCityError(`没有找到“${query}”。请换一个更常见的地名，或直接输入城市名。`, false);
          return;
        }
        replaceHash('city', cityParams(city));
        await loadAndRenderCity(city, token);
      } catch (err) {
        if (token === state.cityToken) showCityError('查找地点失败：' + (err && err.message ? err.message : '网络错误') + '。', true);
      }
      return;
    }
    const latRaw = params.get('lat');
    const lonRaw = params.get('lon');
    let city = null;
    if (latRaw !== null && lonRaw !== null) city = cityFromParams(params);
    if (city) {
      if (input) input.value = cityLabel(city);
      await loadAndRenderCity(city, token);
      return;
    }
    if (token !== state.cityToken) return;
    if (input) input.value = '';
    showCityEmpty();
    renderQuickCities();
  }
  async function copyCurrentLink() {
    const link = location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
        toast('已复制页面链接');
        return;
      }
    } catch (err) { /* 用旧方法 */ }
    try {
      const area = document.createElement('textarea');
      area.value = link;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      toast(ok ? '已复制页面链接' : '复制失败，请手动复制地址栏');
    } catch (err) { toast('复制失败，请手动复制地址栏'); }
  }
  function setupCityControls() {
    ensureCityErrorBox();
    const form = $('#citySearch');
    const input = $('#cityInput');
    const suggest = $('#citySuggest');
    const quick = $('#quickCities');
    if (form && input) {
      const runSuggest = debounce(async () => {
        const q = input.value.trim();
        if (!q) { hideSuggestions(suggest); return; }
        const token = ++state.citySuggestToken;
        if (!state.cityRows) {
          setSuggestLoading(suggest, '地点', '正在加载地名库…');
          try { await ensureCityIndex(); } catch (err) {
            if (token !== state.citySuggestToken) return;
            renderSuggestNote(suggest, '地点', '地名库暂时不可用，按回车联网搜索。');
            return;
          }
        }
        if (token !== state.citySuggestToken) return;
        const matches = searchCityRows(q, 7);
        if (!matches.length) renderSuggestNote(suggest, '地点', '本地地名库没有匹配，按回车联网搜索。');
        else renderSuggestions(suggest, matches.map((city) => ({ kind: 'city', city })), '地点');
      }, 160);
      input.addEventListener('input', runSuggest);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const q = input.value.trim();
        if (!q) { input.focus(); return; }
        hideSuggestions(suggest);
        go('city', { q });
      });
      attachSuggestionPicker(suggest, (entry) => {
        if (entry.kind === 'city') openCity(entry.city);
      });
    }
    if (quick) {
      quick.addEventListener('click', (event) => {
        const chip = event.target.closest('.quick-chip[data-quick-index]');
        if (!chip) return;
        const entry = (state.quickEntries || [])[Number(chip.dataset.quickIndex)];
        if (!entry) return;
        if (entry.city) openCity(entry.city);
        else if (entry.q) go('city', { q: entry.q });
      });
    }
    const mapBtn = $('#cityMapBtn');
    if (mapBtn) {
      mapBtn.addEventListener('click', () => {
        if (!state.currentCity) return;
        go('map', cityParams(state.currentCity));
      });
    }
    const shareBtn = $('#shareBtn');
    if (shareBtn) shareBtn.addEventListener('click', copyCurrentLink);
    renderQuickCities();
  }

  /* ------------------------------------------------------------------------
     地图
     ------------------------------------------------------------------------ */
  const mapState = state.map;
  function overlayById(id) {
    return overlayList().find((overlay) => overlay.id === id) || null;
  }
  function currentOverlay() {
    return overlayById(mapState.overlayId);
  }
  function normalizeOverlayTime(overlay, value) {
    if (!overlay) return 'default';
    if (overlay.timeKind === 'static' || !overlay.timeRange || overlay.timeRange.length < 2) return 'default';
    let raw = String(value || overlay.defaultTime || overlay.timeRange[1] || '').slice(0, 10);
    let time;
    if (overlay.timeKind === 'month') {
      const month = raw.slice(0, 7);
      time = overlay.id === 'land-cover' ? `${month.slice(0, 4)}-01-01` : `${month}-01`;
    } else {
      time = raw;
    }
    const start = String(overlay.timeRange[0]).slice(0, 10);
    const end = String(overlay.timeRange[1]).slice(0, 10);
    if (time < start) time = start;
    if (time > end) time = end;
    return time;
  }
  function overlayTemplate(overlay, time) {
    const tileTime = time || 'default';
    const tms = overlay.tms || `GoogleMapsCompatible_Level${overlay.maxNativeZoom || 6}`;
    const ext = overlay.ext || 'png';
    return `${GIBS_BASE}/${encodeURIComponent(overlay.layer)}/default/${tileTime}/${tms}/{z}/{y}/{x}.${ext}`;
  }
  function overlayThumb(overlay) {
    const time = overlay.timeKind === 'static' ? 'default' : overlay.defaultTime;
    return overlayTileUrl(overlay, time, 1, 0, 1);
  }
  function layerThumbStyle(overlay) {
    if (overlay.type === 'worldbank') return `background:${layerLegendGradient(overlay)}`;
    return `background-image:url('${escapeCSSUrl(overlayThumb(overlay))}')`;
  }
  const WORLD_BANK_NO_DATA_COLOR = '#b8b8b0';
  function worldBankBucket(value, breaks) {
    let bucket = 0;
    while (bucket < breaks.length && value > breaks[bucket]) bucket += 1;
    return bucket;
  }
  function worldBankColor(overlay, iso3) {
    const wb = state.worldbank;
    const indicator = wb && wb.indicators ? wb.indicators[overlay.indicator] : null;
    const point = indicator ? latestWBPoint(indicator, iso3) : null;
    if (!point) return null;
    const breaks = Array.isArray(overlay.breaks) ? overlay.breaks : [];
    const stops = overlay.legend && Array.isArray(overlay.legend.stops) ? overlay.legend.stops : [];
    const stop = stops[Math.min(worldBankBucket(point.value, breaks), Math.max(0, stops.length - 1))];
    return stop ? stop.c : null;
  }
  function worldBankFeatureStyle(overlay, opacity, feature) {
    const props = feature && feature.properties ? feature.properties : {};
    const color = worldBankColor(overlay, props.iso3);
    return {
      color: '#ffffff',
      weight: 0.7,
      opacity: 0.72,
      fillColor: color || WORLD_BANK_NO_DATA_COLOR,
      fillOpacity: color ? opacity : Math.min(0.28, opacity),
      bubblingMouseEvents: false
    };
  }
  function worldBankPopupHTML(overlay, feature) {
    const props = feature && feature.properties ? feature.properties : {};
    const iso3 = props.iso3 || '';
    const name = props.name || iso3 || '未知国家或地区';
    const indicator = state.worldbank && state.worldbank.indicators ? state.worldbank.indicators[overlay.indicator] : null;
    const point = latestWBPoint(indicator, iso3);
    const country = iso3 && state.countries ? state.countries[iso3] : null;
    const value = point ? formatWBMetricValue(overlay.valueKind, point.value) : '暂无数据';
    const meta = [];
    if (country) {
      if (country.region) meta.push(country.region);
      if (country.income) meta.push(country.income);
    }
    const title = overlay.legend && overlay.legend.title ? overlay.legend.title : '指标';
    return `<div class="popup-title">${escapeHTML(name)}</div>
      <p class="popup-sub">${escapeHTML(title)} · ${escapeHTML(point ? `${point.year} 年` : '—')}</p>
      <p class="popup-wb-value">${escapeHTML(value)}</p>
      <p class="popup-sub">${escapeHTML(meta.length ? meta.join(' · ') : (iso3 ? '世界银行暂无该地区数据' : '未匹配到国家代码'))}</p>`;
  }
  async function buildWorldBankLayer(overlay, opacity) {
    const [wb, boundaries] = await Promise.all([ensureWorldBank(), ensureCountryBoundaries()]);
    if (!wb || !boundaries) throw new Error('国家着色图层数据未就绪');
    const renderer = window.L.canvas({ padding: 0.5 });
    const layer = window.L.geoJSON(boundaries, {
      renderer,
      style: (feature) => worldBankFeatureStyle(overlay, opacity, feature),
      onEachFeature: (feature, countryLayer) => {
        countryLayer.options.bubblingMouseEvents = false;
        countryLayer.bindPopup(() => worldBankPopupHTML(overlay, feature), { maxWidth: 280, minWidth: 180, closeButton: true });
      }
    });
    return { layer, renderer };
  }
  function baseThumb(base) {
    return baseSwatchUrl(base);
  }

  function renderBaseList() {
    const box = $('#baseList');
    if (!box) return;
    box.innerHTML = baseList().map((base) => {
      const active = base.id === mapState.baseId;
      return `<button type="button" class="base-btn${active ? ' is-active' : ''}" data-base-id="${escapeAttr(base.id)}" aria-pressed="${active ? 'true' : 'false'}">
        <span class="base-swatch" style="background-image:url('${escapeCSSUrl(baseThumb(base))}')"></span>
        <span class="base-btn-text"><span class="base-name">${escapeHTML(base.name)}</span><span class="base-desc">${escapeHTML(base.desc || '')}</span></span>
      </button>`;
    }).join('');
  }
  function renderGroupChips() {
    const box = $('#layerGroups');
    if (!box) return;
    const groups = [];
    ['气候', '地表', '海洋', '生态', '人口', '灾害'].forEach((group) => { if (overlayList().some((overlay) => overlay.group === group)) groups.push(group); });
    overlayList().forEach((overlay) => { if (overlay.group && !groups.includes(overlay.group)) groups.push(overlay.group); });
    box.innerHTML = ['all', ...groups].map((group) => {
      const label = group === 'all' ? '全部' : group;
      const active = mapState.group === group || (group === 'all' && !groups.includes(mapState.group));
      return `<button type="button" class="group-chip${active ? ' is-active' : ''}" data-group="${escapeAttr(group)}" aria-pressed="${active ? 'true' : 'false'}">${escapeHTML(label)}</button>`;
    }).join('');
  }
  function renderLayerList() {
    const box = $('#layerList');
    if (!box) return;
    const activeGroup = mapState.group && mapState.group !== 'all' ? mapState.group : 'all';
    const list = overlayList().filter((overlay) => activeGroup === 'all' || overlay.group === activeGroup);
    if (!list.length) {
      box.innerHTML = '<p class="muted-line">这个分组暂时没有图层。</p>';
      return;
    }
    box.innerHTML = list.map((overlay) => {
      const active = overlay.id === mapState.overlayId;
      const timeNote = overlay.timeKind === 'static' ? (overlay.type === 'worldbank' ? '最新年份' : '静态') : overlay.timeKind === 'month' ? '月度' : '每日';
      return `<button type="button" class="layer-item${active ? ' is-active' : ''}" data-layer-id="${escapeAttr(overlay.id)}" aria-pressed="${active ? 'true' : 'false'}">
        <span class="layer-swatch" style="${escapeAttr(layerThumbStyle(overlay))}"></span>
        <span class="layer-info"><span class="layer-item-name">${escapeHTML(overlay.name)}</span><span class="layer-item-group">${escapeHTML(overlay.group || '专题')} · ${timeNote}</span></span>
        <span class="layer-check">${icon('check')}</span>
      </button>`;
    }).join('');
  }
  function renderFeatureList() {
    const box = $('#featureList');
    if (!box) return;
    const features = featureList();
    if (!features.length) { box.innerHTML = '<p class="muted-line">暂无可叠加的实时要素。</p>'; return; }
    box.innerHTML = features.map((feature) => {
      const checked = Boolean(mapState.featureLayers[feature.id] && mapState.instance && mapState.instance.hasLayer(mapState.featureLayers[feature.id]));
      return `<label class="feature-item">
        <input type="checkbox" data-feature-id="${escapeAttr(feature.id)}"${checked ? ' checked' : ''}>
        <span><span class="feature-item-name">${escapeHTML(feature.name)}</span><span class="feature-item-desc">${escapeHTML(feature.desc || '')}</span></span>
      </label>`;
    }).join('');
  }
  function updateLegend(overlay) {
    const legend = $('#mapLegend');
    if (!legend) return;
    if (!overlay || !overlay.legend || !Array.isArray(overlay.legend.stops) || !overlay.legend.stops.length) {
      legend.hidden = true;
      return;
    }
    const stops = overlay.legend.stops.slice().sort((a, b) => Number(a.v) - Number(b.v));
    legend.hidden = false;
    legend.classList.remove('is-collapsed');
    const toggle = $('#legendToggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    const title = $('#legendTitle');
    if (title) title.textContent = overlay.legend.title || '图例';
    const bar = $('#legendBar');
    if (bar) bar.style.background = `linear-gradient(90deg, ${stops.map((stop) => stop.c).join(', ')})`;
    const labels = $('#legendLabels');
    if (labels) {
      let chosen = stops;
      if (stops.length === 2) chosen = [stops[0], stops[1]];
      else if (stops.length > 3) chosen = [stops[0], stops[Math.floor((stops.length - 1) / 2)], stops[stops.length - 1]];
      labels.innerHTML = chosen.map((stop) => `<span>${escapeHTML(stop.label != null ? stop.label : stop.v)}</span>`).join('');
    }
    const note = $('#legendNote');
    if (note) note.textContent = overlay.legend.note || '';
  }
  function updateLayerPanel(overlay) {
    const options = $('#layerOptionsBlock');
    if (!options) return;
    if (!overlay) {
      options.hidden = true;
      updateLegend(null);
      const fab = $('#fabLabel');
      if (fab) fab.textContent = '图层与时间';
      return;
    }
    options.hidden = false;
    const name = $('#activeLayerName');
    const desc = $('#activeLayerDesc');
    if (name) name.textContent = overlay.name;
    if (desc) desc.textContent = overlay.desc || '';
    const timeRow = $('#timeRow');
    const timeInput = $('#layerTime');
    const hint = $('#timeHint');
    const hasTime = overlay.timeKind !== 'static' && overlay.timeRange && overlay.timeRange.length >= 2;
    if (timeRow) timeRow.hidden = !hasTime;
    if (timeInput) {
      if (hasTime) {
        timeInput.type = overlay.timeKind === 'month' ? 'month' : 'date';
        timeInput.value = overlay.timeKind === 'month' ? String(mapState.time).slice(0, 7) : String(mapState.time).slice(0, 10);
        timeInput.min = overlay.timeKind === 'month' ? String(overlay.timeRange[0]).slice(0, 7) : String(overlay.timeRange[0]).slice(0, 10);
        timeInput.max = overlay.timeKind === 'month' ? String(overlay.timeRange[1]).slice(0, 7) : String(overlay.timeRange[1]).slice(0, 10);
      }
    }
    if (hint) {
      if (!hasTime) hint.textContent = '这是静态图层，没有时间维度。';
      else if (overlay.timeKind === 'month') hint.textContent = `可选 ${String(overlay.timeRange[0]).slice(0, 7)} 至 ${String(overlay.timeRange[1]).slice(0, 7)} · 月度${overlay.id === 'land-cover' ? '（按年取 1 月）' : ''}`;
      else hint.textContent = `可选 ${String(overlay.timeRange[0]).slice(0, 10)} 至 ${String(overlay.timeRange[1]).slice(0, 10)} · 每日`;
    }
    const range = $('#opacityRange');
    const out = $('#opacityOut');
    if (range) range.value = String(Math.round(mapState.opacity * 100));
    if (out) out.textContent = `${Math.round(mapState.opacity * 100)}%`;
    const fab = $('#fabLabel');
    if (fab) fab.textContent = `图层：${overlay.name}`;
    updateLegend(overlay);
  }
  function removeOverlayLayer() {
    const instance = mapState.instance;
    if (instance) {
      if (mapState.overlayLayer && instance.hasLayer(mapState.overlayLayer)) instance.removeLayer(mapState.overlayLayer);
      if (mapState.overlayRenderer && instance.hasLayer(mapState.overlayRenderer)) instance.removeLayer(mapState.overlayRenderer);
    }
    mapState.overlayLayer = null;
    mapState.overlayRenderer = null;
  }
  function clearOverlay() {
    mapState.activationToken += 1;
    removeOverlayLayer();
    mapState.overlayId = null;
    mapState.time = null;
    updateLayerPanel(null);
    renderLayerList();
  }
  function setOverlayOpacity(opacity) {
    const layer = mapState.overlayLayer;
    if (!layer) return;
    if (typeof layer.setOpacity === 'function') {
      layer.setOpacity(opacity);
      return;
    }
    if (typeof layer.setStyle === 'function' && mapState.overlayId) {
      const overlay = overlayById(mapState.overlayId);
      if (overlay && overlay.type === 'worldbank') {
        layer.setStyle((feature) => worldBankFeatureStyle(overlay, opacity, feature));
      } else {
        layer.setStyle({ fillOpacity: opacity });
      }
    }
  }
  async function activateOverlay(id, options = {}) {
    const overlay = overlayById(id);
    if (!overlay) return false;
    if (!mapState.instance) return false;
    const instance = mapState.instance;
    const token = ++mapState.activationToken;
    const opacity = Number.isFinite(Number(options.opacity)) ? Math.min(1, Math.max(0.2, Number(options.opacity))) : Number(overlay.opacity) || 0.65;
    let time = 'default';
    let result;
    if (overlay.type === 'worldbank') {
      if (!countryBoundaries) toast('正在加载国家指标与边界…');
      try {
        result = await buildWorldBankLayer(overlay, opacity);
      } catch (err) {
        if (token === mapState.activationToken) toast('国家着色图层加载失败，请稍后重试');
        throw err;
      }
    } else {
      time = normalizeOverlayTime(overlay, options.time);
      const layer = window.L.tileLayer(overlayTemplate(overlay, time), {
        tileSize: 256,
        maxZoom: 18,
        maxNativeZoom: Number(overlay.maxNativeZoom) || 6,
        opacity,
        zIndex: 5,
        attribution: overlay.source || 'NASA EOSDIS GIBS'
      });
      result = { layer, renderer: null };
    }
    if (token !== mapState.activationToken || !mapState.instance || mapState.instance !== instance) return false;
    removeOverlayLayer();
    result.layer.addTo(instance);
    mapState.overlayLayer = result.layer;
    mapState.overlayRenderer = result.renderer || null;
    mapState.overlayId = overlay.id;
    mapState.time = time;
    mapState.opacity = opacity;
    updateLayerPanel(overlay);
    renderLayerList();
    return true;
  }
  function setBase(id) {
    const base = baseList().find((candidate) => candidate.id === id);
    if (!base) return false;
    if (!mapState.instance) return false;
    if (mapState.baseId && mapState.bases[mapState.baseId]) mapState.instance.removeLayer(mapState.bases[mapState.baseId]);
    const layer = mapState.bases[base.id];
    if (!layer) return false;
    layer.addTo(mapState.instance);
    if (typeof layer.setZIndex === 'function') layer.setZIndex(1);
    mapState.baseId = base.id;
    renderBaseList();
    return true;
  }
  function openSheet() {
    const panel = $('#mapPanel');
    const backdrop = $('#sheetBackdrop');
    const fab = $('#openSheetBtn');
    if (!panel || mapState.sheetOpen || !isSheetMode()) return;
    sheetPreviousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    sheetPreviousOverflow = document.body.style.overflow;
    mapState.sheetOpen = true;
    panel.classList.add('is-open');
    if (backdrop) {
      backdrop.hidden = false;
      requestAnimationFrame(() => backdrop.classList.add('is-show'));
    }
    if (fab) fab.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    setSheetBackgroundInert(true);
    requestAnimationFrame(() => {
      const close = $('#closeSheetBtn');
      if (close) close.focus({ preventScroll: true });
      else panel.focus({ preventScroll: true });
    });
  }
  function closeSheet(immediate = false) {
    const panel = $('#mapPanel');
    const backdrop = $('#sheetBackdrop');
    const fab = $('#openSheetBtn');
    const wasOpen = mapState.sheetOpen;
    mapState.sheetOpen = false;
    if (panel) panel.classList.remove('is-open');
    if (fab) fab.setAttribute('aria-expanded', 'false');
    if (wasOpen) {
      document.body.style.overflow = sheetPreviousOverflow || '';
      setSheetBackgroundInert(false);
      const previous = sheetPreviousFocus;
      sheetPreviousFocus = null;
      if (!immediate && previous && document.contains(previous)) {
        requestAnimationFrame(() => {
          try { previous.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
        });
      }
    }
    if (!backdrop) return;
    backdrop.classList.remove('is-show');
    clearTimeout(mapState.sheetTimer);
    if (immediate) {
      backdrop.hidden = true;
    } else {
      mapState.sheetTimer = setTimeout(() => { if (!mapState.sheetOpen) backdrop.hidden = true; }, 300);
    }
  }
  function locationPopupHTML(city) {
    const params = cityParams(city);
    return `<div class="popup-title">${escapeHTML(cityLabel(city))}</div>
      <p class="popup-sub">${escapeHTML(citySubtitle(city))}</p>
      <p class="popup-coords">${Math.abs(city.lat).toFixed(4)}°${city.lat >= 0 ? 'N' : 'S'} · ${Math.abs(city.lon).toFixed(4)}°${city.lon >= 0 ? 'E' : 'W'}</p>
      <a class="popup-btn" href="#/city?${params.toString()}">查看气候与经济 ${icon('arrow')}</a>`;
  }
  function dropLocationMarker(city) {
    if (!mapState.instance || !window.L || !city) return;
    if (mapState.locationMarker) mapState.instance.removeLayer(mapState.locationMarker);
    const marker = window.L.circleMarker([city.lat, city.lon], {
      radius: 7, color: '#ffffff', weight: 2.5, fillColor: cssVar('--accent', '#c0602c'), fillOpacity: 1
    }).addTo(mapState.instance);
    marker.bindPopup(locationPopupHTML(city), { maxWidth: 300, minWidth: 190, closeButton: true }).openPopup();
    mapState.locationMarker = marker;
  }
  async function onMapClick(event) {
    if (!mapState.instance || !window.L) return;
    const latlng = event.latlng.wrap();
    const lat = Number(latlng.lat.toFixed(5));
    const lon = Number(latlng.lng.toFixed(5));
    if (mapState.clickMarker) mapState.instance.removeLayer(mapState.clickMarker);
    const marker = window.L.circleMarker([lat, lon], {
      radius: 6, color: '#ffffff', weight: 2, fillColor: cssVar('--accent', '#c0602c'), fillOpacity: 1
    }).addTo(mapState.instance);
    mapState.clickMarker = marker;
    const coords = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(4)}°${lon >= 0 ? 'E' : 'W'}`;
    marker.bindPopup(`<div class="popup-title">正在读取地名…</div><p class="popup-sub">${coords}</p>`, { maxWidth: 300, minWidth: 190 }).openPopup();
    const place = await reverseGeocode(lat, lon);
    if (mapState.clickMarker !== marker) return;
    const city = place || { name: '所选位置', zh: '所选位置', lat, lon, cc: '', adm1: '', pop: 0 };
    city.lat = lat;
    city.lon = lon;
    const cityObject = {
      name: city.name || '所选位置', zh: city.zh || city.name || '所选位置',
      lat, lon, cc: city.cc || '', adm1: city.adm1 || '', pop: Number(city.pop) || 0,
      countryName: city.countryName || ''
    };
    marker.setPopupContent(locationPopupHTML(cityObject));
  }
  function showMapError(error) {
    const container = $('#map');
    if (container) {
      container.innerHTML = `<div class="empty-state" style="padding:48px 24px"><span class="empty-icon">${icon('layers')}</span><h2>地图引擎加载失败</h2><p>请刷新页面重试。若仍无法显示，请检查网络后重新打开。</p></div>`;
    }
    console.error(error);
    toast('地图加载失败，请刷新重试');
  }
  async function ensureMap() {
    if (mapState.instance) return mapState.instance;
    if (mapState.promise) return mapState.promise;
    mapState.promise = (async () => {
      if (!state.layers) throw new Error('图层数据未加载');
      const L = await loadLeaflet();
      const container = $('#map');
      if (!container) throw new Error('地图容器不存在');
      container.innerHTML = '';
      const instance = L.map(container, {
        zoomControl: false,
        minZoom: 2,
        maxZoom: 18,
        worldCopyJump: true,
        attributionControl: true
      });
      instance.setView([24, 16], 2);
      L.control.zoom({ position: 'bottomright' }).addTo(instance);
      if (instance.attributionControl) instance.attributionControl.setPrefix(false);
      instance.on('click', onMapClick);
      mapState.instance = instance;
      baseList().forEach((base) => {
        if (!base || !base.id || !base.url) return;
        const group = L.layerGroup();
        const tiles = L.tileLayer(sanitizeBaseUrl(base.url), {
          tileSize: 256,
          maxZoom: 18,
          maxNativeZoom: Number(base.maxZoom) || 18,
          attribution: base.attribution || base.name || '',
          zIndex: 1
        });
        group.addLayer(tiles);
        if (base.labelUrl) {
          group.addLayer(L.tileLayer(sanitizeBaseUrl(base.labelUrl), {
            tileSize: 256,
            maxZoom: 18,
            maxNativeZoom: Number(base.maxZoom) || 18,
            attribution: '',
            zIndex: 6
          }));
        }
        mapState.bases[base.id] = group;
      });
      if (!setBase(DEFAULT_BASE_ID)) {
        const fallback = baseList()[0];
        if (fallback) setBase(fallback.id);
      }
      renderBaseList();
      renderGroupChips();
      renderLayerList();
      renderFeatureList();
      featureList().forEach((feature) => {
        if (!feature.defaultOn) return;
        const box = document.querySelector(`#featureList input[data-feature-id="${feature.id}"]`);
        if (box) { box.checked = true; toggleFeature(feature.id, true); }
      });
      requestAnimationFrame(() => instance.invalidateSize());
      return instance;
    })().catch((err) => {
      if (mapState.instance) {
        try { mapState.instance.remove(); } catch (removeErr) { /* 忽略清理失败 */ }
      } else {
        const staleContainer = $('#map');
        if (staleContainer && staleContainer._leaflet_id) {
          try { delete staleContainer._leaflet_id; } catch (deleteErr) { /* 忽略 */ }
        }
      }
      const container = $('#map');
      if (container) container.innerHTML = '';
      mapState.promise = null;
      mapState.instance = null;
      mapState.bases = {};
      mapState.baseId = null;
      mapState.activationToken += 1;
      mapState.overlayId = null;
      mapState.overlayLayer = null;
      mapState.overlayRenderer = null;
      mapState.featureLayers = {};
      mapState.clickMarker = null;
      mapState.locationMarker = null;
      mapState.initializedDefault = false;
      throw err;
    });
    return mapState.promise;
  }
  async function toggleFeature(featureId, checked) {
    if (!mapState.instance || !window.L) return;
    const input = document.querySelector(`#featureList input[data-feature-id="${featureId}"]`);
    const feature = featureList().find((candidate) => candidate.id === featureId);
    if (!feature) return;
    if (!checked) {
      if (mapState.featureLayers[featureId]) mapState.instance.removeLayer(mapState.featureLayers[featureId]);
      return;
    }
    if (mapState.featureLayers[featureId]) {
      mapState.featureLayers[featureId].addTo(mapState.instance);
      return;
    }
    try {
      const data = await fetchJSON(feature.url, 12000);
      const layer = window.L.geoJSON(data, {
        pointToLayer: (geoFeature, latlng) => {
          const magnitude = Number(geoFeature.properties && geoFeature.properties.mag) || 0;
          const radius = Math.max(3, Math.min(14, magnitude * 1.8));
          const fill = magnitude >= 6 ? '#b83f2b' : magnitude >= 5 ? '#d47a2e' : '#e0b44f';
          return window.L.circleMarker(latlng, {
            radius, color: '#ffffff', weight: 1.2, fillColor: fill, fillOpacity: 0.82
          });
        },
        onEachFeature: (geoFeature, layer) => {
          const props = geoFeature.properties || {};
          const magnitude = Number(props.mag);
          const place = props.place || '位置未知';
          const time = props.time ? new Date(props.time).toLocaleString('zh-CN') : '';
          const depth = props.depth != null ? `${formatFixed(props.depth, 1)} km` : '—';
          layer.bindPopup(`<div class="popup-title">M ${Number.isFinite(magnitude) ? formatFixed(magnitude, 1) : '—'} 地震</div>
            <p class="popup-sub">${escapeHTML(place)}</p>
            <p class="popup-coords">${escapeHTML(time)} · 深度 ${escapeHTML(depth)}</p>`);
        }
      });
      mapState.featureLayers[featureId] = layer;
      if (input && input.checked) layer.addTo(mapState.instance);
    } catch (err) {
      if (input) input.checked = false;
      toast('实时地震数据加载失败，请稍后重试');
    }
  }
  function updateMapViewLocation(city) {
    if (!mapState.instance || !city) return;
    mapState.instance.setView([city.lat, city.lon], 8);
    dropLocationMarker(city);
  }
  async function runMapSearch(q) {
    const query = String(q || '').trim();
    if (!query) return;
    const token = ++state.mapSearchToken;
    const city = await resolveCityQuery(query);
    if (token !== state.mapSearchToken) return;
    if (!city) { toast(`没有找到“${query}”`); return; }
    const input = $('#mapSearchInput');
    if (input) input.value = cityLabel(city);
    updateMapViewLocation(city);
  }
  async function setupMapControls() {
    const search = $('#mapSearch');
    const input = $('#mapSearchInput');
    const suggest = $('#mapSuggest');
    const openBtn = $('#openSheetBtn');
    const closeBtn = $('#closeSheetBtn');
    const backdrop = $('#sheetBackdrop');
    const legendToggle = $('#legendToggle');
    if (openBtn) openBtn.addEventListener('click', openSheet);
    if (closeBtn) closeBtn.addEventListener('click', () => closeSheet());
    if (backdrop) backdrop.addEventListener('click', () => closeSheet());
    const bases = $('#baseList');
    if (bases) bases.addEventListener('click', (event) => {
      const button = event.target.closest('.base-btn[data-base-id]');
      if (button) setBase(button.dataset.baseId);
    });
    const groups = $('#layerGroups');
    if (groups) groups.addEventListener('click', (event) => {
      const button = event.target.closest('.group-chip[data-group]');
      if (!button) return;
      const group = button.dataset.group || 'all';
      mapState.group = group === 'all' ? 'all' : group;
      renderGroupChips();
      renderLayerList();
    });
    const layerListBox = $('#layerList');
    if (layerListBox) layerListBox.addEventListener('click', (event) => {
      const button = event.target.closest('.layer-item[data-layer-id]');
      if (!button) return;
      const id = button.dataset.layerId;
      if (id === mapState.overlayId) clearOverlay();
      else activateOverlay(id).catch((err) => { console.error(err); });
    });
    const clearBtn = $('#clearLayerBtn');
    if (clearBtn) clearBtn.addEventListener('click', clearOverlay);
    const timeInput = $('#layerTime');
    if (timeInput) timeInput.addEventListener('change', () => {
      const overlay = currentOverlay();
      if (!overlay) return;
      const time = normalizeOverlayTime(overlay, timeInput.value);
      mapState.time = time;
      if (overlay.timeKind === 'month') timeInput.value = time.slice(0, 7);
      else timeInput.value = time.slice(0, 10);
      if (mapState.overlayLayer) mapState.overlayLayer.setUrl(overlayTemplate(overlay, time));
    });
    const opacity = $('#opacityRange');
    if (opacity) opacity.addEventListener('input', () => {
      const value = Math.min(100, Math.max(20, Number(opacity.value) || 65));
      mapState.opacity = value / 100;
      const out = $('#opacityOut');
      if (out) out.textContent = `${value}%`;
      setOverlayOpacity(mapState.opacity);
    });
    const features = $('#featureList');
    if (features) features.addEventListener('change', (event) => {
      const checkbox = event.target.closest('input[data-feature-id]');
      if (checkbox) toggleFeature(checkbox.dataset.featureId, checkbox.checked);
    });
    if (legendToggle) legendToggle.addEventListener('click', () => {
      const legend = $('#mapLegend');
      if (!legend) return;
      const collapsed = legend.classList.toggle('is-collapsed');
      legendToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
    if (search && input) {
      const runSuggest = debounce(async () => {
        const q = input.value.trim();
        if (!q) { hideSuggestions(suggest); return; }
        const token = ++state.mapSuggestToken;
        if (!state.cityRows) {
          setSuggestLoading(suggest, '地点', '正在加载地名库…');
          try { await ensureCityIndex(); } catch (err) {
            if (token !== state.mapSuggestToken) return;
            renderSuggestNote(suggest, '地点', '地名库暂时不可用，按回车联网搜索。');
            return;
          }
        }
        if (token !== state.mapSuggestToken) return;
        const matches = searchCityRows(q, 6);
        if (!matches.length) renderSuggestNote(suggest, '地点', '本地没有匹配，按回车联网搜索。');
        else renderSuggestions(suggest, matches.map((city) => ({ kind: 'city', city })), '地点');
      }, 170);
      input.addEventListener('input', runSuggest);
      search.addEventListener('submit', (event) => {
        event.preventDefault();
        const q = input.value.trim();
        if (!q) return;
        hideSuggestions(suggest);
        runMapSearch(q).catch(() => toast('地点搜索失败，请稍后重试'));
      });
      attachSuggestionPicker(suggest, (entry) => {
        if (entry.kind !== 'city') return;
        const city = entry.city;
        if (input) input.value = cityLabel(city);
        updateMapViewLocation(city);
      });
    }
  }
  async function handleMapRoute(params) {
    const token = ++mapState.routeToken;
    try {
      const instance = await ensureMap();
      if (!instance || token !== mapState.routeToken) return;
      const baseParam = params.get('base');
      if (baseParam) setBase(baseParam);
      const layerParam = params.get('layer');
      if (layerParam === 'none') {
        clearOverlay();
        mapState.initializedDefault = true;
      } else if (layerParam) {
        const time = params.get('time') || undefined;
        const opacityRaw = params.get('opacity');
        const opacity = opacityRaw !== null && opacityRaw !== '' ? Number(opacityRaw) : undefined;
        if (!overlayById(layerParam)) {
          toast('这个在线图层不存在');
        } else {
          try {
            await activateOverlay(layerParam, { time, opacity });
          } catch (err) {
            console.error(err);
            toast('图层数据加载失败，请稍后重试');
          }
        }
        if (token !== mapState.routeToken) return;
        mapState.initializedDefault = true;
      } else if (!mapState.initializedDefault) {
        try {
          await activateOverlay(DEFAULT_OVERLAY_ID);
        } catch (err) {
          console.error(err);
        }
        if (token !== mapState.routeToken) return;
        mapState.initializedDefault = true;
      } else {
        mapState.activationToken += 1;
      }
      const latRaw = params.get('lat');
      const lonRaw = params.get('lon');
      if (latRaw !== null && lonRaw !== null) {
        const lat = Number(latRaw);
        const lon = Number(lonRaw);
        if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
          const city = cityFromParams(params);
          if (city) {
            instance.setView([city.lat, city.lon], 8);
            dropLocationMarker(city);
          }
        }
      }
      if (token !== mapState.routeToken) return;
      requestAnimationFrame(() => instance.invalidateSize());
    } catch (err) {
      showMapError(err);
    }
  }

  /* ------------------------------------------------------------------------
     路由与视图
     ------------------------------------------------------------------------ */
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathPart, queryString = ''] = raw.split('?');
    const path = (pathPart || 'home').replace(/^\/+|\/+$/g, '') || 'home';
    const view = ['home', 'catalog', 'map', 'city'].includes(path) ? path : 'home';
    return { view, params: new URLSearchParams(queryString) };
  }
  function hashFor(view, params) {
    const query = params instanceof URLSearchParams ? params.toString() : new URLSearchParams(params || {}).toString();
    return '#/' + view + (query ? '?' + query : '');
  }
  function go(view, params) {
    const hash = hashFor(view, params);
    if (location.hash === hash) route();
    else location.hash = hash;
  }
  function replaceHash(view, params) {
    const hash = hashFor(view, params);
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }
  function showView(view) {
    $$('.view').forEach((section) => section.classList.toggle('is-active', section.dataset.view === view));
    const body = document.body;
    body.classList.remove('route-home', 'route-catalog', 'route-map', 'route-city');
    body.classList.add('route-' + view);
    $$('[data-nav]').forEach((link) => {
      const active = link.dataset.nav === view;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.title = VIEW_TITLES[view] || VIEW_TITLES.home;
    requestAnimationFrame(() => {
      if (view === 'map' && mapState.instance) mapState.instance.invalidateSize();
      if (view === 'city' && state.chart) state.chart.resize();
    });
  }
  function route() {
    let hash = location.hash;
    if (hash && hash !== '#' && hash !== '#/' && !hash.startsWith('#/')) {
      if (currentView !== null) return;
      history.replaceState(null, '', '#/home');
      hash = '#/home';
    }
    if (!hash || hash === '#' || hash === '#/') {
      history.replaceState(null, '', '#/home');
      hash = '#/home';
    }
    const { view, params } = parseHash();
    if (currentView !== view) {
      hideAllSuggestions();
      if ($('#modal') && !$('#modal').hidden) closeModal(false);
      if (currentView === 'map') closeSheet(true);
      if (view !== 'city') state.cityToken += 1;
      if (view !== 'map') {
        mapState.routeToken += 1;
        mapState.activationToken += 1;
      }
    }
    showView(view);
    if (view === 'catalog') handleCatalogRoute(params);
    else if (view === 'map') handleMapRoute(params);
    else if (view === 'city') handleCityRoute(params);
    currentView = view;
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------------
     启动
     ------------------------------------------------------------------------ */
  function init() {
    state.layers = window.GEO_LAYERS || null;
    initTheme();
    setupGlobalUI();
    setupCatalogControls();
    setupHero();
    setupCityControls();
    setupMapControls();
    try {
      initCatalogData();
    } catch (err) {
      console.error('目录初始化失败', err);
      state.catalogInfo = null;
      renderFeaturedMaps();
      renderCatalog();
    }
    initHomeContent();
    if (window.GEO_WORLDBANK) applyWorldBank(window.GEO_WORLDBANK);
    window.addEventListener('hashchange', route);
    route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
