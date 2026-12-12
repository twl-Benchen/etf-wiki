export default async (G, frame) => {
  const C = G.__city, T = C.tour; T.speed = 8;
  T.start(); const seen = new Set(); const t0 = Date.now();
  while (T.on && Date.now() - t0 < 240000) { await frame(); if (C.replaying) C.fastReplay(); seen.add(T.step); await new Promise(r => setTimeout(r, 5)); }
  console.log('steps seen', [...seen].join(','), 'on', T.on, 'secs', (Date.now() - t0) / 1000);
  if (seen.size < T.n) throw new Error('tour did not visit every step');
  T.start(3); for (let i = 0; i < 10; i++) await frame(); T.stop(); if (T.on) throw new Error('stop failed');
};
