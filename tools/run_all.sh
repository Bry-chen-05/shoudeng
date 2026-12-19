#!/bin/bash
# 全量生成 → 识别检查 → 错得多的换种子重做（最多 3 次），留字错率最低的
export HF_HOME=/private/tmp/claude-501/s/384699240864/scratchpad/hf
P="/Users/brychen/Desktop/寿灯 密室模拟器/shoudeng"; S=/private/tmp/claude-501/s/384699240864/scratchpad; OUT=/private/tmp/claude-501/s/384699240864/scratchpad/v1
cd $S
$S/f5/.venv/bin/python -I "$P/tools/gen_voices_f5.py" "$P" $OUT 2>&1 | grep -v "Fetch\|Warn"
$S/f5/.wvenv/bin/python -I $S/tools/asr_check.py "$P" $OUT 2>/dev/null | grep '^{' > $S/asr1.jsonl
for seed in 2 3; do
  bad=$($S/f5/.venv/bin/python -I -c "
import json
best={}
for f in ['$S/asr1.jsonl','$S/asr2.jsonl','$S/asr3.jsonl']:
    try:
        for l in open(f):
            r=json.loads(l); 
            if r['id'] not in best or r['cer']<best[r['id']]['cer']: best[r['id']]=r
    except FileNotFoundError: pass
print(' '.join(i for i,r in best.items() if len(r['ref'])>=3 and r['cer']>0.15))")
  echo "seed $seed 重做: $bad"
  [ -z "$bad" ] && break
  SEED=$seed $S/f5/.venv/bin/python -I "$P/tools/gen_voices_f5.py" "$P" $S/v$seed $bad 2>&1 | grep -v "Fetch\|Warn"
  $S/f5/.wvenv/bin/python -I $S/tools/asr_check.py "$P" $S/v$seed $bad 2>/dev/null | grep '^{' | sed 's/"id"/"v": '$seed', "id"/' > $S/asr$seed.jsonl
done
echo ALLDONE
