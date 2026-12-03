"""手機測試：主畫面、各 App 截圖、看盤詳細頁、新聞、計算機、相機拍照存相簿、收起與拿出手機、問問題時切到 ETF 助理。
用法：python phone.py 輸出資料夾"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import open_page, ask
from playwright.sync_api import sync_playwright
ok = lambda c, m: print(("通過" if c else "失敗") + "｜" + m)
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
with sync_playwright() as p:
    b, pg, errs = open_page(p, 1366, 820)
    pg.wait_for_timeout(1500)
    shot = lambda n: pg.screenshot(path=os.path.join(out, n + ".png"), clip={"x": 1366 - 410, "y": 0, "width": 410, "height": 820})
    st = pg.evaluate("__city.phone()"); ok(st['open'] and st['app'] == 'home', f"一開始是手機主畫面 {st}")
    shot("home")
    for app in ['chat', 'stock', 'news', 'camera', 'gallery', 'map', 'calc', 'music']:
        pg.evaluate(f"__city.openApp('{app}')"); pg.wait_for_timeout(600); shot(app)
    # 看盤：點台積電看詳細
    pg.evaluate("__city.openApp('stock')"); pg.wait_for_timeout(300)
    n = pg.evaluate("document.querySelectorAll('#app-stock .qt tbody tr').length"); ok(n >= 10, f"看盤自選有 {n} 檔")
    pg.click("#app-stock [data-q='台積電']"); pg.wait_for_timeout(400); shot("stock_tsmc")
    ok("1,"[0] in pg.evaluate("document.querySelector('#app-stock .px').textContent") or pg.evaluate("document.querySelector('#app-stock .px').textContent") != '—', "台積電詳細頁有收盤價")
    pg.click("#app-stock [data-back]"); pg.click("#app-stock [data-q='0050']"); pg.wait_for_timeout(500); shot("stock_0050")
    pg.click("#app-stock [data-back]"); pg.click("#app-stock [data-tab='rank']"); pg.wait_for_timeout(300); shot("stock_rank")
    pg.click("#app-stock [data-tab='market']"); pg.wait_for_timeout(300); shot("stock_market")
    # 新聞：點第一則
    pg.evaluate("__city.openApp('news')"); pg.wait_for_timeout(300)
    k = pg.evaluate("document.querySelectorAll('#app-news [data-i]').length"); ok(k > 20, f"新聞有 {k} 則")
    pg.click("#app-news [data-i='0']"); pg.wait_for_timeout(300); shot("news_article")
    # 計算機
    pg.evaluate("__city.openApp('calc')"); [pg.evaluate(f"__city.calcKey('{c}')") for c in "C12+30="]; ok(pg.evaluate("document.getElementById('cV').textContent") == '42', "計算機 12+30=42")
    # 相機拍照 → 相簿
    pg.evaluate("__city.openApp('camera')"); pg.wait_for_timeout(800); pg.evaluate("__city.shoot()"); pg.wait_for_timeout(800)
    ok(pg.evaluate("__city.phone().photos") >= 1, "拍照存到相簿")
    shot("camera_after")
    pg.click("#app-camera .cam-flip"); pg.wait_for_timeout(900); shot("camera_selfie"); pg.click("#app-camera .cam-flip")
    pg.evaluate("__city.openApp('gallery')"); pg.wait_for_timeout(600); shot("gallery_after")
    # 收起手機、按 P 拿出來
    pg.click("#phClose"); pg.wait_for_timeout(600); ok(not pg.evaluate("__city.phone().open") and pg.evaluate("!document.getElementById('phoneBtn').hidden"), "按 ✕ 收起手機，出現手機按鈕")
    pg.screenshot(path=os.path.join(out, "closed.png"))
    # 收起時問問題 → 自動打開 ETF 助理
    pg.mouse.click(400, 300); pg.keyboard.press("p"); pg.wait_for_timeout(500); ok(pg.evaluate("__city.phone().open"), "按 P 拿出手機")
    pg.evaluate("__city.openApp('news')"); ask(pg, "0050 前十大是哪些？"); ok(pg.evaluate("__city.phone().app") == 'chat', "問問題時自動切到 ETF 助理")
    pg.screenshot(path=os.path.join(out, "answer.png"))
    print("ERRORS:", errs); b.close()
