#!/bin/bash
# 把英文配音转成 js/voices_en.js（base64），键名与中文 voices.js 完全一致（支持 role|key 防串音）
cd "$(dirname "$0")/.."
python3 - <<'PY'
import base64, pathlib, re

root = pathlib.Path(".")
lines = (root / "assets/voice/lines.tsv").read_text(encoding="utf-8").splitlines()
seen_keys = {}
out = [
    "// 由 tools/embed_audio_en.sh 生成，不要手改。",
    "window.G = window.G || {}; G.VOICES_EN = {",
]

def norm(t):
    t = re.sub(r"<br>", "，", t)
    t = re.sub(r"<[^>]+>", "", t)
    return re.sub(r"\s+", "", t)

def esc(s):
    return s.replace("\\", "\\\\").replace('"', '\\"')

count = 0
for raw in lines:
    if not raw.strip():
        continue
    i_s, role, text = raw.split("\t", 2)
    m4a = root / "assets/voice_en" / f"{i_s}.m4a"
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
    count += 1

out.append("};")
(root / "js/voices_en.js").write_text("\n".join(out) + "\n", encoding="utf-8")
print(f"Embedded {count} English voice tracks into js/voices_en.js")
PY
ls -lh js/voices_en.js
