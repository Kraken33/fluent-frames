#!/usr/bin/env python3
"""
Synthesizes 100%-voice-consistent US English narration for `ep03-happy-rain`
using the locked channel host anchor (`config/alex_voice_ref.wav`) via Qwen3-TTS
Base Clone on Apple Silicon (MLX), with phonetic CEFR spellings ("Ay-one".."See-one").

Run with:
  HF_HOME="/Volumes/P7/Dev/HuggingFace-Cache" \
  /Volumes/P7/Dev/qwen3-tts/.venv/bin/python episodes/ep03-happy-rain/voice/build_voice_qwen3.py
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import wave

os.environ.setdefault("HF_HOME", "/Volumes/P7/Dev/HuggingFace-Cache")

import mlx.core as mx
import numpy as np
from mlx_audio.tts.utils import load_model
from mlx_audio.utils import load_audio

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
from dsp import SR, write_wav

BASE_MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit"
REF_WAV = os.path.join(ROOT, "config", "alex_voice_ref.wav")
REF_TXT = os.path.join(ROOT, "config", "alex_voice_ref.txt")

# Clean broadcast vocal finishing matching Ep01/Ep02 host timbre
FFMPEG_VOCAL_CHAIN = (
    f"aresample={SR},"
    "highpass=f=80,"
    "equalizer=f=160:width_type=q:width=1.1:g=1.4,"
    "equalizer=f=380:width_type=q:width=1.4:g=-1.4,"
    "equalizer=f=3200:width_type=q:width=1.2:g=1.6,"
    "lowpass=f=15000,"
    "aecho=0.93:0.90:15|27:0.035|0.018,"
    "acompressor=threshold=-18dB:ratio=2.3:attack=12:release=110:makeup=1.8"
)

# (beat_key, [(spoken_text, display_text, accent_phrases, pause_after_s), ...])
BEATS = [
    (
        "hook",
        [
            (
                "Stop saying, I'm happy.",
                'Stop saying, "I\'m happy."',
                ["happy"],
                0.28,
            ),
            (
                "Watch how one lucky day goes from Ay-one to See-one English, and see where your level stops.",
                "Watch how one lucky day goes from A1 to C1 English, and see where your level stops.",
                ["A1", "C1"],
                0.48,
            ),
        ],
    ),
    (
        "a1",
        [
            (
                "Level Ay-one: happy. Nine ay-em, you find a twenty-dollar bill in your coat pocket.",
                "Level A1: happy. 9 AM, you find a $20 bill in your coat pocket.",
                ["happy"],
                0.24,
            ),
            (
                "I'm happy. Simple, basic, everyone knows it.",
                '"I\'m happy." Simple, basic — everyone knows it.',
                ["happy"],
                0.48,
            ),
        ],
    ),
    (
        "a2",
        [
            (
                "Level Ay-two: delighted. Eleven thirty, the barista gives you your favorite coffee completely free.",
                "Level A2: delighted. 11:30, the barista gives you your favorite coffee completely free.",
                ["delighted"],
                0.24,
            ),
            (
                "I'm delighted! Warmer and more polite than happy, real, genuine pleasure.",
                '"I\'m delighted!" Warmer and more polite than happy — real, genuine pleasure.',
                ["delighted"],
                0.48,
            ),
        ],
    ),
    (
        "b1",
        [
            (
                "Level Bee-one: thrilled. Two pee-em, your boss approves your two-week paid vacation on the spot.",
                "Level B1: thrilled. 2 PM, your boss approves your two-week paid vacation on the spot.",
                ["thrilled"],
                0.26,
            ),
            (
                "I'm thrilled! Use thrilled when happiness mixes with pure excitement.",
                '"I\'m thrilled!" Use thrilled when happiness mixes with pure excitement.',
                ["thrilled"],
                0.50,
            ),
        ],
    ),
    (
        "b2",
        [
            (
                "Level Bee-two: ecstatic. Six pee-em, you open your inbox and get an offer for your dream job.",
                "Level B2: ecstatic. 6 PM, you open your inbox and get an offer for your dream job.",
                ["ecstatic"],
                0.26,
            ),
            (
                "I'm literally ecstatic right now! Overwhelming, electric joy, you can't stop smiling.",
                '"I\'m literally ecstatic right now!" Overwhelming, electric joy — you can\'t stop smiling.',
                ["ecstatic"],
                0.52,
            ),
        ],
    ),
    (
        "c1",
        [
            (
                "Level See-one: over the moon. Nine pee-em, at the airport gate, they upgrade your flight to first class for free!",
                "Level C1: over the moon. 9 PM, at the airport gate, they upgrade your flight to first class for free!",
                ["over the moon"],
                0.32,
            ),
            (
                "I'm over the moon! Is this even real life? That's peak native joy.",
                '"I\'m over the moon — is this even real life?!" That\'s peak native joy.',
                ["over the moon"],
                0.54,
            ),
        ],
    ),
    (
        "quiz_q",
        [
            (
                "Quick test: which Bee-two word means overwhelming, electric joy when you can't stop smiling?",
                "Quick test: which B2 word means overwhelming, electric joy when you can't stop smiling?",
                ["B2"],
                1.65,
            ),
        ],
    ),
    (
        "quiz_a",
        [
            (
                "Ecstatic!",
                "Ecstatic!",
                ["Ecstatic"],
                0.34,
            ),
        ],
    ),
    (
        "cta",
        [
            (
                "Follow and hit like right here for more videos, and comment which level you reached!",
                "Follow and hit like right here for more videos — and comment which level you reached!",
                ["Follow", "like"],
                0.95,
            ),
        ],
    ),
]


def clean_tok(s: str) -> str:
    return re.sub(r"[^a-z0-9']", "", s.lower())


def mark_accents(seg_words: list[dict], accent_phrases: list[str]) -> None:
    toks = [clean_tok(w["w"]) for w in seg_words]
    for phrase in accent_phrases:
        p_toks = [clean_tok(p) for p in phrase.split() if clean_tok(p)]
        if not p_toks:
            continue
        k = len(p_toks)
        for i in range(len(toks) - k + 1):
            if toks[i : i + k] == p_toks:
                for j in range(i, i + k):
                    seg_words[j]["accent"] = True


def process_vocal(raw: np.ndarray, native_sr: int) -> np.ndarray:
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        pcm16 = np.clip(raw * 32767.0, -32768, 32767).astype(np.int16)
        with wave.open(tmp_wav, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(native_sr)
            wf.writeframes(pcm16.tobytes())

        proc = subprocess.run(
            [
                "ffmpeg", "-y", "-i", tmp_wav,
                "-af", FFMPEG_VOCAL_CHAIN,
                "-f", "f32le", "-ar", str(SR), "-ac", "1", "pipe:1",
                "-loglevel", "error",
            ],
            stdout=subprocess.PIPE,
            check=True,
        )
        y = np.frombuffer(proc.stdout, dtype=np.float32).copy()
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)

    idx = np.where(np.abs(y) > 0.005)[0]
    if len(idx) > 0:
        i0 = max(0, int(idx[0]) - int(0.025 * SR))
        i1 = min(len(y), int(idx[-1]) + int(0.065 * SR))
        y = y[i0:i1]

    rms = float(np.sqrt(np.mean(y ** 2)) + 1e-9)
    y = y * (0.145 / rms)
    y = np.tanh(y * 1.10) / np.tanh(1.10)
    return y.astype(np.float32)


def align_words_energy_aware(y: np.ndarray, display_text: str, t_start: float) -> list[dict]:
    tokens = [tok for tok in re.findall(r"[^\s]+", display_text) if tok != "—"]
    if not tokens:
        return []

    dur = len(y) / SR
    hop = int(0.01 * SR)
    n_frames = max(1, len(y) // hop)
    frame_rms = np.array(
        [np.sqrt(np.mean(y[i * hop : (i + 1) * hop] ** 2)) for i in range(n_frames)],
        dtype=np.float32,
    )
    thresh = max(0.015, float(np.percentile(frame_rms, 30)) * 0.45)
    active = np.where(frame_rms > thresh, 1.0, 0.06).astype(np.float32)
    cdf = np.cumsum(active)
    cdf /= max(float(cdf[-1]), 1e-6)

    weights = [
        max(
            2.0,
            len(re.sub(r"[^a-zA-Z0-9]", "", tok))
            + (1.6 if re.search(r"[.!?]$", tok) else 0.8 if re.search(r"[,;:]$", tok) else 0.0),
        )
        for tok in tokens
    ]
    total_w = sum(weights)

    out: list[dict] = []
    cum_w = 0.0
    for tok, w in zip(tokens, weights):
        f0 = cum_w / total_w
        cum_w += w
        f1 = cum_w / total_w
        i0 = int(np.searchsorted(cdf, f0))
        i1 = int(np.searchsorted(cdf, f1))
        s = t_start + min(dur, (i0 * hop) / SR)
        e = t_start + min(dur, max((i0 + 3) * hop, i1 * hop) / SR)
        if e <= s + 0.04:
            e = min(t_start + dur, s + 0.06)
        out.append({"w": tok, "s": round(s, 3), "e": round(e, 3)})
    return out


def synth_cloned(model, ref_audio_arr, ref_text: str, text: str, seed: int) -> np.ndarray:
    mx.random.seed(seed)
    results = list(
        model.generate(
            text=text,
            ref_audio=ref_audio_arr,
            ref_text=ref_text,
            lang_code="english",
            temperature=0.60,
            top_p=0.9,
            repetition_penalty=1.08,
        )
    )
    chunks = [np.asarray(r.audio, dtype=np.float32).reshape(-1) for r in results]
    raw = np.concatenate(chunks) if chunks else np.zeros(int(model.sample_rate * 0.5), dtype=np.float32)
    return process_vocal(raw, model.sample_rate)


def find_word_time(words: list[dict], target: str, t_min: float, t_max: float, fallback: float) -> float:
    tgt = clean_tok(target)
    for w in words:
        if t_min <= w["s"] <= t_max and clean_tok(w["w"]) == tgt:
            return round(w["s"], 3)
    return round(fallback, 3)


def main() -> None:
    if not (os.path.exists(REF_WAV) and os.path.exists(REF_TXT)):
        raise FileNotFoundError(f"Missing locked host voice reference: {REF_WAV}")
    with open(REF_TXT, encoding="utf-8") as f:
        ref_text = f.read().strip()

    print(f"Loading Qwen3-TTS Base clone model: {BASE_MODEL_ID}")
    t0 = time.perf_counter()
    model = load_model(BASE_MODEL_ID)
    print(f"Loaded Base model in {time.perf_counter() - t0:.1f}s (sr={model.sample_rate} Hz)")
    ref_audio_arr = load_audio(REF_WAV, sample_rate=model.sample_rate)

    all_audio: list[np.ndarray] = []
    all_words: list[dict] = []
    timeline: dict[str, float | int] = {}

    lead_in = 0.20
    all_audio.append(np.zeros(int(round(lead_in * SR)), dtype=np.float32))
    cursor = lead_in

    clause_idx = 0
    for beat_key, clauses in BEATS:
        beat_start = cursor
        beat_words: list[dict] = []

        for idx_in_beat, (spoken, display, accents, pause_after) in enumerate(clauses):
            clause_idx += 1
            print(f"[{clause_idx}] ({beat_key}) Cloning: {spoken[:76]}...")
            y = synth_cloned(model, ref_audio_arr, ref_text, spoken, seed=6300 + clause_idx)
            dur = len(y) / SR
            c_start = cursor
            c_end = cursor + dur
            print(f"    -> {dur:.2f}s")

            cw = align_words_energy_aware(y, display, c_start)
            mark_accents(cw, accents)
            beat_words.extend(cw)

            if beat_key == "hook" and idx_in_beat == 0:
                timeline["hook_zoom_start"] = round(c_end + 0.05, 3)

            all_audio.append(y)
            all_audio.append(np.zeros(int(round(pause_after * SR)), dtype=np.float32))
            cursor = c_end + pause_after

        beat_end = cursor
        timeline[f"{beat_key}_start"] = round(beat_start, 3)
        timeline[f"{beat_key}_end"] = round(beat_end, 3)
        first_accent = next((w["s"] for w in beat_words if w.get("accent")), beat_start)
        timeline[f"{beat_key}_phrase"] = round(first_accent, 3)
        all_words.extend(beat_words)

    # Exact semantic SFX / animation cue timestamps
    timeline["a1_bill_t"] = find_word_time(
        all_words, "bill", timeline["a1_start"], timeline["a1_end"], timeline["a1_start"] + 2.8
    )
    timeline["a2_free_t"] = find_word_time(
        all_words, "free", timeline["a2_start"], timeline["a2_end"], timeline["a2_start"] + 4.4
    )
    timeline["b1_approve_t"] = find_word_time(
        all_words, "approves", timeline["b1_start"], timeline["b1_end"], timeline["b1_start"] + 3.0
    )
    timeline["b2_offer_t"] = find_word_time(
        all_words, "offer", timeline["b2_start"], timeline["b2_end"], timeline["b2_start"] + 3.8
    )
    timeline["c1_upgrade_t"] = find_word_time(
        all_words, "upgrade", timeline["c1_start"], timeline["c1_end"], timeline["c1_start"] + 4.2
    )
    timeline["cta_like_t"] = find_word_time(
        all_words, "like", timeline["cta_start"], timeline["cta_end"], timeline["cta_start"] + 0.75
    )

    min_dur = 63.0
    if cursor < min_dur:
        pad = min_dur - cursor
        all_audio.append(np.zeros(int(round(pad * SR)), dtype=np.float32))
        cursor = min_dur

    full = np.concatenate(all_audio)
    rms = float(np.sqrt(np.mean(full ** 2)) + 1e-9)
    full = np.clip(full * (0.145 / rms), -0.95, 0.95)

    timeline["total_dur"] = round(len(full) / SR, 3)
    timeline["total_frames"] = int(np.ceil(timeline["total_dur"] * 30))

    write_wav(os.path.join(HERE, "voice.wav"), full)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)

    peak_gb = mx.get_peak_memory() / (1024 ** 3)
    print(f"\nDone! Locked-speaker Qwen3-TTS voice.wav: {timeline['total_dur']:.2f}s ({timeline['total_frames']} frames), {len(all_words)} words, Peak RAM: {peak_gb:.2f} GB")
    for k, v in timeline.items():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
