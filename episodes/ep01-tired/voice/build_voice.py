#!/usr/bin/env python3
"""
Synthesizes natural US English narration for ep01-tired locally via Piper neural TTS
(`en_US-ryan-medium.onnx`), applies the channel's studio vocal signature chain, marks
target vocabulary words with `accent: true` in `words.json`, and emits beat-locked
anchors in `timeline.json`.

Duration is calibrated strictly > 60s (~63-67s) for TikTok Creator Rewards.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
from dsp import SR, write_wav

MODEL_EN = os.path.expanduser("~/.local/share/piper-voices/en_US-ryan-medium.onnx")

# Broadcast studio vocal chain (warm clarity, dry booth, optical compression, tape warmth)
PITCH_FACTOR = 0.965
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

# Each beat is split into crisp short clauses so word timings stay tightly synced to audio!
# (beat_key, [(spoken_text, display_text, accent_phrases, pause_after_s), ...])
BEATS = [
    (
        "hook",
        [
            ("Stop saying, I'm tired.", "Stop saying, \"I'm tired.\"", ["tired"], 0.28),
            ("Watch how one workday goes from A 1 to C 1 English,", "Watch how one workday goes from A1 to C1 English,", ["A1", "C1"], 0.16),
            ("and see where your level stops.", "and see where your level stops.", [], 0.45),
        ],
    ),
    (
        "a1",
        [
            ("Level A 1: tired.", "Level A1: tired.", ["tired"], 0.25),
            ("Nine A M, first coffee of the day.", "9 AM, first coffee of the day.", [], 0.22),
            ("I'm tired.", "\"I'm tired.\"", ["tired"], 0.26),
            ("Simple, basic, everyone knows it.", "Simple, basic — everyone knows it.", [], 0.45),
        ],
    ),
    (
        "a2",
        [
            ("Level A 2: exhausted.", "Level A2: exhausted.", ["exhausted"], 0.26),
            ("Two P M, three coffees deep.", "2 PM, three coffees deep.", [], 0.22),
            ("I'm exhausted.", "\"I'm exhausted.\"", ["exhausted"], 0.28),
            ("Stronger than tired, your energy is almost gone.", "Stronger than tired — your energy is almost gone.", [], 0.48),
        ],
    ),
    (
        "b1",
        [
            ("Level B 1: drained.", "Level B1: drained.", ["drained"], 0.28),
            ("Six P M, and your manager drops another stack of files on your desk.", "6 PM, and your manager drops another stack of files on your desk.", [], 0.28),
            ("That meeting completely drained me.", "\"That meeting completely drained me.\"", ["drained"], 0.28),
            ("Use drained when stress or people empty your mental battery.", "Use drained when stress or people empty your mental battery.", ["drained"], 0.50),
        ],
    ),
    (
        "b2",
        [
            ("Level B 2: running on fumes.", "Level B2: running on fumes.", ["running on fumes"], 0.28),
            ("Eleven P M, seven empty mugs, and your eye starts twitching.", "11 PM, seven empty mugs, and your eye starts twitching.", [], 0.24),
            ("I'm running on fumes right now.", "\"I'm running on fumes right now.\"", ["running on fumes"], 0.28),
            ("Like a car with an empty tank, you're still moving on zero fuel.", "Like a car with an empty tank — you're still moving on zero fuel.", [], 0.52),
        ],
    ),
    (
        "c1",
        [
            ("Level C 1: dead on my feet.", "Level C1: dead on my feet.", ["dead on my feet"], 0.30),
            ("Three A M. You can barely sit upright,", "3 AM. You can barely sit upright —", [], 0.20),
            ("and your boss texts: Quick call?", "and your boss texts: \"Quick call?\"", [], 0.36),
            ("I'm dead on my feet. One more email and I'm quitting.", "\"I'm dead on my feet — one more email and I'm quitting.\"", ["dead on my feet"], 0.28),
            ("That's peak native exhaustion.", "That's peak native exhaustion.", [], 0.55),
        ],
    ),
    (
        "quiz_q",
        [
            ("Quick test: which B 2 phrase means barely surviving on zero fuel?", "Quick test: which B2 phrase means barely surviving on zero fuel?", ["B2"], 1.50),
        ],
    ),
    (
        "quiz_a",
        [
            ("Running on fumes!", "Running on fumes!", ["Running on fumes"], 0.32),
            ("Save all five animated flashcards in our app. Pack zero one is in the bio.", "Save all 5 animated flashcards in our app — Pack #01 is in the bio.", ["Pack"], 0.26),
            ("Comment which level you reached!", "Comment which level you reached!", [], 0.75),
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


def synth_clause(voice: PiperVoice, text: str, length_scale: float = 0.96) -> np.ndarray:
    cfg = SynthesisConfig(length_scale=length_scale, noise_scale=0.55, noise_w_scale=0.75)
    chunks = [chunk.audio_float_array for chunk in voice.synthesize(text, syn_config=cfg)]
    raw = np.concatenate(chunks).astype(np.float32) if chunks else np.zeros(1000, dtype=np.float32)
    native_sr = voice.config.sample_rate

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        # Write raw native SR wav then run ffmpeg vocal chain to 48kHz
        import wave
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
    idx = np.where(np.abs(y) > 0.004)[0]
    if len(idx) > 0:
        i0 = max(0, int(idx[0]) - int(0.025 * SR))
        i1 = min(len(y), int(idx[-1]) + int(0.065 * SR))
        y = y[i0:i1]
    y = np.tanh(y * 1.15) / np.tanh(1.15)
    return y.astype(np.float32)


def align_words_in_clause(display_text: str, t_start: float, t_end: float) -> list[dict]:
    tokens = [tok for tok in re.findall(r"[^\s]+", display_text) if tok != "—"]
    if not tokens:
        return []
    weights = [max(2.0, len(re.sub(r"[^a-zA-Z0-9]", "", tok)) + (1.4 if re.search(r"[,.!?:]$", tok) else 0.0)) for tok in tokens]
    total_w = sum(weights)
    dur = max(0.12, t_end - t_start)
    out = []
    cur = t_start
    for tok, w in zip(tokens, weights):
        wdur = dur * (w / total_w)
        out.append({"w": tok, "s": round(cur, 3), "e": round(cur + wdur, 3)})
        cur += wdur
    return out


def main() -> None:
    if not os.path.exists(MODEL_EN):
        raise FileNotFoundError(f"Piper voice not found: {MODEL_EN}")
    voice = PiperVoice.load(MODEL_EN)

    all_audio: list[np.ndarray] = []
    all_words: list[dict] = []
    timeline: dict[str, float | int] = {}

    lead_in = 0.22
    all_audio.append(np.zeros(int(round(lead_in * SR)), dtype=np.float32))
    cursor = lead_in

    for beat_key, clauses in BEATS:
        beat_start = cursor
        beat_words: list[dict] = []

        for spoken, display, accents, pause_after in clauses:
            y = synth_clause(voice, spoken, length_scale=0.96)
            dur = len(y) / SR
            c_start = cursor
            c_end = cursor + dur

            cw = align_words_in_clause(display, c_start, c_end)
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

    # Guarantee strictly > 61.5s for TikTok Creator Rewards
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

    print(f"Generated voice.wav: {timeline['total_dur']:.2f}s ({timeline['total_frames']} frames), {len(all_words)} words")
    for k, v in timeline.items():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
