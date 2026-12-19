#!/usr/bin/env python3
"""
Refine Qwen3-TTS-12Hz-1.7B-VoiceDesign Grandpa voice around the 1C/1E sweet spot:
- 100% pure Standard Mandarin, zero regional accent, zero theatrical booming
- Authentic Chinese drama 75-80yo elderly male actor
- Weak, exhausted, dry-raspy, straining softly to speak clearly (NOT muddy, NOT whispery female)
"""
import os
import subprocess
import time
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "配音试听"
REF_DIR = ROOT / "tools" / "qwen3_candidates"
OUT_DIR.mkdir(parents=True, exist_ok=True)
REF_DIR.mkdir(parents=True, exist_ok=True)

MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16"

# Clean natural text without ellipsis-induced weird sighs
BENCH_TEXT = (
    "来了？先把正门边那块木板上的规矩，看一遍。"
    "续寿是我编的，我只是，舍不得他。"
)

CANDIDATES = [
    (
        "试听_精调A_垂暮虚弱老戏骨",
        "grandpa_ref_a",
        77,
        0.65,
        (
            "七十八岁中国老年男性，标准普通话，无任何地方口音，不带儿化音。"
            "像中国传统现实主义电影里重病在床的老父亲：声音干涩苍老、带有自然的嘶哑感，"
            "音调自然不刻意压低发闷；身体极度虚弱疲惫，没什么力气，说话轻而慢、"
            "字字吃力却清晰透亮，尾音略显气短无力，克制而悲凉。"
        ),
    ),
    (
        "试听_精调B_清瘦干哑疲惫长辈",
        "grandpa_ref_b",
        314,
        0.65,
        (
            "八十岁左右的中国老爷爷，字正腔圆的标准普通话，完全无方言口音。"
            "清瘦苍老的男声，声带老化干哑、微微嘶哑但不浑浊不低沉；"
            "大病初愈般疲惫无力，语速缓慢，说话时仿佛提着一口气拼尽全力把字说清，"
            "克制平淡中带着深深的无力感与苍凉，像中国经典影视剧里的老戏骨。"
        ),
    ),
    (
        "试听_精调C_沙哑低缓隐忍外祖父",
        "grandpa_ref_c",
        888,
        0.62,
        (
            "七十五岁中国老年男声，非常标准的普通话，无口音。"
            "传统中国影视剧老戏骨质感，嗓音苍老沙哑、干瘦清晰、不闷不浑；"
            "气息微弱疲惫，说话没有底气、轻缓吃力，句间停顿自然，"
            "像是强撑着病体交代事情的老人，平静克制却令人心酸。"
        ),
    ),
    (
        "试听_精调D_干裂嘶哑强撑病体",
        "grandpa_ref_d",
        1024,
        0.68,
        (
            "七十六岁中国老汉，纯正标准普通话，无任何方言腔调。"
            "年迈苍老的男性声音，喉咙干涩嘶哑、音色偏瘦偏干，绝不浑厚低闷；"
            "重病疲惫、说话有气无力，每个词都像使劲挤出来一样缓慢清晰，"
            "语气温和隐忍，充满垂暮之年的疲惫和愧疚。"
        ),
    ),
]


def clean_normalize(audio: np.ndarray, sr: int = 24000) -> np.ndarray:
    y = np.asarray(audio, dtype=np.float32).flatten()
    y = y - float(np.mean(y))
    n = len(y)
    if n > 0:
        freqs = np.fft.rfftfreq(n, 1.0 / sr)
        spec = np.fft.rfft(y)
        hp = np.clip((freqs - 45.0) / 30.0, 0.0, 1.0)
        y = np.fft.irfft(spec * hp, n=n).astype(np.float32)
    peak = float(np.max(np.abs(y))) if n > 0 else 0.0
    if peak > 1e-6:
        y = y * (0.88 / peak)
    return np.clip(y, -0.98, 0.98)


def save_wav_and_m4a(y: np.ndarray, sr: int, wav_path: Path, m4a_path: Path):
    sf.write(str(wav_path), y, sr, subtype="PCM_16")
    subprocess.run(
        [
            "afconvert",
            "-f", "m4af",
            "-d", "aac",
            "-b", "64000",
            str(wav_path),
            str(m4a_path),
        ],
        check=True,
    )


def main():
    t0 = time.time()
    model = load_model(MODEL_ID)
    print(f"Loaded cached model in {time.time() - t0:.1f}s", flush=True)

    for label, slug, seed, temp, instruct in CANDIDATES:
        ts = time.time()
        mx.random.seed(seed)
        results = list(
            model.generate_voice_design(
                text=BENCH_TEXT,
                language="Chinese",
                instruct=instruct,
                temperature=temp,
                top_p=0.90,
                repetition_penalty=1.08,
                verbose=False,
            )
        )
        audio_parts = [np.asarray(r.audio, dtype=np.float32).flatten() for r in results]
        sr = getattr(results[0], "sample_rate", 24000) or 24000
        y = np.concatenate(audio_parts) if len(audio_parts) > 1 else audio_parts[0]
        y = clean_normalize(y, sr)

        wav_path = REF_DIR / f"{slug}.wav"
        m4a_path = REF_DIR / f"{label}.m4a"
        save_wav_and_m4a(y, sr, wav_path, m4a_path)
        print(
            f"  -> {m4a_path.name} ({len(y)/sr:.2f}s) in {time.time() - ts:.1f}s",
            flush=True,
        )


if __name__ == "__main__":
    main()
