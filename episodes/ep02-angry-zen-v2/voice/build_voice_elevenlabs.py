#!/usr/bin/env python3
"""
Processes the ElevenLabs v3/v4 voiceover (`elevenlabs_raw.mp3`) for `ep02-angry-zen-v2`
(Retention Format v2: Word Picker + A1 -> C1 -> IRL):
  - Applies the mandatory channel studio vocal signature (exact Ep01/Ep02/Ep03 chain:
    -0.8 semitones pitch/timbre shift with 1:1 tempo restore, broadcast EQ,
    dry-booth early reflections, optical compression, and soft analog tape warmth)
  - Aligns the opening cleanly so `"Stop saying this word..."` plays during `0.05..1.59s`
    and `"ANGRY!"` lands right at `~1.88s` (matching `REEL_TIMING.LOCK_TIME = 1.85s` 1:1)
  - Smart gap clamping (`--clamp-gaps`, default `0.18` for v2; `0.0` disables) trims overly
    long pauses while preserving the hook lock gap AND the expressive `[sighs]` breath before
    `"I'm so frustrated!"` 100% intact, with `0ms` dead tail after `"Dave."`
  - Computes energy-aware word-level timings (`words.json`), beat markers (`timeline.json`),
    and high-quality per-frame 30 fps vocal-formant lip-sync (`mouth.json`).

Usage:
  python3 episodes/ep02-angry-zen-v2/voice/build_voice_elevenlabs.py --clamp-gaps 0.18
"""
from __future__ import annotations

import argparse
import json
import os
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
    mark_accents,
)

SRC_MP3 = os.path.join(HERE, "elevenlabs_raw.mp3")
HOOK_LOCK_S = 1.85
TARGET_ANGRY_START_S = 1.88

# Audible [sighs] breath before "I'm so frustrated!" in raw elevenlabs_raw.mp3 (kept 100% intact!)
RAW_SIGH_START_S = 18.88
RAW_SIGH_END_S = 19.44
RAW_FINAL_END_S = 77.28  # Hard cut right after "Dave." (0ms dead tail)

# Exact measured speech spans from elevenlabs_raw.mp3 (77.479s)
# (start_s, end_s, display_text, accent_phrases, beat_tag_or_None)
RAW_SPANS: list[tuple[float, float, str, list[str], str | None]] = [
    # HOOK (Variant 1: Word Picker + "ANGRY! Let's upgrade it — A1 to C1.")
    (0.10, 1.61, "Stop saying this word...", [], "hook"),
    (1.90, 2.42, "ANGRY!", ["ANGRY"], None),
    (2.80, 3.51, "Let's upgrade it —", [], None),
    (3.82, 4.98, "A1 to C1.", ["A1", "C1"], None),
    # A1
    (5.46, 6.35, "Level A1:", ["A1"], "a1"),
    (6.69, 7.05, "angry.", ["angry"], None),
    (7.54, 8.25, "8 AM,", [], None),
    (8.58, 9.43, "missed your train.", [], None),
    (9.84, 10.70, '"I\'m angry."', ["angry"], None),
    (11.05, 11.67, "Too weak —", [], None),
    (11.95, 12.38, "upgrade.", [], None),
    # A2
    (12.79, 13.73, "Level A2:", ["A2"], "a2"),
    (14.03, 14.65, "frustrated.", ["frustrated"], None),
    (15.12, 15.87, "8:15,", [], None),
    (16.17, 18.57, "the next train is delayed twenty minutes in the rain.", [], None),
    # Audible [sighs] breath at 18.88..19.44s (untouched in audio, no subtitle text)
    (19.45, 20.66, '"I\'m so frustrated!"', ["frustrated"], None),
    (21.08, 24.08, "Use frustrated when things keep blocking you and you feel stuck.", ["frustrated"], None),
    # B1
    (24.59, 25.57, "Level B1:", ["B1"], "b1"),
    (25.88, 26.61, "furious.", ["furious"], None),
    (27.00, 27.83, "8:45,", [], None),
    (28.17, 31.30, "someone steals your cab right in front of you and splashes your jacket.", [], None),
    (31.67, 32.89, '"I was furious!"', ["furious"], None),
    (33.14, 34.49, "Way stronger than angry —", [], None),
    (34.79, 36.44, "pure, loud rage.", [], None),
    # MID-VIDEO STAKES PIVOT (first IRL tease!)
    (36.73, 38.40, "Textbook anger stops here —", [], "pivot"),
    (38.68, 39.16, "at work,", [], None),
    (39.39, 40.68, "yelling gets you fired.", ["fired"], None),
    (40.99, 43.38, "Wait for the real-life phrase natives actually send.", ["real-life"], None),
    # B2
    (43.94, 44.96, "Level B2:", ["B2"], "b2"),
    (45.23, 45.72, "fuming.", ["fuming"], None),
    (46.17, 46.86, "9 AM,", [], None),
    (47.15, 50.63, "coworker Dave steals your presentation slides in front of the whole team.", [], None),
    (50.97, 52.82, '"I\'m literally fuming right now."', ["fuming"], None),
    (53.21, 55.21, "Like a boiling kettle pouring steam —", [], None),
    (55.54, 57.01, "quiet, burning anger.", [], None),
    # C1
    (57.45, 58.45, "Level C1:", ["C1"], "c1"),
    (58.77, 59.75, "beside myself.", ["beside myself"], None),
    (60.11, 60.94, "9:15.", [], None),
    (61.24, 62.13, "Your boss replies:", [], None),
    (62.36, 63.09, '"Great job, Dave!"', ["Great job, Dave"], None),
    (63.38, 65.36, '"I was beside myself with rage —', ["beside myself"], None),
    (65.50, 67.56, 'one more word and I\'m flipping this table!"', ["flipping"], None),
    # REDACTED TEASE
    (67.91, 69.05, "Can't flip a table at work?", [], "tease"),
    (69.40, 71.06, "Guess the four-word native weapon...", ["four-word"], None),
    # IRL PAYOFF (hard cut after "Dave.")
    (71.36, 72.48, '"Per my last email!"', ["Per my last email"], "irl"),
    (72.82, 74.16, "Polite office code for:", [], None),
    (74.32, 75.32, "I already told you —", [], None),
    (75.58, 77.27, "and I'm about to destroy you, Dave.", ["destroy"], None),
]

BEAT_ORDER = ["hook", "a1", "a2", "b1", "pivot", "b2", "c1", "tease", "irl"]


def find_word(words: list[dict[str, Any]], substr: str, t_min: float, t_max: float, fallback: float) -> float:
    for w in words:
        ws = float(w["s"])
        if t_min <= ws <= t_max and substr in clean_tok(str(w["w"])):
            return round(ws, 3)
    return round(fallback, 3)


def compute_mouth_track(
    voice: np.ndarray,
    sr: int,
    total_frames: int,
    fps: int = 30,
    sigh_range: tuple[float, float] | None = None,
) -> dict[str, Any]:
    """
    Compute high-quality 30 fps audio-driven lip-sync (`mouth.json`) directly from `voice.wav`:
      - Band-pass filtered to vocal speech formants (`280–3400 Hz`)
      - Per-frame RMS + short-window (15ms) syllable contrast so multi-syllable words articulate
      - Crisp noise gate closing cleanly to `0.000` on every pause > 60ms
      - Soft slight open (~0.18) during the audible `[sighs]` breath
      - Asymmetric smoothing (fast 1-frame open attack, smooth 2-frame jaw close)
      - Dynamic emphasis: calm speech `0.25–0.65`, dramatic shouts `0.85–1.00`.
    """
    y = np.asarray(voice, dtype=np.float64)
    if y.ndim == 2:
        y = y.mean(axis=0)

    # 1. Vocal formant band-pass (280-3400 Hz)
    sos = signal.butter(4, [280.0, 3400.0], btype="bandpass", fs=sr, output="sos")
    vf = signal.sosfiltfilt(sos, y)

    # 2. High-res 15ms sliding formant RMS (5ms hop) for syllable-level articulation contrast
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

    # Local 120ms average envelope for syllable dip/peak contrast
    k_loc = max(3, int(round(120.0 / hop_ms)))
    kernel = np.ones(k_loc, dtype=np.float64) / k_loc
    hr_local = np.convolve(hr_rms, kernel, mode="same")

    # Voiced reference level (robust 68th percentile of active formant speech)
    active_hr = hr_rms[hr_rms > 0.016]
    ref_rms = float(np.percentile(active_hr, 68)) if active_hr.size > 20 else 0.095
    peak_rms = float(np.percentile(active_hr, 98.5)) if active_hr.size > 20 else 0.28

    raw_open = np.zeros(total_frames, dtype=np.float64)
    gate_open = np.zeros(total_frames, dtype=bool)
    gate_thresh = max(0.013, ref_rms * 0.14)

    for f in range(total_frames):
        s0 = int(round((f / float(fps)) * sr))
        s1 = min(len(vf), int(round(((f + 1) / float(fps)) * sr)))
        if s1 <= s0:
            continue
        frm_rms = float(np.sqrt(np.mean(sq[s0:s1])))
        h0 = max(0, int(round((f / float(fps)) * 1000.0 / hop_ms)))
        h1 = min(n_hr, max(h0 + 1, int(round(((f + 1) / float(fps)) * 1000.0 / hop_ms))))
        short_mean = float(np.mean(hr_rms[h0:h1]))
        short_min = float(np.min(hr_rms[h0:h1]))
        short_max = float(np.max(hr_rms[h0:h1]))
        loc_val = float(np.mean(hr_local[h0:h1]))

        # Blend RMS and short peak while letting intra-word syllable dips drop jaw cleanly
        syl_energy = 0.60 * short_mean + 0.40 * short_max
        contrast = float(np.clip(short_mean / (0.68 * loc_val + 0.015), 0.38, 1.32))
        dip_factor = 0.72 + 0.28 * float(np.clip(short_min / (short_max + 1e-6), 0.0, 1.0))

        if frm_rms >= gate_thresh or short_max >= gate_thresh * 1.18:
            gate_open[f] = True
            # Two-zone dynamic curve: calm speech -> 0.25..0.65, loud shouts -> 0.85..1.00
            norm = syl_energy / max(ref_rms, 1e-6)
            if norm <= 1.25:
                base = 0.22 + 0.43 * ((norm / 1.25) ** 0.82)
            else:
                shout_u = np.clip((syl_energy - 1.25 * ref_rms) / max(peak_rms - 1.25 * ref_rms, 0.05), 0.0, 1.0)
                base = 0.65 + 0.35 * (shout_u ** 0.75)
            val = base * (0.78 + 0.22 * contrast) * dip_factor
            raw_open[f] = float(np.clip(val, 0.10, 1.00))

    # 3. Crisp silence gate: force 0.000 on every pause >= 2 frames (> 60ms)
    # Fill isolated 1-frame micro-consonant stops inside words, keep >= 2-frame pauses strictly closed
    closed_runs = ~gate_open
    f = 0
    while f < total_frames:
        if closed_runs[f]:
            j = f
            while j < total_frames and closed_runs[j]:
                j += 1
            run_len = j - f
            if run_len == 1 and f > 0 and j < total_frames:
                # Tiny plosive closure (<= 33ms): dip jaw naturally instead of hard snap
                raw_open[f] = min(raw_open[f - 1], raw_open[j]) * 0.35
                gate_open[f] = True
            else:
                raw_open[f:j] = 0.0
            f = j
        else:
            f += 1

    # 4. Natural asymmetric smoothing (fast ~1f open attack, smooth ~2f close release)
    smoothed = np.zeros(total_frames, dtype=np.float64)
    prev = 0.0
    for f in range(total_frames):
        target = raw_open[f]
        if target >= prev:
            cur = 0.82 * target + 0.18 * prev  # snappy ~1-frame jaw open
        else:
            cur = 0.55 * target + 0.45 * prev  # smooth ~2-frame jaw close
        # Hard close cleanly during confirmed silent pauses (>= 2 frames closed)
        if not gate_open[f] and (f == 0 or not gate_open[f - 1]):
            cur = 0.0
        if cur < 0.045:
            cur = 0.0
        smoothed[f] = float(np.clip(cur, 0.0, 1.0))
        prev = smoothed[f]

    # 5. Soft slight open (~0.18) on the expressive audible [sighs] breath
    if sigh_range is not None:
        s_t0, s_t1 = sigh_range
        sf0 = max(0, int(np.floor(s_t0 * fps)))
        sf1 = min(total_frames, int(np.ceil(s_t1 * fps)))
        if sf1 > sf0:
            u = np.linspace(0.0, 1.0, sf1 - sf0)
            sigh_curve = 0.18 * (np.sin(np.pi * u) ** 0.75)
            for idx, fi in enumerate(range(sf0, sf1)):
                smoothed[fi] = float(sigh_curve[idx])

    open_list = [round(float(v), 3) for v in smoothed]
    speaking_list = [1 if v > 0.08 else 0 for v in open_list]
    return {
        "fps": fps,
        "open": open_list,
        "speaking": speaking_list,
    }


def main() -> None:
    p = argparse.ArgumentParser(description="Process ElevenLabs voiceover for ep02-angry-zen-v2.")
    p.add_argument("-i", "--input", default=SRC_MP3, help="Raw ElevenLabs MP3/WAV path.")
    p.add_argument(
        "--clamp-gaps",
        type=float,
        default=0.18,
        help="Max silent gap between consecutive words in seconds (default 0.18 for v2; 0.0 disables).",
    )
    p.add_argument("--trigger-gap", type=float, default=0.22, help="Gap threshold in seconds (default 0.22).")
    args = p.parse_args()

    if not os.path.exists(args.input):
        raise FileNotFoundError(f"Missing ElevenLabs recording: {args.input}")

    # 1. Decode + apply mandatory channel ElevenLabs studio vocal chain
    raw = subprocess.check_output(
        [
            "ffmpeg", "-i", args.input,
            "-af", FFMPEG_VOCAL_CHAIN,
            "-f", "f32le", "-ac", "1", "-ar", str(SR), "-",
            "-loglevel", "error",
        ]
    )
    src = np.frombuffer(raw, dtype=np.float32).copy()

    # Soft analog tape warmth (mandatory channel signature)
    src = np.tanh(src * 1.15) / np.tanh(1.15)

    # Normalize voiced RMS cleanly to match Zen garden mix headroom
    rms_all = float(np.sqrt(np.mean(src[np.abs(src) > 0.015] ** 2)) + 1e-9)
    src = np.clip(src * (0.145 / rms_all), -0.95, 0.95).astype(np.float32)

    # Trim dead tail right after "Dave." (0ms dead tail)
    end_idx = min(len(src), int(round(RAW_FINAL_END_S * SR)))
    src = src[:end_idx]

    # 2. Align opening so "ANGRY!" (raw 1.90s) lands right at TARGET_ANGRY_START_S (1.88s)
    #    matching REEL_TIMING.LOCK_TIME = 1.85s 1:1 with zero drift!
    raw_angry_start = RAW_SPANS[1][0]  # 1.90s
    lead_shift = raw_angry_start - TARGET_ANGRY_START_S  # +0.02s trim from leading silence
    if lead_shift > 0.0:
        cut_n = min(int(round(lead_shift * SR)), int(round(RAW_SPANS[0][0] * SR)))
        src = src[cut_n:]
        time_offset = -cut_n / float(SR)
    elif lead_shift < 0.0:
        pad_n = int(round((-lead_shift) * SR))
        src = np.concatenate([np.zeros(pad_n, dtype=np.float32), src])
        time_offset = pad_n / float(SR)
    else:
        time_offset = 0.0

    # 3. Build aligned words from exact measured spans
    all_words: list[dict[str, Any]] = []
    beat_first_word_idx: dict[str, int] = {}
    sigh_start = RAW_SIGH_START_S + time_offset
    sigh_end = RAW_SIGH_END_S + time_offset
    sigh_word_idx = -1

    for idx_span, (s0, s1, text, accents, tag) in enumerate(RAW_SPANS):
        as0 = max(0.0, s0 + time_offset)
        as1 = min(len(src) / float(SR), s1 + time_offset)
        sw = align_span_energy(src, as0, as1, text, sr=SR)
        mark_accents(sw, accents)
        if tag and sw:
            beat_first_word_idx[tag] = len(all_words)
        # Remember first word right after [sighs] ("I'm so frustrated!")
        if s0 == 19.45:
            sigh_word_idx = len(all_words)
        all_words.extend(sw)

    # 4. Smart gap clamping (`--clamp-gaps`):
    #    - Never clamp before "ANGRY!" (preserves exact 1.85s Word Picker lock sync!)
    #    - Protect the expressive [sighs] breath (`sigh_start..sigh_end`) as a synthetic
    #      non-subtitle guard entry so it is NEVER clipped!
    full = src
    if args.clamp_gaps > 0.0:
        # Start clamping right after "ANGRY!" finishes (word index 5 = "Let's")
        angry_word_idx = next(i for i, w in enumerate(all_words) if clean_tok(w["w"]) == "angry")
        split_w_idx = angry_word_idx + 1
        split_sample = int(round(all_words[angry_word_idx]["e"] * SR))
        pre_lock = full[:split_sample]
        post_lock = full[split_sample:]
        post_offset = split_sample / float(SR)

        # Build relative word list including a protective sentinel for [sighs]
        rel_items: list[dict[str, Any]] = []
        for idx_w in range(split_w_idx, len(all_words)):
            if idx_w == sigh_word_idx:
                rel_items.append({
                    "__sigh__": True,
                    "s": round(max(0.0, sigh_start - post_offset), 4),
                    "e": round(max(0.0, sigh_end - post_offset), 4),
                })
            w2 = dict(all_words[idx_w])
            w2["s"] = round(max(0.0, w2["s"] - post_offset), 4)
            w2["e"] = round(max(w2["s"], w2["e"] - post_offset), 4)
            rel_items.append(w2)

        clamped_post, clamped_rel = clamp_audio_gaps(
            post_lock,
            SR,
            rel_items,
            max_gap_sec=args.clamp_gaps,
            trigger_gap_sec=args.trigger_gap,
        )
        full = np.concatenate([pre_lock, clamped_post]).astype(np.float32)

        new_words: list[dict[str, Any]] = list(all_words[:split_w_idx])
        for item in clamped_rel:
            if item.get("__sigh__"):
                sigh_start = round(item["s"] + post_offset, 3)
                sigh_end = round(item["e"] + post_offset, 3)
                continue
            item["s"] = round(item["s"] + post_offset, 3)
            item["e"] = round(item["e"] + post_offset, 3)
            new_words.append(item)
        all_words = new_words

    # Clean 10ms anti-click micro-fade at hard-cut end (0ms dead tail)
    fo = min(len(full) // 20, int(round(0.010 * SR)))
    if fo > 1:
        full[-fo:] *= ramp(fo)[::-1].astype(np.float32)

    total_s = round(len(full) / float(SR), 3)
    total_frames = int(np.ceil(total_s * 30))

    # 5. Build complete Retention v2 timeline.json
    timeline: dict[str, float | int] = {
        "hook_start": round(float(all_words[0]["s"]), 3),
        "hook_lock": round(HOOK_LOCK_S, 3),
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
        first_acc = next((float(w["s"]) for w in all_words[wi:next_wi] if w.get("accent")), bs)
        timeline[f"{b}_phrase"] = round(first_acc, 3)

    timeline["a2_sigh_start"] = round(sigh_start, 3)
    timeline["a2_sigh_end"] = round(sigh_end, 3)
    timeline["b1_splash_t"] = find_word(
        all_words, "splashes", float(timeline["b1_start"]), float(timeline["b1_end"]), float(timeline["b1_start"]) + 4.5
    )
    timeline["pivot_irl_tease_t"] = find_word(
        all_words, "wait", float(timeline["pivot_start"]), float(timeline["pivot_end"]), float(timeline["pivot_start"]) + 3.5
    )
    timeline["b2_steam_t"] = find_word(
        all_words, "boiling", float(timeline["b2_start"]), float(timeline["b2_end"]), float(timeline["b2_start"]) + 6.0
    )
    timeline["c1_ping_t"] = find_word(
        all_words, "great", float(timeline["c1_start"]), float(timeline["c1_end"]), float(timeline["c1_start"]) + 4.0
    )
    timeline["irl_reveal_t"] = timeline["irl_start"]
    timeline["total_s"] = total_s
    timeline["total_dur"] = total_s
    timeline["total_frames"] = total_frames

    # 6. Compute high-quality 30 fps vocal-formant lip-sync (`mouth.json`)
    mouth = compute_mouth_track(
        full,
        SR,
        total_frames=total_frames,
        fps=30,
        sigh_range=(sigh_start, sigh_end),
    )

    # 7. Write outputs
    write_wav(os.path.join(HERE, "voice.wav"), full)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)
    with open(os.path.join(HERE, "mouth.json"), "w", encoding="utf-8") as f:
        json.dump(mouth, f, separators=(",", ":"))

    open_arr = np.array(mouth["open"], dtype=np.float32)
    spk_arr = np.array(mouth["speaking"], dtype=np.int32)
    shout_frames = int(np.sum(open_arr >= 0.75))
    closed_frames = int(np.sum(open_arr == 0.0))
    print(
        f"Processed ElevenLabs voice.wav: {total_s:.3f}s ({total_frames} frames), "
        f"{len(all_words)} words, clamp_gaps={args.clamp_gaps:.2f}s"
    )
    print(
        f"Generated mouth.json: {len(open_arr)} frames @ 30fps | "
        f"speaking={int(spk_arr.sum())} ({100*spk_arr.mean():.1f}%), "
        f"closed(0.0)={closed_frames} ({100*closed_frames/len(open_arr):.1f}%), "
        f"shout(>=0.75)={shout_frames}, max={open_arr.max():.3f}, "
        f"mean_speaking={open_arr[spk_arr==1].mean():.3f}"
    )
    for k, v in timeline.items():
        print(f"  {k:18s}: {v}")


if __name__ == "__main__":
    main()
