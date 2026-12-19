#!/usr/bin/env python3
"""
Synthesizes 100%-voice-consistent US English narration for `ep01-tired-beach`
using the official Qwen3-TTS two-stage VoiceDesign -> Base Clone workflow on Apple Silicon (MLX):
  1. Generates (once) and saves the permanent channel host voice anchor at
     `config/alex_voice_ref.wav` (+ `.txt`) using `Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit`.
  2. Clones EVERY clause cleanly from that exact acoustic speaker reference using
     `Qwen3-TTS-12Hz-1.7B-Base-8bit` so the voice NEVER drifts or changes persona mid-video
     (and stays identical across all future episodes!).
  3. Applies clean broadcast vocal finishing, aligns word timestamps to actual voiced speech
     energy, and writes `voice.wav`, `words.json`, and `timeline.json`.

Run with:
  HF_HOME="/Volumes/P7/Dev/HuggingFace-Cache" \
  /Volumes/P7/Dev/qwen3-tts/.venv/bin/python episodes/ep01-tired-beach/voice/build_voice_qwen3.py
"""
import gc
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
import soundfile as sf
from mlx_audio.tts.utils import load_model
from mlx_audio.utils import load_audio

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
from dsp import SR, write_wav

DESIGN_MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit"
BASE_MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit"

REF_DIR = os.path.join(ROOT, "config")
REF_WAV = os.path.join(REF_DIR, "alex_voice_ref.wav")
REF_TXT = os.path.join(REF_DIR, "alex_voice_ref.txt")

REF_ANCHOR_TEXT = (
    "Hey, welcome back! Today I am going to show you five natural English expressions "
    "that native speakers use every single day."
)
REF_VOICE_INSTRUCT = (
    "A warm, charismatic 27-year-old American male host with a smooth, friendly medium-low baritone voice, "
    "relaxed conversational TikTok storytelling cadence, crisp close-mic studio condenser clarity, "
    "consistent natural pitch, clean enunciation."
)

# Clean broadcast vocal finishing (preserves cloned timbre 1:1 while adding studio clarity)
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

# Cohesive natural clauses per beat
# (beat_key, [(spoken_text, display_text, accent_phrases, pause_after_s), ...])
BEATS = [
    (
        "hook",
        [
            (
                "Stop saying, I'm tired. Watch how one workday goes from A1 to See-one English, and see where your level stops.",
                "Stop saying, \"I'm tired.\" Watch how one workday goes from A1 to C1 English, and see where your level stops.",
                ["tired", "A1", "C1"],
                0.45,
            ),
        ],
    ),
    (
        "a1",
        [
            (
                "Level Ay-one: tired. Nine ay-em, first coffee of the day.",
                "Level A1: tired. 9 AM, first coffee of the day.",
                ["tired"],
                0.22,
            ),
            (
                "I'm tired. Simple, basic, everyone knows it.",
                "\"I'm tired.\" Simple, basic — everyone knows it.",
                ["tired"],
                0.46,
            ),
        ],
    ),
    (
        "a2",
        [
            (
                "Level Ay-two: exhausted. Two pee-em, three coffees deep.",
                "Level A2: exhausted. 2 PM, three coffees deep.",
                ["exhausted"],
                0.22,
            ),
            (
                "I'm exhausted. Stronger than tired, your energy is almost gone.",
                "\"I'm exhausted.\" Stronger than tired — your energy is almost gone.",
                ["exhausted"],
                0.48,
            ),
        ],
    ),
    (
        "b1",
        [
            (
                "Level Bee-one: drained. Six pee-em, and your manager drops another stack of files on your desk.",
                "Level B1: drained. 6 PM, and your manager drops another stack of files on your desk.",
                ["drained"],
                0.26,
            ),
            (
                "That meeting completely drained me. Use drained when stress or people empty your mental battery.",
                "\"That meeting completely drained me.\" Use drained when stress or people empty your mental battery.",
                ["drained"],
                0.50,
            ),
        ],
    ),
    (
        "b2",
        [
            (
                "Level Bee-two: running on fumes. Eleven pee-em, seven empty mugs, and your eye starts twitching.",
                "Level B2: running on fumes. 11 PM, seven empty mugs, and your eye starts twitching.",
                ["running on fumes"],
                0.24,
            ),
            (
                "I'm running on fumes right now. Like a car with an empty tank, you're still moving on zero fuel.",
                "\"I'm running on fumes right now.\" Like a car with an empty tank — you're still moving on zero fuel.",
                ["running on fumes"],
                0.52,
            ),
        ],
    ),
    (
        "c1",
        [
            (
                "Level See-one: dead on my feet. Three ay-em. You can barely sit upright, and your boss texts: Quick call?",
                "Level C1: dead on my feet. 3 AM. You can barely sit upright — and your boss texts: \"Quick call?\"",
                ["dead on my feet"],
                0.36,
            ),
            (
                "I'm dead on my feet. One more email and I'm quitting. That's peak native exhaustion.",
                "\"I'm dead on my feet — one more email and I'm quitting.\" That's peak native exhaustion.",
                ["dead on my feet"],
                0.55,
            ),
        ],
    ),
    (
        "quiz_q",
        [
            (
                "Quick test: which Bee-two phrase means barely surviving on zero fuel?",
                "Quick test: which B2 phrase means barely surviving on zero fuel?",
                ["B2"],
                1.55,
            ),
        ],
    ),
    (
        "quiz_a",
        [
            (
                "Running on fumes!",
                "Running on fumes!",
                ["Running on fumes"],
                0.28,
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
                0.90,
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


def ensure_voice_reference() -> tuple[str, str]:
    """Creates the permanent locked host voice anchor once using VoiceDesign."""
    if os.path.exists(REF_WAV) and os.path.exists(REF_TXT):
        with open(REF_TXT, encoding="utf-8") as f:
            return REF_WAV, f.read().strip()

    os.makedirs(REF_DIR, exist_ok=True)
    print(f"Creating permanent channel host reference clip via {DESIGN_MODEL_ID}...")
    t0 = time.perf_counter()
    design_model = load_model(DESIGN_MODEL_ID)
    mx.random.seed(2026)
    results = list(
        design_model.generate_voice_design(
            text=REF_ANCHOR_TEXT,
            language="english",
            instruct=REF_VOICE_INSTRUCT,
            temperature=0.55,
            top_p=0.9,
            repetition_penalty=1.08,
        )
    )
    chunks = [np.asarray(r.audio, dtype=np.float32).reshape(-1) for r in results]
    raw = np.concatenate(chunks)
    sr = design_model.sample_rate

    # Clean light head/tail trim
    idx = np.where(np.abs(raw) > 0.005)[0]
    if len(idx) > 0:
        raw = raw[max(0, int(idx[0]) - int(0.05 * sr)) : min(len(raw), int(idx[-1]) + int(0.08 * sr))]

    sf.write(REF_WAV, raw, sr)
    with open(REF_TXT, "w", encoding="utf-8") as f:
        f.write(REF_ANCHOR_TEXT + "\n")
    print(f"Saved locked host reference: {REF_WAV} ({len(raw) / sr:.2f}s, built in {time.perf_counter() - t0:.1f}s)")

    # Free VoiceDesign weights before loading Base clone model
    del design_model
    gc.collect()
    mx.clear_cache()
    return REF_WAV, REF_ANCHOR_TEXT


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

    # Trim dead silence cleanly from head & tail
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


def main() -> None:
    ref_wav_path, ref_text = ensure_voice_reference()

    print(f"Loading Qwen3-TTS Base clone model: {BASE_MODEL_ID}")
    t0 = time.perf_counter()
    model = load_model(BASE_MODEL_ID)
    print(f"Loaded Base model in {time.perf_counter() - t0:.1f}s (sr={model.sample_rate} Hz)")
    ref_audio_arr = load_audio(ref_wav_path, sample_rate=model.sample_rate)

    all_audio: list[np.ndarray] = []
    all_words: list[dict] = []
    timeline: dict[str, float | int] = {}

    lead_in = 0.25
    all_audio.append(np.zeros(int(round(lead_in * SR)), dtype=np.float32))
    cursor = lead_in

    clause_idx = 0
    for beat_key, clauses in BEATS:
        beat_start = cursor
        beat_words: list[dict] = []

        for spoken, display, accents, pause_after in clauses:
            clause_idx += 1
            print(f"[{clause_idx}] ({beat_key}) Cloning: {spoken[:72]}...")
            y = synth_cloned(model, ref_audio_arr, ref_text, spoken, seed=4200 + clause_idx)
            dur = len(y) / SR
            c_start = cursor
            c_end = cursor + dur
            print(f"    -> {dur:.2f}s")

            cw = align_words_energy_aware(y, display, c_start)
            mark_accents(cw, accents)
            beat_words.extend(cw)

            all_audio.append(y)
            all_audio.append(np.zeros(int(round(pause_after * SR)), dtype=np.float32))
            cursor = c_end + pause_after

        beat_end = cursor
        timeline[f"{beat_key}_start"] = round(beat_start, 3)
        timeline[f"{beat_key}_end"] = round(beat_end, 3)
        first_accent = next((w["s"] for w in beat_words if w.get("accent")), beat_start)
        timeline[f"{beat_key}_phrase"] = round(first_accent, 3)
        all_words.extend(beat_words)

    min_dur = 62.5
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
