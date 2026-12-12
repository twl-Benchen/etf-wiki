"""重新產生 README 的截圖：python readme_shots.py [輸出資料夾，預設 docs/images]
用高畫質、1280×720 (device scale 2)，離線版；手機版是 390×844 觸控。需要 Pillow。"""
import os, sys
from PIL import Image
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("HQ", "1")
from run import open_page, ask

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "docs", "images")
os.makedirs(OUT, exist_ok=True)


def save(pg, name, wait=1500):
    pg.wait_for_timeout(wait); tmp = os.path.join(OUT, "_tmp.png"); pg.screenshot(path=tmp)
    im = Image.open(tmp).convert("RGB"); im.thumbnail((1600, 1600)); im.save(os.path.join(OUT, name), quality=80, optimize=True, progressive=True); os.remove(tmp)
    print("shot", name, flush=True); return im


def arrive(pg):
    for _ in range(80):
        if not pg.evaluate("__city.me().auto"): break
        pg.evaluate("__city.sim(30)")


with sync_playwright() as p:
    b, pg, errs = open_page(p, 1280, 720, device_scale_factor=2)
    pg.evaluate("__city.phoneShow(false)"); pg.evaluate("__city.look(__city.me().yaw + 0.6, 0.12)"); save(pg, "01-street.jpg")
    pg.evaluate("__city.phoneShow(true)"); pg.evaluate("__city.teleport('聯發科')"); pg.evaluate("__city.card('聯發科')"); save(pg, "02-store-card.jpg")
    pg.evaluate("__city.card(null)"); pg.evaluate("document.getElementById('card').hidden=true")
    ask(pg, "0050 跟 00878 差在哪？"); arrive(pg); pg.evaluate("__city.look(__city.me().yaw, 0.25)"); save(pg, "03-compare.jpg", 2500)
    pg.evaluate("__city.map(true)"); save(pg, "05-map.jpg", 800); pg.evaluate("__city.map(false)")
    ask(pg, "每月 5000 買 0050，從 2020 到現在會怎樣？"); save(pg, "04-dca-replay.jpg")
    pg.evaluate("__city.openApp('stock')"); save(pg, "06-stock-app.jpg", 800)
    pg.evaluate("document.getElementById('hud').style.display='none'"); pg.evaluate("__city.phoneShow(false)")
    pg.evaluate("__city.teleport('長榮')"); pg.wait_for_timeout(500); e = pg.evaluate("__city.me()")
    pg.evaluate(f"window.__camOverride=[{e['x']}-40,45,{e['z']}+70,{e['x']}+40,0,{e['z']}-20]"); save(pg, "07-harbor-airport.jpg", 3000)
    b.close()
    b, pg, errs2 = open_page(p, 390, 844, device_scale_factor=3, is_mobile=True, has_touch=True)
    a = save(pg, "_m1.jpg", 2000)
    ask(pg, "0056 明天會漲嗎？"); pg.evaluate("__city.phoneShow(true)"); c = save(pg, "_m2.jpg")
    w, h = a.size; m = Image.new("RGB", (w * 2 + 30, h), "white"); m.paste(a, (0, 0)); m.paste(c, (w + 30, 0)); m.thumbnail((1400, 1600))
    m.save(os.path.join(OUT, "08-mobile.jpg"), quality=80, optimize=True, progressive=True)
    for n in ("_m1.jpg", "_m2.jpg"): os.remove(os.path.join(OUT, n))
    print("ERRORS:", errs, errs2); b.close()
