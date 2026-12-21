// 自动演示：网址后面加 #demo 打开，游戏会自己从腊月廿一一直玩到除夕，并找齐全部线索（看到彩蛋结局）。
// 全程用真实操作：按住前进键（加 Shift 快走）走过去、转头对准、按 E、在面板里点按钮。
(function () {
  const AUTO = location.hash.startsWith('#demo');
  const T = THREE, M = G.Main, P = M.player, W = M.world, R = W.refs, UI = G.UI, S = M.story.S;
  const sp = () => (G.SPEED || 1);
  const sleep = ms => new Promise(r => setTimeout(r, ms / sp()));
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const until = async (fn, max = 30000) => { const t0 = performance.now(); while (!fn() && performance.now() - t0 < max) await new Promise(r => setTimeout(r, 100)); return fn(); };
  const idle = (max = 40000) => until(() => UI.idle, max);
  const log = (...a) => { const m = `[${S.day}:${S.step}] ` + a.join(' '); (G.demoLog = G.demoLog || []).push(m); beacon(m); };
  // 通过本地服务器播放时，仅在自动演示模式下把进度报给服务器（平时游玩不发请求，避免控制台 404）
  const beacon = m => { if ((AUTO || G.DEMO_LOG) && location.protocol.startsWith('http')) fetch('/log?' + encodeURIComponent(m)).catch(() => {}); };
  setInterval(() => { if ((AUTO || G.DEMO_LOG) && G.Main.story.S.day) beacon(`[心跳] 第${S.day}天 ${S.step} 线索${M.story.C.totalClues()} 帧率${G.demoFps}`); }, 30000);
  let fc = 0; G.demoFps = 0; (function tk() { fc++; requestAnimationFrame(tk); })(); setInterval(() => { G.demoFps = fc; fc = 0; }, 1000);
  const AY = R.atticY;

  // ---------- 地点：站位 + 视线目标 ----------
  const PL = {
    rules: { s: [1.5, 2.3], l: [1.95, 1.62, 3.2] },
    lamp0: { s: [-0.75, -1.72], l: [-0.75, 1.3, -2.6] }, lamp1: { s: [-0.25, -1.72], l: [-0.25, 1.3, -2.6] },
    lamp2: { s: [0.25, -1.72], l: [0.25, 1.3, -2.6] }, lamp3: { s: [0.75, -1.72], l: [0.75, 1.3, -2.6] },
    registry: { s: [2.15, 2.05], l: [2.88, 0.8, 2.03] },
    drawer: { s: [0, -1.3], l: [0, 0.83, -2.07] }, drawerOpen: { s: [0, -1.3], l: [0, 0.8, -1.85] },
    screen: { s: [1.3, -0.35], l: [2.3, 1.1, -1.25] },
    plaque: { s: [0, -1.72], l: [0, 3.45, -3.15] },
    curtain: { s: [-2.15, -2.45], l: [-2.15, 1.6, -3.3], pre: [[-2.15, -1.4]] },
    window: { s: [-1.9, 2.3], l: [-1.9, 1.4, 3.35] },
    eastDoor: { s: [2.45, 0.6], l: [3.35, 1.4, 0.6] }, westDoor: { s: [-2.3, 0.6], l: [-3.35, 1.3, 0.6] },
    candle: { s: [-1.0, -1.72], l: [-1.18, 1.3, -2.58] },
    kerchief: { s: [0.45, -0.75], l: [0.45, 0.15, -1.53] },
    underAltar: { s: [0, -1.45], l: [0, 0.3, -2.25] },
    redList: { s: [0.6, -1.6], l: [0.6, 1.12, -2.18] },
    dinner: { s: [1.25, 0.9], l: [0.3, 0.75, 0.9] },
    grandpa: { s: [5.2, 0.4], l: [5.5, 1.1, -0.35] }, bedding: { s: [4.4, 1.7], l: [5.4, 0.1, 2.0] }, chest: { s: [5.6, 0.75], l: [6.35, 0.4, 0.75] },
    cabinet: { s: [-5.9, 0.6], l: [-6.6, 1.0, 0.6] }, oldLamp: { s: [-5.25, -0.2], l: [-5.25, 1.0, -1.0] }, basket: { s: [-4.65, -0.2], l: [-4.65, 0.9, -1.0] },
    pole: { s: [-6.0, 1.3], l: [-6.85, 1.45, 1.65] }, rod: { s: [-5.0, 1.9], l: [-5.0, 1.5, 2.58] }, broom: { s: [-4.3, 1.7], l: [-3.95, 0.7, 2.35] }, trunk: { s: [-6.1, 1.35], l: [-6.1, 0.4, 2.1] },
    offerList: { s: [-1.9, -4.2], l: [-2.58, 1.6, -4.4] }, offerTable: { s: [-0.4, -3.95], l: [-0.4, 0.75, -4.78] },
    bowl: { s: [-1.45, -4.6], l: [-1.25, 1.05, -5.12] }, tablet: { s: [-0.4, -3.95], l: [-0.4, 1.25, -5.22] },
    overturned: { s: [-1.45, -4.6], l: [-1.3, 1.25, -5.22] }, niche: { s: [-1.45, -4.6], l: [-0.4, 0.68, -5.22] },
    innerCurtain: { s: [1.9, -4.3], l: [1.875, 1.6, -5.62] }, hatch: { s: [-1.6, -4.45], l: [-1.6, 3.8, -3.97] },
    mirror: { s: [-1.0, -6.6], l: [-1.6, 1.3, -7.0] }, nicheBack: { s: [-0.4, -6.6], l: [-0.4, 0.6, -5.86] },
    wellKey: { s: [-0.4, -6.6], l: [-0.4, 0.28, -5.98] },
    well: { s: [-0.5, 5.5], l: [-1.5, 0.6, 6.3] }, burner: { s: [0.6, 5.6], l: [1.4, 0.7, 6.5] }, snowYard: { s: [0, 5.0], l: [0, 0, 6.0] },
    gateCouplet: { s: [0.8, 7.6], l: [1.25, 1.6, 8.58] }, yardLadder: { s: [2.4, 5.2], l: [3.1, 1.3, 5.2] },
    coat: { s: [-0.8, -6.2], l: [-0.8, AY + 0.4, -6.9], attic: 1 }, ashJar: { s: [1.2, -5.9], l: [1.2, AY + 0.2, -6.6], attic: 1 },
    hatchDown: { s: [-1.6, -4.9], l: [-1.6, AY, -4.1], attic: 1 },
  };
  const region = (x, z) => x > 3.4 ? 'east' : x < -3.4 ? 'west' : z < -5.75 ? 'inner' : z < -3.4 ? 'back' : z > 3.4 ? 'yard' : 'hall';
  const EXIT = {
    east: [[4.3, 0.6], [2.5, 0.6]], west: [[-4.3, 0.6], [-2.5, 0.6]],
    back: [[-2.15, -3.95], [-2.15, -3.0], [-2.15, -1.4]],
    inner: [[1.9, -6.4], [1.9, -4.3], [-2.15, -3.95], [-2.15, -3.0], [-2.15, -1.4]],
    yard: [[0, 4.2], [0.3, 2.7], [1.1, 1.9]], hall: [],
  };
  const HUB = [1.0, 0.0];
  function route(from, to) {
    const a = region(from[0], from[1]), b = region(to[0], to[1]);
    if (a === b) {
      if (a === 'hall' && (from[1] > 1.5) !== (to[1] > 1.5)) return [[1.1, 1.9], to];
      return [to];
    }
    if ((a === 'back' && b === 'inner')) return [[1.9, -4.3], [1.9, -6.4], to];
    if ((a === 'inner' && b === 'back')) return [[1.9, -6.4], [1.9, -4.3], to];
    const out = EXIT[a].slice();
    if (a === 'hall' && from[1] > 1.5) out.unshift([1.1, 1.9]);
    const into = EXIT[b].slice().reverse();
    if (b === 'hall' && to[1] > 1.5) into.push([1.1, 1.9]);
    return [...out, HUB, ...into, to];
  }

  // ---------- 基本动作 ----------
  async function look(t, ms = 700) {
    const target = new T.Vector3(...t);
    const dx = target.x - P.pos.x, dz = target.z - P.pos.z;
    const yaw1 = P.yaw + angDiff(P.yaw, Math.atan2(-dx, -dz));
    const pitch1 = Math.atan2(target.y - (P.floorY + P.eye), Math.hypot(dx, dz));
    const yaw0 = P.yaw, pitch0 = P.pitch, t0 = performance.now();
    while (true) {
      const k = Math.min(1, (performance.now() - t0) / (ms / sp())), e = k * k * (3 - 2 * k);
      P.yaw = yaw0 + (yaw1 - yaw0) * e; P.pitch = pitch0 + (pitch1 - pitch0) * e;
      if (k >= 1) break; await frame();
    }
  }
  async function walk(x, z) {
    const t0 = performance.now();
    if (Math.hypot(x - P.pos.x, z - P.pos.z) < 0.12) return;
    if (G.DEMO_TELEPORT) { P.pos.x = x; P.pos.z = z; return; } // 只在测试面板里用：跳过走路
    await look([x, P.floorY + P.eye - 0.1, z], 380);
    P.keys.KeyW = true; P.keys.ShiftLeft = !!G.DEMO_FAST; // 默认正常步速，不加速
    while (true) {
      const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.12) break;
      if (performance.now() - t0 > 12000) { log('卡住，直接移到', x, z); P.pos.x = x; P.pos.z = z; break; }
      P.yaw += angDiff(P.yaw, Math.atan2(-dx, -dz)) * 0.18;
      P.pitch += (-0.08 - P.pitch) * 0.08;
      await frame();
    }
    P.keys.KeyW = false; P.keys.ShiftLeft = false;
    await sleep(80);
  }
  async function at(name) {
    const p = PL[name]; if (!p) throw new Error('no place ' + name);
    const pts = p.attic ? [p.s] : route([P.pos.x, P.pos.z], p.s);
    if (p.pre) pts.splice(pts.length - 1, 0, ...p.pre);
    // 直线会撞到东西（烛台、供桌、饭桌……）就找一个能绕过去的点
    const clear = (a, b) => { for (let k = 1; k <= 24; k++) { const t = k / 24; if (P.hits(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, W.colliders)) return false; } return true; };
    const DETOUR = [[-1.0, -1.2], [1.0, 0.0], [-2.15, -1.4], [1.1, 1.9], [0, -1.0], [-2.2, -1.1], [-1.1, -1.0], [0, -1.3]];
    if (!p.attic) {
      let cur = [P.pos.x, P.pos.z]; const out = [];
      for (const q of pts) {
        if (!clear(cur, q)) {
          const d = DETOUR.find(m => clear(cur, m) && clear(m, q));
          if (d) out.push(d);
          else { // 一个点绕不过去，就找两个点
            outer: for (const a of DETOUR) if (clear(cur, a)) for (const b of DETOUR) if (clear(a, b) && clear(b, q)) { out.push(a, b); break outer; }
          }
        }
        out.push(q); cur = q;
      }
      pts.length = 0; pts.push(...out);
    }
    for (const [x, z] of pts) await walk(x, z);
    await look(p.l);
  }
  async function act(name) { if (name) await at(name); await until(() => !UI.panelOpen, 4000); await sleep(280); M.interact(true); await sleep(250); }   // 先等面板关上，再按
  async function click(sel, pause = 250) { await until(() => document.querySelector(sel), 4000); const el = document.querySelector(sel); if (el) el.click(); else log('没找到按钮', sel); await sleep(pause); }
  async function closeP(after = 400) { UI.closePanel(); await sleep(after); }
  async function read(name, ms = 3000) { await act(name); await sleep(ms); await closeP(); }
  async function lock(code, tryWrong) {
    if (tryWrong) await click('#pull', 900);
    for (let i = 0; i < code.length; i++) for (let k = 0; k < +code[i]; k++) await click(`.dial button[data-d="${i}"][data-s="1"]`, 120);
    await sleep(500); await click('#pull', 1500);
  }
  async function order(target) {
    for (let i = 0; i < target.length; i++) {
      const tiles = [...document.querySelectorAll('#ord .tile')]; if (!tiles.length) return;
      const j = tiles.findIndex((t, k) => k >= i && decodeURIComponent(t.dataset.v || '') === target[i]);   // 按原始值找，中英文都能解
      if (j !== i) { tiles[i].click(); await sleep(350); document.querySelectorAll('#ord .tile')[j].click(); await sleep(450); }
    }
    await sleep(1200);
  }
  const clue = (id, max = 30000) => until(() => S.clues[S.day + ':' + id], max);
  async function measure() {   // 刚醒来的镜头动画会抢视角，量不上就再量（最多 4 次）
    await idle();
    for (let k = 0; k < 4 && !S.measuredToday; k++) { await until(() => !M.story.locked, 8000); await sleep(700); await read('lamp1', 3200); await idle(); }
  }
  async function boy(confirm) {
    if (!await until(() => R.boyWindow.on, 20000)) { log('弟弟没出现'); return; }
    await act('window');
    if (confirm) await click('#cy', 300);
    await until(() => !R.boyWindow.on, 20000); await idle();
  }
  async function night() {
    await idle(); const d = S.day;
    // 天黑：走回东厢，门自动关上，直接睡；还有线索没找到会先问一句
    await at("bedding"); await sleep(900);
    if (S.step === "evening") { await act("bedding"); }   // 线索没找齐时进门不会自动睡，要点铺盖
    if (await until(() => document.querySelector("#cy"), 3000)) { log("还有线索没找到，仍然睡下"); await click("#cy"); }
    if (!await until(() => S.step === "sleep", 8000)) log("没有入夜");
    await until(() => S.day === d + 1, 180000); await until(() => S.step !== "sleep" && !M.story.locked, 90000); await sleep(600);   // 等人完全起床、能动了再开始
  }

  // ---------- 十天 ----------
  const DAY = {
    async 1() {
      await sleep(5500); await idle();
      await read('rules', 3800); await idle();
      for (let i = 0; i < 4; i++) await read('lamp' + i, 1900);
      await until(() => S.flags.boy === 'shown', 8000); await idle();
      await act('screen'); await clue('face'); await idle();
      await act('registry'); await sleep(1200); await click('#blot', 1500); await click('#btnSign', 3600); await closeP(); await idle();
      await read('rules', 4200);
      await act('curtain'); await clue('warm'); await idle();
      await act('plaque'); await clue('beidou', 40000); await idle();
      await act('drawer'); await sleep(900); await lock('9814', true); await sleep(2500); await idle();
      for (let k = 0; k < 3 && S.step !== 'key'; k++) { await act('drawerOpen'); await until(() => S.step === 'key', 2500); }   // 对不准就再对一次
      if (S.step !== 'key') { log('取钥匙没对准，直接取'); M.story.resolve('drawer').use(); } await idle();
      await act('westDoor'); await until(() => S.step === 'evening', 5000); await sleep(2500);
    },
    async 2() {
      await measure(); await until(() => S.step === 'cabinet', 20000);
      await read('oldLamp', 3500);
      await act('basket'); await clue('scissors'); await idle();
      await act('registry'); await sleep(1200); await click('#regFront', 3500); await closeP();
      await act('cabinet'); await sleep(700); await lock('19', true); await idle();
      await until(() => S.step === 'altar', 8000); await sleep(300);   // 柜门开了，过一会儿香烛才到手上
      await act('candle'); await until(() => W.props.kerchief.visible, 40000); await idle();
      await act('kerchief'); await clue('blood'); await idle();
      await boy();
    },
    async 3() {
      await measure(); await until(() => S.step === 'offer', 20000);
      await read('offerList', 3200);
      await read('bowl', 3800);
      await act('registry'); await sleep(1200); await click('#regCmp', 3500); await closeP();
      await act('offerTable'); await sleep(800); await order(['糖瓜', '清水', '香', '灯油']); await until(() => S.flags.offered, 5000);
      await act('tablet'); await clue('ping'); await idle();
      await until(() => S.step === 'evening', 40000);
      await act('dinner'); await clue('burn'); await idle();
      await boy(true);
    },
    async 4() {
      await measure(); await until(() => S.step === 'sweep', 20000);
      await act('underAltar'); await clue('print'); await idle();
      await act('broom'); await act('underAltar'); await until(() => S.step === 'trunk', 5000); await idle();
      await act('underAltar'); await sleep(2500); await click('#scis', 2500); await closeP();
      await act('window'); await clue('laugh'); await idle();
      await act('trunk'); await sleep(700); await lock('05'); await sleep(2500); await click('#flip', 2500); await closeP(); await idle();
    },
    async 5() {
      await measure(); await until(() => S.step === 'chest', 30000);
      await act('snowYard'); await clue('breath'); await idle();
      await act('registry'); await sleep(1200); await click('#regHand', 3500); await closeP();
      await act('chest'); await sleep(700); await lock('75'); await sleep(3000); await click('#lockBtn', 2500); await closeP(); await idle();
      await act('grandpa'); await clue('cold'); await idle();
      await boy();
    },
    async 6() {
      await measure(); await until(() => S.step === 'pole', 30000);
      await act('pole'); await idle(); await act('innerCurtain'); await until(() => S.step === 'inner', 4000); await sleep(1200);
      await act('mirror'); await clue('cloth'); await idle();
      await act('nicheBack'); await sleep(700);
      for (let i = 0; i < 7; i++) { const g = document.querySelector(`.b-star[data-id="${i}"]`); if (g) g.dispatchEvent(new MouseEvent('click', { bubbles: true })); await sleep(160); }
      await clue('stars'); await closeP(); await idle();
      await act('tablet'); await clue('father'); await idle();
      await act('bowl'); await clue('bowlAgain'); await idle();
      // 门口哪条规矩在骗人：先点错一条（第 1 条，看面板里的提示），再撕第二条
      await act('rules'); await sleep(700); await click('.rulePick[data-i="0"]', 900); await click('.rulePick[data-i="1"]', 600);
      await until(() => S.step === 'evening', 5000); await idle();
      await boy();
    },
    async 7() {
      await measure(); await until(() => S.step === 'well', 30000);
      await act('wellKey'); await sleep(1200); await closeP(); await idle();
      await act('rod');
      await act('well'); await sleep(1000); await idle();
      await act('well'); await sleep(2500);
      // 井底连环画：先排错一次（1、0 颠倒，看“画接不上”），把前两格拿回来，再按 0、1 放回去（按图的编号，中英文都能解）
      await until(() => document.querySelector('.comic-piece'), 6000);
      for (const p of [1, 0, 2, 3, 4]) { const b = document.querySelector(`.comic-piece[data-p="${p}"]`); if (b) { b.click(); await sleep(160); } }
      await sleep(500); for (const i of [0, 1]) { const s = document.querySelector(`.comic-slot[data-i="${i}"]`); if (s) { s.click(); await sleep(160); } }
      for (const p of [0, 1]) { const b = document.querySelector(`.comic-piece[data-p="${p}"]`); if (b) { b.click(); await sleep(160); } }
      await until(() => document.querySelector('#tally'), 9000); await sleep(400); await click('#tally', 2500); await closeP(); await idle();
      await read('rules', 3800);
      await act('offerList'); await clue('smallShadow'); await idle();
      await act('tablet'); await clue('mother'); await idle();
      await boy();
    },
    async 8() {
      await measure(); await until(() => S.step === 'tablets', 30000);
      await act('tablet'); await sleep(1200); await order(['倒扣的牌位', '曾祖沈公仁和', '高祖沈公德昌', '曾祖母王氏', '祖母李氏']); await until(() => R.nicheOpen, 5000); await idle();
      await act('niche'); await until(() => S.step === 'evening', 5000); await idle();
      await act('overturned'); await clue('washed'); await idle();
      await act('mirror'); await clue('mirror'); await idle();
      await act('registry'); await sleep(1200); await click('#regOld', 3500); await closeP();
      await act('grandpa'); await clue('truth', 40000); await idle();
      await boy();
    },
    async 9() {
      await measure(); await until(() => S.step === 'ladder', 30000);
      await act('yardLadder'); await act('hatch'); await until(() => S.step === 'coat', 4000);
      await act('hatch'); await until(() => P.level === 1, 5000); await sleep(800);
      await act('coat'); await sleep(700); await lock('4380'); await sleep(3200); await idle();
      await act('coat'); await sleep(4000); await closeP(); await idle();
      await act('coat'); await clue('fit'); await idle();
      await act('ashJar'); await clue('ash'); await idle();
      for (let k = 0; k < 3 && P.level !== 0; k++) { await act("hatchDown"); await until(() => P.level === 0, 3000); } if (P.level !== 0) { log("下楼没对准，直接下"); await M.story.resolve("hatchDown").use(); } await sleep(600);
      await read('redList', 3500);
      await act('gateCouplet'); await clue('couplet'); await idle();
      await act('registry'); await sleep(1200); await click('#regPred', 3500); await closeP();
      await act('rules'); await sleep(1500); await click('#cy', 2500); if (UI.panelOpen) await closeP(); await idle();
    },
    async 10() {
      await measure(); await until(() => S.step === 'final', 30000); await idle();
      await act('curtain'); await until(() => S.done, 180000); await sleep(12000);
    },
  };

  async function run(from = 1) {
    const badge = document.createElement('div'); badge.id = 'demoBadge'; badge.textContent = '自动演示'; document.body.appendChild(badge);
    if (G.recReady) await G.recReady;
    await sleep(3000);
    await M.begin(true);
    if (from > 1) { await M.story.startDay(from); await until(() => S.step === "measure", 20000); }
    for (let d = from; d <= 10; d++) {
      log('开始');
      try { await DAY[d](); } catch (e) { log('出错', e && e.message); }
      log('线索', Object.keys(S.clues).filter(k => k.startsWith(d + ':')).length);
      if (d < 10) await night();
    }
    log('结束 线索', M.story.C.totalClues(), '/', M.story.C.TOTAL(), '结局', S.flags.wrote ? '彩蛋' : '普通');
    badge.remove();
    if (G.recStop) await G.recStop();
    G.demoDone = true;
  }
  G.runDemo = run; // 测试用：不带 #demo 也能手动启动
  // 录像时直接开始；观看时先点一下（浏览器要求先有一次点击才能出声）
  if (AUTO && location.hash.includes('record')) addEventListener('load', () => setTimeout(run, 300));
  else if (AUTO) addEventListener('load', () => {
    const b = document.createElement('div'); b.id = 'watchStart';
    b.innerHTML = '<div class="t">寿灯 · 自动通关演示</div><button>点击开始观看</button><div class="s">请打开声音　全程约一个多小时　空格可跳过过场</div>';
    document.body.appendChild(b);
    b.querySelector('button').onclick = () => { G.Audio.init(); b.remove(); run(); };
  });
})();
