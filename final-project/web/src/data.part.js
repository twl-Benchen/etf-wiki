/* ---------------- data (全部來自 city.json，不寫死在程式裡) ---------------- */
let CITY = __CITY__;
try {   // 放在網站上時，讀同目錄下較新的資料檔
  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 1500);
  const r = await fetch('data/city.json', { cache: 'no-store', signal: ctl.signal });
  if (r.ok) { const j = await r.json(); if (j && j.etfs && j.holdings) CITY = j; }
} catch (e) {}
const ETF_KEYS = Object.keys(CITY.etfs);
const ETFS = {};
ETF_KEYS.forEach(k => { const e = CITY.etfs[k]; ETFS[k] = { name: e.name, type: e.type, color: e.color, w: Object.fromEntries(CITY.holdings[k].map(t => [t.name, t.weight])), info: e }; });
const DIST = {};
for (const [k, n] of Object.entries(CITY.districts)) DIST[k] = { name: n };
const REAL = !!(CITY.daily && !CITY.daily.demo && CITY.daily.stocks);
const MCAP = CITY.market_cap || {};

/* 店面大小依市值排行：第 1 名是旗艦店，2 到 10 名大店，11 到 40 名中店，其餘小店 (寬度單位：公尺) */
const TIER = { xl: { w: 26, fl: 11, name: '旗艦店' }, l: { w: 14, fl: 6, name: '大店' }, m: { w: 10, fl: 4, name: '中店' }, s: { w: 7.5, fl: 3, name: '小店' } };
// 同一條街裡，相近的產業排在一起
const SUB = {
  tech: ['電子零組件業', '電腦及週邊設備業', '通信網路業', '光電業', '電子通路業', '其他電子業', '資訊服務業', '數位雲端'],
  life: ['塑膠工業', '油電燃氣業', '鋼鐵工業', '水泥工業', '玻璃陶瓷', '電機機械', '電器電纜', '汽車工業', '紡織纖維', '食品工業', '貿易百貨', '生技醫療業'],
};
const CO = {};
for (const [n, c] of Object.entries(CITY.companies)) {
  const etfs = ETF_KEYS.filter(k => ETFS[k].w[n] != null), rank = c.mcap_rank || 999;
  CO[n] = { name: n, code: c.code, d: DIST[c.district] ? c.district : Object.keys(DIST).at(-1), ind: c.industry, rank, share: c.mcap_share ?? null, etfs,
    maxW: etfs.length ? Math.max(...etfs.map(k => ETFS[k].w[n])) : 0, tier: rank === 1 ? 'xl' : rank <= 10 ? 'l' : rank <= 40 ? 'm' : 's' };
}

/* ---------------- 回字型商店街：一圈道路，兩側都是店；南邊中間是 ETF 廣場 ----------------
   以道路中心線為準：車道 road、人行道 walk、騎樓 arc，騎樓外緣 (front) 是招牌所在的立面，再往內 arc 是店面玻璃 */
const L = { road: 4, walk: 2.5, arc: 3, dep: 12, cOut: 10.5, cIn: 20, plazaHalf: 15, plazaDepth: 26, gap: 0.25, dGap: 6 };
L.front = L.road + L.walk; L.shop = L.front + L.arc; L.band = L.shop - 0.35;
// 航運業 (海運、航空) 不排在回字型街上，改到東北角延伸出去的港區大道 (港口與機場)
const SPUR_D = 'port';
const D_ORDER = ['semi', 'tech', 'fin', 'life'].filter(k => DIST[k]).concat(Object.keys(DIST).filter(k => !['semi', 'tech', 'fin', 'life', SPUR_D].includes(k)));
function sortedIn(dk) {
  const sub = SUB[dk] || [], ix = c => { const i = sub.indexOf(c.ind); return i < 0 ? 99 : i; };
  return Object.values(CO).filter(c => c.d === dk).sort((a, b) => ix(a) - ix(b) || a.rank - b.rank);
}
function layoutRing(R) {
  const side = 2 * R, P = 4 * side, res = { outer: [], inner: [] };
  for (let i = 0; i <= 4; i++) { res.outer.push([i * side - L.cOut, i * side + L.cOut]); res.inner.push([i * side - L.cIn, i * side + L.cIn]); }
  for (const o of [0, P]) res.inner.push([R - L.plazaHalf + o, R + L.plazaHalf + o]);
  const lim = { outer: [R - TIER.xl.w / 2, R - TIER.xl.w / 2 + P], inner: [R + L.plazaHalf, R - L.plazaHalf + P] };
  const cur = { outer: lim.outer[0], inner: lim.inner[0] };
  const fit = (row, w, from) => { let a = from; for (let k = 0; k < 20; k++) { const hit = res[row].find(([x, y]) => a < y && a + w > x); if (!hit) break; a = hit[1]; } return a; };
  const out = [], dists = []; let first = true;
  for (const dk of D_ORDER) {
    const list = sortedIn(dk); if (!list.length) continue;
    if (!first) { const s = Math.max(cur.outer, cur.inner) + L.dGap; cur.outer = cur.inner = s; }
    const d0 = first ? cur.outer : cur.outer; first = false;
    for (const c of list) {
      const w = TIER[c.tier].w + L.gap;
      const cand = ['outer', 'inner'].filter(r => c.tier !== 'xl' || r === 'outer').map(r => { const a = fit(r, w, cur[r]); return { r, a, e: a + w }; }).sort((x, y) => x.e - y.e)[0];
      if (cand.e > lim[cand.r][1]) return null;
      out.push({ c, row: cand.r, s0: cand.a, s1: cand.e - L.gap }); cur[cand.r] = cand.e;
    }
    dists.push({ k: dk, s0: d0, s1: Math.max(cur.outer, cur.inner) });
  }
  return { R, side, P, res, lim, out, dists };
}
let LAY = null;
for (let R = 50; R < 240 && !LAY; R += 2) LAY = layoutRing(R);
const RR = LAY.R, PL = { x0: -L.plazaHalf, x1: L.plazaHalf, z0: RR - L.front - L.plazaDepth, z1: RR - L.front };   // 廣場範圍
// 市民公園：回字型內側的街廓中間，從廣場後面 (大螢幕兩側) 走進去，四周被公寓包圍
const PK = (() => { const A = RR - L.front - L.dep - 1.5, hw = Math.min(30, A - 10); return { x0: -hw, x1: hw, z0: Math.max(-A + 10, PL.z0 - 60), z1: PL.z0 }; })();

/* 路中心線上第 s 公尺的位置；off 往外 (+) 或往內 (-) 偏移 */
function ringPt(s, off = 0) {
  const { R, side, P } = LAY; s = ((s % P) + P) % P;
  const i = Math.min(3, Math.floor(s / side)), t = s - i * side - R;
  const C = [[t, R], [R, -t], [-t, -R], [-R, t]][i], N = [[0, 1], [1, 0], [0, -1], [-1, 0]][i], Dv = [[1, 0], [0, -1], [-1, 0], [0, 1]][i];
  return { x: C[0] + N[0] * off, z: C[1] + N[1] * off, nx: N[0], nz: N[1], dx: Dv[0], dz: Dv[1], i, t };
}
/* 車道上的位置 (車子、路人用)：直線段和 ringPt 一樣；轉角前後 w 公尺內改走二次貝茲曲線 (控制點是兩條車道線的交點)，
   不會在轉角瞬間跳位置。w 要大於 |off|。回傳的 k 是「每走 1 公尺中心線，實際走幾公尺」，拿來讓轉彎時的實際速度不變 */
function lanePt(s, off = 0, w = 7) {
  const { side, P } = LAY; s = ((s % P) + P) % P;
  const sc = Math.round(s / side) * side, d = s - sc;
  if (Math.abs(d) >= w) { const p = ringPt(s, off); p.k = 1; return p; }
  const A = ringPt(sc - w, off), B = ringPt(sc + w, off), L = w + off, Qx = A.x + A.dx * L, Qz = A.z + A.dz * L;
  const t = (d + w) / (2 * w), u = 1 - t, x = u * u * A.x + 2 * u * t * Qx + t * t * B.x, z = u * u * A.z + 2 * u * t * Qz + t * t * B.z;
  const len = (2 * (Math.hypot(Qx - A.x, Qz - A.z) + Math.hypot(B.x - Qx, B.z - Qz)) + Math.hypot(B.x - A.x, B.z - A.z)) / 3;
  const tx = u * (Qx - A.x) + t * (B.x - Qx), tz = u * (Qz - A.z) + t * (B.z - Qz), tl = Math.hypot(tx, tz) || 1;
  return { x, z, dx: tx / tl, dz: tz / tl, nx: -tz / tl, nz: tx / tl, i: d < 0 ? A.i : B.i, t: 0, k: len / (2 * w) };
}
/* 反過來：某個位置最接近中心線的哪裡 (s) 和偏移量 (off，往外為正) */
function ringS(x, z) {
  const { R, side } = LAY; let best = null;
  [[x, z - R], [-z, x - R], [-x, -z - R], [z, -x - R]].forEach(([t, off], i) => {
    const tc = clamp(t, -R, R), d = Math.hypot(t - tc, off);
    if (!best || d < best.d) best = { d, s: i * side + R + tc, off, i };
  });
  return best;
}
// 每家店的位置：front 立面中心、door 店門口 (人行道上)、pos 建築中心、rotY 面向馬路
function placeStore(c, s0, s1, row) { const sm = (s0 + s1) / 2; placeStoreQ(c, ringPt(sm), s1 - s0, row, row === 'outer' ? 1 : -1, sm); }
function placeStoreQ(c, q, w, row, sg, s) {
  Object.assign(c, { row, s, w, sg, side: q.i, q0: q, fx: -q.nx * sg, fz: -q.nz * sg,
    front: [q.x + q.nx * sg * L.front, q.z + q.nz * sg * L.front], door: [q.x + q.nx * sg * (L.road + 1.4), q.z + q.nz * sg * (L.road + 1.4)],
    pos: [q.x + q.nx * sg * (L.front + L.dep / 2), q.z + q.nz * sg * (L.front + L.dep / 2)], fl: TIER[c.tier] ? TIER[c.tier].fl : 3 });
  c.rotY = Math.atan2(c.fx, c.fz);
  // 平面上的四個角 (導覽圖、撞牆判定用)
  const ax = q.dx, az = q.dz, hw = c.w / 2, f0 = L.front, f1 = L.front + L.dep;
  c.poly = [[-hw, f0], [hw, f0], [hw, f1], [-hw, f1]].map(([a, o]) => [q.x + ax * a + q.nx * sg * o, q.z + az * a + q.nz * sg * o]);
}
for (const p of LAY.out) placeStore(p.c, p.s0, p.s1, p.row);

/* ---------------- 港區大道：從東北角 (x=R, z=-R) 往東延伸，北邊是港口 (海)，南邊是機場 ----------------
   u 是從轉角往東的距離；off 往北 (海的那一側) 為正 */
const SPUR = { s: 2 * LAY.side, len: 110 };
function spurPt(u, off = 0) { return { x: RR + u, z: -RR - off, nx: 0, nz: -1, dx: 1, dz: 0, i: 4, u }; }
function spurU(x, z) { const u = x - RR, off = -(z + RR); return u >= -L.road && u <= SPUR.len + L.road ? { u, off, d: Math.abs(off) } : null; }
{
  const isAir = c => /航$|航空/.test(c.name);
  const ps = Object.values(CO).filter(c => c.d === SPUR_D).sort((a, b) => a.rank - b.rank);
  let uN = 12, uS = 26;   // 北側 (海運) 從轉角一過就開始；南側 (航空) 讓開轉角外圈的店
  for (const c of ps) {
    const w = TIER[c.tier].w;
    if (isAir(c)) { const u = uS + w / 2; placeStoreQ(c, spurPt(u), w, 'spurS', -1, SPUR.s); c.u = u; c.air = true; uS += w + L.gap; }
    else { const u = uN + w / 2; placeStoreQ(c, spurPt(u), w, 'spurN', 1, SPUR.s); c.u = u; uN += w + L.gap; }
    c.openL = c.openR = true;
  }
  SPUR.shipU1 = uN; SPUR.airU = uS;   // 海運公司、航空公司各排到這裡為止，後面接碼頭與航廈
}
// 店與店之間的空位補上一般小店 (不是公司，不能互動)
const FILL_NAMES = ['早餐店', '飲料店', '機車行', '藥局', '文具店', '自助餐', '麵店', '水果行', '洗衣店', '眼鏡行', '書局', '花店', '五金行', '鞋店', '咖啡店', '便當店', '豆花', '鹹酥雞'];
const FILLERS = [];
{
  const r0 = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  for (const row of ['outer', 'inner']) {
    const occ = [...LAY.res[row], ...LAY.out.filter(p => p.row === row).map(p => [p.s0 - L.gap / 2, p.s1 + L.gap / 2])].sort((a, b) => a[0] - b[0]);
    const [a0, a1] = LAY.lim[row]; let cur = a0;
    const gaps = [];
    for (const [x, y] of occ) { if (y <= cur) continue; if (x > cur) gaps.push([cur, Math.min(x, a1)]); cur = Math.max(cur, y); if (cur >= a1) break; }
    if (cur < a1) gaps.push([cur, a1]);
    for (const [g0, g1] of gaps) {
      let s = g0 + 0.1;
      while (g1 - s >= 4) {
        let w = 6 + Math.floor(r0() * 4); if (g1 - s - w < 4) w = g1 - s - 0.1;
        const f = { name: FILL_NAMES[FILLERS.length % FILL_NAMES.length], filler: true, tier: 's', d: null, rank: 999, etfs: [] };
        placeStore(f, s, s + w, row); f.fl = 2 + Math.floor(r0() * 3); FILLERS.push(f); s += w + L.gap;
      }
    }
  }
}
// 福德宮 (街角的土地公廟)：挑一間寬 7 公尺以上、離 ETF 廣場最近的一般小店位置 (不在廣場正對面)，改蓋成廟。可以抽「觀念籤」
const TEMPLE = (() => {
  let bi = -1, bd = 1e9;
  FILLERS.forEach((f, i) => { if (f.w < 7) return; const q = ringPt(f.s), d = Math.hypot(q.x, q.z - RR); if (d > 26 && d < bd) { bd = d; bi = i; } });
  if (bi < 0) return null;
  const f = FILLERS.splice(bi, 1)[0]; f.name = '福德宮'; f.temple = true; return f;
})();
const STORES = [...Object.values(CO).filter(c => c.front), ...FILLERS];
for (const d of LAY.dists) Object.assign(DIST[d.k], { s0: d.s0, s1: d.s1 });
