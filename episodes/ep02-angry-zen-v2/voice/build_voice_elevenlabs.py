#!/usr/bin/env python3
"""
Ready-to-use ElevenLabs v3/v4 voiceover processor for `ep02-angry-zen-v2`
(Retention Format v2: Word Picker + A1 -> C1 -> IRL).

Usage (once `elevenlabs_raw.mp3` & measured `spans.json` are dropped into this folder):
  python3 episodes/ep02-angry-zen-v2/voice/build_voice_elevenlabs.py --clamp-gaps 0.18

Or apply gap-clamping in-place on an already processed `voice.wav` + `words.json`:
  python3 episodes/ep02-angry-zen-v2/voice/build_voice_elevenlabs.py --in-place --clamp-gaps 0.18
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from build_voice_elevenlabs import (
    _load_spans,
    _remap_existing_dir,
    clean_tok,
    process_voice_file,
)

SRC_MP3 = os.path.join(HERE, "elevenlabs_raw.mp3")
SPANS_JSON = os.path.join(HERE, "elevenlabs_spans.json")

BEAT_ORDER = ["hook", "a1", "a2", "b1", "pivot", "b2", "c1", "tease", "irl"]


def find_word(words: list[dict], substr: str, t_min: float, t_max: float, fallback: float) -> float:
    for w in words:
        ws = float(w.get("s", w.get("start", 0.0)))
        if t_min <= ws <= t_max and substr in clean_tok(str(w.get("w", ""))):
            return round(ws, 3)
    return round(fallback, 3)


def main() -> None:
    p = argparse.ArgumentParser(description="Process ElevenLabs voiceover for ep02-angry-zen-v2.")
    p.add_argument("-i", "--input", default=SRC_MP3, help="Raw ElevenLabs MP3/WAV path.")
    p.add_argument("-s", "--spans", default=SPANS_JSON, help="Measured spans JSON path.")
    p.add_argument(
        "--clamp-gaps",
        type=float,
        default=0.18,
        help="Max silent gap between consecutive words in seconds (default 0.18 for v2; 0.0 disables).",
    )
    p.add_argument("--trigger-gap", type=float, default=0.22, help="Gap threshold in seconds (default 0.22).")
    p.add_argument(
        "--in-place",
        action="store_true",
        help="Apply --clamp-gaps directly to existing voice.wav + words.json + timeline.json.",
    )
    args = p.parse_args()

    if args.in_place:
        _remap_existing_dir(HERE, clamp_gaps=args.clamp_gaps, trigger_gap=args.trigger_gap)
        return

    if not os.path.exists(args.input):
        raise FileNotFoundError(
            f"Missing ElevenLabs recording: {args.input}. "
            f"Generate from SCRIPT_ELEVENLABS.md and save as elevenlabs_raw.mp3."
        )
    if not os.path.exists(args.spans):
        raise FileNotFoundError(
            f"Missing measured spans file: {args.spans}. "
            f"Provide JSON spans list with beat tags ({', '.join(BEAT_ORDER)})."
        )

    spans = _load_spans(args.spans)
    _, words, timeline = process_voice_file(
        input_path=args.input,
        spans=spans,
        out_dir=HERE,
        clamp_gaps=args.clamp_gaps,
        trigger_gap=args.trigger_gap,
        tail_sec=0.0,  # Hard cut on final word (Retention v2)
        beat_order=BEAT_ORDER,
        extra_cues={"hook_lock": 1.85},
    )

    timeline["b1_splash_t"] = find_word(
        words, "splashes", timeline["b1_start"], timeline["b1_end"], timeline["b1_start"] + 4.5
    )
    timeline["pivot_irl_tease_t"] = find_word(
        words, "wait", timeline["pivot_start"], timeline["pivot_end"], timeline["pivot_start"] + 3.5
    )
    timeline["b2_steam_t"] = find_word(
        words, "boiling", timeline["b2_start"], timeline["b2_end"], timeline["b2_start"] + 6.0
    )
    timeline["c1_ping_t"] = find_word(
        words, "great", timeline["c1_start"], timeline["c1_end"], timeline["c1_start"] + 4.0
    )
    timeline["irl_reveal_t"] = timeline["irl_start"]
    timeline["total_s"] = timeline["total_dur"]

    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)

    print(
        f"Processed ep02-angry-zen-v2 ElevenLabs voice.wav: "
        f"{timeline['total_s']:.3f}s ({timeline['total_frames']} frames), "
        f"{len(words)} words, clamp_gaps={args.clamp_gaps:.2f}s"
    )


if __name__ == "__main__":
    main()
