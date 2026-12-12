
/* ---------- 第一次來的說明 (左上「說明」或按 H 再看一次)、載入畫面收起 ---------- */
const INTRO = (() => {
  const dlg = $('intro');
  const kb = k => `<kbd>${k}</kbd>`;
  $('inKeys').innerHTML = TOUCH
    ? `<b>操作</b>　右下 (或左下) 搖桿走路，拖曳畫面轉頭，點店家會自動走過去並打開店家卡片；右上的「滑板車」移動比較快，「導覽圖」可以直接傳送。`
    : `<b>操作</b>　${kb('W')}${kb('A')}${kb('S')}${kb('D')} 走路，拖曳畫面轉頭，${kb('Shift')} 跑步，${kb('F')} 滑板車，${kb('V')} 切換視角，${kb('M')} 導覽圖，${kb('E')} 和店家或路人互動，${kb('P')} 拿出或收起手機，${kb('Q')} 任務。點店家會自動走過去。`;
  const seen = () => { try { return localStorage.getItem('etfcity.introSeen') === '1'; } catch (e) { return false; } };
  const markSeen = () => { try { localStorage.setItem('etfcity.introSeen', '1'); } catch (e) {} };
  function open() {
    if (dlg.open) return;
    if (typeof toggleSettings === 'function') toggleSettings(false);
    try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    setTimeout(() => $('inGo').focus({ preventScroll: true }), 60);
  }
  function close() { if (dlg.open) dlg.close(); markSeen(); }
  $('inGo').addEventListener('click', close);
  $('inClose').addEventListener('click', close);
  dlg.addEventListener('close', markSeen);
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });   // 點對話框外面 (背景) 也會關閉
  $('helpBtn').addEventListener('click', open);
  addEventListener('keydown', e => { if (typing(e) || document.querySelector('dialog[open]')) return; if (e.key.toLowerCase() === 'h') open(); });
  return { open, close, seen };
})();
window.__loadStep?.('準備音效與背景音樂…', 94);
const needTap = !navigator.webdriver && SND.prepare();   // 音效先建好；手機要點一下才能出聲，載入畫面會顯示「進入城市」按鈕
window.__loadDone?.(needTap ? () => SND.unlock() : null);
const whenEntered = fn => (window.__whenEntered ? window.__whenEntered(fn) : fn());   // 等使用者離開載入畫面
{ const qs = new URLSearchParams(location.search); if (!navigator.webdriver && qs.get('intro') !== '0' && qs.get('tour') !== '1' && qs.get('cine') !== '1' && (!INTRO.seen() || qs.get('intro') === '1')) whenEntered(() => setTimeout(INTRO.open, 600)); }
window.__city.intro = INTRO.open;
