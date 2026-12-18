# 潮流信息来源与开源工具

## 从报道回到单品

「名人上身」只收录能点开出处的造型。卡片从媒体原站载入照片，点「原图」查看未裁切的媒体版本，点署名查看照片来源。造型报道与图片来自不同刊物时分别给出链接。早期 MV 画质受公开剧照分辨率限制。例如 [The Fashion Law 对《RAF》的服装梳理](https://www.thefashionlaw.com/the-raf-simons-archive-takes-center-stage-in-new-aap-video/) 将 A$AP Rocky 的宽松蓝色针织归为 Raf Simons AW04。看板可以据此筛出同品牌针织；挂牌还要逐一核对季节、颜色、织纹和版本。另一个边界例子是 [Frank Ocean 的 Met Gala 外套](https://www.highsnobiety.com/p/frank-ocean-met-gala-prada-jacket-buy/)，来源指向 Prada，不能因为设计师履历把它记进 Raf Simons 同名主线。

[造型采集器](../studio/outfits.py) 每 6 小时检查 [WHAT’S ON THE STAR](https://whatsonthestar.com/) 最新造型和 [Vogue 穿搭专栏](https://www.vogue.com/article/best-celebrity-outfits)。前者根据造型页标注列出商品，部分商品需在详情页继续点击购买。后者的编辑搭配清单统一标为相似款，使用专栏日期。重复图片保留最早收录的来源日期。两路各保留最多 42 张近期照片的公开链接和产品元数据。另有[近期人工核对](../studio/look_edits.json)和经典档案。只有近 90 天的日期可进入近期列表。采集失败保留上次成功的时间和数据。

[关联挂牌](../studio/look_market.py) 约每小时检查一次，按卖家品牌、款名和排除词筛选，列出至多四条候选。标题相符也需核对版本。对可比较的系列，近两年匹配的去重成交至少五笔才展示中位数。只有较具体的款式且成交绝对中位差不超过中位数的 35% 才根据最低候选与中位数的差额给出议价或考虑购买的建议。这个参考和选品页的同类预测分开计算。

「潮流资讯」侧重发现。标题提到品牌只说明存在报道，搜索引擎可能重复收录，联名和副线也可能混入。7 天提及数为看板订阅样本中的去重标题数，受语言、查询词与更新频率影响。近 30 天最多保留 300 条。穿搭线索与品牌销量、明星偏好、未来涨幅分开判断。来源和选择逻辑见 [press.py](../studio/press.py)，人工核对的档案见 [style_sources.json](../studio/style_sources.json)。

## 在 Grailed 之外找货和比价

[跨站选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=shops) 单独标出参考记录的收录日期和接口查询时间。Grailed 沿用选品页的采集结果。闲鱼支持[本机 Chrome 扩展](xianyu.md)按需读取可见商品卡并对比单件人民币价格，未安装时可手动填价。eBay 与日本乐天可分别启用，详见[账号申请与接入指南](marketplace-setup.md)。

- **日本中古店** 可以从 [乐天的 Raf Simons 二手针织检索](https://search.rakuten.co.jp/search/mall/raf%2Bsimons/502534/?used=1) 对比 2nd STREET、RAGTAG 等店铺的报价。商品卡用日语品类词搜索，需自行核对年代和状态。[Rakuten Web Service Ruby SDK](https://github.com/rakuten-ws/rws-ruby-sdk) 提供检索样例。项目直接从 Python 调用 REST 查询。启用前按 [乐天商品搜索接口文档](https://webservice.rakuten.co.jp/documentation/ichiba-item-search) 配置应用 ID 和访问密钥，项目使用 2026-07-01 版。接口不涵盖 C2C 拍卖，缺货也不能算成交。
- **eBay** 商品卡提供在售和已售筛选外链。议价成交的实际金额可能无法从结果页核实。[eBay 的 Python OAuth 客户端](https://github.com/eBay/ebay-oauth-python-client) 可用于获取访问令牌，[Browse API](https://developer.ebay.com/develop/api/buy/browse_api) 可检索商品。看板支持 OAuth 客户端凭据授权和美国站二手一口价搜索。正式站需获 Browse API 生产访问权限。
- **趋势报告** [eBay Watchlist 2026 秋冬报告](https://pages.ebay.com/ebay-watchlist-trend-report/) 有两条和选品相关的线索。1997 年 Raf Simons 连帽飞行夹克的高价成交属于罕见个案。Demna 时期 Balenciaga 的全球挂牌量同比增加 204% 描述供给变化。两条均按报告期手工收录在 [market_reports.json](../studio/market_reports.json)，不参与近期标题计数或价格预测。

## 调研结论

| 项目 | 适合解决的问题 | 选用情况 |
|---|---|---|
| [feedparser](https://github.com/kurtmckee/feedparser) | 一套接口读取 RSS 和 Atom 的来源、日期、标题、链接 | 已接入后台采集。定向抓取公开订阅，跳过没有日期或无效链接的记录 |
| [GNews](https://github.com/ranahaani/GNews) | 用关键词和时间窗寻找媒体报道 | 已接入 Archive 穿搭专题，最多取 25 条候选。失败时改读同关键词的 Google News RSS |
| [RSSHub](https://github.com/DIYgod/RSSHub) | 把有支持路由的站点变成订阅源 | 已接入 [FashionNetwork 头条路由](https://github.com/DIYgod/RSSHub/blob/master/lib/routes/fashionnetwork/headline.ts)，服务不可用时按域名检索并标注备用源 |
| [FashionCLIP](https://github.com/patrickjohncyh/fashion-clip) | 按图文语义匹配相近服饰 | 已接入商品找相似、浏览器以图检索和个人推荐。图像相似不能证明同款或真伪 |
| [Fashionpedia](https://github.com/cvdfoundation/fashionpedia) | 统一衣领、袖型、口袋等属性标注 | 依据 [2020 属性表](https://s3.amazonaws.com/ifashionist-dataset/annotations/attributes_val2020.json) 选取 36 个 ID，在商品标题中匹配。没有训练或运行图像分割模型 |
| [pytrends](https://github.com/GeneralMills/pytrends) | 旧分析流程的 Google Trends 搜索热度 | 原仓库已于 2025-04-17 归档。保留历史入口，新增采集不依赖它 |

## 更新和使用范围

媒体直接订阅包括 [Hypebeast Fashion](https://hypebeast.com/fashion/feed)、[Highsnobiety](https://www.highsnobiety.com/feeds/rss)、[Fashionista](https://fashionista.com/.rss/full/)、[GQ](https://www.gq.com/feed/rss)、[GQ UK](https://www.gq-magazine.co.uk/feed/rss)、[Vogue](https://www.vogue.com/feed/rss)、[Vogue UK](https://www.vogue.co.uk/feed/rss)。Google News 另外按设计师、街头时装、穿搭三种主题搜索。某路不可用时保留时间窗内的旧标题，不保存文章正文、名人照片或付费内容。发行方可能要求登录或订阅。

定时采集采用 [GitHub Actions 调度](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)，浏览器端使用 [Streamlit 定期重跑](https://docs.streamlit.io/develop/api-reference/execution-flow/st.fragment)。两者分别负责生成公开数据和读取最近快照。GitHub 调度在繁忙时段可能推迟，公开仓库长期无活动时可能停用。

## 推荐结果的含义

后台与浏览器共用 [ff13/fashion-clip](https://huggingface.co/ff13/fashion-clip) 的视觉编码器，使用固定版本和 SHA-256 校验，输出 512 维。公开索引只保留主图地址摘要和压缩后的特征。选图时不上传用户照片。视觉检索通过余弦相似度排序，同一张主图只保留一条结果。筛选到缺少可比成交的款式时，保留缺少预测的说明。

「猜你喜欢」使用与最接近的留意款的余弦相似度，减去与最接近的跳过款相似度的 22%，两项相似度均最低取 0。可考虑购买的挂牌再加 0.025，近七天品牌提及每条加 0.002，最多加 0.01。这些是初始排序参数，未做用户行为回测。平台报价只用于并列对比，参考图和资讯不进入价格模型。
