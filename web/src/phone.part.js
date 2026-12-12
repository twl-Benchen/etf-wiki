/* ================= 手機 (三星 One UI 風格)：主畫面與 App =================
   App：ETF 助理 (原本的問城市)、看盤 (台股看盤軟體的樣子，紅漲綠跌)、財經新聞、相機 (拍城市的照片、可以自拍)、相簿、地圖、任務、計算機、音樂、設定。
   手機可以收起來 (按 P、右上的 ✕、手機版的「收合」)；收起來時 ETF 助理有新回答會跳通知。
   看盤與新聞的資料都來自 city.json (證交所與櫃買的收盤行情、FinMind 新聞標題)，不會自己產生價格。 */
const PH = { open: true, app: 'home', recent: [], unread: 0, view: {}, prevView: null, cam: { facing: 'back', filter: 0, grid: false, shoot: false, last: null }, photos: [], timer: 0 };
const phoneEl = $('phone'), phBody = $('phBody');
const ICON = {   // App 圖示：圓角方塊的漸層底色加上白色線條圖
  chat: ['linear-gradient(140deg,#7b5cff,#3fb2ff)', '<path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M16.5 2.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="#fff"/><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" stroke-width="2.6"/>'],
  stock: ['linear-gradient(140deg,#1d232c,#06080b)', '<path d="M4 18l5-6 4 3 7-9" stroke="#ff4d4f"/><path d="M15 6h5v5" stroke="#ff4d4f"/><path d="M4 21h16" stroke="#5b6574"/>'],
  news: ['linear-gradient(140deg,#ff8a3d,#ff4f3d)', '<rect x="4" y="4" width="13" height="16" rx="2"/><path d="M17 8h3v10a2 2 0 0 1-2 2"/><path d="M7 8h7M7 12h7M7 16h4"/>'],
  camera: ['linear-gradient(140deg,#4b4f57,#1d1f23)', '<path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>'],
  gallery: ['linear-gradient(140deg,#ff5c8a,#ffb03a)', '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/>'],
  map: ['linear-gradient(140deg,#35c27a,#1b8f58)', '<path d="M12 21s-6-5.6-6-10a6 6 0 0 1 12 0c0 4.4-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>'],
  quest: ['linear-gradient(140deg,#ffd23f,#f08a1e)', '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>'],
  calc: ['linear-gradient(140deg,#ff9f1c,#ff6b00)', '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01" stroke-width="2.2"/>'],
  music: ['linear-gradient(140deg,#e5397b,#7b3fe4)', '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'],
  settings: ['linear-gradient(140deg,#8a94a6,#566073)', '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'],
};
const APPS = [['chat', 'ETF 助理'], ['stock', '看盤'], ['news', '財經新聞'], ['camera', '相機'], ['gallery', '相簿'], ['map', '地圖'], ['calc', '計算機'], ['music', '音樂']];
const APP_NAME = Object.fromEntries(APPS);
const icHTML = (id, size) => `<span class="ic-wrap" style="background:${ICON[id][0]}${size ? `;width:${size}px;height:${size}px` : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[id][1]}</svg>${id === 'chat' ? '<b class="badge" data-badge hidden></b>' : ''}</span>`;
const escH = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cityDate = () => { const d = (CITY.daily && CITY.daily.date) || ''; const m = d.match(/(\d{4})-(\d{2})-(\d{2})/); if (!m) return { md: '', wd: '' }; const dt = new Date(+m[1], +m[2] - 1, +m[3]); return { md: `${+m[2]}月${+m[3]}日`, wd: '星期' + '日一二三四五六'[dt.getDay()], iso: d }; };
const hhmmCity = () => { const h = typeof timeH === 'number' ? timeH : 14.5; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`; };

/* ---------- 開關手機、切換 App、導覽列 ---------- */
function phoneShow(on) {
  PH.open = on; document.body.classList.toggle('phone-off', !on); $('phoneBtn').hidden = on;
  $('chatMini').textContent = on ? '收合' : '展開'; $('chatMini').setAttribute('aria-expanded', String(on));
  if (!on) { camLeave(); $('phRecent').hidden = true; } else if (PH.app === 'camera') camEnter();
  if (on && PH.app === 'chat') markRead();
  setTimeout(layoutView, 400); layoutView();
}
function openApp(id) {
  if (PH.app === 'camera' && id !== 'camera') camLeave();
  PH.app = id; $('phRecent').hidden = true;
  for (const el of phBody.querySelectorAll('.ph-app')) el.classList.toggle('on', el.id === (id === 'chat' ? 'chat' : 'app-' + id));
  phoneEl.classList.toggle('ph-home', id === 'home'); phoneEl.classList.toggle('ph-dark', id === 'stock'); phoneEl.classList.toggle('ph-black', id === 'camera'); phoneEl.classList.toggle('ph-light-status', id === 'home' || id === 'camera' || id === 'stock');
  if (id !== 'home') { PH.recent = [id, ...PH.recent.filter(a => a !== id)].slice(0, 8); }
  if (!PH.open) phoneShow(true);
  ({ home: renderHome, chat: markRead, stock: () => stockRender(), news: () => newsRender(), camera: camEnter, gallery: () => galRender(), map: mapAppRender, calc: calcRender, music: musicRender })[id]?.();
}
function phoneBack() {
  if (!$('phRecent').hidden) { $('phRecent').hidden = true; return; }
  const v = PH.view[PH.app]; if (v && v.length) { v.pop(); ({ stock: stockRender, news: newsRender, gallery: galRender })[PH.app]?.(); return; }
  if (PH.app !== 'home') openApp('home'); else phoneShow(false);
}
function showRecent() {
  const el = $('phRecent'); if (!el.hidden) { el.hidden = true; return; }
  el.innerHTML = PH.recent.length ? `<div class="rc">${PH.recent.map(a => `<button type="button" class="card" data-app="${a}">${icHTML(a)}<b>${APP_NAME[a]}</b><span class="ph-note" style="color:var(--ph-sub)">${({ chat: '問城市、看 Agent 怎麼回答', stock: '自選、排行、ETF、大盤', news: '最新的台股新聞標題', camera: '拍城市的照片', gallery: `${PH.photos.length} 張照片`, map: '商店街導覽圖', calc: '計算機', music: '背景音樂' })[a] || ''}</span></button>`).join('')}</div><button type="button" class="clr">全部關閉</button>`
    : '<div class="empty">沒有最近使用的 App</div>';
  el.hidden = false;
  el.querySelectorAll('[data-app]').forEach(b => b.onclick = () => openApp(b.dataset.app));
  const c = el.querySelector('.clr'); if (c) c.onclick = () => { PH.recent = []; el.hidden = true; openApp('home'); };
  el.onclick = e => { if (e.target === el) el.hidden = true; };
}
phoneEl.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => ({ home: () => openApp('home'), back: phoneBack, recent: showRecent })[b.dataset.nav]()));
$('phClose').onclick = () => phoneShow(false);
// 收起手機的手勢：在狀態列或導覽列往右 (或往下) 滑；按 Esc (沒有其他視窗開著時) 也會收起
{ let sx = null, sy = 0; for (const el of [phoneEl.querySelector('.ph-status'), phoneEl.querySelector('.ph-nav')]) {
    el.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
    el.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if ((DESK() && dx > 60 && Math.abs(dy) < 50) || (!DESK() && dy > 60)) phoneShow(false); });
  } }
addEventListener('keydown', e => { if (e.key !== 'Escape' || !PH.open || typing(e)) return; const busy = ['settings', 'card', 'mapDlg', 'talk', 'questDlg'].some(id => { const x = $(id); return x && !x.hidden; }) || !$('phRecent').hidden || document.querySelector('dialog[open]'); if (!busy) phoneShow(false); }, true);
$('phoneBtn').onclick = () => phoneShow(true);
$('chatMini').onclick = () => phoneShow(!PH.open);
addEventListener('keydown', e => { if (typing(e) || document.querySelector('dialog[open]')) return; if (e.key.toLowerCase() === 'p') phoneShow(!PH.open); });
setInterval(() => { $('phTime').textContent = hhmmCity(); if (PH.app === 'home' && PH.open) homeClock(); if (PH.app === 'map' && PH.open) mapAppDraw(); }, 1000);

/* ---------- 通知：ETF 助理有新回答時，未讀數字與橫幅 ---------- */
function markRead() { PH.unread = 0; badges(); }
function badges() { for (const b of document.querySelectorAll('[data-badge]')) { b.hidden = !PH.unread; b.textContent = PH.unread; } const pb = $('phoneBtn'); let bd = pb.querySelector('.badge'); if (!bd) { bd = document.createElement('b'); bd.className = 'badge'; pb.appendChild(bd); } bd.hidden = !PH.unread; bd.textContent = PH.unread; }
let noteT = 0;
function phoneNotify(title, text) {
  if (PH.open && PH.app === 'chat') return;
  PH.unread++; badges();
  const el = $('phNote'), inPhone = PH.open;
  el.className = inPhone ? 'in-phone' : ''; (inPhone ? phBody : document.body).appendChild(el);
  el.innerHTML = `<span class="ni" style="background:${ICON.chat[0]}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8">${ICON.chat[1]}</svg></span><div style="min-width:0;flex:1"><div style="display:flex;justify-content:space-between;gap:8px"><b>${escH(title)}</b><span class="nt">剛剛</span></div><p>${escH(text)}</p></div>`;
  el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  el.onclick = () => { el.hidden = true; openApp('chat'); };
  clearTimeout(noteT); noteT = setTimeout(() => { el.hidden = true; }, 5200);
}

/* ---------- 主畫面：時鐘與天氣小工具、今日大盤、App 圖示、Dock ---------- */
function renderHome() {
  const el = $('app-home'), idx = (CITY.daily && CITY.daily.index) || null, d = cityDate();
  const mv = Object.keys(CO).filter(n => CITY.daily.stocks[CO[n].code]).map(n => [n, CITY.daily.stocks[CO[n].code].pct]).sort((a, b) => b[1] - a[1]);
  const up = mv.slice(0, 2), dn = mv.slice(-2).reverse(), rainy = typeof weather !== 'undefined' && weather.rain;
  el.innerHTML = `<div class="hw">
      <button type="button" class="wg" data-open="calc" aria-label="時鐘"><div class="big" id="hmClock">${hhmmCity()}</div><div class="sm" style="margin-top:8px">${d.md} ${d.wd}</div><div class="sm">都會時間 (資料日)</div></button>
      <button type="button" class="wg" data-open="map" aria-label="天氣"><div class="md">都會 ${rainy ? '下雨' : (typeof weather !== 'undefined' && weather.haze > 0.5 ? '多雲' : '晴')}</div><div style="font-size:34px;line-height:1.2">${rainy ? '☔' : '☀️'}</div><div class="sm">${rainy ? '大盤跌比較多，城市在下雨' : '城市的天氣跟著大盤'}</div></button>
      <button type="button" class="wg wide" data-open="stock" aria-label="加權指數"><div class="row"><span class="md">加權指數</span><span class="sm">${d.iso || ''} 收盤</span></div>
        ${idx ? `<div class="row"><span style="font:600 26px var(--font-body)">${idx.close.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span><span class="md ${idx.pct >= 0 ? 'upc' : 'dnc'}">${fmtPct(idx.pct)}</span></div>` : '<div class="sm">沒有指數資料</div>'}
        <div class="row sm" style="margin-top:4px"><span>漲最多 ${up.map(([n, p]) => `${n} <span class="upc">${fmtPct(p)}</span>`).join('、')}</span></div>
        <div class="row sm"><span>跌最多 ${dn.map(([n, p]) => `${n} <span class="dnc">${fmtPct(p)}</span>`).join('、')}</span></div></button>
    </div>
    <div class="apps">${APPS.filter(([a]) => !['chat', 'stock', 'news', 'camera'].includes(a)).map(([a, nm]) => `<button type="button" class="app-ic" data-open="${a}">${icHTML(a)}<span class="lb">${nm}</span></button>`).join('')}</div>
    <div class="dots"><i class="on"></i><i></i></div>
    <div class="dock">${['chat', 'stock', 'news', 'camera'].map(a => `<button type="button" class="app-ic" data-open="${a}" aria-label="${APP_NAME[a]}">${icHTML(a)}<span class="lb">${APP_NAME[a]}</span></button>`).join('')}</div>`;
  el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openApp(b.dataset.open));
  badges();
}
function homeClock() { const c = $('hmClock'); if (c) c.textContent = hhmmCity(); }

/* ---------- 看盤 App：自選、排行、ETF、大盤，點一檔看詳細資料 ---------- */
const STK = { tab: 'watch', rank: 'up' };
const quote = n => { const code = ETFS[n] ? n : CO[n] && CO[n].code, q = code && CITY.daily.stocks[code]; return q ? { name: ETFS[n] ? ETFS[n].name : n, code, close: q.close, change: q.change, pct: q.pct } : null; };
function watchList() { try { const w = JSON.parse(localStorage.getItem('etfcity.watch') || 'null'); if (Array.isArray(w) && w.length) return w; } catch (e) {} return [...ETF_KEYS, ...Object.values(CO).filter(c => c.rank < 999).sort((a, b) => a.rank - b.rank).slice(0, 10).map(c => c.name)]; }
function setWatch(w) { try { localStorage.setItem('etfcity.watch', JSON.stringify(w)); } catch (e) {} }
const cl = v => v > 0 ? 'up' : v < 0 ? 'dn' : 'fl';
const qrow = n => { const q = quote(n); if (!q) return ''; const lab = ETFS[n] ? `${n}` : `${q.code}`; return `<tr data-q="${escH(n)}"><td><div class="nm">${escH(ETFS[n] ? q.name : n)}</div><div class="cd">${lab}${ETFS[n] ? '・ETF' : ''}</div></td><td class="${cl(q.pct)}">${q.close != null ? q.close.toFixed(2) : '—'}</td><td class="${cl(q.pct)}">${q.change != null ? (q.change > 0 ? '▲' : q.change < 0 ? '▼' : '') + Math.abs(q.change).toFixed(2) : '—'}</td><td><span class="pc ${cl(q.pct)}">${fmtPct(q.pct)}</span></td></tr>`; };
const qtable = names => `<table class="qt"><thead><tr><th>商品</th><th>成交</th><th>漲跌</th><th>幅度</th></tr></thead><tbody>${names.map(qrow).join('')}</tbody></table>`;
function stockRender() {
  const el = $('app-stock'), v = PH.view.stock || (PH.view.stock = []), d = cityDate(), cur = v[v.length - 1];
  const demo = typeof scenarioKey !== 'undefined' && scenarioKey !== 'real';
  const foot = `<div class="ph-note">資料：證交所、櫃買中心 ${d.iso || ''} 收盤行情 (由 FinMind 與 OpenAPI 整理)。${demo ? '城市現在是示意行情，這裡仍顯示真實收盤資料。' : ''}只供學習，不是投資建議，也不預測漲跌。</div>`;
  if (cur) { stockDetail(el, cur, foot); return; }
  const tabs = [['watch', '自選'], ['rank', '排行'], ['etf', 'ETF'], ['cmp', '比較'], ['market', '大盤']];
  let body = '';
  if (STK.tab === 'watch') body = qtable(watchList()) + '<div class="ph-note">點一檔看詳細；在詳細頁可以加入或移除自選。</div>';
  else if (STK.tab === 'etf') body = qtable(ETF_KEYS) + `<div class="sk-card" style="margin-top:10px">${ETF_KEYS.map(k => { const r = CITY.returns && CITY.returns[k] && CITY.returns[k]['1y']; return `<div class="row" style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px"><span>${k} 近一年價格報酬</span><b class="${cl(r ? r.ret : 0)}">${r ? fmtPct(r.ret) : '—'}</b></div>`; }).join('')}<div class="ph-note">價格報酬，未含息；${(CITY.returns && CITY.returns['0050'] && CITY.returns['0050']['1y']) ? CITY.returns['0050']['1y'].from + ' 到 ' + CITY.returns['0050']['1y'].to : ''}</div></div>`;
  else if (STK.tab === 'cmp') body = cmpBody();
  else if (STK.tab === 'rank') {
    const all = Object.keys(CO).filter(n => quote(n)), sorted = STK.rank === 'cap' ? all.filter(n => CO[n].rank < 999).sort((a, b) => CO[a].rank - CO[b].rank) : all.sort((a, b) => (quote(b).pct - quote(a).pct) * (STK.rank === 'up' ? 1 : -1));
    body = `<div class="ph-tabs" style="padding:0 0 8px">${[['up', '漲幅'], ['dn', '跌幅'], ['cap', '市值']].map(([k, t]) => `<button type="button" data-rank="${k}" aria-pressed="${STK.rank === k}">${t}</button>`).join('')}</div>` + qtable(sorted.slice(0, 30));
  } else {
    const idx = CITY.daily.index, all = Object.keys(CO).map(quote).filter(Boolean), nUp = all.filter(q => q.pct > 0).length, nDn = all.filter(q => q.pct < 0).length, nFl = all.length - nUp - nDn;
    const byD = Object.keys(DIST).map(k => { const qs = Object.values(CO).filter(c => c.d === k).map(c => quote(c.name)).filter(Boolean); return [DIST[k].name, qs.length ? qs.reduce((a, q) => a + q.pct, 0) / qs.length : 0, qs.length]; }).filter(x => x[2]);
    const mx = Math.max(0.5, ...byD.map(x => Math.abs(x[1])));
    body = `<div class="sk-card"><div style="font-size:13px;color:#8a94a3">加權指數</div><div class="sk-d"><span class="px ${cl(idx ? idx.pct : 0)}">${idx ? idx.close.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</span> <span class="ch ${cl(idx ? idx.pct : 0)}">${idx ? fmtPct(idx.pct) : ''}</span></div></div>
      <div class="sk-card"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><span class="up" style="color:#ff4d4f">上漲 ${nUp}</span><span style="color:#8a94a3">平盤 ${nFl}</span><span style="color:#22c55e">下跌 ${nDn}</span></div><div class="sk-bar"><i style="width:${nUp / all.length * 100}%;background:#ff4d4f"></i><i style="width:${nFl / all.length * 100}%;background:#5b6574"></i><i style="width:${nDn / all.length * 100}%;background:#22c55e"></i></div><div class="ph-note">城市裡的 ${all.length} 家公司 (市值前 100 大等)</div></div>
      <div class="sk-card"><div style="font-size:13px;color:#8a94a3;margin-bottom:6px">各街 (產業) 平均漲跌</div>${byD.map(([nm, v]) => `<div style="display:grid;grid-template-columns:64px 1fr 62px;align-items:center;gap:8px;font-size:13px;margin:5px 0"><span>${nm}</span><div style="height:8px;background:#1d2430;border-radius:4px;position:relative"><i style="position:absolute;top:0;bottom:0;${v >= 0 ? 'left:50%' : 'right:50%'};width:${Math.abs(v) / mx * 50}%;background:${v >= 0 ? '#ff4d4f' : '#22c55e'};border-radius:4px"></i></div><b class="${cl(v)}" style="text-align:right">${fmtPct(v)}</b></div>`).join('')}<div class="ph-note">簡單平均 (沒有依市值加權)</div></div>`;
  }
  el.innerHTML = `<div class="app-h"><div><h3>看盤</h3><div class="sub">${d.iso || ''} 收盤</div></div></div>
    <div class="ph-tabs">${tabs.map(([k, t]) => `<button type="button" data-tab="${k}" aria-pressed="${STK.tab === k}">${t}</button>`).join('')}</div>
    <div class="app-scroll">${body}${foot}</div>`;
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { STK.tab = b.dataset.tab; stockRender(); });
  el.querySelectorAll('[data-rank]').forEach(b => b.onclick = () => { STK.rank = b.dataset.rank; stockRender(); });
  el.querySelectorAll('[data-q]').forEach(r => r.onclick = () => { v.push(r.dataset.q); stockRender(); });
  if (STK.tab === 'cmp') cmpWire(el);
}
function stockDetail(el, n, foot) {
  const q = quote(n), isE = !!ETFS[n], c = CO[n], w = watchList(), inW = w.includes(n);
  const news = (!isE && NEWS[n]) || [], held = isE ? [] : ETF_KEYS.filter(k => ETFS[k].w[n] != null);
  const top = isE ? Object.entries(ETFS[n].w).sort((a, b) => b[1] - a[1]).slice(0, 10) : [];
  el.innerHTML = `<div class="app-h"><button type="button" class="ph-back" data-back>‹ 返回</button><button type="button" class="ph-btn ghost" data-watch>${inW ? '★ 已自選' : '☆ 加入自選'}</button></div>
    <div class="app-scroll"><div class="sk-card sk-d"><div style="font:700 18px var(--font-body)">${escH(isE ? q.name : n)} <span style="font-size:13px;color:#8a94a3">${q ? q.code : ''}${isE ? '・' + ETFS[n].type + ' ETF' : c ? '・' + escH(c.ind || '') : ''}</span></div>
      <div><span class="px ${cl(q ? q.pct : 0)}">${q && q.close != null ? q.close.toFixed(2) : '—'}</span></div><div class="ch ${cl(q ? q.pct : 0)}">${q ? `${q.change > 0 ? '▲' : q.change < 0 ? '▼' : ''}${Math.abs(q.change).toFixed(2)}　${fmtPct(q.pct)}` : ''}</div></div>
    ${isE ? `<div class="sk-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-size:13px;color:#8a94a3">月收盤走勢 (價格，未含息)</span><span class="ph-tabs" style="padding:0">${[[12, '1年'], [36, '3年'], [60, '5年'], [0, '全部']].map(([m, t]) => `<button type="button" data-rg="${m}" aria-pressed="${(PH.rg || 36) === m}">${t}</button>`).join('')}</span></div><canvas id="skChart" width="640" height="300" style="width:100%;height:150px"></canvas></div>
      <div class="sk-card"><div style="font-size:13px;color:#8a94a3;margin-bottom:6px">前十大持股 (${CITY.holdings_meta ? CITY.holdings_meta.as_of : ''})</div>${top.map(([m, wt]) => `<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0"><span>${escH(m)}</span><b>${wt.toFixed(2)}%</b></div>`).join('')}<div class="ph-note">只計前十大</div></div>`
      : `<div class="sk-card sk-kv"><div><span>市值占大盤</span><b>${c && c.share != null ? c.share.toFixed(2) + '%' : '—'}</b></div><div><span>市值排名</span><b>${c && c.rank < 999 ? '第 ' + c.rank + ' 名' : '—'}</b></div><div><span>產業</span><b>${escH(c ? c.ind || '' : '')}</b></div><div><span>城市裡</span><b>${c ? DIST[c.d].name : ''}</b></div></div>
      <div class="sk-card"><div style="font-size:13px;color:#8a94a3;margin-bottom:6px">哪些 ETF 的前十大有它</div>${held.length ? held.map(k => `<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0"><span>${k} ${ETFS[k].name}</span><b>${ETFS[k].w[n].toFixed(2)}%</b></div>`).join('') : '<div style="font-size:13px">不在這 5 檔 ETF 的前十大</div>'}</div>
      <div class="sk-card"><div style="font-size:13px;color:#8a94a3;margin-bottom:6px">新聞</div>${news.length ? news.map(it => `<div style="padding:6px 0;border-bottom:1px solid #1d2430"><div style="font-size:14px;line-height:1.45">${escH(it.title)}</div><div style="font-size:11.5px;color:#8a94a3">${escH(it.source)}・${escH(it.date)}</div></div>`).join('') : '<div style="font-size:13px">沒有最近的新聞</div>'}</div>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 8px">${!isE && c && c.front ? '<button type="button" class="ph-btn" data-go>在城市裡找這家店</button>' : ''}<button type="button" class="ph-btn ghost" data-ask>問 ETF 助理</button></div>${foot}</div>`;
  el.querySelector('[data-back]').onclick = phoneBack;
  el.querySelector('[data-watch]').onclick = () => { setWatch(inW ? w.filter(x => x !== n) : [...w, n]); stockRender(); };
  const go = el.querySelector('[data-go]'); if (go) go.onclick = () => { walkToStore(n, { card: true, fast: true }); if (!DESK()) phoneShow(false); };
  el.querySelector('[data-ask]').onclick = () => ask(isE ? `${n} 前十大是哪些？` : `${n}今天怎麼了？`);
  el.querySelectorAll('[data-rg]').forEach(b => b.onclick = () => { PH.rg = +b.dataset.rg; stockRender(); });
  if (isE) drawSkChart(n);
}
function drawSkChart(k) {
  const cv = $('skChart'); if (!cv) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, all = (CITY.monthly && CITY.monthly[k]) || [], m = PH.rg ?? 36, S = m ? all.slice(-m) : all;
  g.clearRect(0, 0, W, H); if (S.length < 2) return;
  const vs = S.map(s => s[1]), lo = Math.min(...vs), hi = Math.max(...vs), pad = 24, x = i => pad + i / (S.length - 1) * (W - pad * 2), y = v => H - pad - (v - lo) / ((hi - lo) || 1) * (H - pad * 2);
  const upc = vs.at(-1) >= vs[0] ? '#ff4d4f' : '#22c55e';
  g.strokeStyle = '#1d2430'; g.lineWidth = 1; for (let i = 0; i <= 3; i++) { const yy = pad + i * (H - pad * 2) / 3; g.beginPath(); g.moveTo(pad, yy); g.lineTo(W - pad, yy); g.stroke(); }
  const gr = g.createLinearGradient(0, pad, 0, H - pad); gr.addColorStop(0, upc + '55'); gr.addColorStop(1, upc + '00');
  g.beginPath(); S.forEach((s, i) => i ? g.lineTo(x(i), y(s[1])) : g.moveTo(x(i), y(s[1]))); g.lineTo(x(S.length - 1), H - pad); g.lineTo(x(0), H - pad); g.closePath(); g.fillStyle = gr; g.fill();
  g.beginPath(); S.forEach((s, i) => i ? g.lineTo(x(i), y(s[1])) : g.moveTo(x(i), y(s[1]))); g.strokeStyle = upc; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#8a94a3'; g.font = '20px sans-serif'; g.fillText(S[0][0], pad, H - 4); g.textAlign = 'right'; g.fillText(S.at(-1)[0], W - pad, H - 4); g.fillText(hi.toFixed(2), W - pad, pad - 6); g.textAlign = 'left';
}

/* ---------- 看盤 App 的「比較」：兩檔 ETF 並排 (數字都用 TOOLS 算，和 ETF 助理的回答一致) ---------- */
const D_COL = { semi: '#5b8dff', tech: '#22b8cf', fin: '#f0b429', port: '#ff7a59', life: '#4cc38a' };
const dCol = k => D_COL[k] || '#8a94a3';
STK.a = ETF_KEYS.includes('0050') ? '0050' : ETF_KEYS[0]; STK.b = ETF_KEYS.includes('00878') ? '00878' : ETF_KEYS[1] || ETF_KEYS[0];
try { const j = JSON.parse(localStorage.getItem('etfcity.cmp') || 'null'); if (j && ETFS[j[0]] && ETFS[j[1]] && j[0] !== j[1]) { STK.a = j[0]; STK.b = j[1]; } } catch (e) {}
function cmpData(k) {
  const H = TOOLS.get_holdings({ etf: k }), q = quote(k), info = ETFS[k].info || {};
  let r1y = null, r3y = null, dv = null;
  try { r1y = TOOLS.get_return({ etf: k, period: '1y' }); } catch (e) {}
  try { r3y = TOOLS.get_return({ etf: k, period: '3y' }); } catch (e) {}
  try { dv = TOOLS.get_dividends({ etf: k }); } catch (e) {}
  const byD = {}; for (const t of H.top10) { const d = CO[t.name] ? CO[t.name].d : 'life'; byD[d] = (byD[d] || 0) + t.w; }
  return { k, H, q, info, r1y, r3y, dv, byD };
}
function cmpBody() {
  const a = STK.a, b = STK.b, A = cmpData(a), Bd = cmpData(b), O = TOOLS.holdings_overlap({ a, b });
  const pick = (side, cur, other) => `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span style="font-size:12px;color:#8a94a3;width:16px">${side}</span>${ETF_KEYS.map(k => `<button type="button" data-cmp="${side}${k}" aria-pressed="${k === cur}" ${k === other ? 'disabled' : ''} style="border:0;border-radius:999px;padding:6px 11px;font:600 12.5px var(--font-body);cursor:pointer;background:${k === cur ? ETFS[k].color : '#161b23'};color:${k === cur ? '#fff' : k === other ? '#4b5563' : '#c9d3df'};box-shadow:inset 3px 0 0 ${ETFS[k].color}">${k}</button>`).join('')}</div>`;
  const pct = v => v == null ? '—' : `<b class="${cl(v)}">${fmtPct(v)}</b>`;
  const row = (lab, x, y, sub) => `<tr><td style="color:#8a94a3;font-size:12.5px;text-align:left;padding:7px 4px">${lab}${sub ? `<div style="font-size:10.5px;color:#5f6b7a">${sub}</div>` : ''}</td><td style="text-align:right;padding:7px 4px">${x}</td><td style="text-align:right;padding:7px 4px">${y}</td></tr>`;
  const dvTxt = D => D && D.ok ? `${divFmt(D.sum)} 元<div style="font-size:11px;color:#8a94a3">${D.n} 次</div>` : '—';
  const top1 = D => { const t = D.H.top10[0]; return t ? `${escH(t.name)}<div style="font-size:11px;color:#8a94a3">${t.w.toFixed(2)}%</div>` : '—'; };
  const close = D => D.q && D.q.close != null ? `${D.q.close.toFixed(2)}<div style="font-size:11px">${pct(D.q.pct)}</div>` : '—';
  const head = D => `<div style="font:700 15px var(--font-body);color:${ETFS[D.k].color}">${D.k}</div><div style="font-size:11.5px;color:#c9d3df">${escH(ETFS[D.k].name)}</div>`;
  const semi = D => (D.byD.semi || 0);
  const bar = D => { const tot = D.H.top10_sum || 1; return `<div style="display:flex;align-items:center;gap:8px;margin:6px 0"><span style="width:46px;font:700 12px var(--font-body);color:${ETFS[D.k].color}">${D.k}</span><div class="sk-bar" style="flex:1;height:14px;border-radius:4px">${Object.keys(DIST).filter(d => D.byD[d]).sort((x, y) => D.byD[y] - D.byD[x]).map(d => `<i title="${DIST[d].name} ${r2(D.byD[d])}%" style="width:${D.byD[d] / tot * 100}%;background:${dCol(d)}"></i>`).join('')}</div><span style="width:52px;text-align:right;font-size:11.5px;color:#8a94a3">${r2(D.H.top10_sum)}%</span></div>`; };
  const used = Object.keys(DIST).filter(d => A.byD[d] || Bd.byD[d]);
  const ovMax = Math.min(A.H.top10_sum, Bd.H.top10_sum) || 1;
  const shared = O.shared.slice(0, 10).map(x => `<div style="display:grid;grid-template-columns:1fr 64px 64px;gap:6px;font-size:13px;padding:3px 0;font-variant-numeric:tabular-nums"><span>${escH(x.name)}</span><span style="text-align:right;color:${ETFS[a].color}">${x[a].toFixed(2)}%</span><span style="text-align:right;color:${ETFS[b].color}">${x[b].toFixed(2)}%</span></div>`).join('');
  return `<div class="sk-card" style="display:flex;flex-direction:column;gap:8px">${pick('A', a, b)}${pick('B', b, a)}</div>
    <div class="sk-card" style="padding:6px 10px"><table class="qt" style="table-layout:fixed"><thead><tr><th style="width:34%"></th><th>${head(A)}</th><th>${head(Bd)}</th></tr></thead><tbody>
      ${row('類型', escH(ETFS[a].type || '—'), escH(ETFS[b].type || '—'))}
      ${row('配息頻率', escH(A.info.dividend_freq || '—'), escH(Bd.info.dividend_freq || '—'))}
      ${row('收盤與漲跌', close(A), close(Bd), cityDate().iso || '')}
      ${row('近一年報酬', pct(A.r1y && A.r1y.ret), pct(Bd.r1y && Bd.r1y.ret), '價格報酬，未含息')}
      ${row('近三年報酬', pct(A.r3y && A.r3y.ret), pct(Bd.r3y && Bd.r3y.ret), '價格報酬，未含息')}
      ${row('最近一年配息', dvTxt(A.dv), dvTxt(Bd.dv), '每單位')}
      ${row('前十大合計', `<b>${r2(A.H.top10_sum)}%</b>`, `<b>${r2(Bd.H.top10_sum)}%</b>`)}
      ${row('第一大持股', top1(A), top1(Bd))}
      ${row('前十大裡的半導體', `${r2(semi(A))}%`, `${r2(semi(Bd))}%`, '佔整檔 ETF 的比重')}
    </tbody></table></div>
    <div class="sk-card"><div style="font-size:13px;color:#8a94a3;margin-bottom:6px">前十大重疊</div>
      <div style="display:flex;align-items:baseline;gap:8px"><span style="font:700 30px var(--font-body);font-variant-numeric:tabular-nums">${O.count}</span><span style="font-size:13px">家共同持有，重疊權重 <b>${r2(O.overlap)}%</b></span></div>
      <div class="sk-bar" style="margin:8px 0 4px"><i style="width:${Math.min(100, O.overlap / ovMax * 100)}%;background:linear-gradient(90deg,${ETFS[a].color},${ETFS[b].color})"></i></div>
      <div class="ph-note" style="padding:2px 0 6px">重疊權重：共同持股取兩檔裡較小的權重相加，數字越大，兩檔買到的東西越像。</div>
      ${O.count ? `<div style="display:grid;grid-template-columns:1fr 64px 64px;gap:6px;font-size:11.5px;color:#8a94a3"><span>共同持股</span><span style="text-align:right">${a}</span><span style="text-align:right">${b}</span></div>${shared}` : '<div style="font-size:13px">前十大沒有共同持有的公司</div>'}
    </div>
    <div class="sk-card"><div style="font-size:13px;color:#8a94a3;margin-bottom:4px">前十大分布在哪幾條街 (產業)</div>${bar(A)}${bar(Bd)}
      <div style="display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:#c9d3df;margin-top:6px">${used.map(d => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${dCol(d)};vertical-align:-1px;margin-right:4px"></i>${DIST[d].name}</span>`).join('')}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 8px"><button type="button" class="ph-btn" data-cmpgo>在城市裡看兩條導引線</button><button type="button" class="ph-btn ghost" data-cmpask>問 ETF 助理</button></div>
    <div class="ph-note">持股只計前十大 (${CITY.holdings_meta && CITY.holdings_meta.as_of ? '資料日 ' + CITY.holdings_meta.as_of : ''})；報酬是價格報酬，未含息；配息是最近一年每單位的現金股利合計。只供學習比較，不是投資建議。</div>`;
}
function cmpPick(side, k) {
  if (!ETFS[k]) return;
  if (side === 'A' && k !== STK.b) STK.a = k; else if (side === 'B' && k !== STK.a) STK.b = k;
  try { localStorage.setItem('etfcity.cmp', JSON.stringify([STK.a, STK.b])); } catch (e) {}
  stockRender();
}
function cmpGoCity() {
  setFocus(new Set([STK.a, STK.b]));
  const O = TOOLS.holdings_overlap({ a: STK.a, b: STK.b });
  setRings(O.shared.map(x => ({ n: x.name, color: 0xffd23f })));
  if (!DESK()) phoneShow(false);
  toast(`地上只留下 <b>${STK.a}</b> 和 <b>${STK.b}</b> 的導引線，黃色光柱是兩檔都持有的 ${O.count} 家店`, 4200);
}
function cmpAsk() { openApp('chat'); ask(`${STK.a} 跟 ${STK.b} 差在哪？`); }
function cmpWire(el) {
  el.querySelectorAll('[data-cmp]').forEach(bt => bt.onclick = () => cmpPick(bt.dataset.cmp[0], bt.dataset.cmp.slice(1)));
  const go = el.querySelector('[data-cmpgo]'); if (go) go.onclick = cmpGoCity;
  const ak = el.querySelector('[data-cmpask]'); if (ak) ak.onclick = cmpAsk;
}

/* ---------- 財經新聞 App：全部新聞依時間排列，可以依街篩選、搜尋；點進去看標題、來源與原文連結 ---------- */
const NW = { dist: 'all', q: '' };
function newsAll() {
  const m = new Map();
  for (const [n, list] of Object.entries(NEWS)) for (const it of list) { const k = it.link || it.title; if (!m.has(k)) m.set(k, { ...it, cos: [] }); m.get(k).cos.push(n); }
  return [...m.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
function newsRender() {
  const el = $('app-news'), v = PH.view.news || (PH.view.news = []), cur = v[v.length - 1];
  if (cur) {
    const it = cur;
    el.innerHTML = `<div class="app-h"><button type="button" class="ph-back" data-back>‹ 返回</button></div><div class="app-scroll"><div class="ph-card"><div style="font:700 19px/1.5 var(--font-body)">${escH(it.title)}</div><div class="nw"><span class="mt">${escH(it.source)}・${escH(it.date)}</span><div>${it.cos.map(n => `<span class="tag">${escH(n)}</span>`).join('')}</div></div>
      <p class="ph-note" style="font-size:13px">這個 App 只收錄新聞標題；內文請按「看原文」到媒體網站閱讀。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${it.link ? `<a class="ph-btn" href="${escH(it.link)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">看原文</a>` : ''}${CO[it.cos[0]] && CO[it.cos[0]].front ? '<button type="button" class="ph-btn ghost" data-go>去這家店</button>' : ''}<button type="button" class="ph-btn ghost" data-ask>問 ETF 助理</button></div></div>
      <div class="ph-note">${escH(NEWS_NOTE)}</div></div>`;
    el.querySelector('[data-back]').onclick = phoneBack;
    const go = el.querySelector('[data-go]'); if (go) go.onclick = () => { walkToStore(it.cos[0], { card: true, fast: true }); if (!DESK()) phoneShow(false); };
    el.querySelector('[data-ask]').onclick = () => ask(`${it.cos[0]}今天怎麼了？`);
    return;
  }
  const items = newsAll().filter(it => (NW.dist === 'all' || it.cos.some(n => CO[n] && CO[n].d === NW.dist)) && (!NW.q || it.title.includes(NW.q) || it.cos.some(n => n.includes(NW.q))));
  el.innerHTML = `<div class="app-h"><div><h3>財經新聞</h3><div class="sub">${escH((CITY.news && CITY.news.date) || '')}・${items.length} 則</div></div></div>
    <div class="ph-search"><span aria-hidden="true">🔍</span><input id="nwQ" placeholder="搜尋公司或關鍵字" value="${escH(NW.q)}" aria-label="搜尋新聞"></div>
    <div class="ph-tabs">${[['all', '全部'], ...Object.keys(DIST).map(k => [k, DIST[k].name])].map(([k, t]) => `<button type="button" data-d="${k}" aria-pressed="${NW.dist === k}">${t}</button>`).join('')}</div>
    <div class="app-scroll">${items.slice(0, 80).map((it, i) => `<div class="ph-card nw" data-i="${i}"><div class="tt">${escH(it.title)}</div><div class="mt">${escH(it.source)}・${escH(it.date)}</div><div>${it.cos.slice(0, 3).map(n => `<span class="tag">${escH(n)}</span>`).join('')}</div></div>`).join('') || '<div class="ph-note">沒有符合的新聞</div>'}<div class="ph-note">${escH(NEWS_NOTE)}</div></div>`;
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { NW.dist = b.dataset.d; newsRender(); });
  el.querySelectorAll('[data-i]').forEach(c => c.onclick = () => { v.push(items[+c.dataset.i]); newsRender(); });
  const qi = $('nwQ'); qi.oninput = () => { NW.q = qi.value.trim(); clearTimeout(qi._t); qi._t = setTimeout(() => { newsRender(); const q2 = $('nwQ'); q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); }, 250); };
}

/* ---------- 相機 App：取景器是城市的畫面 (後鏡頭用眼睛視角、前鏡頭自拍)，可以加濾鏡、存到相簿 ---------- */
const FILTERS = [['原色', 'none'], ['黑白', 'grayscale(1) contrast(1.1)'], ['懷舊', 'sepia(.55) saturate(1.2) contrast(1.05)'], ['鮮豔', 'saturate(1.5) contrast(1.08)']];
function camEnter() {
  const el = $('app-camera');
  if (!el.innerHTML) {
    el.innerHTML = `<div class="cam-top"><button type="button" data-grid>格線</button><span id="camPlace"></span><button type="button" data-face>${PH.cam.facing === 'back' ? '後鏡頭' : '自拍'}</button></div>
      <div class="cam-vf"><canvas id="camVf"></canvas><div class="cam-grid" hidden></div><div class="cam-flash"></div></div>
      <div class="cam-flt">${FILTERS.map(([t], i) => `<button type="button" data-f="${i}" aria-pressed="${PH.cam.filter === i}">${t}</button>`).join('')}</div>
      <div class="cam-ctl"><button type="button" class="cam-thumb" aria-label="打開相簿"></button><button type="button" class="cam-shot" aria-label="拍照"></button><button type="button" class="cam-flip" aria-label="切換前後鏡頭"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5"/></svg></button></div>`;
    el.querySelector('.cam-shot').onclick = () => { PH.cam.shoot = true; };
    el.querySelector('.cam-flip').onclick = () => { PH.cam.facing = PH.cam.facing === 'back' ? 'front' : 'back'; camApply(); };
    el.querySelector('.cam-thumb').onclick = () => openApp('gallery');
    el.querySelector('[data-grid]').onclick = () => { PH.cam.grid = !PH.cam.grid; el.querySelector('.cam-grid').hidden = !PH.cam.grid; };
    el.querySelector('[data-face]').onclick = el.querySelector('.cam-flip').onclick;
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { PH.cam.filter = +b.dataset.f; el.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.f === PH.cam.filter))); $('camVf').style.filter = FILTERS[PH.cam.filter][1]; });
  }
  $('camVf').style.filter = FILTERS[PH.cam.filter][1];
  galLoad().then(() => camThumb());
  if (PH.prevView == null) PH.prevView = ME.view;
  camApply();
}
function camApply() {
  const front = PH.cam.facing === 'front'; window.__selfie = front;
  setView(front ? 'tp' : 'fp');
  const b = $('app-camera').querySelector('[data-face]'); if (b) b.textContent = front ? '自拍' : '後鏡頭';
}
function camLeave() { if (window.__selfie == null && PH.prevView == null) return; window.__selfie = false; if (PH.prevView != null) { setView(PH.prevView); PH.prevView = null; } }
function camThumb() { const t = $('app-camera').querySelector('.cam-thumb'); if (t) t.style.backgroundImage = PH.photos.length ? `url(${PH.photos[0].thumb || PH.photos[0].data})` : 'none'; }
function placeLabel() {
  if (typeof inPark === 'function' && inPark(ME.x, ME.z)) return '市民公園';
  if (typeof inMarket === 'function' && inMarket(ME.x, ME.z)) return '漁港魚市場';
  if (inPlaza(ME.x, ME.z)) return 'ETF 廣場';
  const s = spurU(ME.x, ME.z); if (s && s.u > L.shop) return '港區大道';
  const n = nearestStore(); if (n) return `${n} 門口`;
  const q = ringS(ME.x, ME.z), d = LAY.dists.find(d => q.s >= d.s0 && q.s <= d.s1); return d ? DIST[d.k].name : '商店街';
}
// 每次畫完 3D 畫面後：把畫面複製到取景器；按下快門時存一張照片 (只拍城市，不含按鈕)
const _vfTmp = mkCanvas(2, 2);
function phoneAfterRender() {
  if (!(PH.open && PH.app === 'camera')) return;
  const vf = $('camVf'); if (!vf) return; const src = renderer.domElement, r = vf.getBoundingClientRect(); if (!r.width) return;
  const dpr = Math.min(devicePixelRatio, 2), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (vf.width !== w || vf.height !== h) { vf.width = w; vf.height = h; }
  // 從 3D 畫面中間裁一塊和取景器一樣比例的區域 (桌機時避開被手機擋住的右邊)
  const SW = src.width, SH = src.height, ar = w / h, offX = DESK() && PH.open ? SW * 0.36 : SW * 0.5;
  let sh = SH * 0.92, sw = sh * ar; if (sw > SW * 0.6) { sw = SW * 0.6; sh = sw / ar; }
  const sx = Math.max(0, Math.min(SW - sw, offX - sw / 2)), sy = (SH - sh) / 2;
  const g = vf.getContext('2d'); g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  const pl = $('camPlace'); if (pl && (PH.timer++ % 30 === 0)) pl.textContent = placeLabel();
  if (PH.cam.shoot) {
    PH.cam.shoot = false;
    const W = 1080, H = Math.round(W / ar); _vfTmp.width = W; _vfTmp.height = H; const t = _vfTmp.getContext('2d');
    t.filter = FILTERS[PH.cam.filter][1]; t.drawImage(src, sx, sy, sw, sh, 0, 0, W, H); t.filter = 'none';
    t.fillStyle = 'rgba(255,255,255,.85)'; t.font = `600 ${Math.round(W / 34)}px ${FONT}`; t.textAlign = 'right'; t.fillText(`ETF 都會・${placeLabel()}・${hhmmCity()}`, W - 24, H - 24);   // 照片右下角的浮水印
    const photo = { id: Date.now(), t: new Date().toISOString(), place: placeLabel(), city: hhmmCity(), data: _vfTmp.toDataURL('image/jpeg', 0.86) };
    { const tc = mkCanvas(240, Math.round(240 / ar)); tc.getContext('2d').drawImage(_vfTmp, 0, 0, tc.width, tc.height); photo.thumb = tc.toDataURL('image/jpeg', 0.7); }   // 縮圖 (相簿格狀列表用，比原圖小很多)
    PH.photos.unshift(photo); galSave(photo); camThumb();
    while (PH.photos.length > PHOTO_MAX) galDel(PH.photos.at(-1).id);   // 最多保留 PHOTO_MAX 張，多的刪最舊的
    const f = $('app-camera').querySelector('.cam-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    window.SFX?.shutter?.();
    // 攝影任務：目標點投影到畫面上，落在取景器裁切的範圍內就算拍到
    const inFrame = p => { const v = new THREE.Vector3(p[0], p[1], p[2]).project(camera); if (v.z > 1 || v.z < -1) return false; const px = (v.x + 1) / 2 * SW, py = (1 - v.y) / 2 * SH; return px > sx + sw * 0.08 && px < sx + sw * 0.92 && py > sy + sh * 0.08 && py < sy + sh * 0.92; };
    const hits = typeof window.gameOnPhoto === 'function' ? window.gameOnPhoto(inFrame, PH.cam.facing === 'front') : [];
    if (!hits.length && typeof toast === 'function') toast('<b>已存到相簿</b>' + escH(photo.place), 1600);
  }
}

/* ---------- 相簿 App：照片存在這台瀏覽器 (IndexedDB)，可以下載、分享、刪除 ---------- */
let galDB = null, galLoaded = false; const PHOTO_MAX = 60;
function galOpenDB() { return new Promise(res => { try { const rq = indexedDB.open('etfcity', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('photos', { keyPath: 'id' }); rq.onsuccess = () => res(galDB = rq.result); rq.onerror = () => res(null); } catch (e) { res(null); } }); }
async function galLoad() {
  if (galLoaded) return; galLoaded = true;
  const db = galDB || await galOpenDB(); if (!db) return;
  await new Promise(res => { try { const rq = db.transaction('photos').objectStore('photos').getAll(); rq.onsuccess = () => { const got = rq.result || []; const ids = new Set(PH.photos.map(p => p.id)); PH.photos.push(...got.filter(p => !ids.has(p.id))); PH.photos.sort((a, b) => b.id - a.id); res(); }; rq.onerror = () => res(); } catch (e) { res(); } });
}
async function galSave(p) { const db = galDB || await galOpenDB(); if (!db) return; try { db.transaction('photos', 'readwrite').objectStore('photos').put(p); } catch (e) {} }
async function galDel(id) { PH.photos = PH.photos.filter(p => p.id !== id); const db = galDB || await galOpenDB(); if (!db) return; try { db.transaction('photos', 'readwrite').objectStore('photos').delete(id); } catch (e) {} }
async function galRender() {
  await galLoad();
  const el = $('app-gallery'), v = PH.view.gallery || (PH.view.gallery = []), cur = v[v.length - 1];
  if (cur != null) {
    const i = PH.photos.findIndex(p => p.id === cur), p = PH.photos[i]; if (!p) { v.pop(); galRender(); return; }
    el.innerHTML = `<div class="gal-v"><div class="app-h" style="color:#fff"><button type="button" class="ph-back" style="color:#fff" data-back>‹ 相簿</button><span class="sub" style="color:#bbb">${i + 1} / ${PH.photos.length}</span></div><img alt="照片：${escH(p.place)}" src="${p.data}"><div class="ph-note" style="color:#bbb;text-align:center">${escH(p.place)}・都會時間 ${escH(p.city)}・${new Date(p.t).toLocaleString('zh-TW')}</div>
      <div class="gal-a"><button type="button" data-nb="-1" ${i <= 0 ? 'disabled' : ''}>‹ 上一張</button><a download="ETF都會-${p.id}.jpg" href="${p.data}">下載</a>${navigator.share ? '<button type="button" data-share>分享</button>' : ''}<button type="button" data-del>刪除</button><button type="button" data-nb="1" ${i >= PH.photos.length - 1 ? 'disabled' : ''}>下一張 ›</button></div></div>`;
    el.querySelector('[data-back]').onclick = phoneBack;
    el.querySelectorAll('[data-nb]').forEach(b => b.onclick = () => { const j = i + +b.dataset.nb; if (PH.photos[j]) { v[v.length - 1] = PH.photos[j].id; galRender(); } });
    el.querySelector('[data-del]').onclick = async () => { await galDel(p.id); v.pop(); galRender(); camThumb(); };
    const sh = el.querySelector('[data-share]'); if (sh) sh.onclick = async () => { try { const blob = await (await fetch(p.data)).blob(), file = new File([blob], `ETF都會-${p.id}.jpg`, { type: 'image/jpeg' }); if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'ETF 都會' }); else await navigator.share({ title: 'ETF 都會', text: p.place }); } catch (e) {} };
    return;
  }
  el.innerHTML = `<div class="app-h"><div><h3>相簿</h3><div class="sub">${PH.photos.length} 張照片・存在這台瀏覽器 (最多 ${PHOTO_MAX} 張)</div></div><button type="button" class="ph-btn ghost" data-cam>拍照</button></div>
    <div class="app-scroll">${PH.photos.length ? `<div class="gal">${PH.photos.map(p => `<button type="button" data-id="${p.id}" style="background-image:url(${p.thumb || p.data})" aria-label="${escH(p.place)}"></button>`).join('')}</div>` : '<div class="ph-card" style="text-align:center">還沒有照片。打開「相機」拍城市的樣子吧 (也可以自拍)。</div>'}</div>`;
  el.querySelector('[data-cam]').onclick = () => openApp('camera');
  el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { v.push(+b.dataset.id); galRender(); });
}

/* ---------- 地圖 App：商店街導覽圖，點店家直接傳送；可以搜尋公司 ---------- */
function mapAppRender() {
  const el = $('app-map');
  el.innerHTML = `<div class="app-h"><div><h3>地圖</h3><div class="sub">點店家直接傳送過去</div></div></div>
    <form class="ph-search" id="mapQf"><span aria-hidden="true">🔍</span><input id="mapQ" list="mapQl" placeholder="搜尋公司，例如 台積電" aria-label="搜尋公司"><datalist id="mapQl">${Object.keys(CO).filter(n => CO[n].front).map(n => `<option value="${escH(n)}">`).join('')}</datalist></form>
    <div class="app-scroll map-a"><canvas id="mapAppCv" aria-label="商店街導覽圖"></canvas><div class="map-leg" style="margin-top:8px"><span><i style="background:#d13a3a"></i>上漲</span><span><i style="background:#0f8a55"></i>下跌</span><span><i style="background:#e9e2c9"></i>平盤</span></div>
    <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="ph-btn ghost" data-home>回到廣場</button><button type="button" class="ph-btn ghost" data-park>去市民公園</button><button type="button" class="ph-btn ghost" data-mk>去魚市場</button></div></div>`;
  const cv = $('mapAppCv');
  cv.onclick = e => { const n = storeAtMap(cv, e.clientX, e.clientY); if (n) { teleportStore(n, true); if (!DESK()) phoneShow(false); } };
  $('mapQf').onsubmit = e => { e.preventDefault(); const n = $('mapQ').value.trim(); if (CO[n] && CO[n].front) { teleportStore(n, true); if (!DESK()) phoneShow(false); } };
  el.querySelector('[data-home]').onclick = () => goPlaza();
  el.querySelector('[data-park]').onclick = () => teleport(PK.x0 + (PK.x1 - PK.x0) * 0.5, PK.z1 - 3, Math.PI);
  el.querySelector('[data-mk]').onclick = () => teleport((MK.x0 + MK.x1) / 2, MK.z1 + 1.2, Math.PI);
  requestAnimationFrame(mapAppDraw);
}
function mapAppDraw() { const cv = $('mapAppCv'); if (!cv) return; const r = cv.getBoundingClientRect(); if (!r.width) return; const dpr = Math.min(devicePixelRatio, 2); if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); } drawMap(cv, true); }

/* ---------- 計算機 ---------- */
const CALC = { v: '0', ex: '', acc: null, op: null, fresh: true };
function calcRender() {
  const el = $('app-calc');
  if (!el.innerHTML) {
    el.innerHTML = `<div class="calc-d"><div class="ex" id="cEx"></div><div class="v" id="cV">0</div></div><div class="calc-k">${['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '⌫', '0', '.', '='].map(k => `<button type="button" class="${'÷×−+'.includes(k) ? 'op' : k === '=' ? 'eq' : 'C±%⌫'.includes(k) ? 'fn' : ''}" data-k="${k}">${k}</button>`).join('')}</div>`;
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => calcKey(b.dataset.k));
  }
  calcShow();
}
function calcNum(x) { if (!isFinite(x)) return '錯誤'; const s = String(+x.toPrecision(12)); return s.length > 14 ? x.toExponential(6) : s; }
function calcDo(a, op, b) { return op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : op === '÷' ? a / b : b; }
function calcKey(k) {
  const C = CALC;
  if (/^[0-9]$/.test(k)) { C.v = C.fresh || C.v === '0' ? k : (C.v.length < 15 ? C.v + k : C.v); C.fresh = false; }
  else if (k === '.') { if (C.fresh) { C.v = '0.'; C.fresh = false; } else if (!C.v.includes('.')) C.v += '.'; }
  else if (k === 'C') Object.assign(C, { v: '0', ex: '', acc: null, op: null, fresh: true });
  else if (k === '⌫') { C.v = C.v.length > 1 ? C.v.slice(0, -1) : '0'; }
  else if (k === '±') C.v = calcNum(-parseFloat(C.v));
  else if (k === '%') C.v = calcNum(parseFloat(C.v) / 100);
  else if ('÷×−+'.includes(k)) { const x = parseFloat(C.v); C.acc = C.op && !C.fresh ? calcDo(C.acc, C.op, x) : (C.acc == null || !C.op ? x : C.acc); C.op = k; C.ex = `${calcNum(C.acc)} ${k}`; C.v = calcNum(C.acc); C.fresh = true; }
  else if (k === '=') { if (C.op) { const x = parseFloat(C.v), r = calcDo(C.acc, C.op, x); C.ex = `${calcNum(C.acc)} ${C.op} ${calcNum(x)} =`; C.v = calcNum(r); C.acc = null; C.op = null; C.fresh = true; } }
  calcShow();
}
function calcShow() { const v = $('cV'), e = $('cEx'); if (v) { v.textContent = CALC.v; e.textContent = CALC.ex; } }

/* ---------- 音樂 App：背景音樂的開關與音量 ---------- */
function musicRender() {
  const el = $('app-music'), st = window.SFX ? window.SFX.state : { music: false, vol: 0.7 };
  el.innerHTML = `<div class="app-h"><div><h3>音樂</h3><div class="sub">背景音樂 (程式即時合成)</div></div></div>
    <div class="music-c"><div class="art"></div><div><b style="font-size:17px">都會散步</b><div style="opacity:.85;font-size:13px">ETF 都會・五聲音階琶音</div></div><button type="button" class="pl" data-pl aria-label="${st.music ? '暫停' : '播放'}">${st.music ? '❚❚' : '▶'}</button>
    <label style="display:flex;gap:8px;align-items:center;font-size:13px">音量<input type="range" min="0" max="100" step="5" value="${Math.round(st.vol * 100)}" data-vol style="flex:1"></label></div>
    <div class="ph-note" style="padding:0 18px">音效、環境音的開關在城市設定。</div>`;
  el.querySelector('[data-pl]').onclick = () => { window.SFX?.unlock(); window.SFX?.setMusic(!window.SFX.state.music); musicRender(); };
  el.querySelector('[data-vol]').oninput = e => { window.SFX?.unlock(); window.SFX?.setVol(+e.target.value / 100); };
}

/* ---------- 開機 ---------- */
renderHome();
openApp('home');
window.__phoneReady = true;
phoneShow(DESK() && innerHeight > 520);   // 橫拿的手機 (很矮的畫面) 也先收起來；手機版拿出手機會佔滿整個畫面，所以一開始先收起來，打開網頁看到的是整個城市
setTimeout(() => phoneNotify('城市導覽員', '歡迎來到 ETF 都會！打開「ETF 助理」看城市怎麼玩、問任何 ETF 的問題。'), 900);
Object.assign(window.__city, { phone: () => ({ open: PH.open, app: PH.app, unread: PH.unread, photos: PH.photos.length, view: Object.fromEntries(Object.entries(PH.view).map(([k, v]) => [k, v.length])) }), openApp, phoneShow, phoneBack, calcKey, shoot: () => { PH.cam.shoot = true; },
  stockTab: t => { STK.tab = t; stockRender(); return $('app-stock').innerHTML; }, cmp: { pick: cmpPick, go: cmpGoCity, ask: cmpAsk, get pair() { return [STK.a, STK.b]; } } });
// 檢查用：每家公司的店套用了哪種入口和招牌
Object.assign(window.__city, { doors: () => STORES.filter(c => !c.filler).map(c => ({ name: c.name, code: c.code, ind: c.ind, door: DOOR_NAME[c.doorKind], sign: c.signStyle, vsign: c.signV, shop: SHOP_KINDS[c.sk] })) });
