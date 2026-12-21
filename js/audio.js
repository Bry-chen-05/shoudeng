// 声音全部程序合成，不需要音频文件。目标：有质感、有岁月感，但克制，不刺耳。
//
// 信号流：
//   音乐 → 老磁带处理（轻微走音、饱和、低通、稀疏底噪）→ 长混响 ┐
//   音效 → 小房间混响 ─────────────────────────────────────────┼→ 总线（温暖低通 + 压缩）→ 输出 / 录像
//   环境（屋子底噪、风、木头吱呀、烛芯噼啪）──────────────────┘
window.G = window.G || {};
G.Audio = (function () {
  let ac = null, out = null, dest = null, noiseBuf = null, brownBuf = null;
  let musicIn = null, sfxIn = null, ambIn = null, roomRev = null, hallRev = null;
  let wind = null, drone = null, roomTone = null;
  // ---------- 音量设置：存在本机，下次打开还在 ----------
  const VOL_KEY = "shoudeng.volume";
  const vol = Object.assign({ master: 1, music: 1, voice: 1, sfx: 1 }, (() => { try { return JSON.parse(localStorage.getItem(VOL_KEY)) || {}; } catch (e) { return {}; } })());
  let musicVolG = null, ambVolG = null;
  function applyVol() {
    if (!ac) return; const t = ac.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.05);
    set(out.gain, 0.85 * vol.master); set(musicVolG.gain, vol.music); set(voiceBus.gain, 1.15 * vol.voice); set(sfxIn.gain, 0.9 * vol.sfx); set(ambVolG.gain, vol.sfx);
  }
  let voiceSeq = 0; let curTrack = null, curSrc = null, musicLP = null, musicDuck = null, voiceBus = null, curVoice = null; const musicBuf = {}, voiceBuf = {};
  const b64buf = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
  const normLine = t => String(t).replace(/<br>/g, "，").replace(/<[^>]+>/g, "").replace(/\s+/g, "");
  function findVoice(text, who) {
    const en = !!(G.I18N && G.I18N.isEn && G.VOICES_EN);
    const bank = en ? G.VOICES_EN : G.VOICES;
    if (!bank && !G.VOICES) return null;
    const rawKey = normLine(text);
    const roleHint = !who ? 'narrator' : /祖父|沈老/.test(who) ? 'grandpa' : /母亲|柳氏/.test(who) ? 'mother' : /父亲|沈德/.test(who) ? 'father' : /沈安|小孩|弟弟|井里/.test(who) ? 'boy' : '';
    const pickFrom = b => {
      if (!b) return null;
      const k = (roleHint && b[roleHint + '|' + rawKey]) ? (roleHint + '|' + rawKey) : rawKey;
      return b[k] ? [k, b[k]] : null;
    };
    let hit = pickFrom(bank), usedEn = en && !!hit;
    if (!hit && en) { hit = pickFrom(G.VOICES); usedEn = false; }
    return hit ? { key: hit[0], v: hit[1], usedEn } : null;
  }
  let mood = {}; let nextPhrase = 0, nextRhyme = 0, nextCreak = 0, nextCrackle = 0, gust = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  function reverb(sec, decay, damp) {
    const len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const n = Math.random() * 2 - 1; lp += (n - lp) * (damp + (1 - damp) * (1 - i / len)); d[i] = lp * Math.pow(1 - i / len, decay); }
    }
    const c = ac.createConvolver(); c.buffer = b; return c;
  }
  function init() {
    if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)();
    // 总线：温暖的低通 + 轻压缩
    const warm = ac.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 7200; warm.Q.value = 0.5;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    out = ac.createGain(); out.gain.value = 0.85;
    // 音量设置（暂停菜单里调）：总音量 / 背景音乐 / 台词配音 / 音效
    musicVolG = ac.createGain(); ambVolG = ac.createGain();
    warm.connect(comp); comp.connect(out); out.connect(ac.destination);
    dest = ac.createMediaStreamDestination(); out.connect(dest);
    const bus = warm;
    // 噪声素材
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    let d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    brownBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
    d = brownBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
    // 混响：小房间（音效）与大殿（音乐、钟）
    roomRev = reverb(1.1, 2.6, 0.35); const rg = ac.createGain(); rg.gain.value = 0.22; roomRev.connect(rg); rg.connect(bus);
    hallRev = reverb(3.6, 3.0, 0.25); const hg = ac.createGain(); hg.gain.value = 0.3; hallRev.connect(hg); hg.connect(bus);
    // 音效
    // 音效：统一过一道低通，去掉一切尖锐的高频
    sfxIn = ac.createGain(); sfxIn.gain.value = 0.9; const sfxLP = ac.createBiquadFilter(); sfxLP.type = "lowpass"; sfxLP.frequency.value = 2400; sfxLP.Q.value = 0.4;
    sfxIn.connect(sfxLP); sfxLP.connect(bus); sfxLP.connect(roomRev);
    // 真实配乐：柔和的低通，削掉最亮的那部分；说话时自动压低
    musicLP = ac.createBiquadFilter(); musicLP.type = "lowpass"; musicLP.frequency.value = 5200; musicLP.Q.value = 0.4;
    musicDuck = ac.createGain(); musicDuck.gain.value = 1; musicLP.connect(musicDuck); musicDuck.connect(musicVolG); musicVolG.connect(bus); musicVolG.connect(hallRev);
    // 配音：去掉齿音的尖，带一点点房间感
    voiceBus = ac.createGain(); voiceBus.gain.value = 1.15; const vLP = ac.createBiquadFilter(); vLP.type = "lowpass"; vLP.frequency.value = 7000; vLP.Q.value = 0.4;
    const vRev = ac.createGain(); vRev.gain.value = 0.12; voiceBus.connect(vLP); vLP.connect(bus); vLP.connect(vRev); vRev.connect(roomRev);
    // 音乐：老磁带的味道——轻微走音（调制延迟）、柔和饱和、低通、稀疏底噪
    musicIn = ac.createGain(); musicIn.gain.value = 0.5;
    const wow = ac.createDelay(0.05); wow.delayTime.value = 0.012;
    const wowL = ac.createOscillator(); wowL.frequency.value = 0.45; const wowG = ac.createGain(); wowG.gain.value = 0.0007; wowL.connect(wowG); wowG.connect(wow.delayTime); wowL.start();
    const flut = ac.createOscillator(); flut.frequency.value = 6.3; const flutG = ac.createGain(); flutG.gain.value = 0.00006; flut.connect(flutG); flutG.connect(wow.delayTime); flut.start();
    const sat = ac.createWaveShaper(); const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); } sat.curve = curve;
    const tape = ac.createBiquadFilter(); tape.type = 'lowpass'; tape.frequency.value = 4800; tape.Q.value = 0.3;
    const body = ac.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 220; body.gain.value = 3; body.Q.value = 0.9; // 木头琴身的共鸣
    musicIn.connect(body); body.connect(wow); wow.connect(sat); sat.connect(tape); tape.connect(bus); tape.connect(hallRev);
    // 底噪：极轻的磁带嘶声 + 稀疏的噼啪（只在有音乐时）
    const hiss = ac.createBufferSource(); hiss.buffer = noiseBuf; hiss.loop = true;
    const hissF = ac.createBiquadFilter(); hissF.type = 'bandpass'; hissF.frequency.value = 3800; hissF.Q.value = 0.4;
    const hissG = ac.createGain(); hissG.gain.value = 0; hiss.connect(hissF); hissF.connect(hissG); hissG.connect(bus); hiss.start();
    G.Audio._hiss = hissG;
    // 环境：屋子底噪（几乎听不见的低频空气感）
    ambIn = ac.createGain(); ambIn.gain.value = 1; ambIn.connect(ambVolG); ambVolG.connect(bus);
    applyVol();
    const rt = ac.createBufferSource(); rt.buffer = brownBuf; rt.loop = true;
    const rtF = ac.createBiquadFilter(); rtF.type = 'lowpass'; rtF.frequency.value = 180;
    roomTone = ac.createGain(); roomTone.gain.value = 0.05; rt.connect(rtF); rtF.connect(roomTone); roomTone.connect(ambIn); rt.start();
    // 风：一阵一阵（风雪天）
    const n = ac.createBufferSource(); n.buffer = brownBuf; n.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.value = 400;
    const g = ac.createGain(); g.gain.value = 0; n.connect(bp); bp.connect(g); g.connect(ambIn); n.start();
    wind = { g, bp };
    // 低频嗡鸣（第 6、7 天）
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), dg = ac.createGain(); o1.frequency.value = 55; o2.frequency.value = 82.6; dg.gain.value = 0;
    o1.connect(dg); o2.connect(dg); dg.connect(ambIn); o1.start(); o2.start(); drone = dg;
    setInterval(tick, 300);
  }

  // ---------- 拨弦（Karplus-Strong，加了一点拨片噪声和泛音） ----------
  const cache = {};
  function pluckBuffer(freq) {
    const key = freq.toFixed(1); if (cache[key]) return cache[key];
    const sr = ac.sampleRate, N = Math.floor(sr * 4.5), buf = ac.createBuffer(1, N, sr), d = buf.getChannelData(0);
    const p = Math.max(2, Math.round(sr / freq)), ring = new Float32Array(p);
    for (let i = 0; i < p; i++) ring[i] = Math.random() * 2 - 1;
    for (let k = 0; k < 2; k++) for (let i = 0; i < p; i++) ring[i] = (ring[i] + ring[(i + 1) % p]) * 0.5; // 指肉拨弦，起音柔
    const decay = freq < 180 ? 0.9988 : 0.998; let idx = 0, peak = 0;
    for (let i = 0; i < N; i++) {
      const a = ring[idx], b2 = ring[(idx + 1) % p]; d[i] = a + (i < 300 ? (Math.random() - 0.5) * 0.25 * (1 - i / 300) : 0); // 指甲触弦的一点摩擦
      ring[idx] = (a + b2) * 0.5 * decay; idx = (idx + 1) % p; peak = Math.max(peak, Math.abs(d[i]));
    }
    for (let i = 0; i < N; i++) d[i] /= peak || 1;
    return (cache[key] = buf);
  }
  function pluck(freq, t, vol, slide, dest) {
    const s = ac.createBufferSource(); s.buffer = pluckBuffer(freq);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + 2.6, 0.7);
    if (slide) { s.playbackRate.setValueAtTime(1, t + 0.32); s.playbackRate.linearRampToValueAtTime(slide, t + 0.85); } // 吟猱
    else { // 极轻的揉弦颤音
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 4.5; lg.gain.value = 0.0025; lfo.connect(lg); lg.connect(s.playbackRate); lfo.start(t + 0.4); lfo.stop(t + 4);
    }
    s.connect(f); f.connect(g); g.connect(dest || musicIn); s.start(t); s.stop(t + 4.5);
  }
  // A 羽调五声：A C D E G
  const SCALE = [110, 130.8, 146.8, 164.8, 196, 220, 261.6, 293.7, 329.6, 392];
  function phrase(low) {
    const sc = low ? SCALE.slice(0, 7).map(f => f * 0.75) : SCALE;
    let deg = low ? 3 : pick([4, 5, 6]); let t = ac.currentTime + 0.1; const tempo = low ? 1.35 : 1;
    const n = Math.floor(rand(3, 7));
    pluck(sc[Math.max(0, deg - 5)] || sc[0], t, 0.14);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      if (last) deg = pick([0, 3, 5].filter(x => x < sc.length));
      pluck(sc[deg], t, rand(0.17, 0.24), !last && Math.random() < 0.18 ? 1.06 : (last && Math.random() < 0.4 ? 0.97 : 0));
      if (!last && Math.random() < 0.15) pluck(sc[deg] * 2, t + 0.01, 0.05); // 偶尔带一个泛音
      t += pick([0.55, 0.75, 0.75, 1.1, 1.5]) * tempo;
      deg = Math.max(0, Math.min(sc.length - 1, deg + pick([-2, -1, -1, 1, 1, 2, 0])));
    }
    return t - ac.currentTime;
  }
  // 第 7 天：井里隐约的八音盒童谣（经过一道窄带滤波，像隔着井壁）
  function rhyme() {
    const notes = [659, 587, 659, 784, 659, 587, 523, 587, 659, 523, 440, 523];
    const bpf = ac.createBiquadFilter(); bpf.type = 'bandpass'; bpf.frequency.value = 900; bpf.Q.value = 1.2; bpf.connect(musicIn);
    let t = ac.currentTime + 0.1;
    for (const f of notes) {
      for (const [h, a] of [[1, 1], [2.01, 0.25], [3.02, 0.08]]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f * h;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035 * a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1 / h);
        o.connect(g); g.connect(bpf); o.start(t); o.stop(t + 1.2);
      }
      t += 0.44 + (Math.random() - 0.5) * 0.03;
    }
  }
  function chirp(delay) {
    const t = ac.currentTime + delay; const o = ac.createOscillator(), g = ac.createGain();
    const f = rand(2600, 3800); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.006, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(ambIn); g.connect(hallRev); o.start(t); o.stop(t + 0.1);
  }
  function crackers() { // 远处的鞭炮：隔着几重院子，闷闷的一串
    const k = Math.floor(rand(6, 16));
    for (let i = 0; i < k; i++) noise(0.06, 700, rand(0.015, 0.035), 'lowpass', 0.7, i * rand(0.05, 0.14), hallRev);
  }
  // 老木头的吱呀：摩擦振荡，音高在抖，滤得很暗
  function woodCreak(vol = 0.02) {
    const t = ac.currentTime, dur = rand(0.5, 1.2);
    const o = ac.createOscillator(); o.type = 'sawtooth'; const f0 = rand(70, 120);
    o.frequency.setValueAtTime(f0, t); for (let k = 1; k < 10; k++) o.frequency.linearRampToValueAtTime(f0 * (1 + (Math.random() - 0.5) * 0.25), t + dur * k / 10);
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rand(500, 900); bp.Q.value = 6;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.08); g.gain.setTargetAtTime(0.0001, t + dur * 0.7, 0.12);
    o.connect(bp); bp.connect(g); g.connect(ambIn); g.connect(roomRev); o.start(t); o.stop(t + dur + 0.4);
  }
  function crackle() { // 烛芯轻轻地噼啪一下
    const k = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < k; i++) noise(0.008, 3500, rand(0.01, 0.025), 'bandpass', 2, i * rand(0.03, 0.09), roomRev);
  }

  function tick() {
    if (!ac || ac.state !== 'running') return; const now = ac.currentTime;
    const music = false; // 合成琴声已停用，改用真实配乐（见 music()）
    if (music && now > nextPhrase) {
      const len = phrase(mood.music === 'low');
      nextPhrase = now + len + (mood.music === 'sparse' ? rand(14, 24) : mood.music === 'low' ? rand(10, 16) : rand(8, 14));
    }
    G.Audio._hiss.gain.setTargetAtTime(music ? 0.0035 : 0, now, 1.5);
    if (music && Math.random() < 0.03) noise(0.004, 2500, 0.012, 'highpass', 0.7, 0, null); // 唱片一样的轻微噼啪，很稀
    if (mood.rhyme && now > nextRhyme) { rhyme(); nextRhyme = now + rand(28, 40); }
    if (false && mood.birds && Math.random() < 0.04) for (let i = 0, k = 1 + Math.floor(Math.random() * 3); i < k; i++) chirp(i * 0.14);
    if (mood.crackers && Math.random() < 0.01) crackers();
    // 随机的木头吱呀听着阴森，已去掉
    // 烛芯噼啪、鸟叫、底噪偏尖，已去掉
    gust += (Math.random() - 0.5) * 0.3; gust = Math.max(0, Math.min(1, gust));
    const w = mood.wind || 0;
    wind.g.gain.setTargetAtTime(w * (0.03 + gust * 0.09), now, 0.9);
    wind.bp.frequency.setTargetAtTime(220 + gust * 480, now, 0.9);
    drone.gain.setTargetAtTime(mood.drone ? 0.016 : 0, now, 2);
  }

  function panTarget(pan) {
    if (!pan || !ac || !ac.createStereoPanner) return sfxIn;
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    p.connect(sfxIn);
    return p;
  }
  function noise(dur, freq, vol, type = 'lowpass', q = 0.8, delay = 0, send, pan = 0) {
    if (!ac) return; const t = ac.currentTime + delay; const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(panTarget(pan)); if (send) g.connect(send); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  function tone(freq, dur, vol, type = 'sine', delay = 0, slide, att = 0.005, pan = 0) {
    if (!ac) return; const t = ac.currentTime + delay; const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(panTarget(pan)); o.start(t); o.stop(t + dur + 0.02);
  }

  return {
    get volume() { return Object.assign({}, vol); },
    setVolume(k, v) { vol[k] = Math.max(0, Math.min(1, v)); try { localStorage.setItem(VOL_KEY, JSON.stringify(vol)); } catch (e) {} applyVol(); },
    pause(on) { if (!ac) return; if (on) ac.suspend(); else ac.resume(); },
    init, stream: () => dest && dest.stream, ctx: () => ac, // ctx：测试时用来静音
    // ---------- 真实配乐（Silverman Sound，CC BY 4.0）：循环播放，按天切换，切换时淡入淡出 ----------
    music(kind) {
      if (!ac || !G.MUSIC) return;
      const want = kind && kind !== 'none' ? 'day' : null; // 全程只用一首安静的曲子
      if (want === curTrack) return; curTrack = want;
      const t = ac.currentTime;
      if (curSrc) { const g = curSrc.g; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 1.2); const s = curSrc.s; setTimeout(() => { try { s.stop(); } catch (e) {} }, 6000); curSrc = null; }
      if (!want) return;
      const play = buf => {
        if (curTrack !== want) return;
        const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
        const g = ac.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.17, ac.currentTime, 3);
        s.connect(g); g.connect(musicLP); s.start(); curSrc = { s, g };
      };
      if (musicBuf[want]) play(musicBuf[want]);
      else ac.decodeAudioData(b64buf(G.MUSIC[want])).then(b => { musicBuf[want] = b; play(b); }).catch(e => console.warn('music', e));
    },
    // ---------- 台词配音：按当前语言（中/英）、角色与台词文字找到对应的录音，返回时长（毫秒） ----------
    hasVoice(text, who) { return !!findVoice(text, who); },
    async voice(text, who) {
      if (!ac) return 0;
      const my = ++voiceSeq; this.stopVoice();   // 新的一句开始，上一句立刻停，绝不叠在一起
      if (G.skipFast) return 0;   // 正在快进跳过剧情：不念
      const found = findVoice(text, who);
      if (!found) return 0;
      const { key, v, usedEn } = found;
      const cacheKey = (usedEn ? 'en|' : 'zh|') + key;
      const [role, b64] = v; const rate = { grandpa: 0.97, father: 1, mother: 1, boy: 1.04, narrator: 1 }[role] || 1;
      let buf = voiceBuf[cacheKey];
      if (!buf) { try { buf = voiceBuf[cacheKey] = await ac.decodeAudioData(b64buf(b64)); } catch (e) { return 0; } }
      if (my !== voiceSeq) return 0;   // 解码的这一会儿又有新的一句要念了，这句就不念了
      this.stopVoice();
      const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
      // 各角色录音响度不一样（实测有声部分的均值，英文父亲比旁白小 4～5 dB、男孩和母亲大 4 dB；中文男孩偏小），按语言和角色拉平
      const ROLE_DB = usedEn ? { boy: -3.9, father: 4.5, mother: -3.9, grandpa: 0, narrator: 0 } : { boy: 2.6, grandpa: 1.4, father: -2.4, mother: -0.9, narrator: 0 };
      const g = ac.createGain(); g.gain.value = (role === 'narrator' ? 0.85 : 1) * Math.pow(10, (ROLE_DB[role] || 0) / 20);
      s.connect(g); g.connect(voiceBus); s.start(); curVoice = s;
      // 说话时配乐自动让一让（先取消旧的包络，避免连续台词打架）
      if (musicDuck) {
        const t = ac.currentTime, d = buf.duration / rate;
        musicDuck.gain.cancelScheduledValues(t);
        musicDuck.gain.setTargetAtTime(0.55, t, 0.15);
        musicDuck.gain.setTargetAtTime(1, t + d, 0.6);
      }
      return (buf.duration / rate) * 1000;
    },
    stopVoice() {
      if (curVoice) { try { curVoice.stop(); } catch (e) {} curVoice = null; }
      if (ac && musicDuck) { const t = ac.currentTime; musicDuck.gain.cancelScheduledValues(t); musicDuck.gain.setTargetAtTime(1, t, 0.35); }
    },
    // 换一种氛围：{ music: 'qin'|'sparse'|'low'|'none', wind: 0~1, birds, crackers, rhyme, drone, creak }
    setMood(m) { mood = m || {}; if (ac) { nextPhrase = ac.currentTime + 2.5; nextRhyme = ac.currentTime + 6; } this.music(mood.music); },
    // 材质感知脚步：室内老木板 / 天井青石 / 雪地吱嘎 / 阁楼空心房梁
    step(surface = 'wood') {
      const v = rand(0.85, 1.15);
      if (surface === 'snow') {
        noise(0.11, rand(1500, 2200), 0.042 * v, 'bandpass', 0.9);
        noise(0.07, rand(3200, 4600), 0.018 * v, 'highpass', 0.7, 0.018);
        tone(rand(65, 82), 0.08, 0.026 * v, 'sine', 0, 48, 0.004);
      } else if (surface === 'stone') {
        tone(rand(105, 128), 0.065, 0.046 * v, 'triangle', 0, 68, 0.002);
        noise(0.045, rand(1350, 1900), 0.042 * v, 'bandpass', 1.6);
        noise(0.02, 3800, 0.012 * v, 'highpass');
      } else if (surface === 'attic') {
        tone(rand(68, 86), 0.13, 0.062 * v, 'sine', 0, 44, 0.004);
        noise(0.08, rand(620, 960), 0.036 * v, 'bandpass', 1.4);
        if (Math.random() < 0.35) woodCreak(0.014 * v);
      } else {
        tone(rand(80, 100), 0.09, 0.05 * v, 'sine', 0, 55, 0.003);
        noise(0.06, rand(900, 1400), 0.035 * v, 'bandpass', 1.2);
        noise(0.025, 3500, 0.008 * v, 'highpass');
      }
    },
    // 子时屏风后极低频克制心跳（佩戴耳机时营造屏息紧张感）
    heartbeat(vol = 0.055) {
      tone(54, 0.14, vol, 'sine', 0, 38, 0.012);
      tone(46, 0.18, vol * 0.68, 'sine', 0.21, 34, 0.014);
    },
    // 铜锁的齿轮：清脆的一下，带一点金属余韵
    tick() { noise(0.012, 4200, 0.06, 'bandpass', 6); tone(2650 + Math.random() * 200, 0.12, 0.008); },
    // 锁打不开：沉闷的一磕
    clunk() { tone(95, 0.22, 0.09, 'triangle', 0, 70); noise(0.09, 500, 0.06, 'lowpass', 1, 0, roomRev); },
    // 锁打开：两声咔哒 + 一点金属的嗡
    unlock() { noise(0.02, 3600, 0.07, 'bandpass', 5); noise(0.03, 2600, 0.07, 'bandpass', 5, 0.11); tone(1320, 0.5, 0.012, 'sine', 0.12); tone(1760, 0.35, 0.006, 'sine', 0.12); },
    // 五声铜铃（北斗七星连星机关：左耳→右耳立体声像递增）
    chime(idx = 0) { const f = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66][idx % 7], pan = -0.66 + (idx % 7) * 0.22; tone(f, 0.85, 0.055, 'sine', 0, null, 0.005, pan); tone(f * 2, 0.4, 0.015, 'triangle', 0, null, 0.005, pan); },
    // 木牌位摩擦滑动（按槽位做左右立体声像）
    slide(pan = 0) { noise(0.14, 520, 0.055, 'bandpass', 2.2, 0, null, pan); tone(140, 0.12, 0.025, 'triangle', 0, 110, 0.005, pan); },
    // 抽屉：木头在木头上滑
    drawer() { noise(0.42, 260, 0.08, 'lowpass', 3); noise(0.4, 900, 0.02, 'bandpass', 2); tone(120, 0.12, 0.05, 'triangle', 0.4); },
    // 剪灯芯：远处轻轻的“咔嚓”，闷一点，不尖
    snip() { noise(0.018, 1500, 0.035, 'bandpass', 3, 0, roomRev); noise(0.012, 1100, 0.025, 'bandpass', 3, 0.06, roomRev); },
    // 纸：沙沙两下
    paper() { for (let i = 0; i < 3; i++) noise(rand(0.05, 0.1), rand(3000, 5200), rand(0.015, 0.03), 'highpass', 0.6, i * rand(0.04, 0.08)); },
    // 门轴：老木门慢慢转开
    creak() { woodCreak(0.035); setTimeout(() => woodCreak(0.025), 450); noise(0.9, 240, 0.03, 'lowpass', 1, 0, roomRev); },
    // 小孩跑开的脚步：轻，一串，越来越远
    patter() { for (let i = 0; i < 6; i++) { const v = 1 - i / 7; noise(0.04, 1100, 0.03 * v, 'bandpass', 1, i * 0.15, roomRev); } },
    // 记下线索：两声轻拨
    clue() { tone(196, 1.2, 0.035, "sine", 0, null, 0.04); tone(147, 1.6, 0.03, "sine", 0.22, null, 0.05); }, // 记下线索：两声低低的“嗡”
    blow() { noise(0.5, 500, 0.05, "lowpass", 0.6); noise(0.35, 900, 0.02, "bandpass", 0.8, 0.05); }, // 吹灭蜡烛：一口气
    knock() { tone(110, 0.12, 0.06, 'sine', 0, 80); noise(0.08, 400, 0.05, 'lowpass', 1, 0, roomRev); },
    // 古钟：一组不成谐波的分音，长长地衰减下去（过场里用）
    bell(vol = 0.7) {
      if (!ac) return; const t = ac.currentTime, f0 = 92;
      [[0.5, 0.5, 9], [1, 1, 7], [1.19, 0.5, 6], [1.56, 0.35, 5], [2, 0.4, 4.5], [2.74, 0.25, 3.5], [3.76, 0.15, 2.5], [5.4, 0.08, 1.6]].forEach(([r, a, d]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f0 * r * (1 + (Math.random() - 0.5) * 0.004);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * a * vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(sfxIn); g.connect(hallRev); o.start(t); o.stop(t + d + 0.1);
      });
      noise(0.08, 1200, 0.04 * vol, 'bandpass', 1, 0, hallRev);
    },
  };
})();
