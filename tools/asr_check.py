# 把生成的配音转回文字，和原台词比，输出字错率（CER）
import sys, os, re, json, subprocess, wave, tempfile, numpy as np, mlx_whisper
def load(f):
    t = tempfile.mktemp(suffix=".wav"); subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", f, t], check=True)
    import soundfile as sf; a, _ = sf.read(t, dtype="float32"); os.remove(t); return a
root, vdir = sys.argv[1], sys.argv[2]; only = set(sys.argv[3:])
def han(t): return re.sub(r'[^\u4e00-\u9fff]', '', t)
def cer(a, b):
    m, n = len(a), len(b); d = list(range(n + 1))
    for i in range(1, m + 1):
        p, d[0] = d[0], i
        for j in range(1, n + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[n] / max(1, m)
try:
    from opencc import OpenCC; cc = OpenCC('t2s').convert
except Exception: cc = lambda s: s
for line in open(os.path.join(root, 'assets/voice/lines.tsv'), encoding='utf-8'):
    i, role, text = line.rstrip('\n').split('\t', 2)
    if only and i not in only: continue
    f = os.path.join(vdir, f'{i}.m4a')
    if not os.path.exists(f): continue
    r = mlx_whisper.transcribe(load(f), path_or_hf_repo='mlx-community/whisper-large-v3-turbo', language='zh', initial_prompt='以下是普通话的句子。')
    got = cc(r['text']); ref = han(re.sub(r'<[^>]+>', '', text))
    print(json.dumps({'id': i, 'role': role, 'cer': round(cer(ref, han(got)), 3), 'ref': ref, 'got': got.strip()}, ensure_ascii=False), flush=True)
