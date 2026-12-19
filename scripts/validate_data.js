#!/usr/bin/env node
'use strict';

/*
 * 寰宇图志 · 数据自检脚本（CommonJS，零外部依赖）
 *
 * 用法（在任意目录均可）：
 *   node scripts/validate_data.js
 *
 * 行为：
 *   - 用 fs.readFileSync + vm 加载 data/catalog.js、data/layers.js、
 *     data/worldbank.js、data/cities.js、data/countries.js（每个文件在带 window 的沙箱中执行）。
 *   - 某个文件缺失时标记 missing 并继续校验其它文件。
 *   - 只读数据文件，不写入 data/ 下任何内容。
 *   - 末尾打印 ERROR / WARN 总数与 PASS / FAIL；有 ERROR 时 exitCode=1。
 *
 * 分级原则：
 *   ERROR = 违反 spec 中硬性契约（结构、枚举、数量范围、唯一性、类型等）。
 *   WARN  = 软目标或内容质量提示（tier1 数量、文字长度、可选字段等）。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

/* ------------------------------------------------------------------ */
/* 问题与统计收集                                                      */
/* ------------------------------------------------------------------ */

const state = {
  fileStatus: {},
  stats: {
    catalog: [],
    layers: [],
    worldbank: [],
    cities: [],
    countries: []
  },
  issues: [],
  errorCount: 0,
  warnCount: 0
};

function addError(section, label, text) {
  state.errorCount += 1;
  state.issues.push({ level: 'ERROR', section: section, label: label, text: text });
}

function addWarn(section, label, text) {
  state.warnCount += 1;
  state.issues.push({ level: 'WARN', section: section, label: label, text: text });
}

function stat(section, line) {
  state.stats[section].push(line);
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isIntegerNumber(v) {
  return isFiniteNumber(v) && Number.isInteger(v);
}

function formatBytes(n) {
  if (n === null || n === undefined) return '未知';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

/*
 * 把大量逐条问题聚合成少量可读的 ERROR/WARN 行：
 * 同一个 label 只产生一条问题记录，附带出现次数与至多 3 个示例。
 */
function createBucket() {
  const map = new Map();
  return {
    add: function (level, label, detail) {
      const id = level + '\u0000' + label;
      let b = map.get(id);
      if (!b) {
        b = { level: level, label: label, count: 0, samples: [] };
        map.set(id, b);
      }
      b.count += 1;
      if (detail !== undefined && detail !== null && detail !== '' && b.samples.length < 3) {
        b.samples.push(String(detail));
      }
    },
    flush: function (section) {
      map.forEach(function (b) {
        let text = b.label;
        if (b.count > 1) {
          text += '：' + b.count + ' 处';
          if (b.samples.length > 0) {
            text += '（示例：' + b.samples.join('；') + '）';
          }
        } else if (b.samples.length > 0) {
          text += '：' + b.samples.join('；');
        }
        if (b.level === 'ERROR') addError(section, b.label, text);
        else addWarn(section, b.label, text);
      });
      map.clear();
    }
  };
}

/* ------------------------------------------------------------------ */
/* 常量：来自 docs/spec.md                                             */
/* ------------------------------------------------------------------ */

const CATALOG_CATS = ['自然地理', '人文地理', '技术形式', '综合'];

const CATALOG_SUBS = {
  '自然地理': ['地质地球', '地形地貌', '气候气象', '水文', '海洋', '土壤', '植被生态', '冰冻圈', '自然灾害', '资源环境'],
  '人文地理': ['人口', '聚落城市', '农业', '工业', '交通', '商业服务', '旅游', '文化', '政治', '社会', '历史地理', '行为感知', '规划区域', '新兴人文', '健康与疾病', '教育与科研'],
  '技术形式': ['地图类型与投影', '统计制图', '遥感与测绘', '三维与新兴', '专用地图'],
  '综合': ['世界与全球', '中国与区域', '图集与教学']
};

const CATALOG_LEVELS = ['背景', '市', '镇', '村', '块'];

/*
 * 任务列出的必需字段。注意：spec 中 en、tags 标注为“可选”，
 * 因此缺失它们只记 WARN；其余字段缺失记 ERROR。
 * live 为 null 或字符串（spec 说明暂时一律 null，任务允许字符串）。
 */
const CATALOG_REQUIRED = ['id', 'name', 'en', 'cat', 'sub', 'tier', 'levels', 'desc', 'read', 'sources', 'live', 'tags'];
const CATALOG_SOFT_REQUIRED = ['en', 'tags'];

/* spec 要求 tier 1 必须包含的名称（30 个） */
const CATALOG_TIER1_CORE_NAMES = [
  '等高线地形图', '地形剖面图', '分层设色地形图', '世界地形图', '中国地形图',
  '气候类型图', '气温分布图', '降水量分布图', '气压带风带图', '季风图',
  '洋流图', '自然带图', '板块构造图', '地震带图', '火山分布图',
  '水系图', '流域图', '世界政区图', '中国政区图', '人口密度图',
  '人口金字塔', '农业地域类型图', '工业分布图', '交通分布图', '城市功能区图',
  '土地利用图', '遥感影像', 'GIS 图层', '夜间灯光图', '世界气候类型图'
];

const LAYERS_GROUPS = ['气候', '地表', '海洋', '生态', '人口', '灾害', '世界银行', '其他'];
const BASE_REQUIRED = ['id', 'name', 'desc', 'url', 'maxZoom', 'attribution'];
const OVERLAY_REQUIRED = ['id', 'name', 'group', 'type', 'defaultTime', 'timeKind', 'opacity', 'desc', 'source', 'legend', 'catalogNames'];
const GIBS_OVERLAY_REQUIRED = ['layer', 'tms', 'maxNativeZoom', 'ext'];
const WORLDBANK_OVERLAY_REQUIRED = ['indicator', 'valueKind', 'scale', 'breaks'];
const WORLDBANK_INDICATORS = ['NY.GDP.MKTP.CD','NY.GDP.PCAP.CD','NY.GDP.MKTP.KD.ZG','SP.POP.TOTL','SP.URB.TOTL.IN.ZS','SP.URB.GROW','EN.POP.DNST','NV.IND.TOTL.ZS','NV.SRV.TOTL.ZS','NV.AGR.TOTL.ZS','SL.UEM.TOTL.ZS','SP.DYN.LE00.IN','IT.NET.USER.ZS','AG.LND.AGRI.ZS','SP.RUR.TOTL.ZS'];
const WORLDBANK_VALUE_KINDS = ['gdp', 'percap', 'growth', 'pct', 'pop', 'density', 'years'];
const FEATURE_REQUIRED = ['id', 'name', 'type', 'group', 'url', 'desc', 'source', 'attribution', 'defaultOn', 'catalogNames'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const WB_REQUIRED_CODES = [
  'NY.GDP.MKTP.CD',
  'NY.GDP.PCAP.CD',
  'NY.GDP.MKTP.KD.ZG',
  'SP.POP.TOTL',
  'SP.URB.TOTL.IN.ZS',
  'SP.URB.GROW',
  'EN.POP.DNST',
  'NV.IND.TOTL.ZS',
  'NV.SRV.TOTL.ZS',
  'NV.AGR.TOTL.ZS',
  'SL.UEM.TOTL.ZS',
  'SP.DYN.LE00.IN',
  'IT.NET.USER.ZS',
  'AG.LND.AGRI.ZS'
];
const WB_EXPECTED_CODES = WB_REQUIRED_CODES.concat(['SP.RUR.TOTL.ZS']);
const WB_COUNTRY_FIELDS = ['name', 'iso2', 'region', 'income', 'capital'];

const CITIES_FIELDS = ['name', 'zh', 'lat', 'lon', 'cc', 'adm1', 'pop'];

/* ------------------------------------------------------------------ */
/* 文件加载                                                            */
/* ------------------------------------------------------------------ */

function loadDataFile(relPath, globalName) {
  const absPath = path.join(ROOT, relPath);
  const info = {
    relPath: relPath,
    absPath: absPath,
    status: 'missing',
    bytes: null,
    source: null,
    value: undefined,
    error: null
  };

  try {
    const st = fs.statSync(absPath);
    if (!st.isFile()) return info;
    info.bytes = st.size;
  } catch (e) {
    return info;
  }

  let code;
  try {
    code = fs.readFileSync(absPath, 'utf8');
  } catch (e) {
    info.status = 'read-error';
    info.error = e && e.message ? e.message : String(e);
    return info;
  }
  info.source = code;

  try {
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { filename: absPath, timeout: 20000 });
    const value = sandbox.window ? sandbox.window[globalName] : undefined;
    if (value === undefined) {
      info.status = 'missing-global';
      info.error = 'window.' + globalName + ' 未定义';
      return info;
    }
    info.value = value;
    info.status = 'loaded';
  } catch (e) {
    info.status = 'load-error';
    info.error = e && e.message ? e.message : String(e);
  }
  return info;
}

/* ------------------------------------------------------------------ */
/* catalog 校验                                                        */
/* ------------------------------------------------------------------ */

function validateCatalog(data) {
  const B = createBucket();
  const value = data.value;

  if (!isPlainObject(value)) {
    addError('catalog', '结构', 'window.GEO_CATALOG 不是对象');
    return;
  }

  const meta = value.meta;
  const items = value.items;

  if (!isPlainObject(meta)) {
    addError('catalog', '结构', 'meta 缺失或不是对象');
  }
  if (!Array.isArray(items)) {
    addError('catalog', '结构', 'items 缺失或不是数组');
    B.flush('catalog');
    return;
  }

  if (isPlainObject(meta)) {
    if (!hasOwn(meta, 'total') || !isIntegerNumber(meta.total)) {
      B.add('ERROR', 'meta.total 缺失或不是整数', '');
    } else if (meta.total !== items.length) {
      B.add('ERROR', 'meta.total 与实际条目数不一致', 'meta.total=' + meta.total + '，items.length=' + items.length);
    }
    if (!isNonEmptyString(meta.version)) B.add('WARN', 'meta.version 缺失或为空', '');
    if (!isNonEmptyString(meta.updated)) B.add('WARN', 'meta.updated 缺失或为空', '');
  }

  stat('catalog', '条目数: ' + items.length + '（目标 440–460）；meta.total=' + (isPlainObject(meta) && hasOwn(meta, 'total') ? String(meta.total) : '缺失'));
  if (items.length < 440 || items.length > 460) {
    B.add('ERROR', '总条目数不在 440–460 范围', '实际 ' + items.length + ' 条');
  }

  const catCounts = {};
  CATALOG_CATS.forEach(function (c) { catCounts[c] = 0; });

  const subCounts = {};
  CATALOG_CATS.forEach(function (c) {
    subCounts[c] = {};
    CATALOG_SUBS[c].forEach(function (s) { subCounts[c][s] = 0; });
  });

  const tierCounts = { '1': 0, '2': 0, '3': 0 };
  const idSeen = new Map();
  const nameSeen = new Map();
  const tier1Names = new Set();

  items.forEach(function (item, i) {
    const where = '#' + (i + 1);
    if (!isPlainObject(item)) {
      B.add('ERROR', '条目不是对象', where);
      return;
    }

    const at = where + (isNonEmptyString(item.id) ? ' id=' + item.id : '');

    CATALOG_REQUIRED.forEach(function (f) {
      if (!hasOwn(item, f)) {
        if (CATALOG_SOFT_REQUIRED.indexOf(f) >= 0) {
          B.add('WARN', '规范可选字段缺失: ' + f, at);
        } else {
          B.add('ERROR', '必填字段缺失: ' + f, at);
        }
      }
    });

    if (hasOwn(item, 'id')) {
      if (!isNonEmptyString(item.id)) {
        B.add('ERROR', 'id 为空或不是字符串', where);
      } else {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) {
          B.add('WARN', 'id 非 kebab-case', at + ' id=' + item.id);
        }
        if (idSeen.has(item.id)) {
          B.add('ERROR', 'id 重复', item.id + '（' + idSeen.get(item.id) + ' 与 ' + where + '）');
        } else {
          idSeen.set(item.id, where);
        }
      }
    }

    if (hasOwn(item, 'name')) {
      if (!isNonEmptyString(item.name)) {
        B.add('ERROR', 'name 为空或不是字符串', where);
      } else {
        if (nameSeen.has(item.name)) {
          B.add('ERROR', 'name 重复', item.name + '（' + nameSeen.get(item.name) + ' 与 ' + where + '）');
        } else {
          nameSeen.set(item.name, where);
        }
      }
    }

    if (hasOwn(item, 'en')) {
      if (typeof item.en !== 'string') B.add('ERROR', 'en 不是字符串', at);
      else if (!item.en.trim()) B.add('WARN', 'en 为空字符串', at);
    }

    const catValid = CATALOG_CATS.indexOf(item.cat) >= 0;
    if (hasOwn(item, 'cat')) {
      if (!catValid) B.add('ERROR', 'cat 非法', at + ' cat=' + String(item.cat));
      else catCounts[item.cat] += 1;
    }

    if (hasOwn(item, 'sub')) {
      if (catValid) {
        if (CATALOG_SUBS[item.cat].indexOf(item.sub) < 0) {
          B.add('ERROR', 'sub 不属于当前 cat', at + ' cat=' + item.cat + ' sub=' + String(item.sub));
        } else {
          subCounts[item.cat][item.sub] += 1;
        }
      } else {
        let foundAnywhere = false;
        CATALOG_CATS.forEach(function (c) {
          if (CATALOG_SUBS[c].indexOf(item.sub) >= 0) foundAnywhere = true;
        });
        if (!foundAnywhere) B.add('ERROR', 'sub 不在合法子类列表中', at + ' sub=' + String(item.sub));
      }
    }

    if (hasOwn(item, 'tier')) {
      if (item.tier === 1 || item.tier === 2 || item.tier === 3) {
        tierCounts[String(item.tier)] += 1;
        if (item.tier === 1 && isNonEmptyString(item.name)) tier1Names.add(item.name);
      } else {
        B.add('ERROR', 'tier 不是 1/2/3', at + ' tier=' + String(item.tier));
      }
    }

    if (hasOwn(item, 'levels')) {
      if (!Array.isArray(item.levels) || item.levels.length === 0) {
        B.add('ERROR', 'levels 不是非空数组', at);
      } else {
        let allValid = true;
        let ordered = true;
        let lastIdx = -1;
        const seenLevels = new Set();
        item.levels.forEach(function (lv) {
          const idx = CATALOG_LEVELS.indexOf(lv);
          if (idx < 0) allValid = false;
          if (seenLevels.has(lv)) B.add('ERROR', 'levels 含重复值', at + ' ' + String(lv));
          seenLevels.add(lv);
          if (idx >= 0) {
            if (idx < lastIdx) ordered = false;
            lastIdx = idx;
          }
        });
        if (!allValid) B.add('ERROR', 'levels 含非法值', at + ' ' + JSON.stringify(item.levels));
        if (!ordered) B.add('WARN', 'levels 顺序不符合 背景/市/镇/村/块', at + ' ' + JSON.stringify(item.levels));
      }
    }

    if (hasOwn(item, 'desc')) {
      if (typeof item.desc !== 'string') B.add('ERROR', 'desc 不是字符串', at);
      else if (!item.desc.trim()) B.add('ERROR', 'desc 为空', at);
      else if (item.desc.length > 48) B.add('WARN', 'desc 超过 48 字', at + ' 长度=' + item.desc.length);
    }

    if (hasOwn(item, 'read')) {
      if (typeof item.read !== 'string') B.add('ERROR', 'read 不是字符串', at);
      else if (!item.read.trim()) B.add('ERROR', 'read 为空', at);
      else if (item.read.length > 75) B.add('WARN', 'read 超过 75 字', at + ' 长度=' + item.read.length);
    }

    if (hasOwn(item, 'sources')) {
      if (!Array.isArray(item.sources)) {
        B.add('ERROR', 'sources 不是数组', at);
      } else {
        if (item.sources.length < 1 || item.sources.length > 3) {
          B.add('ERROR', 'sources 数量不在 1–3', at + ' 数量=' + item.sources.length);
        }
        item.sources.forEach(function (s, si) {
          if (!isNonEmptyString(s)) B.add('ERROR', 'sources 含空项或非字符串', at + ' 第' + (si + 1) + '项');
        });
      }
    }

    if (hasOwn(item, 'live')) {
      if (item.live !== null && typeof item.live !== 'string') {
        B.add('ERROR', 'live 必须为 null 或字符串', at + ' 实际类型=' + (item.live === null ? 'null' : typeof item.live));
      }
    }

    if (hasOwn(item, 'tags')) {
      if (!Array.isArray(item.tags)) {
        B.add('WARN', 'tags 不是数组', at);
      } else {
        if (item.tags.length < 1 || item.tags.length > 3) {
          B.add('WARN', 'tags 数量不在 1–3', at + ' 数量=' + item.tags.length);
        }
        item.tags.forEach(function (t, ti) {
          if (!isNonEmptyString(t)) B.add('WARN', 'tags 含空项或非字符串', at + ' 第' + (ti + 1) + '项');
        });
      }
    }
  });

  CATALOG_CATS.forEach(function (c) {
    if (catCounts[c] === 0) {
      B.add('ERROR', '分类没有任何条目: ' + c, '该分类 0 条');
    }
  });

  CATALOG_CATS.forEach(function (c) {
    CATALOG_SUBS[c].forEach(function (s) {
      const n = subCounts[c][s];
      if (n < 4) {
        B.add('ERROR', '子类不足 4 条: ' + c + '/' + s, '实际 ' + n + ' 条');
      }
    });
  });

  if (tierCounts['1'] < 30 || tierCounts['1'] > 38) {
    B.add('WARN', 'tier1 数量不在 30–38', '实际 ' + tierCounts['1'] + ' 条');
  }

  const missingTier1 = CATALOG_TIER1_CORE_NAMES.filter(function (n) {
    return !tier1Names.has(n);
  });
  if (missingTier1.length > 0) {
    B.add('WARN', 'tier1 必备名称缺失', missingTier1.join('、'));
  }

  stat('catalog', '分类分布: ' + CATALOG_CATS.map(function (c) {
    return c + ' ' + catCounts[c];
  }).join(' / '));

  CATALOG_CATS.forEach(function (c) {
    stat('catalog', '子类分布[' + c + ']: ' + CATALOG_SUBS[c].map(function (s) {
      return s + ' ' + subCounts[c][s];
    }).join(' / '));
  });

  stat('catalog', 'tier 分布: tier1=' + tierCounts['1'] + ' / tier2=' + tierCounts['2'] + ' / tier3=' + tierCounts['3']);

  B.flush('catalog');
}

/* ------------------------------------------------------------------ */
/* layers 校验                                                         */
/* ------------------------------------------------------------------ */

function validateLayers(data) {
  const B = createBucket();
  const value = data.value;

  if (!isPlainObject(value)) {
    addError('layers', '结构', 'window.GEO_LAYERS 不是对象');
    return;
  }

  if (!isPlainObject(value.meta)) {
    B.add('WARN', 'meta 缺失或不是对象', '');
  }

  /* ---- bases ---- */
  if (!Array.isArray(value.bases)) {
    B.add('ERROR', 'bases 缺失或不是数组', '');
  } else {
    const bases = value.bases;
    stat('layers', '底图: ' + bases.length + ' 个（要求 3–4）');
    if (bases.length < 3 || bases.length > 4) {
      B.add('ERROR', '底图数量不在 3–4', '实际 ' + bases.length + ' 个');
    }
    const seenBaseIds = new Map();
    bases.forEach(function (b, i) {
      const where = 'bases[' + i + ']';
      if (!isPlainObject(b)) {
        B.add('ERROR', '底图不是对象', where);
        return;
      }
      BASE_REQUIRED.forEach(function (f) {
        if (!hasOwn(b, f)) B.add('ERROR', '底图缺字段: ' + f, where);
      });
      if (hasOwn(b, 'id')) {
        if (!isNonEmptyString(b.id)) {
          B.add('ERROR', '底图 id 无效', where);
        } else if (seenBaseIds.has(b.id)) {
          B.add('ERROR', '底图 id 重复', b.id);
        } else {
          seenBaseIds.set(b.id, where);
        }
      }
      ['name', 'desc', 'url', 'attribution'].forEach(function (f) {
        if (hasOwn(b, f) && !isNonEmptyString(b[f])) B.add('ERROR', '底图 ' + f + ' 无效', where);
      });
      if (hasOwn(b, 'maxZoom') && !(isFiniteNumber(b.maxZoom) && b.maxZoom > 0)) {
        B.add('ERROR', '底图 maxZoom 无效', where + ' 值=' + String(b.maxZoom));
      }
    });
    stat('layers', '底图 id: ' + bases.map(function (b) {
      return isPlainObject(b) && b.id !== undefined ? String(b.id) : '?';
    }).join(', '));
  }

  /* ---- overlays ---- */
  if (!Array.isArray(value.overlays)) {
    B.add('ERROR', 'overlays 缺失或不是数组', '');
  } else {
    const overlays = value.overlays;
    const gibsOverlays = overlays.filter(function (ov) { return isPlainObject(ov) && ov.type === 'gibs'; });
    const wbOverlays = overlays.filter(function (ov) { return isPlainObject(ov) && ov.type === 'worldbank'; });
    stat('layers', '专题图层: ' + overlays.length + ' 个（GIBS ' + gibsOverlays.length + '，世界银行 ' + wbOverlays.length + '）');
    if (gibsOverlays.length < 18) {
      B.add('ERROR', 'GIBS 专题图层不足 18', '实际 ' + gibsOverlays.length + ' 个');
    }
    if (gibsOverlays.length > 22) {
      B.add('WARN', 'GIBS 专题图层超过 22', '实际 ' + gibsOverlays.length + ' 个');
    }
    if (wbOverlays.length !== 15) {
      B.add('WARN', '世界银行图层数量不是 15', '实际 ' + wbOverlays.length + ' 个');
    }
    if (overlays.length < 33) {
      B.add('ERROR', '专题图层总数不足 33', '实际 ' + overlays.length + ' 个');
    }

    const seenOverlayIds = new Map();

    overlays.forEach(function (ov, i) {
      const where = 'overlays[' + i + ']';
      if (!isPlainObject(ov)) {
        B.add('ERROR', '图层不是对象', where);
        return;
      }
      const at = isNonEmptyString(ov.id) ? 'id=' + ov.id : where;

      OVERLAY_REQUIRED.forEach(function (f) {
        if (!hasOwn(ov, f)) B.add('ERROR', '图层缺字段: ' + f, at);
      });
      if (ov.type === 'gibs') {
        GIBS_OVERLAY_REQUIRED.forEach(function (f) {
          if (!hasOwn(ov, f)) B.add('ERROR', 'GIBS 图层缺字段: ' + f, at);
        });
      } else if (ov.type === 'worldbank') {
        WORLDBANK_OVERLAY_REQUIRED.forEach(function (f) {
          if (!hasOwn(ov, f)) B.add('ERROR', '世界银行图层缺字段: ' + f, at);
        });
      }

      if (hasOwn(ov, 'id')) {
        if (!isNonEmptyString(ov.id)) {
          B.add('ERROR', '图层 id 无效', where);
        } else {
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(ov.id)) {
            B.add('WARN', '图层 id 非 kebab-case', at);
          }
          if (seenOverlayIds.has(ov.id)) {
            B.add('ERROR', '图层 id 重复', ov.id);
          } else {
            seenOverlayIds.set(ov.id, at);
          }
        }
      }

      ['name', 'desc', 'source', 'defaultTime'].forEach(function (f) {
        if (hasOwn(ov, f) && !isNonEmptyString(ov[f])) B.add('ERROR', '图层 ' + f + ' 无效', at);
      });
      if (ov.type === 'gibs') {
        ['layer', 'tms'].forEach(function (f) {
          if (hasOwn(ov, f) && !isNonEmptyString(ov[f])) B.add('ERROR', '图层 ' + f + ' 无效', at);
        });
      }

      if (hasOwn(ov, 'group') && LAYERS_GROUPS.indexOf(ov.group) < 0) {
        B.add('ERROR', '图层 group 非法', at + ' group=' + String(ov.group));
      }
      if (hasOwn(ov, 'type') && ov.type !== 'gibs' && ov.type !== 'worldbank') {
        B.add('ERROR', '图层 type 非 gibs/worldbank', at + ' type=' + String(ov.type));
      }
      if (ov.type === 'gibs' && hasOwn(ov, 'ext') && ov.ext !== 'png' && ov.ext !== 'jpg') {
        B.add('ERROR', '图层 ext 非 png/jpg', at + ' ext=' + String(ov.ext));
      }
      if (hasOwn(ov, 'timeKind') && ['static', 'month', 'day'].indexOf(ov.timeKind) < 0) {
        B.add('ERROR', '图层 timeKind 非法', at + ' timeKind=' + String(ov.timeKind));
      }
      if (hasOwn(ov, 'maxNativeZoom') && !(isIntegerNumber(ov.maxNativeZoom) && ov.maxNativeZoom > 0)) {
        B.add('ERROR', '图层 maxNativeZoom 无效', at + ' 值=' + String(ov.maxNativeZoom));
      }
      if (hasOwn(ov, 'opacity') && !(isFiniteNumber(ov.opacity) && ov.opacity >= 0 && ov.opacity <= 1)) {
        B.add('ERROR', '图层 opacity 无效（应为 0–1）', at + ' 值=' + String(ov.opacity));
      }
      if (hasOwn(ov, 'desc') && typeof ov.desc === 'string' && ov.desc.length > 60) {
        B.add('WARN', '图层 desc 超过 60 字', at + ' 长度=' + ov.desc.length);
      }

      if (ov.type === 'worldbank') {
        if (hasOwn(ov, 'indicator') && WORLDBANK_INDICATORS.indexOf(ov.indicator) < 0) {
          B.add('ERROR', '世界银行图层 indicator 不在支持的 15 项指标内', at + ' indicator=' + String(ov.indicator));
        }
        if (hasOwn(ov, 'valueKind') && WORLDBANK_VALUE_KINDS.indexOf(ov.valueKind) < 0) {
          B.add('ERROR', '世界银行图层 valueKind 非法', at + ' valueKind=' + String(ov.valueKind));
        }
        if (hasOwn(ov, 'scale') && ov.scale !== 'log' && ov.scale !== 'linear') {
          B.add('ERROR', '世界银行图层 scale 非法', at + ' scale=' + String(ov.scale));
        }
        if (hasOwn(ov, 'breaks')) {
          if (!Array.isArray(ov.breaks) || ov.breaks.length !== 4) {
            B.add('ERROR', '世界银行图层 breaks 应为 4 个数字', at);
          } else {
            let prevBreak = null;
            ov.breaks.forEach(function (v, bi) {
              if (!isFiniteNumber(v)) B.add('ERROR', 'breaks 含非数字', at + ' breaks[' + bi + ']');
              else if (prevBreak !== null && v <= prevBreak) B.add('ERROR', 'breaks 未严格递增', at + ' breaks[' + bi + ']');
              if (isFiniteNumber(v)) prevBreak = v;
            });
          }
        }
        if (isPlainObject(ov.legend) && Array.isArray(ov.legend.stops) && Array.isArray(ov.breaks) && ov.legend.stops.length !== ov.breaks.length + 1) {
          B.add('ERROR', '世界银行图例 stops 数量应为 breaks+1', at);
        }
        if (hasOwn(ov, 'timeKind') && ov.timeKind !== 'static') {
          B.add('ERROR', '世界银行图层 timeKind 必须为 static', at);
        }
      }

      /* 时间字段 */
      const tk = ov.timeKind;
      if (tk === 'static') {
        if (hasOwn(ov, 'defaultTime') && ov.defaultTime !== 'default') {
          B.add('ERROR', 'static 图层 defaultTime 应为 "default"', at + ' 值=' + String(ov.defaultTime));
        }
        if (hasOwn(ov, 'timeRange')) {
          B.add('WARN', 'static 图层不应带 timeRange', at);
        }
      } else if (tk === 'month' || tk === 'day') {
        if (!hasOwn(ov, 'timeRange') || !Array.isArray(ov.timeRange) || ov.timeRange.length !== 2) {
          B.add('ERROR', '动态图层缺 timeRange 或不是 2 元数组', at);
        } else {
          const s = ov.timeRange[0];
          const e = ov.timeRange[1];
          if (typeof s !== 'string' || typeof e !== 'string' || !DATE_RE.test(s) || !DATE_RE.test(e)) {
            B.add('ERROR', 'timeRange 日期格式错误', at + ' ' + JSON.stringify(ov.timeRange));
          } else {
            if (s > e) B.add('ERROR', 'timeRange 起止颠倒', at + ' ' + s + ' – ' + e);
            if (tk === 'month' && (s.slice(8, 10) !== '01' || e.slice(8, 10) !== '01')) {
              B.add('ERROR', 'month 层 timeRange 必须为 YYYY-MM-01', at + ' ' + s + ' – ' + e);
            }
            if (typeof ov.defaultTime === 'string' && DATE_RE.test(ov.defaultTime)) {
              if (ov.defaultTime < s || ov.defaultTime > e) {
                B.add('WARN', 'defaultTime 超出 timeRange', at + ' ' + ov.defaultTime);
              }
            }
          }
        }
        if (typeof ov.defaultTime === 'string') {
          if (!DATE_RE.test(ov.defaultTime)) {
            B.add('ERROR', 'defaultTime 日期格式错误', at + ' 值=' + ov.defaultTime);
          } else if (tk === 'month' && ov.defaultTime.slice(8, 10) !== '01') {
            B.add('ERROR', 'month 层 defaultTime 必须为 YYYY-MM-01', at + ' 值=' + ov.defaultTime);
          }
        }
      }

      /*
       * spec 没有为 layers 定义 live 字段；任务要求“如有则必须为 null”。
       * 这里仅在出现且非 null 时提示，不强制要求该字段存在。
       */
      if (hasOwn(ov, 'live') && ov.live !== null) {
        B.add('WARN', '图层 live 字段存在时须为 null', at + ' 值=' + String(ov.live));
      }

      /* legend */
      if (hasOwn(ov, 'legend')) {
        const lg = ov.legend;
        if (!isPlainObject(lg)) {
          B.add('ERROR', 'legend 不是对象', at);
        } else {
          ['title', 'unit'].forEach(function (f) {
            if (!hasOwn(lg, f)) B.add('ERROR', 'legend 缺字段: ' + f, at);
            else if (!isNonEmptyString(lg[f])) B.add('ERROR', 'legend.' + f + ' 无效', at);
          });
          if (!hasOwn(lg, 'note')) {
            B.add('ERROR', 'legend 缺字段: note', at);
          } else if (typeof lg.note !== 'string') {
            B.add('ERROR', 'legend.note 不是字符串', at);
          }
          if (!hasOwn(lg, 'stops')) {
            B.add('ERROR', 'legend.stops 缺失', at);
          } else if (!Array.isArray(lg.stops)) {
            B.add('ERROR', 'legend.stops 不是数组', at);
          } else {
            if (lg.stops.length === 0) {
              B.add('ERROR', 'legend.stops 为空', at);
            } else if (lg.stops.length < 3 || lg.stops.length > 9) {
              B.add('ERROR', 'legend.stops 数量不在 3–9', at + ' 数量=' + lg.stops.length);
            }
            let prev = null;
            lg.stops.forEach(function (st, si) {
              const stAt = at + ' stops[' + si + ']';
              if (!isPlainObject(st)) {
                B.add('ERROR', 'legend.stop 不是对象', stAt);
                return;
              }
              ['v', 'c', 'label'].forEach(function (f) {
                if (!hasOwn(st, f)) B.add('ERROR', 'legend.stop 缺字段: ' + f, stAt);
              });
              if (hasOwn(st, 'v')) {
                if (!isFiniteNumber(st.v)) {
                  B.add('ERROR', 'legend.stop.v 不是数字', stAt + ' v=' + String(st.v));
                } else {
                  if (prev !== null && st.v <= prev) {
                    B.add('ERROR', 'legend.stops 未按 v 严格递增', stAt + ' 前值=' + prev + ' 当前=' + st.v);
                  }
                  prev = st.v;
                }
              }
              if (hasOwn(st, 'c') && !isNonEmptyString(st.c)) B.add('ERROR', 'legend.stop.c 无效', stAt);
              if (hasOwn(st, 'label') && !isNonEmptyString(st.label)) B.add('ERROR', 'legend.stop.label 无效', stAt);
            });
          }
        }
      }

      if (hasOwn(ov, 'catalogNames')) {
        if (!Array.isArray(ov.catalogNames)) {
          B.add('ERROR', 'catalogNames 不是数组', at);
        } else {
          if (ov.catalogNames.length > 4) {
            B.add('WARN', 'catalogNames 超过 4 个', at + ' 数量=' + ov.catalogNames.length);
          }
          ov.catalogNames.forEach(function (x, xi) {
            if (!isNonEmptyString(x)) B.add('ERROR', 'catalogNames 含非法值', at + ' 第' + (xi + 1) + '项');
          });
        }
      }

      const cnCount = Array.isArray(ov.catalogNames) ? ov.catalogNames.length : 0;
      stat('layers', 'overlay ' + (isNonEmptyString(ov.id) ? ov.id : '?') + ' | group=' + (typeof ov.group === 'string' ? ov.group : '?') + ' | catalogNames=' + cnCount + (isNonEmptyString(ov.name) ? ' | ' + ov.name : ''));
    });
  }

  /* ---- features ---- */
  if (!Array.isArray(value.features)) {
    B.add('ERROR', 'features 缺失或不是数组', '');
  } else {
    const features = value.features;
    if (features.length < 1) {
      B.add('ERROR', 'features 至少需要 1 个', '实际 0 个');
    }
    const seenFeatureIds = new Map();
    features.forEach(function (ft, i) {
      const where = 'features[' + i + ']';
      if (!isPlainObject(ft)) {
        B.add('ERROR', '要素不是对象', where);
        return;
      }
      const at = isNonEmptyString(ft.id) ? 'id=' + ft.id : where;

      FEATURE_REQUIRED.forEach(function (f) {
        if (!hasOwn(ft, f)) B.add('ERROR', '要素缺字段: ' + f, at);
      });
      ['name', 'url', 'desc', 'source', 'attribution'].forEach(function (f) {
        if (hasOwn(ft, f) && !isNonEmptyString(ft[f])) B.add('ERROR', '要素 ' + f + ' 无效', at);
      });
      if (hasOwn(ft, 'group') && LAYERS_GROUPS.indexOf(ft.group) < 0) {
        B.add('ERROR', '要素 group 非法', at + ' group=' + String(ft.group));
      }
      if (hasOwn(ft, 'type') && ft.type !== 'geojson') {
        B.add('ERROR', '要素 type 非 geojson', at + ' type=' + String(ft.type));
      }
      if (hasOwn(ft, 'defaultOn') && typeof ft.defaultOn !== 'boolean') {
        B.add('ERROR', '要素 defaultOn 不是布尔值', at);
      }
      if (hasOwn(ft, 'catalogNames')) {
        if (!Array.isArray(ft.catalogNames)) {
          B.add('ERROR', '要素 catalogNames 不是数组', at);
        } else {
          ft.catalogNames.forEach(function (x, xi) {
            if (!isNonEmptyString(x)) B.add('ERROR', '要素 catalogNames 含非法值', at + ' 第' + (xi + 1) + '项');
          });
        }
      }
      if (hasOwn(ft, 'id') && isNonEmptyString(ft.id)) {
        if (seenFeatureIds.has(ft.id)) {
          B.add('ERROR', '要素 id 重复', ft.id);
        } else {
          seenFeatureIds.set(ft.id, at);
        }
      }
    });
    stat('layers', 'features: ' + features.length + ' 个' + (features.length > 0 ? '（' + features.map(function (ft) {
      return isPlainObject(ft) && isNonEmptyString(ft.id) ? ft.id : '?';
    }).join(', ') + '）' : ''));
  }

  B.flush('layers');
}

/* ------------------------------------------------------------------ */
/* worldbank 校验                                                      */
/* ------------------------------------------------------------------ */

function validateWorldbank(data) {
  const B = createBucket();
  const value = data.value;

  if (!isPlainObject(value)) {
    addError('worldbank', '结构', 'window.GEO_WORLDBANK 不是对象');
    return;
  }

  if (!isPlainObject(value.meta)) {
    B.add('WARN', 'meta 缺失或不是对象', '');
  }

  const countries = value.countries;
  let countryKeys = [];

  if (!isPlainObject(countries)) {
    B.add('ERROR', 'countries 缺失或不是对象', '');
  } else {
    countryKeys = Object.keys(countries);
    stat('worldbank', 'countries: ' + countryKeys.length + ' 个经济体（World Bank 约 217；<180 记 WARN）');
    if (countryKeys.length < 180) {
      B.add('WARN', 'countries 数量不足 180', '实际 ' + countryKeys.length + ' 个');
    }
    countryKeys.forEach(function (code) {
      if (!/^[A-Z]{3}$/.test(code)) {
        B.add('WARN', '国家键不是 ISO3 大写', code);
      }
      const c = countries[code];
      if (!isPlainObject(c)) {
        B.add('ERROR', '国家条目不是对象', code);
        return;
      }
      WB_COUNTRY_FIELDS.forEach(function (f) {
        if (!hasOwn(c, f)) {
          B.add('ERROR', '国家缺字段: ' + f, code);
        } else if (typeof c[f] !== 'string') {
          B.add('ERROR', '国家字段类型错误: ' + f, code + ' ' + f + '=' + typeof c[f]);
        } else if (!c[f].trim()) {
          B.add('WARN', '国家字段为空: ' + f, code);
        }
      });
      if (typeof c.iso2 === 'string' && !/^[A-Z]{2}$/.test(c.iso2)) {
        B.add('WARN', 'iso2 格式异常', code + ' iso2=' + c.iso2);
      }
    });
  }

  const indicators = value.indicators;

  if (!isPlainObject(indicators)) {
    B.add('ERROR', 'indicators 缺失或不是对象', '');
  } else {
    const codes = Object.keys(indicators);
    stat('worldbank', 'indicators: ' + codes.length + ' 个（规范必需 14 个；任务目标至少 15 个）');

    WB_REQUIRED_CODES.forEach(function (code) {
      if (!hasOwn(indicators, code)) {
        B.add('ERROR', '缺少必需指标: ' + code, '');
      }
    });
    if (codes.length < 15) {
      B.add('WARN', '指标数不足 15', '实际 ' + codes.length + ' 个（spec 中 SP.RUR.TOTL.ZS 为可选，任务目标 15）');
    }

    codes.forEach(function (code) {
      if (WB_EXPECTED_CODES.indexOf(code) < 0) {
        B.add('WARN', '规范列表外的指标代码', code);
      }
      const ind = indicators[code];
      if (!isPlainObject(ind)) {
        B.add('ERROR', '指标条目不是对象', code);
        return;
      }

      ['name', 'short', 'unit', 'year', 'values'].forEach(function (f) {
        if (!hasOwn(ind, f)) B.add('ERROR', '指标缺字段: ' + f, code);
      });
      ['name', 'short', 'unit'].forEach(function (f) {
        if (hasOwn(ind, f) && !isNonEmptyString(ind[f])) B.add('ERROR', '指标 ' + f + ' 无效', code);
      });
      if (hasOwn(ind, 'year') && !isIntegerNumber(ind.year)) {
        B.add('ERROR', '指标 year 不是整数', code + ' year=' + String(ind.year));
      }

      if (!hasOwn(ind, 'values')) {
        /* 缺字段已记 ERROR */
      } else if (!isPlainObject(ind.values)) {
        B.add('ERROR', '指标 values 不是对象', code);
      } else {
        const isoKeys = Object.keys(ind.values);
        let covered = 0;
        let minYear = null;
        let maxYear = null;
        let points = 0;
        let unknownCountries = 0;

        isoKeys.forEach(function (iso3) {
          if (!/^[A-Z]{3}$/.test(iso3)) {
            B.add('WARN', '指标 values 国家键不是 ISO3 大写', code + ' ' + iso3);
          }
          if (countryKeys.indexOf(iso3) < 0) unknownCountries += 1;

          const arr = ind.values[iso3];
          if (!Array.isArray(arr)) {
            B.add('ERROR', '指标 values 条目不是数组', code + ' ' + iso3);
            return;
          }
          if (arr.length > 10) {
            B.add('ERROR', '指标单国年份超过 10 年', code + ' ' + iso3 + ' 长度=' + arr.length);
          }
          if (arr.length > 0) covered += 1;

          let prevYear = null;
          arr.forEach(function (pair, pi) {
            const where = code + ' ' + iso3 + '[' + pi + ']';
            if (!Array.isArray(pair) || pair.length !== 2) {
              B.add('ERROR', '指标数据点不是 [year,value]', where);
              return;
            }
            const y = pair[0];
            const v = pair[1];
            if (!isIntegerNumber(y)) {
              B.add('ERROR', '数据点年份不是整数', where + ' year=' + String(y));
            } else {
              if (prevYear !== null && y >= prevYear) {
                B.add('ERROR', '年份未严格降序', where + ' 前=' + prevYear + ' 当前=' + y);
              }
              prevYear = y;
              if (minYear === null || y < minYear) minYear = y;
              if (maxYear === null || y > maxYear) maxYear = y;
            }
            if (v !== null && !isFiniteNumber(v)) {
              B.add('ERROR', '数据点值非数字且非 null', where + ' value=' + String(v));
            }
            points += 1;
          });
        });

        if (unknownCountries > 0) {
          B.add('WARN', '指标引用了 countries 中不存在的国家键', code + ' 共 ' + unknownCountries + ' 个');
        }

        const range = minYear === null ? '无' : minYear + '–' + maxYear;
        stat('worldbank', code + ' ' + (typeof ind.short === 'string' ? ind.short : '(缺 short)') + ': 覆盖国家 ' + covered + '，数据点 ' + points + '，年份 ' + range + '，指标年份 ' + (ind.year !== undefined ? String(ind.year) : '?'));

        if (covered === 0) {
          if (WB_REQUIRED_CODES.indexOf(code) >= 0) {
            B.add('ERROR', '必需指标无任何国家数据', code);
          } else {
            B.add('WARN', '指标无任何国家数据', code);
          }
        }
      }
    });
  }

  B.flush('worldbank');
}

/* ------------------------------------------------------------------ */
/* cities 校验                                                         */
/* ------------------------------------------------------------------ */

function validateCities(data) {
  const B = createBucket();
  const value = data.value;

  if (!isPlainObject(value)) {
    addError('cities', '结构', 'window.GEO_CITIES 不是对象');
    return;
  }

  if (!Array.isArray(value.fields)) {
    B.add('ERROR', 'fields 缺失或不是数组', '');
  } else {
    const same = value.fields.length === CITIES_FIELDS.length && value.fields.every(function (f, i) {
      return f === CITIES_FIELDS[i];
    });
    if (!same) {
      B.add('ERROR', 'fields 与规范不一致', '期望=' + JSON.stringify(CITIES_FIELDS) + ' 实际=' + JSON.stringify(value.fields));
    }
  }

  if (!Array.isArray(value.rows)) {
    B.add('ERROR', 'rows 缺失或不是数组', '');
    B.flush('cities');
    return;
  }

  const rows = value.rows;
  stat('cities', 'rows: ' + rows.length + ' 行（目标 15000–40000）');
  stat('cities', '文件大小: ' + formatBytes(data.bytes));
  if (rows.length < 15000 || rows.length > 40000) {
    B.add('WARN', 'rows 数量不在 15000–40000', '实际 ' + rows.length + ' 行');
  }

  const ccSet = new Set();
  const seenRows = new Set();
  let duplicateRows = 0;

  rows.forEach(function (row, i) {
    const where = 'rows[' + i + ']';
    if (!Array.isArray(row)) {
      B.add('ERROR', '行不是数组', where);
      return;
    }
    if (row.length !== 7) {
      B.add('ERROR', '行列数不是 7', where + ' length=' + row.length);
    }

    let key = null;
    try {
      key = JSON.stringify(row);
    } catch (e) {
      key = null;
    }
    if (key !== null) {
      if (seenRows.has(key)) duplicateRows += 1;
      else seenRows.add(key);
    }

    const name = row[0];
    const zh = row[1];
    const lat = row[2];
    const lon = row[3];
    const cc = row[4];
    const adm1 = row[5];
    const pop = row[6];

    if (!isNonEmptyString(name)) B.add('ERROR', 'name 为空或不是字符串', where);
    if (typeof zh !== 'string') B.add('ERROR', 'zh 不是字符串', where);
    if (!(isFiniteNumber(lat) && lat >= -90 && lat <= 90)) B.add('ERROR', 'lat 超出 [-90,90] 或不是数字', where + ' lat=' + String(lat));
    if (!(isFiniteNumber(lon) && lon >= -180 && lon <= 180)) B.add('ERROR', 'lon 超出 [-180,180] 或不是数字', where + ' lon=' + String(lon));
    if (!isNonEmptyString(cc)) {
      B.add('ERROR', 'cc 为空或不是字符串', where);
    } else {
      if (!/^[A-Z]{2}$/.test(cc)) B.add('WARN', 'cc 不是两位大写字母', where + ' cc=' + cc);
      ccSet.add(cc.toUpperCase());
    }
    if (typeof adm1 !== 'string') B.add('ERROR', 'adm1 不是字符串', where);
    if (!(pop === null || isFiniteNumber(pop))) {
      B.add('ERROR', 'pop 不是数字且不是 null', where + ' pop=' + String(pop));
    } else if (isFiniteNumber(pop) && pop < 0) {
      B.add('WARN', 'pop 为负数', where + ' pop=' + pop);
    }
  });

  stat('cities', 'cc 覆盖数量: ' + ccSet.size + ' 个代码');
  stat('cities', '重复行: ' + duplicateRows + ' 行（按 7 列完全一致判定）');
  if (duplicateRows > 0) {
    B.add('WARN', '存在完全重复的行', '共 ' + duplicateRows + ' 行');
  }

  B.flush('cities');
}

function validateCountries(data) {
  const value = data.value;
  if (!isPlainObject(value)) {
    addError('countries', '顶层类型', 'GEO_COUNTRIES 必须是对象');
    return;
  }

  const meta = value.meta;
  if (!isPlainObject(meta)) {
    addError('countries', 'meta 缺失', 'countries.js 需要 meta 对象');
  } else {
    if (!isNonEmptyString(meta.source)) addError('countries', 'meta.source 缺失', '缺少边界数据来源');
    if (!isNonEmptyString(meta.license)) addError('countries', 'meta.license 缺失', '缺少边界数据许可说明');
  }

  const topology = value.topology;
  const collection = topology && topology.objects && topology.objects.countries;
  if (!isPlainObject(collection) || collection.type !== 'GeometryCollection' || !Array.isArray(collection.geometries)) {
    addError('countries', 'TopoJSON 结构', 'topology.objects.countries 必须是 GeometryCollection，并包含 geometries 数组');
    return;
  }
  const geos = collection.geometries;
  if (geos.length < 200) {
    addError('countries', '几何体数量不足', '实际 ' + geos.length + '，期望至少 200 个国家和地区');
  }

  const ids = new Map();
  const duplicates = [];
  const badNames = [];
  const badIso3 = [];
  const badGeometry = [];
  let noIso3 = 0;
  let splitPieces = 0;
  geos.forEach(function (g, i) {
    if (!isPlainObject(g) || !isPlainObject(g.properties)) {
      badGeometry.push('#' + i);
      return;
    }
    if (!isNonEmptyString(g.properties.name)) badNames.push('#' + i);
    const iso3 = g.properties.iso3;
    if (iso3 === undefined || iso3 === null || iso3 === '') {
      noIso3 += 1;
    } else if (typeof iso3 !== 'string' || !/^[A-Z]{3}$/.test(iso3)) {
      badIso3.push(String(iso3));
    } else if (ids.has(iso3)) {
      if (ids.get(iso3) === g.properties.name) {
        splitPieces += 1;
      } else {
        duplicates.push(iso3 + '（' + ids.get(iso3) + ' / ' + g.properties.name + '）');
      }
    } else {
      ids.set(iso3, g.properties.name);
    }
    if (!['Polygon', 'MultiPolygon'].includes(g.type) || !Array.isArray(g.arcs) || g.arcs.length === 0) {
      badGeometry.push('#' + i);
    }
  });
  if (badNames.length > 0) addError('countries', '几何体缺少名称', badNames.length + ' 个几何体 properties.name 为空，示例: ' + badNames.slice(0, 3).join(', '));
  if (badIso3.length > 0) addError('countries', 'iso3 格式异常', badIso3.length + ' 个几何体 iso3 非三个大写字母，示例: ' + badIso3.slice(0, 3).join(', '));
  if (duplicates.length > 0) addError('countries', 'iso3 重复', duplicates.length + ' 个重复代码，示例: ' + duplicates.slice(0, 5).join(', '));
  if (badGeometry.length > 0) addError('countries', '几何类型/arcs 异常', badGeometry.length + ' 个几何体不是有效的 Polygon/MultiPolygon，示例: ' + badGeometry.slice(0, 3).join(', '));
  if (splitPieces > 0) {
    stat('countries', '同名分片几何体: ' + splitPieces + ' 个（同一 ISO3 被拆成多片，允许）');
  }

  let extrasCount = 0;
  if (value.extras !== undefined) {
    if (!Array.isArray(value.extras)) {
      addError('countries', 'extras 类型', 'extras 必须是 Feature 数组');
    } else {
      extrasCount = value.extras.length;
      const badExtras = [];
      value.extras.forEach(function (f, i) {
        if (!isPlainObject(f) || f.type !== 'Feature' || !isPlainObject(f.properties) ||
            !isNonEmptyString(f.properties.iso3) || !isNonEmptyString(f.properties.name) ||
            !isPlainObject(f.geometry)) {
          badExtras.push('#' + i);
        }
      });
      if (badExtras.length > 0) addError('countries', 'extras 结构异常', badExtras.length + ' 个补充 Feature 缺少 iso3/name/geometry，示例: ' + badExtras.slice(0, 3).join(', '));
    }
  }

  if (value.antimeridianFix !== undefined) {
    const fix = value.antimeridianFix;
    if (!isPlainObject(fix) || !isPlainObject(fix.geometries)) {
      addError('countries', 'antimeridianFix 结构', 'antimeridianFix.geometries 必须是按 ISO3 映射的几何对象');
    } else {
      const fixCodes = Object.keys(fix.geometries);
      const badFix = [];
      const badSpan = [];
      fixCodes.forEach(function (code) {
        const geom = fix.geometries[code];
        const polygons = geom && geom.type === 'Polygon' ? [geom.coordinates] : geom && geom.type === 'MultiPolygon' ? geom.coordinates : null;
        if (!/^[A-Z]{3}$/.test(code) || !ids.has(code) || !polygons || !polygons.length) {
          badFix.push(code);
          return;
        }
        let ok = true;
        polygons.forEach(function (poly) {
          if (!Array.isArray(poly) || !poly.length) {
            ok = false;
            return;
          }
          poly.forEach(function (ring) {
            if (!Array.isArray(ring) || ring.length < 4) {
              ok = false;
              return;
            }
            let minLon = Infinity;
            let maxLon = -Infinity;
            ring.forEach(function (pt) {
              if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) ||
                  pt[0] < -180 || pt[0] > 180 || pt[1] < -90 || pt[1] > 90) {
                ok = false;
                return;
              }
              minLon = Math.min(minLon, pt[0]);
              maxLon = Math.max(maxLon, pt[0]);
            });
            if (maxLon - minLon > 180.000001) badSpan.push(code);
          });
        });
        if (!ok) badFix.push(code);
      });
      if (badFix.length > 0) addError('countries', 'antimeridianFix 几何异常', badFix.length + ' 个修复几何不是有效 Polygon/MultiPolygon 或不在 ISO3 列表内，示例: ' + badFix.slice(0, 5).join(', '));
      if (badSpan.length > 0) addError('countries', 'antimeridianFix 仍有跨经线环', badSpan.length + ' 个环的经度跨度超过 180°，示例: ' + badSpan.slice(0, 5).join(', '));
      if (fixCodes.length > 0) stat('countries', '跨日期变更线渲染修复: ' + fixCodes.length + ' 个（' + fixCodes.join('、') + '）');
    }
  }

  stat('countries', '几何体: ' + geos.length + '（iso3 去重 ' + ids.size + ' 个，无 iso3 ' + noIso3 + ' 个）');
  stat('countries', 'extras 补充要素: ' + extrasCount + ' 个');
  stat('countries', '许可: ' + (meta && meta.license ? meta.license : '未注明'));
}

/* ------------------------------------------------------------------ */
/* 输出                                                                */
/* ------------------------------------------------------------------ */

function printSection(section, title) {
  console.log('');
  console.log('================ ' + title + ' ================');

  const info = state.fileStatus[section];
  if (info) {
    console.log('文件: ' + info.relPath + ' | 状态: ' + info.status + ' | 大小: ' + formatBytes(info.bytes) + (info.error ? ' | ' + info.error : ''));
  }

  const stats = state.stats[section];
  if (stats.length > 0) {
    console.log('统计:');
    stats.forEach(function (line) { console.log('  ' + line); });
  }

  const issues = state.issues.filter(function (x) { return x.section === section; });
  if (issues.length === 0) {
    console.log('问题: 无');
    return;
  }

  const errs = issues.filter(function (x) { return x.level === 'ERROR'; });
  const warns = issues.filter(function (x) { return x.level === 'WARN'; });
  console.log('问题: ERROR ' + errs.length + ' 项，WARN ' + warns.length + ' 项');
  errs.forEach(function (x) { console.log('  [ERROR] ' + x.text); });
  warns.forEach(function (x) { console.log('  [WARN ] ' + x.text); });
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */

function main() {
  console.log('寰宇图志 · 数据自检');
  console.log('项目根目录: ' + ROOT);
  console.log('运行时间: ' + new Date().toISOString());

  const targets = [
    { section: 'catalog', title: 'data/catalog.js（GEO_CATALOG）', file: 'data/catalog.js', globalName: 'GEO_CATALOG', validate: validateCatalog },
    { section: 'layers', title: 'data/layers.js（GEO_LAYERS）', file: 'data/layers.js', globalName: 'GEO_LAYERS', validate: validateLayers },
    { section: 'worldbank', title: 'data/worldbank.js（GEO_WORLDBANK）', file: 'data/worldbank.js', globalName: 'GEO_WORLDBANK', validate: validateWorldbank },
    { section: 'cities', title: 'data/cities.js（GEO_CITIES）', file: 'data/cities.js', globalName: 'GEO_CITIES', validate: validateCities },
    { section: 'countries', title: 'data/countries.js（GEO_COUNTRIES）', file: 'data/countries.js', globalName: 'GEO_COUNTRIES', validate: validateCountries }
  ];

  targets.forEach(function (cfg) {
    const info = loadDataFile(cfg.file, cfg.globalName);
    state.fileStatus[cfg.section] = info;

    if (info.status === 'loaded') {
      if (info.source && /__MORE__|__PLACEHOLDER__|__TODO__/.test(info.source)) {
        addWarn(cfg.section, '占位符标记', '源文件包含 __MORE__/__PLACEHOLDER__/__TODO__，疑似尚未完成合并');
      }
      if ((cfg.section === 'worldbank' || cfg.section === 'cities') && info.bytes !== null && info.bytes > 2500000) {
        addWarn(cfg.section, '文件超过 2.5MB', formatBytes(info.bytes));
      }
      try {
        cfg.validate(info);
      } catch (e) {
        addError(cfg.section, '校验器异常', e && e.stack ? String(e.stack).split('\n').slice(0, 4).join(' | ') : String(e));
      }
    } else if (info.status === 'missing') {
      addError(cfg.section, '文件缺失', info.relPath + ' 不存在（状态: missing）');
    } else if (info.status === 'missing-global') {
      addError(cfg.section, '全局变量缺失', info.relPath + ' 中未定义 window.' + cfg.globalName + '（' + info.error + '）');
    } else {
      addError(cfg.section, '文件加载失败', info.relPath + '：' + info.error);
    }
  });

  targets.forEach(function (cfg) {
    printSection(cfg.section, cfg.title);
  });

  console.log('');
  console.log('================ 总结 ================');
  console.log('文件状态: ' + targets.map(function (cfg) {
    return cfg.section + '=' + state.fileStatus[cfg.section].status;
  }).join(', '));
  console.log('总计: ERROR=' + state.errorCount + ' WARN=' + state.warnCount);
  console.log('结果: ' + (state.errorCount > 0 ? 'FAIL' : 'PASS'));

  process.exitCode = state.errorCount > 0 ? 1 : 0;
}

main();
