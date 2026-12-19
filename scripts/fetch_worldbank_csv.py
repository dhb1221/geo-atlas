#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""fetch_worldbank_csv.py — World Bank WDI 指标 CSV 兜底抓取，生成 data/worldbank.js。

背景：2026-12-19 实测 api.worldbank.org 的 JSON 指标接口对 per_page/date 参数
返回 WAF 502 HTML；但指标 CSV 下载端点正常：
  https://api.worldbank.org/v2/en/indicator/{code}?downloadformat=csv
本脚本按指标下载 CSV（每国一行，列 = 1960..2025），只保留 2015–2025 年、
仅保留 base 中已有的 217 个经济体，重建 data/worldbank.js 的 indicators。

base（countries/meta/indicator 名称/简称/单位）从现有 data/worldbank.js 读取：
它由同目录 fetch_worldbank.py 先跑成功元数据后产生。若没有 base 请先跑
fetch_worldbank.py（会生成带 217 国的空指标文件），或运行本脚本时用 --base。

用法：
    python3 scripts/fetch_worldbank_csv.py
    python3 scripts/fetch_worldbank_csv.py --base data/worldbank.js --out data/worldbank.js
    python3 scripts/fetch_worldbank_csv.py --refresh    # 忽略 /tmp 缓存重新下载

只依赖 Python 标准库 + 本机 node（用于从 base 的 JS 提取 JSON）；无任何密钥。
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import math
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "worldbank.js"
BASE = ROOT / "data" / "worldbank.js"
CACHE = Path(tempfile.gettempdir()) / "geo-atlas-wb-csv"
UA = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36")
CODE_URL = "https://api.worldbank.org/v2/en/indicator/{code}?downloadformat=csv"
YEAR_MIN, YEAR_MAX = 2015, 2025
ROUND_DIGITS = 4


def load_base(path: Path) -> dict:
    """用 node 加载现有 worldbank.js，导出 meta/countries/指标名称/单位。"""
    if not path.exists():
        sys.exit(f"缺少 base 文件 {path}；请先运行 scripts/fetch_worldbank.py 生成元数据。")
    js = f"""
const fs=require('fs'), vm=require('vm');
const c={{}}; c.window=c;
vm.runInNewContext(fs.readFileSync({json.dumps(str(path))}, 'utf8'), c);
const W=c.GEO_WORLDBANK;
console.log(JSON.stringify({{
  meta: W.meta,
  countries: W.countries,
  indicators: Object.fromEntries(Object.entries(W.indicators).map(([k,v]) =>
    [k, {{name:v.name, short:v.short, unit:v.unit, year:v.year}}]))
}}));
"""
    try:
        out = subprocess.check_output(["node", "-e", js], text=True)
    except Exception as exc:  # noqa: BLE001
        sys.exit(f"无法从 {path} 提取 base：{exc}")
    base = json.loads(out)
    if not base.get("countries") or not base.get("indicators"):
        sys.exit("base 中 countries/indicators 为空，无法继续。")
    return base


def fetch_zip(code: str, refresh: bool, attempts: int = 4) -> bytes:
    CACHE.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE / f"{code}.zip"
    if cache_file.exists() and cache_file.stat().st_size > 5000 and not refresh:
        return cache_file.read_bytes()
    url = CODE_URL.format(code=code)
    last = None
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept": "application/zip,application/octet-stream,*/*",
                "Referer": "https://data.worldbank.org/",
            })
            with urllib.request.urlopen(req, timeout=60) as res:
                data = res.read()
            if not data.startswith(b"PK"):
                raise ValueError(f"不是 zip（前 80 字节: {data[:80]!r}）")
            cache_file.write_bytes(data)
            print(f"  ✓ {code}: {len(data):,} 字节")
            return data
        except Exception as exc:  # noqa: BLE001
            last = exc
            print(f"  ! {code} 第 {attempt}/{attempts} 次失败：{exc}", file=sys.stderr)
            if attempt < attempts:
                time.sleep(min(2 ** attempt, 8))
    raise RuntimeError(f"{code} 下载失败：{last}")


def parse_indicator(zip_bytes: bytes, code: str) -> dict[str, list[list]]:
    zf = zipfile.ZipFile(io.BytesIO(zip_bytes))
    names = zf.namelist()
    data_name = None
    for n in names:
        if n.startswith("API_") and n.endswith(".csv"):
            data_name = n
            break
    if not data_name:
        raise ValueError(f"{code}: zip 内找不到 API_*.csv，文件列表 {names}")
    raw = zf.read(data_name).decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(raw)))
    header_idx = None
    for i, row in enumerate(rows):
        if row and row[0].strip() == "Country Name":
            header_idx = i
            break
    if header_idx is None:
        raise ValueError(f"{code}: CSV 找不到 Country Name 表头")
    header = [h.strip() for h in rows[header_idx]]
    year_cols = []
    for idx, h in enumerate(header):
        if h.isdigit():
            y = int(h)
            if YEAR_MIN <= y <= YEAR_MAX:
                year_cols.append((idx, y))
    country_col = header.index("Country Code") if "Country Code" in header else 1
    out: dict[str, list[list]] = {}
    for row in rows[header_idx + 1:]:
        if len(row) <= country_col:
            continue
        cc = row[country_col].strip()
        if len(cc) != 3 or not cc.isalpha():
            continue
        pts = []
        for idx, year in year_cols:
            if idx >= len(row):
                continue
            cell = row[idx].strip()
            if not cell:
                continue
            try:
                value = float(cell)
            except ValueError:
                continue
            if not math.isfinite(value):
                continue
            pts.append([year, round(value, ROUND_DIGITS)])
        if pts:
            pts.sort(key=lambda p: p[0], reverse=True)
            out[cc] = pts
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--base", default=str(BASE), help="现有 worldbank.js（提供国家元数据）")
    ap.add_argument("--out", default=str(OUT), help="输出 worldbank.js")
    ap.add_argument("--refresh", action="store_true", help="忽略缓存重新下载 CSV")
    args = ap.parse_args()

    base = load_base(Path(args.base))
    countries: dict = base["countries"]
    ind_meta: dict = base["indicators"]
    codes = list(ind_meta.keys())
    # 规范必含 14 + 可选 1，保持与输入一致；只抓 base 中列出的指标。
    print(f"base: {len(countries)} 个经济体，{len(codes)} 个指标；年份 {YEAR_MIN}–{YEAR_MAX}")
    print(f"输出: {args.out}")

    indicators: dict = {}
    total_points = 0
    failed: list[str] = []
    latest_global = YEAR_MIN
    for code in codes:
        print(f"→ {code}")
        try:
            z = fetch_zip(code, refresh=args.refresh)
            by_country = parse_indicator(z, code)
        except Exception as exc:  # noqa: BLE001
            print(f"  ✗ {code} 失败：{exc}", file=sys.stderr)
            failed.append(f"{code}: {exc}")
            continue
        # 只保留 base countries 中的国家（排除区域聚合体），并确保按年份降序。
        values = {}
        max_year = YEAR_MIN
        for cc, pts in by_country.items():
            if cc in countries:
                values[cc] = pts
                if pts and pts[0][0] > max_year:
                    max_year = pts[0][0]
        meta = dict(ind_meta.get(code, {}))
        meta["year"] = max_year
        meta["values"] = values
        indicators[code] = meta
        n_points = sum(len(v) for v in values.values())
        total_points += n_points
        latest_global = max(latest_global, max_year)
        print(f"  ✓ {code}: {len(values)} 国 / {n_points} 个数据点，最新 {max_year}")

    if not indicators:
        print("没有任何指标成功，未写出文件。", file=sys.stderr)
        return 2

    meta = dict(base.get("meta") or {})
    meta["source"] = "World Bank WDI"
    meta["updated"] = dt.date.today().isoformat()
    meta["note"] = ("指标为国家口径，年份见数据；城市面板中作为城市所在国的国家背景展示。"
                    "数据来自 World Bank WDI 指标 CSV 批量下载（2015–2025），"
                    "缺失年份不写入。")
    result = {
        "meta": meta,
        "countries": countries,
        "indicators": indicators,
    }
    text = ("window.GEO_WORLDBANK = "
            + json.dumps(result, ensure_ascii=False, separators=(",", ":"))
            + ";\n")
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(out_path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, out_path)
    print(f"写入 {out_path}：{len(text.encode('utf-8')):,} 字节，"
          f"{len(indicators)} 个指标，{total_points} 个数据点，失败 {len(failed)} 项")
    if failed:
        print("失败项：", "; ".join(failed), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
