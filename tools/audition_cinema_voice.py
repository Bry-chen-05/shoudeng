# 试听对比脚本：影视垂暮沙哑病重外祖父 + 平静自然去人机感旁白（男女声各一版）
import os, re, subprocess, sys
import numpy as np, soundfile as sf, mlx.core as mx
from f5_tts_mlx.cfm import F5TTS
from f5_tts_mlx.utils import convert_char_to_pinyin

SR, HOP = 24000, 256
OUT = "/Users/brychen/Desktop/寿灯 密室模拟器/shoudeng/配音试听"
SCR = "/private/tmp/claude-501/s/384699240864/scratchpad"
os.makedirs(OUT, exist_ok=True)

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

def band_filter(x, hp_hz=0.0, lp_hz=0.0):
    """快速 FFT 频段滤波，零延迟且无 Python 循环瓶颈。"""
    n = len(x)
    if n < 8: return x
    X = np.fft.rfft(x.astype(np.float64))
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    gain = np.ones_like(freqs)
    if hp_hz > 0:
        gain *= 1.0 / np.sqrt(1.0 + (hp_hz / np.maximum(freqs, 1e-3)) ** 4)
        gain[0] = 0.0
    if lp_hz > 0:
        gain *= 1.0 / np.sqrt(1.0 + (freqs / lp_hz) ** 4)
    return np.fft.irfft(X * gain, n=n).astype(np.float32)

def make_breathy_sigh(dur_s=0.38, seed=1):
    """极轻的一口垂暮虚弱叹息/抽气声，插在长省略号之间。"""
    n = int(SR * dur_s)
    rng = np.random.default_rng(seed)
    nz = rng.standard_normal(n).astype(np.float32)
    nz = band_filter(nz, hp_hz=550, lp_hz=2100)
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    env = np.maximum(0.0, np.sin(np.pi * t)) ** 1.8 * np.exp(-1.2 * t)
    return (nz * env * 0.055).astype(np.float32)

def cinema_dying_elder_fx(wave, seed=1, sick_level=1.0):
    """传统中国影视剧垂暮病重老者人声塑形：声带沙哑摩擦 + 气声漏气 + 虚弱微颤 + 复古暖调 EQ。"""
    n = len(wave)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed + 77)
    # 平滑语音包络（只在发声时叠加沙哑摩擦与气声，静音处 100% 干净无底噪）
    env = np.convolve(np.abs(wave), np.ones(360, dtype=np.float32) / 360.0, mode='same')
    env_norm = np.clip(env / (np.percentile(env, 95) + 1e-6), 0.0, 1.5)
    # 1. 声带沙哑感（Vocal Fry / 35-55Hz 不规则声门粗糙调制）
    n_knots = max(4, int(n / SR * 46) + 2)
    fry_knots = rng.standard_normal(n_knots).astype(np.float32)
    fry = np.interp(t * 46.0, np.arange(n_knots), fry_knots).astype(np.float32)
    # 2. 气若游丝的嗓子颤抖（4.5Hz 虚弱微颤）
    trem = np.sin(2 * np.pi * 4.5 * t + 0.8 * np.sin(2 * np.pi * 0.7 * t))
    mod = 1.0 + (0.24 * sick_level) * np.clip(fry, -1.8, 1.8) * np.clip(env_norm * 1.4, 0, 1) + (0.09 * sick_level) * trem
    y = wave * mod
    # 3. 声带漏气沙哑摩擦（1100-3200Hz 窄带气声，严格随发声响度起伏）
    breath_nz = band_filter(rng.standard_normal(n).astype(np.float32), hp_hz=1100, lp_hz=3200)
    y = y + breath_nz * env * (0.55 * sick_level)
    # 4. 轻度复古胶片软饱和（增加嗓音干裂沧桑的颗粒感，不破音）
    drive = 1.35 + 0.35 * sick_level
    y = np.tanh(y * drive) / np.tanh(drive)
    # 5. 句尾轻微气短衰减（“快不行了”的收尾气息感）
    tail_n = min(int(SR * 0.45), n // 3)
    if tail_n > 100:
        fade = np.linspace(1.0, 0.74, tail_n, dtype=np.float32)
        y[-tail_n:] *= fade
    # 6. 传统影视暖调 EQ：去超低闷声，保留胸腔厚实，柔和滚降 AI 高频金属齿音
    y = band_filter(y, hp_hz=95, lp_hz=4400) + band_filter(y, hp_hz=95, lp_hz=320) * 0.22
    y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0)
    peak = np.max(np.abs(y)) + 1e-6
    return (y * (0.86 / peak)).astype(np.float32)

def cinema_calm_narrator_fx(wave):
    """平静自然旁白：去掉 AI 高频数码金属味，留出自然温润的贴耳人声质感。"""
    y = band_filter(wave, hp_hz=80, lp_hz=5000) + band_filter(wave, hp_hz=80, lp_hz=260) * 0.14
    y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0)
    peak = np.max(np.abs(y)) + 1e-6
    return (y * (0.82 / peak)).astype(np.float32)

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
    print("已生成试听:", dst, f"({len(wave)/SR:.1f}s)", flush=True)

f5 = F5TTS.from_pretrained('lucasnewman/f5-tts-mlx')

def synth_lines(ref_wav, rtext, lines, speed, cfg, mode, seed_base=10):
    ref_mx = mx.array(ref_wav.astype(np.float32))
    rlen = ref_mx.shape[0]
    rate = chars(rtext) / (rlen / SR)
    chunks = []
    for idx, (text, sick) in enumerate(lines):
        t = re.sub(r'[（）()「」“”"]', '', text).replace('——', '，').replace('安儿', '安尔').strip()
        segs = [s.strip('，、 ') for s in re.split(r'…+', t)]
        parts = []
        for k, s in enumerate(segs):
            if not re.search(r'[\u4e00-\u9fff]', s): continue
            if not re.search(r'[，。？！；：]$', s): s += '，' if k < len(segs) - 1 else '。'
            nc = chars(s)
            sp = speed * (0.82 if nc <= 3 else 1.0)
            dur_s = max(0.85, nc / (rate * sp) + 0.25)
            frames = int((rlen / SR + dur_s) * SR / HOP)
            txt = convert_char_to_pinyin([rtext + " " + s])
            w, _ = f5.sample(mx.expand_dims(ref_mx, 0), text=txt, duration=frames, steps=18, method="rk4",
                             cfg_strength=cfg, sway_sampling_coef=-1.0, seed=seed_base + idx * 17 + k)
            print(f"  [{mode}] seg {idx}.{k} done: {s}", flush=True)
            parts.append(np.array(w[rlen:], dtype=np.float32))
            if k < len(segs) - 1 and segs[k + 1]:
                if mode == 'elder':
                    parts.append(np.zeros(int(SR * 0.14), np.float32))
                    parts.append(make_breathy_sigh(0.32, seed=idx * 31 + k))
                    parts.append(np.zeros(int(SR * 0.14), np.float32))
                else:
                    parts.append(np.zeros(int(SR * 0.35), np.float32))
        w_line = np.concatenate(parts)
        if mode == 'elder':
            w_line = cinema_dying_elder_fx(w_line, seed=idx + 1, sick_level=sick)
        else:
            w_line = cinema_calm_narrator_fx(w_line)
        chunks.append(w_line)
        chunks.append(np.zeros(int(SR * 0.85), np.float32))
    return np.concatenate(chunks)

# 1. 外祖父：SeniorTalk-239 老人参考音降速下沉（0.85x）+ 轻度预沙哑，再走病重垂暮克隆
g_ref = load_wav(f"{SCR}/vrefA/grandpa.wav", slow=0.86)
g_ref = cinema_dying_elder_fx(g_ref, seed=99, sick_level=0.55)
g_txt = "其实那个嗯结了婚以后，有了孩子，嗯有老人在旁边。"
elder_lines = [
    ("来了？先把正门边那块木板上的规矩，看一遍。", 0.90),
    ("续寿是我编的。我只是……舍不得他。", 1.25),
]
if not os.path.exists(f"{OUT}/试听1_外祖父_影视垂暮沙哑版.m4a"):
    save_m4a(synth_lines(g_ref, g_txt, elder_lines, speed=0.80, cfg=1.68, mode='elder', seed_base=101),
             f"{OUT}/试听1_外祖父_影视垂暮沙哑版.m4a")

# 2. 旁白男声：SSB06090010（平缓陈述句，不再是新闻提问腔），低 CFG 1.48 + 正常语速 0.98
nm_ref = load_wav(f"{SCR}/ref/r24/SSB06090010.wav", slow=0.98)
nm_txt = "似乎是房企目前得到的能最快最直接产生效果的合作。"
narr_lines = [
    ("腊月廿一，清早。沈家祠堂的前堂里，只有窗格透进来一道光。", 0),
]
save_m4a(synth_lines(nm_ref, nm_txt, narr_lines, speed=0.98, cfg=1.48, mode='narr', seed_base=201),
         f"{OUT}/试听2_旁白_平静自然男声.m4a")

# 3. 旁白女声：SSB03090037（讲故事陈述句，低 CFG 1.48 + 正常语速 0.98）
nf_ref = load_wav(f"{SCR}/ref/r24/SSB03090037.wav", slow=0.98)
nf_txt = "她曾经是一名二百五十三磅约二百斤重的胖女孩儿。"
save_m4a(synth_lines(nf_ref, nf_txt, narr_lines, speed=0.98, cfg=1.48, mode='narr', seed_base=301),
         f"{OUT}/试听3_旁白_平静自然女声.m4a")
