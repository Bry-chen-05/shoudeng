#!/usr/bin/env python3
"""
Fast, ultra-natural batch regeneration of all 157 Narrator lines (including new hallMirror lines 349-350)
by cloning the user-approved calm natural male narrator (`试听2_旁白_平静自然男声.m4a`)
with `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16` ICL cloning (~2.2s/line, zero roboticness).
"""
import argparse
import re
import subprocess
import time
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model

ROOT = Path(__file__).resolve().parent.parent
VOICE_DIR = ROOT / "assets" / "voice"
REF_WAV = ROOT / "tools" / "qwen3_candidates" / "narrator_ref_approved.wav"
REF_TEXT = "腊月廿一，清早。沈家祠堂的前堂里，只有窗格透进来一道光。"
MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16"


def clean(t: str) -> str:
    t = re.sub(r"<br>", "，", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"[（）()「」“”\"]", "", t)
    t = t.replace("——", "，").replace("〇", "零")
    t = re.sub(r"^…+", "", t)
    t = re.sub(r"…+$", "。", t)
    t = re.sub(r"…+", "，", t)
    t = re.sub(r"，+", "，", t)
    t = re.sub(r"。，", "。", t)
    t = re.sub(r"；，", "；", t)
    t = re.sub(r"：，", "：", t)
    return t.strip()


def normalize_and_trim(audio: np.ndarray, sr: int = 24000) -> np.ndarray:
    y = np.asarray(audio, dtype=np.float32).flatten()
    y = y - float(np.mean(y))
    n = len(y)
    if n == 0:
        return y
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    spec = np.fft.rfft(y)
    hp = np.clip((freqs - 50.0) / 30.0, 0.0, 1.0)
    y = np.fft.irfft(spec * hp, n=n).astype(np.float32)

    abs_y = np.abs(y)
    thr = max(0.008, float(np.max(abs_y)) * 0.015)
    nz = np.where(abs_y > thr)[0]
    if len(nz) > 0:
        start = max(0, int(nz[0]) - int(sr * 0.045))
        end = min(n, int(nz[-1]) + int(sr * 0.12))
        y = y[start:end]

    fade = min(int(sr * 0.012), len(y) // 4)
    if fade > 0:
        y[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        y[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)

    peak = float(np.max(np.abs(y))) if len(y) > 0 else 0.0
    if peak > 1e-6:
        y = y * (0.85 / peak)
    return np.clip(y, -0.98, 0.98)


def save_m4a(y: np.ndarray, sr: int, dst: Path):
    tmp = dst.with_suffix(".tmp.wav")
    sf.write(str(tmp), y, sr, subtype="PCM_16")
    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-c", "1", "-b", "64000", str(tmp), str(dst)],
        check=True,
    )
    tmp.unlink(missing_ok=True)


def synth_one(model, ref_mx, text: str, seed: int, max_tokens: int):
    mx.random.seed(seed)
    res = list(
        model.generate(
            text=text,
            lang_code="Chinese",
            ref_audio=ref_mx,
            ref_text=REF_TEXT,
            temperature=0.58,
            top_p=0.90,
            repetition_penalty=1.5,
            max_tokens=max_tokens,
            verbose=False,
        )
    )
    parts = [np.asarray(r.audio, dtype=np.float32).flatten() for r in res]
    sr = getattr(res[0], "sample_rate", 24000) or 24000
    y = np.concatenate(parts) if len(parts) > 1 else parts[0]
    return normalize_and_trim(y, sr), sr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids", nargs="*", type=int)
    ap.add_argument("--seed-offset", type=int, default=0)
    args = ap.parse_args()

    rows = []
    for raw in (VOICE_DIR / "lines.tsv").read_text(encoding="utf-8").splitlines():
        if not raw.strip():
            continue
        i_s, role, text = raw.split("\t", 2)
        if role == "narrator":
            rows.append((int(i_s), text))

    if args.ids:
        want = set(args.ids)
        rows = [(i, t) for i, t in rows if i in want]

    t0 = time.time()
    model = load_model(MODEL_ID)
    a, sr = sf.read(str(REF_WAV), dtype="float32")
    if a.ndim > 1:
        a = a.mean(axis=1)
    ref_mx = mx.array(a)
    print(f"Loaded Base model in {time.time() - t0:.1f}s, generating {len(rows)} Narrator lines...", flush=True)

    for idx, (lid, raw_text) in enumerate(rows, 1):
        t = clean(raw_text)
        if not re.search(r"[\u4e00-\u9fff]", t):
            continue
        zh_cnt = len(re.findall(r"[\u4e00-\u9fff]", t))
        max_tok = max(96, min(768, int((zh_cnt * 0.55 + 4.0) * 12)))

        ts = time.time()
        y, sr = synth_one(model, ref_mx, t, seed=4000 + lid * 11 + args.seed_offset, max_tokens=max_tok)
        dur = len(y) / sr
        min_exp = max(0.45, zh_cnt * 0.14)
        max_exp = max(3.5, zh_cnt * 0.62 + 2.5)
        if dur < min_exp or dur > max_exp:
            print(f"  ! narr id={lid} dur={dur:.2f}s out of [{min_exp:.2f}, {max_exp:.2f}], retrying...", flush=True)
            y, sr = synth_one(model, ref_mx, t, seed=8500 + lid * 19 + args.seed_offset, max_tokens=max_tok)
            dur = len(y) / sr

        dst = VOICE_DIR / f"{lid}.m4a"
        save_m4a(y, sr, dst)
        print(f"[{idx}/{len(rows)}] narr id={lid:3d} ({dur:4.2f}s, {time.time()-ts:3.1f}s) | {t}", flush=True)

    print(f"\nFinished {len(rows)} Narrator lines in {time.time() - t0:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
