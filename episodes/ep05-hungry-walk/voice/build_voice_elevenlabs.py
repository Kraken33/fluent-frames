#!/usr/bin/env python3
"""
Retention Format v3 voice builder for `ep05-hungry-walk` (Game Stages + Paper-Tear Edition).

Two seamless modes:
  1. Real ElevenLabs take (automatic when `elevenlabs_raw.mp3` exists and `--provisional` is NOT set).
  2. Provisional spoken English guide (`--provisional` or fallback when `elevenlabs_raw.mp3` is absent):
     - Renders crisp segment-accurate English speech via macOS `say` (`Reed (English (US))`),
       calibrates exact Retention v3 pacing (~67-70s, strictly >60s and <=74s, 0ms dead tail),
       leaves crisp ~0.68s stage-transition beats between game levels for the paper-tear rip,
       and writes exact `voice.wav`, `words.json`, `timeline.json`, and `mouth.json`.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from typing import Any

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from dsp import SR, dbg, ramp, read_wav, write_wav

FPS = 30
LOCK_TIME = 1.85

# Exact Retention v3 spoken segments for Ep05 Game Stages (174 words, B1-simple, zero quiz pauses)
SEGMENTS: list[dict[str, Any]] = [
    {
        "id": "hook_lead",
        "start_pin": 0.05,
        "speak": "Stop saying...",
        "display": "Stop saying...",
        "pause_after": 0.0,
    },
    {
        "id": "hook_body",
        "start_pin": 1.85,
        "speak": "I'm hungry! Skip Ay-one — let's jump through five fun levels to upgrade your English, from Ay-two to C1.",
        "display": "\"I'm hungry!\" Skip A1 — let's jump through five fun levels to upgrade your English, from A2 to C1.",
        "pause_after": 0.68,
    },
    {
        "id": "a2",
        "speak": "Level Ay-two. Midnight kitchen. You open the fridge — and find one sad bottle of mustard! Your stomach growls loud. That's starving. I'm starving right now.",
        "display": "Level A2. Midnight kitchen. You open the fridge — and find one sad bottle of mustard! Your stomach growls loud. That's starving. \"I'm starving right now.\"",
        "pause_after": 0.72,
    },
    {
        "id": "b1",
        "speak": "Level B1. Pouring rain at nine. You finally reach the diner, and the neon sign flips to closed! That weak, empty feeling is famished. I was totally famished.",
        "display": "Level B1. Pouring rain at nine. You finally reach the diner, and the neon sign flips to closed! That weak, empty feeling is famished. \"I was totally famished.\"",
        "pause_after": 0.50,
    },
    {
        "id": "pivot",
        "speak": "Wait — it gets way wilder. Plus one real-life word at the end everyone actually uses.",
        "display": "Wait — it gets way wilder. Plus one real-life word at the end everyone actually uses.",
        "pause_after": 0.68,
    },
    {
        "id": "b2",
        "speak": "Level B2. Loud night market, sizzling hot food everywhere! A giant cheesy pizza lands right in front of you — you could attack the whole box! Wild hunger is ravenous. I felt completely ravenous.",
        "display": "Level B2. Loud night market, sizzling hot food everywhere! A giant cheesy pizza lands right in front of you — you could attack the whole box! Wild hunger is ravenous. \"I felt completely ravenous.\"",
        "pause_after": 0.72,
    },
    {
        "id": "c1",
        "speak": "Level C1. Imagine a giant dinner table — one tiny snack will never save you! Huge, dramatic hunger is could eat a horse. I could eat a horse!",
        "display": "Level C1. Imagine a giant dinner table — one tiny snack will never save you! Huge, dramatic hunger is could eat a horse. \"I could eat a horse!\"",
        "pause_after": 0.70,
    },
    {
        "id": "tease",
        "speak": "In real life? Nobody says that when a friend asks one innocent question...",
        "display": "In real life? Nobody says that when a friend asks one innocent question...",
        "pause_after": 0.48,
    },
    {
        "id": "irl",
        "speak": "Sorry, I'm hangry! Real-life English when being hungry makes you angry until you get food.",
        "display": "\"Sorry, I'm hangry!\" Real-life English when being hungry makes you angry until you get food.",
        "pause_after": 0.0,
    },
]


def clean_tok(w: str) -> str:
    return re.sub(r"[^a-z0-9']+", "", w.lower())


def word_weight(w: str) -> float:
    c = clean_tok(w)
    base = max(1.0, len(c) * 0.55 + 0.6)
    if re.search(r"[.!?]$", w):
        base += 1.65
    elif re.search(r"[,:—]$", w):
        base += 0.75
    return base


def trim_silence(x: np.ndarray, thr: float = 0.008) -> np.ndarray:
    a = np.abs(x)
    idx = np.where(a > thr)[0]
    if len(idx) == 0:
        return x
    i0 = max(0, int(idx[0]) - int(0.015 * SR))
    i1 = min(len(x), int(idx[-1]) + int(0.035 * SR))
    out = x[i0:i1].copy()
    f = min(int(0.008 * SR), len(out) // 4)
    if f > 2:
        r = ramp(f)
        out[:f] *= r
        out[-f:] *= r[::-1]
    return out


def synth_say_segment(text: str, rate: int = 206, voice: str = "Reed (English (US))") -> np.ndarray:
    with tempfile.TemporaryDirectory() as td:
        aiff = os.path.join(td, "seg.aiff")
        wav = os.path.join(td, "seg.wav")
        subprocess.run(["say", "-v", voice, "-r", str(rate), "-o", aiff, text], check=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                aiff,
                "-ac",
                "1",
                "-ar",
                str(SR),
                "-af",
                "highpass=f=85,equalizer=f=240:t=q:w=1.2:g=2.0,equalizer=f=3200:t=q:w=1.4:g=2.5,acompressor=threshold=-18dB:ratio=3:attack=5:release=60",
                wav,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        data, _ = read_wav(wav)
        mono = data[0] if data.ndim == 2 else data
        return trim_silence(mono)


def distribute_words(tokens: list[str], t0: float, dur: float, seg_id: str) -> list[dict[str, Any]]:
    weights = [word_weight(tok) for tok in tokens]
    total_w = sum(weights) or 1.0
    words: list[dict[str, Any]] = []
    cur = t0
    for tok, wt in zip(tokens, weights):
        wdur = dur * (wt / total_w)
        end_trim = 0.12 if re.search(r"[.!?]$", tok) and wdur > 0.32 else 0.02
        words.append(
            {
                "w": tok,
                "s": round(cur, 3),
                "e": round(max(cur + 0.08, cur + wdur - end_trim), 3),
                "seg": seg_id,
            }
        )
        cur += wdur
    return words


def tag_words_and_timeline(words: list[dict[str, Any]], seg_spans: dict[str, tuple[float, float]], total_s: float) -> dict[str, Any]:
    revealed_segs: set[str] = set()
    timeline: dict[str, Any] = {
        "mode": "provisional_say",
        "format": "game_stages_paper_tear",
        "hook_start": round(seg_spans["hook_lead"][0], 3),
        "hook_lock": LOCK_TIME,
        "hook_im_t": LOCK_TIME,
        "hook_hungry_t": LOCK_TIME + 0.25,
        "hook_end": round(seg_spans["a2"][0], 3),
        "a2_start": round(seg_spans["a2"][0], 3),
        "a2_end": round(seg_spans["b1"][0], 3),
        "b1_start": round(seg_spans["b1"][0], 3),
        "b1_end": round(seg_spans["pivot"][0], 3),
        "pivot_start": round(seg_spans["pivot"][0], 3),
        "pivot_end": round(seg_spans["b2"][0], 3),
        "b2_start": round(seg_spans["b2"][0], 3),
        "b2_end": round(seg_spans["c1"][0], 3),
        "c1_start": round(seg_spans["c1"][0], 3),
        "c1_end": round(seg_spans["tease"][0], 3),
        "tease_start": round(seg_spans["tease"][0], 3),
        "tease_end": round(seg_spans["irl"][0], 3),
        "irl_start": round(seg_spans["irl"][0], 3),
        "irl_end": round(total_s, 3),
        # Exact moments the paper tears open into the next game stage:
        "tear_a2_t": round(seg_spans["a2"][0] - 0.14, 3),
        "tear_b1_t": round(seg_spans["b1"][0] - 0.14, 3),
        "tear_b2_t": round(seg_spans["b2"][0] - 0.14, 3),
        "tear_c1_t": round(seg_spans["c1"][0] - 0.14, 3),
        "tear_irl_t": round(seg_spans["tease"][0] - 0.14, 3),
        "guess_beats": [],
        "total_s": round(total_s, 3),
        "total_dur": round(total_s, 3),
        "total_frames": int(round(total_s * FPS)),
    }

    for i, w in enumerate(words):
        seg = w["seg"]
        c = clean_tok(w["w"])

        if seg == "hook_body":
            if c == "hungry":
                w["accent"] = True
                timeline["hook_hungry_t"] = w["s"]
                timeline["hook_phrase"] = w["s"]
            if c == "a1":
                timeline["a1_skip_t"] = w["s"]
            if c == "a2":
                timeline["ladder_sweep_t"] = w["s"]

        if seg == "a2":
            if c == "open" or c == "fridge":
                timeline.setdefault("a2_fridge_t", w["s"])
            if c == "mustard":
                timeline["a2_mustard_t"] = w["s"]
            if c == "growls":
                timeline["a2_growl_t"] = w["s"]
            if c == "starving":
                w["accent"] = True
                if "a2" not in revealed_segs:
                    w["role"] = "reveal"
                    revealed_segs.add("a2")
                    timeline["a2_reveal_t"] = w["s"]
                    timeline["a2_phrase"] = w["s"]

        if seg == "b1":
            if c == "nine":
                timeline["b1_clock_t"] = w["s"]
            if c == "closed":
                timeline["b1_closed_t"] = w["s"]
            if c == "famished":
                w["accent"] = True
                if "b1" not in revealed_segs:
                    w["role"] = "reveal"
                    revealed_segs.add("b1")
                    timeline["b1_reveal_t"] = w["s"]
                    timeline["b1_phrase"] = w["s"]

        if seg == "pivot":
            if c == "wait" or c == "wilder":
                timeline.setdefault("pivot_freeze_t", w["s"])
            if c == "reallife":
                timeline["pivot_irl_tease_t"] = w["s"]
                timeline["pivot_phrase"] = w["s"]

        if seg == "b2":
            if c == "pizza" or c == "lands":
                timeline.setdefault("b2_pizza_t", w["s"])
            if c == "attack":
                timeline["b2_lunge_t"] = w["s"]
            if c == "ravenous":
                w["accent"] = True
                if "b2" not in revealed_segs:
                    w["role"] = "reveal"
                    revealed_segs.add("b2")
                    timeline["b2_reveal_t"] = w["s"]
                    timeline["b2_phrase"] = w["s"]

        if seg == "c1":
            if c == "table":
                timeline["c1_table_t"] = w["s"]
            if c == "snack":
                timeline["c1_carrot_t"] = w["s"]
            if c == "could" and i + 3 < len(words) and clean_tok(words[i + 3]["w"]) == "horse":
                is_first = "c1" not in revealed_segs
                for k in range(4):
                    words[i + k]["accent"] = True
                    if is_first:
                        words[i + k]["role"] = "reveal"
                if is_first:
                    revealed_segs.add("c1")
                    timeline["c1_reveal_t"] = w["s"]
                    timeline["c1_phrase"] = w["s"]
                    timeline["c1_horse_t"] = max(timeline["c1_start"] + 1.2, w["s"] - 2.4)

        if seg == "tease":
            if c == "friend":
                timeline["tease_bestie_t"] = w["s"]
                timeline["tease_mask_start"] = w["s"]

        if seg == "irl":
            if c == "hangry":
                w["accent"] = True
                w["role"] = "reveal"
                if i > 0 and clean_tok(words[i - 1]["w"]) == "i'm":
                    words[i - 1]["accent"] = True
                    words[i - 1]["role"] = "reveal"
                    timeline["irl_reveal_t"] = words[i - 1]["s"]
                    timeline["irl_phrase"] = words[i - 1]["s"]
                else:
                    timeline["irl_reveal_t"] = w["s"]
                    timeline["irl_phrase"] = w["s"]
            if c == "food":
                timeline["irl_snack_t"] = max(timeline["irl_start"] + 2.3, w["s"] - 1.35)

    for w in words:
        w.pop("seg", None)

    return timeline


def build_mouth_json(mono: np.ndarray, total_s: float) -> dict[str, Any]:
    sos = signal.butter(2, [220 / (SR * 0.5), 2800 / (SR * 0.5)], btype="band", output="sos")
    vf = signal.sosfilt(sos, mono)
    n_frames = int(round(total_s * FPS))
    hop = int(round(SR / FPS))
    raw_rms = np.zeros(n_frames, dtype=np.float64)
    for f in range(n_frames):
        i0 = f * hop
        i1 = min(len(vf), i0 + hop)
        if i1 > i0:
            raw_rms[f] = float(np.sqrt(np.mean(vf[i0:i1] ** 2)))

    p95 = float(np.percentile(raw_rms[raw_rms > 1e-5], 95)) if np.any(raw_rms > 1e-5) else 0.1
    norm = np.clip(raw_rms / max(p95, 1e-4), 0.0, 1.0)
    speaking = (norm > 0.12).astype(int)
    return {
        "fps": FPS,
        "open": [round(float(v), 3) for v in norm],
        "speaking": [int(v) for v in speaking],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--provisional", action="store_true")
    parser.add_argument("--rate", type=int, default=206)
    args = parser.parse_args()

    raw_mp3 = os.path.join(HERE, "elevenlabs_raw.mp3")
    if os.path.exists(raw_mp3) and not args.provisional:
        print(f"Found {raw_mp3} — delegating to shared ElevenLabs processor...")
        subprocess.run(
            [sys.executable, os.path.join(ROOT, "scripts", "build_voice_elevenlabs.py"), "--ep", EP_DIR],
            check=True,
        )
        return

    print(f"Building Ep05 Game Stages provisional spoken guide (rate={args.rate} wpm, natural unclamped Retention v3)...")
    clips: list[tuple[dict[str, Any], np.ndarray]] = []
    for seg in SEGMENTS:
        c = synth_say_segment(seg["speak"], rate=args.rate)
        clips.append((seg, c))

    placements: list[tuple[dict[str, Any], float, np.ndarray]] = []
    cursor = 0.0
    for seg, clip in clips:
        dur = len(clip) / SR
        t0 = float(seg["start_pin"]) if "start_pin" in seg else cursor
        if t0 < cursor and "start_pin" in seg:
            t0 = cursor + 0.05
        placements.append((seg, t0, clip))
        cursor = t0 + dur + float(seg.get("pause_after", 0.55))

    total_s = placements[-1][1] + len(placements[-1][2]) / SR  # 0ms dead tail!
    print(f"Assembled voice duration: {total_s:.2f}s ({int(round(total_s * FPS))} frames)")

    total_n = int(round(total_s * SR))
    mono = np.zeros(total_n, dtype=np.float64)
    all_words: list[dict[str, Any]] = []
    seg_spans: dict[str, tuple[float, float]] = {}

    for seg, t0, clip in placements:
        i0 = int(round(t0 * SR))
        n = min(len(clip), total_n - i0)
        if n > 0:
            mono[i0 : i0 + n] += clip[:n]
        dur = len(clip) / SR
        seg_spans[seg["id"]] = (t0, t0 + dur)
        toks = seg["display"].split()
        all_words.extend(distribute_words(toks, t0, dur, seg["id"]))

    pk = float(np.max(np.abs(mono))) or 1.0
    mono = mono * (dbg(-3.0) / pk)

    timeline = tag_words_and_timeline(all_words, seg_spans, total_s)
    mouth = build_mouth_json(mono, total_s)

    write_wav(os.path.join(HERE, "voice.wav"), np.vstack([mono, mono]), bits=24)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "mouth.json"), "w", encoding="utf-8") as f:
        json.dump(mouth, f)

    print(f"Wrote voice.wav, words.json ({len(all_words)} words), timeline.json, mouth.json!")
    for k in (
        "hook_hungry_t",
        "tear_a2_t",
        "a2_reveal_t",
        "tear_b1_t",
        "b1_reveal_t",
        "pivot_start",
        "tear_b2_t",
        "b2_reveal_t",
        "tear_c1_t",
        "c1_reveal_t",
        "tear_irl_t",
        "tease_start",
        "irl_reveal_t",
        "total_s",
    ):
        print(f"  {k}: {timeline.get(k)}")


if __name__ == "__main__":
    main()
