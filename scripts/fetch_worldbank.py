#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""fetch_worldbank.py — 抓取世界银行 WDI 指标，生成 data/worldbank.js。

用法（在仓库任意目录执行都可以；默认输出 <repo>/data/worldbank.js）：
    python3 scripts/fetch_worldbank.py
    python3 scripts/fetch_worldbank.py --out data/worldbank.js --years 2015 2025

只依赖 Python 3 标准库。按「国家 × 指标」逐国抓取（并发 + 重试/指数退避），
部分失败照常落盘、逐指标统计与写后自检；重复运行会覆盖输出（updated 为当天日期）。

实测要点（2026-12-19，web_fetch，详见 docs/api-notes.md）：
* 批量 `country/all/indicator/...` 与分号多国批量请求在部分网络会被 WAF 以 502 HTML 拦截；
  本脚本因此走 `country/{iso3}/indicator/{code}` 逐国逐指标抓取（ThreadPoolExecutor 并发）。
* 带 `date=` / `mrv=` / `source=2` 时，在本机网络同样返回 HTTP 502；不带这些参数可正常 200。
  因此本脚本拉取全部年份后本地按 2015–2025 过滤。
* `language=zh` 同样 502；先试一次中文国家列表，失败即改用英文列表，再按
  ISO2 用内置中文名表映射（数据来自 npm i18n-iso-countries@7.14.0 的 langs/zh.json，MIT）。
  查不到时保留英文名（如海峡群岛用内置 CHI 兜底）。首都名称保留 WB 英文。
* 单国数据每个请求约 66 行（1960–2025），`per_page=1000` 足够单页取回；仍按 meta.pages 翻页。
* 个别指标失败不会中断流程；已拿到的数据仍会写出，退出码为 1 并在摘要中列出失败项。
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import random
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://api.worldbank.org/v2"
DEFAULT_PER_PAGE = 1000
DEFAULT_WORKERS = 8
DEFAULT_REQUEST_DELAY = 0.2
UA = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36")
BROWSER_HEADERS = {
    "User-Agent": UA,
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Referer": "https://data.worldbank.org/",
}

# code, 中文名, 简称, 单位。前 14 个是规范必含指标，最后一个为可选指标。
INDICATORS = [
    ("NY.GDP.MKTP.CD", "GDP（现价美元）", "GDP", "US$"),
    ("NY.GDP.PCAP.CD", "人均GDP（现价美元）", "人均GDP", "US$"),
    ("NY.GDP.MKTP.KD.ZG", "GDP 年增长率（%）", "GDP 增速", "%"),
    ("SP.POP.TOTL", "总人口", "人口", "人"),
    ("SP.URB.TOTL.IN.ZS", "城镇人口占比（%）", "城镇化率", "%"),
    ("SP.URB.GROW", "城镇人口年增长率（%）", "城镇增速", "%"),
    ("EN.POP.DNST", "人口密度（人/平方公里）", "人口密度", "人/km²"),
    ("NV.IND.TOTL.ZS", "工业增加值占 GDP（%）", "工业占比", "%"),
    ("NV.SRV.TOTL.ZS", "服务业增加值占 GDP（%）", "服务业占比", "%"),
    ("NV.AGR.TOTL.ZS", "农业增加值占 GDP（%）", "农业占比", "%"),
    ("SL.UEM.TOTL.ZS", "失业率（%）", "失业率", "%"),
    ("SP.DYN.LE00.IN", "人均预期寿命（岁）", "预期寿命", "岁"),
    ("IT.NET.USER.ZS", "互联网用户占比（%）", "互联网普及率", "%"),
    ("AG.LND.AGRI.ZS", "农业用地占比（%）", "农业用地", "%"),
    ("SP.RUR.TOTL.ZS", "农村人口占比（%）", "农村人口占比", "%"),
]
REQUIRED_CODES = [x[0] for x in INDICATORS[:14]]

REGION_ZH = {
    "ECS": "欧洲与中亚",
    "EAS": "东亚与太平洋",
    "LCN": "拉丁美洲与加勒比",
    "MEA": "中东与北非",
    "NAC": "北美",
    "SAS": "南亚",
    "SSF": "撒哈拉以南非洲",
}
INCOME_ZH = {
    "HIC": "高收入",
    "UMC": "中高收入",
    "LMC": "中低收入",
    "LIC": "低收入",
}
# 世界银行个别经济体 ISO2 不在 ISO 表里，或需要覆盖译名。
NAME_OVERRIDES = {
    "CHI": "海峡群岛",
    "XKX": "科索沃",
}
# MIT License — i18n-iso-countries@7.14.0 (langs/zh.json)，ISO2 → 中文名。
ZH_BY_ISO2 = dict(line.split("=", 1) for line in """
AD=安道尔
AE=阿联酋
AF=阿富汗
AG=安提瓜和巴布达
AI=安圭拉
AL=阿尔巴尼亚
AM=亚美尼亚
AO=安哥拉
AQ=南极洲
AR=阿根廷
AS=美属萨摩亚
AT=奥地利
AU=澳大利亚
AW=阿鲁巴
AX=奥兰
AZ=阿塞拜疆
BA=波黑
BB=巴巴多斯
BD=孟加拉国
BE=比利时
BF=布基纳法索
BG=保加利亚
BH=巴林
BI=布隆迪
BJ=贝宁
BL=圣巴泰勒米
BM=百慕大
BN=文莱
BO=玻利维亚
BQ=荷兰加勒比区
BR=巴西
BS=巴哈马
BT=不丹
BV=布韦岛
BW=博茨瓦纳
BY=白俄罗斯
BZ=伯利兹
CA=加拿大
CC=科科斯（基林）群岛
CD=刚果（金）
CF=中非
CG=刚果（布）
CH=瑞士
CI=科特迪瓦
CK=库克群岛
CL=智利
CM=喀麦隆
CN=中国
CO=哥伦比亚
CR=哥斯达黎加
CU=古巴
CV=佛得角
CW=库拉索
CX=圣诞岛
CY=塞浦路斯
CZ=捷克
DE=德国
DJ=吉布提
DK=丹麦
DM=多米尼克
DO=多米尼加
DZ=阿尔及利亚
EC=厄瓜多尔
EE=爱沙尼亚
EG=埃及
EH=阿拉伯撒哈拉民主共和国
ER=厄立特里亚
ES=西班牙
ET=埃塞俄比亚
FI=芬兰
FJ=斐济
FK=福克兰群岛
FM=密克罗尼西亚联邦
FO=法罗群岛
FR=法国
GA=加蓬
GB=英国
GD=格林纳达
GE=格鲁吉亚
GF=法属圭亚那
GG=根西
GH=加纳
GI=直布罗陀
GL=格陵兰
GM=冈比亚
GN=几内亚
GP=瓜德罗普
GQ=赤道几内亚
GR=希腊
GS=南乔治亚和南桑威奇群岛
GT=危地马拉
GU=关岛
GW=几内亚比绍
GY=圭亚那
HK=香港
HM=赫德岛和麦克唐纳群岛
HN=洪都拉斯
HR=克罗地亚
HT=海地
HU=匈牙利
ID=印尼
IE=爱尔兰
IL=以色列
IM=马恩岛
IN=印度
IO=英属印度洋领地
IQ=伊拉克
IR=伊朗
IS=冰岛
IT=意大利
JE=泽西
JM=牙买加
JO=约旦
JP=日本
KE=肯尼亚
KG=吉尔吉斯斯坦
KH=柬埔寨
KI=基里巴斯
KM=科摩罗
KN=圣基茨和尼维斯
KP=朝鲜
KR=韩国
KW=科威特
KY=开曼群岛
KZ=哈萨克斯坦
LA=老挝
LB=黎巴嫩
LC=圣卢西亚
LI=列支敦士登
LK=斯里兰卡
LR=利比里亚
LS=莱索托
LT=立陶宛
LU=卢森堡
LV=拉脱维亚
LY=利比亚
MA=摩洛哥
MC=摩纳哥
MD=摩尔多瓦
ME=黑山
MF=法属圣马丁
MG=马达加斯加
MH=马绍尔群岛
MK=北马其顿
ML=马里
MM=缅甸
MN=蒙古
MO=澳门
MP=北马里亚纳群岛
MQ=马提尼克
MR=毛里塔尼亚
MS=蒙特塞拉特
MT=马耳他
MU=毛里求斯
MV=马尔代夫
MW=马拉维
MX=墨西哥
MY=马来西亚
MZ=莫桑比克
NA=纳米比亚
NC=新喀里多尼亚
NE=尼日尔
NF=诺福克岛
NG=尼日利亚
NI=尼加拉瓜
NL=荷兰
NO=挪威
NP=尼泊尔
NR=瑙鲁
NU=纽埃
NZ=新西兰
OM=阿曼
PA=巴拿马
PE=秘鲁
PF=法属波利尼西亚
PG=巴布亚新几内亚
PH=菲律宾
PK=巴基斯坦
PL=波兰
PM=圣皮埃尔和密克隆
PN=皮特凯恩群岛
PR=波多黎各
PS=巴勒斯坦
PT=葡萄牙
PW=帕劳
PY=巴拉圭
QA=卡塔尔
RE=留尼汪
RO=罗马尼亚
RS=塞尔维亚
RU=俄罗斯
RW=卢旺达
SA=沙特阿拉伯
SB=所罗门群岛
SC=塞舌尔
SD=苏丹
SE=瑞典
SG=新加坡
SH=圣赫勒拿、阿森松和特里斯坦-达库尼亚
SI=斯洛文尼亚
SJ=斯瓦尔巴和扬马延
SK=斯洛伐克
SL=塞拉利昂
SM=圣马力诺
SN=塞内加尔
SO=索马里
SR=苏里南
SS=南苏丹
ST=圣多美和普林西比
SV=萨尔瓦多
SX=荷属圣马丁
SY=叙利亚
SZ=斯威士兰
TC=特克斯和凯科斯群岛
TD=乍得
TF=法属南部领地
TG=多哥
TH=泰国
TJ=塔吉克斯坦
TK=托克劳
TL=东帝汶
TM=土库曼斯坦
TN=突尼斯
TO=汤加
TR=土耳其
TT=特立尼达和多巴哥
TV=图瓦卢
TW=中国台湾
TZ=坦桑尼亚
UA=乌克兰
UG=乌干达
UM=美国本土外小岛屿
US=美国
UY=乌拉圭
UZ=乌兹别克斯坦
VA=梵蒂冈
VC=圣文森特和格林纳丁斯
VE=委内瑞拉
VG=英属维尔京群岛
VI=美属维尔京群岛
VN=越南
VU=瓦努阿图
WF=瓦利斯和富图纳
WS=萨摩亚
XK=科索沃
YE=也门
YT=马约特
ZA=南非
ZM=赞比亚
ZW=津巴布韦
""".strip().splitlines())
assert len(ZH_BY_ISO2) > 180, "内置中文名表加载失败"


def log(msg: str = "") -> None:
    print(msg, flush=True)


def http_get_json(url: str, *, attempts: int = 5, timeout: float = 90.0, label: str = ""):
    """GET JSON；对 5xx/429/网络错误做指数退避重试；4xx（非 429）直接失败。"""
    last_exc: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(url, headers=BROWSER_HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                status = getattr(resp, "status", 200)
                raw = resp.read()
            if status != 200:
                raise RuntimeError(f"HTTP {status}")
            text = raw.decode("utf-8", errors="replace")
            head = text.lstrip()[:1]
            if head not in ("[", "{"):
                snippet = " ".join(text.strip().split())[:100]
                raise RuntimeError(f"返回的不是 JSON（前 100 字符：{snippet!r}）")
            return json.loads(text)
        except urllib.error.HTTPError as exc:
            try:
                snippet = " ".join(exc.read(200).decode("utf-8", "replace").split())[:80]
            except Exception:
                snippet = ""
            last_exc = RuntimeError(f"HTTP {exc.code} {snippet!r}")
            if exc.code in (400, 401, 404) or (400 <= exc.code < 500 and exc.code != 429):
                break
        except Exception as exc:  # URLError、超时、JSONDecodeError、响应校验失败……
            last_exc = exc
        if attempt < attempts:
            delay = min(20.0, 1.2 * (2 ** (attempt - 1))) + random.uniform(0.0, 0.7)
            log(f"  ! {label or url} 第 {attempt}/{attempts} 次失败：{last_exc}；{delay:.1f}s 后重试")
            time.sleep(delay)
    raise RuntimeError(f"请求失败（{label or url}）：{last_exc}")


def extract_country_rows(payload) -> list:
    if not (isinstance(payload, list) and len(payload) >= 2 and isinstance(payload[0], dict)
            and isinstance(payload[1], list)):
        raise RuntimeError("国家列表响应结构异常")
    rows = list(payload[1])
    meta = payload[0]
    page = int(meta.get("page") or 1)
    pages = int(meta.get("pages") or 1)
    while page < pages:
        page += 1
        part = http_get_json(
            f"{API}/country?format=json&per_page=400&page={page}",
            attempts=5, label=f"国家列表(en) p{page}")
        if isinstance(part, list) and len(part) >= 2 and isinstance(part[1], list):
            rows.extend(part[1])
        else:
            break
    return rows


def fetch_countries(timeout: float) -> tuple[dict, dict]:
    """返回 (countries, stats)。先试中文接口一次，失败回退英文 + 内置中文名表。"""
    rows = None
    zh_ok = False
    base = f"{API}/country?format=json&per_page=400"
    try:
        payload = http_get_json(base + "&language=zh", attempts=2, timeout=timeout,
                                label="国家列表(zh)")
        rows = extract_country_rows(payload)
        zh_ok = True
        log("  ✓ 国家列表：中文接口可用")
    except Exception as exc:
        log(f"  ! 中文国家列表不可用（{exc}）；改用英文列表 + 内置中文名表")
        payload = http_get_json(base, attempts=5, timeout=timeout, label="国家列表(en)")
        rows = extract_country_rows(payload)
    assert rows is not None

    countries: dict[str, dict] = {}
    english_names: dict[str, str] = {}
    skipped_aggregates = 0
    for item in rows:
        if not isinstance(item, dict):
            continue
        iso3 = str(item.get("id") or "").strip().upper()
        iso2 = str(item.get("iso2Code") or "").strip().upper()
        english = str(item.get("name") or "").strip()
        region = item.get("region") or {}
        region_id = str(region.get("id") or "").strip().upper()
        region_en = str(region.get("value") or "").strip()
        # 世界银行把聚合体（Arab World、Euro area 等）也放在国家列表里：region.id 为 NA。
        if region_id in ("", "NA") or region_en.lower() == "aggregates":
            skipped_aggregates += 1
            continue
        if len(iso3) != 3 or not english:
            continue
        income = item.get("incomeLevel") or {}
        income_id = str(income.get("id") or "").strip().upper()
        income_en = str(income.get("value") or "").strip()
        if zh_ok:
            name = english  # language=zh 时 name 已经是中文
        else:
            name = ZH_BY_ISO2.get(iso2) or NAME_OVERRIDES.get(iso3) or english
        capital = str(item.get("capitalCity") or "").strip()
        countries[iso3] = {
            "name": name,
            "iso2": iso2,
            "region": REGION_ZH.get(region_id, region_en),
            "income": INCOME_ZH.get(income_id, income_en),
            "capital": capital,
        }
        english_names[iso3] = english

    countries = {k: countries[k] for k in sorted(countries)}
    no_cjk = [k for k, v in countries.items()
              if not any("\u4e00" <= ch <= "\u9fff" for ch in v["name"])]
    stats = {
        "zh_api": zh_ok,
        "total_rows": len(rows),
        "skipped_aggregates": skipped_aggregates,
        "economies": len(countries),
        "names_without_chinese": no_cjk,
        "english_names": english_names,
    }
    return countries, stats


def parse_country_indicator(rows: list, iso3: str, start_year: int, end_year: int):
    """单国单指标：过滤 countryiso3code / 年份 / null，返回 ([[year, value], ...] 年份降序, 统计)。"""
    raw: dict[int, float | int] = {}
    meta = {"null": 0, "out_of_range": 0, "bad": 0, "other_country": 0}
    iso3 = iso3.upper()
    for rec in rows:
        if not isinstance(rec, dict):
            continue
        rec_iso3 = str(rec.get("countryiso3code") or "").strip().upper()
        if rec_iso3 and rec_iso3 != iso3:
            meta["other_country"] += 1
            continue
        try:
            year = int(str(rec.get("date") or "").strip())
        except ValueError:
            meta["bad"] += 1
            continue
        if year < start_year or year > end_year:
            meta["out_of_range"] += 1
            continue
        value = rec.get("value")
        if value is None:
            meta["null"] += 1
            continue
        try:
            f = float(value)
        except (TypeError, ValueError):
            meta["bad"] += 1
            continue
        if not math.isfinite(f):
            meta["bad"] += 1
            continue
        raw[year] = int(f) if f.is_integer() else round(f, 4)
    years = sorted(raw, reverse=True)
    return [[y, raw[y]] for y in years], meta


def fetch_country_indicator(iso3: str, code: str, per_page: int, timeout: float,
                            attempts: int, start_year: int, end_year: int,
                            stop_event: "threading.Event | None" = None,
                            request_delay: float = 0.0):
    """逐国逐指标请求（不带 date，避免 WAF 502），返回 (pairs, 最新年份, 统计)。"""
    rows: list = []
    page = 1
    while True:
        if stop_event is not None and stop_event.is_set():
            raise RuntimeError("已触发全局熔断，请求取消")
        if request_delay > 0:
            # 轻微抖动限速，降低被 WAF 判定为爬虫的概率
            time.sleep(random.uniform(request_delay, request_delay * 2.0))
        # 每国每指标约 66 行；per_page=1000 一页即可，仍按 pages 翻页以防万一。
        # 注意：不要加 date= / mrv= / source= 参数（实测 502）。
        url = (f"{API}/country/{urllib.parse.quote(iso3)}/indicator/"
               f"{urllib.parse.quote(code)}?format=json&per_page={per_page}&page={page}")
        payload = http_get_json(url, attempts=attempts, timeout=timeout,
                                label=f"{iso3}/{code} p{page}")
        if not (isinstance(payload, list) and len(payload) >= 1 and isinstance(payload[0], dict)):
            raise RuntimeError(f"响应结构异常（{iso3}/{code}）")
        meta = payload[0]
        page_rows = payload[1] if len(payload) > 1 and isinstance(payload[1], list) else []
        rows.extend(page_rows)
        pages = int(meta.get("pages") or 1)
        if page >= pages:
            break
        page += 1
        if page > 20:
            raise RuntimeError(f"分页异常（{iso3}/{code}）")
    pairs, pmeta = parse_country_indicator(rows, iso3, start_year, end_year)
    latest = pairs[0][0] if pairs else None
    return pairs, latest, pmeta


def build_js(payload: dict) -> str:
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    # 避免 JS 字符串里的行分隔符问题（数据里基本不会出现）
    text = text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return "window.GEO_WORLDBANK = " + text + ";\n"


def atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    os.replace(tmp, path)


def parse_args(argv=None):
    p = argparse.ArgumentParser(description="抓取 World Bank WDI 并生成 data/worldbank.js")
    p.add_argument("--out", default=None, help="输出路径（默认 <repo>/data/worldbank.js）")
    p.add_argument("--years", nargs=2, type=int, default=[2015, 2025], metavar=("START", "END"),
                   help="保留的年份范围（含两端），默认 2015 2025")
    p.add_argument("--timeout", type=float, default=45.0, help="单次 HTTP 超时秒数，默认 45")
    p.add_argument("--per-page", type=int, default=DEFAULT_PER_PAGE,
                   help=f"单国单指标分页大小，默认 {DEFAULT_PER_PAGE}（单国约 66 行，一页可回）")
    p.add_argument("--workers", type=int, default=DEFAULT_WORKERS,
                   help=f"并发请求数，默认 {DEFAULT_WORKERS}（建议 4–12）")
    p.add_argument("--attempts", type=int, default=4,
                   help="每个请求最多尝试次数（含首次），默认 4，指数退避")
    p.add_argument("--request-delay", type=float, default=DEFAULT_REQUEST_DELAY,
                   help=f"每个请求前随机等待 [d,2d] 秒，默认 {DEFAULT_REQUEST_DELAY}（设 0 关闭）")
    p.add_argument("--skip-names-zh", action="store_true", help="不尝试中文国家列表接口")
    args = p.parse_args(argv)
    if args.years[0] > args.years[1]:
        p.error("--years START 不能大于 END")
    return args


def main(argv=None) -> int:
    args = parse_args(argv)
    start_year, end_year = args.years
    out_path = Path(args.out) if args.out else ROOT / "data" / "worldbank.js"
    if not out_path.is_absolute():
        out_path = ROOT / out_path
    log(f"== Geo Atlas / World Bank WDI ==")
    log(f"输出: {out_path}")
    log(f"年份: {start_year}–{end_year}；指标: {len(INDICATORS)} 个；per_page={args.per_page}；"
        f"并发={max(1, args.workers)}")
    t0 = time.monotonic()

    try:
        countries, cstats = fetch_countries(args.timeout)
    except Exception as exc:
        log(f"✗ 国家列表获取失败，无法生成文件：{exc}")
        return 2
    log(f"  ✓ 经济体 {cstats['economies']} 个（原始 {cstats['total_rows']} 条，"
        f"剔除聚合体 {cstats['skipped_aggregates']} 条）")
    log(f"  ✓ 中文接口: {'可用' if cstats['zh_api'] else '不可用（内置 ISO2→中文名表）'}；"
        f"仍无中文名的经济体: {len(cstats['names_without_chinese'])} 个"
        + (f"（{', '.join(cstats['names_without_chinese'][:10])}）" if cstats['names_without_chinese'] else ""))
    if len(countries) < 190:
        log(f"  ! 警告：经济体数量偏少（{len(countries)}），请检查世界银行接口是否变化")

    indicators_out: dict[str, dict] = {}
    failures: list[tuple[str, str]] = []
    summary_rows: list[tuple[str, str, int, int, int | None, int]] = []
    per_country_failures: dict[str, list[str]] = {code: [] for code, *_ in INDICATORS}
    error_samples: dict[str, str] = {}
    values_by_code: dict[str, dict] = {code: {} for code, *_ in INDICATORS}
    latest_by_code: dict[str, int | None] = {code: None for code, *_ in INDICATORS}
    points_by_code: dict[str, int] = {code: 0 for code, *_ in INDICATORS}
    pmeta_by_code: dict[str, dict] = {
        code: {"null": 0, "out_of_range": 0, "bad": 0, "other_country": 0}
        for code, *_ in INDICATORS
    }
    total_tasks = len(INDICATORS) * len(countries)
    stop_event = threading.Event()
    tripped = False
    done = failed_tasks = 0
    last_log = time.monotonic()
    workers = min(max(1, int(args.workers)), 16)
    log(f"开始抓取：{len(countries)} 国 × {len(INDICATORS)} 指标 = {total_tasks} 个请求；"
        f"并发 {workers}，重试 {args.attempts} 次，请求前随机等待约 {args.request_delay:.2f}s")

    executor = ThreadPoolExecutor(max_workers=workers)
    try:
        futures = {}
        for iso3 in sorted(countries):
            for code, _name, _short, _unit in INDICATORS:
                fut = executor.submit(
                    fetch_country_indicator, iso3, code, args.per_page, args.timeout,
                    args.attempts, start_year, end_year, stop_event, args.request_delay)
                futures[fut] = (iso3, code)
        for fut in as_completed(futures):
            iso3, code = futures[fut]
            done += 1
            try:
                pairs, latest, pmeta = fut.result()
            except Exception as exc:  # 单国单指标失败：记录后继续，不中断全局
                failed_tasks += 1
                per_country_failures[code].append(iso3)
                if code not in error_samples:
                    error_samples[code] = f"{iso3}: {str(exc)[:120]}"
                pairs, latest, pmeta = [], None, None
            if pmeta:
                acc = pmeta_by_code[code]
                for k in acc:
                    acc[k] += int(pmeta.get(k, 0))
            if pairs:
                values_by_code[code][iso3] = pairs
                points_by_code[code] += len(pairs)
                cur = latest_by_code[code]
                if cur is None or latest > cur:
                    latest_by_code[code] = latest
            now = time.monotonic()
            if done % 100 == 0 or done == total_tasks or now - last_log >= 15:
                rate = done / max(now - t0, 0.001)
                log(f"  · 进度 {done}/{total_tasks} 请求，失败 {failed_tasks}，"
                    f"有效数据点 {sum(points_by_code.values())}，{rate:.1f} 请求/秒，"
                    f"已用 {now - t0:.0f}s")
                last_log = now
            # 熔断：至少 25 个请求且失败率 ≥ 90%，或失败总数 ≥ 300 且失败率 ≥ 70%
            if done >= 25 and (failed_tasks / done >= 0.90 or
                               (failed_tasks >= 300 and failed_tasks / done >= 0.70)):
                tripped = True
                stop_event.set()
                log(f"  ✗ 熔断：{done} 个请求中失败 {failed_tasks} 个（约 "
                    f"{failed_tasks / done:.0%}），疑似被 WAF 拦截；"
                    "停止剩余请求并写出部分结果。")
                break
    finally:
        stop_event.set()
        executor.shutdown(wait=True, cancel_futures=True)

    for idx, (code, name, short, unit) in enumerate(INDICATORS, 1):
        values = values_by_code[code]
        latest = latest_by_code[code]
        points = points_by_code[code]
        pmeta = pmeta_by_code[code]
        year = int(latest) if latest is not None else end_year
        indicators_out[code] = {
            "name": name, "short": short, "unit": unit, "year": year, "values": values,
        }
        failed_countries = per_country_failures[code]
        summary_rows.append((code, short, len(values), points, latest, len(failed_countries)))
        sample = error_samples.get(code)
        log(f"  {'✓' if values else '✗'} [{idx}/{len(INDICATORS)}] {short}（{code}）: "
            f"国家 {len(values)} 个 / {points} 个数据点 / 最新年份 "
            f"{latest if latest is not None else '无'}；年内 null {pmeta['null']}、"
            f"范围外 {pmeta['out_of_range']}、异常 {pmeta['bad']}；"
            f"请求失败 {len(failed_countries)} 国"
            + (f"（例：{sample}）" if sample else ""))
        if not values:
            failures.append((code, "解析后没有任何数据点" + (
                f"；{len(failed_countries)} 个请求失败" if failed_countries else "")))
        elif failed_countries:
            failures.append((code, f"{len(failed_countries)} 个国家的请求失败（如 "
                             f"{', '.join(failed_countries[:5])}）"))
    if tripped:
        failures.insert(0, ("__fetch__", "抓取触发熔断，只写出了部分结果"))

    payload = {
        "meta": {
            "source": "World Bank WDI",
            "updated": dt.date.today().isoformat(),
            "note": "指标为国家口径，年份见数据；城市面板中作为城市所在国的国家背景展示。",
        },
        "countries": countries,
        "indicators": indicators_out,
    }
    js = build_js(payload)
    data_bytes = len(js.encode("utf-8"))
    try:
        atomic_write(out_path, js)
    except OSError as exc:
        log(f"✗ 写入失败（{out_path}）：{exc}")
        return 2

    log("")
    log("== 摘要 ==")
    for code, short, n_countries, points, latest, n_failed in summary_rows:
        extra = f"  请求失败 {n_failed}" if n_failed else ""
        log(f"  {code:<18} {short:<8} 国家 {n_countries:>3}  数据点 {points:>5}  "
            f"最新 {latest}{extra}")
    missing_required = [c for c in REQUIRED_CODES
                        if c not in indicators_out or not indicators_out[c]["values"]]
    file_mb = data_bytes / 1024 / 1024
    log(f"文件: {out_path}")
    log(f"大小: {data_bytes:,} 字节（{file_mb:.2f} MB）")
    log(f"国家: {len(countries)}；指标条目: {len(indicators_out)}（有数据 "
        f"{sum(1 for v in indicators_out.values() if v['values'])}）；用时 {time.monotonic() - t0:.1f}s")
    if data_bytes > 2_500_000:
        log(f"  ! 文件超过 2.5MB（{data_bytes:,} 字节），请检查是否 per_page/pages 异常或年份范围过大")
    if missing_required:
        log(f"  ! 必需指标缺失/为空：{', '.join(missing_required)}")
    if len(countries) < 190:
        log("  ! 经济体数量不足 190，请核对接口返回")
    if failures:
        log(f"  ! 失败项 {len(failures)} 个：")
        for code, msg in failures:
            log(f"    - {code}: {msg}")
        log("  ! 已写出部分结果；修复网络后重跑即可补齐（脚本幂等）。")
    ok = not failures and not missing_required and len(countries) >= 190 and data_bytes <= 2_500_000
    log("✓ 完成（全部指标成功）" if ok else "△ 完成（存在警告/失败项，详见上）")
    log("提示：Node 校验命令见 docs/api-notes.md。")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
