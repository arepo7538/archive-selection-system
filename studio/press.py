"""Read publisher feeds. Keep headline metadata and links only, never copied article bodies."""
from calendar import timegm
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_tz, mktime_tz
from html import unescape
import os
import re
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

from studio.market import BRANDS, classify


def google(query):
    return 'https://news.google.com/rss/search?' + urlencode(
        {'q': query + ' when:30d', 'hl':'en-US', 'gl':'US', 'ceid':'US:en'})


HUB = 'RSSHub · FashionNetwork'
STREET = 'GNews · Archive 穿搭'
QUERY = '("Raf Simons" OR "Helmut Lang" OR "Margiela" OR "Vetements") (outfit OR wears OR wore OR archive)'
FEEDS = {
    'Hypebeast': 'https://hypebeast.com/fashion/feed',
    'Highsnobiety': 'https://www.highsnobiety.com/feeds/rss',
    'Fashionista': 'https://fashionista.com/.rss/full/',
    'GQ': 'https://www.gq.com/feed/rss',
    'Vogue': 'https://www.vogue.com/feed/rss',
    'GQ UK': 'https://www.gq-magazine.co.uk/feed/rss',
    'Vogue UK': 'https://www.vogue.co.uk/feed/rss',
    'Archive 品牌': google('("Raf Simons" OR "Helmut Lang" OR "Maison Margiela" OR "Jun Takahashi")'),
    '街头时装': google('("Balenciaga" OR "Vetements" OR "Undercover Japan") fashion'),
    '名人造型': google('(site:gq.com OR site:vogue.com OR site:highsnobiety.com) (wore OR wearing OR outfit OR "street style")'),
    STREET: google(QUERY),
    HUB: (os.environ.get('RSSHUB_BASE_URL') or 'https://rsshub.app').rstrip('/')+'/fashionnetwork/headline',
}
CLOTHING = re.compile(r'jacket|hoodie|runway|fashion|sneaker|designer|lookbook|denim|parka|menswear|streetwear|outfit|style|collection|couture|jeans|wore|knit|wearing|coat\b', re.I)
STYLING = re.compile(r'\b(?:wore|wearing|wears|styled|outfit|spotted in|dressed in|street style|red carpet|airport style|best dressed)\b',re.I)
CATWALK = re.compile(r'\b(?:collection|shows?|runway|fashion week|lookbook|couture|SS\d\d|FW\d\d)\b', re.I)


def label(title):
    brands = [name for name, pattern in BRANDS.items() if re.search(pattern,title,re.I)]
    if 'Undercover' in brands and not re.search(r'\b(?:Jun Takahashi|UNDERCOVER|Undercover Japan)\b|高桥盾', title):
        brands.remove('Undercover')
    if 'Raf Simons' in brands and re.search(r'Prada|Dior|Calvin Klein|Jil Sander', title, re.I):
        brands.remove('Raf Simons')
    kind = '穿搭线索' if STYLING.search(title) else '秀场与系列' if CATWALK.search(title) else '品牌动态'
    return brands, kind, classify(title)[1]


def gnews_entries():
    from gnews import GNews
    from gnews.exceptions import GNewsException
    try:
        rows = GNews(language='en',country='US',period='30d',max_results=25,max_retries=0).get_news(QUERY)
    except GNewsException as error:
        raise OSError('GNews unavailable') from error
    entries = []
    for row in rows:
        stamp = parsedate_tz(row.get('published date') or '')
        if stamp:
            source = row.get('publisher')
            entries.append(dict(title=row.get('title',''),link=row.get('url',''),
                                published_parsed=datetime.fromtimestamp(mktime_tz(stamp), timezone.utc).utctimetuple(),
                                source=source if isinstance(source,dict) else {}))
    return entries


def parse(name, body, now):
    import feedparser
    entries = body if isinstance(body,list) else feedparser.parse(body).entries
    if not entries:
        raise ValueError('Empty or invalid RSS response')
    items = []
    for e in entries[:100]:
        stamp = e.get('published_parsed') or e.get('updated_parsed')
        url = e.get('link','')
        title = re.sub(r'<[^>]*>', '', unescape(e.get('title',''))).strip()
        if not stamp or not title or len(url)>3000 or urlparse(url).scheme!='https' or not urlparse(url).hostname:
            continue
        when = datetime.fromtimestamp(timegm(stamp), timezone.utc)
        if not now - timedelta(days=30) <= when <= now + timedelta(minutes=10):
            continue
        source = (e.get('source') or {}).get('title') or name
        title = title.removesuffix(' - '+source)
        brands,kind,category = label(title)
        if len(title) < 18 or (not brands and not CLOTHING.search(title)):
            continue
        items.append(dict(title=title[:240], date=when.date().isoformat(), source=source[:60], channel=name,
                          url=url, brands=brands, kind=kind, category=category))
    return items


def download(url):
    if urlparse(url).scheme != 'https':
        raise ValueError('Use an HTTPS subscription')
    request = Request(url, headers={'User-Agent':'ArchiveSelection/1.0 RSS reader'})
    with urlopen(request, timeout=12) as response:
        return response.read(2_000_000)


def read(name):
    return gnews_entries() if name == STREET else download(FEEDS[name])


def collect(name, now, reader):
    try:
        return parse(name,reader(name),now),False
    except (OSError,ValueError,TypeError,KeyError,ImportError,OverflowError):
        if name not in (HUB,STREET):
            raise
        fallback = google('site:fashionnetwork.com fashion') if name == HUB else FEEDS[STREET]
        return parse('Google News RSS',download(fallback),now),True


def update(previous, now, reader=read):
    partial = previous.get('checked') and now-datetime.fromisoformat(previous['checked']) < timedelta(minutes=55)
    pending = set(previous.get('failed', ())) if partial else set(FEEDS)
    pending.update(FEEDS.keys() - previous.get('times',{}).keys())
    if not pending:
        return previous
    incoming, failed, times = [], [], dict(previous.get('times',{}))
    fallback = set(previous.get('fallback', ()))
    for name in FEEDS:
        if name not in pending:
            continue
        try:
            records, backup = collect(name,now,reader)
            if backup:
                fallback.add(name)
            else:
                fallback.discard(name)
            incoming.extend(records)
            times[name] = now.isoformat()
            print(name, len(records), flush=True)
        except (OSError, ValueError, TypeError, KeyError, OverflowError, ImportError) as exc:
            print('Kept previous headlines:',name,type(exc).__name__,flush=True)
            failed.append(name)
    seen, news = set(), []
    cutoff = (now-timedelta(days=30)).date().isoformat()
    for item in sorted(incoming+previous.get('news',[]), key=lambda x:x['date'],reverse=True):
        title = re.sub(r'\W','',item['title'].casefold())
        if title in seen or item['url'] in seen or item['date']<cutoff:
            continue
        seen.update((title,item['url']))
        news.append(item)
    # A targeted retry should not postpone the next full hourly update.
    return dict(news=news[:300], failed=failed, fallback=sorted(fallback),
                checked=previous['checked'] if partial else now.isoformat(), times=times)
