"""Offline Chrome extension integration test. No real accounts or OS alerts."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from xianyu_browser import demo, EXT, WEB, SITE, FRAME


def run():
    now = datetime.now(timezone.utc).isoformat()
    index = dict(
        version=1,
        fx=dict(date=now[:10], CNY=7, USD=1),
        cards=[
            dict(
                id="99887766",
                title="Helmut Lang Astro Black Leather Jacket AW99",
                observed=now,
                size="M",
                amount=900,
                pricing=dict(count=12, price=800, quality="可比样本", low=675, scope="Astro 同类"),
            )
        ],
    )
    state = {"price": 4900, "login": False}
    hits = []

    class Pages(BaseHTTPRequestHandler):
        def do_GET(self):
            if not self.path.startswith("/search?"):
                return self.send_error(404)
            hits.append(self.path)
            html = (
                "<h1>扫码登录</h1>"
                if state["login"]
                else f'<a href="https://www.goofish.com/item?id=112233445"><b class="main-title-x">Helmut Lang 99AW 黑色 Astro 皮衣</b><div class="price-wrap">¥{state["price"]}</div></a>'
            )
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(html.encode())

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Pages)
    Thread(target=server.serve_forever, daemon=True).start()
    local = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw, TemporaryDirectory() as folder:
        fixture = Path(folder) / "ext"
        fixture.mkdir()
        for path in EXT.glob("*.*"):
            if path.name.startswith("."):
                continue
            source = path.read_text()
            if path.name == "manifest.json":
                source = source.replace("https://www.goofish.com/search*", "http://127.0.0.1/search*")
            if path.name == "panel.js":
                source = source.replace("mode:'closed'", "mode:'open'")
            if path.name == "worker.js":
                source = source.replace("https://www.goofish.com/search?", local + "/search?")
                source = source.replace(
                    "async function publicIndex(){",
                    "async function publicIndex(){return " + json.dumps(index) + ";",
                )
                source = source.replace("await chrome.notifications.getPermissionLevel()", "'granted'")
                source = source.replace("await chrome.notifications.create(", "await capture(")
                source += "\nconst notices=[];async function capture(id,info){notices.push({id,title:info.title,body:info.message,icon:info.iconUrl.slice(0,15)});}"
            (fixture / path.name).write_text(source)
        ctx = pw.chromium.launch_persistent_context(
            str(Path(folder) / "profile"),
            channel="chromium",
            headless=True,
            executable_path=os.environ.get("ARCHIVE_CHROMIUM"),
            viewport={"width": 1420, "height": 960},
            args=["--disable-extensions-except=" + str(fixture), "--load-extension=" + str(fixture)],
        )

        def route_handler(route):
            from urllib.parse import urlsplit

            url = route.request.url
            if url == SITE + "/":
                route.fulfill(
                    body=demo().replace('view:"shops"', 'view:"watch"'), content_type="text/html"
                )
            elif url.startswith(SITE + FRAME.rsplit("/", 1)[0] + "/"):
                route.fulfill(path=WEB / Path(urlsplit(url).path).name)
            elif url.startswith(local + "/"):
                route.continue_()
            else:
                route.abort()

        ctx.route("**/*", route_handler)
        page = ctx.pages[0]
        page.set_default_timeout(18000)
        page.on("pageerror", lambda e: print("pageerror", e))
        page.goto(SITE + "/")
        f = page.frame_locator("iframe")
        f.locator("[data-op=start]").wait_for()
        worker = ctx.service_workers[0]

        def notices():
            return worker.evaluate("notices")

        f.locator("[data-op=start]").click()
        f.locator("article strong").filter(has_text="4,900").wait_for()
        assert not notices() and len(hits) == 1
        assert worker.evaluate("chrome.alarms.get('archive-scan')")["periodInMinutes"] == 10
        print("Baseline and scheduled alarm verified")
        f.locator("#config summary").first.click()
        for _ in range(5):
            f.locator("[data-op=remove]").last.click()
        assert f.locator(".job").count() == 1
        f.locator("#config summary").first.click()
        state["price"] = 3600
        # Real alarms API, with a short one-off trigger in this temporary profile only.
        worker.evaluate("chrome.alarms.create('archive-scan',{when:Date.now()+500})")
        f.locator("article strong").filter(has_text="3,600").wait_for()
        f.locator("article").filter(has_text="上次推送").wait_for()
        assert len(notices()) == 1 and "3,600" in f.locator("article").inner_text()
        assert "5600" in notices()[0]["body"] and notices()[0]["icon"].startswith("data:image/png")
        print("Automatic decrease, Grailed estimate and one desktop notification payload OK")
        page.reload()
        f.locator("article strong").filter(has_text="3,600").wait_for()
        if os.environ.get("ARCHIVE_SCREENSHOTS"):
            f.locator("#intro").wait_for(state="detached")
            page.screenshot(path="output/playwright/watch-fixture.png")
            page.set_viewport_size({"width": 390, "height": 920})
            page.wait_for_timeout(300)
            page.screenshot(path="output/playwright/watch-phone-fixture.png")
            page.set_viewport_size({"width": 1420, "height": 960})
        f.locator("button[data-op=manual]").first.click()
        f.locator(".toast").filter(has_text="正在检查").wait_for(state="hidden")
        assert len(hits) == 3 and len(notices()) == 1
        state["login"] = True
        f.locator("button[data-op=manual]").first.click()
        f.locator(".banner").filter(has_text="需要处理").wait_for()
        assert not worker.evaluate("chrome.alarms.get('archive-scan')")
        assert len(notices()) == 2 and len(hits) == 4
        print("No repeated alert after reload. Login pauses the alarm.")
        ctx.close()
    server.shutdown()


if __name__ == "__main__":
    run()
