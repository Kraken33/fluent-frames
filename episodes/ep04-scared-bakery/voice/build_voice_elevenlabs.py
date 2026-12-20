#!/usr/bin/env python3
"""
ElevenLabs v3/v4 voiceover processor + provisional cadence-guide builder for
`ep04-scared-bakery` (Retention Format v3: Skip-A1 + Guess-Before-Reveal Mini-Skits).

Features:
  - Retention v3 natural unclamped ElevenLabs pacing (`--clamp-gaps` defaults to `0.0` =
    DISABLED so B1 learners keep natural breathing room; NEVER strip pauses in v3!)
  - Automatic mode switching:
      * If `elevenlabs_raw.mp3` exists (and `--provisional` is NOT set):
        applies the mandatory channel studio vocal chain (`FFMPEG_VOCAL_CHAIN` + tape warmth),
        aligns the opening so `"SCARED!"` locks cleanly at `~1.88s` (`REEL_TIMING.LOCK_TIME = 1.85s`),
        energy-aligns all 155 words across measured spans, splices the 5 exact `[GUESS:X.X]`
        mental-guess pauses (`0.6s, 0.7s, 0.8s, 0.9s, 0.9s`) via `insert_guess_pauses()`,
        tags target vocab words with `accent: true` + `role: "reveal"`, computes 30fps vocal-formant
        lip-sync (`mouth.json`), and writes `voice.wav`, `words.json`, `timeline.json`.
      * `--provisional` mode (or automatic fallback when `elevenlabs_raw.mp3` is missing):
        synthesizes a clean, warm vocal-formant cadence guide `voice.wav` at natural B1 pacing
        (~2.30-2.38 wps + exact `[GUESS:X.X]` silences -> ~69.8s total duration, strictly > 60s
        and <= 74s) and writes timing-accurate `words.json`, `timeline.json`, and `mouth.json`
        so Remotion renders & previews immediately. Dropping `elevenlabs_raw.mp3` and re-running
        without `--provisional` seamlessly snaps the whole episode to the real ElevenLabs take!

Usage:
  # Provisional guide (works immediately without ElevenLabs audio):
  python3 episodes/ep04-scared-bakery/voice/build_voice_elevenlabs.py --provisional

  # Real ElevenLabs take (once elevenlabs_raw.mp3 is dropped into this folder):
  python3 episodes/ep04-scared-bakery/voice/build_voice_elevenlabs.py
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from typing import Any

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from dsp import SR, ramp, write_wav
from build_voice_elevenlabs import (
    FFMPEG_VOCAL_CHAIN,
    align_span_energy,
    clamp_audio_gaps,
    clean_tok,
    insert_guess_pauses,
    mark_accents,
    parse_guess_markers,
    word_weight,
)

SRC_MP3 = os.path.join(HERE, "elevenlabs_raw.mp3")
HOOK_NEW_MP3 = os.path.join(HERE, "hook_new.mp3")
LOOP_TAIL_MP3 = os.path.join(HERE, "loop_tail.mp3")
HOOK_START_S = 0.05
HOOK_LOCK_S = 2.62
TARGET_SCARED_START_S = 1.46
FPS = 30

# Exact measured spans for the upgraded 3-part composite take (`hook_new.mp3` + middle `elevenlabs_raw.mp3` + `loop_tail.mp3`):
#   - `hook_new.mp3` [0.13s .. 10.22s]: mischievous "Stop saying..." -> pause -> casual "I'm" -> explosive "SCARED!" -> "Skip A1 ... from A2 to C1."
#   - `elevenlabs_raw.mp3` [8.92s .. 55.98s]: untouched A2 -> B1 -> Pivot -> B2 -> C1 -> Tease
#   - `loop_tail.mp3` [0.02s .. 6.815s]: "Bro, my soul left my body! Real-life English when a scare turns you into a ghost — so next time"
#     (cut cleanly in the dead silence at 6.815s right before "stop saying", leaving ~85ms natural seam directly into 0:00 "Stop saying..."!)
HOOK_NEW_TRIM_START = 0.13
HOOK_NEW_TRIM_END = 10.22
HOOK_NEW_SPANS: list[tuple[float, float, str, list[str], list[str], str | None]] = [
    (0.18, 1.46, "Stop saying...", [], [], "hook"),
    (2.00, 2.52, "I'm", [], [], None),
    (2.74, 3.58, "SCARED!", ["SCARED"], ["SCARED"], None),
    (4.10, 5.00, "Skip A1 —", ["Skip A1"], [], None),
    (5.36, 8.26, "here are 5 real-life moments to level up your English,", ["5 real-life moments"], [], None),
    (8.52, 10.12, "from A2 to C1.", ["A2", "C1"], [], None),
]
MID_TRIM_START = 8.88
MID_TRIM_END = 55.98
LOOP_TAIL_TRIM_START = 0.02
LOOP_TAIL_TRIM_END = 6.815
LOOP_TAIL_SPANS: list[tuple[float, float, str, list[str], list[str], str | None]] = [
    (0.08, 2.42, '"Bro, my soul left my body!"', ["my soul left my body"], ["my soul left my body"], "irl"),
    (2.76, 5.66, "Real-life English when a scare turns you into a ghost —", ["ghost"], [], None),
    (5.96, 6.78, "so next time...", [], [], None),
]

# Exact measured speech clause spans from Mark v4 `elevenlabs_raw.mp3` (60.839s raw).
# 100% natural untouched ElevenLabs hook cadence (0.09->0.05s lead trim, ZERO silence splice):
#   - "Stop saying..." plays 0.05..0.98s (Bestie visible in background doing "shhh!" finger-to-lips)
#   - Natural ~0.48s comedic suspense pause (0.98..1.46s) while Bestie tiptoes closer behind Alex
#   - "I'm" plays 1.46..1.83s (completely normal sunny café, Alex unsuspecting)
#   - "scared!" hits at 1.87..2.37s -> BOOM! Bestie lunges + gothic lighting flash + Alex startled!
#   - Natural unclamped Mark v4 pacing runs to ~60.66s (strictly > 60.0s, 0ms dead tail, ZERO gap clamping!)
# Tuple: (raw_start_s, raw_end_s, display_text, accent_phrases, first_reveal_phrases, beat_tag_or_None)
RAW_CALIBRATED_SPANS: list[tuple[float, float, str, list[str], list[str], str | None]] = [
    # 0. HOOK + INSTANT A1 SKIP + CEFR LADDER SWEEP
    (0.09, 1.02, "Stop saying...", [], [], "hook"),
    (1.50, 1.87, "I'm", [], [], None),
    (1.91, 2.41, "scared!", ["scared"], ["scared"], None),
    (2.94, 3.70, "Skip A1 —", ["Skip A1"], [], None),
    (4.12, 6.87, "here are 5 real-life moments to level up your English,", ["5 real-life moments"], [], None),
    (7.16, 8.60, "from A2 to C1.", ["A2", "C1"], [], None),
    # 1. A2 — NERVOUS
    (9.12, 10.11, "You text someone you like.", [], [], "a2"),
    (10.62, 13.14, "Three typing dots appear and disappear for two minutes.", [], [], None),
    (13.57, 14.20, "At A2,", ["A2"], [], None),
    (14.36, 15.12, "that's nervous.", ["nervous"], ["nervous"], None),
    (15.53, 17.49, '"I get so nervous waiting for a reply."', ["nervous"], [], None),
    # 2. B1 — TERRIFIED
    (17.95, 18.54, "Next level.", [], [], "b1"),
    (19.02, 19.63, "3 AM,", [], [], None),
    (19.78, 20.35, "home alone —", [], [], None),
    (20.70, 22.22, "a plate crashes in your kitchen!", [], [], None),
    (22.64, 24.90, "That big, screaming fear is B1:", ["B1"], [], None),
    (25.21, 25.88, "terrified.", ["terrified"], ["terrified"], None),
    (26.36, 27.99, '"I was terrified to check the kitchen."', ["terrified"], [], None),
    # 3. MID-VIDEO STAKES PIVOT (Anti-Textbook + Glowing IRL 🔒 Padlock Highlight)
    (28.48, 29.55, "Now the advanced levels —", [], [], "pivot"),
    (29.93, 32.76, "plus a real-life bonus at the end that no textbook teaches.", ["real-life bonus", "no textbook"], [], None),
    # 4. B2 — PETRIFIED (expressive [gasp] at 35.20..35.47s preserved 100% intact in audio!)
    (33.18, 34.00, "Step off the bus,", [], [], "b2"),
    (34.23, 34.90, "tap your pocket —", [], [], None),
    (35.57, 37.28, "your phone is gone, and the bus leaves!", [], [], None),
    (37.79, 38.72, "Frozen like stone —", [], [], None),
    (39.06, 39.52, "B2:", ["B2"], [], None),
    (39.83, 40.41, "petrified.", ["petrified"], ["petrified"], None),
    (40.87, 42.85, '"I just stood there, totally petrified."', ["petrified"], [], None),
    # 5. C1 — SCARED OUT OF MY WITS
    (43.34, 43.94, "Hardest level.", [], [], "c1"),
    (44.35, 45.43, "Giant bug on the wall.", [], [], None),
    (45.75, 46.33, "Blink once —", [], [], None),
    (46.53, 47.81, "it flies straight at your face!", [], [], None),
    (48.14, 49.48, "Total panic is C1:", ["C1"], [], None),
    (49.66, 50.80, "scared out of my wits.", ["scared out of my wits"], ["scared out of my wits"], None),
    (51.09, 52.42, '"I was scared out of my wits!"', ["scared out of my wits"], [], None),
    # 6. REDACTED TEASE
    (52.82, 53.35, "In real life?", ["real life"], [], "tease"),
    (53.83, 55.80, "Nobody says that when someone sneaks up behind you...", [], [], None),
    # 7. GOLDEN IRL PAYOFF (hard cut right after "ghost." @ raw 60.68s -> 0ms dead tail!)
    (56.17, 57.78, '"Bro, my soul left my body!"', ["my soul left my body"], ["my soul left my body"], "irl"),
    (58.24, 60.68, "Real-life English when a scare turns you into a ghost.", ["ghost"], [], None),
]
RAW_FINAL_END_S = 60.70  # Hard cut right after "ghost." (0ms dead tail)

# Canonical Retention v3 script segments for ep04-scared-bakery (172 spoken words, 0 artificial [GUESS] pauses)
# Dynamic Context -> Word -> Construction rhythm (unclamped natural pacing; crisp A1/A2 display tokens
# even when ElevenLabs reads phonetic "Ay-one" / "Ay-two" from SCRIPT_ELEVENLABS.md)
SCRIPT_SEGMENTS: list[dict[str, Any]] = [
    # 0. HOOK + INSTANT A1 SKIP (0.05s..5.85s | 20 words | "Stop saying..." + reel-spin pause -> "I'm scared!" @ 1.85s lock)
    {
        "beat": "hook",
        "text": "Stop saying...",
        "accents": [],
        "reveal_phrases": [],
        "prov_start": 0.05,
        "prov_end": 0.85,
    },
    {
        "beat": None,
        "text": "I'm scared!",
        "accents": ["I'm", "scared"],
        "reveal_phrases": ["I'm scared"],
        "prov_start": 1.88,
        "prov_end": 2.55,
    },
    {
        "beat": None,
        "text": "Skip A1 — here are 5 real-life moments to level up your English, from A2 to C1.",
        "accents": ["Skip A1", "5 real-life moments", "A2", "C1"],
        "reveal_phrases": [],
        "prov_start": 2.62,
        "prov_end": 5.85,
    },
    # 1. A2 — NERVOUS (26 words | Context -> Word -> Construction)
    {
        "beat": "a2",
        "text": (
            "You text someone you like. Three typing dots appear and disappear for two minutes. "
            'At A2, that\'s nervous. "I get so nervous waiting for a reply."'
        ),
        "accents": ["A2", "nervous"],
        "reveal_phrases": ["nervous"],
        "prov_start": 6.10,
        "prov_end": 16.90,
    },
    # 2. B1 — TERRIFIED (26 words | Context -> Word -> Construction)
    {
        "beat": "b1",
        "text": (
            "Next level. 3 AM, home alone — a plate crashes in your kitchen! "
            'That big, screaming fear is B1: terrified. "I was terrified to check the kitchen."'
        ),
        "accents": ["B1", "terrified"],
        "reveal_phrases": ["terrified"],
        "prov_start": 17.20,
        "prov_end": 28.00,
    },
    # 3. MID-VIDEO STAKES PIVOT (15 words | Anti-textbook + Glowing IRL 🔒 highlight)
    {
        "beat": "pivot",
        "text": "Now the advanced levels — plus a real-life bonus at the end that no textbook teaches.",
        "accents": ["real-life bonus", "no textbook"],
        "reveal_phrases": [],
        "prov_start": 28.30,
        "prov_end": 33.40,
    },
    # 4. B2 — PETRIFIED (26 words | Context -> Word -> Construction)
    {
        "beat": "b2",
        "text": (
            "Step off the bus, tap your pocket — your phone is gone, and the bus leaves! "
            'Frozen like stone — B2: petrified. "I just stood there, totally petrified."'
        ),
        "accents": ["B2", "petrified"],
        "reveal_phrases": ["petrified"],
        "prov_start": 33.70,
        "prov_end": 44.50,
    },
    # 5. C1 — SCARED OUT OF MY WITS (31 words | Context -> Word -> Construction)
    {
        "beat": "c1",
        "text": (
            "Hardest level. Giant bug on the wall. Blink once — it flies straight at your face! "
            'Total panic is C1: scared out of my wits. "I was scared out of my wits!"'
        ),
        "accents": ["C1", "scared out of my wits"],
        "reveal_phrases": ["scared out of my wits"],
        "prov_start": 44.80,
        "prov_end": 57.60,
    },
    # 6. REDACTED TEASE (12 words | sunny bakery snap-back + golden "Bro, [ ████████ ]!")
    {
        "beat": "tease",
        "text": "In real life? Nobody says that when someone sneaks up behind you...",
        "accents": ["real life"],
        "reveal_phrases": [],
        "prov_start": 57.90,
        "prov_end": 62.50,
    },
    # 7. GOLDEN IRL PAYOFF (16 words | hard cut on "ghost." with 0ms dead tail -> ~71.2s)
    {
        "beat": "irl",
        "text": '"Bro, my soul left my body!" Real-life English when a scare turns you into a ghost.',
        "accents": ["my soul left my body", "ghost"],
        "reveal_phrases": ["my soul left my body"],
        "prov_start": 62.75,
        "prov_end": 71.20,
    },
]

BEAT_ORDER = ["hook", "a2", "b1", "pivot", "b2", "c1", "tease", "irl"]


def mark_roles(seg_words: list[dict[str, Any]], phrases: list[str], role: str) -> None:
    """Tag first matching word sequence with `role` (and `accent: True` for reveal/bam roles)."""
    toks = [clean_tok(str(w.get("w", ""))) for w in seg_words]
    for phrase in phrases:
        p_toks = [clean_tok(p) for p in phrase.split() if clean_tok(p)]
        if not p_toks:
            continue
        k = len(p_toks)
        for i in range(len(toks) - k + 1):
            if toks[i : i + k] == p_toks:
                for j in range(i, i + k):
                    seg_words[j]["role"] = role
                    if role in ("reveal", "bam"):
                        seg_words[j]["accent"] = True
                break


def find_word(
    words: list[dict[str, Any]],
    substr: str,
    t_min: float,
    t_max: float,
    fallback: float,
    occurrence: int = 0,
) -> float:
    hits = 0
    needle = clean_tok(substr)
    for w in words:
        ws = float(w["s"])
        if t_min <= ws <= t_max and needle in clean_tok(str(w["w"])):
            if hits == occurrence:
                return round(ws, 3)
            hits += 1
    return round(fallback, 3)


def compute_mouth_track(
    voice: np.ndarray,
    sr: int,
    total_frames: int,
    fps: int = FPS,
) -> dict[str, Any]:
    """
    Compute 30 fps vocal-formant lip-sync (`mouth.json`) directly from `voice.wav`:
      - Band-pass filtered to speech formants (280-3400 Hz)
      - 15ms syllable contrast so multi-syllable words articulate rhythmically
      - Crisp silence gate closing cleanly to 0.000 on pauses >= 2 frames (including [GUESS] beats)
      - Asymmetric smoothing (snappy open, smooth release).
    """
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
    ref_rms = float(np.percentile(active_hr, 68)) if active_hr.size > 20 else 0.085
    peak_rms = float(np.percentile(active_hr, 98.5)) if active_hr.size > 20 else 0.24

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


def _synth_provisional_word(
    tok: str,
    dur_s: float,
    accent: bool,
    rng_gen: np.random.Generator,
    sr: int = SR,
) -> np.ndarray:
    """
    Synthesize a gentle, bed-safe vocal-formant syllable cadence guide for one word so
    provisional renders have realistic speech energy, RMS headroom, and clean formant lip-sync.
    """
    n = max(64, int(round(dur_s * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    clean = re.sub(r"[^a-zA-Z0-9]", "", tok)
    syls = max(1, min(4, len(re.findall(r"[aeiouyAEIOUY]+", clean)) or 1))

    # Fundamental pitch contours inside warm baritone/tenor vocal register (125-175 Hz)
    f0_base = (158.0 if accent else 136.0) + float(rng_gen.uniform(-8.0, 10.0))
    f0_contour = f0_base * (1.0 + (0.09 if tok.endswith("?") else -0.06) * (t / max(dur_s, 1e-4)))
    ph = 2.0 * np.pi * np.cumsum(f0_contour) / sr

    # Soft harmonic glottal buzz shaped into two speech-band formants (F1 ~520Hz, F2 ~1450Hz)
    glottal = (
        0.55 * np.sin(ph)
        + 0.38 * np.sin(2.0 * ph)
        + 0.28 * np.sin(3.0 * ph)
        + 0.20 * np.sin(4.0 * ph)
        + 0.14 * np.sin(5.0 * ph)
        + 0.10 * np.sin(7.0 * ph)
        + 0.08 * np.sin(9.0 * ph)
    )
    f1_lo, f1_hi = 380.0 + float(rng_gen.uniform(-40.0, 90.0)), 780.0 + float(rng_gen.uniform(-60.0, 100.0))
    f2_lo, f2_hi = 1150.0 + float(rng_gen.uniform(-90.0, 140.0)), 2150.0 + float(rng_gen.uniform(-140.0, 180.0))
    sos1 = signal.butter(2, [f1_lo, f1_hi], btype="bandpass", fs=sr, output="sos")
    sos2 = signal.butter(2, [f2_lo, f2_hi], btype="bandpass", fs=sr, output="sos")
    voiced = 0.65 * signal.sosfilt(sos1, glottal) + 0.45 * signal.sosfilt(sos2, glottal)

    # Syllable amplitude modulation so mouth.json articulates multi-syllable words naturally
    u = t / max(dur_s, 1e-4)
    syl_mod = 0.35 + 0.65 * (np.abs(np.sin(np.pi * syls * u)) ** 0.72)
    # Soft phrase envelope with 14ms attack/release
    atk = np.minimum(1.0, t / 0.014)
    rel = np.minimum(1.0, (dur_s - t) / 0.018)
    env = np.clip(atk * rel, 0.0, 1.0) * syl_mod

    y = voiced * env
    pk = float(np.max(np.abs(y))) + 1e-12
    # Slightly louder on emphasized/accent words so shout/reveal peaks trigger higher mouth opening
    target_amp = 0.34 if accent else 0.23
    return (y / pk * target_amp).astype(np.float32)


def build_provisional_voice(sr: int = SR) -> tuple[np.ndarray, list[dict[str, Any]], dict[str, int], list[dict[str, Any]]]:
    """
    Generate a clean, natural-B1-paced provisional guide `voice.wav` (~66.2s pre-guess -> ~70.1s
    post-guess) + exact word timings & pending `[GUESS:X.X]` pauses.
    """
    rng_gen = np.random.default_rng(4042026)
    base_dur = float(SCRIPT_SEGMENTS[-1]["prov_end"])
    n_total = int(round(base_dur * sr))
    full = np.zeros(n_total, dtype=np.float32)

    all_words: list[dict[str, Any]] = []
    beat_first_word_idx: dict[str, int] = {}
    pending_pauses: list[dict[str, Any]] = []

    for seg in SCRIPT_SEGMENTS:
        beat = seg["beat"]
        clean_text, markers = parse_guess_markers(seg["text"])
        tokens = [tok for tok in re.findall(r"[^\s]+", clean_text) if tok != "—"]
        s0 = float(seg["prov_start"])
        s1 = float(seg["prov_end"])
        span_dur = max(0.20, s1 - s0)

        weights = [word_weight(t) for t in tokens]
        # Add subtle extra natural breathing weight after sentence punctuation (B1 cadence)
        punct_gaps = [
            0.16 if re.search(r"[.!?][\"']?$", t) else 0.08 if re.search(r"[,;:]$", t) else 0.025
            for t in tokens
        ]
        # No trailing pause after final word of segment (inter-segment spacing already accounts for it)
        if punct_gaps:
            punct_gaps[-1] = 0.0
        total_gaps = sum(punct_gaps)
        # Ensure speech occupies at least 65% of the span
        if total_gaps > span_dur * 0.35:
            scale_g = (span_dur * 0.35) / max(total_gaps, 1e-6)
            punct_gaps = [g * scale_g for g in punct_gaps]
            total_gaps = sum(punct_gaps)

        speech_budget = max(0.10, span_dur - total_gaps)
        tw = max(sum(weights), 1e-6)

        base_word_idx = len(all_words)
        seg_words: list[dict[str, Any]] = []
        cursor = s0
        for tok, w_val, gap_after in zip(tokens, weights, punct_gaps):
            w_dur = max(0.08, speech_budget * (w_val / tw))
            ws = cursor
            we = min(s1, ws + w_dur)
            seg_words.append({"w": tok, "s": round(ws, 3), "e": round(we, 3)})
            cursor = we + gap_after

        mark_accents(seg_words, seg.get("accents", []))
        mark_roles(seg_words, seg.get("reveal_phrases", []), "reveal")

        # Synthesize gentle vocal-formant guide bursts directly aligned to each word
        for w_entry in seg_words:
            ws = float(w_entry["s"])
            we = float(w_entry["e"])
            wd = max(0.06, we - ws)
            burst = _synth_provisional_word(str(w_entry["w"]), wd, bool(w_entry.get("accent")), rng_gen, sr=sr)
            i0 = max(0, int(round(ws * sr)))
            i1 = min(n_total, i0 + len(burst))
            if i1 > i0:
                full[i0:i1] += burst[: i1 - i0]

        if beat and seg_words:
            beat_first_word_idx[beat] = base_word_idx

        for m in markers:
            pending_pauses.append(
                {
                    "kind": m["kind"],
                    "duration_sec": m["duration_sec"],
                    "after_word_idx": base_word_idx + m["after_word_offset"],
                    "beat": beat,
                }
            )
        all_words.extend(seg_words)

    # Normalize voiced RMS cleanly to channel vocal headroom (0.145)
    voiced = full[np.abs(full) > 0.015]
    rms_all = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else 0.145
    full = np.clip(full * (0.145 / rms_all), -0.92, 0.92).astype(np.float32)

    return full, all_words, beat_first_word_idx, pending_pauses


def _detect_speech_bounds(y: np.ndarray, sr: int = SR) -> tuple[float, float]:
    """Find first & last voiced speech timestamps in a studio-processed mono waveform."""
    hop = max(1, int(round(0.01 * sr)))
    n_frm = max(1, len(y) // hop)
    rms = np.array([np.sqrt(np.mean(y[i * hop : (i + 1) * hop] ** 2)) for i in range(n_frm)], dtype=np.float32)
    thresh = max(0.018, float(np.percentile(rms, 85)) * 0.12)
    idx = np.where(rms >= thresh)[0]
    if idx.size == 0:
        return 0.0, len(y) / float(sr)
    return float(idx[0] * hop) / sr, min(len(y) / float(sr), float((idx[-1] + 2) * hop) / sr)


def _load_studio_vocal(path: str, sr: int = SR) -> np.ndarray:
    """Decode & apply the mandatory channel studio vocal chain + voiced RMS normalization (0.145)."""
    raw = subprocess.check_output(
        [
            "ffmpeg", "-i", path,
            "-af", FFMPEG_VOCAL_CHAIN,
            "-f", "f32le", "-ac", "1", "-ar", str(sr), "-",
            "-loglevel", "error",
        ]
    )
    y = np.frombuffer(raw, dtype=np.float32).copy()
    y = np.tanh(y * 1.15) / np.tanh(1.15)
    voiced = y[np.abs(y) > 0.015]
    rms_all = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else 0.145
    return np.clip(y * (0.145 / rms_all), -0.95, 0.95).astype(np.float32)


def _concat_with_xfade(parts: list[np.ndarray], xfade_s: float = 0.012, sr: int = SR) -> tuple[np.ndarray, list[float]]:
    """Join processed vocal segments with click-free cosine crossfades, returning (audio, start_offsets_s)."""
    xf = max(2, int(round(xfade_s * sr)))
    out = parts[0].copy()
    starts = [0.0]
    for p in parts[1:]:
        n_xf = min(xf, len(out) // 3, len(p) // 3)
        start_idx = len(out) - n_xf
        starts.append(start_idx / float(sr))
        if n_xf > 1:
            u = ramp(n_xf).astype(np.float32)
            blend = out[-n_xf:] * (1.0 - u) + p[:n_xf] * u
            out = np.concatenate([out[:-n_xf], blend, p[n_xf:]]).astype(np.float32)
        else:
            out = np.concatenate([out, p]).astype(np.float32)
    return out, starts


def build_from_composite_elevenlabs(
    main_path: str,
    hook_path: str,
    tail_path: str,
    sr: int = SR,
) -> tuple[np.ndarray, list[dict[str, Any]], dict[str, int], list[dict[str, Any]]]:
    """
    Composite the upgraded `hook_new.mp3` + middle A2..Tease from `elevenlabs_raw.mp3` +
    `loop_tail.mp3` (cut cleanly at 6.815s right after "so next time" for a seamless verbal loop!).
    """
    hook_full = _load_studio_vocal(hook_path, sr=sr)
    main_full = _load_studio_vocal(main_path, sr=sr)
    tail_full = _load_studio_vocal(tail_path, sr=sr)

    h0 = int(round(HOOK_NEW_TRIM_START * sr))
    h1 = min(len(hook_full), int(round(HOOK_NEW_TRIM_END * sr)))
    m0 = int(round(MID_TRIM_START * sr))
    m1 = min(len(main_full), int(round(MID_TRIM_END * sr)))
    t0 = int(round(LOOP_TAIL_TRIM_START * sr))
    t1 = min(len(tail_full), int(round(LOOP_TAIL_TRIM_END * sr)))

    hook_seg = hook_full[h0:h1].copy()
    mid_seg = main_full[m0:m1].copy()
    tail_seg = tail_full[t0:t1].copy()

    # Tiny 6ms anti-click lead-in on hook_seg
    fi = min(len(hook_seg) // 20, int(round(0.006 * sr)))
    if fi > 1:
        hook_seg[:fi] *= ramp(fi).astype(np.float32)

    src, seg_starts = _concat_with_xfade([hook_seg, mid_seg, tail_seg], xfade_s=0.012, sr=sr)
    dur_audio = len(src) / float(sr)

    # Middle spans from RAW_CALIBRATED_SPANS (A2..Tease, excluding old hook [0..5] and old irl [-2:])
    mid_raw_spans = [
        sp for sp in RAW_CALIBRATED_SPANS
        if sp[0] >= MID_TRIM_START and sp[1] <= MID_TRIM_END
    ]

    all_words: list[dict[str, Any]] = []
    beat_first_word_idx: dict[str, int] = {}
    pending_pauses: list[dict[str, Any]] = []

    groups = [
        (HOOK_NEW_SPANS, seg_starts[0] - HOOK_NEW_TRIM_START),
        (mid_raw_spans, seg_starts[1] - MID_TRIM_START),
        (LOOP_TAIL_SPANS, seg_starts[2] - LOOP_TAIL_TRIM_START),
    ]

    for spans, off in groups:
        for s0, s1, text, accents, reveals, beat in spans:
            clean_text, markers = parse_guess_markers(text)
            as0 = max(0.0, s0 + off)
            as1 = min(dur_audio, s1 + off)
            base_word_idx = len(all_words)
            sw = align_span_energy(src, as0, as1, clean_text, sr=sr)
            mark_accents(sw, accents)
            mark_roles(sw, reveals, "reveal")
            if beat and sw:
                beat_first_word_idx[beat] = base_word_idx
            for m in markers:
                pending_pauses.append(
                    {
                        "kind": m["kind"],
                        "duration_sec": m["duration_sec"],
                        "after_word_idx": base_word_idx + m["after_word_offset"],
                        "beat": beat,
                    }
                )
            all_words.extend(sw)

    return src, all_words, beat_first_word_idx, pending_pauses


def build_from_elevenlabs(
    input_path: str,
    spans_json: str | None = None,
    sr: int = SR,
) -> tuple[np.ndarray, list[dict[str, Any]], dict[str, int], list[dict[str, Any]]]:
    """
    Process real ElevenLabs Mark v4 recording (`elevenlabs_raw.mp3`) with mandatory channel studio
    vocal chain, ZERO gap clamping, and sample-accurate clause alignment:
      - Trims opening silence so `"Stop saying..."` starts at `HOOK_START_S = 0.05s`
      - Inserts exact cosine-faded reel-spin silence between `"Stop saying..."` and `"I'm scared!"`
        so `"I'm scared!"` lands right at `TARGET_SCARED_START_S = 1.88s` (matching TopicSlotHook
        `LOCK_TIME = 1.85s` 1:1 with zero clicks!)
      - Preserves 100% of Mark's natural pauses & expressive `[gasp]` (ZERO `--clamp-gaps`!)
      - Hard cuts cleanly right after `"ghost."` (0ms dead tail).
    """
    raw = subprocess.check_output(
        [
            "ffmpeg", "-i", input_path,
            "-af", FFMPEG_VOCAL_CHAIN,
            "-f", "f32le", "-ac", "1", "-ar", str(sr), "-",
            "-loglevel", "error",
        ]
    )
    src = np.frombuffer(raw, dtype=np.float32).copy()
    src = np.tanh(src * 1.15) / np.tanh(1.15)
    voiced = src[np.abs(src) > 0.015]
    rms_all = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else 0.145
    src = np.clip(src * (0.145 / rms_all), -0.95, 0.95).astype(np.float32)

    # Trim dead tail right after "ghost." (0ms dead tail)
    if spans_json and os.path.exists(spans_json):
        speech_start, speech_end = _detect_speech_bounds(src, sr=sr)
        src = src[: min(len(src), int(round((speech_end + 0.02) * sr)))]
        with open(spans_json, encoding="utf-8") as f:
            raw_items = json.load(f)
        calibrated = [
            (
                float(it["start"]),
                float(it["end"]),
                str(it["text"]),
                list(it.get("accents", [])),
                list(it.get("reveal_phrases", [])),
                it.get("beat"),
            )
            for it in raw_items
        ]
    else:
        src = src[: min(len(src), int(round(RAW_FINAL_END_S * sr)))]
        calibrated = RAW_CALIBRATED_SPANS

    # 1. Align "Stop saying..." to start cleanly at HOOK_START_S (0.05s)
    raw_hook0_start = calibrated[0][0]
    lead_shift = HOOK_START_S - raw_hook0_start  # e.g. 0.05 - 0.09 = -0.04s
    if lead_shift < 0.0:
        cut_n = min(int(round((-lead_shift) * sr)), max(0, int(round(raw_hook0_start * sr))))
        src = src[cut_n:]
        pre_offset = -cut_n / float(sr)
    elif lead_shift > 0.0:
        pad_n = int(round(lead_shift * sr))
        src = np.concatenate([np.zeros(pad_n, dtype=np.float32), src])
        pre_offset = pad_n / float(sr)
    else:
        pre_offset = 0.0

    # 2. Splice exact click-free silence in the hook gap so "I'm scared!" lands at TARGET_SCARED_START_S (1.88s)
    #    (preserves "Stop saying..." at 0.05..0.98s + crisp 0.90s reel-spin window before 1.85s lock!)
    hook0_end_shifted = calibrated[0][1] + pre_offset
    hook1_start_shifted = calibrated[1][0] + pre_offset
    gap_delta = TARGET_SCARED_START_S - hook1_start_shifted  # e.g. 1.88 - 1.46 = +0.42s
    splice_t = 0.5 * (hook0_end_shifted + hook1_start_shifted)
    splice_idx = max(0, min(len(src), int(round(splice_t * sr))))
    fade_n = max(2, int(round(0.008 * sr)))

    if gap_delta > 0.005:
        ins_n = int(round(gap_delta * sr))
        left = src[:splice_idx].copy()
        right = src[splice_idx:].copy()
        fo = min(fade_n, len(left) // 2)
        fi = min(fade_n, len(right) // 2)
        if fo > 1:
            left[-fo:] *= ramp(fo)[::-1].astype(np.float32)
        if fi > 1:
            right[:fi] *= ramp(fi).astype(np.float32)
        src = np.concatenate([left, np.zeros(ins_n, dtype=np.float32), right]).astype(np.float32)
        post_offset = pre_offset + (ins_n / float(sr))
    elif gap_delta < -0.005:
        rem_n = min(int(round((-gap_delta) * sr)), max(0, int(round((hook1_start_shifted - hook0_end_shifted - 0.04) * sr))))
        cut_l = max(0, splice_idx - rem_n // 2)
        cut_r = min(len(src), cut_l + rem_n)
        left = src[:cut_l].copy()
        right = src[cut_r:].copy()
        xf = min(fade_n, len(left), len(right))
        if xf > 1:
            u = ramp(xf).astype(np.float32)
            blend = left[-xf:] * (1.0 - u) + right[:xf] * u
            src = np.concatenate([left[:-xf], blend, right[xf:]]).astype(np.float32)
            post_offset = pre_offset - ((cut_r - cut_l + xf) / float(sr))
        else:
            src = np.concatenate([left, right]).astype(np.float32)
            post_offset = pre_offset - ((cut_r - cut_l) / float(sr))
    else:
        post_offset = pre_offset

    dur_audio = len(src) / float(sr)
    all_words: list[dict[str, Any]] = []
    beat_first_word_idx: dict[str, int] = {}
    pending_pauses: list[dict[str, Any]] = []

    for idx_seg, (s0, s1, text, accents, reveals, beat) in enumerate(calibrated):
        clean_text, markers = parse_guess_markers(text)
        off = pre_offset if idx_seg == 0 else post_offset
        as0 = max(0.0, s0 + off)
        as1 = min(dur_audio, s1 + off)
        base_word_idx = len(all_words)
        sw = align_span_energy(src, as0, as1, clean_text, sr=sr)
        mark_accents(sw, accents)
        mark_roles(sw, reveals, "reveal")

        if beat and sw:
            beat_first_word_idx[beat] = base_word_idx
        for m in markers:
            pending_pauses.append(
                {
                    "kind": m["kind"],
                    "duration_sec": m["duration_sec"],
                    "after_word_idx": base_word_idx + m["after_word_offset"],
                    "beat": beat,
                }
            )
        all_words.extend(sw)

    return src, all_words, beat_first_word_idx, pending_pauses


def main() -> None:
    p = argparse.ArgumentParser(
        description="Process ElevenLabs voiceover (or generate provisional v3 guide) for ep04-scared-bakery."
    )
    p.add_argument("-i", "--input", default=SRC_MP3, help="Raw ElevenLabs MP3/WAV path.")
    p.add_argument("--spans", default=None, help="Optional calibrated JSON spans for real ElevenLabs recording.")
    p.add_argument(
        "--provisional",
        action="store_true",
        help="Generate timing-accurate provisional cadence guide even if elevenlabs_raw.mp3 is absent.",
    )
    p.add_argument(
        "--clamp-gaps",
        type=float,
        default=0.0,
        help=(
            "Legacy opt-in gap clamping in seconds (default 0.0 = DISABLED for Retention v3! "
            "Never strip natural ElevenLabs pauses for B1 learners)."
        ),
    )
    p.add_argument("--trigger-gap", type=float, default=0.22, help="Legacy gap threshold (default 0.22s).")
    args = p.parse_args()

    use_provisional = bool(args.provisional or not os.path.exists(args.input))
    if use_provisional:
        mode = "provisional"
        full, all_words, beat_first_word_idx, pending_pauses = build_provisional_voice(sr=SR)
    elif os.path.exists(HOOK_NEW_MP3) and os.path.exists(LOOP_TAIL_MP3) and not args.spans:
        mode = "elevenlabs_loop"
        full, all_words, beat_first_word_idx, pending_pauses = build_from_composite_elevenlabs(
            args.input, HOOK_NEW_MP3, LOOP_TAIL_MP3, sr=SR
        )
    else:
        mode = "elevenlabs"
        full, all_words, beat_first_word_idx, pending_pauses = build_from_elevenlabs(
            args.input, spans_json=args.spans, sr=SR
        )

    # Legacy opt-in gap clamping ONLY if explicitly requested (v3 default is 0.0 = disabled!)
    if args.clamp_gaps > 0.0:
        full, all_words = clamp_audio_gaps(
            full,
            SR,
            all_words,
            max_gap_sec=args.clamp_gaps,
            trigger_gap_sec=args.trigger_gap,
        )

    # Splice the 5 explicit Retention v3 [GUESS:X.X] mental-guess pauses (after any optional clamp)
    full, all_words, guess_beats = insert_guess_pauses(full, SR, all_words, pending_pauses)

    # Clean 10ms anti-click micro-fade at hard-cut end (0ms dead tail after "ghost.")
    fo = min(len(full) // 20, int(round(0.010 * SR)))
    if fo > 1:
        full[-fo:] *= ramp(fo)[::-1].astype(np.float32)

    total_s = round(len(full) / float(SR), 3)
    total_frames = int(np.ceil(total_s * FPS))

    # Build complete Retention v3 timeline.json
    hook_scare_t = find_word(all_words, "scared", 1.3, 4.2, 2.61)
    timeline: dict[str, Any] = {
        "mode": mode,
        "hook_start": round(float(all_words[0]["s"]), 3),
        "hook_lock": round(hook_scare_t, 3),
        "hook_im_t": find_word(all_words, "im", 1.0, 3.0, 1.87),
        "hook_scare_t": hook_scare_t,
        "a1_skip_t": find_word(all_words, "skip", 2.0, 6.5, 3.97),
        "ladder_sweep_t": find_word(all_words, "from", 4.0, 10.5, 8.39),
    }

    for idx, b in enumerate(BEAT_ORDER):
        wi = beat_first_word_idx[b]
        bs = round(float(all_words[wi]["s"]), 3)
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

    # Exact Cloze-Sentence slot-in reveal timestamps (with optional legacy guess_beats support)
    timeline["guess_beats"] = guess_beats
    for gb in guess_beats:
        bname = gb.get("beat")
        if bname:
            timeline[f"{bname}_guess_start"] = gb["start"]
            timeline[f"{bname}_guess_end"] = gb["end"]
            if bname == "tease":
                timeline["tease_guess_start"] = gb["start"]
                timeline["irl_reveal_t"] = timeline["irl_phrase"]
            else:
                rev_idx = int(gb.get("reveal_word_idx", 0))
                rev_t = float(all_words[rev_idx]["s"]) if rev_idx < len(all_words) else float(gb["end"])
                timeline[f"{bname}_reveal_t"] = round(rev_t, 3)

    for tier in ("a2", "b1", "b2", "c1"):
        rev_t = float(timeline.get(f"{tier}_reveal_t", timeline[f"{tier}_phrase"]))
        timeline[f"{tier}_reveal_t"] = round(rev_t, 3)
        timeline.setdefault(f"{tier}_guess_start", round(max(float(timeline[f"{tier}_start"]), rev_t - 0.30), 3))
        timeline.setdefault(f"{tier}_guess_end", round(rev_t, 3))

    timeline.setdefault("irl_reveal_t", round(float(timeline["irl_phrase"]), 3))
    timeline.setdefault("tease_guess_start", round(max(float(timeline["tease_start"]), float(timeline["irl_start"]) - 0.35), 3))
    timeline.setdefault("tease_guess_end", round(float(timeline["irl_start"]), 3))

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
        all_words, "gone", float(timeline["b2_start"]), float(timeline["b2_end"]), float(timeline["b2_start"]) + 3.2
    )
    timeline["c1_bug_perch_t"] = find_word(
        all_words, "bug", float(timeline["c1_start"]), float(timeline["c1_end"]), float(timeline["c1_start"]) + 1.2
    )
    timeline["c1_bug_dive_t"] = find_word(
        all_words, "flies", float(timeline["c1_start"]), float(timeline["c1_end"]), float(timeline["c1_start"]) + 3.5
    )
    timeline["tease_mask_start"] = find_word(
        all_words, "nobody", float(timeline["tease_start"]), float(timeline["tease_end"]), float(timeline["tease_start"]) + 1.2
    )
    timeline["irl_ghost_t"] = find_word(
        all_words, "soul", float(timeline["irl_start"]), float(timeline["irl_end"]), float(timeline["irl_start"]) + 0.2
    )
    timeline["loop_tail_t"] = find_word(
        all_words, "so", float(timeline["irl_start"]) + 3.0, total_s, max(float(timeline["irl_start"]) + 4.5, total_s - 0.85)
    )
    timeline["total_s"] = total_s
    timeline["total_dur"] = total_s
    timeline["total_frames"] = total_frames

    mouth = compute_mouth_track(full, SR, total_frames=total_frames, fps=FPS)

    os.makedirs(HERE, exist_ok=True)
    write_wav(os.path.join(HERE, "voice.wav"), full)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)
    with open(os.path.join(HERE, "mouth.json"), "w", encoding="utf-8") as f:
        json.dump(mouth, f, separators=(",", ":"))

    open_arr = np.array(mouth["open"], dtype=np.float32)
    spk_arr = np.array(mouth["speaking"], dtype=np.int32)
    irl_pct = 100.0 * float(timeline["irl_start"]) / max(total_s, 1e-6)
    print(
        f"[{mode.upper()}] Built ep04-scared-bakery voice.wav: {total_s:.3f}s ({total_frames} frames), "
        f"{len(all_words)} words, {len(guess_beats)} guess beats, clamp_gaps={args.clamp_gaps:.2f}s, "
        f"IRL unlock @ {irl_pct:.1f}%"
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
