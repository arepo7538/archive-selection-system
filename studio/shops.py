"""Read-only provider clients. Never persist tokens, raw responses or visitor queries."""
import math
from urllib.parse import urlparse

import requests
from studio import market

JP = {'牛仔夹克':'デニムジャケット','牛仔裤':'デニムパンツ','裤装':'パンツ','Bomber':'ボンバー',
      '针织':'ニット','卫衣':'パーカー','大衣':'コート','短袖':'Tシャツ','西装':'テーラードジャケット','夹克':'ジャケット'}
KEYS = {'eBay': ('EBAY_CLIENT_ID','EBAY_CLIENT_SECRET'),
        'Rakuten': ('RAKUTEN_APP_ID','RAKUTEN_ACCESS_KEY')}
IMAGES = {'eBay': {'i.ebayimg.com'},
          'Rakuten': {'image.rakuten.co.jp','thumbnail.image.rakuten.co.jp','shop.r10s.jp'}}
ORIGIN = 'https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app'


class ProviderError(ValueError):
    """Only this status, never a response body or authenticated URL, can reach the browser."""


def configured(env):
    return [name for name, keys in KEYS.items() if all(str(env.get(k) or '').strip() for k in keys)]


def request(method, url, **kwargs):
    result = requests.request(method,url,timeout=(4,8),allow_redirects=False,**kwargs)
    if result.status_code != 200:
        raise ProviderError({401:'auth',403:'permission',429:'limit',400:'parameters'}.get(result.status_code,'offline'))
    data = result.json()
    if not isinstance(data,dict):
        raise ProviderError('format')
    return data


def ebay_host(env):
    return 'sandbox.ebay.com' if env.get('EBAY_ENVIRONMENT') == 'sandbox' else 'ebay.com'


def ebay_token(env):
    response = request('POST','https://api.'+ebay_host(env)+'/identity/v1/oauth2/token',
                       auth=(env['EBAY_CLIENT_ID'],env['EBAY_CLIENT_SECRET']),
                       data={'grant_type':'client_credentials','scope':'https://api.ebay.com/oauth/api_scope'})
    if not response.get('access_token'):
        raise ProviderError('auth')
    return response['access_token']


def allowed(url, hosts):
    if not isinstance(url,str) or len(url)>2048 or any(c in url for c in ('\\','\n','\r','\t')):
        return False
    try:
        parsed = urlparse(url)
        return (parsed.scheme=='https' and parsed.hostname in hosts and
                not parsed.username and not parsed.password and parsed.port in (None,443))
    except ValueError:
        return False


def quote(title, amount, currency, url, host, image='', detail=''):
    try:
        price = float(amount)
    except (TypeError, ValueError, OverflowError):
        return None
    if (not allowed(url,{host,'www.'+host}) or not math.isfinite(price) or price <= 0
            or isinstance(amount,bool) or currency not in ('USD','JPY')
            or not isinstance(title,str) or not title.strip()):
        return None
    provider = 'Rakuten' if host=='item.rakuten.co.jp' else 'eBay'
    return dict(title=title.strip()[:180],price=price,currency=currency,url=url,
                image=image if allowed(image,IMAGES[provider]) else '',
                detail=detail[:72] if isinstance(detail,str) else '')


def ebay(brand,category,token,host):
    result = request('GET','https://api.'+host+'/buy/browse/v1/item_summary/search',
                     headers={'Authorization':'Bearer '+token,'X-EBAY-C-MARKETPLACE-ID':'EBAY_US'},
                     params={'q':market.query_for(brand,category) if category else brand,
                             'limit':12,'filter':'conditions:{USED},buyingOptions:{FIXED_PRICE}'})
    if not isinstance(result.get('itemSummaries',[]),list) or ('itemSummaries' not in result and result.get('total')!=0):
        raise ProviderError('format')
    rows = []
    for item in result.get('itemSummaries',[]):
        if not isinstance(item,dict):
            continue
        price, image = item.get('price'), item.get('image')
        if not isinstance(price,dict):
            continue
        rows.append(quote(item.get('title'),price.get('value'),price.get('currency'),
                          item.get('itemWebUrl'),host,
                          image.get('imageUrl') if isinstance(image,dict) else '',item.get('condition')))
    return rows


def rakuten(brand,category,env):
    origin = env.get('RAKUTEN_SITE_ORIGIN',ORIGIN).rstrip('/')
    result = request('GET','https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701',
                     headers={'accessKey':env['RAKUTEN_ACCESS_KEY'],'Origin':origin,'Referer':origin+'/'},
                     params={'applicationId':env['RAKUTEN_APP_ID'],'format':'json','formatVersion':2,
                             'keyword':' '.join(filter(None,(brand,JP.get(category), '中古'))),
                             'hits':12,'availability':1})
    items = result.get('Items',result.get('items'))
    if not isinstance(items,list):
        raise ProviderError('format')
    rows = []
    for raw in items:
        if not isinstance(raw,dict):
            continue
        item = raw.get('Item',raw.get('item',raw))
        if not isinstance(item,dict) or str(item.get('availability',1))!='1':
            continue
        images = item.get('mediumImageUrls') or item.get('smallImageUrls') or []
        image = images[0] if isinstance(images,list) and images else ''
        if isinstance(image,dict):
            image = image.get('imageUrl','')
        rows.append(quote(item.get('itemName'), item.get('itemPrice'),'JPY',item.get('itemUrl'),
                          'item.rakuten.co.jp',image,item.get('shopName')))
    return rows


def valid_query(brand,category):
    return (isinstance(brand,str) and brand in market.BRANDS and isinstance(category,str)
            and (category=='' or category in JP and category in market.TERMS))


def lookup(provider,brand,category,env,get_token):
    if not valid_query(brand,category) or provider not in configured(env):
        return dict(state='inactive',items=[])
    try:
        rows = ebay(brand,category,get_token(),ebay_host(env)) if provider=='eBay' else rakuten(brand,category,env)
        seen, items = set(), []
        for row in rows:
            if row and row['url'] not in seen:
                items.append(row)
                seen.add(row['url'])
            if len(items)==12:
                break
        result = dict(state='ok' if items else 'empty',items=items)
        if provider=='eBay' and ebay_host(env)=='sandbox.ebay.com':
            result['sandbox'] = True
        return result
    except ProviderError as exc:
        return dict(state=str(exc),items=[])
    except (ValueError, KeyError, TypeError, AttributeError, requests.RequestException):
        return dict(state='offline',items=[])


def search(brand,category,env,get_token):
    if not valid_query(brand,category):
        return {}
    return {provider:lookup(provider,brand,category,env,get_token)['items'] for provider in configured(env)}
