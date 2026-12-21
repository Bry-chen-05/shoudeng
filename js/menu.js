// 暂停菜单（空格 / Esc）、音量设置、按住 Tab 跳过剧情。
window.G = window.G || {};
G.Menu = (function () {
  const $ = id => document.getElementById(id);
  const el = $('pause'), ring = $('skipRing');
  let open = false;
  const started = () => $('title').classList.contains('gone');
  const story = () => G.Main && G.Main.story;

  // ---------- 暂停 ----------
  function page(name) { el.querySelectorAll('.page').forEach(p => p.classList.toggle('hidden', !p.classList.contains(name))); }
  function openMenu() {
    if (open || !started()) return;
    open = true; cancelHold();
    G.Pause.pause(); G.Audio.pause(true);
    if (document.pointerLockElement) document.exitPointerLock();
    page('main'); syncSliders(); el.classList.remove('hidden');
  }
  function closeMenu(relock = true) {
    if (!open) return;
    open = false; el.classList.add('hidden');
    G.Pause.resume(); G.Audio.pause(false);
    if (G.Main && G.Main.coolClick) G.Main.coolClick(300);
    if (relock && G.Main && !G.UI.panelOpen) G.Main.relock();
  }
  el.addEventListener('click', e => {
    const dayBtn = e.target.closest('button[data-day]');
    if (dayBtn) {
      closeMenu(false);
      if (story() && story().jumpToDay) story().jumpToDay(+dayBtn.dataset.day);
      return;
    }
    const a = e.target.closest('button[data-a]'); if (!a) return;
    const act = a.dataset.a;
    if (act === 'resume') closeMenu();
    else if (act === 'restartDay') { closeMenu(false); if (story() && story().restartDay) story().restartDay(); }
    else if (act === 'chapters') page('chapters');
    else if (act === 'lang') { if (G.I18N) G.I18N.toggle(); }
    else if (act === 'settings') { syncSliders(); page('settings'); }
    else if (act === 'quality') { if (G.setQuality) G.setQuality(G.getQuality() === 'low' ? 'high' : 'low', true); }
    else if (act === 'keys') page('keys');
    else if (act === 'back') page('main');
    else if (act === 'quit') {
      window.close();   // 桌面版会直接关掉窗口
      G.Pause.realTimeout(() => { el.querySelector('.s').textContent = G.I18N ? G.I18N.t('在浏览器里玩时，直接关掉这个标签页就行') : '在浏览器里玩时，直接关掉这个标签页就行'; }, 300);
    }
  });

  // ---------- 音量 ----------
  const lastOn = {};
  function syncSliders() {
    const v = G.Audio.volume;
    el.querySelectorAll('.row').forEach(r => {
      const k = r.dataset.k, n = Math.round(v[k] * 100);
      r.querySelector('input').value = n; r.querySelector('.val').textContent = n;
      const m = r.querySelector('.mute'); m.classList.toggle('on', n === 0); m.textContent = G.I18N ? G.I18N.t(n === 0 ? '已关' : '关') : (n === 0 ? '已关' : '关');
    });
  }
  el.querySelectorAll('.row').forEach(r => {
    const k = r.dataset.k, inp = r.querySelector('input');
    inp.addEventListener('input', () => { G.Audio.setVolume(k, inp.value / 100); syncSliders(); });
    r.querySelector('.mute').addEventListener('click', () => {
      const cur = G.Audio.volume[k];
      if (cur > 0) { lastOn[k] = cur; G.Audio.setVolume(k, 0); } else G.Audio.setVolume(k, lastOn[k] || 1);
      syncSliders();
    });
  });

  // ---------- 键盘：空格暂停，Esc 也能关菜单；菜单开着时别的键都不响应 ----------
  addEventListener('keydown', e => {
    if (e.code === 'Space') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat || !started() || document.body.classList.contains('demo')) return;
      open ? closeMenu() : openMenu();
      return;
    }
    if (!open) return;
    if (e.code === 'Escape') { e.preventDefault(); closeMenu(); }
    if (e.code !== 'F11') e.stopImmediatePropagation();   // 暂停时不走路、不互动、不开笔记本
  }, true);

  // ---------- 按住 Tab 两秒：跳过剧情 ----------
  const HOLD = 2000;
  let holdStart = 0, raf = 0, ff = false;
  const skippable = () => G.cineActive || !G.UI.idle || (story() && (story().hiding || story().locked));
  function cancelHold() { holdStart = 0; cancelAnimationFrame(raf); ring.classList.remove('show'); ring.style.setProperty('--p', 0); }
  function tick() {
    if (!holdStart) return;
    const k = Math.min(1, (G.Pause.realNow() - holdStart) / HOLD); ring.style.setProperty('--p', k);
    if (k >= 1) { cancelHold(); skip(); return; }
    raf = requestAnimationFrame(tick);
  }
  addEventListener('keydown', e => {
    if (e.code !== 'Tab') return;
    e.preventDefault();
    if (e.repeat || open || holdStart || ff || !started() || !skippable()) return;
    holdStart = G.Pause.realNow(); ring.classList.add('show'); tick();
  }, true);
  addEventListener('keyup', e => { if (e.code === 'Tab') cancelHold(); }, true);
  addEventListener('blur', cancelHold);

  async function skip() {
    // 片头、片尾的 CG：直接跳到结束
    if (G.cineActive && G.Cine && G.Cine.skip) { G.Cine.skip(); return; }
    // 对话、子时的戏、睡觉起床：整段快进（顺序不变，该给的线索照样给），念白先停
    ff = true; const prev = G.SPEED || 1;
    G.skipFast = true; G.SPEED = 30; G.Audio.stopVoice && G.Audio.stopVoice(); document.body.classList.add('skipping');
    const t0 = G.Pause.realNow(); let calm = 0;
    while (G.Pause.realNow() - t0 < 90000) {
      if (!G.Pause.paused) G.Pause.hurry(30);
      await new Promise(r => G.Pause.realTimeout(r, 100));
      if (G.cineActive) break;                      // 快进途中进了片尾 CG：CG 照常放（要跳再按一次）
      const busy = !G.UI.idle || (story() && (story().hiding || story().locked));
      calm = busy ? 0 : calm + 1;
      if (calm >= 4) break;
    }
    G.SPEED = prev; G.skipFast = false; ff = false; document.body.classList.remove('skipping');
  }

  return { open: openMenu, close: closeMenu, get isOpen() { return open; }, skip };
})();
