# 寰宇图志 · 地图目录报告（catalog 组）

> **阶段快照（后续状态）**：本报告记录的是目录组阶段工作（当时 56 条及之后恢复的 337 条）。`data/catalog.js` 最终为 **340 条**（自然 135 / 人文 133 / 技术 51 / 综合 21；tier 37/150/153），并已在质检后补入 3 张中国专题图、修订 sources。最终统计以文件 `meta.total` 为准，最终验收见根目录 `README.md` 与 `docs/README.md`。

> 生成时间：2026-12-19
> 数据位置：目录组完整草稿 `docs/catalog-draft.md`（337 条，按 lead 指示不再写入 `data/catalog.js`）；`data/catalog.js` 目前仍是较早的 56 条自然地理版本，需由 lead 用草稿替换。
> 规范依据：`docs/spec.md:52-67`。

## 一、总数与类别

| 类别 | 条数 |
|---|---:|
| 自然地理 | 134 |
| 人文地理 | 132 |
| 技术形式 | 51 |
| 综合 | 20 |
| **合计** | **337** |

`meta.total = 337`，在要求区间 280–340 内；四类 32 个合法子类全部覆盖。

## 二、各子类数量

**自然地理（134）**

| 子类 | 条数 |
|---|---:|
| 地质地球 | 14 |
| 地形地貌 | 20 |
| 气候气象 | 22 |
| 水文 | 14 |
| 海洋 | 16 |
| 土壤 | 8 |
| 植被生态 | 11 |
| 冰冻圈 | 7 |
| 自然灾害 | 10 |
| 资源环境 | 12 |

**人文地理（132）**

| 子类 | 条数 |
|---|---:|
| 人口 | 11 |
| 聚落城市 | 16 |
| 农业 | 11 |
| 工业 | 9 |
| 交通 | 13 |
| 商业服务 | 7 |
| 旅游 | 8 |
| 文化 | 8 |
| 政治 | 10 |
| 社会 | 10 |
| 历史地理 | 7 |
| 行为感知 | 4 |
| 规划区域 | 12 |
| 新兴人文 | 6 |

**技术形式（51）**

| 子类 | 条数 |
|---|---:|
| 地图类型与投影 | 14 |
| 统计制图 | 12 |
| 遥感与测绘 | 10 |
| 三维与新兴 | 8 |
| 专用地图 | 7 |

**综合（20）**

| 子类 | 条数 |
|---|---:|
| 世界与全球 | 7 |
| 中国与区域 | 7 |
| 图集与教学 | 6 |

每个子类 ≥4 条（最少的“行为感知”为 4 条）。

## 三、tier 分布

| tier | 含义 | 条数 |
|---|---|---:|
| tier 1 | 高频核心 | 35 |
| tier 2 | 常用进阶 | 149 |
| tier 3 | 专业延伸 | 153 |

tier 1 为 35 条，在 30–38 范围内；tier 2 为 149 条，在约 100–150 范围内；tier 3 为其余 153 条。

tier 1 共 35 条：地质图、板块构造图、地震带图、火山分布图、等高线地形图、地形剖面图、分层设色地形图、世界地形图、中国地形图、气候类型图、世界气候类型图、气温分布图、等温线图、降水量分布图、等压线图、季风图、气压带风带图、天气图、水系图、流域图、洋流图、自然带图、土地利用图、土地覆被图、人口密度图、人口金字塔、城市功能区图、夜间灯光图、农业地域类型图、工业分布图、交通分布图、GIS 图层、遥感影像、世界政区图、中国政区图。

spec 点名的 30 条全部在列；额外 5 条（地质图、等温线图、等压线图、天气图、土地覆被图）属高中/通识高频，补入 tier 1。

## 四、自检情况

### 1. 无法执行的自动校验（环境限制）

本会话运行在 Android 上的 Ubuntu proot 环境，以下途径全部不可用，故 **Node 自动校验未能在本会话执行**：

- `bash`：`sandbox mode "workspace-write" is requested but no sandbox backend is usable on this host`，且本会话审批被禁用，无法申请 `danger-full-access`；
- 持久终端：子代理不允许打开终端（`Subagents cannot open terminals ...`）；
- 浏览器（ego_*）：Chrome 未在 20 秒内暴露 DevTools 端口；
- 任务要求使用的 `mcp__phone__android_shell` 也不在本会话可用工具列表中。

请 lead 合并草稿后在可执行环境运行下面命令复核（将草稿代码块内容写入临时 JS 文件）：

```bash
cd /path/to/geo-atlas
node -e '
global.window={};
eval(require("fs").readFileSync("data/catalog.js","utf8"));
const C=window.GEO_CATALOG, items=C.items;
const bad=[], ids=new Set(), names=new Set();
const SUBS={"自然地理":["地质地球","地形地貌","气候气象","水文","海洋","土壤","植被生态","冰冻圈","自然灾害","资源环境"],"人文地理":["人口","聚落城市","农业","工业","交通","商业服务","旅游","文化","政治","社会","历史地理","行为感知","规划区域","新兴人文"],"技术形式":["地图类型与投影","统计制图","遥感与测绘","三维与新兴","专用地图"],"综合":["世界与全球","中国与区域","图集与教学"]};
const ORD=["背景","市","镇","村","块"];
for(const it of items){
  if(ids.has(it.id)) bad.push("duplicate id "+it.id); ids.add(it.id);
  if(names.has(it.name)) bad.push("duplicate name "+it.name); names.add(it.name);
  if(!(it.cat in SUBS)||!SUBS[it.cat].includes(it.sub)) bad.push("bad cat/sub "+it.id);
  if(![1,2,3].includes(it.tier)) bad.push("bad tier "+it.id);
  if(!Array.isArray(it.levels)||!it.levels.length||it.levels.some((l,i)=>ORD.indexOf(l)!==i)) bad.push("bad levels "+it.id);
  if(!Array.isArray(it.sources)||it.sources.length<1||it.sources.length>3) bad.push("bad sources "+it.id);
  if(it.live!==null) bad.push("live not null "+it.id);
}
const cnt=(k)=>{const m={};for(const it of items){const v=it[k];m[v]=(m[v]||0)+1;}return m;};
console.log("total",C.meta.total,"items",items.length,"match",C.meta.total===items.length);
console.log("cats",cnt("cat")); console.log("tiers",cnt("tier"));
console.log("subs",cnt("sub"));
console.log("problems",bad.length,bad.slice(0,20));
'
```

### 2. 已做的静态核对（基于 grep 与逐块编制统计）

- 条目数：各块追加的条数与 337 一致；`meta.total: 337` 与标题统计一致。
- tier 分布：`grep "tier: 1,"` 命中 35 条、`grep "tier: 2,"` 命中 149 条，tier 3 按总数推算 153 条（tier1+tier2 已占 184，剩余 153；与逐块设计一致）。
- 子类：按编制时的分块计数，32 个子类数量见上表，全部 ≥4。
- 命名唯一性：通读并抽查发现一处重复——人文地理·交通 `aviation-map` 与技术形式·专用地图 `aeronautical-chart` 原名均为“航空图”；已将前者改名为“航空运输图”（en: Air transport map），语义区分航线网络与航空图（aeronautical chart）。
- 语法细节：末条 `wall-map` 原带尾随逗号，已去除；字段按 contract 顺序书写，`live: null` 齐备，`levels` 按“背景→市→镇→村→块”顺序。
- **尚未程序化验证的项**：id 唯一性、每条的字段类型与括号闭合、`sources` 数量、`levels` 排列等，仅靠编写时逐条手写与抽查；请以上述 Node 命令为准。

## 五、取舍说明

1. **必须保留的“近义”条目**：`气候类型图` 与 `世界气候类型图`、`人口金字塔` 与统计类图表的分工，均因 spec 明确列入 tier 1 必须包含清单而分别保留；前者侧重通用气候分类表达，后者侧重全球尺度。
2. **合并的同义/近义地图**（只保留一条）：
   - “喀斯特地貌图”合并“岩溶地貌图”；
   - “城市热岛图”只留一条，未再单列“城市热岛效应分布图”；
   - “实景地图”并入“街景图”；“基层治理网格图”并入“社区图”；“选区图”并入“选举图”；
   - “人口年龄性别图”由“人口金字塔”“人口年龄结构图”（不同表达）承担，未另设同义条目；
   - “地貌类型图”与“地貌区划图”分列（类型表达 vs 区划表达），未合并；通用“地形剖面图”不重复收“剖面图”。
3. **不同用途而并存的“旅游”相关图**：`旅游图`（游客导览用图，技术形式·专用地图）、`旅游景区分布图`、`旅游资源图`、`旅游线路图` 用途不同，分别收录。
4. **未单独收录及原因**（控制在 340 上限内、相对低频或已并入相邻条目）：赤潮图、海水密度图、海浪图、结冰期图、沙尘暴路径图、热浪图、地震小区划图、地应力图、工程地质图、地质剖面图、统计区划图、地下水资源图、实时路况图等。其余如“航空图”与“航空运输图”已改名区分而非删除。
5. **动态/实时类**：目录收录的是地图**类型**，实时路况、实时监测等动态服务未单列（`live: null` 留待 lead 后续关联）。
6. **“地图类型与投影”与“统计制图”**：把普通地图/专题地图/投影/经纬网/分幅/电子地图/交互地图等放在技术形式；分级统计图、点值图、等值线图、热力图、变形地图等放统计制图；“地形剖面图”按 spec 点名归自然地理·地形地貌。

## 六、文件与后续

- `docs/catalog-draft.md`：完整 337 条，可直接抽取 ```js 代码块替换 `data/catalog.js`。
- `data/catalog.js`：目录组早期版本（56 条自然地理，meta.total 现为 335 的临时占位，`// __MORE__` 仍在），**未再按 lead 指示修改**。
- 待 lead 完成：合并草稿 → 将草稿数据写入 `data/catalog.js` → 运行 Node 自检并按结果同步本报告（如有）。因本会话无法执行 shell，Node 自检结论需以 lead 复核为准。
