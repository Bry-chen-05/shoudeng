#!/usr/bin/env python3
"""
Generate complete English voice acting for 《寿灯 · 祠堂十日 / Life Lamp》
using local Apple Silicon MLX Qwen3-TTS-1.7B:
  1. Design 7 cinematic English character reference voices via VoiceDesign-bf16:
     - Grandfather Stage 1 (Days 1-4): dry aged steady elder
     - Grandfather Stage 2 (Days 5-7): bedridden weaker raspier elder
     - Grandfather Stage 3 (Days 8-10): dying fragile deathbed elder
     - Narrator: calm, understated male literary narrator
     - Father: weary, earnest middle-aged man
     - Mother: gentle, grieving warm woman
     - Boy (Little An / Well Boy): soft innocent 7-year-old child
  2. Clone each character cleanly across all ~299 active lines in assets/voice/lines.tsv
     mapped through js/i18n.js into compact 24kbps mono AAC (.m4a) under assets/voice_en/.
"""
import argparse
import gc
import re
import subprocess
import time
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model

ROOT = Path(__file__).resolve().parent.parent
VOICE_ZH_DIR = ROOT / "assets" / "voice"
VOICE_EN_DIR = ROOT / "assets" / "voice_en"
REF_DIR = ROOT / "tools" / "qwen3_candidates_en"
VOICE_EN_DIR.mkdir(parents=True, exist_ok=True)
REF_DIR.mkdir(parents=True, exist_ok=True)

VD_MODEL = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16"
BASE_MODEL = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16"

# Grandpa progressive illness stages (exact mirror of gen_grandpa_qwen3_progressive.py + 362-371)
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

# Reference voice designs (saved permanently in tools/qwen3_candidates_en/)
VOICE_SPECS = {
    "grandpa_s1": {
        "seed": 101,
        "temp": 0.68,
        "text": "You are here? First, read the rules posted by the front door. One lamp per soul. While the flame burns, they live.",
        "instruct": (
            "A 75-year-old grandfather speaking clear, natural American English. "
            "Weathered, dry, slightly raspy aged voice, calm and solemn like a classic cinema elder. "
            "Unhurried, crisp articulation, never muddy or booming, carrying quiet authority and old fatigue."
        ),
    },
    "grandpa_s2": {
        "seed": 202,
        "temp": 0.72,
        "text": "You are here... watch the lamps for me. I cannot get up today... Every inch of wick has somewhere to go.",
        "instruct": (
            "A frail 76-year-old bedridden grandfather speaking clear, natural English. "
            "Noticeably weaker, breathier, dry raspy old voice with tired pauses and subtle frailty. "
            "Soft, weary, halting, speaking with effort yet every single word stays clear and intelligible."
        ),
    },
    "grandpa_s3": {
        "seed": 303,
        "temp": 0.72,
        "text": "I lied to them all... There is no borrowing lifespan. I just... could not bear to let Ping go.",
        "instruct": (
            "A dying 78-year-old grandfather on his deathbed speaking clear, natural English. "
            "Very fragile, dry raspy, whisper-weak and deeply sorrowful voice, short of breath and exhausted, "
            "slow halting cadence as if spending his last breath, yet every word remains crisp and heartbreaking."
        ),
    },
    "narrator": {
        "seed": 404,
        "temp": 0.62,
        "text": "Twenty-first of the twelfth lunar month, dawn. In the main hall of the Shen ancestral house, a single shaft of winter light falls through the lattice.",
        "instruct": (
            "A calm, composed male narrator in his mid-30s speaking neutral, clear English. "
            "Intimate, understated literary film narration. Warm low-mid timbre, gentle gravity, "
            "unhurried natural pacing, completely natural and human with zero robotic cadence."
        ),
    },
    "father": {
        "seed": 505,
        "temp": 0.66,
        "text": "Ancestors above, if you must take a life, take mine. Please spare little An.",
        "instruct": (
            "A weary middle-aged father in his late 30s speaking natural English. "
            "Deep, earnest, restrained male voice carrying quiet grief, exhaustion, and fierce protective love. "
            "Realistic dramatic film delivery, intimate and grounded."
        ),
    },
    "mother": {
        "seed": 606,
        "temp": 0.68,
        "text": "Ping? Is that you? Mother will cut an extra inch of wick for you this year.",
        "instruct": (
            "A gentle, sorrowful mother in her mid-30s speaking soft, clear English. "
            "Warm tender female voice tinged with quiet, long-held grief and aching affection. "
            "Hushed, intimate, deeply human film acting."
        ),
    },
    "boy": {
        "seed": 707,
        "temp": 0.70,
        "text": "Big brother, where is your home? Mother said I used to have an older brother.",
        "instruct": (
            "A 7-year-old boy speaking clear, soft, natural English. "
            "Innocent, gentle young child voice, slightly hushed and curious with a faint wistful tone "
            "in a quiet old house. Natural child speech, never shrill or cartoonish."
        ),
    },
}

FALLBACK_EN = {
    "（祖父的木箱，上着一把三位数的铜锁。）": "Grandfather's wooden chest is sealed with a brass dial lock.",
}


def load_i18n_dict():
    src = (ROOT / "js" / "i18n.js").read_text(encoding="utf-8")
    d = {}
    # Parse single-quoted key: value pairs in D = { ... };
    for m in re.finditer(r"'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'", src):
        k = m.group(1).replace("\\'", "'").replace('\\"', '"')
        v = m.group(2).replace("\\'", "'").replace('\\"', '"')
        d[k] = v
    return d


def zh_to_en(text: str, i18n: dict) -> str:
    if text in i18n:
        return i18n[text]
    if text in FALLBACK_EN:
        return FALLBACK_EN[text]
    # Handle lines.tsv where <br> was replaced by "，" (so "。，" / "；，" / "，，")
    for sep, suffix in (("。，", "。"), ("；，", "；"), ("，，", "，")):
        if sep in text:
            a, b = text.split(sep, 1)
            a_key = a + suffix
            if a_key in i18n and b in i18n:
                return f"{i18n[a_key]} {i18n[b]}"
    cand_br = text.replace("，，", "，<br>").replace("。，", "。<br>").replace("；，", "；<br>")
    if cand_br in i18n:
        return i18n[cand_br]
    norm_t = re.sub(r"\s+", "", text)
    for k, v in i18n.items():
        if "<br>" in k and re.sub(r"\s+", "", k.replace("<br>", "，")) == norm_t:
            return v
    return ""


def clean_en_for_tts(t: str) -> str:
    t = t.replace("<br>", " ")
    t = t.replace("&nbsp;", " ")
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"\*cough\*", "...", t, flags=re.I)
    t = t.replace("(", "").replace(")", "").replace("（", "").replace("）", "")
    t = t.replace("—", ", ").replace("–", ", ")
    t = re.sub(r"^\.\.\.\s*", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def normalize_and_trim(y: np.ndarray, sr: int = 24000) -> np.ndarray:
    y = np.asarray(y, dtype=np.float32).flatten()
    if len(y) == 0:
        return y
    y = y - float(np.mean(y))
    freqs = np.fft.rfftfreq(len(y), 1.0 / sr)
    spec = np.fft.rfft(y)
    hp = np.clip((freqs - 50.0) / 35.0, 0.0, 1.0)
    y = np.fft.irfft(spec * hp, n=len(y)).astype(np.float32)
    peak = float(np.max(np.abs(y)))
    if peak > 1e-6:
        idx = np.where(np.abs(y) > peak * 0.014)[0]
        if len(idx) > 0:
            s = max(0, int(idx[0]) - int(0.03 * sr))
            e = min(len(y), int(idx[-1]) + int(0.08 * sr))
            y = y[s:e]
        peak = float(np.max(np.abs(y)))
        if peak > 1e-6:
            y = y * (0.86 / peak)
    return np.clip(y, -0.98, 0.98)


def save_m4a_compact(y: np.ndarray, sr: int, dst: Path):
    tmp = dst.with_suffix(".tmp.wav")
    sf.write(str(tmp), y, sr, subtype="PCM_16")
    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-b", "24000", "-c", "1", str(tmp), str(dst)],
        check=True,
    )
    tmp.unlink(missing_ok=True)


def ensure_references(force_refs: bool = False):
    missing = [k for k in VOICE_SPECS if force_refs or not (REF_DIR / f"en_{k}.wav").exists()]
    if not missing:
        print("All 7 English reference WAVs already exist, skipping VoiceDesign.", flush=True)
        return
    t0 = time.time()
    print(f"Loading VoiceDesign model to craft {len(missing)} English reference voices...", flush=True)
    vd = load_model(VD_MODEL)
    for k in missing:
        sp = VOICE_SPECS[k]
        mx.random.seed(sp["seed"])
        ts = time.time()
        res = list(
            vd.generate_voice_design(
                text=sp["text"],
                language="English",
                instruct=sp["instruct"],
                temperature=sp["temp"],
                top_p=0.90,
                repetition_penalty=1.22,
                max_tokens=210,
                verbose=False,
            )
        )
        parts = [np.asarray(r.audio, dtype=np.float32).flatten() for r in res]
        sr = getattr(res[0], "sample_rate", 24000) or 24000
        y = normalize_and_trim(np.concatenate(parts) if len(parts) > 1 else parts[0], sr)
        wav = REF_DIR / f"en_{k}.wav"
        sf.write(str(wav), y, sr, subtype="PCM_16")
        print(f"  Designed ref en_{k}.wav ({len(y)/sr:.2f}s) in {time.time()-ts:.1f}s", flush=True)
    del vd
    gc.collect()
    mx.clear_cache()
    print(f"Reference voice design complete in {time.time()-t0:.1f}s\n", flush=True)


def role_key_for(lid: int, role: str) -> str:
    if role == "grandpa":
        if lid in STAGE1_IDS:
            return "grandpa_s1"
        if lid in STAGE2_IDS:
            return "grandpa_s2"
        if lid in STAGE3_IDS:
            return "grandpa_s3"
        return "grandpa_s2"
    if role in ("narrator", "father", "mother", "boy"):
        return role
    return "narrator"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids", nargs="*", type=int)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--force-refs", action="store_true")
    args = ap.parse_args()

    i18n = load_i18n_dict()
    rows = []
    unmapped = []
    for raw in (VOICE_ZH_DIR / "lines.tsv").read_text(encoding="utf-8").splitlines():
        if not raw.strip():
            continue
        i_s, role, zh = raw.split("\t", 2)
        lid = int(i_s)
        if not (VOICE_ZH_DIR / f"{lid}.m4a").exists():
            continue
        en_raw = zh_to_en(zh, i18n)
        en = clean_en_for_tts(en_raw)
        if not re.search(r"[A-Za-z]", en):
            unmapped.append((lid, role, zh, en_raw))
            continue
        rows.append((lid, role, zh, en))

    if unmapped:
        print(f"WARNING: {len(unmapped)} lines had no English words (skipping):", flush=True)
        for u in unmapped:
            print(" ", u, flush=True)

    if args.ids:
        want = set(args.ids)
        rows = [r for r in rows if r[0] in want]

    todo = [r for r in rows if args.force or not ((VOICE_EN_DIR / f"{r[0]}.m4a").exists() and (VOICE_EN_DIR / f"{r[0]}.m4a").stat().st_size > 800)]
    print(f"Total active English lines: {len(rows)} | To generate now: {len(todo)}", flush=True)
    if not todo:
        print("All English voice files already generated!", flush=True)
        return

    ensure_references(force_refs=args.force_refs)

    t0 = time.time()
    print(f"Loading Base cloning model: {BASE_MODEL}", flush=True)
    model = load_model(BASE_MODEL)
    refs_mx = {}
    for k in VOICE_SPECS:
        a, _ = sf.read(str(REF_DIR / f"en_{k}.wav"), dtype="float32")
        if a.ndim > 1:
            a = a.mean(axis=1)
        refs_mx[k] = mx.array(a)

    print(f"Base model loaded in {time.time()-t0:.1f}s. Synthesizing {len(todo)} English lines...", flush=True)
    for idx, (lid, role, zh, en) in enumerate(todo, 1):
        rk = role_key_for(lid, role)
        ref_text = VOICE_SPECS[rk]["text"]
        words = len(re.findall(r"[A-Za-z0-9']+", en))
        max_tok = max(96, min(720, int((words * 0.65 + 4.5) * 12)))
        ts = time.time()

        def synth(seed):
            mx.random.seed(seed)
            res = list(
                model.generate(
                    text=en,
                    lang_code="English",
                    ref_audio=refs_mx[rk],
                    ref_text=ref_text,
                    temperature=0.60 if rk == "narrator" else 0.64,
                    top_p=0.90,
                    repetition_penalty=1.45,
                    max_tokens=max_tok,
                    verbose=False,
                )
            )
            parts = [np.asarray(r.audio, dtype=np.float32).flatten() for r in res]
            sr = getattr(res[0], "sample_rate", 24000) or 24000
            y = np.concatenate(parts) if len(parts) > 1 else parts[0]
            return normalize_and_trim(y, sr), sr

        y, sr = synth(6000 + lid * 13)
        dur = len(y) / sr
        min_exp = max(0.35, words * 0.16)
        max_exp = max(3.5, words * 0.85 + 2.5)
        if dur < min_exp or dur > max_exp:
            y, sr = synth(9700 + lid * 17)
            dur = len(y) / sr

        dst = VOICE_EN_DIR / f"{lid}.m4a"
        save_m4a_compact(y, sr, dst)
        print(f"[{idx:3d}/{len(todo)}] {rk:10s} id={lid:3d} ({dur:4.2f}s, {time.time()-ts:3.1f}s) | {en[:75]}", flush=True)

    print(f"\nDONE! Generated {len(todo)} English voice lines in {time.time()-t0:.1f}s.", flush=True)


if __name__ == "__main__":
    main()
