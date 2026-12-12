
/* ================= 聲音：全部用 Web Audio 即時合成 (沒有音效檔，不用處理版權) =================
   環境音 (城市低鳴、雨聲)、腳步、跳躍落地、滑板車馬達、煙火、蓋章、店家卡片、Agent 回答提示、背景音樂。
   瀏覽器規定要先有點擊或按鍵才能出聲，所以第一次互動時才啟動。設定 (音效、音樂、音量) 記在瀏覽器。 */
const SND = (() => {
  const P = (() => { try { return JSON.parse(localStorage.getItem('etfcity.sound') || 'null') || {}; } catch (e) { return {}; } })();
  const S = { sfx: P.sfx ?? true, music: P.music ?? true, vol: P.vol ?? 0.7, ctx: null, master: null, sfxBus: null, musicBus: null, amb: null, rainG: null, ride: null, noise: null,
    lastPhase: 0, air: false, ambOn: P.amb ?? true, nextNote: 0, step: 0, chord: 0 };
  const save = () => { try { localStorage.setItem('etfcity.sound', JSON.stringify({ sfx: S.sfx, music: S.music, vol: S.vol, amb: S.ambOn })); } catch (e) {} };
  const AC = window.AudioContext || window.webkitAudioContext, GAIN = 2.5;   // 合成的聲音偏小，整體放大

  function noiseBuf(ctx, sec = 2, brown = false) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    // 迴圈接縫：最後 0.2 秒和開頭交叉淡化，循環播放時不會每隔幾秒「喀」一聲
    const n = Math.floor(ctx.sampleRate * 0.2); for (let i = 0; i < n; i++) { const t = i / n, j = d.length - n + i; d[j] = d[j] * (1 - t) + d[i] * t; }
    return b;
  }
  function loopNoise(brown, type, freq, q = 0.7) {
    const s = S.ctx.createBufferSource(); s.buffer = noiseBuf(S.ctx, 3, brown); s.loop = true;
    const f = S.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = S.ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(S.sfxBus); s.start(); return { s, f, g };
  }
  function start() {
    if (S.ctx || !AC) return;
    const ctx = S.ctx = new AC();
    S.master = ctx.createGain(); S.master.gain.value = S.vol * GAIN; S.master.connect(ctx.destination);
    S.an = ctx.createAnalyser(); S.an.fftSize = 2048; S.master.connect(S.an);   // 測試用：量目前的音量
    S.sfxBus = ctx.createGain(); S.sfxBus.gain.value = S.sfx ? 1 : 0; S.sfxBus.connect(S.master);
    S.musicBus = ctx.createGain(); S.musicBus.gain.value = S.music ? 0.32 : 0; S.musicBus.connect(S.master);
    S.noise = noiseBuf(ctx, 1);
    // 環境音 (2026-12-03 改)：原本是一直開著的低頻雜訊 (小喇叭聽起來像電流聲)，改成只有車子從旁邊經過時才有的「咻」聲，白天在公園有鳥叫
    S.amb = loopNoise(false, 'bandpass', 700, 0.6);   // 車子經過的風切聲 (依最近一台車的距離調大小)
    S.rainG = loopNoise(false, 'bandpass', 3200, 0.5); // 雨聲
    // 滑板車：兩個振盪器 (馬達的嗡嗡聲) 加上輪子的摩擦聲
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), mf = ctx.createBiquadFilter(), mg = ctx.createGain();
    o1.type = 'triangle'; o2.type = 'sine'; mf.type = 'lowpass'; mf.frequency.value = 500; mg.gain.value = 0;   // 柔和的馬達聲 (原本鋸齒波聽起來像電流聲)
    o1.connect(mf); o2.connect(mf); mf.connect(mg).connect(S.sfxBus); o1.start(); o2.start();
    // 煞車：輪子摩擦的沙沙聲 (帶通雜訊) 加上很小聲的煞車皮尖音
    const sq = ctx.createOscillator(), sqg = ctx.createGain(); sq.type = 'sine'; sq.frequency.value = 2300; sqg.gain.value = 0; sq.connect(sqg).connect(S.sfxBus); sq.start();
    S.ride = { o1, o2, g: mg, wheel: loopNoise(false, 'bandpass', 700, 0.8), rub: loopNoise(false, 'bandpass', 1500, 1.4), sq, sqg, braking: false };
    S.nextNote = ctx.currentTime + 0.5;
    requestAnimationFrame(loop);
  }
  function unlock() { start(); if (S.ctx && S.ctx.state !== 'running') S.ctx.resume(); }
  ['pointerdown', 'keydown', 'touchend', 'click'].forEach(ev => addEventListener(ev, unlock, { passive: true }));
  // 載入畫面時先把整套聲音 (雜訊、滑板車、音樂排程) 建好，這時還是靜音的暫停狀態；回傳 true 代表還要等使用者點一下
  function prepare() { try { start(); } catch (e) { console.warn('audio prepare', e); } return !!S.ctx && S.ctx.state !== 'running'; }

  const ramp = (p, v, t = 0.15) => { if (S.ctx) p.setTargetAtTime(v, S.ctx.currentTime, t); };
  function burst({ freq = 800, type = 'bandpass', q = 1, dur = 0.12, gain = 0.3, at = 0, slide = 0 } = {}) {
    if (!S.ctx || !S.sfx) return;
    const t = S.ctx.currentTime + at, s = S.ctx.createBufferSource(), f = S.ctx.createBiquadFilter(), g = S.ctx.createGain();
    s.buffer = S.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(S.sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  function tone(freq, { at = 0, dur = 0.35, gain = 0.18, type = 'sine', bus = S.sfxBus, attack = 0.005, to = 0 } = {}) {
    if (!S.ctx || (bus === S.sfxBus && !S.sfx) || (bus === S.musicBus && !S.music)) return;
    const t = S.ctx.currentTime + at, o = S.ctx.createOscillator(), g = S.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }

  // 每一格畫面：依角色狀態調整環境音、腳步、滑板車
  function loop() {
    requestAnimationFrame(loop);
    if (!S.ctx || S.ctx.state !== 'running') return;
    const night = typeof timeH === 'number' && (timeH >= 19 || timeH < 6);
    let near = 1e9, nv = 0; if (typeof CARS !== 'undefined') for (const c of CARS) { const d = Math.hypot(c.g.position.x - ME.x, c.g.position.z - ME.z); if (d < near) { near = d; nv = c.v; } }
    const pass = Math.max(0, 1 - near / 14) * Math.min(1, nv / 6);
    ramp(S.amb.g.gain, S.sfx && S.ambOn ? 0.014 * pass * pass : 0, 0.25); ramp(S.amb.f.frequency, 500 + 600 * pass, 0.3);
    // 白天在公園裡偶爾有鳥叫
    if (S.sfx && S.ambOn && !night && typeof inPark === 'function' && inPark(ME.x, ME.z) && Math.random() < 0.004) { const f0 = 2600 + Math.random() * 1400; for (let k = 0, n = 2 + (Math.random() * 3 | 0); k < n; k++) tone(f0 * (1 + k * 0.04), { at: k * 0.11, dur: 0.09, gain: 0.03, to: f0 * 1.35 }); }
    ramp(S.rainG.g.gain, S.sfx && rain.visible ? 0.04 : 0, 0.6);
    const riding = ME.ride && ME.y <= 0.001, v = riding ? ME.speed : 0;
    // 滑板車 (2026-12-01 調小聲)：煞車時馬達斷電變小聲，換成摩擦聲；速度越快摩擦越大聲
    const br = riding ? ME.brake : 0, rub = br * Math.min(1, v / 6);
    ramp(S.ride.o1.frequency, 120 + v * 14, 0.1); ramp(S.ride.o2.frequency, 240 + v * 28, 0.1);
    ramp(S.ride.g.gain, riding && v > 0.3 ? Math.min(0.016, v * 0.0011) * (1 - 0.75 * br) : 0, 0.15);   // 停著的時候不出聲
    ramp(S.ride.wheel.g.gain, riding ? Math.min(0.022, v * 0.0015) : 0, 0.12);
    ramp(S.ride.rub.g.gain, 0.05 * rub, 0.06); ramp(S.ride.rub.f.frequency, 900 + v * 70, 0.1);
    ramp(S.ride.sqg.gain, v > 3 ? 0.004 * rub : 0, 0.08); ramp(S.ride.sq.frequency, 1900 + v * 45, 0.1);
    const brNow = riding && ME.brake > 0.15 && v > 1;
    if (brNow && !S.ride.braking) burst({ freq: 3200, type: 'highpass', dur: 0.04, gain: 0.08 });   // 按下煞車的「喀」
    S.ride.braking = brNow;
    // 腳步：走路動畫每半個週期 (sin 變號) 踩一步
    const sn = Math.sin(ME.phase);
    if (!ME.ride && ME.y <= 0.001 && ME.speed > 0.5 && Math.sign(sn) !== Math.sign(S.lastPhase)) {
      const run = ME.speed > 6;
      burst({ freq: (run ? 520 : 420) * (0.85 + Math.random() * 0.3), type: 'lowpass', q: 0.9, dur: run ? 0.09 : 0.07, gain: run ? 0.7 : 0.45 });
      burst({ freq: 2400, type: 'highpass', dur: 0.03, gain: run ? 0.1 : 0.06 });
    }
    S.lastPhase = sn;
    // 跳躍與落地
    if (ME.y > 0.05 && !S.air) { S.air = true; burst({ freq: 500, type: 'bandpass', q: 0.8, dur: 0.22, gain: 0.08, slide: 3 }); }
    if (ME.y <= 0.001 && S.air) { S.air = false; burst({ freq: 260, type: 'lowpass', dur: 0.14, gain: 0.35 }); }
    music();
  }

  // 背景音樂：五聲音階的輕柔琶音，四個和弦輪流，事先排好接下來半秒的音
  const CHORDS = [[261.6, 329.6, 392.0, 523.3], [220.0, 261.6, 329.6, 440.0], [174.6, 220.0, 261.6, 349.2], [196.0, 246.9, 293.7, 392.0]];
  const PENTA = [523.3, 587.3, 659.3, 784.0, 880.0];
  function music() {
    if (!S.music) { S.nextNote = S.ctx.currentTime + 0.2; return; }
    const beat = 0.42;
    while (S.nextNote < S.ctx.currentTime + 0.5) {
      const at = S.nextNote - S.ctx.currentTime, ch = CHORDS[S.chord], k = S.step % 8;
      if (k === 0) { tone(ch[0] / 2, { at, dur: beat * 7, gain: 0.16, type: 'triangle', bus: S.musicBus, attack: 0.08 }); tone(ch[2] / 2, { at, dur: beat * 7, gain: 0.08, type: 'sine', bus: S.musicBus, attack: 0.1 }); }
      tone(ch[[0, 1, 2, 3, 2, 1, 2, 3][k]], { at, dur: beat * 1.6, gain: 0.07, type: 'sine', bus: S.musicBus });
      if (k % 4 === 2 && Math.random() < 0.55) tone(PENTA[(Math.random() * PENTA.length) | 0], { at: at + beat / 2, dur: beat * 2, gain: 0.045, type: 'sine', bus: S.musicBus });
      S.nextNote += beat; S.step++; if (S.step % 8 === 0) S.chord = (S.chord + 1) % CHORDS.length;
    }
  }

  const api = {
    get state() { return { on: !!S.ctx, running: S.ctx ? S.ctx.state : 'off', sfx: S.sfx, music: S.music, vol: S.vol }; },
    unlock, prepare,
    level() { if (!S.an) return 0; const a = new Float32Array(S.an.fftSize); S.an.getFloatTimeDomainData(a); return a.reduce((m, x) => Math.max(m, Math.abs(x)), 0); },
    _ambient(on) { S.ambOn = on; },   // 測試用：暫時關掉環境音
    setAmb(on) { S.ambOn = on; save(); syncUi(); },
    setSfx(on) { S.sfx = on; save(); if (S.sfxBus) ramp(S.sfxBus.gain, on ? 1 : 0, 0.05); syncUi(); },
    setMusic(on) { S.music = on; save(); if (S.musicBus) ramp(S.musicBus.gain, on ? 0.32 : 0, 0.3); syncUi(); },
    setVol(v) { S.vol = Math.max(0, Math.min(1, v)); save(); if (S.master) ramp(S.master.gain, S.vol * GAIN, 0.05); syncUi(); },
    pop(dist = 0) {   // 煙火：一聲悶悶的爆開加上幾下輕的劈啪聲，越遠越小聲 (2026-12-03：原本的高頻劈啪聲聽起來像電流雜音)
      if (!S.ctx) return; const k = Math.max(0, 1 - dist / 60); if (k <= 0.02) return; const at = 0.05 + Math.random() * 0.25;
      burst({ freq: 160, type: 'lowpass', dur: 0.45, gain: 0.45 * k, at });
      for (let i = 0; i < 3; i++) burst({ freq: 1400 + Math.random() * 900, type: 'bandpass', q: 1.2, dur: 0.06, gain: 0.04 * k, at: at + 0.25 + Math.random() * 0.5 });
    },
    stamp() { tone(784, { dur: 0.3, gain: 0.3, type: 'triangle' }); tone(1046.5, { at: 0.13, dur: 0.55, gain: 0.3, type: 'triangle' }); },
    card() { tone(1318.5, { dur: 0.3, gain: 0.14 }); tone(1760, { at: 0.05, dur: 0.35, gain: 0.1 }); },
    msg() { tone(880, { dur: 0.14, gain: 0.14, to: 1175 }); },
    send() { burst({ freq: 1800, type: 'bandpass', q: 2, dur: 0.06, gain: 0.25 }); },
    shutter() { burst({ freq: 2600, type: 'highpass', dur: 0.03, gain: 0.25 }); burst({ freq: 1800, type: 'bandpass', q: 2, dur: 0.05, gain: 0.2, at: 0.07 }); },   // 手機拍照的快門聲
    snore() { burst({ freq: 170, type: 'lowpass', q: 0.7, dur: 1.1, gain: 0.3 }); burst({ freq: 380, type: 'bandpass', q: 3, dur: 0.9, gain: 0.05, at: 0.12, slide: 0.7 }); },   // 睡公園的打呼
    jiao(k = 1) { burst({ freq: 900 + Math.random() * 300, type: 'bandpass', q: 4, dur: 0.07, gain: 0.32 * k }); burst({ freq: 1500, type: 'bandpass', q: 6, dur: 0.05, gain: 0.12 * k, at: 0.09 }); },   // 筊杯落地的「喀」(木頭)
    bell() { for (const [f, g] of [[523, 0.12], [1046, 0.05], [1568, 0.03]]) tone(f, { dur: 2.2, gain: g, type: 'sine', attack: 0.01 }); },   // 廟裡的磬
    bus() { tone(659, { dur: 0.35, gain: 0.12, type: 'triangle' }); tone(523, { at: 0.32, dur: 0.5, gain: 0.12, type: 'triangle' }); },   // 觀光巴士到站
    ride(on) { tone(on ? 330 : 440, { dur: 0.15, gain: 0.08, type: 'square', to: on ? 440 : 330 }); },
  };
  function syncUi() {
    const a = document.getElementById('sfxOn'), m = document.getElementById('musicOn'), v = document.getElementById('vol'), am = document.getElementById('ambOn');
    if (am) am.checked = S.ambOn; if (a) a.checked = S.sfx; if (m) m.checked = S.music; if (v) v.value = String(Math.round(S.vol * 100));
    const b = document.getElementById('muteBtn'); if (b) { const off = !S.sfx && !S.music; b.textContent = off ? '開聲音' : '靜音'; b.setAttribute('aria-pressed', String(off)); }
  }
  document.getElementById('sfxOn')?.addEventListener('change', e => { unlock(); api.setSfx(e.target.checked); });
  document.getElementById('ambOn')?.addEventListener('change', e => { unlock(); api.setAmb(e.target.checked); });
  document.getElementById('musicOn')?.addEventListener('change', e => { unlock(); api.setMusic(e.target.checked); });
  document.getElementById('vol')?.addEventListener('input', e => { unlock(); api.setVol(+e.target.value / 100); });
  document.getElementById('muteBtn')?.addEventListener('click', () => { unlock(); const off = !S.sfx && !S.music; api.setSfx(off); api.setMusic(off); });
  syncUi();
  return api;
})();
window.SFX = SND;
