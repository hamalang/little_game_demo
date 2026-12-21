# 游研：休闲游戏市场观察

记录美国 App Store、Google Play 与 Steam 休闲游戏样本，分析玩法结构和公开玩家评价，并提供可游玩的原创浏览器原型。研究与应用界面使用中文。

线上报告：[hamalang.github.io/little_game_demo](https://hamalang.github.io/little_game_demo/)

## 项目结构

- research/cohort.json 和 research/markets.json 保存三市场各 20 款固定样本、榜单位置、来源和筛选规则。
- research/games/<market>/<slug>.json 保存单款玩法分析、玩家评价样本、评分快照和图片出处。
- data/catalog.json 与 data/reports/ 是应用读取的目录和按日归档报告。
- src/app.js、index.html、styles.css 构成无依赖静态报告应用。
- demo/<concept>/ 保存独立可玩的原型；demo/index.json 列出类型、参考游戏和入口。

## 本地运行与验证

无需安装前端依赖。运行目录构建后启动静态服务器：

~~~sh
python3 scripts/build_catalog.py --require-complete
python3 -m http.server 4173
~~~

浏览 http://localhost:4173。研究图像保留商店来源与署名；评价样本带日期、入口和抽样限制。运行 python3 scripts/enrich_images.py --write --require-all 可补查商店素材。每日报告可用 python3 scripts/update_daily.py --dry-run 预览，或去掉 --dry-run 写入 data/reports/YYYY-MM-DD.json。

## 日更与发布

GitHub Actions 每天 08:00 UTC 回查 Apple 与 Google 榜单排名，读取 Steam 当前在线人数，生成完整 60 款队列的当日报告，并部署静态站点到 GitHub Pages。报告记录名次变化和研究覆盖；游戏级分析与评价主题保留各自的采集日期，只有重新核查后才应更新，不把日排名误写成每日深度复测。

## 原型与贡献

报告展示五个高覆盖原型方向，每个方向配两款原创小游戏。玩法受参考作品的高层循环启发，名称、内容和素材均为原创。新增分析时沿用 cohort 的 ID、榜位、标题和商店链接，标注事实来源与日期，并把设计判断与已观察事实分开。提交前运行目录完整性检查和 git diff --check；原型 JavaScript 可用 node --check demo/<concept>/game.js 检查。
