// 程序生成的贴图：石板、木纹、灰墙、朱漆、纸、布、瓦，以及带文字的匾、规矩木板、名签等。
window.G = window.G || {};
G.Tex = (function () {
  const FONT_SONG = '"Songti SC","STSong","Noto Serif SC","SimSun",serif';
  const FONT_KAI = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';

  function mkRand(seed) {
    let s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // 可平铺的分形噪声
  function fbm(w, h, seed, base, oct) {
    const rand = mkRand(seed); const out = new Float32Array(w * h); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const cell = Math.max(1, base >> o); const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
      const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = rand();
      for (let y = 0; y < h; y++) {
        const fy = y / cell, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
        const r0 = (y0 % gh) * gw, r1 = ((y0 + 1) % gh) * gw;
        for (let x = 0; x < w; x++) {
          const fx = x / cell, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
          const c0 = x0 % gw, c1 = (x0 + 1) % gw;
          const a = g[r0 + c0] + (g[r0 + c1] - g[r0 + c0]) * sx;
          const b = g[r1 + c0] + (g[r1 + c1] - g[r1 + c0]) * sx;
          out[y * w + x] += (a + (b - a) * sy) * amp;
        }
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  function paint(w, h, fn) {
    const c = canvas(w, h), ctx = c.getContext('2d'), id = ctx.createImageData(w, h), d = id.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const col = fn(x, y, i);
      d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = col[3] === undefined ? 255 : col[3];
    }
    ctx.putImageData(id, 0, 0); return c;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const lc = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

  // 青石板（一张贴图 2×2 块）
  function stone(seed = 11, base = [112, 108, 100]) {
    const w = 512; const n = fbm(w, w, seed, 64, 5), n2 = fbm(w, w, seed + 18, 8, 3);
    const rand = mkRand(seed + 3); const tint = [0, 0, 0, 0].map(() => 0.82 + rand() * 0.32);
    return paint(w, w, (x, y, i) => {
      const tx = x >> 8, ty = y >> 8, lx = x & 255, ly = y & 255;
      const edge = Math.min(lx, ly, 255 - lx, 255 - ly);
      let v = (0.5 + 0.38 * n[i] + 0.12 * n2[i]) * tint[tx + ty * 2];
      if (n[i] > 0.68) v *= 0.86; // 斑驳
      if (edge < 3) v *= 0.3; else if (edge < 10) v *= 0.7 + 0.3 * (edge - 3) / 7;
      return [base[0] * v * 1.25, base[1] * v * 1.25, base[2] * v * 1.25];
    });
  }
  // 木纹（竖向纹理）
  // ---------- 做旧：褪色、霉斑、熏黑、划痕、漆面断纹、卷边破口 ----------
  function age(c, o = {}) {
    const ctx = c.getContext('2d'), w = c.width, h = c.height, rand = mkRand(o.seed || 17);
    if (o.fade) { // 褪色：一片一片发白、发灰
      const n = fbm(128, 128, o.seed || 7, 32, 4);
      const f = paint(128, 128, (x, y, i) => [228, 214, 186, Math.max(0, (n[i] - 0.45) * 2.2) * 255]);
      ctx.save(); ctx.globalAlpha = o.fade; ctx.drawImage(f, 0, 0, w, h); ctx.restore();
    }
    if (o.soot) { // 香火熏黑（o.soot>0 从下往上，<0 从上往下）
      const g = ctx.createLinearGradient(0, o.soot > 0 ? h : 0, 0, o.soot > 0 ? h * 0.35 : h * 0.65);
      g.addColorStop(0, `rgba(20,12,6,${Math.abs(o.soot)})`); g.addColorStop(1, 'rgba(20,12,6,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (o.mold) { // 霉斑：发暗、带一点绿褐的斑点，边缘晕开
      ctx.save(); ctx.filter = `blur(${Math.max(1, w / 120)}px)`;
      for (let i = 0; i < o.mold; i++) {
        const x = rand() * w, y = rand() * h, r = (0.004 + rand() * 0.02) * Math.max(w, h);
        ctx.fillStyle = `rgba(${40 + rand() * 20},${38 + rand() * 18},${20},${0.15 + rand() * 0.25})`;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.6 + rand() * 0.8), rand() * 3, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
    if (o.crackle) { // 老漆面的断纹：细碎的暗色网纹
      ctx.save(); ctx.strokeStyle = 'rgba(10,4,2,0.35)'; ctx.lineWidth = Math.max(0.6, w / 400);
      for (let i = 0; i < o.crackle; i++) {
        let x = rand() * w, y = rand() * h; ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (rand() - 0.5) * w * 0.05; y += (rand() - 0.3) * h * 0.03; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      ctx.restore();
    }
    if (o.scratch) { // 划痕：细细的浅色长线
      ctx.save(); ctx.lineWidth = Math.max(0.5, w / 500);
      for (let i = 0; i < o.scratch; i++) {
        const x = rand() * w, y = rand() * h, a = rand() * Math.PI, l = (0.03 + rand() * 0.12) * w;
        ctx.strokeStyle = `rgba(230,200,160,${0.08 + rand() * 0.14})`;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
      }
      ctx.restore();
    }
    if (o.patina) { // 包浆：中间被手摸得发亮，边角发暗
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.75);
      g.addColorStop(0, `rgba(255,220,170,${o.patina * 0.35})`); g.addColorStop(1, `rgba(0,0,0,${o.patina})`);
      ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore();
    }
    if (o.torn) { // 卷边、破口：把纸边咬掉一些（需要材质开透明）
      ctx.save(); ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < o.torn; i++) {
        const side = Math.floor(rand() * 4), t = rand();
        const x = side === 0 ? 0 : side === 1 ? w : t * w, y = side === 2 ? 0 : side === 3 ? h : t * h;
        const r = (0.02 + rand() * 0.06) * Math.min(w, h) * 2;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.4 + rand()), rand() * 3, 0, 7); ctx.fill();
      }
      ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.strokeStyle = 'rgba(40,20,10,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(1, 1, w - 2, h - 2); ctx.restore();
    }
    if (o.speckle) { // 金漆剥落：一粒一粒露出底色
      ctx.save(); ctx.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < o.speckle; i++) { ctx.fillStyle = `rgba(30,14,8,${0.3 + rand() * 0.5})`; ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 2); }
      ctx.restore();
    }
    return c;
  }

  function wood(seed, dark, light) {
    const w = 256, h = 512; const n = fbm(w, h, seed, 128, 4), f = fbm(w, h, seed + 7, 4, 2);
    const k = (Math.PI * 2 * 14) / w;
    const c = paint(w, h, (x, y, i) => {
      let t = 0.5 + 0.5 * Math.sin(x * k + n[i] * 9);
      t = Math.pow(t, 2.2);
      const v = clamp01(t * 0.55 + f[i] * 0.3 + n[i] * 0.25);
      return lc(dark, light, v);
    });
    return age(c, { seed: seed + 3, scratch: 26, mold: 6, patina: 0.35 }); // 旧木头：划痕、零星霉点、包浆
  }
  // 灰白墙，带霉迹
  function plaster() {
    const w = 512; const n = fbm(w, w, 41, 128, 5), s = fbm(w, w, 77, 32, 3), sp = fbm(w, w, 5, 2, 1);
    return paint(w, w, (x, y, i) => {
      let v = 0.55 + 0.45 * n[i];
      let c = lc([132, 120, 100], [176, 164, 142], v);
      if (s[i] > 0.66) c = lc(c, [140, 128, 106], (s[i] - 0.66) * 1.2);
      if (sp[i] > 0.95) c = lc(c, [110, 100, 86], 0.25);
      return c;
    });
  }
  // 朱漆，旧，磨损处露底
  function lacquer(seed = 23, a = [62, 12, 9], b = [120, 26, 18]) {
    const w = 256; const n = fbm(w, w, seed, 64, 5), wear = fbm(w, w, seed + 9, 32, 4);
    const c = paint(w, w, (x, y, i) => {
      let c = lc(a, b, n[i]);
      if (wear[i] > 0.66) c = lc(c, [40, 24, 14], clamp01((wear[i] - 0.66) * 4));
      return c;
    });
    return age(c, { seed: seed + 5, crackle: 70, scratch: 18, patina: 0.4 }); // 老漆：断纹、划痕、包浆
  }
  function paper(seed = 61) {
    const w = 256; const n = fbm(w, w, seed, 64, 4), f = fbm(w, w, seed + 1, 2, 1);
    return paint(w, w, (x, y, i) => lc([196, 182, 150], [232, 222, 196], n[i] * 0.7 + f[i] * 0.3));
  }
  function cloth() {
    const w = 256, h = 256; const n = fbm(w, h, 91, 64, 4);
    return paint(w, h, (x, y, i) => {
      const weave = (x % 4 < 2 ? 0.92 : 1) * (y % 4 < 2 ? 0.96 : 1);
      const c = lc([24, 30, 46], [52, 60, 84], n[i]);
      return [c[0] * weave, c[1] * weave, c[2] * weave];
    });
  }
  // 小青瓦（俯视的瓦垄）
  function tiles() {
    const w = 256, h = 256; const n = fbm(w, h, 13, 32, 4);
    return paint(w, h, (x, y, i) => {
      const cx = (x % 32) - 16; const ridge = Math.cos((cx / 16) * Math.PI * 0.5);
      const row = (y % 32) / 32; const lap = row < 0.12 ? 0.55 : 1;
      const v = (0.35 + 0.5 * ridge) * lap * (0.8 + 0.3 * n[i]);
      return [60 * v + 10, 62 * v + 10, 66 * v + 12];
    });
  }

  const isEn = () => !!(window.G && G.I18N && G.I18N.isEn);
  const FONT_EN = 'Georgia, "Times New Roman", "Palatino Linotype", serif';
  function textCanvas(w, h, draw) { const c = canvas(w, h); draw(c.getContext('2d'), w, h); return c; }
  function vText(ctx, str, x, y, size, gap) { for (const ch of str) { ctx.fillText(ch, x, y); y += size * (gap || 1.12); } }
  function wrapText(ctx, text, x, y, maxW, lineH) {
    const words = text.split(' '); let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lineH; }
      else line = test;
    }
    if (line) { ctx.fillText(line, x, y); y += lineH; }
    return y;
  }

  // 匾：福寿绵延（从右往左读）
  function plaque() {
    return textCanvas(1024, 360, (ctx, w, h) => {
      ctx.drawImage(lacquer(31, [18, 10, 7], [40, 20, 12]), 0, 0, w, h);
      const gold = ctx.createLinearGradient(0, 0, 0, h);
      gold.addColorStop(0, '#e8c77a'); gold.addColorStop(0.5, '#b48a3c'); gold.addColorStop(1, '#7d5a22');
      ctx.strokeStyle = gold; ctx.lineWidth = 14; ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.lineWidth = 3; ctx.strokeRect(38, 38, w - 76, h - 76);
      ctx.fillStyle = gold; ctx.font = `bold 200px ${FONT_SONG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const s = '延绵寿福';
      for (let i = 0; i < 4; i++) ctx.fillText(s[i], 160 + i * 235, h / 2 + 8);
      ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.35;
      ctx.drawImage(paint(256, 96, (x, y, i) => { const v = 180 + Math.random() * 75; return [v, v, v]; }), 0, 0, w, h);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      age(ctx.canvas, { seed: 41, speckle: 2600, soot: 0.55, crackle: 120, fade: 0.25, mold: 10 }); // 金漆剥落、底下被香火熏黑、断纹
    });
  }
  const RULES = [
    '灯灭之前，不许和家人说起命灯。',
    '半夜若看见家人进祠堂，那不是你的家人，不要跟，不要叫。',
    '每盏灯只认自己的主人。',
    '灯前不许叫名字。',
    '子时之后不许回头看灯。'
  ];
  const RULES_EN = [
    '1. Before the lamps go out, never speak of them to the family.',
    '2. If you see family at midnight, it is not them. Do not follow or call.',
    '3. Each lamp knows only its own master.',
    '4. Never call anyone by name before the lamps.',
    '5. After midnight, never look back at the lamps.'
  ];
  // 规矩木板：中文竖排右至左 / 英文古旧羊皮纸横排
  function ruleBoard() {
    return textCanvas(768, 620, (ctx, w, h) => {
      ctx.drawImage(wood(17, [52, 34, 20], [98, 66, 38]), 0, 0, w, h);
      // 贴着的旧纸
      ctx.save(); ctx.translate(40, 36); ctx.rotate(-0.006);
      ctx.drawImage(paper(71), 0, 0, w - 80, h - 72);
      ctx.fillStyle = 'rgba(120,80,30,0.18)'; ctx.fillRect(0, h - 140, w - 80, 70);
      ctx.restore();
      ctx.fillStyle = '#1a120c';
      if (isEn()) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.font = `bold 38px ${FONT_EN}`;
        ctx.fillText('HALL RULES', w / 2, 66);
        ctx.strokeStyle = 'rgba(42,26,14,0.45)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(150, 118); ctx.lineTo(w - 150, 118); ctx.stroke();
        ctx.textAlign = 'left'; ctx.font = `24px ${FONT_EN}`;
        let y = 144;
        for (const r of RULES_EN) { y = wrapText(ctx, r, 82, y, w - 164, 32) + 14; }
      } else {
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.font = `bold 46px ${FONT_KAI}`;
        vText(ctx, '祠规', w - 90, 70, 46, 1.2);
        ctx.font = `33px ${FONT_KAI}`;
        let x = w - 170;
        RULES.forEach((r, idx) => {
          const cols = []; for (let k = 0; k < r.length; k += 12) cols.push(r.slice(k, k + 12));
          cols.forEach((col, ci) => { vText(ctx, col, x, ci === 0 ? 70 : 107, 33, 1.13); x -= 50; });
          x -= 22;
        });
      }
      // 墨迹晕染
      ctx.globalAlpha = 0.12; ctx.fillStyle = '#000';
      for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc(60 + Math.random() * (w - 120), 60 + Math.random() * (h - 120), Math.random() * 3, 0, 7); ctx.fill(); }
    });
  }
  // 第二条规矩在木板上的精确区域（中竖排 / 英横排统一由此决定，撕痕与 3D 撕纸完全对齐）
  function rule2Rect() {
    return isEn()
      ? { lx: 0, ly: 0.072, w: 0.80, h: 0.118, sx: 77, sy: 211, sw: 614, sh: 89 }
      : { lx: 0.055, ly: 0.0, w: 0.21, h: 0.68, sx: 346, sy: 53, sw: 161, sh: 514 };
  }
  // 撕下第二条后露出的旧木板与渗进木纹的残墨
  function ruleTornTex() {
    const en = isEn(), cw = en ? 512 : 192, ch = en ? 112 : 512;
    return textCanvas(cw, ch, (ctx, w, h) => {
      ctx.drawImage(wood(19, [58, 38, 22], [104, 70, 42]), 0, 0, w, h);
      // 纸背多年渗进木纹里的淡黑残墨（中竖条 / 英横条）
      ctx.save();
      ctx.filter = 'blur(3px)';
      ctx.fillStyle = 'rgba(18,12,8,0.44)';
      if (en) {
        for (let row = 0; row < 2; row++) {
          const y = h * (0.30 + row * 0.36);
          for (let x = 22; x < w - 26; x += 22) {
            ctx.fillRect(x, y + ((x * 7) % 5) - 2, 10 + (x % 9), 5 + (x % 3));
          }
        }
      } else {
        [w * 0.72, w * 0.44, w * 0.18].forEach((cx, ci) => {
          const lim = ci === 2 ? h * 0.38 : h - 34;
          for (let y = 32; y < lim; y += 26) {
            ctx.fillRect(cx - 5 + ((y * 3) % 4), y, 9 + (y % 4), 14 + (y % 6));
          }
        });
      }
      ctx.restore();
      // 四周参差不齐的撕纸残边
      ctx.fillStyle = 'rgba(220,204,170,0.72)';
      for (let i = 0; i < 42; i++) {
        const t = i / 42;
        if (en) {
          ctx.fillRect(t * w, 0, w / 42 + 1, 3 + ((i * 13) % 5));
          ctx.fillRect(t * w, h - (3 + ((i * 17) % 5)), w / 42 + 1, 6);
        } else {
          ctx.fillRect(0, t * h, 3 + ((i * 11) % 6), h / 42 + 1);
          ctx.fillRect(w - (3 + ((i * 19) % 6)), t * h, 6, h / 42 + 1);
        }
      }
    });
  }
  // 3D 撕纸演出用的独立第二条纸片（从当前语言的规矩板上精准裁切）
  function ruleStripTex() {
    const src = ruleBoard(), r = rule2Rect();
    return textCanvas(r.sw, r.sh, (ctx, w, h) => {
      ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
      // 微微发暗的纸缘，卷起来时有立体感
      ctx.strokeStyle = 'rgba(72,48,26,0.32)'; ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    });
  }
  const TAG_EN = { '沈老': 'ELDER', '沈德': 'FATHER', '柳氏': 'MOTHER', '沈安': 'AN', '平': 'PING' };
  // 灯前的红纸名签
  function nameTag(name) {
    return textCanvas(96, 256, (ctx, w, h) => {
      ctx.drawImage(lacquer(5 + name.length, [130, 20, 16], [176, 38, 26]), 0, 0, w, h);
      ctx.fillStyle = '#1b0d08';
      if (isEn() && TAG_EN[name]) {
        const s = TAG_EN[name];
        ctx.strokeStyle = 'rgba(218,180,104,0.35)'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 2);
        ctx.font = `bold ${s.length > 5 ? 32 : 38}px ${FONT_EN}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(s, 0, 2);
        ctx.restore();
      } else {
        ctx.font = `bold 56px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        vText(ctx, name, w / 2, name.length > 2 ? 18 : 50, 56, 1.15);
      }
    });
  }
  function couplet(str) {
    return textCanvas(120, 720, (ctx, w, h) => {
      ctx.drawImage(lacquer(47, [110, 16, 12], [150, 30, 20]), 0, 0, w, h);
      ctx.strokeStyle = '#a07a36'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#d9b867'; ctx.font = `bold 78px ${FONT_SONG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      vText(ctx, str, w / 2, 28, 78, 1.18);
      age(ctx.canvas, { seed: str.length * 7 + str.charCodeAt(0), fade: 0.55, mold: 14, speckle: 500, soot: -0.3, torn: 9 }); // 红纸褪色、霉点、上头熏黑、卷边破口
    });
  }
  function bookCover() {
    return textCanvas(128, 160, (ctx, w, h) => {
      ctx.drawImage(cloth(), 0, 0, w, h);
      if (isEn()) {
        ctx.fillStyle = '#e4d8bc'; ctx.fillRect(18, 22, w - 36, 56);
        ctx.strokeStyle = 'rgba(42,26,14,0.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(21, 25, w - 42, 50);
        ctx.fillStyle = '#1b130c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `bold 13px ${FONT_EN}`; ctx.fillText('HALL', w / 2, 41);
        ctx.font = `bold 12px ${FONT_EN}`; ctx.fillText('REGISTRY', w / 2, 60);
      } else {
        ctx.fillStyle = '#e4d8bc'; ctx.fillRect(w - 44, 14, 28, 100);
        ctx.fillStyle = '#1b130c'; ctx.font = `20px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        vText(ctx, '守祠名册', w - 30, 18, 20, 1.15);
      }
    });
  }
  // 后堂墙上的祭单
  function offerListTex() {
    return textCanvas(256, 384, (ctx, w, h) => {
      ctx.drawImage(paper(91), 0, 0, w, h);
      ctx.fillStyle = 'rgba(26,16,10,0.84)'; ctx.textAlign = 'center';
      if (isEn()) {
        ctx.font = `bold 24px ${FONT_EN}`; ctx.fillText('OFFERINGS', w / 2, 58);
        ctx.strokeStyle = 'rgba(42,26,14,0.4)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(42, 74); ctx.lineTo(w - 42, 74); ctx.stroke();
        ctx.font = `italic 19px ${FONT_EN}`;
        ['I. Sweet First', 'II. Clear Water', 'III. Incense Guides', 'IV. Oil Extends'].forEach((line, i) => {
          ctx.fillText(line, w / 2, 124 + i * 44);
        });
      } else {
        ctx.font = `bold 34px ${FONT_KAI}`; ctx.fillText('祭', 128, 52); ctx.fillText('单', 128, 90);
        ctx.font = `30px ${FONT_KAI}`; const cols = ['甜嘴先', '净水次', '香引路', '油续命'];
        cols.forEach((t, i) => { [...t].forEach((ch, j) => ctx.fillText(ch, 196 - i * 46, 150 + j * 40)); });
      }
      ctx.fillStyle = 'rgba(120,20,12,0.7)'; ctx.fillRect(150, 312, 46, 46);
      ctx.fillStyle = 'rgba(240,220,200,0.9)'; ctx.font = '26px serif'; ctx.fillText('沈', 173, 345);
    });
  }

  // 剪影（模糊，像投在纸上的影子）
  function drawOldMan(ctx, cx, by, s, a) {
    ctx.save(); ctx.filter = `blur(${13 * s}px)`; ctx.fillStyle = `rgba(28,14,6,${a})`; ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath(); ctx.ellipse(cx - 30 * s, by - 210 * s, 24 * s, 28 * s, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 44 * s, by - 186 * s);
    ctx.quadraticCurveTo(cx + 34 * s, by - 205 * s, cx + 48 * s, by - 112 * s);
    ctx.lineTo(cx + 56 * s, by - 10 * s); ctx.lineTo(cx - 52 * s, by - 10 * s);
    ctx.quadraticCurveTo(cx - 66 * s, by - 96 * s, cx - 44 * s, by - 186 * s); ctx.fill();
    ctx.lineWidth = 18 * s; ctx.beginPath(); ctx.moveTo(cx - 30 * s, by - 150 * s);
    ctx.quadraticCurveTo(cx - 86 * s, by - 120 * s, cx - 100 * s, by - 132 * s); ctx.stroke();
    ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo(cx - 100 * s, by - 134 * s); ctx.lineTo(cx - 58 * s, by - 196 * s); ctx.stroke();
    ctx.restore();
  }
  function drawBoy(ctx, cx, by, s, a) {
    ctx.save(); ctx.filter = `blur(${12 * s}px)`; ctx.fillStyle = `rgba(20,12,8,${a})`;
    ctx.beginPath(); ctx.ellipse(cx, by - 205 * s, 30 * s, 33 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx - 6 * s, by - 238 * s, 14 * s, 9 * s, -0.3, 0, Math.PI * 2); ctx.fill(); // 小辫
    ctx.beginPath(); ctx.moveTo(cx - 30 * s, by - 170 * s); ctx.quadraticCurveTo(cx, by - 182 * s, cx + 30 * s, by - 170 * s);
    ctx.lineTo(cx + 44 * s, by - 60 * s); ctx.lineTo(cx - 44 * s, by - 60 * s); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 26 * s, by - 62 * s, 18 * s, 62 * s); ctx.fillRect(cx + 8 * s, by - 62 * s, 18 * s, 62 * s);
    ctx.restore();
  }
  function silhouette(kind) {
    return textCanvas(256, 512, (ctx, w, h) => {
      if (kind === 'boy') drawBoy(ctx, w / 2, h - 20, 1.6, 1.0);
    });
  }

  // 格扇（门/窗）。返回 {map, emissive}
  function lattice(opt) {
    const w = 256, h = 512; const board = opt.door ? 0.36 : 0;
    const woodC = wood(opt.seed || 3, [40, 24, 13], [80, 52, 30]);
    const paperC = paper(opt.seed || 3);
    function grid(ctx, barStyle) {
      ctx.fillStyle = barStyle;
      const fr = 16, bar = 7; const top = 0, bottom = h * (1 - board);
      if (opt.noGrid) { if (board) ctx.fillRect(0, bottom, w, h - bottom); return; } // 木格由 Blender 模型提供，贴图只留窗纸
      ctx.fillRect(0, 0, w, fr); ctx.fillRect(0, 0, fr, h); ctx.fillRect(w - fr, 0, fr, h); ctx.fillRect(0, h - fr, w, fr);
      if (board) { ctx.fillRect(0, bottom - fr / 2, w, h - bottom + fr / 2); }
      for (let x = fr + 36; x < w - fr; x += 38) ctx.fillRect(x - bar / 2, top, bar, bottom);
      for (let y = fr + 36; y < bottom - 10; y += 38) ctx.fillRect(0, y - bar / 2, w, bar);
    }
    const map = textCanvas(w, h, (ctx) => {
      if (!opt.holes) ctx.drawImage(paperC, 0, 0, w, h); // holes：窗纸透光，只留木格（阳光能穿过去投出窗格影子）
      if (opt.oldman) drawOldMan(ctx, w * 0.52, h * (1 - board) - 6, 0.95, 0.75);
      const pat = ctx.createPattern(woodC, 'repeat'); grid(ctx, pat);
      if (board) { ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(34, h * (1 - board) + 24, w - 68, h * board - 58); }
    });
    let emissive = null;
    if (opt.glow) {
      emissive = textCanvas(w, h, (ctx) => {
        ctx.fillStyle = opt.glow; ctx.fillRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.35, h * 0.6);
        g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        if (opt.oldman) drawOldMan(ctx, w * 0.52, h * (1 - board) - 6, 0.95, 0.92);
        grid(ctx, '#000');
      });
    }
    return { map, emissive };
  }
  // 屏风上的水墨山水
  function inkScreen(seed) {
    return textCanvas(256, 512, (ctx, w, h) => {
      ctx.drawImage(paper(seed), 0, 0, w, h);
      // 远近两层山：用噪声做出不规则的山脊，山脚化进雾里
      for (let layer = 0; layer < 2; layer++) {
        const ridge = fbm(256, 1, seed * 7 + layer * 13, 64, 5);
        const base = h * (layer ? 0.62 : 0.4), amp = layer ? 110 : 170, peak = layer ? 0.35 : 0.6;
        const g = ctx.createLinearGradient(0, base - amp, 0, base + 120);
        const a = layer ? 0.36 : 0.26;
        g.addColorStop(0, `rgba(28,28,30,${a})`); g.addColorStop(0.55, `rgba(40,40,42,${a * 0.6})`); g.addColorStop(1, 'rgba(60,60,60,0)');
        ctx.save(); ctx.filter = `blur(${layer ? 1.5 : 3}px)`; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x < w; x += 2) {
          const r = ridge[x], tall = Math.pow(Math.max(0, Math.sin((x / w) * Math.PI * (layer ? 1.3 : 0.9) + seed)), 1.5);
          ctx.lineTo(x, base - amp * (r * 0.7 + tall * peak));
        }
        ctx.lineTo(w, h); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = 'rgba(150,30,20,0.7)'; ctx.fillRect(w - 40, 40, 18, 18);
    });
  }
  function mountains() {
    return textCanvas(1024, 256, (ctx, w, h) => {
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = ['rgba(120,128,136,0.55)', 'rgba(92,100,108,0.75)', 'rgba(70,76,82,0.95)'][layer];
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) {
          const y = h * (0.35 + layer * 0.17) - Math.sin(x * 0.006 + layer * 1.7) * 40 - Math.sin(x * 0.021 + layer) * 14;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h); ctx.fill();
      }
      // 左右两头淡出：宽屏下远山那几张平面的边不会露成一刀切
      const fade = ctx.createLinearGradient(0, 0, w, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.2, 'rgba(0,0,0,1)'); fade.addColorStop(0.8, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over';
    });
  }
  // 火苗：底部偏蓝、芯子发白、外焰橙红，整体糊开，没有硬边
  function flame() {
    return textCanvas(64, 128, (ctx, w, h) => {
      ctx.filter = 'blur(2.5px)';
      ctx.save(); ctx.scale(1, 2);
      const g = ctx.createRadialGradient(32, 42, 1, 32, 36, 27);
      g.addColorStop(0, 'rgba(255,252,236,1)'); g.addColorStop(0.2, 'rgba(255,226,150,0.95)');
      g.addColorStop(0.45, 'rgba(255,160,60,0.6)'); g.addColorStop(0.75, 'rgba(210,80,20,0.18)'); g.addColorStop(1, 'rgba(120,30,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); ctx.restore();
      const b = ctx.createRadialGradient(32, 112, 0, 32, 112, 12); b.addColorStop(0, 'rgba(120,150,255,0.45)'); b.addColorStop(1, 'rgba(120,150,255,0)');
      ctx.fillStyle = b; ctx.fillRect(0, 90, 64, 38);
    });
  }
  function glowDot() {
    return textCanvas(64, 64, (ctx, w, h) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,0.78)');
      g.addColorStop(0.22, 'rgba(255,255,255,0.28)');
      g.addColorStop(0.48, 'rgba(255,255,255,0.08)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.015)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
  }

  // ---------- 人物剪影（家人不建模，只以影子出现） ----------
  // kind: child | man | woman | old | oldsit | oldlie ；cut=true 时一只手抬起，拿着剪刀
  function person(kind, cut) {
    const lie = kind === 'oldlie';
    return textCanvas(lie ? 512 : 256, lie ? 256 : 512, (ctx, w, h) => {
      ctx.filter = 'blur(13px)'; ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = 'round';
      const E = (x, y, rx, ry, r = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, r, 0, 7); ctx.fill(); };
      const L = (pts, wd) => { ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
      if (lie) { // 躺在床上的老人：被子隆起 + 头
        E(110, 150, 34, 30); ctx.beginPath(); ctx.moveTo(140, 200); ctx.quadraticCurveTo(300, 110, 480, 170); ctx.lineTo(480, 230); ctx.lineTo(130, 230); ctx.fill(); return;
      }
      const cx = w / 2, by = h - 8;
      if (kind === 'oldsit') { // 坐着、驼背、手里一杆烟袋
        E(cx - 26, by - 250, 26, 30, -0.25);
        ctx.beginPath(); ctx.moveTo(cx - 44, by - 222); ctx.quadraticCurveTo(cx + 40, by - 245, cx + 54, by - 140); ctx.lineTo(cx + 60, by - 60); ctx.lineTo(cx - 56, by - 60); ctx.quadraticCurveTo(cx - 70, by - 130, cx - 44, by - 222); ctx.fill();
        L([cx - 30, by - 180, cx - 90, by - 150, cx - 104, by - 160], 18); L([cx - 104, by - 162, cx - 60, by - 236], 5);
        ctx.fillRect(cx - 50, by - 64, 10, 64); ctx.fillRect(cx + 40, by - 64, 10, 64); return;
      }
      const S = { child: 0.62, man: 1, woman: 0.93, old: 0.9 }[kind];
      const top = by - 470 * S, hr = 30 * (kind === 'child' ? 1.25 : 1) * Math.max(S, 0.8);
      const hunch = kind === 'old' ? 22 : 0;
      E(cx - hunch, top + hr, hr * 0.85, hr);
      if (kind === 'woman') E(cx + 14 - hunch, top + hr * 0.4, hr * 0.55, hr * 0.45); // 发髻
      if (kind === 'child') E(cx - 8, top - 4, 14, 9, -0.3);                         // 小辫
      const sh = top + hr * 2.1, sw = (kind === 'child' ? 46 : 56) * Math.max(S, 0.75), hip = by - 230 * S;
      ctx.beginPath(); ctx.moveTo(cx - sw - hunch * 0.5, sh); ctx.quadraticCurveTo(cx - hunch, sh - 14, cx + sw - hunch * 0.5, sh);
      const skirt = kind === 'woman' ? 26 : 8;
      ctx.lineTo(cx + sw * 0.8 + skirt, hip + (kind === 'woman' ? 150 * S : 0)); ctx.lineTo(cx - sw * 0.8 - skirt, hip + (kind === 'woman' ? 150 * S : 0)); ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - sw * 0.6, hip - 4, sw * 0.5, by - hip); ctx.fillRect(cx + sw * 0.1, hip - 4, sw * 0.5, by - hip);
      if (cut) { // 抬起的手臂与剪刀
        L([cx - sw + 6, sh + 10, cx - sw - 50 * S, sh - 40 * S, cx - sw - 70 * S, sh - 100 * S], 16 * Math.max(S, 0.7));
        const hx = cx - sw - 74 * S, hy = sh - 108 * S;
        L([hx, hy, hx - 30, hy - 26], 4); L([hx, hy, hx - 6, hy - 38], 4); E(hx + 4, hy + 6, 8, 6); E(hx + 12, hy - 2, 8, 6);
        L([cx + sw - 6, sh + 10, cx + sw + 10, hip - 20], 16 * Math.max(S, 0.7));
      } else {
        L([cx - sw + 6, sh + 10, cx - sw - 6, hip - 10], 16 * Math.max(S, 0.7)); L([cx + sw - 6, sh + 10, cx + sw + 6, hip - 10], 16 * Math.max(S, 0.7));
      }
    });
  }
  // 牌位
  // 牌位正面写字的那一块（金边框是 Blender 做的实体，这里只画漆面和字）：
  // 黑里透红的旧漆、细细的龟裂、金字掉了金
  const TAB_EN = {
    '高祖沈公德昌': ['HIGH', 'ANCESTOR', 'SHEN', 'DECHANG'],
    '曾祖沈公仁和': ['GREAT-', 'GRANDPA', 'SHEN', 'RENHE'],
    '曾祖母王氏': ['GREAT-', 'GRANDMA', 'WANG'],
    '祖母李氏': ['GRANDMA', 'LI'],
    '长孙沈平之位': ['ELDEST', 'GRANDSON', 'SHEN', 'PING'],
  };
  function tablet(text, back, faint) {
    let seed = 61 + text.length * 7 + (back ? 3 : 0);
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    return textCanvas(96, 320, (ctx, w, h) => {
      ctx.drawImage(lacquer(61 + text.length, back ? [26, 21, 17] : [16, 9, 7], back ? [48, 40, 33] : [34, 14, 10]), 0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.7;              // 龟裂
      for (let i = 0; i < 26; i++) { let x = rnd() * w, y = rnd() * h; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 14; y += (rnd() - 0.5) * 14; ctx.lineTo(x, y); } ctx.stroke(); }
      if (back) { ctx.fillStyle = 'rgba(140,132,116,0.5)'; ctx.fillRect(0, 0, w, h); return; }   // 背面朝外、积满香灰
      const t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d');
      g.fillStyle = faint ? '#8a7442' : '#c9a85a'; g.textAlign = 'center';
      if (isEn() && TAB_EN[text]) {
        const lines = TAB_EN[text];
        g.font = `bold 13px ${FONT_EN}`; g.textBaseline = 'middle';
        const step = 30, y0 = h / 2 - ((lines.length - 1) * step) / 2;
        lines.forEach((ln, idx) => g.fillText(ln, w / 2, y0 + idx * step));
      } else {
        g.font = `bold ${text.length > 6 ? 22 : 26}px ${FONT_KAI}`; g.textBaseline = 'top';
        vText(g, text, w / 2, 18, text.length > 6 ? 22 : 26, 1.12);
      }
      g.globalCompositeOperation = 'destination-out';                          // 金掉了一块一块
      for (let i = 0; i < (faint ? 90 : 45); i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 2.2, 0, 7); g.fill(); }
      ctx.globalAlpha = faint ? 0.55 : 0.9; ctx.drawImage(t, 0, 0); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(120,110,95,0.12)'; ctx.fillRect(0, 0, w, h * 0.12);  // 上沿落的灰
    });
  }
  // 十二年前的全家像（工笔复古旧照风，男孩的脸被香火熏黑）
  function portrait(clean) {
    return textCanvas(512, 380, (ctx, w, h) => {
      ctx.drawImage(paper(97), 0, 0, w, h);
      // 泛黄老绢纸底色与四角暗角
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, 310);
      bg.addColorStop(0, 'rgba(186,154,104,0.18)');
      bg.addColorStop(1, 'rgba(42,26,14,0.52)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // 双层古画装裱框
      ctx.strokeStyle = 'rgba(72,46,24,0.65)'; ctx.lineWidth = 3; ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = 'rgba(72,46,24,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(20, 20, w - 40, h - 40);
      // 背景淡淡的祠堂木格窗与牌匾剪影
      ctx.strokeStyle = 'rgba(65,42,24,0.16)'; ctx.lineWidth = 2;
      for (let gx = 48; gx < w - 48; gx += 38) { ctx.beginPath(); ctx.moveTo(gx, 32); ctx.lineTo(gx, 165); ctx.stroke(); }
      ctx.strokeRect(48, 32, w - 96, 133);

      const drawPerson = (x, y, s, opts = {}) => {
        ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
        // 袍服肩膀与立领
        const robe = ctx.createLinearGradient(0, 20, 0, 155);
        robe.addColorStop(0, opts.robeTop || '#2e2219');
        robe.addColorStop(1, opts.robeBot || '#19110c');
        ctx.fillStyle = robe;
        ctx.beginPath();
        ctx.moveTo(-44, 150); ctx.quadraticCurveTo(-40, 42, -16, 28);
        ctx.lineTo(16, 28); ctx.quadraticCurveTo(40, 42, 44, 150); ctx.closePath(); ctx.fill();
        // 对襟/盘扣线条
        ctx.strokeStyle = 'rgba(210,180,130,0.28)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(0, 145); ctx.stroke();
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-6, 48 + k * 20); ctx.lineTo(6, 48 + k * 20); ctx.stroke(); }
        // 颈部与脸庞
        ctx.fillStyle = '#c4a67c'; ctx.fillRect(-8, 18, 16, 16);
        ctx.fillStyle = opts.face || '#d9bf94';
        ctx.beginPath(); ctx.ellipse(0, 0, 18, 23, 0, 0, 7); ctx.fill();
        // 头发 / 瓜皮帽 / 发髻
        ctx.fillStyle = opts.hair || '#261d17';
        if (opts.cap) {
          ctx.beginPath(); ctx.arc(0, -10, 18, Math.PI, 0); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(0, -28, 3.5, 0, 7); ctx.fill();
        } else if (opts.bun) {
          ctx.beginPath(); ctx.arc(0, -8, 19, Math.PI * 0.92, Math.PI * 0.08); ctx.fill();
          ctx.beginPath(); ctx.ellipse(0, -26, 10, 7, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = '#b9934c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-14, -26); ctx.lineTo(14, -26); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(0, -9, 19, Math.PI * 0.95, Math.PI * 0.05); ctx.fill();
        }
        // 五官（含蓄淡墨）
        if (!opts.noFace) {
          ctx.strokeStyle = 'rgba(42,28,18,0.65)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(-10, -5); ctx.quadraticCurveTo(-6, -8, -2, -5); ctx.moveTo(2, -5); ctx.quadraticCurveTo(6, -8, 10, -5); ctx.stroke();
          ctx.fillStyle = 'rgba(34,22,14,0.78)';
          ctx.beginPath(); ctx.arc(-6, -1, 1.8, 0, 7); ctx.arc(6, -1, 1.8, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(-1, 6); ctx.lineTo(2, 6); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-5, 11); ctx.quadraticCurveTo(0, opts.smile ? 14 : 11, 5, 11); ctx.stroke();
          if (opts.beard) {
            ctx.fillStyle = 'rgba(180,172,158,0.72)';
            ctx.beginPath(); ctx.moveTo(-10, 14); ctx.quadraticCurveTo(0, 34, 10, 14); ctx.quadraticCurveTo(0, 18, -10, 14); ctx.fill();
          }
        }
        ctx.restore();
      };

      // 祖父（左，瓜皮帽+花白胡须）、父亲（中，深长衫）、母亲（右，发髻+袄裙）
      drawPerson(118, 145, 1.12, { cap: true, beard: true, hair: '#6b6258', robeTop: '#36291e' });
      drawPerson(236, 130, 1.18, { robeTop: '#24201c', robeBot: '#14110f' });
      drawPerson(356, 148, 1.08, { bun: true, smile: true, robeTop: '#472520', robeBot: '#291310' });
      // 母亲怀里的七岁沈平（小棉袄）
      drawPerson(316, 224, 0.78, { smile: true, noFace: !clean, face: clean ? '#dfca9f' : '#241a12', robeTop: '#324256', robeBot: '#1d2734' });

      // 香火熏黑男孩脸部的多层焦斑
      if (!clean) {
        for (const [ox, oy, r, a] of [[316, 222, 42, 0.92], [322, 212, 30, 0.65], [308, 232, 26, 0.55]]) {
          const sg = ctx.createRadialGradient(ox, oy, 3, ox, oy, r);
          sg.addColorStop(0, `rgba(12,8,6,${a})`);
          sg.addColorStop(0.55, `rgba(28,18,12,${a * 0.55})`);
          sg.addColorStop(1, 'rgba(12,8,6,0)');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(ox, oy, r, 0, 7); ctx.fill();
        }
      }
      // 右上角落款 + 朱红小印
      ctx.fillStyle = 'rgba(40,26,16,0.72)';
      if (isEn()) {
        ctx.font = `italic 14px ${FONT_EN}`; ctx.textAlign = 'right';
        ctx.fillText('SHEN FAMILY', 476, 46);
      } else {
        ctx.font = `18px ${FONT_KAI}`; ctx.textAlign = 'center';
        vText(ctx, '沈氏合家', 466, 42, 18, 1.18);
      }
      ctx.fillStyle = 'rgba(148,32,22,0.75)'; ctx.fillRect(456, 136, 20, 20);
      ctx.fillStyle = 'rgba(244,230,204,0.9)'; ctx.font = `13px ${FONT_SONG}`; ctx.textAlign = 'center'; ctx.fillText('沈', 466, 140);
    });
  }
  // 弟弟画的全家福：泛黄折痕纸上的炭笔蜡笔画（祠堂屋檐、红灯笼、五个人，第五个脸是一团黑雾）
  function kidDrawing() {
    return textCanvas(512, 340, (ctx, w, h) => {
      ctx.drawImage(paper(41), 0, 0, w, h);
      ctx.fillStyle = 'rgba(242,232,206,0.55)'; ctx.fillRect(0, 0, w, h);
      // 折纸十字折痕
      ctx.strokeStyle = 'rgba(120,96,64,0.22)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      // 孩子歪扭画出的祠堂飞檐与两盏红灯笼
      ctx.strokeStyle = '#3b332c'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(28, 72); ctx.quadraticCurveTo(256, 26, 484, 72); ctx.stroke();
      for (const lx of [78, 434]) {
        ctx.fillStyle = 'rgba(186,48,34,0.82)'; ctx.beginPath(); ctx.ellipse(lx, 84, 14, 18, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#5a1e16'; ctx.lineWidth = 2; ctx.stroke();
      }
      // 桌面与四点小小的橘黄灯火
      ctx.strokeStyle = 'rgba(90,62,38,0.45)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(152, 102); ctx.lineTo(360, 102); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(226,136,38,0.85)';
        ctx.beginPath(); ctx.ellipse(185 + i * 48, 92, 4.5, 8, 0, 0, 7); ctx.fill();
      }

      const xs = [72, 164, 256, 348, 440], hs = [1.0, 1.05, 0.96, 0.72, 0.76];
      const coats = ['#5b4b3c', '#3c4552', '#8a3d34', '#496858', '#33302e'];
      xs.forEach((x, i) => {
        const s = hs[i], headY = 148 + (1 - s) * 62, r = 22 * s;
        // 蜡笔涂出的衣身（梯形长衫/小袄）
        ctx.fillStyle = coats[i]; ctx.globalAlpha = i === 4 ? 0.55 : 0.78;
        ctx.beginPath(); ctx.moveTo(x - 16 * s, headY + r + 2); ctx.lineTo(x + 16 * s, headY + r + 2);
        ctx.lineTo(x + 26 * s, 276); ctx.lineTo(x - 26 * s, 276); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
        // 歪扭手绘炭笔外框、手臂和双脚
        ctx.strokeStyle = '#2d2824'; ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x - 18 * s, headY + r + 18); ctx.lineTo(x - 34 * s, headY + r + 48);
        ctx.moveTo(x + 18 * s, headY + r + 18); ctx.lineTo(x + 34 * s, headY + r + 48);
        ctx.moveTo(x - 10 * s, 276); ctx.lineTo(x - 12 * s, 294);
        ctx.moveTo(x + 10 * s, 276); ctx.lineTo(x + 12 * s, 294);
        ctx.stroke();
        // 祖父手里画了一根拐杖
        if (i === 0) { ctx.strokeStyle = '#5c3c22'; ctx.beginPath(); ctx.moveTo(x - 34, headY + r + 42); ctx.lineTo(x - 38, 294); ctx.stroke(); }
        // 头部与五官
        ctx.fillStyle = '#f5ead2'; ctx.beginPath(); ctx.arc(x, headY, r, 0, 7); ctx.fill();
        ctx.strokeStyle = '#2d2824'; ctx.lineWidth = 3; ctx.stroke();
        if (i === 2) { ctx.fillStyle = '#2d2824'; ctx.beginPath(); ctx.arc(x, headY - r - 4, 8, 0, 7); ctx.fill(); } // 娘的小发髻
        if (i < 4) {
          ctx.fillStyle = '#26211e';
          ctx.beginPath(); ctx.arc(x - 7 * s, headY - 3, 2.8, 0, 7); ctx.arc(x + 7 * s, headY - 3, 2.8, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.arc(x, headY + 5, 8 * s, 0.25, 2.9); ctx.stroke();
          if (i === 0) { ctx.strokeStyle = '#777'; ctx.beginPath(); ctx.moveTo(x - 7, headY + 14); ctx.lineTo(x - 4, headY + 25); ctx.moveTo(x + 7, headY + 14); ctx.lineTo(x + 4, headY + 25); ctx.stroke(); }
        } else {
          // 第五个人：孩子用炭笔胡乱绕圈涂成一团雾，没有脸
          ctx.strokeStyle = 'rgba(24,20,18,0.82)'; ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (let a = 0; a < 26; a++) {
            const ang = a * 0.72, rad = (a / 26) * (r * 0.88);
            const px = x + Math.cos(ang) * rad, py = headY + Math.sin(ang) * rad;
            if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      });
      // 红蜡笔写的人名
      ctx.fillStyle = '#9c261a'; ctx.textAlign = 'center';
      if (isEn()) {
        ctx.font = `bold 18px ${FONT_EN}`;
        ['Grandpa', 'Dad', 'Mom', 'An', '?'].forEach((nm, i) => ctx.fillText(nm, xs[i], 324));
      } else {
        ctx.font = `bold 23px ${FONT_KAI}`;
        ['爷', '爹', '娘', '安', '？'].forEach((ch, i) => ctx.fillText(ch, xs[i], 324));
      }
    });
  }
  // 铜镜：照出的是七岁的孩子
  function mirror(child) {
    return textCanvas(256, 320, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 150); g.addColorStop(0, '#8d7a55'); g.addColorStop(1, '#3a2f1e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      if (child) { ctx.globalAlpha = 0.75; ctx.drawImage(person('child'), w / 2 - 70, 60, 140, 280); ctx.globalAlpha = 1; }
      ctx.fillStyle = 'rgba(255,240,200,0.08)'; ctx.fillRect(0, 0, w, h / 2);
    });
  }
  // 红灯笼的绸面：一圈竖骨，上下金边，前后各一个“寿”字
  function lantern() {
    return textCanvas(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5a0a06'); g.addColorStop(0.18, '#c42a14'); g.addColorStop(0.5, '#e8461c'); g.addColorStop(0.82, '#c42a14'); g.addColorStop(1, '#5a0a06');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(60,8,4,0.55)'; for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = '#d6a64a'; ctx.fillRect(0, 0, w, 10); ctx.fillRect(0, h - 10, w, 10);
      ctx.fillStyle = 'rgba(40,10,4,0.85)'; ctx.font = `bold 120px ${FONT_SONG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('寿', w * 0.25, h / 2 + 6); ctx.fillText('寿', w * 0.75, h / 2 + 6);
    });
  }
  // 中式红烛：烛身一条描金的盘龙纹和一个“寿”字
  function candleBody() {
    return textCanvas(128, 256, (ctx, w, h) => {
      ctx.drawImage(lacquer(77, [120, 14, 10], [170, 30, 20]), 0, 0, w, h);
      ctx.strokeStyle = '#d9ae55'; ctx.lineWidth = 3;
      ctx.beginPath(); for (let y = 10; y < h - 10; y += 2) { const x = w / 2 + Math.sin(y * 0.06) * 34; y === 10 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
      ctx.lineWidth = 1.5; for (let y = 20; y < h - 20; y += 22) { const x = w / 2 + Math.sin(y * 0.06) * 34; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI); ctx.stroke(); }
      ctx.fillStyle = '#e2b860'; ctx.font = `bold 44px ${FONT_SONG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('寿', w / 2, h * 0.32);
    });
  }
  function smoke() {
    return textCanvas(64, 64, (ctx, w, h) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(210,205,195,0.5)'); g.addColorStop(1, 'rgba(210,205,195,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
  }
  // 第 7 天井底：孩子画的连环画（5 格，没有字）。正式的图到位以前，用代码画的占位：泛黄旧纸、炭笔歪线、人物全是黑剪影。
  // 5 格共用同一扇窗、同一扇门；窗里的雪一格比一格厚（0 → 封窗），排对的人能自己对上。
  function comic(i) {
    return textCanvas(320, 240, (ctx, w, h) => {
      let seed = 97 + i * 31; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const ink = '#1c140d', paperC = '#e4d3ab';
      ctx.fillStyle = paperC; ctx.fillRect(0, 0, w, h);
      for (let k = 0; k < 900; k++) { ctx.fillStyle = `rgba(110,80,40,${rnd() * 0.08})`; ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3); }   // 旧纸的斑
      const g = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 210); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,25,0.35)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const line = (pts, lw = 2.2, col = ink) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], k) => { const jx = x + (rnd() - 0.5) * 2.4, jy = y + (rnd() - 0.5) * 2.4; k ? ctx.lineTo(jx, jy) : ctx.moveTo(jx, jy); }); ctx.stroke(); };
      const fill = (pts, col = ink) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([x, y], k) => { const jx = x + (rnd() - 0.5) * 1.6, jy = y + (rnd() - 0.5) * 1.6; k ? ctx.lineTo(jx, jy) : ctx.moveTo(jx, jy); }); ctx.closePath(); ctx.fill(); };
      const dot = (x, y, r, col = ink) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, r * (0.92 + rnd() * 0.16), r, 0, 0, 7); ctx.fill(); };
      const flame = (x, y, s = 1) => { dot(x, y - 5 * s, 3.2 * s, '#e07a1f'); dot(x, y - 6 * s, 1.5 * s, '#f6d36a'); };
      // 剪影人：kind = woman / old / child；pose = stand / sit / walk / reach / tiptoe
      const person = (x, y, hgt, kind, pose = 'stand', face = 1) => {
        hgt *= 1.38;   // 缩在小画框里也要看得清
        const head = kind === 'child' ? hgt * 0.17 : hgt * 0.12, top = y - hgt;
        const bend = kind === 'old' ? hgt * 0.18 * face : 0;
        dot(x + bend, top + head, head);
        if (kind === 'woman') dot(x + bend - face * head * 0.7, top + head * 0.7, head * 0.55);            // 发髻
        const sh = top + head * 2.1, hip = y - hgt * (pose === 'sit' ? 0.22 : 0.42);
        if (kind === 'woman') fill([[x + bend - hgt * 0.07, sh], [x + bend + hgt * 0.07, sh], [x + hgt * 0.17, pose === 'sit' ? hip + 4 : y], [x - hgt * 0.17, pose === 'sit' ? hip + 4 : y]]);
        else fill([[x + bend - hgt * 0.08, sh], [x + bend + hgt * 0.08, sh], [x + hgt * 0.07, hip], [x - hgt * 0.07, hip]]);
        if (kind !== 'woman' || pose === 'walk') {
          if (pose === 'sit') { line([[x - 2, hip], [x + face * hgt * 0.22, hip], [x + face * hgt * 0.22, y]], hgt * 0.06); }
          else if (pose === 'walk') { line([[x, hip], [x - hgt * 0.12, y]], hgt * 0.06); line([[x, hip], [x + hgt * 0.12, y]], hgt * 0.06); }
          else if (pose === 'tiptoe') { line([[x - 2, hip], [x - 3, y - 4], [x - 1, y]], hgt * 0.06); line([[x + 2, hip], [x + 4, y - 4], [x + 5, y]], hgt * 0.06); }
          else { line([[x - 2, hip], [x - 3, y]], hgt * 0.06); line([[x + 2, hip], [x + 3, y]], hgt * 0.06); }
        }
        const arm = pose === 'reach' || pose === 'tiptoe' ? [[x + bend, sh + 3], [x + face * hgt * 0.2, sh - hgt * 0.12]] : [[x + bend, sh + 3], [x + face * hgt * 0.12, hip - 2]];
        line(arm, hgt * 0.05);
        if (kind === 'old') line([[x + face * hgt * 0.2, hip - 4], [x + face * hgt * 0.24, y]], 2);                // 拐杖
      };
      const lamps = (x, y, n = 4) => { for (let k = 0; k < n; k++) { line([[x + k * 20 - 6, y], [x + k * 20 + 6, y]], 4); flame(x + k * 20, y - 1, 1.5); } line([[x - 14, y + 5], [x + (n - 1) * 20 + 14, y + 5]], 3); };
      // 窗（左上）和门（右边）：5 格都有，雪一格比一格厚
      const snowLv = [0, 0.12, 0.42, 0.68, 1][i];
      line([[22, 30], [96, 30], [96, 98], [22, 98], [22, 30]], 2.4); line([[59, 30], [59, 98]], 1.6); line([[22, 64], [96, 64]], 1.6);
      if (snowLv > 0) fill([[23, 97], [95, 97], [95, 97 - 66 * snowLv + 6], [70, 97 - 66 * snowLv], [45, 97 - 66 * snowLv + 5], [23, 97 - 66 * snowLv]], '#f4f1e8');
      if (i === 1) for (let k = 0; k < 14; k++) dot(28 + rnd() * 62, 36 + rnd() * 54, 1.4, '#f4f1e8');
      const doorOpen = i === 1;
      line([[238, 222], [238, 58], [300, 58], [300, 222]], 2.6);
      if (doorOpen) { fill([[240, 60], [298, 60], [298, 221], [240, 221]], '#2a2f3a'); for (let k = 0; k < 16; k++) dot(244 + rnd() * 50, 66 + rnd() * 150, 1.3, '#f4f1e8'); line([[240, 60], [226, 70], [226, 214], [240, 221]], 2); }
      else { line([[269, 60], [269, 221]], 1.6); if (i >= 2) fill([[240, 221], [298, 221], [298, 221 - 70 * snowLv], [270, 221 - 62 * snowLv], [240, 221 - 74 * snowLv]], '#f4f1e8'); }
      line([[8, 224], [312, 224]], 2.2);                                                                                       // 地面
      if (i === 0) {        // 1 病发：孩子躺着发烧，额头湿布、床边药碗，女人守着，供桌四盏灯亮着
        fill([[40, 214], [150, 214], [152, 222], [38, 222]], '#7d6448');
        dot(56, 200, 13); fill([[68, 192], [146, 188], [148, 214], [68, 214]]); fill([[44, 190], [66, 187], [66, 193], [44, 196]], '#f4f1e8');
        line([[158, 220], [176, 220]], 4); dot(167, 214, 7, '#5a3e22');
        person(196, 222, 66, 'woman', 'sit', -1); lamps(118, 128);
      } else if (i === 1) {   // 2 求医：门开着，女人提着小灯笼背身走进雪夜，孩子在门里抬手望着
        person(270, 214, 70, 'woman', 'walk', 1); dot(296, 150, 6, '#e07a1f');
        person(176, 222, 46, 'child', 'reach', 1); lamps(70, 146);
      } else if (i === 2) {   // 3 久等：门关着，雪过了门槛，孩子一个人蜷坐在四盏灯前，桌上一只空碗
        lamps(120, 150); line([[190, 150], [200, 150]], 3); line([[190, 146], [200, 146]], 1);
        person(150, 222, 44, 'child', 'sit', 1);
      } else if (i === 3) {   // 4 留火：雪埋了半扇窗，空铺盖旁的暗处，老人佝着背点起一点小小的孤灯，孩子站在微光边
        fill([[30, 214], [120, 214], [122, 222], [28, 222]], '#7d6448');
        person(150, 222, 76, 'old', 'reach', 1); flame(196, 190, 1.8); line([[188, 192], [204, 192]], 4);
        const gl = ctx.createRadialGradient(190, 188, 2, 190, 188, 40); gl.addColorStop(0, 'rgba(240,170,60,0.35)'); gl.addColorStop(1, 'rgba(240,170,60,0)'); ctx.fillStyle = gl; ctx.fillRect(140, 140, 100, 90);
        person(222, 222, 42, 'child', 'stand', -1);
      } else {                // 5 写规矩：门被雪封死，背景里那点第五盏小灯亮着，孩子踮着脚在门边木板上写字
        flame(66, 160, 1.8); line([[58, 162], [74, 162]], 4);
        line([[176, 92], [226, 92], [226, 150], [176, 150], [176, 92]], 2.4);
        for (let k = 0; k < 4; k++) line([[184 + k * 11, 100], [183 + k * 11, 142]], 1.2, 'rgba(28,20,13,0.7)');
        person(160, 222, 46, 'child', 'tiptoe', 1);
      }
    });
  }
  function note() { return textCanvas(64, 48, (ctx, w, h) => { ctx.drawImage(paper(5), 0, 0, w, h); ctx.fillStyle = 'rgba(30,20,10,0.55)'; for (let i = 0; i < 4; i++) ctx.fillRect(10 + i * 12, 8, 3, 30); }); }
  function snow() { const w = 256; const n = fbm(w, w, 7, 32, 4); return paint(w, w, (x, y, i) => { const v = 225 + n[i] * 30; return [v, v, v + 4, 255]; }); }

  return { stone, wood, plaster, lacquer, paper, cloth, tiles, plaque, ruleBoard, rule2Rect, ruleTornTex, ruleStripTex, nameTag, couplet, bookCover, offerListTex,
    silhouette, lattice, inkScreen, mountains, flame, glowDot, person, tablet, portrait, kidDrawing, mirror, note, snow, comic, lantern, candleBody, smoke,
    RULES, FONT_KAI, FONT_SONG };
})();
