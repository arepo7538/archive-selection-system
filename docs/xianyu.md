# 闲鱼监控与跨站比价

[打开监控台](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=watch) · [跨站比价](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=shops)

## 首次使用

1. 用平常登录闲鱼的桌面 Chrome 打开 `chrome://extensions`。已有「Archive · 闲鱼比价」时点重新加载，确认版本为 **2.0.1**。首次使用请开启开发者模式，选择「加载已解压的扩展程序」，指向 [studio/xianyu_extension](../studio/xianyu_extension) 整个目录。代码更新后重载扩展并刷新看板。[Chrome 加载说明](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)
2. 在同一个 Chrome 用户配置里登录[闲鱼](https://www.goofish.com/)。打开监控台，点击「测试通知」核对本机是否收到。Mac 需要允许 Chrome 显示通知，系统专注模式可能隐藏横幅。
3. 展开「监控词与提醒条件」调整预算、价差和监控词。点击「开启监控」立即检查第一组。之后可以关掉看板，电脑需保持唤醒且 Chrome 运行。检查时间可能因浏览器调度而延迟。[Chrome 闹钟](https://developer.chrome.com/docs/extensions/reference/api/alarms) · [桌面通知](https://developer.chrome.com/docs/extensions/reference/api/notifications)
4. 进入单品估价或在卡片展开「款式笔记与成交明细」，点「监控此款」加入简短监控词。点击扩展图标回到看板，在扩展选项也能直接打开本地面板。

个人结果只在已安装该扩展的 Chrome 配置中展示。手机、内置浏览器及未启用扩展的电脑无法读取本机监控。登录、验证码或页面解析异常会暂停定时任务，保留已有记录。请在正常闲鱼网页自行处理，再回看板点「恢复监控」。没有绕过验证、自动私聊或下单功能。

## 监控与提醒

初始关注 Helmut Lang Astro、Raf Simons AW03、Margiela 5 Zip、Vetements Bomber、Balenciaga 牛仔夹克、Undercover Paper Doll。最多 12 组。默认每 10 分钟轮一组，6 组约一小时一轮。单次只读取搜索页正常显示的前 36 条可识别挂牌，未覆盖全站。可手动检查某组或暂停。

- 先建立每组价格基准。首次出现指本机在该组已建立基准后第一次看到该挂牌，不保证是真实上架时间。价格低于同一 ID 的上次挂价记为降价。消失不推断售出，已知历史降价可以跨查询识别。
- 把商品标题中的品牌、货号、款式系列、季节、品类、颜色、材质与细节同 Grailed 在售索引匹配。区分 Raf Simons Closer 的 Blue Monday、Dazzle Ships 等图案，以及 Balenciaga 的涂鸦、胶带字母等版本。明确冲突的材质或图案会排除。优先证据充分、版本一致的候选，同等证据取较低挂价。过滤求购、仿品、订金及异常占位价。相同图片、标题或型号均不能证明真伪。
- 公共行情下载失败时会尝试 GitHub 备用接口。两个接口都不可用时，最多沿用本次浏览器会话中 30 分钟内下载的行情，并在看板显示缓存时间。仍按原采集时间检查报价和汇率。缺少有效行情时保留变价记录，24 小时内再次观察到同一挂价时补查。
- 提醒需要匹配货号或足够的款式细节、至少 8 笔且质量达到可比要求的成交、6 小时内海外挂价和不超过 7 天的有效汇率。存在尺码冲突、风险词或异常低价时暂缓。默认闲鱼挂价需比 Grailed 挂价和同类成交估价两者中更低的价格至少便宜 20%，且不超过自设预算。默认预算为 0，表示不设上限。均未含运税。
- 一轮多件符合条件时合并为一条桌面通知。单件可点通知查看闲鱼，合集打开看板。同一挂牌再次提醒需低于上次提醒价格，且间隔一天或再降至少 5%。单纯改阈值不重发历史通知。已提交给 Chrome 不等于系统已展示。
- 定时监控保留近 90 天最多 1,200 件，单件最多 40 个价格节点，事件最多 300 条。只在此 Chrome 扩展的本地存储中保存，停止追踪仍保留历史，卸载扩展会移除这些记录。刷新页面后仍可查看。行情任务只发布 Grailed 公共字段与汇率到 [watch.json](https://raw.githubusercontent.com/arepo7538/archive-selection-system/market-data/watch.json)，本机读取该索引并在本地比较。闲鱼数据不会提交给仓库、模型或 Streamlit 服务端。
- 原来的「闲鱼找同款」仍可单查，「已留意」可逐批查询，每批最多 5 件。临时查价缓存 10 分钟，仅在当前标签页中复用。手动比价结果与监控历史分开。

## 与开源项目的接口

借鉴 [Usagi-org/ai-goofish-monitor](https://github.com/Usagi-org/ai-goofish-monitor) 的任务调度、价格快照和通知机制，使用本机 Chrome 完成持续监控。无需另部署它的爬虫和后台，也不读取它的登录文件。已有上游历史可从 [SQLite 快照结构](https://github.com/Usagi-org/ai-goofish-monitor/blob/e38aacf91557a7d3d90c48b78747c5c1e302387b/src/services/price_history_service.py) 只读导入。导入属于一次性基准，持续更新由本机扩展负责。

```sh
python3 -m studio.goofish /path/to/ai-goofish-monitor/data/app.sqlite3
```

导出最近 90 天内至多 6,000 条挂牌 ID、标题、价格和时间到 `data/goofish-history.json`。不含卖家或账号信息。无时区时间按上海时间解读，服务器使用 UTC 时请加 `--timezone UTC`。已存在文件不会覆盖，可指定 `--out data/another.json`。在本地扩展选项的「监控词与提醒条件」中选择该 JSON。历史导入不会触发上新推送。请勿上传个人快照到公共仓库。

## 开发验证

```sh
node --test tests/watch.test.mjs tests/xianyu.test.mjs
python3 -m unittest discover -s tests -p test_watch.py
python3 tests/watch_browser.py
python3 tests/xianyu_browser.py
```

两个浏览器测试需要 Playwright 和 Chromium，可用 `ARCHIVE_CHROMIUM` 指定已安装的测试程序。测试只使用临时用户目录、本机模拟页面和模拟通知接收器。实际登录、页面兼容与系统通知需在使用的 Chrome 上核验。
