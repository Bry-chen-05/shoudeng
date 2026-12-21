#!/usr/bin/env python3
"""
Batch-generate all 84 active Grandpa spoken lines with 3-stage progressive decline
matching Grandpa's burning life-lamp wick across Days 1-10:
  - Stage 1 (Days 1-4, wick 1.9->1.6): V3-B (grandpa_ref_b.wav) — lean, dry-aged, still holding up
  - Stage 2 (Days 5-7, wick 1.5->1.2): V3-A (grandpa_ref_a.wav) — bedridden, noticeably weaker & raspier
  - Stage 3 (Days 8-10, wick 1.1->0.9): V3-C (grandpa_ref_c.wav) — critically ill, heavy deathbed rasp

Uses mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16 with ICL voice cloning.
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
REF_DIR = ROOT / "tools" / "qwen3_candidates"
TEST_DIR = ROOT / "tools" / "qwen3_test"

MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16"

REF_TEXT = "来了？先把正门边那块木板上的规矩，看一遍。续寿是我编的，我只是，舍不得他。"

STAGE_REFS = {
    1: REF_DIR / "grandpa_ref_b.wav",  # V3-B: Days 1-4
    2: REF_DIR / "grandpa_ref_a.wav",  # V3-A: Days 5-7 (bedridden bridge)
    3: REF_DIR / "grandpa_ref_c.wav",  # V3-C: Days 8-10 (dying / finale)
}

# Exact Day-stage assignment for every active spoken Grandpa line ID
STAGE1_IDS = {
    3, 4, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 43, 44,
    45, 46, 48, 49, 50, 51, 52,
    156, 157, 158, 159, 162, 166, 167, 168, 169, 180, 181, 182,
    243, 283, 284,
    327, 333, 334, 335, 336, 337, 351, 353, 362, 363, 364,
}
STAGE2_IDS = {
    13, 53, 54, 56, 59,
    196, 197, 198, 199, 200, 201, 202, 203, 204,
    328, 339, 340, 341, 352, 354, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 378, 379, 380,
}
STAGE3_IDS = {
    18, 23, 26, 58, 61, 62, 63, 64, 65, 66, 67,
    217, 228, 229,
    329, 330, 342, 343, 344, 345, 346, 347,
}

ALL_ACTIVE_IDS = STAGE1_IDS | STAGE2_IDS | STAGE3_IDS


def stage_for_id(i: int) -> int:
    if i in STAGE1_IDS:
        return 1
    if i in STAGE2_IDS:
        return 2
    if i in STAGE3_IDS:
        return 3
    return 0


def clean_for_qwen(text: str) -> str:
    t = re.sub(r"<br>", "，", text)
    t = re.sub(r"<[^>]+>", "", t)
    t = t.replace("〇", "零")
    # Convert leading ellipses cleanly so model doesn't babble before first word
    t = re.sub(r"^…+", "", t)
    # Collapse trailing ellipses to a clean period
    t = re.sub(r"…+$", "。", t)
    # Mid-sentence ellipses -> comma/pause for clean prosody without weird filler sounds
    t = re.sub(r"…+", "，", t)
    t = re.sub(r"，+", "，", t).strip()
    return t


def normalize_and_trim(audio: np.ndarray, sr: int = 24000) -> np.ndarray:
    y = np.asarray(audio, dtype=np.float32).flatten()
    y = y - float(np.mean(y))
    n = len(y)
    if n == 0:
        return y
    # Gentle sub-45Hz DC/rumble rolloff only (zero timbre coloring)
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    spec = np.fft.rfft(y)
    hp = np.clip((freqs - 40.0) / 30.0, 0.0, 1.0)
    y = np.fft.irfft(spec * hp, n=n).astype(np.float32)

    # Trim excessive leading/trailing dead silence (>80ms), keep natural 40ms breath pad
    abs_y = np.abs(y)
    thr = max(0.008, float(np.max(abs_y)) * 0.015)
    nz = np.where(abs_y > thr)[0]
    if len(nz) > 0:
        pad = int(sr * 0.05)
        start = max(0, int(nz[0]) - pad)
        end = min(n, int(nz[-1]) + int(sr * 0.12))
        y = y[start:end]

    # Gentle 10ms fade-in/out to prevent clicks
    fade = min(int(sr * 0.012), len(y) // 4)
    if fade > 0:
        y[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        y[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)

    peak = float(np.max(np.abs(y))) if len(y) > 0 else 0.0
    if peak > 1e-6:
        y = y * (0.88 / peak)
    return np.clip(y, -0.98, 0.98)


def save_m4a(y: np.ndarray, sr: int, dst: Path):
    tmp = dst.with_suffix(".wav")
    sf.write(str(tmp), y, sr, subtype="PCM_16")
    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-c", "1", "-b", "64000", str(tmp), str(dst)],
        check=True,
    )
    tmp.unlink(missing_ok=True)


def synth_one(model, ref_audio_mx, text: str, seed: int, max_tokens: int = 1024):
    mx.random.seed(seed)
    results = list(
        model.generate(
            text=text,
            lang_code="Chinese",
            ref_audio=ref_audio_mx,
            ref_text=REF_TEXT,
            temperature=0.62,
            top_p=0.90,
            repetition_penalty=1.5,
            max_tokens=max_tokens,
            verbose=False,
        )
    )
    parts = [np.asarray(r.audio, dtype=np.float32).flatten() for r in results]
    sr = getattr(results[0], "sample_rate", 24000) or 24000
    y = np.concatenate(parts) if len(parts) > 1 else parts[0]
    return normalize_and_trim(y, sr), sr


def load_ref_mx(path: Path) -> mx.array:
    a, sr = sf.read(str(path), dtype="float32")
    if a.ndim > 1:
        a = a.mean(axis=1)
    if sr != 24000:
        a = np.interp(np.arange(0, len(a), sr / 24000.0), np.arange(len(a)), a).astype(np.float32)
    return mx.array(a)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--test", action="store_true", help="Generate 3 test samples (1 per stage) into tools/qwen3_test")
    ap.add_argument("--ids", nargs="*", type=int, help="Specific line IDs to regenerate")
    ap.add_argument("--seed-offset", type=int, default=0, help="Offset added to line seed for retrying specific lines")
    ap.add_argument("--all", action="store_true", help="Regenerate all 84 active Grandpa lines")
    args = ap.parse_args()

    lines = {}
    for raw in (VOICE_DIR / "lines.tsv").read_text(encoding="utf-8").splitlines():
        if not raw.strip():
            continue
        i_s, role, text = raw.split("\t", 2)
        lines[int(i_s)] = (role, text)

    t0 = time.time()
    print(f"Loading Base cloning model: {MODEL_ID}", flush=True)
    model = load_model(MODEL_ID)
    print(f"Model loaded in {time.time() - t0:.1f}s", flush=True)

    refs = {st: load_ref_mx(p) for st, p in STAGE_REFS.items()}

    if args.test:
        TEST_DIR.mkdir(parents=True, exist_ok=True)
        test_ids = [31, 54, 63]  # Day 1 (S1), Day 5 (S2), Day 8 (S3)
        for lid in test_ids:
            st = stage_for_id(lid)
            raw_text = lines[lid][1]
            clean = clean_for_qwen(raw_text)
            ts = time.time()
            y, sr = synth_one(model, refs[st], clean, seed=1000 + lid + args.seed_offset)
            dst = TEST_DIR / f"test_s{st}_{lid}.m4a"
            save_m4a(y, sr, dst)
            print(f"[TEST S{st}] id={lid} ({len(y)/sr:.2f}s, {time.time()-ts:.1f}s): {clean}", flush=True)
        return

    target_ids = sorted(args.ids) if args.ids else (sorted(ALL_ACTIVE_IDS) if args.all else [])
    if not target_ids:
        print("Specify --test, --all, or --ids <id...>")
        return

    done = 0
    for lid in target_ids:
        if lid not in lines or lines[lid][0] != "grandpa":
            print(f"Skipping non-grandpa id={lid}")
            continue
        st = stage_for_id(lid)
        if st == 0:
            print(f"Skipping inactive clue id={lid}")
            continue
        raw_text = lines[lid][1]
        clean = clean_for_qwen(raw_text)
        if not re.search(r"[\u4e00-\u9fff]", clean):
            continue

        # Reasonable max_tokens cap to guard against runaway silence/babble
        zh_cnt = len(re.findall(r"[\u4e00-\u9fff]", clean))
        # 12Hz codec = 12 tokens/sec; generous ~0.65s/char + 4s margin
        max_tok = max(96, min(768, int((zh_cnt * 0.65 + 4.5) * 12)))

        ts = time.time()
        y, sr = synth_one(model, refs[st], clean, seed=2000 + lid * 13 + args.seed_offset, max_tokens=max_tok)
        dur = len(y) / sr
        # Simple sanity retry if abnormally short or long
        min_exp = max(0.45, zh_cnt * 0.14)
        max_exp = max(3.5, zh_cnt * 0.72 + 2.5)
        if dur < min_exp or dur > max_exp:
            print(f"  ! id={lid} dur={dur:.2f}s out of [{min_exp:.2f}, {max_exp:.2f}], retrying...", flush=True)
            y, sr = synth_one(model, refs[st], clean, seed=9000 + lid * 17 + args.seed_offset, max_tokens=max_tok)
            dur = len(y) / sr

        dst = VOICE_DIR / f"{lid}.m4a"
        save_m4a(y, sr, dst)
        done += 1
        print(f"[{done}/{len(target_ids)}] S{st} id={lid:3d} ({dur:4.2f}s, {time.time()-ts:4.1f}s) | {clean}", flush=True)

    print(f"\nFinished {done} Grandpa lines in {time.time() - t0:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
