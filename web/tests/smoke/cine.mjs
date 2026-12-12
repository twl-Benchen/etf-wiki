export default async (G, frame) => { const E = globalThis.__smokeEval, C = G.__city;
  C.cine(true); let n = E('CINE.shots ? CINE.shots.length : 0');
  for (let i = 0; i < 60; i++) await frame();
  n = E('CINE.shots.length'); console.log('shots', n);
  // 每個鏡頭各取幾個時間點，檢查鏡頭位置是數字
  const bad = E(`CINE.shots.flatMap((s, i) => [0, .5, 1].map(u => s.f(u)).filter(v => v.some(x => !Number.isFinite(x))).map(() => i))`);
  if (bad.length) throw new Error('bad shot ' + bad);
  console.log(E(`JSON.stringify(CINE.shots.map(s => s.f(.5).slice(0,3).map(x => Math.round(x))))`));
  E('CINE.t = 0; CINE.i = 0'); for (let k = 0; k < 8; k++) { E('CINE.t = 999'); for (let i = 0; i < 3; i++) await frame(); }
  C.cine(false); for (let i = 0; i < 5; i++) await frame();
  if (E('CINE.on')) throw new Error('still on');
};
