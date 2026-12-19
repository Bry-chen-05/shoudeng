#!/bin/bash
# 重新生成全部台词配音：从剧情脚本提取台词 → 用 macOS 的中文语音念 → assets/voice/*.m4a
# 角色与语音：祖父 Li-mu（慢）、父亲 Li-mu、母亲 Tingting、弟弟 Tingting（稍快）、旁白 Li-mu
cd "$(dirname "$0")/.."
perl tools/extract_lines.pl js/days.js js/story.js js/cinema.js | awk -F'\t' '{printf "%d\t%s\t%s\n", NR, $1, $2}' > assets/voice/lines.tsv
rm -f assets/voice/*.m4a
gen() { i=$1; v=$2; t=$3
  case $v in grandpa) voice="Li-mu"; rate=135;; father) voice="Li-mu"; rate=160;; mother) voice="Tingting"; rate=158;; boy) voice="Tingting"; rate=172;;
    *) voice="Li-mu"; rate=145; t=$(printf '%s' "$t" | perl -CS -pe 's/[（）]//g');; esac
  say -v "$voice" -r $rate -o "/tmp/sd_$i.aiff" "$t" && afconvert -f m4af -d aac -c 1 -b 40000 "/tmp/sd_$i.aiff" "assets/voice/$i.m4a" && rm "/tmp/sd_$i.aiff"; }
export -f gen
awk -F'\t' '{print $1"\n"$2"\n"$3}' assets/voice/lines.tsv | tr '\n' '\0' | xargs -0 -n 3 -P 8 bash -c 'gen "$0" "$1" "$2"'
./tools/embed_audio.sh
