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
        self.assertEqual(len(result['looks']), 6)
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

    def test_failed_source_retains_its_own_timestamp_and_no_private_fields(self):
        def fetch(brand, category, folder):
            if brand!='Vetements' or category!='Bomber':
                raise OSError('source unavailable')
            raw=dict(observed_at=NOW.isoformat(), query='Vetements bomber',
                     results=[dict(record(1,100),seller='private'),record(2,70,True)])
            (Path(folder)/'Vetements bomber.json').write_text(json.dumps(raw))
        previous=feed.initial()
        with patch.object(press,'update',return_value={}), patch('builtins.print'):
            fresh=feed.refresh(previous,fetch)
        self.assertEqual(len(fresh['failed']),7)
        self.assertEqual(fresh['feeds']['raf-early'],previous['feeds']['raf-early'])
        self.assertNotIn('seller',fresh['feeds']['Vetements bomber']['results'][0])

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
