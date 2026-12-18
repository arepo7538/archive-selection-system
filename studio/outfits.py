"""Collect attributed outfit photos and product offers independently of Grailed sales."""
from datetime import date, datetime, timedelta
from http.client import HTTPException
import json
import math
from pathlib import Path
import re
from urllib.parse import urlparse, urljoin
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from bs4 import BeautifulSoup

from studio import market

HERE = Path(__file__).resolve().parent
STAR = 'https://whatsonthestar.com'
VOGUE = 'https://www.vogue.com/article/best-celebrity-outfits'
ISSUES = (OSError, HTTPException, ValueError, TypeError, KeyError, AttributeError, IndexError, ElementTree.ParseError)
DAYS = 90
CLOTHES = re.compile(r'jacket|coat|parka|jeans|trousers|shirt|hoodie|cardigan|blazer|pants|sweater|knit|sweatshirt|dress|sunglasses|boots|sneakers|jumpsuit|bag|cape|tee\b',re.I)


def fetch(url):
    request = Request(url, headers={'User-Agent':'ArchiveSelection/1.0 public outfit reader'})
    with urlopen(request, timeout=9) as response:
        return response.read(8_000_000)


def text(el):
    return ' '.join(el.get_text(' ',strip=True).replace('&nbsp',' ').split()) if el else ''


def safe(url, host):
    if not isinstance(url,str) or len(url)>2000 or re.search(r'[\s\\]',url):
        return False
    try:
        link=urlparse(url)
        return link.scheme=='https' and link.netloc==host
    except ValueError:
        return False


def price(value):
    try:
        n=float(str(value).replace(',',''))
        return n if 0 < n < 1_000_000 and math.isfinite(n) else None
    except (ValueError, TypeError):
        return None


def fresh(day, now):
    try:
        return 0 <= (now.date()-date.fromisoformat(day)).days <= DAYS
    except (ValueError,TypeError):
        return False


def recent_pages(xml):
    root=ElementTree.fromstring(xml)
    urls=[a.text for a in root.findall('./{*}url/{*}loc') if
          re.fullmatch(r'https://whatsonthestar\.com/outfit/[a-z0-9-]+',a.text or '')]
    return list(dict.fromkeys(reversed(urls)))[:12]


def star_item(body, url):
    soup=BeautifulSoup(body,'html.parser')
    for script in soup.select('script[type="application/ld+json"]'):
        data=json.loads(script.string or '{}')
        if not isinstance(data,dict) or data.get('@type')!='Product':
            continue
        offers=data.get('offers') or []
        for offer in offers if isinstance(offers,list) else [offers]:
            if offer.get('priceCurrency')!='USD' or not price(offer.get('price')):
                continue
            state=offer.get('availability','').split('/')[-1]
            if state in ('OutOfStock','SoldOut','Discontinued'):
                return {'sold':True}
            image=(soup.select_one('meta[property="og:image"]') or {}).get('content')
            return dict(price=price(offer['price']),store=offer.get('seller',{}).get('name','')[:48],
                        stock=state=='InStock',url=url+'#item-purchase',
                        image=image if safe(image,'cdn.whatsonthestar.com') else '')
    return {}


def star_look(body, url, now, read=fetch):
    soup=BeautifulSoup(body,'html.parser')
    stamp=soup.select_one('.outfit-date')
    if not stamp:
        return
    when=datetime.strptime(text(stamp).split('·')[0].strip(),'%B %d, %Y').date().isoformat()
    name=text(stamp.parent).split(text(stamp))[0].strip()
    image=(soup.select_one('meta[property="og:image"]') or {}).get('content')
    if (not name or not fresh(when,now) or not safe(image,'cdn.whatsonthestar.com')
            or urlparse(image).path.lower().endswith(('.heif','.heic'))):
        return
    products=[]
    for anchor in soup.select('a[href^="/item/"]'):
        brand,item=text(anchor.select_one('.brand-name')),text(anchor.select_one('.item-name'))
        prices=re.findall(r'\$\s*([\d,]+(?:\.\d+)?)',text(anchor))
        dest=urljoin(STAR,anchor['href'])
        if not (brand and item and prices and price(prices[-1]) and
                re.fullmatch(r'https://whatsonthestar\.com/item/[a-z0-9-]+',dest)):
            continue
        if brand=='No Name':
            continue
        products.append(dict(brand=brand[:74],title=item[:150],url=dest,price=price(prices[-1]),kind='source'))
    products.sort(key=lambda p:(not bool(CLOTHES.search(p['title'])),p['brand'] not in market.BRANDS))
    products=products[:4]
    if not products:
        return
    for product in products[:2]:
        try:
            details=star_item(read(product['url']),product['url'])
            product.update(details)
        except ISSUES:
            continue
    return dict(person=name[:65],date=when,kind='街拍拆解',source="WHAT’S ON THE STAR",url=url,
                image=image,credit="WHAT’S ON THE STAR",products=products,
                context='造型来源逐件标注了品牌和款名。点商品进入对应购买页，尺码和库存以商家为准。')


def street(now, read=fetch):
    urls=recent_pages(read(STAR+'/sitemaps/outfits.xml'))
    if not urls:
        raise ValueError('No outfit URLs')
    looks=[]
    for url in urls:
        try:
            item=star_look(read(url),url,now,read)
            if item:
                looks.append(item)
        except ISSUES:
            continue
    return looks


def vogue_product(el):
    brand,title=text(el.find('p')),text(el.find('h3'))
    if not brand or not title:
        return
    image=(el.find('img') or {}).get('src','')
    offers=[]
    for link in el.select('a[data-testid="Button"][href]'):
        amounts=re.findall(r'\$\s*([\d,]+(?:\.\d+)?)',text(link))
        seller=text(link.find('p'))
        if not seller or not safe(link['href'],'cna.st') or not amounts or not price(amounts[-1]):
            continue
        offers.append(dict(store=seller[:45],price=price(amounts[-1]),url=link['href']))
    if offers:
        best=min(offers,key=lambda x:x['price'])
        return dict(brand=brand[:74],title=title[:145],image=image if safe(image,'assets.vogue.com') else '',
                    kind='editor',**best)


def vogue(now,read=fetch):
    soup=BeautifulSoup(read(VOGUE),'html.parser')
    stamp=soup.select_one('article time[datetime]')
    when=stamp['datetime'][:10] if stamp else ''
    if not fresh(when,now):
        return []
    looks=[]
    # Each editorial section starts at a new street photo. Only the latest issue's
    # opening group is considered. Recommendations are not evidence of exact wear.
    figures=soup.select('article figure[class*="AssetEmbed"]')
    for idx,fig in enumerate(figures[:7]):
        image=(fig.find('img') or {}).get('src','')
        if not safe(image,'assets.vogue.com'):
            continue
        intro=text(fig.find_next('p'))
        match=re.search(r"\b([A-ZÀ-Ž][a-zà-žA-Z'’\-]+(?: [A-ZÀ-Ž][a-zà-žA-Z'’\-]+){1,2}) (?:has|went|put|gave|wore|stepped|paired|made|chose|wandered|kept|brings?|proved|looked|showed|attended|took|opted|was|is|turned|dressed|knows|wants|added|wrapped|hit|brought|styled|arrived|donned|headed|nailed)\b",intro)
        if not match:
            continue
        name=match.group(1)
        products=[]
        for el in fig.find_all_next(['figure','div']):
            if el.name=='figure' and 'AssetEmbed' in ' '.join(el.get('class',[])):
                break
            if 'UnifiedProductCardWrapper' not in ' '.join(el.get('class',[])):
                continue
            p=vogue_product(el)
            if p:
                products.append(p)
            if len(products)>=5:
                break
        if products:
            looks.append(dict(person=name,date=when,kind='编辑选款',source='Vogue',url=VOGUE,
                              credit=text(fig.find('figcaption'))[:100] or 'Vogue',image=image,products=products,
                              context='Vogue 本期搭配清单，商品是编辑推荐的搭配选择。日期为专栏更新日，非拍摄日期。'))
    return looks


def seed():
    return json.loads((HERE/'initial/outfits.json').read_text())


def highlight():
    return json.loads((HERE/'look_edits.json').read_text())


def update(previous,now):
    from studio import look_market
    current=dict(previous or seed())
    errors=[]
    for name,interval,reader in [('vogue',6,vogue),('street',6,street),('grailed',1,look_market.refresh)]:
        last=current.get(name,{})
        try:
            if previous and last.get('time') and now-datetime.fromisoformat(last['time'])<timedelta(hours=interval):
                continue
            data=reader(now)
            if not data:
                raise ValueError('No usable items')
            if name!='grailed':
                # Use photo links as keys. One article can contain several different looks.
                merged={r['image']:r for r in last.get('data',[])}
                for item in data:
                    prior=merged.get(item['image'],item)
                    merged[item['image']]=dict(item,checked=now.isoformat(),date=min(item['date'],prior['date']))
                active=[r for r in merged.values() if fresh(r['date'],now)]
                data=sorted(active,key=lambda r:r['date'],reverse=True)[:42]
            current[name]=dict(time=now.isoformat(),data=data)
            print('Outfits',name,len(data),flush=True)
        except ISSUES as exc:
            errors.append(name)
            print('::warning::Kept previous outfit source',name,type(exc).__name__,flush=True)
    current['failed']=errors
    return current


def assemble(snapshot,now):
    state=snapshot.get('outfits') or seed()
    recent=highlight()
    for name in ('street','vogue'):
        recent.extend(dict(r) for r in state.get(name,{}).get('data',[]))
    recent=sorted([r for r in recent if fresh(r['date'],now)],key=lambda x:x['date'],reverse=True)
    archive=json.loads((HERE/'style_sources.json').read_text())
    for look in recent:
        products=look.get('products',[])
        brands=list(dict.fromkeys(p['brand'] for p in products))
        look['recent']=True
        look.setdefault('brands',brands)
        look.setdefault('category','')
        look['title']=look['person']+' · '+look['brands'][0]
        look['alt']=look['title']+' · '+look['kind']
        if not products:
            continue
        first=products[0]
        phrase=first['brand']+' '+first['title']
        look.setdefault('query',phrase[:95])
        if re.search(r'Rick Owens.*Geth.*Sunglasses',phrase,re.I):
            look['modelKey']='geth'
        if re.search(r'Raf Simons.*History of My World.*Parka',phrase,re.I):
            look.update(modelKey='history',category='大衣')
    models=state.get('grailed',{}).get('data',{})
    for r in recent+archive:
        if r.get('modelKey') in models:
            r['market']=models[r['modelKey']]
    status=dict(times={key:state[key]['time'] for key in ('street','vogue','grailed') if key in state},
                failed=state.get('failed',[]))
    return recent+archive,status
