# 在看板里查看 eBay 与日本乐天的挂价

[打开跨站选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=shops) · [返回项目首页](../README.md)

两站可以分开开通。建议先申请日本乐天。账号注册、身份验证、条款和用途声明需要申请人本人核实。以下文案按当前公开看板的实际功能起草，流量和业务信息请按实际情况填写。

| 表单字段 | 当前看板 |
| --- | --- |
| 应用名 | `Archive Selection System` |
| 类型 | Web 应用，公开访问 |
| 应用 URL | `https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/` |
| 网站域名 | `archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app` |
| 数据流 | 访客选择品牌和品类 → Streamlit 服务端请求官方搜索接口 → 展示图片、名称、原币挂价和原站链接 → 访客前往原站核对与购买 |

## 1　日本乐天

1. 从 [Rakuten Web Service](https://webservice.rakuten.co.jp/) 登录日本乐天会员账号，没有账号就先注册。选择「新規アプリ登録」或「アプリ登録」。[官方使用指南](https://webservice.rakuten.co.jp/guide)列出了必填项。
2. 按上表填写应用和允许的网站。用途可以参考下方日文。如果要求选范围，请选择 [楽天市場商品検索 API](https://webservice.rakuten.co.jp/documentation/ichiba-item-search)。预计 QPS 指每秒请求数，同一品牌和品类的成功搜索会缓存 15 分钟。每次未命中的查询向乐天发送一次请求。
3. 在同一应用中获取 **アプリID / App ID** 与 **アクセスキー / Access Key**。Affiliate ID 不能代替这两个值。看板使用 2026-07-01 版商品搜索接口，并在接口结果旁显示[乐天来源标识](https://webservice.rakuten.co.jp/guide/credit)。

> 中古デザイナーズ衣料を比較する公開の選品サイトです。楽天市場の商品名、画像、価格、販売店名と商品ページへのリンクを表示し、購入は楽天市場で行います。

## 2　eBay 美国站

1. 准备 eBay 会员账号，用工作邮箱[注册开发者账号](https://developer.ebay.com/signin?tab=register)，完成邮件验证和审核。参见[官方入门指南](https://developer.ebay.com/develop/guides/sell/get-started-with-ebay-apis)。
2. 在 [Application Keys](https://developer.ebay.com/my/keys) 创建应用。正式站使用 **Production** 组的 **App ID (Client ID)** 和 **Cert ID (Client Secret)**。按后台要求处理账号删除通知或符合条件的豁免。Dev ID 和个人 User Token 均不需要填入看板。
3. [Buy API 生产权限](https://www.developer.ebay.com/api-docs/buy/buy-requirements.html) 单独审核。依官方流程申请 [eBay Partner Network](https://partnernetwork.ebay.com/)，提交 [Buy API Application](https://partnernetwork.ebay.com/page/developer-questionnaire)。回覆确认邮件时附上跨站选品界面截图和上表的数据流，说明哪些是收录记录、哪些将来自 Browse API。获 EPN 批准后向 eBay Developer Support 提交工单，主题按要求填写 `Buy API Production Access (eBay user ID)`，附上 EPN 注册账号、批准邮件和沙盒测试说明。实际资格及合同要求以 eBay 审核为准。

可按实际情况调整英文用途说明。

> Archive Selection System is a public, read-only dashboard for comparing pre-owned designer clothing across marketplaces. Visitors choose a brand and an optional category. Our server uses the eBay Browse API to retrieve fixed-price US listings and displays the title, photo, asking price, condition and link to eBay. Visitors complete any purchase on eBay. The dashboard does not place orders, access buyer accounts or treat asking prices as verified sales.

需要沙盒演示时，在**独立测试部署**的 Secrets 顶层设置 `EBAY_ENVIRONMENT = "sandbox"`，配合同一应用 Sandbox 组的两项凭据。打开跨站选品，选品牌，点击「查询在售」。有匹配商品时会标注「沙盒测试价」。测试库可能没有这些品牌。正式站省略此开关，只使用已获批的 Production 凭据。

## 3　把密钥放进 Streamlit

在 [Streamlit My apps](https://share.streamlit.io/) 选择本项目的 **Settings → Secrets**。[官方设置说明](https://docs.streamlit.io/deploy/streamlit-community-cloud/manage-your-app/app-settings)中有界面截图。

保留已有内容。将已经申请到的那一对放在任何 `[分组]` 之前，填好引号里的值再保存。每个变量只定义一次。两组可以分别保存，留空的一组不会发请求。

```toml
RAKUTEN_APP_ID = ""
RAKUTEN_ACCESS_KEY = ""
EBAY_CLIENT_ID = ""
EBAY_CLIENT_SECRET = ""
```

请勿把值发进聊天、截图、GitHub、工作流或前端代码。仅在自己电脑运行时，可以写入仓库已忽略的 `.streamlit/secrets.toml` 并重启 Streamlit。迁移域名后，更新乐天登记的网站及 `RAKUTEN_SITE_ORIGIN`，填写包含 `https://` 的实际站点来源。

## 4　验收

重新打开[跨站选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=shops)。启用后默认查 Raf Simons，选择其他品牌或品类后可点「查询在售」。平台筛选只改变显示范围。也可以从原来的单品卡展开「跨平台查同类」。

| 看板提示 | 含义和处理 |
| --- | --- |
| 未连接 API | 尚未提供该站完整密钥对，或打开了离线 HTML |
| 接口返回 + 时间 | 成功取得接口结果。按平台、品牌和品类缓存 15 分钟，每次最多展示 12 件。时间为北京时间 |
| 暂无匹配商品 | 可尝试放宽品类。外站可能使用不同的品牌拼写 |
| 密钥未通过验证 / 请核对生产权限和允许的网站 | 检查是否同一应用的密钥对、eBay 生产权限及乐天允许域名 |
| 平台限流或查询失败 | 稍后重试。另一个平台仍可用 |
| 参考记录 | 收录当日的公开挂价。即使接口未连接也能看，库存和最新价格请以原站为准 |

美元和日元保留原价，旁边的「≈ ¥」为人民币估算。汇率日期与商品收录日期分开显示。运费、税费和实际换汇成本另计。跨站商品可能是不同年份、尺码或成色。外站挂价不会写入 Grailed 成交预测或作为已售证据。
