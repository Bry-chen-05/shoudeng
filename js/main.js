// 启动、渲染循环、输入、互动检测。
window.G = window.G || {};
(function () {
  const T = THREE, UI = G.UI, $ = id => document.getElementById(id);
  const canvas = $('c');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // 分辨率：Retina 屏按 1.5 倍渲染（2 倍时像素多出近一倍，肉眼几乎看不出差别）；掉帧时自动再降
  let dpr = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.physicallyCorrectLights = true;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   // 阴影每 3 帧重算一次（烛光阴影本来就在晃，看不出差别）

  const scene = new T.Scene();
  scene.background = new T.Color(0xc4c9cb);
  const camera = new T.PerspectiveCamera(68, innerWidth / innerHeight, 0.03, 120);

  const world = G.World.build(scene, renderer);
  world.loadAssets().catch(e => console.error("模型载入失败", e));
  // ---------- 后期：HDR → 辉光 → 电影色调映射、暗角、胶片颗粒（不兼容 WebGL2/HalfFloat 时自动降级） ----------
  let composer = null, finalPass = null;
  if (T.EffectComposer && T.UnrealBloomPass) {
    try {
      const isGL2 = !!renderer.capabilities.isWebGL2;
      const rtOpts = isGL2 ? { type: T.HalfFloatType, samples: 4 } : { type: T.UnsignedByteType };
      const rt = new T.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), rtOpts);
      const cmp = new T.EffectComposer(renderer, rt);
      cmp.addPass(new T.RenderPass(scene, camera));
      const bloom = new T.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 1.0, 0.85, 0.88);
      cmp.addPass(bloom); G.bloom = bloom;
      const fp = new T.ShaderPass({
        uniforms: { tDiffuse: { value: null }, exposure: { value: 0.8 }, time: { value: 0 }, vig: { value: 1.35 }, grain: { value: 0.04 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `
          uniform sampler2D tDiffuse; uniform float exposure, time, vig, grain; varying vec2 vUv;
          vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
          vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
          float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main(){
            vec2 dc = (vUv - 0.5) * 0.0025;                     // 画面边缘一点点色散
            vec3 c = vec3(texture2D(tDiffuse, vUv + dc).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - dc).b) * exposure;
            c = aces(c);
            float l = dot(c, vec3(0.299, 0.587, 0.114));
            c = mix(vec3(l), c, mix(0.6, 1.05, smoothstep(0.05, 0.5, l)));  // 暗处去饱和，亮处（烛火、灯笼、红色）保留
            c *= mix(vec3(0.82, 0.95, 0.98), vec3(1.06, 0.97, 0.88), smoothstep(0.0, 0.55, l)); // 暗部偏青冷、亮部偏暖
            c = c * c * (3.0 - 2.0 * c) * 0.22 + c * 0.78;    // 一点点对比，不让画面发硬
            float d = distance(vUv, vec2(0.5)); c *= mix(1.0, smoothstep(0.85, 0.2, d), 0.55 * vig); // 暗角
            c = srgb(clamp(c, 0.0, 1.0));
            c += (hash(vUv * 900.0 + time) - 0.5) * grain;   // 胶片颗粒
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      cmp.addPass(fp);
      renderer.toneMapping = T.NoToneMapping; renderer.outputEncoding = T.LinearEncoding;
      composer = cmp; finalPass = fp;
    } catch (e) {
      console.warn('后期特效降级为直接渲染', e);
      composer = null; finalPass = null;
      renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputEncoding = T.sRGBEncoding;
    }
  }
  G.post = { get composer() { return composer; }, final: finalPass };
  const player = new G.Player(camera);
  player.pos.set(0, 0, 1.9); player.yaw = 0;
  player.onStep = () => {
    const surf = player.level >= 1 ? 'attic'
      : player.pos.z > 3.85 ? (world.refs.snowGround ? 'snow' : 'stone')
      : 'wood';
    G.Audio.step(surf);
  };
  const story = G.Story(world, player, camera);
  // 手里的烛台：挂在镜头右下方
  scene.add(camera);
  const hand = null; // 手持烛台已去掉（挡视线）：改由各房间里的蜡烛照亮
  // 手里拿着的东西：画面右下角（香烛、扫帚、竹竿、铁钎、钥匙），走路时轻轻晃
  const HELD_IDS = ['candles', 'broom', 'pole', 'rod', 'key', 'smallKey', 'wellKey'];
  const heldG = new T.Group(); heldG.position.set(0.24, -0.22, -0.46); camera.add(heldG); let heldId = null;
  function updateHeld() {
    const items = Object.keys(story.S.items); const want = items.reverse().find(k => HELD_IDS.includes(k)) || null;   // 最后拿到的那件
    if (want !== heldId) { heldId = want; heldG.clear(); const m = want && world.heldModel(want); if (m) heldG.add(m); }
    heldG.visible = !!heldId && started && !UI.panelOpen && !G.cineActive && !story.hiding && !story.locked;
    heldG.position.y = -0.22 + Math.sin(player.bob * 2) * 0.008 * player.moving; heldG.position.x = 0.24 + Math.sin(player.bob) * 0.006 * player.moving;
  }

  // ---------- 灯光池 ----------
  // 场景里有三十多盏烛火、灯笼的点光源，每个像素都要把它们算一遍，很费。
  // 原来的灯都留着、照常闪烁，但不直接参与渲染；每帧挑离镜头最近、最亮的 10 盏，
  // 把它们的位置、颜色、亮度抄到 10 盏“替身灯”上。灯的总数固定，所以开关灯也不会触发着色器重编译（那会卡一下）。
  const lightPool = (() => {
    const K = 10, virt = [], pool = [], wp = new T.Vector3(), cam = new T.Vector3(), cand = [];
    scene.traverse(o => { if (o.isPointLight && !o.castShadow) virt.push(o); });
    for (const v of virt) v.layers.set(31);
    for (let i = 0; i < K; i++) { const l = new T.PointLight(0xffffff, 0, 1, 2); scene.add(l); pool.push(l); }
    const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    return () => {
      camera.getWorldPosition(cam); cand.length = 0;
      for (const v of virt) {
        if (v.intensity <= 0.001 || !shown(v)) continue;
        v.getWorldPosition(wp); const d = wp.distanceTo(cam), r = v.distance || 8;
        if (d > r + 7) continue;                                    // 照不到你看得见的地方
        cand.push({ v, s: v.intensity * r * r / (d * d + 1), x: wp.x, y: wp.y, z: wp.z });
      }
      cand.sort((a, b) => b.s - a.s);
      for (let i = 0; i < K; i++) {
        const l = pool[i], c = cand[i];
        if (!c) { l.intensity = 0; continue; }
        l.position.set(c.x, c.y, c.z); l.color.copy(c.v.color); l.intensity = c.v.intensity; l.distance = c.v.distance; l.decay = c.v.decay;
      }
    };
  })();
  // 掉帧时自动降分辨率（最多降到 1 倍）
  let ftAvg = 16, ftCheck = 0;
  function adapt(dt) {
    ftAvg += (dt * 1000 - ftAvg) * 0.05; ftCheck += dt;
    autoQuality(dt);
    if (ftCheck > 3 && ftAvg > 24 && dpr > 1.0) { dpr = Math.max(1.0, dpr - 0.25); renderer.setPixelRatio(dpr); if (composer) { composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight); } ftCheck = 0; ftAvg = 16; }
  }
  // ---------- 画质：高 / 低（低：关辉光、关投影、分辨率最多 1 倍）。低配电脑掉到 30 帧以下会自动切到低，暂停菜单里也能手动切 ----------
  const QKEY = 'shoudeng.quality';
  let quality = (() => { try { return localStorage.getItem(QKEY) || 'high'; } catch (e) { return 'high'; } })(), qualityByUser = (() => { try { return !!localStorage.getItem(QKEY); } catch (e) { return false; } })();
  let slowFor = 0;
  function setQuality(q, byUser) {
    quality = q === 'low' ? 'low' : 'high';
    if (byUser) { qualityByUser = true; try { localStorage.setItem(QKEY, quality); } catch (e) {} }
    const low = quality === 'low';
    if (G.bloom) G.bloom.enabled = !low;
    if (renderer.shadowMap.enabled === low) { renderer.shadowMap.enabled = !low; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
    dpr = low ? Math.min(1, devicePixelRatio) : Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(dpr); if (composer) { composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight); }
    const b = $('qualityBtn'); if (b) b.textContent = G.I18N && G.I18N.isEn ? (low ? 'Graphics: Low' : 'Graphics: High') : (low ? '画质：低' : '画质：高');
  }
  G.setQuality = setQuality; G.getQuality = () => quality;
  if (quality === 'low') setQuality('low');
  function autoQuality(dt) {
    if (quality === 'low' || qualityByUser || !started || G.cineActive) { slowFor = 0; return; }
    if (dpr <= 1.0 && ftAvg > 34) slowFor += dt; else slowFor = 0;
    if (slowFor > 4) { setQuality('low'); slowFor = 0; UI.toast(G.I18N && G.I18N.isEn ? 'Switched to low graphics for smoother play (Space → Settings to change).' : '画面有点卡，已自动切到低画质（空格 → 设置 里可以改回）。'); }
  }
  G.perf = () => ({ fps: Math.round(1000 / ftAvg), dpr, quality, calls: renderer.info.render.calls, tris: renderer.info.render.triangles });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight);
  });

  // ---------- 输入 ----------
  const isWin = /Win/i.test(navigator.platform || navigator.userAgent || '');
  let started = false, locked = false, wasLocked = false, dragLook = false, dragging = false, dragMoved = 0, noClickUntil = 0, suppressPauseUntil = 0;
  let tryingRawLock = false;
  function coolClick(ms = 280) { noClickUntil = (G.Pause ? G.Pause.realNow() : Date.now()) + ms; }
  function suppressPause(ms = 450) { suppressPauseUntil = (G.Pause ? G.Pause.realNow() : Date.now()) + ms; }
  function lock() {
    if (!canvas.requestPointerLock || document.pointerLockElement === canvas) return;
    const plain = () => {
      tryingRawLock = false;
      try {
        const p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => { /* 可能是按 Esc 后的短暂冷却，下次点击画布仍会继续尝试锁定 */ });
      } catch (e) { /* 保留下次点击重试能力 */ }
    };
    // 仅在 Windows 上尝试原始鼠标位移，避免 macOS 上触发 NotSupportedError 导致误降级
    if (isWin) {
      tryingRawLock = true;
      try {
        const p = canvas.requestPointerLock({ unadjustedMovement: true });
        if (p && p.catch) p.catch(plain);
        else if (!p) plain();
      } catch (e) { plain(); }
    } else {
      plain();
    }
  }
  function showPause(v) { if (v && G.Menu && !story.S.done) G.Menu.open(); }   // 鼠标被放出来（按了 Esc）就打开暂停菜单；关菜单由菜单自己管
  document.addEventListener('pointerlockchange', () => {
    const prev = wasLocked;
    locked = document.pointerLockElement === canvas;
    wasLocked = locked;
    document.body.classList.toggle('locked', locked);
    const nowReal = G.Pause ? G.Pause.realNow() : Date.now();
    if (locked) {
      dragLook = false; dragging = false; tryingRawLock = false;
      player.clearLook(); coolClick(200); showPause(false);
    } else if (prev && nowReal >= suppressPauseUntil && started && !UI.panelOpen && !dragLook && !G.cineActive && !story.S.done && !(G.Menu && G.Menu.isOpen)) {
      showPause(true);
    }
  });
  document.addEventListener('pointerlockerror', () => {
    if (tryingRawLock) { tryingRawLock = false; return; }
    showPause(false);
  });
  let lastX = 0, lastY = 0;
  document.addEventListener('mousemove', e => {
    if (locked) { player.look(e.movementX, e.movementY); return; }
    if (dragging && started && !UI.panelOpen && !G.cineActive && !story.S.done && !(G.Menu && G.Menu.isOpen)) {
      const dx = (e.movementX || e.movementY) ? e.movementX : (e.clientX - lastX);
      const dy = (e.movementX || e.movementY) ? e.movementY : (e.clientY - lastY);
      lastX = e.clientX; lastY = e.clientY;
      player.look(dx, dy); dragMoved += Math.abs(dx) + Math.abs(dy);
    }
  });
  canvas.addEventListener('mousedown', e => {
    if (!started || UI.panelOpen || story.S.done || (G.Menu && G.Menu.isOpen)) return;
    const nowReal = G.Pause ? G.Pause.realNow() : Date.now();
    if (locked) { if (!G.cineActive && e.button === 0 && nowReal >= noClickUntil) interact(); return; }
    // 未锁定时，立即尝试隐藏并锁定鼠标；同时允许按住拖拽转头，兼容禁用 Pointer Lock 的嵌入式浏览器
    coolClick(260);
    lock();
    dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
  });
  canvas.addEventListener('click', () => {
    if (!started || locked || UI.panelOpen || story.S.done || (G.Menu && G.Menu.isOpen)) return;
    // 兼容部分浏览器/内置 WebView 仅在 click 手势中放行 Pointer Lock 的情况
    coolClick(260);
    lock();
  });
  addEventListener('mouseup', () => {
    const nowReal = G.Pause ? G.Pause.realNow() : Date.now();
    if (dragLook && dragging && dragMoved < 4 && nowReal >= noClickUntil && !G.cineActive && !story.S.done) interact();
    dragging = false;
  });
  // 自动演示时鼠标是隐藏的：按 Esc 把鼠标放出来
  addEventListener("keydown", e => { if (e.code === "Escape") document.body.classList.remove("demo"); });
  addEventListener('keydown', e => {
    if (!started || G.cineActive) return;
    if (story.S.done) return;   // 结局页锁定，不能用 Esc/E/J 关掉导致黑屏卡死
    if (e.code === 'Escape' && UI.panelOpen) { e.preventDefault(); e.stopImmediatePropagation(); suppressPause(500); UI.closePanel(); coolClick(250); relock(); return; }
    if (UI.panelOpen) { if (e.code === 'KeyJ' || e.code === 'KeyE') { suppressPause(500); UI.closePanel(); coolClick(250); relock(); } return; }
    if (e.code === 'KeyE' && !e.repeat) interact();   // 按住 E 不连发
    if (e.code === 'KeyJ') story.notebook();
  }, true);
  $('panelClose').addEventListener('click', () => { if (story.S.done) return; suppressPause(500); UI.closePanel(); coolClick(250); relock(); });
  function relock() { coolClick(250); suppressPause(450); if (!dragLook && started && !UI.panelOpen && !G.cineActive && !story.S.done) lock(); }

  // ---------- 互动检测 ----------
  const ray = new T.Raycaster(); ray.far = 3.0; const center = new T.Vector2(0, 0);
  let current = null;
  // 准星对的方向：只看鼠标转到哪儿，不算镜头“呼吸”的轻微晃动——
  // 不然准星正好压在两样东西交界处时（比如命灯和香炉），提示会来回跳，按 E 点到的不是提示上写的那个
  const aimDir = new T.Vector3();
  function findTarget() {
    camera.updateMatrixWorld();
    const cp = Math.cos(player.pitch);
    aimDir.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp).normalize();
    ray.set(camera.getWorldPosition(new T.Vector3()), aimDir); ray.near = camera.near; ray.far = 3.0;
    const hits = ray.intersectObjects(world.rayTargets, false);
    const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const hit = hits.find(h => shown(h.object));
    if (!hit) return null;
    const iid = hit.object.userData.iid;
    return iid ? story.resolve(iid) : null;
  }
  function interact(force) {
    if (force) { player.update(0, world.colliders); camera.updateMatrixWorld(); current = findTarget(); } // 自动演示：当场对准再按
    if (current && !UI.panelOpen) current.use();
  }

  // ---------- 主循环 ----------
  const clock = new T.Clock(); let t = 0, shadowTick = 0;
  function frame() {
    const dt = Math.min(0.05, clock.getDelta()); t += dt;
    if (G.Pause && G.Pause.paused) { if (composer) composer.render(0); else renderer.render(scene, camera); requestAnimationFrame(frame); return; } // 暂停：画面停住
    player.enabled = started && !UI.panelOpen && !story.locked; player.lookOn = started && !UI.panelOpen;
    if (!G.cineActive) player.update(dt, world.colliders); // 过场时镜头归 CG 管
    if (hand) { hand.visible = started && !G.cineActive && !story.hiding; hand.position.y = -0.33 + Math.sin(player.bob * 2) * 0.008 * player.moving; hand.position.x = 0.26 + Math.sin(player.bob) * 0.006 * player.moving; }
    { const L = world.refs.lights, play = started && !G.cineActive && !story.hiding; const want = play ? Math.max(world.refs.hemiBase || 0, 0.45) : (world.refs.hemiBase || 0); L.hemi.intensity += (want - L.hemi.intensity) * Math.min(1, dt * 1.5); } // 自己走动时，至少看得清房间的轮廓
    if (finalPass) {
      const target = (G.cineActive || story.hiding) ? 0.8 : 1.02;
      finalPass.uniforms.exposure.value += (target - finalPass.uniforms.exposure.value) * Math.min(1, dt * 1.5);
      if (!G.cineActive) {
        const wantVig = story.hiding ? (1.52 + Math.sin(t * 3.1) * 0.14) : (world.refs.flameBlue ? 1.46 : 1.32);
        finalPass.uniforms.vig.value += (wantVig - finalPass.uniforms.vig.value) * Math.min(1, dt * 2.5);
      }
    } // 自己操作时亮一些，过场和躲藏时暗，子时窥影带轻度呼吸暗角
    if (!G.cineActive && started) {
      const wantFov = (current && !UI.panelOpen && !story.locked && !story.hiding) ? 66.2 : 68;
      if (Math.abs(camera.fov - wantFov) > 0.02) {
        camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
    }
    world.update(t, dt);
    updateHeld();
    lightPool();
    if ((++shadowTick) % 3 === 0) renderer.shadowMap.needsUpdate = true;
    if (started && !G.cineActive) adapt(dt);
    if (started && !UI.panelOpen && !G.cineActive && !story.locked && !story.hiding) {   // 过场、躲藏、躺下时不显示互动提示
      current = findTarget();
      UI.prompt(current ? `<span class="key">E</span><span>${G.I18N ? G.I18N.t(current.p) : current.p}</span>` : null);
      $('crosshair').classList.toggle('on', !!current);
    } else if (started && !UI.panelOpen && (story.locked || story.hiding || G.cineActive)) {
      current = null; UI.prompt(null); $('crosshair').classList.remove('on');
    }
    if (composer) { finalPass.uniforms.time.value = t % 10; composer.render(dt); } else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();

  // ---------- 开始 ----------
  // 只能开始一次：自动演示开始前点了“进入祠堂”，也不会再多开一遍（否则片头和台词会跑两套）
  let beginP = null;
  function begin(demo, saveData) { return beginP || (beginP = beginInner(demo, saveData)); }
  async function beginInner(demo, saveData) {
    if (G.waitLoads) {   // itch 版：模型、音乐、配音在后台下载，开场前等它们下完，免得开头几句没声音、东西没换上模型
      const sb = $('startBtn'), cb = $('continueBtn'), en = G.I18N && G.I18N.isEn;
      for (const b of [sb, cb]) if (b) { b.disabled = true; b.dataset.label = b.textContent; b.textContent = en ? 'Loading…' : '载入中……'; }
      await G.waitLoads();
      for (const b of [sb, cb]) if (b) { b.disabled = false; b.textContent = b.dataset.label; }
    }
    G.Audio.init(); $("title").classList.add("gone"); if (demo) { dragLook = true; document.body.classList.add("demo"); } else lock();
    started = true; $("hud").classList.remove("hidden");
    if (!saveData && G.Cine) await G.Cine.opening();   // 续档直接回到当天清早，不重播片头
    $("fade").style.opacity = 1;
    await story.start(saveData);
  }
  const endingPreview = new URLSearchParams(location.search).get('ending') === '1';
  if (endingPreview) {
    $('startBtn').dataset.preview = '1';
    $('startBtn').textContent = (G.I18N && G.I18N.isEn) ? 'Preview Ending CG' : '播放完整结尾 CG';
    $('startBtn').addEventListener('click', async () => {
      G.Audio.init();
      $('title').classList.add('gone');
      $('hud').classList.add('hidden');
      started = true;
      world.set('curtain', true);
      world.set('inner', true);
      world.set('nicheOpen', true);
      world.set('mirror', true);
      world.set('fifthOut', false);
      if (G.Cine) await G.Cine.ending(true);
      if (story && story.finish) await story.finish(true);
    }, { once: true });
  } else {
    $("startBtn").addEventListener("click", () => { if (G.Save) G.Save.clear(); begin(false, null); });
    // 有自动存档时，在标题页显示“继续守祠”按钮
    const sv = G.Save && G.Save.load();
    const cb = $('continueBtn');
    if (cb && sv && sv.day >= 2) {
      cb.dataset.day = sv.day; cb.dataset.date = sv.date;
      cb.textContent = `继续守祠 · 第${sv.day}天（${sv.date}）`;
      cb.classList.remove('hidden');
      $('startBtn').textContent = '从头开始';
      $('startBtn').classList.add('secondary');
      cb.addEventListener('click', () => begin(false, sv));
    }
  }
  // 标题页“章节”：评委时间紧，可以直接跳到某一天（列表和暂停菜单里的章节快览是同一份）
  if (!endingPreview) {
    const bar = document.querySelector('#title .title-top-bar');
    if (bar) {
      const chip = document.createElement('button'); chip.id = 'chaptersBtn'; chip.className = 'title-chip';
      chip.textContent = (G.I18N && G.I18N.isEn) ? 'Chapters' : '章节'; bar.appendChild(chip);
      const ov = document.createElement('div'); ov.id = 'titleChapters'; document.body.appendChild(ov);
      chip.addEventListener('click', () => {
        const en = G.I18N && G.I18N.isEn;
        const days = [...document.querySelectorAll('#pause button[data-day]')].map(b => `<button data-day="${b.dataset.day}">${b.textContent}</button>`).join('');
        ov.innerHTML = `<div class="box"><h3>${en ? 'Chapters' : '章节'}</h3><p>${en ? 'Short on time? Start from any of these days. Earlier days are skipped.' : '时间紧？可以直接从下面某一天开始，前面几天会跳过。'}</p>${days}<button class="close">${en ? 'Back' : '返回'}</button></div>`;
        ov.classList.add('show');
      });
      ov.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) { if (e.target === ov) ov.classList.remove('show'); return; }
        ov.classList.remove('show'); if (b.classList.contains('close')) return;
        const n = +b.dataset.day; story.S.recorded = n - 1; story.S.signed = n > 1;   // 和暂停菜单的“章节快览”一样：前面几天当作记过、签过名
        begin(false, { day: n });
      });
    }
  }
  if ($('langToggle') && G.I18N) $('langToggle').addEventListener('click', () => G.I18N.toggle());
  if ($('aiCraftBtn') && G.I18N) $('aiCraftBtn').addEventListener('click', () => G.I18N.showAICraft());
  if (G.I18N) G.I18N.applyStaticDOM();

  G.Main = { begin, interact, relock, coolClick, world, player, story, camera, renderer, scene, setStarted(v) { started = v; } };
})();
