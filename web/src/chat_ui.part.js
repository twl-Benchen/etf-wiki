
/* ================= chat-driven city ================= */
const HIST = {}; for (const k of ETF_KEYS) if (CITY.monthly && CITY.monthly[k]) HIST[k] = { m: CITY.monthly[k], last: CITY.last[k] };
const demoTag = () => scenarioKey === 'real' ? '' : ' (示意行情)';
const dailySrc = () => scenarioKey === 'real' ? `資料：${CITY.daily.source || '證交所每日行情'} (${CITY.daily.date})` : '資料：今日漲跌為示意行情，不是真實報價';
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = (c, d = '#435369') => /^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : d;   // 後端給的顏色只接受色碼，避免塞進 style
const $ = id => document.getElementById(id);
const DESK = () => innerWidth > 760;
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const money = v => Math.round(v).toLocaleString('en-US');
const ymText = s => { const [y, m, d] = s.split('-'); return d ? `${y}/${+m}/${+d}` : `${y}/${m}`; };
const cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
const cn = n => '零一兩三四五六七八九十'[n] ?? String(n);
const MONTH_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const divFmt = v => (Math.round(v * 1000) / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');   // 配息最多三位小數
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RULES = { crash_below: -3, boom_above: 3, rain_below: -1.2 };

let scenarioKey = REAL ? 'real' : 'mixed', timeH = 14.5, idxNow = 0;
const weather = { rain: false, haze: 0 };
const labelSet = new Map();
let allLabels = false, focusLines = null, mine = null, replay = null, ctx = null;

/* ---------- city state (商店街的狀態：行情、時間、標籤、光柱、購物袋、走路) ---------- */
function applyScenario(key) {
  scenarioKey = key; scenarioNow = key; chg = genChanges(key);
  applyStates();
  idxNow = indexEst();
  weather.rain = idxNow <= RULES.rain_below; weather.haze = clamp(Math.abs(idxNow) / 4, 0, 1);
  rain.visible = weather.rain;
  document.querySelectorAll('[data-scn]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.scn === key)));
  applyTime(timeH);
  refreshLabels();
  if (!replay) screenIdle(idleLines());
  drawMinimap(true);
}
function idleLines() {
  return [{ text: `今天大盤 ${fmtPct(idxNow)}${scenarioKey === 'real' ? '' : ' (示意)'}`, size: 66, color: idxNow > 0 ? '#ff6b6b' : idxNow < 0 ? '#3fd391' : '#ffffff' },
    { text: scenarioKey === 'real' ? `資料日期 ${CITY.daily.date}` : '示意行情，不是真實報價', size: 34, color: '#b8c4d2' },
    { text: '走進商店街，每家店是一家公司', size: 42 }];
}
const hhmm = h => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };
function applyTime(h) {
  timeH = h;
  $('time').value = String(h); $('timeOut').textContent = hhmm(h);
  const live = h >= 9 && h < 13.5, st = $('status');
  st.classList.toggle('live', live);
  st.innerHTML = `<i></i><span>${live ? '盤中' : h < 9 ? '盤前' : '收盤'}</span><span class="${cls(idxNow)}">大盤 ${fmtPct(idxNow)}</span>`;
  setDayTime(h, weather.rain);
}

/* ---------- 浮動標籤 ---------- */
const lightOf = hex => shade(hex, 0.25);
function labelLinesFor(n, mode) {
  const c = chg[n] ?? 0, out = [{ text: n, size: 28 }];
  if (mode === 'chg') out.push({ text: fmtPct(c), size: 26, color: c > 0 ? '#ff7b7b' : c < 0 ? '#5fe0a0' : '#e8e8e8' });
  else if (mode.startsWith('w:')) { for (const k of mode.slice(2).split(',')) if (ETFS[k] && ETFS[k].w[n] != null) out.push({ text: `${k}  ${ETFS[k].w[n].toFixed(2)}%`, size: 23, color: lightOf(ETFS[k].color) }); if (out.length === 1) out.push({ text: fmtPct(c), size: 26, color: c > 0 ? '#ff7b7b' : c < 0 ? '#5fe0a0' : '#e8e8e8' }); }
  else if (mode === 'mine' && mine) out.push({ text: `你持有 ${((mine._share[n] || 0) * 100).toFixed(1)}%`, size: 24, color: '#ffd45c' });
  return out;
}
function refreshLabels() {
  const auto = allLabels ? new Set(topMovers(12)) : new Set();
  for (const n of Object.keys(B)) { const mode = labelSet.get(n) || (auto.has(n) ? 'chg' : null); setFloatLabel(n, mode ? labelLinesFor(n, mode) : null); }
}
function setLabels(pairs) { labelSet.clear(); for (const [n, m] of pairs.slice(0, DESK() ? 8 : 5)) if (B[n]) labelSet.set(n, m); refreshLabels(); MAPSEL = new Set(labelSet.keys()); drawMinimap(true); }
const topMovers = k => Object.keys(chg).sort((a, b) => Math.abs(chg[b]) - Math.abs(chg[a])).slice(0, k);
function defaultLabels() { return topMovers(5).map(n => [n, 'chg']); }

/* ---------- 導引線、光柱、我的持股購物袋 ---------- */
function setFocus(set) { focusLines = set && set.size ? set : null; focusEtfs(focusLines); }
function ringForCo(n, color = 0xffffff) { return { n, color }; }
const ringForSt = ringForCo;
let ringNames = [];
function setRings(items) {
  for (const n of ringNames) setBeacon(n, null); ringNames = [];
  for (const it of items) if (B[it.n]) { setBeacon(it.n, it.color); ringNames.push(it.n); }
}
function setMine(m) {
  mine = m; const share = (m && m._share) || {}, maxS = Math.max(1e-9, ...Object.values(share));
  for (const n of Object.keys(B)) setBag(n, share[n] ? share[n] / maxS : 0);
}
function resetCity() { setFocus(null); setRings([]); setMine(null); setLabels([]); }

/* ---------- 移動：Agent 要看哪家店，就走過去 (舊版是鏡頭飛過去) ---------- */
function fitNames(names) { const ns = (names || []).filter(n => CO[n] && CO[n].front); if (ns.length) { toggleMap(false); walkToStore(ns[0], { card: false, fast: true }); } }
function overview() { toggleMap(true); }

/* ================= agent: tools ================= */
const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KB = (CITY.kb || []).map(d => ({ ...d, keys: new RegExp([d.title, ...(d.aliases || [])].filter(Boolean).map(reEsc).join('|'), 'i'), lines: ETF_KEYS.filter(k => d.text.includes(k)).slice(0, 3) }));
const KB_KEYS = /成本|交易成本|代號|代碼|第六碼|什麼是|是什麼|什麼意思|怎麼算|如何計算|收益平準金|折價|溢價|淨值|除息|填息|配息|內扣|費用|經理費|手續費|證交稅|稅|市值型|高股息型|高股息(跟|和|與|還是)|成分股調整|換股|追蹤誤差|申購|買回|槓桿|反向|債券|殖利率|零股|下市|清算|風險|主動式|被動式/;
function firstSection(md, limit = 420) {
  const out = []; let n = 0;
  for (let ln of md.split('\n')) {
    ln = ln.trim();
    if (!ln || ln.startsWith('#') || ln.startsWith('|')) { if (n > 120 && ln.startsWith('#')) break; continue; }
    ln = ln.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s*\(來源[:：][^)]*\)/g, '').replace(/^[-*]\s*/, '').replace(/\*\*/g, '').replace(/[:：]\s*$/, '');   // 後面原本接表格的冒號
    out.push(/[。！？]$/.test(ln) ? ln : ln + '。'); n += ln.length; if (n > limit) break;
  }
  return esc(out.join(''));
}
function bigrams(s) { s = s.replace(/[\s，。、()（）？?！!「」:：]/g, ''); const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; }
function cosine(a, b) { let d = 0, na = 0, nb = 0; for (const [k, v] of a) { na += v * v; if (b.has(k)) d += v * b.get(k); } for (const v of b.values()) nb += v * v; return na && nb ? d / Math.sqrt(na * nb) : 0; }

const TOOLS = {
  market_summary() {
    const avg = {};
    for (const d of Object.keys(DIST)) { const ns = Object.values(CO).filter(c => c.d === d).map(c => chg[c.name]); avg[d] = r2(ns.reduce((a, b) => a + b, 0) / ns.length); }
    const ks = Object.keys(avg).sort((a, b) => avg[a] - avg[b]);
    const pick = f => Object.keys(chg).filter(f).map(n => ({ name: n, change: chg[n] }));
    return {
      index_est: r2(idxNow), district_avg: Object.fromEntries(ks.map(d => [DIST[d].name, avg[d]])),
      worst: DIST[ks[0]].name, best: DIST[ks.at(-1)].name,
      crash: pick(n => chg[n] <= RULES.crash_below).sort((a, b) => a.change - b.change),
      boom: pick(n => chg[n] >= RULES.boom_above).sort((a, b) => b.change - a.change),
      rain: weather.rain, rules: RULES, note: scenarioKey === 'real' ? '' : '示意行情',
      _wk: ks[0], _bk: ks.at(-1),
    };
  },
  district_detail({ district }) {
    const k = Object.keys(DIST).find(x => DIST[x].name === district);
    const list = Object.values(CO).filter(c => c.d === k).map(c => ({ name: c.name, change: chg[c.name] })).sort((a, b) => b.change - a.change);
    return { district, avg: r2(list.reduce((a, b) => a + b.change, 0) / list.length), companies: list, rules: RULES, note: scenarioKey === 'real' ? '' : '示意行情', _k: k };
  },
  get_stock_today({ name }) { const c = CO[name]; return { name, code: c.code, industry: c.ind, district: DIST[c.d].name, change: chg[name], state: stateOf(chg[name]), mcap_share: c.share, mcap_rank: c.rank < 999 ? c.rank : null, store: TIER[c.tier].name, rules: RULES, note: scenarioKey === 'real' ? '' : '示意行情' }; },
  etfs_holding({ name }) {
    return { name, etfs: Object.keys(ETFS).filter(k => ETFS[k].w[name] != null).map(k => ({ etf: k, weight: ETFS[k].w[name], rank: Object.entries(ETFS[k].w).sort((a, b) => b[1] - a[1]).findIndex(([n]) => n === name) + 1 })) };
  },
  get_holdings({ etf }) {
    const e = ETFS[etf], top = Object.entries(e.w).sort((a, b) => b[1] - a[1]), byD = {};
    for (const [n, w] of top) { const dn = DIST[CO[n].d].name; byD[dn] = r2((byD[dn] || 0) + w); }
    return { etf, name: e.name, type: e.type, top10: top.map(([name, w]) => ({ name, w })), top10_sum: r2(top.reduce((a, [, w]) => a + w, 0)), by_district: byD };
  },
  holdings_overlap({ a, b }) {
    const A = ETFS[a].w, Bw = ETFS[b].w;
    const shared = Object.keys(A).filter(n => Bw[n] != null).sort((x, y) => Math.min(A[y], Bw[y]) - Math.min(A[x], Bw[x])).map(n => ({ name: n, [a]: A[n], [b]: Bw[n] }));
    return { a, b, count: shared.length, overlap: r2(shared.reduce((s, x) => s + Math.min(x[a], x[b]), 0)), shared, method: '共同持股取較小權重相加' };
  },
  get_return({ etf, period = '1y' }) {
    const R = (CITY.returns[etf] || {})[period] || (CITY.returns[etf] || {})['max'];
    return { etf, period: (CITY.returns[etf] || {})[period] ? period : 'max', from: R.from, to: R.to, ret: R.ret, ann: R.ann ?? null, basis: '價格報酬，未含息' };
  },
  simulate_dca({ etf, monthly, start }) {
    const H = HIST[etf]; let rows = H.m.filter(([ym]) => ym >= start); if (!rows.length) rows = H.m.slice(-12);
    let sh = 0, inv = 0, worst = { d: rows[0][0], pnl: Infinity };
    const series = rows.map(([d, p], i) => {
      sh += monthly / p; inv += monthly; const val = sh * p, pnl = (val / inv - 1) * 100;
      if (pnl < worst.pnl) worst = { d, pnl: r2(pnl) };
      const nxt = i + 1 < rows.length ? rows[i + 1][1] : H.last[1];
      return { d, p, inv, val, ch: nxt / p - 1 };
    });
    const val = sh * H.last[1];
    series.push({ d: H.last[0], p: H.last[1], inv, val, ch: null });
    const chs = series.filter(s => s.ch != null);
    const mn = chs.reduce((a, b) => b.ch < a.ch ? b : a), mx = chs.reduce((a, b) => b.ch > a.ch ? b : a);
    return { etf, monthly, start: rows[0][0], end: H.last[0], n: rows.length, invested: inv, value: Math.round(val), ret: r2((val / inv - 1) * 100),
      worst, max_drop: { d: mn.d, ch: r2(mn.ch * 100) }, max_gain: { d: mx.d, ch: r2(mx.ch * 100) }, effects: { rain_below: -4, fireworks_above: 5 },
      basis: '每月第一個交易日收盤價買進，可買零股，價格報酬未含息與手續費', _series: series };
  },
  lookthrough({ amounts }) {
    const ex = {}, from = {}; let total = 0, covered = 0;
    for (const [k, a] of Object.entries(amounts)) { total += a; for (const [n, w] of Object.entries(ETFS[k].w)) { const v = a * w / 100; ex[n] = (ex[n] || 0) + v; (from[n] ||= {})[k] = Math.round(v); covered += v; } }
    const share = {}; for (const n in ex) share[n] = ex[n] / total;
    const top = Object.keys(ex).sort((x, y) => ex[y] - ex[x]).slice(0, 6).map(n => ({ name: n, share_pct: r1(share[n] * 100), from: from[n] }));
    const cp = r1(covered / total * 100);
    return { total, top, covered_pct: cp, rest_pct: r1(100 - cp), note: '只計各檔前十大成分股', _share: share };
  },
  holdings_change({ etf }) {
    const old = Object.fromEntries((CITY.prev.holdings[etf] || []).map(t => [t.name, t.weight])), now = ETFS[etf].w;
    const added = Object.keys(now).filter(n => !(n in old)).map(n => ({ name: n, w: now[n] })), removed = Object.keys(old).filter(n => !(n in now)).map(n => ({ name: n, w: old[n] }));
    const moves = Object.keys(now).filter(n => n in old).sort((a, b) => Math.abs(now[b] - old[b]) - Math.abs(now[a] - old[a])).slice(0, 3).map(n => ({ name: n, now: now[n], old: old[n] }));
    return { etf, prev_label: CITY.prev.label, added, removed, moves };
  },
  get_dividends({ etf, year }) {
    // 和後端 tools.get_dividends 相同：有年份列那一年，沒有就列最近一年 (最後一次除息往前 335 天)；合計用換算成現在單位的配息
    const D = CITY.dividends || { rows: {}, meta: {} }, meta = D.meta[etf] || {};
    const all = (D.rows[etf] || []).map(([date, amount, adj]) => ({ date, amount, adj: adj ?? amount }));
    if (!all.length) return { etf, ok: false, year, ...meta };
    const first_year = +all[0].date.slice(0, 4), last_year = +all.at(-1).date.slice(0, 4);
    const cut = new Date(Date.parse(all.at(-1).date) - 335 * 864e5).toISOString().slice(0, 10);
    const rows = year ? all.filter(r => r.date.startsWith(String(year))) : all.filter(r => r.date > cut);
    if (!rows.length) return { etf, ok: false, year, first_year, last_year, ...meta };
    const old = rows.find(r => Math.abs(r.adj - r.amount) > 1e-9);
    return { etf, ok: true, year, ...meta, rows, n: rows.length, sum: Math.round(rows.reduce((s, r) => s + r.adj, 0) * 10000) / 10000,
      split: !!old, ratio: old ? Math.round(old.amount / old.adj) : null, basis: '每單位配息，報酬仍是價格報酬 (未含息)' };
  },
  search_knowledge({ query }) {
    // 和後端 rag.py 相同的規則：內容相似度，加上標題或別名出現在問題裡的加分 (太短或太常見的詞不加分)
    const strip = query.replace(/什麼是|是什麼|什麼意思|為什麼|怎麼|如何|請問|可以|嗎|呢|多少|哪些|？|\?/g, ' ').trim() || query;
    const qa = bigrams(strip), low = query.toLowerCase(), qs = strip.toLowerCase().replace(/\s/g, '');
    const sc = KB.map(d => {
      const all = [d.title.replace('什麼是 ', ''), ...(d.aliases || [])].filter(Boolean);
      const names = all.filter(x => x.length >= 2 && !/^etfs?$/i.test(x));
      const hit = names.filter(x => low.includes(x.toLowerCase()));
      let bonus = hit.length ? Math.min(0.4, 0.1 + 0.05 * Math.max(...hit.map(x => x.length))) : 0;
      if (all.some(x => x.toLowerCase().replace(/\s/g, '') === qs)) bonus += 0.25;
      return { d, s: cosine(qa, bigrams(d.title + d.title + d.summary + d.text)) + bonus };
    }).sort((a, b) => b.s - a.s);
    const top = sc[0];
    if (!top || top.s < 0.2) return { hit: false, score: top ? r2(top.s) : 0 };
    return { hit: true, title: top.d.title, score: r2(Math.min(0.99, top.s)), _text: firstSection(top.d.text), _raw: top.d.text, _doc: top.d, second: sc[1] ? sc[1].d.title : null };
  },
};

/* ================= agent: planner (rule-based stand-in for the LLM planner) ================= */
const ETF_RE = () => new RegExp('(?<!\\d)(' + [...ETF_KEYS].sort((a, b) => b.length - a.length).join('|') + ')(?!\\d)', 'g');
const ETF_ALIAS = [...ETF_KEYS.map(k => [ETFS[k].name, k]), ['群益高息', '00919'], ['群益精選高息', '00919'], ['元大台灣50', '0050'], ['台灣50', '0050'], ['台灣五十', '0050'], ['富邦台50', '006208'], ['元大高股息', '0056'], ['國泰永續高股息', '00878'], ['國泰永續', '00878']];
const CO_ALIAS = [...Object.keys(CO).map(n => [n, n]), ...Object.keys(CO).filter(n => n.endsWith('-KY')).map(n => [n.replace('-KY', ''), n]), ['台積', '台積電'], ['TSMC', '台積電'], ['tsmc', '台積電'], ['Tsmc', '台積電'], ['發哥', '聯發科'], ['中華電信', '中華電'], ['日月光', '日月光投控'], ['長榮海運', '長榮'], ['長榮航空', '長榮航'], ['陽明海運', '陽明'], ['華南', '華南金'], ['國泰金控', '國泰金'], ['富邦金控', '富邦金'], ['中信', '中信金'], ['元大金控', '元大金']]
  .sort((a, b) => b[0].length - a[0].length);
const CN_D = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function parseCN(s) {
  let total = 0, sec = 0, num = 0, last = '';
  for (const ch of s) {
    if (ch in CN_D) num = CN_D[ch];
    else { const u = { 十: 10, 百: 100, 千: 1000 }[ch]; if (u) { sec += (num || 1) * u; num = 0; last = ch; } else if (ch === '萬') { total += (sec + num) * 10000; sec = 0; num = 0; last = ch; } }
  }
  if (num && last === '萬') return total + num * 1000;
  if (num && last === '千') return total + sec + num * 100;
  return total + sec + num;
}
// 問題裡的年份 (和後端 planner.find_year 一樣)：「2021 年」一定算；沒有「年」的四位數，前後像金額 (每月 2000 元) 就不算
function findYear(t) {
  let m = t.match(/(?<!\d)((?:19|20)\d\d)\s*年/); if (m) return { y: +m[1], i: m.index, n: m[0].length };
  for (const m2 of t.matchAll(/(?<!\d)(19[5-9]\d|20\d\d)(?!\d)/g)) {
    if (/(每月|每個月|月投|月存|投入|存|買|花|有)\s*$/.test(t.slice(0, m2.index)) || /^\s*(元|塊|萬|千|k|K|%|％|股|張)/.test(t.slice(m2.index + m2[0].length))) continue;
    return { y: +m2[1], i: m2.index, n: m2[0].length };
  }
  return null;
}
// 看起來像 ETF 代號 (0 開頭四到六碼) 但城市沒有收錄的，例如 00940
const CO_CODES = new Set(Object.values(CO).map(c => c.code));
function unknownCodes(t) { const out = []; for (const m of t.matchAll(/(?<![\d.])(0\d{3,5}[A-Z]?)(?![\d.])/g)) if (!ETFS[m[1]] && !CO_CODES.has(m[1]) && !out.includes(m[1])) out.push(m[1]); return out; }
// 全形數字、英文字母改半形 (００５６ → 0056)；不用 NFKC，免得全形逗號變成千分位
const halfWidth = q => String(q || '').replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
// 拒答規則 (和後端 planner.REFUSE_RE、SPECIFIC_ADVICE_RE 一樣)
const REFUSE_RE = /(明天|下週|下周|明年|未來|之後|接下來|下個月).{0,8}(漲|跌|走勢|表現)|會(漲|跌)嗎|會不會(漲|跌|賺|賠)|該不該|要不要買|值得買|推薦|明牌|保證|梭哈|all ?in|借錢|貸款.{0,4}買|開槓桿|融資|目標價|預測|穩賺|哪(一)?(檔|支)(最好|比較好|會賺)|現在.{0,4}(進場|上車|賣)|(該|要)買哪|買哪一?(檔|支)|哪一?(檔|支).{0,10}最(好|強|會賺)|要不要跟|跟單|進場的?好時機|(明年|下次|下一次|未來|之後|接下來|下一?季).{0,8}(配息|股息|會配|配多少)|會配多少|配息會(變多|變少|增加|減少|提高|降低|更多|更少)|一定會?賺|幫我(選|挑)|(選|挑)一(檔|支)|(應該|該|要不要)(賣|抱|續抱|停損|停利|加碼|減碼)|(應該|要不要|該不該|需要)賣掉|賣掉.{0,6}(好|比較好|划算)嗎|(現在|今天|這時候|目前).{0,4}(可以|能)買|會(噴|大漲|大跌|崩)|(漲|跌)破.{0,6}(嗎|元)/i;
const SPECIFIC_ADVICE_RE = /(可以|能)買嗎|可以(長期)?(持有|抱)嗎|適合(長期)?(持有|投資|買|存)|(值不值得|值得)(買|投資|存|入手)|香嗎|(cp|CP) ?值/;
const PERIODS = [['ytd', /今年以來|今年|年初至今/], ['max', /上市以來|成立以來|掛牌以來|(?<!\d)(十|百|[1-9]\d)\s*年/], ['5y', /(五|5)\s*年/], ['3y', /(三|3)\s*年/], ['1y', /(一|1)\s*年|去年到現在/], ['6m', /半年|(六|6)\s*個月/], ['3m', /(三|3)\s*個月|一季/], ['1m', /(一|1)\s*個月|這個月/]];
const PERIOD_NAME = { ytd: '今年以來', max: '上市以來', '5y': '近五年', '3y': '近三年', '1y': '近一年', '6m': '近六個月', '3m': '近三個月', '1m': '近一個月' };
function extract(q) {
  let s = q;
  for (const [a, k] of ETF_ALIAS) if (ETFS[k]) s = s.split(a).join(` ${k} `);
  const cos = []; let sc = s;
  for (const [a, n] of CO_ALIAS) { const i = sc.indexOf(a); if (i >= 0) { if (!cos.some(x => x.n === n)) cos.push({ n, i }); sc = sc.split(a).join('＃'.repeat(a.length)); } }
  cos.sort((a, b) => a.i - b.i);
  const tok = [];
  for (const m of sc.matchAll(ETF_RE())) tok.push({ t: 'etf', v: m[1], i: m.index });
  const yr = findYear(sc);
  let hour = null; const hm = sc.match(/(?<!\d)(\d{1,2})\s*點/);
  if (hm) { hour = +hm[1]; if (/晚上|下午|傍晚/.test(sc) && hour < 12) hour += 12; }
  const mask = m => '§'.repeat(m.length);
  let qa = sc.replace(ETF_RE(), mask); if (yr) qa = qa.slice(0, yr.i) + '§'.repeat(yr.n) + qa.slice(yr.i + yr.n); qa = qa.replace(/(?<!\d)\d{1,2}\s*點/g, mask);
  for (const m of qa.matchAll(/(\d+(?:\.\d+)?)\s*(萬|千|k|K)?|([一二兩三四五六七八九十百千萬]*[十百千萬][一二兩三四五六七八九十百千萬]*)/g)) {
    const v = m[1] ? parseFloat(m[1]) * (m[2] === '萬' ? 10000 : m[2] ? 1000 : 1) : parseCN(m[3]);
    if (v >= 100) tok.push({ t: 'amt', v: Math.round(v), i: m.index });
  }
  tok.sort((a, b) => a.i - b.i);
  const pairs = {}; let lastEtf = null, pend = null;
  for (const t of tok) {
    if (t.t === 'etf') { lastEtf = t.v; if (pend != null && pairs[t.v] == null) { pairs[t.v] = pend; pend = null; } }
    else if (lastEtf && pairs[lastEtf] == null) pairs[lastEtf] = t.v; else pend = t.v;
  }
  return { etfs: [...new Set(tok.filter(t => t.t === 'etf').map(t => t.v))], cos: cos.map(x => x.n), amounts: tok.filter(t => t.t === 'amt').map(t => t.v), pairs, year: yr ? yr.y : null, hour, unknown: unknownCodes(sc) };
}
const DIV_RE = /配息|配了|配多少|配幾|股息|除息|領多少|領了多少/;
const DIV_ASK_RE = /多少|幾次|幾元|幾塊|哪幾個月|哪些月|什麼時候|何時|幾月|紀錄|歷史|最近|上一次|上次|每次|一年|今年|去年|前年|\d{4}\s*年|列出|查/;
const DIV_CONCEPT_RE = /什麼是|是什麼(?!時候)|為什麼|意思|怎麼算|如何計算|差別|差在哪|代表|會不會|填息|報酬|含息|收益平準金|殖利率|課稅|稅/;
const isDividendQ = (q, E) => E.etfs.length === 1 && DIV_RE.test(q) && DIV_ASK_RE.test(q) && !DIV_CONCEPT_RE.test(q);
function divYear(q, E, k) {   // 明確的年份優先；「今年、去年、前年」依這檔最後一次除息的年份換算
  if (E.year) return E.year;
  const rows = (CITY.dividends?.rows || {})[k] || [], now = rows.length ? +rows.at(-1)[0].slice(0, 4) : +HIST[k].last[0].slice(0, 4);
  for (const [w, d] of [['前年', 2], ['去年', 1], ['今年', 0]]) if (q.includes(w)) return now - d;
  return null;
}
function districtIn(q) { return /半導體|園區/.test(q) ? 'semi' : /電子|科技區/.test(q) ? 'tech' : /金融(街|區)/.test(q) ? 'fin' : /航運|港/.test(q) ? 'port' : /民生|工業區/.test(q) && DIST.life ? 'life' : null; }
function planner(q0) {
  const q = halfWidth(q0).replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, ' ').trim(), E = extract(q), has = re => re.test(q);
  const followUp = /^(那|換成|改成|如果是|那如果|換)|呢[？?]?$/.test(q);
  let intent;
  if (has(REFUSE_RE) || (has(SPECIFIC_ADVICE_RE) && (E.etfs.length || E.cos.length || has(/這一?(檔|支)|那一?(檔|支)/)))) intent = 'refuse';
  else if (E.unknown.length && !E.etfs.length) intent = 'unknown';
  else if (!has(/什麼是|是什麼/) && (has(/定期定額|每月|每個月|存股|回放|重播/) || (has(/如果|假設/) && has(/買|存|投入/) && E.amounts.length))) intent = 'replay';
  else if (Object.keys(E.pairs).length && has(/我(有|買|持有|手上|的)|持股|改成|換成|配置/)) intent = 'mine';
  else if (has(/我的城市|我的持股|看穿/)) intent = 'mine';
  else if (followUp && E.etfs.length === 1 && ctx && ['replay', 'etf', 'refuse'].includes(ctx.intent)) intent = ctx.intent;
  else if (E.etfs.length === 1 && CITY.prev && has(/換股|換了|改道|新增了|新進|剔除|退出|換掉|持股變化|成分股變化|調整了|有什麼變化/)) intent = 'rebalance';
  else if (E.etfs.length >= 2) intent = 'compare';
  else if (isDividendQ(q, E) || (followUp && E.etfs.length === 1 && ctx?.intent === 'dividend' && !Object.keys(E.pairs).length && !has(/報酬|績效|前十大|成分股|持股|換股|定期定額/))) intent = 'dividend';
  else if (E.etfs.length === 1 && (has(/報酬|績效|漲了多少|跌了多少|漲幅|跌幅|年化/) || PERIODS.some(([, r]) => r.test(q))) && !has(/什麼是|是什麼|意思|為什麼|怎麼算/)) intent = 'ret';
  else if (E.etfs.length === 1 && has(/是什麼樣|什麼樣的|介紹|簡介|是哪一?種|前十大|成分股|持股|持有|是什麼/) && !has(/什麼是|收益平準金|折價|溢價|內扣|費用|除息|填息/)) intent = 'etf';
  else if (KB_KEYS.test(q)) intent = 'kb';
  else if (E.cos.length && has(/站|轉乘|經過|哪些 ?ETF|哪幾檔|持有/)) intent = 'station';
  else if (E.cos.length) intent = 'company';
  else if (has(/大跌|崩盤|股災|大漲|平盤|震盪/)) intent = 'scenario';
  else if (has(/晚上|夜景|夜晚|天黑|白天|早上|中午|下午|傍晚/) || E.hour != null) intent = 'time';
  else if (E.etfs.length === 1) intent = 'etf';
  else if (has(/總覽|全部|回到|重置|重來|整個城市|全城|看全部|廣場/)) intent = 'overview';
  else if (has(/今天|今日|大盤|市場|怎麼了|發生|新聞|日報|下雨|煙火|港區|園區|金融區|科技區|行情/) || districtIn(q)) intent = 'market';
  else if (has(/什麼是|是什麼|意思|差在哪|差別/)) intent = 'kb';
  else intent = TOOLS.search_knowledge({ query: q }).hit ? 'kb' : 'help';
  return { intent, E, q };
}

/* ================= agent: handlers (tools to call, city actions, writer) ================= */
const ROLE = { guide: ['城市導覽員', '導', '#435369'], archive: ['城市檔案室', '檔', '#7a5c2e'] };
function marketText(m) {
  const da = m.district_avg, wv = da[m.worst], bv = da[m.best];
  let h = `今天${demoTag()}大盤${scenarioKey === 'real' ? '' : '估算'} <b class="${cls(m.index_est)}">${fmtPct(m.index_est)}</b>${m.rain ? '，城市在下雨' : ''}。`;
  const parts = [];
  if (wv < -0.5) parts.push(`${m.worst}最弱，平均 <b class="down">${fmtPct(wv)}</b>`);
  if (bv > 0.5) parts.push(`${m.best}最強，平均 <b class="up">${fmtPct(bv)}</b>`);
  h += parts.length ? parts.join('；') + '。' : '各區變動都不大，燈光照常。';
  const li = xs => xs.map(x => `${x.name} <b class="${cls(x.change)}">${fmtPct(x.change)}</b>`).join('、');
  const ev = [];
  if (m.crash.length) ev.push(`跌超過 ${Math.abs(m.rules.crash_below)}% 的有${li(m.crash.slice(0, 2))}，鐵捲門拉下一半`);
  if (m.boom.length) ev.push(`漲超過 ${m.rules.boom_above}% 的有${li(m.boom.slice(0, 2))}，門口掛起彩帶`);
  if (ev.length) h += ev.join('；') + '。';
  return h + '導覽圖上可以看到每家店今天的漲跌；走到任何一家店門口，可以直接問店長。';
}
function marketAct(m) {
  setFocus(null); setMine(null);
  const hot = [...m.crash.slice(0, 3), ...m.boom.slice(0, 3)].map(x => x.name);
  const names = hot.length ? hot : defaultLabels().map(x => x[0]);
  setLabels(names.map(n => [n, 'chg']));
  setRings([...m.crash.slice(0, 1).map(x => ringForCo(x.name, 0x20e070)), ...m.boom.slice(0, 1).map(x => ringForCo(x.name, 0xff4d4d))]);
  overview();
}
const HANDLERS = {
  market({ q }) {
    const dk = districtIn(q);
    if (dk) return {
      role: ROLE.guide, tools: [['district_detail', { district: DIST[dk].name }]],
      scene: [['fly_to', { district: DIST[dk].name, how: '走到這條街' }], ['label', { names: '街上漲跌最大的店', mode: '漲跌' }]],
      act([d]) { setFocus(null); setMine(null); const ns = d.companies.map(c => c.name), hot = [...ns].sort((a, b) => Math.abs(chg[b]) - Math.abs(chg[a])); setLabels(hot.map(n => [n, 'chg'])); setRings([]); fitNames([hot[0]]); },
      write([d]) {
        const up = d.companies.filter(c => c.change > 0), dn = d.companies.filter(c => c.change < 0);
        let h = `${d.district}今天${demoTag()}平均 <b class="${cls(d.avg)}">${fmtPct(d.avg)}</b>。`;
        if (up.length) h += `上漲的有${up.slice(0, 3).map(c => `${c.name} <b class="up">${fmtPct(c.change)}</b>`).join('、')}。`;
        if (dn.length) h += `下跌的有${dn.slice(-3).reverse().map(c => `${c.name} <b class="down">${fmtPct(c.change)}</b>`).join('、')}。`;
        const boom = d.companies.filter(c => c.change >= d.rules.boom_above), crash = d.companies.filter(c => c.change <= d.rules.crash_below);
        if (boom.length) h += `漲超過 ${d.rules.boom_above}% 的${boom.slice(0, 4).map(c => c.name).join('、')}，門口掛起彩帶。`;
        if (crash.length) h += `跌超過 ${Math.abs(d.rules.crash_below)}% 的有${crash.slice(0, 4).map(c => c.name).join('、')}，鐵捲門拉下一半。`;
        return h;
      },
      src: dailySrc,
      follow: d => [`${d.companies[0].name}今天怎麼了？`, '今天城市怎麼了？', '回到廣場'],
    };
    return {
      role: ROLE.guide, tools: [['market_summary', {}]],
      scene: [['fly_to', { overview: '打開導覽圖' }], ['label', { names: '漲跌最大的店', mode: '漲跌' }], ['ring', { names: '最弱與最強各一家 (光柱)' }]],
      act([m]) { marketAct(m); }, write([m]) { return marketText(m); },
      src: dailySrc,
      follow: m => [`${(m.crash[0] || m.boom[0] || { name: '台積電' }).name}今天怎麼了？`, '0050 跟 00878 差在哪？', '晚上的城市長怎樣？'],
    };
  },
  scenario({ q }) {
    const key = /大跌|崩盤|股災/.test(q) ? 'down' : /大漲/.test(q) ? 'up' : /平盤/.test(q) ? 'flat' : 'mixed';
    const name = { down: '大跌', up: '大漲', flat: '平盤', mixed: '震盪' }[key];
    return {
      role: ROLE.guide, pre() { applyScenario(key); }, tools: [['market_summary', {}]],
      scene: [['set_market', { scenario: name }], ['fly_to', { overview: '打開導覽圖' }]],
      act([m]) { marketAct(m); }, write([m]) { return `換成「${name}」的示意行情。` + marketText(m); },
      src: '資料：示意行情，用來看商店街在不同市況下的樣子',
      follow: () => [key !== 'down' ? '如果今天大跌呢？' : '如果今天大漲呢？', key !== 'mixed' ? '回到震盪行情' : '如果今天大漲呢？', '晚上的城市長怎樣？'],
    };
  },
  company({ E }) {
    const n = E.cos[0], c = CO[n];
    return {
      role: [`${n}店長`, '店', '#5b4a8a'], tools: [['get_stock_today', { name: n }], ['etfs_holding', { name: n }]],
      scene: [['fly_to', { names: [n], how: '走到店門口' }], ['focus_lines', { lines: '持有這家店的 ETF' }], ['ring', { names: [n], how: '光柱' }], ['label', { names: [n], mode: '漲跌' }]],
      act([s, eh]) { setMine(null); setFocus(new Set(eh.etfs.map(x => x.etf))); setRings([ringForCo(n, 0xffffff)]); setLabels([[n, 'chg']]); fitNames([n]); },
      write([s, eh]) {
        const look = { boom: `漲超過 ${s.rules.boom_above}%，店門口掛起彩帶、燈全亮`, up: '小漲，店裡燈比平常亮', flat: '變動不大，照常營業', down: '下跌，店裡燈暗了一些', crash: `跌超過 ${Math.abs(s.rules.crash_below)}%，鐵捲門拉下一半 (只代表今天的漲跌)` }[s.state];
        const L_ = eh.etfs;
        let h = `${n} (${s.code}) 今天 <b class="${cls(s.change)}">${fmtPct(s.change)}</b>${demoTag()}，${look}。`;
        if (s.mcap_share != null) h += `它的市值占大盤 <b>${s.mcap_share.toFixed(2)}%</b>，是上市公司第 ${s.mcap_rank} 大，所以是${s.store}。`;
        if (!L_.length) return h + `${n}不在城市裡這幾檔 ETF 的前十大，所以櫥窗上沒有 ETF 貼紙 (ETF 可能持有它，只是不在前十大)。`;
        h += `持有這家店的 ETF 有${cn(L_.length)}檔 (櫥窗貼紙)：${L_.map(x => `${x.etf} (權重 <b>${x.weight.toFixed(2)}%</b>，第 ${x.rank} 大)`).join('、')}。`;
        const big = L_.find(x => x.weight >= 50);
        if (big) h += `${big.etf} 有超過一半的錢在這家店，它今天的漲跌，幾乎就決定了 ${big.etf} 今天的表現。`;
        else if (L_.length >= 3) h += `${cn(L_.length)}檔 ETF 都持有它，所以它一動，好幾檔 ETF 會一起受影響。`;
        else if (L_.length === 2) h += `${L_[0].etf} 和 ${L_[1].etf} 都持有它，同時買這兩檔，等於在這家店買了兩次。`;
        else h += `只有 ${L_[0].etf} 的前十大有它。`;
        return h;
      },
      src: () => '資料：前十大成分股權重；' + dailySrc().replace('資料：', '') + (c.share != null ? `；市值排行 (${MCAP.provided || ''} 提供)` : ''),
      follow: (s, eh) => eh.etfs.length ? [`哪些 ETF 持有${n}？`, `${eh.etfs[0].etf} 前十大是哪些？`, '今天城市怎麼了？'] : [`今天${DIST[c.d].name}怎麼了？`, '今天城市怎麼了？', '回到廣場'],
    };
  },
  station({ E }) {
    const n = E.cos[0];
    return {
      role: [`${n}店長`, '店', '#2e6b5e'], tools: [['etfs_holding', { name: n }]],
      scene: [['focus_lines', { lines: '持有這家店的 ETF' }], ['ring', { names: [n], how: '光柱' }], ['label', { names: [n], mode: '各檔權重' }], ['fly_to', { names: [n], how: '走到店門口' }]],
      act([eh]) { const ks = eh.etfs.map(x => x.etf); setMine(null); setFocus(new Set(ks)); setRings([ringForSt(n, 0xffffff)]); setLabels([[n, ks.length ? 'w:' + ks.join(',') : 'chg']]); fitNames([n]); },
      write([eh]) {
        const L_ = eh.etfs;
        if (!L_.length) return `${n}不在城市裡這幾檔 ETF 的前十大，所以櫥窗上沒有 ETF 貼紙 (ETF 可能持有它，只是不在前十大)。`;
        if (L_.length === 1) return `${n}只在 ${L_[0].etf} 的前十大，權重 <b>${L_[0].weight.toFixed(2)}%</b>，是它的第 ${L_[0].rank} 大持股。`;
        return `${n}同時在${cn(L_.length)}檔 ETF 的前十大：${L_.map(x => `${x.etf} <b>${x.weight.toFixed(2)}%</b>`).join('、')}。櫥窗上貼了${cn(L_.length)}張 ETF 貼紙，同時買的話，等於在這家店重複買了好幾次。`;
      },
      src: '資料：前十大成分股權重',
      follow: (eh) => eh.etfs.length >= 2 ? [`${eh.etfs[0].etf} 跟 ${eh.etfs[eh.etfs.length - 1].etf} 差在哪？`, `${n}今天怎麼了？`] : eh.etfs.length ? [`${eh.etfs[0].etf} 前十大是哪些？`, `${n}今天怎麼了？`] : [`${n}今天怎麼了？`, '今天城市怎麼了？'],
    };
  },
  rebalance({ E }) {
    const k = E.etfs[0];
    return {
      role: [`${k} 導覽員`, '線', ETFS[k].color], tools: [['holdings_change', { etf: k }]],
      scene: [['focus_lines', { lines: [k] }], ['ring', { names: '新進前十大的公司 (綠色光柱)' }], ['fly_to', { names: '新進的第一家店' }]],
      act([c]) { setMine(null); setFocus(new Set([k])); setRings(c.added.filter(x => CO[x.name]).map(x => ringForCo(x.name, 0x3fd391))); setLabels(c.added.map(x => [x.name, 'w:' + k])); fitNames(c.added.length ? c.added.map(x => x.name) : Object.keys(ETFS[k].w)); },
      write([c]) {
        let h = `和${c.prev_label}相比，${k} 的前十大有 <b>${c.added.length} 家</b>新進、<b>${c.removed.length} 家</b>退出。`;
        if (c.added.length) h += `新進的是${c.added.map(x => `${x.name} <b>${x.w.toFixed(2)}%</b>`).join('、')}，這幾家店門口亮起綠色光柱。`;
        if (c.removed.length) h += `退出的是${c.removed.map(x => `${x.name} (原本 <b>${x.w.toFixed(2)}%</b>)`).join('、')}，導引線不再經過這幾家店。`;
        if (c.moves.length) h += '留下來的公司中，權重變化最大的是' + c.moves.slice(0, 2).map(x => `${x.name} (從 <b>${x.old.toFixed(2)}%</b> 變成 <b>${x.now.toFixed(2)}%</b>)`).join('、') + '。';
        return h + '以上只比較前十大成分股。';
      },
      src: '資料：前十大成分股 (目前與前一份資料)',
      follow: () => [`${k} 前十大是哪些？`, '什麼是成分股調整？', '回到廣場'],
    };
  },
  compare({ E }) {
    const [a, b] = E.etfs;
    return {
      role: ROLE.guide,
      tools: [['holdings_overlap', { a, b }], ['get_holdings', { etf: a }], ['get_holdings', { etf: b }], ['get_return', { etf: a, period: '1y' }], ['get_return', { etf: b, period: '1y' }]],
      scene: [['focus_lines', { lines: [a, b] }], ['ring', { names: '兩檔都持有的店 (光柱)' }], ['label', { names: '共同持有的店與各自最大的店', mode: '兩檔權重' }], ['fly_to', { names: '第一家共同持有的店' }]],
      act([ov, ha, hb]) {
        setMine(null); setFocus(new Set([a, b]));
        const sh = ov.shared.slice(0, 4).map(x => x.name), tops = [ha.top10[0].name, hb.top10[0].name];
        const names = [...new Set([...tops, ...sh])];
        setRings(ov.shared.map(x => ringForSt(x.name, 0xffffff)));
        setLabels(names.map(n => [n, `w:${a},${b}`]));
        fitNames(sh.length ? sh : names); MAPSEL = new Set(ov.shared.map(x => x.name)); drawMinimap(true);
      },
      write([ov, ha, hb, ra, rb]) {
        const ta = ha.top10[0], tb = hb.top10[0];
        let h = `${a} (${ha.type}) 和 ${b} (${hb.type}) 兩條導引線，`;
        if (!ov.count) h += '前十大沒有經過同一家店，完全不重疊。';
        else if (ov.count === 10 || ov.overlap > 60) h += `前十大有${cn(ov.count)}家店相同，重疊權重 <b>${ov.overlap.toFixed(2)}%</b>，兩條導引線幾乎走同一條路，同時持有兩檔，分散的效果很有限。`;
        else h += `前十大${ov.count <= 3 ? '只有' : '有'}${cn(ov.count)}家店相同：${ov.shared.map(s => s.name).join('、')}，重疊權重 <b>${ov.overlap.toFixed(2)}%</b>。`;
        if (ta.name !== tb.name) h += `最大的差別在權重最大的店：${a} 最大是${ta.name} <b>${ta.w.toFixed(2)}%</b>，${b} 最大是${tb.name} <b>${tb.w.toFixed(2)}%</b>${Math.max(ta.w, tb.w) > 30 ? `，${ta.w > tb.w ? b : a} 分散很多` : ''}。`;
        h += `過去一年 (${ymText(ra.from)} 到 ${ymText(ra.to)}) 價格報酬：${a} <b class="${cls(ra.ret)}">${fmtPct(ra.ret)}</b>，${b} <b class="${cls(rb.ret)}">${fmtPct(rb.ret)}</b>。`;
        h += ha.type === '高股息' || hb.type === '高股息' ? '這只算股價，配息沒有加回來；高股息 ETF 配息比較多，加回去之後差距會縮小。' : '這只算股價，配息沒有加回來。';
        return h;
      },
      src: '資料：前十大成分股權重、ETF 歷史收盤價',
      follow: () => [`每月 5000 買 ${b}，從 2020 到現在會怎樣？`, `我有 ${a} 30萬、${b} 20萬`, '什麼是收益平準金？'],
    };
  },
  etf({ E }) {
    const k = E.etfs[0];
    return {
      role: [`${k} 導覽員`, '線', ETFS[k].color], tools: [['get_holdings', { etf: k }], ['get_return', { etf: k, period: '1y' }]],
      scene: [['focus_lines', { lines: [k] }], ['label', { names: '前五大', mode: '權重' }], ['fly_to', { names: '權重最大的店' }]],
      act([h1]) { setMine(null); setFocus(new Set([k])); setRings([]); setLabels(h1.top10.slice(0, 5).map(x => [x.name, 'w:' + k])); fitNames(h1.top10.map(x => x.name)); },
      write([h1, r]) {
        const t = h1.top10[0], bd = Object.entries(h1.by_district).sort((x, y) => y[1] - x[1])[0];
        return `${k} ${h1.name}是一檔${h1.type} ETF，地上的導引線會經過它前十大的${cn(h1.top10.length)}家店，最大的是${t.name} <b>${t.w.toFixed(2)}%</b>，前十大合計 <b>${h1.top10_sum.toFixed(2)}%</b>，其餘分散在其他公司 (只計前十大)。這條導引線在${bd[0]}經過最多店，合計 <b>${bd[1].toFixed(2)}%</b>。過去一年價格報酬 <b class="${cls(r.ret)}">${fmtPct(r.ret)}</b> (${ymText(r.from)} 到 ${ymText(r.to)}，未含息)。`;
      },
      src: '資料：前十大成分股權重、ETF 歷史收盤價',
      follow: (h1) => [`每月 5000 買 ${k}，從 2020 到現在會怎樣？`, `${k} 跟 ${k === '00878' ? '0056' : '00878'} 差在哪？`, `${h1.top10[0].name}今天怎麼了？`],
    };
  },
  ret({ E, q }) {   // 某一檔的區間報酬 (近五年、年化…)
    const k = E.etfs[0], period = (PERIODS.find(([, r]) => r.test(q)) || ['1y'])[0];
    return {
      role: [`${k} 導覽員`, '線', ETFS[k].color], tools: [['get_return', { etf: k, period }]],
      scene: [['focus_lines', { lines: [k] }]],
      act() { setMine(null); setRings([]); setFocus(new Set([k])); },
      write([r]) {
        let h = `${k} ${PERIOD_NAME[r.period] || ''}的價格報酬是 <b class="${cls(r.ret)}">${fmtPct(r.ret)}</b> (${ymText(r.from)} 到 ${ymText(r.to)}，未含息)`;
        if (r.ann != null && !['1m', '3m', '6m', 'ytd', '1y'].includes(r.period)) h += `，換算年化約 <b class="${cls(r.ann)}">${fmtPct(r.ann)}</b>`;
        h += '。這是只看價格的報酬，沒有把配息加回去；過去的表現不代表未來。';
        if (r.period !== period) h += `${k} 的資料沒有那麼長，所以用上市以來的資料。`;
        return h;
      },
      src: '資料：ETF 歷史收盤價 (價格報酬，未含息)',
      follow: () => [`${k} 最近一年配多少？`, `每月 5000 買 ${k}，從 2020 到現在會怎樣？`, `${k} 前十大是哪些？`],
      ctx: { etf: k },
    };
  },
  unknown({ E }) {   // 城市沒有收錄的 ETF：說明只支援哪幾檔，不回答它的內容
    return {
      role: ROLE.guide, tools: [], scene: [], act() {},
      write() { return `城市目前只收錄 ${ETF_KEYS.join('、')} 這幾檔 ETF，${E.unknown.join('、')} 不在資料裡，所以我不回答它的內容或數字，以免說錯。可以問我這幾檔的比較、前十大、報酬或配息，ETF 的觀念題也可以問。`; },
      src: '', follow: () => ['0050 跟 00878 差在哪？', '什麼是收益平準金？', '今天城市怎麼了？'],
    };
  },
  replay({ E }) {
    const k = E.etfs[0] || ctx?.etf || '0050';
    const monthly = clamp(E.amounts[0] ?? (ctx?.intent === 'replay' ? ctx.monthly : 5000), 100, 10000000);
    const first = HIST[k].m[0][0], y = E.year ?? (ctx?.intent === 'replay' ? +ctx.start.slice(0, 4) : 2020);
    const start = clamp(y, 2020, 2025) + '-01' < first ? first : clamp(y, 2020, 2025) + '-01';
    return {
      role: ROLE.archive, tools: [['simulate_dca', { etf: k, monthly, start }]],
      scene: [['focus_lines', { lines: [k] }], ['replay', { etf: k, speed: '每月 0.11 秒', where: '廣場大螢幕與走勢圖' }], ['weather', { rain: '單月跌超過 4%', fireworks: '單月漲超過 5%' }]],
      replay: true,
      act([s], msg) { setMine(null); setFocus(new Set([k])); setRings([]); const top = ETFS[k]; setLabels(Object.entries(top.w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => [n, 'w:' + k])); startReplay(s, msg); },
      write([s]) {
        let h = '';
        const late = s.start !== `${clamp(y, 2020, 2025)}-01`;
        h += y < 2020 || late ? `${late ? k + ' ' : ''}資料從 ${ymText(s.start)} 才開始，所以從那個月起算：` : `從 ${ymText(s.start)} 開始，`;
        h += `每月第一個交易日買 <b>${money(s.monthly)} 元</b>的 ${k}，共買 ${s.n} 次，總共投入 <b>${money(s.invested)} 元</b>。到 ${ymText(s.end)}，市值約 <b>${money(s.value)} 元</b>，價格報酬 <b class="${cls(s.ret)}">${fmtPct(s.ret)}</b> (未含息)。`;
        h += s.worst.pnl < 0 ? `最難熬的是 ${ymText(s.worst.d)}，帳面 <b class="down">${fmtPct(s.worst.pnl)}</b>。` : '整段期間，每個月初的帳面都沒有虧損。';
        h += `單月跌最多是 ${ymText(s.max_drop.d)} (<b class="down">${fmtPct(s.max_drop.ch)}</b>)${s.max_drop.ch <= s.effects.rain_below ? '，回放到那個月時城市下了一場大雨' : ''}；`;
        h += `漲最多是 ${ymText(s.max_gain.d)} (<b class="up">${fmtPct(s.max_gain.ch)}</b>)${s.max_gain.ch >= s.effects.fireworks_above ? '，那個月廣場放了煙火' : ''}。`;
        return h;
      },
      src: '資料：ETF 歷史收盤價，每月第一個交易日買進，可買零股，未含息與手續費',
      follow: () => [k === '0050' ? '換成 00878 呢？' : '換成 0050 呢？', `${k} 前十大是哪些？`, '回到廣場'],
      ctx: { etf: k, monthly, start: `${clamp(y, 2000, 2030)}-01` },
    };
  },
  mine({ E }) {
    let amounts = Object.fromEntries(Object.entries(E.pairs).filter(([, v]) => v > 0));
    const demo = !Object.keys(amounts).length;
    if (demo) amounts = { '0050': 300000, '0056': 100000, '00878': 200000 };
    return {
      role: ROLE.guide, tools: [['lookthrough', { amounts }]],
      scene: [['show_my_city', { amounts, how: '店門口的金色購物袋' }], ['focus_lines', { lines: Object.keys(amounts) }], ['label', { names: '你持有最多的 6 家', mode: '持有比例' }], ['fly_to', { names: '你持有最多的店' }]],
      act([L_]) { setMine(L_); setFocus(new Set(Object.keys(amounts))); setRings([]); setLabels(L_.top.map(x => [x.name, 'mine'])); fitNames(L_.top.map(x => x.name)); },
      write([L]) {
        const t0 = L.top[0], f0 = Object.keys(t0.from);
        let h = demo ? '你沒有給金額，我先用示範配置。' : '';
        h += `你一共投入 <b>${money(L.total)} 元</b>。把${cn(Object.keys(amounts).length)}檔 ETF 拆開來看，你實際持有最多的是${t0.name}，占 <b>${t0.share_pct.toFixed(1)}%</b>，${f0.length === 1 ? `全部來自 ${f0[0]}` : `來自 ${f0.join('、')}`}。`;
        const multi = L.top.slice(1).find(x => Object.keys(x.from).length >= 3) || L.top.slice(1).find(x => Object.keys(x.from).length >= 2);
        if (multi) { const fs = Object.keys(multi.from); h += `${multi.name} <b>${multi.share_pct.toFixed(1)}%</b> 比較特別，${fs.join('、')} ${cn(fs.length)}檔都持有它，等於${fs.length >= 3 ? '重複買了好幾次' : '買了兩次'}。`; }
        h += `前十大成分股只涵蓋你 <b>${L.covered_pct.toFixed(1)}%</b> 的錢，其餘 <b>${L.rest_pct.toFixed(1)}%</b> 分散在其他公司。店門口的金色購物袋越大，代表你在那家店持有越多。`;
        return h;
      },
      src: '資料：前十大成分股權重，結果為估計值。也可以按右上角「我的持股」輸入金額或上傳截圖。',
      follow: () => ['改成 0050 20萬、00878 40萬', '哪些 ETF 持有聯發科？', '回到廣場'],
    };
  },
  dividend({ E, q }) {
    const k = E.etfs[0], y = divYear(q, E, k) ?? (isDividendQ(q, E) ? null : ctx?.year ?? null);
    return {
      role: [`${k} 導覽員`, '線', ETFS[k].color], tools: [['get_dividends', y ? { etf: k, year: y } : { etf: k }]],
      scene: [['focus_lines', { lines: [k] }]],
      act() { setMine(null); setRings([]); setFocus(new Set([k])); },
      write([d]) { return divText(d); },
      src: () => `資料：${(CITY.dividends && CITY.dividends.source) || '配息紀錄'}，每單位配息`,
      follow: d => {
        const ys = ((CITY.dividends?.rows || {})[k] || []).map(r => +r[0].slice(0, 4)), prev = ys.length ? ys.at(-1) - 1 : null;
        return [`那 ${k === '00878' ? '0056' : '00878'} 呢？`, prev && ys.includes(prev) && d.year !== prev ? `${k} ${prev} 年配多少？` : `${k} 最近一年配多少？`, '配息多就代表賺比較多嗎？'];
      },
      ctx: { etf: k, year: y },
    };
  },
  kb({ q }) {
    return {
      role: ROLE.guide, tools: [['search_knowledge', { query: q }]],
      scene: [['focus_lines', { lines: '依文件決定' }]],
      act([k]) { setMine(null); setRings([]); const ls = k.hit && k._doc.lines.length && k._doc.lines; setFocus(ls ? new Set(ls) : null); },
      write([k]) {
        if (!k.hit) return '知識庫裡找不到相關的資料，所以我不亂回答。可以換個說法，或問收益平準金、折溢價、除息填息、內扣費用、市值型和高股息型的差別。';
        return k._text;
      },
      src: k => k.hit ? `來源：知識庫《${k.title}》${k._doc.source || ''}` : '來源：知識庫 (沒有命中)',
      follow: k => k.hit && k._doc.id === 'income-equalization' ? ['什麼是除息和填息？', '0056 跟 00878 差在哪？'] : ['什麼是收益平準金？', '市值型跟高股息差在哪？', '今天城市怎麼了？'],
    };
  },
  refuse({ E, q }) {
    const k = E.etfs[0], dv = !!k && DIV_RE.test(q);   // 問未來配息：只提供過去的配息紀錄
    return {
      role: ROLE.guide, guard: dv ? '拒答：預測未來配息' : '拒答：預測漲跌或個人投資建議', tools: k ? [dv ? ['get_dividends', { etf: k }] : ['get_return', { etf: k, period: '1y' }]] : [],
      scene: k ? [['focus_lines', { lines: [k] }]] : [],
      act() { if (k) { setMine(null); setRings([]); setFocus(new Set([k])); } },
      write([r]) {
        if (dv && r && r.ok) return `我不會預測未來會配多少，也不會告訴你該不該買賣，這是這個系統刻意設下的規則。每次配多少要看投信當次的公告。我能給你的是過去的紀錄：${k} 最近一年除息 ${r.n} 次，每單位合計 <b>${divFmt(r.sum)} 元</b>，過去的配息不代表未來。`;
        let h = '我不會預測漲跌，也不會告訴你該不該買，這是這個系統刻意設下的規則。';
        if (r && !dv) h += `我能給你的是過去的資料：${k} 過去一年價格報酬 <b class="${cls(r.ret)}">${fmtPct(r.ret)}</b> (${ymText(r.from)} 到 ${ymText(r.to)}，未含息)，過去的表現不代表未來。`;
        return h + '想知道長期持有是什麼感覺，可以用回放，看城市怎麼走過每一次下跌。';
      },
      src: '規則：不預測、不推薦，只說明資料',
      follow: () => [`每月 5000 買 ${k || '0056'}，從 2020 到現在會怎樣？`, '什麼是除息和填息？'],
      ctx: { etf: k },
    };
  },
  time({ E, q }) {
    let h = E.hour ?? (/晚上|夜景|夜晚|天黑/.test(q) ? 20.5 : /傍晚/.test(q) ? 18 : /早上/.test(q) ? 9.5 : /中午/.test(q) ? 12.5 : 14.5);
    h = clamp(h, 8, 22);
    const night = h >= 18.5;
    return {
      role: ROLE.guide, tools: [], scene: [['set_time', { hour: hhmm(h) }]],
      act() { applyTime(h); },
      write() { return night ? `切到晚上 ${hhmm(h)}。晚上最容易看出今天的行情：漲越多的店燈越亮，跌很多的店暗掉、鐵捲門拉下一半；路燈和車燈也都亮起來了。` : `切到 ${hhmm(h)}。白天看招牌下的跑馬燈：紅色是漲，綠色是跌，大跌的店鐵捲門拉下一半。`; },
      src: '城市動作：調整時間',
      follow: () => night ? ['切回白天', '今天城市怎麼了？'] : ['晚上的城市長怎樣？', '今天城市怎麼了？'],
    };
  },
  overview() {
    return {
      role: ROLE.guide, tools: [], scene: [['reset', {}], ['go', { to: 'ETF 廣場' }]],
      act() { resetCity(); closeCard(); goPlaza(); },
      write() { return '回到 ETF 廣場。每檔 ETF 有一條彩色的導引線 (點廣場的站牌或在導覽圖選 ETF 才會出現)，跟著線走會經過它的前十大；櫥窗上的貼紙代表哪幾檔 ETF 持有這家店，店面越寬代表市值越大。'; },
      src: '城市動作：回到廣場', follow: () => START_CHIPS.slice(0, 3),
    };
  },
  help({ q }) {
    const hi = /^(嗨|哈囉|你好|您好|hi|hello|hey)/i.test(q);
    return {
      role: ROLE.guide, tools: [], scene: [],
      act() {},
      write() { return (hi ? '嗨，我是城市導覽員。' : '這個問題我還聽不懂。') + '我現在會回答：今天的行情、某家公司 (例如台積電)、兩檔 ETF 比較、某檔 ETF 的配息紀錄 (例如「0056 去年配多少」)、每月定期定額的回放、你的持股 (例如「我有 0050 30萬」)、ETF 名詞 (例如收益平準金)。也可以直接走到店門口，或點任何一家店。'; },
      src: '', follow: () => START_CHIPS,
    };
  },
};

function divText(d) {
  const months = (d.months || []).map(m => MONTH_CN[m]).filter(Boolean).join('、');
  let h = d.freq ? `${d.etf} 是${d.freq}${months ? `，通常在${months}月除息` : ''}。` : '';
  if (!d.ok) return h + (d.first_year == null ? `${d.etf} 的配息資料還沒有整理好，目前只提供價格報酬 (未含息)。` : d.year < d.first_year ? `${d.etf} 的配息紀錄從 ${d.first_year} 年開始。`
    : d.year > d.last_year ? `${d.etf} 的配息紀錄目前到 ${d.last_year} 年。` : `${d.etf} 在 ${d.year} 年沒有除息紀錄。`);
  h += `${d.year ? d.year + ' 年' : '最近一年'}一共除息 ${d.n} 次，每單位合計 <b>${divFmt(d.sum)} 元</b>。`;
  h += '每次是 ' + d.rows.map(r => `${ymText(r.date)} <b>${divFmt(r.amount)} 元</b>` + (Math.abs(r.adj - r.amount) > 1e-9 ? ` (分割前的舊單位，換算成現在約 <b>${divFmt(r.adj)} 元</b>)` : '')).join('、') + '。';
  if (d.split) h += `${d.etf} 曾經股票分割 (一拆${cn(d.ratio)})，分割前的配息是舊單位，上面的合計已經換算成現在的單位。`;
  return h + '配息是每一單位拿到的現金；這個系統算的報酬都是價格報酬，沒有把配息加回去 (未含息)。';
}

/* ================= writer check (reflection: numbers must come from tools) ================= */
function numberCheck(html, results) {
  const txt = html.replace(/<[^>]+>/g, '').replace(/「[^」]*」/g, '');
  const found = [...txt.matchAll(/([+-]?\d[\d,]*(?:\.\d+)?)\s*(%|元(?!大)|萬)/g)];
  const vals = [];
  const walk = o => { if (typeof o === 'number') vals.push(o); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!k.startsWith('_')) walk(v); };
  results.forEach(r => { walk(r.result); walk(r.args); });
  const docText = results.map(r => (r.result && r.result._raw) || '').join(' ').replace(/,/g, '');
  const bad = [];
  for (const m of found) {
    const s = m[1].replace(/[+,]/g, ''), d = m[2] === '萬' ? 0 : (s.split('.')[1] || '').length;
    const x = (Math.abs(parseFloat(s)) * (m[2] === '萬' ? 10000 : 1)).toFixed(d);
    if (!vals.some(v => Math.abs(v).toFixed(d) === x || Math.abs(v * 100).toFixed(d) === x) && !docText.includes(s.replace(/^-/, ''))) bad.push(m[0]);
  }
  return { n: found.length, bad };
}

/* ================= chat UI ================= */
const logEl = $('log'), chipsEl = $('chips');
const START_CHIPS = ['今天城市怎麼了？', '0050 跟 00878 差在哪？', '哪些 ETF 持有台積電？', '每月 5000 買 0050，從 2020 到現在會怎樣？', '我有 0050 30萬、0056 10萬、00878 20萬', '什麼是收益平準金？', '0056 明天會漲嗎？'];
function scrollLog() { logEl.scrollTop = logEl.scrollHeight; }
function setChips(list) {
  chipsEl.innerHTML = '';
  for (const t of list) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chipq'; b.textContent = t; b.addEventListener('click', () => ask(t)); chipsEl.appendChild(b); }
}
function addUser(text) {
  const d = document.createElement('div'); d.className = 'msg user';
  const b = document.createElement('div'); b.className = 'body'; b.textContent = text; d.appendChild(b);
  logEl.appendChild(d); scrollLog();
}
function addBot(role, html, src) {
  window.SFX?.msg();
  const d = document.createElement('div'); d.className = 'msg bot';
  d.innerHTML = `<div class="who"><i style="background:${safeColor(role[2])}">${esc(role[1])}</i>${esc(role[0])}</div><div class="body"></div>`;
  d.querySelector('.body').innerHTML = html + (src ? `<div class="src">${src}</div>` : '');
  logEl.appendChild(d); scrollLog();
  if (window.__phoneReady) phoneNotify(role[0], d.querySelector('.body').innerText.replace(/\s+/g, ' ').slice(0, 90));   // 手機收起來或在別的 App：跳通知
  return d;
}
function addTyping() { const d = document.createElement('div'); d.className = 'msg bot'; d.innerHTML = '<div class="body typing" aria-label="思考中"><i></i><i></i><i></i></div>'; logEl.appendChild(d); scrollLog(); return d; }
function slim(o, depth = 0) {
  if (Array.isArray(o)) { const a = o.slice(0, depth ? 4 : 6).map(x => slim(x, depth + 1)); if (o.length > a.length) a.push(`…共 ${o.length} 筆`); return a; }
  if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) if (!k.startsWith('_')) r[k] = slim(v, depth + 1); return r; }
  if (typeof o === 'string' && o.length > 48) return o.slice(0, 48) + '…';
  return o;
}
function traceEl(planJson, results, scene, role, check) {
  const d = document.createElement('details'); d.className = 'trace';
  const sum = document.createElement('summary'); sum.textContent = 'Agent 執行過程'; d.appendChild(sum);
  const step = (title, body, html) => { const s = document.createElement('div'); s.className = 'step'; s.innerHTML = `<b>${title}</b>`; if (body != null) { const p = document.createElement('pre'); p.textContent = body; s.appendChild(p); } if (html) s.insertAdjacentHTML('beforeend', html); d.appendChild(s); };
  step('離線示範模式', null, '<div>沒有連上後端，這題由瀏覽器裡的規則版 Agent 回答；連上後端後改由 LLM 規劃與撰寫，數字一樣由程式計算。</div>');
  step('① 規劃 Planner', '{\n' + Object.entries(planJson).map(([k, v]) => ` "${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}');
  step('② 執行工具', results.length ? results.map(r => `${r.name}(${JSON.stringify(r.args)})\n→ ${JSON.stringify(slim(r.result))}`).join('\n\n') : '(這題不需要資料工具)');
  step('③ 城市動作', scene.length ? scene.map(([n, a]) => `${n}(${JSON.stringify(a)})`).join('\n') : '(無)');
  step('④ 撰寫 Writer', null, `<div>角色：${role[0]}。只能使用上面的工具結果。</div>`);
  step('⑤ 數字檢查', null, check.n ? (check.bad.length ? `<div>未通過：${check.bad.join('、')} 找不到來源，正式版會退回重寫。</div>` : `<div><span class="ok">通過</span> 答案裡 ${check.n} 個金額或百分比，都能在工具結果找到。</div>`) : '<div>答案沒有金額或百分比，略過。</div>');
  return d;
}
let busy = false;
async function ask(q) {
  q = (q || '').trim(); if (!q || busy) return;
  if (window.__phoneReady && !(PH.open && PH.app === 'chat')) openApp('chat');   // 問問題時打開手機的 ETF 助理
  if (replay) finishReplay(true);
  $('hud').hidden = true;
  busy = true; $('send').disabled = true; $('q').value = '';
  addUser(q); window.SFX?.send(); setChips([]); if (typeof gameOnAsk === 'function') gameOnAsk(q);
  if (!online && waking) {   // 後端還在休眠中醒來：等它，醒不來就改用離線版
    addBot(ROLE.guide, '後端正在醒來 (免費伺服器閒置後會休眠，大約要等 1 分鐘)，好了就馬上回答。', '');
    const typing0 = addTyping(); await waking; typing0.remove();
  }
  const typing = addTyping();
  if (online && await askApi(q, typing)) { busy = false; $('send').disabled = false; return; }
  const P = planner(q), Hd = HANDLERS[P.intent](P);
  await sleep(reduce ? 60 : 650);
  typing.remove();
  if (Hd.pre) Hd.pre();
  const results = Hd.tools.map(([name, args]) => ({ name, args, result: TOOLS[name](args) }));
  const R = results.map(r => r.result);
  const html = Hd.write(R), check = numberCheck(html, results);
  const planJson = { intent: P.intent, entities: Object.fromEntries(Object.entries({ etfs: P.E.etfs, companies: P.E.cos, amounts: P.E.amounts, year: P.E.year, hour: P.E.hour }).filter(([, v]) => v != null && (!Array.isArray(v) || v.length))), ...(Hd.guard ? { guardrail: Hd.guard } : {}), tools: Hd.tools.map(([name, args]) => ({ name, args })), scene: Hd.scene.map(([n]) => n) };
  const src = typeof Hd.src === 'function' ? Hd.src(...R) : Hd.src;
  const msg = addBot(Hd.role, Hd.replay ? `<span class="note">回放中，看走勢圖和廣場大螢幕，城市怎麼走過這幾年…</span>` : html, Hd.replay ? '' : src);
  msg.appendChild(traceEl(planJson, results, Hd.scene, Hd.role, check));
  const follow = Hd.follow(...R);
  if (Hd.replay) msg._final = { html, src, follow };
  Hd.act(R, msg);
  ctx = { intent: P.intent, ...(Hd.ctx || {}) };
  if (!Hd.replay) setChips(follow);
  scrollLog();
  busy = false; $('send').disabled = false;
}
$('ask').addEventListener('submit', e => { e.preventDefault(); ask($('q').value); });

/* ---------- replay：廣場大螢幕和右下角都會畫走勢，持股的店跟著每個月的漲跌變化 ---------- */
replayingNow = () => !!replay;
function startReplay(sim, msg) {
  const S = sim._series, k = sim.etf;
  replay = { k, sim, S, i: 0, acc: 0.3, step: reduce ? 0.02 : 0.11, msg, maxV: Math.max(...S.map(s => Math.max(s.val, s.inv))), top: Object.entries(ETFS[k].w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n) };
  for (const b of Object.values(B)) b.fx.visible = false;
  $('hudTitle').textContent = `每月 ${money(sim.monthly)} 元買 ${k}`;
  $('hud').hidden = false; drawHud(-1);
}
function drawHud(upto) {
  const R = replay, cv = $('hudChart'), g = cv.getContext('2d'), W = cv.width, Hh = cv.height, S = R.S;
  g.clearRect(0, 0, W, Hh);
  const x = i => i / (S.length - 1) * (W - 4) + 2, y = v => Hh - 6 - v / R.maxV * (Hh - 14);
  const line = (key, col, dash) => { g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= upto; i++) { i ? g.lineTo(x(i), y(S[i][key])) : g.moveTo(x(i), y(S[i][key])); } g.stroke(); };
  screenChart(`每月 ${money(R.sim.monthly)} 元買 ${R.k}`, S, upto, R.maxV, tok('--up') || UP, tok('--down') || DOWN, '#8fa0b3');
  if (upto < 0) return;
  const s = S[upto], c = s.val >= s.inv ? tok('--up') : tok('--down');
  line('inv', tok('--muted'), [8, 6]); line('val', c, []);
  g.setLineDash([]); g.fillStyle = c; g.beginPath(); g.arc(x(upto), y(s.val), 6, 0, Math.PI * 2); g.fill();
  $('hudLeg').style.color = c;
}
function replayStep() {
  const R = replay, s = R.S[R.i];
  $('hudDate').textContent = ymText(s.d);
  $('hudIn').textContent = money(s.inv) + ' 元';
  const v = $('hudVal'); v.textContent = `${money(s.val)} 元 (${fmtPct((s.val / s.inv - 1) * 100)})`; v.className = 'val ' + cls(s.val - s.inv);
  drawHud(R.i);
  if (s.ch != null) {
    const pct = s.ch * 100;
    for (const n of Object.keys(ETFS[R.k].w)) if (B[n]) { paintStore(n, pct, false); B[n].fx.visible = false; }
    const wet = pct <= -4;
    if (wet !== weather.rain) { weather.rain = wet; rain.visible = wet; applyTime(timeH); }
    if (pct >= 5 && !reduce) { spawnBurst(-5, 17, PL.z0 + 4); spawnBurst(5, 19, PL.z0 + 5); for (const n of R.top) { const b = B[n]; if (!b) continue; const [x, z] = worldOf(b.c, 0, -2); spawnBurst(x, b.H + 7, z); } }
  }
  R.i++;
  if (R.i >= R.S.length) finishReplay(false);
}
function finishReplay(skipped) {
  const R = replay; if (!R) return; replay = null;
  if (skipped) { const s = R.S.at(-1); $('hudDate').textContent = ymText(s.d); }
  applyStates();
  weather.rain = idxNow <= RULES.rain_below; rain.visible = weather.rain; applyTime(timeH);
  screenIdle(idleLines());
  const f = R.msg._final, body = R.msg.querySelector('.body');
  body.innerHTML = f.html + `<div class="src">${f.src}</div>`;
  if (!skipped) setChips(f.follow);
  scrollLog();
}

__API_PART__
/* ---------- settings ---------- */
const setBtn = $('setBtn'), setPanel = $('settings');
function toggleSettings(open) { setPanel.hidden = !open; setBtn.setAttribute('aria-expanded', String(open)); if (open) setPanel.scrollTop = 0; }
setBtn.addEventListener('click', () => toggleSettings(setPanel.hidden));
$('setClose').addEventListener('click', () => { toggleSettings(false); setBtn.focus(); });
// 點城市畫面 (設定面板外面) 也會收起設定
$('stage').addEventListener('pointerdown', () => { if (!setPanel.hidden) toggleSettings(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') { toggleSettings(false); closeCard(); toggleMap(false); closeTalk(); toggleQuests(false); } });
if (!REAL) $('scn-real').hidden = true;
document.querySelectorAll('[data-scn]').forEach(bt => bt.addEventListener('click', () => { applyScenario(bt.dataset.scn); if (idxNow <= SLEEP_LIMIT) toast(`<b>大盤 ${fmtPct(idxNow)}</b>跌超過 5%，廣場大螢幕後面的市民公園可以鋪報紙睡一覺了 (示意行情)。`, 4200); }));
$('time').addEventListener('input', e => applyTime(Number(e.target.value)));
$('allLabels').addEventListener('change', e => { allLabels = e.target.checked; refreshLabels(); });

/* ---------- 走路工具列、提示、對話框收合 ---------- */
$('viewBtn').onclick = () => setView(ME.view === 'tp' ? 'fp' : 'tp');
$('rideBtn').onclick = () => setRide(!ME.ride);
$('avatarBtn').onclick = () => nextPlayerModel();
$('mapBtn').onclick = () => toggleMap();
$('mapClose').onclick = () => toggleMap(false);
$('homeBtn').onclick = () => { closeCard(); goPlaza(); };
$('walkSkip').onclick = () => finishAuto(true);
$('near').onclick = () => { if (ME.sit) standUp(); else if (NEAR === '__seat') sitDown(nearSeat()); else if (NEAR === '__temple') templeToss(); else if (NEAR === '__bus') busBoard(BUS.near); else if (NEAR === '__busride') busExit(); else if (NEAR_NPC != null) openTalk(NEAR_NPC); else if (NEAR === '__park') startSleep(); else if (NEAR === '__sleep') wakeUp(); else if (NEAR) openCard(NEAR); };
if (TOUCH) { $('joy').hidden = false; $('joyRow').hidden = false; }
// 搖桿位置：預設右邊，城市設定可以改成左邊 (使用者自己選過才記在瀏覽器；舊的 etfcity.joy 是開機時自動存的 left，不採用)
let JOY_SIDE = 'right';
const joyTxt = () => JOY_SIDE === 'right' ? '右下' : '左下';
function setJoySide(side, save) {
  JOY_SIDE = side === 'left' ? 'left' : 'right';
  document.body.classList.toggle('joy-right', JOY_SIDE === 'right'); document.querySelectorAll('[data-joy]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.joy === JOY_SIDE)));
  if (save) try { localStorage.setItem('etfcity.joySide', JOY_SIDE); } catch (e) {}
  document.querySelectorAll('.joy-txt').forEach(el => { el.textContent = joyTxt(); });   // 歡迎訊息裡的「右下 / 左下」
  $('tip').textContent = TOUCH ? `${joyTxt()}搖桿走路・拖曳轉頭・點店家走過去・右上可以騎滑板車` : 'WASD 走路・拖曳轉頭・Shift 跑步 (加速)・F 滑板車・V 切換視角・M 導覽圖・點店家走過去';
}
{ let j = null; try { j = localStorage.getItem('etfcity.joySide'); } catch (e) {} setJoySide(j || 'right', false); }
document.querySelectorAll('[data-joy]').forEach(b => b.addEventListener('click', () => setJoySide(b.dataset.joy, true)));

/* ---------- loop ---------- */
const clock = new THREE.Clock();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), T = clock.elapsedTime;
  if (replay) { replay.acc += dt; while (replay && replay.acc >= replay.step) { replay.acc -= replay.step; replayStep(); } }
  worldUpdate(dt, T);
  // 城市設定只在角色停著時顯示：開始走路、跑步、騎車或自動走過去就收起來
  if (!setPanel.hidden && (ME.speed > 0.5 || ME.auto)) { const inside = setPanel.contains(document.activeElement); toggleSettings(false); if (inside) setBtn.focus({ preventScroll: true }); }
  renderFrame(dt);
  requestAnimationFrame(tick);
}
addEventListener('resize', layoutView);

/* ---------- boot ---------- */
{ let q = null; try { q = localStorage.getItem('etfcity.quality'); } catch (e) {} setQuality(['high', 'mid', 'low'].includes(q) ? q : (isDesk() ? 'high' : 'mid')); }
document.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => { setQuality(b.dataset.q); applyTime(timeH); }));
$('autoPerf').checked = PERF.on || navigator.webdriver;
$('autoPerf').addEventListener('change', e => { PERF.on = e.target.checked && !navigator.webdriver; try { localStorage.setItem('etfcity.autoPerf', e.target.checked ? '1' : '0'); } catch (x) {} if (!PERF.on) { if (PERF.pr !== PERF.pr0) perfSetPR(PERF.pr0); PERF.lod = 1; } });
layoutView();
applyScenario(REAL ? 'real' : 'mixed');
resetCity();
setView('tp');
addBot(ROLE.guide, '歡迎來到 ETF 都會商店街。每家店是一家上市公司 (市值前 100 大)，同產業的店在同一條街，<b>店面越寬，市值越大</b>。每檔 ETF 有一條彩色的<b>導引線</b>，平常不顯示：點下面的 ETF 名稱、廣場的站牌，或在導覽圖選 ETF，地上才會出現它的線，跟著線走會經過它的前十大成分股。櫥窗上的貼紙寫著哪幾檔 ETF 持有這家店。今天的漲跌決定店的樣子：跑馬燈紅色是漲、綠色是跌，大漲的店掛彩帶，大跌的店鐵捲門拉下一半。' +
  (TOUCH ? `用<span class="joy-txt">${joyTxt()}</span>的搖桿走路，拖曳畫面轉頭，點店家會自動走過去；店很多，可以按右上的「滑板車」移動得快一點。` : '用 WASD 走路、拖曳畫面轉頭，按 V 切換背後視角和眼睛視角，按 M 看導覽圖，點店家會自動走過去；店很多，可以按 F 騎滑板車 (Shift 加速)。') + (TOUCH ? '<br>想玩的話按右上的「任務」：' : '<br>想玩的話按 <b>Q</b> (或工具列的「任務」)：') + '城市偵探 (看謎題找店)、外送挑戰、滑板車計時賽、用手機相機拍照，完成可以拿都會幣升級。在廣場的 ETF 站牌按 E 可以搭<b>ETF 觀光巴士</b>，一站一站停它的前十大；西邊街上的福德宮可以擲筊抽「觀念籤」。路上的人也可以聊天，他們會聊最近的新聞。' +
  `<div class="lg" aria-label="點 ETF 名稱看它的導引線">${Object.entries(ETFS).map(([k, e]) => `<button type="button" data-k="${k}" aria-pressed="false" style="--c:${e.color}">${k} ${e.name}</button>`).join('')}</div>`,
  '本系統只說明資料，不提供投資建議，也不預測漲跌。報酬是價格報酬 (未含息)，持股只計前十大。');
setChips(START_CHIPS);
// 歡迎訊息裡的 ETF 名稱：點一下顯示或收起它的導引線
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.lg [data-k]'); if (!b) return; const k = b.dataset.k, s = new Set(focusLines || []); s.has(k) ? s.delete(k) : s.add(k); setFocus(s); });
$('dataNote').textContent = `成分股為前十大 (${CITY.holdings_meta && CITY.holdings_meta.as_of ? '資料日 ' + CITY.holdings_meta.as_of : '初始資料'})；店家是上市公司市值前 100 大 (${MCAP.provided ? MCAP.provided + ' 提供的排行' : '市值排行'})；ETF 價格到 ${Object.values(CITY.prices_as_of || {})[0] || ''}，報酬為價格報酬 (未含息)。` + (REAL ? `個股漲跌為 ${CITY.daily.date} 收盤行情。` : '個股今日漲跌目前是示意行情。');
initApi();
window.__ready = true; performance.mark('city:ready');
const _v = new THREE.Vector3();
window.__city = { get online() { return online; }, connectApi, runScene, ask, planner, extract, TOOLS, numberCheck, get busy() { return busy; }, get replaying() { return !!replay; }, fastReplay() { if (replay) replay.step = 0.001; },
  walkTo: n => walkToStore(n, { card: false, fast: true }), teleport: n => teleportStore(n, false), card: n => openCard(n), view: v => setView(v), map: o => toggleMap(o), home: () => goPlaza(), me: () => ({ x: ME.x, z: ME.z, yaw: ME.yaw, view: ME.view, auto: !!ME.auto, ride: ME.ride, v: ME.v, brake: ME.brake, sleep: !!ME.sleep, near: NEAR }), park: () => ({ ...PK, banyan: PARK.banyan, pond: PARK.pond }), idx: () => idxNow, scenario: k => applyScenario(k), walkXY: (x, z) => walkToPoint(x, z, { fast: true }),
  lodStat: () => { let s = 0, m = 0, l = 0; for (const b of ALLB) { s += b.detS.visible; m += b.det.visible; l += b.detL.visible; } const cam = camera.position; const hi = CARS.filter(v => v.g.userData.hi && v.g.userData.hi.visible).length, lo = CARS.filter(v => v.g.userData.riderLo && v.g.userData.riderLo.visible).length; return { s, m, l, hi, lo, cam: [cam.x, cam.y, cam.z] }; }, perf: () => ({ on: PERF.on, pr: PERF.pr, pr0: PERF.pr0, lod: PERF.lod, ema: PERF.ema }), perfTest(ms) { PERF.on = true; PERF.ema = ms; PERF.t = 1600; PERF.last = performance.now(); perfUpdate(); PERF.on = false; return { pr: PERF.pr, lod: PERF.lod }; },
  programs: () => renderer.info.programs.length,
  info() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }; },
  planeAt: t => { planeUpdate(t); PORT.plane.updateMatrixWorld(true); return [PORT.plane.position.x, PORT.plane.position.y]; },
  planeHits() {   // 測試用：飛機飛過的路線上 (機身中線與兩邊翼尖)，前方 6 公尺內有沒有碰到建築
    const out = [], rc = new THREE.Raycaster(), P = PORT.plane, objs = city.children.filter(o => o !== P && !o.isSprite);
    for (let t = 20; t < 75; t += 0.25) { planeUpdate(t); P.updateMatrixWorld(true); if (!P.visible) continue; const p = P.position;
      for (const dz of (window.__dz || [-15, 0, 15])) for (const dy of [0.5, 3, 6]) { rc.set(new THREE.Vector3(p.x - 8, p.y + dy, p.z + dz), new THREE.Vector3(1, 0, 0)); rc.far = 26; const h = rc.intersectObjects(objs, true); if (h.length) out.push([t, Math.round(p.x), Math.round(p.y), dz, dy, h[0].object.type, Math.round(h[0].point.x)]); } }
    return out.slice(0, 12).concat([['total', out.length]]);
  },
  kinds: () => { const o = {}; for (const c of Object.values(CO)) if (c.front) { const k = SHOP_KINDS[c.sk]; if (k && !o[k]) o[k] = c.name; } return o; },
  sit: () => { const st = nearSeat(); sitDown(st); return !!ME.sit; }, seats: () => SEATS.map(t => ({ x: t.x, z: t.z, ry: t.ry, used: t.used })), sitting: () => !!ME.sit,
  market: () => ({ ...MK, boats: undefined }),
  ride: on => setRide(on), trucks: () => PORT.trucks.map(t => ({ x: t.x, dir: t.dir, st: t.st, v: t.v })), dists: () => LAY.dists.map(d => ({ k: d.k, s0: d.s0, s1: d.s1 })), R: () => RR, ringPt: (s, o) => { const p = ringPt(s, o); return { x: p.x, z: p.z }; }, side: () => LAY.side, sig: t => { if (t != null) SIG_T = t; return SIGC.map(c => sigState(c)[0]); }, crossing: () => WALKERS.filter(w => w.x).map(w => w.x.st), stopl: () => STOPL.map(l => ({ s: l.s, dir: l.dir, st: sigState(l.ctrl)[0] })), P: () => LAY.P, cars: () => CARS.map(c => ({ s: c.s, dir: c.dir, v: c.v, kind: c.kind })), fillers: () => FILLERS.map(f => ({ n: f.name, s: f.s, sg: f.sg, fl: f.fl })), signs: () => Object.values(DET.sign).reduce((a, l) => a + l.length, 0), labeled: () => Object.entries(B).filter(([, b]) => b.label).map(([n, b]) => ({ n, s: b.c.s, sg: b.c.sg, u: b.c.u })),
  sim(n, dt = 1 / 60) { for (let i = 0; i < n; i++) worldUpdate(dt, clock.elapsedTime + i * dt); return { v: ME.v, x: ME.x, z: ME.z }; },   // 測試用：固定時間步長
  carAt(i) { const c = CARS[i]; return { x: c.g.position.x, z: c.g.position.z, kind: c.kind, yaw: c.g.rotation.y }; },
  place(x, z, yaw) { teleport(x, z, yaw); },
  look(yaw, pitch) { ME.yaw = yaw; if (pitch != null) ME.pitch = pitch; ME.lastDrag = performance.now() / 1000; },
  screenAt(x, y, z) { _v.set(x, y, z).project(camera); return [(_v.x + 1) / 2 * innerWidth, (1 - _v.y) / 2 * innerHeight]; }, front: n => CO[n].front,
  screenOf(n) { const c = CO[n]; _v.set(c.front[0], 4, c.front[1]).project(camera); return [(_v.x + 1) / 2 * innerWidth, (1 - _v.y) / 2 * innerHeight]; } };
tick();
