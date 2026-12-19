#!/bin/bash
# 把配音和配乐转成 js（base64），这样双击 html 也能播放（file:// 不能读取外部文件）
cd "$(dirname "$0")/.."
{
  echo "// 由 tools/embed_audio.sh 生成，不要手改。"
  echo "window.G = window.G || {}; G.VOICES = {"
  while IFS=$'\t' read -r i role text; do
    [ -f "assets/voice/$i.m4a" ] || continue
    key=$(printf '%s' "$text" | perl -CS -pe 's/<br>/，/g; s/<[^>]+>//g; s/\s+//g; s/\\/\\\\/g; s/"/\\"/g')
    printf '  "%s": ["%s", "' "$key" "$role"; base64 -i "assets/voice/$i.m4a" | tr -d '\n'; echo '"],'
  done < assets/voice/lines.tsv
  echo "};"
  printf 'G.MUSIC = { day: "'; base64 -i assets/audio/music_day.m4a | tr -d '\n'; echo '" };'
} > js/voices.js
ls -la js/voices.js
