"""Offline checks for the public deployment. No requests, private data or tokens."""
from datetime import datetime, timezone
from importlib.util import find_spec
import json
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

from studio import public_feed as feed, press

NOW = datetime(2026, 12, 17, 12, tzinfo=timezone.utc)


def record(key, price, sold=False):
    return dict(id=key, title='Vetements Bomber', price=price, sold_price=price if sold else None,
                sold=sold, sold_at='2026-12-16' if sold else None)


def snapshot(*rows, stamp='2026-12-17T09:00:00+00:00'):
    return dict(feeds={'Vetements bomber':dict(query='Vetements bomber',
                observed_at=stamp, results=list(rows))}, history={})


class DeploymentTests(TestCase):
    def test_initial_public_board(self):
        seed = feed.initial()
        result = feed.board(feed.decode(json.dumps(seed)))
        self.assertEqual(len(result['brands']), 6)
        self.assertEqual(sum(bool(r['note']) for r in result['cards']), 27)
        self.assertGreaterEqual(len(result['looks']), 8)
        self.assertEqual(len({r['image'] for r in result['looks']}),len(result['looks']))
        for look in result['looks']:
            self.assertTrue(look['image'].startswith('https://'))
            self.assertTrue(look.get('imageSource',look['url']).startswith('https://'))
            self.assertTrue(look['credit'] and look['alt'])
        self.assertFalse(any(r['first'] or r['drop'] for r in result['cards']))
        self.assertTrue(all(not r['sold'] for r in result['cards']))
        self.assertTrue(all(r['url'].startswith('https://') for r in result['looks']+result['press']['news']+result['marketReports']))
        self.assertTrue(all(r['category'] in result['terms'] for r in result['cards']))
        self.assertTrue(all('price' not in r for r in result['marketReports']))
        self.assertTrue(all('seller' not in r for d in seed['feeds'].values() for r in d['results']))

    def test_drops_sold_new_and_missing_are_distinct(self):
        old = snapshot(record(1,500),record(2,600),record(3,400))
        old['history']=feed.track(old, old, NOW)
        new = snapshot(record(1,400),record(2,580,True),record(4,250),stamp=NOW.isoformat())
        history = feed.track(old,new,NOW)
        self.assertEqual(history['1']['was'],500)
        self.assertNotIn('first',history['1'])
        self.assertTrue(history['2']['sold'])
        self.assertNotIn('drop',history['2'])
        self.assertFalse(history['3']['sold'])
        self.assertEqual(history['4']['first'],NOW.isoformat())
        new['history']=history
        later=snapshot(record(1,450),stamp='2026-12-17T13:00:00+00:00')
        self.assertNotIn('drop',feed.track(new,later,NOW)['1'])

    @patch('studio.fx.daily', return_value=None)
    def test_failed_source_retains_its_own_timestamp_and_no_private_fields(self, _daily):
        def fetch(brand, category, folder):
            if brand!='Vetements' or category!='Bomber':
                raise OSError('source unavailable')
            raw=dict(observed_at=NOW.isoformat(), query='Vetements bomber',
                     results=[dict(record(1,100),seller='private'),record(2,70,True)])
            (Path(folder)/'Vetements bomber.json').write_text(json.dumps(raw))
        previous=feed.initial()
        with patch.object(press,'update',return_value={}), patch('studio.outfits.update',return_value={}), patch('builtins.print'):
            fresh=feed.refresh(previous,fetch)
        self.assertEqual(len(fresh['failed']),7)
        self.assertEqual(fresh['feeds']['raf-early'],previous['feeds']['raf-early'])
        self.assertNotIn('seller',fresh['feeds']['Vetements bomber']['results'][0])

    def test_ecb_daily_xml_and_stale_fallback(self):
        from io import BytesIO
        from studio import fx
        raw = b"""<Envelope xmlns="urn:ecb"><Cube><Cube time="2026-12-16">
            <Cube currency="JPY" rate="172.65"/><Cube currency="CNY" rate="7.1818"/>
            <Cube currency="USD" rate="1.0711"/><Cube currency="XXX" rate="1.2"/>
            </Cube></Cube></Envelope>"""
        with patch.object(fx,'urlopen',return_value=BytesIO(raw)):
            last=fx.update(None,NOW)
        self.assertEqual(last,dict(date='2026-12-16',JPY=172.65,CNY=7.1818,USD=1.0711))
        with patch.object(fx,'daily',side_effect=TimeoutError),patch('builtins.print'):
            self.assertEqual(fx.update(last,NOW), last)
            self.assertIsNone(fx.update(dict(last,date='2026-12-09'),NOW))
        for bad in [dict(last,USD=0),dict(last,JPY='nan'),dict(last,CNY=True),dict(last,date='2026-12-18'),{}]:
            self.assertIsNone(fx.checked(bad,NOW.date()))

    def test_headlines_are_not_evidence_of_a_matching_garment(self):
        self.assertEqual(press.label('An undercover police officer wore black')[0],[])
        self.assertEqual(press.label('Raf Simons at Prada')[0],[])
        self.assertEqual(press.label('Artist wears Helmut Lang denim jacket'),
                         (['Helmut Lang'],'穿搭线索','牛仔夹克'))

    @patch.dict(press.FEEDS,{'Sample':'https://example.com'},clear=True)
    def test_news_refresh_survives_one_offline_source(self):
        prev=dict(news=[dict(title='A fashion story',date='2026-12-16',url='https://example.com/a')])
        def fail(name):
            raise TimeoutError
        update=press.update(prev,NOW,reader=fail)
        self.assertEqual(update['news'],prev['news'])
        self.assertEqual(update['failed'],['Sample'])

    @patch.dict(press.FEEDS,{'Healthy':'https://example.com','Retry':'https://example.com'},clear=True)
    def test_partial_news_retry_keeps_hourly_schedule(self):
        stamp='2026-12-17T11:35:00+00:00'
        prev=dict(checked=stamp, failed=['Retry'], news=[], times={'Healthy':stamp})
        with patch.object(press,'parse',return_value=[]), patch.object(press,'read',return_value=b'xml') as read:
            result=press.update(prev,NOW,reader=read)
            read.assert_called_once_with('Retry')
            self.assertEqual(result['failed'],[])
            self.assertEqual(result['checked'],stamp)
            self.assertEqual(result['times'],{'Healthy':stamp,'Retry':NOW.isoformat()})
            self.assertIs(press.update(result,NOW,reader=read),result)
            read.assert_called_once_with('Retry')

    @patch.dict(press.FEEDS,{'Sample':'https://example.com'},clear=True)
    def test_headlines_only_and_duplicate_removal(self):
        if not find_spec('feedparser'):
            self.skipTest('feedparser not installed')
        item='<item><title>Artist wears Helmut Lang denim jacket</title><link>https://example.com/a</link><description>NO BODY</description><pubDate>Thu, 17 Dec 2026 09:00:00 GMT</pubDate></item>'
        data=('<rss version="2.0"><channel>'+item*2+item.replace('https://example.com/a','javascript:alert(1)')+'</channel></rss>').encode()
        fresh=press.update({},NOW,lambda name:data)
        self.assertEqual(len(fresh['news']),1)
        self.assertNotIn('NO BODY',json.dumps(fresh))


class PluginTests(TestCase):
    def test_index_is_bound_to_model_and_exact_photo(self):
        from studio import vision
        index = vision.seed()
        for code in index['entries'].values():
            self.assertTrue(vision.valid(code))
        self.assertGreater(len(index['entries']), 100)
        key = vision.key('https://media-assets.grailed.com/prd/listing/temp/test')
        code = next(iter(index['entries'].values()))
        sample = dict(sha=vision.SHA, entries={key:code})
        row = {'image':'https://media-assets.grailed.com/prd/listing/temp/test'}
        self.assertEqual(vision.indexed([row], sample),sample['entries'])
        self.assertFalse(vision.indexed([dict(image=row['image']+'x')],sample))
        self.assertFalse(vision.indexed([row], dict(sample,sha='alternate')))
        self.assertFalse(vision.valid('A'*684))
        with self.assertRaises(ValueError):
            vision.cover('https://example.com/x')

    def test_fashionpedia_title_matches(self):
        from studio.attributes import match
        self.assertEqual(match('Raf Simons distressed camo bomber'),[22,297,321])
        self.assertEqual(match('Undercover zippered blazer'),[17])
        self.assertNotIn(321,match('camomile jacket'))

    def test_apis_opt_in_and_distinct_from_sales(self):
        from studio import shops
        env={k:'unused' for keys in shops.KEYS.values() for k in keys}
        with patch.object(shops,'request') as req:
            self.assertEqual(shops.search('Raf Simons','Bomber',{},None),{})
            self.assertEqual(shops.search('unknown','Bomber',env,None),{})
            req.assert_not_called()
            req.side_effect=[{'itemSummaries':[dict(title='Raf',price={'value':'350','currency':'USD'},
                                                   itemWebUrl='https://www.ebay.com/itm/1')]},
                             {'Items':[dict(itemName='Raf',itemPrice=52000,itemUrl='https://item.rakuten.co.jp/a/b')]}]
            result=shops.search('Raf Simons','Bomber',env,lambda:'test')
            self.assertEqual(result['eBay'][0]['currency'],'USD')
            self.assertEqual(result['Rakuten'][0]['currency'],'JPY')
            self.assertNotIn('unused',json.dumps(result))
            self.assertNotIn('sold',json.dumps(result))
            self.assertIsNone(shops.quote('x',100,'USD','https://ebay.com.example.org/','ebay.com'))
            self.assertIsNone(shops.quote('x','nan','USD','https://ebay.com/','ebay.com'))

    def test_partial_keys_and_untrusted_queries_make_no_request(self):
        from studio import shops
        env=dict(RAKUTEN_APP_ID='x', RAKUTEN_ACCESS_KEY=' ',EBAY_CLIENT_ID='client')
        with patch.object(shops, 'request') as req:
            self.assertFalse(shops.configured(env))
            env['RAKUTEN_ACCESS_KEY']='test'
            self.assertEqual(shops.configured(env),['Rakuten'])
            for args in [('Rakuten',[],''),('Rakuten','Raf Simons','invalid'),
                         ('eBay','Raf Simons',''),('unknown','Helmut Lang','')]:
                self.assertEqual(shops.lookup(*args,env,None),dict(state='inactive',items=[]))
            req.assert_not_called()

    def test_rakuten_current_response_and_unavailable_listings(self):
        from studio import shops
        env=dict(RAKUTEN_APP_ID='app',RAKUTEN_ACCESS_KEY='private')
        image='https://thumbnail.image.rakuten.co.jp/example.jpg'
        item=dict(itemName='denim',itemPrice=22000,shopName='shop',availability=1,
                  itemUrl='https://item.rakuten.co.jp/store/1/',mediumImageUrls=[dict(imageUrl=image)])
        unavailable=dict(item,itemUrl='https://item.rakuten.co.jp/store/2/',availability=0)
        with patch.object(shops,'request',return_value={'items':[item,item,unavailable,None]}) as req:
            result=shops.lookup('Rakuten','Helmut Lang','牛仔夹克',env,None)
        self.assertEqual(result['state'],'ok')
        self.assertEqual(len(result['items']),1)
        self.assertEqual(result['items'][0]['image'],image)
        self.assertEqual(result['items'][0]['price'],22000)
        self.assertTrue(req.call_args.args[1].endswith('/20260701'))
        self.assertEqual(req.call_args.kwargs['headers']['accessKey'],'private')
        self.assertEqual(req.call_args.kwargs['params']['keyword'],'Helmut Lang デニムジャケット 中古')
        self.assertNotIn('private',json.dumps(result))
        self.assertNotIn('accessKey',req.call_args.kwargs['params'])

    def test_ebay_production_and_sandbox_separate_hosts(self):
        from studio import shops
        for mode,host in [('production','ebay.com'),('sandbox','sandbox.ebay.com')]:
            env=dict(EBAY_CLIENT_ID='id',EBAY_CLIENT_SECRET='secret',EBAY_ENVIRONMENT=mode)
            url='https://www.'+host+'/itm/1'
            item=dict(title='hoodie',price=dict(value='500',currency='USD'),itemWebUrl=url,
                      image=dict(imageUrl='https://i.ebayimg.com.evil.example/photo'))
            with patch.object(shops,'request') as req:
                req.side_effect=[dict(access_token='private'),{'itemSummaries':[item]}]
                data=shops.lookup('eBay','Raf Simons','',env,lambda:shops.ebay_token(env))
            for call in req.call_args_list:
                self.assertTrue(call.args[1].startswith('https://api.'+host+'/'))
            self.assertEqual(bool(data.get('sandbox')),mode=='sandbox')
            self.assertEqual(data['items'][0]['image'],'')
            self.assertEqual(req.call_args.kwargs['params']['q'],'Raf Simons')
            self.assertNotIn('private',json.dumps(data))

    def test_error_status_and_redaction_are_provider_specific(self):
        from studio import shops
        env={k:'hidden' for keys in shops.KEYS.values() for k in keys}
        with patch.object(shops.requests,'request') as req:
            for code,state in [(401,'auth'),(403,'permission'),(429,'limit'),(503,'offline')]:
                req.return_value.status_code=code
                req.return_value.text='hidden'
                result=shops.lookup('eBay','Raf Simons','',env,lambda:'hidden')
                self.assertEqual(result,dict(state=state,items=[]))
                self.assertFalse(req.call_args.kwargs['allow_redirects'])
            req.return_value.status_code=200
            req.return_value.json.return_value={'items':[]}
            self.assertEqual(shops.lookup('Rakuten','Raf Simons','',env,None)['state'],'empty')
            req.side_effect=shops.requests.Timeout('authenticated URL contains hidden')
            self.assertEqual(shops.lookup('Rakuten','Raf Simons','',env,None),dict(state='offline',items=[]))

    def test_rsshub_fallback_is_marked(self):
        with patch.object(press,'parse',return_value=[]),patch.object(press,'download',return_value=b'xml') as fallback:
            news,used=press.collect(press.HUB,NOW,lambda _: (_ for _ in ()).throw(TimeoutError()))
            self.assertTrue(used)
            self.assertIn('fashionnetwork.com',fallback.call_args.args[0])
            self.assertEqual(news,[])


class OutfitTests(TestCase):
    def test_sitemap_and_item_links_only_accept_expected_hosts(self):
        from studio import outfits
        xml = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join(
            f'<url><loc>https://{path}</loc></url>' for path in [
                'whatsonthestar.com/outfit/one', 'other.example/outfit/two',
                'whatsonthestar.com/outfit/three', 'whatsonthestar.com/outfit/one']) + '</urlset>'
        self.assertEqual(outfits.recent_pages(xml),[outfits.STAR+'/outfit/one',outfits.STAR+'/outfit/three'])
        self.assertFalse(outfits.safe('https://cna.st@other.example/item','cna.st'))
        self.assertFalse(outfits.safe('javascript:alert(1)','cna.st'))

    def test_outfit_and_seller_evidence(self):
        from studio import outfits
        body = """<meta property="og:image" content="https://cdn.whatsonthestar.com/1.jpg">
           <div>Performer<span class="outfit-date">December 10, 2026 · Paris</span></div>
           <a href="/item/a"><i class="brand-name">Raf Simons</i>
             <span class="item-name">History of My World Parka</span> $1,100</a>"""
        offer = """<script type="application/ld+json">{"@type":"Product","offers":{
          "priceCurrency":"USD","price":"995","availability":"https://schema.org/InStock",
          "seller":{"name":"Example"}}}</script>"""
        url=outfits.STAR+'/outfit/person'
        item=outfits.star_look(body,url,NOW,lambda u:offer)
        self.assertEqual(item['person'],'Performer')
        product=item['products'][0]
        self.assertEqual((product['price'],product['store'],product['kind']),(995,'Example','source'))
        self.assertTrue(product['stock'])
        self.assertEqual(outfits.star_item(offer.replace('InStock','SoldOut'),url),{'sold':True})
        self.assertIsNone(outfits.star_look(body.replace('2026','2025'),url,NOW))
        self.assertIsNone(outfits.star_look(body.replace('2026','2027'),url,NOW))

    def test_editor_picks_stay_with_their_own_photo(self):
        from studio import outfits
        def block(key):
            return f"""<figure class="AssetEmbed"><img src="https://assets.vogue.com/{key}.jpg"></figure>
              <p>{key} Doe wore a coat.</p><div class="UnifiedProductCardWrapper">
              <p>Label</p><h3>{key} coat</h3>
              <a data-testid="Button" href="https://cna.st/a"><p>Retail</p> $400 $300</a></div>"""
        body='<article><time datetime="2026-12-16"></time>'+block('Jane')+block('John')+'</article>'
        items=outfits.vogue(NOW,lambda u:body)
        self.assertEqual([r['person'] for r in items],['Jane Doe','John Doe'])
        self.assertEqual([p['title'] for p in items[0]['products']],['Jane coat'])
        self.assertEqual(items[0]['products'][0]['kind'],'editor')
        self.assertEqual(items[0]['products'][0]['price'],300)

    def test_retries_keep_good_sources_and_do_not_redate_photos(self):
        from studio import outfits,look_market
        state=outfits.seed()
        for name in ('vogue','street','grailed'):
            state[name]['time']='2026-12-16T00:00:00+00:00'
        first=state['vogue']['data'][0]
        repeated={**first,'date':'2026-12-17'}
        with patch.object(outfits,'street',side_effect=TimeoutError()) as street, \
                patch.object(look_market,'refresh',return_value={'ny':{}}) as prices, \
                patch.object(outfits,'vogue',return_value=[repeated]) as media,patch('builtins.print'):
            new=outfits.update(state,NOW)
            again=outfits.update(new,NOW)
        self.assertEqual(again['failed'],['street'])
        self.assertEqual(again['street'],state['street'])
        self.assertEqual([r['date'] for r in again['vogue']['data'] if r['image']==first['image']],[first['date']])
        self.assertEqual((street.call_count,prices.call_count,media.call_count),(2,1,1))

    def test_grailed_filters_versions_and_separates_asking_prices(self):
        from studio import look_market
        item=dict(id=42,title='Raf Simons AW01 Riot Camo Bomber',designer='Raf Simons',
                  image='https://media-assets.grailed.com/img',sold=False,price=9500)
        for suffix in (' Inspired',' White',' Redux',' Snow',' Reconstructed'):
            self.assertFalse(look_market.matches(dict(item,title=item['title']+suffix),'riot'))
        self.assertFalse(look_market.matches(dict(item,title='Raf by Raf Simons Jeans'),'jeans'))
        self.assertFalse(look_market.matches(dict(item,designer='Balenciaga',title='City Black Leather Sneakers'),'city'))
        sold=[dict(item,id=n,image='',sold=True,sold_price=500+n*100,sold_at='2026-12-01T00:00:00Z') for n in range(5)]
        few=look_market.offers([item]+sold[:4],'riot',NOW)
        self.assertNotIn('median',few)
        data=look_market.offers([item,item]+sold+[sold[1]],'riot',NOW)
        self.assertEqual((data['count'],data['median'],len(data['offers'])),(5,700,1))
        self.assertEqual(data['offers'][0]['kind'],'candidate')
