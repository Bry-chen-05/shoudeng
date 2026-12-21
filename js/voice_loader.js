// 只用于 itch.io 网页版：模型（assets.js）、音乐（music.js）和配音不内联进页面，标题页先出来，这些在后台下载；
// 配音按当前语言只下载那一份（英文约 6 MB，中文约 15 MB）。点“进入祠堂”/章节时先等这些下完再开场（main.js 调 G.waitLoads）。
// 离线单文件版（dist/寿灯.html）不用这个文件，两份配音照旧全部内联。
window.G = window.G || {};
(function () {
  const FILES = { zh: 'voices_zh.js', en: 'voices_en.js' };
  const loading = {};
  function badge(k, done) {
    let el = document.getElementById('voiceLoad');
    const box = document.querySelector('#title .inner');
    if (!el && box) { el = document.createElement('div'); el.id = 'voiceLoad'; box.appendChild(el); }
    if (!el) return;
    if (done) { el.classList.add('done'); return; }
    el.classList.remove('done');
    el.textContent = k === 'en' ? 'Loading voice acting…' : '正在载入配音……';
  }
  const scriptOnce = {};
  const loadScript = src => scriptOnce[src] || (scriptOnce[src] = new Promise(res => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = () => res(true); s.onerror = () => { console.warn('没下载下来：' + src); res(false); };
    document.head.appendChild(s);
  }));
  G.assetsReady = loadScript('assets.js');
  G.musicReady = loadScript('music.js');
  // 开场前要等的：模型、音乐、当前语言的配音
  G.waitLoads = () => Promise.all([G.assetsReady, G.musicReady, G.loadVoices(G.I18N ? G.I18N.lang : 'en')]);
  G.loadVoices = function (lang) {
    const k = lang === 'en' ? 'en' : 'zh';
    if (k === 'en' ? G.VOICES_EN : G.VOICES) return Promise.resolve();
    if (loading[k]) return loading[k];
    badge(k, false);
    return (loading[k] = new Promise(res => {
      const s = document.createElement('script'); s.src = FILES[k]; s.async = true;
      s.onload = () => { badge(k, true); res(); };
      s.onerror = () => { console.warn('配音包没下载下来：' + FILES[k]); badge(k, true); delete loading[k]; res(); };
      document.head.appendChild(s);
    }));
  };
})();
