
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

performance.mark('city:start');   // 啟動時間標記 (效能量測用)
window.__loadStep?.('3D 引擎下載完成，正在蓋商店街…', 45);
/* ---------------- helpers ---------------- */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fmtPct = v => (v > 0 ? '+' : '') + v.toFixed(2) + '%';
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const css = getComputedStyle(document.documentElement);
const tok = n => css.getPropertyValue(n).trim();
const UP = '#e5484d', DOWN = '#20a464';
const pick = (arr, h) => arr[((Math.floor(h) % arr.length) + arr.length) % arr.length];   // h 可能是負數 (雜湊值右移)
const isDesk = () => innerWidth > 760;
const TOUCH = matchMedia('(pointer: coarse)').matches;
function shade(hex, amt) { const c = new THREE.Color(hex); return '#' + c.lerp(new THREE.Color(amt > 0 ? '#ffffff' : '#000000'), Math.abs(amt)).getHexString(); }

try { await Promise.race([Promise.all([document.fonts.load('700 22px "Noto Sans TC"'), document.fonts.load('900 64px "Noto Serif TC"')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}

window.__loadStep?.('蓋商店街：101 家店、五條街、港口與機場…', 62);
__DATA_PART__
/* ---------------- 今日行情 (真實或示意) ---------------- */
const SCN = {
  mixed: { bias: { semi: -3.4, tech: -0.8, fin: 0.7, port: 4.6, life: 0.3 }, sd: 1.0, fix: { 台積電: -4.15, 長榮: 7.82, 陽明: 6.35, 長榮航: 3.4, 華南金: 1.1 } },
  up:    { bias: { semi: 2.7, tech: 2.2, fin: 1.1, port: 1.7, life: 1.2 }, sd: 1.0, fix: { 台積電: 3.6, 聯發科: 4.2 } },
  flat:  { bias: { semi: 0.1, tech: -0.1, fin: 0.15, port: 0, life: 0.05 }, sd: 0.5, fix: { 台積電: 0.2 } },
  down:  { bias: { semi: -3.0, tech: -2.7, fin: -1.5, port: -2.3, life: -1.6 }, sd: 0.9, fix: { 台積電: -3.9 } },
  crash: { bias: { semi: -7.4, tech: -6.8, fin: -4.6, port: -5.5, life: -4.4 }, sd: 1.1, fix: { 台積電: -8.6, 鴻海: -9.4 } },   // 暴跌 (示意)：大盤約 -6%，公園可以鋪報紙睡覺
};
let chg = {}, scenarioNow = 'mixed';
function genChanges(key) {
  const out = {};
  if (key === 'real') { for (const n of Object.keys(CO)) out[n] = CITY.daily.stocks[CO[n].code]?.pct ?? 0; return out; }
  const s = SCN[key], r = rng(hashStr(key));
  for (const n of Object.keys(CO)) {
    const g = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
    out[n] = s.fix[n] ?? Math.round(clamp((s.bias[CO[n].d] ?? 0) + g * s.sd, -9.9, 9.9) * 100) / 100;
  }
  return out;
}
function indexEst() {   // 真實行情用加權指數；示意行情用市值加權估算
  if (scenarioNow === 'real' && CITY.daily.index && CITY.daily.index.pct != null) return CITY.daily.index.pct;
  let a = 0, b = 0; for (const c of Object.values(CO)) if (c.share != null && chg[c.name] != null) { a += c.share * chg[c.name]; b += c.share; }
  return b ? a / b : 0;
}
const stateOf = c => c >= 3 ? 'boom' : c >= 0.3 ? 'up' : c > -0.3 ? 'flat' : c > -3 ? 'down' : 'crash';
const LIT = { boom: 1, up: 0.8, flat: 0.6, down: 0.32, crash: 0.12 };

/* ---------------- renderer / camera / lights ---------------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });   // 不保留畫面緩衝區、不透明的畫布 (天空是場景裡的球)：手機的顯示卡比較省；相機 App 在畫完的同一格就複製畫面，所以不需要 preserveDrawingBuffer
renderer.setPixelRatio(Math.min(devicePixelRatio, isDesk() ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = isDesk();
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc4d6e4, 70, 330);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.1, 900);
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x5a5446, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = renderer.shadowMap.enabled;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const city = new THREE.Group(); scene.add(city);
// 天空：場景裡的漸層球 (開了後製效果之後畫布不透明，CSS 的天空看不到)
const SKY = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), new THREE.ShaderMaterial({
  uniforms: { top: { value: new THREE.Color('#5ea6e2') }, bot: { value: new THREE.Color('#d4e9f6') } }, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main() { float h = clamp(vP.y * 1.8 + 0.08, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, h), 1.0);\n#include <colorspace_fragment>\n}',
}));
SKY.renderOrder = -10; SKY.frustumCulled = false; scene.add(SKY);
// 雲：一層方塊雲 (每格 12 公尺、厚 4 公尺，半透明)，在 105 公尺高慢慢往東飄。圖案是會循環的雜訊，兩片接在一起捲動，接縫看不出來
const CLOUDS = (() => {
  const N = 64, C = 12, W = N * C, Y = 105, TH = 4, r = rng(2024);
  const grid = (n) => { const a = []; for (let i = 0; i < n * n; i++) a.push(r()); return (x, y) => { x = ((x % n) + n) % n; y = ((y % n) + n) % n; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, g = (i, j) => a[((j % n) * n) + (i % n)], sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(g(x0, y0), g(x0 + 1, y0), sx), lerp(g(x0, y0 + 1), g(x0 + 1, y0 + 1), sx), sy); }; };
  const n1 = grid(8), n2 = grid(16), fill = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) fill[j * N + i] = n1(i / 8, j / 8) * 0.7 + n2(i / 4, j / 4) * 0.3 > 0.57 ? 1 : 0;
  const has = (i, j) => fill[(((j % N) + N) % N) * N + (((i % N) + N) % N)];
  const pos = [], colr = [], idx = [];
  const quad = (pts, shade) => { const b = pos.length / 3; for (const p of pts) { pos.push(...p); colr.push(shade, shade, shade); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!has(i, j)) continue;
    const x0 = i * C - W / 2, x1 = x0 + C, z0 = j * C - W / 2, z1 = z0 + C, y0 = Y, y1 = Y + TH;
    quad([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], 1);          // 頂面
    quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0.74);       // 底面
    if (!has(i - 1, j)) quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], 0.86);
    if (!has(i + 1, j)) quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 0.86);
    if (!has(i, j - 1)) quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0.9);
    if (!has(i, j + 1)) quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0.9);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
  const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat); a.renderOrder = b.renderOrder = -5; scene.add(a, b);
  let drift = 0;
  return { mat, update(dt) { drift = (drift + dt * 1.6) % W; a.position.x = drift; b.position.x = drift - W; },
    tone(hex, op) { mat.color.set(hex); mat.opacity = op; } };
})();

/* ---------------- textures (全部用 canvas 畫，不用外部圖檔) ---------------- */
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(c, { rep = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function speckle(g, w, h, n, cols, seed, size = 2) { const r = rng(seed); for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(r() * w, r() * h, size, size); } }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const TX = {};
{ const c = mkCanvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#4b4e53'; g.fillRect(0, 0, 128, 128); speckle(g, 128, 128, 1400, ['#56595f', '#42454a', '#5f6268', '#3d4044'], 1); TX.asphalt = canvasTex(c, { rep: true }); }
{ // 紅磚人行道
  const c = mkCanvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#7d5446'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { g.fillStyle = ['#a9624e', '#b26c55', '#9d5948', '#b87459', '#a35e4b'][(x * 7 + y * 3 + 20) % 5]; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); }
  TX.brick = canvasTex(c, { rep: true });
}
{ // 騎樓地磚
  const c = mkCanvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#9c9a94'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#c9c5bb' : '#d4d0c6'; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); }
  TX.tile = canvasTex(c, { rep: true });
}
{ // 廣場石板
  const c = mkCanvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#b8b1a4'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#d9d2c3' : '#cfc7b6'; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  g.strokeStyle = 'rgba(120,110,95,.35)'; g.lineWidth = 2; g.strokeRect(20, 20, 88, 88); TX.plaza = canvasTex(c, { rep: true });
}
{ // 馬路標線：中間雙黃線、兩側白虛線
  const c = mkCanvas(32, 128), g = c.getContext('2d'); g.clearRect(0, 0, 32, 128); g.fillStyle = '#f0f0ea'; g.fillRect(12, 0, 8, 64); TX.dash = canvasTex(c, { rep: true });
}
{ // 地上導引線的箭頭 (往 u 的方向流動)
  const c = mkCanvas(64, 32), g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.62)'; g.fillRect(0, 0, 64, 32);
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(14, 4); g.lineTo(34, 16); g.lineTo(14, 28); g.lineTo(25, 28); g.lineTo(45, 16); g.lineTo(25, 4); g.closePath(); g.fill();
  TX.chev = canvasTex(c, { rep: true });
}
{ // 鐵捲門
  const c = mkCanvas(64, 64), g = c.getContext('2d'); g.fillStyle = '#a7abad'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 6) { g.fillStyle = '#8d9193'; g.fillRect(0, y, 64, 2); g.fillStyle = '#c3c6c7'; g.fillRect(0, y + 2, 64, 1); }
  TX.shutter = canvasTex(c, { rep: true });
}
/* 店面：一樓的樣子畫在同一張貼圖 (前 6 種是一般小店：玻璃商店、木框咖啡早餐店、便利商店貨架、鐵捲門拉一半、傳統木門貼春聯、黑框精品店；後面是各產業公司的店內)，
   每一列 = 一個開間 (4 公尺寬、3.6 公尺高)；店面和遠處的替身都用列號取同一種 */
const SHOP_KINDS = ['glass', 'cafe', 'mart', 'half', 'wood', 'boutique', 'lobby', 'lab', 'tech', 'phone', 'bank', 'travel', 'auto', 'pharmacy', 'industrial', 'pcb', 'server', 'display', 'airline', 'food', 'machine', 'logistics'], SHOP_N = SHOP_KINDS.length;
{
  const W = 256, Hh = 128, c = mkCanvas(W, Hh * SHOP_N), g = c.getContext('2d'), e = mkCanvas(W, Hh * SHOP_N), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, Hh * SHOP_N);
  const lit = (x, y, w, h, col = '#ffd99a') => { ge.fillStyle = col; ge.fillRect(x, y, w, h); };
  SHOP_KINDS.forEach((k, i) => {
    const y0 = i * Hh + 2, H = Hh - 4; g.save(); g.beginPath(); g.rect(0, y0, W, H); g.clip(); ge.save(); ge.beginPath(); ge.rect(0, y0, W, H); ge.clip();
    if (k === 'glass') {
      g.fillStyle = '#2d3339'; g.fillRect(0, y0, W, H); g.fillStyle = '#e9e3d6'; g.fillRect(0, y0, W, 13);
      for (const x of [8, 132]) { const gr = g.createLinearGradient(0, y0 + 18, 0, y0 + 124); gr.addColorStop(0, '#cdd9df'); gr.addColorStop(1, '#91a5b0'); g.fillStyle = gr; g.fillRect(x, y0 + 16, 116, 106); g.fillStyle = 'rgba(80,66,52,.38)'; for (let y = 50; y < 118; y += 22) g.fillRect(x + 8, y0 + y, 100, 4); g.fillStyle = 'rgba(255,255,255,.32)'; g.fillRect(x + 10, y0 + 20, 9, 98); lit(x, y0 + 16, 116, 106); }
    } else if (k === 'cafe') {
      g.fillStyle = '#5a3d27'; g.fillRect(0, y0, W, H); const gr = g.createLinearGradient(0, y0, 0, y0 + H); gr.addColorStop(0, '#f6dcae'); gr.addColorStop(1, '#c98e55'); g.fillStyle = gr; g.fillRect(10, y0 + 18, 236, 102);
      g.fillStyle = '#5a3d27'; for (const x of [10, 88, 166, 244]) g.fillRect(x, y0 + 16, 6, 106); g.fillRect(0, y0 + 64, W, 4);
      g.fillStyle = 'rgba(70,45,25,.75)'; for (const x of [40, 130, 205]) { g.fillRect(x, y0 + 92, 30, 4); g.fillRect(x + 13, y0 + 92, 4, 26); g.fillRect(x - 10, y0 + 100, 8, 18); g.fillRect(x + 32, y0 + 100, 8, 18); }   // 桌椅的剪影
      g.fillStyle = '#2f3a33'; g.fillRect(20, y0 + 24, 50, 34); g.fillStyle = '#f2efe3'; for (let y = 30; y < 54; y += 6) g.fillRect(25, y0 + y, 20 + (y % 12), 2);   // 菜單黑板
      lit(16, y0 + 18, 230, 102, '#ffc27a');
    } else if (k === 'mart') {
      g.fillStyle = '#f4f6f6'; g.fillRect(0, y0, W, H); g.fillStyle = '#1f7fae'; g.fillRect(0, y0, W, 10); g.fillStyle = '#f39c34'; g.fillRect(0, y0 + 10, W, 4);
      g.fillStyle = '#dfe9ee'; g.fillRect(6, y0 + 18, 244, 104); const cs = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6', '#e67e22', '#ffffff'];
      for (let y = 30; y < 118; y += 18) { g.fillStyle = '#b8c3c8'; g.fillRect(14, y0 + y + 10, 228, 3); for (let x = 16; x < 240; x += 7) { g.fillStyle = cs[(x * 3 + y) % cs.length]; g.fillRect(x, y0 + y, 5, 10); } }
      g.fillStyle = '#9aa7ae'; for (const x of [6, 126, 248]) g.fillRect(x, y0 + 18, 4, 104); lit(6, y0 + 18, 244, 104, '#fff6e0');
    } else if (k === 'half') {
      g.fillStyle = '#3a3f44'; g.fillRect(0, y0, W, H); g.fillStyle = '#c9c4b5'; g.fillRect(6, y0 + 70, 244, 52); g.fillStyle = 'rgba(90,70,50,.5)'; for (let x = 20; x < 240; x += 40) g.fillRect(x, y0 + 80, 26, 40);   // 店裡的貨
      for (let y = 14; y < 70; y += 6) { g.fillStyle = '#9da1a3'; g.fillRect(6, y0 + y, 244, 3); g.fillStyle = '#c4c7c8'; g.fillRect(6, y0 + y + 3, 244, 3); }   // 拉一半的鐵捲門
      g.fillStyle = '#6d7275'; g.fillRect(6, y0 + 68, 244, 3); lit(6, y0 + 72, 244, 50, '#ffe2a8');
    } else if (k === 'wood') {
      g.fillStyle = '#7a4b2a'; g.fillRect(0, y0, W, H); g.fillStyle = '#a5683b';
      for (const x of [26, 90, 154]) { g.fillRect(x, y0 + 18, 58, 104); g.strokeStyle = '#6a3f22'; g.lineWidth = 2; for (let yy = 26; yy < 118; yy += 12) { g.beginPath(); g.moveTo(x + 4, y0 + yy); g.lineTo(x + 54, y0 + yy); g.stroke(); } for (let xx = x + 10; xx < x + 56; xx += 12) { g.beginPath(); g.moveTo(xx, y0 + 22); g.lineTo(xx, y0 + 118); g.stroke(); } }
      g.fillStyle = '#c8261e'; g.fillRect(8, y0 + 24, 12, 80); g.fillRect(236, y0 + 24, 12, 80); g.fillRect(70, y0 + 4, 116, 12); g.fillStyle = '#f1c14b'; for (let yy = 32; yy < 100; yy += 14) { g.fillRect(11, y0 + yy, 6, 6); g.fillRect(239, y0 + yy, 6, 6); }   // 春聯
      for (const x of [26, 90, 154]) lit(x + 4, y0 + 22, 50, 96, '#3a2a14');
    } else if (k === 'lobby') {   // 企業大廳：大理石地板、木紋背牆上的抽象標誌、接待櫃台、盆栽、崁燈
      g.fillStyle = '#1d2228'; g.fillRect(0, y0, W, H); g.fillStyle = '#c9a77c'; g.fillRect(8, y0 + 16, 240, 76); for (let x = 8; x < 248; x += 20) { g.fillStyle = 'rgba(90,60,30,.18)'; g.fillRect(x, y0 + 16, 2, 76); }
      g.fillStyle = '#e9e5de'; g.fillRect(8, y0 + 92, 240, 30); g.strokeStyle = 'rgba(150,150,150,.5)'; g.lineWidth = 1; for (let x = 8; x < 248; x += 30) { g.beginPath(); g.moveTo(x, y0 + 92); g.lineTo(x - 10, y0 + 122); g.stroke(); }
      g.strokeStyle = '#f4efe6'; g.lineWidth = 5; g.beginPath(); g.arc(128, y0 + 46, 16, 0.3, 5.9); g.stroke(); g.fillStyle = '#f4efe6'; g.fillRect(150, y0 + 40, 40, 4); g.fillRect(150, y0 + 50, 28, 3);   // 抽象標誌 (不是任何公司的商標)
      g.fillStyle = '#f7f6f3'; g.fillRect(84, y0 + 84, 88, 26); g.fillStyle = '#3b3f45'; g.fillRect(84, y0 + 84, 88, 4);   // 接待櫃台
      for (const x of [26, 222]) { g.fillStyle = '#5a4636'; g.fillRect(x - 7, y0 + 104, 14, 16); g.fillStyle = '#3f7d3a'; g.beginPath(); g.arc(x, y0 + 94, 13, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(14, y0 + 18, 10, 100); g.fillStyle = '#1d2228'; g.fillRect(126, y0 + 16, 4, 106);
      lit(8, y0 + 16, 240, 106, '#ffdcae');
    } else if (k === 'lab') {   // 半導體無塵室展示窗：黃光、穿無塵衣的人、機台、晶圓
      g.fillStyle = '#20262c'; g.fillRect(0, y0, W, H); g.fillStyle = '#efd77a'; g.fillRect(8, y0 + 16, 240, 106);
      g.fillStyle = '#d7d9d6'; for (const x of [16, 150]) { g.fillRect(x, y0 + 40, 70, 70); g.fillStyle = '#2f6fa8'; g.fillRect(x + 8, y0 + 48, 26, 16); g.fillStyle = '#b8bcbd'; g.fillRect(x, y0 + 40, 70, 6); g.fillStyle = '#d7d9d6'; }
      for (const x of [104, 230]) { g.fillStyle = '#f7f7f2'; g.beginPath(); g.arc(x, y0 + 52, 8, 0, 7); g.fill(); g.fillRect(x - 10, y0 + 60, 20, 40); g.fillRect(x - 8, y0 + 100, 7, 20); g.fillRect(x + 1, y0 + 100, 7, 20); g.fillStyle = '#3b4f63'; g.fillRect(x - 5, y0 + 49, 10, 4); }   // 穿無塵衣的人
      const wg = g.createRadialGradient(118, y0 + 28, 2, 118, y0 + 28, 14); wg.addColorStop(0, '#d6e8ff'); wg.addColorStop(0.5, '#a58bd6'); wg.addColorStop(1, '#6fb7c9'); g.fillStyle = wg; g.beginPath(); g.arc(118, y0 + 28, 12, 0, 7); g.fill();   // 晶圓
      g.fillStyle = '#20262c'; g.fillRect(126, y0 + 16, 3, 106); lit(8, y0 + 16, 240, 106, '#ffe07a');
    } else if (k === 'tech') {   // 電腦展示：白色店內、桌上的筆電、牆上的螢幕
      g.fillStyle = '#e9eef2'; g.fillRect(0, y0, W, H); g.fillStyle = '#2b2f35'; g.fillRect(0, y0, W, 12);
      for (const x of [20, 100, 180]) { g.fillStyle = '#1e2733'; g.fillRect(x, y0 + 22, 58, 34); const sg = g.createLinearGradient(x, y0 + 22, x + 58, y0 + 56); sg.addColorStop(0, '#3a8fd8'); sg.addColorStop(1, '#5fd0c4'); g.fillStyle = sg; g.fillRect(x + 3, y0 + 25, 52, 28); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 6, y0 + 46); g.lineTo(x + 20, y0 + 38); g.lineTo(x + 32, y0 + 42); g.lineTo(x + 50, y0 + 30); g.stroke(); }
      g.fillStyle = '#c9d0d6'; g.fillRect(10, y0 + 94, 236, 8); g.fillStyle = '#8f99a3'; g.fillRect(10, y0 + 102, 236, 20);
      for (const x of [28, 78, 128, 178]) { g.fillStyle = '#2b2f35'; g.fillRect(x, y0 + 82, 30, 12); g.fillStyle = '#6fb6ff'; g.fillRect(x + 3, y0 + 76, 24, 8); }   // 筆電
      lit(8, y0 + 14, 240, 108, '#eef6ff');
    } else if (k === 'phone') {   // 通訊門市：一整面牆的手機、促銷海報、櫃台
      g.fillStyle = '#f2f4f7'; g.fillRect(0, y0, W, H); g.fillStyle = '#e2462f'; g.fillRect(0, y0, W, 12);
      const pg = g.createLinearGradient(150, y0 + 20, 246, y0 + 90); pg.addColorStop(0, '#7b3fe4'); pg.addColorStop(1, '#2fb7e4'); g.fillStyle = pg; g.fillRect(156, y0 + 20, 88, 70); g.fillStyle = '#ffffff'; g.font = '900 30px sans-serif'; g.fillText('5G', 180, y0 + 64);
      const sc = ['#3a8fd8', '#e85d75', '#5fd08a', '#f2b632', '#9b6fe8', '#2fc4d6'];
      for (let r0 = 0; r0 < 3; r0++) for (let c0 = 0; c0 < 7; c0++) { const x = 14 + c0 * 19, y = y0 + 22 + r0 * 24; g.fillStyle = '#22262b'; g.fillRect(x, y, 13, 20); g.fillStyle = sc[(r0 * 7 + c0) % sc.length]; g.fillRect(x + 1.5, y + 2, 10, 16); }
      g.fillStyle = '#ffffff'; g.fillRect(20, y0 + 98, 216, 22); g.fillStyle = '#e2462f'; g.fillRect(20, y0 + 98, 216, 3); lit(8, y0 + 14, 240, 108, '#f4f8ff');
    } else if (k === 'bank') {   // 銀行分行：櫃台窗口與號碼、叫號燈、提款機
      g.fillStyle = '#2a2f36'; g.fillRect(0, y0, W, H); g.fillStyle = '#e7e3da'; g.fillRect(8, y0 + 16, 240, 106);
      g.fillStyle = '#7a5a3e'; g.fillRect(60, y0 + 76, 186, 46); g.fillStyle = '#efe8dc'; g.fillRect(60, y0 + 74, 186, 4);
      for (let i = 0; i < 3; i++) { const x = 72 + i * 60; g.fillStyle = '#cfd8de'; g.fillRect(x, y0 + 40, 46, 34); g.fillStyle = '#1f4e8c'; g.fillRect(x, y0 + 30, 46, 10); g.fillStyle = '#ffffff'; g.font = '700 9px sans-serif'; g.fillText(String(i + 1), x + 20, y0 + 38); g.fillStyle = '#4a5866'; g.beginPath(); g.arc(x + 23, y0 + 62, 6, 0, 7); g.fill(); g.fillRect(x + 15, y0 + 66, 16, 10); }   // 窗口與行員
      g.fillStyle = '#111'; g.fillRect(84, y0 + 18, 88, 10); g.fillStyle = '#ff3b30'; g.font = '700 9px monospace'; g.fillText('0 1 2 3', 108, y0 + 26);   // 叫號燈
      g.fillStyle = '#c8ced3'; g.fillRect(14, y0 + 44, 36, 78); g.fillStyle = '#2c5a85'; g.fillRect(19, y0 + 52, 26, 18); g.fillStyle = '#7d878f'; g.fillRect(19, y0 + 76, 26, 10);   // 提款機
      lit(8, y0 + 16, 240, 106, '#fff1d6'); lit(84, y0 + 18, 88, 10, '#ff6a50');
    } else if (k === 'travel') {   // 航運辦公室：貨櫃船與飛機的海報、世界地圖、櫃台
      g.fillStyle = '#23303a'; g.fillRect(0, y0, W, H); g.fillStyle = '#eef2f4'; g.fillRect(8, y0 + 16, 240, 106);
      g.fillStyle = '#bcd6e6'; g.fillRect(16, y0 + 22, 96, 54); g.fillStyle = '#7fa8c4'; g.fillRect(16, y0 + 60, 96, 16); g.fillStyle = '#2d4f7a'; g.fillRect(24, y0 + 52, 80, 10); const cc = ['#c0392b', '#e0a526', '#2e8b57', '#2c6fb7']; for (let i = 0; i < 9; i++) { g.fillStyle = cc[i % 4]; g.fillRect(30 + i * 8, y0 + 44, 7, 8); }   // 貨櫃船海報
      g.fillStyle = '#d9ecf8'; g.fillRect(144, y0 + 22, 96, 54); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(160, y0 + 52); g.lineTo(226, y0 + 44); g.lineTo(230, y0 + 48); g.lineTo(164, y0 + 56); g.fill(); g.beginPath(); g.moveTo(192, y0 + 48); g.lineTo(206, y0 + 34); g.lineTo(212, y0 + 36); g.lineTo(202, y0 + 50); g.fill();   // 飛機海報
      g.fillStyle = '#4b6171'; g.fillRect(16, y0 + 92, 224, 30); g.fillStyle = '#e8eef2'; g.fillRect(16, y0 + 90, 224, 4); lit(8, y0 + 16, 240, 106, '#f2f6ff');
    } else if (k === 'auto') {   // 汽車展示：大面玻璃、轉盤上的車、投射燈
      g.fillStyle = '#1b1e22'; g.fillRect(0, y0, W, H); const gr = g.createLinearGradient(0, y0, 0, y0 + H); gr.addColorStop(0, '#d9dde1'); gr.addColorStop(1, '#9aa1a8'); g.fillStyle = gr; g.fillRect(6, y0 + 14, 244, 108);
      g.fillStyle = '#e4e7ea'; g.beginPath(); g.ellipse(128, y0 + 112, 96, 9, 0, 0, 7); g.fill();
      g.fillStyle = '#b3261e'; g.beginPath(); g.moveTo(48, y0 + 104); g.lineTo(52, y0 + 86); g.lineTo(92, y0 + 80); g.lineTo(116, y0 + 64); g.lineTo(166, y0 + 64); g.lineTo(194, y0 + 80); g.lineTo(212, y0 + 86); g.lineTo(212, y0 + 104); g.closePath(); g.fill();   // 車身側面
      g.fillStyle = '#2b3b4a'; g.beginPath(); g.moveTo(98, y0 + 80); g.lineTo(119, y0 + 68); g.lineTo(162, y0 + 68); g.lineTo(184, y0 + 80); g.closePath(); g.fill(); g.fillStyle = '#1b1d20'; for (const x of [80, 180]) { g.beginPath(); g.arc(x, y0 + 104, 12, 0, 7); g.fill(); g.fillStyle = '#c9ced3'; g.beginPath(); g.arc(x, y0 + 104, 5, 0, 7); g.fill(); g.fillStyle = '#1b1d20'; }
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(16, y0 + 16, 10, 104); lit(6, y0 + 14, 244, 108, '#f8f4ea');
    } else if (k === 'pharmacy') {   // 生技醫療：白色貨架、綠色十字、藥師櫃台
      g.fillStyle = '#f6f8f7'; g.fillRect(0, y0, W, H); g.fillStyle = '#2b8a57'; g.fillRect(0, y0, W, 12);
      g.fillStyle = '#2b8a57'; g.fillRect(118, y0 + 22, 20, 52); g.fillRect(102, y0 + 38, 52, 20); g.fillStyle = '#ffffff'; g.fillRect(124, y0 + 28, 8, 40); g.fillRect(108, y0 + 44, 40, 8);
      const bc = ['#e8eef6', '#f5d7d7', '#d6ecdf', '#fbe7c2', '#d9e2f5'];
      for (const x0 of [12, 164]) for (let y = 24; y < 100; y += 18) { g.fillStyle = '#c9d2cf'; g.fillRect(x0, y0 + y + 12, 80, 3); for (let x = x0 + 2; x < x0 + 78; x += 9) { g.fillStyle = bc[(x + y) % 5]; g.fillRect(x, y0 + y, 7, 12); } }
      g.fillStyle = '#ffffff'; g.fillRect(90, y0 + 96, 76, 26); g.fillStyle = '#2b8a57'; g.fillRect(90, y0 + 96, 76, 3); lit(8, y0 + 14, 240, 108, '#f4fff8');
    } else if (k === 'industrial') {   // 產業展示：鋼捲、管材、電纜盤、展示板
      g.fillStyle = '#2b3036'; g.fillRect(0, y0, W, H); g.fillStyle = '#dcdfe1'; g.fillRect(8, y0 + 16, 240, 106);
      g.fillStyle = '#6f7a84'; g.fillRect(16, y0 + 22, 70, 40); g.fillStyle = '#e8ecef'; for (let y = 28; y < 58; y += 8) g.fillRect(22, y0 + y, 56, 3);   // 展示板
      g.fillStyle = '#8d959c'; g.beginPath(); g.arc(60, y0 + 100, 20, 0, 7); g.fill(); g.fillStyle = '#5d646b'; g.beginPath(); g.arc(60, y0 + 100, 8, 0, 7); g.fill();   // 鋼捲
      for (let i = 0; i < 6; i++) { g.fillStyle = '#a7b0b8'; g.beginPath(); g.arc(112 + (i % 3) * 14, y0 + 112 - Math.floor(i / 3) * 12, 6, 0, 7); g.fill(); g.fillStyle = '#4b5258'; g.beginPath(); g.arc(112 + (i % 3) * 14, y0 + 112 - Math.floor(i / 3) * 12, 3, 0, 7); g.fill(); }   // 管材
      g.fillStyle = '#9a6a3c'; g.beginPath(); g.arc(206, y0 + 98, 22, 0, 7); g.fill(); g.fillStyle = '#2b2b2e'; g.beginPath(); g.arc(206, y0 + 98, 14, 0, 7); g.fill(); g.fillStyle = '#9a6a3c'; g.beginPath(); g.arc(206, y0 + 98, 5, 0, 7); g.fill();   // 電纜盤
      g.fillStyle = '#2b3036'; g.fillRect(126, y0 + 16, 3, 106); lit(8, y0 + 16, 240, 106, '#fff4dc');
    } else if (k === 'pcb') {   // 電子零組件：綠色電路板牆、金色線路、零件盒貨架
      g.fillStyle = '#1d2a24'; g.fillRect(0, y0, W, H); g.fillStyle = '#1f6b45'; g.fillRect(8, y0 + 16, 240, 66);
      g.strokeStyle = '#d9b44a'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { const y = y0 + 22 + i * 6.5, x = 14 + (i * 37) % 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 70, y); g.lineTo(x + 82, y + 8); g.lineTo(x + 170, y + 8); g.stroke(); g.fillStyle = '#d9b44a'; g.beginPath(); g.arc(x + 170, y + 8, 2.5, 0, 7); g.fill(); }
      for (const [x, y] of [[40, 30], [150, 44], [200, 24]]) { g.fillStyle = '#16181b'; g.fillRect(x, y0 + y, 26, 22); g.fillStyle = '#c9ced3'; for (let k2 = 0; k2 < 5; k2++) { g.fillRect(x + 2 + k2 * 5, y0 + y - 3, 2, 3); g.fillRect(x + 2 + k2 * 5, y0 + y + 22, 2, 3); } }   // 晶片
      g.fillStyle = '#d6dadd'; g.fillRect(8, y0 + 82, 240, 40); const bc = ['#e8452c', '#3a8fd8', '#f2b632', '#5fd08a', '#ffffff'];
      for (let r0 = 0; r0 < 2; r0++) for (let c0 = 0; c0 < 12; c0++) { g.fillStyle = bc[(r0 * 5 + c0) % 5]; g.fillRect(12 + c0 * 19.6, y0 + 86 + r0 * 17, 16, 13); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(12 + c0 * 19.6, y0 + 96 + r0 * 17, 16, 3); }   // 零件盒
      lit(8, y0 + 16, 240, 106, '#f0fff4');
    } else if (k === 'server') {   // 電腦及週邊：伺服器機櫃、藍綠指示燈、冷通道
      g.fillStyle = '#12161b'; g.fillRect(0, y0, W, H); const fl = g.createLinearGradient(0, y0 + 90, 0, y0 + 124); fl.addColorStop(0, '#2a3a4a'); fl.addColorStop(1, '#5c87a8'); g.fillStyle = fl; g.fillRect(6, y0 + 96, 244, 26);
      for (let i = 0; i < 5; i++) { const x = 10 + i * 48; g.fillStyle = '#1c2128'; g.fillRect(x, y0 + 16, 42, 82); g.fillStyle = '#2b323b'; for (let y = 22; y < 94; y += 7) g.fillRect(x + 3, y0 + y, 36, 5);
        for (let y = 23; y < 94; y += 7) { g.fillStyle = (i + y) % 3 ? '#39d98a' : '#4fb3ff'; g.fillRect(x + 31, y0 + y + 1, 3, 2); ge.fillStyle = g.fillStyle; ge.fillRect(x + 31, y0 + y + 1, 3, 2); } }
      ge.fillStyle = '#16304a'; ge.fillRect(6, y0 + 96, 244, 26);
    } else if (k === 'display') {   // 光電：一整面拼接螢幕、展示的鏡頭
      g.fillStyle = '#0e1013'; g.fillRect(0, y0, W, H);
      for (let r0 = 0; r0 < 3; r0++) for (let c0 = 0; c0 < 6; c0++) { const x = 10 + c0 * 40, y = y0 + 16 + r0 * 28, gr = g.createLinearGradient(x, y, x + 38, y + 26); const t = (c0 + r0 * 2) / 10; gr.addColorStop(0, `hsl(${200 + t * 120},80%,55%)`); gr.addColorStop(1, `hsl(${260 + t * 120},80%,45%)`); g.fillStyle = gr; g.fillRect(x, y, 38, 26); ge.fillStyle = `hsl(${230 + t * 120},70%,38%)`; ge.fillRect(x, y, 38, 26); }
      g.fillStyle = '#cfd4d8'; g.fillRect(8, y0 + 104, 240, 18); for (const x of [60, 128, 196]) { g.fillStyle = '#1b1d20'; g.beginPath(); g.arc(x, y0 + 100, 9, 0, 7); g.fill(); g.fillStyle = '#5a7bd6'; g.beginPath(); g.arc(x, y0 + 100, 4, 0, 7); g.fill(); }   // 鏡頭
    } else if (k === 'airline') {   // 航空：報到櫃台、航班看板、行李
      g.fillStyle = '#20262c'; g.fillRect(0, y0, W, H); g.fillStyle = '#eef1f3'; g.fillRect(8, y0 + 16, 240, 106);
      g.fillStyle = '#15181c'; g.fillRect(30, y0 + 22, 196, 40); g.fillStyle = '#ffb43a'; g.font = '700 8px monospace'; for (let i = 0; i < 4; i++) { g.fillRect(36, y0 + 28 + i * 8, 60, 4); g.fillRect(104, y0 + 28 + i * 8, 30, 4); g.fillRect(142, y0 + 28 + i * 8, 22, 4); g.fillStyle = i % 2 ? '#7dff9a' : '#ffb43a'; g.fillRect(172, y0 + 28 + i * 8, 46, 4); g.fillStyle = '#ffb43a'; }   // 航班看板
      ge.fillStyle = '#c88a2a'; ge.fillRect(30, y0 + 22, 196, 40);
      g.fillStyle = '#5d7184'; g.fillRect(16, y0 + 90, 224, 32); g.fillStyle = '#d7dee4'; g.fillRect(16, y0 + 88, 224, 4); for (const x of [56, 128, 200]) { g.fillStyle = '#2b2f35'; g.fillRect(x - 12, y0 + 72, 24, 16); }   // 櫃台與電腦
      for (const [x, cl] of [[30, '#c0392b'], [228, '#2c6fb7']]) { g.fillStyle = cl; g.fillRect(x - 9, y0 + 100, 18, 22); g.fillStyle = '#2b2f35'; g.fillRect(x - 3, y0 + 94, 6, 6); }   // 行李箱
      lit(8, y0 + 16, 240, 106, '#f4f8ff');
    } else if (k === 'food') {   // 食品：麵包與飲料貨架、暖色燈、菜單
      g.fillStyle = '#4a2e1c'; g.fillRect(0, y0, W, H); const gr = g.createLinearGradient(0, y0, 0, y0 + H); gr.addColorStop(0, '#fbe3b8'); gr.addColorStop(1, '#e0a868'); g.fillStyle = gr; g.fillRect(8, y0 + 16, 240, 106);
      for (const y of [36, 62, 88]) { g.fillStyle = '#8a5a33'; g.fillRect(14, y0 + y + 14, 152, 4); for (let x = 18; x < 160; x += 15) { g.fillStyle = ['#c98a3e', '#a8652a', '#e0b060', '#7a4a22'][(x + y) % 4]; g.beginPath(); g.ellipse(x + 6, y0 + y + 9, 6.5, 5, 0, 0, 7); g.fill(); } }   // 麵包
      g.fillStyle = '#e8f1f4'; g.fillRect(176, y0 + 22, 64, 96); for (let y = 30; y < 112; y += 16) for (let x = 180; x < 236; x += 8) { g.fillStyle = ['#e74c3c', '#2ecc71', '#f1c40f', '#3498db', '#ffffff'][(x / 8 + y) % 5 | 0]; g.fillRect(x, y0 + y, 6, 13); }   // 飲料冰箱
      g.fillStyle = '#2f3a33'; g.fillRect(20, y0 + 18, 70, 16); g.fillStyle = '#f2efe3'; g.fillRect(26, y0 + 24, 40, 3);
      lit(8, y0 + 16, 240, 106, '#ffcf8a');
    } else if (k === 'machine') {   // 電機機械：橘色機械手臂、牆上的齒輪、設備
      g.fillStyle = '#272b30'; g.fillRect(0, y0, W, H); g.fillStyle = '#d9dcdf'; g.fillRect(8, y0 + 16, 240, 106); g.fillStyle = '#b8bdc2'; g.fillRect(8, y0 + 104, 240, 18);
      const gear = (x, y, r, col) => { g.fillStyle = col; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-3, -r - 4, 6, 8); g.restore(); } g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#d9dcdf'; g.beginPath(); g.arc(x, y, r * 0.35, 0, 7); g.fill(); };
      gear(36, y0 + 44, 16, '#8a9299'); gear(66, y0 + 58, 11, '#6c747b');
      g.strokeStyle = '#e8761e'; g.lineCap = 'round'; g.lineWidth = 12; g.beginPath(); g.moveTo(150, y0 + 104); g.lineTo(140, y0 + 66); g.lineTo(190, y0 + 44); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(190, y0 + 44); g.lineTo(206, y0 + 62); g.stroke();   // 機械手臂
      g.fillStyle = '#3b4148'; g.fillRect(132, y0 + 100, 36, 8); g.beginPath(); g.arc(140, y0 + 66, 6, 0, 7); g.fill(); g.fillStyle = '#5b7387'; g.fillRect(208, y0 + 84, 34, 20);
      lit(8, y0 + 16, 240, 106, '#f4f6ff');
    } else if (k === 'logistics') {   // 電子通路：倉儲貨架、紙箱、棧板
      g.fillStyle = '#2b2f33'; g.fillRect(0, y0, W, H); g.fillStyle = '#e1e3e4'; g.fillRect(8, y0 + 16, 240, 106);
      for (const x0 of [14, 132]) { g.fillStyle = '#2f6fb2'; g.fillRect(x0, y0 + 20, 4, 102); g.fillRect(x0 + 106, y0 + 20, 4, 102); g.fillStyle = '#f08a24'; for (const y of [48, 80, 112]) g.fillRect(x0, y0 + y, 110, 4);
        for (const y of [30, 62, 94]) for (let x = x0 + 8; x < x0 + 100; x += 24) { g.fillStyle = (x + y) % 3 ? '#c49a6c' : '#b0865a'; g.fillRect(x, y0 + y, 20, 18); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x + 4, y0 + y + 6, 9, 5); } }
      lit(8, y0 + 16, 240, 106, '#fff4e0');
    } else {
      g.fillStyle = '#16181b'; g.fillRect(0, y0, W, H); const gr = g.createLinearGradient(0, y0, 0, y0 + H); gr.addColorStop(0, '#e8e2d8'); gr.addColorStop(1, '#b9b1a5'); g.fillStyle = gr; g.fillRect(12, y0 + 18, 232, 104);
      g.fillStyle = 'rgba(255,248,220,.6)'; for (const x of [50, 128, 206]) { g.beginPath(); g.moveTo(x - 6, y0 + 18); g.lineTo(x + 6, y0 + 18); g.lineTo(x + 26, y0 + 122); g.lineTo(x - 26, y0 + 122); g.fill(); }   // 投射燈
      g.fillStyle = '#2b2b2e'; for (const x of [60, 128, 196]) { g.beginPath(); g.arc(x, y0 + 46, 7, 0, 7); g.fill(); g.fillRect(x - 10, y0 + 54, 20, 34); g.fillRect(x - 6, y0 + 88, 12, 30); }   // 模特兒
      g.fillStyle = '#16181b'; g.fillRect(126, y0 + 18, 4, 104); lit(12, y0 + 18, 232, 104, '#ffe8c0');
    }
    g.restore(); ge.restore();
  });
  TX.shop = canvasTex(c, { rep: true }); TX.shopE = canvasTex(e, { rep: true });
}
// 店面的 UV：u 依寬度重複，v 取第 k 列
function shopUV(geo, w, k) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, (SHOP_N - 1 - k + 0.016 + uv.getY(i) * 0.968) / SHOP_N); return geo; }
function shopKind(c, h0) {
  if (c.filler) { const n = c.name; return /早餐|飲料|麵|自助|便當|豆花|鹹酥|咖啡/.test(n) ? 'cafe' : /機車|洗衣|五金/.test(n) ? 'half' : /藥局/.test(n) ? 'pharmacy' : /文具|書局|水果/.test(n) ? 'mart' : /眼鏡|鞋|花店/.test(n) ? 'boutique' : 'wood'; }
  // 依產業挑 (2026-12-03：原本只看街，半導體街會抽到服飾精品店)
  if (/超|全家/.test(c.name)) return 'mart';
  // 2026-12-12：再細分 (航空和海運分開、電子零組件、電腦、光電、食品、電機、電子通路各有自己的店內樣子)
  if (c.ind === '航運業') return /航$/.test(c.name) ? 'airline' : 'travel';
  const IND = { 半導體業: ['lab', 'lobby', 'lab'], 電子零組件業: ['pcb', 'pcb', 'tech'], 其他電子業: ['tech', 'machine', 'lobby'], 光電業: ['display', 'display', 'tech'], 電腦及週邊設備業: ['server', 'tech', 'server'], 通信網路業: ['phone'], 電子通路業: ['logistics'],
    金融保險業: ['bank', 'bank', 'lobby'], 汽車工業: ['auto'], 紡織纖維: ['boutique'], 貿易百貨: ['mart'], 食品工業: ['food'], 生技醫療業: ['pharmacy'],
    塑膠工業: ['industrial'], 水泥工業: ['industrial'], 鋼鐵工業: ['industrial'], 玻璃陶瓷: ['industrial'], 電機機械: ['machine', 'machine', 'industrial'], 電器電纜: ['industrial'], 油電燃氣業: ['industrial'] };
  return pick(IND[c.ind] || ['lobby', 'glass'], h0 >>> 4);
}
// 騎樓地磚：4 種花樣 + 一列水泥 (側面用)
const FLOOR_TEX = (() => {
  const c = mkCanvas(128, 640), g = c.getContext('2d');
  const row = (i, fn) => { g.save(); g.beginPath(); g.rect(0, i * 128, 128, 128); g.clip(); g.translate(0, i * 128); fn(); g.restore(); };
  row(0, () => { g.fillStyle = '#9c9a94'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#d8cdb8' : '#c4b79e'; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } });   // 米色格子
  row(1, () => { g.fillStyle = '#8f9396'; g.fillRect(0, 0, 128, 128); speckle(g, 128, 128, 900, ['#a6aaad', '#7f8386', '#b6b9bb', '#6f7376'], 21, 2); g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 1; for (let x = 0; x <= 128; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } for (let y = 0; y <= 128; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } });   // 灰色花崗岩
  row(2, () => { g.fillStyle = '#7c4a36'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = ['#b5654a', '#a85a40', '#bd7256'][(x * 2 + y) % 3]; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } });   // 紅陶磚
  row(3, () => { g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, 128, 128); const cs = ['#e8e4d8', '#d6d2c6', '#b9c4c8', '#e1d6c6']; for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) { g.fillStyle = cs[(x * 5 + y * 3) % 4]; g.fillRect(x + 1, y + 1, 7, 7); } });   // 小口馬賽克
  row(4, () => { g.fillStyle = '#9a978f'; g.fillRect(0, 0, 128, 128); speckle(g, 128, 128, 300, ['#8c8981', '#a6a39b'], 5, 2); });   // 水泥 (台階側面)
  return canvasTex(c, { rep: true });
})();
const FLOOR_MAT = new THREE.MeshLambertMaterial({ map: FLOOR_TEX });
// 柱子上的海報 (都是通用的社區公告，不是真的活動)
const POSTERS = [['新開幕', '#d6302b', '#fff3d0'], ['店面出租', '#1f5fa8', '#ffffff'], ['社區音樂會', '#2b8a57', '#fdf6d8'], ['捐血活動', '#c0392b', '#ffffff'], ['失物招領', '#555b61', '#ffffff'], ['週末市集', '#e08a1e', '#fffaf0']];
const POSTER_TEX = (() => { const c = mkCanvas(64 * POSTERS.length, 96), g = c.getContext('2d'); POSTERS.forEach(([t, bg, fg], i) => { const x = i * 64; g.fillStyle = fg; g.fillRect(x + 2, 2, 60, 92); g.fillStyle = bg; g.fillRect(x + 2, 2, 60, 30); g.fillStyle = fg; g.font = `900 ${Math.min(22, 120 / t.length)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 32, 18); g.fillStyle = '#8a8f94'; for (let y = 42; y < 86; y += 8) g.fillRect(x + 10, y, 44 - (y % 16), 3); }); return canvasTex(c); })();
const POSTER_MAT = new THREE.MeshLambertMaterial({ map: POSTER_TEX });
// 柱子的貼圖：下面一段深色石材踢腳、上面磁磚 (乘上每根柱子的顏色)；紅磚柱
const PILLAR_TILE = (() => { const c = mkCanvas(32, 128), g = c.getContext('2d'); g.fillStyle = '#f2f2f0'; g.fillRect(0, 0, 32, 128); g.strokeStyle = 'rgba(120,120,120,.35)'; for (let y = 0; y < 104; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(32, y); g.stroke(); } g.beginPath(); g.moveTo(16, 0); g.lineTo(16, 104); g.stroke(); g.fillStyle = '#5c5d5f'; g.fillRect(0, 104, 32, 24); return canvasTex(c, { rep: true }); })();
const PILLAR_BRICK = (() => { const c = mkCanvas(32, 128), g = c.getContext('2d'); g.fillStyle = '#d9cbb8'; g.fillRect(0, 0, 32, 128); for (let y = 0; y < 128; y += 6) for (let x = (y / 6) % 2 ? -6 : 0; x < 32; x += 12) { g.fillStyle = ['#a65a40', '#b3654a', '#9b5039'][((x + y) / 6 | 0) % 3]; g.fillRect(x + 1, y + 1, 11, 5); } return canvasTex(c, { rep: true }); })();
// 建築立面：一格 = 一個開間 (4 公尺) × 一層樓 (3.2 公尺)；最上面 8px 是樓板帶，也拿來當屋頂顏色
function facadeStyle(style) {
  const S = 128, c = mkCanvas(S, S), e = mkCanvas(S, S), g = c.getContext('2d'), ge = e.getContext('2d'), r = rng(hashStr(style));
  ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  const lit = (x, y, w, h) => { if (r() < 0.75) { ge.fillStyle = r() < 0.5 ? '#ffe0a0' : '#fff0cc'; ge.fillRect(x, y, w, h); } };
  if (style === 'glass') {
    g.fillStyle = '#e6edf2'; g.fillRect(0, 0, S, S);
    for (const x of [5, 66]) { const gr = g.createLinearGradient(0, 12, 0, 126); gr.addColorStop(0, '#a6bfd2'); gr.addColorStop(1, '#6d8ca6'); g.fillStyle = gr; g.fillRect(x, 12, 57, 114); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 5, 16, 9, 104); lit(x, 12, 57, 114); }
  } else if (style === 'office') {
    g.fillStyle = '#e6e3dc'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#5b7387'; g.fillRect(0, 38, S, 58); g.fillStyle = '#cfccc3'; for (const x of [0, 42, 85]) g.fillRect(x, 38, 3, 58);
    for (const x of [3, 45, 88]) lit(x, 38, 39, 58);
  } else if (style === 'stone') {
    g.fillStyle = '#eee6d6'; g.fillRect(0, 0, S, S); speckle(g, S, S, 320, ['#e2d8c5', '#f4eddf', '#ddd2bd'], 3, 3);
    for (const x of [16, 72]) { g.fillStyle = '#7d8a92'; g.fillRect(x - 4, 20, 46, 96); g.fillStyle = '#3d5466'; g.fillRect(x, 24, 38, 88); lit(x, 24, 38, 88); }
  } else if (style === 'metal') {
    g.fillStyle = '#dfe3e5'; g.fillRect(0, 0, S, S); g.fillStyle = '#c6ccd0'; for (let x = 0; x < S; x += 8) g.fillRect(x, 8, 3, S);
    g.fillStyle = '#4b6171'; g.fillRect(16, 46, 40, 30); g.fillRect(74, 46, 40, 30); lit(16, 46, 40, 30); lit(74, 46, 40, 30);
  } else if (style === 'brick') {   // 紅磚老公寓：兩扇小窗，窗外有鐵窗
    g.fillStyle = '#b4644c'; g.fillRect(0, 0, S, S);
    for (let y = 8; y < S; y += 5) { g.fillStyle = 'rgba(232,214,196,.55)'; g.fillRect(0, y, S, 1); for (let x = (y / 5) % 2 ? 0 : 6; x < S; x += 12) g.fillRect(x, y, 1, 5); }
    speckle(g, S, S, 160, ['#a3553f', '#c27358', '#9b4c38'], 11, 2);
    for (const x of [12, 70]) { g.fillStyle = '#e9e3d6'; g.fillRect(x - 3, 31, 48, 62); g.fillStyle = '#3e4c58'; g.fillRect(x, 34, 42, 56); lit(x, 34, 42, 56); g.fillStyle = '#d9dcd8'; for (let k = x + 6; k < x + 42; k += 7) g.fillRect(k, 34, 2, 56); g.fillRect(x, 60, 42, 2); }
  } else if (style === 'mosaic') {   // 馬賽克小口磁磚：一整排橫向長窗
    g.fillStyle = '#d9d0bf'; g.fillRect(0, 0, S, S);
    const tc = ['#d2c8b6', '#ddd5c6', '#cfc5b0', '#e2dacb', '#c9c0ac']; for (let y = 8; y < S; y += 4) for (let x = 0; x < S; x += 4) { g.fillStyle = tc[(x * 7 + y * 13) % 5]; g.fillRect(x, y, 3, 3); }
    g.fillStyle = '#a9b3b8'; g.fillRect(0, 36, S, 52); g.fillStyle = '#4d6372'; g.fillRect(0, 39, S, 46); lit(0, 39, 62, 46); lit(66, 39, 62, 46);
    g.fillStyle = '#b9c2c6'; for (const x of [0, 32, 64, 96]) g.fillRect(x, 39, 3, 46); g.fillStyle = '#8a8f8a'; g.fillRect(0, 88, S, 4);
  } else if (style === 'balcony') {   // 有陽台的住宅：落地窗、陽台欄杆、盆栽
    g.fillStyle = '#efe7d8'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#41505c'; g.fillRect(10, 22, 108, 66); lit(10, 22, 52, 66); lit(66, 22, 52, 66); g.fillStyle = '#c9cdc8'; for (const x of [10, 37, 64, 91, 116]) g.fillRect(x, 22, 3, 66);
    g.fillStyle = '#f7f3ea'; g.fillRect(0, 84, S, 36); g.fillStyle = '#b8b0a2'; g.fillRect(0, 84, S, 3); g.fillStyle = 'rgba(90,96,100,.35)'; for (let x = 4; x < S; x += 9) g.fillRect(x, 90, 3, 26);
    for (const x of [18, 60, 102]) { g.fillStyle = '#4f8a46'; g.beginPath(); g.arc(x, 80, 7, 0, 7); g.fill(); g.fillStyle = '#a0522d'; g.fillRect(x - 5, 82, 10, 6); }
  } else {   // 台灣常見的磁磚公寓：鐵窗、冷氣機
    g.fillStyle = '#f2ece1'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(150,140,125,.28)'; g.lineWidth = 1;
    for (let y = 8; y < S; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
    for (let x = 0; x < S; x += 16) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, S); g.stroke(); }
    g.fillStyle = '#4a5866'; g.fillRect(14, 30, 70, 64); lit(14, 30, 70, 64);
    g.strokeStyle = '#d5d7d4'; g.lineWidth = 3; g.strokeRect(10, 26, 78, 72);
    for (let x = 10; x <= 88; x += 13) { g.beginPath(); g.moveTo(x, 26); g.lineTo(x, 98); g.stroke(); }
    g.fillStyle = '#f8f8f5'; g.fillRect(96, 58, 24, 18); g.fillStyle = '#c3c5c1'; for (let y = 60; y < 74; y += 3) g.fillRect(98, y, 20, 1);
  }
  g.fillStyle = style === 'glass' ? '#b7c2ca' : style === 'tile' ? '#c8bfb0' : style === 'brick' ? '#a7a39b' : '#b9b5ad'; g.fillRect(0, 0, S, 8);
  return { map: canvasTex(c, { rep: true }), emi: canvasTex(e, { rep: true }) };
}
const FAC = Object.fromEntries(['glass', 'office', 'stone', 'metal', 'tile', 'brick', 'mosaic', 'balcony'].map(s => [s, facadeStyle(s)]));

/* ---------------- shared materials & geometry helpers ---------------- */
const MAT = {
  ground: new THREE.MeshLambertMaterial({ color: 0x8e8d86 }),
  road: new THREE.MeshLambertMaterial({ map: TX.asphalt }),
  brick: new THREE.MeshLambertMaterial({ map: TX.brick }),
  tile: new THREE.MeshLambertMaterial({ map: TX.tile }),
  plaza: new THREE.MeshLambertMaterial({ map: TX.plaza }),
  curb: new THREE.MeshLambertMaterial({ color: 0xc3beb3 }),
  dash: new THREE.MeshBasicMaterial({ map: TX.dash, transparent: true, depthWrite: false }),
  yellow: new THREE.MeshBasicMaterial({ color: 0xe8b830 }),
  white: new THREE.MeshLambertMaterial({ color: 0xf2f2ee }),
  pillar: new THREE.MeshLambertMaterial({ color: 0xdcd5c7 }),
  dark: new THREE.MeshLambertMaterial({ color: 0x3b4148 }),
  metal: new THREE.MeshLambertMaterial({ color: 0x8c9399 }),
  tank: new THREE.MeshLambertMaterial({ color: 0xd6d9db }),
  shutter: new THREE.MeshLambertMaterial({ map: TX.shutter }),
  trunk: new THREE.MeshLambertMaterial({ color: 0x6b4f37 }),
  leaf: new THREE.MeshLambertMaterial({ color: 0x4f8a4a }),
  lampHead: new THREE.MeshLambertMaterial({ color: 0xf4f1e6, emissive: 0xffe2a0, emissiveIntensity: 0 }),
  water: new THREE.MeshLambertMaterial({ color: 0x3b7aa6, transparent: true, opacity: 0.92 }),
  quay: new THREE.MeshLambertMaterial({ color: 0xa6a59e }),
  apt: new THREE.MeshLambertMaterial({ map: FAC.tile.map, emissiveMap: FAC.tile.emi, emissive: 0xffe0a0, emissiveIntensity: 0, vertexColors: true }),
  aptB: new THREE.MeshLambertMaterial({ map: FAC.brick.map, emissiveMap: FAC.brick.emi, emissive: 0xffe0a0, emissiveIntensity: 0, vertexColors: true }),
  aptM: new THREE.MeshLambertMaterial({ map: FAC.mosaic.map, emissiveMap: FAC.mosaic.emi, emissive: 0xffe0a0, emissiveIntensity: 0, vertexColors: true }),
  aptK: new THREE.MeshLambertMaterial({ map: FAC.balcony.map, emissiveMap: FAC.balcony.emi, emissive: 0xffe0a0, emissiveIntensity: 0, vertexColors: true }),
  aptO: new THREE.MeshLambertMaterial({ map: FAC.office.map, emissiveMap: FAC.office.emi, emissive: 0xffe0a0, emissiveIntensity: 0, vertexColors: true }),
  depot: new THREE.MeshLambertMaterial({ map: FAC.metal.map, emissiveMap: FAC.metal.emi, emissive: 0xffe0a0, emissiveIntensity: 0, color: 0xc9d2d6 }),
};
const VCOL = new THREE.MeshLambertMaterial({ vertexColors: true });
const LAMP_POOL = new THREE.MeshBasicMaterial({ map: (() => { const cv = mkCanvas(64, 64), g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.45, 'rgba(255,200,130,.45)'); gr.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return canvasTex(cv); })(),
  transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });   // 路燈的光圈   // 頂點顏色的共用材質 (合成的網格)
// 把一個物件底下「沒有貼圖、不透明、不發光」的零件合成一個網格 (顏色寫進頂點)：外觀不變，draw call 從零件數變成 1。只用在不會個別動的零件
function mergeStatic(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), geos = [], kill = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible) return;
    for (let q = o; q && q !== root; q = q.parent) if (q.userData.keep) return;   // 會個別動的零件 (例如雷達) 不合併
    const m = o.material; if (Array.isArray(m) || m.map || m.transparent || !m.color || m.vertexColors || (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex())) return;
    let g = o.geometry.clone(); g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('uv1');
    const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = m.color.r; a[k * 3 + 1] = m.color.g; a[k * 3 + 2] = m.color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); geos.push(g); kill.push(o);
  });
  if (geos.length < 2) return root;
  const cast = kill.some(o => o.castShadow); kill.forEach(o => o.parent.remove(o));
  const mesh = new THREE.Mesh(mergeGeometries(geos), VCOL); mesh.castShadow = cast; mesh.receiveShadow = true; root.add(mesh); return root;
}
// 立方體，四個側面的貼圖依實際尺寸重複 (窗戶不會被拉長)，頂面與底面取樓板帶的顏色
function facadeBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    if (f === 2 || f === 3) { uv.setXY(i, 0.5, 0.97); continue; }
    const fw = f < 2 ? d : w; uv.setXY(i, uv.getX(i) * fw / 4, uv.getY(i) * h / 3.2);
  }
  return g;
}
function planeUV(w, h, ru, rv) { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv); return g; }
function flatRect(x0, z0, x1, z1, y, mat, ru = 1, rv = 1) {
  const m = new THREE.Mesh(planeUV(x1 - x0, z1 - z0, ru, rv), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; city.add(m); return m;
}
// 店的局部座標 (lx：沿著立面，lz：往馬路為正) → 世界座標
function worldOf(c, lx, lz) { return [c.front[0] + c.fz * lx + c.fx * lz, c.front[1] - c.fx * lx + c.fz * lz]; }
const COLL = [], COLLB = [];   // 撞牆用：店面 (一樓) 與整棟建築
function addColl(list, pts) { const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]); list.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }); }
const INST = { pillar: [], pillarR: [], pillarT: [], pillarB: [], ac: [], tank: [], lamp: [], tree: [], scooter: [] };
function instPush(list, x, y, z, ry = 0, s = [1, 1, 1], c = null) { list.push({ x, y, z, ry, s, c }); }
function buildInstanced(geo, mat, list, shadow = false) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const C = new THREE.Color(), anyC = list.some(o => o.c); list.forEach((o, i) => { Q.setFromEuler(E.set(0, o.ry, 0)); M4.compose(V.set(o.x, o.y, o.z), Q, S.set(...o.s)); m.setMatrixAt(i, M4); if (anyC) m.setColorAt(i, C.set(o.c || '#ffffff')); });   // 有的有顏色、有的沒有時，沒有的用白色 (不然會是黑的)
  m.castShadow = shadow; m.receiveShadow = true; city.add(m); return m;
}

/* ---------------- 招牌 ---------------- */
const SIGN_BG = {
  semi: ['#0d3f70', '#14508a', '#0f5c6e', '#1f437a', '#23356b'],
  tech: ['#c62828', '#1565c0', '#2e7d32', '#e65100', '#6a1b9a', '#00838f', '#ad1457'],
  fin: ['#7a1f1f', '#1f3a5f', '#2f4f3f', '#5a3e1b', '#3e2f5b'],
  port: ['#0d47a1', '#1b5e20', '#004d61'],
  life: ['#d84315', '#c69200', '#2e7d32', '#1565c0', '#c62828', '#6d4c41'],
  fill: ['#f2efe6', '#ffd54f', '#ffffff', '#e0f2f1', '#fff3e0'],
};
const TINTS = {
  glass: ['#7aa4c4', '#6b97b7', '#86aecb', '#5d8fa6', '#7895b8'], office: ['#e3e1dc', '#d6dbe0', '#e8e1d6', '#cfd6dc', '#ddd9cf'],
  stone: ['#f0e2c4', '#e6d8bb', '#ddd3c1', '#efdfc6', '#d9cdb9'], metal: ['#b9c7ce', '#a9bcc7', '#c7d0d4'], tile: ['#f3eadb', '#e8e1d4', '#fbf2e2', '#e6d6c2', '#dfe4e6', '#f1e1cf'],
  brick: ['#ffffff', '#f2e4dc', '#e9ddd6', '#fff3ea'], mosaic: ['#ffffff', '#f4efe2', '#e7efe9', '#f3e9e4', '#e9edf2'], balcony: ['#ffffff', '#f6efe1', '#eef3f2', '#fbf0e6'],
};
// 每條街有幾種外觀輪流用 (同一條街還是看得出風格，但不會每棟都一樣)
const STYLE_POOL = { semi: ['glass', 'glass', 'office'], tech: ['office', 'metal', 'mosaic', 'office'], fin: ['stone', 'stone', 'glass', 'office'], port: ['metal'], life: ['tile', 'brick', 'mosaic', 'balcony', 'tile'] };
const FILL_STYLES = ['tile', 'brick', 'mosaic', 'balcony', 'tile', 'brick'];
const shortName = n => n.replace(/-KY$/, '');
function fasciaTex(c, bg) {
  const pw = c.w - 0.5, H = 72, W = clamp(Math.round(H * pw / 0.95), 128, 2048), cv = mkCanvas(W, H), g = cv.getContext('2d');
  const fg = c.filler ? (bg === '#ffffff' || bg === '#f2efe6' ? '#c62828' : '#3a2a1a') : '#ffffff';
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, 6); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, H - 6, W, 6);
  g.fillStyle = fg; g.textBaseline = 'middle';
  const sz = Math.min(48, (W - (c.code ? 120 : 30)) / Math.max(2, c.name.length) * 1.05);
  g.font = `900 ${sz}px ${FONT}`; g.textAlign = 'center'; g.fillText(c.name, c.code ? (W - 90) / 2 : W / 2, H / 2 + 2);
  if (c.code) { g.font = `700 22px ${FONT}`; g.textAlign = 'right'; g.globalAlpha = 0.85; g.fillText(c.code, W - 16, H / 2 + 2); }
  return canvasTex(cv);
}
function vsignTex(text, bg, hS) {
  const W = 64, H = clamp(Math.round(W * hS / 1.3), 96, 512), cv = mkCanvas(W, H), g = cv.getContext('2d'), ch = [...shortName(text)];
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.strokeRect(5, 5, W - 10, H - 10);
  const sz = Math.min(44, (H - 24) / ch.length * 0.92); g.font = `900 ${sz}px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const step = (H - 20) / ch.length; ch.forEach((t, i) => g.fillText(t, W / 2, 10 + step * (i + 0.5)));
  return canvasTex(cv);
}
function stickerTex(c) {
  const ks = c.etfs, cv = mkCanvas(128 * ks.length, 48), g = cv.getContext('2d');
  ks.forEach((k, i) => {
    const x = i * 128; g.fillStyle = ETFS[k].color; roundRect(g, x + 4, 4, 120, 40, 9); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `900 20px ${FONT}`; g.textAlign = 'left'; g.fillText(k, x + 12, 25);
    g.font = `700 17px ${FONT}`; g.textAlign = 'right'; g.fillText(ETFS[k].w[c.name].toFixed(1) + '%', x + 116, 25);
  });
  return canvasTex(cv);
}
function roofSignTex(c, bg) {
  const cv = mkCanvas(512, 112), g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 112); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 100);
  g.fillStyle = '#fff'; g.font = `900 ${Math.min(76, 470 / c.name.length)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.name, 256, 60);
  return canvasTex(cv);
}
// 跑馬燈：整段文字畫一次，靠貼圖位移捲動
function marqueeDraw(m, text, color) {
  const g = m.cv.getContext('2d'); g.font = `700 22px ${FONT}`; const tw = Math.ceil(g.measureText(text).width + 40);
  if (m.cv.width !== tw) { m.cv.width = tw; m.tex.dispose(); m.tex = canvasTex(m.cv, { rep: true }); m.tex.wrapT = THREE.ClampToEdgeWrapping; m.mesh.material.map = m.tex; m.mesh.material.needsUpdate = true; }
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, tw, 32); g.font = `700 22px ${FONT}`; g.fillStyle = color; g.textBaseline = 'middle'; g.shadowColor = color; g.shadowBlur = 6; g.fillText(text, 20, 17); g.shadowBlur = 0;
  m.tex.needsUpdate = true; m.tex.repeat.set(m.pw / (tw / 32 * 0.34), 1);
}

/* ---------------- 街道：地面、馬路、人行道、騎樓 ---------------- */
const RUN_Z = -RR + 80;
/* 貨櫃車的路線：港區大道與北邊的街是同一條直線 (z = -R)，兩端各一棟有大門的建築 (西：都會物流中心，在金融街盡頭的轉角；東：港區貨櫃集散站，在港區大道盡頭)。
   車開進門裡就看不到，過一陣子再從另一線道開出來，不用處理轉彎 */
const TRK = { zW: -RR - 2.1, zE: -RR + 2.1, doorW: -(RR + L.shop), doorE: RR + SPUR.len + L.road, inset: 11 };
const DEPOT_CUT = [[TRK.doorW - 27.5, -(RR + L.shop) - 0.3, TRK.doorW, -(RR - L.cOut) + 0.6]];   // 物流中心的位置：背景的樓在這裡切掉   // 跑道中線 (機場東邊的樓在這條線上留空)
// 地標與工地的位置 (extras.part.js 蓋)：背景的樓在這裡切掉
const TOWER = { x: -38, z: RR + 104, r: 17 };   // 都會金融中心：廣場往南看、台積電後面的天際線
const SITE = { x0: -RR + 20.5, x1: -RR + 42, z0: -RR + 20.5, z1: -RR + 40 };   // 工地：西北角內側的街廓
DEPOT_CUT.push([TOWER.x - TOWER.r, TOWER.z - TOWER.r, TOWER.x + TOWER.r, TOWER.z + TOWER.r], [SITE.x0 - 1, SITE.z0 - 1, SITE.x1 + 1, SITE.z1 + 1]);
const BGB = [];   // 背景的樓 (extras.part.js 在屋頂放水塔、廣告看板、航空警示燈)
const SEA_SIDE = 2;   // 北邊是海：港區大道沿著海岸往東延伸
const SEA_O = L.front + L.dep + 16;   // 海岸線離中心線的距離
{
  const R = RR, E = R + 210, gb = [-E, -E, E, E];   // 地面鋪到外圍的樓後面
  if (SEA_SIDE === 0) gb[3] = R + SEA_O; else if (SEA_SIDE === 1) gb[2] = R + SEA_O; else if (SEA_SIDE === 2) gb[1] = -R - SEA_O; else gb[0] = -R - SEA_O;
  gb[2] = Math.max(gb[2], R + SPUR.len + 230);   // 東邊延伸到港區、機場和機場後面的樓
  flatRect(gb[0], gb[1], gb[2], gb[3], -0.02, MAT.ground);
  // 車道 (含十字路口)
  for (let i = 0; i < 4; i++) {
    const p = ringPt(i * LAY.side + R), long = 2 * R + 2 * L.road;
    const w = p.dx ? long : 2 * L.road, d = p.dx ? 2 * L.road : long;
    flatRect(p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2, 0, MAT.road, w / 8, d / 8);
  }
  // 人行道與騎樓 (外側與內側)
  for (const sg of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      const p = ringPt(i * LAY.side + R);
      const full = p.dx !== 0;   // 轉角只鋪一次，避免重疊閃爍
      const seg = (o0, o1, mat, rep, y) => {
        const len = sg > 0 ? 2 * (R + (full ? o1 : o0)) : 2 * (R - (full ? o0 : o1)), cx = p.x + p.nx * sg * (o0 + o1) / 2, cz = p.z + p.nz * sg * (o0 + o1) / 2, wd = o1 - o0;
        const w = p.dx ? len : wd, d = p.dx ? wd : len;
        flatRect(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y, mat, w / rep, d / rep);
      };
      seg(L.road, L.front, MAT.brick, 2, 0.04);
      seg(L.front, L.shop + 0.2, MAT.tile, 1.2, 0.035);
      seg(L.road, L.road + 0.25, MAT.curb, 1, 0.06);
    }
  }
  // 標線：中央雙黃線 (轉角的斑馬線、停止線前留空；南邊在廣場前的斑馬線斷開)
  for (let i = 0; i < 4; i++) {
    const e = R - L.road - 4.9, segs = i === 0 ? [[-e, -3.2], [3.2, e]] : [[-e, e]];
    for (const [t0, t1] of segs) {
      const p = ringPt(i * LAY.side + R + (t0 + t1) / 2), len = t1 - t0;
      for (const o of [-0.12, 0.12]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(p.dx ? len : 0.1, p.dx ? 0.1 : len), MAT.yellow); m.rotation.x = -Math.PI / 2; m.position.set(p.x + p.nx * o, 0.02, p.z + p.nz * o); city.add(m); }
    }
  }
}
// 港區大道：車道、人行道、騎樓 (從東北角往東)，畫得比回字型街稍高，蓋過轉角重疊的地方
{
  const x0 = RR + L.road, x1 = RR + SPUR.len, z = -RR;
  flatRect(x0 - 0.01, z - L.road, x1 + L.road, z + L.road, 0.065, MAT.road, (x1 - x0) / 8, 1);
  for (const sg of [1, -1]) {
    const band = (o0, o1, y, mat, rep) => { const za = z - sg * o0, zb = z - sg * o1; flatRect(x0 + (mat === MAT.curb ? 0 : 0.25), Math.min(za, zb), x1 + L.road, Math.max(za, zb), y, mat, (x1 - x0) / rep, Math.abs(o1 - o0) / rep); };
    band(L.road, L.front, 0.07, MAT.brick, 2); band(L.front, L.shop + 0.2, 0.068, MAT.tile, 1.2); band(L.road, L.road + 0.25, 0.075, MAT.curb, 1);
  }
  for (const o of [-0.12, 0.12]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 4, 0.1), MAT.yellow); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2 + 2, 0.072, z + o); city.add(m); }
}
/* ---------------- 斑馬線與紅綠燈 ----------------
   斑馬線的白色條紋和車流同方向 (沿著馬路)，一條一條排過整條路。四個轉角的兩條腿、廣場前各有一條，
   每組號誌：汽車綠燈 → 黃燈 → 全紅 → 行人綠燈 (最後幾秒小綠人閃爍) → 全紅。轉角兩條斑馬線同一組號誌。
   港區大道路口的斑馬線沒有號誌 (貨櫃車不會開到路口)。 */
const SIGC = [], XW = [], STOPL = [];
let SIG_T = 0;
function mkSig(G, P, off) { const c = { G, Y: 3, A: 2, P, F: 4, off, busy: 0, lamps: [], st: '', fl: null }; c.cyc = G + c.Y + c.A + P + c.A; SIGC.push(c); return c; }
function sigState(c) {   // 回傳 [狀態, 這個狀態還剩幾秒]：G 汽車綠、Y 黃、R 全紅、P 行人綠、PF 行人綠閃
  let t = ((SIG_T + c.off) % c.cyc + c.cyc) % c.cyc;
  for (const [k, d] of [['G', c.G], ['Y', c.Y], ['R', c.A], ['P', c.P - c.F], ['PF', c.F], ['R', c.A]]) { if (t < d) return [k, d - t, t]; t -= d; }
  return ['R', 0, 0];
}
const nearXW = (s, m) => XW.some(x => x.u == null && Math.abs(((s - x.s) % LAY.P + LAY.P * 1.5) % LAY.P - LAY.P / 2) < x.h + m);
{
  for (let i = 0; i < 4; i++) { const c = mkSig(18, 12, i * 9.5); for (const e of [-1, 1]) XW.push({ s: i * LAY.side + e * (L.road + 2.1), h: 1.6, ctrl: c, e, dirs: [-e] }); }   // 轉角：開向轉角的車要停
  XW.push({ s: RR, h: 2.0, ctrl: mkSig(16, 11, 4), e: -1, dirs: [1, -1] });   // 廣場前
  XW.push({ u: L.road + 2.1, h: 1.6, ctrl: null });   // 港區大道路口

  const bars = [], add = (geo) => bars.push(geo);
  const rectG = (cx, cz, w, d, y) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(cx, y, cz); return g; };
  for (const x of XW) {
    if (x.u != null) {   // 港區大道：路沿著 x 方向
      for (let o = -L.road + 0.55; o <= L.road - 0.5; o += 0.9) add(rectG(RR + x.u, -RR + o, 2 * x.h, 0.45, 0.08));
      continue;
    }
    for (let o = -L.road + 0.55; o <= L.road - 0.5; o += 0.9) { const p = ringPt(x.s, o); add(rectG(p.x, p.z, p.dx ? 2 * x.h : 0.45, p.dx ? 0.45 : 2 * x.h, 0.026)); }
    for (const d of x.dirs) {   // 停止線 (只畫來車那半邊)
      const ss = x.s - d * (x.h + 0.9), p = ringPt(ss, d * (L.road / 2 + 0.05)); STOPL.push({ s: ss, dir: d, ctrl: x.ctrl });
      add(rectG(p.x, p.z, p.dx ? 0.4 : L.road - 0.5, p.dx ? L.road - 0.5 : 0.4, 0.026));
    }
  }
  const zm = new THREE.Mesh(mergeGeometries(bars), MAT.white); zm.receiveShadow = true; city.add(zm);

  // 號誌桿、燈箱 (合成一個網格)；燈號用 InstancedMesh，換燈只改顏色
  const parts = [], col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
  const box = (w, h, d, x, y, z, yaw, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(yaw); g.translate(x, y, z); parts.push(col(g.toNonIndexed(), hex)); };
  const cyl = (r, h, x, y, z, hex) => { const g = new THREE.CylinderGeometry(r, r, h, 8); g.translate(x, y, z); parts.push(col(g.toNonIndexed(), hex)); };
  const lampsCar = [], lampsStand = [], lampsWalk = [];
  const faceYaw = (fx, fz) => Math.atan2(fx, fz);
  for (const x of XW) {
    if (!x.ctrl) continue;
    const poles = new Map();
    for (const d of x.dirs) poles.set(d, { ss: x.s - d * (x.h + 0.9), sg: d, car: d });
    if (x.dirs.length === 1) poles.set(-x.dirs[0], { ss: x.s - x.dirs[0] * (x.h + 0.9), sg: -x.dirs[0], car: 0 });
    for (const pl of poles.values()) {
      const q = ringPt(pl.ss), P0 = ringPt(pl.ss, pl.sg * (L.road + 0.75)), tall = pl.car ? 5.7 : 3.2;
      cyl(0.085, tall, P0.x, tall / 2, P0.z, '#59606a');
      COLL.push({ x0: P0.x - 0.15, x1: P0.x + 0.15, z0: P0.z - 0.15, z1: P0.z + 0.15 });
      if (pl.car) {   // 懸臂與橫式燈箱，面向開過來的車
        const d = pl.car, fx = -d * q.dx, fz = -d * q.dz, yaw = faceYaw(fx, fz);
        const H = ringPt(pl.ss, d * 2.45), armL = L.road + 0.75 - 1.85, A = ringPt(pl.ss, d * (L.road + 0.75 - armL / 2));
        box(armL, 0.12, 0.12, A.x, 5.55, A.z, Math.atan2(-q.nz, q.nx), '#59606a');
        box(1.05, 0.38, 0.28, H.x, 5.3, H.z, yaw, '#1b1e23');
        box(1.15, 0.05, 0.36, H.x, 5.51, H.z, yaw, '#1b1e23');   // 遮陽板
        const Rx = -d * q.dz, Rz = d * q.dx;   // 駕駛的右手邊 (行進方向 g = d·路的方向，右 = (-g.z, g.x))；紅燈在左、綠燈在右
        [['r', -0.32], ['y', 0], ['g', 0.32]].forEach(([k, o]) => lampsCar.push({ ctrl: x.ctrl, k, x: H.x + Rx * o + fx * 0.145, y: 5.3, z: H.z + Rz * o + fz * 0.145, yaw }));
      }
      // 行人號誌：面向對面 (站在這一側等的人看對面那一支)
      const fx = -pl.sg * q.nx, fz = -pl.sg * q.nz, yaw = faceYaw(fx, fz), Q = ringPt(pl.ss, pl.sg * (L.road + 0.75) - pl.sg * 0.16);
      box(0.36, 0.7, 0.22, Q.x, 2.75, Q.z, yaw, '#1b1e23');
      lampsStand.push({ ctrl: x.ctrl, k: 'ps', x: Q.x + fx * 0.115, y: 2.92, z: Q.z + fz * 0.115, yaw });
      lampsWalk.push({ ctrl: x.ctrl, k: 'pw', x: Q.x + fx * 0.115, y: 2.58, z: Q.z + fz * 0.115, yaw });
    }
  }
  const sm = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true })); sm.castShadow = true; city.add(sm);
  const figTex = (walk) => {   // 小綠人 (走路) 與紅色站立的人
    const cv = mkCanvas(64, 64), g = cv.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 7;
    g.beginPath(); g.arc(32, 11, 6.5, 0, 7); g.fill();
    const ln = (a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
    if (walk) { ln(32, 21, 29, 38); ln(29, 38, 20, 56); ln(29, 38, 41, 55); ln(31, 24, 21, 36); ln(31, 24, 42, 33); }
    else { ln(32, 21, 32, 39); ln(29, 39, 27, 58); ln(35, 39, 37, 58); ln(30, 24, 24, 40); ln(34, 24, 40, 40); }
    return canvasTex(cv);
  };
  const inst = (geo, mat, list) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color(0x222222);
    list.forEach((l, i) => { M4.compose(V.set(l.x, l.y, l.z), Q.setFromEuler(E.set(0, l.yaw, 0)), S); m.setMatrixAt(i, M4); m.setColorAt(i, C); l.ctrl.lamps.push({ m, i, k: l.k }); });
    city.add(m); return m;
  };
  inst(new THREE.CircleGeometry(0.12, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), lampsCar);
  inst(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: figTex(false), transparent: true, alphaTest: 0.3, toneMapped: false }), lampsStand);
  inst(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: figTex(true), transparent: true, alphaTest: 0.3, toneMapped: false }), lampsWalk);
}
const SIG_ON = { r: new THREE.Color(1.6, 0.12, 0.08), y: new THREE.Color(1.6, 1.0, 0.05), g: new THREE.Color(0.1, 1.5, 0.55), ps: new THREE.Color(1.6, 0.15, 0.1), pw: new THREE.Color(0.15, 1.5, 0.45) };
const SIG_OFF = { r: new THREE.Color(0.2, 0.05, 0.05), y: new THREE.Color(0.2, 0.15, 0.04), g: new THREE.Color(0.04, 0.17, 0.09), ps: new THREE.Color(0.17, 0.05, 0.05), pw: new THREE.Color(0.05, 0.15, 0.08) };
function sigUpdate(dt) {
  SIG_T += dt;
  for (const c of SIGC) {
    const [st, , el] = sigState(c), fl = st === 'PF' ? Math.floor(el / 0.45) % 2 === 0 : null;
    if (st === c.st && fl === c.fl) continue;
    c.st = st; c.fl = fl;
    const on = { r: st !== 'G' && st !== 'Y', y: st === 'Y', g: st === 'G', pw: st === 'P' || (st === 'PF' && fl), ps: !(st === 'P' || st === 'PF') };
    const dirty = new Set();
    for (const l of c.lamps) { l.m.setColorAt(l.i, (on[l.k] ? SIG_ON : SIG_OFF)[l.k]); dirty.add(l.m); }
    for (const m of dirty) m.instanceColor.needsUpdate = true;
  }
}
// 號誌讓車子能開的最高速度：紅燈、或黃燈時還停得下來，就在停止線前停好 (減速度約 5 m/s²)
function sigLimit(v) {
  let lim = Infinity; const front = v.front ?? (v.kind === 'car' ? 2.2 : 1.0);
  for (const l of STOPL) {
    if (l.dir !== v.dir) continue;
    const dist = modP((l.s - v.s) * v.dir) - front; if (dist < 0 || dist > 45) continue;
    let [st] = sigState(l.ctrl); if (st === 'G' && l.ctrl.busy > 0) st = 'R';   // 還有人在斑馬線上
    if (st === 'G' || (st === 'Y' && dist - 0.3 < v.v * v.v / 10)) continue;
    lim = Math.min(lim, Math.sqrt(Math.max(0, 10 * (dist - 0.3))));
  }
  return lim;
}

/* ---------------- 建築的立體細節：鐵窗、冷氣、女兒牆、頂樓加蓋、天線 ----------------
   每棟樓算好以後依所在的街 (回字型的四邊與港區) 合成網格：鐵窗一種材質 (鏤空的欄杆貼圖)、其他細節一種 (頂點顏色)，
   一條街只多 2 個 draw call，看不到的那幾條街整個被視錐剔除 */
const DET = { cage: {}, solid: {}, sign: {}, floor: {}, poster: {} };
// 樓上的直式小招牌 (補習班、牙醫…都是通用名稱，不是真的店)：10 種畫在同一張貼圖上
const UPSIGNS = [['英數補習班', '#1f5fa8'], ['牙醫診所', '#2b8a57'], ['美髮', '#b0306a'], ['小兒科', '#d07a12'], ['中醫', '#7a2e2e'], ['鋼琴教室', '#5b3f8c'], ['旅社', '#a8322b'], ['眼科', '#13707a'], ['麻將', '#3b6b2e'], ['卡拉OK', '#c0392b']];
const UPSIGN_TEX = (() => {
  const cv = mkCanvas(640, 256), g = cv.getContext('2d');
  UPSIGNS.forEach(([t, bg], i) => {
    const x = i * 64; g.fillStyle = bg; g.fillRect(x, 0, 64, 256); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.strokeRect(x + 5, 5, 54, 246);
    const ch = [...t], fs = Math.min(46, 226 / ch.length); g.fillStyle = '#ffffff'; g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    ch.forEach((c, k) => g.fillText(c, x + 32, 128 + (k - (ch.length - 1) / 2) * fs * 1.02));
  });
  return canvasTex(cv);
})();
const UPSIGN_MAT = new THREE.MeshLambertMaterial({ map: UPSIGN_TEX, emissiveMap: UPSIGN_TEX, emissive: 0xffffff, emissiveIntensity: 0.25 });
const CAGE_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: 0.5, map: (() => {
  const cv = mkCanvas(64, 64), g = cv.getContext('2d'); g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 4); g.fillRect(0, 60, 64, 4); g.fillRect(0, 0, 4, 64); g.fillRect(60, 0, 4, 64); g.fillRect(0, 30, 64, 3);
  for (let x = 10; x < 60; x += 8) g.fillRect(x, 0, 2, 64);
  for (let x = 6; x < 60; x += 16) { g.beginPath(); g.arc(x + 4, 16, 4, 0, 7); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }   // 鐵窗上常見的花紋
  return canvasTex(cv);
})() });
const DET_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
function detBox(list, c, w, h, d, lx, y, lz, hex, ry = 0) {   // 店的局部座標 (lx 沿著立面、lz 往馬路為正) 放一個方塊
  const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(lx, y, lz); g.rotateY(c.rotY); g.translate(c.front[0], 0, c.front[1]);
  const col = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g.toNonIndexed());   // 全部轉成非索引，才能和其他形狀 (多面體沒有索引) 合在一起
}
function storeDetails(c, style, w, H, h0, tint) {
  const key = c.u != null ? 4 : c.side, cage = (DET.cage[key] ||= []), solid = (DET.solid[key] ||= []), r = rng(h0 ^ 0x5bd1e995), wb = w - 0.12, nF = Math.round((H - 3.6) / 3.2);
  const nb = Math.floor(wb / 4 + 0.001), x0 = -wb / 2, cageCol = pick(['#e4e7e7', '#c9ced1', '#8d9499', '#6c7176'], h0 >> 3);
  // 窗戶位置 (和立面貼圖對齊)：[窗戶中心離開間左邊幾公尺, 寬, 中心離樓層頂幾公尺, 高]
  const WIN = { tile: [[1.535, 2.3, 1.55, 1.75]], brick: [[1.03, 1.45, 1.55, 1.55], [2.84, 1.45, 1.55, 1.55]] }[style];
  if (WIN) for (let f = 0; f < nF; f++) for (let b = 0; b < nb; b++) for (const [cx, ww, cy, hh] of WIN) {
    if (r() < 0.42) continue;
    const top = 3.6 + (f + 1) * 3.2, y0 = Math.max(top - cy - hh / 2, 4.75), y1 = top - cy + hh / 2; detBox(cage, c, ww, y1 - y0, 0.34, x0 + b * 4 + cx, (y0 + y1) / 2, 0.17, cageCol);   // 鐵窗的下緣不壓到一樓招牌 (最高 4.62 公尺)
    if (style === 'brick' && f > 0 && r() < 0.35) detBox(solid, c, 0.72, 0.46, 0.5, x0 + b * 4 + cx + (r() < 0.5 ? -0.2 : 0.2), top - cy - hh / 2 - 0.4, 0.25, '#eeeeea');   // 窗型冷氣
  }
  if (style === 'mosaic' || style === 'office' || style === 'balcony') for (let f = 0; f < nF; f++) for (let b = 0; b < nb; b++) if (r() < 0.3) detBox(solid, c, 0.8, 0.55, 0.32, x0 + b * 4 + 3.4, 3.6 + f * 3.2 + 1.4, 0.17, '#f0f0ec');   // 分離式冷氣室外機 (樓層中間，不壓到一樓招牌)
  if (style === 'balcony') for (let f = 0; f < nF; f++) detBox(solid, c, wb - 0.2, 0.12, 0.9, 0, 3.6 + f * 3.2 + 0.06, 0.45, '#d8d2c6');   // 陽台樓板
  // 女兒牆 (玻璃帷幕的大樓沒有)
  if (style !== 'glass') {
    const pc = '#' + tint.clone().multiplyScalar(0.86).getHexString(), ph = 0.85;
    detBox(solid, c, wb, ph, 0.2, 0, H + ph / 2, -0.1, pc); detBox(solid, c, wb, ph, 0.2, 0, H + ph / 2, -L.dep + 0.1, pc);
    detBox(solid, c, 0.2, ph, L.dep, -wb / 2 + 0.1, H + ph / 2, -L.dep / 2, pc); detBox(solid, c, 0.2, ph, L.dep, wb / 2 - 0.1, H + ph / 2, -L.dep / 2, pc);
  }
  // 頂樓加蓋：鐵皮屋 (藍、橘、綠色的浪板屋頂)
  if (['tile', 'brick', 'mosaic', 'balcony'].includes(style) && r() < 0.5 && wb > 6) {
    const sw = wb * (0.45 + r() * 0.3), sd = L.dep * (0.4 + r() * 0.2), sx = (r() - 0.5) * (wb - sw - 0.6), sz = -L.dep + sd / 2 + 0.5, roofC = pick(['#3f6d9e', '#c9652f', '#5f8b4c', '#9aa3aa', '#3f6d9e'], h0 >> 9);
    detBox(solid, c, sw, 2.3, sd, sx, H + 1.15, sz, pick(['#d9d4c7', '#b8c0c5', '#e2dccd'], h0 >> 11));
    detBox(solid, c, sw + 0.5, 0.14, sd + 0.6, sx, H + 2.42, sz, roofC, 0);
    detBox(solid, c, 0.9, 1.9, 0.06, sx + sw / 2 - 0.8, H + 0.95, sz + sd / 2 + 0.01, '#6d5a48');   // 門
  }
  if (nF >= 1 && style !== 'glass' && (c.filler ? r() < 0.75 : c.tier === 's' && r() < 0.45)) {   // 樓上的直式小招牌 (樓上的補習班、診所…)：凸出立面，兩面都看得到；公司的店掛在公司直式招牌的另一側
    const k = Math.floor(r() * UPSIGNS.length), hS = Math.min(2.8, nF * 3.2 - 0.6), geo = new THREE.BoxGeometry(0.16, hS, 0.85), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4); if (f < 2) uv.setXY(i, (k + 0.06 + uv.getX(i) * 0.88) / UPSIGNS.length, 0.02 + uv.getY(i) * 0.96); else uv.setXY(i, (k + 0.5) / UPSIGNS.length, 0.01); }
    const sx = (wb / 2 - 0.45) * (c.filler ? (h0 % 3 === 0 ? -1 : 1) : (h0 % 2 ? -1 : 1)); geo.translate(sx, 4.95 + hS / 2, 0.55); geo.rotateY(c.rotY); geo.translate(c.front[0], 0, c.front[1]); geo.deleteAttribute('normal'); geo.computeVertexNormals();
    (DET.sign[key] ||= []).push(geo);
  }
  if (r() < 0.3) { const ax = (r() - 0.5) * (wb - 2); detBox(solid, c, 0.07, 3.2, 0.07, ax, H + 1.6, -L.dep * 0.3, '#8b9196'); detBox(solid, c, 1.1, 0.05, 0.05, ax, H + 2.8, -L.dep * 0.3, '#8b9196'); }   // 天線
  if (style !== 'glass' && r() < 0.5) detBox(solid, c, 0.14, H - 3.7, 0.14, wb / 2 - 0.25, 3.65 + (H - 3.7) / 2, 0.07, '#9aa0a5');   // 排水管
}
// 一樓店面的替身：每家店玻璃後面 3 公分放一片一樣貼圖的面，依街合成一個網格。近的時候被真正的玻璃 (會依漲跌變亮變暗) 蓋住，
// 遠的時候真正的玻璃隱藏，替身還在，一樓不會突然變空
const PROXY = {}, PROXY_MAT = new THREE.MeshLambertMaterial({ map: TX.shop, emissiveMap: TX.shopE, emissive: 0xfff1d0, emissiveIntensity: 0.4 });
function groundProxy(c, w, sk) {
  const g = shopUV(new THREE.PlaneGeometry(w - 0.12, 3.6), w - 0.12, sk); g.translate(0, 1.8, -L.arc - 0.03); g.rotateY(c.rotY); g.translate(c.front[0], 0, c.front[1]);
  (PROXY[c.u != null ? 4 : c.side] ||= []).push(g);
}
// 騎樓：每家店的地磚 (花樣與高度不同，像台灣騎樓的高低差)、柱子上的海報、門口的擺設 (盆栽、立牌、飲料冰箱、桌椅、水果箱)
function arcadeDetails(c, w, h0, sk, np, pst) {
  const key = c.u != null ? 4 : c.side, r = rng(h0 ^ 0x2f6b1d), solid = (DET.solid[key] ||= []);
  { // 地磚：薄薄一塊方塊，頂面用花樣、側面用水泥
    const fh = 0.045 + (h0 % 4) * 0.015, row = (h0 >>> 3) % 4, b = new THREE.BoxGeometry(w - 0.02, fh, L.arc), uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4), top = f === 2, rr = top ? row : 4, u = uv.getX(i), v = uv.getY(i); uv.setXY(i, top ? u * w / 2 : u, (4 - rr + 0.02 + v * 0.96) / 5); }
    b.translate(0, fh / 2, -L.arc / 2); b.rotateY(c.rotY); b.translate(c.front[0], 0, c.front[1]); (DET.floor[key] ||= []).push(b);
  }
  if (pst !== 'pillarR' && pst !== 'pillarB') for (let i = 0; i < np; i++) if (r() < 0.28) {   // 海報貼在柱子朝馬路的那一面
    const k = Math.floor(r() * POSTERS.length), g = new THREE.PlaneGeometry(0.36, 0.54), uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (k + uv.getX(j)) / POSTERS.length);
    g.translate(-w / 2 + 0.3 + i * (w - 0.6) / (np - 1), 1.55, -0.28 + 0.245); g.rotateY(c.rotY); g.translate(c.front[0], 0, c.front[1]); (DET.poster[key] ||= []).push(g);
  }
  const kind = SHOP_KINDS[sk], zIn = -L.arc + 0.45;
  const put = (geo, lx, y, lz, hex, ry = 0, coll = 0) => {
    geo.rotateY(ry); geo.translate(lx, y, lz); geo.rotateY(c.rotY); geo.translate(c.front[0], 0, c.front[1]);
    const col = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let k2 = 0; k2 < n; k2++) { a[k2 * 3] = col.r; a[k2 * 3 + 1] = col.g; a[k2 * 3 + 2] = col.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); solid.push(geo.index ? geo.toNonIndexed() : geo);
    if (coll) { const [x, z] = worldOf(c, lx, lz); COLL.push({ x0: x - coll, x1: x + coll, z0: z - coll, z1: z + coll }); }
  };
  const box = (bw, bh, bd) => new THREE.BoxGeometry(bw, bh, bd), cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
  const slots = [-w / 2 + 1.1, w / 2 - 1.1];
  if (!c.filler) return;   // 公司的店門口兩側改放各行業的擺設 (storefront)
  for (const lx of slots) {
    const t = r(); if (t < 0.35) continue;
    if (kind === 'cafe' && t < 0.75) {   // 桌子與塑膠椅
      put(cyl(0.38, 0.38, 0.04, 14), lx, 0.72, zIn + 0.6, '#e8e2d6'); put(cyl(0.05, 0.05, 0.7), lx, 0.35, zIn + 0.6, '#777b80');
      for (const [dx, dz] of [[-0.55, 0], [0.55, 0], [0, 0.55]]) { put(cyl(0.17, 0.15, 0.42, 10), lx + dx, 0.21, zIn + 0.6 + dz, pick(['#d9342b', '#2f6fd6', '#f2b632'], Math.floor(r() * 9))); }
      const [x, z] = worldOf(c, lx, zIn + 0.6); COLL.push({ x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 });
    } else if (kind === 'mart' && t < 0.7) {   // 飲料冰箱
      put(box(0.7, 1.7, 0.6), lx, 0.85, zIn + 0.05, '#f4f6f7', 0, 0.45); put(box(0.56, 1.3, 0.02), lx, 0.95, zIn + 0.36, '#3c5a6e');
      for (let y = 0.45; y < 1.5; y += 0.26) put(box(0.5, 0.05, 0.01), lx, y, zIn + 0.375, pick(['#e74c3c', '#2ecc71', '#f1c40f', '#3498db'], Math.floor(y * 10)));
    } else if (/水果/.test(c.name || '') || (kind === 'half' && t < 0.6)) {   // 箱子 (水果行放水果)
      for (let k2 = 0; k2 < 3; k2++) { put(box(0.6, 0.32, 0.45), lx - 0.65 + k2 * 0.65, 0.16, zIn + 0.1, '#a47a4a', 0, 0); if (/水果/.test(c.name || '')) for (let m = 0; m < 6; m++) put(new THREE.SphereGeometry(0.07, 6, 5), lx - 0.85 + k2 * 0.65 + (m % 3) * 0.18, 0.36, zIn + (m < 3 ? 0 : 0.18), pick(['#e8452c', '#f39c12', '#f7dc3b', '#7bc043'], k2 + m)); }
      const [x, z] = worldOf(c, lx, zIn + 0.1); COLL.push({ x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 });
    } else if (kind === 'bank' && t < 0.75) {   // 提款機
      put(box(0.8, 1.6, 0.6), lx, 0.8, zIn + 0.05, '#c8ced3', 0, 0.45); put(box(0.5, 0.36, 0.02), lx, 1.15, zIn + 0.36, '#2c5a85'); put(box(0.84, 0.18, 0.66), lx, 1.69, zIn + 0.05, '#1f4e8c');
    } else if (kind === 'auto') {   // 汽車展示：門口空著
    } else if (t < 0.7 || kind === 'lobby' || kind === 'lab') {   // 盆栽
      put(cyl(0.24, 0.18, 0.42, 10), lx, 0.21, zIn, pick(['#b5653e', '#7d8a92', '#e8e2d6'], Math.floor(r() * 9)), 0, 0.3); put(new THREE.IcosahedronGeometry(0.42, 0), lx, 0.78, zIn, pick(['#3f7d3a', '#4f8f45', '#2f6a33'], Math.floor(r() * 9)));
    } else {   // A 字立牌
      const col = pick(['#2f3a33', '#f4f1e6', '#c8261e'], Math.floor(r() * 9)), g1 = box(0.6, 0.9, 0.04); g1.rotateX(0.22); put(g1, lx, 0.45, zIn + 0.85, col); const g2 = box(0.6, 0.9, 0.04); g2.rotateX(-0.22); put(g2, lx, 0.45, zIn + 0.6, col, 0, 0.35);
    }
  }
}
function buildDetails() {
  for (const list of Object.values(DET.floor)) { const m = new THREE.Mesh(mergeGeometries(list), FLOOR_MAT); m.receiveShadow = true; city.add(m); }
  for (const list of Object.values(DET.poster)) { const m = new THREE.Mesh(mergeGeometries(list), POSTER_MAT); city.add(m); }
  for (const list of Object.values(PROXY)) { const m = new THREE.Mesh(mergeGeometries(list), PROXY_MAT); m.receiveShadow = true; city.add(m); }
  for (const [kind, mat] of [['cage', CAGE_MAT], ['solid', DET_MAT], ['sign', UPSIGN_MAT], ['glow', GLOW_MAT], ['glassy', GLASSY_MAT]]) for (const list of Object.values(DET[kind])) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = false; m.receiveShadow = true; city.add(m); DET[kind + 'M'] = (DET[kind + 'M'] || []).concat(m);   // 細節很小，不畫影子 (省一次影子的繪製)
  }
}

/* ---------------- 樓的本體 (InstancedMesh)：每種外觀一個網格，大小、顏色、晚上窗戶的亮度都是每一棟自己的 instance 屬性 ----------------
   貼圖依每一面的實際尺寸重複 (和 facadeBox 一樣，在 shader 裡算)，看起來和原本一棟一個網格完全一樣，但 170 棟樓從 170 個 draw call 變成最多 8 個 */
const BODY = {};
function bodyInstance(style, c, w, h, d, y, tint) {
  const M = new THREE.Matrix4().compose(new THREE.Vector3(0, y, -d / 2), new THREE.Quaternion(), new THREE.Vector3(w, h, d));
  M.premultiply(new THREE.Matrix4().makeRotationY(c.rotY)).premultiply(new THREE.Matrix4().makeTranslation(c.front[0], 0, c.front[1]));
  const list = (BODY[style] ||= { items: [] }), it = { style, i: list.items.length, M, size: [w, h, d], color: tint.clone(), emi: 0, name: null };
  list.items.push(it); return it;
}
function bodyMaterial(style) {
  const m = new THREE.MeshLambertMaterial({ map: FAC[style].map, emissiveMap: FAC[style].emi, emissive: 0xffe0a0, emissiveIntensity: 1 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 aSize;\nattribute float aEmi;\nvarying float vEmi;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec2 sc = abs(normal.x) > 0.5 ? vec2(aSize.z / 4.0, aSize.y / 3.2) : vec2(aSize.x / 4.0, aSize.y / 3.2);
        vec2 u2 = abs(normal.y) > 0.5 ? vec2(0.5, 0.97) : uv * sc;
        #ifdef USE_MAP
        vMapUv = u2;
        #endif
        #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = u2;
        #endif
        vEmi = aEmi; }`);
    sh.fragmentShader = 'varying float vEmi;\n' + sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vEmi;');
  };
  return m;
}
function buildBodies() {
  for (const [style, list] of Object.entries(BODY)) {
    const n = list.items.length, geo = new THREE.BoxGeometry(1, 1, 1), size = new Float32Array(n * 3), emi = new Float32Array(n);
    list.items.forEach((it, i) => size.set(it.size, i * 3));
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 3)); geo.setAttribute('aEmi', new THREE.InstancedBufferAttribute(emi, 1));
    const mesh = new THREE.InstancedMesh(geo, bodyMaterial(style), n); mesh.castShadow = true; mesh.receiveShadow = true;
    list.items.forEach((it, i) => { mesh.setMatrixAt(i, it.M); mesh.setColorAt(i, it.color); emi[i] = it.emi; });
    mesh.userData.stores = list.items.map(it => it.name); mesh.computeBoundingSphere(); city.add(mesh);
    list.mesh = mesh; list.emi = geo.attributes.aEmi;
  }
}
function setBody(it, emi, color) {
  it.emi = emi; it.color.copy(color); const list = BODY[it.style]; if (!list || !list.mesh) return;
  list.emi.array[it.i] = emi; list.emi.needsUpdate = true; list.mesh.setColorAt(it.i, color); list.mesh.instanceColor.needsUpdate = true;
}
const storeOfHit = h => !h ? null : h.object.isInstancedMesh ? (h.object.userData.stores ? h.object.userData.stores[h.instanceId] : null) : h.object.userData.store;

__STOREFRONT_PART__
/* ---------------- 店 ---------------- */
const B = {}, BF = [];   // 公司的店 (名稱 → 執行期資料)、一般小店
const shopkeepers = [];
function buildStore(c) {
  const g = new THREE.Group(); g.position.set(c.front[0], 0, c.front[1]); g.rotation.y = c.rotY; city.add(g);
  // 細節依大小分三級，越小的越早隱藏 (遠到只剩幾個像素才消失，霧也會先蓋住)：小 (貼紙、彩帶、鐵捲門) 55 公尺、中 (一樓玻璃、招牌、跑馬燈) 105 公尺、大 (直式招牌、屋頂招牌) 150 公尺
  const det = new THREE.Group(), detS = new THREE.Group(), detL = new THREE.Group(); g.add(det, detS, detL);
  const w = c.w, H = 3.6 + (c.fl - 1) * 3.2, h0 = hashStr(c.name);
  const style = c.filler ? pick(FILL_STYLES, h0 >> 5) : c.tier === 'xl' ? 'glass' : pick(STYLE_POOL[c.d] || ['tile'], h0 >> 7);
  const tint = new THREE.Color(pick(TINTS[style], h0 >> 3));
  const fac = { emissiveIntensity: 0, color: tint.clone() };   // 樓的亮度與顏色 (lightStore 寫進 instance 屬性)
  storeDetails(c, style, w, H, h0, tint);
  const bodyI = bodyInstance(style, c, w - 0.12, H - 3.6, L.dep, 3.6 + (H - 3.6) / 2, tint);   // 樓的本體：同一種外觀的樓用 InstancedMesh 一次畫完 (見 buildBodies)
  const sk = SHOP_KINDS.indexOf(shopKind(c, h0));   // 一樓的店面樣子
  c.sk = sk;
  const glass = new THREE.MeshLambertMaterial({ map: TX.shop, emissiveMap: TX.shopE, emissive: 0xfff1d0, emissiveIntensity: 0.4 });
  const gp = new THREE.Mesh(shopUV(new THREE.PlaneGeometry(w - 0.12, 3.6), w - 0.12, sk), glass); gp.position.set(0, 1.8, -L.arc); det.add(gp);
  let fas, fasM, vs = null, roof = null, pick3;
  if (c.filler) {   // 一般小店：原本的招牌
    const bg = pick(SIGN_BG.fill, h0), ft = fasciaTex(c, bg);
    fasM = new THREE.MeshLambertMaterial({ map: ft, emissiveMap: ft, emissive: 0xffffff, emissiveIntensity: 0.2 });
    fas = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, 0.95), fasM); fas.position.set(0, 4.15, 0.07); det.add(fas);
    pick3 = [gp, fas];
  } else {   // 公司的店：依產業的門口 (storefront) 和各有變化的招牌 (storeSigns)，見 storefront.part.js
    c.doorKind = storefront(c, w, h0);   // (c.door 是遊戲用的門口座標，不能覆蓋)
    ({ fas, fasM, vs, roof } = storeSigns(c, w, H, h0, det, detL));
    pick3 = [gp, fas, ...(vs ? [vs] : []), ...(roof ? [roof] : [])];
  }
  // 跑馬燈
  let mq = null;
  if (!c.filler) {
    const pw = Math.min(w * 0.72, 9), cv = mkCanvas(256, 32), tex = canvasTex(cv, { rep: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, 0.34), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    mesh.position.set(0, 3.36, 0.05); det.add(mesh); mq = { cv, tex, mesh, pw };
  }
  // ETF 櫥窗貼紙
  if (c.etfs && c.etfs.length) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.25 * c.etfs.length, w - 0.8), Math.min(1.25 * c.etfs.length, w - 0.8) / c.etfs.length * 0.375), new THREE.MeshBasicMaterial({ map: stickerTex(c), transparent: true, toneMapped: false }));
    st.position.set(0, 2.95, -L.arc + 0.04); detS.add(st);   // 門上方的氣窗 (門口的造型都低於 2.66 公尺，雨棚高於 3.2 公尺)
  }
  // 鐵捲門 (大跌時拉下一半) 與彩帶氣球 (大漲時)
  const shut = new THREE.Mesh(planeUV(w - 0.3, 1.75, (w - 0.3) / 1.2, 1.75 / 1.2), MAT.shutter); shut.position.set(0, 2.72, -L.arc + (c.filler ? 0.06 : 0.02));   // 公司的店：鐵捲門在玻璃門和 ETF 貼紙後面 (拉下來時貼紙還看得到)
  shut.visible = false; detS.add(shut);
  const fx = new THREE.Group(); fx.visible = false; detS.add(fx);
  groundProxy(c, w, sk);
  if (!c.filler) {
    const n = Math.max(4, Math.floor((w - 0.6) / 0.62)), pos = [], col = [], cols = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa'].map(h => new THREE.Color(h));
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + 0.3 + i * (w - 0.6) / n, x1 = x0 + (w - 0.6) / n * 0.82, sag = t => -0.25 * Math.sin(Math.PI * t);
      const t0 = i / n, t1 = (i + 0.82) / n, y0 = 3.0 + sag(t0), y1 = 3.0 + sag(t1);
      pos.push(x0, y0, 0.2, x1, y1, 0.2, (x0 + x1) / 2, (y0 + y1) / 2 - 0.42, 0.2); const cc = cols[i % cols.length]; for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b);
    }
    const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bgeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    fx.add(new THREE.Mesh(bgeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    for (const [sx, hex] of [[-w / 2 + 0.4, 0xe53935], [w / 2 - 0.4, 0xfdd835], [-w / 2 + 0.9, 0x1e88e5]]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshLambertMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25 })); b.position.set(sx, 2.5 + (sx > 0 ? 0.2 : 0), 0.15); b.scale.y = 1.15; fx.add(b);
    }
  }
  // 騎樓柱子、屋頂水塔與冷氣、門口店長
  const np = Math.max(2, Math.ceil(w / 4.3) + 1);
  // 騎樓柱子：每家店一種 (方柱、圓柱、磁磚柱、紅磚柱)，顏色也不同
  const pst = pick(['pillar', 'pillar', 'pillarR', 'pillarT', 'pillarT', 'pillarB'], h0 >>> 9), pcol = pick(['#e6dfd1', '#d7d9d6', '#efe6d2', '#d3dccf', '#e3d2c3', '#c9ccd1', '#f2ede4'], h0 >>> 12);
  for (let i = 0; i < np; i++) { const [x, z] = worldOf(c, -w / 2 + 0.3 + i * (w - 0.6) / (np - 1), -0.28); instPush(INST[pst], x, 1.8, z, c.rotY, [1, 1, 1], pst === 'pillarB' ? null : pcol); }
  arcadeDetails(c, w, h0, sk, np, pst);
  const r = rng(h0);
  if (r() < 0.75) { const [x, z] = worldOf(c, (r() - 0.5) * (w - 3), -L.dep * (0.45 + r() * 0.3)); instPush(INST.tank, x, H + 1.1, z); }
  for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const [x, z] = worldOf(c, (r() - 0.5) * (w - 2), -2 - r() * (L.dep - 4)); instPush(INST.ac, x, H + 0.35, z, c.rotY); }
  if (!c.filler) { const side = h0 % 2 ? -1 : 1, [x, z] = worldOf(c, side * 0.75, -L.arc + 0.95);   // 店長站在門口旁邊 (兩側放了各行業的擺設)
    shopkeepers.push({ x, z, ry: c.rotY, h: h0, n: c.name }); }
  groundFloor(c, w, tint);   // 一樓玻璃後面到店的後牆 (每一家都補，從側面或背後看才不會鏤空)
  // 撞牆
  addColl(COLL, [worldOf(c, -w / 2, -L.arc + 0.05), worldOf(c, w / 2, -L.dep)]);
  addColl(COLLB, [worldOf(c, -w / 2, 0), worldOf(c, w / 2, -L.dep)]);
  const rec = { pick: pick3, det, detS, detL, c, g, fac, bodyI, glass, fasM, vs, roof, mq, shut, fx, H, tint, h0, label: null, beacon: null, bag: null, state: 'flat', dim: false, flick: 0, nextBurst: Math.random() * 2 };
  for (const m of pick3) m.userData.store = c.filler ? null : c.name;
  bodyI.name = c.filler ? null : c.name;
  if (c.filler) BF.push(rec); else B[c.name] = rec;
  return rec;
}
// 一樓：正面是玻璃，玻璃後面到店的後牆是一塊實心的方塊。原本只有旁邊沒有店的店才補，
// 但店後面沒有背景樓的地方 (廣場兩側、港區大道旁) 從背後看得到一樓是空的，所以每一家都補。
// 全部用一個 InstancedMesh 畫 (一個 draw call)，顏色是樓的顏色再暗一點
const GFLOOR = [];
function groundFloor(c, w, tint) {
  const gd = L.dep - L.arc - 0.15;   // 正面退到玻璃後面，不然兩個面疊在一起會閃爍
  const M = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.79, -L.dep + gd / 2), new THREE.Quaternion(), new THREE.Vector3(w - 0.12, 3.58, gd));
  M.premultiply(new THREE.Matrix4().makeRotationY(c.rotY)).premultiply(new THREE.Matrix4().makeTranslation(c.front[0], 0, c.front[1]));
  GFLOOR.push({ M, color: tint.clone().multiplyScalar(0.82) });
}
function buildGround() {
  if (!GFLOOR.length) return;
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), GFLOOR.length);
  GFLOOR.forEach((it, i) => { m.setMatrixAt(i, it.M); m.setColorAt(i, it.color); });
  m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); city.add(m);
}
STORES.forEach(buildStore);
buildDetails();
buildBodies();
buildGround();
performance.mark('city:stores');
const PICK = [...Object.values(B).flatMap(b => b.pick), ...Object.values(BODY).map(l => l.mesh)];

// 貨櫃：浪板 (一條一條的凸起)、角柱、上下橫樑；尾端是門 (門閂與編號)。白色貼圖乘上頂點顏色，所有貨櫃共用一張
const CONT_TEX = (() => {
  const cv = mkCanvas(256, 128), g = cv.getContext('2d');
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 256, 128);
  for (let x = 4; x < 252; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#f6f6f6'); gr.addColorStop(0.45, '#d2d2d2'); gr.addColorStop(0.55, '#b9b9b9'); gr.addColorStop(1, '#ececec'); g.fillStyle = gr; g.fillRect(x, 8, 8, 112); }
  g.fillStyle = '#a9a9a9'; g.fillRect(0, 0, 256, 8); g.fillRect(0, 120, 256, 8); g.fillRect(0, 0, 5, 128); g.fillRect(251, 0, 5, 128);
  g.fillStyle = 'rgba(80,60,40,.18)'; for (let i = 0; i < 30; i++) g.fillRect(Math.random() * 256, 110 + Math.random() * 10, 6, 2);   // 底部的鏽斑
  return canvasTex(cv, { rep: true });
})();
const CONT_DOOR = (() => {
  const cv = mkCanvas(128, 128), g = cv.getContext('2d');
  g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#a9a9a9'; g.fillRect(0, 0, 128, 8); g.fillRect(0, 120, 128, 8); g.fillRect(0, 0, 6, 128); g.fillRect(122, 0, 6, 128); g.fillRect(62, 8, 4, 112);
  for (let y = 14; y < 116; y += 10) { g.fillStyle = '#d0d0d0'; g.fillRect(8, y, 52, 4); g.fillRect(68, y, 52, 4); }
  g.fillStyle = '#6f6f6f'; for (const x of [20, 44, 82, 106]) g.fillRect(x, 10, 3, 108);
  g.fillStyle = '#ffffff'; g.font = '700 11px sans-serif'; g.fillText('ETFU 202612', 10, 26);
  return canvasTex(cv);
})();
const CONT_MAT = [new THREE.MeshLambertMaterial({ map: CONT_TEX, vertexColors: true }), new THREE.MeshLambertMaterial({ map: CONT_DOOR, vertexColors: true })];
// 一個貨櫃 (長邊沿著 x)：回傳 [浪板的面, 門的面] 兩個幾何 (兩端用門的貼圖，側面與頂面用浪板，依長度重複)
function containerGeo(len, h, w, x, y, z, hex, ry = 0) {
  const b = new THREE.BoxGeometry(len, h, w), uv = b.attributes.uv;
  for (let i = 8; i < 24; i++) uv.setX(i, uv.getX(i) * len / 6);   // 頂點 0 到 7 是兩端 (+x、-x)
  if (ry) b.rotateY(ry); b.translate(x, y, z);
  const g = b.toNonIndexed(), c = new THREE.Color(hex).multiplyScalar(1.05), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  const part = (s0, s1) => { const o = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) o.setAttribute(k, new THREE.BufferAttribute(at.array.slice(s0 * at.itemSize, s1 * at.itemSize), at.itemSize)); return o; };
  return [part(12, 36), part(0, 12)];   // 非索引後：前 12 個頂點是兩端 (2 面 × 2 三角形 × 3)
}
function containerMesh(pairs) {
  const grp = new THREE.Group();
  [0, 1].forEach(k => { const m = new THREE.Mesh(mergeGeometries(pairs.map(p => p[k])), CONT_MAT[k]); m.castShadow = m.receiveShadow = true; grp.add(m); });
  return grp;
}
const CONT_COLORS = [0xc0392b, 0x2c6fb7, 0xe0a526, 0x2e8b57, 0x8e44ad, 0xd35400, 0x7f8c8d, 0x1f6f8b, 0xb0b5b9];
/* ---------------- 轉角、內圈與外圈的背景建築、港口 ---------------- */
{
  const R = RR, geos = { apt: [], aptB: [], aptM: [], aptK: [], aptO: [] }, far = { aptO: [], aptM: [], apt: [] }, r = rng(99), col = new THREE.Color();
  const KIND = { apt: 'tile', aptB: 'brick', aptM: 'mosaic', aptK: 'balcony', aptO: 'office' };
  let kindNext = null, farNext = false;   // 下一棟用哪種外觀、是不是遠景 (不投影子)
  const keep = [[R - 2, -R - L.front - L.dep - 1, R + SPUR.len + 40, -R + L.front + L.dep + 3], [R + L.shop + L.dep + 2, -R, R + SPUR.len + 60, -R + 120]];   // 港區大道與機場
  const box = (x0, z0, x1, z1, h, coll = true, tint) => {
    if (x1 - x0 < 2 || z1 - z0 < 2) return;
    for (const [a, b, c, d] of DEPOT_CUT) if (x1 > a && x0 < c && z1 > b && z0 < d) {   // 和物流中心重疊：切成最多四塊，太小的不蓋
      for (const [p0, q0, p1, q1] of [[x0, z0, a, z1], [c, z0, x1, z1], [Math.max(x0, a), z0, Math.min(x1, c), b], [Math.max(x0, a), d, Math.min(x1, c), z1]]) if (p1 - p0 >= 4 && q1 - q0 >= 4) box(p0, q0, p1, q1, h, coll, tint);
      return;
    }
    if (keep.some(([a, b, c, d]) => x1 > a && x0 < c && z1 > b && z0 < d)) return;
    if (SEA_SIDE === 2 && z0 < -R - SEA_O + 2) return;   // 不蓋在海上
    const geo = facadeBox(x1 - x0, h, z1 - z0); geo.translate((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    const kind = kindNext || pick(['apt', 'aptB', 'aptM', 'aptK', 'apt', 'aptO'], Math.floor(r() * 600)); kindNext = null;
    col.set(tint || pick(TINTS[KIND[kind]], Math.floor(r() * 100))); const n = geo.attributes.position.count, ca = new Float32Array(n * 3); for (let i = 0; i < n; i++) { ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(ca, 3)); (farNext ? (far[kind] || far.apt) : geos[kind]).push(geo);
    BGB.push({ x0, z0, x1, z1, h, far: farNext, kind });
    if (coll) { COLL.push({ x0, x1, z0, z1 }); COLLB.push({ x0, x1, z0, z1 }); }
  };
  // 轉角
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const q = (a0, b0, a1, b1, h) => box(Math.min(sx * a0, sx * a1), Math.min(sz * b0, sz * b1), Math.max(sx * a0, sx * a1), Math.max(sz * b0, sz * b1), h);
    q(R - L.cIn, R - L.cIn, R - L.shop, R - L.shop, 13 + r() * 8);
    q(R - L.cOut, R + L.shop, R + L.shop + L.dep - 3, R + L.shop + L.dep - 3, 16 + r() * 10);
    q(R + L.shop, R - L.cOut, R + L.shop + L.dep - 3, R + L.shop - 0.01, 16 + r() * 10);
  }
  // 內圈：店後面的街廓 (避開廣場)
  const A = R - L.front - L.dep - 1.5;
  for (let x = -A; x < A - 4; ) {
    const w = 12 + r() * 10, x1 = Math.min(A, x + w);
    for (let z = -A; z < A - 4; ) {
      const d = 12 + r() * 10, z1 = Math.min(A, z + d);
      // 避開廣場；和公園重疊的街廓切掉重疊的部分 (公園四周還是有樓圍著)
      const g0 = 3, px0 = PK.x0 - g0, px1 = PK.x1 + g0, pz0 = PK.z0 - g0, pz1 = PK.z1 + g0, h = 10 + r() * 26;
      const parts = x1 > px0 && x < px1 && z1 > pz0 && z < pz1 ? [[x, z, Math.min(x1, px0), z1], [Math.max(x, px1), z, x1, z1], [Math.max(x, px0), z, Math.min(x1, px1), Math.min(z1, pz0)], [Math.max(x, px0), Math.max(z, pz1), Math.min(x1, px1), z1]] : [[x, z, x1, z1]];
      for (const [a0, b0, a1, b1] of parts) {
        if (a1 - a0 < 5 || b1 - b0 < 5) continue;
        const hitPlaza = a1 > PL.x0 - 2 && a0 < PL.x1 + 2 && b1 > PL.z0 - 2;
        if (!hitPlaza) box(a0 + 0.8, b0 + 0.8, a1 - 0.8, b1 - 0.8, h, false);
      }
      z = z1;
    }
    x = x1;
  }
  // 外圈：店後面的高樓 (海邊那一側改成碼頭)
  const O0 = R + L.front + L.dep + 1.5, O1 = R + 46;
  for (let i = 0; i < 4; i++) {
    if (i === SEA_SIDE) continue;
    const tm = i % 2 === 0 ? R + 46 : R + L.front + L.dep;
    for (let t = -tm; t < tm - 4; ) {
      const w = 12 + r() * 12, t1 = Math.min(tm, t + w), dd = 10 + r() * 14;
      const P = [[[t, O0], [t1, O0 + dd]], [[O0, -t1], [O0 + dd, -t]], [[-t1, -O0 - dd], [-t, -O0]], [[-O0 - dd, t], [-O0, t1]]][i];
      box(Math.min(P[0][0], P[1][0]) + 0.6, Math.min(P[0][1], P[1][1]) + 0.6, Math.max(P[0][0], P[1][0]) - 0.6, Math.max(P[0][1], P[1][1]) - 0.6, 18 + r() * 34, false);
      t = t1;
    }
  }
  // 外圍再兩圈：越往外越高，走到哪裡往外看都是樓 (海那一邊和港區、機場除外；機場後面也補一排)
  farNext = true;
  for (const [o0, o1, hMin, hMax, tExtra, gapP] of [[R + 52, R + 82, 24, 62, 112, 0.08], [R + 92, R + 135, 40, 105, 165, 0.18]]) {
    for (let i = 0; i < 4; i++) {
      if (i === SEA_SIDE) continue;
      const tm = R + tExtra;
      for (let t = -tm; t < tm - 4; ) {
        const w = 14 + r() * 16, t1 = Math.min(tm, t + w), a = o0 + r() * 6, b = Math.min(o1, a + 14 + r() * (o1 - o0));
        if (r() > gapP) {
          const P = [[[t, a], [t1, b]], [[a, -t1], [b, -t]], [[-t1, -b], [-t, -a]], [[-b, t], [-a, t1]]][i];
          kindNext = pick(['aptO', 'aptM', 'apt'], Math.floor(r() * 300));
          box(Math.min(P[0][0], P[1][0]) + 0.8, Math.min(P[0][1], P[1][1]) + 0.8, Math.max(P[0][0], P[1][0]) - 0.8, Math.max(P[0][1], P[1][1]) - 0.8, hMin + r() * (hMax - hMin), false);
        }
        t = t1;
      }
    }
  }
  // 機場東邊一排樓：跑道延長線上 (飛機起降的路線) 留空，兩旁 45 公尺內只蓋 6 到 10 公尺的矮倉庫
  for (let z = -R - SEA_O + 6; z < R + 160; ) {
    const d = 16 + r() * 18, z1 = z + d - 2, near = z < RUN_Z && z1 > RUN_Z ? 0 : Math.min(Math.abs(z - RUN_Z), Math.abs(z1 - RUN_Z));   // 這棟到跑道中線的距離
    if (near > 20) { kindNext = near < 45 ? 'aptO' : pick(['aptO', 'aptM', 'apt'], Math.floor(r() * 300)); box(R + SPUR.len + 75, z, R + SPUR.len + 75 + 18 + r() * 30, z1, near < 45 ? 6 + r() * 4 : 30 + r() * 60, false); }
    z += d;
  }
  farNext = false;
  for (const [k, list] of Object.entries(geos)) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), MAT[k]); m.castShadow = true; m.receiveShadow = true; city.add(m); }
  for (const [k, list] of Object.entries(far)) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), MAT[k]); m.receiveShadow = false; city.add(m); }   // 遠景的樓不投影子
  // 港口：碼頭、海、貨櫃船、橋式起重機
  const sq = (o0, o1, y, mat) => { const p = ringPt(SEA_SIDE * LAY.side + R), len = 2 * (R + 120); const cx = p.x + p.nx * (o0 + o1) / 2, cz = p.z + p.nz * (o0 + o1) / 2, wd = o1 - o0; const w = p.dx ? len : wd, d = p.dx ? wd : len; return flatRect(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y, mat); };
  flatRect(-R - 120, -R - SEA_O, R + SPUR.len + 60, -R - L.front - L.dep - 1, 0.01, MAT.quay);
  const sea = flatRect(-R - 260, -R - 260, R + SPUR.len + 260, -R - SEA_O, -0.25, MAT.water); sea.receiveShadow = false;
  const p = ringPt(SEA_SIDE * LAY.side + R), along = (a, o, y) => new THREE.Vector3(p.x + p.dx * a + p.nx * o, y, p.z + p.dz * a + p.nz * o);
  const ship = new THREE.Group(), hull = new THREE.Mesh(new THREE.BoxGeometry(70, 6, 13), new THREE.MeshLambertMaterial({ color: 0x23395b })); hull.position.y = 1.5; ship.add(hull);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 11), MAT.white); bridge.position.set(-30, 8, 0); ship.add(bridge);
  const cc = [0xc0392b, 0x2e7d4f, 0x2c5aa0, 0xd6a21e, 0x8e44ad, 0xe67e22];
  { const sg = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) for (let h = 0, n = 2 + ((i * 7 + j * 3) % 3); h < n; h++) sg.push(containerGeo(6, 2.59, 2.44, -22 + i * 6.3, 5.8 + h * 2.6, -4.2 + j * 2.8, CONT_COLORS[(i * 3 + j * 5 + h * 2) % CONT_COLORS.length])); ship.add(containerMesh(sg)); }   // 甲板上的貨櫃
  const sp = along(-(R + SPUR.shipU1 + 34), L.front + L.dep + 26, 0); ship.position.copy(sp); ship.rotation.y = Math.atan2(p.dx, p.dz) + Math.PI / 2; city.add(mergeStatic(ship));   // 貨櫃船停在港區大道北邊的碼頭 (原本 city.add 被寫進註解，船沒有出現)
  for (const a of [-(R + SPUR.shipU1 + 12), -(R + SPUR.shipU1 + 48)]) {
    const cr = new THREE.Group(), red = new THREE.MeshLambertMaterial({ color: 0xc8402c });
    for (const o of [-4, 4]) for (const s of [-5, 5]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 26, 0.8), red); leg.position.set(s, 13, o); cr.add(leg); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 34), red); top.position.set(0, 26, 10); cr.add(top);
    cr.position.copy(along(a, L.front + L.dep + 9, 0)); cr.rotation.y = Math.atan2(p.nx, p.nz); city.add(mergeStatic(cr));
  }
}

/* ---------------- 貨櫃車的進出口：物流中心與貨櫃集散站 (大門裡面是暗的隧道，車開進去就看不見) ---------------- */
const HAZARD_TEX = (() => { const cv = mkCanvas(64, 64), g = cv.getContext('2d'); g.fillStyle = '#1e1f21'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#f2c230'; for (let k = -64; k < 128; k += 24) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 12, 0); g.lineTo(k + 12 - 64, 64); g.lineTo(k - 64, 64); g.fill(); } return canvasTex(cv, { rep: true }); })();
function depot({ fx, out, z0, z1, depth, H, doorW = 10, doorH = 6.4, y0 = 0, label, sub, color = '#c9d2d6', signBg = '#1f3d6b' }) {
  const xb = fx - out * depth, xa = Math.min(fx, xb), xc = Math.max(fx, xb);
  const dz0 = TRK.zW + (TRK.zE - TRK.zW) / 2 - doorW / 2, dz1 = dz0 + doorW;   // 大門以 z = -R 為中心，兩個車道都在門裡
  const walls = [], blk = (bx0, bx1, by0, by1, bz0, bz1) => { const g = facadeBox(bx1 - bx0, by1 - by0, bz1 - bz0); g.translate((bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2); walls.push(g); };
  blk(xa, xc, y0, y0 + H, z0, dz0); blk(xa, xc, y0, y0 + H, dz1, z1); blk(xa, xc, y0 + doorH, y0 + H, dz0, dz1);
  blk(out > 0 ? xa : xc - 1, out > 0 ? xa + 1 : xc, y0, y0 + doorH, dz0, dz1);   // 後牆
  const wm = new THREE.Mesh(mergeGeometries(walls), MAT.depot); wm.castShadow = wm.receiveShadow = true; city.add(wm);
  // 隧道內襯 (深色) 與天花板的燈條
  const lin = [], vbox = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); g.translate(x, y, z); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); lin.push(g); };
  const ix = (xa + xc) / 2 + out * 0.5, iw = depth - 1;
  vbox(iw, 0.04, doorW, ix, y0 + 0.02, (dz0 + dz1) / 2, '#3a3c3f');
  vbox(iw, doorH, 0.05, ix, y0 + doorH / 2, dz0 + 0.03, '#2c2f33'); vbox(iw, doorH, 0.05, ix, y0 + doorH / 2, dz1 - 0.03, '#2c2f33');
  vbox(iw, 0.05, doorW, ix, y0 + doorH - 0.03, (dz0 + dz1) / 2, '#222428');
  vbox(0.05, doorH, doorW, xb + out * 1.03, y0 + doorH / 2, (dz0 + dz1) / 2, '#1d1f22');
  vbox(0.7, 0.7, doorW + 0.4, fx + out * 0.35, y0 + doorH + 0.35, (dz0 + dz1) / 2, '#9aa0a5');   // 捲起來的鐵捲門
  for (const z of [dz0 - 0.9, dz1 + 0.9]) vbox(0.5, 1.0, 0.5, fx + out * 0.6, y0 + 0.5, z, '#f2c230');   // 門口兩側的防撞墩
  const lm = new THREE.Mesh(mergeGeometries(lin), VCOL); lm.receiveShadow = true; city.add(lm);
  const lights = []; for (let k = 1; k < 6; k++) { const g = new THREE.BoxGeometry(0.6, 0.06, 3); g.translate(fx - out * k * depth / 6.5, y0 + doorH - 0.08, (dz0 + dz1) / 2); lights.push(g); }
  city.add(new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false })));
  // 門框的黃黑斜紋、招牌
  const hz = [], strip = (w, h, d, x, y, z, ru, rv) => { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv); g.translate(x, y, z); hz.push(g); };
  for (const z of [dz0 - 0.25, dz1 + 0.25]) strip(0.08, doorH, 0.5, fx + out * 0.04, y0 + doorH / 2, z, 1, doorH / 0.7);
  strip(0.08, 0.5, doorW + 1, fx + out * 0.04, y0 + doorH + 0.95, (dz0 + dz1) / 2, (doorW + 1) / 0.7, 1);
  city.add(new THREE.Mesh(mergeGeometries(hz), new THREE.MeshLambertMaterial({ map: HAZARD_TEX })));
  const cv = mkCanvas(1024, 176), g = cv.getContext('2d'); g.fillStyle = signBg; g.fillRect(0, 0, 1024, 176); g.strokeStyle = '#e8eef5'; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 156);
  g.fillStyle = '#ffffff'; g.font = `900 84px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 512, 76); g.font = `500 34px ${FONT}`; g.fillStyle = '#cfe0f2'; g.fillText(sub, 512, 140);
  const tx = canvasTex(cv), sgn = new THREE.Mesh(new THREE.PlaneGeometry(14, 14 * 176 / 1024), new THREE.MeshLambertMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.3 }));
  sgn.position.set(fx + out * 0.06, y0 + doorH + 2.6, (dz0 + dz1) / 2); sgn.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2; city.add(sgn);
  COLL.push({ x0: xa, x1: xc, z0, z1 }); COLLB.push({ x0: xa, x1: xc, z0, z1 });
}
depot({ fx: TRK.doorW, out: 1, z0: -(RR + L.shop) + 0.02, z1: -(RR - L.cOut), depth: 26, H: 14.4, label: '都會物流中心', sub: '貨車出入口　請注意來車' });
depot({ fx: TRK.doorE, out: -1, z0: -RR - 12, z1: -RR + 12, depth: 26, H: 16, y0: 0, label: '港區貨櫃集散站', sub: '貨櫃車進出　限速 10 公里', signBg: '#1f5a6b' });

/* ---------------- 漁港魚市場：港區入口北側 (原本是一片空地)。有屋頂的市場，可以走進去逛；碼頭邊停著漁船 ---------------- */
const MK = { x0: RR - 10, x1: RR + 11.5, z0: -RR - 27, z1: -RR - 9.4, boats: [] };
{
  const mc = (MK.x0 + MK.x1) / 2, W = MK.x1 - MK.x0, D = MK.z1 - MK.z0, G = new THREE.Group(); city.add(G);
  const tex = (w, h, fn, rep = true) => { const cv = mkCanvas(w, h), g = cv.getContext('2d'); fn(g, w, h); return canvasTex(cv, { rep }); };
  // 地板：濕濕的水泥地 (深色的水漬)
  const floorT = tex(128, 128, (g) => { g.fillStyle = '#8e9192'; g.fillRect(0, 0, 128, 128); speckle(g, 128, 128, 600, ['#858889', '#999c9d', '#7d8081'], 77, 2); const r = rng(5); for (let k = 0; k < 7; k++) { g.fillStyle = 'rgba(40,52,60,.28)'; g.beginPath(); g.ellipse(r() * 128, r() * 128, 8 + r() * 16, 5 + r() * 10, r() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(60,60,60,.3)'; g.strokeRect(0, 0, 128, 128); });
  flatRect(MK.x0 - 0.5, MK.z0 - 0.5, MK.x1 + 0.5, MK.z1 + 0.4, 0.045, new THREE.MeshLambertMaterial({ map: floorT }), (W + 1) / 4, (D + 1) / 4);
  // 鋼柱、桁架、藍色浪板屋頂 (兩片斜屋頂)
  const steel = new THREE.MeshLambertMaterial({ color: 0x5b6670 }), H = 6.2, ridge = 8.2;
  for (const x of [MK.x0, MK.x0 + W / 3, MK.x0 + 2 * W / 3, MK.x1]) for (const z of [MK.z0, MK.z1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.32, H, 0.32), steel); c.position.set(x, H / 2, z); G.add(c); COLL.push({ x0: x - 0.25, x1: x + 0.25, z0: z - 0.25, z1: z + 0.25 }); }
  for (const x of [MK.x0, MK.x0 + W / 3, MK.x0 + 2 * W / 3, MK.x1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, D), steel); b.position.set(x, H, (MK.z0 + MK.z1) / 2); G.add(b); const k = new THREE.Mesh(new THREE.BoxGeometry(0.16, ridge - H, 0.16), steel); k.position.set(x, (H + ridge) / 2, (MK.z0 + MK.z1) / 2); G.add(k); }
  for (const z of [MK.z0, MK.z1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.3, 0.22), steel); b.position.set(mc, H, z); G.add(b); }
  const roofT = tex(64, 64, (g) => { for (let x = 0; x < 64; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#2f6aa3'); gr.addColorStop(0.5, '#4f8cc6'); gr.addColorStop(1, '#2a5f93'); g.fillStyle = gr; g.fillRect(x, 0, 8, 64); } });
  const slope = Math.hypot(D / 2 + 0.8, ridge - H), ang = Math.atan2(ridge - H, D / 2 + 0.8);
  for (const sg of [-1, 1]) { const rf = new THREE.Mesh(planeUV(W + 1.6, slope, (W + 1.6) / 1.2, 1), new THREE.MeshLambertMaterial({ map: roofT, side: THREE.DoubleSide, emissive: 0x3a5a7a, emissiveIntensity: 0.55 })); rf.material.map.wrapS = rf.material.map.wrapT = THREE.RepeatWrapping; rf.rotation.set(-Math.PI / 2 + sg * ang, 0, 0); rf.rotation.order = 'XYZ'; rf.position.set(mc, (H + ridge) / 2 + 0.1, (MK.z0 + MK.z1) / 2 + sg * (D / 4 + 0.4)); rf.castShadow = rf.receiveShadow = true; G.add(rf); }
  // 招牌：屋簷下的大招牌、兩側的直式小招牌
  const signT = tex(1024, 160, (g) => { g.fillStyle = '#b3261e'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#f6d36b'; g.lineWidth = 8; g.strokeRect(8, 8, 1008, 144); g.fillStyle = '#fff6d8'; g.font = `900 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('漁港魚市場', 400, 84); g.font = `700 40px ${FONT}`; g.fillStyle = '#ffe08a'; g.fillText('現撈海鮮・每日直送', 820, 84); }, false);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.86, W * 0.86 * 160 / 1024), new THREE.MeshLambertMaterial({ map: signT, emissiveMap: signT, emissive: 0xffffff, emissiveIntensity: 0.25, side: THREE.DoubleSide })); sign.position.set(mc, H + 0.95, MK.z1 + 0.05); G.add(sign);
  // 攤位：4 排 × 2 列，每個攤位是不鏽鋼檯子加一層碎冰，冰上擺魚、蝦、花枝；攤位上方吊著燈與分類牌
  const iceT = tex(64, 64, (g) => { g.fillStyle = '#e9f4f8'; g.fillRect(0, 0, 64, 64); const r = rng(8); for (let k = 0; k < 140; k++) { g.fillStyle = pick(['#ffffff', '#d4e8f0', '#c3dde8', '#f6fbfd'], k); g.beginPath(); g.arc(r() * 64, r() * 64, 1.5 + r() * 2.5, 0, 7); g.fill(); } });
  const iceM = new THREE.MeshLambertMaterial({ map: iceT }), STALLS = [], FISH = [], SHRIMP = [], SQUID = [], BOX = [], CRATE = [], r = rng(606);
  const LABELS = ['鮮魚', '蝦蟹', '貝類', '生魚片', '鮮魚', '小卷', '鮮魚', '魚丸'];
  const labelT = tex(512, 64, (g) => { LABELS.forEach((t, i) => { const x = i * 64; g.fillStyle = ['#c0392b', '#e08a1e', '#2b8a57', '#1f5fa8'][i % 4]; g.fillRect(x + 2, 2, 60, 60); g.fillStyle = '#fff'; g.font = `900 ${t.length > 2 ? 17 : 22}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 32, 33); }); }, false);
  const labels = [];
  [MK.x0 + 2.6, MK.x0 + 8.0, MK.x1 - 8.0, MK.x1 - 2.6].forEach((sx, ci) => [MK.z1 - 5.2, MK.z1 - 12.2].forEach((sz, ri) => {
    const k = ci * 2 + ri, w = 1.5, len = 4.4;
    STALLS.push({ x: sx, z: sz });
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, len), new THREE.MeshLambertMaterial({ color: 0xb9c2c8 })); base.position.set(sx, 0.43, sz); G.add(base);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.12, len - 0.1), iceM); ice.position.set(sx, 0.9, sz); ice.rotation.x = 0; G.add(ice);
    COLL.push({ x0: sx - w / 2 - 0.1, x1: sx + w / 2 + 0.1, z0: sz - len / 2 - 0.1, z1: sz + len / 2 + 0.1 });
    const kind = LABELS[k];
    for (let a = 0; a < 14; a++) {   // 冰上擺的東西 (依攤位種類)
      const x = sx + (r() - 0.5) * (w - 0.35), z = sz + (r() - 0.5) * (len - 0.4), ry = r() < 0.5 ? 0 : Math.PI, rot = r() * 0.5 - 0.25;
      if (kind === '蝦蟹' || kind === '貝類') SHRIMP.push({ x, y: 0.99, z, ry: r() * 6, s: 0.9 + r() * 0.4, c: kind === '蝦蟹' ? pick(['#ff7a45', '#e85b2c', '#f08a5d'], a) : pick(['#3b3a3f', '#c9b38f', '#e6d7c3'], a) });
      else if (kind === '小卷') SQUID.push({ x, y: 0.99, z, ry: rot, s: 0.9 + r() * 0.3, c: pick(['#f3e9e1', '#e9d2cc', '#f7efe8'], a) });
      else if (kind === '魚丸') BOX.push({ x, y: 1.02, z, ry: 0, s: 0.5, c: pick(['#f2efe6', '#e9e2d0'], a) });
      else FISH.push({ x, y: 0.99, z, ry: ry + Math.PI / 2 + rot, s: 0.8 + r() * 0.7, c: kind === '生魚片' ? pick(['#f07a5a', '#e8584a', '#f39a7a'], a) : pick(['#dfe7ec', '#c9d5dd', '#f0f4f6', '#a9bccb', '#ff6a55', '#f0c260'], a) });
    }
    labels.push({ x: sx, y: 3.2, z: sz, k });
    for (let b = 0; b < 3; b++) CRATE.push({ x: sx + (b - 1) * 0.55, y: 0.17, z: sz + (ri ? -1 : 1) * (len / 2 + 0.45), ry: 0, s: 1, c: pick(['#2f6fd6', '#d9342b', '#2fa36b'], k + b) });
    shopkeepers.push({ x: sx + (ci < 2 ? -1 : 1) * (w / 2 + 0.55), z: sz + (ri ? 0.8 : -0.8), ry: ci < 2 ? Math.PI / 2 : -Math.PI / 2, h: hashStr('mk' + k), n: null });   // 攤販
  }));
  // 分類牌與燈 (吊在攤位上方)
  for (const L_ of labels) { const g = new THREE.PlaneGeometry(0.9, 0.9), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (L_.k + uv.getX(i)) / LABELS.length); const lm = new THREE.MeshLambertMaterial({ map: labelT, emissiveMap: labelT, emissive: 0xffffff, emissiveIntensity: 0.2 }); for (const ry of [Math.PI / 2, -Math.PI / 2]) { const m = new THREE.Mesh(g, lm); m.position.set(L_.x + (ry > 0 ? 0.01 : -0.01), L_.y, L_.z); m.rotation.y = ry; G.add(m); }   // 兩面各一片，背面的字不會反過來
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, H - L_.y - 0.45), steel); wire.position.set(L_.x, (H + L_.y + 0.45) / 2, L_.z); G.add(wire); }
  const bulbs = []; for (const st of STALLS) for (const dz of [-1.3, 1.3]) bulbs.push({ x: st.x, y: 2.55, z: st.z + dz });
  { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), MK.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false }), bulbs.length), M4 = new THREE.Matrix4(); bulbs.forEach((b, i) => { M4.makeTranslation(b.x, b.y, b.z); m.setMatrixAt(i, M4); }); G.add(m);
    const sh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.28, 0.24, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0xc0392b, side: THREE.DoubleSide }), bulbs.length); bulbs.forEach((b, i) => { M4.makeTranslation(b.x, b.y + 0.12, b.z); sh.setMatrixAt(i, M4); }); G.add(sh);
    const wr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.01, 0.01, H - 2.7), steel, bulbs.length); bulbs.forEach((b, i) => { M4.makeTranslation(b.x, (H + 2.7) / 2, b.z); wr.setMatrixAt(i, M4); }); G.add(wr); }
  // 水族箱 (活蝦蟹)：玻璃箱裡有紅色的螃蟹
  for (const [tx, tz] of [[MK.x0 + 0.9, MK.z0 + 3], [MK.x1 - 0.9, MK.z0 + 3]]) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 2.6), new THREE.MeshLambertMaterial({ color: 0x3b4148 })); stand.position.set(tx, 0.35, tz); G.add(stand);
    const glassT = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 2.5), new THREE.MeshLambertMaterial({ color: 0x7fc4e8, transparent: true, opacity: 0.45, depthWrite: false })); glassT.position.set(tx, 1.15, tz); glassT.renderOrder = 5; G.add(glassT);
    for (let k = 0; k < 6; k++) { const cr = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshLambertMaterial({ color: 0xd2452a })); cr.scale.set(1.3, 0.5, 1); cr.position.set(tx + (r() - 0.5) * 0.8, 0.78, tz + (r() - 0.5) * 2); G.add(cr); }
    COLL.push({ x0: tx - 0.7, x1: tx + 0.7, z0: tz - 1.35, z1: tz + 1.35 });
  }
  // 保麗龍箱堆在後面
  for (let k = 0; k < 18; k++) BOX.push({ x: MK.x0 + 4 + (k % 9) * 1.6, y: 0.2 + Math.floor(k / 9) * 0.42, z: MK.z0 + 1.0, ry: 0, s: 1.4, c: '#f4f4f0' });
  COLL.push({ x0: MK.x0 + 3, x1: MK.x0 + 18.5, z0: MK.z0 + 0.3, z1: MK.z0 + 1.7 });
  const instV = (geo, items, shadow = false) => { if (!items.length) return; const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), items.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(); items.forEach((it, i) => { M4.compose(V.set(it.x, it.y, it.z), Q.setFromEuler(E.set(0, it.ry, 0)), S.setScalar(it.s)); m.setMatrixAt(i, M4); m.setColorAt(i, C.set(it.c)); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); G.add(m); };
  instV(mergeGeometries([new THREE.SphereGeometry(1, 10, 6).scale(0.075, 0.035, 0.26), new THREE.ConeGeometry(0.06, 0.1, 5).rotateX(-Math.PI / 2).scale(1, 0.35, 1).translate(0, 0, -0.26)].map(g => g.toNonIndexed())), FISH);   // 魚
  instV(new THREE.TorusGeometry(0.07, 0.022, 6, 10, Math.PI * 1.3).rotateX(Math.PI / 2), SHRIMP);   // 蝦子、貝類
  instV(mergeGeometries([new THREE.ConeGeometry(0.045, 0.22, 8).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.008, 0.012, 0.12, 4).rotateX(Math.PI / 2).translate(0, 0, -0.16)].map(g => g.toNonIndexed())), SQUID);   // 小卷
  instV(new THREE.BoxGeometry(0.42, 0.4, 0.3), BOX, true);   // 保麗龍箱、魚丸盒
  instV(new THREE.BoxGeometry(0.5, 0.32, 0.36), CRATE, true);   // 塑膠籃
  mergeStatic(G); G.traverse(o => { if (o.isMesh && !o.isInstancedMesh) o.castShadow = true; });
  // 碼頭邊：繫船柱、輪胎，水上停著三艘漁船 (會隨著浪輕輕晃)
  const qz = -RR - SEA_O;
  for (let x = MK.x0 - 6; x < MK.x1 + 8; x += 4.5) { const bo = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), MAT.dark); bo.position.set(x, 0.25, qz + 0.4); city.add(bo); const ty = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 6, 12), MAT.dark); ty.position.set(x + 2.2, -0.05, qz + 0.06); city.add(ty); }
  [[MK.x0 - 2, 0xd9342b], [mc + 1, 0x2f6fd6], [MK.x1 + 6, 0x2fa36b]].forEach(([bx, col], i) => {
    const b = new THREE.Group(), hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.3, 9), new THREE.MeshLambertMaterial({ color: col })); hull.position.y = 0.3; b.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.6, 4, 1), new THREE.MeshLambertMaterial({ color: col })); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.55); bow.position.set(0, 0.3, 5.8); b.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 9), MAT.white); deck.position.y = 0.98; b.add(deck);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.4), MAT.white); cab.position.set(0, 1.8, -2); b.add(cab);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.5, 2.0), new THREE.MeshLambertMaterial({ color: 0x2b3b4a })); win.position.set(0, 2.15, -1.9); b.add(win);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.5), MAT.metal); mast.position.set(0, 3.2, 0.6); b.add(mast);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshLambertMaterial({ color: [0xffd23f, 0xff7a1a, 0xffffff][i], side: THREE.DoubleSide })); flag.position.set(0.36, 5.2, 0.6); b.add(flag);
    for (const z of [-3.6, 2.6]) { const lt = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffe8a0 })); lt.position.set(0, 3.0, z); b.add(lt); }   // 集魚燈
    b.position.set(bx, 0, qz - 3.2); b.rotation.y = Math.PI / 2 + (i - 1) * 0.08; city.add(mergeStatic(b)); MK.boats.push({ g: b, ph: i * 2.1 });
  });
}

/* ---------------- 港區：碼頭的貨櫃堆；機場：跑道、停機坪、航廈、塔台、飛機 ---------------- */
// 飛機機身：一排小窗、兩扇機門、窗戶下方的色帶、淺灰色的機腹 (圓柱的 u 沿著圓周，v 沿著機身)
function fuselageTex(c2) {
  const cv = mkCanvas(256, 512), g = cv.getContext('2d'), col = '#' + new THREE.Color(c2).getHexString();
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 256, 512); g.fillStyle = '#d9dde1'; g.fillRect(150, 0, 84, 512);   // 機腹
  for (const xc of [0, 256, 128]) { g.fillStyle = col; g.fillRect(xc + (xc === 128 ? 6 : -18), 0, 12, 512); }   // 色帶
  g.fillStyle = '#2b3846'; for (let y = 60; y < 470; y += 11) { if (Math.abs(y - 110) < 14 || Math.abs(y - 420) < 14) continue; for (const xc of [12, 116]) g.fillRect(xc - 3, y, 6, 5); }   // 兩側中線上方各一排
  g.strokeStyle = '#9aa4ad'; g.lineWidth = 2; for (const y of [96, 406]) for (const xc of [12, 116]) g.strokeRect(xc - 6, y, 12, 26);
  return canvasTex(cv);
}
function makePlane(c1 = 0xf4f6f8, c2 = 0x2b5fa8) {   // 機頭朝 +x，沒有任何航空公司的標誌 (尾翼只有幾何色塊)
  const g = new THREE.Group(), body = new THREE.MeshLambertMaterial({ color: c1 }), acc = new THREE.MeshLambertMaterial({ color: c2 }), dark = new THREE.MeshLambertMaterial({ color: 0x23282e }), grey = new THREE.MeshLambertMaterial({ color: 0xb8bec4 });
  const add = (geo, m, x, y, z, rz = 0, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.castShadow = true; g.add(o); return o; };
  add(new THREE.CylinderGeometry(1.7, 1.7, 26, 20), new THREE.MeshLambertMaterial({ map: fuselageTex(c2) }), 0, 3, 0, Math.PI / 2);   // 機身 (有窗戶的貼圖)
  add(new THREE.SphereGeometry(1.7, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), body, 13, 3, 0, -Math.PI / 2);   // 機頭
  add(new THREE.BoxGeometry(1.1, 0.5, 2.4), dark, 14.1, 3.9, 0, -0.5);                                 // 駕駛艙窗
  add(new THREE.ConeGeometry(1.7, 5, 18), body, -15.5, 3.3, 0, Math.PI / 2);                           // 機尾
  add(new THREE.ConeGeometry(0.35, 1.2, 8), grey, -18.4, 3.6, 0, Math.PI / 2);                         // 輔助動力的排氣口
  { const w = new THREE.Shape(); w.moveTo(3.5, 0); w.lineTo(-1.5, 0); w.lineTo(-4.5, 15); w.lineTo(-2.6, 15); w.lineTo(3.5, 0);   // 主翼 (後掠)
    for (const sz of [-1, 1]) { const geo = new THREE.ExtrudeGeometry(w, { depth: 0.35, bevelEnabled: false }); geo.rotateX(sz * Math.PI / 2); add(geo, body, 1, 2.2 + (sz > 0 ? 0.35 : 0), 0); }
    for (const sz of [-1, 1]) add(new THREE.BoxGeometry(1.6, 1.6, 0.15), acc, -2.8, 2.9, sz * 15.1);   // 翼尖小翼
  }
  for (const z of [-6, 6]) { add(new THREE.CylinderGeometry(0.95, 0.85, 3.4, 14), acc, 2.9, 1.4, z, Math.PI / 2); add(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 14), dark, 4.62, 1.4, z, Math.PI / 2); add(new THREE.BoxGeometry(1.6, 0.9, 0.35), grey, 1.8, 2.05, z); }   // 引擎、進氣口、吊架
  { const t = new THREE.Shape(); t.moveTo(0, 0); t.lineTo(-4.5, 0); t.lineTo(-5.6, 6.2); t.lineTo(-3.8, 6.2); t.lineTo(0, 0); const geo = new THREE.ExtrudeGeometry(t, { depth: 0.4, bevelEnabled: false }); geo.translate(0, 0, -0.2); add(geo, body, -12.6, 4.4, 0);   // 垂直尾翼
    const st = new THREE.Shape(); st.moveTo(-1.2, 0.2); st.lineTo(-3.9, 0.2); st.lineTo(-5.2, 5.6); st.lineTo(-3.6, 5.6); st.lineTo(-1.2, 0.2); const g2 = new THREE.ExtrudeGeometry(st, { depth: 0.44, bevelEnabled: false }); g2.translate(0, 0, -0.22); add(g2, acc, -12.6, 4.4, 0); }   // 尾翼的色塊
  { const h = new THREE.Shape(); h.moveTo(0, 0); h.lineTo(-3, 0); h.lineTo(-4.2, 5.2); h.lineTo(-2.9, 5.2); h.lineTo(0, 0); for (const sz of [-1, 1]) { const geo = new THREE.ExtrudeGeometry(h, { depth: 0.25, bevelEnabled: false }); geo.rotateX(sz * Math.PI / 2); add(geo, body, -13.2, 3.6 + (sz > 0 ? 0.25 : 0), 0); } }   // 水平尾翼
  for (const [x, z] of [[9.5, 0], [-0.5, -2.4], [-0.5, 2.4]]) { add(new THREE.BoxGeometry(0.25, 1.4, 0.25), grey, x, 1.2, z); add(wheelGeo(0.42, 0.5), dark, x, 0.42, z); }   // 起落架
  return mergeStatic(g);
}
const PORT = { trucks: [], plane: null, radar: null };
const RUNWAY_LIGHT = new THREE.MeshBasicMaterial({ color: 0x8fa9ff, toneMapped: false });   // 跑道邊燈 (晚上變亮，見 setDayTime)
{
  const R = RR, U = u => R + u;
  // 碼頭的貨櫃堆：20 呎貨櫃 (6 × 2.6 × 2.45 公尺)，浪板貼圖，合成一個物件
  const geos = [], cc = CONT_COLORS, r = rng(5);
  for (let x = U(SPUR.shipU1 + 24); x < U(SPUR.len - 8); x += 6.3) {
    if (Math.abs(x - U(SPUR.shipU1 + 48)) < 9) continue;   // 起重機的位置空出來
    for (const zo of [L.front + L.dep + 3, L.front + L.dep + 5.6]) for (let k = 0, n = 1 + Math.floor(r() * 4); k < n; k++) geos.push(containerGeo(6, 2.59, 2.44, x, 1.3 + k * 2.6, -R - zo, cc[Math.floor(r() * cc.length)]));
  }
  if (geos.length) city.add(containerMesh(geos));   // geos 是 [浪板, 門] 的配對
  // 機場
  const z0 = -R + L.shop + L.dep + 2, xr0 = U(30), xr1 = U(SPUR.len + 50), zr = RUN_Z;
  PORT.run = { xa: xr0 + 14, xb: xr1 - 14, z: zr };
  const apron = new THREE.MeshLambertMaterial({ color: 0xb4b3ad }), grass = new THREE.MeshLambertMaterial({ color: 0x7c9a5c }), tarmac = new THREE.MeshLambertMaterial({ color: 0x3c3f44 });
  flatRect(U(L.shop + L.dep + 2), z0, U(SPUR.len + 72), -R + 121, 0.004, grass);   // 機場的草地 (一路到外圍的樓)
  flatRect(U(SPUR.airU - 20), z0, U(SPUR.len + 30), -R + 58, 0.01, apron);
  void tarmac;
  flatRect(xr0, zr - 9, xr1, zr + 9, 0.014, MAT.road, (xr1 - xr0) / 8, 18 / 8);   // 跑道 (柏油)
  for (const x of [U(SPUR.airU - 10), U(SPUR.len + 12)]) flatRect(x - 6, -R + 57, x + 6, zr - 8.9, 0.012, MAT.road, 12 / 8, (zr - 8.9 + R - 57) / 8);   // 滑行道
  for (let x = xr0 + 30; x < xr1 - 30; x += 12) flatRect(x, zr - 0.25, x + 6, zr + 0.25, 0.018, MAT.white);   // 中線
  for (const xe of [xr0 + 3, xr1 - 9]) for (let k = -3; k <= 3; k++) flatRect(xe, zr + k * 2.2 - 0.6, xe + 6, zr + k * 2.2 + 0.6, 0.018, MAT.white);   // 跑道頭的斑馬紋
  for (const sz of [-1, 1]) flatRect(xr0 + 2, zr + sz * 8.2 - 0.18, xr1 - 2, zr + sz * 8.2 + 0.18, 0.018, MAT.white);   // 兩側邊線
  for (const [xe, d] of [[xr0 + 22, 1], [xr1 - 22, -1]]) for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) flatRect(xe + d * k * 6 - 1.5, zr + sz * 3.2 - 0.5, xe + d * k * 6 + 1.5, zr + sz * 3.2 + 0.5, 0.018, MAT.white);   // 著陸區標線
  { const num = (t, x, rot) => { const cv = mkCanvas(128, 128), g = cv.getContext('2d'); g.fillStyle = '#fff'; g.font = '900 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 68); const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial({ map: canvasTex(cv), transparent: true, depthWrite: false })); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.02, zr); city.add(m); };
    num('09', xr0 + 13, -Math.PI / 2); num('27', xr1 - 13, Math.PI / 2); }   // 跑道編號
  { const yl = new THREE.MeshBasicMaterial({ color: 0xe8b830 }); for (const x of [U(SPUR.airU - 10), U(SPUR.len + 12)]) flatRect(x - 0.15, -R + 57, x + 0.15, zr - 8.9, 0.016, yl);   // 滑行道黃色中線
    for (const xs of [U(SPUR.airU + 10), U(SPUR.airU + 36)]) { flatRect(xs - 0.15, -R + 31, xs + 0.15, -R + 57, 0.016, yl); flatRect(xs - 9, -R + 30, xs + 9, -R + 30.3, 0.016, yl); } }   // 停機位的導引線與停止線
  { // 跑道邊燈 (晚上會亮)
    const pts = []; for (let x = xr0 + 4; x < xr1 - 4; x += 10) for (const sz of [-1, 1]) pts.push([x, zr + sz * 8.8]);
    const lm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.3, 0.25), RUNWAY_LIGHT, pts.length), M4 = new THREE.Matrix4();
    pts.forEach(([x, z], k) => { M4.makeTranslation(x, 0.15, z); lm.setMatrixAt(k, M4); }); lm.computeBoundingSphere(); city.add(lm);
  }
  // 航廈 (面向港區大道) 與塔台
  const tx0 = U(SPUR.airU + 1.5), tx1 = U(SPUR.airU + 41), tz0 = -R + L.front + 2, tz1 = -R + L.front + 22;
  const glassM = new THREE.MeshLambertMaterial({ color: 0x8fb6cf, emissive: 0x24445e, emissiveIntensity: 0.25 });
  // 航廈：一樓石材基座、上面整片帷幕玻璃 (直橫的窗框)、往前後出挑的白色屋頂與柱子；朝停機坪那一面接兩座空橋
  const curtain = (() => { const cv = mkCanvas(128, 128), g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#a9c9de'); gr.addColorStop(1, '#5f86a3'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(0, 128); g.lineTo(50, 0); g.lineTo(80, 0); g.lineTo(30, 128); g.fill(); g.fillStyle = '#dfe5ea'; for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 3, 128); g.fillRect(0, 0, 128, 3); g.fillRect(0, 62, 128, 2); return canvasTex(cv, { rep: true }); })();
  const cw = new THREE.MeshLambertMaterial({ map: curtain, emissive: 0x24445e, emissiveIntensity: 0.25 }), TW = tx1 - tx0, TD = tz1 - tz0;
  const term = new THREE.Mesh(new THREE.BoxGeometry(TW, 7.5, TD), cw); term.position.set((tx0 + tx1) / 2, 3.5 + 3.75, (tz0 + tz1) / 2); term.castShadow = term.receiveShadow = true; city.add(term);
  { const uv = term.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4), w = f < 2 ? TD : TW; uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * 7.5 / 3.75); } }
  const termG = new THREE.Group(); city.add(termG);   // 航廈的基座、屋頂、柱子合成一個網格
  const base = new THREE.Mesh(new THREE.BoxGeometry(TW + 0.4, 3.5, TD + 0.4), new THREE.MeshLambertMaterial({ color: 0xcfc8bb })); base.position.set((tx0 + tx1) / 2, 1.75, (tz0 + tz1) / 2); base.castShadow = base.receiveShadow = true; termG.add(base);
  const roofM = new THREE.Mesh(new THREE.BoxGeometry(TW + 6, 0.7, TD + 9), MAT.white); roofM.position.set((tx0 + tx1) / 2, 11.4, (tz0 + tz1) / 2); roofM.castShadow = true; termG.add(roofM);
  const roofTop = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, TW + 4, 24, 1, false, 0, Math.PI), MAT.white); roofTop.scale.set(1, 1.6, (TD + 6) / 2); roofTop.rotation.z = Math.PI / 2; roofTop.position.set((tx0 + tx1) / 2, 11.7, (tz0 + tz1) / 2); termG.add(roofTop);   // 弧形屋頂
  for (let x = tx0 - 2; x <= tx1 + 2.01; x += (TW + 4) / 6) for (const z of [tz0 - 3.6, tz1 + 3.6]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 11, 8), MAT.white); c.position.set(x, 5.5, z); termG.add(c); }   // 出挑屋頂的柱子
  mergeStatic(termG);
  for (const xs of [U(SPUR.airU + 10), U(SPUR.airU + 36)]) {   // 空橋：從航廈伸到飛機左前方的機門
    const bx = xs - 2.4, z0b = tz1, z1b = -R + 35.2, len = z1b - z0b, br = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, len), new THREE.MeshLambertMaterial({ color: 0xc4cad0 })); tube.position.set(0, 4.6, len / 2); br.add(tube);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.5, len - 1), new THREE.MeshLambertMaterial({ color: 0x3a5468 })); win.position.set(0, 5, len / 2); br.add(win);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3, 2.2), new THREE.MeshLambertMaterial({ color: 0xaab1b8 })); cab.position.set(0.3, 4.6, len - 0.6); br.add(cab);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.4), MAT.metal); leg.position.set(0, 1.6, len * 0.7); br.add(leg);
    for (const x of [-0.7, 0.7]) { const w = new THREE.Mesh(wheelGeo(0.4, 0.3), MAT.dark); w.position.set(x, 0.4, len * 0.7); br.add(w); }
    br.position.set(bx, 0, z0b); br.traverse(o => { if (o.isMesh) o.castShadow = true; }); city.add(mergeStatic(br));
  }
  { const cv = mkCanvas(512, 96), g = cv.getContext('2d'); g.fillStyle = '#1f4e8c'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = `900 56px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('機場航廈', 256, 50);
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: canvasTex(cv), toneMapped: false })); sgn.position.set((tx0 + tx1) / 2, 8.5, tz0 - 0.05); sgn.rotation.y = Math.PI; city.add(sgn); }
  COLL.push({ x0: tx0, x1: tx1, z0: tz0, z1: tz1 }); COLLB.push({ x0: tx0, x1: tx1, z0: tz0, z1: tz1 });
  const tw = new THREE.Group(), twx = U(SPUR.airU + 54), twz = -R + 34;
  { const sh = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.8, 26, 12), MAT.white); sh.position.y = 13; tw.add(sh);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 2.6, 4, 12), glassM); cab.position.y = 28; tw.add(cab);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 0.6, 12), MAT.dark); cap.position.y = 30.3; tw.add(cap);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.0, 1.2, 12), MAT.white); deck.position.y = 25.4; tw.add(deck);
    for (let k = 0; k < 4; k++) { const band = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.25, 12), MAT.metal); band.position.y = 6 + k * 5; tw.add(band); }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5, 6), MAT.metal); mast.position.set(1.5, 33, 0); tw.add(mast);
    const radar = new THREE.Group(); radar.position.y = 31.2; radar.userData.keep = true; tw.add(radar); PORT.radar = radar;   // 會轉的雷達 (不合併)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 8), MAT.metal); post.position.y = 0.6; radar.add(post);
    const dish = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.7, 0.25), MAT.white); dish.position.y = 1.35; radar.add(dish); }
  tw.position.set(twx, 0, twz); tw.traverse(o => { if (o.isMesh) o.castShadow = true; }); city.add(mergeStatic(tw));
  { // 停機坪的行李拖車與牽引車
    const cart = new THREE.Group(), C = hex => new THREE.MeshLambertMaterial({ color: hex });
    const tug = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 2.4), C(0xf2b632)); tug.position.set(0, 0.85, 0); cart.add(tug);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.9), C(0x2f3439)); seat.position.set(0, 1.6, -0.4); cart.add(seat);
    for (let k = 1; k <= 3; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 2.2), C(0x8e9aa4)); c.position.set(0, 0.85, -k * 2.8); cart.add(c); const bag = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 1.6), C([0x2c6fb7, 0xc0392b, 0x2e8b57][k - 1])); bag.position.set(0, 1.55, -k * 2.8); cart.add(bag); }
    for (let k = 0; k <= 3; k++) for (const x of [-0.75, 0.75]) { const w = new THREE.Mesh(wheelGeo(0.3, 0.2), MAT.dark); w.position.set(x, 0.3, -k * 2.8 + (k ? 0 : 0.6)); cart.add(w); }
    cart.position.set(U(SPUR.airU + 23), 0, -R + 40); cart.rotation.y = 0.4; cart.traverse(o => { if (o.isMesh) o.castShadow = true; }); city.add(mergeStatic(cart));
  }
  // 停在停機坪的飛機 (機頭朝航廈) 與會起降的飛機
  for (const [x, c2] of [[U(SPUR.airU + 10), 0x2b5fa8], [U(SPUR.airU + 36), 0x2e8b57]]) { const pl = makePlane(0xf4f6f8, c2); pl.position.set(x, 0, -R + 44); pl.rotation.y = Math.PI / 2; city.add(pl); }
  PORT.plane = makePlane(0xf4f6f8, 0xc0392b); PORT.plane.position.set(PORT.run.xa, 0, zr); city.add(PORT.plane);
  // 貨櫃車：港區與金融街盡頭的物流中心之間一直線來回 (見 truckUpdate)
  for (let i = 0; i < 3; i++) {
    // 車頭 (車廂、擋風玻璃、水箱罩、車燈、後照鏡、油箱、排氣管) + 拖車 (底盤、擋泥板、尾燈) + 40 呎貨櫃 (浪板貼圖)
    const g = new THREE.Group(), C = hex => new THREE.MeshLambertMaterial({ color: hex }), cabC = C([0xd94a3a, 0x3a6ea8, 0xf2f2f2][i]), dk = C(0x23272c), mt = C(0xb9bfc5), add = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
    add(2.4, 2.3, 2.4, 0, 2.05, 4.6, cabC); add(2.42, 0.9, 1.2, 0, 1.35, 6.25, cabC);          // 車廂、引擎蓋
    add(2.2, 0.9, 0.08, 0, 2.55, 5.81, C(0x2b3b4a));                                       // 擋風玻璃
    add(1.6, 0.6, 0.06, 0, 1.4, 6.87, mt); for (const x of [-0.95, 0.95]) add(0.35, 0.22, 0.05, x, 1.2, 6.88, C(0xfff2c0));   // 水箱罩、車燈
    for (const x of [-1.35, 1.35]) { add(0.08, 0.5, 0.3, x, 2.5, 5.6, dk); add(0.6, 0.55, 1.2, x * 0.85, 0.85, 3.6, mt); }   // 後照鏡、油箱
    add(0.16, 2.2, 0.16, 1.05, 3.1, 3.3, mt);                                                // 排氣管
    add(1.1, 0.3, 13.5, 0, 0.95, -2.4, dk); add(2.4, 0.15, 12.4, 0, 1.15, -3.2, C(0x3b3f45));   // 底盤、拖車平台
    for (const x of [-1.2, 1.2]) { add(0.08, 0.6, 0.5, x, 0.75, -6.3, dk); add(0.2, 0.15, 0.05, x * 0.9, 1.0, -9.42, C(0xc62828)); }   // 擋泥板、尾燈
    for (const z of [5.4, 3.2, 2.0, -6.8, -8.0]) for (const x of [-1.05, 1.05]) { const w = new THREE.Mesh(wheelGeo(0.52, 0.42), dk); w.position.set(x, 0.52, z); g.add(w); const hb = new THREE.Mesh(wheelGeo(0.24, 0.44), mt); hb.position.set(x, 0.52, z); g.add(hb); }
    g.add(containerMesh([containerGeo(12.1, 2.59, 2.44, 0, 2.55, -3.2, CONT_COLORS[(i * 2 + 1) % CONT_COLORS.length], Math.PI / 2)]));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; }); city.add(mergeStatic(g));
    PORT.trucks.push({ g, x: [TRK.doorE + TRK.inset, TRK.doorW - TRK.inset, TRK.doorW - TRK.inset][i], dir: [-1, 1, 1][i], st: 'in', wait: [1, 2, 16][i], v: 0, vmax: 8.5 });   // 一開始都在建築裡，錯開時間出來
  }
}
// 飛機起降：每 80 秒一輪 (轉向 → 起飛往東 → 消失在遠方 → 從東邊進場降落 → 滑行到西端)
// 噴水池：水珠的時間、水面波光慢慢漂、水幕往下流 (離遠了不更新)
function fountainUpdate(dt, T) {
  DROP_MAT.uniforms.time.value = T; DROP_MAT.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  for (const F of FOUNTAINS) {
    if (Math.hypot(camera.position.x - F.x, camera.position.z - F.z) > 90) continue;
    F.mats.forEach((t, i) => { t.offset.set(Math.sin(T * 0.13 + i) * 0.08 + T * 0.01, Math.cos(T * 0.11 + i) * 0.08); t.rotation = Math.sin(T * 0.05 + i) * 0.15; t.center.set(0.5, 0.5); });
    for (const c of F.curtains) c.offset.y = (c.offset.y + dt * 0.9) % 1;
  }
}
// 錦鯉：沿著各自的橢圓游，身體跟著左右擺 (離公園遠就不更新)
const _kM = new THREE.Matrix4(), _kQ = new THREE.Quaternion(), _kE = new THREE.Euler(), _kV = new THREE.Vector3(), _kS = new THREE.Vector3();
function koiUpdate(T) {
  const K = PARK.koi, P = PARK.pond; if (!K || Math.hypot(camera.position.x - P.x, camera.position.z - P.z) > 70) return;
  K.fish.forEach((f, i) => {
    const th = T * f.w + f.ph, x = P.x + f.ox + Math.cos(th) * f.rx, z = P.z + f.oz + Math.sin(th) * f.rz;
    const vx = -Math.sin(th) * f.rx * f.w, vz = Math.cos(th) * f.rz * f.w, yaw = Math.atan2(vx, vz) + Math.sin(T * 5 + f.ph) * 0.18;
    _kM.compose(_kV.set(x, 0.06, z), _kQ.setFromEuler(_kE.set(0, yaw, 0)), _kS.set(f.s, f.s, f.s)); K.m.setMatrixAt(i, _kM);
  });
  K.m.instanceMatrix.needsUpdate = true;
}
function planeUpdate(T) {
  const P = PORT.plane, R_ = PORT.run; if (!P) return;
  const xa = R_.xa, xb = R_.xb, Lr = xb - xa, K = [[0, xa, 0], [8, xa, 0], [14, xa + 0.1 * Lr, 0], [20, xa + 0.45 * Lr, 0], [24, xa + 0.8 * Lr, 0], [27, xb + 30, 16], [31, xb + 150, 42], [38, xb + 400, 95], [46, xb + 680, 140],
    [52, xb + 900, 160], [60, xb + 380, 80], [65, xb + 140, 34], [68, xb + 40, 14], [70, xb - 0.06 * Lr, 0], [74, xb - 0.55 * Lr, 0], [80, xa, 0]];
  const t = (window.__planeT ?? T) % 80; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;   // __planeT：測試截圖用，固定飛機的時間
  const [t0, x0, y0] = K[i], [t1, x1, y1] = K[i + 1], k = clamp((t - t0) / (t1 - t0), 0, 1), x = lerp(x0, x1, k), y = lerp(y0, y1, k);
  P.visible = !(t > 44 && t < 52);
  P.position.set(x, y, R_.z);
  if (t < 8) P.rotation.set(0, lerp(Math.PI, 0, clamp(t / 5, 0, 1)), 0);   // 在西端原地轉向
  else { const dx = x1 - x0, dy = y1 - y0; P.rotation.set(0, dx >= 0 ? 0 : Math.PI, Math.atan2(dy, Math.abs(dx) || 1) * (dx >= 0 ? 1 : 1)); }
}
// 貨櫃車：沿著 z = -R 一直線開 (西行走北邊車道、東行走南邊車道)，開進兩端建築的大門裡就看不見，停一下再從另一個車道開出來。
// 紅綠燈和路上的車一樣 (換算成回字型街上的位置用 sigLimit)；前方 14 公尺內有人、車或別台貨櫃車會減速停下
const TRK_PTS = [6.8, 2, -3, -8, -9.3];   // 貨櫃車身上用來判斷碰撞的幾個點 (車頭到車尾)
// 貨櫃車會經過的兩個路口 (東北角、西北角)。貨櫃車要進路口前，先確認路口裡沒有車、也沒有車正要進來，才「預約」路口開過去；
// 預約的期間，其他車在路口外面等 (左轉、右轉的車讓直行的貨櫃車)
const XBOX = [{ x0: RR - 4.3, x1: RR + 4.3, z0: -RR - 4.3, z1: -RR + 4.3, res: null }, { x0: -RR - 4.3, x1: -RR + 4.3, z0: -RR - 4.3, z1: -RR + 4.3, res: null }];
const inBox = (B, x, z, m = 0) => x > B.x0 - m && x < B.x1 + m && z > B.z0 - m && z < B.z1 + m;
function carFront(c) { const p = c.g.position, h = c.g.rotation.y, f = c.kind === 'bus' ? BUS_LEN / 2 : c.kind === 'car' ? 2.1 : 0.9; return [p.x + Math.sin(h) * f, p.z + Math.cos(h) * f, Math.sin(h), Math.cos(h)]; }
function boxEntry(c, B) {   // 這台車離進入路口還有幾公尺 (0：已經在裡面；Infinity：不會進去)
  const [fx, fz, hx, hz] = carFront(c); if (inBox(B, fx, fz, 0.2)) return 0;
  for (let d = 0.5; d <= 6; d += 0.5) if (inBox(B, fx + hx * d, fz + hz * d)) return d;
  return Infinity;
}
function boxBusy(B) { return CARS.some(c => { const d = boxEntry(c, B); return d === 0 || (d < 6 && c.v > 0.5); }); }   // 路口裡有車、或 6 公尺內有車正開過來
function truckLimit(T, laneZ) {
  const fx = T.x + T.dir * 6.9; let dmin = Infinity;
  const test = (px, pz) => { const fwd = (px - fx) * T.dir, lat = Math.abs(pz - laneZ); if (fwd > -1 && fwd < 14 && lat < 1.9 && fwd < dmin) dmin = fwd; };
  test(ME.x, ME.z);
  for (const c of CARS) { const p = c.g.position, h = c.g.rotation.y, hx = Math.sin(h), hz = Math.cos(h); if (c.kind === 'bus') { for (const k of [-4.8, -1.6, 1.6, 4.8]) test(p.x + hx * k, p.z + hz * k); } else if (c.kind === 'car') { test(p.x + hx * 1.9, p.z + hz * 1.9); test(p.x - hx * 1.9, p.z - hz * 1.9); } else test(p.x, p.z); }
  for (const w of WALKERS) if (w.p) test(w.p.x, w.p.z);
  for (const o of PORT.trucks) if (o !== T && o.st === 'drive' && o.dir === T.dir) for (const k of TRK_PTS) test(o.x + o.dir * k, T.dir < 0 ? TRK.zW : TRK.zE);
  return dmin === Infinity ? Infinity : Math.sqrt(2 * 4 * Math.max(0, dmin - 1.5));
}
function truckUpdate(dt) {
  if (PORT.radar) PORT.radar.rotation.y += dt * 1.6;   // 塔台的雷達一直轉
  for (const T of PORT.trucks) {
    if (window.__freezeTrucks) break;   // 測試截圖用
    if (T.st === 'in') {   // 在建築裡面：等一下，出口那個車道沒有別台貨櫃車擋著才開出來
      T.wait -= dt; T.g.visible = false;
      if (T.wait <= 0 && !PORT.trucks.some(o => o !== T && o.st === 'drive' && o.dir === T.dir && Math.abs(o.x - T.x) < 24)) { T.st = 'drive'; T.v = 0; T.g.visible = true; }
      else continue;
    }
    const laneZ = T.dir < 0 ? TRK.zW : TRK.zE, s = 2 * LAY.side + RR - T.x;   // 換算成回字型街上的位置 (北邊的街：x 越小 s 越大)
    let want = Math.min(T.vmax, truckLimit(T, laneZ), sigLimit({ s, dir: -T.dir, v: T.v, front: 7.2 }));
    const fx = T.x + T.dir * 6.9, tx = T.x - T.dir * 9.4;
    for (const B of XBOX) {
      if (B.res === T) { if ((T.dir > 0 ? tx > B.x1 : tx < B.x0) || T.st !== 'drive') B.res = null; continue; }   // 車尾離開路口：取消預約
      const dist = T.dir > 0 ? B.x0 - fx : fx - B.x1; if (dist < -0.5 || dist > 4) continue;   // 車頭快到路口了
      if (!B.res && !boxBusy(B)) B.res = T; else want = Math.min(want, Math.sqrt(8 * Math.max(0, dist - 0.8)));
    }
    T.v += (want - T.v) * Math.min(1, dt * (want < T.v ? 5 : 1.0)); T.v = Math.min(T.v, want); T.x += T.dir * T.v * dt;
    const end = T.dir < 0 ? TRK.doorW - TRK.inset : TRK.doorE + TRK.inset;
    if ((T.x - end) * T.dir >= 0) { T.x = end; T.st = 'in'; T.wait = 4 + Math.random() * 6; T.dir = -T.dir; T.g.visible = false; }   // 進門了：換到另一個方向，等一下再出來
    const lz = T.st === 'in' ? (T.dir < 0 ? TRK.zW : TRK.zE) : laneZ;
    T.g.position.set(T.x, T.x > RR + L.road - 0.5 ? 0.07 : 0, lz); T.g.rotation.y = T.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
}

/* ---------------- 長椅 (可以坐)：金屬椅腳、木頭座板與椅背。每張長椅有左右兩個座位，記在 SEATS ---------------- */
const SEATS = [];
function vcolGeo(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }
function benchParts(parts, x, z, ry) {   // ry：坐下來時面向的方向
  const f = [Math.sin(ry), Math.cos(ry)], at = (o, d) => [x + f[0] * d + Math.cos(ry) * o, z + f[1] * d - Math.sin(ry) * o];
  const bx = (w, h, d, o, y, dd, hex, rx = 0) => { const [px, pz] = at(o, dd), g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.rotateY(ry); g.translate(px, y, pz); parts.push(vcolGeo(g, hex)); };
  for (const o of [-0.78, 0.78]) { bx(0.07, 0.46, 0.06, o, 0.23, 0.18, '#2f3338'); bx(0.07, 0.88, 0.06, o, 0.44, -0.2, '#2f3338'); bx(0.07, 0.06, 0.46, o, 0.46, 0, '#2f3338'); bx(0.06, 0.05, 0.4, o, 0.68, 0.02, '#2f3338'); }   // 椅腳與扶手
  for (const d of [-0.16, -0.04, 0.08, 0.2]) bx(1.7, 0.045, 0.1, 0, 0.49, d, '#a7703f');   // 座板 (四條木板)
  for (const y of [0.68, 0.82]) bx(1.7, 0.1, 0.035, 0, y, -0.24, '#9a6a3c', -0.12);   // 椅背
  for (const o of [-0.42, 0.42]) { const [sx, sz] = at(o, 0); SEATS.push({ x: sx, z: sz, ry, h: 0.51, used: false }); }
  const hx = Math.abs(Math.cos(ry)) * 0.9 + Math.abs(Math.sin(ry)) * 0.3, hz = Math.abs(Math.sin(ry)) * 0.9 + Math.abs(Math.cos(ry)) * 0.3; COLL.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz });
}
// 石材與水的貼圖 (噴水池用)
const STONE_TEX = (() => { const cv = mkCanvas(128, 128), g = cv.getContext('2d'); g.fillStyle = '#c9c5bc'; g.fillRect(0, 0, 128, 128); speckle(g, 128, 128, 1400, ['#b8b3a8', '#d8d4cb', '#a9a49a', '#e2ded6', '#9d988e'], 41, 2); g.strokeStyle = 'rgba(110,104,95,.35)'; g.lineWidth = 1.5; for (const y of [0, 64]) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } for (const x of [0, 42, 85]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); g.beginPath(); g.moveTo(x + 21, 64); g.lineTo(x + 21, 128); g.stroke(); } return canvasTex(cv, { rep: true }); })();
const POOL_TEX = (() => { const cv = mkCanvas(128, 128), g = cv.getContext('2d'); g.fillStyle = '#20607e'; g.fillRect(0, 0, 128, 128); const cs = ['#2a7598', '#1f6788', '#3383a6', '#276f90', '#3c90b2']; for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) { g.fillStyle = cs[(x * 5 + y * 3) % 5]; g.fillRect(x + 1, y + 1, 7, 7); } return canvasTex(cv, { rep: true }); })();
const WATER_TEX = (() => {   // 水面的波光：淡淡的亮線，靠貼圖位移與旋轉看起來在動
  const cv = mkCanvas(256, 256), g = cv.getContext('2d'), r = rng(9); g.fillStyle = '#3f93c0'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 70; k++) { const y0 = r() * 256, a = 2 + r() * 5, ph = r() * 6, len = 30 + r() * 70, x0 = r() * 256; g.strokeStyle = `rgba(220,245,255,${0.18 + r() * 0.35})`; g.lineWidth = 1 + r() * 1.6; g.beginPath(); for (let x = 0; x <= len; x += 4) { const px = (x0 + x) % 256; const py = y0 + Math.sin(x / 9 + ph) * a; x ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  return canvasTex(cv, { rep: true });
})();
const CURTAIN_TEX = (() => {   // 從水盤邊緣流下來的水幕：一條一條直的水痕 (透明背景)
  const cv = mkCanvas(128, 128), g = cv.getContext('2d'), r = rng(12);
  for (let k = 0; k < 90; k++) { const x = r() * 128, w = 1 + r() * 2.5, y = r() * 128, h = 30 + r() * 90, a = 0.25 + r() * 0.5; const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(235,248,255,0)'); gr.addColorStop(0.3, `rgba(235,248,255,${a})`); gr.addColorStop(1, 'rgba(235,248,255,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h); if (y + h > 128) g.fillRect(x, y - 128, w, h); }
  return canvasTex(cv, { rep: true });
})();
function waterMat(rep = 1) { const t = WATER_TEX.clone(); t.needsUpdate = true; t.repeat.set(rep, rep); return new THREE.MeshPhongMaterial({ map: t, color: 0xbfe6ff, transparent: true, opacity: 0.86, shininess: 90, specular: 0x88aabb, emissive: 0x0c2a3a, emissiveIntensity: 0.6, depthWrite: false }); }
// 水柱：每一顆水珠沿著拋物線飛，時間在 shader 裡算 (幾百顆水珠也不用每格更新)
const DROP_MAT = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, scale: { value: 400 }, color: { value: new THREE.Color(0xe8f6ff) } }, transparent: true, depthWrite: false,
  vertexShader: 'attribute vec3 vel; attribute float phase; attribute float life; uniform float time; uniform float scale; varying float vA;\nvoid main() { float t = mod(time + phase * life, life); vec3 p = position + vel * t + vec3(0.0, -4.9 * t * t, 0.0); vA = 1.0 - smoothstep(0.8, 1.0, t / life);\n vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = 0.085 * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 color; varying float vA;\nvoid main() { vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard; gl_FragColor = vec4(color, vA * (1.0 - d * 3.2) * 0.9);\n#include <colorspace_fragment>\n}',
});
function dropJet(list, o, v, landY, n, jitter, r) {   // 一道水柱：起點 o、速度 v，落到 landY 的高度為止
  const a = 4.9, b = -v[1], c = landY - o[1], life = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  for (let k = 0; k < n; k++) { const j = () => 1 + (r() - 0.5) * jitter; list.push({ o, v: [v[0] * j() + (r() - 0.5) * jitter * 0.6, v[1] * j(), v[2] * j() + (r() - 0.5) * jitter * 0.6], ph: k / n + r() * 0.02, life: life * (1 + (r() - 0.5) * 0.06) }); }
}
function dropPoints(list) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(list.length * 3), V = new Float32Array(list.length * 3), Ph = new Float32Array(list.length), Lf = new Float32Array(list.length);
  list.forEach((d, i) => { P.set(d.o, i * 3); V.set(d.v, i * 3); Ph[i] = d.ph; Lf[i] = d.life; });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('vel', new THREE.BufferAttribute(V, 3)); g.setAttribute('phase', new THREE.BufferAttribute(Ph, 1)); g.setAttribute('life', new THREE.BufferAttribute(Lf, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...list[0].o), 6);
  const m = new THREE.Points(g, DROP_MAT); m.renderOrder = 3; return m;
}
const FOUNTAINS = [];   // 每格更新：水面波光、水幕往下流

/* ---------------- ETF 廣場：大螢幕、ETF 站牌、噴水池、牌樓 ---------------- */
const plazaG = new THREE.Group(); city.add(plazaG);
flatRect(PL.x0, PL.z0, PL.x1, PL.z1 + 0.2, 0.03, MAT.plaza, (PL.x1 - PL.x0) / 3, (PL.z1 - PL.z0) / 3);
const SCREEN = { cv: mkCanvas(1024, 576) };
{
  SCREEN.tex = canvasTex(SCREEN.cv);
  const z = PL.z0 + 2, frame = new THREE.Mesh(new THREE.BoxGeometry(17.4, 10.2, 0.8), MAT.dark); frame.position.set(0, 9, z); frame.castShadow = true; plazaG.add(frame);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ map: SCREEN.tex, toneMapped: false })); scr.position.set(0, 9, z + 0.42); plazaG.add(scr);
  for (const x of [-6, 6]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1), MAT.dark); leg.position.set(x, 2, z); plazaG.add(leg); }
  COLL.push({ x0: -8.7, x1: 8.7, z0: z - 0.6, z1: z + 0.6 });
}
const STOPS = {};
ETF_KEYS.forEach((k, i) => {
  const n = ETF_KEYS.length, x = n > 1 ? -6 + 12 * i / (n - 1) : 0, z = PL.z0 + 7.5;
  const cv = mkCanvas(256, 300), g = cv.getContext('2d'), e = ETFS[k];
  g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, 256, 300); g.fillStyle = e.color; g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#fff'; g.font = `900 64px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, 128, 50);
  g.fillStyle = '#1d2733'; g.font = `700 ${Math.min(34, 220 / e.name.length * 1.1)}px ${FONT}`; g.fillText(e.name, 128, 136);
  g.font = `500 24px ${FONT}`; g.fillStyle = '#56616e'; g.fillText(e.type + ' ETF', 128, 182); g.fillText('點我看導引線', 128, 222);
  g.fillStyle = e.color; g.fillRect(40, 252, 176, 14);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), MAT.metal); pole.position.set(x, 1.6, z); plazaG.add(pole);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.76), new THREE.MeshLambertMaterial({ map: canvasTex(cv), side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.15, emissiveMap: canvasTex(cv) }));
  sign.position.set(x, 2.35, z + 0.08); plazaG.add(sign); sign.userData.etf = k;
  STOPS[k] = { x, z, sign };
  COLL.push({ x0: x - 0.12, x1: x + 0.12, z0: z - 0.12, z1: z + 0.12 });
});
{ // 噴水池 (石材池子、兩層水盤、從水盤流下來的水幕、池邊 8 道拋物線水柱)、樹、長椅 (圍著噴水池，可以坐)
  const fx = -9.2, fz = PL.z1 - 9.6, G = new THREE.Group(); G.position.set(fx, 0, fz); plazaG.add(G);
  const stone = new THREE.MeshLambertMaterial({ map: STONE_TEX }), lathe = (pts, mat, seg = 40) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
  lathe([[3.02, 0], [3.1, 0.06], [3.1, 0.44], [3.02, 0.56], [2.72, 0.58], [2.64, 0.5], [2.62, 0.12]], stone, 48);   // 池子：外牆、圓弧的池邊、內牆
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.64, 40), new THREE.MeshLambertMaterial({ map: POOL_TEX })); floor.material.map.repeat.set(3, 3); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.12; G.add(floor);   // 池底的馬賽克
  lathe([[0.62, 0.12], [0.62, 0.26], [0.36, 0.36], [0.27, 0.62], [0.24, 1.25], [0.32, 1.4], [0.01, 1.42]], stone, 24);   // 下層柱子
  lathe([[0.3, 1.36], [0.62, 1.42], [1.04, 1.52], [1.16, 1.62], [1.12, 1.69], [1.02, 1.63], [0.32, 1.56], [0.01, 1.56]], stone, 40);   // 下層水盤
  lathe([[0.19, 1.55], [0.16, 2.0], [0.23, 2.2], [0.01, 2.21]], stone, 20);   // 上層柱子
  lathe([[0.16, 2.18], [0.36, 2.22], [0.6, 2.36], [0.67, 2.45], [0.63, 2.5], [0.56, 2.44], [0.2, 2.4], [0.01, 2.4]], stone, 32);   // 上層水盤
  lathe([[0.1, 2.39], [0.09, 2.6], [0.15, 2.68], [0.07, 2.8], [0.01, 2.83]], stone, 16);   // 頂端的噴頭
  const w0 = new THREE.Mesh(new THREE.CircleGeometry(2.64, 48), waterMat(2.2)); w0.rotation.x = -Math.PI / 2; w0.position.y = 0.44; G.add(w0);
  const w1 = new THREE.Mesh(new THREE.CircleGeometry(1.04, 32), waterMat(1)); w1.rotation.x = -Math.PI / 2; w1.position.y = 1.62; G.add(w1);
  const w2 = new THREE.Mesh(new THREE.CircleGeometry(0.58, 24), waterMat(0.6)); w2.rotation.x = -Math.PI / 2; w2.position.y = 2.46; G.add(w2);
  const curtain = (rTop, rBot, yTop, yBot) => { const t = CURTAIN_TEX.clone(); t.needsUpdate = true; t.repeat.set(Math.round(rTop * 6), 1); const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, yTop - yBot, 40, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, color: 0xd8eefa })); m.position.y = (yTop + yBot) / 2; m.renderOrder = 4; G.add(m); return t; };
  const c1 = curtain(1.15, 1.3, 1.64, 0.44), c2 = curtain(0.665, 0.76, 2.47, 1.62);
  // 水柱：池邊 8 個噴口往中間噴 (落在水幕外圈)，頂端往上噴一小段落回上層水盤
  const drops = [], r = rng(31);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2, ox = Math.cos(a) * 2.58, oz = Math.sin(a) * 2.58, T = 0.75, d = 0.8, vy = (0.44 - 0.62 + 4.9 * T * T) / T;
    const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 8), MAT.metal); nz.position.set(ox, 0.6, oz); G.add(nz);
    dropJet(drops, [fx + ox, 0.64, fz + oz], [-Math.cos(a) * d / T, vy, -Math.sin(a) * d / T], 0.44, 42, 0.05, r);
  }
  for (let k = 0; k < 60; k++) { const a = r() * Math.PI * 2, sp = 0.25 + r() * 0.3; dropJet(drops, [fx, 2.84, fz], [Math.cos(a) * sp, 2.9 + r() * 0.4, Math.sin(a) * sp], 2.46, 1, 0.02, r); }
  drops.forEach((d, i) => { if (i >= 8 * 42) d.ph = r(); });
  plazaG.add(dropPoints(drops));
  FOUNTAINS.push({ x: fx, z: fz, mats: [w0.material.map, w1.material.map, w2.material.map], curtains: [c1, c2] });
  for (const [ox, oz, ox2, oz2] of [[-2.25, -2.25, 2.25, 2.25], [-3.15, -1.3, 3.15, 1.3], [-1.3, -3.15, 1.3, 3.15]]) COLL.push({ x0: fx + ox, x1: fx + ox2, z0: fz + oz, z1: fz + oz2 });   // 用三個方塊近似圓形
  for (const [x, z] of [[11, PL.z0 + 9], [11, PL.z0 + 17], [-11.5, PL.z0 + 7], [12.5, PL.z1 - 5]]) instPush(INST.tree, x, 0, z, x, [0.8, 0.8, 0.8]);
  // 長椅：兩張面向噴水池 (離池邊 1.8 公尺，不會穿模)，右邊樹下三張
  const parts = [];
  benchParts(parts, fx - 5.0, fz + 0.4, Math.PI / 2); benchParts(parts, fx + 0.3, fz + 4.95, Math.PI);
  benchParts(parts, 9, PL.z0 + 13, 0); benchParts(parts, 12.6, PL.z0 + 13, 0); benchParts(parts, 13.2, PL.z1 - 9, -Math.PI / 2);
  const bm = new THREE.Mesh(mergeGeometries(parts), VCOL); bm.castShadow = bm.receiveShadow = true; plazaG.add(bm);
}
// 牌樓 (跨過馬路或廣場入口的大招牌)
function arch(cx, cz, ax, az, span, textA, textB, color = '#b3261e') {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = Math.atan2(ax, az) + Math.PI / 2; city.add(g);
  const red = new THREE.MeshLambertMaterial({ color });
  const top = span > 20 ? 9.5 : 6.6;
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, top, 0.5), red); p.position.set(s * span / 2, top / 2, 0); g.add(p); COLL.push({ x0: cx + ax * s * span / 2 - 0.3, x1: cx + ax * s * span / 2 + 0.3, z0: cz + az * s * span / 2 - 0.3, z1: cz + az * s * span / 2 + 0.3 }); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, 0.4, 0.5), red); beam.position.y = top + 0.15; g.add(beam);
  const mk = (t) => { const cv = mkCanvas(512, 96), x = cv.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 512, 96); x.strokeStyle = '#f6d36b'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 84); x.fillStyle = '#ffe9a8'; x.font = `900 58px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 256, 51); return canvasTex(cv); };
  const sw = Math.min(span * 0.7, top > 7 ? 6 : 8);
  [[textA, 0.32, 0], [textB, -0.32, Math.PI]].forEach(([t, z, ry]) => { const tx = mk(t); const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 96 / 512), new THREE.MeshLambertMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.2 })); m.position.set(0, top - 0.55, z); m.rotation.y = ry; g.add(m); });
  return mergeStatic(g);
}
// ax/az 是牌樓橫跨的方向
arch(0, RR - L.front - 0.6, 1, 0, 2 * L.plazaHalf - 1.5, 'ETF 廣場', 'ETF 廣場', '#1f4e8c');
arch(RR + L.shop + 1, -RR, 0, 1, 2 * L.road + 1.6, '回到商店街', '港區・機場', '#1f6b8a');   // 港區大道入口 (從商店街走過來看到「港區・機場」)
LAY.dists.forEach((d, i) => {
  const prev = LAY.dists[(i + LAY.dists.length - 1) % LAY.dists.length], s = d.s0 - L.dGap / 2, q = ringPt(s);
  // 牌樓的 A 面朝 +s：從 d 往回走的人看到 prev 的名稱；從 prev 走過來的人看到 d 的名稱
  arch(q.x, q.z, q.nx, q.nz, 2 * L.road + 1.6, DIST[prev.k].name, DIST[d.k].name);
});

/* ---------------- 樹：樹幹加兩根分枝，樹冠由 7 團葉子組成 (下面暗、上面亮)，扁平著色；大約 600 個三角形 ---------------- */
function treeGeo() {
  const parts = [], vc = (g, fn) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color(); for (let k = 0; k < p.count; k++) { fn(c, p.getX(k), p.getY(k), p.getZ(k)); a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); };
  const bark = (c, x, y) => c.set('#6b4f37').multiplyScalar(0.85 + 0.15 * Math.min(1, y / 3));
  vc(new THREE.CylinderGeometry(0.17, 0.27, 3.4, 8).translate(0, 1.7, 0), bark);
  for (const [ang, rz] of [[0.4, 0.75], [2.6, -0.7]]) vc(new THREE.CylinderGeometry(0.06, 0.11, 1.6, 6).translate(0, 0.8, 0).rotateZ(rz).rotateY(ang).translate(0, 2.7, 0), bark);
  const greens = ['#3f7f3a', '#4a8c42', '#367334', '#56984a', '#44853d', '#3b7a36', '#4f9145'];
  [[0, 4.7, 0, 1.75], [1.35, 4.15, 0.35, 1.3], [-1.3, 4.2, -0.25, 1.35], [0.3, 4.05, 1.35, 1.25], [-0.25, 4.1, -1.35, 1.3], [0.65, 5.5, -0.45, 1.15], [-0.6, 5.3, 0.65, 1.1]].forEach(([x, y, z, r0], i) => {
    const base = new THREE.Color(greens[i]);
    vc(new THREE.IcosahedronGeometry(r0, 1).scale(1, 0.82, 1).translate(x, y, z), (c, px, py) => c.copy(base).multiplyScalar(0.62 + 0.45 * Math.min(1, Math.max(0, (py - 2.9) / 3.6))));
  });
  return mergeGeometries(parts);
}
const SHADE_TEX = (() => { const cv = mkCanvas(64, 64), g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return canvasTex(cv, { srgb: false }); })();
const SHADE_EXTRA = [];   // 不是用 INST.tree 的樹 (粉紅花樹) 也要樹蔭

/* ---------------- 市民公園：草地、步道、水池、涼亭、長椅、樹，四周是矮樹籬與公寓 ----------------
   大盤跌 5% 以上時，在公園裡按 E 可以鋪報紙睡一覺 (見下面的 startSleep) */
const PARK = { cx: (PK.x0 + PK.x1) / 2, cz: (PK.z0 + PK.z1) / 2, pond: null, spots: [] };
{
  const W = PK.x1 - PK.x0, D = PK.z1 - PK.z0, cx = PARK.cx;
  const grassTex = (() => {   // 草地：割草機留下的深淺條紋、草葉、幾處三葉草和小野花
    const S = 256, cv = mkCanvas(S, S), g = cv.getContext('2d'), rr = rng(31);
    for (let y = 0; y < S; y += 64) { g.fillStyle = (y / 64) % 2 ? '#6c9a4a' : '#78a654'; g.fillRect(0, y, S, 64); }
    for (let i = 0; i < 2600; i++) { const x = rr() * S, y = rr() * S, l = 2 + rr() * 4; g.strokeStyle = pick(['#5e8a3f', '#86b35f', '#6f9f4c', '#92bd6a', '#577f3a'], Math.floor(rr() * 50)); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rr() - 0.5) * 2, y - l); g.stroke(); }
    for (let k = 0; k < 5; k++) { const cx0 = rr() * S, cy0 = rr() * S; g.fillStyle = 'rgba(70,120,50,.35)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(cx0 + (rr() - 0.5) * 30, cy0 + (rr() - 0.5) * 30, 2.2, 0, 7); g.fill(); } }
    for (let i = 0; i < 70; i++) { g.fillStyle = pick(['#ffffff', '#fff3a8', '#f7f2ff', '#ffd6e8'], Math.floor(rr() * 40)); g.beginPath(); g.arc(rr() * S, rr() * S, 1.3, 0, 7); g.fill(); }
    return canvasTex(cv, { rep: true });
  })();
  const grass = new THREE.MeshLambertMaterial({ map: grassTex });
  flatRect(PK.x0, PK.z0, PK.x1, PK.z1 + 0.05, 0.022, grass, W / 10, D / 10);
  // 步道：外圈一圈、中間一條從入口通到水池，兩個入口 (大螢幕左右兩邊) 各一小段
  const pv = MAT.plaza, inset = 5.5, pw = 2.6, y = 0.03;
  const a0 = PK.x0 + inset, a1 = PK.x1 - inset, b0 = PK.z0 + inset, b1 = PK.z1 - inset;
  flatRect(a0, b0, a1, b0 + pw, y, pv, (a1 - a0) / 3, 1); flatRect(a0, b1 - pw, a1, b1, y, pv, (a1 - a0) / 3, 1);
  flatRect(a0, b0, a0 + pw, b1, y, pv, 1, (b1 - b0) / 3); flatRect(a1 - pw, b0, a1, b1, y, pv, 1, (b1 - b0) / 3);
  for (const sx of [-1, 1]) flatRect(sx * 11.9 - pw / 2, b1 - 0.2, sx * 11.9 + pw / 2, PK.z1 + 0.5, y + 0.002, pv, 1, 2);
  const pondZ = PK.z0 + D * 0.38;
  flatRect(cx - pw / 2, pondZ + 8.5, cx + pw / 2, b1, y + 0.002, pv, 1, (b1 - pondZ) / 3);
  // 水池 (橢圓)：石頭池邊、水面、幾片荷葉
  const pr = [9.5, 7], pond = new THREE.Group(); pond.position.set(cx, 0, pondZ); pond.scale.set(pr[0] / 7, 1, pr[1] / 7); city.add(pond);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(7, 0.42, 6, 40), MAT.curb); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.16; rim.receiveShadow = true; pond.add(rim);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshLambertMaterial({ color: 0x2f4f4a })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.03; pond.add(bottom);   // 池底 (深綠灰)
  const wat = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshLambertMaterial({ color: 0x5b9ec4, transparent: true, opacity: 0.68 })); wat.rotation.x = -Math.PI / 2; wat.position.y = 0.09; pond.add(wat);   // 水面半透明，看得到下面的魚
  const leafM = new THREE.MeshLambertMaterial({ color: 0x3f7d3a });
  const lotusM = new THREE.MeshLambertMaterial({ color: 0xf2a0c4 }), lotusC = new THREE.MeshLambertMaterial({ color: 0xf6d34a });
  for (const [lx, lz, sc, fl] of [[-3, 2, 1, 1], [-2.2, 3.1, 0.8, 0], [3.4, -2, 1.1, 1], [4.2, -0.8, 0.7, 0], [1, 4.4, 0.9, 1], [-4.6, -1.2, 0.85, 0], [-3.8, -2.4, 0.6, 1]]) {
    const lf = new THREE.Mesh(new THREE.CircleGeometry(0.55 * sc, 12, 0.4, Math.PI * 1.8), leafM); lf.rotation.x = -Math.PI / 2; lf.position.set(lx, 0.11, lz); pond.add(lf);
    if (fl) {   // 荷花：一圈尖尖的粉紅花瓣，中間黃色的蓮蓬 (池子的群組有橫向縮放，花另外放回正圓)
      const f = new THREE.Group(); f.position.set(lx + 0.12, 0.12, lz - 0.08); f.scale.set(7 / pr[0], 1, 7 / pr[1]); pond.add(f);
      for (let k = 0; k < 8; k++) { const pt = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), lotusM); pt.position.set(Math.cos(k / 8 * 6.283) * 0.08, 0.1, Math.sin(k / 8 * 6.283) * 0.08); pt.rotation.set(Math.sin(k / 8 * 6.283) * 0.6, 0, -Math.cos(k / 8 * 6.283) * 0.6); f.add(pt); }
      const cc0 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.06, 8), lotusC); cc0.position.y = 0.1; f.add(cc0);
    }
  }
  mergeStatic(pond);   // 池邊、池底、荷葉、荷花合成一個網格 (水面是半透明的，保留獨立)
  PARK.pond = { x: cx, z: pondZ, rx: pr[0], rz: pr[1] };
  { // 錦鯉：8 條在水面下繞圈游 (InstancedMesh，靠近公園時才更新)
    const vcK = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
    const body = new THREE.SphereGeometry(1, 10, 8).scale(0.1, 0.055, 0.3), tail = new THREE.ConeGeometry(0.1, 0.18, 6).rotateX(-Math.PI / 2).scale(1, 0.35, 1).translate(0, 0, -0.36);
    const fins = new THREE.BoxGeometry(0.3, 0.01, 0.08).translate(0, -0.01, 0.06);
    const geo = mergeGeometries([vcK(body, '#ffffff'), vcK(tail, '#ffffff'), vcK(fins, '#ffffff')]);
    const n = 8, m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), n), rk = rng(808), C = new THREE.Color();
    PARK.koi = { m, fish: [] };
    for (let i = 0; i < n; i++) { PARK.koi.fish.push({ rx: pr[0] * (0.25 + rk() * 0.45), rz: pr[1] * (0.25 + rk() * 0.45), ox: (rk() - 0.5) * 2, oz: (rk() - 0.5) * 1.5, w: (rk() < 0.5 ? -1 : 1) * (0.18 + rk() * 0.22), ph: rk() * 6.28, s: 0.8 + rk() * 0.5 }); m.setColorAt(i, C.set(['#ff7a1a', '#f6f3ea', '#e2452c', '#f5b63a', '#ff8f3a', '#ffffff', '#d83a2a', '#ffb347'][i])); }
    m.frustumCulled = false; city.add(m);
  }
  for (const [fx, fz] of [[0.95, 0.45], [0.7, 0.8], [0.35, 0.97]]) COLL.push({ x0: cx - pr[0] * fx, x1: cx + pr[0] * fx, z0: pondZ - pr[1] * fz, z1: pondZ + pr[1] * fz });   // 用三個方塊近似橢圓的撞牆範圍
  // 涼亭 (紅柱、四角屋頂)：零件放在 pavG，公園蓋好後合成一個網格
  const pavG = new THREE.Group(); city.add(pavG);
  const pvx = PK.x0 + W * 0.24, pvz = PK.z0 + D * 0.3, red = new THREE.MeshLambertMaterial({ color: 0xa8322b }), roofM = new THREE.MeshLambertMaterial({ color: 0x2f5e46 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3, 8), red); pl.position.set(pvx + sx * 2, 1.5, pvz + sz * 2); pl.castShadow = true; pavG.add(pl); COLL.push({ x0: pvx + sx * 2 - 0.2, x1: pvx + sx * 2 + 0.2, z0: pvz + sz * 2 - 0.2, z1: pvz + sz * 2 + 0.2 }); }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 1.9, 4, 1), roofM); roof.rotation.y = Math.PI / 4; roof.position.set(pvx, 3.9, pvz); roof.castShadow = true; pavG.add(roof);
  const eave = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 5.2), red); eave.position.set(pvx, 3.05, pvz); pavG.add(eave);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5, 0.18, 5), MAT.curb); floor.position.set(pvx, 0.09, pvz); floor.receiveShadow = true; pavG.add(floor);
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.75, 14), MAT.curb); tbl.position.set(pvx, 0.45, pvz); pavG.add(tbl); COLL.push({ x0: pvx - 0.6, x1: pvx + 0.6, z0: pvz - 0.6, z1: pvz + 0.6 });
  // 長椅 (木頭座板加椅背) 與樹籬：合成一個網格
  const parts = [], colr = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.toNonIndexed(); };
  const boxP = (w, h, d, x, yy, z, ry, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(x, yy, z); parts.push(colr(g, hex)); };
  const bench = (x, z, ry) => benchParts(parts, x, z, ry);   // 長椅 (可以坐)，見 benchParts

  for (let t = 0.2; t < 0.9; t += 0.3) { bench(a0 - 0.9, b0 + (b1 - b0) * t, Math.PI / 2); bench(a1 + 0.9, b0 + (b1 - b0) * t + 4, -Math.PI / 2); }
  bench(cx - 5, b0 - 0.9, 0); bench(cx + 6, b0 - 0.9, 0);
  for (const [bx, bz, ry] of [[cx - 4, pondZ + pr[1] + 2.4, Math.PI], [cx + 4, pondZ + pr[1] + 2.4, Math.PI]]) bench(bx, bz, ry);
  // 樹籬：沿著公園邊緣 (廣場那一邊留兩個入口)
  const hed = '#3d6b36', hh = 1.0;
  boxP(W, hh, 0.8, cx, hh / 2, PK.z0 + 0.4, 0, hed); boxP(0.8, hh, D, PK.x0 + 0.4, hh / 2, PARK.cz, 0, hed); boxP(0.8, hh, D, PK.x1 - 0.4, hh / 2, PARK.cz, 0, hed);
  for (const [h0, h1] of [[PK.x0, -14.5], [-9.2, 9.2], [14.5, PK.x1]]) boxP(h1 - h0, hh, 0.8, (h0 + h1) / 2, hh / 2, PK.z1 - 0.6, 0, hed);
  for (const [h0, h1] of [[PK.x0, -14.5], [14.5, PK.x1]]) COLL.push({ x0: h0, x1: h1, z0: PK.z1 - 1, z1: PK.z1 - 0.2 });
  const pm = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true })); pm.castShadow = true; pm.receiveShadow = true; city.add(pm);
  // 樹：沿著外圈步道兩側與草地，避開步道、水池、涼亭；有一棵很大的榕樹 (樹下是睡午覺的好地方)
  // 花圃：矮邊框 (石材或紅磚) 加上鋪滿花的土面貼圖，上面再放一朵一朵的立體小花 (InstancedMesh，上千朵只要 1 個 draw call)
  const BEDS = [], FL = [], MOUND = [], rf = rng(55);
  const PAL = { warm: ['#e8443a', '#f4a62a', '#ffd23f', '#ff7a45', '#ffffff'], pink: ['#f06aa6', '#c86ad8', '#ff9ccc', '#ffffff', '#b04fc4'], cool: ['#5c7cfa', '#ffffff', '#ffd23f', '#9b7cf0', '#74c0fc'] };
  const flowerTex = pal => { const cv = mkCanvas(128, 128), g = cv.getContext('2d'), rr = rng(hashStr(pal.join())); g.fillStyle = '#3f6a32'; g.fillRect(0, 0, 128, 128); speckle(g, 128, 128, 500, ['#355c2a', '#4f7d3c', '#2f5225'], 9, 3); for (let i = 0; i < 420; i++) { g.fillStyle = pal[Math.floor(rr() * pal.length)]; g.beginPath(); g.arc(rr() * 128, rr() * 128, 1.6 + rr() * 1.4, 0, 7); g.fill(); } return canvasTex(cv, { rep: true }); };
  const FMAT = Object.fromEntries(Object.entries(PAL).map(([k, p]) => [k, new THREE.MeshLambertMaterial({ map: flowerTex(p) })]));
  const edgeParts = [];
  const edge = (w, h, d, x, y, z, ry, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(x, y, z); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); edgeParts.push(g.toNonIndexed()); };
  const sprinkle = (inside, area, pal, x0, x1, z0, z1) => {   // 在花圃範圍內撒小花與葉叢
    for (let k = 0, n = Math.round(area * 7); k < n; k++) { const x = x0 + rf() * (x1 - x0), z = z0 + rf() * (z1 - z0); if (!inside(x, z)) { k -= 0.9; continue; } FL.push({ x, y: 0.3 + rf() * 0.14, z, s: 0.7 + rf() * 0.6, ry: rf() * 6, c: pal[Math.floor(rf() * pal.length)] }); }
    for (let k = 0, n = Math.round(area * 0.8); k < n; k++) { const x = x0 + rf() * (x1 - x0), z = z0 + rf() * (z1 - z0); if (!inside(x, z)) continue; MOUND.push({ x, y: 0.18, z, s: 0.6 + rf() * 0.7, ry: rf() * 6, c: pick(['#3e7a3a', '#4c8a43', '#356b31', '#5a9a4c'], Math.floor(rf() * 40)) }); }
  };
  const rectBed = (xa, za, xb, zb, palK, brick) => {
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);   // 兩個角的順序不拘
    const ec = brick ? '#a85a3c' : '#cfc8b8', t = 0.22, w = x1 - x0, d = z1 - z0;
    edge(w + t * 2, 0.28, t, (x0 + x1) / 2, 0.14, z0 - t / 2, 0, ec); edge(w + t * 2, 0.28, t, (x0 + x1) / 2, 0.14, z1 + t / 2, 0, ec);
    edge(t, 0.28, d, x0 - t / 2, 0.14, (z0 + z1) / 2, 0, ec); edge(t, 0.28, d, x1 + t / 2, 0.14, (z0 + z1) / 2, 0, ec);
    const top = new THREE.Mesh(planeUV(w, d, w / 3, d / 3), FMAT[palK]); top.rotation.x = -Math.PI / 2; top.position.set((x0 + x1) / 2, 0.24, (z0 + z1) / 2); top.receiveShadow = true; city.add(top);
    sprinkle(() => true, w * d, PAL[palK], x0 + 0.15, x1 - 0.15, z0 + 0.15, z1 - 0.15); BEDS.push({ x0: x0 - 0.5, x1: x1 + 0.5, z0: z0 - 0.5, z1: z1 + 0.5 });
  };
  const roundBed = (x, z, rad, palK, brick) => {
    const ec = brick ? '#a85a3c' : '#cfc8b8', n = 22;
    for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * Math.PI * 2; edge(2 * Math.PI * rad / n + 0.05, 0.28, 0.22, x + Math.cos(a) * rad, 0.14, z + Math.sin(a) * rad, -a + Math.PI / 2, ec); }
    const top = new THREE.Mesh(new THREE.CircleGeometry(rad, 28), FMAT[palK]); top.rotation.x = -Math.PI / 2; top.position.set(x, 0.24, z); top.receiveShadow = true; city.add(top);
    sprinkle((px, pz) => Math.hypot(px - x, pz - z) < rad - 0.2, Math.PI * rad * rad, PAL[palK], x - rad, x + rad, z - rad, z + rad); BEDS.push({ x0: x - rad - 0.5, x1: x + rad + 0.5, z0: z - rad - 0.5, z1: z + rad + 0.5 });
    if (rad > 2) { const p0 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 8), MAT.curb); p0.position.set(x, 0.75, z); pavG.add(p0); }   // 中間的小石柱
  };
  // 中間步道兩側的長花圃、外圈步道四個內角的圓形花圃、入口告示牌旁、榕樹下的半圈
  for (const sx of [-1, 1]) rectBed(cx + sx * (pw / 2 + 0.7), pondZ + 10.5, cx + sx * (pw / 2 + 2.6), b1 - 3, sx < 0 ? 'warm' : 'pink', false);
  [[a0 + pw + 4.2, b0 + pw + 4.2, 'pink'], [a1 - pw - 4.2, b0 + pw + 4.2, 'cool'], [a0 + pw + 4.2, b1 - pw - 4.2, 'cool'], [a1 - pw - 4.2, b1 - pw - 4.2, 'warm']].forEach(([x, z, k], i) => roundBed(x, z, 2.6, k, i % 2 === 1));
  rectBed(cx + 7, b1 - 2.4, cx + 12, b1 - 0.9, 'cool', true);
  rectBed(cx - 12, b1 - 2.4, cx - 7, b1 - 0.9, 'warm', true);
  // 池邊一圈花 (不做邊框) 與圓石
  { const k = PAL.pink.concat(PAL.cool); for (let t = 0; t < 1; t += 0.004) { const a = t * Math.PI * 2; if (Math.abs(Math.sin(a) - 1) < 0.25) continue; const rr2 = 1.12 + rf() * 0.12; FL.push({ x: cx + Math.cos(a) * pr[0] * rr2, y: 0.22 + rf() * 0.12, z: pondZ + Math.sin(a) * pr[1] * rr2, s: 0.7 + rf() * 0.5, ry: rf() * 6, c: k[Math.floor(rf() * k.length)] }); } }
  const ROCK = [];
  for (let k = 0; k < 10; k++) { const a = (k + rf() * 0.6) / 10 * Math.PI * 2; if (Math.abs(Math.sin(a) - 1) < 0.3) continue; ROCK.push({ x: cx + Math.cos(a) * pr[0] * 1.11, y: 0.05, z: pondZ + Math.sin(a) * pr[1] * 1.11, s: 0.28 + rf() * 0.22, ry: rf() * 6, c: pick(['#8d8a84', '#a19d95', '#9a958c'], k) }); }   // 池邊的圓石 (在池邊外面，不卡進池邊)
  const instC = (geo, items, shadow) => {
    if (!items.length) return null; const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), items.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    items.forEach((it, i) => { M4.compose(V.set(it.x, it.y, it.z), Q.setFromEuler(E.set(0, it.ry || 0, 0)), S.set(it.sx || it.s || 1, it.sy || it.s || 1, it.sz || it.s || 1)); m.setMatrixAt(i, M4); m.setColorAt(i, C.set(it.c || '#ffffff')); });
    m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); city.add(m); return m;
  };
  { const fg = new THREE.OctahedronGeometry(0.1, 0); fg.scale(1, 0.6, 1); instC(fg, FL, false); }
  instC(new THREE.DodecahedronGeometry(0.3, 0).scale(1, 0.7, 1), MOUND, false);
  instC(new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.55, 0.85), ROCK, true);
  const em = new THREE.Mesh(mergeGeometries(edgeParts), VCOL); em.receiveShadow = true; em.castShadow = true; city.add(em);
  for (const b of BEDS) COLL.push(b.x1 - b.x0 > 3 || b.z1 - b.z0 > 3 ? { x0: b.x0 + 0.4, x1: b.x1 - 0.4, z0: b.z0 + 0.4, z1: b.z1 - 0.4 } : b);   // 不能走進花圃
  // 開粉紅花的樹 (涼亭旁)
  const BLOSSOM = [];
  for (const [dx, dz] of [[-4.5, -3.5], [4.5, -4.2], [-4.8, 4], [5.2, 3.6], [0, 6.2]]) BLOSSOM.push({ x: pvx + dx, y: 0, z: pvz + dz, s: 1.3 + rf() * 0.3, ry: rf() * 6, c: pick(['#f4a8c8', '#f7b6d2', '#ec8fb8'], Math.floor(rf() * 30)) });
  {
    const vc = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
    const bt = [vc(new THREE.CylinderGeometry(0.12, 0.17, 2, 6).translate(0, 1, 0), '#7a5a40')];
    for (const [ox, oy, oz, rs] of [[0, 2.8, 0, 1.1], [0.7, 2.4, 0.3, 0.8], [-0.6, 2.5, -0.3, 0.85], [0.1, 3.4, -0.4, 0.75], [0.6, 3.0, -0.6, 0.7], [-0.5, 3.1, 0.6, 0.72]]) bt.push(vc(new THREE.IcosahedronGeometry(rs, 1).translate(ox, oy, oz), '#ffffff'));
    const bm = instC(mergeGeometries(bt), BLOSSOM, true); if (bm) bm.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });   // 樹冠白色乘上每棵樹的粉紅色，樹幹是深色
    for (const b of BLOSSOM) { COLL.push({ x0: b.x - 0.25, x1: b.x + 0.25, z0: b.z - 0.25, z1: b.z + 0.25 }); SHADE_EXTRA.push({ x: b.x, y: 0.036, z: b.z, ry: 0, s: [3.4 * b.s, 1, 3.4 * b.s] }); }
  }
  const r = rng(77), onPath = (x, z) => (x > a0 - 1.2 && x < a0 + pw + 1.2) || (x > a1 - pw - 1.2 && x < a1 + 1.2) || (z > b0 - 1.2 && z < b0 + pw + 1.2) || (z > b1 - pw - 1.2 && z < b1 + 1.2) || (Math.abs(x - cx) < 2.5 && z > pondZ);
  const bad = (x, z) => BEDS.some(b => x > b.x0 - 0.6 && x < b.x1 + 0.6 && z > b.z0 - 0.6 && z < b.z1 + 0.6) || BLOSSOM.some(p => Math.hypot(x - p.x, z - p.z) < 3.4) || onPath(x, z) || Math.hypot((x - cx) / (pr[0] + 2.5), (z - pondZ) / (pr[1] + 2.5)) < 1 || Math.hypot(x - pvx, z - pvz) < 5 || z > PK.z1 - 2.5;
  let n = 0; const TREES = [];
  for (let k = 0; k < 500 && n < 30; k++) { const x = PK.x0 + 1.8 + r() * (W - 3.6), z = PK.z0 + 1.8 + r() * (D - 3.6); if (bad(x, z) || TREES.some(t => Math.hypot(x - t[0], z - t[1]) < 4.2)) continue; const sc = 1.12 + r() * 0.4; TREES.push([x, z]); instPush(INST.tree, x, 0, z, r() * 6, [sc, sc, sc], pick(['#ffffff', '#eef7e6', '#f6ffe9', '#e4efdc'], Math.floor(r() * 40))); COLL.push({ x0: x - 0.32, x1: x + 0.32, z0: z - 0.32, z1: z + 0.32 }); n++; }   // 公園的樹：比較高 (7 到 10 公尺)，樹冠大
  const bx = PK.x0 + W * 0.74, bz = PK.z0 + D * 0.66; instPush(INST.tree, bx, 0, bz, 0.4, [2.5, 1.65, 2.5], '#e8f2dc'); COLL.push({ x0: bx - 0.7, x1: bx + 0.7, z0: bz - 0.7, z1: bz + 0.7 });   // 大榕樹：又寬又大的樹冠
  { const rr = rng(404); for (let k = 0; k < 16; k++) { const a = rr() * 6.283, d0 = 1.2 + rr() * 3.8, h = 4.2 + rr() * 0.8, rt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, h, 5), new THREE.MeshLambertMaterial({ color: 0x5a4330 })); rt.position.set(bx + Math.cos(a) * d0, h / 2, bz + Math.sin(a) * d0); pavG.add(rt); } }   // 榕樹的氣根
  PARK.banyan = { x: bx, z: bz };
  mergeStatic(pavG);
  for (let t = 0; t < 1; t += 0.25) { instPush(INST.lamp, a0 + pw + 0.3, 0, b0 + (b1 - b0) * (t + 0.125), Math.PI / 2); instPush(INST.lamp, a1 - pw - 0.3, 0, b0 + (b1 - b0) * (t + 0.125), -Math.PI / 2); }
  // 入口牌樓與公園告示牌
  for (const sx of [-1, 1]) arch(sx * 11.9, PK.z1 - 0.4, 1, 0, 4.6, 'ETF 廣場', '市民公園', '#2f6b3a');
  const cv = mkCanvas(512, 300), g = cv.getContext('2d');
  g.fillStyle = '#2f5a35'; g.fillRect(0, 0, 512, 300); g.strokeStyle = '#e9d9a6'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 284);
  g.fillStyle = '#fff6d8'; g.textAlign = 'center'; g.font = `900 64px ${FONT}`; g.fillText('市民公園', 256, 90);
  g.font = `500 30px ${FONT}`; g.fillText('大盤跌 5% 以上的日子', 256, 160); g.fillText('可以在草地上鋪報紙睡一覺', 256, 205); g.font = `500 24px ${FONT}`; g.fillStyle = '#cfe3c4'; g.fillText('(只是城市的玩笑，不是投資建議)', 256, 255);
  const sx = cx + 5, sz = PK.z1 - 4.5, post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), MAT.trunk); post.position.set(sx, 0.7, sz); city.add(post);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.29), new THREE.MeshLambertMaterial({ map: canvasTex(cv), side: THREE.DoubleSide })); sign.position.set(sx, 1.8, sz); city.add(sign);
  COLL.push({ x0: sx - 0.2, x1: sx + 0.2, z0: sz - 0.2, z1: sz + 0.2 });
  // 公園裡的人 (離你近的會換成有動畫的人物)：涼亭下聊天、水池邊看魚
  for (const [x, z, ry] of [[pvx - 1, pvz + 0.9, Math.PI * 0.9], [pvx + 1.1, pvz - 0.6, -Math.PI * 0.4], [cx + 3, pondZ - pr[1] - 1.4, 0], [cx - 7.5, pondZ - 3, Math.PI / 2]]) shopkeepers.push({ x, z, ry, h: hashStr('park' + x), n: null });
  // 坐在長椅上的人 (每張長椅只坐一邊，另一邊留給玩家)：池邊兩張、外圈步道一張、廣場一張
  for (const k of [4, 14, 26, 28]) { const st = SEATS[k]; if (!st || st.used) continue; st.used = true; shopkeepers.push({ x: st.x, z: st.z, ry: st.ry, h: hashStr('sit' + k), n: null, sit: st }); }   // 廣場樹下一張、公園外圈步道一張、池邊兩張
}

/* ---------------- 廣場兩側的小廣場：店後面、公園樹籬前面原本是一塊空地 (背景的樓在這裡讓開廣場) ----------------
   鋪上和廣場一樣的石板，西側 (噴水池那邊) 放花台和樹、長椅、飲料攤、機車停車格、路燈。
   u 是離廣場邊緣的距離 (往外為正)，東西兩側用同一份配置，和背景的樓重疊的擺設就不放 (東側大部分被樓佔掉) */
{
  const z0 = PK.z1, z1 = RR - L.front - L.dep, U = 21;   // 公園樹籬到店的背面；鋪到 u=21 (石板接縫對齊廣場，蓋到樓下面的部分看不到)
  const parts = [], free = (x0, za, x1, zb) => !BGB.some(b => !b.far && x1 > b.x0 - 0.5 && x0 < b.x1 + 0.5 && zb > b.z0 - 0.5 && za < b.z1 + 0.5);
  const box = (w, h, d, x, y, z, hex, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); parts.push(vcolGeo(g, hex)); };
  const r = rng(812), FLOWER = ['#e8443a', '#f4a62a', '#ffd23f', '#f06aa6', '#ffffff', '#c86ad8'];
  for (const sx of [-1, 1]) {
    const X = u => sx * (L.plazaHalf + u), xs = (ua, ub) => [Math.min(X(ua), X(ub)), Math.max(X(ua), X(ub))];
    { const [xa, xb] = xs(0, U); flatRect(xa, z0, xb, z1 + 0.2, 0.03, MAT.plaza, (xb - xa) / 3, (z1 + 0.2 - z0) / 3); }
    // 花台 (紅磚邊、上面是花和一棵樹)，旁邊兩張長椅：一張面向廣場、一張面向公園
    { const uc = 8, zc = (z0 + z1) / 2 - 1.5, hw = 2.2, hd = 1.6, [xa, xb] = xs(uc - hw, uc + hw), cx = X(uc);
      if (free(xa - 1.4, zc - hd - 1.4, xb + 1.4, zc + hd + 0.4)) {
        const ht = 0.48, t = 0.26, brick = '#a65a40', cap = '#cfc4b2';
        box(2 * hw, ht, t, cx, ht / 2, zc - hd + t / 2, brick); box(2 * hw, ht, t, cx, ht / 2, zc + hd - t / 2, brick);
        box(t, ht, 2 * hd - 2 * t, cx - hw + t / 2, ht / 2, zc, brick); box(t, ht, 2 * hd - 2 * t, cx + hw - t / 2, ht / 2, zc, brick);
        box(2 * hw + 0.08, 0.06, t + 0.08, cx, ht + 0.03, zc - hd + t / 2, cap); box(2 * hw + 0.08, 0.06, t + 0.08, cx, ht + 0.03, zc + hd - t / 2, cap);
        box(t + 0.08, 0.06, 2 * hd - 2 * t, cx - hw + t / 2, ht + 0.03, zc, cap); box(t + 0.08, 0.06, 2 * hd - 2 * t, cx + hw - t / 2, ht + 0.03, zc, cap);
        box(2 * hw - 2 * t, ht - 0.08, 2 * hd - 2 * t, cx, (ht - 0.08) / 2, zc, '#3f6a32');   // 土面
        for (let k = 0; k < 70; k++) {   // 一叢一叢的小花與葉子 (避開中間的樹幹)
          const fx = cx + (r() - 0.5) * (2 * hw - 0.7), fz = zc + (r() - 0.5) * (2 * hd - 0.7); if (Math.hypot(fx - cx, fz - zc) < 0.45) continue;
          const leaf = r() < 0.35, s = leaf ? 0.22 + r() * 0.12 : 0.1 + r() * 0.06;
          box(s, s, s, fx, ht - 0.08 + s / 2, fz, leaf ? pick(['#3e7a3a', '#4c8a43', '#5a9a4c'], k) : FLOWER[Math.floor(r() * FLOWER.length)], r() * 3);
        }
        instPush(INST.tree, cx, ht - 0.08, zc, uc + sx, [0.85, 0.85, 0.85]);
        COLL.push({ x0: xa, x1: xb, z0: zc - hd, z1: zc + hd });
        benchParts(parts, X(uc - hw - 0.75), zc, sx < 0 ? Math.PI / 2 : -Math.PI / 2);   // 面向廣場
        benchParts(parts, cx, zc - hd - 0.75, Math.PI);   // 面向公園
      }
    }
    // 飲料攤：靠公園樹籬那一角，櫃台朝廣場
    { const uc = 15.4, zc = z0 + 2.6, w = 2.4, d = 3.2, [xa, xb] = xs(uc - w / 2, uc + w / 2), cx = X(uc), f = -sx;   // f：櫃台朝向 (x 方向)
      if (free(xa - 1.2, zc - d / 2, xb + 0.3, zc + d / 2)) {
        box(w, 2.3, d, cx, 1.15, zc, '#f2ead8'); box(w + 0.1, 0.12, d + 0.1, cx, 2.36, zc, '#7a4b2a');   // 攤子本體與屋頂
        box(0.5, 1.0, d - 0.2, cx + f * (w / 2 + 0.25), 0.5, zc, '#c9a46a'); box(0.62, 0.06, d, cx + f * (w / 2 + 0.25), 1.03, zc, '#8a5a32');   // 櫃台
        box(0.04, 0.9, d - 0.6, cx + f * (w / 2 + 0.01), 1.6, zc, '#2b3440');   // 櫃台後面的窗口 (暗色)
        for (let k = 0; k < 6; k++) { const zz = zc - d / 2 + (k + 0.5) * d / 6; const g = new THREE.BoxGeometry(1.1, 0.05, d / 6 + 0.01); g.rotateZ(-f * 0.32); g.translate(cx + f * (w / 2 + 0.45), 2.22, zz); parts.push(vcolGeo(g, k % 2 ? '#ffffff' : '#d8402f')); }   // 紅白條紋遮雨棚
        for (let k = 0; k < 4; k++) box(0.16, 0.24, 0.16, cx + f * (w / 2 + 0.3), 1.18, zc - 0.9 + k * 0.6, pick(['#c98a4b', '#f3d9a4', '#7fbf6a', '#e9a0b8'], k));   // 櫃台上的飲料杯
        const cv = mkCanvas(256, 64), g = cv.getContext('2d'); g.fillStyle = '#d8402f'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff6e0'; g.font = `900 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('手搖飲', 128, 35);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshLambertMaterial({ map: canvasTex(cv), emissive: 0xffffff, emissiveIntensity: 0.25, emissiveMap: canvasTex(cv) }));
        sign.position.set(cx, 2.68, zc); sign.rotation.y = f * Math.PI / 2; city.add(sign);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 2.0), MAT.dark); back.position.set(cx - f * 0.04, 2.68, zc); city.add(back);
        COLL.push({ x0: f < 0 ? xa - 0.56 : xa, x1: f > 0 ? xb + 0.56 : xb, z0: zc - d / 2, z1: zc + d / 2 });   // 攤子加上櫃台
      }
    }
    // 機車停車格：沿著店的背面，車頭朝牆
    for (let k = 0; k < 11; k++) {
      const u = 1.4 + k * 0.92, x = X(u), z = z1 - 1.15;
      if (!free(x - 0.5, z - 0.8, x + 0.5, z + 0.8)) continue;
      if (k % 4 !== 3) instPush(INST.scooter, x, 0, z, 0.06 * Math.sin(k * 2.3));
      box(0.06, 0.012, 1.8, X(u - 0.46), 0.04, z1 - 1.1, '#f4f4f0');
      if (k === 10) box(0.06, 0.012, 1.8, X(u + 0.46), 0.04, z1 - 1.1, '#f4f4f0');
    }
    { const u0 = 1.4 - 0.46, u1 = 1.4 + 10 * 0.92 + 0.46, [xa, xb] = xs(u0, u1); if (free(xa, z1 - 2.1, xb, z1 - 1.9)) box(xb - xa, 0.012, 0.06, (xa + xb) / 2, 0.04, z1 - 2.0, '#f4f4f0'); }
    // 樹與路燈
    for (const [u, z, s] of [[3.2, z0 + 2.2, 0.75], [17.6, z1 - 4.5, 0.8]]) if (free(X(u) - 0.6, z - 0.6, X(u) + 0.6, z + 0.6)) { instPush(INST.tree, X(u), 0, z, u, [s, s, s]); COLL.push({ x0: X(u) - 0.25, x1: X(u) + 0.25, z0: z - 0.25, z1: z + 0.25 }); }
    for (const [u, z, inward] of [[2.4, (z0 + z1) / 2 + 2, true], [12.6, z1 - 4.2, false]]) if (free(X(u) - 0.3, z - 0.3, X(u) + 0.3, z + 0.3)) { instPush(INST.lamp, X(u), 0, z, (inward ? sx : -sx) * Math.PI / 2); COLL.push({ x0: X(u) - 0.12, x1: X(u) + 0.12, z0: z - 0.12, z1: z + 0.12 }); }
  }
  if (parts.length) { const m = new THREE.Mesh(mergeGeometries(parts), VCOL); m.castShadow = m.receiveShadow = true; city.add(m); }
}

/* ---------------- 路燈、行道樹、機車、柱子、屋頂雜物 (instanced) ---------------- */
for (let s = 4; s < LAY.P; s += 17) for (const sg of [1, -1]) {
  const q = ringPt(s), lt = s - Math.floor(s / LAY.side) * LAY.side; if (lt < 14 || lt > LAY.side - 14) continue;
  const p = ringPt(s, sg * (L.road + 0.55));
  if (sg < 0 && Math.abs(p.x) < L.plazaHalf + 1 && p.z > 0 && q.i === 0) continue;
  instPush(INST.lamp, p.x, 0, p.z, Math.atan2(-q.nx * sg, -q.nz * sg));
  for (let k = 0; k < 3; k++) if ((hashStr('m' + s + sg) >> k) % 3 === 0 && !nearXW(s + 3 + k * 0.9, 1.5)) { const mp = ringPt(s + 3 + k * 0.9, sg * (L.road + 1.6)); instPush(INST.scooter, mp.x, 0, mp.z, Math.atan2(q.nx * sg, q.nz * sg)); }
}
for (let u = 22; u < SPUR.len; u += 18) for (const sg of [1, -1]) { const q = spurPt(u, sg * (L.road + 0.55)); instPush(INST.lamp, q.x, 0, q.z, Math.atan2(0, sg)); }   // 港區大道的路燈
{
  buildInstanced(new THREE.BoxGeometry(0.46, 3.6, 0.46), new THREE.MeshLambertMaterial({ color: 0xffffff }), INST.pillar, true);
  buildInstanced(new THREE.CylinderGeometry(0.26, 0.26, 3.6, 14), new THREE.MeshLambertMaterial({ color: 0xffffff }), INST.pillarR, true);
  { const g = new THREE.BoxGeometry(0.48, 3.6, 0.48), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1); buildInstanced(g, new THREE.MeshLambertMaterial({ map: PILLAR_TILE }), INST.pillarT, true); }
  buildInstanced(new THREE.BoxGeometry(0.5, 3.6, 0.5), new THREE.MeshLambertMaterial({ map: PILLAR_BRICK }), INST.pillarB, true);
  buildInstanced(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 12), MAT.tank, INST.tank, true);
  buildInstanced(new THREE.BoxGeometry(0.9, 0.7, 0.6), MAT.white, INST.ac, false);
  const pole = new THREE.CylinderGeometry(0.07, 0.09, 6, 6); pole.translate(0, 3, 0);
  buildInstanced(pole, MAT.metal, INST.lamp, false);
  const head = new THREE.BoxGeometry(0.4, 0.16, 1.1); head.translate(0, 6, 0.45);
  buildInstanced(head, MAT.lampHead, INST.lamp, false);
  { // 路燈照在地上的光圈 (晚上才看得到)：每支路燈一片加亮的圓，比真的點光源便宜很多
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const pools = INST.lamp.map(l => ({ x: l.x + Math.sin(l.ry) * 1.1, y: 0.09, z: l.z + Math.cos(l.ry) * 1.1, ry: 0, s: [9, 1, 9] }));
    const m = buildInstanced(g, LAMP_POOL, pools, false); if (m) { m.receiveShadow = false; m.renderOrder = 2; }
  }
  buildInstanced(treeGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), INST.tree, true);
  { // 樹蔭：每棵樹下面一圈淡淡的陰影 (手機沒有即時陰影時也看得出遮陰)
    const sh = INST.tree.map(t => ({ x: t.x, y: 0.036, z: t.z, ry: 0, s: [5.6 * t.s[0], 1, 5.6 * t.s[2]] })).concat(SHADE_EXTRA);
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = buildInstanced(g, new THREE.MeshBasicMaterial({ map: SHADE_TEX, transparent: true, depthWrite: false, color: 0x0e1a0c, polygonOffset: true, polygonOffsetFactor: -2 }), sh, false); if (m) { m.receiveShadow = false; m.renderOrder = 1; }
  }
  // 停在騎樓前的機車：車殼是白色頂點色 (會乘上每台不同的顏色)，輪子、座墊、龍頭是深色
  const part = (geo, hex, rx = 0) => { if (rx) geo.rotateX(rx); const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo.toNonIndexed(); };
  const W = 0x1d1f22, D = 0x2b2e33, Bc = 0xffffff;
  const sc = mergeGeometries([
    part(wheelGeo(0.21, 0.1).translate(0, 0.21, 0.56), W), part(wheelGeo(0.21, 0.1).translate(0, 0.21, -0.55), W),
    part(new THREE.BoxGeometry(0.3, 0.07, 0.5).translate(0, 0.29, 0.02), D),
    part(new THREE.BoxGeometry(0.36, 0.34, 0.64).translate(0, 0.52, -0.38), Bc),
    part(new THREE.BoxGeometry(0.33, 0.09, 0.6).translate(0, 0.74, -0.35), 0x222222),
    part(new THREE.BoxGeometry(0.36, 0.58, 0.11), Bc, -0.28).translate(0, 0.6, 0.43),
    part(new THREE.BoxGeometry(0.22, 0.09, 0.3).translate(0, 0.4, 0.58), Bc),
    part(new THREE.BoxGeometry(0.06, 0.34, 0.06), D, -0.2).translate(0, 0.98, 0.5),
    part(new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0, 1.13, 0.46), D),
    part(new THREE.BoxGeometry(0.14, 0.08, 0.04).translate(0, 0.8, 0.5), 0xfff4cc),
    part(new THREE.BoxGeometry(0.2, 0.06, 0.04).translate(0, 0.62, -0.71), 0xc62828),
  ]);
  const scm = buildInstanced(sc, new THREE.MeshLambertMaterial({ vertexColors: true }), INST.scooter, true);
  if (scm) { const pal = [0xe53935, 0xf5f5f5, 0x1e88e5, 0x212121, 0xfdd835, 0x43a047, 0x90a4ae, 0xff7043, 0x8e24aa].map(h => new THREE.Color(h)); for (let k = 0; k < INST.scooter.length; k++) scm.setColorAt(k, pal[(k * 7) % pal.length]); }
}

/* ---------------- 人物：路人與店長 (instanced) ---------------- */
function personGeo() {   // 衣服 (可換色) 與其他部分分開
  const shirt = mergeGeometries([new THREE.BoxGeometry(0.44, 0.58, 0.26).translate(0, 1.12, 0), new THREE.BoxGeometry(0.12, 0.56, 0.13).translate(0.29, 1.1, 0), new THREE.BoxGeometry(0.12, 0.56, 0.13).translate(-0.29, 1.1, 0)]);
  const rest = [new THREE.BoxGeometry(0.28, 0.3, 0.28).translate(0, 1.58, 0), new THREE.BoxGeometry(0.3, 0.1, 0.3).translate(0, 1.76, -0.01), new THREE.BoxGeometry(0.15, 0.82, 0.17).translate(0.1, 0.41, 0), new THREE.BoxGeometry(0.15, 0.82, 0.17).translate(-0.1, 0.41, 0)];
  const cols = ['#f0c8a8', '#2b211c', '#2c3542', '#2c3542'];
  rest.forEach((g, i) => { const c = new THREE.Color(cols[i]), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); });
  return { shirt, rest: mergeGeometries(rest) };
}
const PG = personGeo(), SHIRTS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00897b', '#f5f5f5', '#5d4037', '#3949ab'].map(h => new THREE.Color(h));
function people(n) {
  const a = new THREE.InstancedMesh(PG.shirt, new THREE.MeshLambertMaterial({ color: 0xffffff }), n), b = new THREE.InstancedMesh(PG.rest, new THREE.MeshLambertMaterial({ vertexColors: true }), n);
  for (let i = 0; i < n; i++) a.setColorAt(i, SHIRTS[(i * 7) % SHIRTS.length]);
  a.castShadow = b.castShadow = true; city.add(a, b); return [a, b];
}
const KEEP = people(shopkeepers.length);
{
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  shopkeepers.forEach((k, i) => { Q.setFromEuler(E.set(0, k.ry, 0)); M4.compose(V.set(k.x, 0.04, k.z), Q, k.sit ? new THREE.Vector3(0, 0, 0) : S); k.M = M4.clone();   // 坐著的人沒有簡易模型 (離遠了就不畫)
    KEEP[0].setMatrixAt(i, M4); KEEP[1].setMatrixAt(i, M4); KEEP[0].setColorAt(i, SHIRTS[k.h % SHIRTS.length]); });
}
const WALKERS = [];
{ const r = rng(5); for (let i = 0; i < 40; i++) WALKERS.push({ s: r() * LAY.P, off: (r() < 0.5 ? 1 : -1) * (r() < 0.6 ? L.road + 1.25 + r() * 0.6 : L.front + 1.1 + r() * 1.2), dir: r() < 0.5 ? 1 : -1, v: 1 + r() * 0.6, ph: r() * 6 }); }
WALKERS.forEach(w => { w.off0 = Math.abs(w.off); w.offT = w.off; });
const WALK_MESH = people(WALKERS.length);
// 路人：沿著人行道走；走到有號誌的斑馬線時，約一半的人會過馬路：先走到路緣，等小綠人亮 (而且剩下的時間夠走完) 才過，過完繼續走
// 路人轉角的曲線範圍：外側人行道 (off > 0) 要緊貼轉角繞過去 (曲線太大會切進馬路)，內側用比較大的範圍
const walkW = off => off > 0 ? 0.8 : Math.abs(off) + 2;
function walkerStep(w, dt) {
  const X = w.x, curb = L.road + 0.9, mv = (a, b, d) => a + clamp(b - a, -d, d);
  if (X) {
    if (X.st === 'curb') { w.s = modP(mv(w.s, w.s + (((X.xw.s + X.lane - w.s) % LAY.P + LAY.P * 1.5) % LAY.P - LAY.P / 2), w.v * dt)); w.off = mv(w.off, X.from * curb, w.v * dt); if (Math.abs(w.off - X.from * curb) < 0.01 && Math.abs(((X.xw.s + X.lane - w.s) % LAY.P + LAY.P * 1.5) % LAY.P - LAY.P / 2) < 0.01) X.st = 'wait'; }
    else if (X.st === 'wait') { const [st, left] = sigState(X.xw.ctrl), sp = Math.max(1.3, w.v * 1.15); if (st === 'P' && left + X.xw.ctrl.F > 2 * curb / sp + 0.8) { X.st = 'go'; X.sp = sp; X.xw.ctrl.busy++; } }
    else { w.off = mv(w.off, -X.from * curb, X.sp * dt); if (Math.abs(w.off + X.from * curb) < 0.01) { X.xw.ctrl.busy--; w.x = null; w.offT = -X.from * w.off0; } }
    return;
  }
  { const W = walkW(w.off), k0 = lanePt(w.s, w.off, W).k, ds = w.v * dt / k0, k1 = lanePt(w.s + w.dir * ds, w.off, W).k; w.s = modP(w.s + w.dir * w.v * dt * 2 / (k0 + k1)); }   // 轉角走曲線，速度不變 (用前後兩點的平均換算，進出轉角不會跳)
  w.off = mv(w.off, w.offT, 0.7 * dt);
  for (const xw of XW) {
    if (!xw.ctrl) continue;
    const d = modP((xw.s - w.s) * w.dir);
    if (d < 3 && d > 0.2 && w.lastX !== xw) { w.lastX = xw; if (Math.random() < 0.5) w.x = { xw, st: 'curb', from: Math.sign(w.off) || 1, lane: xw.dirs.length === 1 ? xw.e * (0.85 + Math.random() * 0.4) : (Math.random() - 0.5) * 2 * (xw.h - 0.4) }; break; }   // 轉角的斑馬線：走靠外側那半邊 (轉角曲線不會碰到)
  }
}
const WNAMES = ['阿明', '小華', '美玲', '志豪', '雅婷', '家豪', '怡君', '俊宏', '淑芬', '建宏', '佳穎', '冠宇', '詩涵', '宗翰', '欣怡', '柏翰', '品妤', '承恩', '郁婷', '子軒'];
WALKERS.forEach((w, i) => { w.name = WNAMES[i % WNAMES.length]; });
function nearWalker() { let best = null, bd = 2.4; WALKERS.forEach((w, i) => { if (!w.p) return; const d = Math.hypot(w.p.x - ME.x, w.p.z - ME.z); if (d < bd) { bd = d; best = i; } }); return best; }

/* ---------------- 車流：機車與汽車 (靠右行駛，遇到人會停) ---------------- */
const CARS = [];
function wheelGeo(r, w) { const g = new THREE.CylinderGeometry(r, r, w, 16); g.rotateZ(Math.PI / 2); return g; }
const WHEEL = new THREE.MeshLambertMaterial({ color: 0x1b1d20 }), HUB = new THREE.MeshLambertMaterial({ color: 0xc9ced3 }), GLASS = new THREE.MeshLambertMaterial({ color: 0x2b3b4a });
function vehicle(kind, color) {
  // 靜態零件合成一個網格 (頂點顏色)，每個輪子 (含輪框) 一個網格才能轉；一台車從約 20 個 draw call 變成 3 到 6 個
  const g = new THREE.Group(), stat = [], rider = [], wheels = [];
  const C = hex => new THREE.Color(hex), body = C(color), dark = C(0x2a2d31), glass = C(0x2b3b4a);
  const bake = (list, geo, col, x, y, z, rx = 0) => { if (rx) geo.rotateX(rx); geo.translate(x, y, z); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (geo.index) geo = geo.toNonIndexed(); geo.deleteAttribute('uv'); list.push(geo); };
  const wheel = (r, wd, hr, x, y, z) => { const a = [], ww = wheelGeo(r, wd), hb = wheelGeo(hr, wd + 0.02); bake(a, ww, C(0x1b1d20), 0, 0, 0); bake(a, hb, C(0xc9ced3), 0, 0, 0); const m = new THREE.Mesh(mergeGeometries(a), VCOL); m.position.set(x, y, z); g.add(m); wheels.push(m); };
  if (kind === 'car') {   // 小客車：車身、車廂玻璃、四個輪子、車燈
    bake(stat, new THREE.BoxGeometry(1.78, 0.55, 4.1), body, 0, 0.62, 0);
    bake(stat, new THREE.BoxGeometry(1.7, 0.18, 4.0), dark, 0, 0.3, 0);
    bake(stat, new THREE.BoxGeometry(1.56, 0.56, 2.0), glass, 0, 1.17, -0.25);
    bake(stat, new THREE.BoxGeometry(1.6, 0.08, 2.05), body, 0, 1.47, -0.25);
    for (const x of [-0.8, 0.8]) bake(stat, new THREE.BoxGeometry(0.06, 0.5, 1.7), body, x, 1.17, -0.25);
    for (const x of [-0.62, 0.62]) bake(stat, new THREE.BoxGeometry(0.34, 0.12, 0.05), C(0x9e1b1b), x, 0.72, -2.06);
    for (const [x, z] of [[-0.82, 1.3], [0.82, 1.3], [-0.82, -1.3], [0.82, -1.3]]) wheel(0.34, 0.24, 0.16, x, 0.34, z);
  } else {   // 機車：前擋板、腳踏板、座墊、後車殼、兩個輪子、龍頭，加上騎士 (3D 素材載入後換成 Q 版人物)
    wheel(0.23, 0.11, 0.1, 0, 0.23, 0.62); wheel(0.23, 0.11, 0.1, 0, 0.23, -0.6);
    bake(stat, new THREE.BoxGeometry(0.32, 0.08, 0.5), dark, 0, 0.3, 0.02);
    bake(stat, new THREE.BoxGeometry(0.36, 0.36, 0.66), body, 0, 0.55, -0.4);
    bake(stat, new THREE.BoxGeometry(0.34, 0.1, 0.6), dark, 0, 0.78, -0.36);
    bake(stat, new THREE.BoxGeometry(0.36, 0.62, 0.12), body, 0, 0.62, 0.42, -0.28);
    bake(stat, new THREE.BoxGeometry(0.24, 0.12, 0.34), body, 0, 0.42, 0.58);
    bake(stat, new THREE.BoxGeometry(0.06, 0.36, 0.06), dark, 0, 0.98, 0.5, -0.2);
    bake(stat, new THREE.BoxGeometry(0.62, 0.05, 0.05), dark, 0, 1.13, 0.46);
    const shirt = SHIRTS[Math.floor(Math.random() * SHIRTS.length)], pants = C(0x2c3542), skin = C(0xf0c8a8);
    bake(rider, new THREE.BoxGeometry(0.4, 0.52, 0.24), shirt, 0, 1.12, -0.24, 0.12);
    for (const x of [-0.12, 0.12]) { bake(rider, new THREE.BoxGeometry(0.14, 0.13, 0.42), pants, x, 0.86, -0.1); bake(rider, new THREE.BoxGeometry(0.13, 0.42, 0.14), pants, x, 0.6, 0.12); bake(rider, new THREE.BoxGeometry(0.11, 0.11, 0.46), shirt, x * 2.1, 1.18, 0.12, -0.35); bake(rider, new THREE.BoxGeometry(0.09, 0.09, 0.09), skin, x * 2.4, 1.12, 0.42); }
    bake(rider, new THREE.SphereGeometry(0.19, 10, 8), skin, 0, 1.52, -0.2);   // 頭 (不戴安全帽)
  }
  const sm = new THREE.Mesh(mergeGeometries(stat), VCOL); g.add(sm);
  if (rider.length) { const rm = new THREE.Mesh(mergeGeometries(rider), VCOL); g.add(rm); g.userData.riderLo = rm; }
  const hl = new THREE.Mesh(new THREE.BoxGeometry(kind === 'car' ? 1.4 : 0.16, 0.12, 0.05), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff4c0, emissiveIntensity: 0 }));
  hl.position.set(0, kind === 'car' ? 0.68 : 0.62, kind === 'car' ? 2.06 : 0.49); g.add(hl); g.userData.hl = hl.material; g.userData.wheels = wheels;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); city.add(g); return g;
}
{
  const r = rng(11), cols = [0xd94a3a, 0xf2f2f2, 0x3a6ea8, 0x2b2b2b, 0xe0b23a, 0x6f8f5a, 0x9aa7b4];
  for (let i = 0; i < 22; i++) { const kind = i % 3 === 0 ? 'car' : 'scooter', dir = i % 2 ? 1 : -1; CARS.push({ g: vehicle(kind, cols[i % cols.length]), kind, dir, s: (i / 22) * LAY.P + r() * 10, off: dir * (kind === 'car' ? 2.1 : 2.9), vmax: kind === 'car' ? 9 : 10.5, v: 8 }); }
}

/* ---------------- ETF 導引線：從廣場的站牌出發，沿著馬路經過它的前十大 ---------------- */
const LINES = {};
function ribbon(paths, width, y) {
  const pos = [], uv = [], idx = []; let base = 0;
  for (const pts of paths) {
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
      let dx = q[0] - o[0], dz = q[1] - o[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) / 1.6;
      pos.push(p[0] - dz * width / 2, y, p[1] + dx * width / 2, p[0] + dz * width / 2, y, p[1] - dx * width / 2); uv.push(u, 0, u, 1);
      if (i) idx.push(base + (i - 1) * 2, base + i * 2, base + (i - 1) * 2 + 1, base + (i - 1) * 2 + 1, base + i * 2, base + i * 2 + 1);
    }
    base += pts.length * 2;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const modP = v => ((v % LAY.P) + LAY.P) % LAY.P;
ETF_KEYS.forEach((k, i) => {
  const st = STOPS[k], n = ETF_KEYS.length, lane = (i - (n - 1) / 2) * 0.62;
  const names = Object.keys(ETFS[k].w).filter(nm => CO[nm] && CO[nm].front), ss = names.map(nm => CO[nm].s);
  const s0 = RR + st.x, fwd = Math.max(...ss.map(s => modP(s - s0))), back = Math.max(...ss.map(s => modP(s0 - s)));
  const dir = fwd <= back ? 1 : -1, len = Math.min(fwd, back) + 3;
  const main = [[st.x, st.z + 0.4], [st.x, RR - L.road - 0.4]];
  for (let d = 0; d <= len; d += 1.5) { const p = ringPt(s0 + dir * d, lane); main.push([p.x, p.z]); }
  const ringN = names.filter(nm => CO[nm].u == null), spurN = names.filter(nm => CO[nm].u != null);
  const stubs = ringN.map(nm => { const c = CO[nm], p = ringPt(c.s, lane), q = ringPt(c.s, c.sg * (L.road + 0.6)); return [[p.x, p.z], [q.x, q.z]]; });
  // 前十大有港區的公司：在東北角分岔，沿著港區大道走到最遠那家
  const branch = [];
  if (spurN.length) {
    const c0 = ringPt(SPUR.s, lane); branch.push([c0.x, c0.z]);
    const um = Math.max(...spurN.map(nm => CO[nm].u)) + 3; for (let u = L.road; u <= um; u += 1.5) { const q = spurPt(u, lane); branch.push([q.x, q.z]); }
    for (const nm of spurN) { const c = CO[nm], a = spurPt(c.u, lane), b = spurPt(c.u, c.sg * (L.road + 0.6)); stubs.push([[a.x, a.z], [b.x, b.z]]); }
  }
  const mat = new THREE.MeshBasicMaterial({ map: TX.chev, color: ETFS[k].color, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - i, toneMapped: false });
  const mesh = new THREE.Mesh(ribbon([main, ...(branch.length ? [branch] : []), ...stubs], 0.36, 0.075 + i * 0.004), mat); mesh.renderOrder = 2; city.add(mesh);
  LINES[k] = { mesh, mat, dir, names, path: main, paths: branch.length ? [main, branch] : [main] };
});

/* ---------------- 天氣：雨 (跟著鏡頭) 與煙火 ---------------- */
const RAIN_N = 1600, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAIN_N * 6);
{ const r = rng(3); for (let i = 0; i < RAIN_N; i++) { const x = (r() - 0.5) * 70, y = r() * 34, z = (r() - 0.5) * 70; rainPos.set([x, y, z, x, y - 0.9, z], i * 6); } }
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd3e6, transparent: true, opacity: 0.5 })); rain.visible = false; rain.frustumCulled = false; scene.add(rain);
const bursts = [];
function spawnBurst(x, y, z) {
  window.SFX?.pop(Math.hypot(x - camera.position.x, z - camera.position.z));
  const n = 70, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [], col = new THREE.Color().setHSL(Math.random(), 0.9, 0.62);
  for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize().multiplyScalar(5 + Math.random() * 3); vel.push(v); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: 0.5, transparent: true, depthWrite: false, toneMapped: false })); scene.add(p); bursts.push({ p, vel, life: 0 });
}

/* ---------------- 角色 (看得到背部的第三人稱，或眼睛視角) ---------------- */
function makeAvatar() {
  const g = new THREE.Group(), M_ = c => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.12 });
  const hoodie = M_(0x2f6fd6), pants = M_(0x27303b), skin = M_(0xf1c7a5), hair = M_(0x2a211c), shoe = M_(0xf2f2f2), bag = M_(0xf0a830);
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  add(new THREE.BoxGeometry(0.46, 0.6, 0.27), hoodie, 0, 1.12, 0);
  add(new THREE.BoxGeometry(0.42, 0.2, 0.25), pants, 0, 0.84, 0);
  const head = add(new THREE.BoxGeometry(0.3, 0.32, 0.3), skin, 0, 1.6, 0);
  add(new THREE.BoxGeometry(0.32, 0.12, 0.32), hair, 0, 1.79, -0.01); add(new THREE.BoxGeometry(0.32, 0.2, 0.08), hair, 0, 1.66, -0.13);
  add(new THREE.BoxGeometry(0.36, 0.44, 0.17), bag, 0, 1.16, -0.22); add(new THREE.BoxGeometry(0.3, 0.12, 0.05), M_(0xd18f1f), 0, 1.0, -0.32);
  const limb = (x, y, gw, gh, mat, foot) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(new THREE.BoxGeometry(gw, gh, gw + 0.02), mat, 0, -gh / 2, 0, p); if (foot) add(new THREE.BoxGeometry(gw + 0.03, 0.08, 0.27), shoe, 0, -gh - 0.02, 0.04, p); else add(new THREE.BoxGeometry(gw - 0.01, 0.1, gw - 0.01), skin, 0, -gh - 0.05, 0, p); return p; };
  const legs = [limb(0.11, 0.8, 0.16, 0.74, pants, true), limb(-0.11, 0.8, 0.16, 0.74, pants, true)];
  const arms = [limb(0.31, 1.38, 0.13, 0.56, hoodie, false), limb(-0.31, 1.38, 0.13, 0.56, hoodie, false)];
  scene.add(g); return { g, legs, arms, head };
}
const AV = makeAvatar(); AV.g.rotation.order = 'YXZ';
// 電動滑板車 (按 F 上下車)
function makeKick() {
  const g = new THREE.Group(), M_ = c => new THREE.MeshLambertMaterial({ color: c });
  const deck = M_(0x2b2f36), teal = M_(0x18b3a0), metal = M_(0xb8bec4);
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(0.2, 0.05, 0.86), deck, 0, 0.12, -0.02);
  add(new THREE.BoxGeometry(0.205, 0.012, 0.62), teal, 0, 0.152, -0.04);
  add(new THREE.BoxGeometry(0.16, 0.03, 0.24), deck, 0, 0.23, -0.5, 0.25);
  const wheels = [add(wheelGeo(0.1, 0.05), WHEEL, 0, 0.1, 0.46), add(wheelGeo(0.1, 0.05), WHEEL, 0, 0.1, -0.46)];
  add(wheelGeo(0.045, 0.06), metal, 0, 0.1, 0.46); add(wheelGeo(0.045, 0.06), metal, 0, 0.1, -0.46);
  add(new THREE.CylinderGeometry(0.026, 0.026, 1.02, 10), metal, 0, 0.62, 0.43, -0.12);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), teal, 0, 0.22, 0.46, -0.12);
  const bar = add(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 10), metal, 0, 1.12, 0.37); bar.rotation.z = Math.PI / 2;
  for (const x of [-0.24, 0.24]) { const gr = add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10), deck, x, 1.12, 0.37); gr.rotation.z = Math.PI / 2; }
  const lamp = add(new THREE.BoxGeometry(0.1, 0.06, 0.04), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff4c0, emissiveIntensity: 0.6 }), 0, 0.95, 0.49);
  const tail = add(new THREE.BoxGeometry(0.12, 0.05, 0.03), new THREE.MeshLambertMaterial({ color: 0x8a1010, emissive: 0xff2020, emissiveIntensity: 0.25 }), 0, 0.27, -0.6, 0.25);   // 煞車燈
  g.rotation.order = 'YXZ'; g.visible = false; scene.add(g); return { g, wheels, lamp, tail };
}
const KICK = makeKick();
const START = { x: 0, z: RR - L.front - 7.5, yaw: 0 };
const ME = { x: START.x, z: START.z, y: 0, vy: 0, yaw: 0, pitch: 0.16, face: 0, speed: 0, phase: 0, ride: false, v: 0, turn: 0, lean: 0, view: 'tp', brake: 0, accS: 0, kp: 0, kv: 0, dist: isDesk() ? 5.2 : 6.4, blend: 1, lastDrag: -10, auto: null };
const keys = new Set(), JOY = { x: 0, y: 0, on: false };

function inPlaza(x, z) { return x > PL.x0 + 0.4 && x < PL.x1 - 0.4 && z > PL.z0 + 0.5 && z < PL.z1 + 1; }
function inPark(x, z) { return x > PK.x0 + 0.7 && x < PK.x1 - 0.7 && z > PK.z0 + 0.7 && z < PK.z1 + 0.8; }
function inMarket(x, z) { return x > MK.x0 + 0.3 && x < MK.x1 - 0.3 && z > MK.z0 + 0.3 && z < MK.z1 + 0.5; }   // 魚市場裡面可以走
function walkable(x, z) { const q = ringS(x, z); if (q.d <= L.band || inPlaza(x, z) || inPark(x, z) || inMarket(x, z)) return true; const s = spurU(x, z); return !!s && s.d <= L.band; }
function hitColl(x, z, r = 0.32) { for (const b of COLL) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true; return false; }
const blocked = (x, z) => hitColl(x, z) || !walkable(x, z);
function moveBy(dx, dz) {
  if (!blocked(ME.x + dx, ME.z + dz)) { ME.x += dx; ME.z += dz; return true; }
  let ok = false;
  if (!blocked(ME.x + dx, ME.z)) { ME.x += dx; ok = true; }
  if (!blocked(ME.x, ME.z + dz)) { ME.z += dz; ok = true; }
  return ok;
}

/* ---------------- 自動走路 (點店家、點地面，或 Agent 的 fly_to) ---------------- */
function ringLeg(ax, az, bx, bz, pts) {   // 沿著回字型街走 (選比較近的方向)
  const a = ringS(ax, az), b = ringS(bx, bz), la = clamp(a.off, -3, 3), lb = clamp(b.off, -3, 3);
  let ds = modP(b.s - a.s), dir = 1; if (ds > LAY.P / 2) { ds = LAY.P - ds; dir = -1; }
  if (ds > 4 || a.d > 4 || b.d > 4) { const n = Math.max(1, Math.ceil(ds / 5)); for (let k = 0; k <= n; k++) { const p = ringPt(a.s + dir * ds * k / n, lerp(la, lb, k / n)); pts.push([p.x, p.z]); } }
}
function planPath(x1, z1) {
  const pts = [], P_IN = (x, z) => inPark(x, z) && z < PK.z1 - 0.3, gz0 = PK.z1 - 2.2, gz1 = PK.z1 + 2.2, gate = x => (Math.abs(x - 11.9) < Math.abs(x + 11.9) ? 11.9 : -11.9);
  let sx = ME.x, sz = ME.z, tx = x1, tz = z1;
  const pA = P_IN(sx, sz), pB = P_IN(x1, z1);
  if (!(pA && pB)) {   // 公園進出都走大螢幕兩側的入口
    if (pA) { const gx = gate(sx); pts.push([gx, gz0], [gx, gz1]); sx = gx; sz = gz1; }
    if (pB) { tx = gate(x1); tz = gz1; }
    if (!(inPlaza(sx, sz) && inPlaza(tx, tz))) {
      const sa = spurU(sx, sz), sb = spurU(tx, tz), inA = !!sa && sa.u > L.shop && sa.d <= L.band, inB = !!sb && sb.u > L.shop && sb.d <= L.band;
      const corner = off => [RR + L.road + 1.5, -RR - clamp(off, -3, 3)];   // 港區大道和回字型街的交會處
      if (inPlaza(sx, sz) && sz < PL.z1 - 3) pts.push([sx < 0 ? -2.25 : 2.25, PL.z1 - 4.5], [sx < 0 ? -2.25 : 2.25, PL.z1 + 0.5]);
      if (inA && inB) { /* 都在港區大道上：直線走過去 */ }
      else if (inA) { const c = corner(sa.off); pts.push(c); ringLeg(c[0], c[1], tx, tz, pts); }
      else if (inB) { const c = corner(sb.off); ringLeg(sx, sz, c[0], c[1], pts); pts.push(c); }
      else ringLeg(sx, sz, tx, tz, pts);
      if (inPlaza(tx, tz) && tz < PL.z1 - 3) pts.push([tx < 0 ? -2.25 : 2.25, PL.z1 + 0.5], [tx < 0 ? -2.25 : 2.25, PL.z1 - 4.5]);
    }
    pts.push([tx, tz]);
    if (pB) pts.push([tx, gz0]);
  }
  pts.push([x1, z1]);
  let D = 0, px = ME.x, pz = ME.z; for (const [x, z] of pts) { D += Math.hypot(x - px, z - pz); px = x; pz = z; }
  return { pts, D };
}
let onArrive = null;
function walkToPoint(x, z, { face = null, label = '', then = null, fast = false } = {}) {
  if (ME.bus) busExit();
  if (ME.sleep) wakeUp();
  if (ME.sit) standUp();
  const { pts, D } = planPath(x, z), dur = clamp(D / (fast ? 22 : 10), 0.5, fast ? 2.6 : 4);
  ME.auto = { pts, i: 0, v: Math.max(5, D / dur), face, stuck: 0, last: [ME.x, ME.z], label };
  onArrive = then; showWalkChip(label);
}
function storeFace(c) { return Math.atan2(-c.fx, -c.fz); }
function doorOf(c) { const q = c.u != null ? spurPt(c.u, c.sg * 2.2) : ringPt(c.s, c.sg * 2.2); return [q.x, q.z]; }
function walkToStore(name, { card = false, fast = true } = {}) {
  const c = CO[name]; if (!c || !c.front) return;
  const [x, z] = doorOf(c);
  walkToPoint(x, z, { face: storeFace(c), label: name, fast, then: () => { if (card) openCard(name); } });
}
function teleport(x, z, yaw) {
  if (ME.bus) busExit();
  if (ME.sleep) wakeUp(true);
  if (ME.sit) standUp();
  ME.x = x; ME.z = z; ME.y = 0; ME.vy = 0; if (yaw != null) { ME.yaw = yaw; ME.face = yaw; } ME.auto = null; onArrive = null; showWalkChip(null); npcT = 0;
}
function teleportStore(name, card = true) { const c = CO[name]; if (!c || !c.front) return; const [x, z] = doorOf(c); teleport(x, z, storeFace(c)); ME.pitch = ME.view === 'fp' ? 0.28 : 0.12; if (card) openCard(name); }
function goPlaza() { teleport(START.x, START.z, START.yaw); ME.pitch = 0.16; }
function cancelAuto() { ME.auto = null; onArrive = null; showWalkChip(null); }
function finishAuto(skip) {
  const A = ME.auto; if (!A) return;
  if (skip) { const [x, z] = A.pts.at(-1); ME.x = x; ME.z = z; }
  if (A.face != null) { ME.face = A.face; ME.yaw = A.face; ME.pitch = ME.view === 'fp' ? 0.28 : 0.12; }
  ME.auto = null; showWalkChip(null); const f = onArrive; onArrive = null; if (f) f();
}

/* ---------------- 店家狀態：今天的漲跌 → 燈光、跑馬燈、鐵捲門、彩帶 ---------------- */
let NIGHT = 0;
function storeColor(c) { return c >= 0.3 ? '#ff4b4b' : c <= -0.3 ? '#2bff8a' : '#ffc94a'; }
function paintStore(name, pct, full = true) {
  const b = B[name]; if (!b) return;
  const st = stateOf(pct); b.state = st; b.pct = pct;
  b.shut.visible = st === 'crash'; b.fx.visible = st === 'boom';
  if (b.mq && full) marqueeDraw(b.mq, `${b.c.name} ${b.c.code}   ${pct > 0 ? '▲' : pct < 0 ? '▼' : '－'} ${fmtPct(pct)}      `, storeColor(pct));
  lightStore(b);
}
function lightStore(b) {
  const L_ = b.c.filler ? 0.6 : LIT[b.state], dim = b.dim ? 0.35 : 1;
  b.fac.emissiveIntensity = (0.04 + 0.62 * Math.pow(NIGHT, 1.3)) * L_ * dim;   // 樓上窗戶：晚上亮但不超過光暈門檻 (原本 1.4 倍在高畫質會整片糊開)
  b.glass.emissiveIntensity = (0.08 + 1.0 * NIGHT) * L_ * dim;   // 白天店裡的燈不要太亮 (會把店面的細節洗淡)
  b.fasM.emissiveIntensity = (0.32 + 0.5 * NIGHT) * (b.state === 'crash' ? 0.7 : 1) * dim;
  if (b.vs) b.vs.material.emissiveIntensity = (0.3 + 0.5 * NIGHT) * dim;
  if (b.roof) b.roof.material.emissiveIntensity = (0.2 + 0.7 * NIGHT) * dim;
  b.fac.color.copy(b.tint).multiplyScalar(b.dim ? 0.62 : 1);
  setBody(b.bodyI, b.fac.emissiveIntensity, b.fac.color);
}
function applyStates() { for (const n of Object.keys(B)) paintStore(n, chg[n] ?? 0); for (const b of BF) lightStore(b); }

/* ---------------- 標示：光柱、浮動標籤、我的持股購物袋 ---------------- */
function labelSprite(lines) {
  const cv = mkCanvas(256, 40 + lines.length * 34), g = cv.getContext('2d');
  roundRect(g, 4, 4, 248, cv.height - 8, 14); g.fillStyle = 'rgba(16,22,32,.86)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => { g.font = `${i ? 700 : 900} ${l.size || 26}px ${FONT}`; g.fillStyle = l.color || '#fff'; g.fillText(l.text, 128, 24 + i * 34 + 6); });
  // 會被建築擋住 (depthTest)，不會從牆後面透出來；遠處的標籤由更新迴圈縮小並淡出
  const t = canvasTex(cv), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, transparent: true, toneMapped: false }));
  sp.userData.aspect = cv.height / 256; sp.renderOrder = 20; return sp;
}
function setFloatLabel(name, lines) {
  const b = B[name]; if (!b) return;
  if (b.label) { scene.remove(b.label); b.label.material.map.dispose(); b.label.material.dispose(); b.label = null; }
  if (!lines) return;
  // 掛在店門口上方 (騎樓外緣、一樓招牌上面)，不再飄在屋頂上的天空裡
  const sp = labelSprite(lines), [x, z] = worldOf(b.c, 0, 1.5); sp.position.set(x, 6.3, z); sp.userData.base = sp.position.clone(); scene.add(sp); b.label = sp;
}
const beaconGeo = new THREE.CylinderGeometry(0.75, 0.75, 70, 18, 1, true); beaconGeo.translate(0, 35, 0);
function setBeacon(name, color) {
  const b = B[name]; if (!b) return;
  if (b.beacon) { scene.remove(b.beacon); b.beacon.material.dispose(); b.beacon = null; }
  if (color == null) return;
  const m = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  const [x, z] = worldOf(b.c, 0, 1.2); m.position.set(x, 0, z); scene.add(m); b.beacon = m;
}
const bagGeo = (() => { const body = new THREE.BoxGeometry(0.8, 0.95, 0.36).translate(0, 0.48, 0), h = new THREE.TorusGeometry(0.24, 0.04, 6, 16, Math.PI).translate(0, 0.95, 0); return mergeGeometries([body, h]); })();
const bagMat = new THREE.MeshLambertMaterial({ color: 0xf2b630, emissive: 0x8a5a00, emissiveIntensity: 0.35 });
function setBag(name, scale) {
  const b = B[name]; if (!b) return;
  if (b.bag) { scene.remove(b.bag); b.bag = null; }
  if (!scale) return;
  const m = new THREE.Mesh(bagGeo, bagMat), [x, z] = worldOf(b.c, b.h0 % 2 ? 1.6 : -1.6, -0.9); m.position.set(x, 0.05, z); m.rotation.y = b.c.rotY; m.scale.setScalar(0.7 + 1.6 * scale); m.castShadow = true; scene.add(m); b.bag = m;
}
const QSTAR = (() => { const cv = mkCanvas(64, 64), g = cv.getContext('2d'); g.translate(32, 32); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 26, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = '#ffcc33'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#7a4b00'; g.stroke(); return canvasTex(cv); })();
function setQuestMarks(names) {
  for (const b of Object.values(B)) {
    const on = names.has(b.c.name);
    if (on && !b.qm) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: QSTAR, depthTest: false, transparent: true, toneMapped: false })); sp.renderOrder = 19; const [x, z] = worldOf(b.c, 0, 0.8); sp.position.set(x, b.H + (b.roof ? 3 : 1.4), z); sp.userData.y0 = sp.position.y; scene.add(sp); b.qm = sp; }
    else if (!on && b.qm) { scene.remove(b.qm); b.qm.material.dispose(); b.qm = null; }
  }
}
let FOCUS = null;
function focusEtfs(set) {
  FOCUS = set && set.size ? set : null;
  // 導引線平常不顯示 (地上不會滿滿都是線)，選了哪幾檔 ETF 才畫出那幾條
  for (const [k, Ln] of Object.entries(LINES)) { const on = !!FOCUS && FOCUS.has(k); Ln.mesh.visible = on; Ln.mat.opacity = 1; }
  document.querySelectorAll('.lg [data-k]').forEach(b => b.setAttribute('aria-pressed', String(!!FOCUS && FOCUS.has(b.dataset.k))));
  for (const b of Object.values(B)) { b.dim = !!FOCUS && !b.c.etfs.some(k => FOCUS.has(k)); lightStore(b); }
  for (const b of BF) { b.dim = !!FOCUS; lightStore(b); }
  drawMinimap(true);
}

/* ---------------- 時間與天氣 ---------------- */
const SKYC = { night: ['#08101e', '#1a2a46'], dusk: ['#36477a', '#f1a066'], day: ['#5ea6e2', '#d4e9f6'], storm: ['#4a5361', '#8f99a4'] };
function mixHex(a, b, t) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString(); }
function setDayTime(h, wet) {
  const day = clamp(1 - Math.abs(h - 12.5) / 7.4, 0, 1), dl = day * day * (3 - 2 * day);
  let top, bot;
  if (dl < 0.35) { top = mixHex(SKYC.night[0], SKYC.dusk[0], dl / 0.35); bot = mixHex(SKYC.night[1], SKYC.dusk[1], dl / 0.35); }
  else { top = mixHex(SKYC.dusk[0], SKYC.day[0], (dl - 0.35) / 0.65); bot = mixHex(SKYC.dusk[1], SKYC.day[1], (dl - 0.35) / 0.65); }
  if (wet) { top = mixHex(top, SKYC.storm[0], 0.4 * dl + 0.15); bot = mixHex(bot, SKYC.storm[1], 0.4 * dl + 0.15); }
  document.getElementById('sky').style.background = `linear-gradient(180deg, ${top} 0%, ${bot} 100%)`;
  SKY.material.uniforms.top.value.set(top); SKY.material.uniforms.bot.value.set(bot);
  CLOUDS.tone(wet ? mixHex('#3c434d', '#a7afb8', dl) : mixHex('#2c3650', '#ffffff', clamp(dl * 1.3, 0, 1)), wet ? 0.92 : 0.55 + 0.27 * dl);   // 雲：白天白、黃昏與晚上變暗，下雨時變灰變厚
  scene.fog.color.set(bot); scene.fog.near = wet ? 45 : 70; scene.fog.far = wet ? 230 : 330;
  const az = (h - 6) / 12 * Math.PI; SUNDIR.set(Math.cos(az) * 0.8, Math.max(0.12, Math.sin(az)), 0.55).normalize();
  // 晚上 (2026-12-03 調亮)：月光 (偏藍的平行光) 加上比較亮的天光，路燈下面有一圈暖色的光，不會暗到看不清楚
  sun.color.set(dl < 0.2 ? mixHex('#9fb6ff', '#ffb070', dl / 0.2) : mixHex('#ffffff', '#ffb070', 1 - clamp((dl - 0.15) / 0.5, 0, 1))); sun.intensity = (0.55 * (1 - dl) + 2.3 * dl) * (wet ? 0.55 : 1);
  hemi.intensity = 0.95 - 0.2 * dl; hemi.color.set(mixHex('#93a9e0', '#dfeeff', dl)); hemi.groundColor.set(mixHex('#4a4658', '#5a5446', dl));
  LAMP_POOL.opacity = clamp((1 - dl - 0.35) / 0.4, 0, 1) * 0.32;
  NIGHT = 1 - dl;
  for (const k of ['apt', 'aptB', 'aptM', 'aptK', 'aptO', 'depot']) MAT[k].emissiveIntensity = 0.03 + 0.5 * Math.pow(NIGHT, 1.4);   // 背景公寓的窗戶
  UPSIGN_MAT.emissiveIntensity = 0.2 + 1.1 * NIGHT;
  MAT.lampHead.emissiveIntensity = NIGHT > 0.45 ? 2.4 : 0;
  PROXY_MAT.emissiveIntensity = 0.1 + 1.0 * NIGHT;
  RUNWAY_LIGHT.color.setRGB(0.45 + 1.1 * NIGHT, 0.55 + 1.1 * NIGHT, 0.75 + 1.4 * NIGHT);
  for (const v of CARS) v.g.userData.hl.emissiveIntensity = NIGHT > 0.45 ? 2.5 : 0;
  renderer.toneMappingExposure = 1.0 + 0.32 * NIGHT;
  if (FX.bloom) bloomTune();
  for (const b of Object.values(B)) lightStore(b); for (const b of BF) lightStore(b);
}
const SUNDIR = new THREE.Vector3(0.5, 0.8, 0.4);

/* ---------------- 廣場大螢幕 ---------------- */
function screenIdle(lines) {
  const g = SCREEN.cv.getContext('2d'), W = 1024, H = 576;
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0e1a2c'); gr.addColorStop(1, '#13263f'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffd45c'; g.font = `900 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ETF 都會', W / 2, 120);
  lines.forEach((l, i) => { g.font = `700 ${l.size || 48}px ${FONT}`; g.fillStyle = l.color || '#e8eef6'; g.fillText(l.text, W / 2, 250 + i * 78); });
  SCREEN.tex.needsUpdate = true;
}
function screenChart(title, S, upto, maxV, up, down, muted) {
  const g = SCREEN.cv.getContext('2d'), W = 1024, H = 576;
  g.fillStyle = '#0e1a2c'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffd45c'; g.font = `900 52px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(title, 40, 60);
  const x = i => 40 + i / (S.length - 1) * (W - 80), y = v => H - 50 - v / maxV * (H - 190);
  const line = (key, col, dash) => { g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = 7; g.beginPath(); for (let i = 0; i <= upto; i++) i ? g.lineTo(x(i), y(S[i][key])) : g.moveTo(x(i), y(S[i][key])); g.stroke(); };
  if (upto >= 0) {
    const s = S[upto], c = s.val >= s.inv ? up : down;
    line('inv', muted, [16, 12]); line('val', c, []); g.setLineDash([]);
    g.fillStyle = c; g.beginPath(); g.arc(x(upto), y(s.val), 12, 0, Math.PI * 2); g.fill();
    g.font = `700 44px ${FONT}`; g.textAlign = 'right'; g.fillText(s.d.slice(0, 7).replace('-', '/'), W - 40, 60);
  }
  SCREEN.tex.needsUpdate = true;
}

/* ---------------- 畫面效果：環境遮蔽 (GTAO) 與光暈 (bloom)；畫質可在設定裡調整 ---------------- */
const FX = { q: 'low', composer: null, bloom: null, ao: null };
// 光暈：只讓招牌、路燈、車燈這種很亮的東西發光 (門檻比窗戶的亮度高)
function bloomTune() { FX.bloom.strength = 0.1 + 0.55 * NIGHT; FX.bloom.threshold = lerp(1.3, 0.9, NIGHT); FX.bloom.radius = 0.35; }
function setQuality(q) {
  FX.q = q; try { localStorage.setItem('etfcity.quality', q); } catch (e) {}
  setTimeout(perfReset, 0);   // 換畫質後，自動調整從新的解析度開始
  document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === q)));
  if (q === 'low') { FX.composer = null; renderer.setPixelRatio(Math.min(devicePixelRatio, isDesk() ? 1.5 : 1.25)); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, isDesk() ? (q === 'high' ? 1.5 : 2) : 1.5));
  const W = innerWidth, H = innerHeight, c = new EffectComposer(renderer); c.setPixelRatio(renderer.getPixelRatio()); c.setSize(W, H);
  c.addPass(new RenderPass(scene, camera));
  FX.ao = null;
  if (q === 'high') {
    const ao = new GTAOPass(scene, camera, W, H); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 2.0, scale: 1.25, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    // GTAO 原本只略過點與線；標籤、Zzz、雲、導引線、水面這些半透明的平面也要略過，不然後面會出現深色方框
    const ov = ao.overrideVisibility.bind(ao); ao.overrideVisibility = function () { ov(); scene.traverse(o => { if (o.isSprite || (o.material && !Array.isArray(o.material) && o.material.transparent && !o.material.depthWrite)) o.visible = false; }); };
    c.addPass(ao); FX.ao = ao;
  }
  FX.bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.3, 0.45, 1.2); c.addPass(FX.bloom);
  c.addPass(new OutputPass());
  FX.composer = c; bloomTune();
}
function renderFrame(dt) {
  perfUpdate();
  SKY.position.copy(camera.position); if (!reduceMotion) CLOUDS.update(dt || 0);
  if (FX.composer) FX.composer.render(dt); else renderer.render(scene, camera);
  if (typeof phoneAfterRender === 'function' && window.__phoneReady) phoneAfterRender();   // 手機相機的取景器與拍照 (要在畫完的同一格讀畫面)
}

/* ---------------- 鏡頭 ---------------- */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function camBlocked(x, y, z) {
  for (const b of COLL) if (x > b.x0 - 0.15 && x < b.x1 + 0.15 && z > b.z0 - 0.15 && z < b.z1 + 0.15) return true;
  if (y > 3.3) for (const b of COLLB) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
  return false;
}
/* ---------------- 空拍鏡頭 (錄影、簡報截圖用)：按 C、設定裡的按鈕或網址 ?cine=1；隱藏所有介面，鏡頭自己繞城市一圈 ---------------- */
const CINE = { on: false, t: 0, i: 0, shots: null };
function cineShots() {
  const pts = d => Object.values(CO).filter(c => c.door && (!d || c.d === d)).map(c => c.door);
  const cen = a => [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length];
  const S = [];
  S.push({ dur: 11, f: u => { const a = -0.6 + u * 1.1; return [Math.sin(a) * 125, 72 - u * 12, Math.cos(a) * 125, 0, 4, 0]; } });   // 高空繞一圈
  S.push({ dur: 9, f: u => { const a = 0.9 - u * 1.8, r = 20; return [START.x + Math.sin(a) * r, 8, START.z - Math.cos(a) * r, START.x, 3, START.z + 6]; } });   // 廣場
  for (const d of Object.keys(DIST)) {   // 每條街：拍市值最大的店，鏡頭在店門口對面慢慢橫移
    const c = Object.values(CO).filter(c => c.d === d && c.door && c.fx != null).sort((a, b) => a.rank - b.rank)[0]; if (!c) continue;
    const [dx, dz] = c.door, n = [c.fx, c.fz], t = [-c.fz, c.fx], span = Math.min(18, c.w * 0.9 + 4);
    const at = (D, u) => { const s = (u - 0.5) * span; return [dx + n[0] * D + t[0] * s, 6.5 + u * 1.5, dz + n[1] * D + t[1] * s, dx + t[0] * s * 0.35, 4, dz + t[1] * s * 0.35]; };
    const D = [17, 14, 11, 8].find(D => [0, 0.25, 0.5, 0.75, 1].every(u => { const v = at(D, u); return !camBlocked(v[0], v[1], v[2]); })) || 8;
    S.push({ dur: 7, name: c.name, f: u => at(D, u) });
  }
  return S;
}
function cineCam(dt) {
  if (!CINE.shots) CINE.shots = cineShots();
  CINE.t += dt; let sh = CINE.shots[CINE.i];
  if (CINE.t > sh.dur) { CINE.t = 0; CINE.i = (CINE.i + 1) % CINE.shots.length; sh = CINE.shots[CINE.i]; }
  const u = CINE.t / sh.dur, e = u * u * (3 - 2 * u), v = sh.f(e);
  camera.position.set(v[0], v[1], v[2]); camera.lookAt(v[3], v[4], v[5]); AV.g.visible = true;
}
function cineToggle(on = !CINE.on) {
  CINE.on = on; CINE.t = 0; CINE.i = 0; document.body.classList.toggle('cine', on);
  const h = document.getElementById('cineHint');
  if (h) { h.hidden = !on; h.classList.remove('fade'); if (on) setTimeout(() => h.classList.add('fade'), 2600); }
  if (on && typeof toggleSettings === 'function') toggleSettings(false);
  if (on && camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  layoutView();
}
function updateCamera(dt) {
  const look = [Math.sin(ME.yaw), Math.cos(ME.yaw)], right = [-Math.cos(ME.yaw), Math.sin(ME.yaw)];
  const rideUp = ME.ride ? 0.15 : 0, eye = _a.set(ME.x, ME.y + 1.62 + rideUp, ME.z);
  // 眼睛視角
  const fpPos = eye.clone(), cp = Math.cos(ME.pitch), fpLook = _b.set(ME.x + look[0] * cp * 10, ME.y + 1.62 + rideUp + Math.sin(ME.pitch) * 10, ME.z + look[1] * cp * 10).clone();
  // 背後視角：鏡頭在角色後上方、偏右肩，撞到牆會拉近
  const elev = clamp(0.24 - ME.pitch * 0.9, -0.25, 1.05), d = ME.dist + (ME.ride ? 1.3 + clamp(ME.accS * 0.07, -0.7, 0.45) : 0);   // 鏡頭有慣性：煞車時往前靠近、加速時落後一點
  const fov = 66 + (ME.ride ? clamp((ME.speed - 8) / 16, 0, 1) * 12 : 0); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
  const T = new THREE.Vector3(ME.x + right[0] * 0.5, ME.y + 1.55, ME.z + right[1] * 0.5);
  const want = new THREE.Vector3(T.x - look[0] * Math.cos(elev) * d, T.y + Math.sin(elev) * d + 0.25, T.z - look[1] * Math.cos(elev) * d);
  let f = 1; for (let s = 0.08; s <= 1.0001; s += 0.06) { const px = lerp(T.x, want.x, s), py = lerp(T.y, want.y, s), pz = lerp(T.z, want.z, s); if (camBlocked(px, py, pz)) { f = Math.max(0.12, s - 0.1); break; } }
  const tpPos = T.clone().lerp(want, f); tpPos.y = Math.max(0.4, tpPos.y);
  const tpLook = new THREE.Vector3(T.x + look[0] * 3, T.y + 0.15 + Math.sin(ME.pitch) * 3, T.z + look[1] * 3);
  const goal = ME.view === 'tp' ? 1 : 0; ME.blend += (goal - ME.blend) * Math.min(1, dt * 7);
  if (Math.abs(ME.blend - goal) < 0.002) ME.blend = goal;
  camera.position.copy(fpPos).lerp(tpPos, ME.blend);
  camera.lookAt(fpLook.lerp(tpLook, ME.blend));
  AV.g.visible = ME.blend > 0.35;
  if (window.__selfie) {   // 手機自拍：鏡頭在角色前面看回來
    const f = [Math.sin(ME.face), Math.cos(ME.face)], rt = [-Math.cos(ME.face), Math.sin(ME.face)];
    camera.position.set(ME.x + f[0] * 1.7 + rt[0] * 0.35, ME.y + 1.55 + (ME.sit ? -0.35 : 0), ME.z + f[1] * 1.7 + rt[1] * 0.35); camera.lookAt(ME.x, ME.y + 1.15 + (ME.sit ? -0.35 : 0), ME.z); AV.g.visible = true;
  }
  if (CINE.on) cineCam(dt);
  const O = window.__camOverride; if (O) { camera.position.set(O[0], O[1], O[2]); camera.lookAt(O[3], O[4], O[5]); }   // 測試截圖用
}
function layoutView() {
  const W = innerWidth, H = innerHeight, off = document.body.classList.contains('phone-off') || document.body.classList.contains('cine');   // 手機收起來時，畫面中心回到正中間
  camera.aspect = W / H;
  camera.setViewOffset(W, H, isDesk() && !off ? 196 : 0, isDesk() ? 0 : Math.round(H * 0.03), W, H);   // 手機版的手機是全螢幕，城市畫面不用往上讓
  camera.updateProjectionMatrix(); renderer.setSize(W, H);
  if (FX.composer) { FX.composer.setSize(W, H); }
}

/* ---------------- 操作：鍵盤、滑鼠拖曳轉頭、點擊走路、手機搖桿 ---------------- */
const typing = e => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); };
addEventListener('keydown', e => {
  if (typing(e) || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (ME.sit && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'f'].includes(k)) { e.preventDefault(); if (ME.sit.t > 0.5) standUp(); return; }   // 坐著：按方向鍵站起來
  if (ME.sleep && k === 'v') return;
  if (ME.sleep && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'e', 'enter', 'f'].includes(k)) { e.preventDefault(); if (ME.sleep.t > 0.8) wakeUp(); return; }   // 睡覺中：按方向鍵、空白鍵或 E 起床
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' '].includes(k)) { keys.add(k); if (k === ' ' || k.startsWith('arrow')) e.preventDefault(); }
  if (k === ' ' && ME.y <= 0.001) ME.vy = 4.6;
  if (k === 'v') setView(ME.view === 'tp' ? 'fp' : 'tp');
  if (k === 'f') setRide(!ME.ride);
  if (k === 'm') toggleMap();
  if (k === 'e' || k === 'enter') { if (ME.sit) standUp(); else if (NEAR_NPC != null) openTalk(NEAR_NPC); else if (NEAR === '__seat') sitDown(nearSeat()); else if (NEAR === '__temple') templeToss(); else if (NEAR === '__bus') busBoard(BUS.near); else if (NEAR === '__busride') busExit(); else if (NEAR === '__park') startSleep(); else if (NEAR) openCard(NEAR); }
  if (k === 'q') toggleQuests();
  if (k === 'c') cineToggle();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
const PTR = new Map(); let dragMoved = 0;
const cvs = renderer.domElement;
cvs.addEventListener('pointerdown', e => { cvs.setPointerCapture(e.pointerId); PTR.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); dragMoved = 0; });
cvs.addEventListener('pointermove', e => {
  const p = PTR.get(e.pointerId);
  if (!p) { hoverPick(e); return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; dragMoved += Math.abs(dx) + Math.abs(dy);
  if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 6) {
    const k = e.pointerType === 'touch' ? 0.007 : 0.0052;
    ME.yaw -= dx * k; ME.pitch = clamp(ME.pitch - dy * k, -1.1, 1.0); ME.lastDrag = performance.now() / 1000;
  }
});
cvs.addEventListener('pointerup', e => {
  const p = PTR.get(e.pointerId); PTR.delete(e.pointerId); if (!p) return;
  if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 7 && performance.now() - p.t < 450) clickAt(e.clientX, e.clientY);
});
cvs.addEventListener('pointercancel', e => PTR.delete(e.pointerId));
cvs.addEventListener('wheel', e => { e.preventDefault(); ME.dist = clamp(ME.dist + e.deltaY * 0.006, 2.4, 11); }, { passive: false });
const ray = new THREE.Raycaster(), ptrV = new THREE.Vector2(), GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function rayAt(x, y) { ptrV.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ptrV, camera); }
function clickAt(x, y) {
  rayAt(x, y);
  const stops = Object.values(STOPS).map(s => s.sign);
  const hit = ray.intersectObjects([...PICK, ...stops], false)[0];
  if (storeOfHit(hit)) { walkToStore(storeOfHit(hit), { card: true, fast: false }); return; }
  if (hit && hit.object.userData.etf) { const k = hit.object.userData.etf; if (typeof ask === 'function') ask(`${k} 前十大是哪些？`); return; }
  const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(GROUND, p)) return;
  if (hit && hit.distance < camera.position.distanceTo(p) - 0.5) return;
  if (walkable(p.x, p.z) && !hitColl(p.x, p.z)) walkToPoint(p.x, p.z, { label: '' });
}
let hoverT = 0;
function hoverPick(e) {
  if (TOUCH || performance.now() - hoverT < 80) return; hoverT = performance.now();
  rayAt(e.clientX, e.clientY); const hit = ray.intersectObjects(PICK, false)[0];
  cvs.style.cursor = storeOfHit(hit) ? 'pointer' : 'default';
}
// 手機搖桿
{
  const joy = document.getElementById('joy'), knob = joy && joy.querySelector('i');
  if (joy) {
    let id = null, cx = 0, cy = 0;
    const set = (x, y) => { const R = 44, dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy), k = l > R ? R / l : 1; JOY.x = dx * k / R; JOY.y = dy * k / R; knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`; };
    joy.addEventListener('pointerdown', e => { id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; JOY.on = true; set(e.clientX, e.clientY); e.preventDefault(); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX, e.clientY); });
    const end = e => { if (e.pointerId !== id) return; id = null; JOY.on = false; JOY.x = JOY.y = 0; knob.style.transform = ''; };
    joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  }
}
function setRide(on) {
  if (on && ME.bus) return;
  if (ME.sleep) wakeUp(true);
  if (ME.sit) standUp();
  if (ME.ride !== on) window.SFX?.ride(on);
  ME.ride = on; ME.v = on ? Math.min(ME.speed, 6) : 0; ME.brake = ME.accS = ME.kp = ME.kv = 0; KICK.g.visible = on;
  const b = document.getElementById('rideBtn'); if (b) { b.textContent = on ? '下車' : '滑板車'; b.setAttribute('aria-pressed', String(on)); }
}
function setView(v) {
  ME.view = v; const b = document.getElementById('viewBtn');
  if (b) { b.textContent = v === 'tp' ? '眼睛視角' : '背後視角'; b.setAttribute('aria-label', `切換到${b.textContent} (V)`); }
}

/* ---------------- 附近的店：提示、店家卡片 ---------------- */
let NEAR = null, CARD = null, NEAR_NPC = null;
function nearestStore() {
  let best = null, bd = 1e9;
  for (const b of Object.values(B)) {
    const c = b.c, dx = ME.x - c.front[0], dz = ME.z - c.front[1], lx = dx * c.fz - dz * c.fx, lz = dx * c.fx + dz * c.fz;
    if (Math.abs(lx) < c.w / 2 + 0.3 && lz > -L.arc - 0.2 && lz < 4.8) { const d = Math.abs(lx) / c.w + Math.abs(lz - 1) * 0.05; if (d < bd) { bd = d; best = c.name; } }
  }
  return best;
}
/* ---------------- 睡公園：大盤跌 5% 以上時，在公園按 E 鋪報紙躺下來睡一覺 (只是城市的玩笑) ---------------- */
const SLEEP_LIMIT = -5;
function parkHint(sleeping) {
  const v = typeof idxNow === 'number' ? idxNow : 0, key = TOUCH ? '點這裡' : '按 E ';
  if (sleeping) return `<b>睡公園中</b><span class="k">${TOUCH ? '推搖桿' : '按方向鍵或 E '}起床</span>`;
  if (v <= SLEEP_LIMIT) return `<b>市民公園</b> <span class="down">大盤 ${fmtPct(v)}</span><span class="k">${key}鋪報紙睡一覺</span>`;
  return `<b>市民公園</b><span class="k">大盤跌 5% 以上才能鋪報紙睡公園 (今天 ${fmtPct(v)})</span>`;
}
function newsTex(v) {   // 報紙：虛構的「都會日報」，頭條只寫今天大盤的漲跌 (不寫預測)
  const cv = mkCanvas(256, 384), g = cv.getContext('2d');
  g.fillStyle = '#efeadc'; g.fillRect(0, 0, 256, 384); g.fillStyle = '#1e1e1e'; g.font = `900 34px ${FONT}`; g.textAlign = 'center'; g.fillText('都會日報', 128, 44);
  g.fillRect(14, 56, 228, 3); g.font = `900 40px ${FONT}`; g.fillText(`大盤 ${fmtPct(v)}`, 128, 108);
  g.fillStyle = '#8a8a86'; for (let y = 130; y < 370; y += 11) { const w = y > 250 && y < 330 ? 100 : 228; g.fillRect(14, y, w * (0.75 + ((y * 7) % 23) / 92), 5); }
  g.strokeStyle = '#2b8a57'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo(130 + i * 11, 258 + i * i * 0.6 + (i % 3) * 4); g.stroke();
  return canvasTex(cv);
}
const ZZZ = (() => { const cv = mkCanvas(64, 64), g = cv.getContext('2d'); g.fillStyle = '#ffffff'; g.strokeStyle = '#3a4a6a'; g.lineWidth = 5; g.font = `900 52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText('Z', 32, 34); g.fillText('Z', 32, 34); return canvasTex(cv); })();
function startSleep() {
  if (ME.sleep || !inPark(ME.x, ME.z) || (typeof idxNow === 'number' ? idxNow : 0) > SLEEP_LIMIT) return;
  if (ME.ride) setRide(false); cancelAuto(); closeCard();
  const v = idxNow, f = ME.face, cx = ME.x - Math.sin(f) * 0.72, cz = ME.z - Math.cos(f) * 0.72, tex = newsTex(v);
  const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.9), mat); under.rotation.set(-Math.PI / 2, 0, f); under.position.set(cx, 0.045, cz); under.receiveShadow = true;
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.85), mat); blanket.rotation.y = f; blanket.position.set(ME.x - Math.sin(f) * 0.42, 0.36, ME.z - Math.cos(f) * 0.42); blanket.castShadow = true;   // 蓋在肚子上的那一張
  const zs = [0, 1, 2].map(i => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ZZZ, transparent: true, depthWrite: false })); sp.userData.ph = i / 3; scene.add(sp); return sp; });
  scene.add(under, blanket); blanket.visible = false;
  ME.sleep = { t: 0, under, blanket, zs, mat, view: ME.view, h0: typeof timeH === 'number' ? timeH : 14.5, tick: 0, snore: 1.5 };
  if (ME.view !== 'tp') setView('tp');
  ME.pitch = -0.55; ME.yaw = f + 2.2;
  if (typeof toast === 'function') toast(`<b>鋪報紙睡公園</b>大盤今天 ${fmtPct(v)}，先在榕樹下睡一覺吧。${TOUCH ? '推搖桿' : '按方向鍵或 E '}起床。<br><small>這只是城市的玩笑，本系統不提供投資建議，也不預測漲跌。</small>`, 5200);
  setNear(null, null);
}
function sleepUpdate(dt) {
  const S = ME.sleep; S.t += dt;
  const k = clamp(S.t / 0.7, 0, 1), e = k * k * (3 - 2 * k);   // 慢慢躺下
  AV.g.position.set(ME.x, 0.04 + 0.13 * e, ME.z); AV.g.rotation.set(-Math.PI / 2 * e, ME.face, 0);
  S.under.scale.setScalar(clamp(S.t / 0.35, 0.2, 1)); S.blanket.visible = S.t > 0.7;
  const hx = ME.x - Math.sin(ME.face) * 1.3, hz = ME.z - Math.cos(ME.face) * 1.3;
  for (const z of S.zs) { const p = ((S.t * 0.35 + z.userData.ph) % 1); z.visible = S.t > 1; z.position.set(hx + p * 0.5, 0.6 + p * 1.6, hz + Math.sin(p * 6) * 0.15); z.scale.setScalar(0.25 + p * 0.35); z.material.opacity = Math.sin(p * Math.PI); }
  // 睡著時時間過得很快 (每秒約 1.6 小時)，一路睡到隔天早上：到 23 點畫面慢慢變黑，跳到清晨 5 點再亮起來，7 點自己醒來
  S.tick -= dt;
  if (S.t > 1.2 && S.tick <= 0 && typeof applyTime === 'function') {
    S.tick = 0.1;
    if (!S.night && timeH < 23) applyTime(Math.min(23, timeH + 0.16));
    else if (!S.night) { S.night = 1; S.fade = 0; }
    else if (S.night === 2 && timeH < 7) applyTime(Math.min(7, timeH + 0.12));
    else if (S.night === 2 && timeH >= 7 && !S.woke) { S.woke = true; S.morning = true; setTimeout(() => wakeUp(), 600); }
  }
  if (S.night === 1) {   // 天黑到天亮之間：黑幕淡入、換時間、淡出
    S.fade += dt; const el = sleepVeil(); el.style.opacity = String(Math.min(1, S.fade / 1.1));
    if (S.fade > 1.5 && !S.jumped) { S.jumped = true; applyTime(5); el.querySelector('b').textContent = '隔天清晨'; }
    if (S.fade > 2.6) { S.night = 2; el.style.transition = 'opacity 1.2s'; el.style.opacity = '0'; }
  }
  S.snore -= dt; if (S.snore <= 0) { S.snore = 2.8; window.SFX?.snore?.(); }
}
function sleepVeil() { let el = document.getElementById('sleepVeil'); if (!el) { el = document.createElement('div'); el.id = 'sleepVeil'; el.innerHTML = '<b>呼…呼…</b>'; el.style.cssText = 'position:fixed;inset:0;z-index:7;background:#05070c;color:#cfd8ff;display:grid;place-items:center;font:700 22px var(--font-body);opacity:0;pointer-events:none;'; document.body.appendChild(el); } return el; }
function wakeUp(silent) {
  const S = ME.sleep; if (!S) return; ME.sleep = null;
  { const v = document.getElementById('sleepVeil'); if (v) v.remove(); }
  scene.remove(S.under, S.blanket); for (const z of S.zs) { scene.remove(z); z.material.dispose(); }
  S.under.geometry.dispose(); S.blanket.geometry.dispose(); S.mat.map.dispose(); S.mat.dispose();
  AV.g.rotation.set(0, ME.face, 0); AV.g.position.y = 0; ME.pitch = 0.16;
  if (S.view !== ME.view) setView(S.view);
  if (!silent && typeof toast === 'function') toast(S.morning ? '<b>早安！</b>在公園睡了一整晚，一覺到天亮。起來走走吧，城市的新聞和行情還是同一天的資料。' : S.jumped ? '<b>起床了！</b>天快亮了。' : '<b>起床了！</b>', 4000);
}
/* ---------------- 坐長椅：靠近長椅按 E (手機點提示) 坐下，按方向鍵或 E 站起來 ---------------- */
let SIT = null;   // 坐姿時臀部相對角色原點的高度與前後位置 (載入人物後量一次)
function nearSeat() { let best = null, bd = 1.5; for (const s of SEATS) { if (s.used) continue; const d = Math.hypot(s.x - ME.x, s.z - ME.z); if (d < bd) { bd = d; best = s; } } return best; }
function sitDown(seat) {
  if (!seat || ME.sit || ME.sleep) return; if (ME.ride) setRide(false); cancelAuto(); closeCard();
  const f = [Math.sin(seat.ry), Math.cos(seat.ry)], hipF = SIT ? SIT.fwd : 0, x = seat.x - f[0] * (hipF + 0.04), z = seat.z - f[1] * (hipF + 0.04);
  ME.sit = { seat, t: 0, from: [ME.x, ME.z, ME.face], to: [x, z, seat.ry], y: seat.h - (SIT ? SIT.y : 0.26) }; seat.used = true; ME.speed = 0; ME.v = 0;
  setNear(null, null);
}
function standUp() {
  const S = ME.sit; if (!S) return; ME.sit = null; S.seat.used = false;
  const f = [Math.sin(S.seat.ry), Math.cos(S.seat.ry)]; ME.x = S.seat.x + f[0] * 0.8; ME.z = S.seat.z + f[1] * 0.8; ME.y = 0;   // 站到長椅前面 (長椅本身會擋路)
  AV.legs[0].rotation.x = AV.legs[1].rotation.x = 0;
}
function sitUpdate(dt) {
  const S = ME.sit; S.t += dt; const k = Math.min(1, S.t / 0.45), e = k * k * (3 - 2 * k);
  ME.x = lerp(S.from[0], S.to[0], e); ME.z = lerp(S.from[1], S.to[1], e); let df = S.to[2] - S.from[2]; df = Math.atan2(Math.sin(df), Math.cos(df)); ME.face = S.from[2] + df * e;
  AV.g.position.set(ME.x, S.y * e, ME.z); AV.g.rotation.set(0, ME.face, 0);
  if (!ASSET.player) { AV.legs[0].rotation.x = AV.legs[1].rotation.x = -1.45 * e; }   // 簡易模型：腳往前伸
}
function updateNear() {
  if (ME.bus) { setNear('__busride', null); return; }
  if (ME.auto) { setNear(null, null); return; }
  const w = ME.v > 4 ? null : nearWalker();
  if (w != null) setNear(null, w);
  else if (ME.sit) setNear('__sitting', null);
  else if (!ME.ride && !ME.sleep && ME.v < 4 && (BUS.near = nearBusStop())) setNear('__bus', null);
  else if (!ME.sleep && ME.v < 4 && nearTemple() && !(EXTRA.jiao && EXTRA.jiao.t < 1.2)) setNear('__temple', null);   // 籤詩打開時提示藏起來，但按 E 還是可以再擲
  else if (!ME.ride && !ME.sleep && ME.v < 4 && nearSeat()) setNear('__seat', null);
  else if (!ME.ride && inPark(ME.x, ME.z) && ME.z < PK.z1 - 1) setNear(ME.sleep ? '__sleep' : '__park', null);
  else setNear(nearestStore(), null);
}
function showNear(name) { setNear(name, null); }
function setNear(name, npc) {
  if (name === NEAR && npc === NEAR_NPC && name !== '__park') return; NEAR = name; NEAR_NPC = npc; const el = document.getElementById('near'); if (!el) return;
  if (npc != null) { el.innerHTML = `<b>${WALKERS[npc].name}</b><span class="k">路人｜${TOUCH ? '點這裡聊天' : '按 E 聊天'}</span>`; el.hidden = !!CHAT; return; }
  if (!name || CARD === name) { el.hidden = true; return; }
  if (name === '__seat' || name === '__sitting') { el.innerHTML = name === '__seat' ? `<b>長椅</b><span class="k">${TOUCH ? '點這裡坐下' : '按 E 坐下'}</span>` : `<b>坐著休息</b><span class="k">${TOUCH ? '推搖桿或點這裡站起來' : '按方向鍵或 E 站起來'}</span>`; el.hidden = false; return; }
  if (name === '__bus') { const e = ETFS[BUS.near]; el.innerHTML = `<b>${BUS.near} 觀光巴士</b><span class="k">${TOUCH ? '點這裡' : '按 E '}搭車，停靠 ${esc(e.name)} 的前十大</span>`; el.hidden = false; return; }
  if (name === '__busride') { el.innerHTML = `<b>坐在觀光巴士上</b><span class="k">${TOUCH ? '點這裡' : '按 E '}下車</span>`; el.hidden = false; return; }
  if (name === '__temple') { el.innerHTML = `<b>福德宮</b><span class="k">${TOUCH ? '點這裡' : '按 E '}擲筊抽觀念籤</span>`; el.hidden = !!(CHAT && CHAT.temple); return; }
  if (name === '__park' || name === '__sleep') { const h = parkHint(name === '__sleep'); if (el.innerHTML !== h) el.innerHTML = h; el.hidden = false; return; }   // 公園提示：大盤數字可能變了，每次都檢查
  const c = CO[name], v = chg[name] ?? 0;
  el.innerHTML = `<b>${c.name}</b> <span class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${fmtPct(v)}</span><span class="k">${TOUCH ? '點這裡看店家' : '按 E 看店家'}</span>`;
  el.hidden = false;
}
const STATE_LOOK = { boom: '大漲，門口掛起彩帶、燈全亮', up: '小漲，店裡燈比平常亮', flat: '變動不大，照常營業', down: '下跌，店裡燈暗了一些', crash: '大跌，鐵捲門拉下一半' };
function openCard(name) {
  const c = CO[name], el = document.getElementById('card'); if (!c || !el) return;
  CARD = name; setNear(null, null); window.SFX?.card();
  const v = chg[name] ?? 0, st = stateOf(v), demo = scenarioNow === 'real' ? '' : ' (示意行情)';
  const etfs = c.etfs.map(k => ({ k, w: ETFS[k].w[name], rank: Object.entries(ETFS[k].w).sort((a, b) => b[1] - a[1]).findIndex(([n]) => n === name) + 1 }));
  el.innerHTML = `<div class="card-h"><div><b>${c.name}</b> <span class="note">${c.code}｜${c.ind}｜${DIST[c.d].name}</span></div><button type="button" class="icon-btn" id="cardX" aria-label="關閉">關閉</button></div>
    <div class="card-row"><span class="big ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${fmtPct(v)}</span><span class="note">今天的漲跌${demo}<br>${STATE_LOOK[st]} (只代表今天)</span></div>
    ${c.share != null ? `<div class="note">市值占大盤 <b>${c.share.toFixed(2)}%</b>，上市公司第 ${c.rank} 大 (${TIER[c.tier].name})</div>` : ''}
    <div class="stk">${etfs.length ? etfs.map(x => `<span style="--c:${ETFS[x.k].color}">${x.k} <b>${x.w.toFixed(2)}%</b> 第 ${x.rank} 大</span>`).join('') : '<span class="none">不在城市裡這幾檔 ETF 的前十大，櫥窗沒有貼紙</span>'}</div>
    ${(NEWS[name] || []).length ? `<div class="say"><b>店長：</b>今天客人都在聊這則新聞 <span id="cardNews"></span></div>` : ''}
    <div class="card-a"><button type="button" class="primary" id="cardAsk">問店長</button>${etfs.length ? '<button type="button" class="icon-btn" id="cardEtf">哪些 ETF 持有？</button>' : ''}</div>
    <div class="note src">資料：${scenarioNow === 'real' ? `證交所每日行情 (${CITY.daily.date})` : '示意行情'}；前十大成分股${CITY.holdings_meta && CITY.holdings_meta.as_of ? ' (' + CITY.holdings_meta.as_of + ')' : ''}${c.share != null ? '；市值排行 (' + (MCAP.provided || '') + ' 提供)' : ''}</div>`;
  el.hidden = false;
  el.querySelector('#cardX').onclick = closeCard;
  el.querySelector('#cardAsk').onclick = () => { closeCard(); ask(`${name}今天怎麼了？`); };
  const ce = el.querySelector('#cardEtf'); if (ce) ce.onclick = () => { closeCard(); ask(`哪些 ETF 持有${name}？`); };
  const cn_ = el.querySelector('#cardNews'); if (cn_) { let k = 0; const show = () => { const it = NEWS[name][k % NEWS[name].length]; cn_.innerHTML = newsHtml(it) + (NEWS[name].length > 1 ? ' <button type="button" class="link" id="cardNext">下一則</button>' : ''); const nb = cn_.querySelector('#cardNext'); if (nb) nb.onclick = () => { k++; show(); }; }; show(); }
}
function closeCard() { CARD = null; const el = document.getElementById('card'); if (el) el.hidden = true; }

/* ---------------- 自動走路提示 ---------------- */
function showWalkChip(label) {
  const el = document.getElementById('walkChip'); if (!el) return;
  if (label == null || !ME.auto) { el.hidden = true; return; }
  el.querySelector('span').textContent = label ? `走向 ${label}…` : '走過去…'; el.hidden = false;
}

/* ---------------- 導覽圖 (小地圖與全圖) ---------------- */
const MAPCOL = v => { const t = clamp(Math.abs(v) / 6, 0.15, 1); return v >= 0.3 ? mixHex('#f4d6d6', '#d13a3a', t) : v <= -0.3 ? mixHex('#d3eedd', '#0f8a55', t) : '#e9e2c9'; };
let MAPSEL = new Set(), mapHover = null;
function mapTf(W, H, pad = 8, full = true) {
  const E = RR + 26, inPort = ME.x > RR + 24;
  const bb = full ? [-E, -E - 14, RR + SPUR.len + 64, RR + 26] : inPort ? [RR - 30, -RR - 70, RR + SPUR.len + 30, -RR + 110] : [-E, -E, E, E];   // x0, z0, x1, z1
  const s = Math.min((W - pad * 2) / (bb[2] - bb[0]), (H - pad * 2) / (bb[3] - bb[1])), ox = W / 2 - (bb[0] + bb[2]) / 2 * s, oy = H / 2 - (bb[1] + bb[3]) / 2 * s;
  return { s, ox, oy, f: (x, z) => [ox + x * s, oy + z * s] };
}
function drawMap(cv, full) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, T = mapTf(W, H, full ? 18 : 6, full), f = T.f, dk = matchMedia('(prefers-color-scheme: dark)').matches;
  g.clearRect(0, 0, W, H); g.fillStyle = dk ? '#1b2430' : '#eef1f4'; g.fillRect(0, 0, W, H);
  { const [x0, y0] = f(-RR - 300, -RR - 300), [x1, y1] = f(RR + SPUR.len + 300, -RR - SEA_O); g.fillStyle = dk ? '#1d3a55' : '#bcd8ec'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }   // 海 (北邊)
  { const R_ = PORT.run, [x0, y0] = f(R_.xa - 14, R_.z - 9), [x1, y1] = f(R_.xb + 14, R_.z + 9); g.fillStyle = dk ? '#3a4350' : '#b9bec4'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }   // 跑道
  { g.strokeStyle = dk ? '#4a5563' : '#9aa3ad'; g.lineWidth = 2 * L.road * T.s; g.beginPath(); const [a, b] = f(RR, -RR), [c, d] = f(RR + SPUR.len + L.road, -RR); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }   // 港區大道
  g.strokeStyle = dk ? '#4a5563' : '#9aa3ad'; g.lineWidth = 2 * L.road * T.s; const [a0, a1] = f(-RR, -RR); g.strokeRect(a0, a1, 2 * RR * T.s, 2 * RR * T.s);
  g.fillStyle = dk ? '#3d4a5a' : '#d8cfbd'; { const [x0, y0] = f(PL.x0, PL.z0), [x1, y1] = f(PL.x1, PL.z1); g.fillRect(x0, y0, x1 - x0, y1 - y0); }
  { const [x0, y0] = f(MK.x0, MK.z0), [x1, y1] = f(MK.x1, MK.z1); g.fillStyle = dk ? '#3a4c66' : '#c3d4ea'; g.fillRect(x0, y0, x1 - x0, y1 - y0); if (full) { g.font = `700 12px ${FONT}`; g.textAlign = 'center'; g.fillStyle = dk ? '#cfe0f2' : '#1f4e8c'; g.fillText('魚市場', (x0 + x1) / 2, (y0 + y1) / 2 + 4); } }   // 漁港魚市場
  { const [x0, y0] = f(PK.x0, PK.z0), [x1, y1] = f(PK.x1, PK.z1); g.fillStyle = dk ? '#26402c' : '#bfd9b0'; g.fillRect(x0, y0, x1 - x0, y1 - y0); const q = PARK.pond, [px, py] = f(q.x, q.z); g.fillStyle = dk ? '#1d3a55' : '#9cc6e3'; g.beginPath(); g.ellipse(px, py, q.rx * T.s, q.rz * T.s, 0, 0, 7); g.fill();
    if (full) { g.font = `700 13px ${FONT}`; g.textAlign = 'center'; g.fillStyle = dk ? '#cfe3c4' : '#2f5a35'; g.fillText('市民公園', (x0 + x1) / 2, y0 + (y1 - y0) * 0.75); } }   // 市民公園
  const poly = (pts, fill, stroke, lw) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = f(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
  for (const c of FILLERS) poly(c.poly, dk ? '#2a3442' : '#d5d8dc');
  if (TEMPLE) { poly(TEMPLE.poly, dk ? '#7a2a24' : '#d9776b'); if (full) { const [x, y] = f(TEMPLE.pos[0], TEMPLE.pos[1]); g.font = `700 11px ${FONT}`; g.textAlign = 'center'; g.fillStyle = dk ? '#ffd2c8' : '#8a2a20'; g.fillText('福德宮', x, y + 4); } }
  for (const b of Object.values(B)) {
    const c = b.c, v = chg[c.name] ?? 0, sel = MAPSEL.has(c.name), dim = FOCUS && !c.etfs.some(k => FOCUS.has(k));
    poly(c.poly, dim ? (dk ? '#2b333d' : '#e4e6e8') : MAPCOL(v), sel ? (dk ? '#ffffff' : '#111') : (dk ? '#0f151e' : '#ffffff'), sel ? 2.4 : 0.6);
  }
  if (FOCUS) for (const k of FOCUS) { const Ln = LINES[k]; if (!Ln) continue; g.strokeStyle = ETFS[k].color; g.lineWidth = full ? 3 : 2; g.beginPath(); for (const pa of Ln.paths) pa.forEach((p, i) => { const [x, y] = f(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  if (full) {
    g.font = `700 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const d of LAY.dists) { const q = ringPt((d.s0 + d.s1) / 2), [x, y] = f(q.x, q.z); g.fillStyle = dk ? '#cfd8e3' : '#33404f'; g.fillText(DIST[d.k].name, x, y); }
    const names = new Set([...MAPSEL, ...(mapHover ? [mapHover] : [])]);
    g.font = `700 12px ${FONT}`;
    for (const n of names) { const c = CO[n]; if (!c || !c.front) continue; const [x, y] = f(c.pos[0], c.pos[1]); const t = `${n} ${fmtPct(chg[n] ?? 0)}`, tw = g.measureText(t).width + 10; g.fillStyle = 'rgba(16,22,32,.85)'; g.fillRect(x - tw / 2, y - 22, tw, 18); g.fillStyle = '#fff'; g.fillText(t, x, y - 13); }
    { const [x, y] = f(0, (PL.z0 + PL.z1) / 2); g.fillStyle = dk ? '#fff' : '#1f4e8c'; g.font = `900 13px ${FONT}`; g.fillText('ETF 廣場', x, y); }
    for (const [tx, x, z] of [['港口', RR + SPUR.shipU1 + 30, -RR - 30], ['機場', RR + SPUR.airU + 30, -RR + 60]]) { const [a, b] = f(x, z); g.fillStyle = dk ? '#fff' : '#1f4e8c'; g.fillText(tx, a, b); }
  }
  // 你的位置
  const [px, py] = f(ME.x, ME.z), a = Math.atan2(Math.sin(ME.face), Math.cos(ME.face));
  g.save(); g.translate(px, py); g.rotate(-a); g.fillStyle = '#1f6fd6'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); const r = full ? 9 : 7; g.moveTo(0, r * 1.3); g.lineTo(r * 0.8, -r * 0.8); g.lineTo(0, -r * 0.3); g.lineTo(-r * 0.8, -r * 0.8); g.closePath(); g.fill(); g.stroke(); g.restore();
}
let miniT = 0;
function drawMinimap(force) { const cv = document.getElementById('miniCv'); if (!cv || (!force && performance.now() - miniT < 120)) return; miniT = performance.now(); drawMap(cv, false); const big = document.getElementById('mapDlg'); if (big && !big.hidden) drawMap(document.getElementById('mapCv'), true); }
function storeAtMap(cv, ex, ey) {
  const r = cv.getBoundingClientRect(), x = (ex - r.left) * cv.width / r.width, y = (ey - r.top) * cv.height / r.height, T = mapTf(cv.width, cv.height, 18, true);
  const wx = (x - T.ox) / T.s, wz = (y - T.oy) / T.s;
  for (const b of Object.values(B)) { const xs = b.c.poly.map(p => p[0]), zs = b.c.poly.map(p => p[1]); if (wx >= Math.min(...xs) && wx <= Math.max(...xs) && wz >= Math.min(...zs) && wz <= Math.max(...zs)) return b.c.name; }
  return null;
}
function toggleMap(open) {
  const el = document.getElementById('mapDlg'); if (!el) return;
  const show = open ?? el.hidden; el.hidden = !show;
  if (show) { const cv = document.getElementById('mapCv'), r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); drawMap(cv, true); renderMapEtfs(); }
}
function renderMapEtfs() {
  const box = document.getElementById('mapEtfs'); if (!box) return;
  box.innerHTML = ETF_KEYS.map(k => `<button type="button" class="chipq etfc" aria-pressed="${!!(FOCUS && FOCUS.has(k))}" style="--c:${ETFS[k].color}" data-k="${k}">${k}</button>`).join('');
  box.querySelectorAll('button').forEach(bt => bt.onclick = () => { const s = new Set(FOCUS || []); s.has(bt.dataset.k) ? s.delete(bt.dataset.k) : s.add(bt.dataset.k); if (typeof setFocus === 'function') setFocus(s); else focusEtfs(s); const both = [...Object.values(B)].filter(b => s.size >= 2 && [...s].every(k => b.c.etfs.includes(k))).map(b => b.c.name); MAPSEL = new Set(both); renderMapEtfs(); drawMinimap(true); });
}
{
  const mini = document.getElementById('miniCv'); if (mini) mini.addEventListener('click', () => toggleMap(true));
  const cv = document.getElementById('mapCv');
  if (cv) {
    cv.addEventListener('pointermove', e => { const n = storeAtMap(cv, e.clientX, e.clientY); if (n !== mapHover) { mapHover = n; cv.style.cursor = n ? 'pointer' : 'default'; drawMap(cv, true); } });
    cv.addEventListener('click', e => { const n = storeAtMap(cv, e.clientX, e.clientY); if (n) { toggleMap(false); teleportStore(n, true); } });
  }
}

/* ---------------- 3D 素材 (CC0)：Quaternius 動畫人物、KayKit 車輛與街道道具 ----------------
   載入失敗 (例如直接用 file:// 打開) 時保留簡易模型，遊戲照常可以玩 */
const ZERO3 = new THREE.Vector3(0, 0, 0);
const ASSET = { ready: false, base: null, clips: {}, kit: null, kitMat: null, player: null, pool: { walk: [], keep: [] } };
const gltf = new GLTFLoader();
const loadGLB = url => new Promise((res, rej) => gltf.load(url, res, undefined, rej));
function boneMap(root) { const m = {}; root.traverse(o => { if (o.isBone) m[o.name] = o; }); return m; }
// 把裝飾 (背包、頭髮) 黏在骨頭上：用目前的世界座標換算成骨頭的局部座標
function attachToBone(bone, mesh, worldPos, refObj) {
  refObj.updateMatrixWorld(true);
  const inv = bone.matrixWorld.clone().invert(), bq = new THREE.Quaternion(), bs = new THREE.Vector3(), rq = new THREE.Quaternion();
  bone.matrixWorld.decompose(new THREE.Vector3(), bq, bs); refObj.getWorldQuaternion(rq);
  mesh.position.copy(worldPos.clone().applyMatrix4(inv)); mesh.quaternion.copy(bq.invert().multiply(rq)); mesh.scale.set(1 / bs.x, 1 / bs.y, 1 / bs.z);
  bone.add(mesh);
}
// Q 版人物 (Kenney Mini Characters)：14 個穿休閒服的角色共用一套 7 根骨頭的骨架與動作
const MINI_MODELS = ['character-male-a', 'character-male-b', 'character-male-c', 'character-male-d', 'character-male-e', 'character-male-f', 'character-male-g',
  'character-female-a', 'character-female-b', 'character-female-c', 'character-female-d', 'character-female-e', 'character-female-f', 'character-worker'];
const PLAYER_MODELS = ['character-male-e', 'character-male-b', 'character-male-c', 'character-male-d', 'character-male-g', 'character-female-b', 'character-female-c', 'character-female-d', 'character-female-e', 'character-female-f'];   // 主角可選的角色 (淺膚色)
const ANIM = { Idle_Loop: 'idle', Walk_Loop: 'walk', Walk_Formal_Loop: 'walk', Jog_Fwd_Loop: 'sprint', Sprint_Loop: 'sprint', Jump_Loop: 'fall', Idle_Talking_Loop: 'emote-yes', Ride: 'holding-both' };
function makeCharacter(o) {
  const m = SkeletonUtils.clone(ASSET.minis.getObjectByName('M_' + o.model));
  let body = null;
  m.traverse(x => { if (x.isSkinnedMesh) { x.castShadow = true; if (!body) body = x; } });
  // three.js 載入時會把重複的骨頭名稱改成 torso_1 這種；骨架順序都一樣，改回標準名稱，動作才套得上
  body.skeleton.bones.forEach((b, i) => { b.name = ASSET.jointNames[i]; });
  const holder = new THREE.Group(); holder.add(m); scene.add(holder);
  m.scale.setScalar(ASSET.mscale); holder.updateMatrixWorld(true);
  const bones = boneMap(m);
  if (o.backpack) {   // 主角背後的黃色背包 (背後視角看得到)
    const tp = new THREE.Vector3(); bones.torso.getWorldPosition(tp);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.16), new THREE.MeshLambertMaterial({ color: 0xf0a830 })); bag.castShadow = true;
    attachToBone(bones.torso, bag, new THREE.Vector3(tp.x, tp.y + 0.06, tp.z - ASSET.backD), holder);
  }
  const mixer = new THREE.AnimationMixer(m), acts = {};
  for (const [n, c] of Object.entries(ASSET.clips)) acts[n] = mixer.clipAction(c);
  return { holder, m, bones, mixer, acts, cur: null };
}
function play(ch, name, fade = 0.22, ts = 1) {
  name = ANIM[name] || name;
  const a = ch.acts[name]; if (!a) return; a.timeScale = ts;
  if (ch.cur === name) return;
  a.reset().setEffectiveWeight(1).fadeIn(fade).play(); if (ch.cur && ch.acts[ch.cur]) ch.acts[ch.cur].fadeOut(fade);
  ch.cur = name;
}
function measure(root) { root.updateMatrixWorld(true); root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.update(); }); return new THREE.Box3().setFromObject(root, true); }
function playerModel() { let v = null; try { v = localStorage.getItem('etfcity.avatar'); } catch (e) {} return PLAYER_MODELS.includes(v) ? v : PLAYER_MODELS[0]; }
function setPlayerModel(model) {
  if (!ASSET.minis) return;
  try { localStorage.setItem('etfcity.avatar', model); } catch (e) {}
  if (ASSET.player) AV.g.remove(ASSET.player.holder);
  const P = makeCharacter({ model, backpack: true });
  scene.remove(P.holder); AV.g.add(P.holder); P.holder.position.set(0, 0, 0);
  AV.g.children.forEach(o => { if (o !== P.holder) o.visible = false; });
  play(P, 'Idle_Loop', 0); ASSET.player = P;
}
function nextPlayerModel() { const i = PLAYER_MODELS.indexOf(playerModel()); setPlayerModel(PLAYER_MODELS[(i + 1) % PLAYER_MODELS.length]); }
function setupMinis(gl) {
  ASSET.minis = gl.scene;
  for (const c of gl.animations) ASSET.clips[c.name] = c;
  const first = gl.scene.getObjectByName('M_' + MINI_MODELS[0]); let body = null; first.traverse(o => { if (o.isSkinnedMesh && !body) body = o; });
  ASSET.jointNames = body.skeleton.bones.map(b => b.name);
  const box = measure(first), h = box.max.y - box.min.y;
  ASSET.mscale = 1.5 / h;   // Q 版人物身高 1.5 公尺 (頭大身體小)
  { let bm = null; first.traverse(o => { if (o.isSkinnedMesh && /body/i.test(o.name) && !bm) bm = o; }); const bb = measure(bm || body); ASSET.backD = Math.max(0.12, -bb.min.z * ASSET.mscale) + 0.06; }
  setPlayerModel(playerModel());
  { // 量一次坐姿：臀部 (兩條腿的關節) 相對角色原點的高度與前後位置
    const t = makeCharacter({ model: MINI_MODELS[0] }); play(t, 'sit', 0); t.mixer.update(0.6); t.holder.updateMatrixWorld(true);
    const hip = t.bones['leg-left'].getWorldPosition(new THREE.Vector3()).add(t.bones['leg-right'].getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    SIT = { y: hip.y - t.holder.position.y, fwd: hip.z - t.holder.position.z }; scene.remove(t.holder);
  }
  // 路人與店長：離你近的才換成有動畫的模型 (每個人物很輕，可以多放幾個)
  const nW = isDesk() ? 20 : 10, nK = isDesk() ? 10 : 5;
  for (let i = 0; i < nW + nK; i++) {
    const ch = makeCharacter({ model: MINI_MODELS[(i * 5 + 3) % MINI_MODELS.length], backpack: i % 6 === 4 });
    ch.holder.visible = false; ch.who = null; play(ch, 'Idle_Loop', 0);
    (i < nW ? ASSET.pool.walk : ASSET.pool.keep).push(ch);
  }
  // 行駛中的機車：騎士換成 Q 版小人。屁股坐在座墊上 (腿的關節對齊座墊)，腳往前下方踩在踏板，手往前握龍頭；姿勢只算一次 (不播動畫)
  let k = 0;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const v of CARS) {
    if (v.kind !== 'scooter') continue;
    v.g.userData.lo = [v.g.userData.riderLo]; v.g.userData.riderLo.visible = false;
    const r = makeCharacter({ model: MINI_MODELS[(k++ * 3 + 1) % MINI_MODELS.length] }); scene.remove(r.holder); v.g.add(r.holder);
    v.g.userData.hi = r.holder; r.holder.position.set(0, 0, 0); r.holder.scale.setScalar(0.88); play(r, 'Ride', 0); r.mixer.update(0.5);
    v.g.updateMatrixWorld(true);
    const hip = r.bones['leg-left'].getWorldPosition(new THREE.Vector3()).add(r.bones['leg-right'].getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5); v.g.worldToLocal(hip);
    r.holder.position.set(-hip.x, 0.86 - hip.y, -0.2 - hip.z);   // 腿的關節放在座墊前半 (座墊頂面約 0.83)
    v.g.updateMatrixWorld(true);
    if (r.bones.torso) { r.bones.torso.rotation.x += 0.22; r.bones.torso.updateMatrixWorld(true); }   // 上身微微前傾
    for (const [b, x] of [['leg-left', 0.12], ['leg-right', -0.12]]) if (r.bones[b]) aimLimb(r.bones[b], v.g.localToWorld(V(x, 0.3, 0.2)));
    for (const [b, x] of [['arm-left', 0.3], ['arm-right', -0.3]]) if (r.bones[b]) aimLimb(r.bones[b], v.g.localToWorld(V(x, 1.13, 0.46)), V(Math.sign(x), 0, 0));   // 手臂的模型是 T 字型 (朝左右兩側)
  }
}
// 角色動畫：依速度切換站立、走路、慢跑、衝刺；跳起來播跳躍；騎滑板車時手握龍頭
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function aimLimb(bone, target, axis = new THREE.Vector3(0, -1, 0)) {   // 沒有子骨頭的手腳 (Q 版人物手腳各只有一根骨頭)：把骨頭原本朝下的方向轉到指向目標
  bone.getWorldPosition(_p); const wq = bone.getWorldQuaternion(new THREE.Quaternion());
  const cur = axis.clone().applyQuaternion(wq).normalize(), want = target.clone().sub(_p).normalize();
  const delta = _qa.setFromUnitVectors(cur, want), pq = bone.parent.getWorldQuaternion(_qb).invert();
  bone.quaternion.copy(pq.multiply(delta.multiply(wq))); bone.updateMatrixWorld(true);
}
function aimBone(bone, child, target) {   // 讓骨頭指向目標點 (簡單的反向動力學)
  bone.getWorldPosition(_p); child.getWorldPosition(_q);
  const cur = _q.sub(_p).normalize(), want = target.clone().sub(_p).normalize();
  const delta = _qa.setFromUnitVectors(cur, want), wq = bone.getWorldQuaternion(new THREE.Quaternion());
  const pq = bone.parent.getWorldQuaternion(_qb).invert();
  bone.quaternion.copy(pq.multiply(delta.multiply(wq))); bone.updateMatrixWorld(true);
}
function charUpdate(dt) {
  const P = ASSET.player; if (!P) return;
  let name = 'Idle_Loop', ts = 1;
  if (ME.sit || ME.bus) name = 'sit';
  else if (ME.ride) name = 'Ride';   // 騎車時跳起來也維持握龍頭的姿勢 (不播跳躍動作，手不會張開)
  else if (ME.y > 0.08) name = 'Jump_Loop';
  else if (ME.speed > 2.6) { name = 'Sprint_Loop'; ts = clamp(ME.speed / 6.5, 0.65, 1.6); }
  else if (ME.speed > 0.3) { name = 'Walk_Loop'; ts = clamp(ME.speed / 1.3, 0.6, 1.8); }
  else if (CARD || CHAT || window.__selfie) name = 'Idle_Talking_Loop';   // 自拍時點頭
  play(P, name, name === 'Jump_Loop' ? 0.1 : 0.22, ts);
  P.mixer.update(dt);
  if (ME.ride && P.bones.upperarm_l) {
    P.holder.updateMatrixWorld(true); KICK.g.updateMatrixWorld(true);
    for (const [sd, gx] of [['l', 0.24], ['r', -0.24]]) {
      const grip = KICK.g.localToWorld(new THREE.Vector3(gx, 1.1, 0.36));
      aimBone(P.bones['upperarm_' + sd], P.bones['lowerarm_' + sd], grip); aimBone(P.bones['lowerarm_' + sd], P.bones['hand_' + sd], grip);
    }
  }
}
function npcPoolUpdate(dt) {
  const pool = ASSET.pool; if (!ASSET.ready) return;
  npcT -= dt;
  if (npcT <= 0) {
    npcT = 0.4;
    const assign = (list, slots, posOf, maxD, onFree, onTake) => {
      const cand = list.map((o, i) => { const [x, z] = posOf(o); return { i, d: Math.hypot(x - ME.x, z - ME.z) }; }).filter(o => o.d < maxD).sort((a, b) => a.d - b.d).slice(0, slots.length);
      const want = new Set(cand.map(o => o.i));
      for (const ch of slots) if (ch.who != null && !want.has(ch.who)) { onFree(ch.who); list[ch.who].npc = null; ch.who = null; ch.holder.visible = false; }
      for (const o of cand) if (!list[o.i].npc) { const ch = slots.find(c => c.who == null); if (!ch) break; ch.who = o.i; list[o.i].npc = ch; ch.holder.visible = true; onTake(o.i, ch); }
    };
    assign(WALKERS, pool.walk, w => w.p ? [w.p.x, w.p.z] : [ringPt(w.s, w.off).x, ringPt(w.s, w.off).z], 40, () => {}, (i, ch) => { ch.formal = i % 4 === 1; });
    assign(shopkeepers, pool.keep, k => [k.x, k.z], 26, i => { KEEP[0].setMatrixAt(i, shopkeepers[i].M); KEEP[1].setMatrixAt(i, shopkeepers[i].M); KEEP[0].instanceMatrix.needsUpdate = KEEP[1].instanceMatrix.needsUpdate = true; },
      (i, ch) => { const k = shopkeepers[i], M = new THREE.Matrix4().makeScale(0, 0, 0); KEEP[0].setMatrixAt(i, M); KEEP[1].setMatrixAt(i, M); KEEP[0].instanceMatrix.needsUpdate = KEEP[1].instanceMatrix.needsUpdate = true; if (k.sit && SIT) { const f = [Math.sin(k.ry), Math.cos(k.ry)]; ch.holder.position.set(k.x - f[0] * (SIT.fwd + 0.04), k.sit.h - SIT.y, k.z - f[1] * (SIT.fwd + 0.04)); } else ch.holder.position.set(k.x, 0.04, k.z); ch.holder.rotation.y = k.ry; });
  }
  for (const ch of pool.walk) if (ch.who != null) {
    const w = WALKERS[ch.who]; if (!w.p) continue;
    ch.holder.position.set(w.p.x, 0.04, w.p.z);
    const talking = CHAT && CHAT.walker === ch.who;
    if (talking) { const a = Math.atan2(ME.x - w.p.x, ME.z - w.p.z); ch.holder.rotation.y = a; play(ch, 'Idle_Talking_Loop'); }
    else { ch.holder.rotation.y = w.yaw; w.idle ? play(ch, 'Idle_Loop') : play(ch, 'Walk_Loop', 0.22, w.v / 1.15); }
    ch.mixer.update(dt);
  }
  for (const ch of pool.keep) if (ch.who != null) {
    const k = shopkeepers[ch.who], talk = (CARD && CARD === k.n) || (CHAT && CHAT.store === k.n);
    play(ch, talk ? 'Idle_Talking_Loop' : k.sit ? 'sit' : 'Idle_Loop'); ch.mixer.update(dt);
  }
}
let npcT = 0, CHAT = null;
// KayKit：把模型的網格合成一個幾何體，拿來做大量重複的道具
function kitGeo(name, height) {
  const obj = ASSET.kit.getObjectByName(name); if (!obj) return null;
  obj.updateMatrixWorld(true); const inv = obj.matrixWorld.clone().invert(), geos = [];
  obj.traverse(o => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry(), M = inv.clone().multiply(o.matrixWorld);
    for (const a of ['position', 'normal', 'uv']) { const src = o.geometry.attributes[a]; if (!src) continue; const n = src.itemSize, arr = new Float32Array(src.count * n); const get = [src.getX, src.getY, src.getZ, src.getW]; for (let i = 0; i < src.count; i++) for (let k = 0; k < n; k++) arr[i * n + k] = get[k].call(src, i); g.setAttribute(a, new THREE.BufferAttribute(arr, n)); }
    if (o.geometry.index) g.setIndex(Array.from(o.geometry.index.array));
    g.applyMatrix4(M); geos.push(g);
  });
  const geo = mergeGeometries(geos); geo.computeBoundingBox();
  const b = geo.boundingBox, s = height / (b.max.y - b.min.y); geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(s, s, s); geo.computeBoundingBox();
  return geo;
}
function setupCitybits(gl) {
  ASSET.kit = gl.scene;
  let tex = null; gl.scene.traverse(o => { if (o.isMesh && o.material.map && !tex) tex = o.material.map; });
  const mat = ASSET.kitMat = new THREE.MeshLambertMaterial({ map: tex });
  // 汽車：換成 KayKit 的計程車、轎車…
  const types = ['car_taxi', 'car_sedan', 'car_taxi', 'car_hatchback', 'car_stationwagon', 'car_taxi', 'car_police'], geoCache = {};
  let k = 0;
  for (const v of CARS) {
    if (v.kind !== 'car') continue;
    const t = types[k++ % types.length];
    if (!geoCache[t]) { const g = kitGeo(t, 1.5); if (!g) continue; const b = g.boundingBox; if (b.max.x - b.min.x > b.max.z - b.min.z) g.rotateY(Math.PI / 2); g.computeBoundingBox(); const len = g.boundingBox.max.z - g.boundingBox.min.z, s = 4.2 / len; g.scale(s, s, s); geoCache[t] = g; }   // KayKit 的車頭本來就朝 +z (和行進方向相同)，不用轉
    const mesh = new THREE.Mesh(geoCache[t], mat); mesh.castShadow = true;
    v.g.children.forEach(o => { if (o.material !== v.g.userData.hl) o.visible = false; });
    v.g.add(mesh); v.g.userData.wheels = [];
  }
  // 街道道具：消防栓與垃圾桶 (人行道)、長椅與樹叢 (廣場)
  const put = (name, h, list) => { const g = kitGeo(name, h); if (g && list.length) buildInstanced(g, mat, list, true); };
  const lights = [], hyd = [], trash = [], bench = [], bush = [];
  for (let s0 = 12; s0 < LAY.P; s0 += 34) for (const sg of [1, -1]) {
    const lt = s0 - Math.floor(s0 / LAY.side) * LAY.side; if (lt < 16 || lt > LAY.side - 16) continue;
    const q = ringPt(s0, sg * (L.road + 0.55)); if (sg < 0 && q.i === 0 && Math.abs(q.x) < L.plazaHalf + 2) continue;
    if (Math.floor(s0 / 34) % 2 === 0 && !nearXW(s0, 1.5)) hyd.push({ x: q.x, y: 0.04, z: q.z, ry: Math.atan2(q.nx, q.nz), s: [1, 1, 1] });
  }
  void trash;
  for (let x = PL.x0 + 1.2; x < PL.x1 - 1; x += 2.4) if (Math.abs(x) > 14.4) bush.push({ x, y: 0.03, z: PL.z0 + 0.9, ry: x, s: [1, 1, 1] });
  void lights; put('firehydrant', 0.8, hyd); void bench; put('bush', 1.1, bush);   // 長椅改用自己做的 (可以坐)   // 紅綠燈改用自己做的號誌 (會切換燈號)；trash_A 是黑色垃圾袋，台灣街上不常見，不放
}
async function loadAssets() {
  try {
    const [mini, kit] = await Promise.all([loadGLB('assets/minis.glb'), loadGLB('assets/citybits.glb')]);
    performance.mark('city:glb'); setupCitybits(kit); setupMinis(mini); ASSET.ready = true; performance.mark('city:assets');
    renderer.compileAsync?.(scene, camera).catch(() => {});   // 先把著色器編譯好，第一次轉頭看到新東西時不會卡一下
  } catch (e) { console.warn('3D 素材載入失敗，改用簡易模型：', e && (e.stack || e.message)); }
  window.__assets = ASSET.ready ? 'ok' : 'fallback';
}

/* ---------------- 每一格畫面的更新 ---------------- */
const _fw = new THREE.Vector3();
function worldUpdate(dt, T) {
  planeUpdate(T); truckUpdate(dt); sigUpdate(dt); koiUpdate(T); fountainUpdate(dt, T); extrasUpdate(dt, T);
  for (const B_ of MK.boats) { B_.g.position.y = Math.sin(T * 0.9 + B_.ph) * 0.12 - 0.1; B_.g.rotation.z = Math.sin(T * 0.7 + B_.ph) * 0.03; }   // 漁船隨浪晃
  // 移動
  let fi = 0, si = 0;
  if (keys.has('w') || keys.has('arrowup')) fi += 1; if (keys.has('s') || keys.has('arrowdown')) fi -= 1;
  if (keys.has('d') || keys.has('arrowright')) si += 1; if (keys.has('a') || keys.has('arrowleft')) si -= 1;
  if (JOY.on) { fi += -JOY.y; si += JOY.x; }
  if (ME.sleep) { if (Math.hypot(fi, si) > 0.3 && ME.sleep.t > 0.8) wakeUp(); fi = 0; si = 0; }
  if (ME.sit) { if (Math.hypot(fi, si) > 0.3 && ME.sit.t > 0.5) standUp(); fi = 0; si = 0; }
  if (ME.bus) { fi = 0; si = 0; }   // 坐在觀光巴士上：按「下車」或 E 才下來   // 坐著不能走 (推搖桿會站起來)   // 睡覺中不能走 (推搖桿或按方向鍵會起床)
  const inputLen = Math.hypot(fi, si);
  if (inputLen > 0.05 && ME.auto) cancelAuto();
  const look = [Math.sin(ME.yaw), Math.cos(ME.yaw)], right = [-Math.cos(ME.yaw), Math.sin(ME.yaw)];
  let vx = 0, vz = 0, spd = 0;
  if (ME.auto) {
    const A = ME.auto, [tx, tz] = A.pts[A.i], dx = tx - ME.x, dz = tz - ME.z, dist = Math.hypot(dx, dz);
    if (dist < Math.max(0.6, A.v * dt * 1.2)) { A.i++; if (A.i >= A.pts.length) finishAuto(true); }   // 走很快時容許範圍會變大，抵達時對齊到終點
    else { vx = dx / dist; vz = dz / dist; spd = A.v; }
    if (ME.auto) { A.stuck += dt; if (A.stuck > 0.6) { if (Math.hypot(ME.x - A.last[0], ME.z - A.last[1]) < 0.3) finishAuto(true); else { A.stuck = 0; A.last = [ME.x, ME.z]; } } }
  } else if (ME.ride) {
    // 滑板車：往前加速、往後煞車；方向 (相對鏡頭) 決定要轉去哪，轉向速度有上限，所以會畫弧線
    // 煞車 (S 或搖桿往下)：力道在約 0.3 秒內慢慢建立 (最大約每秒減 8 m/s)，快停下來時放鬆，最後輕輕停住；放開油門只是滑行，靠阻力慢慢變慢
    const boost = keys.has('shift') || (JOY.on && inputLen > 0.92), vmax = boost ? 24 : 15, braking = fi < -0.05, v0 = ME.v;
    ME.brake += ((braking ? 1 : 0) - ME.brake) * Math.min(1, dt * (braking ? 3.5 : 8));
    const dx = look[0] * Math.max(fi, 0) + right[0] * si, dz = look[1] * Math.max(fi, 0) + right[1] * si;
    let turn = 0;
    if (Math.hypot(dx, dz) > 0.05) {
      let df = Math.atan2(dx, dz) - ME.face; df = Math.atan2(Math.sin(df), Math.cos(df));
      const rate = clamp(3.6 - ME.v * 0.08, 1.6, 3.6) * (braking ? 0.7 : 1); turn = clamp(df, -rate * dt, rate * dt); ME.face += turn;
      if (!braking) ME.v = Math.min(vmax, ME.v + (boost ? 12 : 9) * dt * Math.max(0.3, Math.cos(df)));
    } else if (!braking) ME.v = Math.max(0, ME.v - (1.4 + 0.035 * ME.v) * dt);
    if (braking) ME.v = Math.max(0, ME.v - (2 + 6 * ME.brake) * clamp(0.3 + ME.v / 2.5, 0.3, 1) * dt);
    if (ME.v > vmax) ME.v = Math.max(vmax, ME.v - 10 * dt);
    ME.accS += ((dt ? (ME.v - v0) / dt : 0) - ME.accS) * Math.min(1, dt * 6);
    ME.turn = dt ? turn / dt : 0;
    if (ME.v > 0.05) { vx = Math.sin(ME.face); vz = Math.cos(ME.face); spd = ME.v; }
  } else if (inputLen > 0.05) {
    const n = Math.min(1, inputLen); vx = (look[0] * fi + right[0] * si) / inputLen; vz = (look[1] * fi + right[1] * si) / inputLen;
    spd = (keys.has('shift') || (JOY.on && inputLen > 0.92) ? 9 : 4.4) * n;
  }
  if (spd > 0) {
    // 速度快時分段移動，避免穿過細的柱子
    const steps = Math.max(1, Math.ceil(spd * dt / 0.3)); let hit = false;
    for (let k = 0; k < steps; k++) if (!moveBy(vx * spd * dt / steps, vz * spd * dt / steps)) hit = true;
    if (hit && ME.ride && !ME.auto) ME.v *= 0.4;
    if (!ME.ride || ME.auto) { const fa = Math.atan2(vx, vz); let df = fa - ME.face; df = Math.atan2(Math.sin(df), Math.cos(df)); ME.face += df * Math.min(1, dt * (ME.ride ? 8 : 12)); }
    // 背後視角：一陣子沒拖曳時，鏡頭慢慢轉到角色背後
    if (ME.view === 'tp' && T - ME.lastDrag > 1.5 && (ME.auto || fi > 0.1 || (ME.ride && ME.v > 2))) { let dy = ME.face - ME.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ME.yaw += dy * Math.min(1, dt * (ME.auto ? 4 : ME.ride ? 2.6 : 1.6)); }
  }
  if (ME.view === 'fp' && !ME.auto && !ME.ride) ME.face = ME.yaw;
  if (ME.view === 'fp' && ME.ride && !ME.auto && T - ME.lastDrag > 0.8) { let dy = ME.face - ME.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ME.yaw += dy * Math.min(1, dt * 5); }
  ME.speed += (spd - ME.speed) * Math.min(1, dt * 10);
  ME.vy -= 13 * dt; ME.y = Math.max(0, ME.y + ME.vy * dt); if (ME.y === 0) ME.vy = Math.max(0, ME.vy);
  // 角色動畫
  ME.phase += dt * (2 + (ME.ride ? 0 : ME.speed) * 1.5);
  const sw = Math.min(1, ME.speed / 4) * (ME.speed > 6 ? 0.9 : 0.6), sn = Math.sin(ME.phase);
  if (ME.ride) {   // 站在踏板上，手握龍頭，轉彎時身體傾斜
    const lean = clamp(-(ME.auto ? 0 : ME.turn) * ME.v * 0.03, -0.38, 0.38); ME.lean += (lean - ME.lean) * Math.min(1, dt * 6);
    AV.legs[0].rotation.x = 0.16; AV.legs[1].rotation.x = -0.12; AV.arms[0].rotation.x = AV.arms[1].rotation.x = -0.74;
    // 煞車時身體往後靠、車頭往下沉 (前叉壓縮)，停住時彈一下；加速時車頭微微抬起
    const load = clamp(-ME.accS / 6, 0, 1), push = clamp(ME.accS / 10, 0, 1), tgt = 0.045 * load - 0.02 * push;
    ME.kv += ((tgt - ME.kp) * 150 - ME.kv * 10) * dt; ME.kp += ME.kv * dt;
    AV.g.position.set(ME.x, ME.y + 0.15, ME.z); AV.g.rotation.set(0.1 - 0.26 * load + 0.06 * push + ME.kp, ME.face, ME.lean);
    KICK.g.position.set(ME.x, ME.y, ME.z); KICK.g.rotation.set(ME.kp, ME.face, ME.lean * 0.8);
    KICK.tail.material.emissiveIntensity = 0.25 + 3 * ME.brake;
    for (const w of KICK.wheels) w.rotation.x += ME.speed * dt / 0.1;
    KICK.lamp.material.emissiveIntensity = 0.4 + 2 * NIGHT;
  } else {
    AV.legs[0].rotation.x = sn * sw; AV.legs[1].rotation.x = -sn * sw; AV.arms[0].rotation.x = -sn * sw * 0.9; AV.arms[1].rotation.x = sn * sw * 0.9;
    AV.g.position.set(ME.x, ME.y + Math.abs(Math.cos(ME.phase)) * 0.05 * Math.min(1, ME.speed / 3), ME.z); AV.g.rotation.set(0, ME.face, 0);
    if (ME.sleep) sleepUpdate(dt);
    if (ME.sit) sitUpdate(dt);
  }
  charUpdate(dt);
  updateCamera(dt);
  // 影子跟著角色
  sun.position.set(ME.x + SUNDIR.x * 120, SUNDIR.y * 120, ME.z + SUNDIR.z * 120); sun.target.position.set(ME.x, 0, ME.z);
  // 附近的店
  updateNear();
  if (GAME_ON) gameUpdate(dt);
  if (CARD) { const c = CO[CARD]; if (Math.hypot(ME.x - c.door[0], ME.z - c.door[1]) > 16) closeCard(); }
  if (reduceMotion) { lodT -= dt; if (lodT <= 0) { lodT = 0.25; lodUpdate(); } drawMinimap(); return; }
  // 導引線流動、跑馬燈
  TX.chev.offset.x -= dt * 0.9;
  for (const b of Object.values(B)) if (b.mq) b.mq.tex.offset.x += dt * 0.12;
  // 大跌的店招牌閃爍；大漲的店偶爾放煙火
  for (const b of Object.values(B)) {
    if (b.state === 'crash') { b.flick -= dt; if (b.flick <= 0) { b.flick = 0.05 + Math.random() * 0.6; b.fasM.emissiveIntensity = Math.random() < 0.3 ? 0.02 : (0.32 + 0.5 * NIGHT) * 0.7; } }
    else if (b.state === 'boom' && !replayingNow()) { b.nextBurst -= dt; if (b.nextBurst <= 0) { b.nextBurst = 3 + Math.random() * 4; const [x, z] = worldOf(b.c, 0, -2); if (Math.hypot(x - ME.x, z - ME.z) < 70) spawnBurst(x + (Math.random() - 0.5) * 3, b.H + 7 + Math.random() * 4, z); } }
  }
  // 光柱與標籤
  for (const b of Object.values(B)) {
    if (b.beacon) b.beacon.material.opacity = 0.22 + 0.12 * Math.sin(T * 3 + b.h0);
    if (b.label) {   // 近的固定大小，遠的變小，超過 130 公尺淡出 (光柱負責標出遠處的位置)
      const d = camera.position.distanceTo(b.label.position), s = clamp(d * 0.085, 2.8, 5.2);
      b.label.scale.set(s, s * b.label.userData.aspect, 1); b.label.material.opacity = clamp((130 - d) / 30, 0, 1); b.label.visible = d < 130;
    }
    if (b.qm) { const d = camera.position.distanceTo(b.qm.position), s = clamp(d * 0.05, 1.3, 9); b.qm.scale.set(s, s, 1); b.qm.position.y = b.qm.userData.y0 + Math.sin(T * 2.5 + b.h0) * 0.3; }
  }
  // 車流
  const me = ringS(ME.x, ME.z);
  for (const v of CARS) {
    if (window.__freezeCars) break;   // 測試截圖用：車子停在原地
    if (v.kind === 'bus') { busStep(v, dt); continue; }   // 觀光巴士 (bus.part.js)
    let want = v.vmax;
    { const ds = Math.abs(v.s - Math.round(v.s / LAY.side) * LAY.side); if (ds < 14) want = Math.min(want, lerp(5.2, v.vmax, clamp((ds - 7) / 7, 0, 1))); }   // 轉角前減速，轉彎時約每秒 5 公尺
    if (me.d < L.road + 1 && Math.abs(me.off - v.off) < 1.5) { const ahead = modP((me.s - v.s) * v.dir); if (ahead < 7 && ahead > 0) want = 0; }
    for (const o of CARS) if (o !== v && o.dir === v.dir && Math.abs(o.off - v.off) < 1.2) { const ahead = modP((o.s - v.s) * v.dir); if (ahead < 6.5) want = Math.min(want, ahead < 4.5 ? 0 : o.v); }
    { // 貨櫃車預約了前面的路口：在路口外面等；同一個車道前面有貨櫃車：跟在後面
      const [fx, fz, hx, hz] = carFront(v); let inside = false; v.boxLim = Infinity;
      for (const B of XBOX) { const d = boxEntry(v, B); if (d === 0) inside = true; else if (B.res && d < Infinity) v.boxLim = Math.min(v.boxLim, Math.sqrt(2 * 5 * Math.max(0, d - 0.8))); }
      for (const T of PORT.trucks) { if (T.st !== 'drive' || inside) continue; const lz = T.dir < 0 ? TRK.zW : TRK.zE; for (const k of TRK_PTS) { const dx = T.x + T.dir * k - fx, dz = lz - fz, fwd = dx * hx + dz * hz, lat = Math.abs(dx * hz - dz * hx); if (fwd > -0.5 && fwd < 10 && lat < 1.8) want = Math.min(want, Math.sqrt(2 * 5 * Math.max(0, fwd - 1.2))); } }   // 已經在路口裡的車先開出去 (貨櫃車會等)
    }
    v.v += (want - v.v) * Math.min(1, dt * (want < v.v ? 5 : 1.2)); v.v = Math.min(v.v, sigLimit(v), v.boxLim); v.s = modP(v.s + v.dir * v.v * dt / lanePt(v.s, v.off).k);
    const p = lanePt(v.s, v.off), ahead = lanePt(v.s + v.dir * 1.5, v.off); v.g.position.set(p.x, 0, p.z); v.g.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z);   // 轉角走曲線
    for (const w of v.g.userData.wheels) w.rotation.x += v.v * dt / (v.kind === 'car' ? 0.34 : 0.23);
  }
  // 路人
  {
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    WALKERS.forEach((w, i) => {
      const p0 = w.p || ringPt(w.s, w.off); const near = Math.hypot(p0.x - ME.x, p0.z - ME.z) < 1.1 || (CHAT && CHAT.walker === i);
      if (!near) walkerStep(w, dt);
      const X = w.x, p = X && X.st !== 'curb' ? ringPt(w.s, w.off) : lanePt(w.s, w.off, walkW(w.off)), idle = near || (X && X.st === 'wait'); w.ph += dt * (idle ? 0 : 7);
      let yaw; if (X && X.st !== 'curb') yaw = Math.atan2(-X.from * p.nx, -X.from * p.nz); else { const a = lanePt(w.s + w.dir, w.off, walkW(w.off)); yaw = Math.atan2(a.x - p.x, a.z - p.z); }
      w.near = near; w.idle = idle; w.p = p; w.yaw = yaw;
      Q.setFromEuler(E.set(0, yaw, Math.sin(w.ph) * 0.04)); M4.compose(V.set(p.x, 0.04 + Math.abs(Math.sin(w.ph)) * 0.04, p.z), Q, w.npc ? ZERO3 : S);
      WALK_MESH[0].setMatrixAt(i, M4); WALK_MESH[1].setMatrixAt(i, M4);
    });
    WALK_MESH[0].instanceMatrix.needsUpdate = true; WALK_MESH[1].instanceMatrix.needsUpdate = true;
  }
  // 雨
  if (rain.visible) {
    rain.position.set(camera.position.x, 0, camera.position.z);
    const a = rain.geometry.attributes.position.array;
    for (let i = 0; i < RAIN_N; i++) { const o = i * 6; let y = a[o + 1] - 32 * dt; if (y < 0) y += 34; a[o + 1] = y; a[o + 4] = y - 0.9; }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  // 煙火
  for (let i = bursts.length - 1; i >= 0; i--) {
    const bu = bursts[i]; bu.life += dt; const a = bu.p.geometry.attributes.position.array;
    bu.vel.forEach((v, j) => { v.y -= 4.5 * dt; v.multiplyScalar(0.985); a[j * 3] += v.x * dt; a[j * 3 + 1] += v.y * dt; a[j * 3 + 2] += v.z * dt; });
    bu.p.geometry.attributes.position.needsUpdate = true; bu.p.material.opacity = Math.max(0, 1 - bu.life / 1.6);
    if (bu.life > 1.6) { scene.remove(bu.p); bu.p.geometry.dispose(); bu.p.material.dispose(); bursts.splice(i, 1); }
  }
  // 遠處的店只畫建築本體
  lodT -= dt; if (lodT <= 0) { lodT = 0.25; lodUpdate(); }
  npcPoolUpdate(dt);
  drawMinimap();
}
let lodT = 0;
// 距離分級 (LOD)：離開時多 6 公尺才隱藏 (避免在門檻附近一直切換)；PERF.lod 是自動調整時的距離倍數 (0.7 到 1)
const LOD_D = { S: 55, M: 105, L: 150 };
function lodVis(o, d, D) { const v = o.visible ? d < D + 6 : d < D; if (o.visible !== v) o.visible = v; }
function lodUpdate() {
  const cx = camera.position.x, cz = camera.position.z, k = PERF.lod;
  const inPk = cx > PK.x0 && cx < PK.x1 && cz > PK.z0 && cz < PK.z1 - 3 && camera.position.y < 14;   // 在公園裡：四周都被公寓擋住，只看得到廣場開口外面的幾家店
  for (const b of ALLB) {
    const c = b.c, dx = cx - c.front[0], dz = cz - c.front[1], d = Math.hypot(dx, dz) + (inPk && Math.hypot(c.front[0], c.front[1] - RR) > 32 ? 1e9 : 0);
    // 鏡頭在店面背後 (另一條街、公園)：門口那一面的東西被整棟樓擋住，不用畫；屋頂招牌只有鏡頭比屋頂高時才看得到
    const behind = dx * c.fx + dz * c.fz < -1.5, high = camera.position.y > b.H;
    lodVis(b.detS, behind ? 1e9 : d, LOD_D.S * k); lodVis(b.det, behind ? 1e9 : d, LOD_D.M * k); lodVis(b.detL, behind && !high ? 1e9 : d, LOD_D.L * k);
  }
  for (const v of CARS) {   // 機車騎士：近的是 Q 版人物，遠的換成幾個方塊 (遠看差不多)
    const u = v.g.userData; if (!u.hi) continue;
    const d = Math.hypot(v.g.position.x - cx, v.g.position.z - cz), near = u.hi.visible ? d < 60 * k + 6 : d < 60 * k;
    if (u.hi.visible !== near) { u.hi.visible = near; for (const o of u.lo) o.visible = !near; }
  }
}
/* 自動調整 (畫面卡的時候)：先降解析度，再縮短細節的距離；順了之後慢慢調回來。自動化測試 (navigator.webdriver) 時不調整，截圖才一致 */
const PERF = { on: (() => { try { return localStorage.getItem('etfcity.autoPerf') !== '0'; } catch (e) { return true; } })() && !navigator.webdriver, ema: 16, last: 0, t: 0, good: 0, pr0: 1, pr: 1, lod: 1, min: 0.75 };
function perfReset() { PERF.pr0 = PERF.pr = renderer.getPixelRatio(); PERF.min = Math.max(0.6, Math.min(PERF.pr0, isDesk() ? 0.85 : 0.7)); PERF.lod = 1; PERF.good = 0; }
function perfSetPR(pr) { PERF.pr = pr; renderer.setPixelRatio(pr); if (FX.composer) FX.composer.setPixelRatio(pr); layoutView(); }
function perfUpdate() {
  const now = performance.now(), ms = now - PERF.last; PERF.last = now;
  if (!PERF.on || ms > 250 || document.hidden) return;   // 切換分頁回來時不算
  PERF.ema += (ms - PERF.ema) * 0.05; PERF.t += ms;
  if (PERF.t < 1500) return; PERF.t = 0;
  if (PERF.ema > 25) {   // 大約低於每秒 40 格
    PERF.good = 0;
    if (PERF.pr > PERF.min + 0.01) perfSetPR(Math.max(PERF.min, PERF.pr - 0.15)); else if (PERF.lod > 0.71) PERF.lod = Math.max(0.7, PERF.lod - 0.1);
  } else if (PERF.ema < 15 && ++PERF.good >= 3) {   // 連續 4.5 秒都很順
    PERF.good = 0;
    if (PERF.lod < 0.99) PERF.lod = Math.min(1, PERF.lod + 0.1); else if (PERF.pr < PERF.pr0 - 0.01) perfSetPR(Math.min(PERF.pr0, PERF.pr + 0.1));
  }
}
const ALLB = [...Object.values(B), ...BF];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let replayingNow = () => false;
// 地面的平面 (車道、人行道、騎樓、廣場、草地、標線…) 依材質合成：同一種材質的平面只畫一次
{
  const groups = new Map();
  for (const o of [...city.children]) {
    if (!o.isMesh || o.geometry.type !== 'PlaneGeometry' || o.material.transparent || Array.isArray(o.material)) continue;
    const k = o.material.uuid + '|' + o.receiveShadow + '|' + o.castShadow; (groups.get(k) || groups.set(k, []).get(k)).push(o);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map(o => { o.updateMatrix(); const g = o.geometry.clone().applyMatrix4(o.matrix); return g.index ? g.toNonIndexed() : g; });
    const m = new THREE.Mesh(mergeGeometries(geos), list[0].material); m.receiveShadow = list[0].receiveShadow; m.castShadow = list[0].castShadow; m.renderOrder = list[0].renderOrder;
    list.forEach(o => city.remove(o)); city.add(m);
  }
}
performance.mark('city:scene');
loadAssets();
