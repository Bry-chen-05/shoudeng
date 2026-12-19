#!/bin/bash
# 把 Blender 渲出来的家人剪影（assets/shadows/*.png）转成 js/shadows.js，双击 html 也能用
cd "$(dirname "$0")/.."
{
  echo "// 由 tools/embed_shadows.sh 生成，不要手改。剪影来自 blender/build_shadows.py。"
  echo "window.G = window.G || {}; G.SHADOWS = {"
  for f in assets/shadows/*.png; do n=$(basename "$f" .png); printf '  "%s": "data:image/png;base64,' "$n"; base64 -i "$f" | tr -d '\n'; echo '",'; done
  echo "};"
} > js/shadows.js
ls -la js/shadows.js | awk '{print $5}'
