# 用 F5-TTS（开源声音克隆）照着真人参考录音生成全部台词。
# 参考录音：祖父来自 SeniorTalk（BAAI，75 岁以上老人真实对话，CC BY-NC-SA 4.0，只能非商用）；其他人来自 AISHELL-3（Apache 2.0）。见 assets/voice_ref/refs.tsv。
# 用法：python gen_voices_f5.py <项目目录> <输出目录> [编号...]
import sys, os, re, subprocess, math
import numpy as np, soundfile as sf, mlx.core as mx
from f5_tts_mlx.cfm import F5TTS
from f5_tts_mlx.utils import convert_char_to_pinyin

root, out = sys.argv[1], sys.argv[2]; only = set(sys.argv[3:])
os.makedirs(out, exist_ok=True)
SR, HOP = 24000, 256
# 语速：>1 更快。参考录音本身的语速：祖父 3.4 字/秒，父亲 3.1，旁白 3.7，母亲 3.2，弟弟 3.6
SPEED = {'grandpa': 0.92, 'father': 1.23, 'narrator': 1.28, 'mother': 1.17, 'boy': 1.16}
# 参考录音放慢的倍数（<1 = 更低更沉）；嘶哑感（气声沙沙的程度）
REF_SLOW = {'grandpa': 0.97, 'father': 0.88, 'narrator': 1.0, 'mother': 0.97, 'boy': 0.96}
HOARSE = {'grandpa': 0.0, 'father': 0.03, 'narrator': 0.0, 'mother': 0.0, 'boy': 0.0}     # 气声：只留一点点，不盖字
BODY = {}     # 低频加厚会糊字，不用了
ROUGH = {'grandpa': 0.0, 'father': 0.11, 'narrator': 0.0, 'mother': 0.0, 'boy': 0.0}   # 祖父、旁白不再加（嗓子本身就是真老人的）   # 嗓子发干的“毛”：响度细细地抖（不加噪声，字不会糊）
TREMOR = {'grandpa': 0.07}   # 老人说话的“抖”：响度按 5 赫兹上下轻轻晃（不加噪声）
# 试听用：换一套参考录音、临时改参数（不影响正式那套）
import json
REFDIR = os.environ.get('VOICE_REF_DIR') or os.path.join(root, 'assets/voice_ref')
for k, v in json.loads(os.environ.get('VOICE_TUNE', '{}')).items():
    globals()[k].update(v)
STEPS = int(os.environ.get('STEPS', '32'))
refs = {}
for line in open(os.path.join(REFDIR, 'refs.tsv'), encoding='utf-8'):
    role, _, text = line.rstrip('\n').split('\t')
    a, sr = sf.read(os.path.join(REFDIR, f'{role}.wav'))
    if a.ndim > 1: a = a.mean(axis=1)
    if sr != SR: a = np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a).astype(np.float32)   # 统一成 24k
    # 参考录音先放慢放低（音高和共鸣一起往下走，听着更老、更沉），再拿去克隆：比生成后再压低干净得多
    f = REF_SLOW.get(role, 1.0)
    if f != 1.0: a = np.interp(np.arange(0, len(a) - 1, f), np.arange(len(a)), a).astype(np.float32)
    a = mx.array(a.astype(np.float32)); rms = mx.sqrt(mx.mean(mx.square(a)))
    if rms < 0.1: a = a * 0.1 / rms
    refs[role] = (a, text + '。')
SEED = int(os.environ.get("SEED", "1"))
f5 = F5TTS.from_pretrained('lucasnewman/f5-tts-mlx')

def clean(t):
    t = re.sub(r'<br>', '，', t); t = re.sub(r'<[^>]+>', '', t); t = re.sub(r'[（）()「」“”"]', '', t)
    t = t.replace('——', '，').replace('…', '…').replace('安儿', '安尔')
    return t.strip()

def chars(t):  # 估算时长用：汉字算 1，省略号每个算 1（停顿），其他标点算 0.6
    n = 0
    for ch in t:
        if '\u4e00' <= ch <= '\u9fff': n += 1
        elif ch == '…': n += 1.0
        elif ch in '，。？！；：、': n += 0.6
    return n

for line in open(os.path.join(root, 'assets/voice/lines.tsv'), encoding='utf-8'):
    i, role, text = line.rstrip('\n').split('\t', 2)
    if only and i not in only: continue
    dst = os.path.join(out, f'{i}.m4a')
    if os.path.exists(dst): continue
    t = clean(text)
    if not re.search(r'[\u4e00-\u9fff]', t): continue  # 纯省略号，不念
    ref, rtext = refs[role]
    rlen = ref.shape[0]
    rate = chars(rtext) / (rlen / SR)               # 参考录音的语速（字/秒）
    # 省略号处切开分段念，中间插真正的停顿（否则模型会用“啊”去填）
    segs = [s.strip("，、 ") for s in re.split(r"…+", t)]
    parts = []
    for k, s in enumerate(segs):
        if not re.search(r"[\u4e00-\u9fff]", s):
            if parts or k: parts.append(np.zeros(int(SR * 0.3), np.float32))
            continue
        if not re.search(r"[，。？！；：]$", s): s += "，" if k < len(segs) - 1 else "。"
        n = chars(s); sp = SPEED[role] * (0.75 if n <= 3 else 1)   # 短句（一两个字）念慢一点，才念得清
        dur_s = max(0.75, n / (rate * sp) + 0.2)
        frames = int((rlen / SR + dur_s) * SR / HOP)
        txt = convert_char_to_pinyin([rtext + " " + s])
        w, _ = f5.sample(mx.expand_dims(ref, 0), text=txt, duration=frames, steps=STEPS, method="rk4", cfg_strength=2.0, sway_sampling_coef=-1.0, seed=int(i) * 7 + k + SEED)
        parts.append(np.array(w[rlen:]))
        if k < len(segs) - 1 and segs[k + 1] != "": parts.append(np.zeros(int(SR * 0.35), np.float32))
    while parts and not parts[-1].any(): parts.pop()
    while parts and not parts[0].any(): parts.pop(0)
    wave = np.concatenate(parts)
    # 沧桑感：跟着说话的响度掺一点沙沙的气声，再轻轻压一点饱和（老人最重，孩子几乎没有）
    k = HOARSE.get(role, 0.0)
    if k > 0:
        env = np.convolve(np.abs(wave), np.ones(240) / 240, mode='same')
        nz = np.random.default_rng(int(i)).standard_normal(len(wave)).astype(np.float32); nz = np.diff(nz, prepend=0) * 0.5
        nz = np.convolve(nz, np.ones(3) / 3, mode='same')
        wave = wave + nz * env * k * 2.2
        d = 1.0 + k * 2.5; wave = np.tanh(wave * d) / np.tanh(d)
    R = ROUGH.get(role, 0.0)
    if R > 0:
        rg = np.random.default_rng(int(i) + 11); m = rg.standard_normal(int(len(wave) / SR * 140) + 2).astype(np.float32)
        jit = np.interp(np.arange(len(wave)) / SR * 140, np.arange(len(m)), m).astype(np.float32)
        wave = wave * (1 + R * np.clip(jit, -2.5, 2.5))
        d = 1.0 + R * 1.5; wave = np.tanh(wave * d) / np.tanh(d)
    tr = TREMOR.get(role, 0.0)
    if tr > 0:
        tt = np.arange(len(wave)) / SR; wobble = np.sin(2 * np.pi * 5.2 * tt + 0.7 * np.sin(2 * np.pi * 0.9 * tt))
        wave = wave * (1 + tr * wobble)
    b = BODY.get(role, 0.0)
    if b > 0:     # 一阶低通取出 350Hz 以下的厚度，掺回去
        a_ = math.exp(-2 * math.pi * 350 / SR); lo = np.empty_like(wave); acc = 0.0
        for j in range(len(wave)): acc = (1 - a_) * wave[j] + a_ * acc; lo[j] = acc
        wave = wave + lo * b * 2.5
    peak = np.abs(wave).max() + 1e-9; wave = wave * min(1.0, 0.89 / peak)
    tmp = os.path.join(out, f'{i}.wav'); sf.write(tmp, wave, SR)
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-c', '1', '-b', '64000', tmp, dst], check=True); os.remove(tmp)
    print(i, role, f'{wave.shape[0]/SR:.1f}s', t, flush=True)
