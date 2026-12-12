
/* ---------------- 新建築與天際線 (2026-12-12)：福德宮、都會金融中心、工地與塔吊、背景樓的屋頂 ----------------
   都是虛構的建築，沒有任何真實的機構名稱或標誌。每格更新只有 extrasUpdate (塔吊轉動、警示燈閃、香煙、筊杯) */
const EXTRA = { blink: [], night: [], smoke: [], crane: null, jiao: null, sign: null };
// 頂點上色的方塊 (合成一個網格用)
function vbox(list, w, h, d, x, y, z, hex, ry = 0, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); list.push(vcolGeo(g, hex)); }
function vcyl(list, rt, rb, h, x, y, z, hex, seg = 12) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); list.push(vcolGeo(g, hex)); }
function vmesh(list, mat = VCOL) { if (!list.length) return null; const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; return m; }
// 晚上會亮的材質：[材質, 白天的發光強度, 晚上的發光強度]
function nightMat(mat, d, n) { EXTRA.night.push([mat, d, n]); return mat; }
// 香煙 (很淡的煙往上飄、慢慢散開)：位置在 shader 裡算，每格只更新時間
function smokePoints(n, x, y, z, { spread = 0.15, rise = 3.2, speed = 0.18, size = 1, color = 0xdedede, alpha = 0.5 } = {}) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n), r = rng(hashStr('smoke' + x + z));
  for (let i = 0; i < n; i++) { pos[i * 3] = x + (r() - 0.5) * spread; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + (r() - 0.5) * spread; seed[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, scale: { value: 400 }, color: { value: new THREE.Color(color) }, rise: { value: rise }, speed: { value: speed }, size: { value: size }, alpha: { value: alpha } },
    vertexShader: `attribute float seed; uniform float t, scale, rise, speed, size; varying float vA;
      void main() { float life = fract(t * speed + seed); vec3 p = position; p.y += life * rise; p.x += sin(seed * 40.0 + t * 0.9 + life * 4.0) * 0.3 * life * size; p.z += cos(seed * 23.0 + t * 0.7) * 0.25 * life * size;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (0.25 + 0.9 * life) * size * scale / max(0.5, -mv.z); vA = sin(3.14159 * life) * (1.0 - 0.6 * life); }`,
    fragmentShader: `uniform vec3 color; uniform float alpha; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(color, vA * alpha * smoothstep(0.5, 0.05, d)); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; city.add(pts); EXTRA.smoke.push({ m, x, z }); return pts;
}
// 文字貼圖 (匾額、招牌)
function textTex(w, h, text, { bg = '#1b1b1b', fg = '#f2c14e', border = '#c9962b', font = 900, vertical = false } = {}) {
  const cv = mkCanvas(w, h), g = cv.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = border; g.lineWidth = Math.max(4, h * 0.08); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vertical) { const n = text.length, fs = Math.min(w * 0.7, h * 0.85 / n); g.font = `${font} ${fs}px ${FONT}`; [...text].forEach((ch, i) => g.fillText(ch, w / 2, h / 2 + (i - (n - 1) / 2) * fs * 1.05)); }
  else { const fs = Math.min(h * 0.62, w * 0.85 / text.length); g.font = `${font} ${fs}px ${FONT}`; g.fillText(text, w / 2, h / 2 + fs * 0.04); }
  return canvasTex(cv);
}

/* ---------- 福德宮 (土地公廟) ---------- */
// 燕尾脊廟頂的一面斜屋頂：中間微微凹 (靠屋脊比較陡)，四個角往上翹。u 沿著面寬，v 從屋簷到屋脊
function roofSlope(W, zE, zR, yE, yR, up, tex) {
  const g = new THREE.PlaneGeometry(1, 1, 18, 6), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, e = Math.pow(Math.abs(u - 0.5) * 2, 4);
    p.setXYZ(i, (u - 0.5) * W * (1 + 0.03 * (1 - v)), yE + (yR - yE) * Math.pow(v, 1.5) + up * e * (1 - v) * (1 - v) + up * 0.35 * e * v, zE + (zR - zE) * v);
    uv.setXY(i, u * W / 0.42, v * Math.abs(zR - zE) / 1.2);
  }
  g.computeVertexNormals(); return new THREE.Mesh(g, tex);
}
const ROOF_TILE = (() => {   // 琉璃筒瓦：一條一條從屋簷到屋脊的瓦壟，屋簷有一排瓦當
  const cv = mkCanvas(32, 64), g = cv.getContext('2d'); g.fillStyle = '#b5481f'; g.fillRect(0, 0, 32, 64);
  const gr = g.createLinearGradient(0, 0, 32, 0); gr.addColorStop(0, '#9a3a17'); gr.addColorStop(0.35, '#e0763c'); gr.addColorStop(0.6, '#cf6230'); gr.addColorStop(1, '#8f3414'); g.fillStyle = gr; g.fillRect(4, 0, 24, 64);
  g.fillStyle = 'rgba(70,25,10,.35)'; for (let y = 0; y < 64; y += 16) g.fillRect(4, y, 24, 2);
  return canvasTex(cv, { rep: true });
})();
const TEMPLE_FRONT = (w, h) => {   // 正面：紅牆、石材牆裙、中間兩扇門 (門釘、彩繪門神用色塊表示)、兩邊的竹節窗
  const S = 64, cv = mkCanvas(Math.round(w * S), Math.round(h * S)), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.fillStyle = '#a8322a'; g.fillRect(0, 0, W, H); speckle(g, W, H, 900, ['#9c2d25', '#b23a30', '#a02f27'], 5, 2);
  g.fillStyle = '#8f8b84'; g.fillRect(0, H - 0.9 * S, W, 0.9 * S); g.fillStyle = '#7a766f'; for (let x = 0; x < W; x += 0.8 * S) g.fillRect(x, H - 0.9 * S, 2, 0.9 * S); g.fillRect(0, H - 0.9 * S, W, 3);
  const dw = 2.3 * S, dh = 3.0 * S, dx = (W - dw) / 2, dy = H - 0.9 * S - dh + 0.35 * S;
  g.fillStyle = '#c9962b'; g.fillRect(dx - 10, dy - 10, dw + 20, dh + 10);
  for (const k of [0, 1]) {
    const x = dx + k * dw / 2; g.fillStyle = '#7d1d17'; g.fillRect(x + 3, dy, dw / 2 - 6, dh);
    g.fillStyle = '#2f5d8a'; g.fillRect(x + 14, dy + 18, dw / 2 - 28, dh * 0.62);   // 門神 (色塊)
    g.fillStyle = '#e8c27a'; g.beginPath(); g.arc(x + dw / 4, dy + 46, 14, 0, 7); g.fill(); g.fillStyle = '#c0392b'; g.fillRect(x + dw / 4 - 16, dy + 64, 32, 44); g.fillStyle = '#2e7d4f'; g.fillRect(x + dw / 4 - 20, dy + 108, 40, 34);
    g.fillStyle = '#e2b54a'; for (let yy = dy + dh * 0.72; yy < dy + dh - 8; yy += 12) for (let xx = x + 12; xx < x + dw / 2 - 8; xx += 12) { g.beginPath(); g.arc(xx, yy, 3, 0, 7); g.fill(); }   // 門釘
  }
  for (const sx of [0.18, 0.82]) {   // 竹節窗
    const cx = W * sx, ww = 0.9 * S, wh = 1.2 * S, y0 = dy + 0.3 * S; g.fillStyle = '#c9962b'; g.fillRect(cx - ww / 2 - 6, y0 - 6, ww + 12, wh + 12); g.fillStyle = '#2a2018'; g.fillRect(cx - ww / 2, y0, ww, wh);
    g.fillStyle = '#3f8a5a'; for (let x = cx - ww / 2 + 5; x < cx + ww / 2 - 3; x += 10) { g.fillRect(x, y0, 5, wh); g.fillStyle = '#2f6b45'; for (let y = y0 + 14; y < y0 + wh; y += 18) g.fillRect(x, y, 5, 2); g.fillStyle = '#3f8a5a'; }
  }
  g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, W, 0.35 * S); g.fillStyle = '#d6a43a'; for (let x = 6; x < W; x += 22) g.fillRect(x, 0.12 * S, 12, 0.1 * S);   // 樑上的彩繪
  return canvasTex(cv);
};
const LANTERN_TEX = (() => { const cv = mkCanvas(128, 64), g = cv.getContext('2d'); g.fillStyle = '#d62a1f'; g.fillRect(0, 0, 128, 64); g.fillStyle = 'rgba(120,10,5,.35)'; for (let x = 0; x < 128; x += 8) g.fillRect(x, 0, 2, 64); g.fillStyle = '#ffe9a8'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('福', 32, 34); g.fillText('德', 96, 34); return canvasTex(cv); })();
const TEMPLE_SPOT = { x: 0, z: 0, face: 0 };
if (TEMPLE) {
  const c = TEMPLE, w = c.w, A = L.arc, D = L.dep, g = new THREE.Group(); g.position.set(c.front[0], 0, c.front[1]); g.rotation.y = c.rotY; city.add(g);
  const P = [], hallF = -A - 1.5, hallB = -D + 0.25, base = 0.42, wallH = 4.1, yE = base + wallH, zc = (hallF + hallB) / 2;
  // 前埕 (石板地)、台基、台階
  const stone = new THREE.Mesh(planeUV(w - 0.1, A, (w - 0.1) / 1.6, A / 1.6), new THREE.MeshLambertMaterial({ map: STONE_TEX })); stone.rotation.x = -Math.PI / 2; stone.position.set(0, 0.075, -A / 2); stone.receiveShadow = true; g.add(stone);
  vbox(P, w - 0.2, base, D - A, 0, base / 2, -A - (D - A) / 2, '#bdb6a8');
  vbox(P, Math.min(3.4, w - 2), 0.2, 0.45, 0, 0.1, -A - 0.05, '#a9a294'); vbox(P, Math.min(3.4, w - 2), 0.12, 0.35, 0, 0.26, -A - 0.35, '#b3ac9e');
  // 牆 (側面與背面是紅磚)，正面是畫上去的門窗
  for (const sx of [-1, 1]) vbox(P, 0.3, wallH, hallF - hallB, sx * (w / 2 - 0.35), base + wallH / 2, zc, '#a63a2c');
  vbox(P, w - 0.4, wallH, 0.3, 0, base + wallH / 2, hallB + 0.15, '#a63a2c');
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.7, wallH), new THREE.MeshLambertMaterial({ map: TEMPLE_FRONT(w - 0.7, wallH) })); front.position.set(0, base + wallH / 2, hallF); g.add(front);
  // 前廊：兩根龍柱 (石柱) 加兩根邊柱、樑
  const colX = Math.min(w / 2 - 1.0, 2.6);
  for (const sx of [-1, 1]) { vcyl(P, 0.2, 0.24, wallH, sx * colX, base + wallH / 2, -A - 0.45, '#8f8c86', 10); vcyl(P, 0.34, 0.34, 0.3, sx * colX, base + 0.15, -A - 0.45, '#77736c', 10); vbox(P, 0.32, wallH, 0.32, sx * (w / 2 - 0.4), base + wallH / 2, -A - 0.45, '#a63a2c'); }
  // 龍柱上盤繞的龍 (綠色的螺旋)
  for (const sx of [-1, 1]) { const pts = []; for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 5, y = base + 0.4 + k / 40 * (wallH - 0.9); pts.push(new THREE.Vector3(sx * colX + Math.cos(a) * 0.27, y, -A - 0.45 + Math.sin(a) * 0.27)); } const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.07, 5); P.push(vcolGeo(tg, '#3d8a63')); }
  vbox(P, w - 0.5, 0.36, 0.36, 0, yE - 0.18, -A - 0.45, '#5a2a1c'); vbox(P, w - 0.5, 0.2, 1.1, 0, yE - 0.1, -A - 1.0, '#6b3322');
  // 屋頂：前面一段比較低的前廊屋頂，後面是正殿的燕尾脊屋頂
  const rM = new THREE.MeshLambertMaterial({ map: ROOF_TILE, side: THREE.DoubleSide });
  const yR = yE + 2.5, W2 = w + 0.9;
  { const rs = [roofSlope(W2, -A + 0.35, zc, yE + 0.55, yR, 0.7, rM), roofSlope(W2, hallB - 0.7, zc, yE + 0.55, yR, 0.7, rM), roofSlope(w - 0.1, -A + 0.55, -A - 1.35, yE - 0.05, yE + 0.75, 0.35, rM)].map(m => m.geometry);   // 三面屋頂合成一個網格
    const rm = new THREE.Mesh(mergeGeometries(rs), rM); rm.castShadow = true; rm.receiveShadow = true; g.add(rm); }
  const ridge = (span, y, z, lift, r) => {   // 屋脊：中間平、兩端往上翹成燕子的尾巴 (分叉)
    const h = span / 2, pts = [[-h - 0.5, y + lift], [-h + 0.4, y + lift * 0.22], [-h * 0.4, y + 0.04], [0, y], [h * 0.4, y + 0.04], [h - 0.4, y + lift * 0.22], [h + 0.5, y + lift]].map(([x, yy]) => new THREE.Vector3(x, yy, z));
    P.push(vcolGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 6), '#c4562b'));
    for (const sx of [-1, 1]) for (const dz of [-1, 1]) { const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * (h + 0.35), y + lift * 0.85, z), new THREE.Vector3(sx * (h + 0.75), y + lift * 1.25, z + dz * 0.12), new THREE.Vector3(sx * (h + 0.95), y + lift * 1.7, z + dz * 0.26)]); P.push(vcolGeo(new THREE.TubeGeometry(tail, 8, r * 0.6, 5), '#c4562b')); }
  };
  ridge(W2 - 0.4, yR + 0.1, zc, 1.1, 0.16); ridge(w - 0.6, yE + 0.8, -A - 1.35, 0.45, 0.09);
  // 屋脊上的剪黏：中間的寶珠 (紅色火焰珠) 與兩條龍
  vcyl(P, 0.1, 0.16, 0.35, 0, yR + 0.35, zc, '#c9962b', 8); { const s = new THREE.SphereGeometry(0.24, 12, 8); s.translate(0, yR + 0.72, zc); P.push(vcolGeo(s, '#d9342b')); }
  for (const sx of [-1, 1]) {
    const pts = [[2.0, 0.15], [1.5, 0.55], [1.0, 0.3], [0.62, 0.62]].map(([x, y]) => new THREE.Vector3(sx * x, yR + y, zc)); P.push(vcolGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.085, 5), '#2f8f6a'));
    vbox(P, 0.26, 0.2, 0.18, sx * 0.52, yR + 0.68, zc, '#e0b03a', 0, 0, sx * 0.4);
  }
  { const band = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 0.62, 0.3), new THREE.MeshLambertMaterial({ map: (() => { const cv = mkCanvas(256, 32), q = cv.getContext('2d'); q.fillStyle = '#2b6aa0'; q.fillRect(0, 0, 256, 32); const cs = ['#e0b03a', '#d9342b', '#3d9b6e', '#f2efe6', '#e57c2b']; for (let x = 6; x < 256; x += 16) { q.fillStyle = cs[(x >> 4) % 5]; q.beginPath(); q.arc(x, 16, 6, 0, 7); q.fill(); } return canvasTex(cv); })(), side: THREE.DoubleSide })); band.position.set(0, yR - 0.15, zc + 0.17); g.add(band); }
  // 匾額「福德宮」
  { const t = textTex(384, 128, '福德宮'), m = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 0.1), [MAT.dark, MAT.dark, MAT.dark, MAT.dark, new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.1 }), MAT.dark]); m.position.set(0, yE - 0.62, -A - 0.62); g.add(m); nightMat(m.material[4], 0.1, 0.55); }
  // 對聯 (柱子上的直條，只寫「福」「德」等通用字)
  for (const [sx, txt] of [[-1, '福而有德'], [1, '德以配天']]) { const t = textTex(48, 288, txt, { bg: '#c7302a', fg: '#ffe7a3', border: null, vertical: true }), m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 2.2), new THREE.MeshLambertMaterial({ map: t })); m.position.set(sx * (w / 2 - 0.4), base + 2.3, -A - 0.28); g.add(m); }
  // 燈籠：前廊下 2 個、屋簷下 2 個；晚上會亮
  const lm = nightMat(new THREE.MeshLambertMaterial({ map: LANTERN_TEX, emissiveMap: LANTERN_TEX, emissive: 0xffffff, emissiveIntensity: 0.15 }), 0.15, 1.35);
  const LG = [];
  for (const [lx, y, lz, s] of [[-colX * 0.55, yE - 1.05, -A - 0.95, 1], [colX * 0.55, yE - 1.05, -A - 0.95, 1], [-(w / 2 - 0.45), yE - 0.55, -A + 0.15, 0.8], [w / 2 - 0.45, yE - 0.55, -A + 0.15, 0.8]]) {
    const lg = new THREE.SphereGeometry(0.3 * s, 14, 10); lg.scale(1, 1.25, 1); lg.translate(lx, y, lz); LG.push(lg);
    vcyl(P, 0.13 * s, 0.13 * s, 0.08, lx, y + 0.38 * s, lz, '#2b2b2b', 8); vcyl(P, 0.13 * s, 0.13 * s, 0.08, lx, y - 0.38 * s, lz, '#2b2b2b', 8); vbox(P, 0.02, 0.4, 0.02, lx, y + 0.6 * s, lz, '#3a3a3a');
  }
  g.add(new THREE.Mesh(mergeGeometries(LG), lm));
  // 天公爐 (前埕中間)：石座、銅爐、三隻腳、兩個爐耳，插著香
  const bz = -A * 0.48;
  vbox(P, 0.95, 0.55, 0.95, 0, 0.3, bz, '#9c968b'); vcyl(P, 0.55, 0.42, 0.55, 0, 0.88, bz, '#8a6526', 16); vcyl(P, 0.6, 0.6, 0.07, 0, 1.17, bz, '#a37a30', 16);
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; vcyl(P, 0.07, 0.05, 0.22, Math.cos(a) * 0.36, 0.62, bz + Math.sin(a) * 0.36, '#6f5020', 6); }
  for (const sx of [-1, 1]) { const t = new THREE.TorusGeometry(0.14, 0.035, 6, 12); t.translate(sx * 0.6, 1.25, bz); P.push(vcolGeo(t, '#a37a30')); }
  for (let k = 0; k < 7; k++) vbox(P, 0.025, 0.55, 0.025, (k - 3) * 0.05, 1.45, bz + Math.sin(k * 1.7) * 0.06, '#9b2a1f', 0, (k - 3) * 0.05, 0);
  const tips = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.16), nightMat(new THREE.MeshLambertMaterial({ color: 0x331100, emissive: 0xff5a1e, emissiveIntensity: 1.2 }), 1.2, 2.2)); tips.position.set(0, 1.73, bz); g.add(tips);
  // 金爐 (燒金紙)：紅磚小塔、屋頂、煙囪，爐口晚上透出火光
  const fx = w / 2 - 0.75, fz = -A * 0.5;
  vbox(P, 0.9, 1.3, 0.9, fx, 0.65, fz, '#a8483a'); vbox(P, 1.15, 0.12, 1.15, fx, 1.36, fz, '#c4562b'); vcyl(P, 0.16, 0.2, 1.3, fx, 2.05, fz, '#8a3b30', 8); vcyl(P, 0.24, 0.24, 0.1, fx, 2.72, fz, '#c4562b', 8);
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), nightMat(new THREE.MeshLambertMaterial({ color: 0x220800, emissive: 0xff7a2a, emissiveIntensity: 0.6 }), 0.6, 2.4)); fire.position.set(fx, 0.62, fz + 0.46); g.add(fire);
  const m = vmesh(P); g.add(m); m.userData.noRay = true;
  g.updateMatrixWorld(true);
  const W_ = (lx, lz) => { const v = new THREE.Vector3(lx, 0, lz).applyMatrix4(g.matrixWorld); return [v.x, v.z]; };
  { const [x, z] = W_(0, bz); EXTRA.sm1 = smokePoints(36, x, 1.72, z, { spread: 0.25, rise: 3.4, speed: 0.16, size: 1.0, color: 0xe6e6e6, alpha: 0.45 }); EXTRA.burner = [x, z]; }
  { const [x, z] = W_(fx, fz); EXTRA.sm2 = smokePoints(22, x, 2.8, z, { spread: 0.15, rise: 4.5, speed: 0.12, size: 1.6, color: 0xbdbdbd, alpha: 0.32 }); }
  // 撞牆：正殿 (騎樓以內)、天公爐、金爐
  addColl(COLL, [worldOf(c, -w / 2, -A + 0.05), worldOf(c, w / 2, -D)]); addColl(COLLB, [worldOf(c, -w / 2, -A), worldOf(c, w / 2, -D)]);
  addColl(COLL, [worldOf(c, -0.55, bz - 0.55), worldOf(c, 0.55, bz + 0.55)]); addColl(COLL, [worldOf(c, fx - 0.5, fz - 0.5), worldOf(c, fx + 0.5, fz + 0.5)]);
  // 擲筊的位置：前埕靠人行道那一側，面向廟
  const [sx_, sz_] = W_(0, 0.35); Object.assign(TEMPLE_SPOT, { x: sx_, z: sz_, face: storeFace(c) });
  EXTRA.templeG = g; EXTRA.lod = [[g, c.pos[0], c.pos[1], 150], [EXTRA.sm1, c.pos[0], c.pos[1], 90], [EXTRA.sm2, c.pos[0], c.pos[1], 90]];
}

/* ---------- 擲筊、抽觀念籤 (籤詩是城市的趣味；解籤用 ETF 入門知識庫的摘要，不是算命，也不是投資建議) ---------- */
const TEMPLE_SIGNS = [
  ['wiki-what-is-etf', '一籃好股同擔挑', '交易所裡隨手交'], ['overlap', '兩籃看似各不同', '打開一看半相同'], ['wiki-expense-ratio', '費用默默淨值扣', '帳單不寄要看清'],
  ['wiki-premium-discount', '市價淨值常相隨', '偏離太多要留神'], ['dca', '定時定額慢慢行', '進場時點自然分'], ['wiki-compound-interest', '收益再投生收益', '時間才是好朋友'],
  ['wiki-dividend-and-total-return', '配息多少莫只看', '總報酬才看得全'], ['top10-limit', '十大只是冰山角', '全貌還在水面下'], ['wiki-tracking-error', '影子跟著指數走', '差距多少看誤差'],
  ['wiki-etf-risks', '籃子雖穩也有險', '折價流動要知曉'], ['split', '一拆為四價變低', '資產總額不改變'], ['wiki-ex-dividend', '除息先從淨值扣', '回到原價叫填息'],
  ['size-liquidity', '規模太小恐下市', '成交冷清難買賣'], ['no-advice', '此廟不報明牌事', '只解觀念與道理'], ['wiki-trading-costs', '買有手續賣有稅', '每回進出都有本'],
  ['market-cap-vs-high-dividend', '市值股息兩條路', '選股方法各不同'], ['wiki-index-tracking', '指數好比一張單', '照單買齊貼著走'], ['leveraged-inverse', '槓桿反向追單日', '天天重設要看懂'],
].map(([id, a, b], i) => ({ id, a, b, no: i + 1, d: (CITY.kb || []).find(k => k.id === id) })).filter(s => s.d);
const JIAO_MAT = [new THREE.MeshLambertMaterial({ color: 0xc8231b }), new THREE.MeshLambertMaterial({ color: 0xe25a3c })];
function jiaoMesh() {   // 筊杯：一面圓凸 (陰)、一面平 (陽)，半月形
  const g = new THREE.Group(), dome = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), JIAO_MAT[0]), flat = new THREE.Mesh(new THREE.CircleGeometry(1, 14), JIAO_MAT[1]);
  flat.rotation.x = Math.PI / 2; g.add(dome, flat); g.scale.set(0.16, 0.06, 0.07); g.traverse(o => { o.castShadow = true; }); city.add(g); g.visible = false; return g;
}
function nearTemple() { return !!TEMPLE && Math.hypot(ME.x - TEMPLE_SPOT.x, ME.z - TEMPLE_SPOT.z) < 2.3; }
function templeToss() {
  if (!TEMPLE || (EXTRA.jiao && EXTRA.jiao.t < 1.6)) return;
  if (ME.ride) setRide(false); if (ME.auto) cancelAuto();
  ME.face = TEMPLE_SPOT.face; if (ME.view === 'tp') ME.yaw = ME.face;
  const r = Math.random(), res = r < 0.5 ? 'holy' : r < 0.75 ? 'laugh' : 'yin';   // 聖筊 (一平一凸)、笑筊 (兩面都平)、陰筊 (兩面都凸)
  const ups = res === 'holy' ? [true, false] : res === 'laugh' ? [true, true] : [false, false];
  const J = EXTRA.jiao || (EXTRA.jiao = { m: [jiaoMesh(), jiaoMesh()] }); Object.assign(J, { t: 0, res, ups, x: ME.x, z: ME.z, f: ME.face, clack: [false, false], shown: false });
  J.m.forEach(m => { m.visible = true; });
  window.SFX?.bell?.(); closeTemple(); setNear(null, null);
}
function jiaoUpdate(dt) {
  const J = EXTRA.jiao; if (!J || J.t > 4) return; J.t += dt;
  J.m.forEach((m, k) => {
    const t = Math.max(0, J.t - k * 0.06), fl = Math.min(1, t / 0.8), sx = (k ? 0.28 : -0.22), d = 0.4 + fl * 1.05;
    const x = J.x + Math.sin(J.f) * d + Math.cos(J.f) * sx * fl, z = J.z + Math.cos(J.f) * d - Math.sin(J.f) * sx * fl;
    const y = fl < 1 ? 1.25 + 2.6 * fl - 3.4 * fl * fl : 0.09 + Math.max(0, Math.sin((t - 0.8) * 18) * 0.08 * Math.exp(-(t - 0.8) * 7));
    m.position.set(x, Math.max(0.09, y), z);
    if (fl < 1) m.rotation.set(t * 17 + k, J.f + t * 3, t * 9); else { m.rotation.set(J.ups[k] ? Math.PI : 0, J.f + (k ? 0.5 : -0.4), 0); if (!J.clack[k]) { J.clack[k] = true; window.SFX?.jiao?.(k ? 0.8 : 1); } }
  });
  if (J.t >= 1.15 && !J.shown) { J.shown = true; showTempleResult(J.res); }
  if (J.t > 3.9) J.m.forEach(m => { m.visible = false; });
}
function showTempleResult(res) {
  const el = document.getElementById('talk'); if (!el) return;
  closeCard(); if (typeof closeTalk === 'function' && TALK) closeTalk(); CHAT = { temple: true };
  let body, acts;
  const head = `<div class="th"><span class="av" style="background:#b3261e"></span><b>福德宮</b><span class="note">觀念籤</span></div>`;
  if (res !== 'holy') {
    body = res === 'laugh' ? '笑筊 (兩面都是平的)：土地公笑笑的，再擲一次看看。' : '陰筊 (兩面都是凸的)：土地公還在想，再擲一次看看。';
    acts = [['再擲一次', () => templeToss()], ['不抽了', closeTemple]];
  } else {
    const S = TEMPLE_SIGNS[Math.floor(Math.random() * TEMPLE_SIGNS.length)]; EXTRA.sign = S;
    const title = S.d.title.replace(/^什麼是\s*/, '');
    body = `聖筊！土地公答應了，抽到<b>第 ${S.no} 籤</b>：<div class="nq" style="font-size:1.05em;line-height:1.7;text-align:center"><b>${esc(S.a)}，<br>${esc(S.b)}。</b></div>解籤 (<b>${esc(title)}</b>)：${esc(S.d.summary)}`;
    acts = [['問 ETF 助理', () => { closeTemple(); ask(`什麼是${title}？`); }], ['再抽一支', () => templeToss()], ['謝謝土地公', closeTemple]];
    if (typeof GS !== 'undefined' && !GS.done.temple) { GS.done.temple = Date.now(); setTimeout(() => addCoins(10, '：在福德宮抽到第一支觀念籤'), 900); }
  }
  el.innerHTML = `${head}<div class="tb">${body}</div><div class="ta">${acts.map((a, j) => `<button type="button" class="${j === 0 ? 'primary' : 'icon-btn'}" data-a="${j}">${a[0]}</button>`).join('')}</div>
    <div class="note">觀念籤只是城市裡的趣味，不是算命，也不是投資建議；解籤的內容來自 ETF 入門知識庫。</div>`;
  el.hidden = false; el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => acts[+b.dataset.a][1]());
  const nr = document.getElementById('near'); if (nr) nr.hidden = true;
  window.SFX?.card?.();
}
function closeTemple() { if (CHAT && CHAT.temple) { CHAT = null; const el = document.getElementById('talk'); if (el) el.hidden = true; if (NEAR === '__temple') NEAR = null; } }   // NEAR 清掉：下一格重新顯示提示

/* ---------- 都會金融中心 (虛構的地標大樓)：八角形的樓身分四段往上縮，頂端是鋼構皇冠與天線，晚上皇冠和每段的燈帶會亮 ---------- */
{
  const T = TOWER, P = [], glass = nightMat(new THREE.MeshLambertMaterial({ map: FAC.glass.map, emissiveMap: FAC.glass.emi, emissive: 0xffe0a0, emissiveIntensity: 0.03, color: 0xa9c4dc }), 0.03, 0.45);
  const stone = new THREE.MeshLambertMaterial({ map: FAC.stone.map, emissiveMap: FAC.stone.emi, emissive: 0xffe0a0, emissiveIntensity: 0.03 }); nightMat(stone, 0.03, 0.4);
  const G = new THREE.Group(); G.position.set(T.x, 0, T.z); city.add(G);
  const pod = new THREE.Mesh(facadeBox(30, 14, 30), stone); pod.position.y = 7; G.add(pod);
  const oct = (rb, rt, h, y) => { const g = new THREE.CylinderGeometry(rt, rb, h, 8, 1, true); g.rotateY(Math.PI / 8); const uv = g.attributes.uv, per = 8 * 2 * rb * Math.sin(Math.PI / 8); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * per / 4, uv.getY(i) * h / 3.2); g.translate(0, y + h / 2, 0); return g; };
  const segs = [[13, 12, 64], [11, 10, 52], [9, 8, 42], [7.2, 6.4, 30]]; let y = 14; const ledges = [];
  for (const [rb, rt, h] of segs) { G.add(new THREE.Mesh(oct(rb, rt, h, y), glass)); y += h; const lg = new THREE.CylinderGeometry(rt + 0.6, rt + 0.6, 1.2, 8); lg.rotateY(Math.PI / 8); lg.translate(0, y + 0.6, 0); ledges.push(lg); y += 1.2; }
  G.add(new THREE.Mesh(mergeGeometries(ledges), MAT.white));
  // 每段頂端的燈帶與皇冠 (晚上會亮)
  const led = nightMat(new THREE.MeshLambertMaterial({ color: 0x9fb3c8, emissive: 0x7fd8ff, emissiveIntensity: 0 }), 0, 1.6);
  { let yy = 14; const rings = []; for (const [, rt, h] of segs) { yy += h; const r = new THREE.CylinderGeometry(rt + 0.62, rt + 0.62, 0.25, 8, 1, true); r.rotateY(Math.PI / 8); r.translate(0, yy + 0.3, 0); rings.push(r); yy += 1.2; } G.add(new THREE.Mesh(mergeGeometries(rings), led)); }
  const crownM = nightMat(new THREE.MeshLambertMaterial({ color: 0xb8c4cc, emissive: 0xfff0c8, emissiveIntensity: 0, side: THREE.DoubleSide, alphaTest: 0.5, map: (() => { const cv = mkCanvas(64, 64), q = cv.getContext('2d'); q.strokeStyle = '#fff'; q.lineWidth = 6; q.strokeRect(3, 3, 58, 58); q.beginPath(); q.moveTo(0, 0); q.lineTo(64, 64); q.moveTo(64, 0); q.lineTo(0, 64); q.stroke(); return canvasTex(cv, { rep: true }); })() }), 0, 1.2);
  { const g = new THREE.CylinderGeometry(2.4, 6.2, 18, 8, 1, true), uv = g.attributes.uv; g.rotateY(Math.PI / 8); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 6); g.translate(0, y + 9, 0); G.add(new THREE.Mesh(g, crownM)); }
  vcyl(P, 0.5, 0.9, 6, 0, y + 3, 0, '#9aa3aa', 8); vcyl(P, 0.12, 0.45, 34, 0, y + 18 + 17, 0, '#c8cdd2', 8);
  // 一樓入口雨遮、旗桿 (旗子只是色塊)
  vbox(P, 14, 0.5, 5, 0, 5.5, -17.5, '#5c6670'); for (const sx of [-6, 6]) vcyl(P, 0.18, 0.18, 5.4, sx, 2.7, -19.6, '#4a5258', 8);
  G.add(vmesh(P));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false })); tip.position.y = y + 52.4; G.add(tip); EXTRA.blink.push({ m: tip.material, ph: 0 });
  G.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  T.top = y + 52;
}

/* ---------- 工地：蓋到一半的大樓 (樓板、柱子、鋼筋、綠色安全網)、圍籬、會轉的塔吊 ---------- */
const LATTICE = (hex) => new THREE.MeshLambertMaterial({ color: hex, side: THREE.DoubleSide, alphaTest: 0.5, map: (() => { const cv = mkCanvas(64, 64), q = cv.getContext('2d'); q.strokeStyle = '#fff'; q.lineWidth = 7; q.strokeRect(3, 3, 58, 58); q.lineWidth = 4; q.beginPath(); q.moveTo(0, 64); q.lineTo(64, 0); q.stroke(); return canvasTex(cv, { rep: true }); })() });
function latticeBox(len, s, axis = 'y') {   // 四面都是桁架的方柱 (長邊沿著 axis)
  const parts = [];
  for (let k = 0; k < 4; k++) { const p = planeUV(s, len, 1, len / s); p.translate(0, 0, s / 2); p.rotateY(k * Math.PI / 2); parts.push(p); }
  const g = mergeGeometries(parts); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g;
}
{
  const S = SITE, cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2, P = [], r = rng(77);
  flatRect(S.x0, S.z0, S.x1, S.z1, 0.03, new THREE.MeshLambertMaterial({ color: 0x8a7556 }));
  // 圍籬：白色浪板加綠色條紋與「施工中 注意安全」
  const fenceT = (() => { const cv = mkCanvas(256, 64), q = cv.getContext('2d'); q.fillStyle = '#eef0ee'; q.fillRect(0, 0, 256, 64); q.fillStyle = 'rgba(0,0,0,.06)'; for (let x = 0; x < 256; x += 8) q.fillRect(x, 0, 3, 64); q.fillStyle = '#2e8b57'; q.fillRect(0, 48, 256, 10); q.fillStyle = '#1f6f45'; q.font = `900 22px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('施工中 注意安全', 128, 26); return canvasTex(cv, { rep: true }); })();
  const fm = new THREE.MeshLambertMaterial({ map: fenceT, side: THREE.DoubleSide }), fg = [];
  for (const [x0, z0, x1, z1] of [[S.x0, S.z0, S.x1, S.z0], [S.x0, S.z1, S.x1, S.z1], [S.x0, S.z0, S.x0, S.z1], [S.x1, S.z0, S.x1, S.z1]]) { const len = Math.hypot(x1 - x0, z1 - z0), p = planeUV(len, 2.4, len / 6, 1); p.rotateY(Math.atan2(-(z1 - z0), x1 - x0)); p.translate((x0 + x1) / 2, 1.2, (z0 + z1) / 2); fg.push(p); }
  city.add(new THREE.Mesh(mergeGeometries(fg), fm));
  // 主體：14 × 12 公尺，柱子 4 × 4，9 層樓板，最上面一層只有柱子與鋼筋
  const bw = 14, bd = 12, bx = cx + 1.5, bzz = cz + 1, FL = 3.3, NF = 9;
  for (let f = 1; f <= NF; f++) vbox(P, bw + 0.4, 0.3, bd + 0.4, bx, f * FL, bzz, f === NF ? '#9d9d98' : '#b5b3ad');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = bx - bw / 2 + i * bw / 3, z = bzz - bd / 2 + j * bd / 3; vbox(P, 0.55, NF * FL + 0.1, 0.55, x, (NF * FL + 0.1) / 2, z, '#a9a7a1'); for (let k = 0; k < 4; k++) vbox(P, 0.05, 1.6, 0.05, x + (k % 2 - 0.5) * 0.3, NF * FL + 0.9, z + ((k >> 1) - 0.5) * 0.3, '#6b4a3a'); }
  for (let f = 0; f < 4; f++) vbox(P, bw - 0.2, FL - 0.3, 0.25, bx, f * FL + FL / 2 + 0.15, bzz + bd / 2 - 0.2, '#c9c2b4');   // 下面幾層已經砌牆
  // 鷹架與綠色安全網 (兩面)
  const net = new THREE.MeshLambertMaterial({ color: 0x2f8a4a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const n1 = new THREE.Mesh(new THREE.PlaneGeometry(bw + 1.2, (NF - 1) * FL), net); n1.position.set(bx, (NF - 1) * FL / 2 + 0.3, bzz - bd / 2 - 0.9); city.add(n1);
  const n2 = new THREE.Mesh(new THREE.PlaneGeometry(bd + 1.2, (NF - 2) * FL), net); n2.rotation.y = Math.PI / 2; n2.position.set(bx + bw / 2 + 0.9, (NF - 2) * FL / 2 + 0.3, bzz); city.add(n2);
  // 工地裡的東西：材料堆、貨櫃屋辦公室、水泥預拌車
  for (let k = 0; k < 6; k++) vbox(P, 3 + r() * 1.5, 0.2, 0.25, S.x0 + 2.5, 0.15 + k * 0.22, S.z1 - 2.5 - (k % 3) * 0.3, '#7b5136');
  vbox(P, 5.5, 2.6, 2.4, S.x0 + 3.6, 1.3, S.z0 + 2.2, '#2c6fb7'); vbox(P, 5.5, 2.6, 2.4, S.x0 + 3.6, 3.9, S.z0 + 2.2, '#e8e8e2');
  vbox(P, 2.4, 2.2, 6.2, S.x1 - 2.4, 1.5, S.z1 - 4.5, '#e9e4d8'); { const dr = new THREE.CylinderGeometry(1.0, 1.25, 3.4, 12); dr.rotateX(Math.PI / 2 - 0.18); dr.translate(S.x1 - 2.4, 3.1, S.z1 - 5.4); P.push(vcolGeo(dr, '#e07b2b')); }
  const site = vmesh(P); city.add(site);
  // 塔吊：桁架塔身 50 公尺，上面是會轉的吊臂 (前臂 34 公尺、後臂 11 公尺加配重)、駕駛室、塔頂與拉桿，吊鉤吊著一捆鋼筋
  const yel = LATTICE(0xf0b323), H = 50, mx = S.x0 + 2.6, mz = cz + 5;
  const mast = new THREE.Mesh(latticeBox(H, 1.8), yel); mast.position.set(mx, H / 2, mz); city.add(mast);
  const top = new THREE.Group(); top.position.set(mx, H, mz); city.add(top);
  { const a = latticeBox(34, 1.3, 'x'); a.translate(17.5, 0.9, 0); const b2 = latticeBox(11, 1.3, 'x'); b2.translate(-5.5, 0.9, 0); top.add(new THREE.Mesh(mergeGeometries([a, b2]), yel)); }
  const tp = []; vbox(tp, 3.2, 2.8, 2.2, -10, 0.3, 0, '#9a9a96'); vbox(tp, 2.2, 2.0, 2.0, 0.6, -0.4, 1.8, '#f0b323'); vbox(tp, 1.6, 1.0, 1.9, 1.2, -0.2, 1.8, '#2b3b4a'); vbox(tp, 2.2, 0.6, 2.2, 0, 0, 0, '#d9a01c');
  { const a = new THREE.CylinderGeometry(0.12, 0.6, 7, 4); a.translate(0, 4.2, 0); tp.push(vcolGeo(a, '#f0b323')); }
  const tm = vmesh(tp); top.add(tm);
  const ties = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 7.6, 0), new THREE.Vector3(24, 1.5, 0), new THREE.Vector3(0, 7.6, 0), new THREE.Vector3(12, 1.5, 0), new THREE.Vector3(0, 7.6, 0), new THREE.Vector3(-10, 1.6, 0)]);
  top.add(new THREE.LineSegments(ties, new THREE.LineBasicMaterial({ color: 0x555555 })));
  const trolley = new THREE.Group(); top.add(trolley); const trM = []; vbox(trM, 1.2, 0.4, 1.4, 0, 0.1, 0, '#555a5e'); vbox(trM, 0.5, 0.6, 0.4, 0, -12.6, 0, '#e0a020');
  for (let k = 0; k < 5; k++) vbox(trM, 0.12, 0.12, 4.5, (k - 2) * 0.13, -13.6, 0, '#6b4a3a');
  trolley.add(vmesh(trM)); const cable = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.15, 0, 0), new THREE.Vector3(-0.15, -12.3, 0), new THREE.Vector3(0.15, 0, 0), new THREE.Vector3(0.15, -12.3, 0)]), new THREE.LineBasicMaterial({ color: 0x333333 })); trolley.add(cable);
  const red = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }); EXTRA.blink.push({ m: red, ph: 0.5 });
  for (const x of [34.5, -11]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), red); b.position.set(x, 1.8, 0); top.add(b); }
  { const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), red); b.position.set(0, 7.9, 0); top.add(b); }
  EXTRA.crane = { top, trolley, base: Math.atan2(cz - mz, bx - mx) }; (EXTRA.lod = EXTRA.lod || []).push([trolley, mx, mz, 160]);
  COLLB.push({ x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1 });
}

/* ---------- 背景樓的屋頂：不鏽鋼水塔、樓梯間、廣告看板、高樓的航空警示燈與停機坪 ---------- */
const ADS = [['都會鮮乳', '每天一杯', '#1f6fb5', '#ffffff'], ['好眠床墊', '睡個好覺', '#5b3f8c', '#ffe9a8'], ['珍珠奶茶', '手搖一杯', '#7a4a2a', '#fff3d6'], ['ETF 都會', '歡迎來逛街', '#d6302b', '#ffffff'], ['金榜補習班', '數學 英文', '#e08a1e', '#ffffff'], ['都會牙醫', '定期檢查', '#2b8a57', '#ffffff']];
const AD_TEX = (() => { const cv = mkCanvas(512, 128 * ADS.length), g = cv.getContext('2d'); ADS.forEach(([a, b, bg, fg], i) => { const y = i * 128; g.fillStyle = bg; g.fillRect(0, y, 512, 128); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, y + 100, 512, 28); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 58px ${FONT}`; g.fillText(a, 256, y + 50); g.font = `700 24px ${FONT}`; g.fillText(b, 256, y + 113); g.strokeStyle = '#2b2b2b'; g.lineWidth = 6; g.strokeRect(3, y + 3, 506, 122); }); return canvasTex(cv); })();
{
  const r = rng(1212), tanks = [], sheds = [], lights = [], ads = [], adFrames = [], pads = [];
  const nearRun = b => b.x0 > RR + SPUR.len + 40 && Math.min(Math.abs(b.z0 - RUN_Z), Math.abs(b.z1 - RUN_Z)) < 60;   // 機場東邊 (飛機起降路線附近) 不放東西
  for (const b of BGB) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, H = b.h;
    if (nearRun(b) || w < 6 || d < 6) continue;
    if (r() < 0.7) { const sw = 2.6 + r() * 1.4, sx = cx + (r() - 0.5) * (w - sw - 2), sz = cz + (r() - 0.5) * (d - sw - 2); instPush(sheds, sx, H + 1.3, sz, 0, [sw, 2.6, sw], pick(['#d9d4c8', '#c9c6be', '#e3ddd0', '#bfc3c4'], Math.floor(r() * 40))); }
    if (r() < 0.6 && H < 60) { const n = 1 + Math.floor(r() * 3), tx = cx + (r() - 0.5) * (w - 4), tz = cz + (r() - 0.5) * (d - 4); for (let k = 0; k < n; k++) { instPush(tanks, tx + k * 1.9, H + 1.75, tz, 0); instPush(sheds, tx + k * 1.9, H + 0.4, tz, 0, [1.9, 0.8, 1.9], '#8c9399'); } }
    if (H > 52) for (const [px, pz] of [[b.x0 + 0.6, b.z0 + 0.6], [b.x1 - 0.6, b.z1 - 0.6]]) lights.push({ x: px, y: H + 0.5, z: pz, ry: 0, s: [1, 1, 1] });
    if (H > 70 && w > 17 && d > 17 && r() < 0.5) pads.push([cx, H + 0.06, cz, Math.min(w, d) * 0.36]);
    if (H > 14 && H < 48 && !b.far && r() < 0.22 || (b.far && H < 60 && r() < 0.1)) {   // 廣告看板：面向城市中心
      const k = Math.floor(r() * ADS.length), ry = Math.atan2(-cx, -cz), aw = Math.min(10, Math.max(w, d) * 0.7), ah = aw * 0.3;
      const p = new THREE.PlaneGeometry(aw, ah), uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (ADS.length - 1 - k + uv.getY(i)) / ADS.length);
      p.rotateY(ry); p.translate(cx + Math.sin(ry) * 0.1, H + 2.4 + ah / 2, cz + Math.cos(ry) * 0.1); ads.push(p);
      const fb = new THREE.BoxGeometry(aw + 0.3, ah + 0.3, 0.25); fb.rotateY(ry); fb.translate(cx - Math.sin(ry) * 0.1, H + 2.4 + ah / 2, cz - Math.cos(ry) * 0.1); adFrames.push(vcolGeo(fb, '#4a4f55'));
      for (const s of [-0.35, 0.35]) { const pp = new THREE.BoxGeometry(0.25, 2.4, 0.25); pp.translate(cx + Math.cos(ry) * s * aw, H + 1.2, cz - Math.sin(ry) * s * aw); adFrames.push(vcolGeo(pp, '#4a4f55')); }
    }
  }
  const tankG = new THREE.CylinderGeometry(0.85, 0.85, 1.9, 14); buildInstanced(tankG, new THREE.MeshPhongMaterial({ color: 0xd9dde0, shininess: 70, specular: 0x777777 }), tanks, true);
  buildInstanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), sheds, true);
  const lm = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }); const li = buildInstanced(new THREE.SphereGeometry(0.4, 6, 4), lm, lights); if (li) { li.castShadow = false; EXTRA.blink.push({ m: lm, ph: 0.25 }); }
  if (ads.length) { const am = nightMat(new THREE.MeshLambertMaterial({ map: AD_TEX, emissiveMap: AD_TEX, emissive: 0xffffff, emissiveIntensity: 0.05 }), 0.05, 0.75); city.add(new THREE.Mesh(mergeGeometries(ads), am)); city.add(vmesh(adFrames)); }
  if (pads.length) {
    const padT = (() => { const cv = mkCanvas(128, 128), q = cv.getContext('2d'); q.fillStyle = '#4b5056'; q.fillRect(0, 0, 128, 128); q.strokeStyle = '#f2c230'; q.lineWidth = 7; q.beginPath(); q.arc(64, 64, 52, 0, 7); q.stroke(); q.fillStyle = '#ffffff'; q.font = `900 64px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('H', 64, 68); return canvasTex(cv); })();
    const pg = pads.map(([x, y, z, s]) => { const p = new THREE.PlaneGeometry(2 * s, 2 * s); p.rotateX(-Math.PI / 2); p.translate(x, y, z); return p; }); city.add(new THREE.Mesh(mergeGeometries(pg), new THREE.MeshLambertMaterial({ map: padT })));
  }
  EXTRA.counts = { tanks: tanks.length, sheds: sheds.length, lights: lights.length, ads: ads.length, pads: pads.length };
}

/* ---------- 每格更新 ---------- */
let extraNight = -1;
function extrasUpdate(dt, T) {
  if (Math.abs(NIGHT - extraNight) > 0.01) { extraNight = NIGHT; for (const [m, d, n] of EXTRA.night) m.emissiveIntensity = d + (n - d) * NIGHT; }
  const on = NIGHT > 0.3 ? 1 : 0.35;   // 航空警示燈：晚上比較亮，大約 1.5 秒閃一次
  for (const b of EXTRA.blink) { const k = ((T / 1.5 + b.ph) % 1) < 0.3 ? 1 : 0.12; b.m.color.setRGB(1.6 * k * on + 0.08, 0.12 * k * on, 0.06 * k * on); }
  if (EXTRA.lod && (EXTRA.lodT = (EXTRA.lodT || 0) + dt) > 0.3) { EXTRA.lodT = 0; const cp = camera.position; for (const [o, x, z, r] of EXTRA.lod) o.visible = Math.hypot(cp.x - x, cp.z - z) < r * (typeof PERF !== 'undefined' ? PERF.lod : 1); }   // 遠的時候不畫 (霧也會蓋住)
  const C = EXTRA.crane; if (C) { C.top.rotation.y = C.base + Math.sin(T * 0.045) * 1.1 + Math.sin(T * 0.013) * 0.6; C.trolley.position.x = 18 + Math.sin(T * 0.08) * 11; }
  const sc = renderer.domElement.height * 0.5; for (const s of EXTRA.smoke) { s.m.uniforms.t.value = T; s.m.uniforms.scale.value = sc; }
  jiaoUpdate(dt);
  if (CHAT && CHAT.temple && TEMPLE && Math.hypot(ME.x - TEMPLE_SPOT.x, ME.z - TEMPLE_SPOT.z) > 5) closeTemple();
}
// 測試用
window.__extras = { info: () => ({ temple: TEMPLE ? { ...TEMPLE_SPOT, s: TEMPLE.s, row: TEMPLE.row, w: TEMPLE.w } : null, tower: TOWER, site: SITE, counts: EXTRA.counts, signs: TEMPLE_SIGNS.length }), toss: () => templeToss(), near: () => NEAR, jiao: () => EXTRA.jiao && { t: EXTRA.jiao.t, res: EXTRA.jiao.res }, sign: () => EXTRA.sign && { no: EXTRA.sign.no, id: EXTRA.sign.id } };
