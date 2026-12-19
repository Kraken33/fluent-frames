#!/usr/bin/env python3
"""
Synthesizes 100%-voice-consistent US English narration for `ep02-angry-zen-v2`
(Retention Format v2: Word Picker + A1 -> C1 -> IRL) using the locked channel
host anchor (`config/alex_voice_ref.wav`) via Qwen3-TTS Base Clone on Apple Silicon (MLX),
with phonetic CEFR spellings ("Ay-one".."See-one") and `clamp_audio_gaps` (`0.18s`).

Run with:
  HF_HOME="/Volumes/P7/Dev/HuggingFace-Cache" \
  /Volumes/P7/Dev/qwen3-tts/.venv/bin/python episodes/ep02-angry-zen-v2/voice/build_voice_qwen3.py
"""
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
from mlx_audio.tts.utils import load_model
from mlx_audio.utils import load_audio

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from dsp import SR, ramp, write_wav
from build_voice_elevenlabs import clamp_audio_gaps

BASE_MODEL_ID = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit"
REF_WAV = os.path.join(ROOT, "config", "alex_voice_ref.wav")
REF_TXT = os.path.join(ROOT, "config", "alex_voice_ref.txt")

HOOK_START_S = 0.05
HOOK_LOCK_S = 1.85
HOOK_POST_LOCK_S = 1.88

# Clean broadcast vocal finishing matching Ep01/Ep02 host timbre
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

# (beat_key, [(spoken_text, display_text, accent_phrases, pause_after_s), ...])
BEATS = [
    (
        "hook",
        [
            (
                "Stop saying this word.",
                "Stop saying this word...",
                [],
                0.00,  # aligned explicitly to finish <= 1.65s before HOOK_LOCK_S (1.85s)
            ),
            (
                "Angry! Let's upgrade it, Ay-one to See-one.",
                "ANGRY! Let's upgrade it — A1 to C1.",
                ["ANGRY", "A1", "C1"],
                0.16,
            ),
        ],
    ),
    (
        "a1",
        [
            (
                "Level Ay-one: angry. Eight ay-em, missed your train. I'm angry. Too weak, upgrade.",
                'Level A1: angry. 8 AM, missed your train. "I\'m angry." Too weak — upgrade.',
                ["angry"],
                0.16,
            ),
        ],
    ),
    (
        "a2",
        [
            (
                "Level Ay-two: frustrated. Eight fifteen, the next train is delayed twenty minutes in the rain.",
                "Level A2: frustrated. 8:15, the next train is delayed twenty minutes in the rain.",
                ["frustrated"],
                0.16,
            ),
            (
                "I'm so frustrated! Use frustrated when things keep blocking you and you feel stuck.",
                '"I\'m so frustrated!" Use frustrated when things keep blocking you and you feel stuck.',
                ["frustrated"],
                0.18,
            ),
        ],
    ),
    (
        "b1",
        [
            (
                "Level Bee-one: furious. Eight forty-five, someone steals your cab right in front of you and splashes your jacket.",
                "Level B1: furious. 8:45, someone steals your cab right in front of you and splashes your jacket.",
                ["furious"],
                0.16,
            ),
            (
                "I was furious! Way stronger than angry, pure, loud rage.",
                '"I was furious!" Way stronger than angry — pure, loud rage.',
                ["furious"],
                0.18,
            ),
        ],
    ),
    (
        "pivot",
        [
            (
                "Textbook anger stops here. At work, yelling gets you fired. Wait for the real-life phrase natives actually send.",
                "Textbook anger stops here — at work, yelling gets you fired. Wait for the real-life phrase natives actually send.",
                ["fired", "real-life"],
                0.18,
            ),
        ],
    ),
    (
        "b2",
        [
            (
                "Level Bee-two: fuming. Nine ay-em, coworker Dave steals your presentation slides in front of the whole team.",
                "Level B2: fuming. 9 AM, coworker Dave steals your presentation slides in front of the whole team.",
                ["fuming"],
                0.16,
            ),
            (
                "I'm literally fuming right now. Like a boiling kettle pouring steam, quiet, burning anger.",
                '"I\'m literally fuming right now." Like a boiling kettle pouring steam — quiet, burning anger.',
                ["fuming"],
                0.18,
            ),
        ],
    ),
    (
        "c1",
        [
            (
                "Level See-one: beside myself. Nine fifteen. Your boss replies: Great job, Dave!",
                'Level C1: beside myself. 9:15. Your boss replies: "Great job, Dave!"',
                ["beside myself"],
                0.16,
            ),
            (
                "I was beside myself with rage! One more word and I'm flipping this table!",
                '"I was beside myself with rage — one more word and I\'m flipping this table!"',
                ["beside myself"],
                0.18,
            ),
        ],
    ),
    (
        "tease",
        [
            (
                "Can't flip a table at work? Guess the four-word native weapon...",
                "Can't flip a table at work? Guess the four-word native weapon...",
                ["four-word"],
                0.18,
            ),
        ],
    ),
    (
        "irl",
        [
            (
                "Per my last email!",
                '"Per my last email!"',
                ["Per my last email"],
                0.20,
            ),
            (
                "Polite office code for: I already told you, and I'm about to destroy you, Dave.",
                "Polite office code for: I already told you — and I'm about to destroy you, Dave.",
                ["destroy"],
                0.00,  # Hard cut on the final word (0ms dead tail!)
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


def clamp_internal_silences(
    y: np.ndarray,
    sr: int = SR,
    max_gap_sec: float = 0.18,
    trigger_gap_sec: float = 0.22,
    rms_thresh: float = 0.014,
) -> np.ndarray:
    """
    Detect low-energy silent pauses inside a synthesized TTS clause (> trigger_gap_sec)
    and clamp each pause down to max_gap_sec via clamp_audio_gaps (15ms boundary guard +
    10ms raised-cosine crossfade) so natural internal pauses stay crisp and tight.
    """
    hop = max(1, int(round(0.010 * sr)))
    n_frames = len(y) // hop
    if n_frames < 8:
        return y
    frms = np.array(
        [np.sqrt(np.mean(y[i * hop : (i + 1) * hop] ** 2)) for i in range(n_frames)],
        dtype=np.float32,
    )
    voiced = frms >= rms_thresh
    # Convert voiced islands into synthetic spans so clamp_audio_gaps handles exact splicing
    spans: list[dict] = []
    i = 0
    while i < n_frames:
        if voiced[i]:
            j = i
            while j < n_frames and voiced[j]:
                j += 1
            spans.append({"s": (i * hop) / float(sr), "e": (j * hop) / float(sr)})
            i = j
        else:
            i += 1
    if len(spans) < 2:
        return y
    trimmed, _ = clamp_audio_gaps(
        y, sr, spans, max_gap_sec=max_gap_sec, trigger_gap_sec=trigger_gap_sec
    )
    return trimmed.astype(np.float32)


def process_vocal(
    raw: np.ndarray,
    native_sr: int,
    tempo: float = 1.0,
    tight_end: bool = False,
    clamp_gaps: float = 0.18,
) -> np.ndarray:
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
        lead_pad = int(0.018 * SR)
        tail_pad = int((0.020 if tight_end else 0.040) * SR)
        i0 = max(0, int(idx[0]) - lead_pad)
        i1 = min(len(y), int(idx[-1]) + tail_pad)
        y = y[i0:i1]

    rms = float(np.sqrt(np.mean(y ** 2)) + 1e-9)
    y = y * (0.145 / rms)
    y = np.tanh(y * 1.10) / np.tanh(1.10)
    if clamp_gaps > 0.0:
        y = clamp_internal_silences(y, SR, max_gap_sec=clamp_gaps, trigger_gap_sec=clamp_gaps + 0.04)
    # Anti-click micro fades on edges
    fi = min(len(y) // 6, int(0.004 * SR))
    fo = min(len(y) // 6, int(0.008 * SR))
    if fi > 1:
        y[:fi] *= ramp(fi).astype(np.float32)
    if fo > 1:
        y[-fo:] *= ramp(fo)[::-1].astype(np.float32)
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


def find_word_time(words: list[dict], target: str, t_min: float, t_max: float, fallback: float) -> float:
    tgt = clean_tok(target)
    for w in words:
        if t_min <= w["s"] <= t_max and clean_tok(w["w"]) == tgt:
            return round(w["s"], 3)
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

    # First pass: generate raw clips per clause so we can verify pacing & fit constraints cleanly
    rendered: list[tuple[str, int, str, list[str], float, np.ndarray]] = []
    clause_idx = 0
    total_clauses = sum(len(cl) for _, cl in BEATS)

    for beat_key, clauses in BEATS:
        for idx_in_beat, (spoken, display, accents, pause_after) in enumerate(clauses):
            clause_idx += 1
            is_last = clause_idx == total_clauses
            print(f"[{clause_idx}/{total_clauses}] ({beat_key}) Cloning: {spoken[:76]}...")
            raw = synth_raw_cloned(model, ref_audio_arr, ref_text, spoken, seed=6200 + clause_idx)

            # Hook clause 1 ("Stop saying this word...") finishes cleanly <= 1.65s before 1.85s lock!
            if beat_key == "hook" and idx_in_beat == 0:
                y = process_vocal(raw, model.sample_rate, tempo=1.0, tight_end=True, clamp_gaps=0.16)
                max_hook1 = 1.58
                if len(y) / SR > max_hook1:
                    needed_tempo = min(1.25, (len(y) / SR) / max_hook1)
                    y = process_vocal(raw, model.sample_rate, tempo=needed_tempo, tight_end=True, clamp_gaps=0.16)
                    print(f"    -> tempo-tightened hook1 x{needed_tempo:.2f} -> {len(y)/SR:.3f}s")
                else:
                    print(f"    -> {len(y)/SR:.3f}s")
            elif beat_key == "hook" and idx_in_beat == 1:
                y = process_vocal(raw, model.sample_rate, tempo=1.08, tight_end=False, clamp_gaps=0.14)
                if len(y) / SR > 2.08:
                    needed_tempo = min(1.22, (len(y) / SR) / 1.98 * 1.08)
                    y = process_vocal(raw, model.sample_rate, tempo=needed_tempo, tight_end=False, clamp_gaps=0.14)
                    print(f"    -> brisk hook2 x{needed_tempo:.2f} -> {len(y)/SR:.3f}s")
                else:
                    print(f"    -> brisk hook2 -> {len(y)/SR:.3f}s")
            elif beat_key == "a1":
                # Keep A1 brisk (~4.8-5.0s) so A2 lands <= 9.2s
                y = process_vocal(raw, model.sample_rate, tempo=1.06, tight_end=False, clamp_gaps=0.14)
                if len(y) / SR > 4.90:
                    needed_tempo = min(1.22, (len(y) / SR) / 4.80 * 1.06)
                    y = process_vocal(raw, model.sample_rate, tempo=needed_tempo, tight_end=False, clamp_gaps=0.14)
                    print(f"    -> brisk A1 x{needed_tempo:.2f} -> {len(y)/SR:.3f}s")
                else:
                    print(f"    -> {len(y)/SR:.3f}s")
            elif beat_key == "irl":
                # Keep IRL punchy and natural right at the final ~10%
                y = process_vocal(raw, model.sample_rate, tempo=1.02, tight_end=is_last, clamp_gaps=0.18)
                print(f"    -> {len(y)/SR:.3f}s")
            else:
                y = process_vocal(raw, model.sample_rate, tempo=1.08, tight_end=is_last, clamp_gaps=0.18)
                print(f"    -> {len(y)/SR:.3f}s")

            rendered.append((beat_key, idx_in_beat, display, accents, pause_after, y))

    # Assemble audio + energy-aware word timings
    all_audio: list[np.ndarray] = []
    all_words: list[dict] = []
    beat_first_word_idx: dict[str, int] = {}

    all_audio.append(np.zeros(int(round(HOOK_START_S * SR)), dtype=np.float32))
    cursor = HOOK_START_S

    for beat_key, idx_in_beat, display, accents, pause_after, y in rendered:
        if beat_key == "hook" and idx_in_beat == 1:
            # Lock "ANGRY!" right at HOOK_POST_LOCK_S (1.45s) after 1.40s lock chime
            gap_to_lock = max(0.04, HOOK_POST_LOCK_S - cursor)
            all_audio.append(np.zeros(int(round(gap_to_lock * SR)), dtype=np.float32))
            cursor += gap_to_lock

        c_start = cursor
        dur = len(y) / SR
        cw = align_words_energy_aware(y, display, c_start)
        mark_accents(cw, accents)
        if beat_key not in beat_first_word_idx and cw:
            beat_first_word_idx[beat_key] = len(all_words)
        all_words.extend(cw)

        all_audio.append(y)
        cursor += dur
        if pause_after > 0.0:
            all_audio.append(np.zeros(int(round(pause_after * SR)), dtype=np.float32))
            cursor += pause_after

    full = np.concatenate(all_audio).astype(np.float32)

    # Apply Retention v2 silence gap clamping (`0.18s`) on post-hook body so pacing stays tight
    # while preserving exact hook_lock sync at 1.40s -> 1.45s.
    a1_w_idx = beat_first_word_idx["a1"]
    a1_cut_sample = int(round(all_words[a1_w_idx]["s"] * SR))
    pre_hook = full[:a1_cut_sample]
    body_audio = full[a1_cut_sample:]
    body_offset = a1_cut_sample / float(SR)
    body_words_rel = []
    for w in all_words[a1_w_idx:]:
        w2 = dict(w)
        w2["s"] = round(max(0.0, w["s"] - body_offset), 4)
        w2["e"] = round(max(w2["s"], w["e"] - body_offset), 4)
        body_words_rel.append(w2)

    body_clamped, body_words_clamped = clamp_audio_gaps(
        body_audio, SR, body_words_rel, max_gap_sec=0.18, trigger_gap_sec=0.22
    )
    full = np.concatenate([pre_hook, body_clamped]).astype(np.float32)

    final_words: list[dict] = list(all_words[:a1_w_idx])
    for w in body_words_clamped:
        w2 = dict(w)
        w2["s"] = round(w["s"] + body_offset, 3)
        w2["e"] = round(w["e"] + body_offset, 3)
        final_words.append(w2)

    # Normalize voiced RMS cleanly to channel vocal headroom (no dead tail added!)
    voiced = full[np.abs(full) > 0.015]
    rms = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else 0.145
    full = np.clip(full * (0.145 / rms), -0.95, 0.95).astype(np.float32)

    total_s = round(len(full) / float(SR), 3)

    # Build timeline.json with all Retention v2 keys + legacy compatibility keys
    beat_order = ["hook", "a1", "a2", "b1", "pivot", "b2", "c1", "tease", "irl"]
    timeline: dict[str, float | int] = {
        "hook_start": round(HOOK_START_S, 3),
        "hook_lock": round(HOOK_LOCK_S, 3),
    }
    for idx, b in enumerate(beat_order):
        wi = beat_first_word_idx[b]
        bs = round(HOOK_START_S, 3) if b == "hook" else round(final_words[wi]["s"], 3)
        if idx + 1 < len(beat_order):
            next_wi = beat_first_word_idx[beat_order[idx + 1]]
            be = round(final_words[next_wi]["s"], 3)
        else:
            next_wi = len(final_words)
            be = total_s

        timeline[f"{b}_start"] = bs
        timeline[f"{b}_end"] = be
        first_acc = next((w["s"] for w in final_words[wi:next_wi] if w.get("accent")), bs)
        timeline[f"{b}_phrase"] = round(first_acc, 3)

    # Exact semantic 3D prop / SFX cue timestamps
    timeline["b1_splash_t"] = find_word_time(
        final_words, "splashes", timeline["b1_start"], timeline["b1_end"], timeline["b1_start"] + 4.5
    )
    timeline["pivot_irl_tease_t"] = find_word_time(
        final_words, "wait", timeline["pivot_start"], timeline["pivot_end"], timeline["pivot_start"] + 3.5
    )
    timeline["b2_steam_t"] = find_word_time(
        final_words, "boiling", timeline["b2_start"], timeline["b2_end"], timeline["b2_start"] + 6.0
    )
    timeline["c1_ping_t"] = find_word_time(
        final_words, "great", timeline["c1_start"], timeline["c1_end"], timeline["c1_start"] + 4.0
    )
    timeline["irl_reveal_t"] = timeline["irl_start"]
    timeline["total_s"] = total_s
    timeline["total_dur"] = total_s
    timeline["total_frames"] = int(np.ceil(total_s * 30))

    write_wav(os.path.join(HERE, "voice.wav"), full)
    with open(os.path.join(HERE, "words.json"), "w", encoding="utf-8") as f:
        json.dump(final_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)

    peak_gb = mx.get_peak_memory() / (1024 ** 3)
    irl_pct = 100.0 * float(timeline["irl_start"]) / max(total_s, 1e-6)
    print(
        f"\nDone! Locked-speaker Qwen3-TTS v2 voice.wav: {total_s:.3f}s "
        f"({timeline['total_frames']} frames), {len(final_words)} words, "
        f"IRL@{irl_pct:.1f}%, Peak RAM: {peak_gb:.2f} GB"
    )
    for k, v in timeline.items():
        print(f"  {k:16s}: {v}")


if __name__ == "__main__":
    main()
