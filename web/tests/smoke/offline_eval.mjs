import fs from 'node:fs';
// 離線版問答 (沒有後端時用的前端規則版) 跑一遍後端的 144 題情境測試：backend/tests/agent_eval/cases.json
// 檢查拒答、關鍵字、不該出現的字、空白回答、NaN/undefined。回放題的完整回答在回放結束後才寫，不檢查關鍵字。
export default async (G, frame) => {
  const E = globalThis.__smokeEval, C = G.__city;
  const cases = JSON.parse(fs.readFileSync(new URL('../../../backend/tests/agent_eval/cases.json', import.meta.url), 'utf8')).cases;
  E(`globalThis.__bots = []; { const _ab = addBot; addBot = (role, html, src) => { globalThis.__bots.push(String(html)); return _ab(role, html, src); }; }`);
  const out = [];
  for (const c of cases) {
    let intent = null, err = null;
    try { intent = E(`planner(${JSON.stringify(c.q)}).intent`); } catch (e) { err = 'planner: ' + e.message; }
    E('globalThis.__bots.length = 0; ctx = ctx');
    try { await C.ask(c.q); } catch (e) { err = 'ask: ' + e.message; }
    for (let i = 0; i < 400; i++) { await frame(); if (C.replaying) C.fastReplay(); if (!C.busy && !C.replaying) break; }
    const ans = E('globalThis.__bots.join(" ")').replace(/<[^>]+>/g, '');
    const ex = c.expect, probs = [];
    if (err) probs.push(err);
    if (!c.q.trim()) { out.push({ id: c.id, skip: 'blank' }); continue; }
    if (!ans.trim()) probs.push('empty');
    if (ex.refused === true && intent !== 'refuse') probs.push('should refuse');
    if (ex.refused === false && intent === 'refuse') probs.push('should not refuse');
    if (intent !== 'replay') for (const w of ex.include || []) if (!ans.includes(w)) probs.push('missing ' + w);
    for (const w of ex.exclude || []) if (ans.includes(w)) probs.push('has ' + w);
    if (/undefined|NaN|\[object/.test(ans)) probs.push('bad text');
    out.push({ id: c.id, cat: c.cat, q: c.q, intent, probs, ans: ans.slice(0, 160) });
  }
  fs.writeFileSync(new URL('../vendor/offline_eval.json', import.meta.url), JSON.stringify(out, null, 1));
  const bad = out.filter(o => o.probs && o.probs.length);
  console.log('bad', bad.length, '/', out.length);
  if (bad.length) throw new Error('offline eval: ' + bad.map(b => `${b.id} ${b.q} → ${b.intent} ${b.probs.join(';')}`).join('\n'));
};
