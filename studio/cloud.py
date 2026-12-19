"""Read-only Streamlit page. Public snapshots are shared, browser choices stay on device."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen
import json
import os

import streamlit as st
import streamlit.components.v1 as components

from studio import analysis, public_feed, shops

URL = 'https://raw.githubusercontent.com/arepo7538/archive-selection-system/market-data/board.json'
HERE = Path(__file__).resolve().parent
component = components.declare_component('archive_market', path=str(HERE/'live_web'))


def revision():
    # Streamlit hashes the cached function itself, but not files read by its helpers.
    # Invalidate cached boards on a release even if marketplace timestamps didn't change.
    files = ('public_feed.py', 'market.py', 'pricing.py', 'editorial.json',
             'style_sources.json', 'market_reports.json', 'live_web/app.js',
             'attributes.py', 'vision.py', 'initial/vision.json', 'live_web/visual.js',
             'shops.py', 'live_web/shops.js', 'fx.py', 'live_web/fx.js',
             'outfits.py','look_market.py','look_edits.json','initial/outfits.json','live_web/looks.js')
    files += ('lab.py','analysis.py','live_web/index.html','live_web/research.js','live_web/style.css','live_web/archive.css')
    return tuple((HERE/name).stat().st_mtime_ns for name in files)


@st.cache_data(ttl=300, show_spinner=False, max_entries=1)
def latest(release):
    try:
        with urlopen(URL, timeout=8) as response:
            snapshot = public_feed.decode(response.read(12_000_000))
        return public_feed.board(snapshot)
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None


@st.cache_data(ttl=1800, show_spinner=False)
def backup(release):
    return public_feed.board(public_feed.initial())


@st.cache_data(ttl=3600, show_spinner=False)
def token(ebay_host):
    return shops.ebay_token(os.environ)


@st.cache_data(ttl=900, max_entries=140, show_spinner=False)
def quotes(provider, brand, category, ebay_host):
    result = shops.lookup(provider,brand,category,os.environ,lambda: token(ebay_host))
    if result['state'] not in ('ok','empty'):
        if result['state']=='auth' and provider=='eBay':
            token.clear()
        raise shops.ProviderError(result['state'])
    return dict(result,time=datetime.now(timezone.utc).isoformat())


def requested(request, previous):
    if not isinstance(request,dict):
        return None
    nonce = request.get('nonce')
    if type(nonce) is not int or nonce<=previous:
        return None
    brand, category = request.get('brand'),request.get('category')
    if shops.valid_query(brand,category):
        return nonce, brand, category


def query_shops(providers,brand,category,nonce):
    groups = {}
    checked = datetime.now(timezone.utc).isoformat()
    host = shops.ebay_host(os.environ)
    for provider in providers:
        try:
            groups[provider] = quotes(provider,brand,category,host)
        except shops.ProviderError as exc:
            groups[provider] = dict(state=str(exc),items=[])
    # A shared quote may have been fetched earlier than this session's request.
    checked = min(group.get('time',checked) for group in groups.values())
    return dict(brand=brand,category=category,groups=groups,nonce=nonce,
                checked=checked,ebay_host=host)


@st.fragment(run_every='5m')
def render():
    release = revision()
    loading = st.empty()
    if 'last_public_board' not in st.session_state:
        loading.caption('ARCHIVE  /  正在读取选品与行情…')
    data = latest(release)
    if data:
        st.session_state['last_public_board'] = (release, data)
    cached = st.session_state.get('last_public_board')
    prior = cached[1] if isinstance(cached, tuple) and cached[0] == release else None
    shown = data or prior or backup(release)
    loading.empty()
    newest = max(shown['sources'].values())
    old = datetime.now(timezone.utc) - datetime.fromisoformat(newest) > timedelta(minutes=95)
    if not data:
        status = '暂时无法读取更新，显示上次成功快照'
    elif old:
        status = '采集延迟，当前显示历史快照'
    elif shown['failed']:
        status = '部分来源更新失败，已保留上次快照'
    else:
        status = ''
    providers = shops.configured(os.environ)
    last = st.session_state.get('shop_quotes') if providers else None
    if last and (last.get('ebay_host') != shops.ebay_host(os.environ) or
                 set(last['groups']) != set(providers) or
                 datetime.now(timezone.utc)-datetime.fromisoformat(last['checked']) >= timedelta(minutes=15)):
        last = None
    enabled = bool(os.environ.get('DEEPSEEK_API_KEY'))
    payload = dict(shown,providers=providers,quotes=last,aiEnabled=enabled,
                   aiReport=st.session_state.get('public_report') if enabled else None)
    request = component(payload=json.dumps(payload, ensure_ascii=False, separators=(',', ':')), status=status,
                        view=st.query_params.get('view','market'), item=st.query_params.get('item',''),
                        key='public_market_v1', default=None)
    if enabled:
        report = analysis.requested(request, st.session_state.get('analysis_nonce',0), shown['cards'])
        if report:
            nonce, card, question = report
            st.session_state['analysis_nonce'] = nonce
            reply = dict(nonce=nonce,listing=card['id'],question=question,observed=card['observed'])
            try:
                reply['text'] = analysis.explain(card,question)
            except Exception:
                # Never propagate provider payloads or keys into the browser.
                reply['error'] = True
            st.session_state['public_report'] = reply
            st.rerun()
    query = requested(request,st.session_state.get('shop_nonce',0))
    if providers and query:
        nonce, brand, category = query
        st.session_state['shop_nonce'] = nonce
        st.session_state['shop_quotes'] = query_shops(providers,brand,category,nonce)
        st.rerun()
    st.caption('行情计划每 30 分钟采集，调度可能延迟。页面每 5 分钟检查更新。人民币金额按参考汇率估算，实际结算以支付机构为准，运费和税费另计。')
