// 过场 CG：直接用游戏场景实时演出。镜头曲线运动、宽银幕黑边、旁白字幕、钟声、影子戏。
// 片头：背景与基础线索（不剧透）。结尾：完整的故事。按住 Tab 跳过。
window.G = window.G || {};
G.Cine = (function () {
  const T = THREE, $ = id => document.getElementById(id);
  const sp = () => (G.SPEED || 1);
  const now = () => performance.now();
  const frame = () => new Promise(r => requestAnimationFrame(r));
  let skipped = false, active = false;
  const SKIP = new Error('skip');
  const chk = () => { if (skipped) throw SKIP; };
  const all = arr => Promise.all(arr.map(p => Promise.resolve(p).catch(e => { if (e === SKIP) return SKIP; throw e; }))).then(rs => { if (rs.includes(SKIP) || skipped) throw SKIP; });
  async function wait(ms) { const t0 = now(); while (now() - t0 < ms / sp()) { chk(); await new Promise(r => setTimeout(r, 40)); } chk(); }
  // 跳过：按住 Tab 两秒（见 menu.js），由那边调用 G.Cine.skip()

  // ---------- 镜头 ----------
  const V = a => new T.Vector3(a[0], a[1], a[2]);
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;      // 三次缓入缓出
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const look = new T.Vector3();
  async function move(o) {
    const cam = G.Main.camera, t0 = now();
    const P0 = V(o.p0), P1 = V(o.p1 || o.p0), L0 = V(o.l0), L1 = V(o.l1 || o.l0);
    const f0 = o.fov0 || 50, f1 = o.fov1 || f0, sh = o.shake ?? 1, fn = o.ease || ease;
    while (true) {
      chk();
      const k = Math.min(1, (now() - t0) / (o.dur / sp())), e = fn(k), tt = now() / 1000;
      cam.position.lerpVectors(P0, P1, e);
      cam.position.x += Math.sin(tt * 0.7) * 0.006 * sh; cam.position.y += Math.sin(tt * 0.93 + 1) * 0.005 * sh; // 手持的轻微晃动
      look.lerpVectors(L0, L1, e); cam.lookAt(look);
      cam.rotation.z += Math.sin(tt * 0.5) * 0.002 * sh;
      cam.fov = f0 + (f1 - f0) * e; cam.updateProjectionMatrix();
      if (o.during) o.during(k);
      if (k >= 1) break;
      await frame();
    }
  }

  // ---------- 字幕、黑屏、片名 ----------
  async function cap(text, hold = 3200, cls = '') {
    const el = $("cineCap"); el.className = "cineCap " + cls; el.innerHTML = G.I18N ? G.I18N.t(text) : text;
    void el.offsetWidth; el.classList.add("show");
    await wait(650);   // 字幕先浮出来，再开口念
    const vd = G.Audio.voice ? await G.Audio.voice(text) : 0; if (vd) hold = Math.max(hold, vd + 300); // 念完再换下一句
    await wait(450 + hold);
    el.classList.remove('show'); await wait(1000);
  }
  async function caps(list) { for (const [t, h, c] of list) await cap(t, h, c); }
  const black = (v, ms = 1200) => { const el = $('cineBlack'); el.style.transition = `opacity ${ms / sp()}ms ease`; el.style.opacity = v ? 1 : 0; return wait(ms); };
  async function title(text, sub) {
    const tr = s => (G.I18N ? G.I18N.t(s) : s);
    const el = $('cineTitle'); el.innerHTML = `<div class="t">${tr(text)}</div>${sub ? `<div class="s">${tr(sub)}</div>` : ''}`;
    void el.offsetWidth; el.classList.add('show'); G.Audio.bell && G.Audio.bell(0.9);
    await wait(4200); el.classList.remove('show'); await wait(1400);
  }

  // ---------- 夜空与北斗（只在 CG 里出现） ----------
  let sky = null;
  function stars(on) {
    if (!sky) {
      sky = new T.Group(); const g = new T.BufferGeometry(), N = 500, pos = [];
      for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 40; pos.push(Math.cos(a) * r, 22 + Math.random() * 14, 6 + Math.sin(a) * r * 0.6); }
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
      const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(220,230,255,0.6)'); gr.addColorStop(1, 'rgba(200,210,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      const tx = new T.CanvasTexture(c);
      sky.add(new T.Points(g, new T.PointsMaterial({ map: tx, size: 0.35, transparent: true, depthWrite: false, color: 0xbfc8e0, fog: false })));
      // 北斗七星：清冷锐利的冬夜星芒（小而亮，带微微闪烁，不再像舞台灯球）
      const D = [[-7, 0], [-4.2, 0.9], [-1.5, 0.7], [0.8, -0.3], [1.5, -3.0], [5.0, -3.5], [5.5, -0.7]];
      D.forEach(([u, v]) => { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, color: new T.Color(1.05, 1.25, 1.65), transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); s.position.set(u * 1.25 + 1, 18 + v * 1.25, -6); s.scale.setScalar(0.42); s.userData.tw = Math.random() * 6; sky.add(s); });
      (function twinkle() { if (sky.visible) sky.children.forEach(o => { if (o.isSprite) o.material.opacity = 0.75 + Math.sin(performance.now() / 700 + o.userData.tw) * 0.2; }); requestAnimationFrame(twinkle); })();
      G.Main.scene.add(sky);
    }
    sky.visible = on;
  }

  // ---------- 开始 / 结束 ----------
  function begin() {
    skipped = false; active = true; G.cineActive = true;
    $('hud').classList.add('cineHide'); $('subtitle').classList.add('cineHide');
    $('cine').classList.add('on'); G.UI.prompt(null);
    if (G.post && G.post.final) G.post.final.uniforms.vig.value = 1.8;
  }
  function end() {
    active = false; G.cineActive = false;
    $('hud').classList.remove('cineHide'); $('subtitle').classList.remove('cineHide');
    $('cine').classList.remove('on'); $('cineSkip').classList.remove('show'); $('cineCap').classList.remove('show'); $('cineCap').innerHTML = ''; $('cineTitle').classList.remove('show');
    $('cineBlack').style.transition = 'opacity 0.6s'; $('cineBlack').style.opacity = 0;
    const cam = G.Main.camera; cam.fov = 68; cam.updateProjectionMatrix();
    if (G.post && G.post.final) G.post.final.uniforms.vig.value = 1.35;
    stars(false);
  }
  const skipHint = () => { const el = $('cineSkip'); el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 4000); };

  // =====================================================================
  // 片头：背景 + 基础线索，不揭底
  // =====================================================================
  async function opening() {
    const W = G.Main.world, R = W.refs, A = G.Audio;
    const shadows = [];
    begin(); $('cineSkip').classList.add('show');   // 片头一开始就淡淡地挂着“按住 Tab 跳过”，一直到片头结束
    try {
      $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 1;
      W.setLight(G.LIGHT.night(G.DAYS[0])); W.set('main', 1); W.set('east', 0); W.set('west', 0); W.set('curtain', 0);
      A.setMood({ music: 'qin', wind: 0.35 }); stars(true);
      await wait(800); A.bell(0.6);
      await cap('腊月。<br>山坳里的沈家村。', 2600, 'big');
      // 天井，仰望北斗
      const yard = move({ p0: [0.4, 1.2, 8.2], p1: [0.2, 1.6, 7.2], l0: [0, 6, 2], l1: [0, 12, -1], dur: 13000, fov0: 58, fov1: 54 });
      await all([yard, (async () => { await black(false, 2200); await caps([['老辈人说，北斗主死。', 2600], ['人的寿数，都记在北斗星上。', 3000]]); })()]);
      // 穿过正门，走进前堂
      const walkIn = move({ p0: [0, 1.5, 5.6], p1: [0, 1.35, 0.4], l0: [0, 1.5, -1], l1: [0, 1.25, -3.0], dur: 12000, fov0: 55, fov1: 46 });
      await all([walkIn, caps([['沈家祠堂里，为家里每一个人，点一盏命灯。', 3200], ['一人一盏。人在灯在。', 2800]])]);
      // 沿着四盏命灯慢慢移过去
      const lamps = move({ p0: [-1.05, 1.32, -2.05], p1: [1.05, 1.3, -2.05], l0: [-0.8, 1.25, -2.6], l1: [0.8, 1.25, -2.6], dur: 11000, fov0: 40, fov1: 38, shake: 0.5 });
      await all([lamps, caps([['诚心的人，能把自己的寿，借给至亲。', 3600], ['祖父常说：灯芯一寸不少，都有去处。', 3600]])]);
      // 子时：一只小手，一只大手
      await black(true, 900);
      R.flameLean = 0; A.setMood({ music: 'qin', wind: 0.15 });
      const watch = move({ p0: [1.9, 1.3, -0.3], p1: [1.6, 1.25, -0.6], l0: [-3.1, 1.3, -0.9], l1: [-3.1, 1.2, -1.2], dur: 17000, fov0: 52, fov1: 48, shake: 0.6 });
      const hands = (async () => {
        await black(false, 1500);
        await cap('子时。', 1600, 'small');
        const a = W.shadow('west', 'child', 2.4, { cut: true }); shadows.push(a); await a.fade(0.75); await a.moveTo(1.2, 0.55);
        W.set('lampBoost', [1, 1.5]); W.set('lampBoost', [3, 0.75]); await wait(1800);
        await a.moveTo(2.7, 0.7); a.fade(0);
        const b = W.shadow('west', 'man', 2.9, { cut: true }); shadows.push(b); await b.fade(0.75); await b.moveTo(1.3, 0.55);
        W.set('lampBoost', [3, 1.3]); W.set('lampBoost', [1, 0.9]); await wait(1600);
        await b.moveTo(2.9, 0.7); b.fade(0);
        await cap('两个人，谁也没有看见谁。', 2600);
      })();
      await all([watch, hands]);
      // 镜头转向后堂的布帘：帘子底下，一盏灯悄悄亮了
      const gap = R.gap; const g0 = gap.material.opacity;
      await move({ p0: [1.6, 1.25, -0.6], p1: [0.2, 1.1, -1.0], l0: [-3.1, 1.2, -1.2], l1: [-2.15, 0.5, -3.3], dur: 6500, fov0: 48, fov1: 40, shake: 0.5,
        during: k => { gap.material.opacity = g0 + k * 0.9; gap.scale.set(1.25 + k * 0.5, 0.3 + k * 0.25, 1); } });
      await wait(1500);
      await black(true, 1600); gap.material.opacity = g0; gap.scale.set(1.25, 0.3, 1);
      A.setMood({ music: 'qin' });
      await caps([
        ['腊月廿一。守祠的祖父，收了一个新徒弟。', 3200],
        ['你叫阿平。<br>你不记得自己是从哪里来的。', 3600],
        ['每天清早，量一量四盏灯的灯芯。<br>门口的规矩，一条也不许破。', 4200],
        ['十天以后，是除夕。<br>按规矩，全家都要来祠堂守岁。', 4200],
      ]);
      await title('寿灯', '祠堂十日');
    } catch (e) { if (e !== SKIP) console.error(e); else G.Audio.stopVoice && G.Audio.stopVoice(); }
    shadows.forEach(s => s.remove()); for (let i = 0; i < 4; i++) W.set('lampBoost', [i, 1]);
    end();
    $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 0; $('fade').style.opacity = 1;
  }

  // =====================================================================
  // 结尾：完整的故事
  // =====================================================================
  async function ending(egg) {
    const W = G.Main.world, R = W.refs, A = G.Audio;
    const shadows = [];
    const roofSnow0 = R.roofSnowLevel || 0;   // 结局门外镜头要屋顶积雪；演完（或跳过）还原成当天的样子
    begin(); skipHint();
    try {
      await black(true, 1100);
      // v3.2 床与棺材来回闪（克制节奏，严格 < 2 Hz 避免光敏不适；仅显现盖白布的七岁平儿与旧薄棺，绝无活人家人）
      W.setLight({ sky: 0x090b10, hemi: 0.16, hemiSky: 0x384658, sun: 0, fill: 0.08, side: 0.08, candles: 0.7, bounce: 0, fog: 0.05, fogColor: 0x090b10 });
      W.set('east', 0); W.set('grandpa', 'none'); W.candleOut(false);
      if (R.coffinLight) { R.coffinLight.visible = true; R.coffinLight.intensity = 6; }
      // 床和棺用同一个机位：从祖父床尾那边斜着看过去，换的只是“那里躺着什么”
      const showBed = (isCoffin, fov) => {
        if (R.beddingGroup) R.beddingGroup.visible = !isCoffin;
        if (R.beddingQuilt) R.beddingQuilt.visible = false;   // 平铺的被子和软枕换成被身子顶起来的那床、头底下的硬枕
        if (R.beddingPillow) R.beddingPillow.visible = false;
        W.show('pingOnBed', !isCoffin);
        W.show('pingCoffin', isCoffin);
        const cam = G.Main.camera;
        cam.position.set(5.85, 1.4, 0.15);
        cam.lookAt(5.4, 0.42, 2.0);
        cam.fov = fov; cam.updateProjectionMatrix();
      };
      const cutFlash = async (isCoffin, holdMs, fov, sfx) => {
        chk();
        showBed(isCoffin, fov);
        $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 0;
        if (sfx) sfx();
        await wait(holdMs);
        $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 1;
        await wait(190);
      };
      showBed(false, 56);
      await black(false, 650);
      await wait(750);
      $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 1;
      await wait(200);
      await cutFlash(true, 680, 54, () => A.knock && A.knock());
      await cutFlash(false, 520, 52);
      await cutFlash(true, 740, 50, () => A.bell && A.bell(0.45));
      await cutFlash(false, 460, 48);
      // 最后一帧定格薄棺，铺盖边蜡烛吹灭归于漆黑
      showBed(true, 46);
      $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 0;
      await wait(720);
      A.blow && A.blow(); W.candleOut(true);
      if (R.coffinLight) R.coffinLight.intensity = 1.4;
      await wait(450);
      await black(true, 1500);
      if (R.beddingGroup) R.beddingGroup.visible = true;
      if (R.beddingQuilt) R.beddingQuilt.visible = true;
      if (R.beddingPillow) R.beddingPillow.visible = true;
      W.show('pingOnBed', false); W.show('pingCoffin', false);
      if (R.coffinLight) { R.coffinLight.intensity = 0; R.coffinLight.visible = false; }
      W.candleOut(false);

      W.setLight(G.LIGHT.night(G.DAYS[9])); A.setMood({ music: 'qin', wind: 0.6 }); W.set('snow', 'fall');
      A.bell(0.7);
      await cap('十二年前，也是除夕。', 2800, 'big');
      // 雪夜的天井：母亲冲出大门
      const snow = move({ p0: [0.6, 1.5, 3.6], p1: [0.1, 1.45, 6.6], l0: [0, 1.4, 8.6], l1: [0, 1.6, 8.8], dur: 15000, fov0: 55, fov1: 50 });
      await all([snow, (async () => { await black(false, 2000); await caps([['七岁的沈平发着高烧。', 2600], ['父亲在外地。母亲连夜走山路，去请郎中。', 3400], ['她没有赶回来。', 2600]]); })()]);
      // 命灯：祖父编出的秘法
      await black(true, 1000); W.set('snow', false); W.set('main', 1);
      A.setMood({ music: 'qin' });
      const lamps = move({ p0: [0.9, 1.6, -0.6], p1: [0.3, 1.35, -1.6], l0: [0, 1.2, -2.6], l1: [-0.3, 1.25, -2.6], dur: 14000, fov0: 50, fov1: 42 });
      await all([lamps, (async () => { await black(false, 1500); await caps([['祖父接受不了。', 2400], ['他借北斗借寿的老话，编出了一个“秘法”：', 3200], ['剪下自己的灯芯，接到亲人的灯上，<br>就能把寿命分给他。', 4000]]); })()]);
      // 第五盏灯（镜头从供台上方掠过，避开供台桌面穿帮，清清楚楚对准暗格里的第五盏灯）
      await black(true, 900);
      W.set('fifthOut', false); W.set('nicheGlow', 1.4);
      const fifth = move({ p0: [-0.2, 1.22, -3.7], p1: [-0.38, 0.88, -4.32], l0: [-0.4, 0.65, -5.2], l1: [-0.4, 0.56, -5.25], dur: 15000, fov0: 48, fov1: 36, shake: 0.4 });
      const story = (async () => {
        await black(false, 1500);
        await cap('他在牌位后面，偷偷为平儿点了第五盏灯。', 3400);
        const m = W.shadow('hall2', 'woman', 2.5, { cut: true }); shadows.push(m); await m.fade(0.6);
        await cap('后来，母亲发现了这盏灯。', 2800);
        await cap('十二年，每天夜里剪下一寸。<br>四千三百八十寸，都给了平儿。', 4200);
        m.fade(0);
      })();
      await all([fifth, story]);
      // 门口的规矩
      await black(true, 900);
      const rules = move({ p0: [1.6, 1.45, 1.6], p1: [1.9, 1.6, 2.55], l0: [1.95, 1.6, 3.2], l1: [1.95, 1.62, 3.2], dur: 14000, fov0: 52, fov1: 40, shake: 0.4 });
      await all([rules, (async () => { await black(false, 1200); await caps([['靠着这些灯芯，平儿的魂一直没有走。', 3200], ['他不记得自己已经死了，只是想留下来。', 3400], ['门口那几条规矩，是他写的。<br>让家人半夜在祠堂里互相躲开，永远不会说破。', 4600]]); })()]);
      // 父子互相剪灯
      await black(true, 900);
      const watch = move({ p0: [1.9, 1.3, -0.3], p1: [1.5, 1.25, -0.7], l0: [-3.1, 1.3, -0.9], l1: [-3.1, 1.2, -1.2], dur: 16000, fov0: 52, fov1: 46, shake: 0.5 });
      const pair = (async () => {
        await black(false, 1200);
        const a = W.shadow('west', 'child', 0.4, { cut: true, flip: true }); const b = W.shadow('west', 'man', 2.8, { cut: true }); shadows.push(a, b);
        a.fade(0.7); await b.fade(0.7);
        await cap('今年腊月，父亲咳了血。', 2600);
        await cap('弟弟剪自己的灯芯给父亲；<br>父亲又偷偷剪回去，给弟弟。', 3800);
        await cap('可是接到别人灯上的灯芯，只有一半能接上。<br>另一半，都被第五盏灯吸走了。', 4600);
        a.fade(0); b.fade(0);
      })();
      await all([watch, pair]);
      // 镜子里的孩子
      await black(true, 900); A.setMood({ music: 'qin' });
      const mirror = move({ p0: [0.2, 1.1, -6.5], p1: [-0.9, 1.15, -6.75], l0: [-1.6, 1.3, -7.05], l1: [-1.6, 1.3, -7.05], dur: 13000, fov0: 48, fov1: 30, shake: 0.3 });
      await all([mirror, (async () => { await black(false, 1500); await caps([['每个人都出于爱。', 2400], ['合在一起，却是一场吞噬。', 3000], ['而那个吃寿的人——', 2400], ['阿平，就是沈平。', 3600, 'big']]); })()]);
      A.bell(0.8);
      // 熄灯，天亮：门外收尾镜头重做（远山层次 + 落雪薄雾 + 暖红灯笼 + 窗格内暖光，旧、暗、自然）
      await black(true, 1500);
      W.set('fifthOut', true); W.set('main', 1); W.set('snow', 'fall'); W.set('roofSnow', 2);
      W.setLight({ sky: 0x3b4452, hemi: 0.42, hemiSky: 0x8ea0b5, sun: 2.0, sunColor: 0xffd098, fill: 0.45, yard: 0.55, yardColor: 0xd8c8b4, lamps: 2.8, candles: 1.4, fog: 0.022, fogColor: 0x3c434e });
      if (R.endingMist) R.endingMist.visible = true;
      if (R.endingWinGlow) { R.endingWinGlow.visible = true; R.endingWinGlow.intensity = 3.2; }
      if (R.paperGlow) { R.paperGlow.color.setHex(0xffb868); R.paperGlow.opacity = 0.52; }
      A.setMood({ music: 'qin', wind: 0.18, birds: true });
      // 从前堂门口一路升起、退到大门外头，回望整座祠堂和后面几层远山
      const dawn = move({ p0: [-0.25, 1.38, 4.1], p1: [0.5, 6.2, 13.5], l0: [0, 1.55, -2.0], l1: [0, 3.6, -8], dur: 17500, fov0: 48, fov1: 50, ease: easeOut });
      await all([dawn, (async () => { await black(false, 2600); await caps([['这一次，他们看见了他。<br>也终于放了手。', 3800], ['放手才是爱。<br>被记住，才是超度。', 4600, 'big']]); })()]);
      // 尾声
      if (egg) {
        await black(true, 1200);
        if (R.endingMist) R.endingMist.visible = false;
        if (R.endingWinGlow) { R.endingWinGlow.intensity = 0; R.endingWinGlow.visible = false; }
        W.set('snow', false);
        W.setLight(G.LIGHT.golden);
        const book = move({ p0: [2.2, 1.45, 1.55], p1: [2.45, 1.2, 1.9], l0: [2.9, 0.8, 2.05], l1: [2.9, 0.8, 2.05], dur: 12000, fov0: 44, fov1: 34, shake: 0.3 });
        await all([book, (async () => { await black(false, 1500); await caps([['年初一的早上，弟弟在名册上，<br>一笔一画补上了哥哥的名字：沈平。', 4200], ['名册的最后一页，<br>是十二年前一行歪歪扭扭的小字：', 3800], ['我想留下来。', 3600, 'big kai']]); })()]);
      } else {
        await cap('年初一的早上，四盏灯都还亮着。<br>祠堂里，再也没有人半夜剪灯芯。', 4200);
      }
      await black(true, 2200);
    } catch (e) { if (e !== SKIP) console.error(e); else G.Audio.stopVoice && G.Audio.stopVoice(); }
    if (R.beddingGroup) R.beddingGroup.visible = true;
    if (R.beddingQuilt) R.beddingQuilt.visible = true;
    if (R.beddingPillow) R.beddingPillow.visible = true;
    W.set('roofSnow', roofSnow0);
    W.show('pingOnBed', false); W.show('pingCoffin', false);
    if (R.coffinLight) { R.coffinLight.intensity = 0; R.coffinLight.visible = false; }
    if (R.endingMist) R.endingMist.visible = false;
    if (R.endingWinGlow) { R.endingWinGlow.intensity = 0; R.endingWinGlow.visible = false; }
    W.candleOut(false);
    shadows.forEach(s => s.remove());
    end();
    $('cineBlack').style.transition = 'none'; $('cineBlack').style.opacity = 0; $('fade').style.opacity = 1;
  }

  return { opening, ending, get active() { return active; }, skip() { if (active) skipped = true; } };
})();
