"""Read-only Streamlit page. Public snapshots are shared, browser choices stay on device."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen
import json

import streamlit as st
import streamlit.components.v1 as components

from studio import public_feed

URL = 'https://raw.githubusercontent.com/arepo7538/archive-selection-system/market-data/board.json'
component = components.declare_component('archive_market', path=str(Path(__file__).with_name('live_web')))


@st.cache_data(ttl=300, show_spinner=False, max_entries=1)
def latest():
    try:
        with urlopen(URL, timeout=8) as response:
            snapshot = public_feed.decode(response.read(12_000_000))
        return public_feed.board(snapshot)
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None


@st.cache_data(ttl=1800, show_spinner=False)
def backup():
    return public_feed.board(public_feed.initial())


@st.fragment(run_every='5m')
def render():
    data = latest()
    if data:
        st.session_state['last_public_board'] = data
    shown = data or st.session_state.get('last_public_board') or backup()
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
    component(payload=json.dumps(shown, ensure_ascii=False, separators=(',', ':')), status=status,
              view=st.query_params.get('view','market'), key='public_market_v1', default=None)
    st.caption('公开行情按计划每 30 分钟采集，页面每 5 分钟检查更新。价格单位为美元，未含运费和税费。')
