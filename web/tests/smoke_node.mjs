// 沒有瀏覽器時的煙霧測試：用 node 跑 web/index.html 的主程式 (真的 three.js 加上假的 DOM、假的 WebGL)，
// 抓啟動與執行時的例外 (未定義的變數、打錯字、空值)。不檢查畫面長怎樣，有瀏覽器時還是要跑 tour.py。
// 準備：mkdir -p web/tests/vendor && cd web/tests/vendor && npm pack three@0.160.0 && tar xzf three-0.160.0.tgz
// 用法：python web/build.py && node web/tests/smoke_node.mjs [秒數]；加 SMOKE_SCRIPT=web/tests/smoke/xxx.mjs 跑互動腳本，全部跑一遍：bash web/tests/smoke_all.sh
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const T = path.dirname(fileURLToPath(import.meta.url)), WEB = path.resolve(T, '..');
const THREE_DIR = path.join(T, 'vendor', 'package');
const work = path.join(T, 'vendor', 'smoke');
fs.mkdirSync(path.join(work, 'node_modules'), { recursive: true });
const link = path.join(work, 'node_modules', 'three');
if (!fs.existsSync(link)) fs.symlinkSync(THREE_DIR, link, 'dir');

const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const i = html.indexOf('<script type="module">') + '<script type="module">'.length;
let src = html.slice(i, html.indexOf('</script>', i));
src = src.replace('new THREE.WebGLRenderer(', 'new globalThis.__FakeRenderer(').replace(/new EffectComposer\(/g, 'new globalThis.__FakeComposer(');
src += '\nglobalThis.__smokeEval = s => eval(s);   // 測試腳本可以讀寫模組內的變數\nglobalThis.__smokeDone = true;\n';
fs.writeFileSync(path.join(work, 'city.mjs'), src);

/* ---------- 假的 DOM ---------- */
const errors = [];
const noop = () => {};
function ctx2d(cv) {
  const st = {};
  return new Proxy(st, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'canvas') return cv;
      if (k === 'measureText') return s => ({ width: String(s).length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createConicGradient' || k === 'createPattern') return () => ({ addColorStop: noop });
      if (k === 'getImageData' || k === 'createImageData') return (a, b, w, h) => { w = w ?? a; h = h ?? b; return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }; };
      if (k === 'getLineDash') return () => [];
      if (k === 'isPointInPath') return () => false;
      if (typeof k === 'symbol') return undefined;
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
const CLS = () => { const s = new Set(); return { add: (...a) => a.forEach(x => s.add(x)), remove: (...a) => a.forEach(x => s.delete(x)), toggle: (x, f) => { const on = f === undefined ? !s.has(x) : !!f; on ? s.add(x) : s.delete(x); return on; }, contains: x => s.has(x), replace: noop }; };
function el(tag = 'div', id = '') {
  const st = { tagName: String(tag).toUpperCase(), id, hidden: false, style: new Proxy({ setProperty: noop, removeProperty: noop, getPropertyValue: () => '' }, { get: (t, k) => k in t ? t[k] : '', set: (t, k, v) => { t[k] = v; return true; } }),
    classList: CLS(), dataset: {}, children: [], childNodes: [], width: 300, height: 150, value: '', textContent: '', innerHTML: '', checked: false, disabled: false, files: [],
    clientWidth: 360, clientHeight: 640, offsetWidth: 360, offsetHeight: 640, scrollTop: 0, scrollHeight: 0, scrollLeft: 0, open: false, parentNode: null, _ls: {} };
  let c2d = null;
  const self = new Proxy(st, {
    get(t, k) {
      if (k in t) return t[k];
      switch (k) {
        case 'getContext': return kind => kind === '2d' ? (c2d ||= ctx2d(self)) : null;
        case 'getBoundingClientRect': return () => ({ x: 0, y: 0, left: 0, top: 0, right: 360, bottom: 640, width: 360, height: 640 });
        case 'querySelector': return sel => {   // 子元素是 innerHTML 寫進去的：選擇器在 HTML 裡找不到就回傳 null (和瀏覽器一樣)
          const m = /^#([\w-]+)$/.exec(sel) || /^\[([\w-]+)\]$/.exec(sel);
          if (m && typeof t.innerHTML === 'string' && t.innerHTML && !t.innerHTML.includes(sel[0] === '#' ? `id="${m[1]}"` : m[1])) return null;
          return ((t._qs ||= {})[sel] ||= el('div'));
        };
        case 'innerText': return String(t.innerHTML || t.textContent || '').replace(/<[^>]*>/g, '');
        case 'querySelectorAll': case 'getElementsByTagName': case 'getElementsByClassName': return () => [];
        case 'closest': return () => null;
        case 'contains': return () => false;
        case 'matches': return () => false;
        case 'addEventListener': return (ty, fn) => { (t._ls[ty] ||= []).push(fn); };
        case 'removeEventListener': return noop;
        case 'appendChild': case 'append': case 'prepend': case 'insertBefore': case 'replaceChildren': case 'after': case 'before': return (n) => { if (n && typeof n === 'object') t.children.push(n); return n; };
        case 'removeChild': case 'remove': return noop;
        case 'getAttribute': return a => (t['@' + a] ?? null);
        case 'setAttribute': return (a, v) => { t['@' + a] = String(v); };
        case 'hasAttribute': return a => ('@' + a) in t;
        case 'removeAttribute': case 'toggleAttribute': return noop;
        case 'toDataURL': return () => 'data:image/png;base64,';
        case 'toBlob': return cb => cb && cb(null);
        case 'cloneNode': return () => el(tag);
        case 'insertAdjacentHTML': return noop;
        case 'firstElementChild': case 'lastElementChild': case 'firstChild': case 'lastChild': case 'nextElementSibling': case 'previousElementSibling': case 'offsetParent': return null;
        case 'ownerDocument': return document;
        case 'isConnected': return true;
        case 'nodeType': return 1;
        case 'showModal': case 'close': case 'show': return () => { t.open = k !== 'close'; };
        case 'focus': case 'blur': case 'click': case 'scrollIntoView': case 'scrollTo': case 'scrollBy': case 'setPointerCapture': case 'releasePointerCapture': case 'requestPointerLock': case 'select': case 'animate': case 'play': case 'pause': case 'requestFullscreen': return () => (k === 'animate' ? { finished: Promise.resolve(), cancel: noop, onfinish: null } : k === 'play' ? Promise.resolve() : undefined);
        case Symbol.toPrimitive: return () => 0;
        case Symbol.iterator: return undefined;
        case 'then': return undefined;
        default: return undefined;
      }
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return self;
}
const byId = new Map();
const docLs = {};
const document = {
  documentElement: el('html'), body: el('body'), head: el('head'),
  getElementById: id => { if (!byId.has(id)) byId.set(id, el('div', id)); return byId.get(id); },
  createElement: tag => el(tag), createElementNS: (_, tag) => el(tag), createTextNode: () => el('#text'), createDocumentFragment: () => el('fragment'),
  querySelector: () => el('div'), querySelectorAll: () => [],
  addEventListener: (ty, fn) => { (docLs[ty] ||= []).push(fn); }, removeEventListener: noop,
  fonts: { load: () => Promise.resolve([]), ready: Promise.resolve(), check: () => true },
  visibilityState: 'visible', hidden: false, activeElement: null, readyState: 'complete', title: '', cookie: '',
  exitPointerLock: noop, pointerLockElement: null, fullscreenElement: null,
};
const store = { 'etfcity.quality': 'low' };
const winLs = {};
let rafQ = [];
const G = globalThis;
Object.assign(G, {
  window: G, self: G, document, innerWidth: Number(process.env.W || 1366), innerHeight: Number(process.env.H || 768), devicePixelRatio: 1, isSecureContext: true,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  matchMedia: q => ({ matches: process.env.TOUCH ? /coarse/.test(q) : false, addEventListener: noop, removeEventListener: noop, addListener: noop }),
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  requestAnimationFrame: fn => { rafQ.push(fn); return rafQ.length; }, cancelAnimationFrame: noop,
  addEventListener: (ty, fn) => { (winLs[ty] ||= []).push(fn); }, removeEventListener: noop, dispatchEvent: noop,
  location: { href: 'http://127.0.0.1/index.html?api=', search: process.env.SEARCH ?? '?api=', hash: '', origin: 'http://127.0.0.1', protocol: 'http:', hostname: '127.0.0.1', pathname: '/index.html', reload: noop },
  history: { replaceState: noop, pushState: noop },
  Image: class { constructor() { this.width = 1; this.height = 1; } set src(v) { setTimeout(() => this.onerror && this.onerror(new Error('no image in smoke test')), 0); } decode() { return Promise.reject(new Error('no image')); } addEventListener() {} removeEventListener() {} },
  HTMLCanvasElement: class {}, HTMLImageElement: class {}, HTMLVideoElement: class {}, ImageBitmap: class {}, OffscreenCanvas: undefined,
  AudioContext: undefined, webkitAudioContext: undefined, speechSynthesis: undefined,
  ResizeObserver: class { observe() {} disconnect() {} unobserve() {} }, IntersectionObserver: class { observe() {} disconnect() {} },
  MutationObserver: class { observe() {} disconnect() {} },
  alert: noop, confirm: () => true, prompt: () => null, open: noop, scrollTo: noop,
  fetch: async (u) => { throw new Error('smoke test: no network ' + u); },
});
try { Object.defineProperty(G, 'navigator', { value: { userAgent: 'smoke', webdriver: true, maxTouchPoints: process.env.TOUCH ? 5 : 0, language: 'zh-TW', languages: ['zh-TW'], hardwareConcurrency: 4, clipboard: { writeText: () => Promise.resolve() }, vibrate: noop, mediaDevices: undefined, share: undefined }, configurable: true }); } catch (e) { console.log('navigator', e.message); }
class FakeRenderer {
  constructor() { this.domElement = el('canvas'); this.shadowMap = { enabled: false, type: 0 }; this.info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] }; this._pr = 1; this.capabilities = { getMaxAnisotropy: () => 8, isWebGL2: true, maxTextureSize: 4096 }; }
  setPixelRatio(p) { this._pr = p; } getPixelRatio() { return this._pr; } setSize(w, h) { this.domElement.width = w; this.domElement.height = h; }
  getSize(v) { return v.set(this.domElement.width, this.domElement.height); } render() {} compile() {} compileAsync() { return Promise.resolve(); } setClearColor() {} dispose() {}
  getContext() { return null; } getRenderTarget() { return null; } setRenderTarget() {} clear() {} initTexture() {}
}
G.__FakeRenderer = FakeRenderer;
G.__FakeComposer = class { constructor() { this.passes = []; } addPass(p) { this.passes.push(p); } setPixelRatio() {} setSize() {} render() {} };
process.on('unhandledRejection', e => { errors.push('unhandledRejection: ' + (e && e.stack || e)); });
const origErr = console.error; console.error = (...a) => { errors.push('console.error: ' + a.map(String).join(' ')); };
console.warn = () => {};

const t0 = Date.now();
try {
  await import(pathToFileURL(path.join(work, 'city.mjs')).href);
} catch (e) { errors.push('boot: ' + (e && e.stack || e)); }
console.log('boot', G.__ready === true ? 'ok' : 'NOT READY', (Date.now() - t0) + 'ms');

// 跑幾秒鐘的畫面更新 (每格 1/30 秒)
const secs = Number(process.argv[2] || 3);
let perf = 0; const realNow = performance.now.bind(performance);
const frame = () => { const q = rafQ; rafQ = []; for (const f of q) { try { f(realNow()); } catch (e) { errors.push('frame: ' + (e && e.stack || e)); } } };
for (let n = 0; n < secs * 30 && G.__ready; n++) { frame(); await new Promise(r => setTimeout(r, 2)); }
G.__smoke = { frame, errors, byId, winLs, docLs, store, el };
if (process.env.SMOKE_SCRIPT) { try { await (await import(pathToFileURL(path.resolve(process.env.SMOKE_SCRIPT)).href)).default(G, frame); } catch (e) { errors.push('script: ' + (e && e.stack || e)); } }
console.error = origErr;
console.log(errors.length ? 'ERRORS:\n' + errors.slice(0, 30).join('\n---\n') : 'no errors');
process.exit(errors.length ? 1 : 0);
