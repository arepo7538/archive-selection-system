"""The public dashboard and scheduled job use only marketplace data, never the personal library."""
from datetime import date, datetime, timezone, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import sys

from personal_agent import raf
from personal_agent.designers import ROUTES
from studio import attributes, fx, lab, market, outfits, pricing, press, vision

HERE = Path(__file__).resolve().parent
SOURCES = {
    'Balenciaga bomber': ('Balenciaga', 'Bomber'),
    'Balenciaga denim jacket': ('Balenciaga', '牛仔夹克'),
    'Vetements bomber': ('Vetements', 'Bomber'),
    'Vetements jacket': ('Vetements', '夹克'),
    'raf-early': (raf.BRAND, '夹克'),
    **{brand + '-archive': (brand, '夹克') for brand in market.ARCHIVE_TERMS},
}
FIELDS = 'id title size condition sold_price sold_at repost_id sold price designer department image'.split()
EXCLUDE = re.compile(r'\b(?:womens?|ladies|girls?|vintage|kids?|bootleg|replica|fake|four legs?)\b', re.I)
NOTES = json.loads((HERE / 'editorial.json').read_text(encoding='utf-8'))


def initial():
    return dict(version=1, feeds={k: json.loads((HERE/'initial'/(k+'.json')).read_text())
                                  for k in SOURCES}, history={}, failed=[],
                press=json.loads((HERE/'initial'/'press.json').read_text()))


def reports(key, raw):
    brand, category = SOURCES[key]
    if brand == raf.BRAND or brand in market.ARCHIVE_TERMS:
        return market.split_archive(raw, brand)
    return {key: market.summarize(raw, brand, category)}


def decode(text):
    snapshot = json.loads(text)
    if snapshot['version'] != 1 or set(snapshot['feeds']) != set(SOURCES):
        raise ValueError('Unexpected snapshot format')
    for raw in snapshot['feeds'].values():
        if not isinstance(raw['results'], list) or not datetime.fromisoformat(raw['observed_at']).tzinfo:
            raise ValueError('Invalid feed')
    return snapshot


def records(snapshot):
    # Old data from an unavailable feed cannot mark a newer listing sold, or trigger a price drop.
    result = {}
    for key, raw in snapshot['feeds'].items():
        stamp = raw['observed_at']
        for group, sample in reports(key, raw).items():
            for row in sample['rows']:
                previous = result.get(row['id'])
                if not previous or (stamp, row['sold']) > (previous[0], previous[2]['sold']):
                    result[row['id']] = (stamp, group, row)
    return result


def track(previous, current, now):
    """Index first sightings and price changes. Falling out of search does not mean sold."""
    before = records(previous)
    history = {key: dict(value) for key, value in previous['history'].items()
               if datetime.fromisoformat(value['seen']) >= now - timedelta(days=30)}
    for key, (stamp, group, row) in records(current).items():
        old = history.get(key, {})
        if not old and key in before:
            old = dict(price=before[key][2]['amount'], sold=before[key][2]['sold'])
        if old.get('seen', '') > stamp:
            continue
        if not old and previous['feeds']:
            old['first'] = stamp
        if not row['sold'] and old.get('price') and not old['sold'] and row['amount'] != old['price']:
            if row['amount'] < old['price']:
                old.update(drop=stamp, was=old['price'])
            else:
                old.pop('drop', None)
                old.pop('was', None)
        old.update(seen=stamp, price=row['amount'], sold=row['sold'])
        history[key] = old
    return history


def refresh(previous, fetch=market.fetch):
    feeds = dict(previous['feeds'])
    failed = []
    with TemporaryDirectory() as tmp:
        for key, (brand, category) in SOURCES.items():
            try:
                fetch(brand, category, Path(tmp))
                raw = json.loads((Path(tmp)/(key+'.json')).read_text())
                clean = [{k: r[k] for k in FIELDS if k in r and r[k] is not None} for r in raw['results']]
                data = dict(query=raw['query'], observed_at=raw['observed_at'], results=clean)
                captured = datetime.fromisoformat(data['observed_at'])
                if not captured.tzinfo or captured > datetime.now(timezone.utc) + timedelta(minutes=5):
                    raise ValueError('Invalid observation time')
                rows = [r for s in reports(key, data).values() for r in s['rows']]
                if not any(r['sold'] for r in rows) or not any(not r['sold'] for r in rows):
                    raise ValueError('Incomplete market response')
                feeds[key] = data
                print(key, len(rows), flush=True)
            except (OSError, ValueError, KeyError, TypeError, TimeoutError) as exc:
                failed.append(key)
                print('Kept previous feed:', key, type(exc).__name__, flush=True)
    now = datetime.now(timezone.utc)
    current = dict(version=1, feeds=feeds, failed=failed,
                   outfits=outfits.update(previous.get('outfits'),now),
                   fx=fx.update(previous.get('fx'), now),
                   press=press.update(previous.get('press', {}), now))
    current['vision'] = previous.get('vision') or vision.seed()
    current['history'] = track(previous, current, now)
    prior = lab.ledger(previous['feeds'], records(previous), previous.get('ledger', []))
    current['ledger'] = lab.ledger(feeds, records(current), prior)
    cards = compile_market(current)['cards']
    current['forecasts'] = lab.freeze(previous.get('forecasts', {}), cards, datetime.now(timezone.utc))
    if failed:
        print('::warning::Retained older marketplace feeds: ' + ', '.join(failed))
    return current


def compile_market(snapshot):
    sources = {key: raw['observed_at'] for key, raw in snapshot['feeds'].items()}
    rows = records(snapshot)
    closed = lab.ledger(snapshot['feeds'], rows, snapshot.get('ledger', []))
    end = date.fromisoformat(max(sources.values())[:10])
    sales, samples, inputs = {}, {}, {}
    for key, raw in snapshot['feeds'].items():
        split = reports(key, raw)
        inputs[key] = dict(raw=len(raw['results']), kept=sum(len(s['rows']) for s in split.values()))
        for group, sample in split.items():
            samples[group] = dict(sample, rows=[])
    for r in closed:
        group = market.query_for(r['brand'], r['category'])
        sample = samples.setdefault(group, dict(brand=r['brand'], category=r['category'],
                                                observed=end.isoformat(), rows=[]))
        sample['rows'].append(r)
        sales[r['id']] = [r[k] for k in ('title','amount','date','size','brand','category')]
    benchmark, validation = lab.replay({s['brand']+'|'+s['category']:s for s in samples.values()}, end)
    cards = []
    for key, (stamp, group, row) in rows.items():
        if row['sold'] or EXCLUDE.search(row['title']):
            continue
        note = NOTES.get(key)
        if note and not row['image'].endswith('/' + note['cover']):
            note = None
        sample = samples[group]
        forecast = lab.predict(row, sample, end, benchmark['chosen'])
        f = pricing.evaluate(dict(row, note=note), sample, prediction=forecast)
        error = validation.get(sample['brand']+'|'+sample['category'], {}).get('mdape')
        event = snapshot['history'].get(key, {})
        cards.append(dict(**row, brand=sample['brand'], category=sample['category'],
                          pricing=f, error=error, observed=stamp,
                          name=note['name'] if note else row['title'], note=note['text'] if note else '',
                          first=event.get('first'), drop=event.get('drop'), was=event.get('was')))
    order = {key: index for index, key in enumerate(NOTES)}
    cards.sort(key=lambda item: order.get(item['id'],len(order)))
    quality = dict(raw=sum(i['raw'] for i in inputs.values()), normalized=len(rows),
                   sold=len(closed), active=len(cards), priced=sum(c['pricing']['price'] is not None for c in cards),
                   retained=sum(r['id'] not in rows for r in closed), inputs=inputs)
    benchmark['forward'] = lab.prospective(snapshot.get('forecasts',{}),sales)
    return dict(benchmark=benchmark, quality=quality, cards=cards, sales=sales,
                validation=validation, sources=sources, failed=snapshot['failed'])


def board(snapshot):
    result = compile_market(snapshot)
    cards = result['cards']
    features = vision.indexed(cards, snapshot.get('vision') or vision.seed())
    for item in cards:
        item['vector'] = features.get(vision.key(item['image']))
        item['attrs'] = attributes.match(item['title'])
    looks,look_status=outfits.assemble(snapshot,datetime.now(timezone.utc))
    return dict(**result,
                fx=fx.checked(snapshot.get('fx'), datetime.now(timezone.utc).date()),
                attrs=attributes.NAMES, model=dict(url=vision.MODEL, sha=vision.SHA),
                press=snapshot.get('press', {}), looks=looks,lookStatus=look_status,
                marketReports=json.loads((HERE/'market_reports.json').read_text()), terms=market.TERMS,
                brands=list(ROUTES.values()), collections=raf.COLLECTIONS,
                sold=[key for key, rec in snapshot['history'].items() if rec['sold']])


if __name__ == '__main__':
    path = Path(sys.argv[1])
    data = refresh(decode(path.read_text()) if path.is_file() else initial())
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('},{', '},\n{')+'\n')
