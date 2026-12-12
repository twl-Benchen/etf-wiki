/* ---------------- 店門口與招牌 (2026-12-12)：依產業換入口造型，招牌的形式、顏色、位置也各有不同 ----------------
   入口的立體零件和其他細節一樣依街合成網格 (實心、發光、玻璃三種材質，一條街最多多 2 個 draw call)。
   櫥窗的 ETF 貼紙移到門上方的氣窗 (約 2.7 到 3.2 公尺)，所以門口的零件都低於 2.66 公尺，雨棚高於 3.2 公尺；
   往騎樓凸出最多 0.7 公尺 (路人走在離玻璃 0.7 公尺以外)，柱子那一排只放立牌 */
function doorKind(c) {
  const i = c.ind, n = c.name;
  if (/漢唐|亞翔/.test(n)) return 'semi';   // 無塵室工程
  if (/鴻海/.test(n)) return 'server';      // 伺服器代工
  if (/貿聯/.test(n)) return 'pcb';         // 連接線
  if (i === '航運業') return /航$/.test(n) ? 'air' : 'ship';
  return { 半導體業: 'semi', 電子零組件業: 'pcb', 電腦及週邊設備業: 'server', 其他電子業: 'computer', 光電業: 'optic', 通信網路業: 'telecom', 電子通路業: 'distrib',
    金融保險業: 'bank', 電機機械: 'machine', 塑膠工業: 'chem', 油電燃氣業: 'fuel', 水泥工業: 'cement', 鋼鐵工業: 'steel', 玻璃陶瓷: 'glassworks', 電器電纜: 'cable',
    汽車工業: 'auto', 食品工業: 'food', 貿易百貨: 'cvs', 生技醫療業: 'bio', 紡織纖維: 'textile' }[i] || 'office';
}
// 入口樣式的中文名稱 (window.__city.doors() 會列出來，方便檢查)
const DOOR_NAME = { semi: '科技玻璃門加無塵室風除室', pcb: '電路板牆加大電容', server: '伺服器機櫃門', computer: '量測螢幕門', optic: '拼接螢幕牆加鏡頭', telecom: '通訊門市雨棚加訊號牆', distrib: '倉儲斑馬紋門加棧板紙箱',
  bank: '石柱旋轉門', ship: '貨櫃門框加救生圈', air: '機翼雨棚加航班看板', machine: '黃色鋼樑門加齒輪與機械手臂', chem: '鋼構門加化學桶與管材', fuel: '鋼構門加加油機',
  cement: '鋼構門加水泥袋', steel: '鋼構門加鋼樑與鋼捲', glassworks: '鋼構門加玻璃架', cable: '鋼構門加電纜盤', auto: '展示中心大門加充電樁與輪胎', food: '條紋雨棚加食品櫃',
  cvs: '自動門加三色線條', bio: '白色門框加綠十字燈箱', textile: '黑框精品門加模特兒與布捲', office: '花崗岩大門加銅牌' };
// 公司的品牌色 (只用顏色，不畫任何商標)
const BRAND = { 2330: '#c8102e', 2454: '#e8840c', 2308: '#0067b1', 2357: '#1a2c6b', 2412: '#0a5aa8', 3045: '#f26a21', 4904: '#d7141a', 2881: '#0060ae', 2882: '#00965e',
  2884: '#11845b', 2891: '#c8102e', 2603: '#0b7a3e', 2618: '#0b7a3e', 2610: '#8b2c6e', 2912: '#00804a', 1216: '#d7141a' };
const SIGN_PAL = {
  semi: ['#0d3f70', '#14508a', '#0f5c6e', '#23356b'], pcb: ['#1f6b45', '#0f5c6e', '#2e7d32', '#14508a'], server: ['#1565c0', '#263238', '#00838f', '#4527a0'],
  computer: ['#37474f', '#1565c0'], optic: ['#6a1b9a', '#ad1457', '#283593'], telecom: ['#e65100', '#1565c0', '#c62828'], distrib: ['#ef6c00', '#37474f', '#1f5fa8'],
  bank: ['#7a1f1f', '#1f3a5f', '#2f4f3f', '#5a3e1b', '#3e2f5b'], office: ['#263238', '#3e2f5b'], ship: ['#0d47a1', '#1b5e20', '#004d61'], air: ['#0d47a1', '#6a1b4d'],
  machine: ['#e65100', '#37474f', '#b23c17'], chem: ['#1f5fa8', '#455a64'], fuel: ['#b71c1c', '#1f5fa8'], cement: ['#5d4037', '#455a64'], steel: ['#1f3d6b', '#455a64'],
  glassworks: ['#00695c', '#1f3d6b'], cable: ['#b23c17', '#37474f'], auto: ['#b71c1c', '#212121'], food: ['#c62828', '#d84315'], cvs: ['#00804a', '#ef6c00'],
  bio: ['#2e7d32', '#00897b'], textile: ['#4a148c', '#880e4f', '#3e2723'],
};
// 一樓招牌的樣式：panel 燈箱、led 漸層燈箱、split 左邊代號色塊右邊白底、channel 立體字 (沒有底板)、capsule 圓角膠囊、stone 黑石金字、wood 木頭招牌、neon 霓虹燈
const SIGN_ST = {
  semi: ['led', 'channel', 'panel', 'led'], pcb: ['split', 'led', 'panel', 'channel'], server: ['led', 'split', 'channel'], computer: ['split', 'panel', 'led'],
  optic: ['neon', 'led', 'channel'], telecom: ['capsule', 'split', 'led'], distrib: ['split', 'panel'], bank: ['stone', 'stone', 'channel', 'panel'], office: ['stone', 'channel'],
  ship: ['split', 'panel', 'capsule'], air: ['capsule', 'split', 'led'], machine: ['panel', 'split', 'channel'], chem: ['panel', 'split', 'stone'], fuel: ['panel', 'capsule'],
  cement: ['panel', 'stone', 'channel'], steel: ['panel', 'split', 'stone'], glassworks: ['channel', 'panel'], cable: ['split', 'panel'], auto: ['channel', 'led'],
  food: ['wood', 'capsule', 'neon'], cvs: ['capsule', 'split'], bio: ['capsule', 'split', 'channel'], textile: ['neon', 'wood', 'channel'],
};
const NEON = ['#ff4fd8', '#4fe3ff', '#ffd84f', '#7dff6a', '#ff7a4f'];
const SIGN_FRAME = { panel: '#2b2f35', led: '#c9ced3', split: '#d6d9dc', stone: '#a8843c', wood: '#4a2e18', neon: '#1a1c20' };
const shadeHex = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

// 招牌貼圖：字的大小用 measureText 算，名字再長也放得下
function signTex(st, c, bg, pw, ph, h0 = 0) {
  const H = 96, W = clamp(Math.round(H * pw / ph), 160, 2048), cv = mkCanvas(W, H), g = cv.getContext('2d'), name = c.name, code = c.code || '';
  const font = (t, maxW, size, wt = 900) => { g.font = `${wt} ${size}px ${FONT}`; const tw = g.measureText(t).width; if (tw > maxW) g.font = `${wt} ${Math.max(10, size * maxW / tw)}px ${FONT}`; };
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
  const cw = code ? Math.min(H * 1.15, W * 0.22) : 0, nx = (W - cw) / 2, cx = W - cw / 2 - 4;
  const text = (fill, stroke, sw) => {   // 名字在左邊 (置中)、代號在右邊
    font(name, W - cw - 28, H * 0.6); if (stroke) { g.lineWidth = sw; g.strokeStyle = stroke; g.strokeText(name, nx, H / 2 + 3); } g.fillStyle = fill; g.fillText(name, nx, H / 2 + 3);
    if (code) { font(code, cw - 10, H * 0.3, 700); if (stroke) { g.lineWidth = sw * 0.6; g.strokeText(code, cx, H / 2 + 2); } g.fillText(code, cx, H / 2 + 2); }
  };
  if (st === 'split') {
    const bw = Math.min(W * 0.3, H * 1.5);
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, W, H); g.fillStyle = bg; g.fillRect(0, 0, bw, H); g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(bw, H - 7, W - bw, 7);
    g.fillStyle = '#ffffff'; font(code, bw - 14, H * 0.46); g.fillText(code, bw / 2, H / 2 + 2);
    g.fillStyle = bg; font(name, W - bw - 28, H * 0.62); g.fillText(name, bw + (W - bw) / 2, H / 2 + 3);
  } else if (st === 'channel') {   // 立體字：透明底，字是品牌色，外面一圈白邊和深色邊 (貼在任何顏色的牆上都看得清楚)
    text(bg, null); g.globalCompositeOperation = 'destination-over'; g.lineWidth = 8; g.strokeStyle = '#ffffff'; font(name, W - cw - 28, H * 0.6); g.strokeText(name, nx, H / 2 + 3);
    if (code) { font(code, cw - 10, H * 0.3, 700); g.lineWidth = 6; g.strokeText(code, cx, H / 2 + 2); }
    g.lineWidth = 14; g.strokeStyle = 'rgba(20,22,26,.9)'; font(name, W - cw - 28, H * 0.6); g.strokeText(name, nx, H / 2 + 3); if (code) { font(code, cw - 10, H * 0.3, 700); g.lineWidth = 10; g.strokeText(code, cx, H / 2 + 2); }
    g.globalCompositeOperation = 'source-over';
  } else if (st === 'capsule') {
    roundRect(g, 3, 3, W - 6, H - 6, (H - 6) / 2); g.fillStyle = bg; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.85)'; roundRect(g, 9, 9, W - 18, H - 18, (H - 18) / 2); g.stroke();
    text('#ffffff');
  } else if (st === 'stone') {
    g.fillStyle = '#2a2c31'; g.fillRect(0, 0, W, H); speckle(g, W, H, W * 2, ['#34373d', '#24262b', '#3d4047'], h0 & 255, 2);
    g.strokeStyle = '#c9a554'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12); g.lineWidth = 1.5; g.strokeRect(12, 12, W - 24, H - 24);
    const gr = g.createLinearGradient(0, 18, 0, H - 18); gr.addColorStop(0, '#f6e3a0'); gr.addColorStop(1, '#b8903a'); text(gr);
  } else if (st === 'wood') {
    g.fillStyle = '#8a5a33'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(60,35,15,.35)'; g.lineWidth = 1.5;
    for (let y = 6; y < H; y += 7) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 40) g.lineTo(x, y + Math.sin((x + y * 7 + h0) * 0.05) * 2); g.stroke(); }
    g.fillStyle = 'rgba(40,22,10,.5)'; g.fillRect(0, H / 2 - 1, W, 2); g.strokeStyle = '#4a2e18'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
    text('#fff1cf', '#3a2412', 6);
  } else if (st === 'neon') {
    const nc = pick(NEON, h0 >>> 3); g.fillStyle = '#121418'; g.fillRect(0, 0, W, H);
    g.shadowColor = nc; g.shadowBlur = 12; g.strokeStyle = nc; g.lineWidth = 4; roundRect(g, 8, 8, W - 16, H - 16, 14); g.stroke();
    g.shadowBlur = 16; text('#ffffff', nc, 6); g.shadowBlur = 0;
  } else if (st === 'led') {
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, bg); gr.addColorStop(1, shadeHex(bg, 0.55)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, W, H * 0.42); g.fillStyle = shadeHex(bg, 1.6); g.fillRect(0, H - 7, W, 7);
    if (code) { const pw2 = cw - 8; roundRect(g, W - cw, H * 0.24, pw2, H * 0.52, H * 0.26); g.fillStyle = '#ffffff'; g.fill(); g.fillStyle = bg; font(code, pw2 - 12, H * 0.32, 800); g.fillText(code, W - cw + pw2 / 2, H / 2 + 2); }
    g.fillStyle = '#ffffff'; font(name, W - cw - 28, H * 0.6); g.fillText(name, nx, H / 2 + 2);
  } else {   // panel
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, 7); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, H - 7, W, 7);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.strokeRect(8, 8, W - 16, H - 16); text('#ffffff');
  }
  return canvasTex(cv);
}
// 直式招牌與立牌 (box 的兩個側面)：字由上往下排，最下面是代號
function vsignTex2(c, bg, st, hS, dep, h0 = 0) {
  const W = 64, H = clamp(Math.round(W * hS / dep), 96, 512), cv = mkCanvas(W, H), g = cv.getContext('2d'), ch = [...shortName(c.name)];
  const nc = pick(NEON, h0 >>> 3), dark = st === 'neon' || st === 'stone';
  g.fillStyle = st === 'neon' ? '#121418' : st === 'stone' ? '#2a2c31' : st === 'wood' ? '#8a5a33' : st === 'split' ? '#fbfaf6' : bg; g.fillRect(0, 0, W, H);
  const line = st === 'neon' ? nc : st === 'stone' ? '#c9a554' : st === 'wood' ? '#4a2e18' : st === 'split' ? bg : 'rgba(255,255,255,.75)';
  if (st === 'neon') { g.shadowColor = nc; g.shadowBlur = 8; }
  g.strokeStyle = line; g.lineWidth = st === 'wood' ? 7 : 4; g.strokeRect(5, 5, W - 10, H - 10); g.shadowBlur = 0;
  const cb = c.code ? 26 : 0;   // 下面留給代號
  if (c.code) { g.fillStyle = st === 'split' ? bg : dark ? line : 'rgba(0,0,0,.25)'; g.fillRect(8, H - 8 - cb, W - 16, cb); g.fillStyle = st === 'split' ? '#ffffff' : dark ? '#121418' : '#ffffff'; g.font = `800 ${17}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.code, W / 2, H - 8 - cb / 2 + 1); }
  const sz = Math.min(44, (H - 24 - cb) / ch.length * 0.92); g.font = `900 ${sz}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = st === 'split' ? bg : st === 'stone' ? '#ecd18a' : st === 'wood' ? '#fff1cf' : '#ffffff';
  if (st === 'neon') { g.shadowColor = nc; g.shadowBlur = 12; }
  const step = (H - 20 - cb) / ch.length; ch.forEach((t, i) => g.fillText(t, W / 2, 10 + step * (i + 0.5))); g.shadowBlur = 0;
  return canvasTex(cv);
}
// 方形的吊牌：上面代號、下面名字
function bladeTex(c, bg, st, h0 = 0) {
  const S = 256, cv = mkCanvas(S, S), g = cv.getContext('2d'), name = shortName(c.name), nc = pick(NEON, h0 >>> 3);
  const base = st === 'neon' ? '#121418' : st === 'stone' ? '#2a2c31' : st === 'wood' ? '#8a5a33' : bg;
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  g.strokeStyle = st === 'neon' ? nc : st === 'stone' ? '#c9a554' : st === 'wood' ? '#4a2e18' : '#ffffff'; g.lineWidth = 10; roundRect(g, 12, 12, S - 24, S - 24, 26); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (c.code) { roundRect(g, 48, 40, S - 96, 70, 35); g.fillStyle = st === 'stone' ? '#c9a554' : '#ffffff'; g.fill(); g.fillStyle = st === 'stone' ? '#2a2c31' : base; g.font = `900 52px ${FONT}`; g.fillText(c.code, S / 2, 77); }
  let sz = 76; g.font = `900 ${sz}px ${FONT}`; const tw = g.measureText(name).width; if (tw > S - 50) sz = sz * (S - 50) / tw;
  g.font = `900 ${sz}px ${FONT}`; g.fillStyle = st === 'stone' ? '#ecd18a' : '#ffffff'; if (st === 'neon') { g.shadowColor = nc; g.shadowBlur = 14; }
  g.fillText(name, S / 2, c.code ? 170 : S / 2); g.shadowBlur = 0;
  return canvasTex(cv);
}

/* 門口的零件：店的局部座標 (x 沿著立面，z 往馬路為正，0 是騎樓外緣，-L.arc 是玻璃)，依街合成 */
DET.glow = {}; DET.glassy = {};
const GLOW_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
const GLASSY_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.36, depthWrite: false });
function sfAdd(kind, c, geo, lx, y, lz, col) {
  geo.translate(lx, y, lz); geo.rotateY(c.rotY); geo.translate(c.front[0], 0, c.front[1]);
  const cc = new THREE.Color(col), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { a[k * 3] = cc.r; a[k * 3 + 1] = cc.g; a[k * 3 + 2] = cc.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  (DET[kind][c.u != null ? 4 : c.side] ||= []).push(geo.index ? geo.toNonIndexed() : geo);
}
function sfColl(c, x0, z0, x1, z1) { addColl(COLL, [worldOf(c, x0, z0), worldOf(c, x1, z1)]); }
function storefront(c, w, h0) {
  const kind = doorKind(c), z0 = -L.arc, br = BRAND[c.code];
  const dw = c.tier === 'xl' ? 4 : c.tier === 'l' ? 3.2 : c.tier === 'm' ? 2.8 : 2.4, s = h0 % 2 ? -1 : 1;   // 門寬；s：特色零件放哪一邊 (和直式招牌同一邊)
  const sx = dw / 2 + 0.55, sx2 = dw / 2 + 0.8;   // 兩側零件的中心
  const S = (geo, x, y, z, col) => sfAdd('solid', c, geo, x, y, z, col), G = (geo, x, y, z, col) => sfAdd('glow', c, geo, x, y, z, col), T = (geo, x, y, z, col) => sfAdd('glassy', c, geo, x, y, z, col);
  const box = (a, b, d) => new THREE.BoxGeometry(a, b, d), cyl = (a, b, h, n = 10, open = false, t0 = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(a, b, h, n, 1, open, t0, tl);
  const torus = (r, t, arc = Math.PI * 2, n = 14) => new THREE.TorusGeometry(r, t, 5, n, arc), ball = (r) => new THREE.SphereGeometry(r, 8, 6);
  const coll = (x, z, hw, hd) => sfColl(c, x - hw, z - hd, x + hw, z + hd);
  // 共用的門：門框、兩扇玻璃門、中間門縫、把手、門口台階
  const door = (dh, frame, fw = 0.12, glass = '#bcd8e6', handle = '#c9ced3', W = dw) => {
    for (const k of [-1, 1]) S(box(fw, dh, 0.16), k * (W / 2 + fw / 2), dh / 2, z0 + 0.08, frame);
    S(box(W + 2 * fw, 0.14, 0.18), 0, dh + 0.07, z0 + 0.09, frame); S(box(0.05, dh - 0.04, 0.1), 0, dh / 2, z0 + 0.06, frame);
    for (const k of [-1, 1]) { T(box(W / 2 - 0.04, dh - 0.06, 0.03), k * W / 4, dh / 2, z0 + 0.06, glass); S(box(0.04, 0.55, 0.05), k * 0.12, 1.05, z0 + 0.12, handle); }
    S(box(W + 0.5, 0.14, 0.42), 0, 0.07, z0 + 0.21, '#9a978f');
  };
  const stripes = (x, y0, h, n, a, b, z = z0 + 0.12) => { for (let i = 0; i < n; i++) S(box(0.2, h / n, 0.2), x, y0 + (i + 0.5) * h / n, z, i % 2 ? a : b); };   // 黃黑斜紋的護柱
  const steelFrame = (dh) => { door(dh, '#5d646b', 0.16, '#c4d2da'); for (const k of [-1, 1]) stripes(k * (dw / 2 + 0.26), 0, 0.9, 6, '#f2c230', '#1d1f22'); };
  if (kind === 'semi') {   // 科技感玻璃門：金屬粗框、往外凸的玻璃風除室 (像無塵室的入口)、青色燈條、晶圓展示台
    door(2.35, '#cfd5da', 0.2, '#a9d4ea'); const lc = br || pick(['#4fe3ff', '#7fa8ff', '#5fffc0', '#b9a7ff'], h0 >>> 5);   // 燈條顏色每家不同 (有品牌色就用品牌色)
    T(box(dw + 0.5, 2.45, 0.5), 0, 1.225, z0 + 0.42, '#cfe9f5'); S(box(dw + 0.62, 0.1, 0.56), 0, 2.5, z0 + 0.42, '#eef1f3');
    for (const k of [-1, 1]) { S(box(0.06, 2.45, 0.06), k * (dw / 2 + 0.25), 1.225, z0 + 0.66, '#b9c0c6'); G(box(0.05, 2.3, 0.03), k * (dw / 2 + 0.36), 1.2, z0 + 0.04, lc); }
    G(box(dw + 0.62, 0.04, 0.03), 0, 2.46, z0 + 0.71, lc); coll(0, z0 + 0.42, dw / 2 + 0.3, 0.27);
    S(cyl(0.22, 0.26, 1.0, 12), s * (sx2 + 0.1), 0.5, z0 + 0.35, '#f2f4f5'); S(box(0.04, 0.3, 0.04), s * (sx2 + 0.1), 1.12, z0 + 0.35, '#9aa0a5');
    G(cyl(0.3, 0.3, 0.02, 24).rotateX(Math.PI / 2), s * (sx2 + 0.1), 1.4, z0 + 0.35, '#b9a7ff'); coll(s * (sx2 + 0.1), z0 + 0.35, 0.3, 0.3);
  } else if (kind === 'pcb') {   // 電子零組件：門兩旁綠色電路板牆面 (金色線路、黑色晶片)、大電容、捲盤
    door(2.5, '#1f5f3a', 0.14, '#bfe3cf');
    const r = rng(h0 ^ 77), pb = pick(['#1f6b45', '#1f6b45', '#1d4f8a', '#22262b'], h0 >>> 5);   // 板子有綠、藍、黑
    for (const k of [-1, 1]) {
      const px = k * (dw / 2 + 0.14 + 0.42); S(box(0.84, 2.6, 0.05), px, 1.3, z0 + 0.025, pb);
      for (let i = 0; i < 6; i++) { const y = 0.35 + i * 0.38, l = 0.25 + r() * 0.45; S(box(l, 0.025, 0.02), px - 0.38 + l / 2, y, z0 + 0.06, '#d4af37'); S(box(0.025, 0.2, 0.02), px - 0.38 + l, y + 0.1, z0 + 0.06, '#d4af37'); }
      S(box(0.26, 0.26, 0.03), px + 0.12, 1.55, z0 + 0.065, '#15171a'); S(box(0.18, 0.18, 0.03), px - 0.15, 0.75, z0 + 0.065, '#15171a');
    }
    const cx = s * (sx2 + 0.25); S(cyl(0.2, 0.2, 0.85, 14), cx, 0.52, z0 + 0.4, '#2a5db0'); S(cyl(0.2, 0.2, 0.03, 14), cx, 0.96, z0 + 0.4, '#c9ced3'); S(box(0.05, 0.84, 0.2), cx + 0.17, 0.52, z0 + 0.4, '#e8eef6');
    for (const k of [-0.07, 0.07]) S(box(0.03, 0.12, 0.03), cx + k, 0.05, z0 + 0.4, '#c9ced3'); coll(cx, z0 + 0.4, 0.22, 0.22);
    const rx = -s * (sx2 + 0.25); S(box(0.5, 0.08, 0.42), rx, 0.04, z0 + 0.35, '#5d646b');
    for (const z of [z0 + 0.24, z0 + 0.46]) { S(cyl(0.32, 0.32, 0.05, 18).rotateX(Math.PI / 2), rx, 0.4, z, '#2b2f35'); S(cyl(0.22, 0.22, 0.06, 16).rotateX(Math.PI / 2), rx, 0.4, z, '#c9a24a'); }
  } else if (kind === 'server' || kind === 'computer') {   // 電腦：門兩旁伺服器機櫃 (指示燈)；量測儀器公司換成大螢幕和儀器推車
    door(2.5, '#22262b', 0.14, '#a8c4dc'); G(box(dw + 0.28, 0.03, 0.02), 0, 2.47, z0 + 0.19, '#4fb3ff');
    const rk = h0 % 3 ? '#1c2128' : '#d9dde0';   // 機櫃有黑有白
    if (kind === 'server') for (const k of [-1, 1]) {
      S(box(0.6, 2.0, 0.55), k * sx2, 1.0, z0 + 0.3, rk); coll(k * sx2, z0 + 0.3, 0.3, 0.28);
      for (let i = 0; i < 8; i++) { S(box(0.52, 0.16, 0.02), k * sx2, 0.3 + i * 0.21, z0 + 0.58, '#2b323b'); G(box(0.08, 0.03, 0.01), k * sx2 + 0.17, 0.3 + i * 0.21, z0 + 0.595, i % 3 ? '#39d98a' : '#4fb3ff'); }
    } else {
      const mx = s * sx2; S(box(0.08, 1.1, 0.08), mx, 0.55, z0 + 0.3, '#5a6068'); S(box(0.5, 0.05, 0.4), mx, 0.025, z0 + 0.3, '#5a6068');
      S(box(0.95, 0.6, 0.06), mx, 1.4, z0 + 0.3, '#1e2228'); G(box(0.86, 0.5, 0.01), mx, 1.4, z0 + 0.335, '#3a8fd8'); G(box(0.7, 0.02, 0.005), mx, 1.4, z0 + 0.342, '#9ff5e8');
      const tx = -s * sx2; S(box(0.62, 0.8, 0.45), tx, 0.4, z0 + 0.3, '#d6dadd'); G(box(0.32, 0.18, 0.01), tx - 0.1, 0.6, z0 + 0.53, '#5fd0c4');
      for (const k of [0.12, 0.22]) S(cyl(0.035, 0.035, 0.04, 8).rotateX(Math.PI / 2), tx + k, 0.6, z0 + 0.53, '#2b2f35'); coll(tx, z0 + 0.3, 0.32, 0.24);
    }
  } else if (kind === 'optic') {   // 光電：門兩旁拼接螢幕牆 (每格不同顏色)、展示台上的鏡頭
    door(2.5, '#1b1e22', 0.12, '#b8c6e0'); const col = new THREE.Color();
    for (const k of [-1, 1]) {
      const px = k * (dw / 2 + 0.62); S(box(0.94, 1.86, 0.06), px, 1.4, z0 + 0.04, '#0e1013');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) G(box(0.42, 0.42, 0.02), px - 0.22 + j * 0.44, 0.74 + i * 0.44, z0 + 0.08, col.setHSL(((i * 2 + j + (k > 0 ? 3 : 0)) * 0.09 + 0.55) % 1, 0.75, 0.5).clone());
    }
    const lx = s * (dw / 2 + 0.62); S(cyl(0.16, 0.2, 0.7, 12), lx, 0.35, z0 + 0.45, '#e8eaec'); S(cyl(0.15, 0.15, 0.24, 16).rotateX(Math.PI / 2), lx, 0.86, z0 + 0.45, '#1b1d20');
    S(torus(0.15, 0.025, Math.PI * 2, 16), lx, 0.86, z0 + 0.57, '#5d646b'); G(cyl(0.11, 0.11, 0.01, 16).rotateX(Math.PI / 2), lx, 0.86, z0 + 0.575, '#5a7bd6'); coll(lx, z0 + 0.45, 0.2, 0.2);
  } else if (kind === 'telecom') {   // 通訊門市：品牌色雨棚、訊號圖案的牆面、手機展示機
    door(2.5, '#f2f4f7', 0.14, '#c8dcec', br || '#e2462f'); const bc = br || '#e2462f';
    S(box(dw + 1.4, 0.08, 1.0), 0, 3.38, z0 + 0.5, bc); G(box(dw + 1.4, 0.03, 0.03), 0, 3.33, z0 + 1.0, '#ffffff');
    const ax = s * sx2; S(box(1.0, 1.0, 0.04), ax, 1.75, z0 + 0.02, '#f7f8fa'); G(cyl(0.05, 0.05, 0.02, 10).rotateX(Math.PI / 2), ax, 1.45, z0 + 0.05, bc);
    for (const r of [0.18, 0.31, 0.44]) G(torus(r, 0.035, Math.PI / 2, 8).rotateZ(Math.PI / 4), ax, 1.45, z0 + 0.05, bc);
    const px = -s * sx2; S(box(0.5, 0.32, 0.3), px, 0.16, z0 + 0.35, '#d0d4d8'); S(box(0.55, 1.25, 0.12), px, 0.95, z0 + 0.35, '#22262b'); G(box(0.47, 1.08, 0.01), px, 0.97, z0 + 0.415, '#5a6fe0'); coll(px, z0 + 0.35, 0.28, 0.2);
  } else if (kind === 'distrib') {   // 電子通路：斑馬紋護柱的寬門、棧板上的紙箱、手推車
    door(2.5, '#3b4148', 0.16, '#c9d6de'); for (const k of [-1, 1]) stripes(k * (dw / 2 + 0.26), 0, 2.4, 8, '#f2c230', '#1d1f22');
    const px = s * (sx2 + 0.1); S(box(1.0, 0.12, 0.6), px, 0.06, z0 + 0.33, '#b08a5a'); coll(px, z0 + 0.33, 0.5, 0.3);
    for (let i = 0; i < 4; i++) S(box(0.46, 0.36, 0.5), px + (i % 2 ? 0.24 : -0.24), 0.3 + Math.floor(i / 2) * 0.37, z0 + 0.33, i % 3 ? '#c49a6c' : '#b8895c');
    S(box(0.46, 0.36, 0.5), px - 0.24 + 0.02, 1.04, z0 + 0.33, '#c9a274');
    const hx = -s * (sx2 + 0.1); for (const k of [-0.18, 0.18]) { S(box(0.04, 1.1, 0.04), hx + k, 0.6, z0 + 0.22, '#c0392b'); S(cyl(0.1, 0.1, 0.05, 10).rotateZ(Math.PI / 2), hx + k * 1.25, 0.1, z0 + 0.2, '#1d1f22'); }
    S(box(0.4, 0.03, 0.25), hx, 0.04, z0 + 0.36, '#9aa0a5'); S(box(0.36, 0.32, 0.3), hx, 0.22, z0 + 0.36, '#c49a6c');
  } else if (kind === 'bank') {   // 銀行：兩根石柱撐著橫樑、黃銅旋轉門、花崗岩台階
    const rr = Math.min(0.68, dw / 2 - 0.1), xc = rr + 0.55, [stn, stw] = pick([['#ece6d8', '#e3dccb'], ['#d9d4cc', '#8f8a82'], ['#f2efe8', '#3a3c41'], ['#e6d9c3', '#b89b78']], h0 >>> 5);   // 石柱和牆的石材每家不同
    S(box(2 * xc + 0.9, 0.08, 0.7), 0, 0.04, z0 + 0.35, '#c9c4b8');
    T(cyl(rr, rr, 2.25, 16, true, -Math.PI / 2, Math.PI), 0, 1.205, z0, '#cfe3ea'); S(cyl(rr + 0.08, rr + 0.08, 0.14, 16, false, -Math.PI / 2, Math.PI), 0, 2.4, z0, '#b9a46a');
    S(cyl(0.05, 0.05, 2.25, 8), 0, 1.205, z0, '#b9a46a'); for (const a of [Math.PI / 4, -Math.PI / 4]) S(box(2 * rr - 0.06, 2.15, 0.04).rotateY(a), 0, 1.18, z0, '#b9a46a');
    for (const k of [-1, 1]) {
      const x = k * xc; S(box(0.56, 0.2, 0.56), x, 0.18, z0 + 0.35, '#d9d2c3'); S(cyl(0.18, 0.21, 2.11, 12), x, 1.335, z0 + 0.35, stn); S(box(0.56, 0.16, 0.56), x, 2.47, z0 + 0.35, '#d9d2c3'); coll(x, z0 + 0.35, 0.28, 0.28);
      S(box(0.6, 2.3, 0.06), k * (xc + 0.62), 1.15, z0 + 0.03, stw);   // 門兩旁的石材牆面
    }
    S(box(2 * xc + 0.7, 0.12, 0.62), 0, 2.61, z0 + 0.31, stn); S(box(0.36, 0.24, 0.02), s * (xc + 0.62), 1.6, z0 + 0.07, '#c9a24a');
    sfColl(c, -rr, z0, rr, z0 + rr);
  } else if (kind === 'ship') {   // 海運：貨櫃做成的門框 (側面有浪板紋)、牆上的救生圈和船錨
    door(2.25, '#e8eef2', 0.1, '#c5d8e4'); const cc = br || pick(['#b03a2e', '#1f6fb2', '#2e8b57', '#d18b2a'], h0 >>> 5), dk = shadeHex(cc, 0.7);
    for (const k of [-1, 1]) {
      const x = k * (dw / 2 + 0.25); S(box(0.3, 2.62, 0.62), x, 1.31, z0 + 0.31, cc); coll(x, z0 + 0.31, 0.15, 0.31);
      for (let i = 0; i < 4; i++) S(box(0.03, 2.5, 0.06), x + k * 0.16, 1.3, z0 + 0.08 + i * 0.15, dk);
      S(box(0.03, 2.3, 0.03), x - k * 0.06, 1.25, z0 + 0.635, '#9aa0a5'); S(box(0.32, 0.12, 0.64), x, 0.06, z0 + 0.31, '#2b2f35');
    }
    S(box(dw + 0.8, 0.3, 0.62), 0, 2.47, z0 + 0.31, cc); for (let x = -dw / 2 - 0.3; x <= dw / 2 + 0.31; x += 0.25) S(box(0.05, 0.28, 0.03), x, 2.47, z0 + 0.63, dk);
    const rx = s * (dw / 2 + 0.95); S(torus(0.26, 0.07, Math.PI * 2, 16), rx, 1.6, z0 + 0.08, '#e8452c');
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; S(box(0.17, 0.12, 0.17).rotateZ(a), rx + Math.cos(a) * 0.26, 1.6 + Math.sin(a) * 0.26, z0 + 0.08, '#ffffff'); }
    const ax = -s * (dw / 2 + 0.95); S(box(0.07, 0.8, 0.06), ax, 1.5, z0 + 0.06, '#2b3a4a'); S(box(0.42, 0.06, 0.06), ax, 1.72, z0 + 0.06, '#2b3a4a');
    S(torus(0.07, 0.025, Math.PI * 2, 10), ax, 1.97, z0 + 0.06, '#2b3a4a'); S(torus(0.3, 0.04, Math.PI, 12).rotateZ(Math.PI), ax, 1.42, z0 + 0.06, '#2b3a4a');
  } else if (kind === 'air') {   // 航空：機翼形狀的雨棚 (前緣燈條)、航班看板、飛機模型
    door(2.5, '#dfe4e8', 0.14, '#c6dbea'); const bc = br || '#2c6fb7';
    S(box(dw + 1.8, 0.07, 1.1).rotateX(-0.08), 0, 3.38, z0 + 0.55, '#d7dde2'); G(box(dw + 1.8, 0.03, 0.03), 0, 3.31, z0 + 1.1, bc);
    const bx = s * (sx2 + 0.15); for (const k of [-0.5, 0.5]) S(box(0.06, 1.6, 0.06), bx + k, 0.8, z0 + 0.35, '#5a6068');
    S(box(1.15, 0.62, 0.08), bx, 1.85, z0 + 0.35, '#15181c'); for (let i = 0; i < 4; i++) G(box(0.95, 0.05, 0.01), bx, 1.66 + i * 0.125, z0 + 0.395, i % 2 ? '#7dff9a' : '#ffb43a');
    const px = -s * (sx2 + 0.1); S(cyl(0.2, 0.24, 0.06, 12), px, 0.03, z0 + 0.35, '#5a6068'); S(box(0.05, 1.3, 0.05), px, 0.7, z0 + 0.35, '#9aa0a5'); coll(px, z0 + 0.35, 0.24, 0.24);
    S(cyl(0.07, 0.055, 0.9, 10).rotateZ(Math.PI / 2), px, 1.4, z0 + 0.35, '#f4f6f8'); S(box(0.22, 0.02, 0.62), px + 0.02, 1.38, z0 + 0.35, '#e6eaee');
    S(box(0.16, 0.22, 0.02), px - s * 0.38, 1.5, z0 + 0.35, bc); S(box(0.1, 0.02, 0.26), px - s * 0.4, 1.42, z0 + 0.35, '#e6eaee');
  } else if (kind === 'machine') {   // 電機機械：黃色工字鋼門框、牆上的大齒輪、橘色機械手臂
    door(2.3, '#3b4148', 0.14, '#c6d0d8');
    for (const k of [-1, 1]) { const x = k * (dw / 2 + 0.32); S(box(0.24, 2.6, 0.04), x, 1.3, z0 + 0.26, '#e0a526'); S(box(0.24, 2.6, 0.04), x, 1.3, z0 + 0.04, '#e0a526'); S(box(0.04, 2.6, 0.22), x, 1.3, z0 + 0.15, '#e0a526'); }
    S(box(dw + 0.88, 0.24, 0.28), 0, 2.48, z0 + 0.15, '#e0a526');
    const gx = s * (dw / 2 + 0.98), gy = 1.6; S(cyl(0.36, 0.36, 0.08, 16).rotateX(Math.PI / 2), gx, gy, z0 + 0.08, '#8a9299'); S(cyl(0.12, 0.12, 0.12, 12).rotateX(Math.PI / 2), gx, gy, z0 + 0.1, '#5d646b');
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; S(box(0.14, 0.12, 0.08).rotateZ(a), gx + Math.cos(a) * 0.41, gy + Math.sin(a) * 0.41, z0 + 0.08, '#8a9299'); }
    const rx = -s * sx2, d = -s, t1 = 0.3 * d, t2 = -1.1 * d, j = [rx - Math.sin(t1) * 0.8, 0.25 + Math.cos(t1) * 0.8], e = [j[0] - Math.sin(t2) * 0.6, j[1] + Math.cos(t2) * 0.6];
    S(cyl(0.22, 0.26, 0.25, 12), rx, 0.125, z0 + 0.35, '#3b4148'); coll(rx, z0 + 0.35, 0.28, 0.28);
    S(box(0.14, 0.8, 0.14).rotateZ(t1), rx - Math.sin(t1) * 0.4, 0.25 + Math.cos(t1) * 0.4, z0 + 0.35, '#e8761e'); S(ball(0.11), j[0], j[1], z0 + 0.35, '#3b4148');
    S(box(0.11, 0.6, 0.11).rotateZ(t2), (j[0] + e[0]) / 2, (j[1] + e[1]) / 2, z0 + 0.35, '#e8761e'); S(box(0.16, 0.08, 0.16), e[0], e[1], z0 + 0.35, '#3b4148');
  } else if (['chem', 'fuel', 'cement', 'steel', 'glassworks', 'cable'].includes(kind)) {   // 傳產：鋼構門框 (下面斑馬紋)，兩旁擺各自的產品
    steelFrame(2.5); const ax = s * (sx2 + 0.1), bx = -s * (sx2 + 0.1), zc = z0 + 0.34;
    if (kind === 'chem' || kind === 'fuel') {   // 塑膠、石化：化學桶
      for (const [k, col] of [[-0.27, '#1f5fa8'], [0.27, '#e67e22']]) { S(cyl(0.25, 0.25, 0.82, 14), ax + k, 0.41, zc, col); for (const y of [0.27, 0.55]) S(cyl(0.257, 0.257, 0.03, 14), ax + k, y, zc, shadeHex(col, 0.7)); }
      coll(ax, zc, 0.52, 0.26);
      if (kind === 'chem') { for (let i = 0; i < 5; i++) S(cyl(0.08, 0.08, 0.9, 10).rotateZ(Math.PI / 2), bx, 0.1 + (i > 2 ? 0.16 : 0), z0 + 0.2 + (i % 3) * 0.17 + (i > 2 ? 0.08 : 0), '#d9dde0'); S(box(0.95, 0.04, 0.6), bx, 0.02, zc, '#5d646b'); }
      else { S(box(0.55, 1.5, 0.4), bx, 0.75, zc, '#e8ecef'); S(box(0.56, 0.14, 0.41), bx, 1.42, zc, br || '#c62828'); G(box(0.4, 0.22, 0.01), bx, 1.1, zc + 0.205, '#5fd08a'); S(box(0.08, 0.3, 0.1), bx + 0.18, 0.7, zc + 0.24, '#1d1f22'); coll(bx, zc, 0.28, 0.21); }
    } else if (kind === 'cement') {   // 水泥：棧板上的水泥袋、試體
      S(box(1.0, 0.12, 0.6), ax, 0.06, zc, '#b08a5a'); coll(ax, zc, 0.5, 0.3);
      for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) { const x = ax + (i - 0.5) * 0.46 + (l % 2) * 0.04, y = 0.18 + l * 0.14; S(box(0.44, 0.12, 0.56), x, y, zc, '#cfcabd'); S(box(0.445, 0.03, 0.565), x, y, zc, '#c0392b'); }
      S(box(0.5, 0.5, 0.5), bx, 0.25, zc, '#a9a59b'); S(cyl(0.16, 0.16, 0.36, 12), bx, 0.68, zc, '#b9b5aa'); coll(bx, zc, 0.26, 0.26);
    } else if (kind === 'steel') {   // 鋼鐵：工字鋼、鋼捲
      for (let l = 0; l < 2; l++) for (const z of [z0 + 0.2, z0 + 0.46]) { const y = 0.03 + l * 0.2; S(box(1.0, 0.025, 0.18), ax, y + 0.012, z, '#7d868e'); S(box(1.0, 0.025, 0.18), ax, y + 0.175, z, '#7d868e'); S(box(1.0, 0.15, 0.025), ax, y + 0.094, z, '#6c757c'); }
      coll(ax, zc, 0.5, 0.3);
      S(box(0.5, 0.1, 0.6), bx, 0.05, zc, '#5d646b'); S(cyl(0.38, 0.38, 0.42, 18).rotateZ(Math.PI / 2), bx, 0.48, zc, '#9aa3aa'); S(cyl(0.15, 0.15, 0.43, 12).rotateZ(Math.PI / 2), bx, 0.48, zc, '#4b5258'); coll(bx, zc, 0.25, 0.38);
    } else if (kind === 'glassworks') {   // 玻璃：A 字架上的玻璃板、陶瓷花瓶
      S(box(0.95, 0.08, 0.5), ax, 0.04, zc, '#5d646b'); for (const k of [-0.42, 0.42]) S(box(0.05, 1.45, 0.05).rotateX(-0.14), ax + k, 0.76, z0 + 0.22, '#5d646b');
      for (let i = 0; i < 3; i++) T(box(0.8, 1.3, 0.02).rotateX(-0.12), ax, 0.74, z0 + 0.26 + i * 0.07, '#bfe0ea'); coll(ax, zc, 0.48, 0.25);
      S(cyl(0.2, 0.22, 0.5, 12), bx, 0.25, zc, '#d9d2c3'); S(cyl(0.12, 0.18, 0.42, 12), bx, 0.71, zc, '#2f6fa8'); S(ball(0.16), bx, 0.98, zc, '#2f6fa8'); coll(bx, zc, 0.22, 0.22);
    } else {   // 電纜：電纜盤、牆上掛的電線
      for (const k of [-0.24, 0.24]) S(cyl(0.38, 0.38, 0.05, 18).rotateZ(Math.PI / 2), ax + k, 0.38, z0 + 0.36, '#a0703f');
      S(cyl(0.28, 0.28, 0.43, 16).rotateZ(Math.PI / 2), ax, 0.38, z0 + 0.36, '#22252a'); coll(ax, z0 + 0.36, 0.28, 0.38);
      ['#c0392b', '#1d1f22', '#2f6fd6'].forEach((col, i) => { S(torus(0.17, 0.04, Math.PI * 2, 14), bx - 0.4 + i * 0.4, 1.45, z0 + 0.08, col); S(box(0.04, 0.12, 0.08), bx - 0.4 + i * 0.4, 1.66, z0 + 0.05, '#9aa0a5'); });
    }
  } else if (kind === 'auto') {   // 汽車：鍍鉻框的寬大玻璃門、充電樁、輪胎展示
    door(2.5, '#c9ced3', 0.1, '#d2e2ec', '#5d646b', dw + 0.8); const ex = s * (sx2 + 0.5);
    S(box(0.4, 1.4, 0.28), ex, 0.7, z0 + 0.3, '#f2f4f6'); G(box(0.06, 1.1, 0.01), ex - 0.12, 0.75, z0 + 0.445, '#39d98a'); G(box(0.2, 0.14, 0.01), ex + 0.06, 1.15, z0 + 0.445, '#4fb3ff');
    S(torus(0.12, 0.025, Math.PI * 2, 10).rotateY(Math.PI / 2), ex + s * 0.24, 0.9, z0 + 0.3, '#1d1f22'); coll(ex, z0 + 0.3, 0.22, 0.16);
    const tx = -s * (sx2 + 0.5); for (let i = 0; i < 3; i++) { S(cyl(0.32, 0.32, 0.22, 16), tx, 0.11 + i * 0.23, z0 + 0.36, '#1d1f22'); S(cyl(0.18, 0.18, 0.23, 12), tx, 0.11 + i * 0.23, z0 + 0.36, '#9aa0a5'); }
    coll(tx, z0 + 0.36, 0.32, 0.32);
  } else if (kind === 'food') {   // 食品：整面條紋雨棚 (前緣波浪)、玻璃櫃裡的食物、菜單燈箱
    door(2.4, '#7a4b2a', 0.14, '#f2dcb0'); const aw = w - 0.6, n = Math.max(6, Math.round(aw / 0.5)), sw = aw / n, bc = br || '#c62828';
    for (let i = 0; i < n; i++) { const x = -aw / 2 + (i + 0.5) * sw, col = i % 2 ? '#ffffff' : bc; S(box(sw, 0.05, 1.0).rotateX(0.35), x, 3.4, z0 + 0.47, col); S(box(sw * 0.9, 0.12, 0.02), x, 3.17, z0 + 0.95, col); }
    const kx = s * (dw / 2 + 0.6); S(box(0.9, 0.85, 0.5), kx, 0.425, z0 + 0.3, '#a0703f'); T(box(0.86, 0.3, 0.46), kx, 1.0, z0 + 0.3, '#d9eef5'); coll(kx, z0 + 0.3, 0.45, 0.25);
    for (let i = 0; i < 6; i++) S(ball(0.07), kx - 0.3 + (i % 3) * 0.3, 0.92, z0 + 0.2 + Math.floor(i / 3) * 0.2, ['#e0b060', '#c98a3e', '#e8452c', '#7bc043', '#f7dc3b', '#a8652a'][i]);
    const mx = -s * sx; S(box(0.7, 0.9, 0.05), mx, 1.6, z0 + 0.03, '#2f3a33'); for (let i = 0; i < 4; i++) G(box(0.48 - (i % 2) * 0.12, 0.05, 0.01), mx - 0.04, 1.85 - i * 0.15, z0 + 0.06, '#f2efe3');
  } else if (kind === 'cvs') {   // 便利商店：自動門、整面的三色線條、傘架、冰櫃
    door(2.5, '#e8ecef', 0.1, '#d6e6ee', '#9aa0a5'); ['#ef7d00', '#00a650', '#e60012'].forEach((col, i) => S(box(w - 0.3, 0.07, 0.04), 0, 3.3 + i * 0.08, z0 + 0.04, col));
    const ux = s * sx; S(cyl(0.16, 0.16, 0.55, 10), ux, 0.275, z0 + 0.35, '#5d646b'); for (let i = 0; i < 3; i++) S(box(0.04, 0.3, 0.04), ux - 0.06 + i * 0.06, 0.7, z0 + 0.35, ['#c0392b', '#2f6fd6', '#1d1f22'][i]); coll(ux, z0 + 0.35, 0.18, 0.18);
    const ix = -s * (sx2 + 0.1); S(box(0.8, 0.75, 0.5), ix, 0.375, z0 + 0.32, '#f4f6f7'); S(box(0.82, 0.06, 0.52), ix, 0.78, z0 + 0.32, '#2f6fd6'); coll(ix, z0 + 0.32, 0.4, 0.26);
  } else if (kind === 'bio') {   // 生技醫療：白色粗門框、白色雨棚、綠十字燈箱、香草花台
    door(2.5, '#f4f6f5', 0.24, '#d6eee2'); S(box(dw + 1.0, 0.08, 0.8), 0, 3.36, z0 + 0.4, '#f7f9f8'); G(box(dw + 1.0, 0.03, 0.03), 0, 3.31, z0 + 0.8, '#2bd37a');
    const gx = s * sx2; S(box(0.66, 0.66, 0.06), gx, 1.75, z0 + 0.03, '#ffffff'); G(box(0.5, 0.16, 0.02), gx, 1.75, z0 + 0.07, '#2bd37a'); G(box(0.16, 0.5, 0.02), gx, 1.75, z0 + 0.07, '#2bd37a');
    const px = -s * sx2; S(box(0.8, 0.45, 0.4), px, 0.225, z0 + 0.3, '#e8e4dc'); coll(px, z0 + 0.3, 0.4, 0.2);
    for (let i = 0; i < 3; i++) S(new THREE.IcosahedronGeometry(0.2, 0), px - 0.25 + i * 0.25, 0.58, z0 + 0.3, ['#4f8f45', '#3f7d3a', '#5f9f50'][i]);
  } else if (kind === 'textile') {   // 紡織：黑框精品門 (金色把手)、穿洋裝的模特兒、布捲架
    door(2.5, '#1d1d1f', 0.12, '#cfd6dc', '#c9a24a'); const mx = s * sx2, dc = br || pick(['#8e2a4a', '#2f6f8f', '#c9652f'], h0 >>> 7);
    S(cyl(0.18, 0.2, 0.04, 12), mx, 0.02, z0 + 0.35, '#2b2b2e'); S(cyl(0.02, 0.02, 0.5, 6), mx, 0.29, z0 + 0.35, '#9aa0a5'); S(cyl(0.12, 0.3, 0.55, 12), mx, 0.8, z0 + 0.35, dc);
    S(cyl(0.15, 0.12, 0.5, 10), mx, 1.3, z0 + 0.35, dc); S(cyl(0.04, 0.05, 0.1, 6), mx, 1.6, z0 + 0.35, '#e8e2d8'); S(ball(0.11), mx, 1.75, z0 + 0.35, '#e8e2d8'); coll(mx, z0 + 0.35, 0.3, 0.3);
    const fx = -s * sx2; S(box(0.9, 0.05, 0.05), fx, 1.5, z0 + 0.12, '#9aa0a5'); for (const k of [-0.45, 0.45]) S(box(0.04, 1.5, 0.04), fx + k, 0.75, z0 + 0.12, '#9aa0a5');
    for (let i = 0; i < 5; i++) S(cyl(0.085, 0.085, 1.3, 8).rotateX(-0.14), fx - 0.36 + i * 0.18, 0.7, z0 + 0.25, ['#c0392b', '#f2b632', '#2f6fd6', '#5fd08a', '#9b59b6'][i]);
  } else {   // 其他 (租賃)：花崗岩牆面的大門、銅牌、兩盆灌木
    door(2.5, '#2b2d31', 0.22, '#b9c6d0', '#c9a24a');
    for (const k of [-1, 1]) { S(box(0.7, 2.6, 0.05), k * (dw / 2 + 0.57), 1.3, z0 + 0.025, '#3a3c41'); S(box(0.5, 0.6, 0.5), k * (dw / 2 + 0.6), 0.3, z0 + 0.36, '#2b2d31'); S(new THREE.IcosahedronGeometry(0.34, 0), k * (dw / 2 + 0.6), 0.92, z0 + 0.36, '#3f7d3a'); coll(k * (dw / 2 + 0.6), z0 + 0.36, 0.26, 0.26); }
    S(box(0.36, 0.24, 0.02), s * (dw / 2 + 0.57), 1.55, z0 + 0.06, '#c9a24a');
  }
  return kind;
}

/* 公司的招牌：一樓招牌 (樣式、寬度、高度、左右位置)、直式招牌 / 吊牌 / 落地立牌、大店的屋頂招牌 (燈箱、立體字、看板架) */
function storeSigns(c, w, H, h0, det, detL) {
  const kind = doorKind(c), r = rng(h0 ^ 0x6c8e9cf5), bg = BRAND[c.code] || pick(SIGN_PAL[kind] || SIGN_PAL.office, h0 >>> 5), st = pick(SIGN_ST[kind] || ['panel'], h0 >>> 6);
  const S = (geo, x, y, z, col) => sfAdd('solid', c, geo, x, y, z, col), box = (a, b, d) => new THREE.BoxGeometry(a, b, d);
  const alpha = st === 'channel' || st === 'capsule', lm = (t, o = {}) => new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.2, ...o });
  // 一樓招牌：高度 0.8 到 1.1 公尺 (都在 3.6 到 4.7 公尺之間，不壓到樓上的鐵窗)，有的整面、有的只占一部分並靠左或靠右
  const fh = pick([0.8, 0.95, 1.1], Math.floor(r() * 3)), full = !alpha && r() < 0.6;
  const fw = full ? w - 0.5 : Math.min(w - 0.5, Math.max(4, w * (0.58 + r() * 0.22))), fx = full ? 0 : pick([-1, 0, 0, 1], Math.floor(r() * 4)) * (w - 0.5 - fw) / 2;
  const fasM = lm(signTex(st, c, bg, fw, fh, h0), alpha ? { alphaTest: 0.5 } : {});
  const fas = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), fasM); fas.position.set(fx, 4.15, alpha ? 0.12 : 0.2); det.add(fas);
  if (st === 'channel') S(box(fw * 0.9, 0.16, 0.08), fx, 4.15, 0.05, '#4a4f55');   // 立體字後面的線槽
  else if (!alpha) S(box(fw + 0.12, fh + 0.12, 0.16), fx, 4.15, 0.09, SIGN_FRAME[st] || '#2b2f35');   // 燈箱的外框
  // 直式招牌：大多是整條直立的，有的是方形吊牌，有的是騎樓柱子旁的落地立牌
  const hS = Math.min(H - 5.6, 8.5), side = h0 % 2 ? 1 : -1, vt = c.tier === 'xl' ? 'tall' : pick(['tall', 'tall', 'tall', 'blade', 'blade', 'pylon'], Math.floor(r() * 6));
  let vs = null;
  if (vt === 'blade') {
    const t = bladeTex(c, bg, st, h0), geo = box(0.14, 1.3, 1.3), uv = geo.attributes.uv; for (let i = 8; i < 24; i++) uv.setXY(i, 0.02, 0.5);
    vs = new THREE.Mesh(geo, lm(t)); vs.position.set((w / 2 - 0.6) * side, 5.65, 0.85); detL.add(vs);
    S(box(0.06, 0.06, 1.55), (w / 2 - 0.6) * side, 6.36, 0.78, '#3b4148'); for (const z of [0.4, 1.3]) S(box(0.03, 0.08, 0.03), (w / 2 - 0.6) * side, 6.3, z, '#3b4148');
  } else if (vt === 'pylon') {
    const x = side * (w / 2 - 1.05), t = vsignTex2(c, bg, st, 2.4, 0.7, h0), geo = box(0.3, 2.4, 0.7), uv = geo.attributes.uv; for (let i = 8; i < 24; i++) uv.setXY(i, 0.03, 0.5);
    vs = new THREE.Mesh(geo, lm(t)); vs.position.set(x, 1.3, -0.35); det.add(vs); S(box(0.42, 0.1, 0.82), x, 0.05, -0.35, '#3b4148');
    sfColl(c, x - 0.22, -0.78, x + 0.22, 0.08);
  } else if (hS >= 2.4) {
    const geo = box(0.22, hS, 1.3), uv = geo.attributes.uv; for (let i = 8; i < 24; i++) uv.setXY(i, 0.03, 0.5);
    vs = new THREE.Mesh(geo, lm(vsignTex2(c, bg, st, hS, 1.3, h0))); vs.position.set((w / 2 - 0.6) * side, 4.9 + hS / 2, 0.72); detL.add(vs);
  }
  // 屋頂招牌 (前 10 大)：燈箱、只有立體字站在鋼架上、或是高腳看板
  let roof = null;
  if (c.tier === 'xl' || c.tier === 'l') {
    const rt = pick(c.tier === 'xl' ? ['frame', 'letters'] : ['frame', 'letters', 'board'], h0 >>> 13), pw = Math.min(w * 0.8, 16);
    if (rt === 'letters') {
      const ph = pw * 0.24; roof = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), lm(signTex('channel', c, bg, pw, ph, h0), { alphaTest: 0.5, side: THREE.DoubleSide, emissiveIntensity: 0.3 }));
      roof.position.set(0, H + 0.55 + ph / 2, -1.6); S(box(pw * 0.94, 0.12, 0.12), 0, H + 0.55, -1.66, '#5d646b');
      for (let i = 0; i < 5; i++) S(box(0.1, 0.55, 0.1), (i / 4 - 0.5) * pw * 0.88, H + 0.275, -1.7, '#5d646b');
    } else if (rt === 'board') {
      const ph = pw * 0.3, tst = st === 'split' || st === 'led' ? st : 'led'; roof = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), lm(signTex(tst, c, bg, pw, ph, h0), { side: THREE.DoubleSide, emissiveIntensity: 0.3 }));
      roof.position.set(0, H + 1.7 + ph / 2, -2.2); S(box(pw + 0.2, ph + 0.2, 0.14), 0, H + 1.7 + ph / 2, -2.3, '#2b2f35');
      for (const k of [-0.32, 0.32]) { S(box(0.22, 1.75, 0.22), k * pw, H + 0.875, -2.4, '#5d646b'); S(box(0.06, 1.9, 0.06).rotateZ(0.6 * Math.sign(k)), k * pw - Math.sign(k) * 0.5, H + 0.85, -2.4, '#5d646b'); }
    } else {
      const ph = pw * 112 / 512, tst = ['panel', 'led', 'stone', 'neon', 'split'].includes(st) ? st : 'panel';
      roof = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), lm(signTex(tst, c, bg, pw, ph, h0), { side: THREE.DoubleSide, emissiveIntensity: 0.3 }));
      roof.position.set(0, H + 0.7 + ph / 2, -1.6); for (const sx of [-pw * 0.35, pw * 0.35]) S(box(0.18, 0.9, 0.18), sx, H + 0.45, -1.7, '#8c9399');
    }
    detL.add(roof);
  }
  c.signStyle = st; c.signV = vs ? vt : 'none'; c.signRoof = roof ? 'y' : '';
  return { fas, fasM, vs, roof };
}
