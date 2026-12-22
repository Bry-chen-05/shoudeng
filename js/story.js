// 剧情引擎：十天，每天 = 一间密室。每天的流程：
//   晨（量灯）→ 昼（当天的主线谜题，一定能解开）→ 天黑回东厢（门自动关上）→ 睡下 → 子时的影子戏（自动播放）→ 下一天
// 每天的具体内容在 days.js。这里是通用部分：物品、线索、提示、锁、排序谜题、名册、睡觉、结局。
window.G = window.G || {};
G.Story = function (world, player, camera) {
  const UI = G.UI, A = G.Audio, W = world, R = world.refs, P = player;
  const CN = '〇一二三四五六七八九十';
  const DAYS = G.DAYS;
  const S = {
    day: 0, step: '', items: {}, clues: {}, hint: 0, done: false, flags: {}, signed: false,
    recorded: 0, measuredToday: false, ending: null,
  };
  const api = { S, locked: false };
  const day = () => DAYS[S.day - 1];
  const wait = ms => new Promise(r => setTimeout(r, ms / (G.SPEED || 1)));

  // ---------- 小工具 ----------
  const say = (who, text, dur, cb) => UI.say(who, text, dur, cb);
  const narr = (text, dur, cb) => UI.narr(text, dur, cb);
  function setStep(id) { S.step = id; S.hint = 0; UI.tip(null); refreshObjective(); if (id === 'evening') W.set('east', 1); }
  function refreshObjective() {
    const d = day(); if (!d) return;
    let o = (d.obj && d.obj[S.step]) || COMMON_OBJ[S.step] || '';
    if (typeof o === 'function') o = o(C);
    UI.objective(o);
  }
  const COMMON_OBJ = {
    measure: '晨：量一量供桌上的四盏命灯',
    night: () => `子时：${day().night.obj}`,
    sleep: "门关上了。在自己的铺盖上睡下",
    evening: "天快黑了。想看的再四处看看；看完了，就回东厢睡觉",
    free: '四处看看',
  };
  function give(id, name) {
    S.items[id] = name; A.unlock();
    const nm = G.I18N ? G.I18N.t(name) : name;
    UI.toast(`<b>获得</b>　${nm}`); renderInv();
  }
  function take(id) { delete S.items[id]; renderInv(); }
  const has = id => !!S.items[id];
  function renderInv() {
    const el = document.getElementById('inv'); if (!el) return;
    const tr = s => (G.I18N ? G.I18N.t(s) : s);
    const names = Object.values(S.items); el.innerHTML = names.length ? `<span class="label">${tr('随身')}</span>` + names.map(n => `<span class="it">${tr(n)}</span>`).join('') : '';
  }
  function clue(id) {
    const d = day(); const key = d.n + ':' + id; if (S.clues[key] || !d.clues[id]) return;
    S.clues[key] = true; A.clue();
    const ct = G.I18N ? G.I18N.t(d.clues[id].t) : d.clues[id].t;
    UI.toast(G.I18N && G.I18N.isEn
      ? `<b>◆ Clue Logged</b> "${ct}" · Today ${todayClues()}/5 · <span class="dim">Press J</span>`
      : `<b>◆ 记下一条线索</b>「${ct}」　今天 ${todayClues()}/5　<span class="dim">按 J 查看</span>`);
    if (d.onClue) d.onClue(C, id);
  }
  const todayClues = () => Object.keys(S.clues).filter(k => k.startsWith(S.day + ':')).length;
  const totalClues = () => Object.keys(S.clues).length;
  const TOTAL = () => DAYS.filter(d => d.clues).reduce((a, d) => a + Object.keys(d.clues).length, 0);

  // ---------- 面板 ----------
  function notePanel(title, html, cls = 'paper', onClose) { A.paper(); UI.openPanel(`<h2>${title}</h2>${html}`, cls, onClose); }
  function lockPanel(o) {
    A.tick(); const n = o.code.length; const v = new Array(n).fill(0);
    const dig = k => (G.I18N ? G.I18N.digit(k) : CN[k]);
    // 轮子上方的字：英文版要翻（千百十个这种单字，html() 不会自动翻，第 9 天小木箱在英文版曾经直接显示中文）
    const LAB_EN = { '千': '×1000', '百': '×100', '十': '×10', '个': '×1' };
    const labTxt = L => (G.I18N && G.I18N.isEn) ? ((L === '寸' && o.labels.includes('千')) ? '×1' : (LAB_EN[L] || G.I18N.t(L))) : L;   // 第 9 天“千 百 十 寸”：最后一位是个位
    const lab = i => o.labels && o.labels[i] ? `<div class="lab">${labTxt(o.labels[i])}</div>` : '';
    const dial = i => `<div class="dial">${lab(i)}<button data-d="${i}" data-s="1">▲</button><div class="num" id="d${i}">${dig(0)}</div><button data-d="${i}" data-s="-1">▼</button></div>`;
    UI.openPanel(`<h2>${o.title}</h2><p class="dim center">${o.desc || ''}</p>${o.plate ? `<div class="plate">${o.plate}</div>` : ''}
      ${o.reg && regMini() ? `<div class="lockRow">${regMini()}<div class="lock" id="lock">${v.map((_, i) => dial(i)).join('')}</div></div>` : `<div class="lock" id="lock">${v.map((_, i) => dial(i)).join('')}</div>`}
      <div class="center"><button class="act" id="pull">${o.btn || '打开'}</button></div>
      <p class="dim center small">${(() => { const who = o.helper || day().helper || '祖父'; return G.I18N && G.I18N.isEn ? `Stuck? Ask ${G.I18N.t(who)}.` : `卡住了，可以去问问${who}。`; })()}</p>`, 'metal');
    document.querySelectorAll('.dial button').forEach(b => b.onclick = () => {
      const i = +b.dataset.d; v[i] = (v[i] + (+b.dataset.s) + 10) % 10; document.getElementById('d' + i).textContent = dig(v[i]); A.tick();
    });
    document.getElementById('pull').onclick = () => {
      if (v.join('') === o.code) { A.unlock(); UI.closePanel(); G.Main.relock(); o.onOk(); }
      else { A.clunk(); const l = document.getElementById('lock'); l.classList.remove('shake'); void l.offsetWidth; l.classList.add('shake'); }
    };
  }
  // 锁面板里的只读名册简表（默认折叠，不点开不占高度；只列已经记过的天，不给新数字）。第 5 天木箱要跨几天算账，省得来回跑东墙
  function regMini() {
    if (!(S.recorded >= 1 && !(S.recorded === 1 && !S.signed))) return '';
    const en = G.I18N && G.I18N.isEn;
    const rows = DAYS.slice(0, S.recorded).map(x => `<tr><td class="rel">${en ? 'Day ' + x.n : x.date.split(' ')[0]}</td>${x.lamps.map(v => `<td><span class="ink sm">${fmt(v)}</span></td>`).join('')}</tr>`).join('');
    const burn = S.recorded >= 3 ? '<p class="dim small" style="margin:6px 0 0">注：祖父的灯无人动，人过一夜自然烧短一分。</p>' : '';
    return `<details class="regNote regMini" open><summary>守祠名册 · 灯芯记录（已记 ${S.recorded} 天）</summary><table class="reg reg5"><tr><th>日子</th><th>沈老</th><th>沈德</th><th>柳氏</th><th>沈安</th></tr>${rows}</table>${burn}</details>`;
  }
  // 排序：点两个交换位置，排对了自动完成（支持 dock: true 底部悬浮栏，实时观察背后 3D 机关！）
  function orderPanel(o) {
    A.tick(); const cur = o.start.slice(); let solved = false;
    const draw = () => {
      const el = document.getElementById('ord');
      const h = cur.map((t, i) => `<button class="tile ${sel === i ? 'sel' : ''}" data-i="${i}" data-v="${encodeURIComponent(t)}">${o.render ? o.render(t) : t}</button>`).join('');
      el.innerHTML = G.I18N ? G.I18N.html(h) : h;
      document.querySelectorAll('#ord .tile').forEach(b => b.onclick = () => {
        if (solved) return;
        const i = +b.dataset.i;
        if (sel === null) { sel = i; A.tick(); }
        else if (sel === i) { sel = null; A.tick(); }
        else { [cur[sel], cur[i]] = [cur[i], cur[sel]]; sel = null; const pan = -0.6 + (i / Math.max(1, cur.length - 1)) * 1.2; (A.slide || A.tick)(pan); if (o.onSwap) o.onSwap(cur); }
        draw();
        if (cur.join('|') === o.target.join('|')) {
          solved = true;
          setTimeout(() => { A.unlock(); UI.closePanel(); G.Main.relock(); o.onOk(); }, 550);
        }
      });
    };
    let sel = null;
    if (o.onOpen) o.onOpen();
    UI.openPanel(`<h2>${o.title}</h2><p class="dim">${o.desc}</p><div class="ord ${o.vertical ? 'vert' : ''}" id="ord"></div><p class="dim small">点一个，再点另一个，两者交换位置。</p>`, o.dock ? 'paper dock' : 'paper', () => { if (o.onClose) o.onClose(); });
    draw();
  }
  // 第 6 天：后堂内间北斗七星木匣 · 点星连阵机关（呼应主题 SHAPE UP）
  function beidouPanel(onOk) {
    A.tick();
    const en = G.I18N && G.I18N.isEn;
    const stars = [
      { id: 0, name: en ? 'Dubhe' : '天枢', x: 74, y: 122 },
      { id: 1, name: en ? 'Merak' : '天璇', x: 96, y: 190 },
      { id: 2, name: en ? 'Phecda' : '天玑', x: 184, y: 194 },
      { id: 3, name: en ? 'Megrez' : '天权', x: 194, y: 124 },
      { id: 4, name: en ? 'Alioth' : '玉衡', x: 268, y: 106 },
      { id: 5, name: en ? 'Mizar' : '开阳', x: 342, y: 82 },
      { id: 6, name: en ? 'Alkaid' : '摇光', x: 422, y: 112 },
    ];
    let seq = [], solved = false;
    const draw = (errIdx = -1) => {
      const box = document.getElementById('beidouBox'); if (!box) return;
      let lines = '';
      for (let k = 1; k < seq.length; k++) {
        const a = stars[seq[k - 1]], b = stars[seq[k]];
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#f2c96b" stroke-width="3" stroke-linecap="round" opacity="0.9"/>`;
      }
      const dots = stars.map(s => {
        const lit = seq.includes(s.id), err = errIdx === s.id;
        return `<g class="b-star ${lit ? 'lit' : ''} ${err ? 'err' : ''}" data-id="${s.id}" style="cursor:pointer">
          <circle cx="${s.x}" cy="${s.y}" r="22" fill="transparent"/>
          <circle cx="${s.x}" cy="${s.y}" r="${lit ? 11 : 8}" fill="${err ? '#d83828' : lit ? '#ffdf88' : '#7b5f35'}" stroke="#e6c278" stroke-width="2"/>
          <text x="${s.x}" y="${s.y + 27}" text-anchor="middle" fill="${lit ? '#ffe299' : '#a8916b'}" font-size="13">${s.name}</text>
        </g>`;
      }).join('');
      box.innerHTML = `<svg viewBox="0 0 490 250" class="beidou-svg">
        <defs><radialGradient id="bgG" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#2c1d12"/><stop offset="100%" stop-color="#140c08"/></radialGradient></defs>
        <rect x="4" y="4" width="482" height="242" rx="6" fill="url(#bgG)" stroke="#7c5e34" stroke-width="2"/>
        ${lines}${dots}
      </svg>`;
      box.querySelectorAll('.b-star').forEach(el => el.onclick = () => {
        if (solved) return;
        const id = +el.dataset.id;
        if (seq.includes(id)) return;
        const fwdOk = id === seq.length;   // 起于斗口（天枢），终于杓尾（摇光）
        if (fwdOk) {
          seq.push(id); (A.chime || A.tick)(seq.length - 1); draw();
          if (seq.length === 7) {
            solved = true;
            setTimeout(() => { A.unlock(); UI.closePanel(); G.Main.relock(); onOk(); }, 600);
          }
        } else {
          A.clunk(); seq = []; draw(id);
          setTimeout(() => draw(-1), 420);
        }
      });
    };
    UI.openPanel(`<h2>北斗七星木匣</h2>
      <p class="dim center">匣面嵌着七枚铜星，刻着一行小字：<span class="kai">「起于斗口，终于杓尾」</span></p>
      <div id="beidouBox" class="beidou-wrap"></div>`, 'metal');
    draw();
  }
  // 第 7 天：井底碎纸拼图 · 拼合撕碎的孩童字条（呼应主题 SHAPE UP）
  // 第 7 天井底：孩子画的连环画，撕成 5 张，没有字。按发生的先后，一张一张放进底下的画框；放满且排对，翻到背面露出一行字。
  // 图：有正式图（G.COMIC_IMG，5 个 data URL）就用正式图，没有就用 textures.js 里代码画的占位。
  function comicPanel(onOk) {
    A.paper();
    const en = G.I18N && G.I18N.isEn;
    const src = i => (G.COMIC_IMG && G.COMIC_IMG[i]) || (comicPanel.cache[i] = comicPanel.cache[i] || G.Tex.comic(i).toDataURL('image/jpeg', 0.85));
    const tray = [3, 0, 4, 2, 1];                 // 散在上面的顺序（打乱）
    const slots = [null, null, null, null, null]; // 底下 5 个画框里放的是哪一张
    let solved = false;
    const draw = () => {
      const t = document.getElementById('comicTray'), s = document.getElementById('comicSlots'); if (!t || !s) return;
      t.innerHTML = tray.map(p => p === null ? '<span class="comic-gap"></span>' : `<button class="comic-piece" data-p="${p}"><img src="${src(p)}" alt=""></button>`).join('');
      s.innerHTML = slots.map((p, i) => `<button class="comic-slot ${p === null ? 'empty' : ''}" data-i="${i}">${p === null ? `<span>${i + 1}</span>` : `<img src="${src(p)}" alt="">`}</button>`).join('');
      t.querySelectorAll('.comic-piece').forEach(b => b.onclick = () => {
        if (solved) return; const p = +b.dataset.p, k = slots.indexOf(null); if (k < 0) return;
        slots[k] = p; tray[tray.indexOf(p)] = null; A.paper(); document.getElementById('comicMsg').textContent = ''; draw(); check();
      });
      s.querySelectorAll('.comic-slot').forEach(b => b.onclick = () => {
        if (solved) return; const i = +b.dataset.i, p = slots[i]; if (p === null) return;
        slots[i] = null; tray[tray.indexOf(null)] = p; A.tick(); draw();
      });
    };
    const check = () => {
      if (slots.includes(null)) return;
      if (slots.join() === '0,1,2,3,4') {
        solved = true; A.unlock();
        const s = document.getElementById('comicSlots'); s.classList.add('flip');
        setTimeout(() => {
          s.outerHTML = `<div class="comic-back"><span class="kai">${en ? "I don't want to go." : '我不想走。'}</span></div>`;
          setTimeout(() => { UI.closePanel(); G.Main.relock(); onOk(); }, 2200);
        }, 700);
      } else {
        A.clunk(); const s = document.getElementById('comicSlots'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake');
        const m = '（画接不上。）';
        document.getElementById('comicMsg').textContent = G.I18N ? G.I18N.t(m) : m;
      }
    };
    UI.openPanel(`<h2>拼合井底的画</h2>
      <p class="dim">小布鞋里塞着一张孩子画的画，撕成了五张。把它们排回原来的样子。</p>
      <div id="comicTray" class="comic-tray"></div>
      <div id="comicSlots" class="comic-slots"></div>
      <p class="dim center small" id="comicMsg"></p>
      <p class="dim center small">点一张画，放进下一个空框；点框里的画，拿回来。</p>`, 'paper wide');
    draw();
  }
  comicPanel.cache = [];
  // 东厢自由追问祖父（本地零 Key 语义推理对话，结合天数、灯芯余量与已发现线索动态回应）
  function askGrandpaPanel() {
    const d = day(); if (!d || d.n >= 10) return;
    const n = d.n, wick = fmt(d.lamps[0]), en = G.I18N && G.I18N.isEn;
    const stateTxt = n < 5 ? '尚能撑坐（守口如瓶）' : n < 8 ? '卧病咳喘（言语动摇）' : '灯芯将尽（不再隐瞒）';
    const guardPct = Math.max(8, Math.min(95, Math.round((d.lamps[0] - 0.5) / 1.0 * 82 + 10)));
    const hasClue = (cid) => Object.keys(S.clues).some(k => k.endsWith(':' + cid));
    const reply = (qRaw) => {
      const q = (qRaw || '').toLowerCase().trim();
      if (!q) return '「……想问什么，就直说吧。」';
      // 线索触发专属质询回应
      if (/药方|高热|未取|rx|prescription|fever|medicine/.test(q) && hasClue('recipe')) {
        return n <= 5
          ? '「……你怎么翻到旧灯台底下了？那是十二年前的老方子，大雪封山，没取回来……别再提了。」'
          : '「腊月廿九那晚大雪封山，你娘连夜去镇上抓药……药方还没来得及抓，平儿就烧过去了……」';
      }
      if (/长命锁|locket|charm/.test(q) && hasClue('lock')) {
        return '「那把长命锁……是平儿满月时我亲手打的。上面刻着一个“平”字，本想着保他平平安安长命百岁……」';
      }
      if (/倒扣|牌位|沈平之位|reversed|tablet/.test(q) && hasClue('washed')) {
        return '「我把那块牌位倒扣着放了十二年……不敢让正面朝外。只要没人念出上面的名字，就好像平儿还活着……」';
      }
      if (/手帕|咳血|blood|handkerchief/.test(q) && hasClue('blood')) {
        return n <= 5
          ? '「沈德咳血了？……胡说，他只是冬夜着凉。你别在安儿面前乱讲！」'
          : '「沈德瞒着全家咳了半年血。安儿撞见了，傻孩子以为照着北斗借寿剪自己的灯芯就能救爹……」';
      }
      if (/烫伤|棉袄|四千三百八十|burn|coat|4380/.test(q) && (hasClue('burn') || hasClue('fit'))) {
        return '「她手背上那些灯油烫伤，攒了整整十二年。每天夜里偷偷剪下一寸灯芯接给你，从来没跟谁喊过一句疼……」';
      }
      if (/后堂|帘|暗格|第五|镜|curtain|fifth|mirror|hidden lamp/.test(q)) {
        if (n <= 2) return '「别往后堂去！祖宗要清静，供桌前面的活干完就早点歇着。」';
        if (n <= 7) return '「……帘子后面暖和，是因为那里还点着一盏灯……内间的帘钩挂得高，你若真想看，就自己去看吧……」';
        return '「牌位架底下的暗格里，第五盏灯亮了十二年。除夕夜拉开帘子，让全家人都看见吧……也该放手了。」';
      }
      if (/阿平|名字|我是谁|你是谁|是不是.*死|死了|鬼|who am i|my name|ghost|dead|am i/.test(q)) {
        if (n <= 4) return '「阿平？……不过是给你起的一个顺口名字。守祠的人，不问来处，管好供桌上的灯便是。」';
        if (n <= 7) return '「……咳……你的手怎么这么凉……别问了，别往镜子里看，替爷爷守着灯就好……」';
        return '「阿平……你就是沈平，是爷爷十二年前没留住的长孙。那年除夕你发着高烧，爷爷接受不了，才点了第五盏灯把你留下来……」';
      }
      if (/灯|芯|长|短|烧|剪|wick|lamp|oil|cut|flame|fire/.test(q)) {
        if (n < 5 || (n === 5 && !R.chestOpen)) return '「一人一盏，人在灯在。灯芯一寸不少，都有去处。你只管清早量准、记进名册，夜里的事别多打听。」';
        if (n <= 7) return '「……人过一夜，灯自然短一分。可这几夜少的远不止那些……接过去的灯芯，有一半……终究还是被那盏灯吸走了……」';
        return '「哪有什么借寿……四盏灯少掉的每一寸，都喂进了牌位底下那盏小灯。再这么烧下去，除夕夜你娘的灯就撑不住了……」';
      }
      if (/北斗|借寿|秘法|匾|star|dipper|beidou|secret|borrow/.test(q)) {
        if (n <= 4) return '「老辈人说，北斗主死，人的寿数都记在北斗星上。诚心的人把灯芯接给至亲……行了，干活去吧，别老盯着那块匾。」';
        if (n <= 7) return '「……那年除夕我实在撑不住了，才借北斗的老话编了那么个法子……咳、咳……是我糊涂啊……」';
        return '「北斗借寿是我亲手编出来的谎话。我只是……舍不得平儿走。木匣上刻着七星，藏的不过是老夫一点执念。」';
      }
      if (/规矩|木板|第二条|门|rule|board|door|tear/.test(q)) {
        if (n <= 5) return '「门口的规矩，一条也不许破。子时以后别待在前堂，看见人也别叫……记住了，都是为了家里安生。」';
        if (n === 6 && !S.flags.torn) return '「……祠规本来只有三条。门口多出来的那两条，字迹稚嫩得很……你昨夜在后堂看见的，到底是谁？」';   // 不替玩家说出该撕哪一条
        if (n <= 7) return '「……祠规本来只有三条。门口多出来的那两条，字迹稚嫩得很，像个孩子写的。」';
        return '「门口的规矩，是你自己十二年前写下的。你不记得自己已经死了，只想让一家人永远别说破、永远留在这座祠堂里。」';
      }
      if (/后堂|帘|牌位|暗格|第五|镜|back|curtain|tablet|fifth|mirror/.test(q)) {
        if (n <= 2) return '「别往后堂去！祖宗要清静，供桌前面的活干完就早点歇着。」';
        if (n <= 7) return '「……帘子后面暖和，是因为那里还点着一盏灯……内间的帘钩挂得高，你若真想看，就自己去看吧……」';
        return '「牌位架底下的暗格里，第五盏灯亮了十二年。除夕夜拉开帘子，让全家人都看见吧……也该放手了。」';
      }
      if (/娘|母|柳|烫伤|棉袄|mother|mom|burn|coat/.test(q)) {
        if (n <= 4) return '「柳氏心细，手上的烫伤不过是添灯油不小心沾的。小年以后她夜里常来祠堂，你别惊动她。」';
        if (n <= 7) return '「……十二年前那场大雪，她连夜走山路去请郎中，没赶回来……这些年，她心里比谁都苦啊……」';
        return '「她早就发现第五盏灯了。十二年，每晚剪下一寸灯芯给你，四千三百八十寸……现在她的灯只剩最后一点了。」';
      }
      if (/爹|父|咳|血|手帕|father|dad|blood|cough/.test(q)) {
        if (n <= 5) return '「沈德身子骨一向硬朗，冬日受了点风寒罢了。灯芯的事，我没叫他管。」';
        return '「他咳了血，安儿偷偷剪灯芯给他，他又偷偷剪回去给安儿……父子俩互相瞒着，反倒白白折了一半灯芯。」';
      }
      if (/弟|安儿|沈安|小孩|窗|井|brother|boy|\ban\b|well|child/.test(q)) {
        if (n <= 4) return '「安儿小，爱瞎跑爱瞎画。他若在窗外跟你搭话，别跟着他乱跑。」';
        return '「只有小孩子眼里干净，能看见你……他一直记挂着娘嘴里提过的那个哥哥。」';
      }
      return n <= 4
        ? '「……有些事，现在问了我也不能说。先把手头的事做完，灯芯会替我告诉你。」'
        : '「……咳……我记性越来越差了。你问的事，答案都在名册、后堂和阁楼里，自己去看吧……」';
    };
    const pills = ['命灯与灯芯', '北斗借寿', '门口的规矩', '阿平是谁', '后堂与第五盏灯', '母亲与父亲'];
    const cluePills = [
      hasClue('recipe') ? ['没取的药方', '药方'] : null,
      hasClue('blood') ? ['带血的手帕', '手帕'] : null,
      hasClue('burn') ? ['母亲手上的烫伤', '烫伤'] : null,
      hasClue('lock') ? ['长命锁', '长命锁'] : null,
      hasClue('washed') ? ['倒扣的牌位', '倒扣的牌位'] : null,
    ].filter(Boolean);
    const guardLab = en ? 'Guardedness' : '祖父戒心';
    UI.openPanel(`<h2>追问祖父</h2>
      <p class="dim small">第 ${n} 天 · 祖父命灯仅剩 <b>${wick}</b> · 当前状态：${stateTxt}</p>
      <div class="guard-row"><span>${guardLab}</span><span class="guard-track"><span class="guard-fill" style="width:${guardPct}%"></span></span><span class="dim">${guardPct}%</span></div>
      <div class="ask-pills">${pills.map(p => `<button class="ask-pill" data-q="${p}">${p}</button>`).join('')}${cluePills.map(([lbl, q]) => `<button class="ask-pill clue-pill" data-q="${q}">◆ ${lbl}</button>`).join('')}</div>
      <div class="ask-row"><input id="askIn" type="text" placeholder="输入你想追问祖父的话（支持中文或英文）..." /><button class="act" id="askGo">追问</button></div>
      <div id="askOut" class="ask-out">「来了？有话就问吧……趁我还说得出话。」</div>`, 'paper');
    const out = document.getElementById('askOut'), inp = document.getElementById('askIn');
    const run = (txt) => {
      A.tick();
      if (n >= 5 && A.voice) A.voice('……咳。', '祖父');
      const dispQ = G.I18N ? G.I18N.t(txt) : txt;
      const ans = G.I18N ? G.I18N.t(reply(txt)) : reply(txt);
      const qPrefix = G.I18N ? G.I18N.t('你问：') : '你问：';
      out.innerHTML = `<span class="ask-q">${qPrefix}${dispQ}</span><p>${ans}</p>`;
    };
    document.querySelectorAll('.ask-pill').forEach(b => b.onclick = () => { inp.value = b.textContent.replace(/^◆\s*/, ''); run(b.dataset.q); });
    document.getElementById('askGo').onclick = () => { if (inp.value.trim()) run(inp.value.trim()); };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) run(inp.value.trim()); });
  }
  // 第 6 天：门口五条规矩，点一条撕下来（旧祠堂木板样式）。选错不罚，面板里说一句为什么不是它，可以重选
  function rulePanel(o) {
    A.paper();
    const items = G.Tex.RULES.map((r, i) => `<li><button class="rulePick" data-i="${i}">${r}</button></li>`).join('');
    UI.openPanel(`<h2>${o.title}</h2><p class="dim center">${o.desc}</p><ol class="rules pick">${items}</ol><p class="dim center ruleMsg" id="ruleMsg"></p>`, 'wood');
    document.querySelectorAll('.rulePick').forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      if (i === o.answer) { UI.closePanel(); G.Main.relock(); o.onOk(); return; }
      A.clunk(); b.classList.add('nope');
      const msg = o.wrong(i); document.getElementById('ruleMsg').textContent = G.I18N ? G.I18N.t(msg) : msg;
    });
  }
  // 第 6 天：3D 撕下门口规矩木板第二条（支持空格暂停、按住 Tab 快进与自动测试加速，演完镜头和操作完整交还玩家）
  async function tearRuleAnim(onDone) {
    if (api.locked) { W.show('ruleTorn', true); if (onDone) onDone(); return; }
    const d = day(), tx = 1.95, ty = 1.62, tz = 3.47;
    const goalX = 1.95, goalZ = 2.38, goalEye = Math.max(d.eye, 1.44);
    const goalYaw = Math.PI, goalPitch = Math.atan2(ty - goalEye, tz - goalZ);
    const x0 = P.pos.x, z0 = P.pos.z, e0 = P.eye, y0 = P.yaw, p0 = P.pitch;
    const dyaw = angTo(y0, goalYaw);
    const runPhase = (durMs, onTick) => new Promise(resolve => {
      let elapsed = 0, last = performance.now();
      const step = () => {
        const cur = performance.now();
        elapsed += Math.max(0, cur - last) * (G.SPEED || 1);
        last = cur;
        const k = Math.min(1, elapsed / durMs);
        onTick(k);
        if (k >= 1) resolve(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    api.locked = true;
    UI.prompt(null);
    try {
      // 第一拍（0.65s）：平滑推近门口规矩木板正前方
      await runPhase(650, k => {
        const e = k * k * (3 - 2 * k);
        P.clearLook();
        P.pos.set(x0 + (goalX - x0) * e, 0, z0 + (goalZ - z0) * e);
        P.eye = e0 + (goalEye - e0) * e;
        P.yaw = y0 + dyaw * e;
        P.pitch = p0 + (goalPitch - p0) * e;
      });
      // 第二拍（1.35s）：揭开第二条纸条，露出底层渗墨的旧木板，伴两声撕纸声
      W.show('ruleTorn', true);
      W.setRulePeel(0);
      A.paper();
      let secondRip = false;
      await runPhase(1350, k => {
        P.clearLook(); P.yaw = goalYaw; P.pitch = goalPitch;
        const e = k < 0.72 ? (k / 0.72) * (k / 0.72) * (3 - 2 * (k / 0.72)) * 0.72 : k;
        W.setRulePeel(e);
        if (!secondRip && k >= 0.42) { secondRip = true; A.paper(); }
      });
      W.setRulePeel(-1);
      // 第三拍（0.45s）：微微回落到当前天数正常身高，方便玩家自然看一眼撕痕
      const endPitch = Math.atan2(ty - d.eye, tz - goalZ);
      await runPhase(450, k => {
        const e = k * k * (3 - 2 * k);
        P.clearLook(); P.yaw = goalYaw;
        P.eye = goalEye + (d.eye - goalEye) * e;
        P.pitch = goalPitch + (endPitch - goalPitch) * e;
      });
    } finally {
      W.setRulePeel(-1);
      W.show('ruleTorn', true);
      P.pos.set(goalX, 0, goalZ);
      P.eye = d.eye;
      P.yaw = goalYaw;
      P.pitch = Math.atan2(ty - d.eye, tz - goalZ);
      P.clearLook();
      api.locked = false;
    }
    if (onDone) onDone();
  }
  function confirmPanel(title, text, yes, no, onYes, onNo) {
    UI.openPanel(`<h2>${title}</h2><p>${text}</p><div class="center"><button class="act" id="cy">${yes}</button><button class="act ghost" id="cn">${no}</button></div>`, 'paper', () => { if (onNo && !answered) onNo(); });
    let answered = false;
    document.getElementById('cy').onclick = () => { answered = true; UI.closePanel(); G.Main.relock(); onYes(); };
    document.getElementById('cn').onclick = () => { answered = true; UI.closePanel(); G.Main.relock(); if (onNo) onNo(); };
  }

  // ---------- 量灯与名册 ----------
  const LAMP_NAMES = ['沈老', '沈德', '柳氏', '沈安'], LAMP_WHO = ['祖父', '父亲', '母亲', '次子'];
  const fmt = v => {
    if (G.I18N && G.I18N.isEn) return v.toFixed(1) + ' cun';
    let c = Math.floor(v + 1e-6), f = Math.round((v - c) * 10);
    if (f >= 10) { c++; f = 0; }
    return (c ? CN[c] + '寸' : '') + (f ? CN[f] + '分' : (c ? '' : '〇'));
  };
  // 宣纸折线图：将四盏命灯的每日余量可视化（直观展现灯芯消长“形状”与母亲命灯的骤降）
  function wickChartSVG(list) {
    if (!list || list.length < 2) return '';
    const en = G.I18N && G.I18N.isEn;
    const W2 = 380, H2 = 122, padL = 28, padR = 16, padT = 14, padB = 22;
    const xOf = i => padL + (i / Math.max(1, list.length - 1)) * (W2 - padL - padR);
    const yOf = v => padT + (1 - Math.max(0, Math.min(10, v)) / 10) * (H2 - padT - padB);
    const cols = ['#b87a28', '#445d72', '#a82218', '#2f6d4c'];
    const labs = en ? ['Elder', 'Father', 'Mother', 'An'] : LAMP_NAMES;
    const grid = [10, 5, 1].map(v => {
      const y = yOf(v).toFixed(1), danger = v === 1;
      return `<line x1="${padL}" y1="${y}" x2="${W2 - padR}" y2="${y}" stroke="${danger ? 'rgba(168,34,24,0.45)' : 'rgba(90,65,38,0.18)'}" stroke-dasharray="${danger ? '4 3' : '2 3'}"/>
        <text x="${padL - 4}" y="${+y + 3}" text-anchor="end" font-size="9" fill="${danger ? '#8e1d14' : '#7a6346'}">${v}</text>`;
    }).join('');
    const xTicks = list.map((x, i) => `<text x="${xOf(i).toFixed(1)}" y="${H2 - 6}" text-anchor="middle" font-size="9" fill="#7a6346">D${x.n}</text>`).join('');
    const series = [0, 1, 2, 3].map(li => {
      const pts = list.map((x, i) => `${xOf(i).toFixed(1)},${yOf(x.lamps[li]).toFixed(1)}`).join(' ');
      const last = list[list.length - 1].lamps[li], lx = xOf(list.length - 1).toFixed(1), ly = yOf(last).toFixed(1);
      return `<polyline fill="none" stroke="${cols[li]}" stroke-width="${li === 2 ? 2.4 : 1.7}" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>
        <circle cx="${lx}" cy="${ly}" r="${li === 2 && last <= 2.2 ? 3.8 : 2.8}" fill="${cols[li]}"/>`;
    }).join('');
    const legend = labs.map((nm, i) => `<span class="wk-leg"><i style="background:${cols[i]}"></i>${nm}</span>`).join('');
    return `<div class="wick-chart"><div class="wk-head"><span>${en ? 'Life Lamp Trajectory (cun)' : '命灯消长走势（寸）'}</span><span class="wk-legs">${legend}</span></div>
      <svg viewBox="0 0 ${W2} ${H2}" class="wk-svg">${grid}${xTicks}${series}</svg></div>`;
  }
  function measurePanel() {
    const d = day(), prev = DAYS[S.day - 2], en = G.I18N && G.I18N.isEn;
    let netLoss = 0;
    const rows = d.lamps.map((v, i) => {
      const pct = Math.max(2, Math.min(100, v * 10));
      const prevTitle = G.I18N ? G.I18N.t('昨日刻度') : '昨日刻度';
      const pMark = prev ? `<span class="m-prev" style="left:${Math.min(100, prev.lamps[i] * 10)}%" title="${prevTitle}"></span>` : '';
      let deltaHtml = '';
      if (prev) {
        const diff = +(v - prev.lamps[i]).toFixed(1);
        netLoss += (prev.lamps[i] - v);
        const cls = diff > 0 ? 'up' : diff < -0.15 ? 'down' : 'dim';
        const sign = diff > 0 ? '+' : '';
        deltaHtml = `<span class="m-delta ${cls}">${sign}${diff.toFixed(1)}${en ? '' : '寸'}</span>`;
      }
      return `<tr><td class="nm">${LAMP_NAMES[i]}</td><td class="rel">${LAMP_WHO[i]}</td>
        <td class="val"><span class="m-bar-wrap"><span class="m-bar ${v <= 2.0 ? 'low' : ''}" style="width:${pct}%"></span>${pMark}</span><span class="ink">${fmt(v)}</span></td></tr>`;
    }).join('');
    const netSummary = '';   // 不替玩家算差值和净减：香烛柜（一夜所失）、木箱（四夜去向）要自己翻名册算
    A.tick();
    UI.openPanel(`<h2>量灯 · ${d.date}</h2><table class="reg"><tr><th>名</th><th>分</th><th>灯芯（满十寸${prev ? ' · 竖线为昨日' : ''}）</th></tr>${rows}</table>${netSummary}
      ${d.measureNote ? `<p class="note">${d.measureNote}</p>` : ''}<p class="dim small">数字已记进守祠名册（按 J 随时可查）。</p>`, 'paper', () => { afterMeasure(); });
    S.recorded = S.day; S.measuredToday = true;
  }
  function afterMeasure() { if (S.step === 'measure') { const d = day(); if (d.afterMeasure) d.afterMeasure(C); } }
  function registryPanel() {
    A.paper(); const d = day();
    const head = '<tr><th>日子</th><th>沈老</th><th>沈德</th><th>柳氏</th><th>沈安</th></tr>';
    const recDays = DAYS.slice(0, Math.max(1, S.recorded)).filter(x => S.recorded >= x.n && !(x.n === 1 && !S.signed));
    const rows = recDays.map(x => `<tr><td class="rel">${x.date.split(' ')[0]}</td>${x.lamps.map(v => `<td><span class="ink sm">${fmt(v)}</span></td>`).join('')}</tr>`).join('');
    const extra = d.registry ? d.registry(C) : '';
    UI.openPanel(`<div class="book"><div class="bh"><h2>守祠名册</h2><div class="date">${d.date}</div></div>
      <table class="reg reg5">${head}${rows || '<tr><td colspan="5" class="dim">还没有记录。</td></tr>'}</table>${wickChartSVG(recDays)}
      ${extra}<div class="sig">守祠人　${S.signed ? '<span class="ink kai">阿平</span>' : '<span class="blank">＿＿＿＿</span>'}</div><div id="regExtra"></div></div>`, 'paper');
    if (d.registryMount) d.registryMount(C);
  }
  function notebook() {
    const d = day(); let html = `<p class="obj">当前：${document.getElementById('objText').textContent}</p>`;
    html += `<p class="small">随身：${Object.values(S.items).join('、') || '无'}</p>`;
    if (S.recorded >= 1 && !(S.recorded === 1 && !S.signed)) {
      const recDays = DAYS.slice(0, S.recorded);
      const regRows = recDays.map(x => `<tr><td class="rel">${x.date.split(' ')[0]}</td>${x.lamps.map(v => `<td><span class="ink sm">${fmt(v)}</span></td>`).join('')}</tr>`).join('');
      const burnHint = S.recorded >= 3 ? '<p class="dim small" style="margin:6px 0 0">注：祖父的灯无人动，人过一夜自然烧短一分。</p>' : '';
      html += `<details class="regNote" ${S.day === 2 || S.day === 5 ? 'open' : ''}><summary>守祠名册 · 灯芯记录（已记 ${S.recorded} 天）</summary><table class="reg reg5"><tr><th>日子</th><th>沈老</th><th>沈德</th><th>柳氏</th><th>沈安</th></tr>${regRows}</table>${wickChartSVG(recDays)}${burnHint}</details>`;
    }
    html += `<h3>线索　${totalClues()} / ${TOTAL()}</h3><div class="clueDays">`;
    for (const x of DAYS.slice(0, S.day)) {
      if (!x.clues) continue;
      const items = Object.keys(x.clues).map(id => S.clues[x.n + ':' + id]
        ? `<li><b>${x.clues[id].t}</b><span>${x.clues[id].d}</span></li>` : `<li class="unk"><b>？？？</b><span>${x.n === S.day ? '还没有发现。' : '错过了。'}</span></li>`).join('');
      html += `<details ${x.n === S.day ? 'open' : ''}><summary>${x.date}　${x.room}　${Object.keys(x.clues).filter(id => S.clues[x.n + ':' + id]).length}/5</summary><ul class="clues">${items}</ul></details>`;
    }
    html += `</div><p class="dim small">线索不影响通关。十天的线索全部找齐，除夕夜会多出一段彩蛋结局。每天清晨会自动存档。</p>
      ${S.day >= 1 && S.day < 10 ? '<div class="center" style="margin:10px 0 4px"><button class="act ghost" id="btnAskGp">追问祖父 · 自由对话</button></div>' : ''}
      <div class="keys"><span>WASD 移动</span><span>鼠标 转头</span><span>E / 左键 互动</span><span>Shift 快走</span><span>J 笔记本</span><span>空格 暂停</span></div>`;
    UI.openPanel(`<h2>笔记本</h2>${html}`, 'paper');
    const ag = document.getElementById('btnAskGp'); if (ag) ag.onclick = () => askGrandpaPanel();
  }

  // ---------- 提示（只在主动问提示时按对应角色与阶段播配音；没有录音绝不掐断当前对白） ----------
  function hintTip(text, allowVoice = true) {
    const d = day(); const helper = (d && d.helper) || '祖父';
    UI.tip(text, helper + '：');
    if (allowVoice && text && A.hasVoice && A.hasVoice(text, helper)) A.voice(text, helper);
  }
  function hint() {
    const d = day(); const hs = d.hints && d.hints[S.step];
    const allowGenericVoice = S.day <= 4;   // “先量灯”“回去睡吧”是第 1~4 天健康祖父（阶段一）的录音；第 5 天病中与第 10 天沈安不放这两句
    if (S.step === 'measure') return hintTip('先量灯。供桌上四盏，挨个看一眼。', allowGenericVoice);
    if (S.step === 'sleep') return hintTip('回去睡吧。', allowGenericVoice);
    if (S.step === 'evening') return hintTip('天黑了，回东厢睡吧。', false);
    if (!hs) return hintTip(d.idle || '……咳。', false);
    const h = hs[Math.min(S.hint, hs.length - 1)]; S.hint++; hintTip(h, true);
  }

  // ---------- 子时与睡觉 ----------
  const SPOTS = {
    screen: { pos: [1.55, -0.35], look: [-2.8, 1.35, -1.65] },
    hall2: { pos: [1.85, -3.95], look: [-1.4, 1.3, -5.7] },
    innerNight: { pos: [1.15, -3.75], look: [1.75, 1.12, -5.62] },   // 第 5 天子时：正对后堂内间布帘，完整看见帘后女人的剪影
    niche: { pos: [-0.4, -4.25], look: [-0.4, 0.7, -5.2] },
    hall: { pos: [0, 1.6], look: [0, 1.2, -3.0] },
  };
  // 傍晚走进东厢：门在身后关上，天黑下来
  const inEast = () => P.level === 0 && P.pos.x > 3.6 && P.pos.x < 7.0 && P.pos.z > -1.4 && P.pos.z < 2.6;
  let wasInEast = true;
  setInterval(() => {
    if (G.Pause && G.Pause.paused) return;
    const now = inEast();
    if (S.step === 'evening' && !api.locked && !UI.panelOpen && now && !wasInEast) goToBed(true);
    wasInEast = now;
  }, 200);
  // 天黑回东厢：门在身后关上，直接躺下、吹灯、子时的戏、第二天早上。
  // 今天还有线索没找到，先问一句；选“再看看”就还能出去（再进来会再问）。
  // 整段流程每一步都兜着：出了任何意外，都会把人放开，不会卡死在屋里。
  let bedBusy = false;
  async function goToBed(fromEntry) {
    if (bedBusy || S.day >= 10) return;
    const missing = 5 - todayClues();
    const needWriteRule = S.day === 9 && totalClues() >= TOTAL() && !S.flags.wrote;
    // 线索没找齐或第 9 天门口木板还没写彩蛋规矩时，走进东厢不强制入睡
    if (fromEntry && (missing > 0 || needWriteRule)) {
      UI.tip(needWriteRule ? '门口的木板好像还可以写字。想直接睡，就点铺盖。' : `今天还有 ${missing} 条线索没找到。想睡了，就点铺盖。`);
      return;
    }
    bedBusy = true;
    try {
      if (needWriteRule) {
        const ok = await new Promise(res => confirmPanel('直接睡下？', '十天的线索已经全部找齐，门口的木板还可以写下最后一条规矩（触发彩蛋结局）。确定直接睡吗？', '直接睡吧', '先去门口看看', () => res(true), () => res(false)));
        if (!ok) return;
      } else if (missing > 0) {
        const ok = await new Promise(res => confirmPanel('睡下？', `今天还有 ${missing} 条线索没找到。睡下以后，今天的事就再也看不到了。`, '睡吧', '再看看', () => res(true), () => res(false)));
        if (!ok) return;
      }
      const d = day(); api.locked = true; UI.clearSay(true); setStep('sleep');   // 睡前把没说完的话收掉，但线索照记（以前会丢）
      W.set('east', 0); A.creak();                                    // 门在身后关上
      const snd = G.SOUND[d.n] || {}; A.setMood({ music: 'qin', wind: (snd.wind || 0) * 0.5 });
      try { W.setLight(G.LIGHT.night(d)); if (d.nightSetup) d.nightSetup(C); } catch (e) { console.error(e); }
      // 走到铺盖边躺下：镜头慢慢放低、仰起来，看着房梁
      const e0 = P.eye, p0 = P.pitch, y0 = P.yaw, x0 = P.pos.x, z0 = P.pos.z, t0 = performance.now(), D = 2200 / (G.SPEED || 1);
      while (true) { const k = Math.min(1, (performance.now() - t0) / D), e = k * k * (3 - 2 * k);
        P.pos.set(x0 + (5.3 - x0) * e, 0, z0 + (2.0 - z0) * e); P.eye = e0 + (0.32 - e0) * e; P.pitch = p0 + (1.05 - p0) * e; P.yaw = y0 + angTo(y0, 0.95) * e;
        if (k >= 1) break; await new Promise(r => requestAnimationFrame(r)); }
      await wait(900);
      A.blow(); W.candleOut(true); await wait(1400);                 // 吹灭铺盖边的蜡烛，屋里暗下去
      await UI.fade(1, 2600);
      if (d.night && d.night.scene) { try { await midnight(); } catch (e) { console.error('子时的戏出错', e); api.hiding = false; } }
      await UI.fade(1, 1600);
      await startDay(S.day + 1);
    } catch (e) {
      console.error('睡觉流程出错', e); api.hiding = false; api.locked = false; UI.fade(0, 600);
    } finally { bedBusy = false; }
  }
  // 子时：被外头的响动惊醒，摸出去看（影子戏自动播放，不用自己找地方躲）
  async function midnight() {
    const d = day(); const sp = SPOTS[d.night.spot];
    UI.objective('子时。躲着，别出声');   // 以前还挂着“在自己的铺盖上睡下”
    await UI.daycard(d.date.split(' ')[0], '子时');
    narr('（外头有响动。你轻手轻脚地起来，摸了出去——）', 3000); await wait(2600);
    api.hiding = true;
    const hb = setInterval(() => { if (api.hiding && !(G.Pause && G.Pause.paused) && A.heartbeat) A.heartbeat(0.045); }, 1750);
    try {
      P.level = 0; P.floorY = 0; P.eye = d.eye; P.pos.set(sp.pos[0], 0, sp.pos[1]);
      const dx = sp.look[0] - sp.pos[0], dz = sp.look[2] - sp.pos[1];
      P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(sp.look[1] - P.eye, Math.hypot(dx, dz));
      await UI.fade(0, 1200);
      await d.night.scene(C);
      await wait(800);
    } finally {
      clearInterval(hb);
      api.hiding = false;
    }
  }
  const angTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const sleep = () => goToBed(false);

  // ---------- 自动存档（每天清早自动保存进度，不存演示模式） ----------
  const SAVE_KEY = 'shoudeng.save.v1';
  const isDemo = () => document.body.classList.contains('demo') || location.hash.startsWith('#demo');
  function saveProgress() {
    if (isDemo() || !S.day || S.done) return;
    try {
      const d = day();
      // 只保存今天之前的线索（重开当天不会重复或漏掉）与关键跨天标记
      const prevClues = {};
      for (const k of Object.keys(S.clues)) { if (parseInt(k, 10) < S.day) prevClues[k] = true; }
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 1, day: S.day, date: d ? d.date : '', room: d ? d.room : '',
        clues: prevClues, wrote: !!S.flags.wrote, ts: Date.now(),
      }));
    } catch (e) {}
  }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !data.day || data.day < 1 || data.day > DAYS.length) return null;
      return data;
    } catch (e) { return null; }
  }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  G.Save = { load: loadSave, clear: clearSave, save: saveProgress };

  // ---------- 开始某一天 ----------
  async function startDay(n) {
    S.day = n; S.hint = 0; S.measuredToday = false; S.items = {}; renderInv();
    // 清理当天局部标记（保留跨天的 wrote）
    const wrote = !!S.flags.wrote; S.flags = wrote ? { wrote: true } : {};
    // 清除今天残留的线索（重玩当天时保持干净）
    for (const k of Object.keys(S.clues)) { if (parseInt(k, 10) >= n) delete S.clues[k]; }
    saveProgress();
    const d = day(); A.setMood(G.SOUND[n]);
    W.setLight(G.LIGHT[d.light]); P.eye = d.eye; P.level = 0; P.floorY = 0;
    W.set('snow', d.snow || false);
    W.set('roofSnow', d.n >= 6 ? 2 : d.n === 5 ? 1 : 0);   // 屋顶积雪：第 5 天初雪薄，第 6 天大雪封山起厚
    R.flameBlue = d.blue ? 1 : 0; R.flameLean = 0;
    P.pos.set(5.0, 0, 1.4); P.yaw = Math.PI / 2 + 0.6; P.pitch = -0.05; // 从东厢的铺盖边醒来
    if (n === 1) { P.pos.set(0, 0, 1.9); P.yaw = 0; }
    if (d.setup) d.setup(C);
    UI.tip(null);
    S.step = d.first || 'measure';
    refreshObjective();
    api.locked = false;
    await UI.daycard(d.date, d.weather);
    W.candleOut(false);
    if (n > 1) {
      // 起床：从暗慢慢亮起来，镜头从躺着慢慢坐起、站起
      P.eye = 0.32; P.pitch = 1.0; P.yaw = 0.95; P.pos.set(5.3, 0, 2.0); api.locked = true;
      UI.fade(0, 4200);
      const t0 = performance.now(), D = 3800 / (G.SPEED || 1);
      while (true) { const k = Math.min(1, (performance.now() - t0) / D), e = k * k * (3 - 2 * k); P.eye = 0.32 + (d.eye - 0.32) * e; P.pitch = 1.0 + (-0.08 - 1.0) * e; P.yaw = 0.95; if (k >= 1) break; await new Promise(r => requestAnimationFrame(r)); }
      api.locked = false;
    } else UI.fade(0, 1800);
    setStep(d.first || 'measure');
    if (d.start) d.start(C);
  }

  // ---------- 通用互动 ----------
  const COMMON = {
    lamp: { p: i => S.step === 'measure' ? `量灯 · ${LAMP_NAMES[i]}的命灯` : `看看 · ${LAMP_NAMES[i]}的命灯`,
      use: i => { if (S.step === 'measure') return measurePanel(); const v = day().lamps[i]; narr(`（${LAMP_NAMES[i]}的灯，灯芯${fmt(v)}。）`); } },
    registry: { p: () => '翻开 · 守祠名册', use: registryPanel },
    grandpa: { p: () => S.day >= 10 ? null : `说话 · ${S.day >= 5 ? '病着的祖父' : '祖父'}`, use: hint },
    dongxiang: { p: () => R.east.open || S.step === 'sleep' ? null : '说话 · 东厢里的祖父', use: hint },
    bedding: { p: () => S.step === 'sleep' || S.step === 'evening' ? '睡下 · 你的铺盖' : '看看 · 你的铺盖',   // 傍晚人在东厢里，也能直接睡
      use: () => (S.step === 'evening' || S.step === 'sleep') ? goToBed(false) : narr('（你的铺盖。叠得整整齐齐，好像从来没人睡过。）') },
    plaque: { p: () => '看看 · “福寿绵延”匾', use: () => narr('（福寿绵延。金字是从右往左读的。）') },
    hallMirror: { p: () => '照照 · 青铜古镜', use: () => narr(S.day >= 8
      ? '（青铜古镜乌沉沉的，照不出你的模样。镜里只有四点摇晃的灯火，和一片模糊的空影。）'
      : '（一面挂在供桌上方的老青铜八卦镜。镜面生了暗锈，只映得出四盏灯火——却照不出镜前的你。）') },
    couplet: { p: () => '看看 · 对联', use: () => narr('（上联：灯火相传承祖德。下联：香烟不断佑儿孙。）') },
    candle: { p: () => '看看 · 红烛', use: () => narr('（两支红烛，烛泪结成厚厚的红壳。）') },
    incense: { p: () => '看看 · 香炉', use: () => narr('（三炷香。香灰笔直地立着，没有断。）') },
    screen: { p: () => '看看 · 屏风', use: () => narr('（屏风上画着淡淡的远山。）') },
    offerTable: { p: () => '看看 · 供台', use: () => narr('（后堂的供台，擦得很干净。）') },
    window: { p: () => '看看 · 格子窗', use: () => narr('（窗纸早破了，只剩木格。）') },
    gate: { p: () => (R.main && R.main.open) ? null : '看看 · 正门', use: () => narr('（正门闩得死死的，门缝合得严严实实，一丝光也透不进来。）') },
    rules: { p: () => '读 · 门口的规矩', use: () => notePanel('祠规', `<ol class="rules">${G.Tex.RULES.map((r, i) => `<li class="${S.flags.torn && i === 1 ? 'struck' : ''}">${r}</li>`).join('')}</ol>`) },
    curtain: { p: () => R.curtainCol.off ? null : '看看 · 后堂的布帘', use: () => say('祖父（东厢里）', '别往后堂去！祖宗要清静。') },
    xixiang: { p: () => R.west.open ? null : '看看 · 西厢门', use: () => narr('（门上挂着一把铜锁。）') },
    well: { p: () => '看看 · 井', use: () => narr('（井口盖着一块厚石板。）') },
    burner: { p: () => '看看 · 大香炉', use: () => narr('（铜香炉里插满了烧尽的香脚。）') },
    yardGate: { p: () => '看看 · 大门', use: () => narr('（祠堂的大门从外面锁着。大雪天，没人来，也没人走。）') },
    tablet: { p: () => '看看 · 牌位', use: () => narr('（一排沈家先人的牌位。）') },
    overturned: { p: () => '看看 · 倒扣的牌位', use: () => narr('（有一块牌位是背面朝外放着的，积了一层香灰。）') },
    bowl: { p: () => '看看 · 小碗', use: () => narr('（一只小孩用的碗。）') },
    mirror: { p: () => '看看 · 铜镜', use: () => narr('（铜镜蒙着一块布。）') },
    nicheBack: { p: () => '看看 · 牌位架背后', use: () => narr('（牌位架的背后多出一个方方正正的木匣，嵌在墙里，打不开。）') },
    innerCurtain: { p: () => R.innerCol.off ? null : '看看 · 内间的布帘', use: () => narr('（布帘的帘钩挂得很高，够不着。）') },
    niche: { p: () => '看看 · 牌位架下方', use: () => narr('（牌位架正中下方，有一块木板的颜色和别处不太一样。）') },
    cabinet: { p: () => '看看 · 香烛柜', use: () => narr('（柜子里是一捆捆的香烛。）') },
    oldLamp: { p: () => '看看 · 旧灯台', use: () => narr('（一只旧铜灯台，落满了灰。）') },
    basket: { p: () => '看看 · 竹篮', use: () => narr('（一篮子剪灯芯用的剪刀，大大小小。）') },
    pole: { p: () => '看看 · 长竹竿', use: () => narr('（一根挑帘子、够房梁用的长竹竿。）') },
    rod: { p: () => '看看 · 铁钎', use: () => narr('（墙上挂着一根撬东西用的铁钎。）') },
    broom: { p: () => '看看 · 扫帚', use: () => narr('（扫尘用的竹扫帚。）') },
    trunk: { p: () => '看看 · 画像箱', use: () => narr('（一只旧木箱，挂着一把小锁。）') },
    chest: { p: () => '看看 · 祖父的木箱', use: () => narr('（祖父的木箱，上着一把两轮的铜锁。）') },
    yardLadder: { p: () => '看看 · 梯子', use: () => narr('（一架靠在墙上的木梯。）') },
    ladder: { p: () => P.level ? '下去 · 后堂' : '爬上 · 阁楼', use: () => climb(!P.level) },
    hatch: { p: () => props('ladder') ? '爬上 · 阁楼' : '看看 · 顶棚上的方口', use: () => props('ladder') ? climb(true) : narr('（顶棚上有个方口，通着阁楼。太高了，得有梯子。）') },
    hatchDown: { p: () => '下去 · 后堂', use: () => climb(false) },
    snowYard: { p: () => '看看 · 雪地', use: () => narr('（雪地上没有你的脚印。）') },
    dinner: { p: () => '看看 · 饭桌', use: () => narr('（四副碗筷。）') },
    kerchief: { p: () => '看看 · 手帕', use: () => narr('（一方手帕。）') },
    gateCouplet: { p: () => '看看 · 春联', use: () => narr('（新贴的春联，墨还没干。）') },
    redList: { p: () => '看看 · 红纸', use: () => narr('（一张红纸。）') },
    ashJar: { p: () => '看看 · 陶罐', use: () => narr('（一只陶罐。）') },
    coat: { p: () => '看看 · 旧棉袄', use: () => narr('（一件小孩的旧棉袄。）') },
    atticWindow: { p: () => '看看 · 阁楼的小窗', use: () => narr('（小圆窗外，夕阳红得像血。）') },
    underAltar: { p: () => '看看 · 供桌底下', use: () => narr('（供桌底下黑乎乎的。）') },
    mirrorFace: null,
  };
  function props(id) { return W.props[id] && W.props[id].visible; }
  // 一步步沿木梯爬上 / 爬下阁楼（带踩踏横档的节律与木声，不再突兀黑屏瞬移）
  async function climb(up) {
    api.locked = true;
    const sp = G.SPEED || 1;
    const x0 = P.pos.x, z0 = P.pos.z, y0 = P.floorY, e0 = P.eye, yaw0 = P.yaw, pitch0 = P.pitch;
    const x1 = up ? -1.6 : -1.0, z1 = up ? -4.9 : -4.2;
    const y1 = up ? R.atticY : 0, e1 = up ? Math.min(day().eye, 1.05) : day().eye;
    const yaw1 = up ? 0 : Math.PI, pitch1 = up ? -0.1 : 0;
    const dur = 1650 / sp, t0 = performance.now();
    let lastRung = -1;
    while (true) {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const ease = k * k * (3 - 2 * k);
      const rung = Math.floor(k * 5);
      if (rung > lastRung && rung < 5) { lastRung = rung; A.knock && A.knock(); }
      const bob = Math.sin(k * Math.PI * 5) * 0.045 * (1 - Math.abs(k - 0.5) * 1.4);
      P.pos.set(x0 + (x1 - x0) * ease, 0, z0 + (z1 - z0) * ease);
      P.floorY = y0 + (y1 - y0) * ease + bob;
      P.eye = e0 + (e1 - e0) * ease;
      P.yaw = yaw0 + angTo(yaw0, yaw1) * ease;
      P.pitch = pitch0 + ((up ? 0.35 : -0.35) * Math.sin(k * Math.PI) + (pitch1 - pitch0) * ease);
      if (k >= 1) break;
      await new Promise(r => requestAnimationFrame(r));
    }
    P.level = up ? 1 : 0; P.floorY = y1; P.eye = e1; P.pos.set(x1, 0, z1); P.yaw = yaw1; P.pitch = pitch1;
    api.locked = false;
  }

  const SPOT_IID = { screen: "screen", hall2: "offerTable", niche: "niche" };
  let lastTalk = { iid: null, at: 0 };
  function resolve(iid) {
    const d = day(); if (!d) return null;
    const m = /^lamp(\d)$/.exec(iid); const idx = m ? +m[1] : null; const key = m ? 'lamp' : iid;
    const dh = d.h && d.h[key];
    // 切换不同对象时立刻允许打断旧对话；短时间内连点同一个说话对象防误触重播
    const talk = (p, fn) => ({
      p,
      use: /^说话/.test(p) ? () => {
        const now = performance.now();
        if (lastTalk.iid === iid && !UI.idle && now - lastTalk.at < 900) return;
        lastTalk = { iid, at: now };
        fn();
      } : fn,
    });
    if (dh) { const p = dh.p(C, idx); if (p) return talk(p, () => dh.use(C, idx)); }
    const ch = COMMON[key]; if (!ch) return null;
    const p = ch.p(idx); if (!p) return null;
    return talk(p, () => ch.use(idx));
  }

  // 传给每一天的工具箱
  const C = {
    S, W, R, P, UI, A, say, narr, wait, step: setStep, clue, give, take, has, lockPanel, orderPanel, beidouPanel, comicPanel, askGrandpaPanel, notePanel, confirmPanel, rulePanel, tearRuleAnim,
    climb, tip: (t) => UI.tip(t, (day().helper || '祖父') + '：'), hintTip, fmt, CN, refresh: refreshObjective, totalClues, TOTAL,
    trHtml: s => (G.I18N ? G.I18N.html(s) : s),
    g: (t, dur, cb) => say(day().n >= 5 && day().n < 10 ? '祖父（病中）' : '祖父', t, dur, cb),
    boy: (t, dur, cb) => say('沈安', t, dur, cb),
    finish: (kind) => finish(kind),
    get day() { return day(); },
  };

  // ---------- 结局 ----------
  async function finish(egg) {
    S.done = true; api.locked = true; A.setMood({ music: "qin" });
    await wait(1500); await UI.fade(1, 2500);
    const n = totalClues(), T = TOTAL();
    UI.openPanel(`<div class="ending">
      <div class="chap">${egg ? '彩蛋结局' : '结局'}</div>
      <h1>${egg ? '我想留下来' : '寿灯'}</h1>
      ${egg ? `<p>弟弟在名册上，一笔一画地补上了你的名字：沈平。</p><p>名册的最后一页，是十二年前一行歪歪扭扭的小字：</p><p class="kai big2">我想留下来。</p><p>现在，你可以走了。</p>`
            : `<p>第五盏灯灭了。</p><p>年初一的早上，四盏灯都还亮着。祠堂里再也没有人半夜剪灯芯。</p><p>名册上“阿平”那一页，墨迹慢慢淡了下去。</p>`}
      <p class="credit">配乐：《Zen Garden》 Silverman Sound（silvermansound.com），CC BY 4.0</p>
      <p class="credit">配音：Qwen3-TTS-1.7B（祖父十日病情递进配音、旁白、英文版全部配音）与 F5-TTS（参考 AISHELL-3 语音数据集，Apache 2.0）</p>
      <div class="center"><button class="act" id="again">从头再玩</button></div></div>`, "ending");
    document.getElementById('again').onclick = () => { clearSave(); location.reload(); };
    clearSave();
    if (typeof G.onEnding === 'function') G.onEnding(egg);
  }

  Object.assign(api, {
    resolve, notebook,
    start(saveData) {
      renderInv();
      if (saveData && saveData.day >= 1 && saveData.day <= DAYS.length) {
        S.clues = Object.assign({}, saveData.clues || {});
        if (saveData.wrote) S.flags.wrote = true;
        return startDay(saveData.day);
      }
      return startDay(+(location.hash.match(/day=(\d+)/) || [0, 1])[1]);
    },
    restartDay() {
      if (!S.day || S.done || api.locked) return;
      UI.clearSay(); UI.closePanel();
      return startDay(S.day);
    },
    jumpToDay(n) {
      const target = Math.max(1, Math.min(DAYS.length, +n || 1));
      if (api.locked) return;
      S.done = false;
      S.recorded = Math.max(S.recorded, target - 1);
      if (target > 1) S.signed = true;
      UI.clearSay(); UI.closePanel();
      return startDay(target);
    },
    C, startDay, finish,
  });
  return api;
};
