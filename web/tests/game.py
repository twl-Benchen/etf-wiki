"""遊戲流程測試：任務面板、城市偵探 (解謎、提示)、外送挑戰、滑板車計時賽、攝影任務、路人聊天、店長新聞。
用法：python game.py 輸出資料夾"""
import os, sys, json, math
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from run import open_page
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
ok = lambda c, m: print(("通過" if c else "失敗") + "｜" + m)
G = lambda pg: pg.evaluate("__city.game()")
with sync_playwright() as p:
    b, pg, errs = open_page(p, 1366, 768)
    pg.evaluate("__city.resetGame()"); pg.reload(); pg.wait_for_function("window.__ready===true && !!window.__assets", timeout=120000)
    pg.evaluate("__city.phoneShow(false)")
    pg.mouse.move(600, 300); pg.keyboard.press("q"); pg.wait_for_timeout(400)
    ok(pg.evaluate("!document.getElementById('questDlg').hidden"), "按 Q 打開任務面板")
    pg.screenshot(path=os.path.join(out, "g1_quests.png"))

    # 城市偵探
    R = pg.evaluate("__city.riddles()"); print("  謎題：", [r["clue"][:24] for r in R])
    ok(len(R) >= 4, f"今天有 {len(R)} 道謎題")
    pg.click("[data-act='det']"); pg.wait_for_timeout(300)
    ok(G(pg)["active"] == "det" and pg.evaluate("!document.getElementById('tracker').hidden"), "開始城市偵探，上方顯示謎題：" + pg.evaluate("document.getElementById('tracker').innerText")[:60])
    pg.screenshot(path=os.path.join(out, "g2_riddle.png"))
    pg.evaluate(f"__city.teleport({json.dumps(R[0]['ans'][0])})"); pg.wait_for_timeout(1200)
    g = G(pg); ok(g["det"]["i"] == 1 and g["coins"] == 30, f"走到答案「{R[0]['ans'][0]}」解開第一題，拿到 {g['coins']} 都會幣")
    last = pg.evaluate("[...document.querySelectorAll('.msg.bot .body')].at(-1).innerText"); print("  說明：", last[:90].replace("\n", " "))
    pg.click("[data-act='hint']"); pg.wait_for_timeout(200); pg.click("[data-act='hint']"); pg.wait_for_timeout(300)
    g = G(pg); ok(g["det"]["hints"] == 2 and g["coins"] == 15, f"用兩個提示 (花 15 枚)，剩 {g['coins']}")
    pg.evaluate(f"__city.teleport({json.dumps(R[1]['ans'][0])})"); pg.wait_for_timeout(1200)
    g = G(pg); ok(g["det"]["i"] == 2 and g["coins"] == 35, f"用了提示解開第二題拿 20 枚，共 {g['coins']}")

    # 外送挑戰
    pg.evaluate("__city.questAct('del')"); pg.wait_for_timeout(200); d = G(pg)["del"]
    F = pg.evaluate("__city.fillers()")[d["fi"]]
    ok(d["st"] == "pick", f"接單：去{F['name']}拿{d['item']}，送到{d['to']}，限時 {d['limit']} 秒")
    pg.evaluate(f"__city.place({F['door'][0]},{F['door'][1]},0)"); pg.evaluate("__city.sim(10)")
    ok(G(pg)["del"]["st"] == "drop", "到小吃店門口拿到餐點，開始計時")
    pg.screenshot(path=os.path.join(out, "g3_delivery.png"))
    c0 = G(pg)["coins"]; pg.evaluate(f"__city.teleport({json.dumps(d['to'])})"); pg.evaluate("__city.sim(10)")
    g = G(pg); ok(g["del"] is None and g["delDone"] == 1 and g["coins"] > c0 + 15, f"準時送到{d['to']}，拿到 {g['coins'] - c0} 枚 (含小費)")

    # 滑板車計時賽：依序站到每個圈圈的位置
    pg.evaluate("__city.questAct('race')"); pg.wait_for_timeout(300)
    ok(G(pg)["active"] == "race" and pg.evaluate("__city.me().ride"), "開始計時賽：騎上滑板車到起點")
    pg.screenshot(path=os.path.join(out, "g4_race.png"))
    cps = pg.evaluate("__city.checkpoints()")
    c0 = G(pg)["coins"]
    for s in cps + [cps[0]]:
        pt = pg.evaluate(f"__city.ringPt({s}, 1.8)"); pg.evaluate(f"__city.place({pt['x']},{pt['z']},0)"); pg.evaluate("__city.sim(90)")
    g = G(pg); ok(g["active"] is None and g["bestLap"] is not None and g["coins"] > c0, f"穿過 8 個圈圈回到起點完成，{g['bestLap']:.1f} 秒，拿到 {g['coins'] - c0} 枚")

    # 攝影任務：站在噴水池前打開相機拍照
    pg.evaluate("__city.openApp('camera')"); pg.wait_for_timeout(500)
    pg.evaluate("(()=>{const R=__city.R(); __city.place(-9.2, R-6.5-9.6+8, 3.14159); __city.look(3.14159, -0.1)})()"); pg.wait_for_timeout(1500)
    pg.evaluate("__city.shoot()"); pg.wait_for_timeout(1500)
    ok("fountain" in G(pg)["photo"], "用手機相機拍到噴水池，完成一項攝影任務")
    pg.evaluate("__city.openApp('home')"); pg.evaluate("__city.phoneShow(false)")

    # 店長新聞、路人聊天
    pg.evaluate("__city.card('台積電')"); pg.wait_for_timeout(600)
    ok(pg.evaluate("!!document.querySelector('#card .say q')"), "店家卡片有店長說的新聞：" + (pg.evaluate("document.querySelector('#card .say q') && document.querySelector('#card .say q').textContent") or "")[:40])
    pg.keyboard.press("Escape")
    for i in range(40):
        w = pg.evaluate(f"__city.walker({i})")
        if w: break
    pg.evaluate(f"__city.place({w['x']} - Math.sin({w['yaw']}) * 1.6, {w['z']} - Math.cos({w['yaw']}) * 1.6, {w['yaw']})"); pg.wait_for_timeout(1200)
    near = pg.evaluate("document.getElementById('near').innerText")
    ok("聊天" in near, f"靠近路人會出現聊天提示：{near}")
    pg.keyboard.press("e"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("!document.getElementById('talk').hidden"), "按 E 和路人聊天：" + pg.evaluate("document.querySelector('#talk .tb').innerText")[:60])
    ok(G(pg)["chats"] == 1, "街頭記者 +1")
    pg.keyboard.press("Escape"); pg.keyboard.press("q"); pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(out, "g5_panel.png"))
    print("  都會幣：", G(pg)["coins"])
    print("ERRORS:", errs); b.close()
