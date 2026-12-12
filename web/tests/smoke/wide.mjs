// 廣泛地跑過各種功能，找執行期錯誤
export default async (G, frame) => {
  const E = globalThis.__smokeEval, C = G.__city;
  const fr = async n => { for (let i = 0; i < n; i++) await frame(); };
  const step = async (name, code, n = 60) => { try { E(code); } catch (e) { throw new Error(name + ': ' + e.stack); } await fr(n); console.log('ok', name); };
  // 所有手機 App
  for (const a of E('APPS.map(x => x[0])').concat(['home', 'quest', 'settings'])) await step('app ' + a, `openApp(${JSON.stringify(a)})`, 10);
  await step('stock tabs', `for (const t of ['watch','rank','etf','cmp','market']) { STK.tab = t; stockRender(); }`, 5);
  await step('stock detail', `PH.view.stock = ['台積電']; STK.tab='watch'; openApp('stock'); stockRender(); PH.view.stock = ['0050']; stockRender(); PH.view.stock = [];`, 5);
  await step('camera shoot', `openApp('camera'); PH.cam.shoot = true;`, 30);
  await step('gallery', `openApp('gallery')`, 5);
  await step('calc', `for (const k of ['1','2','+','3','=','C']) calcKey(k)`, 5);
  await step('phone hide/show', `phoneShow(false); phoneShow(true); phoneBack && phoneBack();`, 5);
  // 任務
  await step('quests det', `toggleQuests(true); questAct('det'); questAct('hint');`, 60);
  await step('quests del', `questAct('del')`, 60);
  await step('quests race', `questAct('race')`, 120);
  await step('quests bus', `questAct('bus')`, 60);
  await step('quests stop', `questAct('stop'); toggleQuests(false);`, 10);
  // 公車
  await step('bus board', `{ const k = Object.keys(STOPS)[0], S = STOPS[k]; teleport(S.x, S.z + 1.3, Math.PI); }`, 30);
  await step('bus board2', `{ const k = nearBusStop(); if (k) busBoard(k); }`, 400);
  await step('bus exit', `if (ME.bus || NEAR === '__busride') busExit();`, 60);
  // 廟
  await step('temple', `teleport(TEMPLE_SPOT.x, TEMPLE_SPOT.z, 0)`, 30);
  await step('temple toss', `templeToss()`, 400);
  await step('temple close', `closeTemple && closeTemple()`, 10);
  // 坐下、睡覺、滑板車、視角
  await step('sit', `{ const s = SEATS.find(s => !s.used); if (s) { teleport(s.x ?? s.p?.x ?? 0, s.z ?? s.p?.z ?? 0, 0); sitDown(s); } }`, 120);
  await step('stand', `if (ME.sit) standUp()`, 60);
  await step('ride', `setRide(true)`, 120);
  await step('ride off', `setRide(false); setView('fp')`, 60);
  await step('view tp', `setView('tp')`, 10);
  // 路人聊天
  await step('talk', `openTalk(0)`, 30);
  await step('talk close', `closeTalk()`, 10);
  // 行情情境
  for (const s of ['real', 'up', 'flat', 'down', 'crash', 'mixed']) await step('scenario ' + s, `applyScenario('${s}')`, 20);
  // 每家店的卡片
  await step('all cards', `for (const n of Object.keys(CO).filter(n => CO[n].front)) { openCard(n); } closeCard();`, 5);
  await step('map', `toggleMap(true)`, 30);
  await step('map off', `toggleMap(false)`, 5);
  // 時間：夜晚
  await step('night', `{ const t = document.getElementById('time'); t.value = 21; t.dispatchEvent?.(new Event('input')); }`, 60);
  // 走遍各街
  for (const d of ['semi', 'tech', 'fin', 'port', 'life']) await step('walk ' + d, `{ const n = Object.keys(CO).find(n => CO[n].d === '${d}' && CO[n].front); teleportStore(n, false); }`, 90);
  await step('plaza', `goPlaza()`, 60);
  console.log('lod', JSON.stringify(C.lodStat()));
};
