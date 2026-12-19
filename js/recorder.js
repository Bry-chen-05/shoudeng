// 录像：网址为 #demo-record 时启用。只在专门的录像用 Chrome 里有效
// （需带 --remote-debugging-port=9333 --remote-allow-origins=* --disable-web-security 启动，见 record.sh）。
// 页面通过 Chrome 调试接口录下自己的画面（含字幕和面板），再混入游戏声音，结束后自动下载为 mp4。
(function () {
  if (!location.hash.includes('record')) return;
  G.recReady = new Promise(async (resolve) => {
    try {
      G.Audio.init();
      const list = await (await fetch('http://127.0.0.1:9333/json')).json();
      const here = location.href.split('#')[0];
      const me = list.find(t => t.type === 'page' && t.url.split('#')[0] === here);
      const ws = new WebSocket(me.webSocketDebuggerUrl);
      let id = 0; const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++id, method, params }));
      const cv = document.createElement('canvas'), cx = cv.getContext('2d');
      let rec = null; const chunks = [];
      function start() {
        const stream = cv.captureStream(30);
        const audio = G.Audio.stream && G.Audio.stream();
        if (audio) audio.getAudioTracks().forEach(t => stream.addTrack(t));
        const mime = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus']
          .find(t => MediaRecorder.isTypeSupported(t));
        rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4.5e6 });
        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        rec.start(1000); resolve(true);
      }
      ws.onmessage = async (ev) => {
        const m = JSON.parse(ev.data);
        if (m.method !== 'Page.screencastFrame') return;
        send('Page.screencastFrameAck', { sessionId: m.params.sessionId });
        const bmp = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + m.params.data)).blob());
        if (!rec) { cv.width = bmp.width & ~1; cv.height = bmp.height & ~1; start(); }
        cx.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
      };
      ws.onopen = () => send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1200, everyNthFrame: 1 });
      ws.onerror = () => { document.title = 'REC-ERR ws'; resolve(false); };
      G.recStop = () => new Promise(r => {
        send('Page.stopScreencast');
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
          a.download = 'shoudeng-room1-demo.' + (rec.mimeType.includes('mp4') ? 'mp4' : 'webm');
          document.body.appendChild(a); a.click();
          setTimeout(() => { document.title = 'REC-DONE done=' + G.Main.story.S.done + ' clues=' + Object.keys(G.Main.story.S.clues).length + ' ' + rec.mimeType; r(); }, 1500);
        };
        rec.stop();
      });
    } catch (e) { document.title = 'REC-ERR ' + e; resolve(false); }
  });
})();
