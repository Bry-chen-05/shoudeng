#!/bin/bash
# 每句挑字错率最低的那一版，放进 assets/voice
S=/private/tmp/claude-501/s/384699240864/scratchpad; P="/Users/brychen/Desktop/寿灯 密室模拟器/shoudeng"
$S/f5/.venv/bin/python -I - <<'PY' > $S/pick.txt
import json
best = {}
for v in (1, 2, 3, 4, 5):
    try:
        for l in open(f'/private/tmp/claude-501/s/384699240864/scratchpad/asr{v}.jsonl'):
            r = json.loads(l); r['v'] = v
            if r['id'] not in best or r['cer'] < best[r['id']]['cer']: best[r['id']] = r
    except FileNotFoundError: pass
for i, r in best.items(): print(i, r['v'], r['cer'], r['ref'], '|', r['got'])
PY
B="$P/assets/voice_旧_$(date +%m%d%H%M)"; mkdir -p "$B" && cp "$P"/assets/voice/*.m4a "$B/"   # 换之前先备份上一版
while read i v rest; do cp $S/v$v/$i.m4a "$P/assets/voice/$i.m4a"; done < $S/pick.txt
ls "$P"/assets/voice/*.m4a | wc -l
