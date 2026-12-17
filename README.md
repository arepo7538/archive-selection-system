# Archive Selection System

[打开实时选品](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/) · [查看名人上身](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=looks) · [浏览潮流资讯](https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/?view=press) · [查看采集运行记录](https://github.com/arepo7538/archive-selection-system/actions/workflows/market.yml)

从一件喜欢的衣服出发，对照已售记录、穿搭报道和自己的目标价。首页覆盖 Helmut Lang、Raf Simons、Maison Margiela、Undercover、Balenciaga 和 Vetements。早期 Raf Simons 筛选以同名主线为主。品牌、成色、季节均为卖家线索，未经独立鉴定。

## 看板怎么用

- **选品** 可按品牌、品类、季节和购买建议筛选。首批 27 件附实拍笔记。更新时只要挂牌 ID 或主图发生变化就不再套用原笔记。「24h 新发现」按系统首次观察时间计算，无法代表真实上架时间。「48h 降价」仅比较同一挂牌。
- **留意和跳过** 影响当前浏览器内同品牌、同品类的排序。可为留意款设美元目标价。再次打开或页面更新时，关注动态显示达到目标、降价、已售或暂未搜到。记录保存在浏览器本地，无跨设备同步。没有后台推送、自动议价或交易。
- **名人上身** 整理了媒体明确描述的人物、衣服和场景，包括 MV、红毯和品牌广告。阅读原文，或直接筛出相应品牌和品类。关联结果只供比较，不能证明与照片是同一件。
- **跨平台查同类** 在商品卡内按品牌和品类打开 eBay 在售、已售筛选或日本乐天中古搜索。点击「同类造型」「品牌资讯」可回查相关报道。潮流资讯页还附有人工整理的 [eBay 秋冬报告](https://pages.ebay.com/ebay-watchlist-trend-report/) 摘记。外站搜索结果和报告中的个例均不进入估价。
- **潮流资讯** 聚合近 30 天的文章标题、日期、来源和原文链接，可搜索人物和服装。近 7 天的数字仅统计订阅样本中的标题提及次数。标题自动分类可能有误，未用来加价或认证名人同款。
- **其他页面** 保留 Selection Dashboard、Price Prediction 和 AI Analysis。缺少本地行情文件时，前两页明确标注示例数据。AI Analysis 需另配 `DEEPSEEK_API_KEY`，打开选品页和定时采集均不调用付费模型。

## 更新和价格判断

[GitHub Actions 工作流](.github/workflows/market.yml) 每小时第 13、43 分钟计划采集 8 组 Grailed 公开挂牌与已售数据，约每小时轮询新闻。失败的订阅会在下一轮单独重试。GitHub 的调度可能延迟。[数据分支](https://github.com/arepo7538/archive-selection-system/tree/market-data) 只保存公开快照 `board.json`。Streamlit 会话开启时每 5 分钟检查一次更新。休眠时采集由 Actions 独立执行。某一路请求失败会保留该路上次结果，无法读取数据分支时会回退到会话缓存或随版本附带的有日期快照。展开时间标签可核对采集状态。

同类成交预测仅使用公开已售金额。优先匹配品牌、品类、款式、季节与成色，取近三年最近至多 30 条记录的中位数。常见区间覆盖中间 50% 的记录。少于 5 条或一年内没有成交时不给预测。费用和汇率另计。卡片内可展开对照样本与按历史时点回测的绝对百分比误差中位数。建议同时考虑价格偏差和证据质量，无法保证单件的价格、真伪或合身程度。仅 Grailed 用于成交预测，媒体与个人记录不混入成交样本。

## 数据和开源组件

- [feedparser](https://github.com/kurtmckee/feedparser) 负责解析公开订阅。直接来源有 [Hypebeast](https://hypebeast.com/fashion/feed)、[Highsnobiety](https://www.highsnobiety.com/feeds/rss)、[Fashionista](https://fashionista.com/.rss/full/)、[GQ](https://www.gq.com/feed/rss)、[Vogue](https://www.vogue.com/feed/rss)、[GQ UK](https://www.gq-magazine.co.uk/feed/rss) 与 [Vogue UK](https://www.vogue.co.uk/feed/rss)，另有 3 组 Google News RSS 搜索。只保存标题元数据和链接，原文与图片归对应权利人。
- [数据源和研究笔记](docs/trend-sources.md) 记录工具选型、归因边界和可扩展方向。
- 云端不读取私人 SQLite 库、个人实拍、会话、偏好文件或密钥。私人工作台与线上公开数据分开维护。

## 运行与验证

建议使用 Python 3.12。启动看板无需先跑采集任务。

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
