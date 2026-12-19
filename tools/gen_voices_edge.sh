#!/bin/bash
# 用微软 Edge 神经网络中文语音生成全部台词（联网；uvx 自动装 edge-tts）
# 用法：UVX=/path/to/uvx tools/gen_voices_edge.sh [输出目录] [只生成的编号...]
cd "$(dirname "$0")/.."
export UVX=${UVX:-uvx} OUT=${1:-assets/voice_edge}; shift
mkdir -p "$OUT"
gen() { i=$1; v=$2; t=$3
  case $v in
    grandpa) voice=zh-CN-YunjianNeural; rate=-22%; pitch=-12Hz;;
    father)  voice=zh-CN-YunyangNeural; rate=-6%;  pitch=-3Hz;;
    mother)  voice=zh-CN-XiaoxiaoNeural; rate=-10%; pitch=-2Hz;;
    boy)     voice=zh-CN-YunxiaNeural;  rate=-4%;  pitch=+0Hz;;
    *)       voice=zh-CN-YunxiNeural;   rate=-14%; pitch=-6Hz;;
  esac
  t=$(printf '%s' "$t" | perl -CS -pe 's/<br>/，/g; s/<[^>]+>//g; s/[（）()]//g')
  [ -s "$OUT/$i.m4a" ] && return
  for try in 1 2 3 4; do
    "$UVX" --from edge-tts edge-tts --voice $voice --rate=$rate --pitch=$pitch --text "$t" --write-media "$OUT/$i.mp3" >/dev/null 2>&1 && [ -s "$OUT/$i.mp3" ] && break; sleep 2
  done
  [ -s "$OUT/$i.mp3" ] && afconvert -f m4af -d aac -c 1 -b 56000 "$OUT/$i.mp3" "$OUT/$i.m4a" && rm -f "$OUT/$i.mp3"
}
export -f gen
if [ $# -gt 0 ]; then pat="^($(IFS='|'; echo "$*"))\t"; else pat='.'; fi
perl -ne "print if /$pat/" assets/voice/lines.tsv | perl -ne "chomp; print join(qq(\\0), split(/\\t/, \$_, 3)), qq(\\0)" | xargs -0 -n 3 -P 4 bash -c 'gen "$0" "$1" "$2"'
