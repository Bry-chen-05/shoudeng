# 外祖父 V2 试听：去掉浑闷低频，专攻“干瘦、嘶哑、清晰、没力气却拼尽全力挤出来”的传统影视病重老者感
import os, re, subprocess
import numpy as np, soundfile as sf, mlx.core as mx
from f5_tts_mlx.cfm import F5TTS
from f5_tts_mlx.utils import convert_char_to_pinyin

SR, HOP = 24000, 256
OUT = "/Users/brychen/Desktop/寿灯 密室模拟器/shoudeng/配音试听"
SCR = "/private/tmp/claude-501/s/384699240864/scratchpad"

def load_wav(path, slow=1.0):
    a, sr = sf.read(path)
    if a.ndim > 1: a = a.mean(axis=1)
    if sr != SR:
        a = np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a).astype(np.float32)
    if slow != 1.0:
        a = np.interp(np.arange(0, len(a) - 1, slow), np.arange(len(a)), a).astype(np.float32)
    a = a.astype(np.float32)
    rms = np.sqrt(np.mean(a * a)) + 1e-8
    if rms < 0.09: a = a * (0.09 / rms)
    return a

def eq_filter(x, fn_gain):
    n = len(x)
    if n < 8: return x
    X = np.fft.rfft(x.astype(np.float64))
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    gain = fn_gain(freqs)
    return np.fft.irfft(X * gain, n=n).astype(np.float32)

def band_pass(x, f1, f2):
    def g(f):
        hp = 1.0 / np.sqrt(1.0 + (f1 / np.maximum(f, 1e-3)) ** 4)
        lp = 1.0 / np.sqrt(1.0 + (f / f2) ** 4)
        r = hp * lp; r[0] = 0.0
        return r
    return eq_filter(x, g)

def thin_hoarse_fx(wave, seed=1, rasp=1.0):
    """干瘦嘶哑、清晰不闷、气弱拼力的影视病重老人处理：
    1) 切掉 190Hz 以下浑浊底噪并压低 220-450Hz 胸腔闷声（不浑！）
    2) 保留 2k-6.5kHz 咬字清晰度与嘶哑声带摩擦（字字清楚！）
    3) 用高频声门干涩砂砾感 + 仅随发声触发的干燥气声摩擦模拟“拼力挤出的嘶哑”
    """
    n = len(wave)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed + 41)

    # 先做清瘦去浑 EQ：高通 185Hz，挖掉 260-440Hz 闷浊段，轻提 2.2-4.8kHz 清晰干涩齿音区
    def thin_eq(f):
        hp = 1.0 / np.sqrt(1.0 + (185.0 / np.maximum(f, 1e-3)) ** 4)
        lp = 1.0 / np.sqrt(1.0 + (f / 7800.0) ** 4)
        # 挖掉浑闷中低频（330Hz 处衰减约 45%）
        mud_dip = 1.0 - 0.45 * np.exp(-0.5 * ((f - 330.0) / 130.0) ** 2)
        # 轻提 2.8kHz 嘶哑清晰度
        presence = 1.0 + 0.30 * np.exp(-0.5 * ((f - 2800.0) / 1100.0) ** 2)
        g = hp * lp * mud_dip * presence
        g[0] = 0.0
        return g

    y = eq_filter(wave, thin_eq)
    env = np.convolve(np.abs(y), np.ones(240, dtype=np.float32) / 240.0, mode='same')
    env_n = np.clip(env / (np.percentile(env, 95) + 1e-6), 0.0, 1.4)

    # 1. 干涩嘶哑的声带摩擦（78Hz 细碎沙砾颤 + 极轻 5.2Hz 没力气的气抖，绝不用低频爆音感）
    nk = max(4, int(n / SR * 78) + 2)
    grit = np.interp(t * 78.0, np.arange(nk), rng.standard_normal(nk).astype(np.float32)).astype(np.float32)
    trem = np.sin(2 * np.pi * 5.2 * t + 0.6 * np.sin(2 * np.pi * 0.8 * t))
    # 只对中高频施加轻微粗糙调制，保持主干语音清晰不破
    y_hi = band_pass(y, 900, 6800)
    y_lo = y - y_hi
    y = y_lo * (1.0 + 0.05 * rasp * trem) + y_hi * (1.0 + 0.16 * rasp * np.clip(grit, -1.6, 1.6) * np.clip(env_n * 1.3, 0, 1) + 0.06 * rasp * trem)

    # 2. 喉咙干哑挤出来的气声摩擦（1800-5200Hz 干燥气声，严格只在有声字上叠加）
    dry_air = band_pass(rng.standard_normal(n).astype(np.float32), 1800, 5200)
    y = y + dry_air * env * (0.36 * rasp)

    # 3. 极轻软限幅，不发闷
    y = np.tanh(y * 1.15) / np.tanh(1.15)
    # 4. 句尾轻微力竭收气
    tail_n = min(int(SR * 0.35), n // 4)
    if tail_n > 100:
        y[-tail_n:] *= np.linspace(1.0, 0.78, tail_n, dtype=np.float32)
    y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0)
    peak = np.max(np.abs(y)) + 1e-6
    return (y * (0.86 / peak)).astype(np.float32)

def make_tired_breath(dur_s=0.30, seed=1):
    """很轻的一口干瘦喘气声（不浑不重）。"""
    n = int(SR * dur_s)
    rng = np.random.default_rng(seed)
    nz = band_pass(rng.standard_normal(n).astype(np.float32), 1400, 4200)
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    env = np.maximum(0.0, np.sin(np.pi * t)) ** 1.6 * np.exp(-1.1 * t)
    return (nz * env * 0.042).astype(np.float32)

def chars(t):
    n = 0
    for ch in t:
        if '\u4e00' <= ch <= '\u9fff': n += 1
        elif ch == '…': n += 1.0
        elif ch in '，。？！；：、': n += 0.6
    return n

def save_m4a(wave, dst):
    wav_tmp = dst + ".tmp.wav"
    sf.write(wav_tmp, wave, SR, subtype='PCM_16')
    subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "64000", wav_tmp, dst], check=True)
    os.remove(wav_tmp)
    print("已生成:", dst, f"({len(wave)/SR:.1f}s)", flush=True)

f5 = F5TTS.from_pretrained('lucasnewman/f5-tts-mlx')

def gen_elder(ref_path, rtext, slow, speed, cfg, rasp_base, out_path, seed_base):
    # 参考音本身绝不压浑，只做轻微去闷保持原声干瘦清晰
    ref = load_wav(ref_path, slow=slow)
    ref_mx = mx.array(ref.astype(np.float32))
    rlen = ref_mx.shape[0]
    rate = chars(rtext) / (rlen / SR)
    lines = [
        ("来了？先把正门边那块木板上的规矩，看一遍。", rasp_base * 0.85),
        ("续寿是我编的。我只是……舍不得他。", rasp_base * 1.15),
    ]
    chunks = []
    for idx, (text, rlevel) in enumerate(lines):
        segs = [s.strip('，、 ') for s in re.split(r'…+', text)]
        parts = []
        for k, s in enumerate(segs):
            if not re.search(r'[\u4e00-\u9fff]', s): continue
            if not re.search(r'[，。？！；：]$', s): s += '，' if k < len(segs) - 1 else '。'
            nc = chars(s)
            sp = speed * (0.85 if nc <= 3 else 1.0)
            dur_s = max(0.85, nc / (rate * sp) + 0.24)
            frames = int((rlen / SR + dur_s) * SR / HOP)
            txt = convert_char_to_pinyin([rtext + " " + s])
            w, _ = f5.sample(mx.expand_dims(ref_mx, 0), text=txt, duration=frames, steps=20, method="rk4",
                             cfg_strength=cfg, sway_sampling_coef=-1.0, seed=seed_base + idx * 13 + k)
            parts.append(np.array(w[rlen:], dtype=np.float32))
            print(f"  [{os.path.basename(out_path)}] seg {idx}.{k}: {s}", flush=True)
            if k < len(segs) - 1 and segs[k + 1]:
                parts.append(np.zeros(int(SR * 0.12), np.float32))
                parts.append(make_tired_breath(0.28, seed=idx * 19 + k))
                parts.append(np.zeros(int(SR * 0.12), np.float32))
        w_line = thin_hoarse_fx(np.concatenate(parts), seed=seed_base + idx, rasp=rlevel)
        chunks.append(w_line)
        chunks.append(np.zeros(int(SR * 0.75), np.float32))
    save_m4a(np.concatenate(chunks), out_path)

# 1A: ST239（沉稳老者底音，不降调发闷，削浑提嘶哑清晰度）
gen_elder(f"{SCR}/vrefA/grandpa.wav", "其实那个嗯结了婚以后，有了孩子，嗯有老人在旁边。",
          slow=0.96, speed=0.84, cfg=1.62, rasp_base=1.05,
          out_path=f"{OUT}/试听1A_外祖父_清瘦嘶哑拼力版.m4a", seed_base=401)

# 1B: ST196（天生更干瘦苍老的高龄老人底音，气弱枯哑、字字清晰）
gen_elder("/Users/brychen/Desktop/寿灯 密室模拟器/shoudeng/assets/voice_ref/grandpa.wav",
          "现在都是自己养的，应该它喂食多，真的呀还是有点肉的。",
          slow=0.96, speed=0.82, cfg=1.62, rasp_base=1.15,
          out_path=f"{OUT}/试听1B_外祖父_枯哑疲惫垂危版.m4a", seed_base=501)
