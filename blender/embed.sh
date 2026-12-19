#!/bin/bash
# 把 assets/*.glb 转成 js/assets.js（base64），这样双击 html 也能载入模型（file:// 不能 fetch）。
cd "$(dirname "$0")/.."
{
  echo "// 由 blender/embed.sh 生成，不要手改。模型来自 blender/build_assets.py。"
  echo "window.G = window.G || {}; G.ASSETS = {"
  for f in assets/*.glb; do n=$(basename "$f" .glb); printf '  "%s": "' "$n"; base64 -i "$f" | tr -d '\n'; echo '",'; done
  echo "};"
} > js/assets.js
ls -la js/assets.js
