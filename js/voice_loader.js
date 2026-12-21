// 只用于 itch.io 网页版：配音不内联进页面，按当前语言再下载那一份（英文约 6 MB，中文约 19 MB）。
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
