#!/usr/bin/env python3
"""
Generate Standard-Mandarin Chinese film/drama elderly Grandfather auditions
using Qwen3-TTS-12Hz-1.7B-VoiceDesign on Apple Silicon MLX.
ZERO muddy DSP filters — pure neural VoiceDesign acting.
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

MODEL_ID = os.environ.get(
    "QWEN3_MODEL",
    "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16",
)

# Combined 2-part benchmark text so speaker identity is 100% unified across both lines
# and the raw WAV can directly serve as a golden voice-clone reference once approved.
BENCH_TEXT = (
    "来了？先把正门边那块木板上的规矩，看一遍。"
    "……续寿是我编的。我只是……舍不得他。"
)

CANDIDATES = [
    (
        "试听1C_外祖父_国剧老戏骨苍老嘶哑版",
        "grandpa_v3a",
        42,
        0.72,
        (
            "七十五岁左右的中国老年男性，标准普通话，完全不带任何地方口音。"
            "中国传统历史正剧老戏骨的台词感：声音苍老、干涩嘶哑但不低沉发闷，音调自然清晰；"
            "身体虚弱、说话很疲惫没什么力气，仿佛拼尽全力把每个字清晰吐出来，"
            "带着淡淡的气声和克制的沧桑感，语速偏慢。"
        ),
    ),
    (
        "试听1D_外祖父_病榻垂危气弱嘶哑版",
        "grandpa_v3b",
        108,
        0.75,
        (
            "八十岁病重卧床的中国老爷爷，字正腔圆的标准普通话，无任何方言口音。"
            "嗓音干瘦苍老、明显嘶哑，气息虚弱短促，说话非常吃力、疲惫而缓慢，"
            "像弥留之际用尽最后一点力气交代后事，字字清晰但不浑浊，尾音微微发虚。"
        ),
    ),
    (
        "试听1E_外祖父_沧桑克制悲凉老戏骨版",
        "grandpa_v3c",
        2026,
        0.70,
        (
            "七十多岁的中国传统长辈男声，纯正标准普通话，无方言口音。"
            "像中国经典古装剧或年代剧里的老戏骨配音，声音历经沧桑、沙哑低缓却咬字清晰透亮，"
            "带着深深的疲惫与隐忍的悲伤，说话轻而慢，气力不足却字字沉重。"
        ),
    ),
]


def clean_normalize(audio: np.ndarray, sr: int = 24000) -> np.ndarray:
    """Only remove DC offset / sub-60Hz rumble and gently normalize peak. Zero coloring."""
    y = np.asarray(audio, dtype=np.float32).flatten()
    y = y - float(np.mean(y))
    n = len(y)
    if n > 0:
        freqs = np.fft.rfftfreq(n, 1.0 / sr)
        spec = np.fft.rfft(y)
        # Very gentle sub-60Hz DC/rumble rolloff only
        hp = np.clip((freqs - 40.0) / 30.0, 0.0, 1.0)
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
    print(f"Loading model: {MODEL_ID}", flush=True)
    model = load_model(MODEL_ID)
    print(f"Model loaded in {time.time() - t0:.1f}s", flush=True)

    for label, slug, seed, temp, instruct in CANDIDATES:
        ts = time.time()
        mx.random.seed(seed)
        print(f"\nGenerating [{label}] (seed={seed}, temp={temp})...", flush=True)
        results = list(
            model.generate_voice_design(
                text=BENCH_TEXT,
                language="Chinese",
                instruct=instruct,
                temperature=temp,
                top_p=0.92,
                repetition_penalty=1.08,
                verbose=False,
            )
        )
        audio_parts = [np.asarray(r.audio, dtype=np.float32).flatten() for r in results]
        sr = getattr(results[0], "sample_rate", 24000) or 24000
        y = np.concatenate(audio_parts) if len(audio_parts) > 1 else audio_parts[0]
        y = clean_normalize(y, sr)

        wav_path = REF_DIR / f"{slug}.wav"
        m4a_path = OUT_DIR / f"{label}.m4a"
        save_wav_and_m4a(y, sr, wav_path, m4a_path)
        dur = len(y) / sr
        print(
            f"  -> Saved {m4a_path.name} ({dur:.2f}s, sr={sr}) in {time.time() - ts:.1f}s",
            flush=True,
        )

    print(f"\nAll done in {time.time() - t0:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
