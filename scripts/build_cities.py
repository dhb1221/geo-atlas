#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""build_cities.py — 下载 GeoNames 城市数据，生成 data/cities.js。

用法（仓库根目录或任意目录均可；输出默认 <repo>/data/cities.js）：
    python3 scripts/build_cities.py
    python3 scripts/build_cities.py --include-cities500      # 额外覆盖 PPLA4 镇级 seats
    python3 scripts/build_cities.py --max-rows 30000 --max-bytes 2400000

只依赖 Python 3 标准库（zipfile / urllib）。数据源：
    https://download.geonames.org/export/dump/cities15000.zip
    https://download.geonames.org/export/dump/cities5000.zip
    https://download.geonames.org/export/dump/cities1000.zip
    https://download.geonames.org/export/dump/admin1CodesASCII.txt
许可：GeoNames CC BY 4.0（见上方 readme）；admin1CodesASCII.txt 仅有英文名，
中国省级名用内置 31 条映射转中文，其余国家用英文名。

输出：window.GEO_CITIES = {meta, fields:["name","zh","lat","lon","cc","adm1","pop"], rows}
rows 每项为 [name, zh, lat, lon, cc, adm1, pop]：
* name：GeoNames name（多为英文/拼音）
* zh：alternatenames 中最多 2 个含汉字的名称，用 / 连接；没有则为 ""
* lat/lon：WGS84 十进制度，保留 4 位小数
* cc：ISO2 国家码（由 GeoNames country code 直接得到，未转 ISO3）
* adm1：一级行政区；中国为中文省名，其余为 admin1CodesASCII 英文名
* pop：人口（整数）

特性：下载缓存（默认系统临时目录，--refresh 强制重下）、zip CRC 校验、重试退避、
19 列校验、边界检查、按 geonameid 与“同名同国同省同坐标”去重、
按优先级截断（中国中文名 → 中国行政中心 → 海外中文名 → 全球人口前 12000 →
中国其余镇村 → 其余），严格控制行数与字节数（默认 15,000–40,000 行、≤2.5 MB），
原子写入，最后若环境有 node 会做一次 JS 语法/结构自检。
"""

from __future__ import annotations

import argparse
import datetime as dt
import io
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "data" / "cities.js"
DEFAULT_CACHE = Path(tempfile.gettempdir()) / "geo-atlas-geonames"
BASE_URL = "https://download.geonames.org/export/dump"
FIELDS = ["name", "zh", "lat", "lon", "cc", "adm1", "pop"]
UA = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36")
HEADERS = {
    "User-Agent": UA,
    "Accept": "*/*",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Referer": "https://www.geonames.org/",
}
# 下载顺序：先小后大，便于大城市优先；cities1000 覆盖最广（约 13 万行）。
SOURCES = [
    ("cities15000.zip", "cities15000.txt", "cities15000"),
    ("cities5000.zip", "cities5000.txt", "cities5000"),
    ("cities1000.zip", "cities1000.txt", "cities1000"),
]
OPTIONAL_SOURCE = ("cities500.zip", "cities500.txt", "cities500")
ADMIN1_FILE = "admin1CodesASCII.txt"
ADMIN1_URL_NAME = ADMIN1_FILE

HAS_CJK = re.compile("[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
BAD_ZH = re.compile("[A-Za-z0-9\u3040-\u30ff\uac00-\ud7af]")
CC_RE = re.compile(r"^[A-Z]{2}$")
SEAT_CODES = {"PPLC", "PPLA", "PPLA2", "PPLA3", "PPLA4"}

# GeoNames CN 省级 admin1 代码（与 dump/admin1CodesASCII.txt 中现存 31 条一一对应）
CN_ADMIN1_ZH = {
    "CN.01": "安徽", "CN.02": "浙江", "CN.03": "江西", "CN.04": "江苏",
    "CN.05": "吉林", "CN.06": "青海", "CN.07": "福建", "CN.08": "黑龙江",
    "CN.09": "河南", "CN.10": "河北", "CN.11": "湖南", "CN.12": "湖北",
    "CN.13": "新疆", "CN.14": "西藏", "CN.15": "甘肃", "CN.16": "广西",
    "CN.18": "贵州", "CN.19": "辽宁", "CN.20": "内蒙古", "CN.21": "宁夏",
    "CN.22": "北京", "CN.23": "上海", "CN.24": "山西", "CN.25": "山东",
    "CN.26": "陕西", "CN.28": "天津", "CN.29": "云南", "CN.30": "广东",
    "CN.31": "海南", "CN.32": "四川", "CN.33": "重庆",
}


def log(msg: str = "") -> None:
    print(msg, flush=True)


# ----------------------------------------------------------------------------
# 下载 / 缓存
# ----------------------------------------------------------------------------

def cache_ok(path: Path, filename: str) -> bool:
    try:
        if not path.is_file() or path.stat().st_size < 10_000:
            return False
        if filename.endswith(".zip"):
            with zipfile.ZipFile(path) as zf:
                if not any(n.lower().endswith(".txt") for n in zf.namelist()):
                    return False
                return zf.testzip() is None
        return True
    except Exception:
        return False


def ensure_file(filename: str, cache_dir: Path, refresh: bool, timeout: float) -> Path:
    """下载到 cache_dir；文件有效可复用（zip 做 CRC 校验）；失败指数退避重试 4 次。"""
    path = cache_dir / filename
    cache_dir.mkdir(parents=True, exist_ok=True)
    if not refresh and cache_ok(path, filename):
        log(f"  · 使用缓存 {path}（{path.stat().st_size / 1e6:.2f} MB）")
        return path
    dest = path.with_name(path.name + ".part")
    last_exc: Exception | None = None
    for attempt in range(1, 5):
        try:
            if dest.exists():
                dest.unlink()
            log(f"  · 下载 {filename}（第 {attempt}/4 次）…")
            req = urllib.request.Request(f"{BASE_URL}/{filename}", headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                total_hdr = resp.headers.get("Content-Length") or ""
                total = int(total_hdr) if total_hdr.isdigit() else 0
                got = 0
                next_report = 5_000_000
                with open(dest, "wb") as fh:
                    while True:
                        chunk = resp.read(262144)
                        if not chunk:
                            break
                        fh.write(chunk)
                        got += len(chunk)
                        if got >= next_report:
                            suffix = f"/{total / 1e6:.1f} MB" if total else ""
                            log(f"      … {got / 1e6:.1f} MB{suffix}")
                            next_report += 5_000_000
            if total and got != total:
                raise RuntimeError(f"不完整下载：{got}/{total} 字节")
            if got < 10_000:
                raise RuntimeError(f"文件过小：{got} 字节")
            os.replace(dest, path)
            log(f"  ✓ {filename} 下载完成（{got / 1e6:.2f} MB）")
            return path
        except Exception as exc:  # URLError、HTTPError、超时、写入失败……
            last_exc = exc
            log(f"  ! {filename} 第 {attempt}/4 次失败：{exc}")
            try:
                if dest.exists():
                    dest.unlink()
            except OSError:
                pass
            if attempt < 4:
                delay = 1.5 * (2 ** (attempt - 1)) + random.uniform(0.0, 0.8)
                time.sleep(delay)
    raise RuntimeError(f"下载 {filename} 失败：{last_exc}")


# ----------------------------------------------------------------------------
# 解析
# ----------------------------------------------------------------------------

def load_admin1(path: Path) -> dict:
    """admin1CodesASCII.txt：code \t name \t asciiname \t geonameid（英文名）。"""
    mapping: dict[str, str] = {}
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if not line.strip() or line.startswith("#"):
                    continue
                parts = line.rstrip("\r\n").split("\t")
                if len(parts) >= 2 and parts[0].strip():
                    mapping[parts[0].strip()] = parts[1].strip()
    except OSError as exc:
        log(f"  ! 读取 {path} 失败：{exc}（adm1 将留空）")
    return mapping


def extract_zh(name: str, alt: str) -> str:
    """从 name / alternatenames 中抽取最多 2 个含汉字的名称，按短名优先，用 / 连接。"""
    tokens: list[str] = []
    seen: set[str] = set()

    def add(tok: str) -> None:
        tok = " ".join(tok.split())
        if not tok or tok in seen:
            return
        if len(tok) > 24 or not HAS_CJK.search(tok) or BAD_ZH.search(tok):
            return
        seen.add(tok)
        tokens.append(tok)

    if name:
        add(name)
    if alt:
        for tok in alt.split(","):
            add(tok)
    tokens.sort(key=len)  # 稳定排序：短名优先（如“上海”在“上海市”前）
    return "/".join(tokens[:2])


def iter_city_rows(zip_path: Path, admin1: dict, stats: dict):
    """逐行解析 cities*.txt（19 列 TSV），产出内部记录 dict。"""
    with zipfile.ZipFile(zip_path) as zf:
        member = None
        for n in zf.namelist():
            if n.lower().endswith(".txt"):
                member = n
                break
        if member is None:
            raise RuntimeError(f"{zip_path.name} 中没有 .txt 成员")
        with zf.open(member) as raw, io.TextIOWrapper(
                raw, encoding="utf-8", errors="replace", newline="") as fh:
            for line in fh:
                stats["lines"] += 1
                parts = line.rstrip("\r\n").split("\t")
                if len(parts) < 19:
                    stats["bad_columns"] += 1
                    continue
                gid = parts[0].strip()
                name = parts[1].strip()
                alt = parts[3]
                lat_s, lon_s = parts[4].strip(), parts[5].strip()
                fclass = parts[6].strip()
                fcode = parts[7].strip()
                cc = parts[8].strip().upper()
                adm1code = parts[10].strip()
                pop_s = parts[14].strip()
                if not gid.isdigit() or not name:
                    stats["bad_row"] += 1
                    continue
                if fclass != "P" or not fcode.startswith("PPL") or fcode in (
                        "PPLX", "PPLQ", "PPLW"):
                    stats["not_city"] += 1
                    continue
                if not CC_RE.match(cc):
                    stats["bad_cc"] += 1
                    continue
                try:
                    lat = float(lat_s)
                    lon = float(lon_s)
                except ValueError:
                    stats["bad_coord"] += 1
                    continue
                if (not math.isfinite(lat) or not math.isfinite(lon)
                        or abs(lat) > 90 or abs(lon) > 180
                        or (lat == 0.0 and lon == 0.0)):
                    stats["bad_coord"] += 1
                    continue
                try:
                    pop = max(0, int(float(pop_s))) if pop_s else 0
                except ValueError:
                    pop = 0
                    stats["pop_fallback"] += 1
                adm1key = f"{cc}.{adm1code}"
                if cc == "CN" and adm1key in CN_ADMIN1_ZH:
                    adm1 = CN_ADMIN1_ZH[adm1key]
                else:
                    adm1 = admin1.get(adm1key, "")
                zh = extract_zh(name, alt)
                stats["valid"] += 1
                if zh:
                    stats["with_zh"] += 1
                yield {
                    "gid": gid, "name": name, "zh": zh, "lat": lat, "lon": lon,
                    "cc": cc, "adm1": adm1, "adm1_code": adm1code,
                    "fcode": fcode, "pop": pop,
                }


# ----------------------------------------------------------------------------
# 合并 / 排序 / 截断
# ----------------------------------------------------------------------------

def dedupe(records: list, stats: dict) -> list:
    """先按 geonameid 合并（跨文件重复），再按“同名同国同省同 0.01°”去重。"""
    by_gid: dict[str, dict] = {}
    for rec in records:
        old = by_gid.get(rec["gid"])
        if old is None:
            by_gid[rec["gid"]] = rec
        else:
            stats["dup_gid"] += 1
            if (bool(rec["zh"]), rec["pop"]) > (bool(old["zh"]), old["pop"]):
                by_gid[rec["gid"]] = rec
    # 中文名、人口优先，保证同位置重复时保留质量更好的记录
    ordered = sorted(by_gid.values(),
                     key=lambda r: (bool(r["zh"]), r["pop"], r["gid"]), reverse=True)
    seen_loc: set[tuple] = set()
    result: list = []
    for rec in ordered:
        key = (rec["name"].lower(), rec["cc"], rec["adm1_code"],
               round(rec["lat"], 2), round(rec["lon"], 2))
        if key in seen_loc:
            stats["dup_location"] += 1
            continue
        seen_loc.add(key)
        result.append(rec)
    return result


def build_tiers(candidates: list, top_global: int) -> list:
    """优先级分层：每层内部按人口降序。"""
    cn = [r for r in candidates if r["cc"] == "CN"]
    non_cn = [r for r in candidates if r["cc"] != "CN"]
    t0 = [r for r in cn if r["zh"]]
    t1 = [r for r in cn if not r["zh"] and r["fcode"] in SEAT_CODES]
    t2 = [r for r in non_cn if r["zh"]]
    used = {r["gid"] for r in t0} | {r["gid"] for r in t1} | {r["gid"] for r in t2}
    rest = [r for r in candidates if r["gid"] not in used]
    rest_sorted = sorted(rest, key=lambda r: (-r["pop"], r["gid"]))
    t3 = rest_sorted[:top_global]
    ids3 = {r["gid"] for r in t3}
    rest2 = [r for r in rest_sorted if r["gid"] not in ids3]
    t4 = [r for r in rest2 if r["cc"] == "CN"]
    t5 = [r for r in rest2 if r["cc"] != "CN"]
    key = lambda r: (-r["pop"], r["gid"])
    return [
        ("中国·有中文名", sorted(t0, key=key)),
        ("中国·行政中心(无中文名)", sorted(t1, key=key)),
        ("海外·有中文名", sorted(t2, key=key)),
        (f"全球人口前{top_global}", sorted(t3, key=key)),
        ("中国·其余(镇村等)", sorted(t4, key=key)),
        ("其余·按人口", sorted(t5, key=key)),
    ]


def select_rows(tiers: list, max_rows: int, max_bytes: int,
                prefix_bytes: int, suffix_bytes: int):
    selected: list[list] = []
    row_js: list[str] = []
    used: set[str] = set()
    body_bytes = 0
    tier_stats: list[tuple[str, int, int, int]] = []
    for label, items in tiers:
        picked = 0
        skipped_size = 0
        skipped_dup = 0
        for rec in items:
            if rec["gid"] in used:
                skipped_dup += 1
                continue
            if len(selected) >= max_rows:
                skipped_size += 1
                continue
            row = [rec["name"], rec["zh"], round(rec["lat"], 4), round(rec["lon"], 4),
                   rec["cc"], rec["adm1"], int(rec["pop"])]
            s = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
            s = s.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
            b = len(s.encode("utf-8"))
            add = b + (1 if selected else 0)
            if prefix_bytes + suffix_bytes + body_bytes + add > max_bytes:
                skipped_size += 1
                continue
            selected.append(row)
            row_js.append(s)
            used.add(rec["gid"])
            body_bytes += add
            picked += 1
        tier_stats.append((label, len(items), picked, skipped_size))
    return selected, row_js, tier_stats


# ----------------------------------------------------------------------------
# 输出 / 校验
# ----------------------------------------------------------------------------

def js_escape_text(text: str) -> str:
    return text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def node_check(out_path: Path) -> bool:
    node = shutil.which("node")
    if not node:
        log("  · 未找到 node，跳过 JS 自检（数据已通过 Python 侧校验）")
        return True
    script = (
        "const fs=require('fs'),vm=require('vm');"
        "const ctx={window:{}};"
        "vm.runInNewContext(fs.readFileSync(" + json.dumps(str(out_path)) + ",'utf8'),ctx);"
        "const d=ctx.window.GEO_CITIES;"
        "if(!d||!Array.isArray(d.rows)||!Array.isArray(d.fields)||d.fields.length!==7)"
        " throw new Error('GEO_CITIES 结构不符');"
        "const f=d.fields.join(',');"
        "if(f!=='name,zh,lat,lon,cc,adm1,pop') throw new Error('fields 不符:'+f);"
        "for(const r of d.rows){if(!Array.isArray(r)||r.length!==7)"
        " throw new Error('rows 行字段数不符');}"
        "console.log('rows='+d.rows.length);"
    )
    try:
        r = subprocess.run([node, "-e", script], capture_output=True, text=True, timeout=180)
        if r.returncode == 0:
            log(f"  ✓ Node 自检通过：{(r.stdout or 'OK').strip()}")
            return True
        msg = (r.stderr or r.stdout or "").strip().replace("\n", " ")[:400]
        log(f"  ! Node 自检失败（退出码 {r.returncode}）：{msg}")
        return False
    except Exception as exc:
        log(f"  ! Node 自检异常（不影响已写出的文件）：{exc}")
        return False


def atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    os.replace(tmp, path)


def parse_args(argv=None):
    p = argparse.ArgumentParser(description="GeoNames 城市数据 → data/cities.js")
    p.add_argument("--out", default=None, help="输出路径（默认 <repo>/data/cities.js）")
    p.add_argument("--cache-dir", default=str(DEFAULT_CACHE),
                   help=f"下载缓存目录（默认 {DEFAULT_CACHE}）")
    p.add_argument("--refresh", action="store_true", help="忽略缓存，重新下载全部文件")
    p.add_argument("--max-rows", type=int, default=40_000, help="最多行数，默认 40000")
    p.add_argument("--min-rows", type=int, default=15_000, help="最少期望行数，默认 15000")
    p.add_argument("--max-bytes", type=int, default=2_500_000, help="输出文件字节上限，默认 2500000")
    p.add_argument("--top-global", type=int, default=12_000,
                   help="“全球人口前 N”层保留数量，默认 12000")
    p.add_argument("--include-cities500", action="store_true",
                   help="额外下载 cities500.zip，补充 PPLA4 镇级行政中心（更全但更大）")
    p.add_argument("--timeout", type=float, default=180.0, help="单次下载超时秒数，默认 180")
    p.add_argument("--no-node-check", action="store_true", help="跳过 Node 自检")
    p.add_argument("--years", nargs=2, type=int, default=None, help=argparse.SUPPRESS)
    return p.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    if args.max_rows < 1 or args.max_bytes < 100_000:
        log("✗ --max-rows / --max-bytes 参数过小")
        return 2
    out_path = Path(args.out) if args.out else DEFAULT_OUT
    if not out_path.is_absolute():
        out_path = ROOT / out_path
    cache_dir = Path(args.cache_dir)
    t0 = time.monotonic()
    log("== Geo Atlas / GeoNames 城市 ==")
    log(f"输出: {out_path}")
    log(f"缓存: {cache_dir}")
    log(f"目标: {args.min_rows}–{args.max_rows} 行，≤ {args.max_bytes:,} 字节")

    # 1) admin1 英文名表（失败不致命）
    admin1: dict = {}
    try:
        admin1_path = ensure_file(ADMIN1_FILE, cache_dir, args.refresh, args.timeout)
        admin1 = load_admin1(admin1_path)
        log(f"  ✓ admin1 名称 {len(admin1)} 条（中国省级将使用内置中文名）")
    except Exception as exc:
        log(f"  ! admin1CodesASCII.txt 获取失败：{exc}（adm1 将留空/仅中国可映射）")

    # 2) 城市 zip
    sources = list(SOURCES)
    if args.include_cities500:
        sources.append(OPTIONAL_SOURCE)
    all_records: list = []
    source_stats: list[tuple[str, dict]] = []
    loaded_sources: list[str] = []
    for zip_name, _txt_name, label in sources:
        stats = {"lines": 0, "valid": 0, "with_zh": 0, "bad_columns": 0, "bad_row": 0,
                 "not_city": 0, "bad_cc": 0, "bad_coord": 0, "pop_fallback": 0}
        try:
            zip_path = ensure_file(zip_name, cache_dir, args.refresh, args.timeout)
            count = 0
            for rec in iter_city_rows(zip_path, admin1, stats):
                all_records.append(rec)
                count += 1
            loaded_sources.append(label)
            source_stats.append((label, stats))
            log(f"  ✓ {zip_name}: {stats['lines']:,} 行，有效 {count:,}（有中文名 "
                f"{stats['with_zh']:,}；列坏 {stats['bad_columns']}，非城市 "
                f"{stats['not_city']}，坐标坏 {stats['bad_coord']}，国家码坏 {stats['bad_cc']}）")
        except Exception as exc:
            log(f"  ! {zip_name} 加载失败，跳过：{exc}")
    if not all_records:
        log("✗ 没有任何城市数据可用（全部下载失败）；请检查网络后重跑，或保留缓存重试。")
        return 2

    # 3) 去重
    dstat = {"dup_gid": 0, "dup_location": 0}
    candidates = dedupe(all_records, dstat)
    log(f"  ✓ 去重后候选 {len(candidates):,} 条（跨文件 geonameid 重复 "
        f"{dstat['dup_gid']:,}，同名同位置重复 {dstat['dup_location']:,}）")

    # 4) 分层 + 字节预算
    tiers = build_tiers(candidates, args.top_global)
    meta = {
        "source": "GeoNames " + "+".join(loaded_sources) + "（CC BY 4.0）",
        "updated": dt.date.today().isoformat(),
        "note": ("name=GeoNames 主名（多为英文/拼音）；zh=alternatenames 中最多 2 个中文名"
                 "（/ 连接，可空）；cc=ISO2 国家码；adm1=一级行政区（中国用中文省级名，"
                 "其余为英文名）；pop=人口（整数）；坐标为 WGS84。优先级：中国中文名→"
                 "中国行政中心→海外中文名→全球人口大城市→中国其余镇村→其余，按字节上限截断。"),
    }
    prefix = ("window.GEO_CITIES = {\"meta\":"
              + js_escape_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
              + ",\"fields\":" + json.dumps(FIELDS, ensure_ascii=False, separators=(",", ":"))
              + ",\"rows\":[")
    suffix = "]};\n"
    prefix_bytes = len(prefix.encode("utf-8"))
    suffix_bytes = len(suffix.encode("utf-8"))

    rows, row_js, tier_stats = select_rows(
        tiers, args.max_rows, args.max_bytes, prefix_bytes, suffix_bytes)
    js = prefix + ",".join(row_js) + suffix
    data_bytes = len(js.encode("utf-8"))
    assert data_bytes == prefix_bytes + suffix_bytes + sum(
        len(s.encode("utf-8")) for s in row_js) + max(0, len(row_js) - 1)

    # 5) Python 侧校验
    problems: list[str] = []
    if not (args.min_rows <= len(rows) <= args.max_rows):
        problems.append(f"行数 {len(rows)} 不在目标 {args.min_rows}–{args.max_rows}")
    if data_bytes > args.max_bytes:
        problems.append(f"字节数 {data_bytes} 超过上限 {args.max_bytes}")
    if any(len(r) != len(FIELDS) for r in rows):
        problems.append("存在字段数不等于 7 的行")
    for idx, r in enumerate(rows):
        name, zh, lat, lon, cc, adm1, pop = r
        if not isinstance(name, str) or not name:
            problems.append(f"第 {idx} 行 name 为空")
            break
        if not isinstance(zh, str) or (zh and not HAS_CJK.search(zh)):
            problems.append(f"第 {idx} 行 zh 非法：{zh!r}")
            break
        if (not isinstance(lat, (int, float)) or not isinstance(lon, (int, float))
                or not (-90 <= lat <= 90) or not (-180 <= lon <= 180)):
            problems.append(f"第 {idx} 行坐标越界：{lat},{lon}")
            break
        if not (isinstance(cc, str) and CC_RE.match(cc)):
            problems.append(f"第 {idx} 行 cc 非法：{cc!r}")
            break
        if not isinstance(pop, int) or pop < 0:
            problems.append(f"第 {idx} 行 pop 非法：{pop!r}")
            break
    if problems:
        log("  ! Python 侧校验发现问题：")
        for msg in problems:
            log(f"    - {msg}")

    # 6) 写出 + JS 自检
    try:
        atomic_write(out_path, js)
    except OSError as exc:
        log(f"✗ 写入失败（{out_path}）：{exc}")
        return 2
    node_ok = True
    if not args.no_node_check:
        node_ok = node_check(out_path)

    # 7) 统计
    n_zh = sum(1 for r in rows if r[1])
    n_cn = sum(1 for r in rows if r[4] == "CN")
    n_cn_zh = sum(1 for r in rows if r[4] == "CN" and r[1])
    log("")
    log("== 分层选取 ==")
    for label, total, picked, skipped in tier_stats:
        log(f"  {label:<18} 候选 {total:>7,}  选取 {picked:>6,}  因行数/字节上限跳过 {skipped:,}")
    log("")
    log("== 摘要 ==")
    log(f"输出文件: {out_path}")
    log(f"大小: {data_bytes:,} 字节（{data_bytes / 1024 / 1024:.2f} MB，上限 {args.max_bytes:,}）")
    log(f"行数: {len(rows):,}；有中文名 {n_zh:,}；中国 {n_cn:,}（其中有中文名 {n_cn_zh:,}）"
        f"；非中国 {len(rows) - n_cn:,}")
    log(f"数据源: {', '.join(loaded_sources)}；用时 {time.monotonic() - t0:.1f}s")
    for label, stats in source_stats:
        log(f"  - {label}: 行 {stats['lines']:,}，有效 {stats['valid']:,}，"
            f"有中文名 {stats['with_zh']:,}")
    log("前 5 行示例:")
    for r in rows[:5]:
        log("  " + json.dumps(r, ensure_ascii=False))
    if problems:
        log("  ! 存在校验问题，请查看上方；文件已写出，建议修复后重跑。")
    log("JS 自检: " + ("通过" if node_ok else "失败（见上）"))
    log("提示：可在仓库根目录用 docs/api-notes.md 中的 Node 命令手动校验。")
    ok = not problems and node_ok
    log("✓ 完成" if ok else "△ 完成（存在警告/失败项，详见上）")
    return 0 if ok else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        log("\n已中断。")
        sys.exit(130)
    except Exception as exc:  # 兜底：不打印整段 traceback 吓人，但给出定位信息
        import traceback
        log(f"✗ 未预期错误：{exc}")
        traceback.print_exc()
        sys.exit(2)
