"""Read-only marketplace API adapters. No keys, queries or quotes go into public snapshots."""
import math
from urllib.parse import urlparse

import requests
from studio import market

JP = {'牛仔夹克':'デニムジャケット','牛仔裤':'デニムパンツ','裤装':'パンツ','Bomber':'ボンバー',
      '针织':'ニット','卫衣':'パーカー','大衣':'コート','短袖':'Tシャツ','西装':'テーラードジャケット','夹克':'ジャケット'}
KEYS = {'eBay':('EBAY_CLIENT_ID','EBAY_CLIENT_SECRET'),
        'Rakuten':('RAKUTEN_APP_ID','RAKUTEN_ACCESS_KEY')}


def configured(env):
    return [name for name,keys in KEYS.items() if all(env.get(key) for key in keys)]


def request(method, url, **kwargs):
    result = requests.request(method,url,timeout=(4,8),allow_redirects=False,**kwargs)
    if result.status_code != 200:
        raise ValueError('Provider unavailable')
    data = result.json()
    if not isinstance(data,dict):
        raise ValueError('Invalid marketplace response')
    return data


def ebay_token(env):
    response = request('POST','https://api.ebay.com/identity/v1/oauth2/token',
                       auth=(env['EBAY_CLIENT_ID'],env['EBAY_CLIENT_SECRET']),
                       data={'grant_type':'client_credentials','scope':'https://api.ebay.com/oauth/api_scope'})
    return response['access_token']


def quote(title, amount, currency, url, host):
    try:
        parsed = urlparse(url)
        price = float(amount)
        if (parsed.scheme!='https' or parsed.hostname not in (host, 'www.'+host)
                or not math.isfinite(price) or price <= 0 or currency not in ('USD','JPY')
                or not isinstance(title,str) or not title.strip()):
            return None
    except (TypeError, ValueError, AttributeError):
        return None
    return dict(title=title[:150],price=price,currency=currency,url=url)


def ebay(brand,category,token):
    result = request('GET','https://api.ebay.com/buy/browse/v1/item_summary/search',
                     headers={'Authorization':'Bearer '+token,'X-EBAY-C-MARKETPLACE-ID':'EBAY_US'},
                     params={'q':market.query_for(brand,category),'limit':5,'filter':'conditions:{USED}'})
    return [quote(i.get('title'),i.get('price',{}).get('value'),i.get('price',{}).get('currency'),
                  i.get('itemWebUrl'),'ebay.com') for i in result.get('itemSummaries',[])]


def rakuten(brand,category,env):
    result = request('GET','https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260401',
                     headers={'accessKey':env['RAKUTEN_ACCESS_KEY']},
                     params={'applicationId':env['RAKUTEN_APP_ID'],'format':'json','formatVersion':2,
                             'keyword':brand+' '+JP[category]+' 中古','hits':5,'availability':1})
    return [quote(i.get('itemName'),i.get('itemPrice'),'JPY',i.get('itemUrl'),'item.rakuten.co.jp')
            for i in result.get('Items',result.get('items',[]))]


def search(brand,category,env,get_token):
    if not market.query_for(brand,category) or category not in JP:
        return {}
    out = {}
    for provider in configured(env):
        try:
            rows = ebay(brand,category,get_token()) if provider=='eBay' else rakuten(brand,category,env)
            out[provider] = [row for row in rows if row][:5]
        except (ValueError, KeyError, TypeError, AttributeError, requests.RequestException):
            out[provider] = None
    return out
