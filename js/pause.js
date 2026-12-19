// 游戏时间：暂停时整个游戏停住，快进时整段剧情加速。
// 必须在所有脚本之前载入。做法：
//   · performance.now() 返回“游戏时间”（暂停期间不走）——渲染时钟、过场、动画都用它；
//   · setTimeout 换成可暂停的版本：暂停时挂起，继续时按剩下的时间接着走；
//   · 快进（按住 Tab 跳过剧情）时，把所有还没到点的计时一起压短，剧情按原来的顺序很快走完。
window.G = window.G || {};
G.Pause = (function () {
  const nativeNow = performance.now.bind(performance);
  const nST = window.setTimeout.bind(window), nCT = window.clearTimeout.bind(window);
  let paused = false, pauseStart = 0, pausedTotal = 0, seq = 1;
  const timers = new Map();

  const gameNow = () => (paused ? pauseStart : nativeNow()) - pausedTotal;
  performance.now = gameNow;

  function arm(id, t, ms) {
    t.due = gameNow() + ms;
    t.h = nST(() => { timers.delete(id); t.fn.apply(window, t.args); }, ms);
  }
  window.setTimeout = function (fn, ms, ...args) {
    if (typeof fn !== 'function') return nST(fn, ms, ...args);
    const id = 'g' + (seq++), t = { fn, args, h: null, due: 0 };
    timers.set(id, t);
    const d = Math.max(0, +ms || 0);
    if (paused) t.due = gameNow() + d; else arm(id, t, d);
    return id;
  };
  window.clearTimeout = function (id) {
    const t = timers.get(id);
    if (t) { if (t.h) nCT(t.h); timers.delete(id); } else nCT(id);
  };

  return {
    get paused() { return paused; },
    realNow: nativeNow,
    realTimeout: nST,
    pause() {
      if (paused) return; paused = true; pauseStart = nativeNow();
      for (const t of timers.values()) { if (t.h) nCT(t.h); t.h = null; }
    },
    resume() {
      if (!paused) return;
      pausedTotal += nativeNow() - pauseStart; paused = false;
      for (const [id, t] of timers) arm(id, t, Math.max(0, t.due - gameNow()));
    },
    // 快进：所有还没到点的计时，剩下的时间压成 1/k
    hurry(k) {
      if (paused) return;
      for (const [id, t] of timers) {
        const rem = t.due - gameNow(); if (rem <= 30) continue;
        nCT(t.h); arm(id, t, rem / k);
      }
    },
  };
})();
