"""長椅與噴水池測試：靠近長椅出現提示、按 E 坐下、按 W 站起來並能走開；另存噴水池與坐著的截圖。
用法：python bench.py 輸出資料夾"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import open_page
from playwright.sync_api import sync_playwright
ok = lambda c, m: print(("通過" if c else "失敗") + "｜" + m)
out = sys.argv[1]; os.makedirs(out, exist_ok=True); pre = os.path.join(out, "bench")
with sync_playwright() as p:
    b, pg, errs = open_page(p, 1280, 800)
    pg.evaluate("document.getElementById('chat').style.display='none'")
    R = pg.evaluate("__city.R()")
    S = pg.evaluate("__city.seats()"); print(len(S), S[:2])
    # 噴水池：從斜前方拍
    pg.evaluate(f"window.__camOverride=[-9.2+6,3.2,{R}-6.5-9.6+6,-9.2,1.2,{R}-6.5-9.6]"); pg.wait_for_timeout(1200); pg.screenshot(path=f"{pre}_fountain.png")
    pg.evaluate("window.__camOverride=null")
    # 走到第一張長椅前面坐下
    s0 = S[0]; import math
    fx, fz = math.sin(s0['ry']), math.cos(s0['ry'])
    pg.evaluate(f"__city.place({s0['x'] + fx * 1.0},{s0['z'] + fz * 1.0},{s0['ry'] + 3.14159})"); pg.evaluate("__city.sim(3)")
    ok(pg.evaluate("__city.me().near") == "__seat", "長椅旁邊出現「按 E 坐下」")
    pg.mouse.click(640, 100); pg.keyboard.press("e"); pg.evaluate("__city.sim(60)")
    ok(pg.evaluate("__city.sitting()"), "按 E 坐下")
    cx, cz = s0["x"] + fx * 2.6 + fz * 1.2, s0["z"] + fz * 2.6 - fx * 1.2; pg.evaluate(f"window.__camOverride=[{cx},1.4,{cz},{s0['x']},0.7,{s0['z']}]"); pg.wait_for_timeout(1200); pg.screenshot(path=f"{pre}_sit.png"); pg.evaluate("window.__camOverride=null")
    K = pg.evaluate("__city.park()"); pg.evaluate(f"window.__camOverride=[{K['pond']['x']}+2,2.2,{K['pond']['z']}+13,{K['pond']['x']}-3,0.6,{K['pond']['z']}+9.4]"); pg.wait_for_timeout(1500); pg.screenshot(path=f"{pre}_npcsit.png"); pg.evaluate("window.__camOverride=null")
    pg.keyboard.press("w"); pg.evaluate("__city.sim(10)")
    ok(not pg.evaluate("__city.sitting()"), "按 W 站起來")
    pg.keyboard.down("w"); pg.evaluate("__city.sim(60)"); pg.keyboard.up("w"); m = pg.evaluate("__city.me()")
    ok(abs(m['x'] - s0['x']) + abs(m['z'] - s0['z']) > 1.2, f"站起來之後可以走開 ({m['x']:.1f},{m['z']:.1f})")
    print("ERRORS:", errs); b.close()
