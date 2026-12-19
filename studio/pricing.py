"""Predict the next comparable Grailed sale, keeping personal CNY decisions separate."""
from datetime import date, timedelta
import re
from statistics import median, quantiles

# Match a design family within a brand/category before falling back to broader sales.
FAMILIES = {
    'Helmut Lang': {'Astro': r'\bastro\b', 'Bondage': r'\bbondage\b', 'Painter': r'\bpainter'},
    'Maison Margiela': {'5 Zip': r'\b(?:5|five)[ -]?zip\b', 'Artisanal': r'artisanal', '拼接': r'patchwork|spliced', '运动夹克': r'track jacket'},
    'Undercover': {'Scab': r'\bscab\b', 'Paper Doll': r'paper\s*doll', 'Hybrid': r'\bhybrid\b'},
    'Vetements': {'Alpha': r'\balpha\b', '双面': r'reversible|双面'},
    'Balenciaga': {'套头': r'pullover|套头'},
}
MIN_SALES = 5
WINDOW = 365 * 3


def forecast(sample, item=None, *, today=None):
    """Rolling median forecast. The central half of sales is descriptive, not a confidence interval."""
    today = today or date.today()
    item = item or {}
    result = dict(price=None, scope='同品牌同类', count=0, ids=[], trend=None, quality='样本不足')
    if not sample:
        return result
    stamp = min(today, date.fromisoformat(sample['observed']))
    cutoff = (stamp - timedelta(days=WINDOW)).isoformat()
    sales = [r for r in sample['rows'] if r['sold'] and cutoff <= r['date'] <= stamp.isoformat()
             and r['id'] != item.get('id') and (not item.get('image') or r['image'] != item['image'])]
    sales.sort(key=lambda r: r['date'], reverse=True)
    # Only narrow when enough recent observations remain.
    def sufficient(rows):
        return len(rows) >= MIN_SALES and rows[0]['date'] >= (stamp - timedelta(days=365)).isoformat()

    families = FAMILIES.get(sample['brand'], {})
    family = next(((name, pattern) for name, pattern in families.items()
                   if re.search(pattern, item.get('title', ''), re.I)), None)
    # A search dominated by iconic pieces (e.g. Margiela 5 Zip) cannot price a basic track jacket.
    if item and not family and families:
        sales = [r for r in sales if not any(re.search(p, r['title'], re.I) for p in families.values())]
    season = item.get('season')
    candidates = []
    if family:
        name, pattern = family
        related = [r for r in sales if re.search(pattern, r['title'], re.I)]
        if season:
            candidates.append((season + ' ' + name, [r for r in related if r.get('season') == season]))
        candidates.append((name + ' 同类', related))
    elif season:
        candidates.append((season + ' 同类', [r for r in sales if r.get('season') == season]))
    matched = False
    for scope, rows in candidates:
        if sufficient(rows):
            sales, result['scope'], matched = rows, scope, True
            break
    condition = item.get('condition')
    if condition in ('is_gently_used', 'is_used', 'is_new'):
        same = [r for r in sales if r.get('condition') == condition]
        if len(same) >= 8 and sufficient(same):
            sales = same
            result['scope'] += ' · 同成色'
    sales = sales[:30]
    result.update(count=len(sales), ids=[r['id'] for r in sales], observed=stamp.isoformat())
    if not sufficient(sales):
        if len(sales) >= MIN_SALES:
            result['quality'] = '成交过旧'
        return result
    values = [r['amount'] for r in sales]
    low, price, high = quantiles(values, n=4, method='inclusive')
    limited = len(values) < 8 or high > 2.5 * low or (family and not matched)
    result.update(price=round(price, 2), low=round(low, 2), high=round(high, 2),
                  quality='仅供参考' if limited else '可比样本', latest=sales[0]['date'])
    recent = (stamp - timedelta(days=180)).isoformat()
    prior = (stamp - timedelta(days=360)).isoformat()
    a = [r['amount'] for r in sales if r['date'] > recent]
    b = [r['amount'] for r in sales if prior < r['date'] <= recent]
    if min(len(a), len(b)) >= MIN_SALES:
        result['trend'] = round(100 * (median(a) / median(b) - 1))
    return result


def backtest(sample, *, today=None):
    """Replay sales in the prior year, withholding all records dated on or after each sale."""
    end = min(today or date.today(), date.fromisoformat(sample['observed']))
    start = end - timedelta(days=365)
    errors = []
    total = 0
    for row in sample['rows']:
        if not row['sold'] or not start.isoformat() < row['date'] <= end.isoformat():
            continue
        total += 1
        before = date.fromisoformat(row['date']) - timedelta(days=1)
        price = forecast(sample, row, today=before)['price']
        if price is not None:
            errors.append(abs(price / row['amount'] - 1))
    return dict(total=total, tested=len(errors),
                mdape=round(100 * median(errors), 1) if len(errors) >= 10 else None)


def evaluate(item, sample, *, today=None, prediction=None):
    """The observed asking price affects advice, never the forecast."""
    today = today or date.today()
    f = dict(prediction) if prediction is not None else forecast(sample, item, today=today)

    def advice(label, reason, tone='neutral'):
        return dict(**f, advice=label, reason=reason, tone=tone)

    if item.get('state') in ('filtered', 'rejected') or item.get('choice') == 'skip':
        return advice('不建议购买', '已排除或跳过，低价不会改变这条判断。')
    if 'price_cny' in item:
        feedback = item.get('feedback') or {}
        target = feedback.get('target_cny')
        quote = item['price_cny']
        if item.get('stale') or not quote:
            return advice('先更新挂价', '人民币报价已过期或缺失，美元行情仅作参考。')
        if target and quote > target:
            return advice('等降价', f'还高于你的目标 ¥{quote-target:,.0f}。', 'wait')
        if feedback.get('design') != 'like':
            return advice('先看设计', '尚未确认喜欢这件，暂不建议入手。')
        if target or feedback.get('price_status') == 'acceptable':
            return advice('可考虑购买', '符合你的价格条件，先确认真伪、成色和尺寸。', 'buy')
        if feedback.get('price_status') == 'too_high':
            return advice('等降价', '你觉得这件偏贵，还没有设定目标价。', 'wait')
        return advice('先定心理价', '你喜欢这件设计，尚未确认能接受的人民币价格。')
    if item.get('archived') or (today - date.fromisoformat(item['date'])).days > 7:
        return advice('先更新挂价', '这是历史快照，在售情况待确认。')
    if item.get('condition') in ('is_worn', 'is_very_worn'):
        return advice('先核实磨损', '卖家标注有明显使用痕迹。')
    if f['price'] is None:
        return advice('暂缓购买', '近三年成交不足 5 条或最近一年没有成交。')
    amount = item['amount']
    f['gap'] = round(100 * (amount / f['price'] - 1))
    if f['quality'] == '仅供参考':
        return advice('先比版本', '成交少、价格分散或款式线索不足，暂不据此出价。')
    if amount > f['high']:
        return advice('等降价', '高于多数可比成交，先看同版本是否有溢价依据。', 'wait')
    if amount > f['price']:
        return advice('建议议价', '高于预测价，可用成交中位数作为议价参考。', 'wait')
    if amount < f['low'] * .65:
        return advice('先排查低价', '明显低于常见成交，优先核实版本和瑕疵。')
    if item.get('note') or item.get('choice') == 'keep':
        return advice('可考虑购买', '挂价不高于预测价，真伪、成色和尺寸仍需确认。', 'buy')
    return advice('值得看图', '挂价不高于预测价，先判断设计和版本。')
