# 潮流信息来源与开源工具

## 从报道回到单品

「名人上身」只收录能点开出处的造型。例如 [The Fashion Law 对《RAF》的服装梳理](https://www.thefashionlaw.com/the-raf-simons-archive-takes-center-stage-in-new-aap-video/) 将 A$AP Rocky 的宽松蓝色针织归为 Raf Simons AW04。看板可以据此筛出同品牌针织；挂牌还要逐一核对季节、颜色、织纹和版本。另一个边界例子是 [Frank Ocean 的 Met Gala 外套](https://www.highsnobiety.com/p/frank-ocean-met-gala-prada-jacket-buy/)，来源指向 Prada，不能因为设计师履历把它记进 Raf Simons 同名主线。

「潮流资讯」侧重发现。标题提到品牌只说明存在报道，搜索引擎可能重复收录，联名和副线也可能混入。7 天提及数为看板订阅样本中的去重标题数，受语言、查询词与更新频率影响。近 30 天最多保留 200 条。穿搭线索与品牌销量、明星偏好、未来涨幅分开判断。来源和选择逻辑见 [press.py](../studio/press.py)，人工核对的档案见 [style_sources.json](../studio/style_sources.json)。

## 调研结论

| 项目 | 适合解决的问题 | 选用情况 |
|---|---|---|
| [feedparser](https://github.com/kurtmckee/feedparser) | 一套接口读取 RSS 和 Atom 的来源、日期、标题、链接 | 已接入后台采集。定向抓取公开订阅，跳过没有日期或无效链接的记录 |
| [GNews](https://github.com/ranahaani/GNews) | 用关键词和时间窗寻找媒体报道 | 可用于扩大新闻搜索。当前直接读取 Google News RSS，不重复安装另一层搜索客户端 |
| [RSSHub](https://github.com/DIYgod/RSSHub) | 把有支持路由的站点变成订阅源 | 作为扩展选项。当前优先媒体自己提供的订阅，避免新增公共实例依赖 |
| [FashionCLIP](https://github.com/patrickjohncyh/fashion-clip) | 按图文语义匹配相近服饰 | 可用于后续轮廓检索。未加载权重，图像相似不能证明同款或真伪 |
| [Fashionpedia](https://github.com/cvdfoundation/fashionpedia) | 统一衣领、袖型、口袋等属性标注 | 可作为后续实拍标签的参考。数据集本身不提供实时趋势 |
| [pytrends](https://github.com/GeneralMills/pytrends) | 旧分析流程的 Google Trends 搜索热度 | 原仓库已于 2025-04-17 归档。保留历史入口，新增采集不依赖它 |

## 更新和使用范围

媒体直接订阅包括 [Hypebeast Fashion](https://hypebeast.com/fashion/feed)、[Highsnobiety](https://www.highsnobiety.com/feeds/rss)、[Fashionista](https://fashionista.com/.rss/full/)、[GQ](https://www.gq.com/feed/rss)、[GQ UK](https://www.gq-magazine.co.uk/feed/rss)、[Vogue](https://www.vogue.com/feed/rss)、[Vogue UK](https://www.vogue.co.uk/feed/rss)。Google News 另外按设计师、街头时装、穿搭三种主题搜索。某路不可用时保留时间窗内的旧标题，不复制文章正文、名人照片或付费内容。发行方可能要求登录或订阅。

定时采集采用 [GitHub Actions 调度](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)，浏览器端使用 [Streamlit 定期重跑](https://docs.streamlit.io/develop/api-reference/execution-flow/st.fragment)。两者分别负责生成公开数据和读取最近快照。GitHub 调度在繁忙时段可能推迟，公开仓库长期无活动时可能停用。
