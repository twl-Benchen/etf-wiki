"""新建築與觀光巴士的測試：python extras.py 輸出資料夾
福德宮 (按 E 擲筊、聖筊才出籤、問 ETF 助理)、天際線 (地標、工地、屋頂)、飛機起降路線沒有撞到新東西、
ETF 觀光巴士 (站牌按 E 上車、依序停前十大、累積權重等於前十大合計、回到廣場下車、中途按 E 下車)。"""
import os, sys, json
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import open_page

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
fails = []
def ok(c, msg):
    print(("通過｜" if c else "失敗｜") + msg)
    if not c: fails.append(msg)

with sync_playwright() as p:
    b, pg, errs = open_page(p, 1280, 720)
    pg.evaluate("__city.scenario('mixed')")
    info = pg.evaluate("__extras.info()")
    ok(info["temple"] is not None, f"福德宮蓋好了 (寬 {info['temple']['w']:.1f} 公尺)")
    ok(info["counts"]["tanks"] > 50 and info["counts"]["ads"] > 5, f"屋頂：水塔 {info['counts']['tanks']}、看板 {info['counts']['ads']}、警示燈 {info['counts']['lights']}、停機坪 {info['counts']['pads']}")
    ok(info["signs"] >= 15, f"觀念籤 {info['signs']} 支 (都對得到知識庫)")
    # 福德宮：走到廟前按 E
    t = info["temple"]
    pg.evaluate(f"__city.place({t['x']}, {t['z']}, {t['face']})"); pg.evaluate("__city.sim(3)")
    ok(pg.evaluate("__city.me().near") == "__temple", "廟前出現「擲筊抽觀念籤」提示")
    got = None
    for k in range(15):
        pg.keyboard.press("e"); pg.evaluate("for (let i = 0; i < 11; i++) __city.sim(10)")
        j = pg.evaluate("__extras.jiao()"); txt = pg.evaluate("document.getElementById('talk').innerText")
        if j and j["res"] == "holy":
            got = pg.evaluate("__extras.sign()"); break
        ok("再擲一次" in txt, f"第 {k + 1} 次不是聖筊 ({j and j['res']})：可以再擲一次") if k < 2 else None
        pg.evaluate("for (let i = 0; i < 5; i++) __city.sim(10)")
    ok(got is not None and "解籤" in pg.evaluate("document.getElementById('talk').innerText"), f"聖筊出籤：{got}")
    pg.wait_for_timeout(800); pg.screenshot(path=os.path.join(out, "temple_sign.png"))
    pg.evaluate("__city.place(0, 60, 0)"); pg.evaluate("__city.sim(5)")
    ok(pg.evaluate("document.getElementById('talk').hidden"), "走遠了籤詩自動收起")
    # 飛機起降路線
    hits = pg.evaluate("__city.planeHits()")
    ok(hits[-1][1] == 0, f"飛機起降路線沒有碰到建築 ({hits[-1][1]} 次)")
    # 觀光巴士：站牌按 E
    S = pg.evaluate("(() => { const s = __bus.plan('0050'); return s.stops.length })()")
    pg.evaluate("__city.place(-6, 45.5 + 7.5 + 1.0, 3.14159)"); pg.evaluate("__city.sim(3)")
    ok(pg.evaluate("__city.me().near") == "__bus", "ETF 站牌旁邊出現「搭觀光巴士」提示")
    pg.keyboard.press("e"); pg.evaluate("__city.sim(5)")
    ok(pg.evaluate("__bus.st().st") == "come", "按 E 叫車，巴士進站中")
    pg.evaluate("for (let i = 0; i < 150 && !__bus.st().on; i++) __city.sim(30)")
    ok(pg.evaluate("__bus.st().on"), "巴士到站，角色坐上上層")
    seen, sums = [], []
    for _ in range(4000):
        st = pg.evaluate("(() => { __city.sim(30); const s = __bus.st(); if (s.st === 'dwell') { __bus.skip(); } return s })()")
        if st["st"] == "dwell" and (not seen or seen[-1] != st["i"]): seen.append(st["i"]); sums.append(round(st["sum"], 2))
        if st["st"] in ("end", "leave"): break
    top = pg.evaluate("__bus.plan('0050').stops.reduce((a, s) => a + s.ws.reduce((x, y) => x + y, 0), 0)")
    ok(seen == list(range(S)), f"依序停了 {len(seen)} / {S} 站")
    ok(abs(sums[-1] - top) < 0.01 if sums else False, f"累積權重 {sums[-1] if sums else None}% = 0050 前十大合計 {top:.2f}%")
    pg.screenshot(path=os.path.join(out, "bus_end.png"))
    pg.evaluate("for (let i = 0; i < 40 && __bus.st().on; i++) __city.sim(30)")
    me = pg.evaluate("__city.me()")
    ok(not pg.evaluate("__bus.st().on") and abs(me["z"] - (pg.evaluate("__city.R()") - 5.3)) < 0.5, f"回到廣場下車，站在人行道上 ({me['x']:.1f}, {me['z']:.1f})")
    pg.evaluate("for (let i = 0; i < 200 && __bus.st().st !== 'off'; i++) __city.sim(30)")
    ok(pg.evaluate("__bus.st().st") == "off" and not any(c["kind"] == "bus" for c in pg.evaluate("__city.cars()")), "巴士開走後從車流移除")
    # 中途下車 (按 E)、騎滑板車時不能上車
    pg.evaluate("__bus.board('00919')"); pg.evaluate("for (let i = 0; i < 60 && !__bus.st().on; i++) __city.sim(30)"); pg.evaluate("for (let i = 0; i < 20; i++) __city.sim(30)")
    pg.keyboard.press("e"); pg.evaluate("__city.sim(3)")
    ok(not pg.evaluate("__bus.st().on") and pg.evaluate("__bus.st().st") == "leave", "坐車時按 E 下車")
    pg.evaluate("for (let i = 0; i < 200 && __bus.st().st !== 'off'; i++) __city.sim(30)")
    pg.keyboard.press("f"); pg.evaluate("__city.sim(2)")
    pg.evaluate("__city.place(-6, 45.5 + 7.5 + 1.0, 3.14159)"); pg.evaluate("__city.sim(3)")
    ok(pg.evaluate("__city.me().near") != "__bus", "騎滑板車時不會出現上車提示")
    print("ERRORS:", errs); b.close()
    ok(not errs, "主控台沒有錯誤")
print("失敗：", fails if fails else "無")
