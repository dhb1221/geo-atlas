#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""校验 data/layers.js，并可选地用 curl 实测瓦片（GIBS、底图与底图注记）、时间域/GeoJSON。

用法：
    python3 scripts/verify_layers.py                # 结构 + caps + 网络实测
    python3 scripts/verify_layers.py --no-network   # 只做结构与 gibs.xml 核对
    python3 scripts/verify_layers.py --no-caps      # 跳过 gibs.xml
    python3 scripts/verify_layers.py --no-domains   # 不做 GIBS time domain 核对
    python3 scripts/verify_layers.py --json /tmp/layers-check.json

退出码 0 表示全部通过，1 表示有错误（warning 不会导致失败）。
JS 文件由 Node 在 vm 沙箱中加载，因此语法错误和字段类型都会按浏览器环境检查。
"""
from __future__ import annotations

import argparse
import concurrent.futures
import datetime as _dt
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
LAYERS_JS = ROOT / "data" / "layers.js"
GIBS_XML = ROOT / "gibs.xml"
GIBS_BASE = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best"
USGS_QUAKES = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"

ALLOWED_GROUPS = {"气候", "地表", "海洋", "生态", "人口", "灾害", "其他", "世界银行"}
TIME_KINDS = {"static", "month", "day"}
EXTENSIONS = {"png", "jpg"}
FORMAT_TO_EXT = {"image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg"}
WORLDBANK_VALUE_KINDS = {"gdp", "percap", "growth", "pct", "pop", "density", "years"}
WORLDBANK_SCALES = {"linear", "log"}
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MONTH_RE = re.compile(r"^\d{4}-\d{2}-01$")
TMS_RE = re.compile(r"^GoogleMapsCompatible_Level(\d+)$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


# --------------------------------------------------------------------------
# Node / JS loading
# --------------------------------------------------------------------------

NODE_LOADER = r"""
const fs = require("fs");
const vm = require("vm");
const p = process.env.LAYERS_JS;
const src = fs.readFileSync(p, "utf8");
const sandbox = { window: {} };
vm.createContext(sandbox);
new vm.Script(src, { filename: p }).runInContext(sandbox);
if (!sandbox.window.GEO_LAYERS) {
  console.error("window.GEO_LAYERS 未定义");
  process.exit(2);
}
process.stdout.write(JSON.stringify(sandbox.window.GEO_LAYERS));
"""


def load_layers_js(path: Path) -> dict:
    """用 Node 执行 layers.js，拿到 JSON 化的 GEO_LAYERS。"""
    env = os.environ.copy()
    env["LAYERS_JS"] = str(path)
    try:
        proc = subprocess.run(
            ["node", "-e", NODE_LOADER],
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except FileNotFoundError as exc:
        raise RuntimeError("未找到 node，请先安装 Node.js 才能做 JS 语法检查") from exc
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Node 加载 layers.js 超时") from exc
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise RuntimeError("Node 加载 layers.js 失败（语法或运行错误）：\n%s" % detail)
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError("Node 输出不是合法 JSON：%s" % exc) from exc


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------

def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def is_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def parse_date(value):
    if not isinstance(value, str) or not DATE_RE.match(value):
        return None
    try:
        return _dt.date.fromisoformat(value)
    except ValueError:
        return None


def gibs_tile_url(overlay: dict, z: int = 1, y: int = 0, x: int = 1) -> str:
    return (
        "%s/%s/default/%s/%s/%d/%d/%d.%s"
        % (
            GIBS_BASE,
            overlay["layer"],
            overlay["defaultTime"],
            overlay["tms"],
            z,
            y,
            x,
            overlay["ext"],
        )
    )


def base_tile_url(base: dict, z: int = 1, y: int = 0, x: int = 1, field: str = "url") -> str:
    url = base.get(field)
    if not isinstance(url, str) or not url:
        raise ValueError("base 缺少 %s" % field)
    subdomains = base.get("subdomains") or ""
    if "{s}" in url:
        if not subdomains:
            raise ValueError("模板含 {s} 但未提供 subdomains")
        url = url.replace("{s}", subdomains[0])
    return (
        url.replace("{z}", str(z))
        .replace("{x}", str(x))
        .replace("{y}", str(y))
        .replace("{r}", "")
    )


def check_legend(legend, prefix: str, errors: list, warnings: list, required_note: str = "近似示意") -> None:
    if not isinstance(legend, dict):
        errors.append("%s.legend 必须是对象" % prefix)
        return
    for key in ("title", "unit", "note"):
        value = legend.get(key)
        if not isinstance(value, str) or not value.strip():
            errors.append("%s.legend.%s 必须是非空字符串" % (prefix, key))
    note = legend.get("note")
    if isinstance(note, str) and required_note not in note:
        errors.append("%s.legend.note 未说明“%s”" % (prefix, required_note))

    stops = legend.get("stops")
    if not isinstance(stops, list) or not (3 <= len(stops) <= 9):
        errors.append("%s.legend.stops 必须是 3–9 个色标" % prefix)
        return
    previous = None
    for index, stop in enumerate(stops):
        sp = "%s.legend.stops[%d]" % (prefix, index)
        if not isinstance(stop, dict):
            errors.append("%s 必须是对象" % sp)
            continue
        value = stop.get("v")
        if not is_number(value):
            errors.append("%s.v 必须是数字" % sp)
        else:
            if previous is not None and value <= previous:
                errors.append("%s.v 必须从低到高严格递增" % sp)
            previous = value
        color = stop.get("c")
        if not isinstance(color, str) or not COLOR_RE.match(color):
            errors.append("%s.c 必须是 #RRGGBB 颜色" % sp)
        label = stop.get("label")
        if not isinstance(label, str) or not label.strip():
            errors.append("%s.label 必须是非空字符串" % sp)
        elif not any(ch.isdigit() for ch in label):
            warnings.append("%s.label 未包含数字：%r" % (sp, label))


# --------------------------------------------------------------------------
# structural validation
# --------------------------------------------------------------------------

def validate_structure(data: dict):
    errors = []
    warnings = []

    def fail(message):
        errors.append(message)

    if not isinstance(data, dict):
        return ["layers.js 的 window.GEO_LAYERS 必须是对象"], warnings

    meta = data.get("meta")
    if not isinstance(meta, dict):
        fail("meta 必须是对象")
    else:
        if parse_date(meta.get("updated")) is None:
            fail("meta.updated 必须是 YYYY-MM-DD")
        if not isinstance(meta.get("note"), str) or not meta.get("note", "").strip():
            fail("meta.note 必须是非空字符串")

    # ---- bases ----
    bases = data.get("bases")
    if not isinstance(bases, list) or not (3 <= len(bases) <= 4):
        fail("bases 必须是 3–4 个底图")
    if isinstance(bases, list):
        seen = set()
        for index, base in enumerate(bases):
            prefix = "bases[%d]" % index
            if not isinstance(base, dict):
                fail("%s 必须是对象" % prefix)
                continue
            for key in ("id", "name", "desc", "url", "attribution"):
                if not isinstance(base.get(key), str) or not base.get(key, "").strip():
                    fail("%s.%s 必须是非空字符串" % (prefix, key))
            base_id = base.get("id")
            if isinstance(base_id, str) and base_id:
                if base_id in seen:
                    fail("bases id 重复：%s" % base_id)
                seen.add(base_id)
            url = base.get("url", "")
            if isinstance(url, str):
                for token in ("{z}", "{x}", "{y}"):
                    if token not in url:
                        fail("%s.url 缺少 %s 占位符" % (prefix, token))
                if "{s}" in url and not base.get("subdomains"):
                    fail("%s.url 含 {s} 但没有 subdomains" % prefix)
            if not isinstance(base.get("maxZoom"), int) or isinstance(
                base.get("maxZoom"), bool
            ):
                fail("%s.maxZoom 必须是整数" % prefix)
            elif base["maxZoom"] <= 0:
                fail("%s.maxZoom 必须大于 0" % prefix)
            label_url = base.get("labelUrl")
            if label_url is not None:
                if not isinstance(label_url, str) or not label_url.strip():
                    fail("%s.labelUrl 必须是非空字符串" % prefix)
                else:
                    for token in ("{z}", "{x}", "{y}"):
                        if token not in label_url:
                            fail("%s.labelUrl 缺少 %s 占位符" % (prefix, token))
                    if "{s}" in label_url and not base.get("subdomains"):
                        fail("%s.labelUrl 含 {s} 但没有 subdomains" % prefix)

    # ---- overlays ----
    overlays = data.get("overlays")
    if not isinstance(overlays, list):
        fail("overlays 必须是数组")
    elif not (18 <= len(overlays) <= 40):
        fail("overlays 总数必须在 18–40 之间（实际 %d）" % len(overlays))
    if isinstance(overlays, list):
        seen = set()
        groups = {}
        kinds = {}
        ext_counts = {}
        type_counts = {}
        for index, overlay in enumerate(overlays):
            prefix = "overlays[%d]" % index
            if not isinstance(overlay, dict):
                fail("%s 必须是对象" % prefix)
                continue
            overlay_id = overlay.get("id")
            if not isinstance(overlay_id, str) or not ID_RE.match(overlay_id):
                fail("%s.id 必须是 kebab-case 字符串" % prefix)
            elif overlay_id in seen:
                fail("overlays id 重复：%s" % overlay_id)
            else:
                seen.add(overlay_id)
                prefix = "overlays[%s]" % overlay_id

            kind = overlay.get("type")
            if kind not in ("gibs", "worldbank"):
                fail("%s.type 必须是 gibs 或 worldbank（实际 %r）" % (prefix, kind))
                continue
            type_counts[kind] = type_counts.get(kind, 0) + 1

            for key in ("name", "group", "type", "desc", "source"):
                value = overlay.get(key)
                if not isinstance(value, str) or not value.strip():
                    fail("%s.%s 必须是非空字符串" % (prefix, key))

            group = overlay.get("group")
            if group not in ALLOWED_GROUPS:
                fail("%s.group 不在允许范围：%r" % (prefix, group))
            else:
                groups[group] = groups.get(group, 0) + 1
            if kind == "gibs" and group == "世界银行":
                fail("%s 是 GIBS 图层，group 不能是“世界银行”" % prefix)
            if kind == "worldbank" and group != "世界银行":
                fail("%s 是 worldbank 图层，group 必须是“世界银行”" % prefix)

            opacity = overlay.get("opacity")
            if not is_number(opacity) or not (0 <= opacity <= 1):
                fail("%s.opacity 必须是 0–1 的数字" % prefix)

            desc = overlay.get("desc")
            if isinstance(desc, str) and len(desc) > 60:
                fail("%s.desc 超过 60 字（%d 字）" % (prefix, len(desc)))

            catalog_names = overlay.get("catalogNames")
            if not isinstance(catalog_names, list) or len(catalog_names) > 4:
                fail("%s.catalogNames 必须是字符串数组且最多 4 个" % prefix)
            else:
                for name in catalog_names:
                    if not isinstance(name, str) or not name.strip():
                        fail("%s.catalogNames 含空项或非字符串" % prefix)

            kind_time = overlay.get("timeKind")
            if kind_time not in TIME_KINDS:
                fail("%s.timeKind 必须是 static/month/day" % prefix)
            else:
                kinds[kind_time] = kinds.get(kind_time, 0) + 1

            if kind == "gibs":
                for key in ("layer", "tms", "ext", "defaultTime"):
                    value = overlay.get(key)
                    if not isinstance(value, str) or not value.strip():
                        fail("%s.%s 必须是非空字符串" % (prefix, key))

                tms = overlay.get("tms")
                match = TMS_RE.match(tms) if isinstance(tms, str) else None
                if not match:
                    fail("%s.tms 必须形如 GoogleMapsCompatible_LevelN" % prefix)
                else:
                    expected_zoom = int(match.group(1))
                    max_zoom = overlay.get("maxNativeZoom")
                    if not isinstance(max_zoom, int) or isinstance(max_zoom, bool):
                        fail("%s.maxNativeZoom 必须是整数" % prefix)
                    elif max_zoom != expected_zoom:
                        fail(
                            "%s.maxNativeZoom=%r 与 tms 中的 Level%d 不一致"
                            % (prefix, max_zoom, expected_zoom)
                        )

                ext = overlay.get("ext")
                if ext not in EXTENSIONS:
                    fail("%s.ext 必须是 png 或 jpg" % prefix)
                else:
                    ext_counts[ext] = ext_counts.get(ext, 0) + 1

                if kind_time == "static":
                    default_time = overlay.get("defaultTime")
                    if default_time != "default":
                        fail("%s 是 static 图层，defaultTime 必须为 'default'" % prefix)
                    if overlay.get("timeRange"):
                        warnings.append("%s 是 static 图层但定义了 timeRange" % prefix)
                elif kind_time in ("month", "day"):
                    time_range = overlay.get("timeRange")
                    if not isinstance(time_range, list) or len(time_range) != 2:
                        fail("%s 的 timeKind=%s 时必须提供 2 个日期的 timeRange" % (prefix, kind_time))
                    else:
                        start = parse_date(time_range[0])
                        end = parse_date(time_range[1])
                        default_date = parse_date(overlay.get("defaultTime"))
                        if start is None or end is None:
                            fail("%s.timeRange 必须是两个 YYYY-MM-DD" % prefix)
                        else:
                            if start > end:
                                fail("%s.timeRange 起点晚于终点" % prefix)
                            if default_date is None:
                                fail("%s.defaultTime 必须是 YYYY-MM-DD" % prefix)
                            elif not (start <= default_date <= end):
                                fail("%s.defaultTime 不在 timeRange 内" % prefix)
                        if kind_time == "month":
                            for label, value in (
                                ("timeRange[0]", time_range[0]),
                                ("timeRange[1]", time_range[1]),
                                ("defaultTime", overlay.get("defaultTime")),
                            ):
                                if not isinstance(value, str) or not MONTH_RE.match(value):
                                    fail("%s 的 %s 必须为 YYYY-MM-01" % (prefix, label))

                check_legend(overlay.get("legend"), prefix, errors, warnings, "近似示意")
            else:
                for key in ("indicator", "valueKind", "scale", "defaultTime"):
                    value = overlay.get(key)
                    if not isinstance(value, str) or not value.strip():
                        fail("%s.%s 必须是非空字符串" % (prefix, key))

                indicator = overlay.get("indicator")
                if (
                    isinstance(indicator, str)
                    and indicator
                    and not re.match(r"^[A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_.]*$", indicator)
                ):
                    fail("%s.indicator 必须是 World Bank 指标代码（如 NY.GDP.MKTP.CD）" % prefix)
                if overlay.get("valueKind") not in WORLDBANK_VALUE_KINDS:
                    fail("%s.valueKind 不在允许范围：%r" % (prefix, overlay.get("valueKind")))
                if overlay.get("scale") not in WORLDBANK_SCALES:
                    fail("%s.scale 必须是 linear 或 log" % prefix)
                if kind_time != "static":
                    fail("%s 是 worldbank 图层，timeKind 必须是 static" % prefix)
                if overlay.get("defaultTime") != "default":
                    fail("%s 是 worldbank 图层，defaultTime 必须是 'default'" % prefix)

                breaks = overlay.get("breaks")
                if (
                    not isinstance(breaks, list)
                    or len(breaks) != 4
                    or not all(is_number(x) for x in breaks)
                ):
                    fail("%s.breaks 必须是 4 个数字" % prefix)
                else:
                    for i in range(1, len(breaks)):
                        if breaks[i] <= breaks[i - 1]:
                            fail("%s.breaks 必须严格递增" % prefix)
                            break

                legend = overlay.get("legend")
                check_legend(legend, prefix, errors, warnings, "暂无数据")
                if (
                    isinstance(legend, dict)
                    and isinstance(legend.get("stops"), list)
                    and isinstance(breaks, list)
                ):
                    if len(legend["stops"]) != len(breaks) + 1:
                        fail(
                            "%s.legend.stops 必须等于 breaks 数 + 1（应为 %d）"
                            % (prefix, len(breaks) + 1)
                        )

        for label, counter in (("分组", groups), ("时间类型", kinds), ("格式", ext_counts)):
            if counter:
                warnings.append(
                    "%s 统计：%s"
                    % (label, "、".join("%s=%d" % (k, v) for k, v in sorted(counter.items())))
                )
        gibs_count = type_counts.get("gibs", 0)
        wb_count = type_counts.get("worldbank", 0)
        if not (18 <= gibs_count <= 22):
            fail("GIBS overlays 必须是 18–22 个（实际 %d）" % gibs_count)
        if not (10 <= wb_count <= 20):
            fail("World Bank overlays 必须是 10–20 个（实际 %d）" % wb_count)

    # ---- features ----
    features = data.get("features")
    if not isinstance(features, list) or not features:
        fail("features 至少要有 1 个要素数据源")
    if isinstance(features, list):
        seen_features = set()
        has_usgs = False
        for index, feature in enumerate(features):
            prefix = "features[%d]" % index
            if not isinstance(feature, dict):
                fail("%s 必须是对象" % prefix)
                continue
            for key in ("id", "name", "type", "group", "url", "desc", "source", "attribution"):
                if not isinstance(feature.get(key), str) or not feature.get(key, "").strip():
                    fail("%s.%s 必须是非空字符串" % (prefix, key))
            feature_id = feature.get("id")
            if isinstance(feature_id, str) and feature_id:
                if feature_id in seen_features:
                    fail("features id 重复：%s" % feature_id)
                seen_features.add(feature_id)
            if feature.get("type") != "geojson":
                fail("%s.type 必须是 geojson" % prefix)
            if feature.get("group") not in ALLOWED_GROUPS:
                fail("%s.group 不在允许范围" % prefix)
            if feature.get("url") == USGS_QUAKES:
                has_usgs = True
            if not isinstance(feature.get("defaultOn"), bool):
                fail("%s.defaultOn 必须是布尔值" % prefix)
            names = feature.get("catalogNames")
            if not isinstance(names, list) or len(names) > 4:
                fail("%s.catalogNames 必须是字符串数组且最多 4 个" % prefix)
            elif any(not isinstance(n, str) or not n.strip() for n in names):
                fail("%s.catalogNames 含空项或非字符串" % prefix)
        if not has_usgs:
            fail("features 缺少 USGS 实时地震（%s）" % USGS_QUAKES)

    return errors, warnings


# --------------------------------------------------------------------------
# WMTS capabilities check (xml.etree.ElementTree only, no regex on the XML)
# --------------------------------------------------------------------------

def parse_caps_layers(path: Path, wanted: set) -> dict:
    found = {}
    root = None
    context = ET.iterparse(str(path), events=("start", "end"))
    for event, elem in context:
        if event == "start":
            if root is None:
                root = elem
            continue
        if local_name(elem.tag) != "Layer":
            continue

        identifier = None
        formats = []
        for child in list(elem):
            tag = local_name(child.tag)
            if tag == "Identifier":
                identifier = (child.text or "").strip()
            elif tag == "Format":
                formats.append((child.text or "").strip())
            elif tag == "ResourceURL":
                fmt = child.get("format")
                if fmt:
                    formats.append(fmt.strip())

        if identifier in wanted:
            tmss = []
            for descendant in elem.iter():
                if local_name(descendant.tag) == "TileMatrixSet":
                    tms = (descendant.text or "").strip()
                    if tms:
                        tmss.append(tms)
            found[identifier] = {
                "formats": sorted(set(formats)),
                "tmss": sorted(set(tmss)),
            }

        elem.clear()
        if root is not None:
            root.clear()
    return found


def validate_caps(overlays: list):
    errors = []
    warnings = []
    if not GIBS_XML.exists():
        errors.append("找不到 %s，无法核对 capabilities" % GIBS_XML)
        return errors, warnings

    wanted = {
        ov["layer"]
        for ov in overlays
        if isinstance(ov, dict)
        and ov.get("type") == "gibs"
        and isinstance(ov.get("layer"), str)
    }
    try:
        found = parse_caps_layers(GIBS_XML, wanted)
    except ET.ParseError as exc:
        errors.append("解析 gibs.xml 失败：%s" % exc)
        return errors, warnings

    checked = 0
    for overlay in overlays:
        if not isinstance(overlay, dict):
            continue
        if overlay.get("type") != "gibs":
            continue
        layer = overlay.get("layer")
        info = found.get(layer)
        if info is None:
            errors.append("gibs.xml 中找不到图层 %r" % layer)
            continue
        checked += 1
        tms = overlay.get("tms")
        if tms not in info["tmss"]:
            errors.append(
                "gibs.xml 中 %s 没有 TileMatrixSet %r（可用：%s）"
                % (layer, tms, ", ".join(info["tmss"][:6]) or "无")
            )
        formats = info["formats"]
        if not formats:
            warnings.append("gibs.xml 中 %s 未解析到 Format，跳过格式核对" % layer)
        else:
            exts = {FORMAT_TO_EXT[f] for f in formats if f in FORMAT_TO_EXT}
            if overlay.get("ext") not in exts:
                errors.append(
                    "gibs.xml 中 %s 的格式为 %s，与 ext=%r 不匹配"
                    % (layer, formats, overlay.get("ext"))
                )
    warnings.append("gibs.xml 核对图层数：%d" % checked)
    return errors, warnings


# --------------------------------------------------------------------------
# network checks via curl (curl -m 25 --connect-timeout 8)
# --------------------------------------------------------------------------

UA = "Mozilla/5.0 (compatible; geo-atlas-layer-verify/1.0)"


def curl_check(url: str, timeout: int = 25, save_body: bool = False) -> dict:
    result = {
        "url": url,
        "status": 0,
        "content_type": "",
        "bytes": 0,
        "error": "",
        "body": None,
    }
    fd, temp_path = (None, None)
    if save_body:
        fd, temp_path = tempfile.mkstemp(prefix="geo-atlas-verify-", suffix=".body")
        os.close(fd)
        output = temp_path
    else:
        output = os.devnull

    cmd = [
        "curl",
        "-sS",
        "-L",
        "-A",
        UA,
        "--connect-timeout",
        "8",
        "--max-time",
        str(timeout),
        "-o",
        output,
        "-w",
        "%{http_code}\t%{content_type}\t%{size_download}",
        url,
    ]
    try:
        proc = subprocess.run(
            cmd, capture_output=True, text=True, timeout=timeout + 20
        )
    except FileNotFoundError:
        result["error"] = "未找到 curl"
    except subprocess.TimeoutExpired:
        result["error"] = "curl 进程超时"
    else:
        parts = (proc.stdout or "").strip().split("\t")
        if len(parts) >= 3:
            try:
                result["status"] = int(float(parts[0]))
            except ValueError:
                pass
            result["content_type"] = parts[1].strip()
            try:
                result["bytes"] = int(float(parts[2]))
            except ValueError:
                pass
        if proc.returncode != 0:
            result["error"] = (proc.stderr or "").strip() or (
                "curl 退出码 %d" % proc.returncode
            )
        if save_body and temp_path:
            try:
                result["body"] = Path(temp_path).read_bytes()
            except OSError:
                result["body"] = b""
    finally:
        if temp_path:
            try:
                os.remove(temp_path)
            except OSError:
                pass
    return result


def tile_ok(result: dict) -> bool:
    if result.get("error") and not result.get("status"):
        return False
    if result["status"] != 200:
        return False
    if not result["content_type"].lower().startswith("image/"):
        return False
    if result["bytes"] <= 1000:
        return False
    return True


def curl_check_retry(url: str, timeout: int = 25, save_body: bool = False, attempts: int = 3) -> dict:
    """瓦片/要素接口偶发 404、429、5xx 或连接超时，短暂退避后重试。"""
    result = curl_check(url, timeout=timeout, save_body=save_body)
    for attempt in range(1, attempts):
        status = result.get("status") or 0
        retryable = bool(result.get("error")) or status in (0, 404, 408, 425, 429) or status >= 500
        if not retryable:
            break
        time.sleep(0.8 * attempt)
        result = curl_check(url, timeout=timeout, save_body=save_body)
    return result


def tile_summary(result: dict) -> str:
    if result.get("error") and not result.get("status"):
        return "请求失败：%s" % result["error"]
    return "HTTP %s, content-type=%s, bytes=%s%s" % (
        result["status"],
        result["content_type"] or "?",
        result["bytes"],
        ("，error=%s" % result["error"]) if result.get("error") else "",
    )


def domain_ranges(body: bytes):
    root = ET.fromstring(body)
    ranges = []
    for elem in root.iter():
        if local_name(elem.tag) != "Domain":
            continue
        text = (elem.text or "").strip()
        for part in text.split(","):
            fields = part.strip().split("/")
            if len(fields) < 2:
                continue
            start = parse_date(fields[0])
            end = parse_date(fields[1])
            if start and end:
                ranges.append((start, end))
    return ranges


def check_domains(overlays, timeout: int):
    errors = []
    results = []
    for overlay in overlays:
        if overlay.get("type") != "gibs":
            continue
        if overlay.get("timeKind") == "static":
            continue
        url = "%s/1.0.0/%s/default/%s/all/all.xml" % (
            GIBS_BASE,
            overlay["layer"],
            overlay["tms"],
        )
        res = curl_check(url, timeout=timeout, save_body=True)
        entry = {"id": overlay["id"], "url": url, "ok": False, "message": ""}
        if res["status"] != 200:
            entry["message"] = "time domain 请求失败：%s" % tile_summary(res)
            errors.append("%s: %s" % (overlay["id"], entry["message"]))
            results.append(entry)
            continue
        try:
            ranges = domain_ranges(res.get("body") or b"")
        except ET.ParseError as exc:
            entry["message"] = "time domain XML 解析失败：%s" % exc
            errors.append("%s: %s" % (overlay["id"], entry["message"]))
            results.append(entry)
            continue
        if not ranges:
            entry["message"] = "time domain 中没有可解析的日期区间"
            errors.append("%s: %s" % (overlay["id"], entry["message"]))
            results.append(entry)
            continue

        expected_start = min(pair[0] for pair in ranges)
        expected_end = max(pair[1] for pair in ranges)
        actual = overlay.get("timeRange")
        expected = [
            expected_start.isoformat(),
            expected_end.isoformat(),
        ]
        default_date = parse_date(overlay.get("defaultTime"))
        problems = []
        if actual != expected:
            problems.append(
                "timeRange=%r 与 Domain 首尾 %r 不一致" % (actual, expected)
            )
        if default_date is None:
            problems.append("defaultTime 不是日期")
        elif not any(start <= default_date <= end for start, end in ranges):
            problems.append("defaultTime=%s 不在任何 Domain 区间内" % overlay.get("defaultTime"))
        if problems:
            entry["message"] = "；".join(problems)
            errors.append("%s: %s" % (overlay["id"], entry["message"]))
        else:
            entry["ok"] = True
            entry["message"] = "Domain 首尾 %s ~ %s 与 timeRange/defaultTime 一致" % (
                expected_start.isoformat(),
                expected_end.isoformat(),
            )
        results.append(entry)
    return errors, results


# --------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(description="校验 geo-atlas 图层数据")
    parser.add_argument("--no-caps", action="store_true", help="跳过 gibs.xml 能力核对")
    parser.add_argument("--no-network", action="store_true", help="跳过所有网络实测")
    parser.add_argument("--no-domains", action="store_true", help="跳过 GIBS time domain 核对")
    parser.add_argument("--timeout", type=int, default=25, help="curl --max-time 秒数（默认 25）")
    parser.add_argument("--json", dest="json_path", help="把核对结果写到 JSON 文件")
    args = parser.parse_args()

    if not LAYERS_JS.exists():
        print("ERROR: 找不到 %s" % LAYERS_JS)
        return 1

    try:
        data = load_layers_js(LAYERS_JS)
    except RuntimeError as exc:
        print("ERROR: %s" % exc)
        return 1

    errors, warnings = validate_structure(data)
    print("== 结构校验（Node 加载 layers.js） ==")
    for message in warnings:
        print("WARN: %s" % message)
    for message in errors:
        print("ERROR: %s" % message)

    if errors:
        print("结构校验失败（%d 个错误），不继续做网络检查。" % len(errors))
        return 1
    print("结构校验通过。")

    overlays = data["overlays"]
    gibs_overlays = [o for o in overlays if o.get("type") == "gibs"]
    worldbank_overlays = [o for o in overlays if o.get("type") == "worldbank"]
    bases = data["bases"]
    features = data["features"]

    if not args.no_caps:
        caps_errors, caps_warnings = validate_caps(gibs_overlays)
        print("\n== WMTS capabilities 核对（xml.etree.ElementTree） ==")
        for message in caps_warnings:
            print("WARN: %s" % message)
        for message in caps_errors:
            print("ERROR: %s" % message)
        if caps_errors:
            print("capabilities 核对失败（%d 个错误），不继续做网络检查。" % len(caps_errors))
            return 1
        print("capabilities 核对通过。")
    else:
        caps_errors = []

    report = {
        "layers_js": LAYERS_JS.relative_to(ROOT).as_posix(),
        "structure_ok": True,
        "caps_ok": (not caps_errors) if not args.no_caps else None,
        "gibs_overlays": len(gibs_overlays),
        "worldbank_overlays": len(worldbank_overlays),
        "network": None,
    }

    if args.no_network:
        print("\n网络实测已跳过（--no-network）。")
        if args.json_path:
            Path(args.json_path).write_text(
                json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print("结果已写入 %s" % args.json_path)
        return 0

    print("\n== 网络实测（curl --max-time %d --connect-timeout 8；并发 4） ==" % args.timeout)
    tile_errors = []
    tile_results = {}
    base_results = {}
    label_results = {}
    feature_results = {}
    domain_results = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        overlay_futures = {}
        base_futures = {}
        label_futures = {}
        feature_futures = {}
        for overlay in gibs_overlays:
            url = gibs_tile_url(overlay)
            overlay_futures[
                executor.submit(curl_check_retry, url, args.timeout, False)
            ] = overlay["id"]
        for base in bases:
            try:
                url = base_tile_url(base)
            except ValueError as exc:
                tile_errors.append("%s: %s" % (base["id"], exc))
                continue
            base_futures[executor.submit(curl_check_retry, url, args.timeout, False)] = base["id"]
            if base.get("labelUrl"):
                try:
                    # z=1 的注记瓦片可能只有极少量文字（872B），不能代表真实可用性；
                    # 用 z=3 / y=2 / x=4（欧洲区域）的注记瓦片验证非空图片。
                    label_url = base_tile_url(base, z=3, y=2, x=4, field="labelUrl")
                except ValueError as exc:
                    tile_errors.append("%s[labelUrl]: %s" % (base["id"], exc))
                    continue
                label_futures[
                    executor.submit(curl_check_retry, label_url, args.timeout, False)
                ] = base["id"]
        for feature in features:
            feature_futures[
                executor.submit(curl_check_retry, feature["url"], args.timeout, True)
            ] = feature["id"]
        domain_futures = []
        if not args.no_domains:
            for overlay in gibs_overlays:
                if overlay.get("timeKind") == "static":
                    continue
                url = "%s/1.0.0/%s/default/%s/all/all.xml" % (
                    GIBS_BASE,
                    overlay["layer"],
                    overlay["tms"],
                )
                domain_futures.append(
                    (
                        overlay,
                        url,
                        executor.submit(curl_check_retry, url, args.timeout, True),
                    )
                )

        for future, overlay_id in overlay_futures.items():
            try:
                result = future.result()
            except Exception as exc:  # noqa: BLE001
                result = {
                    "status": 0,
                    "content_type": "",
                    "bytes": 0,
                    "error": "线程异常：%s" % exc,
                }
            tile_results[overlay_id] = result
            mark = "OK" if tile_ok(result) else "FAIL"
            print("[%s] overlay %-16s %s" % (mark, overlay_id, tile_summary(result)))
            if mark == "FAIL":
                tile_errors.append("%s: %s" % (overlay_id, tile_summary(result)))

        for future, base_id in base_futures.items():
            try:
                result = future.result()
            except Exception as exc:  # noqa: BLE001
                result = {
                    "status": 0,
                    "content_type": "",
                    "bytes": 0,
                    "error": "线程异常：%s" % exc,
                }
            base_results[base_id] = result
            mark = "OK" if tile_ok(result) else "FAIL"
            print("[%s] base    %-16s %s" % (mark, base_id, tile_summary(result)))
            if mark == "FAIL":
                tile_errors.append("%s: %s" % (base_id, tile_summary(result)))

        for future, base_id in label_futures.items():
            try:
                result = future.result()
            except Exception as exc:  # noqa: BLE001
                result = {
                    "status": 0,
                    "content_type": "",
                    "bytes": 0,
                    "error": "线程异常：%s" % exc,
                }
            label_results[base_id] = result
            mark = "OK" if tile_ok(result) else "FAIL"
            print("[%s] label   %-16s %s" % (mark, base_id, tile_summary(result)))
            if mark == "FAIL":
                tile_errors.append("%s[labelUrl]: %s" % (base_id, tile_summary(result)))

        for future, feature_id in feature_futures.items():
            try:
                result = future.result()
            except Exception as exc:  # noqa: BLE001
                result = {"status": 0, "error": "线程异常：%s" % exc, "body": None}
            status = result.get("status")
            body = result.get("body") or b""
            message = tile_summary(result)
            ok = False
            if status == 200:
                try:
                    payload = json.loads(body.decode("utf-8"))
                    count = len(payload.get("features", []))
                    ok = isinstance(payload.get("features"), list)
                    message = "HTTP 200, JSON 可解析, features=%d" % count
                except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                    message = "HTTP 200 但 JSON 解析失败：%s" % exc
            feature_results[feature_id] = {"status": status, "ok": ok, "message": message}
            print("[%s] feature %-16s %s" % ("OK" if ok else "FAIL", feature_id, message))
            if not ok:
                tile_errors.append("%s: %s" % (feature_id, message))

        if not args.no_domains:
            for overlay, url, future in domain_futures:
                try:
                    result = future.result()
                except Exception as exc:  # noqa: BLE001
                    result = {"status": 0, "error": "线程异常：%s" % exc, "body": None}
                entry = {
                    "id": overlay["id"],
                    "url": url,
                    "ok": False,
                    "message": "",
                }
                if result.get("status") != 200:
                    entry["message"] = "time domain 请求失败：%s" % tile_summary(result)
                else:
                    try:
                        ranges = domain_ranges(result.get("body") or b"")
                    except ET.ParseError as exc:
                        ranges = []
                        entry["message"] = "time domain XML 解析失败：%s" % exc
                    if ranges and not entry["message"]:
                        expected_start = min(pair[0] for pair in ranges)
                        expected_end = max(pair[1] for pair in ranges)
                        expected = [
                            expected_start.isoformat(),
                            expected_end.isoformat(),
                        ]
                        actual = overlay.get("timeRange")
                        default_date = parse_date(overlay.get("defaultTime"))
                        problems = []
                        if actual != expected:
                            problems.append(
                                "timeRange=%r 与 Domain 首尾 %r 不一致"
                                % (actual, expected)
                            )
                        if default_date is None:
                            problems.append("defaultTime 不是日期")
                        elif not any(start <= default_date <= end for start, end in ranges):
                            problems.append(
                                "defaultTime=%s 不在任何 Domain 区间内"
                                % overlay.get("defaultTime")
                            )
                        if problems:
                            entry["message"] = "；".join(problems)
                        else:
                            entry["ok"] = True
                            entry["message"] = (
                                "Domain 首尾 %s ~ %s 与 timeRange/defaultTime 一致"
                                % (expected_start.isoformat(), expected_end.isoformat())
                            )
                    elif not entry["message"]:
                        entry["message"] = "time domain 中没有可解析的日期区间"
                if not entry["ok"]:
                    tile_errors.append("%s: %s" % (overlay["id"], entry["message"]))
                domain_results.append(entry)
                print(
                    "[%s] domain  %-16s %s"
                    % ("OK" if entry["ok"] else "FAIL", overlay["id"], entry["message"])
                )

    print("\n== 汇总 ==")
    print(
        "GIBS overlays: %d/%d 瓦片通过；World Bank overlays: %d 个（本地指标，仅结构校验）；bases: %d/%d 通过；labels: %d/%d 通过；features: %d/%d 通过；domains: %d/%d 通过"
        % (
            sum(1 for r in tile_results.values() if tile_ok(r)),
            len(gibs_overlays),
            len(worldbank_overlays),
            sum(1 for r in base_results.values() if tile_ok(r)),
            len(bases),
            sum(1 for r in label_results.values() if tile_ok(r)),
            sum(1 for b in bases if b.get("labelUrl")),
            sum(1 for r in feature_results.values() if r["ok"]),
            len(features),
            sum(1 for r in domain_results if r["ok"]),
            len(domain_results),
        )
    )

    report["network"] = {
        "overlays": {key: {k: v for k, v in val.items() if k != "body"} for key, val in tile_results.items()},
        "bases": base_results,
        "labels": label_results,
        "features": feature_results,
        "domains": domain_results,
        "errors": tile_errors,
    }
    if args.json_path:
        Path(args.json_path).write_text(
            json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print("结果已写入 %s" % args.json_path)

    if tile_errors:
        print("\n网络实测失败项：")
        for message in tile_errors:
            print("- %s" % message)
        return 1
    print("全部实测通过。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
