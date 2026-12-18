"""Run the extension in a fresh Chromium profile on completely offline fixture pages."""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT/'studio/xianyu_extension'
WEB = ROOT/'studio/live_web'
SITE = 'https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app'
FRAME = '/~/+/component/studio.cloud.archive_market/index.html'
HTML = """<!doctype html><html><body>
    <a href="https://www.goofish.com/item?id=12345678"><span class="main-title--abc">{title}</span>
        <div class="price-wrap--fixture"><span>¥</span> 2,735.50</div></a>
    <a href="https://www.goofish.com/item?id=12345679"><span class="main-title--abc">Margiela 5 Zip 高仿 皮衣</span>
        <span class="price-wrap--fixture">¥230</span></a>
    <a href="https://www.goofish.com/item?id=12345680"><span class="main-title--abc">Margiela 5 Zip 皮衣</span>
        <span class="price-wrap--fixture">¥1800</span>已售出</a>
    </body></html>"""


def demo():
    prices=dict(advice='建议议价',reason='',scope='同类',ids=[],count=0,price=None)
    cards=[dict(id=str(n),brand=brand,title=title,name=title,amount=800,category='夹克',
                observed='2026-12-18T08:01:00Z',attrs=[],pricing=prices,note='测试卡')
           for n,(brand,title) in enumerate([('Maison Margiela','Maison Margiela 5 Zip Leather Jacket'),
             ('Helmut Lang','Helmut Lang AW99 Astro Biker Jacket'),('Raf Simons','Raf Simons AW01 Riot Camo Bomber')])]
    from datetime import datetime, timezone
    now=datetime.now(timezone.utc).isoformat()
    feed=dict(cards=cards,brands=[item['brand'] for item in cards],terms={'夹克':'jacket'},
              fx=dict(date=now[:10],CNY=7,USD=1,JPY=150),providers=[],sold=[],press={'news':[]},
              looks=[],collections={},attrs=[],sources={'test':now},failed=[])
    return f'''<iframe src="{FRAME}" style="width:99%;height:2400px"></iframe>
    <script>window.addEventListener("message",e=>{{
        if(e.data.type==="streamlit:componentReady")e.source.postMessage({{
        type:"streamlit:render",args:{{view:"shops",status:"",payload:{json.dumps(json.dumps(feed))}}}
        }},"{SITE}")}})</script>'''


def test_extension():
    with sync_playwright() as pw, TemporaryDirectory() as folder:
        state='ok'
        hits=[]
        class Search(BaseHTTPRequestHandler):
            def do_GET(self):
                if not self.path.startswith('/search?'):
                    return self.send_error(404)
                hits.append(self.path)
                title='Helmut Lang AW99 Astro 机车夹克' if 'Helmut' in self.path else '马吉拉 5zip 黑色皮衣'
                self.send_response(200)
                self.send_header('Content-Type','text/html; charset=utf-8')
                self.send_header('Cache-Control','no-store')
                self.end_headers()
                self.wfile.write((HTML.format(title=title) if state=='ok' else '<h1>扫码登录</h1>').encode())
            def log_message(self,*args):
                pass
        # Extension-initiated tabs may not pass through Playwright's routing.
        server=ThreadingHTTPServer(('127.0.0.1',0),Search)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        local=f'http://127.0.0.1:{server.server_port}'
        fixture=Path(folder)/'extension'
        fixture.mkdir()
        for path in EXT.glob('*.*'):
            if path.name.startswith('.'):
                continue
            data=path.read_text()
            if path.name=='worker.js':
                data=data.replace('https://www.goofish.com/search?',local+'/search?')
            if path.name=='manifest.json':
                data=data.replace('https://www.goofish.com/search*','http://127.0.0.1/search*')
            (fixture/path.name).write_text(data)
        ctx=pw.chromium.launch_persistent_context(str(Path(folder)/"profile"),channel='chromium',headless=True,
            executable_path=os.environ.get('ARCHIVE_CHROMIUM'),viewport={'width':1350,'height':950},
            args=['--disable-extensions-except='+str(fixture),'--load-extension='+str(fixture)])
        def handler(route):
            from urllib.parse import urlsplit
            url=route.request.url
            if url==SITE+'/':
                route.fulfill(body=demo(),content_type='text/html')
            elif url.startswith(SITE+FRAME.rsplit('/',1)[0]+'/'):
                route.fulfill(path=WEB/Path(urlsplit(url).path).name)
            elif url.startswith(local+'/'):
                route.continue_()
            else:
                route.abort()
        ctx.route('**/*',handler)
        page=ctx.pages[0]
        page.on('pageerror',lambda e: print('pageerror',e))
        page.goto(SITE+'/')
        frame=page.frame_locator('iframe')
        button=frame.locator('[data-xy-fetch]').first
        button.wait_for(timeout=9000)
        assert not hits
        button.click()
        card=frame.locator('.xy-candidate')
        try:
            card.first.wait_for(timeout=16000)
        except Exception:
            print('fixture result',frame.locator('.xy-auto').inner_text(),hits)
            raise
        assert card.count()==1,card.all_inner_texts()
        assert '2,735.5' in card.inner_text() and '低 ¥2,864' in card.inner_text(),card.inner_text()
        assert card.get_attribute('href')=='https://www.goofish.com/item?id=12345678'
        print('Single listing and yuan difference OK')
        frame.locator('[data-compare]').select_option(index=1)
        assert card.count()==0
        frame.locator('[data-mode=market]').click()
        for n in [0,1,2]:
            frame.locator('article').nth(n).locator('[data-vote="keep"]').click()
        frame.locator('[data-tab=keep]').click()
        state='login'
        frame.locator('[data-xy-batch]').click()
        frame.locator('.xy-batch small').filter(has_text='已暂停').wait_for(timeout=18000)
        assert len(hits)==2 and 'Helmut' in hits[-1],hits
        assert '登录' in frame.locator('.xy-results').nth(1).inner_text()
        print('Batch paused on login and previous quote reused')
        state='ok'
        page.bring_to_front()
        frame.locator('[data-xy-batch]').click()
        frame.locator('.xy-batch small').filter(has_text='已查 2 件').wait_for(timeout=23000)
        assert len(hits)==4
        assert frame.locator('.xy-candidate').count()==2
        assert '未找到' in frame.locator('.xy-results').nth(2).inner_text()
        page.set_viewport_size({'width':390,'height':880})
        assert frame.locator('body').evaluate('el=>el.scrollWidth<=innerWidth+1')
        print('Resume, scoped results, no false matches and mobile layout OK')
        ctx.close()
        server.shutdown()
        server.server_close()


if __name__=='__main__':
    test_extension()
