#!/bin/bash
# 打 Windows 安装包：把 dist/寿灯.html 放进 Electron 外壳，用 electron-builder 生成 NSIS 安装程序。
# 用法：NODE_BIN=/path/to/node/bin BUILD_DIR=/tmp/xxx windows/build_win.sh
set -e
cd "$(dirname "$0")"; SRC=$(pwd)
B=${BUILD_DIR:-/tmp/shoudeng-win}; export PATH="$NODE_BIN:$PATH"
mkdir -p "$B/game"; cp main.js package.json set_icon.js icon.png icon.ico "$B/"; cp ../dist/寿灯.html "$B/game/index.html"
cd "$B"
[ -d node_modules/resedit ] || npm install --no-audit --no-fund --save-dev electron@33 electron-builder@25 resedit@1
rm -rf out; npx electron-builder --win --x64     # 先清掉上次的产物，免得把旧版本一起拷过去
mkdir -p "$SRC/../发布"; cp out/*.exe "$SRC/../发布/"
ls -la "$SRC/../发布/"
