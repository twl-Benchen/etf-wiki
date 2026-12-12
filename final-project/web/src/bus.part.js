
/* ---------------- ETF 觀光巴士 (2026-12-12)：在 ETF 廣場的站牌按 E，搭一檔 ETF 的雙層觀光巴士繞商店街一圈，
   依序停在它的前十大成分股門口，報站時說明權重與累積的比重 (只計前十大)，最後回到廣場。
   巴士是 CARS 裡的一台車 (kind: 'bus')：一樣看紅綠燈、會跟車，後面的車也會跟在巴士後面 ---------------- */
const BUS = { v: null, st: 'off', k: null, stops: [], i: 0, t: 0, sum: 0, near: null, s0: 0, seat: [0.55, 0, 3.45] };
const BUS_DIR = -1, BUS_OFF = -2.1, BUS_LEN = 10.6;   // 廣場這一側 (內側) 的車道
BUS.s0 = LAY.R + 13;   // 廣場前的上車處 (巴士中心)，避開廣場前的斑馬線
// 雙層觀光巴士：下層有窗、上層是開放式 (欄杆、座椅)，車身側面有 ETF 顏色的色帶與名稱 (上車時依搭的 ETF 重畫)
const BUS_SIDE = { cv: mkCanvas(1024, 192) }; BUS_SIDE.tex = canvasTex(BUS_SIDE.cv);
function busPaint(k) {   // 車身側面 (下層)：上半是一排車窗，中間是名稱，下面是 ETF 顏色的色帶
  const e = k ? ETFS[k] : null, g = BUS_SIDE.cv.getContext('2d'), col = e ? e.color : '#2b6aa0';
  g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, 1024, 192);
  g.fillStyle = '#33465a'; g.fillRect(70, 10, 884, 70); g.fillStyle = 'rgba(255,255,255,.18)'; for (let x = 70; x < 954; x += 110) { g.fillRect(x + 8, 14, 18, 62); } g.fillStyle = '#f6f3ea'; for (let x = 180; x < 954; x += 110) g.fillRect(x - 4, 10, 8, 70);
  g.fillStyle = '#1d2733'; g.font = `900 40px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('ETF 觀光巴士', 70, 112);
  g.fillStyle = col; g.font = `900 40px ${FONT}`; g.textAlign = 'right'; g.fillText(e ? `${k} ${e.name}` : '城市一圈', 954, 112);
  g.fillStyle = col; g.fillRect(0, 140, 1024, 36); g.fillStyle = shade(col, -0.3); g.fillRect(0, 176, 1024, 16);
  g.fillStyle = '#ffffff'; g.font = `700 22px ${FONT}`; g.textAlign = 'center'; g.fillText('停靠前十大成分股｜只是城市導覽，不是投資建議', 512, 158);
  BUS_SIDE.tex.needsUpdate = true; if (BUS.stripe) BUS.stripe.color.set(col);
}
function makeBus() {
  const g = new THREE.Group(), P = [], W = 2.5, Lb = BUS_LEN, deck = 2.75;
  vbox(P, W, 0.5, Lb, 0, 0.6, 0, '#2b2f33');   // 底盤
  vbox(P, W, 0.25, Lb, 0, deck - 0.05, 0, '#e9e5da');   // 上層地板
  for (const sx of [-1, 1]) { vbox(P, 0.06, 0.9, Lb - 0.4, sx * (W / 2 - 0.03), deck + 0.5, 0.1, '#e9e5da'); vbox(P, 0.08, 0.08, Lb - 0.4, sx * (W / 2 - 0.04), deck + 1.0, 0.1, '#c9ced3'); }   // 上層欄杆
  vbox(P, W, 0.9, 0.06, 0, deck + 0.5, -Lb / 2 + 0.25, '#e9e5da'); vbox(P, W - 0.1, 0.5, 0.5, 0, deck + 0.35, Lb / 2 - 0.4, '#e9e5da');
  for (let r = 0; r < 7; r++) for (const sx of [-0.6, 0.6]) { const z = Lb / 2 - 1.4 - r * 1.25; vbox(P, 0.95, 0.42, 0.5, sx, deck + 0.3, z, '#2f6fb0'); vbox(P, 0.95, 0.6, 0.1, sx, deck + 0.68, z - 0.25, '#2f6fb0'); }   // 上層座椅 (藍色)
  vbox(P, 0.08, 1.4, 0.08, 1.05, deck + 0.7, -Lb / 2 + 1.0, '#c9ced3');   // 樓梯口扶手
  vbox(P, W - 0.1, 0.35, 0.1, 0, 2.35, Lb / 2 + 0.01, '#1d2733');   // 車頭的路線牌 (底)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, deck - 0.85, Lb), [null, null, null, null, null, null]);
  const side = new THREE.MeshLambertMaterial({ map: BUS_SIDE.tex }), glass = new THREE.MeshLambertMaterial({ color: 0x3a4f63 }), cream = new THREE.MeshLambertMaterial({ color: 0xf2efe6 });
  BUS.stripe = new THREE.MeshLambertMaterial({ color: 0x2b6aa0 });
  body.material = [side, side, cream, cream, glass, glass]; body.position.y = 0.85 + (deck - 0.85) / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  { const s = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.18, Lb + 0.02), BUS.stripe); s.position.y = deck - 0.22; g.add(s); }
  const hl = new THREE.MeshLambertMaterial({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 0 });
  for (const sx of [-0.85, 0.85]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.05), hl); h.position.set(sx, 1.1, Lb / 2 + 0.02); g.add(h); }
  const wheels = [];
  for (const z of [Lb / 2 - 1.8, -Lb / 2 + 2.0, -Lb / 2 + 3.1]) for (const sx of [-1, 1]) { const wg = new THREE.Group(); wg.position.set(sx * (W / 2 - 0.15), 0.5, z); const t = new THREE.Mesh(wheelGeo(0.5, 0.32), WHEEL), hb = new THREE.Mesh(wheelGeo(0.26, 0.34), HUB); wg.add(t, hb); g.add(wg); wheels.push(wg); }
  const m = vmesh(P); g.add(m);
  g.userData.wheels = wheels; g.userData.hl = hl; g.visible = false; city.add(g);
  return g;
}
// 上車處的站牌 (廣場前的人行道)
{
  const q = ringPt(BUS.s0 - 3, -(L.road + 0.45)), cv = mkCanvas(128, 192), g = cv.getContext('2d');
  g.fillStyle = '#1f5fa8'; g.fillRect(0, 0, 128, 192); g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ETF', 64, 36); g.fillText('觀光巴士', 64, 76);
  g.font = `700 18px ${FONT}`; g.fillText('上車處', 64, 116); g.fillStyle = '#ffd34d'; g.fillRect(16, 140, 96, 6); g.fillStyle = '#e8eef6'; g.font = `500 15px ${FONT}`; g.fillText('在站牌按 E', 64, 166);
  const t = canvasTex(cv), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 8), MAT.metal); pole.position.set(q.x, 1.5, q.z); city.add(pole);
  const sg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.06), [MAT.dark, MAT.dark, MAT.dark, MAT.dark, new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.15 }), new THREE.MeshLambertMaterial({ map: t })]);
  sg.position.set(q.x, 2.5, q.z); sg.rotation.y = Math.atan2(q.dx, q.dz) + Math.PI / 2; city.add(sg);
  BUS.pole = [q.x, q.z]; COLL.push({ x0: q.x - 0.1, x1: q.x + 0.1, z0: q.z - 0.1, z1: q.z + 0.1 });
}
BUS.v = { g: makeBus(), kind: 'bus', dir: BUS_DIR, s: BUS.s0, off: BUS_OFF, vmax: 8.5, v: 0, front: BUS_LEN / 2 + 0.2 };
// 站牌附近：ETF 廣場的 5 個 ETF 站牌 (搭那一檔) 或上車處的站牌 (搭最近一次選的、沒選過就搭第一檔)
function nearBusStop() {
  if (BUS.st !== 'off') return null;
  for (const [k, S] of Object.entries(STOPS)) if (Math.hypot(ME.x - S.x, ME.z - S.z) < 1.7) return k;
  if (Math.hypot(ME.x - BUS.pole[0], ME.z - BUS.pole[1]) < 2.2) return BUS.last || ETF_KEYS[0];
  return null;
}
// 一個停靠點的 s：放在店門口；太靠近路口或斑馬線就往外挪，車頭不會停在路口裡
function busStopS(s) {
  const side = LAY.side, ds = s - Math.round(s / side) * side; if (Math.abs(ds) < 13) s = Math.round(s / side) * side + (ds >= 0 ? 13 : -13);
  for (const x of XW) if (x.u == null) { const d = ((s - x.s) % LAY.P + LAY.P * 1.5) % LAY.P - LAY.P / 2; if (Math.abs(d) < x.h + BUS_LEN / 2 + 1) s = x.s + (d >= 0 ? 1 : -1) * (x.h + BUS_LEN / 2 + 1.2); }
  return modP(s);
}
const busDist = s => modP(BUS.s0 - s);   // 從上車處沿著車行方向 (s 變小) 走到 s 的距離
function busPlan(k) {
  const e = ETFS[k], top = Object.entries(e.w).sort((a, b) => b[1] - a[1]), stops = [], spur = [];
  for (const [n, w] of top) {
    const c = CO[n]; if (!c || !c.front) { stops.push({ names: [n], ws: [w], s: null, miss: true }); continue; }
    if (c.u != null) { spur.push([n, w]); continue; }
    stops.push({ names: [n], ws: [w], s: busStopS(c.s), side: c.row === 'outer' ? '左' : '右' });   // 巴士在內側車道往 s 變小的方向開 (靠右行駛)：內側的店在右手邊、外側在左手邊
  }
  if (spur.length) stops.push({ names: spur.map(x => x[0]), ws: spur.map(x => x[1]), s: busStopS(SPUR.s + 14), spur: true, side: '前' });
  const ok = stops.filter(x => x.s != null).sort((a, b) => busDist(a.s) - busDist(b.s));
  // 兩站太近 (同一個停車位) 就合併
  const out = []; for (const st of ok) { const pr = out.at(-1); if (pr && Math.abs(busDist(st.s) - busDist(pr.s)) < 4) { pr.names.push(...st.names); pr.ws.push(...st.ws); if (st.spur) pr.spurN = st.names; else if (pr.spur) { pr.spurN = pr.names.slice(0, pr.names.length - st.names.length); pr.spur = false; pr.side = st.side; } } else out.push(st); }
  return { stops: out, miss: stops.filter(x => x.s == null) };
}
const pct = v => (Math.round(v * 100) / 100).toFixed(2) + '%';
function busHud(html) {
  let el = document.getElementById('busHud');
  if (!el) { el = document.createElement('div'); el.id = 'busHud'; el.className = 'panel'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;z-index:6;left:calc(50% - var(--po, 0px));transform:translateX(-50%);top:calc(84px + env(safe-area-inset-top,0px));width:min(460px,calc(100vw - 32px));padding:10px 14px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.6;'; document.body.appendChild(el); }
  if (!html) { el.hidden = true; return; }
  el.hidden = false; el.innerHTML = html;
  el.querySelectorAll('[data-bus]').forEach(b => b.onclick = () => { const a = b.dataset.bus; if (a === 'next') { if (BUS.st === 'dwell') BUS.t = 0; } else if (a === 'off') busExit(); else if (a === 'ask') { const n = b.dataset.n; busExit(); ask(`${n}在哪些 ETF 的前十大？`); } });
}
function busRender() {
  const k = BUS.k, e = ETFS[k], S = BUS.stops, i = BUS.i, cur = S[i], tot = S.length;
  const dots = S.map((s, j) => `<span title="${esc(s.names.join('、'))}" style="display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 2px;background:${j < i || (j === i && BUS.st === 'dwell') ? e.color : 'var(--chip)'};border:1px solid ${e.color}"></span>`).join('');
  const head = `<div style="display:flex;align-items:center;gap:8px"><span style="background:${e.color};color:#fff;border-radius:6px;padding:1px 8px;font-weight:900">${k}</span><b>${esc(e.name)} 觀光巴士</b><span style="margin-left:auto">${dots}</span></div>`;
  let body = '', btn = `<button type="button" class="icon-btn" data-bus="off">${ME.bus ? '下車' : '不搭了'}</button>`;
  if (BUS.st === 'come') body = '巴士進站中，請在站牌旁邊稍等…';
  else if (BUS.st === 'end') body = `回到 ETF 廣場了。這班車停了 ${k} 的前十大，合計 <b>${pct(BUS.sum)}</b>；其餘 <b>${pct(Math.max(0, 100 - BUS.sum))}</b> 是其他成分股，這班車沒有停 (前十大不是全部持股)。`;
  else if (cur && BUS.st === 'dwell') {
    const ws = cur.ws.reduce((a, b) => a + b, 0), sp = n => cur.spur || (cur.spurN || []).includes(n), nm = cur.names.map((n, j) => `<b>${esc(n)}</b> ${pct(cur.ws[j])}${sp(n) && !cur.spur ? ' (在港區大道，前面路口往東直走)' : ''}`).join('、');
    body = `第 ${i + 1} 站 (共 ${tot} 站)｜${cur.spur ? '港區大道 (前面路口往東直走)' : `${cur.side}手邊`}：${nm}<div style="height:8px;border-radius:4px;background:var(--chip);overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:${Math.min(100, BUS.sum)}%;background:${e.color}"></i></div><span class="note">這站 ${pct(ws)}，目前累積 ${pct(BUS.sum)} (${k} 前十大的權重)</span>`;
    btn = `<button type="button" class="primary" data-bus="next">下一站</button><button type="button" class="icon-btn" data-bus="ask" data-n="${esc(cur.names[0])}">問 ETF 助理</button>` + btn;
  } else if (cur) {
    const d = Math.round(busDist(cur.s) - busDist(BUS.v.s));
    body = `下一站：<b>${esc(cur.names.join('、'))}</b>${d > 0 && d < 900 ? ` (${d} 公尺)` : ''}<span class="note">｜${i === 0 ? '從 ETF 廣場出發' : `已經停了 ${i} 站`}</span>`;
  } else body = '下一站：<b>ETF 廣場</b> (終點)';
  const note = `<div class="note">權重是前十大持股資料 (${esc(CITY.holdings_meta?.date || CITY.holdings_meta?.as_of || '前十大')})，只是城市導覽，不是投資建議。</div>`;
  busHud(`${head}<div>${body}</div><div style="display:flex;gap:6px;flex-wrap:wrap">${btn}</div>${note}`);
}
// 上車：找一個內側車道沒有車的地方讓巴士開進來，停在上車處
function busBoard(k) {
  if (BUS.st !== 'off' || !ETFS[k]) return;
  if (ME.ride) setRide(false); if (ME.sit) standUp(); if (ME.sleep) wakeUp(true); cancelAuto(); closeCard();
  const plan = busPlan(k); BUS.k = k; BUS.last = k; BUS.stops = plan.stops; BUS.i = 0; BUS.sum = 0; BUS.t = 0;
  let s = BUS.s0 + 70; for (let tries = 0; tries < 30; tries++) { if (!CARS.some(o => o.dir === BUS_DIR && Math.abs(o.off - BUS_OFF) < 1.2 && Math.abs(modP(o.s - s + LAY.P / 2) - LAY.P / 2) < 12)) break; s += 6; }
  const v = BUS.v; v.s = modP(s); v.v = 6; busPaint(k); v.g.visible = true; if (!CARS.includes(v)) CARS.push(v);
  v.g.userData.hl.emissiveIntensity = NIGHT > 0.45 ? 2.5 : 0;
  BUS.st = 'come'; focusEtfs(new Set([k])); setNear(null, null); busRender(); window.SFX?.bus?.();
}
function busSeat() {   // 上層最前排的座位 (世界座標) 與巴士的方向
  const v = BUS.v, p = v.g.position, h = v.g.rotation.y, f = [Math.sin(h), Math.cos(h)], r = [-Math.cos(h), Math.sin(h)], [sx, , sz] = [BUS.seat[0], 0, BUS_LEN / 2 - 1.55];
  return { x: p.x + f[0] * sz + r[0] * sx, z: p.z + f[1] * sz + r[1] * sx, h };
}
function busExit(atEnd) {
  if (BUS.st === 'off') return;
  const v = BUS.v;
  if (ME.bus) {   // 下到巴士旁邊的人行道 (廣場那一側)
    ME.bus = null; const q = lanePt(v.s, -(L.road + 1.3)); ME.x = q.x; ME.z = q.z; ME.y = 0; ME.vy = 0; ME.face = Math.atan2(q.nx, q.nz); if (ME.view === 'tp') ME.yaw = ME.face;   // 面向馬路 (看著巴士開走)
    AV.legs[0].rotation.x = AV.legs[1].rotation.x = 0;
  }
  if (!atEnd) focusEtfs(null);
  for (const st of BUS.stops) for (const n of st.names) setBeacon(n, null);
  BUS.st = 'leave'; BUS.t = 0; busHud(null);
}
function busArrive() {
  const cur = BUS.stops[BUS.i];
  if (BUS.st === 'come') { BUS.st = 'board'; BUS.t = 0.6; return; }
  if (!cur) { BUS.st = 'end'; BUS.t = 7; busRender(); window.SFX?.bus?.(); if (typeof GS !== 'undefined' && !(GS.done.bus || {})[BUS.k]) { GS.done.bus = { ...(GS.done.bus || {}), [BUS.k]: Date.now() }; setTimeout(() => addCoins(15, `：搭完 ${BUS.k} 觀光巴士一圈`), 600); } return; }
  BUS.sum += cur.ws.reduce((a, b) => a + b, 0); BUS.st = 'dwell'; BUS.t = 6.5;
  for (const n of cur.names) setBeacon(n, new THREE.Color(ETFS[BUS.k].color).getHex());
  window.SFX?.bus?.(); busRender();
}
// 每格：由車流的迴圈呼叫 (取代一般車的移動)
function busStep(v, dt) {
  BUS.t -= dt;
  let want = v.vmax;
  { const ds = Math.abs(v.s - Math.round(v.s / LAY.side) * LAY.side); if (ds < 16) want = Math.min(want, lerp(4.5, v.vmax, clamp((ds - 8) / 8, 0, 1))); }   // 轉角前減速
  for (const o of CARS) if (o !== v && o.dir === v.dir && Math.abs(o.off - v.off) < 1.2) { const ahead = modP((o.s - v.s) * v.dir) - BUS_LEN / 2; if (ahead < 8) want = Math.min(want, ahead < 4 ? 0 : o.v); }
  if (!ME.bus && BUS.st !== 'leave') { const me = ringS(ME.x, ME.z); if (me.d < L.road + 1 && Math.abs(me.off - v.off) < 1.6) { const ahead = modP((me.s - v.s) * v.dir) - BUS_LEN / 2; if (ahead > -BUS_LEN && ahead < 6) want = 0; } }   // 有人站在車道上就停
  const target = BUS.st === 'come' ? BUS.s0 : BUS.st === 'drive' ? (BUS.stops[BUS.i] ? BUS.stops[BUS.i].s : BUS.s0) : null;
  { const [fx, fz, hx, hz] = carFront(v); let inside = false; v.boxLim = Infinity;   // 貨櫃車預約的路口：和一般車一樣在路口外面等
    for (const B of XBOX) { const d = boxEntry(v, B); if (d === 0) inside = true; else if (B.res && d < Infinity) v.boxLim = Math.min(v.boxLim, Math.sqrt(2 * 5 * Math.max(0, d - 0.8))); }
    for (const T of PORT.trucks) { if (T.st !== 'drive' || inside) continue; const lz = T.dir < 0 ? TRK.zW : TRK.zE; for (const k of TRK_PTS) { const dx = T.x + T.dir * k - fx, dz = lz - fz, fwd = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx); if (fwd > -0.5 && fwd < 10 && lat < 1.8) want = Math.min(want, Math.sqrt(2 * 5 * Math.max(0, fwd - 1.2))); } } }
  if (target != null) {
    let d = modP((target - v.s) * v.dir); if (d > LAY.P - 3) d = 0;   // 已經稍微開過頭
    want = Math.min(want, Math.sqrt(2 * 2.2 * Math.max(0, d - 0.25)));
    if (d < 0.6 && v.v < 0.6) { v.v = 0; busArrive(); }
  } else if (BUS.st !== 'leave') want = 0;
  if (BUS.st === 'board' && BUS.t <= 0) {   // 上車：坐到上層最前排
    ME.bus = { t: 0 }; ME.speed = 0; ME.v = 0; ME.auto = null; BUS.st = 'dwell0'; BUS.t = 1.2; ME.yaw = v.g.rotation.y; ME.pitch = 0.05; busRender();
  }
  if (BUS.st === 'dwell0' && BUS.t <= 0) { BUS.st = 'drive'; busRender(); }
  if (BUS.st === 'dwell' && BUS.t <= 0) { BUS.i++; BUS.st = 'drive'; busRender(); }
  if (BUS.st === 'end' && BUS.t <= 0) busExit(true);
  if (BUS.st === 'leave') { want = v.vmax; if (BUS.t < -45 || (BUS.t < -6 && camera.position.distanceTo(v.g.position) > 90)) { v.g.visible = false; CARS.splice(CARS.indexOf(v), 1); BUS.st = 'off'; return; } }
  v.v += (want - v.v) * Math.min(1, dt * (want < v.v ? 5 : 1.0)); v.v = Math.max(0, Math.min(v.v, sigLimit(v), v.boxLim ?? Infinity)); v.s = modP(v.s + v.dir * v.v * dt / lanePt(v.s, v.off).k);
  const p = lanePt(v.s, v.off), ah = lanePt(v.s + v.dir * 2.5, v.off); v.g.position.set(p.x, 0, p.z); v.g.rotation.y = Math.atan2(ah.x - p.x, ah.z - p.z);
  for (const w of v.g.userData.wheels) w.rotation.x += v.v * dt / 0.5;
  if (BUS.st === 'drive' && Math.random() < dt * 2) busRender();   // 更新距離 (大約每 0.5 秒)
  if (ME.bus) {   // 坐在上層：角色跟著巴士，鏡頭平常朝前，停站時轉向那家店
    ME.bus.t += dt; const S = busSeat(), hipY = 2.75 + 0.5 - (SIT ? SIT.y : 0.26);
    ME.x = S.x; ME.z = S.z; ME.y = hipY; ME.vy = 0; ME.face = S.h; ME.speed = 0;
    AV.g.position.set(S.x, hipY, S.z); AV.g.rotation.set(0, S.h, 0);
    if (performance.now() / 1000 - ME.lastDrag > 2.5) {
      let goal = S.h; const cur = BUS.stops[BUS.i];
      if (BUS.st === 'dwell' && cur && !cur.spur) { const c = CO[cur.names.find(n => !(cur.spurN || []).includes(n)) || cur.names[0]]; goal = Math.atan2(c.front[0] - ME.x, c.front[1] - ME.z); }
      let dy = goal - ME.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ME.yaw += dy * Math.min(1, dt * 2.2);
    }
  }
}
// 測試用
window.__bus = { board: k => busBoard(k), exit: () => busExit(), st: () => ({ st: BUS.st, i: BUS.i, n: BUS.stops.length, sum: BUS.sum, s: BUS.v.s, v: BUS.v.v, on: !!ME.bus, stops: BUS.stops.map(x => ({ names: x.names, s: Math.round(x.s), spur: !!x.spur })) }), skip: () => { if (BUS.st === 'dwell') BUS.t = 0; }, near: () => nearBusStop(), plan: k => busPlan(k) };
