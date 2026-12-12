"""公園測試：從廣場走進公園、大盤沒跌 5% 時不能睡、切到暴跌後鋪報紙睡覺、時間變快、按 W 起床。
用法：python park.py 輸出資料夾"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
from run import open_page
from playwright.sync_api import sync_playwright
ok = lambda c, m: print(("通過" if c else "失敗") + "｜" + m)
with sync_playwright() as p:
    b, pg, errs = open_page(p, 1280, 800)
    pg.evaluate("document.getElementById('chat').style.display='none'")
    pg.mouse.click(640, 100); pg.wait_for_timeout(300)
    K = pg.evaluate("__city.park()"); print(K)
    cx, cz = (K['x0'] + K['x1']) / 2, (K['z0'] + K['z1']) / 2
    pg.evaluate(f"window.__camOverride=[{cx}+35,40,{K['z1']}+30,{cx},0,{cz}]"); pg.wait_for_timeout(1000); pg.screenshot(path=os.path.join(out, "park_air.png"))
    pg.evaluate("window.__camOverride=null")
    # 從廣場自動走到榕樹旁
    pg.evaluate("__city.home()"); bx, bz = K['banyan']['x'] - 3, K['banyan']['z'] + 2
    pg.evaluate(f"__city.walkXY({bx},{bz})")
    for i in range(40):
        pg.evaluate("__city.sim(30)")
        if not pg.evaluate("__city.me().auto"): break
    me = pg.evaluate("__city.me()"); d = ((me['x'] - bx) ** 2 + (me['z'] - bz) ** 2) ** 0.5
    ok(d < 1.5, f"從廣場自動走進公園的榕樹旁 (差 {d:.1f} 公尺)")
    pg.evaluate("__city.look(__city.me().yaw, 0.05)"); pg.wait_for_timeout(900); pg.screenshot(path=os.path.join(out, "park_walk.png"))
    pg.evaluate("__city.sim(2)")
    ok(pg.evaluate("__city.me().near") == "__park", "在公園裡出現公園提示")
    txt = pg.evaluate("document.getElementById('near').innerText"); print("  提示：", txt.replace("\n", " "))
    pg.keyboard.press("e"); pg.evaluate("__city.sim(10)")
    ok(not pg.evaluate("__city.me().sleep"), f"大盤 {pg.evaluate('__city.idx()'):.2f}% 時按 E 不會睡")
    pg.evaluate("document.getElementById('settings').hidden=false"); pg.click("#scn-crash"); pg.evaluate("document.getElementById('settings').hidden=true")
    idx = pg.evaluate("__city.idx()"); ok(idx <= -5, f"暴跌情境大盤 {idx:.2f}%")
    pg.evaluate("__city.sim(2)"); txt = pg.evaluate("document.getElementById('near').innerText"); print("  提示：", txt.replace("\n", " "))
    pg.keyboard.press("e"); pg.evaluate("__city.sim(90)")
    ok(pg.evaluate("__city.me().sleep"), "暴跌時按 E 鋪報紙睡覺")
    pg.wait_for_timeout(1200); pg.screenshot(path=os.path.join(out, "park_sleep.png"))
    t0 = pg.evaluate("document.getElementById('timeOut').textContent"); pg.evaluate("__city.sim(300)"); t1 = pg.evaluate("document.getElementById('timeOut').textContent")
    ok(t1 > t0, f"睡著時時間變快 {t0} → {t1}")
    pg.keyboard.press("w"); pg.evaluate("__city.sim(5)")
    ok(not pg.evaluate("__city.me().sleep"), "按 W 起床")
    print("ERRORS:", errs); b.close()
