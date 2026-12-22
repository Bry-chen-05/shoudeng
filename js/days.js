// 十天的内容。每一天：量灯 → 当天的主线谜题 → （找线索）→ 天黑回东厢（门自动关上）→ 睡下 → 子时的影子戏（自动播放）→ 下一天。
window.G = window.G || {};

// ---------- 每天的光线 ----------
G.LIGHT = {
  sunny: { sky: 0xf2ead8, hemi: 0.32, sun: 5.5 },
  overcast: { sky: 0xc9cbcc, hemi: 0.55, hemiSky: 0xc0c4c8, sun: 1.4, sunColor: 0xdfe3e8, fill: 0.9 },
  cold: { sky: 0xe8eef2, hemi: 0.4, sun: 4.5, sunColor: 0xfff0dc },
  fog: { sky: 0xc8c7a0, hemi: 0.5, hemiSky: 0xc8c8a0, sun: 1.0, sunColor: 0xe8e0b0, fog: 0.09, fogColor: 0xb9b98f },
  snow: { sky: 0xaeb8c4, hemi: 0.42, hemiSky: 0xa9b8cc, sun: 0.7, sunColor: 0xc8d8f0, fill: 0.5, yard: 0.6, yardColor: 0xc8d8f0 },
  blizzard: { sky: 0x8f99a5, hemi: 0.32, hemiSky: 0x9aa8bb, sun: 0.3, sunColor: 0xc8d8f0, fill: 0.45, yard: 0.4, yardColor: 0xb0c0d8 },
  dark: { sky: 0x22262e, hemi: 0.14, hemiSky: 0x506080, sun: 0, fill: 0.28, lamps: 3.0, yard: 0.18, yardColor: 0x8090b0, side: 0.72, hall2: 0.65 },
  golden: { sky: 0xf6e6c4, hemi: 0.45, sun: 5.0, sunColor: 0xffe0a8, yard: 0.4, yardColor: 0xfff0d0 },
  sunset: { sky: 0xd8714a, hemi: 0.35, hemiSky: 0xe08860, sun: 4.0, sunColor: 0xff7a40, attic: 1.4, atticRed: 30, yard: 0.3, yardColor: 0xff9060 },
  eve: { sky: 0x120c0a, hemi: 0.1, hemiSky: 0x403020, sun: 0, fill: 0.45, lamps: 3.2, candles: 1.6, side: 0.2, hall2: 0.5, bounce: 0 },
  night: (d) => ({ sky: 0x0b0d14, hemi: 0.16, hemiSky: 0x304060, sun: 0, fill: 0.15, side: 0.12, hall2: 0.3, inner: 0.12, lamps: 2.4, bounce: 0, yard: 0.08, yardColor: 0x405070, fog: d.n === 4 ? 0.05 : 0, fogColor: 0x1a1c14 }),
};

(function () {
  const wait = ms => new Promise(r => setTimeout(r, ms / (G.SPEED || 1)));
  const CN = '〇一二三四五六七八九十';   // 量灯的刻度一直到十寸
  // 让某一天的世界状态和“前几天都做完了”一致（也方便直接跳到某一天测试）
  function base(c, n) {
    const W = c.W, R = c.R;
    W.set('east', n >= 2); W.set('west', n >= 2); W.set('main', n === 5 || n === 7 || n === 9); // 正门前期关死，只在要去天井的日子开
    W.set('curtain', n >= 3 && n < 10);
    W.set('inner', n >= 7); W.set('slab', n >= 8); W.set('niche', n >= 9); W.set('ladder', n >= 10);
    W.set('grandpa', n < 5 ? 'sit' : n < 10 ? 'lie' : 'none'); W.set('dinner', false);
    if (n >= 8) W.set('mirrorChild', true);
    W.show('ruleTorn', n >= 7); c.S.flags.torn = n >= 7;
    W.show('altarCandles', n >= 3); W.show('cabCandles', n < 3); W.show('kerchief', false);
    W.show('underStash', false); W.show('underHit', false); W.show('redList', n >= 9); W.show('gateCouplet', n >= 9);
    W.show('mirrorCloth', n < 7); W.show('key', n < 2); W.show('trunkLock', n < 5);
    W.show('wellChain', n === 7); W.show('wellKey', false);
    R.cabOpen = n >= 3 ? 1 : 0; R.trunkOpen = n >= 5 ? 1 : 0; R.chestOpen = n >= 6 ? 1 : 0; R.drawerOpen = 0; R.flameLean = 0;
    R.boyWindow.on = 0; R.boyOpacity = 0;
    if (n >= 9) solveTablets(R);
    for (let i = 0; i < 4; i++) W.set('lampBoost', [i, 1]);
    if (n >= 2) c.S.signed = true;
    c.S.recorded = n >= 2 ? n - 1 : 0;
  }
  const TAB_START = ['高祖沈公德昌', '曾祖沈公仁和', '曾祖母王氏', '祖母李氏', '倒扣的牌位'];
  const TAB_TARGET = ['倒扣的牌位', '曾祖沈公仁和', '高祖沈公德昌', '曾祖母王氏', '祖母李氏'];
  // 牌位卡片：上面画出这块牌位的轮廓（和墙上留下的印子对照）
  const TAB_SHAPE = { '高祖沈公德昌': 'cloud', '曾祖沈公仁和': 'round', '曾祖母王氏': 'flat', '祖母李氏': 'roundS', '倒扣的牌位': 'small' };
  function tabletTile(name) {
    const k = TAB_SHAPE[name], H = { cloud: 58, round: 52, flat: 48, roundS: 42, small: 36 }[k], W = { cloud: 15, round: 14, flat: 13, roundS: 12, small: 10 }[k];
    const w = W * 1.6, h = H * 1.25, x0 = (30 - w) / 2, y0 = 76 - h;
    let top;
    if (k === 'cloud') top = `M${x0},${y0 + 9} q${w / 6},-9 ${w / 3},-3 q${w / 6},-8 ${w / 3},0 q${w / 6},-6 ${w / 3},3`;
    else if (k === 'flat') top = `M${x0 - 2},${y0 + 5} L${x0 - 2},${y0} L${x0 + w + 2},${y0} L${x0 + w + 2},${y0 + 5} L${x0 + w},${y0 + 5} L${x0},${y0 + 5}`;
    else top = `M${x0},${y0 + w / 2} A${w / 2},${w / 2} 0 0 1 ${x0 + w},${y0 + w / 2}`;
    const body = k === 'flat' ? `${top} M${x0},${y0 + 5} L${x0},76 L${x0 + w},76 L${x0 + w},${y0 + 5}` : `${top} L${x0 + w},76 L${x0},76 Z`;
    return `<svg class="shape" viewBox="0 0 30 80" width="30" height="80"><path d="${body}" fill="#1a0c07" stroke="#c9a45c" stroke-width="1"/><rect x="${x0 - 3}" y="74" width="${w + 6}" height="5" fill="#1a0c07" stroke="#c9a45c" stroke-width="1"/></svg><span>${name}</span>`;
  }
  // 第 3 天祭品卡片：手绘风金线中式祭品图标
  function offerTile(name) {
    const ic = {
      '糖瓜': `<svg class="offer-svg" viewBox="0 0 48 48" width="44" height="44"><ellipse cx="24" cy="34" rx="15" ry="6" fill="none" stroke="#d8b268" stroke-width="1.6"/><circle cx="24" cy="23" r="10" fill="rgba(220,175,90,0.16)" stroke="#e6c37a" stroke-width="1.6"/><path d="M18,16 Q21,23 18,30 M24,13 L24,33 M30,16 Q27,23 30,30" fill="none" stroke="#c9a258" stroke-width="1.2"/></svg>`,
      '清水': `<svg class="offer-svg" viewBox="0 0 48 48" width="44" height="44"><path d="M12,18 L15,35 Q24,39 33,35 L36,18 Z" fill="rgba(160,205,220,0.14)" stroke="#e6c37a" stroke-width="1.6"/><ellipse cx="24" cy="18" rx="12" ry="4" fill="rgba(180,225,240,0.22)" stroke="#e6c37a" stroke-width="1.4"/><path d="M17,22 Q24,25 31,22" fill="none" stroke="#a8d2df" stroke-width="1.2"/></svg>`,
      '香': `<svg class="offer-svg" viewBox="0 0 48 48" width="44" height="44"><path d="M15,34 Q24,40 33,34 L31,28 L17,28 Z" fill="none" stroke="#d8b268" stroke-width="1.5"/><line x1="20" y1="28" x2="18" y2="12" stroke="#e6c37a" stroke-width="1.7"/><line x1="24" y1="28" x2="24" y2="10" stroke="#e6c37a" stroke-width="1.7"/><line x1="28" y1="28" x2="30" y2="12" stroke="#e6c37a" stroke-width="1.7"/><path d="M24,8 Q21,4 25,2" fill="none" stroke="#f0d9a6" stroke-width="1.2" opacity="0.8"/></svg>`,
      '灯油': `<svg class="offer-svg" viewBox="0 0 48 48" width="44" height="44"><path d="M16,36 L32,36 L29,22 Q24,18 19,22 Z" fill="rgba(218,150,58,0.18)" stroke="#e6c37a" stroke-width="1.6"/><path d="M20,20 L20,14 L28,14 L28,20" fill="none" stroke="#d8b268" stroke-width="1.5"/><path d="M24,12 Q28,8 24,4 Q20,8 24,12 Z" fill="#ffb84d"/></svg>`,
    }[name] || '';
    return `${ic}<span>${name}</span>`;
  }
  function solveTablets(R) { R.tablets.forEach(tb => { tb.slot = TAB_TARGET.indexOf(tb.name); }); R.overturned.position.copy(R.tabletSlots[0]); }
  // 窗外的弟弟：出现、说话、记线索
  function boyWindow(lines, clueId) {
    return {
      p: (c) => c.R.boyWindow.on ? '说话 · 窗外的小孩' : null,
      use: async (c) => {
        c.R.boyWindow.on = 0.5;
        lines.forEach((l, i) => c.boy(l, null, i === lines.length - 1 ? () => { c.R.boyWindow.on = 0; c.A.patter(); c.clue(clueId); } : null));
      }
    };
  }
  const showBoy = (c, msg) => { const k = "boy" + c.S.day; if (c.S.flags[k]) return; c.S.flags[k] = 1; c.R.boyWindow.on = 1; if (msg !== false) c.narr(msg || "（格子窗外，有个小小的影子朝里张望。）"); };
  function dusk(c) {
    const from = G.LIGHT[c.day.light]; if (!from || !(from.sun > 0)) return;
    const to = Object.assign({}, from, { sky: 0x2a1c14, hemi: (from.hemi || 0.3) * 0.42, sun: Math.min(0.45, from.sun * 0.1), sunColor: 0xff8542, fill: (from.fill ?? 0.8) * 0.65,
      yard: (from.yard ?? 1) * 0.22, yardColor: 0xb0744c, candles: 1.45, lamps: 3.1, fogColor: 0x1e140d });
    const T = THREE, mixC = (a, b, k) => new T.Color(a ?? 0x1a1410).lerp(new T.Color(b ?? 0x1a1410), k).getHex(), mixN = (a, b, k) => a === undefined ? b : b === undefined ? a : a + (b - a) * k;
    const t0 = performance.now(), D = 6000 / (G.SPEED || 1), day = c.S.day;
    (function step() {
      if (c.S.day !== day || c.S.step === 'sleep') return;
      const k = Math.min(1, (performance.now() - t0) / D), p = {};
      for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) p[key] = /sky|Sky|Color|color/.test(key) ? mixC(from[key], to[key], k) : mixN(from[key], to[key], k);
      c.W.setLight(p); if (k < 1) requestAnimationFrame(step);
    })();
  }
  function evening(c, line) { c.step("evening"); dusk(c); if (line) c.g(line); if (c.day.h && c.day.h.window) setTimeout(() => showBoy(c), 6000 / (G.SPEED || 1)); }
  const OBJ_EVENING = '天快黑了。想看的再四处看看；看完了，就回东厢睡觉';

  G.DAYS = [
    // =====================================================================
    {
      n: 1, date: '腊月廿一', weather: '晨 · 晴', room: '前堂', light: 'sunny', eye: 1.55, birds: true, first: 'rules',
      lamps: [1.5, 4.0, 8.9, 9.0],
      setup(c) { base(c, 1); c.S.signed = false; c.S.recorded = 0; c.S.flags.lampsSeen = [0, 0, 0, 0]; c.W.set('east', 0); c.W.set('west', 0); c.W.set('main', 0); },
      start(c) {
        c.narr('（腊月廿一，清早。沈家祠堂的前堂里，只有窗格透进来一道光。）', 3600);
        c.g('来了？先把正门边那块木板上的规矩看一遍。');
      },
      obj: {
        rules: '读一读正门边木板上的规矩',
        lamps: c => `量一量供桌上的四盏命灯（${c.S.flags.lampsSeen.filter(Boolean).length}/4）`,
        record: '把灯芯的数字记进守祠名册，再签上名字（东墙边的案几）',
        drawer: '打开供桌抽屉上的铜字锁，取出西厢的钥匙',
        key: '用钥匙打开西墙的西厢门',
        evening: OBJ_EVENING,
      },
      helper: '祖父（东厢里）',
      hints: {
        rules: ['先把正门边那块木板上的规矩看一遍。'],
        lamps: ['灯在供桌上，一人一盏。灯盏里头有刻度，看清了灯芯露出几寸。'],
        record: ['名册在东墙边的案几上。把数儿记上，再签个名。'],
        drawer: ['抽屉上那把铜字锁是我设的。数儿么……就在灯上。', '锁上每个轮子刻着一个字：子、母、祖、父。谁是谁，名册上写着；各人的灯，各人的数，只看整寸。', '安儿九寸，他娘八寸，我一寸，他爹四寸……九、八、一、四。'],
        key: ['钥匙拿着了？西厢在西墙那边。'],
      },
      clues: {
        beidou: { t: '北斗借寿', d: '“福寿绵延”匾下，祖父讲起北斗借寿的老话：诚心的人，能把自己的寿借给至亲。讲到一半，他就不往下说了。' },
        warm: { t: '后堂的暖意', d: '后堂的布帘后面透出一股暖气，比前堂暖和得多。腊月里，谁在后堂点着火？' },
        face: { t: '看不清的脸', d: '屏风后面的小孩问你是不是新来的哥哥，又说：“你脸上好像有雾，我看不清。”' },
        fifth: { t: '名册的第五行', d: '名册上记着沈家四口，格子却印了五行，第五行被墨涂死了。沈安的名字底下写的是“次子”。' },
        hand: { t: '规矩的笔迹', d: '门口木板上那几条规矩的字，和你在名册上签下的“阿平”，是同一种笔迹。' },
      },
      h: {
        rules: { p: () => '读 · 门口的规矩', use(c) {
          c.notePanel('祠规', `<ol class="rules">${G.Tex.RULES.map(r => `<li>${r}</li>`).join('')}</ol>` + (c.S.signed
            ? '<p class="note">……这字。横折的那一下往里勾，“不”字的点总是落得很重。和你在名册上签的“阿平”，是同一个人的笔迹。</p>'
            : '<p class="dim">墨色发黑，少说也写了十几年了。</p>'));
          if (c.S.signed) c.clue('hand');
          if (c.S.step === 'rules') { c.step('lamps'); setTimeout(() => { c.g('看完了？供桌上四盏命灯，一人一盏，人在灯在。'); c.g('每天早上头一件事，量灯芯。', null, () => setTimeout(() => boyBehindScreen(c), 1500)); }, 500); }
        } },
        lamp: { p: (c, i) => (c.S.step === 'lamps' || c.S.step === 'rules') ? `${c.S.flags.lampsSeen[i] ? '看看' : '量灯芯'} · ${['沈老', '沈德', '柳氏', '沈安'][i]}的命灯` : null, use(c, i) {
          const L = c.day.lamps[i], nm = ['沈老', '沈德', '柳氏', '沈安'][i];
          let ticks = ''; for (let k = 0; k <= 10; k++) ticks += `<div class="tick" style="bottom:${k * 10}%"><span>${G.I18N ? G.I18N.digit(k) : CN[k]}</span></div>`;
          c.notePanel(`命灯 · ${nm}`, `<div class="lampview"><div class="scale">${ticks}<div class="wick" style="height:${L * 10}%"></div><div class="flamecap" style="bottom:${L * 10}%"></div></div>
            <div class="txt"><p>灯盏是铜的，摸上去还温着。内壁上刻着十道细线，一道一寸。</p><p>灯芯露出油面，长 <b class="big">${c.fmt(L)}</b>。</p><p class="dim">灯前的红签上写着“${nm}”。</p></div></div>`);
          if (!c.S.flags.lampsSeen[i]) {
            c.S.flags.lampsSeen[i] = 1; c.A.tick(); c.refresh();
            if (c.S.flags.lampsSeen.every(Boolean) && c.S.step === 'lamps') {
              c.step('record');
              setTimeout(() => { c.g('量完了？名册在东墙边的案几上，把数儿记上，再签上你的名字。'); }, 600);
            }
          }
        } },
        registry: { p: () => '翻开 · 守祠名册', use(c) {
          c.A.paper(); const names = ['沈老', '沈德', '柳氏', '沈安'], who = ['祖父', '父亲', '母亲', '次子'];
          const rows = names.map((nm, i) => `<tr><td class="nm">${nm}</td><td class="rel">${who[i]}</td><td class="val">${c.S.signed ? `<span class="ink">${c.fmt(c.day.lamps[i])}</span>` : '<span class="blank">　</span>'}</td></tr>`).join('')
            + '<tr class="blotrow" id="blot"><td colspan="3"><div class="blot"></div></td></tr>';
          const foot = c.S.signed ? '<div class="sig">守祠人　<span class="ink kai">阿平</span></div>'
            : c.S.step === 'record' ? '<div class="sig">守祠人　<span class="blank">＿＿＿＿</span></div><button class="act" id="btnSign">记下灯芯，签上名字</button>'
            : `<div class="sig">守祠人　<span class="blank">＿＿＿＿</span></div><p class="dim">${c.S.step === 'rules' ? '先去看看门口的规矩。' : '四盏灯都得量过才能记。'}</p>`;
          c.UI.openPanel(`<div class="book"><div class="bh"><h2>守祠名册</h2><div class="date">腊月廿一 · 晨 · 量灯</div></div><table class="reg"><tr><th>名</th><th>分</th><th>灯芯</th></tr>${rows}</table>${foot}</div>`, 'paper');
          const blot = document.getElementById('blot'); blot.onclick = () => { blot.classList.add('looked'); c.clue('fifth'); };
          const b = document.getElementById('btnSign');
          if (b) b.onclick = () => {
            c.S.signed = true; c.S.recorded = 1; c.A.paper(); c.step('drawer');
            document.querySelectorAll('.reg .val').forEach((td, i) => setTimeout(() => { td.innerHTML = `<span class="ink fresh">${c.fmt(c.day.lamps[i])}</span>`; c.A.tick(); }, 250 + i * 380));
            setTimeout(() => { const s = document.querySelector('.sig'); if (s) s.innerHTML = c.trHtml('守祠人　<span class="ink kai fresh write">阿平</span>'); b.remove(); }, 1900);
            setTimeout(() => { c.g('阿平……嗯，字写得不赖。'); c.g('去西厢给我取一把香烛来。钥匙锁在供桌的抽屉里。'); c.g('那把铜字锁是我设的。数儿么……就在灯上。'); }, 2600);
          };
        } },
        drawer: { p: c => c.S.flags.keyTaken ? null : c.R.drawerOpen ? '拿起 · 西厢钥匙' : '看看 · 供桌的抽屉', use(c) {
          if (!c.R.drawerOpen) return c.lockPanel({ title: '铜字锁', desc: '抽屉上挂着一把四轮的铜字锁。每个轮子上方，刻着一个字；轮子只拨得出整寸。', labels: ['子', '母', '祖', '父'], code: '9814', btn: '拉开抽屉',
            onOk() { c.R.drawerOpen = 1; setTimeout(() => c.A.drawer(), 300); c.narr('（锁开了。抽屉滑出来，里面躺着一把铜钥匙。）', 3000); } });
          c.S.flags.keyTaken = true; c.W.show('key', false); c.give('key', '西厢钥匙'); c.step('key'); setTimeout(() => { c.R.drawerOpen = 0; c.A.drawer(); }, 1200);
          setTimeout(() => c.g('拿着了就去吧。西厢在西墙那边。'), 600);
        } },
        xixiang: { p: c => c.R.west.open ? null : (c.has('key') ? '用钥匙开锁 · 西厢门' : '看看 · 西厢门'), use(c) {
          if (!c.has('key')) { c.A.clunk(); return c.narr('（西厢的门上挂着一把铜锁，锁得死死的。）'); }
          c.take('key'); c.A.unlock(); setTimeout(() => { c.A.creak(); c.W.set('west', 1); }, 500);
          c.narr('（门开了。西厢里很暗，一股旧香烛和灰尘的味道。）');
          evening(c); setTimeout(() => c.g('……天要黑了。香烛明儿再取。'), 900);
        } },
        curtain: { p: () => '看看 · 后堂的布帘', use(c) {
          c.narr('（布帘很厚，底下透出一点暖黄的光。你把手伸过去，帘子后面是暖的，比前堂暖和得多。）', 4800);
          c.g('别往后堂去！……祖宗要清静。'); c.clue('warm');
        } },
        screen: { p: c => c.S.flags.boy === 'shown' ? '看看 · 屏风后面' : null, use(c) { boyBehindScreen(c); } },
        plaque: { p: () => '看看 · “福寿绵延”匾', use(c) {
          c.narr('（匾上四个金字：福寿绵延。字是从右往左读的。）');
          if (!c.S.flags.plaque) { c.S.flags.plaque = 1; c.g('那块匾啊……老辈人说，北斗主死，人的寿数都记在北斗星上。'); c.g('诚心的人，能把自己的寿，借给至亲……'); c.g('……', 2200); c.g('行了，干活吧。', 2400, () => c.clue('beidou')); }
        } },
      },
      night: {
        spot: 'screen', obj: '躲到屏风后面，看看前堂半夜会发生什么', hint: '子时了。别待在前堂……',
        lines: c => c.g('子时以后，别待在前堂。'),
        async scene(c) {
          c.narr('（子时。供桌上的灯焰忽然低了一下。）', 3000); await wait(2600);
          const s = c.W.shadow('west', 'child', 2.5, { scale: 1.52 }); await s.fade(0.92); await s.moveTo(1.35, 0.5);   // 弟弟踮着脚走到灯前
          c.narr('（一只小手拿着剪刀，剪下自己灯上的一截灯芯，接到了父亲的灯上。）', 4200);
          await s.snip(2); c.W.set('lampBoost', [3, 0.75]);                                            // 剪下自己的
          await s.carryTo(1.05, 0.35); c.W.set('lampBoost', [1, 1.5]);                                 // 端过去，接到父亲的灯上
          await wait(900); await s.moveTo(2.6, 0.7); await s.fade(0); s.remove();
        },
      },
    },
    // =====================================================================
    {
      n: 2, date: '腊月廿二', weather: '阴', room: '西厢 · 祭器房', light: 'overcast', eye: 1.5,
      lamps: [1.4, 4.4, 7.8, 7.9],
      measureNote: '有一盏灯，竟然比昨天长了。',
      setup(c) { base(c, 2); },
      start(c) { c.g('醒了？先去前堂量灯。'); },
      afterMeasure(c) {
        c.g('……灯芯一寸不少，都有去处。');
        c.g('今儿去西厢，把香烛取来。柜子上的锁……也是照着灯设的。', null, () => c.step('cabinet'));
      },
      obj: {
        cabinet: '打开西厢的香烛柜',
        altar: '把香烛摆上前堂的供桌',
        evening: OBJ_EVENING,
      },
      hints: {
        cabinet: ['锁上刻着四个字：一夜所失。昨儿记在名册上的，跟今儿量的，一盏一盏比。', '四盏灯，一夜一共少了多少？长了的那盏，得算回去。', '一寸九分。拨一、九。'],
        altar: ['香烛拿去前堂，摆上供桌。'],
      },
      clues: {
        recipe: { t: '没取的药方', d: '旧灯台底下压着一张发黄的药方：“小儿高热，腊月廿九开，未取。”药没来得及取回来。' },
        blood: { t: '带血的手帕', d: '父亲来上过香。蒲团上落下一方手帕，上面有咳出来的血。' },
        borrow: { t: '北斗星上借寿', d: '弟弟说：“爹咳血了。爷爷讲过，北斗星上能借寿……”他让你保密。' },
        scissors: { t: '孩子的剪刀', d: '西厢的竹篮里，有一把孩子手掌大小的剪刀，刃口沾着新鲜的灯油。' },
        three: { t: '只有三条的规矩', d: '名册前面写着：“祠堂规矩只有三条。”可门口的木板上，写着五条。' },
      },
      registry: c => '<p class="center"><button class="act ghost" id="regFront">往前翻几页</button></p>',
      registryMount(c) { const b = document.getElementById('regFront'); if (b) b.onclick = () => { b.outerHTML = c.trHtml('<p class="note">前面几页是祖父的字：“祠堂规矩只有三条：一灯一主，灯前不呼名，子时不回首。”——可门口的木板上，写着五条。</p>'); c.clue('three'); }; },
      h: {
        cabinet: { p: c => c.S.step === 'cabinet' ? '开锁 · 香烛柜' : null, use(c) {
          c.lockPanel({ title: '香烛柜', desc: '柜门上一把两轮的铜锁，锁面上刻着四个字。', plate: '一 夜 所 失', labels: ['寸', '分'], code: '19', onOk() {
            c.R.cabOpen = 1; c.R.cabLight.intensity = 0.7;   // 柜门打开，里面那捆香烛被照亮，先让人看一眼
            setTimeout(() => { c.W.show('cabCandles', false); c.give('candles', '一捆香烛'); c.step('altar'); setTimeout(() => { c.R.cabLight.intensity = 0.25; }, 2000); }, 1400);
            setTimeout(() => c.g('拿到了？摆到前堂供桌上去。'), 2400);   // 等香烛真的到手上再说
          } });
        } },
        oldLamp: { p: () => '看看 · 旧灯台', use(c) {
          c.W.show('note1', false);
          c.notePanel('纸条', '<p>旧灯台底下压着一张发黄的纸，是一张药方：</p><p class="kai big2">小儿高热，腊月廿九开，未取。</p><p class="dim">药，没来得及取回来。</p>'); c.clue('recipe');
        } },
        basket: { p: () => '看看 · 竹篮', use(c) { c.narr('（一篮子剪灯芯的剪刀。最上面那把只有孩子手掌大，刃口沾着新鲜的灯油。）', 4200); c.clue('scissors'); } },
        candle: { p: c => c.S.step === 'altar' && c.has('candles') ? '摆上 · 香烛' : null, use: placeCandles },
        incense: { p: c => c.S.step === 'altar' && c.has('candles') ? '摆上 · 香烛' : null, use: placeCandles },
        kerchief: { p: () => '看看 · 手帕', use(c) { c.W.show('kerchief', false); c.narr('（一方旧手帕。上面是一团一团咳出来的血。）', 3500); c.clue('blood'); } },
        window: boyWindow(['爹咳血了。', '爷爷讲过，北斗星上能借寿……', '你别跟别人说。'], 'borrow'),
      },
      night: {
        spot: 'screen', obj: '躲到屏风后面，看看半夜是谁来剪灯',
        async scene(c) {
          c.narr('（子时。正门那边，有人轻轻咳了一声。）', 3000); await wait(2800);
          const s = c.W.shadow('west', 'man', 2.9); await s.fade(0.75); await s.moveTo(1.05, 0.5);
          c.narr('（一只袖口沾着血点的大手，把弟弟灯上那截灯芯，又剪了回去。）', 4200);
          await s.snip(2); c.W.set('lampBoost', [1, 0.8]);                                             // 从自己灯上剪下来
          await s.carryTo(1.35, 0.35); c.W.set('lampBoost', [3, 1.4]);                                 // 接回弟弟的灯上
          await wait(900); await s.moveTo(2.9, 0.7); await s.fade(0); s.remove();
        },
      },
    },
    // =====================================================================
    {
      n: 3, date: '腊月廿三', weather: '小年 · 晴，很冷', room: '后堂外间', light: 'cold', eye: 1.44, birds: true,
      lamps: [1.3, 3.8, 6.7, 7.3],
      measureNote: '父亲和弟弟的灯，一夜各少了六分；母亲的，又少了一寸一分。',
      setup(c) { base(c, 3); c.W.set('curtain', 0); c.R.offerItems.forEach(m => m.visible = false); },
      start(c) { c.g('小年，祭灶。量完灯，跟我进后堂上香。'); },
      afterMeasure(c) {
        c.W.set('curtain', 1); c.A.paper();
        c.g('帘子我撩开了。后堂供台上的祭品，按墙上祭单的次序摆。', null, () => c.step('offer'));
      },
      obj: { offer: '进后堂，按墙上的祭单摆好供台上的祭品', evening: OBJ_EVENING },
      hints: { offer: ['墙上贴着祭单，先看看。', '甜嘴是糖瓜，净水是清水；香引路，油续命。', '糖瓜、清水、香、灯油。'] },
      clues: {
        note2: { t: '小碗底下的纸条', d: '牌位前那只小孩用的碗底下，压着母亲的字：“平儿，今年的灯芯，娘多剪一寸。”' },
        burn: { t: '母亲手上的烫伤', d: '小年饭后，母亲收碗。你看见她手背上新旧不一的烫伤，是灯油烫的。' },
        brother: { t: '原来有个哥哥', d: '弟弟问你家在哪。你说“就在这儿”，他愣了一下：“娘说，我原来有个哥哥。”' },
        ping: { t: '祖父念了一个字', d: '祖父在牌位前站了很久，嘴里念了一个“平”字，就停住了。' },
        short: { t: '灯芯去了哪儿', d: '两夜下来，四盏灯一共少了四寸三分。人过一夜，灯短一分，四盏灯两夜自己烧掉八分；剩下的三寸五分，没有接到这四盏灯上。灯芯一寸不少，都有去处——那它们去了哪儿？' },
      },
      registry: c => '<p class="center"><button class="act ghost" id="regCmp">把三天的数放在一起看</button></p>',
      registryMount(c) { const b = document.getElementById('regCmp'); if (b) b.onclick = () => { b.outerHTML = c.trHtml('<p class="note">廿一到廿三，四盏灯一共少了四寸三分。祖父的灯没人动，一夜正好少一分——人过一夜，灯短一分；四盏灯两夜自己烧掉八分。剩下的三寸五分，没有接到这四盏灯里的任何一盏上。</p>'); c.clue('short'); }; },
      h: {
        offerList: { p: () => '看看 · 墙上的祭单', use: c => c.notePanel('祭单', '<p class="kai big2">甜嘴先，净水次，<br>香引路，油续命。</p>') },
        offerTable: { p: c => c.S.step === 'offer' ? '摆祭品 · 供台' : null, use(c) {
          c.orderPanel({ title: '摆祭品', desc: '供台上四个位置，从左到右（对照墙上祭单）。', start: ['香', '灯油', '糖瓜', '清水'], target: ['糖瓜', '清水', '香', '灯油'], render: offerTile, onOk: () => offerDone(c) });
        } },
        bowl: { p: () => '看看 · 牌位前的小碗', use(c) {
          c.W.show('note2', false);
          c.notePanel('小碗底下的纸条', '<p>一只小孩用的碗，母亲说是“给祖宗的”。碗底压着一张纸，是母亲的字：</p><p class="kai big2">平儿，今年的灯芯，娘多剪一寸。</p>'); c.clue('note2');
        } },
        tablet: { p: c => c.S.flags.offered ? '看看 · 牌位' : null, use(c) { c.narr('（你身后，祖父对着牌位站了很久，嘴里念了一个字——）'); c.g('……平……', 2400, () => { c.narr('（他没再说下去。）'); c.clue('ping'); }); } },
        dinner: { p: () => '看看 · 饭桌', use(c) { c.narr('（四副碗筷。母亲收碗的时候，你看见她手背上新旧不一的烫伤——是灯油烫的。）', 4800); c.clue('burn'); } },
        window: {
          p: c => c.R.boyWindow.on ? '说话 · 窗外的小孩' : null,
          use(c) {
            c.R.boyWindow.on = 0.5; c.boy('哥哥，你家在哪？');
            setTimeout(() => c.confirmPanel('弟弟问你家在哪', '你想了想——', '就在这儿', '山那边', () => {
              c.boy('……就在这儿？'); c.boy('娘说，我原来有个哥哥。', null, () => { c.R.boyWindow.on = 0; c.A.patter(); c.clue('brother'); });
            }, () => {
              c.boy('山那边？……'); c.boy('娘说，我原来有个哥哥。', null, () => { c.R.boyWindow.on = 0; c.A.patter(); c.clue('brother'); });
            }), 1800);
          }
        },
      },
      night: {
        spot: 'hall2', obj: '后堂里有人。躲到供台旁边的暗处',
        async scene(c) {
          c.narr('（子时。后堂里，有人在对着牌位说话。）', 3000); await wait(2600);
          const s = c.W.shadow('hall2', 'old', 2.6); await s.fade(0.7); await s.moveTo(1.6, 0.28);    // 拄着拐，慢慢挪到牌位前
          s.setPose('bow');
          c.say('祖父', '再等等……', 2400); c.say('祖父', '等过了年……', 3000); await wait(5800);
          s.setPose('stand'); await wait(700); await s.fade(0); s.remove();
        },
      },
    },
    // =====================================================================
    {
      n: 4, date: '腊月廿四', weather: '扫尘 · 午后起雾', room: '西厢 · 画像箱', light: 'fog', eye: 1.38,
      lamps: [1.2, 3.2, 5.6, 6.7],
      measureNote: '父亲的灯掉得很快。再这样下去，会出事。',
      setup(c) { base(c, 4); c.W.show('underHit', true); },
      start(c) { c.g('今儿扫尘，一家人都要来。先量灯。'); },
      afterMeasure(c) { c.g('今儿扫尘，把供桌底下清理干净。', null, () => c.step('sweep')); },
      obj: { sweep: '扫尘日，把供桌底下清理干净', trunk: '打开西厢里的画像箱', evening: OBJ_EVENING },
      hints: {
        sweep: ['扫帚在西厢门边。', '拿了扫帚，扫供桌底下。'],
        trunk: ['安儿藏的那张纸条……对着名册看。', '剪了一寸给他爹。可灯一夜要烧掉一分……他爹那盏，实打实多了几分？', '四寸，一夜该烧到三寸九。量出来四寸四……多了五分。拨〇、五。'],
      },
      clues: {
        drawing: { t: '五个人的全家福', d: '弟弟画的全家福：爷、爹、娘、安……还有第五个人。第五个人没有脸。' },
        anScissors: { t: '刻着“安”的剪刀', d: '弟弟藏在供桌下的那把小剪刀，柄上刻着一个“安”字。' },
        back: { t: '画像的背面', d: '旧画像的背面写着：“长孙平，七岁。”' },
        print: { t: '灰里的小手印', d: '供桌底下的灰里，有一个小小的手印，比弟弟的还小。' },
        laugh: { t: '雾里的笑声', d: '天井起了雾。远处传来一声小孩的笑——不是从井那边，是从后堂。' },
      },
      h: {
        broom: { p: c => c.S.step === 'sweep' && !c.has('broom') ? '拿起 · 扫帚' : null, use(c) { c.W.show('broom', false); c.give('broom', '扫帚'); } },
        underAltar: { p: c => c.has('broom') && c.S.step === 'sweep' ? '扫 · 供桌底下' : c.S.flags.swept ? '看看 · 弟弟藏的东西' : '看看 · 供桌底下', use(c) {
          if (c.S.step === 'sweep' && c.has('broom')) {
            c.S.flags.swept = true; c.take('broom'); c.W.show('broom', true); c.W.show('underStash', true); c.step('trunk');
            c.narr('（扫帚碰到一个小布包：一把小剪刀，一张叠起来的画，还有一张折起来的蜡纸条。是弟弟藏的。）', 4800);
            if (!c.S.clues[c.S.day + ':print']) c.narr('（供桌底下黑乎乎的。灰里有一个小小的手印——比弟弟的还小。）', 4000, () => c.clue('print'));
            return;
          }
          if (c.S.flags.swept) {
            c.notePanel('弟弟藏的东西', `<img class="pic" src="${G.Tex.kidDrawing().toDataURL()}"><p>弟弟画的全家福：爷、爹、娘、安……第五个人，没有脸。</p><p>小剪刀底下压着一张折起来的蜡纸，是孩子歪歪扭扭的字：</p><p class="kai big2">廿一子时，剪一寸与爹。</p><p class="center"><button class="act ghost" id="scis">再看看那把剪刀</button></p>`);
            c.clue('drawing');
            document.getElementById('scis').onclick = e => { e.target.outerHTML = c.trHtml('<p class="note">剪刀柄上，刻着一个“安”字。</p>'); c.clue('anScissors'); };
            return;
          }
          c.narr('（供桌底下黑乎乎的。灰里有一个小小的手印——比弟弟的还小。）', 4000); c.clue('print');
        } },
        trunk: { p: c => c.R.trunkOpen ? '看看 · 旧画像' : c.S.step === 'trunk' ? '开锁 · 画像箱' : null, use(c) {
          const openPortrait = () => {
            c.notePanel('旧画像', `<img class="pic" src="${G.Tex.portrait(false).toDataURL()}"><p>十二年前的全家像。祖父、父亲，母亲怀里抱着一个七八岁的男孩。男孩的脸，被香火熏黑了。</p><p class="dim">画像边压着半张泛黄的旧纸，是祖父的字：<span class="kai">「旧岁试以灯芯相续，剪一寸，实得五分。余者凭空而去，如沉深井。」</span></p><p class="center"><button class="act ghost" id="flip">翻到背面</button></p>`, 'paper', () => {
              if (c.S.step === 'trunk') {
                c.step('evening');
                c.narr('（天井里，父母吵了起来。）', 2600);
                c.say('父亲', '安儿半夜对着空气叫哥哥！');
                c.narr('（一只碗摔在地上。母亲一句话也没说。）', 3500);
              }
            });
            document.getElementById('flip').onclick = e => { e.target.outerHTML = c.trHtml('<p class="note">背面写着一行小字：长孙平，七岁。</p>'); c.clue('back'); };
          };
          if (!c.R.trunkOpen) {
            return c.lockPanel({ title: '西厢画像箱', desc: '一把两轮的铜锁。箱盖铜牌上刻着四个字。', plate: '借 寸 实 得', labels: ['寸', '分'], code: '05', onOk() { c.R.trunkOpen = 1; c.W.show('trunkLock', false); openPortrait(); } });
          }
          openPortrait();
        } },
        window: { p: () => '听 · 窗外雾里的声音', use(c) { c.narr('（雾里，远远传来一声小孩的笑。你以为是井里——不对，是从后堂那边。）', 4500); c.clue('laugh'); } },
      },
      night: {
        spot: 'screen', obj: '躲到屏风后面',
        async scene(c) {
          c.narr('（子时。没有风。）', 2200); await wait(2400);
          for (let k = 0; k <= 20; k++) { c.R.flameLean = k / 20 * 0.55; await wait(60); }
          c.W.set('nicheGlow', 0.8);
          c.narr('（所有的灯焰，同时倒向了后堂。帘子底下，透出一点小小的光。）', 4500); await wait(4800);
          c.say('', '……平……', 2600); await wait(2000);
          c.narr('（身后有人轻轻叫了一声。你没有回头。）', 3500); await wait(3600);
          c.R.flameLean = 0; c.W.set('nicheGlow', 0);
        },
      },
    },
    // =====================================================================
    {
      n: 5, date: '腊月廿五', weather: '风雪', room: '东厢 · 祖父的木箱', light: 'snow', eye: 1.32, snow: 'fall',
      lamps: [1.1, 2.6, 4.5, 6.1], helper: '祖父（病中）',
      measureNote: '祖父的灯只剩一寸一分。',
      setup(c) { base(c, 5); },
      start(c) { c.narr('（祖父起不来床了。你第一次一个人去量灯。）', 3500); },
      afterMeasure(c) {
        c.g('平儿……灯要续上……'); c.g('……阿平？是你。替我看着灯。'); c.g('木箱……你打开……锁上的数……我记不得了……灯芯……都有去处……', null, () => c.step('chest'));
      },
      obj: { chest: '打开东厢祖父的木箱', evening: OBJ_EVENING },
      hints: { chest: ['箱盖上刻着字……四夜……灯芯去了哪儿……', '从廿一到今天，四盏灯一共少了多少？人过一夜，灯短一分，减掉各自烧掉的，剩下的就是去了别处的。名册上都记着。', '七寸五分……拨七、五……'] },
      clues: {
        breath: { t: '没有白雾', d: '风雪里，你对着手哈了一口气——没有白雾。家里人说话时，嘴边都有。' },
        cold: { t: '冰凉的手', d: '祖父抓住你的手：“你的手怎么这么凉……平儿？”' },
        lock: { t: '长命锁', d: '祖父的木箱底下，压着一把孩子戴的长命锁，锁上刻着一个“平”字。' },
        fake: { t: '你是假的吗', d: '弟弟问：“爹说我看见的都是假的。你是假的吗？”' },
        script: { t: '换了的笔迹', d: '名册上，从今天起，四盏灯的数字都是你记的。前几页祖父的字旁边，有人用孩子的笔迹描过一遍。' },
      },
      registry: () => '<p class="center"><button class="act ghost" id="regHand">看看前几页的字</button></p>',
      registryMount(c) { const b = document.getElementById('regHand'); if (b) b.onclick = () => { b.outerHTML = c.trHtml('<p class="note">祖父的字旁边，有人用孩子的笔迹，一笔一笔描过一遍。那笔迹，和你的一样。</p>'); c.clue('script'); }; },
      h: {
        chest: { p: c => c.R.chestOpen ? '看看 · 木箱里' : c.S.step === 'chest' ? '开锁 · 祖父的木箱' : null, use(c) {
          if (!c.R.chestOpen) return c.lockPanel({ title: '祖父的木箱', desc: '一把两轮的铜锁。箱盖上刻着几个字。', plate: '四 夜 去 向', labels: ['寸', '分'], code: '75', helper: '病中的祖父', reg: true, onOk() { c.R.chestOpen = 1; diary(c); } });
          diary(c);
        } },
        grandpa: { p: () => '说话 · 病着的祖父', use(c) {
          if (c.S.step === 'evening' || c.S.step === 'free' || c.S.step === 'sleep') {
            if (!c.S.flags.coldHand) { c.S.flags.coldHand = 1; c.narr('（祖父从被子里伸出手，抓住了你的手。）'); c.g('你的手怎么这么凉……', 2600); c.g('……平儿？', 2600, () => c.clue('cold')); return; }
            return c.tip("天黑了，回东厢睡吧。");
          }
          const hs = c.day.hints[c.S.step]; if (!hs) return c.tip('……咳。');
          c.hintTip(hs[Math.min(c.S.hint++, hs.length - 1)]);
        } },
        snowYard: { p: () => '哈一口气', use(c) { c.narr('（风雪灌进天井。你对着手哈了一口气——没有白雾。）', 3500); c.clue('breath'); } },
        burner: { p: () => '哈一口气', use(c) { c.narr('（风雪灌进天井。你对着手哈了一口气——没有白雾。）', 3500); c.clue('breath'); } },
        window: boyWindow(['哥哥。', '爹说我看见的都是假的。', '你是假的吗？'], 'fake'),
      },
      night: {
        spot: 'innerNight', obj: '躲到后堂供台旁边的暗处',
        async scene(c) {
          c.narr('（子时。风雪把内间的帘子吹得一鼓一鼓的。）', 3200); await wait(3000);
          c.W.set('innerGlow', 0.55);
          const s = c.W.shadow('inner', 'woman', 0.6, { pose: 'kneel' }); s.kneeling = true; await s.fade(0.86);
          c.narr('（帘子后面，一个女人剪下自己的灯芯，接到一盏小灯上。）', 4500);
          await s.snip(2);
          c.W.set('nicheGlow', 1.0); c.W.set('innerGlow', 0.95);
          const prevInner = c.R.innerLight ? c.R.innerLight.intensity : 0.12;
          if (c.R.innerLight) c.R.innerLight.intensity = 1.35;          // 借已有的内间灯让那盏小灯亮起时的暖光透出帘底
          await wait(2600);
          c.W.set('innerGlow', 0); await s.fade(0); s.remove(); c.W.set('nicheGlow', 0);
          if (c.R.innerLight) c.R.innerLight.intensity = prevInner;
        },
      },
    },
    // =====================================================================
    {
      n: 6, date: '腊月廿六', weather: '大雪封山', room: '后堂帘后', light: 'blizzard', eye: 1.25, snow: 'fall', helper: '祖父（病中）',
      lamps: [1.0, 2.0, 3.4, 5.5],
      setup(c) { base(c, 6); c.W.set('inner', 0); c.W.show('pole', true); },
      start(c) { c.narr('（大雪封了山。）', 2600); },
      afterMeasure(c) { c.g('昨夜……帘子后头有光……你去后堂看看……', null, () => c.step('pole')); },
      obj: { pole: '设法进后堂内间看看', inner: '进内间看看', tear: '门口的规矩里，有一条在骗人。撕掉它', evening: OBJ_EVENING },
      hints: {
        pole: ['帘钩上……挂着什么？去看看。', '那是浸了灯油的麻丝……西厢放油的那头，找找。', '西厢墙角那根长竹竿……拿来挑帘钩。'],
        inner: ['进去……看看就回来……', '那面蒙着布的铜镜……去看看。'],
        tear: ['昨夜……帘子后头那个女人……是谁？', '早上量的灯……谁那盏少了整整一寸……一点没接回来？', '是你娘……第二条说那不是你的家人……撕第二条。'],
      },
      clues: {
        dream: { t: '娘梦里叫平儿', d: '弟弟问你叫什么。“阿平。”他说：“娘梦里也叫平儿。”' },
        father: { t: '要拿就拿我的', d: '牌位前的蒲团还是温的。父亲刚刚跪过：“列祖列宗，要拿就拿我的，别拿安儿的。”' },
        bowlAgain: { t: '又摆上的小碗', d: '牌位前那只小碗又摆上了，碗边还有一点温热的米汤。' },
        cloth: { t: '镜布上的手印', d: '蒙着铜镜的布上，有一个小小的手印。' },
        stars: { t: '木匣里的辅星', d: '牌位架背后的北斗木匣里，祖父在开阳旁边用朱笔添了一颗小星：“辅星藏在开阳后头。看得见它的人，留不住。”七星之外，还藏着一颗。' },
      },
      h: {
        pole: { p: c => c.S.step === 'pole' && !c.has('pole') ? '拿起 · 缠麻布的长竹竿' : null, use(c) {
          c.W.show('pole', false); c.give('pole', '长竹竿');
          c.narr('（竿头缠着一圈浸满灯油、烤得发黑的麻布——和内间铜帘钩上挂着的焦黑麻丝一模一样。）', 4600);
        } },
        innerCurtain: { p: c => c.R.innerCol.off ? null : c.has('pole') ? '挑开 · 内间的帘子' : '看看 · 内间的帘子', use(c) {
          if (!c.has('pole')) return c.narr('（帘钩挂在高处，踮脚也够不着。铜钩上挂着几丝浸了灯油的焦黑麻线，帘脚青砖上落着几滴灯油印。）', 4800);
          c.take('pole'); c.W.set('inner', 1); c.A.paper(); c.narr('（竹竿一挑，帘子卷了上去。）'); c.step('inner');
        } },
        mirror: { p: () => '看看 · 蒙着布的铜镜', use(c) { c.narr('（一面老铜镜，蒙着布。布上有一个小小的手印。）', 3600); c.clue('cloth'); innerSeen(c); } },
        nicheBack: { p: c => c.S.flags.beidouDone ? '看看 · 墙里的木匣' : '拨动 · 北斗七星木匣', use(c) {
          if (c.S.flags.beidouDone) { c.narr('（牌位架背后，一只木匣嵌在墙里，打不开。匣面上刻着北斗七星。）', 4000); return; }
          c.beidouPanel(() => {
            c.S.flags.beidouDone = true;
            c.notePanel('北斗木匣', '<p>七星依次亮起，匣盖一松。里面是一张旧纸，画着北斗七星。开阳旁边，祖父用朱笔添了一颗小星，旁边一行小字：</p><p class="kai big2">辅星藏在开阳后头。<br>看得见它的人，留不住。</p><p class="dim">七星之外，还藏着一颗。</p>');
            c.clue('stars'); innerSeen(c);
          });
        } },
        tablet: { p: () => '看看 · 牌位前', use(c) { c.narr('（蒲团还是温的。好像刚有人跪过。）'); c.say('父亲（远远的回声）', '列祖列宗，要拿就拿我的，别拿安儿的。', 4000, () => c.clue('father')); } },
        bowl: { p: () => '看看 · 小碗', use(c) { c.narr('（那只小碗又摆上了。碗边还有一点温热的米汤，旁边青砖上沾着几滴灯油印。）', 4200); c.clue('bowlAgain'); } },
        // 第 6 天的推理：门口五条规矩里，哪一条在骗人？
        // 依据：昨夜帘后那个女人剪了自己的灯芯接到小灯上；今早量灯，只有柳氏那盏少了整整一寸、一点没接回来（父子各少六分 = 剪一寸、接回半寸）
        // → 那个女人就是母亲，第二条“那不是你的家人”是假话。第 1 条也是后加的（第 2 天“只有三条的规矩”），可它没说假话。
        rules: { p: c => c.S.step === 'tear' ? '撕下 · 门口的一条规矩' : '读 · 门口的规矩', use(c) {
          if (c.S.step !== 'tear') return c.notePanel('祠规', `<ol class="rules">${G.Tex.RULES.map(r => `<li>${r}</li>`).join('')}</ol>`);
          c.rulePanel({
            title: '门口的规矩', desc: '撕下哪一条？', answer: 1,
            wrong: i => i === 0 ? '（这一条字迹稚嫩……它不让人说话，可它没骗人。）' : '（这是祖父定下的老规矩，名册前头写着。）',
            onOk() {
              c.S.flags.torn = true;
              c.tearRuleAnim(() => {
                c.narr('（你把第二条撕了下来。纸背上的墨，渗进木头里，好多年了。）', 4000);
                evening(c);
              });
            },
          });
        } },
        window: boyWindow(['哥哥，你叫什么？', '……阿平？', '娘梦里，也叫平儿。'], 'dream'),
      },
      night: {
        spot: 'screen', obj: '躲到屏风后面',
        async scene(c) {
          c.narr('（子时。前堂里，同时来了两个人。）', 3000); await wait(2800);
          const a = c.W.shadow('west', 'man', 2.9); const b = c.W.shadow('west', 'child', 0.1, { flip: true });
          a.fade(0.75); await b.fade(0.75);
          b.setPose('carry'); a.moveTo(1.9, 0.5); await b.moveTo(0.9, 0.4);                           // 弟弟捏着剪下的灯芯，父亲手里拿着剪刀
          a.setPose('reach');
          c.say('沈安', '爹？你也是来……', 3000); await wait(3000);
          c.say('沈德', '……安儿。你手里拿的是什么？', 3400); await wait(3600);
          a.setPose('stand'); b.setPose('stand'); a.moveTo(1.45, 0.4); await b.moveTo(1.2, 0.4);
          a.setPose('kneel'); b.face(1);                                                                // 父亲跪下来，把孩子搂住
          c.narr('（父子俩抱在一起，哭出了声。从今往后，他们不会再互相剪灯了。）', 5000); await wait(5200);
          a.fade(0); await b.fade(0); a.remove(); b.remove();
        },
      },
    },
    // =====================================================================
    {
      n: 7, date: '腊月廿七', weather: '白天如夜', room: '天井的井', light: 'dark', eye: 1.17, blue: true, snow: true, helper: '祖父（病中）',
      lamps: [0.9, 1.9, 2.8, 5.4],
      measureNote: '父亲和弟弟的灯，这一夜只少了一分——他们不剪了。母亲的灯只剩两寸八分，是全家最危险的。',
      setup(c) { base(c, 7); c.W.set('slab', 0); c.W.show('rod', true); c.W.show('wellChain', true); c.W.show('wellKey', true); c.R.flameLean = 0.22; },
      start(c) { c.narr('（天黑得像夜里。灯焰发着蓝光。）', 3200); },
      afterMeasure(c) {
        c.say('井里', '一盏灯，照爷爷；两盏灯，照爹娘；', 3600);
        c.say('井里', '小弟弟，占一盏；第五盏，没人讲。', 4000, () => c.step('well'));
      },
      obj: { well: '天井的井里有声音，设法打开井口', comic: '井底有一张撕碎的画，把它排回原样', evening: OBJ_EVENING },
      hints: {
        well: ['那童谣……最后一句，唱的什么？', '第五盏……在后堂。钥匙……在牌位架后头。', '牌位架后头拿钥匙……西厢拿铁钎……先开锁，再撬。'],
        // 井底连环画：5 格按发生的先后排。依据：第 2 天药方“孩子高烧、未抓”（病在先）→ 出门请郎中 → 门关着、雪越来越厚地等 → 第五盏灯是后来点的（第 5 天日记、帘后小灯）→ 规矩是孩子写的（第 1 天笔迹、第 7 天木板背面草稿）
        comic: ['那几张画……是一件事。有先，有后。', '那年腊月……孩子先病了，方子没抓上……他娘出门去请郎中……', '先病……再出门……再等……再点灯……最后，写字。'],
      },
      clues: {
        tally: { t: '井壁的划痕', d: '井壁上一道一道的划痕，五道一组，一共十二组。像在记年。' },
        draft: { t: '规矩的草稿', d: '木板被风吹翻了。背面是最早的一版规矩，涂了又改，字迹稚嫩。' },
        smallShadow: { t: '矮小的影子', d: '后堂的灯光下，你投在墙上的影子，比你本人矮小得多。' },
        escape: { t: '我们逃吧', d: '弟弟说：“哥哥，我们逃吧，带上你，去山外头。”' },
        mother: { t: '她叫你平儿', d: '母亲在后堂回过头，看着墙上的影子，轻声说：“平儿？是你吗？”你回答了，她听不见。' },
      },
      h: {
        wellKey: { p: c => c.S.step === 'well' && !c.has('wellKey') && !c.S.flags.wellUnlocked ? '拿起 · 暗缝里的生锈钥匙' : null, use(c) {
          c.W.show('wellKey', false); c.give('wellKey', '井锁钥匙'); c.A.paper();
          c.notePanel('井锁钥匙', '<p>牌位架背面的暗缝里，藏着一把生锈的铁钥匙，裹着一小截熏黑的灯芯纸，是祖父的字：</p><p class="kai big2">井底寒气太重，安儿老往那儿跑。<br>锁上，钥匙收在平儿灯边。</p>');
        } },
        rod: { p: c => c.S.step === 'well' && !c.has('rod') ? '拿起 · 铁钎' : null, use(c) { c.W.show('rod', false); c.give('rod', '铁钎'); } },
        well: { p: c => c.R.slabOpen ? '看看 · 井里' : !c.S.flags.wellUnlocked ? (c.has('wellKey') ? '开锁 · 井口铁链' : '听 · 井里的声音') : (c.has('rod') ? '撬开 · 井口石板' : '看看 · 冻住的石板'), use(c) {
          if (!c.S.flags.wellUnlocked) {
            if (!c.has('wellKey')) return c.narr('（井里有个孩子在唱歌。石板压着一条生锈的铁链，旧铜锁环上系着半截焦黑灯芯布条；石板边也冻死在井沿上。）', 4800);
            c.take('wellKey'); c.S.flags.wellUnlocked = true; c.W.show('wellChain', false); c.A.unlock();
            return c.narr('（铁链解开了。可石板边缘冻死在井沿的冰里，缝里透着铁锈印，徒手推不动。）', 4200);
          }
          if (!c.R.slabOpen && !c.has('rod')) return c.narr('（铁链已经解开了，可井口石板冻死在井沿上，得找件趁手的铁器撬动。）', 4000);
          if (!c.R.slabOpen) { c.take('rod'); c.W.set('slab', 1); c.A.clunk(); }
          const showWellNote = () => {
            c.notePanel('井里', `<p>井壁上，一道一道的划痕。井底的冰上，搁着一只小布鞋。</p><p>拼好的画背面，是孩子歪歪扭扭的字：</p><p class="kai big2">我不想走。</p><p class="dim">那笔画的习惯，和门口的规矩一模一样。</p><p class="center"><button class="act ghost" id="tally">数一数划痕</button></p>`, 'paper', () => { if (c.S.step === 'comic' || c.S.step === 'well') evening(c); });
            document.getElementById('tally').onclick = e => { e.target.outerHTML = c.trHtml('<p class="note">五道一组，一共十二组。像在记年。</p>'); c.clue('tally'); };
          };
          if (!c.S.flags.noteMended) {
            if (c.S.step === 'well') c.step('comic');
            c.comicPanel(() => { c.S.flags.noteMended = true; showWellNote(); });
            return;
          }
          showWellNote();
        } },
        rules: { p: () => '看看 · 被吹翻的木板', use(c) { c.notePanel('木板的背面', '<p>风把木板吹翻了。背面是最早的一版规矩，涂了又改：</p><p class="kai big2" style="opacity:.8">半夜看见家人……<s>别怕</s>……不要跟，不要叫。<br>灯灭之前……<s>不许走</s>……</p><p class="dim">字迹稚嫩，像个孩子写的。</p>'); c.clue('draft'); } },
        offerList: { p: () => '看看 · 墙上的影子', use(c) { c.narr('（后堂的灯光把你的影子投在墙上——那影子比你矮小得多，像个孩子。）', 4200); c.clue('smallShadow'); } },
        tablet: { p: () => '看看 · 牌位前', use(c) { c.narr('（母亲刚才就跪在这里。她回过头，看着墙上那个孩子模样的影子——）'); c.say('母亲', '平儿？是你吗？', 3200); c.narr('（你回答了。她听不见，只是哭。）', 3500, () => c.clue('mother')); } },
        window: boyWindow(['哥哥。', '我们逃吧。', '带上你，去山外头。'], 'escape'),
      },
      nightSetup(c) { c.R.flameBlue = 1; c.R.flameLean = 0; },
      night: {
        spot: 'hall2', obj: '躲到后堂供台旁边的暗处',
        async scene(c) {
          c.narr('（子时。灯焰全是蓝的。）', 2600); await wait(2600);
          const g = c.W.shadow('hall2', 'old', 1.3, { pose: 'bow' }); await g.fade(0.7);               // 祖父对着牌位弯着腰
          c.say('祖父', '平儿，爷爷对不住你……那年，是爷爷编的……', 4600); await wait(4800);
          const m = c.W.shadow('hall2', 'woman', 2.8, { flip: true }); await m.fade(0.7); await m.moveTo(2.1, 0.5);
          g.setPose('stand'); g.face(1);
          c.say('母亲', '爹，您也来了。', 3000); await wait(3200);
          m.setPose('kneel');
          c.narr('（两个人，谁都没再说话。）', 3200); await wait(3400);
          g.fade(0); await m.fade(0); g.remove(); m.remove();
        },
      },
    },
    // =====================================================================
    {
      n: 8, date: '腊月廿八', weather: '雪停', room: '牌位后的暗格', light: 'golden', eye: 1.05, snow: true, helper: '祖父（病中）',
      lamps: [0.8, 1.8, 2.2, 5.3],
      measureNote: '你低头看量灯的手——是一双七岁孩子的手。',
      setup(c) { base(c, 8); c.W.set('niche', 0); c.R.tablets.forEach((tb, i) => tb.slot = i); c.R.overturned.position.copy(c.R.tabletSlots[4]); },
      start(c) { c.narr('（雪停了。安静得连脚步声都没有。）', 3200); },
      afterMeasure(c) { c.g('后堂的牌位……被人挪乱了……摆回去……', null, () => c.step('tablets')); c.g('它们原来站在哪儿……墙记得。'); },
      obj: { tablets: '把后堂被挪乱的牌位，摆回原来的位置', niche: '看看牌位架下弹开的暗格', evening: OBJ_EVENING },
      hints: { tablets: ['牌位后面那块板，被香火熏了几十年……你去看看。', '熏黑的板上留着一块块干净的印子，高矮、顶上的样子，一块对一块。', '从左到右：倒扣的那块、曾祖、高祖、曾祖母、祖母。'] },
      clues: {
        mirror: { t: '镜子里的孩子', d: '铜镜里，是一个穿着旧衣裳的七岁男孩，和画像里被熏黑脸的孩子一模一样。' },
        washed: { t: '倒扣的牌位', d: '那块倒扣的牌位，用清水洗掉香灰，正面写着：长孙沈平之位。' },
        sameSign: { t: '十二年前的签名', d: '名册往前翻十二年，同一天的那一页，有一个一模一样的签名：阿平。' },
        truth: { t: '祖父说出了一切', d: '祖父说：十二年前的除夕，续寿的秘法是他编的；第五盏灯是他点的；阿平，就是平儿。' },
        ask: { t: '你是不是我哥哥', d: '弟弟一个人跑来，问你：“哥哥，你是不是我哥哥？”' },
      },
      registry: () => '<p class="center"><button class="act ghost" id="regOld">往前翻十二年</button></p>',
      registryMount(c) { const b = document.getElementById('regOld'); if (b) b.onclick = () => { b.outerHTML = c.trHtml('<p class="note">十二年前，腊月廿一那一页的守祠人一栏，签着一个一模一样的名字：<span class="kai">阿平</span>。</p>'); c.clue('sameSign'); }; },
      h: {
        tablet: { p: c => c.S.step === 'tablets' ? '重新摆 · 牌位' : null, use(c) {
          const P = c.P, saved = { x: P.pos.x, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, eye: P.eye };
          c.orderPanel({ title: '重摆牌位', desc: '从左到右五个位置，点两块交换。', start: TAB_START.slice(), target: TAB_TARGET, render: tabletTile, dock: true,
            onOpen() { P.pos.set(-0.4, 0, -3.55); P.eye = 1.42; P.yaw = 0; P.pitch = -0.05; },
            onClose() { P.pos.set(saved.x, 0, saved.z); P.eye = saved.eye; P.yaw = saved.yaw; P.pitch = saved.pitch; },
            onSwap(cur) { c.R.tablets.forEach(tb => tb.slot = cur.indexOf(tb.name)); c.R.overturned.position.copy(c.R.tabletSlots[cur.indexOf('倒扣的牌位')]); },
            onOk() { solveTablets(c.R); c.A.clunk(); c.W.set('niche', 1); c.narr('（咔哒一声，牌位架正中下方，一块木板弹开了。）', 3500); c.step('niche'); } });
        } },
        sootWall: { p: () => '看看 · 牌位后面的木板', use(c) { c.narr('（牌位后面的木板，被几十年的香火熏得乌黑。乌黑里留着一块块干净的印子，高矮不一，顶上的样子也不一样。）', 5200); } },
        offerTable: { p: c => c.R.nicheOpen ? '看看 · 暗格里的灯' : null, use(c) { return c.day.h.niche.use(c); } },   // 供台挡在暗格前面，从这边也能看
        niche: { p: c => c.R.nicheOpen ? '看看 · 暗格里的灯' : null, use(c) {
          c.narr('（一盏小小的灯，亮得比供桌上任何一盏都旺。灯座的名牌上，写着一个字：平。）', 5000);
          if (c.S.step === 'niche') { evening(c); }
        } },
        overturned: { p: () => '洗 · 倒扣的牌位', use(c) { c.narr('（你用清水洗掉牌位上的香灰。正面写着：长孙沈平之位。）', 4500); c.clue('washed'); } },
        mirror: { p: () => '看看 · 铜镜', use(c) { c.narr('（镜子里，是一个七岁的男孩，穿着旧衣裳。你抬手，他也抬手。）', 4500); c.clue('mirror'); } },
        grandpa: { p: () => '说话 · 病着的祖父', use(c) {
          if (c.R.nicheOpen && !c.S.flags.truth) {
            c.S.flags.truth = 1; c.g('你看见了……'); c.g('十二年前的除夕，平儿发着烧。他娘走山路去请郎中，没赶回来。'); c.g('哪有什么借寿……是我编的。第五盏灯，是我点的。');
            c.g('阿平……你就是平儿。', 3600, () => c.clue('truth')); return;
          }
          if (c.S.step === "evening" || c.S.step === "sleep") { if (c.S.flags.goSee) return c.tip("去吧……子时，去看看那盏灯……"); c.S.flags.goSee = 1; return c.g("去吧……子时，去看看那盏灯……"); }
          const hs = c.day.hints[c.S.step]; if (!hs) return c.tip("……咳。"); c.hintTip(hs[Math.min(c.S.hint++, hs.length - 1)]);
        } },
        window: boyWindow(['哥哥。', '你是不是我哥哥？'], 'ask'),
      },
      night: {
        spot: 'niche', obj: '去后堂，到第五盏灯前面',
        async scene(c) {
          c.narr('（你伸手，碰了碰那团灯焰。）', 2600); await wait(2600);
          await c.UI.fade(1, 900);
          for (const [t, s] of [['十二年前', '除夕夜'], ['', '一个发着烧的孩子'], ['', '雪地里，母亲奔跑的背影'], ['', '祖父在灯前，跪了一夜']]) await c.UI.daycard(t, s, 2400);
          await c.UI.fade(0, 1200);
        },
      },
    },
    // =====================================================================
    {
      n: 9, date: '腊月廿九', weather: '晴 · 夕阳血红', room: '梁上阁楼', light: 'sunset', eye: 1.05, snow: true, helper: '祖父（病中）',
      lamps: [0.7, 1.7, 1.6, 5.2],
      measureNote: '母亲这几天只剪半寸了。可照这样下去，她的灯也快见底了。',
      setup(c) { base(c, 9); c.W.set('ladder', 0); c.R.coatBoxOpen = 0; },
      start(c) { c.narr('（腊月廿九。门口贴上了春联。）', 3000); },
      afterMeasure(c) { c.g('阁楼上……有平儿的东西……梯子在天井……', null, () => c.step('ladder')); },
      obj: {
        ladder: '把天井的梯子搬到后堂，爬上阁楼',
        coat: '在阁楼里找到平儿的东西',
        box: '打开阁楼里那只孩子的小木箱',
        evening: c => eggReady(c) && !c.S.flags.wrote ? '天快黑了。门口的木板……好像可以写字了' : OBJ_EVENING,
      },
      hints: { ladder: ['天井墙边靠着一架梯子。', '把梯子搬到后堂，顶棚上有个方口。'], coat: ['阁楼里有只小木箱。'], box: ['那箱子是他娘锁的……箱盖上刻的字，你看见了？', '他娘每天夜里给平儿剪一寸……剪了多少年，那罐灰底下刻着。一年，三百六十五夜。', '十二年……四、三、八、〇。'] },
      clues: {
        list: { t: '涂掉的名字', d: '母亲写守岁的名单：祖父、父亲、母亲、弟弟。停了很久，又写了一个“平”字，再用墨涂掉。' },
        couplet: { t: '五个人的春联', d: '大门上新贴的春联，下款写着五个人的名字。墨还没干。' },
        ash: { t: '灯芯灰', d: '阁楼的陶罐里是满满一罐灯芯灰。罐底刻着十二道划痕。' },
        fit: { t: '正合身的棉袄', d: '那件七岁孩子的旧棉袄，你比了比——正合你现在的身量。' },
        predict: { t: '撑不到来年', d: '把名册上的数往下推：照这样下去，除夕夜，母亲的灯撑不住。' },
      },
      registry: () => '<p class="center"><button class="act ghost" id="regPred">往下推算</button></p>',
      registryMount(c) { const b = document.getElementById('regPred'); if (b) b.onclick = () => { b.outerHTML = c.trHtml('<p class="note">母亲的灯：八寸九分、七寸八分、六寸七分、五寸六分、四寸五分、三寸四分——每晚少一寸一分；这几天少剪了，两寸八分、两寸二分、一寸六分，每晚少六分。照这样下去，除夕夜只剩一寸；过不了正月初二。</p>'); c.clue('predict'); }; },
      h: {
        yardLadder: { p: c => !c.has('ladder') && c.S.step === 'ladder' ? '扛起 · 梯子' : null, use(c) { c.W.show('yardLadder', false); c.give('ladder', '梯子'); } },
        hatch: { p: c => c.P.level ? '下去 · 后堂' : c.P.pos.z > -3.45 ? null : c.W.props.ladder.visible ? '爬上 · 阁楼' : c.has('ladder') ? '架好梯子 · 顶棚的方口' : null, use(c) {   // 人得在后堂里（以前隔着门梁就能点）
          if (c.P.level) return c.climb(false);
          if (!c.W.props.ladder.visible) { c.take('ladder'); c.W.set('ladder', 1); c.A.clunk(); if (c.S.step === 'ladder') c.step('coat'); return; }
          c.climb(true);
        } },
        coat: { p: c => c.R.coatBoxOpen ? '看看 · 旧棉袄' : '看看 · 小木箱', use(c) {
          if (!c.R.coatBoxOpen) {
            if (c.S.step === 'coat') c.step('box');
            return c.lockPanel({ title: '小木箱', desc: '一只孩子用的小木箱，挂着一把四轮的铜锁。箱盖上刻着几个字。', plate: '娘 剪 给 你 的', labels: ['千', '百', '十', '寸'], code: '4380', btn: '打开箱子',
              onOk() { c.R.coatBoxOpen = 1; c.narr('（锁开了。箱子里叠着一件小小的旧棉袄。）', 3000); } });
          }
          if (!c.S.flags.coatRead) {
            c.S.flags.coatRead = 1;
            c.notePanel('旧棉袄', '<p>一件七岁孩子穿的旧棉袄。口袋里有一张纸，是母亲的字：</p><p class="kai big2">十二年，四千三百八十寸。</p><p class="dim">每晚一寸，十二年。</p>', 'paper', () => { if (c.S.step === 'coat' || c.S.step === 'box') evening(c); });
            return;
          }
          c.narr('（你把棉袄比在身上——正合你现在的身量。）', 3500); c.clue('fit');
        } },
        ashJar: { p: () => '看看 · 陶罐', use(c) { c.narr('（满满一罐灯芯灰。罐底刻着十二道划痕。）', 3500); c.clue('ash'); } },
        redList: { p: () => '看看 · 守岁名单', use(c) { c.notePanel('守岁名单', '<p class="kai big2">祖父　父亲　母亲　弟弟　<s>平</s></p><p class="dim">那个“平”字，写了又用墨涂掉了。</p>'); c.clue('list'); } },
        gateCouplet: { p: () => '看看 · 春联', use(c) { c.narr('（新贴的春联，墨还没干。下款写着五个人的名字。）', 3500); c.clue('couplet'); } },
        rules: { p: c => eggReady(c) && !c.S.flags.wrote && c.S.step === 'evening' ? '写字 · 门口的木板' : '读 · 门口的规矩', use(c) {
          if (!(eggReady(c) && !c.S.flags.wrote && c.S.step === 'evening')) return c.notePanel('祠规', `<ol class="rules">${G.Tex.RULES.map((r, i) => `<li class="${i === 1 ? 'struck' : ''}">${r}</li>`).join('')}</ol>`);
          c.confirmPanel('在木板上写一条规矩', '你拿起笔。这些规矩，都是你写的。这一次——<br><span class="kai big2">今夜子时，各人到自己的灯前。</span>', '写下', '再想想', () => {
            c.S.flags.wrote = true; c.A.paper(); c.narr('（墨迹落在木板上。是你的字。）', 3500); c.refresh();
          });
        } },
      },
      night: {
        spot: 'niche', obj: '去后堂，第五盏灯前面',
        async scene(c) {
          c.narr('（子时。有人来喂灯。）', 2400); await wait(2400);
          const m = c.W.shadow('hall2', 'woman', 2.9); await m.fade(0.7); await m.moveTo(2.2, 0.4);
          await m.snip(1); await m.carryTo(1.8, 0.3);                                                  // 剪下半寸，接到平儿的灯上
          c.say('母亲', '明年……就十三年了。', 3200); await wait(3300);
          c.say('母亲', '平儿，娘还能再撑几年。', 3800); await wait(4200);
          await m.fade(0); m.remove();
        },
      },
    },
    // =====================================================================
    {
      n: 10, date: '除夕', weather: '夜', room: '守岁', light: 'eve', eye: 1.05, helper: '沈安',
      lamps: [0.6, 1.6, 1.0, 5.1],
      measureNote: '最后一次量灯。母亲的灯，只剩一寸。',
      setup(c) { base(c, 10); c.W.set('curtain', 0); c.W.set('ladder', 0); },   // 昨天架在后堂的梯子搬回天井，别挡着第五盏灯
      start(c) { c.narr('（除夕。按规矩，全家都要在祠堂守岁。父亲把祖父背到了前堂。）', 4200); },
      afterMeasure(c) {
        const W = c.W; c.S.flags.family = [W.shadow('west', 'oldsit', 0.4, { op: 0.6 }), W.shadow('west', 'man', 1.0, { op: 0.6 }), W.shadow('west', 'woman', 1.6, { op: 0.6 }), W.shadow('west', 'child', 2.2, { op: 0.6 })];
        c.narr('（全家围坐在前堂。十二年来，第一次所有人在子时同时来到这里。）', 4500);
        setTimeout(() => c.step('final'), 4500);
      },
      obj: { final: c => c.S.flags.wrote ? '子时。全家按木板上的字，各自站到了自己的灯前。拉开后堂的帘子' : '子时。全家都在前堂。拉开后堂的帘子，让他们看见第五盏灯' },
      hints: { final: ['哥哥……后堂的帘子……'] },
      h: {
        curtain: { p: c => c.S.step === 'final' ? '拉开 · 后堂的帘子' : null, use: ending },
        grandpa: { p: () => null, use() {} },
      },
      night: { spot: 'hall', obj: '' },
    },
  ];

  // ---------- 各天用到的函数 ----------
  function placeCandles(c) {
    c.take('candles'); c.W.show('altarCandles', true); c.A.paper(); c.step('evening');
    c.narr('（你刚摆好香烛，天井里传来咳嗽声。）', 3000);
    setTimeout(async () => {
      const s = c.W.shadow('west', 'man', 2.9); await s.fade(0.6); await s.moveTo(1.6, 0.5);
      c.say('父亲', '爹，安儿的灯怎么短了？', 3200); await wait(3400);
      c.say('祖父（东厢里）', '……灯芯的事，你别管。', 3000); await wait(3200);
      c.narr('（父亲咳了几声，走了。蒲团上落下一方手帕。）', 3500);
      await s.moveTo(2.9, 0.6); await s.fade(0); s.remove();
      c.W.show('kerchief', true);
      setTimeout(() => showBoy(c), 2500);
    }, 3200);
  }
  function offerDone(c) {
    c.S.flags.offered = true; c.R.offerItems.forEach((m, i) => { m.position.copy(c.R.offerSlots[i]); m.position.y += 0.035; m.visible = true; });
    c.narr('（祭品摆好了。）', 2000);
    setTimeout(() => {
      c.W.set('dinner', 1);
      c.narr('（小年饭。一家人在前堂吃饭，桌上四副碗筷。）', 3600);
      c.narr('（母亲在牌位前另摆了一只小孩用的碗，说是给祖宗的。）', 4000);
      c.narr('（祖父又把自己的碗推给你。没有一个人看你一眼。）', 4200, () => { evening(c); showBoy(c); });
    }, 2200);
  }
  function diary(c) {
    c.notePanel('祖父的日记', `<p>木箱里是一本日记。有一页折了角：</p><p class="kai big2">我骗了他们。哪有什么借寿，我只是不想让平儿走。</p><p class="kai">接过去的灯芯，只接得上一半。另一半……都进了那盏灯。</p>
      <p class="dim">字写得很重，纸都划破了。</p>
      <p class="center"><button class="act ghost" id="lockBtn">箱底还有东西</button></p>`, 'paper', () => {
      if (c.S.step === 'chest') {
        evening(c);
        c.narr('（风雪里，家里人来了前堂。没有一个人接你的话。）', 4000);
        c.say('母亲', '这儿怎么这么冷……', 3000);
        setTimeout(() => showBoy(c), 6000);
      }
    });
    document.getElementById('lockBtn').onclick = e => { e.target.outerHTML = c.trHtml('<p class="note">箱底压着一把孩子戴的长命锁，锁上刻着一个“平”字。</p>'); c.clue('lock'); };
  }
  // 第 1 天：屏风后的小孩。读完门口规矩、祖父交代完量灯，他就自己在屏风后出声（第一处怪事提前到开场两三分钟内）
  function boyBehindScreen(c) {
    if (c.S.day !== 1 || c.S.flags.boy === 'gone') return;
    c.S.flags.boy = 'gone'; c.R.boyOpacity = 1;
    c.narr('（屏风那边，好像有什么东西动了一下。）', 2600);
    c.say('屏风后的小孩', '你是新来的哥哥？……');
    c.say('屏风后的小孩', '你脸上好像有雾，我看不清。', 3200, () => { c.R.boyOpacity = 0; c.A.patter(); });
    c.narr('（影子一溜烟跑了，只剩一串小小的脚步声。）'); c.clue('face');
  }
  function innerSeen(c) { if (c.S.step === 'inner') { c.step('tear'); setTimeout(() => c.g('……门口那几条规矩……有一条……是骗人的……'), 1500); } }
  function eggReady(c) { return c.totalClues() >= c.TOTAL(); }
  async function ending(c) {
    c.S.step = 'ending'; c.UI.objective(''); c.UI.prompt(null); c.UI.tip(null);
    const hud = document.getElementById('hud'); if (hud) hud.classList.add('hidden');
    const egg = !!c.S.flags.wrote && eggReady(c);
    const say = (w, t, d) => { c.say(w, t, d); return wait(d + 450); };
    const narr = (t, d) => { c.narr(t, d); return wait(d + 450); };
    if (egg) {
      await narr('（全家按木板上的字，各自站到了自己的灯前。第一次，看清了每一盏灯。）', 5000);
      await say('沈安', '我每晚剪一寸，给爹。', 3200);
      await say('沈德', '我又剪回去，给安儿。', 3200);
      await say('柳氏', '我……十二年，每晚一寸，都给了平儿。', 4200);
      await say('沈老', '续寿是我编的。我只是……舍不得他。', 4200);
    }
    c.W.set('curtain', 1); c.A.paper();
    // 帘子拉开后，人慢慢走进后堂门口，正对着牌位下面那盏灯（以前停在门外，一半画面是门框）
    { const P = c.P, x0 = P.pos.x, z0 = P.pos.z, y0 = P.yaw, p0 = P.pitch, t0 = performance.now(), D = 2800 / (G.SPEED || 1);
      const tx = -2.0, tz = -3.95, ty = Math.atan2(-(-0.4 - tx), -(-5.2 - tz)), tp = -0.2;
      let dy = ty - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      for (;;) { const k = Math.min(1, (performance.now() - t0) / D), e = k * k * (3 - 2 * k);
        P.pos.x = x0 + (tx - x0) * e; P.pos.z = z0 + (tz - z0) * e; P.yaw = y0 + dy * e; P.pitch = p0 + (tp - p0) * e;
        if (k >= 1) break; await new Promise(r => requestAnimationFrame(r)); } }
    await narr('（你拉开了帘子。牌位下面，第五盏灯亮着。）', 4200);
    await say('柳氏', '……平儿？', 2800);
    await say('柳氏', '是平儿……是我的平儿……', 3400);
    await say('沈老', '是我……是我放不下……', 3200);
    await say('沈德', '这些年……你一直在？', 3200);
    await say('沈安', '哥哥！', 2200);
    await narr('（你想说话，还是没有人听得见。可是这一次，他们都看见了。）', 4600);
    await say('柳氏', '平儿，娘不剪了……娘放你走。', 4000);
    await narr('（全家一起，吹灭了第五盏灯。）', 3600);
    c.W.set("fifthOut", true);
    c.A.blow && c.A.blow();
    await wait(900);
    if (c.S.flags.family) c.S.flags.family.forEach(s => s.remove());
    if (G.Cine) await G.Cine.ending(egg);   // 结尾 CG：床与棺材来回闪 + 完整故事 + 门外收尾
    c.finish(egg);
  }
})();

// ---------- 每天的声音（对应剧本“十天的光线、声音与天气”） ----------
G.SOUND = {   // 配乐全程用安静的《Zen Garden》；去掉了嗡鸣、八音盒等阴森的合成声
  1: { music: 'qin' }, 2: { music: 'qin', wind: 0.15 }, 3: { music: 'qin' }, 4: { music: 'none', wind: 0.1 },
  5: { music: 'qin', wind: 0.5 }, 6: { music: 'qin', wind: 0.6 }, 7: { music: 'qin' }, 8: { music: 'none' },
  9: { music: 'qin' }, 10: { music: 'qin', crackers: true },
};
