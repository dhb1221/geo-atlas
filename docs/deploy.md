# 部署到 GitHub Pages

> 发布状态：**已上线（2026-12-19）**。用户本地预览后明确同意上传；仓库 <https://github.com/dhb1221/geo-atlas>（public，`main` 根目录发布），站点 <https://dhb1221.github.io/geo-atlas/>，Pages API 状态 `built`。以下保留完整流程与复核命令，供后续更新使用。

## 0. 目标形态

- 纯静态站点，无构建步骤；`index.html` 在仓库根目录即可发布。
- 实际仓库：**<https://github.com/dhb1221/geo-atlas>**（public，`main` 分支根目录发布）。
- 实际发布地址：**<https://dhb1221.github.io/geo-atlas/>**。
- 所有资源与数据都使用相对路径（如 `assets/app.js`、`data/catalog.js`），因此放在 Pages 的子路径下也能访问。
- GitHub Free 账号的 Pages 通常要求仓库公开（public）；若用私有仓库或自定义域名，先确认账号套餐与设置。

## 1. 必须先本地验收并取得上传同意（硬性流程）

1. 完成桌面端与手机视口的本地验收，尤其是手机端的地图面板、底部导航和图表布局。
2. 在项目根目录本地启动预览：`python3 -m http.server 8000`，打开 `http://localhost:8000`。
3. 请用户在桌面与手机上查看四个视图（首页、地图目录、交互地图、城市气候），确认内容和交互符合预期。
4. 只有用户**明确表示同意上传**后，才能执行第 3 步及之后的建仓、推送操作。仅说“做好了”或未回复都不算同意。**先本地验收，用户同意后才上传 GitHub。**
5. 用户同意后，记录确认的仓库名、可见性（public/private）和账号；如用户要求先润色再传，先停下等待。

## 2. 上传前检查

- [x] 当前验收数字（第二轮，2026-12-19）：目录 446 条（自然 135、人文 239、技术 51、综合 21；tier 37/194/215；34 子类）；图层 4 底图 + 37 专题（22 GIBS + 15 世界银行）+ 1 USGS 要素；世界银行 217 国/15 指标；城市 35,906 行；国家边界 241 几何体 + 2 补充要素。
- [x] 已验证 `node scripts/validate_data.js`：PASS（ERROR 0 / WARN 1，仅 6 个国家 capital 为空）。
- [x] 已验证 `python3 scripts/verify_layers.py --json docs/layers-check.json`：EXIT 0（22/22 GIBS、World Bank 15 结构校验、bases 4/4、labels 1/1、features 1/1、domains 17/17；需联网）。发布前可再复跑并保存新日志。
- [x] 本地 HTTP 下桌面与手机视口已验收：四个视图可切换、控制台 0 报错（正常网络）；接口失败分支有可见提示，异常恢复路径已修复。第二轮桌面/手机回归通过，截图见 `screenshots/desktop-map-wb*.png`、`screenshots/mobile-map-wb*.png` 等。
- [x] 已确认无 token、密码、验证码；过程报告中的设备绝对路径已替换为 `/path/to/geo-atlas` 等占位符，仅保留通用 `/tmp` 临时文件引用。
- [x] 底图署名可见（4 个 Esri 底图及各自 contributor / 注记层）以及 NASA GIBS、NASA POWER、World Bank、GeoNames、USGS 等数据来源说明均在页面/文档中。
- [x] 已清理 `data/catalog2.js`、`docs/catalog-from-transcript.js`、`docs/.catalog-*.txt`、`scripts/__pycache__`；保留 `gibs.xml`、`gibs_ids.txt`、`scripts/layers_caps.txt`、`data/samples/` 作为校验/调研证据，不影响 `data/layers.js`、`data/catalog.js` 等运行时文件。
- [x] 项目级 LICENSE：当前暂未添加项目级 LICENSE，未编造；上传前请用户决定是否添加许可证，未确认前不添加。
- [x] 已在仓库根目录放空文件 `.nojekyll`（避免 GitHub Pages 的 Jekyll 处理）。
- [x] 2026-12-19：已取得用户“上传吧”的明确同意；清理 `scripts/__pycache__` 后初始化 Git（`main`）并提交 `c77aef0`（81 个文件）；创建 public 仓库、推送 `main`，并通过 API 启用 Pages（`main`、`/`）。

## 3. 在本地初始化 Git 并提交

在项目根目录（当前为“寰宇图志”文件夹；若整体移动，以实际文件夹为仓库根目录）执行：

```bash
git init -b main
git add .
git commit -m "初始提交：寰宇图志静态站点"
```

如首次使用 Git，先配置提交身份：

```bash
git config user.name "<你的名字>"
git config user.email "<你的邮箱>"
```

检查将要上传的文件：`git status`、`git ls-files`。不要提交本地缓存、临时文件或任何密钥。

## 4. 创建远程仓库并推送

方式一（网页）：在 GitHub 新建仓库 `geo-atlas`，**不要**勾选“Add a README”“Add .gitignore”等初始化选项（避免与本地历史冲突）。创建后复制仓库地址。

方式二（已安装并登录 GitHub CLI 时）：

```bash
gh repo create <用户名>/geo-atlas --public --source=. --remote=origin --push
```

方式一对应的本地命令：

```bash
git remote add origin https://github.com/<用户名>/geo-atlas.git
git push -u origin main
```

- 使用 HTTPS 时通过系统的凭据提示或 GitHub CLI 登录，不要把个人访问令牌写进 URL 或提交记录。
- 如需用 SSH，把地址换成 `git@github.com:<用户名>/geo-atlas.git`。
- 若推送时远端已有文件（例如误建了 README），先 `git pull --rebase origin main` 再推送，或删掉远程仓库重建。不要强推覆盖未知内容。

## 5. 开启 GitHub Pages

1. 打开仓库 → **Settings** → **Pages**。
2. **Build and deployment** → **Source** 选择 **Deploy from a branch**。
3. **Branch** 选择 `main`，目录选 **/(root)**，点击 **Save**。
4. 等待 Pages 构建完成（页面提示 "Your site is live at …"）。
5. 证书就绪后勾选 **Enforce HTTPS**。

## 6. 验证发布地址

**本次上线后的自动冒烟（2026-12-19）**：线上首页（446 / 37 / 217 与精选卡片）、`#/catalog` 首屏（24 张卡片、“共 446 张”）、`#/map?layer=wb-urban-share`（37 层、8 个分组、城镇化率画布）、`#/city` 城市索引（12 个快捷城市）均通过；无头 Chromium 控制台错误 0。以下为人工逐项复核清单，未勾选项不代表本次未做自动冒烟。

打开 `https://<用户名>.github.io/geo-atlas/`，逐项检查：

- [ ] 首页能显示目录统计（446 条）与精选卡片，CSS/JS 均 200（浏览器开发者工具 Network）。
- [ ] `#/catalog` 搜索、分类/子类/常见度/粒度筛选正常，手机宽度下可操作。
- [ ] `#/map` 有 4 个 Esri 底图（街道/卫星/地形/浅灰，浅灰含注记层）可切换；37 个专题图层（22 GIBS + 15 世界银行）+ 1 个 USGS 要素图层可加载，一次叠加一层；世界银行国家着色图层含 217 国/15 指标；国家边界含 241 几何体 + 2 补充要素；时间、不透明度、图例可用；底图署名显示。
- [ ] `#/city` 能从 35,906 行城市数据中搜到城市、画气候图、显示国家背景年指标，并显示“国家背景，不代表城市自身数据”的说明。
- [ ] 断网或外部接口失败时出现清晰错误提示，而不是空白或编造数据。
- [ ] 手机上底部导航、图层面板抽屉、图表不溢出。
- [ ] 页面标题/favicon 正常，无 404（尤其检查大小写：Pages 对路径大小写敏感）。

常见问题：

| 现象 | 检查 |
| --- | --- |
| 404 | 确认 Pages 分支/目录设置正确、仓库根目录有 `index.html`；刚保存等待 1–3 分钟并刷新 |
| 样式或脚本缺失 | 确认使用相对路径、文件名大小写一致、已提交 `vendor/`、`data/`、`assets/` |
| 地图瓦片空白 | 检查网络与浏览器控制台；确认第三方瓦片地址可访问；查看底图署名配置 |
| 城市页一直加载/报错 | 检查 NASA POWER 等接口的网络和 CORS；看界面错误提示 |
| 页面被 Jekyll 处理出错 | 添加空的 `.nojekyll` 后重推 |

## 7. 后续更新

修改文件后 `git add` → `git commit` → `git push`，Pages 会自动重建；稍等后在发布地址复核。若用户要求新的修改，仍需先预览确认，再决定是否上传/更新。

## 8. 回退

- 内容回退：`git revert <提交>` 后推送；或在仓库 Settings → Pages 中重新选择分支/目录。
- 不删除用户的 GitHub 仓库、Pages 设置或历史，除非用户明确要求。
