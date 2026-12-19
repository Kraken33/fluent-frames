#!/usr/bin/env python3
"""
Processes the ElevenLabs v3/v4 voiceover (`elevenlabs_raw.mp3`) for `ep01-tired-beach`:
  - Applies the mandatory channel studio vocal signature (exact ep04 chain:
    -0.8 semitones pitch/timbre shift with 1:1 tempo restore, broadcast EQ,
    dry-booth early reflections, optical compression, and soft tape warmth)
  - Preserves the full natural 1:1 ElevenLabs acting & sighs intact (+0.55s clean tail)
  - Computes energy-aware word-level timings (`words.json`) and beat markers (`timeline.json`)
"""
import json
import os
import re
import subprocess
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
from dsp import SR, write_wav

SRC_MP3 = os.path.join(HERE, "elevenlabs_raw.mp3")

# Mandatory channel studio vocal signature (exact ep04 chain)
PITCH_FACTOR = 0.955
TEMPO_RESTORE = 1.0 / PITCH_FACTOR

FFMPEG_VOCAL_CHAIN = (
    f"aresample={SR},"
    f"asetrate={int(round(SR * PITCH_FACTOR))},"
    f"aresample={SR},"
    f"atempo={TEMPO_RESTORE:.6f},"
    "highpass=f=85,"
    "equalizer=f=155:width_type=q:width=1.1:g=2.2,"
    "equalizer=f=420:width_type=q:width=1.4:g=-1.8,"
    "equalizer=f=3200:width_type=q:width=1.2:g=2.0,"
    "lowpass=f=14500,"
    "aecho=0.92:0.90:16|29:0.05|0.025,"
    "acompressor=threshold=-18dB:ratio=2.6:attack=12:release=110:makeup=2.2"
)

# Exact measured speech spans from elevenlabs_raw.mp3 (74.919s)
# (start_s, end_s, display_text, accent_phrases, beat_tag_or_None)
# Span 15 (20.65..21.00) is an audible [sighs] breath — kept untouched in audio with no subtitle text.
SPANS = [
    # HOOK
    (0.11, 1.83, 'Stop saying, "I\'m tired."', ["tired"], "hook"),
    (2.23, 5.52, "Watch how one workday goes from A1 to C1 English,", ["A1", "C1"], None),
    (5.75, 7.14, "and see where your level stops.", [], None),
    # A1
    (7.64, 8.58, "Level A1:", ["A1"], "a1"),
    (8.97, 9.43, "tired.", ["tired"], None),
    (9.86, 10.51, "9 AM,", [], None),
    (10.84, 11.82, "first coffee of the day.", [], None),
    (12.22, 13.09, '"I\'m tired."', ["tired"], None),
    (13.43, 14.56, "Simple, basic —", [], None),
    (14.83, 15.58, "everyone knows it.", [], None),
    # A2
    (16.04, 17.03, "Level A2:", ["A2"], "a2"),
    (17.32, 18.14, "exhausted.", ["exhausted"], None),
    (18.57, 19.19, "2 PM,", [], None),
    (19.40, 20.25, "three coffees deep.", [], None),
    (21.25, 22.23, '"I\'m exhausted."', ["exhausted"], None),
    (22.69, 23.74, "Stronger than tired —", [], None),
    (23.99, 25.82, "your energy is almost gone.", [], None),
    # B1
    (26.34, 27.35, "Level B1:", ["B1"], "b1"),
    (27.71, 28.23, "drained.", ["drained"], None),
    (28.62, 32.14, "6 PM, and your manager drops another stack of files on your desk.", [], None),
    (32.57, 34.58, '"That meeting completely drained me."', ["drained"], None),
    (34.97, 38.39, "Use drained when stress or people empty your mental battery.", ["drained"], None),
    # B2
    (38.87, 39.90, "Level B2:", ["B2"], "b2"),
    (40.21, 41.33, "running on fumes.", ["running on fumes"], None),
    (41.68, 45.12, "11 PM, seven empty mugs, and your eye starts twitching.", [], None),
    (45.45, 47.05, '"I\'m running on fumes right now."', ["running on fumes"], None),
    (47.36, 48.73, "Like a car with an empty tank —", [], None),
    (49.03, 50.67, "you're still moving on zero fuel.", [], None),
    # C1
    (51.16, 52.18, "Level C1:", ["C1"], "c1"),
    (52.51, 53.36, "dead on my feet.", ["dead on my feet"], None),
    (53.78, 54.44, "3 AM.", [], None),
    (54.64, 55.94, "You can barely sit upright,", [], None),
    (56.16, 57.09, "and your boss texts:", [], None),
    (57.35, 57.78, '"Quick call?"', ["Quick call"], None),
    (58.13, 60.82, '"I\'m dead on my feet — one more email and I\'m quitting!"', ["dead on my feet"], None),
    (61.11, 62.99, "That's peak native exhaustion.", [], None),
    # QUIZ QUESTION
    (63.30, 63.86, "Quick test:", [], "quiz_q"),
    (64.07, 67.55, "which B2 phrase means barely surviving on zero fuel?", ["B2"], None),
    # QUIZ ANSWER
    (69.21, 70.44, "Running on fumes!", ["Running on fumes"], "quiz_a"),
    # CTA
    (70.80, 74.74, "Follow and hit like right here for more videos — and comment which level you reached!", ["Follow", "like"], "cta"),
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


def word_weight(tok: str) -> float:
    clean = re.sub(r"[^a-zA-Z0-9]", "", tok)
    if clean.upper() in ("A1", "A2", "B1", "B2", "C1"):
        return 4.2
    if clean.upper() in ("AM", "PM"):
        return 4.0
    if clean in ("9", "2", "6", "11", "3"):
        return 3.0
    vowels = len(re.findall(r"[aeiouyAEIOUY]+", clean))
    punct = 1.4 if re.search(r"[.!?]$", tok) else 0.7 if re.search(r"[,;:]$", tok) else 0.0
    return max(1.8, vowels * 1.45 + len(clean) * 0.28 + punct)


def align_span_energy(y_full: np.ndarray, s0: float, s1: float, text: str) -> list[dict]:
    tokens = [tok for tok in re.findall(r"[^\s]+", text) if tok != "—"]
    if not tokens:
        return []
    i_start = max(0, int(round(s0 * SR)))
    i_end = min(len(y_full), int(round(s1 * SR)))
    seg = y_full[i_start:i_end]
    dur = len(seg) / SR
    hop = int(0.01 * SR)
    n_frames = max(1, len(seg) // hop)
    rms = np.array(
        [np.sqrt(np.mean(seg[i * hop : (i + 1) * hop] ** 2)) for i in range(n_frames)],
        dtype=np.float32,
    )
    thresh = max(0.012, float(np.percentile(rms, 25)) * 0.5)
    active = np.where(rms > thresh, 1.0, 0.08).astype(np.float32)
    cdf = np.cumsum(active)
    cdf /= max(float(cdf[-1]), 1e-6)

    weights = [word_weight(t) for t in tokens]
    tw = sum(weights)
    out = []
    cum = 0.0
    for tok, w in zip(tokens, weights):
        f0 = cum / tw
        cum += w
        f1 = cum / tw
        k0 = int(np.searchsorted(cdf, f0))
        k1 = int(np.searchsorted(cdf, f1))
        ws = s0 + min(dur, (k0 * hop) / SR)
        we = s0 + min(dur, max((k0 + 4) * hop, k1 * hop) / SR)
        if we <= ws + 0.04:
            we = min(s0 + dur, ws + 0.06)
        out.append({"w": tok, "s": round(ws, 3), "e": round(we, 3)})
    return out


def main() -> None:
    raw = subprocess.check_output(
        [
            "ffmpeg", "-i", SRC_MP3,
            "-af", FFMPEG_VOCAL_CHAIN,
            "-f", "f32le", "-ac", "1", "-ar", str(SR), "-",
            "-loglevel", "error",
        ]
    )
    src = np.frombuffer(raw, dtype=np.float32).copy()

    # Soft analog tape warmth (mandatory channel signature)
    src = np.tanh(src * 1.15) / np.tanh(1.15)

    # Normalize voiced RMS cleanly to match our beach mix headroom
    rms_all = float(np.sqrt(np.mean(src[np.abs(src) > 0.015] ** 2)) + 1e-9)
    src = np.clip(src * (0.145 / rms_all), -0.95, 0.95).astype(np.float32)

    # Append clean 0.60s breathing tail after the final word for smooth outro settle
    tail = np.zeros(int(round(0.60 * SR)), dtype=np.float32)
    full = np.concatenate([src, tail]).astype(np.float32)
    total_dur = len(full) / SR

    # Align all words and collect beat boundaries
    all_words: list[dict] = []
    beat_starts: dict[str, float] = {}
    beat_words: dict[str, list[dict]] = {}
    cur_beat = "hook"

    for s0, s1, text, accents, tag in SPANS:
        if tag:
            cur_beat = tag
            beat_starts[tag] = round(s0, 3)
            beat_words[tag] = []
        sw = align_span_energy(full, s0, s1, text)
        mark_accents(sw, accents)
        beat_words[cur_beat].extend(sw)
        all_words.extend(sw)

    order = ["hook", "a1", "a2", "b1", "b2", "c1", "quiz_q", "quiz_a", "cta"]
    timeline: dict[str, float | int] = {}
    for idx, k in enumerate(order):
        bs = beat_starts[k]
        be = beat_starts[order[idx + 1]] if idx + 1 < len(order) else round(total_dur, 3)
        timeline[f"{k}_start"] = bs
        timeline[f"{k}_end"] = be
        first_acc = next((w["s"] for w in beat_words[k] if w.get("accent")), bs)
        timeline[f"{k}_phrase"] = round(first_acc, 3)

    # Save exact key cue timings right into timeline.json so scene + SFX stay 100% locked!
    def find_word(substr: str, after: float = 0.0) -> float:
        for w in all_words:
            if w["s"] >= after and substr in clean_tok(w["w"]):
                return w["s"]
        return after

    timeline["b1_drop_t"] = round(find_word("drops", timeline["b1_start"]), 3)
    timeline["c1_ping_t"] = round(find_word("texts", timeline["c1_start"]) + 0.35, 3)
    timeline["cta_like_t"] = round(find_word("like", timeline["cta_start"]), 3)
    timeline["total_dur"] = round(total_dur, 3)
    timeline["total_frames"] = int(np.ceil(total_dur * 30))

    wav_out = os.path.join(HERE, "voice.wav")
    write_wav(wav_out, full)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)

    print(f"Processed ElevenLabs voice.wav: {timeline['total_dur']:.3f}s ({timeline['total_frames']} frames), {len(all_words)} words")
    for k, v in timeline.items():
        print(f"  {k:16s}: {v}")


if __name__ == "__main__":
    main()
