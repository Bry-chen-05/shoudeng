// 界面：字幕、旁白、提示、目标、面板、淡入淡出、日期卡。
window.G = window.G || {};
G.UI = (function () {
  const $ = id => document.getElementById(id);
  let queue = [], speaking = false, panelOpen = false, onPanelClose = null;
  let saySeq = 0, sayT1 = null, sayT2 = null, current = null;
  let batchOpen = false, silentFlush = false;

  function flushPendingCallbacks(items) {
    if (!items.length) return;
    const prev = silentFlush;
    silentFlush = true;
    try {
      for (const it of items) {
        if (it && typeof it.cb === 'function') {
          try { it.cb(); } catch (e) { console.error('dialogue cb error', e); }
        }
      }
    } finally {
      silentFlush = prev;
    }
  }

  function interruptCurrent(runCbs) {
    const dropped = [];
    if (current) dropped.push(current);
    if (queue.length) dropped.push(...queue);
    saySeq++; queue = []; speaking = false; current = null;
    if (sayT1) { clearTimeout(sayT1); sayT1 = null; }
    if (sayT2) { clearTimeout(sayT2); sayT2 = null; }
    if (G.Audio && G.Audio.stopVoice) G.Audio.stopVoice();
    const el = $('subtitle'); if (el) el.classList.remove('show');
    if (runCbs && dropped.length) flushPendingCallbacks(dropped);
  }

  async function runQueue() {
    if (speaking || !queue.length) return;
    speaking = true; const mySeq = ++saySeq;
    const item = queue.shift(); current = item; const { who, text, dur, cb } = item;
    const el = $("subtitle");
    const tr = s => (G.I18N ? G.I18N.t(s) : s);
    el.innerHTML = who ? `<span class="who">${tr(who)}</span>${tr(text)}` : `<span class="narr">${tr(text)}</span>`;
    el.classList.add("show");
    // 字幕迅速浮出后立即开口念，念完收起并停止
    await new Promise(r => setTimeout(r, 120 / (G.SPEED || 1)));
    if (mySeq !== saySeq) return;
    let vd = 0; try { vd = G.Audio && G.Audio.voice ? await G.Audio.voice(text, who) : 0; } catch (e) {}
    if (mySeq !== saySeq) return;
    sayT1 = setTimeout(() => {
      if (mySeq !== saySeq) return;
      el.classList.remove('show');
      sayT2 = setTimeout(() => {
        if (mySeq !== saySeq) return;
        speaking = false; current = null;
        if (cb) cb();
        runQueue();
      }, 320 / (G.SPEED || 1));
    }, (vd ? vd + 450 : (dur || Math.max(2400, text.length * 185))) / (G.SPEED || 1));
  }

  // 新触发的对话立即打断上一条并播完即停；同一次互动内连续发出的多句按顺序播完一次即停
  function add(item) {
    if (silentFlush) return;
    if (!batchOpen) {
      // 如果点的还是正在播的那同一句，不重复从头结巴重播
      if (current && current.text === item.text && !queue.length) return;
      batchOpen = true;
      Promise.resolve().then(() => { batchOpen = false; });
      if (speaking || queue.length) interruptCurrent(true);
    } else {
      if ((current && current.text === item.text) || queue.some(q => q.text === item.text)) return;
    }
    queue.push(item);
    runQueue();
  }
  return {
    say(who, text, dur, cb) { add({ who, text, dur, cb }); },
    narr(text, dur, cb) { add({ who: null, text, dur, cb }); },
    clearSay(runCbs) { interruptCurrent(!!runCbs); },   // runCbs：被打断的台词后面挂着的事（记线索、推进步骤）照样悄悄做完
    toast(text) {
      const el = $('toast'); el.innerHTML = G.I18N ? G.I18N.html(text) : text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    },
    // 静音的小提示，写在左上角目标下面（不配音）
    tip(text, who) {
      const el = $('objTip'); if (!el) return;
      if (!text) { el.classList.remove('show'); return; }
      const tr = s => (G.I18N ? G.I18N.t(s) : s);
      const whoClean = who ? who.replace(/[：:]$/, '') : '';
      const whoDisp = whoClean ? (tr(whoClean) + (G.I18N && G.I18N.isEn ? ': ' : '：')) : '';
      el.innerHTML = (whoDisp ? `<span class="who">${whoDisp}</span>` : '') + tr(text);
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    },
    objective(text) {
      const el = $('objective'); $('objText').textContent = G.I18N ? G.I18N.t(text) : text; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    },
    prompt(text) { const el = $('prompt'); if (text) { el.innerHTML = G.I18N ? G.I18N.html(text) : text; el.classList.add('show'); } else el.classList.remove('show'); },
    openPanel(html, cls, onClose) {
      $('panelBody').innerHTML = G.I18N ? G.I18N.html(html) : html; $('panel').className = 'panel ' + (cls || ''); panelOpen = true; onPanelClose = onClose || null;
      if (document.pointerLockElement) document.exitPointerLock();
      $('crosshair').style.opacity = 0; G.UI.prompt(null);
    },
    closePanel() {
      if (!panelOpen) return; panelOpen = false; $('panel').className = 'panel hidden'; $('panelBody').innerHTML = ''; $('crosshair').style.opacity = 1;
      const cb = onPanelClose; onPanelClose = null; if (cb) cb();
    },
    get panelOpen() { return panelOpen; },
    get idle() { return !speaking && !queue.length; },
    fade(to, ms = 1200) { ms = ms / (G.SPEED || 1);
      const el = $('fade'); el.style.transition = `opacity ${ms}ms ease`; el.style.opacity = to;
      return new Promise(r => setTimeout(r, ms));
    },
    async daycard(title, sub, ms = 2600) { ms = ms / (G.SPEED || 1);
      const tr = s => (G.I18N ? G.I18N.t(s) : s);
      let T = tr(title); const en = G.I18N && G.I18N.isEn;
      if (en) { const m = /^Day (\d+)\b/.exec(T); if (m) T = 'DAY ' + m[1]; }   // 英文章节卡只留“DAY 3”，去掉“21st of 12th Month”这种直译
      const el = $('daycard'); el.innerHTML = `<div class="t">${T}</div><div class="s">${sub ? tr(sub) : ''}</div>`;
      el.classList.add('show'); await new Promise(r => setTimeout(r, ms)); el.classList.remove('show');
      await new Promise(r => setTimeout(r, 900 / (G.SPEED || 1)));
    },
  };
})();
