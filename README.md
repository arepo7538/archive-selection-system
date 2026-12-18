# Archive Selection System

[跨站选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=shops) · [以图找款](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=visual) · [打开实时选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/) · [查看名人上身](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=looks) · [浏览潮流资讯](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=press) · [查看采集运行记录](https://github.com/arepo7538/archive-selection-system/actions/workflows/market.yml)

从一件喜欢的衣服出发，对照已售记录、穿搭报道和自己的目标价。首页覆盖 Helmut Lang、Raf Simons、Maison Margiela、Undercover、Balenciaga 和 Vetements。早期 Raf Simons 筛选以同名主线为主。品牌、成色、季节均为卖家线索，未经独立鉴定。

## 以图找款与个人推荐

1. 在商品卡点「找相似款」即可搜索当前已建索引的挂牌，也可以从「以图找款」选择参考图。支持不超过 12 MB 的 JPG、PNG 或 WebP。模型取中心正方形，穿搭图建议先裁出目标衣物。
2. 搜索结果保留同类成交估价、回测、购买建议与降价。余弦相似度衡量图片特征接近程度，不能鉴定同款、年代或真伪。背景和拍摄角度会影响结果。用「全部细节」可按 [Fashionpedia](https://github.com/cvdfoundation/fashionpedia) 的属性筛选，标签只来自卖家标题。
3. 在当前浏览器留意至少一件已建索引的在售商品后，选品页会出现「猜你喜欢」。系统优先找接近已留意款的图片，降低接近已跳过款的排序，排除已操作和同图商品。可考虑购买与近期品牌报道只影响推荐顺序。

参考图在浏览器内通过 [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) 运行 [FashionCLIP 量化模型](https://huggingface.co/ff13/fashion-clip)，首次选择本地图片需联网加载约 89 MB 权重及推理组件。图片和查询特征不会上传或保存到偏好，清除参考或切换栏目可移除。直接使用商品卡找相似无需下载模型。

## 看板怎么用

- **人民币换算** 原币挂价后显示约合人民币，覆盖 Grailed、eBay 和日本乐天。成交区间、已售样本、建议出价、降价和目标价也显示折算值。输入和触发目标价仍用美元。
- **跨站选品** 并排查看 Grailed、eBay 美国站和日本乐天，点图卡直达原商品。Grailed 预览至多四件，保留预测、建议及查看全部入口。从选品卡进入时优先展示当前单品。可筛平台、品牌和品类。eBay 和日本乐天首期收录 7 件 Raf Simons、Helmut Lang 与 Maison Margiela 的公开挂牌，标明收录日期。库存和价格可能已变。授权后，接口报价和参考记录分开展示。
- **闲鱼比价** 在电脑 Chrome 中[启用本地扩展](docs/xianyu.md)，使用自己的闲鱼网页登录。选品卡、跨站选品及造型详情都能点击「闲鱼找同款」读取可见挂价、候选链接、匹配依据和人民币差额，「已留意」可一次查最多 5 件。登录验证或访问受限时暂停。结果仅在当前浏览器中使用。未加载扩展时可手动填价。
- **选品** 可按品牌、品类、季节和购买建议筛选。首批 27 件附实拍笔记。更新时只要挂牌 ID 或主图发生变化就不再套用原笔记。「24h 新发现」按系统首次观察时间计算，无法代表真实上架时间。「48h 降价」仅比较同一挂牌。
- **留意和跳过** 影响当前浏览器内同品牌、同品类的排序。在「已留意」中可设美元目标价或取消留意。跳过会隐藏挂牌，可在「已跳过」中放回待看。再次打开或页面更新时，关注动态显示达到目标、降价、已售或暂未搜到。记录保存在浏览器本地，无跨设备同步。没有后台推送、自动议价或交易。
- **名人上身** 默认看近 90 天，可筛近 30 天或仅看有来源标注同款的造型。另保留 8 组经典档案。按来源日期排序，拍摄时间可能更早。点照片查看完整构图、商品链接、原价、人民币估算和购买建议。媒体标注、版本待核和编辑推荐分别展示。
- **跨平台查同类** 在商品卡内按品牌和品类打开 eBay 在售、已售筛选或日本乐天中古搜索。点击「同类造型」「品牌资讯」可回查相关报道。潮流资讯页还附有人工整理的 [eBay 秋冬报告](https://pages.ebay.com/ebay-watchlist-trend-report/) 摘记。外站搜索结果和报告中的个例均不进入估价。
- **潮流资讯** 聚合近 30 天的文章标题、日期、来源和原文链接，可搜索人物和服装。近 7 天的数字仅统计订阅样本中的标题提及次数。标题自动分类可能有误，未用来加价或认证名人同款。
- **其他页面** 保留 Selection Dashboard、Price Prediction 和 AI Analysis。缺少本地行情文件时，前两页明确标注示例数据。AI Analysis 需另配 `DEEPSEEK_API_KEY`，打开选品页和定时采集均不调用付费模型。

## 更新和价格判断

行情任务读取[欧洲央行每日参考汇率](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)，用同一日每欧元对应的人民币除以美元或日元数，再乘原币金额。按元四舍五入，保留汇率日期。历史成交也按页面所示汇率折算，方便横向对照。获取失败时最多沿用七天内的有效汇率，超过七天就只显示原币。直接打开本地 HTML 或首次加载的快照缺少汇率时，浏览器会尝试通过 [Frankfurter](https://frankfurter.dev/) 获取同一来源的公开数据。请求不含商品信息、图片或个人偏好。

[GitHub Actions 工作流](.github/workflows/market.yml) 每小时第 13、43 分钟计划采集 8 组 Grailed 公开挂牌与已售数据，约每小时轮询新闻及造型关联的 Grailed 款式，每 6 小时检查 [WHAT’S ON THE STAR](https://whatsonthestar.com/) 和 [Vogue 造型专栏](https://www.vogue.com/article/best-celebrity-outfits)。每次检查不保证有新内容。失败的订阅会在下一轮单独重试。GitHub 的调度可能延迟。[数据分支](https://github.com/arepo7538/archive-selection-system/tree/market-data) 只保存公开快照 `board.json`，其中包含公开商品主图的数字特征。Streamlit 会话开启时每 5 分钟检查一次更新。休眠时采集由 Actions 独立执行。某一路请求失败会保留该路上次结果，无法读取数据分支时会回退到会话缓存或随版本附带的有日期快照。展开时间标签可核对采集状态。

同类成交预测仅使用公开已售金额。优先匹配品牌、品类、款式、季节与成色，取近三年最近至多 30 条记录的中位数。常见区间覆盖中间 50% 的记录。少于 5 条或一年内没有成交时不给预测。运费、税费、实际换汇差价和手续费另计。卡片内可展开对照样本与按历史时点回测的绝对百分比误差中位数。建议同时考虑价格偏差和证据质量，无法保证单件的价格、真伪或合身程度。仅 Grailed 用于成交预测，媒体与个人记录不混入成交样本。

## 数据和开源组件

- [feedparser](https://github.com/kurtmckee/feedparser) 负责解析公开订阅。直接来源有 [Hypebeast](https://hypebeast.com/fashion/feed)、[Highsnobiety](https://www.highsnobiety.com/feeds/rss)、[Fashionista](https://fashionista.com/.rss/full/)、[GQ](https://www.gq.com/feed/rss)、[Vogue](https://www.vogue.com/feed/rss)、[GQ UK](https://www.gq-magazine.co.uk/feed/rss) 与 [Vogue UK](https://www.vogue.co.uk/feed/rss)，另有 3 组 Google News RSS 搜索、[GNews](https://github.com/ranahaani/GNews) 穿搭检索与 [RSSHub](https://github.com/DIYgod/RSSHub) 的 FashionNetwork 头条。后两路失败时尝试 Google News RSS，展开订阅状态可核对。只保存标题元数据和链接，原文与图片归对应权利人。
- [数据源和研究笔记](docs/trend-sources.md) 记录工具选型、归因边界和可扩展方向。
- 云端不读取私人 SQLite 库、个人实拍、会话、偏好文件或密钥。私人工作台与线上公开数据分开维护。

## 扩展接口和采集配置

- eBay 与日本乐天的在售比价按需查询。按[账号申请与接入指南](docs/marketplace-setup.md)在 Streamlit Secrets 顶层配置 `EBAY_CLIENT_ID`、`EBAY_CLIENT_SECRET` 和 `RAKUTEN_APP_ID`、`RAKUTEN_ACCESS_KEY`，还需对应平台授予生产访问权限。两站可独立启用。未配置的平台保留参考记录和手动比价外链。密钥只从服务端环境变量读取。报价缓存 15 分钟，区分 USD 和 JPY，未含运费，均不进入成交预测。
- GitHub Actions 可用仓库变量 `RSSHUB_BASE_URL` 指定自建 HTTPS 服务，默认使用公开实例。请勿将凭据放入网址。源码和数据范围见 [接入说明](docs/trend-sources.md)。
- 每轮行情采集只为缺失或更换主图的挂牌计算特征，图像处理失败时保留仍匹配的旧索引。看板显示可搜索数量。仅运行 Streamlit 不需要安装 Python 推理环境。手动建索引可在取得公开快照后执行下方命令。

```sh
python -m pip install -r requirements-vision.txt
python -m studio.vision board.json .vision-model
```

## 运行与验证

建议使用 Python 3.12。启动看板无需先跑采集任务。直接打开 `studio/live_web/index.html` 可以预览跨站参考记录。完整选品和授权查询请使用 Streamlit。

```sh
python -m pip install -r requirements.txt
python -m streamlit run dashboard.py
python -m unittest discover -s tests -p test_public_feed.py
```

运行 `python -m studio.public_feed board.json` 可在当前目录试采集公开数据，已有文件将作为上次快照。云端读取独立数据分支。更换部署仓库时请同步更新 `studio/cloud.py` 的数据地址。工作流需要默认分支上的 Actions 及向数据分支写入的权限。

## 原有分析流程


A quantitative analysis system for identifying and evaluating high-potential archive fashion items on the resale market. It scrapes Grailed marketplace data, scores items on scarcity/velocity/hype/momentum, predicts price trends with ML models, and presents everything in an interactive dashboard.

## System Architecture

```
Discovery              Scraping             Scoring             Prediction           Decision
──────────           ──────────           ──────────           ──────────           ──────────
                     grailed_scraper.py   scorecard.py         historical_          dashboard.py
discovery.py   ───>  (listings/sold/      (weighted scoring    scraper.py    ───>   (interactive
(trend scan,          totals from          across 4             (180-day              Streamlit
 brand hype           Algolia API)         dimensions)          sold history)         dashboard)
 detection)               │                    │                    │                    │
                          ▼                    ▼                    ▼                    ▼
                    grailed_listings.csv  scorecard.csv       historical_sold.csv   Selection +
                    grailed_sold.csv                                                Price
                    grailed_totals.csv                        price_model.py        Prediction
                                                              (LR + XGBoost)        pages
```

## LangGraph Agent Pipeline

```
User input (any keyword — English or Chinese)
↓
[preprocess]        Chinese detection → auto-translation via DeepSeek
↓
[fetch_data]        Real-time supply/demand data from Grailed Algolia API
↓
[validator]         Supply < 10? → auto-relax keyword and retry (max 2×)
↓                 ↑_____________________________|
[celebrity_signal]  Reddit + Google Trends + News RSS celebrity catalyst detection
↓
[score]             4-dimension quantitative scoring
                    (Supply/Demand 35% + Velocity 30% + Hype 25% + Momentum 10%)
↓
[analyze]           DeepSeek generates analysis report
                    buzz_level=high triggers "Celebrity Effect Window" recommendation
```

**Key capabilities:**
- Real-time analysis for any keyword — not limited to a preset list
- Chinese input auto-translation (e.g. 巴黎世家 → Balenciaga)
- Conditional edges enable autonomous retries with automatic keyword fallback
- `app.stream(stream_mode="updates")` streams live node progress to the dashboard
- Three-source celebrity catalyst aggregation; `buzz_level=high` triggers a timed buy-window recommendation

## Modules

| Module | Description |
|--------|-------------|
| **`discovery.py`** | Scans Grailed for trending archive items without preset brand lists. Ranks by follower count to surface emerging demand signals. |
| **`grailed_scraper.py`** | Scrapes current listings, recent sold items, and total counts from Grailed's Algolia API for each tracked keyword. |
| **`scorecard.py`** | Computes a weighted composite score (0-10) per item: Supply/Demand (35%), Velocity (30%), Hype (25%), Momentum (10%). |
| **`historical_scraper.py`** | Pulls 180-day historical sold records for top-scoring items. Supports incremental updates with deduplication. |
| **`price_model.py`** | Trains Linear Regression + XGBoost models per item using time-series features and rolling price averages. Outputs predicted price and trend direction. |
| **`dashboard.py`** | Streamlit web app with live discovery, AI Analysis and two historical views: **Selection Dashboard** (ranking, radar chart, scatter plot) and **Price Prediction** (forecasts, trend charts, model comparison). |
| **`run_weekly.py`** | Orchestrates the weekly pipeline: scrape → score → output. |

## AI Analysis

- **LangGraph multi-agent workflow**: preprocess → fetch_data → validator → celebrity_signal → score → analyze
- **Arbitrary keyword analysis**: not limited to a fixed brand list — any keyword works in real time
- **Chinese input auto-translation**: e.g. 巴黎世家 → Balenciaga
- **Automatic keyword relaxation**: falls back to a broader query when data is insufficient
- **Streaming progress**: each agent node reports status in real time

## Tech Stack

- **Python 3.10+**
- **Streamlit** — Interactive dashboard
- **Plotly** — Charts and visualizations
- **XGBoost + scikit-learn** — Price prediction models
- **pandas / NumPy** — Data processing
- **Grailed Algolia API** — Marketplace data source

## Getting Started

### 1. Install dependencies

```bash
pip install -r requirements.txt
```

### 2. Run the data pipeline

```bash
# Step 1: Discover trending items
python discovery.py

# Step 2: Scrape current market data + generate scorecard
python run_weekly.py

# Step 3: Scrape historical sold data (180 days) for price prediction
python historical_scraper.py
```

### 3. Launch the dashboard

```bash
streamlit run dashboard.py
```

In addition to the live feed and AI Analysis, the sidebar includes:
- **Selection Dashboard** — Item rankings, radar comparison, supply/demand scatter
- **Price Prediction** — ML price forecasts, trend signals, model performance

### 4. (Optional) Run analysis notebooks

```bash
jupyter notebook docs/analysis_report.ipynb      # EDA & selection analysis
jupyter notebook docs/price_prediction.ipynb     # Price model deep dive
```
