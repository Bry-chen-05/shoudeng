#!/bin/bash
# 把 index.html 里引用的 css 和 js 全部内联，生成一个可以单独发给别人的 HTML 文件。
cd "$(dirname "$0")"
mkdir -p dist
perl -0pe '
  sub slurp { my $f = shift; open(my $h, "<", $f) or die "missing $f"; local $/; my $c = <$h>; close $h; return $c; }
  s{<link rel="stylesheet" href="([^"]+)">}{"<style>\n" . slurp($1) . "\n</style>"}ge;
  s{<script src="([^"]+)"></script>}{ my $c = slurp($1); $c =~ s{</script>}{<\\/script>}g; "<script>\n$c\n</script>" }ge;
' index.html > "dist/寿灯.html"
echo "已生成 dist/寿灯.html"
