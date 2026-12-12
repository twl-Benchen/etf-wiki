export default async function (G, frame) {
  const c = G.__city;
  console.log('me0', JSON.stringify(c.me()));
  c.teleport('台積電'); for (let i=0;i<20;i++) frame();
  console.log('me1', JSON.stringify(c.me()));
  c.card('聯發科'); c.map(true); for (let i=0;i<5;i++) frame(); c.map(false);
  for (const q of ['今天城市怎麼了？','0050 跟 00878 差在哪？','每月 5000 買 0050，從 2020 到現在會怎樣？','什麼是收益平準金？','0056 明天會漲嗎？']) {
    await c.ask(q); let n=0; while (c.busy && n++<500) { frame(); await new Promise(r=>setTimeout(r,5)); }
    if (c.replaying) { c.fastReplay(); n=0; while (c.replaying && n++<3000) frame(); }
    console.log('Q', q, 'busy', c.busy);
  }
  console.log('info', JSON.stringify(c.lodStat()));
}
