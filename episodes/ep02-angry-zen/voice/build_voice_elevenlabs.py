#!/usr/bin/env python3
"""
Processes the ElevenLabs v3/v4 voiceover (`elevenlabs_raw.mp3`) for `ep02-angry-zen`:
  - Applies the mandatory channel studio vocal signature (exact Ep01 chain:
    -0.8 semitones pitch/timbre shift with 1:1 tempo restore, broadcast EQ,
    dry-booth early reflections, optical compression, and soft tape warmth)
  - Preserves the full natural 1:1 ElevenLabs acting & sigh intact (+0.60s clean tail)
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

# Mandatory channel studio vocal signature (exact Ep01 ElevenLabs chain)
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

# Exact measured speech spans from elevenlabs_raw.mp3 (80.431s)
# (start_s, end_s, display_text, accent_phrases, beat_tag_or_None)
# Span 14 (22.60..22.85) is an audible [sighs] breath — kept untouched in audio with no subtitle text.
SPANS = [
    # HOOK
    (0.15, 1.85, 'Stop saying, "I\'m angry."', ["angry"], "hook"),
    (2.33, 5.73, "Watch how one bad morning goes from A1 to C1 English,", ["A1", "C1"], None),
    (5.97, 7.34, "and see where your level stops.", [], None),
    # A1
    (7.87, 8.77, "Level A1:", ["A1"], "a1"),
    (9.17, 9.66, "angry.", ["angry"], None),
    (10.12, 12.70, "8 AM, you miss your train by two seconds.", [], None),
    (13.04, 13.91, '"I\'m angry."', ["angry"], None),
    (14.43, 14.93, "Simple,", [], None),
    (15.11, 15.49, "basic —", [], None),
    (15.82, 16.55, "everyone knows it.", [], None),
    # A2
    (17.01, 17.99, "Level A2:", ["A2"], "a2"),
    (18.45, 18.98, "frustrated.", ["frustrated"], None),
    (19.41, 22.24, "8:15, and the next train is delayed twenty minutes.", [], None),
    # 22.60..22.85 = natural [sighs] breath kept cleanly in audio
    (23.25, 24.47, '"I\'m so frustrated."', ["frustrated"], None),
    (24.96, 28.03, "Use frustrated when things keep blocking you and you feel stuck.", ["frustrated"], None),
    # B1
    (28.67, 29.61, "Level B1:", ["B1"], "b1"),
    (30.12, 30.73, "furious.", ["furious"], None),
    (31.11, 31.90, "8:45,", [], None),
    (32.07, 35.40, "someone steals your cab right in front of you and splashes your jacket.", [], None),
    (35.75, 36.97, '"I was furious!"', ["furious"], None),
    (37.28, 38.56, "Way stronger than angry —", [], None),
    (38.88, 40.31, "pure, loud rage.", [], None),
    # B2
    (40.99, 41.97, "Level B2:", ["B2"], "b2"),
    (42.45, 42.87, "fuming.", ["fuming"], None),
    (43.25, 47.92, "9 AM, and your coworker takes full credit for your presentation in front of the whole team.", [], None),
    (48.25, 49.05, '"I\'m literally', [], None),
    (49.30, 50.15, 'fuming right now."', ["fuming"], None),
    (50.60, 52.57, "Like a kettle boiling over with steam —", [], None),
    (52.97, 53.27, "quiet,", [], None),
    (53.57, 54.22, "burning anger.", [], None),
    # C1
    (54.85, 55.85, "Level C1:", ["C1"], "c1"),
    (56.28, 57.05, "beside myself.", ["beside myself"], None),
    (57.70, 58.50, "9:15.", [], None),
    (58.75, 60.69, "Your boss replies to your coworker's email:", [], None),
    (60.93, 61.71, '"Great job, Dave!"', ["Great job, Dave"], None),
    (62.04, 65.93, '"I was beside myself with rage — one more word and I\'m flipping this table!"', ["beside myself"], None),
    (66.33, 68.12, "That's peak native fury.", [], None),
    # QUIZ QUESTION
    (68.57, 69.00, "Quick test:", [], "quiz_q"),
    (69.32, 73.11, "which B2 word means burning with silent anger like a boiling kettle?", ["B2"], None),
    # QUIZ ANSWER
    (75.37, 75.99, "Fuming!", ["Fuming"], "quiz_a"),
    # CTA
    (76.40, 78.72, "Follow and hit like right here for more videos —", ["Follow", "like"], "cta"),
    (78.92, 80.24, "and comment which level you reached!", [], None),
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
    if clean in ("8", "9", "815", "845", "915"):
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

    # Normalize voiced RMS cleanly to match our Zen mix headroom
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
    timeline["hook_zoom_start"] = 1.90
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

    timeline["b1_splash_t"] = round(find_word("splashes", timeline["b1_start"]), 3)
    timeline["b2_steam_t"] = round(find_word("boiling", timeline["b2_start"]), 3)
    timeline["c1_ping_t"] = round(find_word("great", timeline["c1_start"]), 3)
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
