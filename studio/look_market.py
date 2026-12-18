"""Query specific outfit models and separate seller claims from verified sales."""
from datetime import datetime, timedelta
import re
from statistics import median

from studio import market

# Query, required title tokens (AND), exclusions, and the degree of evidence.
MODELS = {
    'riot': ('Raf Simons Riot camo bomber', [r'riot',r'camo',r'bomber|ma-?1',r'01|2001'],r'snow|white|maroon|detachable|hoodie', 'candidate'),
    'ny': ('Raf Simons I love NY', [r'i\s*(?:love|♥|❤)',r'\bny\b|new york',r'sweater|knit'],r'tee|shirt|cream|white|pink|hoodie','candidate'),
    'metal': ('Vetements metal hoodie',[r'metal',r'hoodie',r'\bog\b|original|2016|aw16|fw16'],r'seoul|skull|tour|zip|red|purple|blue|pink|white','series'),
    'prada': ('Prada nylon anorak',[r'nylon',r'anorak|pullover'],r'bag|vest|pants|red|yellow|blue|tan\b|orange|pravda|green|white|pink','series'),
    'waves': ('Raf Simons Waves sweater',[r'waves',r'sweater|knit'],r'hoodie|shirt|paisley','series'),
    'jeans': ('Raf Simons jeans',[r'jeans|denim pants'],r'jacket|shirt|shorts','similar'),
    'city': ('Balenciaga city black',[r'\bcity\b',r'black',r'bag|purse|tote|leather'],r'sabot|wallet|pouch|sunglasses|shoes|boots|sneaker','series'),
    'baguette': ('Fendi sequin baguette',[r'sequin',r'baguette'],r'charm|strap only','series'),
    'speedy': ('Louis Vuitton speedy',[r'\bspeedy\b'],r'charm|strap only|keychain','series'),
    'geth': ('Rick Owens geth sunglasses',[r'geth',r'shades|sunglasses|eyewear'],r'white|red|silver|green|performa','candidate'),
    'history': ('Raf Simons history parka',[r'history',r'parka'],r'hoodie|shirt','candidate'),
}
BRANDS = {'Raf Simons':'raf simons','Vetements':'vetements','Prada':'prada','Balenciaga':'balenciaga',
          'Fendi':'fendi','Louis Vuitton':'louis vuitton','Rick Owens':'rick owens'}
REJECT = re.compile(r'\b(?:inspired|style|rep(?:lica)?|fake|bootleg|custom|print only|looking for|reprint|similar|wanted|dupe|sample|homage|tribute|repro|reissue|reconstructed|redux)\b',re.I)


def matches(row, key):
    query, required, exclude, _ = MODELS[key]
    title=str(row.get('title') or '').lower()
    designer=str(row.get('designer') or '').lower()
    brand=next(v for k,v in BRANDS.items() if query.startswith(k+' '))
    if brand=='raf simons' and re.search(r'by raf|raf raf|calvin klein|eastpak|adidas|\bredux\b|\bprada\b|\bsimons? for\b',title+' '+designer):
        return False
    return (brand in designer and not REJECT.search(title) and not re.search(exclude,title)
            and all(re.search(w,title) for w in required))


def offers(rows,key,now):
    sold,listed=[],[]
    seen=set()
    for row in rows:
        if not matches(row,key):
            continue
        uid=str(row.get('id',''))
        image=str(row.get('image') or '')
        markers={uid,str(row.get('repost_id') or uid)}
        if image:
            markers.add(image)
        if not uid.isdigit() or markers & seen:
            continue
        amount=row.get('sold_price' if row['sold'] else 'price')
        if type(amount) not in (int,float) or not (0 < amount < 1_000_000):
            continue
        if row['sold']:
            try:
                when=datetime.fromisoformat(row['sold_at'].replace('Z','+00:00'))
                if not now-timedelta(days=730)<=when<=now:
                    continue
            except (TypeError,ValueError,AttributeError):
                continue
            sold.append(amount)
        elif image.startswith('https://media-assets.grailed.com/'):
            listed.append(dict(title=row['title'][:140],image=image,price=amount,size=str(row.get('size') or '')[:22],
                               store='Grailed',kind=MODELS[key][-1],url='https://www.grailed.com/listings/'+uid))
        seen.update(markers)
    listed.sort(key=lambda x:x['price'])
    info=dict(offers=listed[:4],count=len(sold),observed=now.isoformat())
    if len(sold)>=5 and MODELS[key][-1]!='similar':
        mid=median(sold)
        info.update(median=mid,spread=median(abs(x-mid) for x in sold)/mid)
    return info


def refresh(now,search=market.search):
    data={}
    keys=list(MODELS)
    for start in range(0,len(keys),6):
        batch=keys[start:start+6]
        rows=search([MODELS[k][0] for k in batch],35)
        if not rows:
            raise ValueError('Incomplete Grailed model search')
        for key in batch:
            data[key]=offers(rows,key,now)
    return data
