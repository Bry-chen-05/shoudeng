#!/bin/bash
# 把封面图（无字版）做成标题页背景：js/cover.js
cd "$(dirname "$0")/.."
IMG=${1:-设计/封面/标题页背景.jpg}
{ printf "// 标题页背景：Blender 渲的封面（点着的蜡烛，影子里只剩空烛台）。由 tools/embed_cover.sh 生成\n(function () { var t = document.getElementById('title'); if (!t) return;\n  t.style.background = \"#000 url('data:image/jpeg;base64,"; base64 -i "$IMG" | tr -d '\n'; printf "') 38%% 50%% / cover no-repeat\"; t.classList.add('hasCover'); })();\n"; } > js/cover.js
ls -la js/cover.js | awk '{print $5, $9}'
