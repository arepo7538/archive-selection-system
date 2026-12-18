# 在 Chrome 里对比闲鱼和 Grailed

打开 [跨站选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=shops)，选一条 Grailed 挂牌，点「闲鱼找同款」。扩展只在点击后打开闲鱼搜索页，读取页面上已经显示的商品卡。可以直接点候选回闲鱼核对。

## 首次启用

1. 在电脑上的 Chrome 打开 `chrome://extensions`。使用平常登录闲鱼的浏览器个人资料。
2. 打开开发者模式，点「加载已解压的扩展程序」，选择项目中的 [studio/xianyu_extension](../studio/xianyu_extension) 整个目录。目录中包含 manifest.json。可参考 [Chrome 本地扩展安装说明](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)。这是项目提供的本地扩展，尚未在商店上架。
3. 在同一个 Chrome 个人资料里登录 [闲鱼](https://www.goofish.com/)，刷新看板。点击扩展图标也能打开看板。不同浏览器中的留意记录彼此独立。

要更新扩展，在 Chrome 扩展管理页点该扩展的重新加载，再刷新看板。移除或停用扩展后仍可手动输入价格。

## 查询与判断

- [选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/)的每件衣服都能单查。「已留意」可批量查当前显示的前 5 件未查商品。点击停止会在当前单品结束后暂停。点击下一批可继续。需要登录或验证时会暂停，请亲自在闲鱼完成，再回来看板重新点击。
- 在跨站选品和名人上身详情中，先选择要对照的具体商品，再点击查询。切换商品会清除上件的价差。近 10 分钟同一关键词的结果可以复用，每件商品仍会重新匹配。单件可重新查询。
- 每次只读一个正常搜索页，至多 36 条可识别的挂牌。按品牌、货号、款名、季节和服装细节筛选，排除明确的仿款、服务帖、求购、已售和部分占位价。优先展示匹配依据更充分的前 5 条。中文别称、缺失的年份和不完整的标题都可能导致漏匹配。不会单凭价格低判定值得买。
- 价差按闲鱼挂价减去选中商品折算的人民币金额计算，百分比以对照商品折算金额为基准。未包含运费、税费和平台费用。候选仍需核对原图、货号、成色和尺码。挂牌不计入成交预测。
- 浏览器扩展仅作用于本项目的 Streamlit 看板及闲鱼搜索页。搜索词发给闲鱼，商品缩略图来自闲鱼的图片服务。结果保留在当前看板标签页的内存中，刷新页面即清空。不会上传至 Streamlit、GitHub 或共享数据库，不需要 Cookie、密码、浏览历史或账号管理权限。没有后台轮询、自动发消息或交易。
- 如果页面提示限制访问或无法解析价格，扩展会停止。可按提示打开原站核对，也可用手动比价。ChatGPT 内置浏览器及手机网页保留手动比价入口。

## 开发验证

运行 `node --test tests/xianyu.test.mjs` 检查价格解析与匹配规则。安装 Playwright 和对应 Chromium 后，运行 `python tests/xianyu_browser.py`。集成测试使用一次性浏览器目录和本地模拟搜索页，不需要账号。可用环境变量 `ARCHIVE_CHROMIUM` 指定已安装的 Chromium 测试程序。
