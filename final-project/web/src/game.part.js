
/* ================= 遊戲：任務 (城市偵探、外送挑戰、滑板車計時賽、攝影任務、街頭記者、好奇寶寶) 與路人聊新聞 =================
   聊天內容：新聞標題 (FinMind，只用標題、來源與連結) 與知識庫名詞；數字都來自資料，不預測、不建議 */
var GAME_ON = false;
const NEWS = (CITY.news && CITY.news.items) || {};
const NEWS_NOTE = `新聞標題整理自 FinMind${CITY.news && CITY.news.date ? ' (' + CITY.news.date + ')' : ''}，版權屬各家媒體；只是聊天話題，不代表本系統看法，也不是投資建議。`;
function newsHtml(it) {
  const d = (it.date || '').slice(5, 10).replace('-', '/');
  return `<q>${esc(it.title)}</q> <span class="nsrc">${esc(it.source)}${d ? '｜' + d : ''}</span>${it.link && /^https?:\/\//.test(it.link) ? ` <a href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">看原文</a>` : ''}`;
}

/* ---------- 進度 (存在這台瀏覽器)：都會幣、稱號、各任務的進度 ---------- */
const SAVE_KEY = 'etfcity.game.v2';
const GS = (() => { let s = null; try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) {} return Object.assign({ coins: 0, active: null, det: { i: 0, hints: 0, solved: [] }, del: null, delDone: 0, race: null, bestLap: null, laps: 0, photo: {}, chats: 0, asks: 0, done: {} }, s || {}); })();
const saveGame = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(GS)); } catch (e) {} };
const RANKS = [[0, '見習生'], [100, '散步達人'], [250, '城市通'], [500, 'ETF 偵探'], [900, '都會傳說']];
const rankOf = c => RANKS.filter(r => c >= r[0]).at(-1)[1];
const nextRank = c => RANKS.find(r => r[0] > c);
const TODAY = (() => { const ns = Object.keys(chg).filter(n => CO[n] && CO[n].front); ns.sort((a, b) => chg[b] - chg[a]); return { up: ns[0], down: ns.at(-1) }; })();
function addCoins(n, why) {
  const before = rankOf(GS.coins); GS.coins += n; saveGame(); window.SFX?.stamp();
  const after = rankOf(GS.coins);
  toast(`<b>+${n} 都會幣</b>${why}${after !== before ? `<div class="note">升級了！你現在是「${after}」</div>` : ''}`, after !== before ? 4200 : 2800);
  if (!$('questDlg').hidden) renderQuests();
}

/* ---------- 任務標示：地上一道光柱加上一個會轉的菱形 (外送的取貨點、送達點；謎題第二個提示) ---------- */
const MARKS = [];
function mark(x, z, color) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 40, 18, 1, true).translate(0, 20, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color, toneMapped: false })); gem.position.y = 3.2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); ring.position.y = 0.12;
  g.add(beam, gem, ring); g.userData.gem = gem; scene.add(g); MARKS.push(g); return g;
}
function clearMarks() { for (const g of MARKS) { scene.remove(g); g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } MARKS.length = 0; }
function markAtStore(n, color) { const c = CO[n]; return mark(c.door[0], c.door[1], color); }

/* ---------- 1. 城市偵探：看謎題找店。謎題從今天的資料產生 (ETF 前十大、市值、漲跌)，找到之後說明背後的觀念 ---------- */
const DAY_N = hashStr(REAL ? CITY.daily.date : 'demo');
const RIDDLES = (() => {
  const cos = Object.values(CO).filter(c => c.front), out = [], st = ns => [...new Set(ns.map(n => DIST[CO[n].d].name))].join('或');
  const maxE = Math.max(...cos.map(c => c.etfs.length)), most = cos.filter(c => c.etfs.length === maxE).map(c => c.name);
  out.push({ clue: `我的櫥窗貼了 ${maxE} 張 ETF 貼紙，是全城貼最多的店${most.length > 1 ? '之一' : ''}。`, ans: most,
    learn: n => `${n}同時在 ${CO[n].etfs.join('、')} 的前十大裡。同時買這幾檔 ETF，其實會重複持有它 (只計前十大)。` });
  const hk = ['0056', '00878', '00919'].filter(k => ETFS[k]), k = hk[DAY_N % hk.length];
  if (k) { const top = Object.entries(ETFS[k].w).filter(([n]) => CO[n] && CO[n].front).sort((a, b) => b[1] - a[1])[0];
    if (top) out.push({ clue: `在 ${k} ${ETFS[k].name}的前十大裡，我的權重最高 (${top[1].toFixed(2)}%)。`, ans: [top[0]], etf: k,
      learn: n => `${n}占 ${k} 的 ${ETFS[k].w[n].toFixed(2)}%。每檔 ETF 的組成都不一樣，高股息 ETF 的最大持股不一定是市值最大的公司。` }); }
  const r2 = cos.find(c => c.rank === 2 + (DAY_N % 3));
  if (r2) out.push({ clue: `我的市值排全市場第 ${r2.rank} 名，店面很寬，屋頂上有大招牌。`, ans: [r2.name],
    learn: n => `${n}的市值占大盤 ${CO[n].share != null ? CO[n].share.toFixed(2) + '%' : ''}。城市裡店面越寬，代表市值越大；市值型 ETF 也是依市值決定權重。` });
  if (TODAY.up && (chg[TODAY.up] ?? 0) > 0) out.push({ clue: `今天${scenarioKey === 'real' ? '' : ' (示意行情)'}全城漲幅最大的就是我，門口可能掛著彩帶。`, ans: [TODAY.up],
    learn: n => `${n}今天 ${fmtPct(chg[n] ?? 0)}。一天的漲跌只是當天的價格變化，不代表公司好壞，也不能拿來預測明天。` });
  const noE = cos.filter(c => !c.etfs.length && c.rank <= 30).map(c => c.name);
  if (noE.length) out.push({ clue: '我的市值排在前 30 名，可是城市裡 5 檔 ETF 的前十大都沒有我，所以櫥窗上沒有貼紙。', ans: noE,
    learn: n => `${n}不在這 5 檔 ETF 的前十大。前十大只是持股的一部分，不在前十大不代表 ETF 完全沒有買它 (這裡只計前十大)。` });
  const fin = cos.filter(c => c.d === 'fin'), mf = Math.max(0, ...fin.map(c => c.etfs.length)), finTop = fin.filter(c => c.etfs.length === mf && mf > 0).map(c => c.name);
  if (finTop.length) out.push({ clue: `我在金融街，是被最多檔 ETF 放進前十大的金融股 (${mf} 檔)${finTop.length > 1 ? '，這樣的店不只一家' : ''}。`, ans: finTop,
    learn: n => `${n}在 ${CO[n].etfs.join('、')} 的前十大裡。不同 ETF 可能挑到同樣的公司。` });
  out.forEach(r => { r.street = st(r.ans); });
  return out;
})();
function detCur() { return RIDDLES[GS.det.i % RIDDLES.length]; }
function detNearest() { const r = detCur(); let best = null, bd = 1e9; for (const n of r.ans) { const c = CO[n], d = Math.hypot(c.door[0] - ME.x, c.door[1] - ME.z); if (d < bd) { bd = d; best = n; } } return [best, bd]; }
function detHint() {
  const r = detCur(), h = GS.det.hints, cost = h ? 10 : 5;
  if (h >= 2) return;
  if (GS.coins < cost) { toast('都會幣不夠，先完成別的任務賺一點吧'); return; }
  GS.coins -= cost; GS.det.hints++; saveGame();
  if (GS.det.hints === 2) { clearMarks(); for (const n of r.ans) markAtStore(n, 0xffcc33); if (r.etf) setFocus(new Set([r.etf])); }
  renderQuests(); renderTracker();
}
function detSolve(n) {
  const r = detCur(), used = GS.det.hints; GS.det.solved.push(GS.det.i); GS.det.i++; GS.det.hints = 0; clearMarks(); saveGame();
  const [x, z] = worldOf(CO[n], 0, -1); if (!reduce) { spawnBurst(x, B[n].H + 4, z); spawnBurst(x + 1.5, B[n].H + 6, z); }
  addBot(['城市偵探', '偵', '#7a3fd0'], `<b>找到了！</b>答案是<b>${n}</b>。${r.learn(n)}`, '資料：前十大成分股權重' + (CITY.holdings_meta && CITY.holdings_meta.as_of ? ` (${CITY.holdings_meta.as_of})` : '') + '、市值排行、當日行情');
  addCoins(used ? 20 : 30, `：解開謎題「${n}」${used ? ' (用了提示)' : ''}`);
  if (GS.det.i % RIDDLES.length === 0) { GS.active = null; saveGame(); setTimeout(() => addCoins(40, '：今天的謎題全部解開！'), 1500); }
  else toast(`<b>下一題</b>${detCur().clue}`, 4200);
}

/* ---------- 2. 外送挑戰：到小吃店拿餐點，在時間內送到某家公司的店 ---------- */
const FOOD = [[/早餐/, '蛋餅'], [/飲料/, '珍珠奶茶'], [/麵/, '牛肉麵'], [/自助|便當/, '排骨便當'], [/豆花/, '豆花'], [/鹹酥/, '鹹酥雞'], [/咖啡/, '拿鐵'], [/水果/, '水果盒']];
const foodOf = n => (FOOD.find(([re]) => re.test(n)) || [0, ''])[1];
function delStart() {
  const shops = FILLERS.map((f, i) => [f, i]).filter(([f]) => foodOf(f.name));
  if (!shops.length) return;
  const [f, fi] = shops[Math.floor(Math.random() * shops.length)], cos = Object.values(CO).filter(c => c.front && c.u == null);
  const far = cos.map(c => [c, Math.abs(((c.s - f.s) % LAY.P + LAY.P * 1.5) % LAY.P - LAY.P / 2)]).filter(([, d]) => d > 120 && d < 300);
  const [to, dist] = far[Math.floor(Math.random() * far.length)] || [cos[0], 200];
  GS.del = { st: 'pick', fi, to: to.name, item: foodOf(f.name), limit: Math.round(dist / 8 + 20), left: 0 }; GS.active = 'del'; saveGame();
  clearMarks(); mark(f.door[0], f.door[1], 0x3fd391);
  toast(`<b>外送挑戰</b>先到${f.name}拿${GS.del.item} (綠色光柱)。拿到之後開始計時，騎滑板車 (F) 比較快！`, 3600);
}
function delUpdate(dt) {
  const D = GS.del; if (!D) return;
  if (D.st === 'pick') { const f = FILLERS[D.fi]; if (Math.hypot(ME.x - f.door[0], ME.z - f.door[1]) < 3.8) { D.st = 'drop'; D.left = D.limit; clearMarks(); markAtStore(D.to, 0xff7a1a); window.SFX?.card(); toast(`<b>拿到${D.item}了！</b>${D.limit} 秒內送到<b>${D.to}</b>的店長手上 (橘色光柱)`, 3200); } return; }
  D.left -= dt;
  const c = CO[D.to];
  if (Math.hypot(ME.x - c.door[0], ME.z - c.door[1]) < 4.5) {
    const late = D.left < 0, n = late ? 5 : 15 + Math.round(D.left / 2), left = D.left; GS.del = null; GS.active = null; GS.delDone++; clearMarks(); saveGame();
    addCoins(n, late ? `：${D.item}晚了 ${Math.round(-left)} 秒送到，${D.to}的店長還是收下了` : `：準時送到${D.to}！還剩 ${Math.round(left)} 秒，店長給了小費`);
    renderTracker();
  }
}

/* ---------- 3. 滑板車計時賽：沿著回字型街騎一圈，依序穿過 8 個圈圈 ---------- */
const CPS = [...Array(8)].map((_, i) => i * LAY.side / 2 + LAY.side / 4);   // 每一邊的四分之一與四分之三處 (避開轉角)
const RINGS = CPS.map(s0 => { const p = ringPt(s0), m = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.2, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.9, toneMapped: false })); m.position.set(p.x, 3.6, p.z); m.rotation.y = Math.atan2(p.dx, p.dz); m.visible = false; scene.add(m); return m; });
function raceStart() {
  const s0 = CPS[0] - 14, p = ringPt(s0, 1.8); teleport(p.x, p.z, Math.atan2(p.dx, p.dz)); setRide(true);
  GS.race = { next: 0, t: 0, run: false }; GS.active = 'race'; clearMarks(); saveGame(); raceRings();
  toast('<b>滑板車計時賽</b>穿過第一個圈圈開始計時，依序穿過 8 個圈圈再回到起點。Shift 加速！', 3600);
}
function raceRings() { const R = GS.race; RINGS.forEach((m, i) => { const cur = R && i === R.next % 8, nxt = R && i === (R.next + 1) % 8 && R.next < 8; m.visible = !!(cur || nxt); m.material.color.set(cur ? 0xffcc33 : 0x9fd6ff); m.material.opacity = cur ? 0.95 : 0.4; }); }
function raceUpdate(dt) {
  const R = GS.race; if (!R) return; if (R.run) R.t += dt;
  const q = ringS(ME.x, ME.z), cp = CPS[R.next % 8], ds = Math.abs(((q.s - cp) % LAY.P + LAY.P * 1.5) % LAY.P - LAY.P / 2);
  if (ds < 2.2 && q.d < L.road + 1.5) {
    window.SFX?.msg();
    if (R.next === 0) { R.run = true; R.t = 0; }
    if (R.next === 8) {   // 回到起點：完成
      const t = R.t, best = GS.bestLap == null || t < GS.bestLap, first = !GS.laps; GS.laps++; if (best) GS.bestLap = t; GS.race = null; GS.active = null; raceRings(); saveGame();
      const medal = t < 42 ? '金牌' : t < 55 ? '銀牌' : '銅牌';
      addCoins((first ? 40 : 10) + (best ? 20 : 0) + (medal === '金牌' ? 20 : 0), `：一圈 ${t.toFixed(1)} 秒，${medal}${best ? '，新紀錄！' : ''}`);
      renderTracker(); return;
    }
    R.next++; raceRings();
  }
}

/* ---------- 4. 攝影任務：用手機的相機拍到指定的東西 (拍照時判斷那個東西在不在取景器裡) ---------- */
const PHOTO_T = [
  { id: 'fountain', title: '廣場的噴水池', pos: () => FOUNTAINS[0] && [FOUNTAINS[0].x, 1.4, FOUNTAINS[0].z], max: 30 },
  { id: 'plane', title: '飛在天上的飛機', pos: () => PORT.plane && PORT.plane.visible && PORT.plane.position.y > 8 ? [PORT.plane.position.x, PORT.plane.position.y + 3, PORT.plane.position.z] : null, max: 600, hint: '飛機每 80 秒從機場起飛一次，在港區大道等一下' },
  { id: 'market', title: '漁港魚市場', pos: () => [(MK.x0 + MK.x1) / 2, 3, (MK.z0 + MK.z1) / 2], max: 45 },
  { id: 'boom', title: '掛彩帶或拉下鐵捲門的店', pos: () => { let best = null, bd = 40; for (const b of Object.values(B)) { if (b.state !== 'boom' && b.state !== 'crash') continue; const [x, z] = worldOf(b.c, 0, 0.5), d = Math.hypot(x - camera.position.x, z - camera.position.z); if (d < bd) { bd = d; best = [x, 3, z]; } } return best; }, max: 40, hint: '大漲的店掛彩帶、大跌的店鐵捲門拉一半' },
  { id: 'selfie', title: '在大榕樹下自拍', selfie: true, pos: () => PARK.banyan && Math.hypot(ME.x - PARK.banyan.x, ME.z - PARK.banyan.z) < 16 ? [ME.x, 1.2, ME.z] : null, max: 10, hint: '大榕樹在市民公園的右後方，相機切到前鏡頭' },
];
window.gameOnPhoto = (inFrame, selfie) => {
  const got = PHOTO_T.filter(t => !GS.photo[t.id] && !!t.selfie === !!selfie).filter(t => { const p = t.pos(); return p && Math.hypot(p[0] - camera.position.x, p[2] - camera.position.z) < t.max && inFrame(p); });
  for (const t of got) { GS.photo[t.id] = Date.now(); addCoins(15, `：拍到${t.title}`); }
  if (got.length && PHOTO_T.every(t => GS.photo[t.id]) && !GS.done.photo) { GS.done.photo = Date.now(); setTimeout(() => addCoins(40, '：攝影任務全部完成！'), 1500); }
  saveGame(); return got.map(t => t.title);
};

/* ---------- 5. 小任務：街頭記者 (和 5 位路人聊天)、好奇寶寶 (問 ETF 助理 3 個問題) ---------- */
function gameOnAsk() { GS.asks++; saveGame(); if (GS.asks >= 3 && !GS.done.ask) { GS.done.ask = Date.now(); addCoins(20, '：「好奇寶寶」問了 3 個問題。回答底下的「Agent 執行過程」可以看 Agent 用了哪些資料'); } }

/* ---------- 提示訊息 ---------- */
let toastT = null;
function toast(html, ms = 2600) {
  const el = $('toast'); el.innerHTML = html; el.hidden = false; el.classList.remove('out');
  clearTimeout(toastT); toastT = setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; }, 400); }, ms);
}

/* ---------- 任務面板 ---------- */
function toggleQuests(open) { const el = $('questDlg'); const show = open ?? el.hidden; el.hidden = !show; if (show) renderQuests(); }
function renderQuests() {
  const el = $('questList'); if (!el) return;
  const nr = nextRank(GS.coins);
  $('questSum').innerHTML = `<b>${GS.coins}</b> 都會幣｜${rankOf(GS.coins)}${nr ? `，再 ${nr[0] - GS.coins} 枚升「${nr[1]}」` : ''}`;
  const r = detCur(), A = GS.active, D = GS.del, ph = PHOTO_T.filter(t => GS.photo[t.id]).length;
  const card = (id, color, title, right, body, btns) => `<div class="q${A === id ? ' on' : ''}" style="--c:${color}"><div class="qh"><b>${title}</b><span>${right}</span></div><div class="note">${body}</div>${btns ? `<div class="qa">${btns}</div>` : ''}</div>`;
  const b = (act, t, primary) => `<button type="button" class="${primary ? 'primary' : 'icon-btn'}" data-act="${act}">${t}</button>`;
  el.innerHTML = [
    card('det', '#7a3fd0', '城市偵探', `第 ${GS.det.i % RIDDLES.length + 1} / ${RIDDLES.length} 題`,
      A === 'det' ? `<div class="riddle">${r.clue}</div>${GS.det.hints >= 1 ? `<div>提示：在${r.street}。</div>` : ''}${GS.det.hints >= 2 ? '<div>提示：答案的店門口有黃色光柱。</div>' : ''}走到答案的店門口就算解開。`
        : '看謎題找店。謎題用今天的資料出題 (ETF 前十大、市值、漲跌)，解開會說明背後的觀念。',
      A === 'det' ? (GS.det.hints < 2 ? b('hint', GS.det.hints ? '再一個提示 (10 枚)' : '提示 (5 枚)') : '') + b('stop', '先不玩') : b('det', '開始', true)),
    card('del', '#ff7a1a', '外送挑戰', `完成 ${GS.delDone} 次`,
      A === 'del' && D ? (D.st === 'pick' ? `去<b>${FILLERS[D.fi].name}</b>拿${D.item} (綠色光柱)。` : `把${D.item}送到<b>${D.to}</b> (橘色光柱)，剩 <b>${Math.max(0, Math.ceil(D.left))}</b> 秒。`)
        : '到小吃店拿餐點，在時間內送到某家公司的店。越快送到小費越多。', A === 'del' ? b('stop', '取消訂單') : b('del', '接單', true)),
    card('race', '#18b3a0', '滑板車計時賽', GS.bestLap != null ? `最佳 ${GS.bestLap.toFixed(1)} 秒` : '還沒有紀錄',
      A === 'race' && GS.race ? `穿過第 <b>${Math.min(8, GS.race.next + 1)}</b> 個圈圈 (黃色)${GS.race.run ? `，已經 ${GS.race.t.toFixed(1)} 秒` : '，穿過第一個開始計時'}。`
        : '騎滑板車沿著商店街一圈，依序穿過 8 個圈圈。42 秒內金牌、55 秒內銀牌。', A === 'race' ? b('stop', '放棄') : b('race', '開始', true)),
    card('photo', '#e5397b', '攝影任務', `${ph} / ${PHOTO_T.length}`,
      PHOTO_T.map(t => `<div>${GS.photo[t.id] ? '✔' : '○'} ${t.title}${!GS.photo[t.id] && t.hint ? `：${t.hint}` : ''}</div>`).join('') + '<div>打開手機的「相機」，讓目標出現在取景器裡再拍。</div>', ''),
    card('bus', '#1f5fa8', 'ETF 觀光巴士', `${Object.keys(GS.done.bus || {}).length} / ${ETF_KEYS.length} 檔`, `在 ETF 廣場的站牌按 E 搭車，巴士會停在那一檔 ETF 的前十大門口，報出權重與累積的比重。搭過：${Object.keys(GS.done.bus || {}).join('、') || '還沒有'}`, b('bus', '去廣場搭車', true)),
    card('chat', '#2e6b5e', '街頭記者', `${Math.min(5, GS.chats)} / 5`, '和 5 位路人聊天 (靠近按 E)，聽他們聊最近的新聞。', ''),
    card('ask', '#435369', '好奇寶寶', `${Math.min(3, GS.asks)} / 3`, '在手機的 ETF 助理問 3 個問題。', ''),
  ].join('');
  el.querySelectorAll('[data-act]').forEach(x => x.onclick = () => questAct(x.dataset.act));
}
function questAct(a) {
  if (a === 'stop') { if (GS.race) { GS.race = null; raceRings(); } GS.del = null; GS.active = null; clearMarks(); saveGame(); }
  else if (a === 'hint') detHint();
  else if (a === 'bus') { const k = ETF_KEYS.find(x => !(GS.done.bus || {})[x]) || ETF_KEYS[0], S = STOPS[k]; teleport(S.x, S.z + 1.3, Math.PI); toggleQuests(false); toast(`<b>ETF 觀光巴士</b>站在 ${k} 的站牌旁邊，${TOUCH ? '點下面的提示' : '按 E'} 就能搭車`, 3600); return; }   // 不是進行中的任務，不會取消別的任務
  else {
    if (GS.active) questAct('stop');
    if (a === 'det') { GS.active = 'det'; saveGame(); toast(`<b>城市偵探</b>${detCur().clue}`, 4200); }
    if (a === 'del') delStart();
    if (a === 'race') { raceStart(); toggleQuests(false); }
  }
  renderQuests(); renderTracker();
}
// 畫面上方的任務提示 (目前進行中的任務)
let warm = null;
function renderTracker() {
  const el = $('tracker'), A = GS.active; let h = '';
  if (A === 'det') { const [, d] = detNearest(), w = d < 25 ? '很熱！就在附近' : d < 70 ? '溫溫的' : d < 160 ? '有點冷' : '很冷'; const tr = warm == null ? '' : d < warm - 3 ? '，越來越熱' : d > warm + 3 ? '，越來越冷' : ''; warm = d; h = `<span class="dot" style="background:#7a3fd0"></span><b>謎題</b> ${detCur().clue}<span class="sep">｜</span>${w}${tr}`; }
  else if (A === 'del' && GS.del) { const D = GS.del, t = D.st === 'pick' ? FILLERS[D.fi] : CO[D.to], d = Math.round(Math.hypot(t.door[0] - ME.x, t.door[1] - ME.z)); h = `<span class="dot" style="background:#ff7a1a"></span><b>外送</b> ${D.st === 'pick' ? `去${t.name}拿${D.item}` : `送到${D.to}`} ${d} 公尺${D.st === 'drop' ? `<span class="sep">｜</span><b class="${D.left < 10 ? 'down' : ''}">${D.left < 0 ? '超時 ' + Math.ceil(-D.left) : Math.ceil(D.left)} 秒</b>` : ''}`; }
  else if (A === 'race' && GS.race) { const R = GS.race; h = `<span class="dot" style="background:#18b3a0"></span><b>計時賽</b> ${R.next === 8 ? '回到起點' : `圈圈 ${R.next + 1} / 8`}<span class="sep">｜</span><b>${R.t.toFixed(1)}</b> 秒${GS.bestLap != null ? `<span class="sep">｜</span>最佳 ${GS.bestLap.toFixed(1)}` : ''}`; }
  el.hidden = !h; if (h) el.innerHTML = h + '<span class="go">任務</span>';
}

/* ---------- 路人聊天 ---------- */
let TALK = null; const talked = new Set();
const GREET = ['嗨！', '欸，', '哈囉，', '你好！', '同學，'];
function topicsFor(i) {
  const w = WALKERS[i], p = w.p || ringPt(w.s, w.off), has = Object.keys(NEWS).filter(n => CO[n] && CO[n].front);
  const near = has.map(n => ({ n, d: Math.hypot(CO[n].door[0] - p.x, CO[n].door[1] - p.z) })).sort((a, b) => a.d - b.d).slice(0, 4).map(o => o.n);
  const hot = has.slice().sort((a, b) => Math.abs(chg[b] ?? 0) - Math.abs(chg[a] ?? 0)).slice(0, 3);
  const news = [...new Set([...near, ...hot])].flatMap(n => NEWS[n].slice(0, 2).map(it => ({ type: 'news', n, it })));
  const kb = (CITY.kb || []).filter(d => d.summary).map(d => ({ type: 'kb', d }));
  const out = []; let a = 0, b = hashStr(w.name) % Math.max(1, kb.length);
  while (a < news.length || (out.length < 6 && kb.length)) { if (a < news.length) out.push(news[a++]); if (a < news.length) out.push(news[a++]); if (kb.length) out.push(kb[b++ % kb.length]); if (out.length > 14) break; }
  return out.length ? out : [{ type: 'kb', d: { title: 'ETF', summary: '一籃子股票打包成一檔基金，在交易所像股票一樣買賣。' } }];
}
function openTalk(i) {
  closeCard(); CHAT = { walker: i }; TALK = { i, topics: topicsFor(i), k: 0 };
  if (!talked.has(i)) { talked.add(i); GS.chats++; saveGame(); if (GS.chats >= 5 && !GS.done.chat) { GS.done.chat = Date.now(); addCoins(20, '：「街頭記者」和 5 位路人聊過了。新聞標題只是話題，想知道公司的資料可以問 ETF 助理'); } }
  $('near').hidden = true; renderTalk();
}
function closeTalk() { TALK = null; CHAT = null; const el = $('talk'); if (el) el.hidden = true; }
function renderTalk() {
  const el = $('talk'), w = WALKERS[TALK.i], t = TALK.topics[TALK.k % TALK.topics.length], g = GREET[(TALK.i + TALK.k) % GREET.length];
  let body = '', acts = [];
  if (t.type === 'news') {
    const c = CO[t.n], v = chg[t.n] ?? 0, d = Math.round(Math.hypot(c.door[0] - ME.x, c.door[1] - ME.z));
    body = `${g}你有看到這則新聞嗎？<div class="nq">${newsHtml(t.it)}</div>這是<b>${c.name}</b>的新聞，它的店在${DIST[c.d].name}，${d < 25 ? '就在附近' : `離這裡大約 ${d} 公尺`}，今天 <b class="${cls(v)}">${fmtPct(v)}</b>${scenarioKey === 'real' ? '' : ' (示意行情)'}。` + (c.etfs.length ? `它在 ${c.etfs.join('、')} 的前十大裡。` : '');
    acts = [['帶我去', () => { closeTalk(); walkToStore(t.n, { card: true, fast: d > 60 }); }], ['問店長', () => { closeTalk(); ask(`${t.n}今天怎麼了？`); }]];
  } else {
    body = `${g}你知道「${esc(t.d.title.replace(/^什麼是\s*/, ''))}」是什麼嗎？${esc(t.d.summary)}`;
    acts = [['再多說一點', () => { closeTalk(); ask(`什麼是${t.d.title.replace(/^什麼是\s*/, '')}？`); }]];
  }
  acts.push(['換一則', () => { TALK.k++; renderTalk(); }], ['掰掰', closeTalk]);
  el.innerHTML = `<div class="th"><span class="av" style="background:#${SHIRTS[TALK.i % SHIRTS.length].getHexString()}"></span><b>${w.name}</b><span class="note">路人</span></div><div class="tb">${body}</div>
    <div class="ta">${acts.map((a, j) => `<button type="button" class="${j === 0 ? 'primary' : 'icon-btn'}" data-a="${j}">${a[0]}</button>`).join('')}</div>
    <div class="note">${t.type === 'news' ? NEWS_NOTE : '名詞解釋來自 ETF 入門知識庫。'}</div>`;
  el.hidden = false;
  el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => acts[+b.dataset.a][1]());
}

/* ---------- 每一格的遊戲更新 (由 worldUpdate 呼叫) ---------- */
let gT = 0, gemT = 0;
function gameUpdate(dt) {
  if (TALK) { const w = WALKERS[TALK.i]; if (!w.p || Math.hypot(w.p.x - ME.x, w.p.z - ME.z) > 6) closeTalk(); }
  if (GS.active === 'del') delUpdate(dt);
  if (GS.active === 'race') raceUpdate(dt);
  gemT += dt; for (const g of MARKS) { g.userData.gem.rotation.y = gemT * 2; g.userData.gem.position.y = 3.2 + Math.sin(gemT * 3) * 0.25; }
  for (const m of RINGS) if (m.visible) m.rotation.z = gemT * 0.6;
  const now = performance.now(); if (now - gT < 250) return; gT = now;   // 用真實時間計時，畫面卡頓時也會照常檢查
  if (GS.active === 'det' && !ME.auto) { const st = nearestStore(); if (st && detCur().ans.includes(st) && Math.hypot(ME.x - CO[st].door[0], ME.z - CO[st].door[1]) < 6) detSolve(st); }
  if (GS.active) renderTracker();
  if (Math.random() < 0.03) saveGame();
}

/* ---------- 介面 ---------- */
$('questBtn').onclick = () => toggleQuests();
$('questClose').onclick = () => toggleQuests(false);
$('tracker').onclick = () => toggleQuests(true);
if (GS.active === 'det' && GS.det.hints >= 2) for (const n of detCur().ans) markAtStore(n, 0xffcc33);
if (GS.active === 'del' && GS.del) { const D = GS.del; if (D.st === 'pick') mark(FILLERS[D.fi].door[0], FILLERS[D.fi].door[1], 0x3fd391); else markAtStore(D.to, 0xff7a1a); }
if (GS.active === 'race') { GS.race = null; GS.active = null; }   // 重新整理後計時賽重來
renderTracker();
GAME_ON = true;
// 測試用
Object.assign(window.__city, { game: () => JSON.parse(JSON.stringify(GS)), walker: i => { const w = WALKERS[i]; return w.p ? { x: w.p.x, z: w.p.z, yaw: w.yaw, name: w.name } : null; }, talk: i => openTalk(i), quests: o => toggleQuests(o), questAct, riddles: () => RIDDLES.map(r => ({ clue: r.clue, ans: r.ans })), checkpoints: () => CPS.slice(), fillers: () => FILLERS.map(f => ({ name: f.name, door: f.door })), today: () => TODAY, resetGame: () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} } });
