#!/bin/bash
# 把配音和配乐转成 js（base64），这样双击 html 也能播放（file:// 不能读取外部文件）
# 同句多角色（如 351/352 祖父 vs 母亲）额外写入 "role|key"，由 audio.js 优先按角色匹配，彻底避免串音。
cd "$(dirname "$0")/.."
python3 - <<'PY'
import base64, pathlib, re

root = pathlib.Path(".")
lines = (root / "assets/voice/lines.tsv").read_text(encoding="utf-8").splitlines()
seen_keys = {}
out = [
    "// 由 tools/embed_audio.sh 生成，不要手改。",
    "window.G = window.G || {}; G.VOICES = {",
]

def norm(t):
    t = re.sub(r"<br>", "，", t)
    t = re.sub(r"<[^>]+>", "", t)
    return re.sub(r"\s+", "", t)

def esc(s):
    return s.replace("\\", "\\\\").replace('"', '\\"')

for raw in lines:
    if not raw.strip():
        continue
    i_s, role, text = raw.split("\t", 2)
    m4a = root / "assets/voice" / f"{i_s}.m4a"
    if not m4a.exists():
        continue
    key = norm(text)
    b64 = base64.b64encode(m4a.read_bytes()).decode("ascii")
    if key in seen_keys and seen_keys[key] != role:
        emit_key = f"{role}|{key}"
    else:
        seen_keys[key] = role
        emit_key = key
    out.append(f'  "{esc(emit_key)}": ["{role}", "{b64}"],')

out.append("};")
(root / "js/voices.js").write_text("\n".join(out) + "\n", encoding="utf-8")
# 背景音乐单独放进 js/music.js：itch 网页版按语言只下载一份配音，音乐不能跟着中文配音走（3.6.0～3.7.1 英文 itch 版因此没有音乐）
music_b64 = base64.b64encode((root / "assets/audio/music_day.m4a").read_bytes()).decode("ascii")
(root / "js/music.js").write_text("// 由 tools/embed_audio.sh 生成，不要手改。背景音乐（两种语言共用）。\nwindow.G = window.G || {};\n" + f'G.MUSIC = {{ day: "{music_b64}" }};\n', encoding="utf-8")
PY
ls -la js/voices.js
