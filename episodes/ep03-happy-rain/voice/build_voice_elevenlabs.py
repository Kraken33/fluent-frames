#!/usr/bin/env python3
"""
Processes the ElevenLabs v3/v4 voiceover (`elevenlabs_raw.mp3`) for `ep03-happy-rain`:
  - Applies the mandatory channel studio vocal signature (exact Ep01/Ep02 chain:
    -0.8 semitones pitch/timbre shift with 1:1 tempo restore, broadcast EQ,
    dry-booth early reflections, optical compression, and soft tape warmth)
  - Preserves the full natural 1:1 ElevenLabs acting intact, inserting a clean +1.20s
    thinking pause during the silent gap before the quiz answer ("Ecstatic!") so the
    recall-quiz timer breathes naturally, plus a clean +0.60s outro tail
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

# Mandatory channel studio vocal signature (exact Ep01/Ep02 ElevenLabs chain)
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

# Clean thinking pause inserted in the dead silence between quiz_q (ends 72.37s) and quiz_a (starts 73.02s)
QUIZ_SPLIT_S = 72.68
QUIZ_EXTRA_PAUSE_S = 1.20

# Exact measured speech spans from elevenlabs_raw.mp3 (78.681s) BEFORE quiz pause insertion
# (start_s, end_s, display_text, accent_phrases, beat_tag_or_None)
RAW_SPANS = [
    # HOOK
    (0.09, 1.68, 'Stop saying, "I\'m happy."', ["happy"], "hook"),
    (2.15, 5.81, "Watch how one lucky day goes from A1 to C1 English,", ["A1", "C1"], None),
    (6.09, 7.65, "and see where your level stops.", [], None),
    # A1
    (8.15, 9.08, "Level A1:", ["A1"], "a1"),
    (9.41, 9.73, "happy.", ["happy"], None),
    (10.30, 13.22, "9 AM, you find a $20 bill in your coat pocket.", [], None),
    (13.64, 14.22, '"I\'m happy."', ["happy"], None),
    (14.68, 15.80, "Simple, basic —", [], None),
    (16.12, 16.86, "everyone knows it.", [], None),
    # A2
    (17.37, 18.32, "Level A2:", ["A2"], "a2"),
    (18.59, 19.33, "delighted.", ["delighted"], None),
    (19.79, 23.57, "11:30, the barista gives you your favorite coffee completely free.", [], None),
    (24.01, 24.91, '"I\'m delighted!"', ["delighted"], None),
    (25.38, 27.17, "Warmer and more polite than happy —", [], None),
    (27.52, 29.02, "real, genuine pleasure.", [], None),
    # B1
    (29.59, 30.58, "Level B1:", ["B1"], "b1"),
    (30.87, 31.45, "thrilled.", ["thrilled"], None),
    (31.96, 35.88, "2 PM, your boss approves your two-week paid vacation on the spot.", [], None),
    (36.26, 37.20, '"I\'m thrilled!"', ["thrilled"], None),
    (37.66, 40.70, "Use thrilled when happiness mixes with pure excitement.", ["thrilled"], None),
    # B2
    (41.18, 42.15, "Level B2:", ["B2"], "b2"),
    (42.39, 43.20, "ecstatic.", ["ecstatic"], None),
    (43.60, 47.36, "6 PM, you open your inbox and get an offer for your dream job.", [], None),
    (47.78, 49.87, '"I\'m literally ecstatic right now!"', ["ecstatic"], None),
    (50.38, 52.18, "Overwhelming, electric joy —", [], None),
    (52.42, 53.56, "you can't stop smiling.", [], None),
    # C1
    (54.12, 55.18, "Level C1:", ["C1"], "c1"),
    (55.46, 56.38, "over the moon.", ["over the moon"], None),
    (56.85, 61.44, "9 PM, at the airport gate, they upgrade your flight to first class for free!", [], None),
    (61.78, 63.12, '"I\'m over the moon —', ["over the moon"], None),
    (63.34, 64.54, 'is this even real life?!"', [], None),
    (65.00, 66.55, "That's peak native joy.", [], None),
    # QUIZ QUESTION
    (67.04, 67.62, "Quick test:", [], "quiz_q"),
    (67.96, 72.37, "which B2 word means overwhelming, electric joy when you can't stop smiling?", ["B2"], None),
    # QUIZ ANSWER (shifted cleanly by +QUIZ_EXTRA_PAUSE_S after insertion)
    (73.02, 73.90, "Ecstatic!", ["Ecstatic"], "quiz_a"),
    # CTA (shifted cleanly by +QUIZ_EXTRA_PAUSE_S after insertion)
    (74.41, 76.73, "Follow and hit like right here for more videos —", ["Follow", "like"], "cta"),
    (76.97, 78.46, "and comment which level you reached!", [], None),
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
    if clean in ("9", "1130", "2", "6", "20"):
        return 4.5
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

    # Normalize voiced RMS cleanly to match our rainy-noir mix headroom
    rms_all = float(np.sqrt(np.mean(src[np.abs(src) > 0.015] ** 2)) + 1e-9)
    src = np.clip(src * (0.145 / rms_all), -0.95, 0.95).astype(np.float32)

    # Insert clean 1.20s thinking pause in the silent gap before quiz answer ("Ecstatic!")
    split_idx = int(round(QUIZ_SPLIT_S * SR))
    pause_buf = np.zeros(int(round(QUIZ_EXTRA_PAUSE_S * SR)), dtype=np.float32)
    tail = np.zeros(int(round(0.60 * SR)), dtype=np.float32)
    full = np.concatenate([src[:split_idx], pause_buf, src[split_idx:], tail]).astype(np.float32)
    total_dur = len(full) / SR

    # Shift spans after QUIZ_SPLIT_S by +QUIZ_EXTRA_PAUSE_S
    spans = []
    for s0, s1, text, accents, tag in RAW_SPANS:
        shift = QUIZ_EXTRA_PAUSE_S if s0 >= QUIZ_SPLIT_S else 0.0
        spans.append((s0 + shift, s1 + shift, text, accents, tag))

    all_words: list[dict] = []
    beat_starts: dict[str, float] = {}
    beat_words: dict[str, list[dict]] = {}
    cur_beat = "hook"

    for s0, s1, text, accents, tag in spans:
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
    timeline["hook_zoom_start"] = 1.75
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

    timeline["a1_bill_t"] = round(find_word("bill", timeline["a1_start"]), 3)
    timeline["a2_free_t"] = round(find_word("free", timeline["a2_start"]), 3)
    timeline["b1_approve_t"] = round(find_word("approves", timeline["b1_start"]), 3)
    timeline["b2_offer_t"] = round(find_word("offer", timeline["b2_start"]), 3)
    timeline["c1_upgrade_t"] = round(find_word("upgrade", timeline["c1_start"]), 3)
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
