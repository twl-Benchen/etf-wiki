/* ---------- 自動導覽 (Demo 模式)：照 docs/demo.md 的順序自己走一遍，上方有字幕；錄 Demo 影片或評審第一次看都可以用 ----------
   開始：說明視窗的「看自動導覽」、設定裡的按鈕、網址加 ?tour=1；結束：按「結束導覽」、Esc，或自己按 WASD 走路 */
const TOUR = (() => {
  const bar = $('tourBar'), cap = $('tourCap'), num = $('tourNum'), dots = $('tourDots');
  let run = 0, on = false, idx = -1, speed = 1;   // speed 只給測試用 (縮短每一步的停留)
  const sleep = (ms, id) => new Promise((res, rej) => { const t0 = performance.now(); const tick = () => { if (id !== run) return rej(new Error('stop')); if (performance.now() - t0 >= ms / speed) return res(); setTimeout(tick, Math.min(120, ms / speed)); }; tick(); });
  async function untilIdle(id, maxMs = 90000) {   // 等 ETF 助理回答完 (含定期定額回放)
    const t0 = performance.now();
    await sleep(600, id);
    while (busy || replay) { if (performance.now() - t0 > maxMs) break; await sleep(250, id); }
  }
  async function askAndWait(q, id, hold = 4200) {
    openApp('chat'); ask(q); await untilIdle(id); await sleep(hold, id);
  }
  const STEPS = [
    { c: '這是 ETF 都會：台灣市值前 100 大的公司，每一家都是一間店', f: async id => { resetCity(); toggleMap(false); closeCard(); goPlaza(); if (!DESK()) phoneShow(false); await sleep(5200, id); } },
    { c: '同產業在同一條街：半導體街、電子街、金融街、航運港、民生街', f: async id => { toggleMap(true); await sleep(5600, id); toggleMap(false); } },
    { c: '店面越寬，市值越大；櫥窗貼紙是持有這家公司的 ETF', f: async id => { teleportStore('台積電', false); await sleep(1800, id); openCard('台積電'); await sleep(5600, id); closeCard(); } },
    { c: '外觀就是今天的漲跌：大跌拉下鐵捲門，大漲掛彩帶，天氣是大盤', f: id => askAndWait('今天城市怎麼了？', id) },
    { c: '地上的彩色導引線就是 ETF。問 ETF 助理：兩檔差在哪？', f: id => askAndWait('0050 跟 00878 差在哪？', id) },
    { c: '手機看盤 App 也能並排比較：重疊持股、配息、報酬 (未含息)', f: async id => { STK.tab = 'cmp'; STK.a = '0050'; STK.b = '00878'; openApp('stock'); stockRender(); await sleep(6000, id); cmpGoCity(); await sleep(4200, id); } },
    { c: '定期定額回放：廣場大螢幕跟著跑，大跌的月份會下雨', f: id => askAndWait('每月 5000 買 0050，從 2020 到現在會怎樣？', id, 3500) },
    { c: '觀念題從 ETF 入門 Wiki 檢索，回答附上來源', f: id => askAndWait('什麼是收益平準金？', id) },
    { c: '不預測漲跌：改給可以查證的歷史資料', f: id => askAndWait('0056 明天會漲嗎？', id) },
    { c: '換你逛逛：WASD 走路、M 導覽圖、P 手機、Q 城市偵探', f: async id => { resetCity(); await sleep(5000, id); } },
  ];
  dots.innerHTML = STEPS.map(() => '<i></i>').join('');
  function show(i) {
    idx = i; num.textContent = `${i + 1}/${STEPS.length}`; cap.textContent = STEPS[i].c;
    dots.querySelectorAll('i').forEach((d, j) => d.className = j < i ? 'done' : j === i ? 'on' : '');
    cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in');
    fit();
  }
  // 手機版導覽時手機 App 要往下讓出字幕的高度 (CSS 的 --tourH)
  function fit() { try { if (on) document.documentElement.style.setProperty('--tourH', bar.offsetHeight + 'px'); } catch (e) {} }
  addEventListener('resize', fit);
  async function start(from = 0) {
    stop(true);
    const id = ++run; on = true; bar.hidden = false; document.body.classList.add('touring');
    try { if ($('intro').open) $('intro').close(); } catch (e) {}
    toggleSettings(false);
    for (let i = from; i < STEPS.length; i++) {
      show(i);
      try { await STEPS[i].f(id); } catch (e) { if (id !== run) return; console.warn('tour step', i, e); }
      if (id !== run) return;
    }
    stop();
  }
  function stop(silent) {
    const was = on; run++; on = false; idx = -1; bar.hidden = true; document.body.classList.remove('touring');
    if (was && !silent) toast('自動導覽結束，接下來自己逛逛吧', 2600);
  }
  $('tourStop').addEventListener('click', () => stop());
  addEventListener('keydown', e => {
    if (!on || typing(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape' || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) stop();
  });
  const tb = $('inTour'); if (tb) tb.addEventListener('click', () => start());
  const sb = $('setTour'); if (sb) sb.addEventListener('click', () => start());
  return { start, stop, get on() { return on; }, get step() { return idx; }, set speed(v) { speed = v || 1; }, n: STEPS.length };
})();
{ const qs = new URLSearchParams(location.search); if (qs.get('tour') === '1') whenEntered(() => setTimeout(() => TOUR.start(+(qs.get('step') || 1) - 1), 1200)); }
// 空拍鏡頭：設定裡的按鈕、網址 ?cine=1；Esc 或點畫面離開
$('setCine').addEventListener('click', () => { if (TOUR.on) TOUR.stop(true); cineToggle(true); });
addEventListener('keydown', e => { if (CINE.on && e.key === 'Escape') cineToggle(false); });
addEventListener('pointerdown', () => { if (CINE.on) cineToggle(false); });
{ const qs = new URLSearchParams(location.search); if (qs.get('cine') === '1') whenEntered(() => setTimeout(() => cineToggle(true), 800)); }
Object.assign(window.__city, { tour: TOUR, cine: on => cineToggle(on) });
