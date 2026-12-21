#!/bin/bash
# 把第 7 天井底连环画的 5 张正式图（assets/comic/1~5.webp 或 .jpg）嵌进 js/comic.js。
# 没有图时 js/comic.js 里是 null，游戏用 textures.js 里代码画的占位图。
cd "$(dirname "$0")/.."
python3 - <<'PY'
import base64, pathlib
root = pathlib.Path("."); out = []
for i in range(1, 6):
    f = next((root / "assets/comic" / f"{i}.{ext}" for ext in ("webp", "jpg", "jpeg", "png") if (root / "assets/comic" / f"{i}.{ext}").exists()), None)
    if not f: out = None; break
    mime = {"webp": "image/webp", "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png"}[f.suffix[1:]]
    out.append(f"data:{mime};base64," + base64.b64encode(f.read_bytes()).decode())
js = "// 由 tools/embed_comic.sh 生成，不要手改。第 7 天井底连环画的 5 张正式图；null 表示还没有正式图，用代码画的占位。\nwindow.G = window.G || {}; G.COMIC_IMG = "
js += ("[\n" + ",\n".join(f'  "{u}"' for u in out) + "\n];\n") if out else "null;\n"
(root / "js/comic.js").write_text(js, encoding="utf-8")
print("js/comic.js:", "5 张正式图" if out else "占位（assets/comic/ 里 1~5 张不全）")
PY
