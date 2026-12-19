#!/bin/bash
# 录通关演示视频：开一个临时 Chrome（独立配置，不影响日常使用的 Chrome），
# 游戏以 #demo-record 自动通关并录下自己的画面和声音，完成后视频放进 video/ 文件夹。
cd "$(dirname "$0")"
./build.sh >/dev/null
PROFILE="$(mktemp -d /tmp/shoudeng-rec.XXXX)"
DL="$PROFILE/downloads"; mkdir -p "$DL" video
# 让临时 Chrome 把下载直接存到 $DL，不弹对话框
mkdir -p "$PROFILE/Default"
cat > "$PROFILE/Default/Preferences" <<JSON
{"download":{"default_directory":"$DL","prompt_for_download":false},"profile":{"exit_type":"Normal"}}
JSON
URL="file://$(perl -MURI::Escape -e 'print uri_escape($ARGV[0], "^A-Za-z0-9\-\._~/")' "$PWD/dist/寿灯.html" 2>/dev/null || python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$PWD/dist/寿灯.html")#demo-record"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --user-data-dir="$PROFILE" --remote-debugging-port=9333 --remote-allow-origins='*' \
  --disable-web-security --autoplay-policy=no-user-gesture-required \
  --no-first-run --no-default-browser-check --disable-features=Translate,DownloadBubble \
  --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
  --window-size=1440,900 --window-position=40,40 --new-window "$URL" >/dev/null 2>&1 &
CPID=$!
echo "Chrome 已启动（pid $CPID），开始自动通关……"
for i in $(seq 1 3600); do
  sleep 1
  T=$(curl -s http://127.0.0.1:9333/json 2>/dev/null | grep -o '"title": *"REC-[^"]*"' | head -1)
  if [ -n "$T" ]; then echo "$T"; break; fi
done
sleep 3
F=$(ls -t "$DL"/shoudeng-room1-demo.* 2>/dev/null | head -1)
kill $CPID 2>/dev/null; sleep 1; rm -rf "$PROFILE/Default/Cache" 2>/dev/null
if [ -n "$F" ]; then
  EXT="${F##*.}"; OUT="video/第一间-通关演示.$EXT"; mv "$F" "$OUT"; echo "视频：$OUT"; ls -la "$OUT"
else
  echo "没有拿到视频文件"; exit 1
fi
rm -rf "$PROFILE"
