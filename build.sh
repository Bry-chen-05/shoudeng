#!/bin/bash
# 把 index.html 里引用的 css 和 js 全部内联，生成一个可以单独发给别人的 HTML 文件。
# 另外生成 itch.io 网页版（dist/itch/）：配音不内联，拆成 voices_zh.js / voices_en.js，按当前语言再下载。
cd "$(dirname "$0")"
mkdir -p dist
inline() {
  perl -0pe '
    sub slurp { my $f = shift; open(my $h, "<", $f) or die "missing $f"; local $/; my $c = <$h>; close $h; return $c; }
    s{<link rel="stylesheet" href="([^"]+)">}{"<style>\n" . slurp($1) . "\n</style>"}ge;
    s{<script src="([^"]+)"></script>}{ my $c = slurp($1); $c =~ s{</script>}{<\\/script>}g; "<script>\n$c\n</script>" }ge;
  '
}
inline < index.html > "dist/寿灯.html"
echo "已生成 dist/寿灯.html"

rm -rf dist/itch && mkdir -p dist/itch
perl -0pe 's{<script src="js/assets\.js"></script>\s*}{}; s{<script src="js/music\.js"></script>\s*}{}; s{<script src="js/voices\.js"></script>\s*<script src="js/voices_en\.js"></script>}{<script src="js/voice_loader.js"></script>}' index.html | inline > dist/itch/index.html
grep -q "G.loadVoices" dist/itch/index.html || { echo "itch 版没换上配音加载器" >&2; exit 1; }
grep -q "G.ASSETS = {" dist/itch/index.html && { echo "itch 版里还内联着模型" >&2; exit 1; }
cp js/voices.js dist/itch/voices_zh.js
cp js/voices_en.js dist/itch/voices_en.js
cp js/assets.js dist/itch/assets.js
cp js/music.js dist/itch/music.js
rm -f dist/shoudeng-itch-html5.zip
(cd dist/itch && zip -q -9 ../shoudeng-itch-html5.zip index.html assets.js music.js voices_zh.js voices_en.js)
echo "已生成 dist/itch/ 和 dist/shoudeng-itch-html5.zip（itch 版，配音按语言加载）"
