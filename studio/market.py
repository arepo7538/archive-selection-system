"""Comparable categories only. Keep asking and reported sold amounts separate."""
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from statistics import median
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from personal_agent import raf
from personal_agent.designers import EXPLORE
from grailed_source import ALGOLIA_PARAMS, ALGOLIA_URL, HEADERS

ROOT = Path(__file__).resolve().parents[1]

# Specific categories win over generic jacket / denim / sweatshirt mentions.
CATEGORIES = {
    '牛仔夹克': r'(?:denim|jeans?) (?:hooded |trucker )?(?:jacket|pullover)|牛仔.{0,5}(?:外套|套头|夹克|上衣)',
    '牛仔裤': r'jeans|denim pants|牛仔裤',
    '裤装': r'trouser|pants|cargos\b|裤',
    'Bomber': r'bomber|飞行员|ma-?1\b',
    '针织': r'knit|cardigan|turtleneck sweater|针织|毛衣|毛衫|开衫',
    '卫衣': r'hoodie|sweatshirt|sweater|卫衣',
    '大衣': r'parka|overcoat|trench|duffle coat|大衣|风衣|派克',
    '短袖': r'tee\b|t-?shirt|短袖|恤',
    '西装': r'blazer|suit jacket|西装',
    '夹克': r'jacket|blouson|夹克|冲锋衣|外套',
}
TERMS = {'Bomber': 'bomber', '牛仔夹克': 'denim jacket', '牛仔裤': 'jeans', '针织': 'knit',
         '卫衣': 'hoodie', '大衣': 'coat', '短袖': 'tee', '裤装': 'pants', '夹克': 'jacket', '西装': 'blazer'}
BRANDS = {'Balenciaga': r'balenciaga|巴黎世家', 'Vetements': r'vetements|维特萌',
          raf.BRAND: raf.NAME.pattern, **EXPLORE}
ARCHIVE_TERMS = {
    'Helmut Lang': ('bondage', 'astro', 'denim jacket', 'painter jeans', 'bomber', 'cargo pants', 'parka', 'trucker jacket',
                        'astro bomber', 'bondage jeans', 'bondage cargo', '1999 denim jacket'),
    'Maison Margiela': ('5 zip', 'denim jacket', 'replica bomber', 'artisanal jeans', 'trousers', 'reconstructed jacket', 'knit', 'denim pants',
                        'track jacket', 'reconstructed track jacket', 'blouson', 'painted jeans'),
    'Undercover': ('hybrid jacket', 'scab pants', 'bomber', 'rider jacket', 'denim jacket', 'jeans', 'parka', 'knit',
                        'paper doll denim jacket', 'paperdoll hybrid', 'scab jeans', 'small parts denim'),
}
CACHE = ROOT / 'data/studio/market'
PROBE = ROOT / 'docs/research/grailed-bomber-probe.json'


def classify(title):
    brand = next((b for b, pattern in BRANDS.items() if re.search(pattern, title, re.I)), '')
    category = next((c for c, pattern in CATEGORIES.items() if re.search(pattern, title, re.I)), '')
    if brand in EXPLORE and re.search(r'denim\b.*\bjacket\b', title, re.I):
        category = '牛仔夹克'
    if brand == 'Maison Margiela' and not category and re.search(r'\b5[- ]?zip\b', title, re.I):
        category = '夹克'
    return brand, category


def query_for(brand, category):
    if brand in BRANDS and category in TERMS:
        return brand + ' ' + TERMS[category]
    return ''


def valid_amount(x):
    return type(x) in (float, int) and 0 < x < 10_000_000 and math.isfinite(x)


def summarize(raw, brand, category):
    """Remove duplicate listings, conservative probable reposts and cross-brand noise."""
    seen, rows = set(), []
    for r in raw['results']:
        title = r.get('title') or ''
        if classify(title) != (brand, category):
            continue
        season = ''
        if brand == raf.BRAND:
            season = raf.early_season(title)
            if not season or r.get('designer') != raf.BRAND or r.get('department') not in (
                    'outerwear', 'tailoring', 'tops', 'bottoms'):
                continue
        elif brand in EXPLORE:
            if r.get('designer') != brand and not (
                    brand == 'Undercover' and r.get('designer') == 'Jun Takahashi × Undercover'):
                continue
            if r.get('department') not in ('outerwear', 'tailoring', 'tops', 'bottoms'):
                continue
            if re.search(r'\b(?:mm6|h&m|uniqlo|gu|re[- ]?edition|women[s]?|ladies|kids|reprint|remade|shorts|cut off|vest|kapital)\b', title, re.I):
                continue
            season = raf.season_hint(title, names=False)
        if re.search(
                r'\b(?:style|inspired|replica|bootleg|fake|yeezy|gap|like)\b', title, re.I):
            continue
        sold = r.get('sold')
        amount = r.get('sold_price') if sold else r.get('price')
        listing = str(r.get('id'))
        if type(sold) is not bool or not valid_amount(amount) or not listing.isdigit():
            continue
        date = (r.get('sold_at') if sold else raw['observed_at']) or ''
        try:
            datetime.strptime(date[:10], '%Y-%m-%d')
        except ValueError:
            continue
        keys = {listing, str(r.get('repost_id') or listing)}
        if r.get('image'):
            keys.add((r['image'], r.get('size'), amount, sold))
        if seen.intersection(keys):
            continue
        seen.update(keys)
        image = r.get('image') or ''
        if not re.fullmatch(r'https://media-assets\.grailed\.com/[A-Za-z0-9_./-]+', image):
            image = ''
        rows.append(dict(id=listing, title=title, season=season, image=image, size=str(r.get('size') or '').upper(),
                         condition=r.get('condition'), amount=amount, sold=sold, date=date[:10]))
    rows.sort(key=lambda r: (r['sold'], r['date']), reverse=True)
    def stats(sold):
        values = sorted(r['amount'] for r in rows if r['sold'] == sold)
        return {'count': len(values), 'median': median(values) if len(values) >= 3 else None}
    return dict(query=raw['query'], observed=raw['observed_at'][:10], brand=brand, category=category,
                rows=rows, sold=stats(True), asking=stats(False), total=len(raw['results']))


def raf_samples(cache=CACHE):
    """Read the shared snapshot once, splitting categories before calculating prices."""
    path = cache / 'raf-early.json'
    return split_archive(json.loads(path.read_text())) if path.is_file() else {}


def archive_samples(brand, cache=CACHE):
    if brand not in ARCHIVE_TERMS:
        return {}
    path = cache / (brand + '-archive.json')
    if cache == CACHE and not path.is_file():
        path = ROOT / 'studio' / 'initial' / path.name
    return split_archive(json.loads(path.read_text()), brand) if path.is_file() else {}


def split_archive(raw, designer=raf.BRAND):
    buckets = {c: [] for c in RAF_CATEGORIES}
    for row in raw['results']:
        brand, category = classify(row.get('title') or '')
        if brand == designer and category in buckets:
            buckets[category].append(row)
    return {query_for(designer, cat): summarize(dict(raw, results=rows), designer, cat)
            for cat, rows in buckets.items() if rows}


def read(brand, category, cache=CACHE):
    query = query_for(brand, category)
    if not query:
        return None
    if brand == raf.BRAND:
        return raf_samples(cache).get(query)
    if brand in ARCHIVE_TERMS:
        return archive_samples(brand, cache).get(query)
    path = cache / (query + '.json')
    if not path.exists() and query == 'Balenciaga bomber':
        path = PROBE
    if path.is_file():
        return summarize(json.loads(path.read_text()), brand, category)


# One bounded search across collections, then group by garment for pricing.
RAF_TERMS = ('AW01', 'SS02', 'Virginia Creeper', 'Consumed', 'Closer', 'AW04', 'SS05', 'AW05')
RAF_CATEGORIES = ('夹克', '卫衣', '针织', '裤装', '牛仔裤', '短袖', '大衣', 'Bomber', '西装', '牛仔夹克')


def search(queries, limit):
    common = ['id', 'title', 'size', 'condition', 'sold_price', 'sold_at', 'repost_id']
    fields = common + ['price_i', 'price', 'cover_photo', 'sold', 'designer_names', 'category']
    requests = []
    for name in ['Listing_sold_production', 'Listing_production']:
        for query in queries:
            params = urlencode({'query': query, 'page': 0, 'hitsPerPage': limit,
                                'attributesToRetrieve': json.dumps(fields), 'attributesToHighlight': '[]'})
            requests.append({'indexName': name, 'params': params})
    req = Request(ALGOLIA_URL + '?' + urlencode(ALGOLIA_PARAMS), json.dumps({'requests': requests}).encode(),
                  headers={**HEADERS, 'Content-Type': 'application/json'})
    with urlopen(req, timeout=25) as response:
        pages = json.loads(response.read(8_000_000))['results']
    if len(pages) != len(requests) or not all(isinstance(p.get('hits'), list) for p in pages):
        raise ValueError('市场数据源未返回完整记录')
    results = []
    for index, page in enumerate(pages):
        sold = index < len(queries)
        for hit in page['hits']:
            if hit.get('sold', sold) != sold:
                continue
            item = {k: hit.get(k) for k in common}
            item.update(sold=sold, price=hit.get('price_i') or hit.get('price'),
                        designer=hit.get('designer_names'), department=hit.get('category'))
            photo = hit.get('cover_photo') or {}
            if isinstance(photo, dict):
                item['image'] = photo.get('url')
            results.append(item)
    return results


def fetch(brand, category, cache=CACHE):
    query = query_for(brand, category)
    if not query:
        raise ValueError('这类商品缺少品牌或品类线索')
    if brand == raf.BRAND or brand in ARCHIVE_TERMS:
        terms = RAF_TERMS if brand == raf.BRAND else ARCHIVE_TERMS[brand]
        queries = [brand + ' ' + term for term in terms]
        results = search(queries, 40 if brand == raf.BRAND else 55)
        filename = 'raf-early.json' if brand == raf.BRAND else brand + '-archive.json'
        raw = dict(query=brand + ' · ' + ' / '.join(terms), observed_at=datetime.now(timezone.utc).isoformat(), results=results)
        reports = split_archive(raw, brand)
        report = reports.get(query) or summarize(dict(raw, results=[]), brand, category)
        has_prices = any(sample['rows'] for sample in reports.values())
    else:
        raw = dict(query=query, observed_at=datetime.now(timezone.utc).isoformat(), results=search([query], 80))
        filename = query + '.json'
        report = summarize(raw, brand, category)
        has_prices = bool(report['rows'])
    if not has_prices:
        raise ValueError('没有匹配的有效价格，原有快照已保留')
    cache.mkdir(parents=True, exist_ok=True)
    temp = cache / (filename + '.tmp')
    temp.write_text(json.dumps(raw, ensure_ascii=False))
    temp.replace(cache / filename)
    return report
