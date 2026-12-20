#!/usr/bin/env python3
"""
Synthesizes 100%-voice-consistent US English narration for `ep04-scared-bakery`
(Retention Format v3: Skip-A1 + Dynamic Context -> Word -> Construction Cloze Flow)
using the locked channel host anchor (`config/alex_voice_ref.wav` + `config/alex_voice_ref.txt`)
via local MLX Qwen3-TTS Base Clone on Apple Silicon.

Retention Format v3 Pacing Guarantees:
  - ZERO `[GUESS]` silence pauses & ZERO `clamp_audio_gaps()` — 100% natural, lively,
    unclamped B1-friendly Qwen3-TTS flow!
  - Uses phonetic CEFR spellings (`"Ay-one"`, `"Ay-two"`, `"Bee-one"`, `"Bee-two"`,
    `"See-one"`, `"Three ay-em"`) in `spoken_text` while keeping crisp display spellings
    (`A1`, `A2`, `B1`, `B2`, `C1`, `3 AM`) in `display_text`.
  - Aligns `"Stop saying..."` at 0.05s, leaves a natural ~0.9-1.0s reel-spin pause, so `"I'm scared!"`
    lands right at `1.88s` (matching `TopicSlotHook`).
  - Tags BOTH the first reveal word (`role: "reveal"`, `accent: true` — driving the exact
    `VocabHud` Cloze-Sentence slot-in moment `*_reveal_t`) AND the matching target word inside
    the spoken construction sentence (`accent: true`).
  - Emits 100% compatible `voice.wav`, `words.json`, `timeline.json` (`mode: "qwen3"`),
    and 30fps vocal-formant `mouth.json` with `0ms` dead tail (`> 60.0s`, `<= 75.0s`).

Run with:
  HF_HOME="/Volumes/P7/Dev/HuggingFace-Cache" \
  /Volumes/P7/Dev/qwen3-tts/.venv/bin/python episodes/ep04-scared-bakery/voice/build_voice_qwen3.py
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import time
import wave
from typing import Any

os.environ.setdefault("HF_HOME", "/Volumes/P7/Dev/HuggingFace-Cache")

import mlx.core as mx
import numpy as np
from mlx_audio.tts.utils import load_model
from mlx_audio.utils import load_audio
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from dsp import SR, ramp, write_wav

BASE_MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit"
REF_WAV = os.path.join(ROOT, "config", "alex_voice_ref.wav")
REF_TXT = os.path.join(ROOT, "config", "alex_voice_ref.txt")

HOOK_START_S = 0.05
HOOK_LOCK_S = 1.85
HOOK_POST_LOCK_S = 1.88
FPS = 30

# Clean broadcast vocal finishing matching Ep01-Ep03 host timbre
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

# Exact 172-word ep04-scared-bakery/SCRIPT.md — Dynamic Context -> Word -> Construction
# ZERO artificial [GUESS] pauses; natural lively clause transitions only!
# Tuple fields:
#   (spoken_text, display_text, accent_phrases, first_reveal_phrases, pause_after_s)
BEATS: list[tuple[str, list[tuple[str, str, list[str], list[str], float]]]] = [
    (
        "hook",
        [
            (
                "Stop saying.",
                "Stop saying...",
                [],
                [],
                0.00,  # Aligned explicitly so SCARED! starts right at HOOK_POST_LOCK_S (1.88s)
            ),
            (
                "I'm scared! Skip Ay-one, here are five real-life moments to level up your English, from Ay-two to See-one.",
                "I'm scared! Skip A1 — here are 5 real-life moments to level up your English, from A2 to C1.",
                ["I'm", "scared", "Skip A1", "5 real-life moments", "A2", "C1"],
                ["I'm scared"],
                0.24,
            ),
        ],
    ),
    (
        "a2",
        [
            (
                "You text someone you like. Three typing dots appear and disappear for two minutes.",
                "You text someone you like. Three typing dots appear and disappear for two minutes.",
                [],
                [],
                0.16,
            ),
            (
                "At Ay-two, that's nervous. I get so nervous waiting for a reply.",
                'At A2, that\'s nervous. "I get so nervous waiting for a reply."',
                ["A2", "nervous"],
                ["nervous"],
                0.26,
            ),
        ],
    ),
    (
        "b1",
        [
            (
                "Next level. Three ay-em, home alone, a plate crashes in your kitchen!",
                "Next level. 3 AM, home alone — a plate crashes in your kitchen!",
                [],
                [],
                0.18,
            ),
            (
                "That big, screaming fear is Bee-one: terrified. I was terrified to check the kitchen.",
                'That big, screaming fear is B1: terrified. "I was terrified to check the kitchen."',
                ["B1", "terrified"],
                ["terrified"],
                0.28,
            ),
        ],
    ),
    (
        "pivot",
        [
            (
                "Now the advanced levels, plus a real-life bonus at the end that no textbook teaches.",
                "Now the advanced levels — plus a real-life bonus at the end that no textbook teaches.",
                ["real-life bonus", "no textbook"],
                [],
                0.28,
            ),
        ],
    ),
    (
        "b2",
        [
            (
                "Step off the bus, tap your pocket, your phone is gone, and the bus leaves!",
                "Step off the bus, tap your pocket — your phone is gone, and the bus leaves!",
                [],
                [],
                0.18,
            ),
            (
                "Frozen like stone, Bee-two: petrified. I just stood there, totally petrified.",
                'Frozen like stone — B2: petrified. "I just stood there, totally petrified."',
                ["B2", "petrified"],
                ["petrified"],
                0.28,
            ),
        ],
    ),
    (
        "c1",
        [
            (
                "Hardest level. Giant bug on the wall. Blink once, it flies straight at your face!",
                "Hardest level. Giant bug on the wall. Blink once — it flies straight at your face!",
                [],
                [],
                0.18,
            ),
            (
                "Total panic is See-one: scared out of my wits. I was scared out of my wits!",
                'Total panic is C1: scared out of my wits. "I was scared out of my wits!"',
                ["C1", "scared out of my wits"],
                ["scared out of my wits"],
                0.30,
            ),
        ],
    ),
    (
        "tease",
        [
            (
                "In real life? Nobody says that when someone sneaks up behind you...",
                "In real life? Nobody says that when someone sneaks up behind you...",
                ["real life"],
                [],
                0.22,
            ),
        ],
    ),
    (
        "irl",
        [
            (
                "Bro, my soul left my body!",
                '"Bro, my soul left my body!"',
                ["my soul left my body"],
                ["my soul left my body"],
                0.20,
            ),
            (
                "Real-life English when a scare turns you into a ghost.",
                "Real-life English when a scare turns you into a ghost.",
                ["ghost"],
                [],
                0.00,  # Hard cut on final word "ghost." (0ms dead tail!)
            ),
        ],
    ),
]

BEAT_ORDER = ["hook", "a2", "b1", "pivot", "b2", "c1", "tease", "irl"]


def clean_tok(s: str) -> str:
    return re.sub(r"[^a-z0-9']", "", s.lower())


def mark_accents_and_roles(
    seg_words: list[dict[str, Any]],
    accent_phrases: list[str],
    first_reveal_phrases: list[str],
) -> None:
    """
    Tag ALL occurrences of `accent_phrases` with `accent: True` (so both the reveal word AND
    the spoken construction example highlight), and tag the FIRST occurrence of
    `first_reveal_phrases` with `role: "reveal"` (plus `accent: True`) so VocabHud snaps the
    word straight into the cloze slot at the exact millisecond it is first spoken.
    """
    toks = [clean_tok(str(w["w"])) for w in seg_words]
    for phrase in accent_phrases:
        p_toks = [clean_tok(p) for p in phrase.split() if clean_tok(p)]
        if not p_toks:
            continue
        k = len(p_toks)
        for i in range(len(toks) - k + 1):
            if toks[i : i + k] == p_toks:
                for j in range(i, i + k):
                    seg_words[j]["accent"] = True

    for phrase in first_reveal_phrases:
        p_toks = [clean_tok(p) for p in phrase.split() if clean_tok(p)]
        if not p_toks:
            continue
        k = len(p_toks)
        for i in range(len(toks) - k + 1):
            if toks[i : i + k] == p_toks:
                for j in range(i, i + k):
                    seg_words[j]["role"] = "reveal"
                    seg_words[j]["accent"] = True
                break


def process_vocal(
    raw: np.ndarray,
    native_sr: int,
    tempo: float = 1.0,
    tight_end: bool = False,
) -> np.ndarray:
    """
    Studio broadcast finishing with ZERO gap clamping (Retention v3 preserves natural
    B1-friendly Qwen3-TTS breathing & phrasing) and smooth 8ms raised-cosine edge fades.
    """
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        pcm16 = np.clip(raw * 32767.0, -32768, 32767).astype(np.int16)
        with wave.open(tmp_wav, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(native_sr)
            wf.writeframes(pcm16.tobytes())

        chain = FFMPEG_VOCAL_CHAIN
        if abs(tempo - 1.0) > 1e-3:
            chain = f"{chain},atempo={tempo:.4f}"

        proc = subprocess.run(
            [
                "ffmpeg", "-y", "-i", tmp_wav,
                "-af", chain,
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

    idx = np.where(np.abs(y) > 0.006)[0]
    if len(idx) > 0:
        lead_pad = int(0.016 * SR)
        tail_pad = int((0.018 if tight_end else 0.034) * SR)
        i0 = max(0, int(idx[0]) - lead_pad)
        i1 = min(len(y), int(idx[-1]) + tail_pad)
        y = y[i0:i1]

    voiced = y[np.abs(y) > 0.014]
    rms = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else float(np.sqrt(np.mean(y ** 2)) + 1e-9)
    y = y * (0.145 / rms)
    y = np.tanh(y * 1.10) / np.tanh(1.10)

    fi = min(len(y) // 6, int(0.008 * SR))
    fo = min(len(y) // 6, int(0.008 * SR))
    if fi > 1:
        y[:fi] *= ramp(fi).astype(np.float32)
    if fo > 1:
        y[-fo:] *= ramp(fo)[::-1].astype(np.float32)
    return y.astype(np.float32)


def word_weight(tok: str) -> float:
    clean = re.sub(r"[^a-zA-Z0-9]", "", tok)
    if clean.upper() in ("A1", "A2", "B1", "B2", "C1", "C2", "IRL"):
        return 4.2
    if clean.upper() in ("AM", "PM"):
        return 4.0
    if clean.isdigit():
        return 3.5 if len(clean) <= 2 else 4.5
    vowels = len(re.findall(r"[aeiouyAEIOUY]+", clean))
    punct = 1.4 if re.search(r"[.!?][\"']?$", tok) else 0.7 if re.search(r"[,;:]$", tok) else 0.0
    return max(1.8, vowels * 1.45 + len(clean) * 0.28 + punct)


def align_words_energy_aware(y: np.ndarray, display_text: str, t_start: float) -> list[dict[str, Any]]:
    tokens = [tok for tok in re.findall(r"[^\s]+", display_text) if tok != "—"]
    if not tokens:
        return []

    dur = len(y) / float(SR)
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

    weights = [word_weight(tok) for tok in tokens]
    total_w = sum(weights)

    out: list[dict[str, Any]] = []
    cum_w = 0.0
    for tok, w in zip(tokens, weights):
        f0 = cum_w / total_w
        cum_w += w
        f1 = cum_w / total_w
        i0 = int(np.searchsorted(cdf, f0))
        i1 = int(np.searchsorted(cdf, f1))
        s = t_start + min(dur, (i0 * hop) / float(SR))
        e = t_start + min(dur, max((i0 + 3) * hop, i1 * hop) / float(SR))
        if e <= s + 0.04:
            e = min(t_start + dur, s + 0.06)
        out.append({"w": tok, "s": round(s, 3), "e": round(e, 3)})
    return out


def compute_mouth_track(voice: np.ndarray, sr: int, total_frames: int, fps: int = FPS) -> dict[str, Any]:
    """Compute 30 fps vocal-formant lip-sync (`mouth.json`) directly from `voice.wav`."""
    y = np.asarray(voice, dtype=np.float64)
    if y.ndim == 2:
        y = y.mean(axis=0)

    sos = signal.butter(4, [280.0, 3400.0], btype="bandpass", fs=sr, output="sos")
    vf = signal.sosfiltfilt(sos, y)

    hop_ms = 5
    hop = max(1, int(round(sr * hop_ms / 1000.0)))
    win_short = max(hop, int(round(sr * 0.015)))
    sq = vf ** 2
    csum = np.concatenate([[0.0], np.cumsum(sq)])
    n_hr = max(1, len(vf) // hop)
    centers = np.minimum(len(vf) - 1, np.arange(n_hr) * hop + hop // 2)
    i0 = np.maximum(0, centers - win_short // 2)
    i1 = np.minimum(len(vf), i0 + win_short)
    hr_rms = np.sqrt(np.maximum(0.0, (csum[i1] - csum[i0]) / np.maximum(1, i1 - i0)))

    k_loc = max(3, int(round(120.0 / hop_ms)))
    kernel = np.ones(k_loc, dtype=np.float64) / k_loc
    hr_local = np.convolve(hr_rms, kernel, mode="same")

    active_hr = hr_rms[hr_rms > 0.014]
    ref_rms = float(np.percentile(active_hr, 68)) if active_hr.size > 20 else 0.090
    peak_rms = float(np.percentile(active_hr, 98.5)) if active_hr.size > 20 else 0.26

    raw_open = np.zeros(total_frames, dtype=np.float64)
    gate_open = np.zeros(total_frames, dtype=bool)
    gate_thresh = max(0.011, ref_rms * 0.14)

    for f in range(total_frames):
        s0 = int(round((f / float(fps)) * sr))
        s1 = min(len(vf), int(round(((f + 1) / float(fps)) * sr)))
        if s1 <= s0:
            continue
        frm_rms = float(np.sqrt(np.mean(sq[s0:s1])))
        h0 = min(n_hr - 1, max(0, int(round((f / float(fps)) * 1000.0 / hop_ms))))
        h1 = min(n_hr, max(h0 + 1, int(round(((f + 1) / float(fps)) * 1000.0 / hop_ms))))
        short_mean = float(np.mean(hr_rms[h0:h1]))
        short_min = float(np.min(hr_rms[h0:h1]))
        short_max = float(np.max(hr_rms[h0:h1]))
        loc_val = float(np.mean(hr_local[h0:h1]))

        syl_energy = 0.60 * short_mean + 0.40 * short_max
        contrast = float(np.clip(short_mean / (0.68 * loc_val + 0.015), 0.38, 1.32))
        dip_factor = 0.72 + 0.28 * float(np.clip(short_min / (short_max + 1e-6), 0.0, 1.0))

        if frm_rms >= gate_thresh or short_max >= gate_thresh * 1.18:
            gate_open[f] = True
            norm = syl_energy / max(ref_rms, 1e-6)
            if norm <= 1.25:
                base = 0.22 + 0.43 * ((norm / 1.25) ** 0.82)
            else:
                shout_u = np.clip((syl_energy - 1.25 * ref_rms) / max(peak_rms - 1.25 * ref_rms, 0.05), 0.0, 1.0)
                base = 0.65 + 0.35 * (shout_u ** 0.75)
            val = base * (0.78 + 0.22 * contrast) * dip_factor
            raw_open[f] = float(np.clip(val, 0.10, 1.00))

    closed_runs = ~gate_open
    f = 0
    while f < total_frames:
        if closed_runs[f]:
            j = f
            while j < total_frames and closed_runs[j]:
                j += 1
            if (j - f) == 1 and f > 0 and j < total_frames:
                raw_open[f] = min(raw_open[f - 1], raw_open[j]) * 0.35
                gate_open[f] = True
            else:
                raw_open[f:j] = 0.0
            f = j
        else:
            f += 1

    smoothed = np.zeros(total_frames, dtype=np.float64)
    prev = 0.0
    for f in range(total_frames):
        target = raw_open[f]
        cur = (0.82 * target + 0.18 * prev) if target >= prev else (0.55 * target + 0.45 * prev)
        if not gate_open[f] and (f == 0 or not gate_open[f - 1]):
            cur = 0.0
        if cur < 0.045:
            cur = 0.0
        smoothed[f] = float(np.clip(cur, 0.0, 1.0))
        prev = smoothed[f]

    open_list = [round(float(v), 3) for v in smoothed]
    speaking_list = [1 if v > 0.08 else 0 for v in open_list]
    return {"fps": fps, "open": open_list, "speaking": speaking_list}


def synth_raw_cloned(model, ref_audio_arr, ref_text: str, text: str, seed: int) -> np.ndarray:
    mx.random.seed(seed)
    results = list(
        model.generate(
            text=text,
            ref_audio=ref_audio_arr,
            ref_text=ref_text,
            lang_code="english",
            temperature=0.58,
            top_p=0.9,
            repetition_penalty=1.08,
        )
    )
    chunks = [np.asarray(r.audio, dtype=np.float32).reshape(-1) for r in results]
    return np.concatenate(chunks) if chunks else np.zeros(int(model.sample_rate * 0.5), dtype=np.float32)


def find_word(
    words: list[dict[str, Any]],
    substr: str,
    t_min: float,
    t_max: float,
    fallback: float,
) -> float:
    needle = clean_tok(substr)
    for w in words:
        ws = float(w["s"])
        if t_min <= ws <= t_max and needle in clean_tok(str(w["w"])):
            return round(ws, 3)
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

    # First pass: synthesize every clause at 100% natural unclamped B1 pace (ZERO gap clamping!)
    raw_clauses: list[tuple[str, int, str, str, list[str], list[str], float, np.ndarray]] = []
    clause_idx = 0
    total_clauses = sum(len(cl) for _, cl in BEATS)

    for beat_key, clauses in BEATS:
        for idx_in_beat, (spoken, display, accents, reveals, pause_after) in enumerate(clauses):
            clause_idx += 1
            print(f"[{clause_idx}/{total_clauses}] ({beat_key}) Cloning: {spoken[:82]}...")
            raw = synth_raw_cloned(model, ref_audio_arr, ref_text, spoken, seed=6500 + clause_idx)
            raw_clauses.append((beat_key, idx_in_beat, spoken, display, accents, reveals, pause_after, raw))

    rendered: list[tuple[str, int, str, list[str], list[str], float, np.ndarray]] = []
    for idx_c, (beat_key, idx_in_beat, _spoken, display, accents, reveals, pause_after, raw) in enumerate(raw_clauses):
        is_last = idx_c == len(raw_clauses) - 1
        if beat_key == "hook" and idx_in_beat == 0:
            y = process_vocal(raw, model.sample_rate, tempo=1.0, tight_end=True)
            max_hook1 = 0.98
            if len(y) / float(SR) > max_hook1:
                needed_tempo = min(1.24, (len(y) / float(SR)) / max_hook1)
                y = process_vocal(raw, model.sample_rate, tempo=needed_tempo, tight_end=True)
                print(f"  hook1 fit -> tempo x{needed_tempo:.2f} -> {len(y)/SR:.3f}s")
            else:
                print(f"  hook1 -> {len(y)/SR:.3f}s")
        else:
            y = process_vocal(raw, model.sample_rate, tempo=1.0, tight_end=is_last)
            print(f"  ({beat_key}[{idx_in_beat}]) natural -> {len(y)/SR:.3f}s (pause_after={pause_after:.2f}s)")
        rendered.append((beat_key, idx_in_beat, display, accents, reveals, pause_after, y))

    def measure_total(items) -> float:
        cur = HOOK_START_S
        for bk, ib, _d, _a, _r, pa, wav in items:
            if bk == "hook" and ib == 1:
                cur += max(0.04, HOOK_POST_LOCK_S - cur)
            cur += len(wav) / float(SR) + pa
        return cur

    est_total = measure_total(rendered)
    print(f"Estimated natural unclamped total duration: {est_total:.3f}s")

    # Gentle safety guardrail only if raw Qwen3 output drifts outside [62.0s, 74.0s] (never clamps gaps!)
    if est_total < 62.0:
        speech_dur = sum(len(x[6]) / float(SR) for x in rendered[1:])
        needed_ratio = max(0.90, speech_dur / (speech_dur + (65.5 - est_total)))
        print(f"  Gentle B1-friendly tempo x{needed_ratio:.3f} (no gap clamping) to clear >62s floor...")
        adjusted = [rendered[0]]
        for idx_c in range(1, len(raw_clauses)):
            bk, ib, _sp, disp, acc, rev, pa, raw = raw_clauses[idx_c]
            y = process_vocal(raw, model.sample_rate, tempo=needed_ratio, tight_end=(idx_c == len(raw_clauses) - 1))
            adjusted.append((bk, ib, disp, acc, rev, pa, y))
        rendered = adjusted
        print(f"  Adjusted total duration: {measure_total(rendered):.3f}s")
    elif est_total > 74.0:
        speech_dur = sum(len(x[6]) / float(SR) for x in rendered[1:])
        needed_tempo = min(1.14, speech_dur / max(1.0, speech_dur - (est_total - 71.5)))
        print(f"  Gentle tempo x{needed_tempo:.3f} (no gap clamping) to stay <=74s ceiling...")
        adjusted = [rendered[0]]
        for idx_c in range(1, len(raw_clauses)):
            bk, ib, _sp, disp, acc, rev, pa, raw = raw_clauses[idx_c]
            y = process_vocal(raw, model.sample_rate, tempo=needed_tempo, tight_end=(idx_c == len(raw_clauses) - 1))
            adjusted.append((bk, ib, disp, acc, rev, pa, y))
        rendered = adjusted
        print(f"  Adjusted total duration: {measure_total(rendered):.3f}s")

    # Assemble final waveform and words.json
    all_audio: list[np.ndarray] = [np.zeros(int(round(HOOK_START_S * SR)), dtype=np.float32)]
    all_words: list[dict[str, Any]] = []
    beat_first_word_idx: dict[str, int] = {}
    cursor = HOOK_START_S

    for beat_key, idx_in_beat, display, accents, reveals, pause_after, y in rendered:
        if beat_key == "hook" and idx_in_beat == 1:
            gap_to_lock = max(0.04, HOOK_POST_LOCK_S - cursor)
            all_audio.append(np.zeros(int(round(gap_to_lock * SR)), dtype=np.float32))
            cursor += gap_to_lock

        c_start = cursor
        dur = len(y) / float(SR)
        cw = align_words_energy_aware(y, display, c_start)
        mark_accents_and_roles(cw, accents, reveals)
        if beat_key not in beat_first_word_idx and cw:
            beat_first_word_idx[beat_key] = len(all_words)
        all_words.extend(cw)

        all_audio.append(y)
        cursor += dur

        if pause_after > 0.0:
            p_n = int(round(pause_after * SR))
            all_audio.append(np.zeros(p_n, dtype=np.float32))
            cursor += p_n / float(SR)

    full = np.concatenate(all_audio).astype(np.float32)

    # Normalize voiced RMS cleanly to channel vocal headroom (0ms dead tail!)
    voiced = full[np.abs(full) > 0.015]
    rms = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else 0.145
    full = np.clip(full * (0.145 / rms), -0.95, 0.95).astype(np.float32)

    fo = min(len(full) // 20, int(round(0.010 * SR)))
    if fo > 1:
        full[-fo:] *= ramp(fo)[::-1].astype(np.float32)

    total_s = round(len(full) / float(SR), 3)
    total_frames = int(np.ceil(total_s * FPS))

    # Build 100%-compatible Retention v3 timeline.json (Dynamic Context -> Word -> Construction)
    timeline: dict[str, Any] = {
        "mode": "qwen3",
        "hook_start": round(float(all_words[0]["s"]), 3),
        "hook_lock": round(HOOK_LOCK_S, 3),
        "a1_skip_t": find_word(all_words, "skip", 1.8, 5.2, 2.40),
        "ladder_sweep_t": find_word(all_words, "from", 2.8, 8.0, 5.10),
    }

    for idx, b in enumerate(BEAT_ORDER):
        wi = beat_first_word_idx[b]
        bs = round(HOOK_START_S, 3) if b == "hook" else round(float(all_words[wi]["s"]), 3)
        if idx + 1 < len(BEAT_ORDER):
            next_wi = beat_first_word_idx[BEAT_ORDER[idx + 1]]
            be = round(float(all_words[next_wi]["s"]), 3)
        else:
            next_wi = len(all_words)
            be = total_s

        timeline[f"{b}_start"] = bs
        timeline[f"{b}_end"] = be
        first_reveal = next(
            (float(w["s"]) for w in all_words[wi:next_wi] if w.get("role") == "reveal"),
            next((float(w["s"]) for w in all_words[wi:next_wi] if w.get("accent")), bs),
        )
        timeline[f"{b}_phrase"] = round(first_reveal, 3)

    # Exact Cloze-Sentence slot-in timestamps (exact millisecond each target word is first spoken!)
    for tier in ("a2", "b1", "b2", "c1"):
        rev_t = float(timeline[f"{tier}_phrase"])
        timeline[f"{tier}_reveal_t"] = round(rev_t, 3)
        # Keep short 0.30s pre-reveal breath window keys for backwards compatibility with any helper
        timeline[f"{tier}_guess_start"] = round(max(float(timeline[f"{tier}_start"]), rev_t - 0.30), 3)
        timeline[f"{tier}_guess_end"] = round(rev_t, 3)

    timeline["irl_reveal_t"] = round(float(timeline["irl_phrase"]), 3)
    timeline["tease_guess_start"] = round(max(float(timeline["tease_start"]), float(timeline["irl_start"]) - 0.35), 3)
    timeline["tease_guess_end"] = round(float(timeline["irl_start"]), 3)
    timeline["guess_beats"] = []  # ZERO artificial quiz pauses in dynamic Context -> Word -> Construction flow!

    # Concrete storytelling 3D hero prop & acting cue timestamps (all word-driven!)
    timeline["a2_typing_t"] = find_word(
        all_words, "typing", float(timeline["a2_start"]), float(timeline["a2_end"]), float(timeline["a2_start"]) + 2.0
    )
    timeline["b1_clock_t"] = find_word(
        all_words, "3", float(timeline["b1_start"]), float(timeline["b1_end"]), float(timeline["b1_start"]) + 0.8
    )
    timeline["b1_crash_t"] = find_word(
        all_words, "crashes", float(timeline["b1_start"]), float(timeline["b1_end"]), float(timeline["b1_start"]) + 2.8
    )
    timeline["pivot_freeze_t"] = find_word(
        all_words, "advanced", float(timeline["pivot_start"]), float(timeline["pivot_end"]), float(timeline["pivot_start"]) + 0.6
    )
    timeline["pivot_irl_tease_t"] = find_word(
        all_words, "reallife", float(timeline["pivot_start"]), float(timeline["pivot_end"]), float(timeline["pivot_start"]) + 1.8
    )
    timeline["b2_bus_t"] = find_word(
        all_words, "bus", float(timeline["b2_start"]), float(timeline["b2_end"]), float(timeline["b2_start"]) + 0.8
    )
    timeline["b2_gone_t"] = find_word(
        all_words, "gone", float(timeline["b2_start"]), float(timeline["b2_end"]), float(timeline["b2_start"]) + 3.0
    )
    timeline["c1_bug_perch_t"] = find_word(
        all_words, "bug", float(timeline["c1_start"]), float(timeline["c1_end"]), float(timeline["c1_start"]) + 1.2
    )
    timeline["c1_bug_dive_t"] = find_word(
        all_words, "flies", float(timeline["c1_start"]), float(timeline["c1_end"]), float(timeline["c1_start"]) + 3.2
    )
    timeline["tease_mask_start"] = find_word(
        all_words, "nobody", float(timeline["tease_start"]), float(timeline["tease_end"]), float(timeline["tease_start"]) + 1.0
    )
    timeline["irl_ghost_t"] = find_word(
        all_words, "soul", float(timeline["irl_start"]), float(timeline["irl_end"]), float(timeline["irl_start"]) + 0.25
    )
    timeline["total_s"] = total_s
    timeline["total_dur"] = total_s
    timeline["total_frames"] = total_frames

    mouth = compute_mouth_track(full, SR, total_frames=total_frames, fps=FPS)

    write_wav(os.path.join(HERE, "voice.wav"), full)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)
    with open(os.path.join(HERE, "mouth.json"), "w", encoding="utf-8") as f:
        json.dump(mouth, f, separators=(",", ":"))

    peak_gb = mx.get_peak_memory() / (1024 ** 3)
    irl_pct = 100.0 * float(timeline["irl_start"]) / max(total_s, 1e-6)
    open_arr = np.array(mouth["open"], dtype=np.float32)
    spk_arr = np.array(mouth["speaking"], dtype=np.int32)
    print(
        f"\nDone! Locked-speaker Qwen3-TTS v3 (Context->Word->Construction) voice.wav: {total_s:.3f}s "
        f"({total_frames} frames), {len(all_words)} words, 0 artificial guess pauses, "
        f"IRL@{irl_pct:.1f}%, Peak RAM: {peak_gb:.2f} GB"
    )
    print(
        f"mouth.json: {len(open_arr)} frames @ {FPS}fps | "
        f"speaking={int(spk_arr.sum())} ({100*spk_arr.mean():.1f}%), "
        f"closed(0.0)={int(np.sum(open_arr == 0.0))}, max={open_arr.max():.3f}"
    )
    for k, v in timeline.items():
        if k != "guess_beats":
            print(f"  {k:20s}: {v}")


if __name__ == "__main__":
    main()
