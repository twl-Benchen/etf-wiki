export default async (G, frame) => {
  const C = G.__city;
  C.openApp('stock');
  let h = C.stockTab('cmp');
  const need = ['前十大重疊', '近一年報酬', '未含息', '前十大合計', '0050', '00878', '在城市裡看兩條導引線'];
  for (const n of need) if (!h.includes(n)) throw new Error('missing ' + n);
  if (/NaN|undefined/.test(h)) throw new Error('NaN/undefined in html: ' + h.match(/.{60}(NaN|undefined).{40}/)?.[0]);
  const keys = Object.keys(C.TOOLS.get_holdings ? {} : {});
  const ETFK = ['0050','0056','00878','006208','00713','00919','00929','00940'];
  for (const a of ETFK) for (const b of ETFK) { if (a === b) continue; C.cmp.pick('A', a); C.cmp.pick('B', b); h = C.stockTab('cmp'); if (/NaN|undefined/.test(h)) throw new Error(`NaN in ${a}/${b}: ` + h.match(/.{80}(NaN|undefined).{40}/)?.[0]); }
  console.log('pair', C.cmp.pair, 'len', h.length);
  C.cmp.pick('A', '0050'); C.cmp.pick('B', '00878');
  C.cmp.go(); for (let i = 0; i < 30; i++) await frame();
  C.cmp.ask(); C.fastReplay(); for (let i = 0; i < 200; i++) { await frame(); if (!C.busy) break; C.fastReplay(); }
  for (const t of ['watch', 'rank', 'etf', 'market']) C.stockTab(t);
  console.log('cmp ok');
};
