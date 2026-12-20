#!/usr/bin/env python3
"""
Reusable ElevenLabs studio voiceover processor (Retention v3 natural pacing + legacy v2 gap-clamping).

Features:
  - Mandatory channel studio vocal signature (exact Ep01-Ep03 ElevenLabs chain:
    -0.8 semitones pitch/timbre shift with 1:1 tempo restore, broadcast EQ,
    dry-booth early reflections, optical compression, and soft analog tape warmth)
  - Energy-aware word-level timestamp alignment (`words.json`) & beat markers (`timeline.json`)
  - Retention v3 natural unclamped ElevenLabs pacing (`--clamp-gaps` defaults to `0.0` = disabled
    so B1 learners keep natural breathing room; never strip pauses in v3!)
  - Explicit `[GUESS:0.7]` / `[PAUSE:0.7]` inline marker parsing (`parse_guess_markers()` +
    `insert_guess_pauses()`): strips markers before TTS/alignment, splices exact silent pauses at
    word boundaries, offsets all subsequent word & timeline timestamps cleanly, and records
    `guess_beats` in `timeline.json` (zero effect on legacy scripts without markers)
  - Legacy opt-in `--clamp-gaps <float>` (default `0.0` = disabled; legacy v2 episodes can still
    pass `--clamp-gaps 0.18`) powered by `clamp_audio_gaps()`.

`clamp_audio_gaps`, `parse_guess_markers`, and `insert_guess_pauses` are pure NumPy/Python and
cleanly unit-testable in isolation without ffmpeg or any external API calls.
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

_HERE = os.path.dirname(os.path.abspath(__file__))
_AUDIO_DIR = os.path.join(_HERE, "audio")
if _AUDIO_DIR not in sys.path:
    sys.path.insert(0, _AUDIO_DIR)

from dsp import SR, read_wav, write_wav

# Mandatory channel studio vocal signature (exact Ep01/Ep02/Ep03 ElevenLabs chain)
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


def clean_tok(s: str) -> str:
    return re.sub(r"[^a-z0-9']", "", s.lower())


_GUESS_MARKER_RE = re.compile(r"\[\s*(GUESS|PAUSE)\s*:\s*([0-9]+(?:\.[0-9]+)?)\s*\]", re.IGNORECASE)


def strip_guess_markers(text: str) -> str:
    """Remove inline `[GUESS:0.7]` / `[PAUSE:0.7]` markers and normalize whitespace for TTS."""
    cleaned = _GUESS_MARKER_RE.sub(" ", text)
    return re.sub(r"\s+", " ", cleaned).strip()


def parse_guess_markers(text: str) -> tuple[str, list[dict[str, Any]]]:
    """
    Parse inline `[GUESS:X.XX]` or `[PAUSE:X.XX]` markers out of a script/span string.

    Returns:
        `(clean_text, markers)` where:
          - `clean_text` has all markers removed (safe for TTS & alignment; identical to
            `text` if no markers are present).
          - `markers` is a list of dicts:
            `{"kind": "guess" | "pause", "duration_sec": float, "after_word_offset": int}`
            where `after_word_offset` is the count of non-`—` word tokens appearing BEFORE
            the marker within `text` (0 = before the first word of the span).
    """
    if not _GUESS_MARKER_RE.search(text):
        return text, []

    markers: list[dict[str, Any]] = []
    clean_parts: list[str] = []
    word_count = 0
    last_end = 0

    for m in _GUESS_MARKER_RE.finditer(text):
        seg = text[last_end : m.start()]
        clean_parts.append(seg)
        seg_tokens = [tok for tok in re.findall(r"[^\s]+", seg) if tok != "—"]
        word_count += len(seg_tokens)

        kind = m.group(1).lower()
        dur = max(0.0, float(m.group(2)))
        if dur > 0.0:
            markers.append(
                {
                    "kind": kind,
                    "duration_sec": round(dur, 4),
                    "after_word_offset": word_count,
                }
            )
        last_end = m.end()

    clean_parts.append(text[last_end:])
    clean_text = re.sub(r"\s+", " ", " ".join(p.strip() for p in clean_parts if p.strip())).strip()
    return clean_text, markers


def insert_guess_pauses(
    audio: np.ndarray,
    sr: int,
    words: list[dict[str, Any]],
    pauses: list[dict[str, Any]],
    fade_sec: float = 0.008,
) -> tuple[np.ndarray, list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Splice exact silent pauses at specified word indices and offset all subsequent word
    timestamps by the exact inserted sample delta.

    Parameters:
        audio: 1D mono `(N,)` or 2D `(C, N)` NumPy array.
        sr: Sample rate in Hz.
        words: Ordered word dicts with `('start', 'end')` or `('s', 'e')`.
        pauses: List of dicts with `{"after_word_idx": int, "duration_sec": float,
                optional "kind": str, optional "beat": str | None}` where `after_word_idx`
                is the number of words BEFORE the pause (`0` = before word 0, `k` = between
                word `k-1` and word `k`, `len(words)` = after final word).
        fade_sec: Short cosine micro-fade (default 8ms) at splice boundaries for zero clicks.

    Returns:
        `(spliced_audio, shifted_words, guess_beats)` where `guess_beats` records exact
        `start`, `end`, `duration`, `kind`, `beat`, and `reveal_word_idx` in output time.
    """
    arr = np.asarray(audio)
    out_words = [dict(w) for w in words]
    if not pauses or arr.shape[-1] == 0:
        return arr.copy(), out_words, []

    orig_dtype = arr.dtype
    is_1d = arr.ndim == 1
    work = arr[None, :] if is_1d else arr
    work_f = work.astype(np.float64, copy=False)
    n_channels, n_samples = work_f.shape
    fade_n = max(0, int(round(float(fade_sec) * sr)))

    # Normalize & sort insertion points by word index (preserving order on ties)
    planned: list[tuple[int, int, int, float, str, str | None]] = []
    for order_i, p in enumerate(pauses):
        dur = float(p.get("duration_sec", 0.0))
        if dur <= 0.0:
            continue
        w_idx = int(p.get("after_word_idx", 0))
        w_idx = max(0, min(len(out_words), w_idx))

        if len(out_words) == 0:
            split_s = 0.0
        elif w_idx == 0:
            _, _, ws, _ = _get_word_bounds(out_words[0])
            split_s = ws
        elif w_idx >= len(out_words):
            _, _, _, we = _get_word_bounds(out_words[-1])
            split_s = we
        else:
            _, _, _, prev_e = _get_word_bounds(out_words[w_idx - 1])
            _, _, next_s, _ = _get_word_bounds(out_words[w_idx])
            split_s = 0.5 * (prev_e + next_s) if next_s >= prev_e else prev_e

        split_sample = max(0, min(n_samples, int(round(split_s * sr))))
        planned.append((w_idx, order_i, split_sample, dur, str(p.get("kind", "guess")), p.get("beat")))

    if not planned:
        return arr.copy(), out_words, []

    planned.sort(key=lambda item: (item[0], item[2], item[1]))

    chunks: list[np.ndarray] = []
    pos = 0
    cum_added = 0
    word_shifts_samples = np.zeros(len(out_words), dtype=np.int64)
    w_ptr = 0
    guess_beats: list[dict[str, Any]] = []

    for w_idx, _order_i, split_sample, _dur, kind, beat in planned:
        split_clamped = max(pos, min(n_samples, split_sample))
        while w_ptr < w_idx:
            word_shifts_samples[w_ptr] = cum_added
            w_ptr += 1

        if split_clamped > pos:
            seg = work_f[:, pos:split_clamped].copy()
            # Micro-fade out of any preceding inserted silence so intermediate segments never click
            if cum_added > 0:
                fi = min(fade_n, seg.shape[-1] // 2)
                if fi > 1:
                    u_in = np.linspace(0.0, 1.0, fi, dtype=np.float64)[None, :]
                    seg[:, :fi] *= 0.5 * (1.0 - np.cos(np.pi * u_in))
            # Micro-fade into inserted silence to guarantee zero click
            fo = min(fade_n, seg.shape[-1] // 2)
            if fo > 1:
                u_out = np.linspace(0.0, 1.0, fo, dtype=np.float64)[None, :]
                seg[:, -fo:] *= 0.5 * (1.0 + np.cos(np.pi * u_out))
            chunks.append(seg)

        pause_n = max(1, int(round(_dur * sr)))
        out_start_s = (split_clamped + cum_added) / float(sr)
        out_end_s = (split_clamped + cum_added + pause_n) / float(sr)
        chunks.append(np.zeros((n_channels, pause_n), dtype=np.float64))

        beat_entry: dict[str, Any] = {
            "kind": kind,
            "start": round(out_start_s, 3),
            "end": round(out_end_s, 3),
            "duration": round(pause_n / float(sr), 3),
            "reveal_word_idx": w_idx,
        }
        if beat:
            beat_entry["beat"] = beat
        guess_beats.append(beat_entry)

        pos = split_clamped
        cum_added += pause_n

    while w_ptr < len(out_words):
        word_shifts_samples[w_ptr] = cum_added
        w_ptr += 1

    if pos < n_samples:
        tail_seg = work_f[:, pos:].copy()
        fi = min(fade_n, tail_seg.shape[-1] // 2)
        if fi > 1:
            u = np.linspace(0.0, 1.0, fi, dtype=np.float64)[None, :]
            tail_seg[:, :fi] *= 0.5 * (1.0 - np.cos(np.pi * u))
        chunks.append(tail_seg)

    spliced = np.concatenate(chunks, axis=-1) if chunks else np.zeros((n_channels, 0), dtype=np.float64)
    if is_1d:
        spliced = spliced[0]
    spliced = spliced.astype(orig_dtype, copy=False)

    for idx, w in enumerate(out_words):
        delta_sec = float(word_shifts_samples[idx]) / float(sr)
        if delta_sec == 0.0:
            continue
        sk, ek, ws, we = _get_word_bounds(w)
        w[sk] = round(ws + delta_sec, 4)
        w[ek] = round(we + delta_sec, 4)

    return spliced, out_words, guess_beats


def mark_accents(seg_words: list[dict[str, Any]], accent_phrases: list[str]) -> None:
    toks = [clean_tok(str(w.get("w", w.get("word", "")))) for w in seg_words]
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
    if clean.upper() in ("A1", "A2", "B1", "B2", "C1", "C2", "IRL"):
        return 4.2
    if clean.upper() in ("AM", "PM"):
        return 4.0
    if clean.isdigit():
        return 3.5 if len(clean) <= 2 else 4.5
    vowels = len(re.findall(r"[aeiouyAEIOUY]+", clean))
    punct = 1.4 if re.search(r"[.!?]$", tok) else 0.7 if re.search(r"[,;:]$", tok) else 0.0
    return max(1.8, vowels * 1.45 + len(clean) * 0.28 + punct)


def align_span_energy(y_full: np.ndarray, s0: float, s1: float, text: str, sr: int = SR) -> list[dict[str, Any]]:
    tokens = [tok for tok in re.findall(r"[^\s]+", text) if tok != "—"]
    if not tokens:
        return []
    i_start = max(0, int(round(s0 * sr)))
    i_end = min(len(y_full), int(round(s1 * sr)))
    seg = y_full[i_start:i_end]
    dur = len(seg) / float(sr)
    if len(seg) == 0:
        return []
    hop = max(1, int(0.01 * sr))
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
    out: list[dict[str, Any]] = []
    cum = 0.0
    for tok, w in zip(tokens, weights):
        f0 = cum / tw
        cum += w
        f1 = cum / tw
        k0 = int(np.searchsorted(cdf, f0))
        k1 = int(np.searchsorted(cdf, f1))
        ws = s0 + min(dur, (k0 * hop) / float(sr))
        we = s0 + min(dur, max((k0 + 4) * hop, k1 * hop) / float(sr))
        if we <= ws + 0.04:
            we = min(s0 + dur, ws + 0.06)
        out.append({"w": tok, "s": round(ws, 3), "e": round(we, 3)})
    return out


def _get_word_bounds(word: dict[str, Any]) -> tuple[str, str, float, float]:
    """Support both {'start', 'end'} and legacy {'s', 'e'} word schemas."""
    if "start" in word and "end" in word:
        return "start", "end", float(word["start"]), float(word["end"])
    if "s" in word and "e" in word:
        return "s", "e", float(word["s"]), float(word["e"])
    raise KeyError(f"Word entry missing ('start','end') or ('s','e') keys: {word!r}")


def clamp_audio_gaps(
    audio: np.ndarray,
    sr: int,
    words: list[dict[str, Any]],
    max_gap_sec: float = 0.18,
    trigger_gap_sec: float = 0.22,
    pad_sec: float = 0.015,
    crossfade_sec: float = 0.010,
) -> tuple[np.ndarray, list[dict[str, Any]]]:
    """
    Detect silent gaps longer than `trigger_gap_sec` between consecutive words,
    trim excess interior silence down to `max_gap_sec` while preserving ~15ms safe
    padding around both word boundaries and splicing with a smooth 10ms raised-cosine
    crossfade (zero clicks/pops), and shift all subsequent word timestamps by the
    EXACT trimmed sample delta (`removed_samples / sr`).

    Parameters:
        audio: 1D mono `(N,)` or 2D `(C, N)` NumPy array.
        sr: Sample rate in Hz (e.g. 48000).
        words: Ordered list of word dicts using either `('start', 'end')` or `('s', 'e')`.
        max_gap_sec: Target clamped gap duration in seconds (default 0.18).
                     Values `<= 0` disable clamping and return clean copies.
        trigger_gap_sec: Minimum gap duration in seconds required before clamping (default 0.22).
        pad_sec: Minimum untouched guard band after/before word edges (default 0.015 = 15ms).
        crossfade_sec: Smooth raised-cosine crossfade splice duration (default 0.010 = 10ms).

    Returns:
        `(trimmed_audio, shifted_words)` preserving audio channel layout & dtype and
        returning new word dicts with sample-accurate shifted timestamps.
    """
    arr = np.asarray(audio)
    out_words = [dict(w) for w in words]
    if max_gap_sec <= 0.0 or len(out_words) < 2 or arr.shape[-1] == 0:
        return arr.copy(), out_words

    orig_dtype = arr.dtype
    is_1d = arr.ndim == 1
    work = arr[None, :] if is_1d else arr
    work_f = work.astype(np.float64, copy=False)
    n_samples = work_f.shape[-1]

    trigger = max(float(trigger_gap_sec), float(max_gap_sec))
    target_n = max(1, int(round(float(max_gap_sec) * sr)))
    pad_n = max(0, int(round(float(pad_sec) * sr)))
    xf_n = max(0, int(round(float(crossfade_sec) * sr)))

    # Reference voiced energy so genuine loud non-transcribed vocalizations aren't chopped
    mono_abs = np.mean(np.abs(work_f), axis=0)
    voiced = mono_abs[mono_abs > 0.015]
    voiced_rms = float(np.sqrt(np.mean(voiced ** 2))) if voiced.size > 0 else 0.0

    # Plan all non-overlapping cuts in original sample coordinates
    # Each cut: (word_idx_after, cut_l, cut_r, xf_eff, trim_samples)
    cuts: list[tuple[int, int, int, int, int]] = []
    cursor = 0

    for i in range(len(out_words) - 1):
        _, _, _, prev_end = _get_word_bounds(out_words[i])
        _, _, next_start, _ = _get_word_bounds(out_words[i + 1])
        gap_sec = next_start - prev_end
        if gap_sec <= trigger:
            continue

        s_prev = int(round(prev_end * sr))
        s_next = int(round(next_start * sr))
        if s_prev < 0 or s_next > n_samples or s_next <= s_prev:
            continue

        gap_n = s_next - s_prev
        trim_samples = gap_n - target_n
        if trim_samples <= 0:
            continue

        xf_eff = min(xf_n, target_n, gap_n - 1)
        pad_eff = min(pad_n, max(0, (target_n - xf_eff) // 2))
        left_keep = max(pad_eff + xf_eff, target_n // 2)
        left_keep = min(left_keep, target_n - pad_eff)
        if left_keep < xf_eff:
            left_keep = xf_eff

        cut_l = s_prev + left_keep
        cut_r = cut_l + trim_samples - xf_eff
        # Exact removed sample count: (cut_r + xf_eff) - cut_l == trim_samples
        if cut_l - xf_eff < cursor or cut_r < 0 or cut_r + xf_eff > n_samples:
            continue

        # Ensure the excised interior region is actually low-energy / silent
        excised = work_f[:, cut_l - xf_eff : cut_r + xf_eff]
        if excised.size > 0 and voiced_rms > 0.01:
            excised_rms = float(np.sqrt(np.mean(excised ** 2)))
            if excised_rms > 0.04 and excised_rms > 0.35 * voiced_rms:
                continue

        cuts.append((i + 1, cut_l, cut_r, xf_eff, trim_samples))
        cursor = cut_r + xf_eff

    if not cuts:
        return arr.copy(), out_words

    # Single-pass O(N) splice assembly with raised-cosine crossfades
    chunks: list[np.ndarray] = []
    pos = 0
    word_shifts_samples = np.zeros(len(out_words), dtype=np.int64)
    cum_removed = 0
    cut_ptr = 0

    for w_idx_after, cut_l, cut_r, xf_eff, trim_samples in cuts:
        while cut_ptr < w_idx_after:
            word_shifts_samples[cut_ptr] = cum_removed
            cut_ptr += 1

        seg_end = cut_l - xf_eff
        if seg_end > pos:
            chunks.append(work_f[:, pos:seg_end])

        if xf_eff > 0:
            u = np.linspace(0.0, 1.0, xf_eff, dtype=np.float64)[None, :]
            fade_in = 0.5 * (1.0 - np.cos(np.pi * u))
            fade_out = 1.0 - fade_in
            left_tail = work_f[:, cut_l - xf_eff : cut_l]
            right_head = work_f[:, cut_r : cut_r + xf_eff]
            chunks.append(left_tail * fade_out + right_head * fade_in)

        pos = cut_r + xf_eff
        cum_removed += trim_samples

    while cut_ptr < len(out_words):
        word_shifts_samples[cut_ptr] = cum_removed
        cut_ptr += 1

    if pos < n_samples:
        chunks.append(work_f[:, pos:])

    trimmed = np.concatenate(chunks, axis=-1) if chunks else np.zeros((work_f.shape[0], 0), dtype=np.float64)
    if is_1d:
        trimmed = trimmed[0]
    trimmed = trimmed.astype(orig_dtype, copy=False)

    # Shift all subsequent word timestamps by the exact removed sample delta
    for idx, w in enumerate(out_words):
        delta_sec = float(word_shifts_samples[idx]) / float(sr)
        if delta_sec == 0.0:
            continue
        sk, ek, ws, we = _get_word_bounds(w)
        w[sk] = round(max(0.0, ws - delta_sec), 4)
        w[ek] = round(max(w[sk], we - delta_sec), 4)

    return trimmed, out_words


def build_timeline(
    words: list[dict[str, Any]],
    beat_word_indices: dict[str, int],
    beat_order: list[str],
    total_dur: float,
    fps: int = 30,
    extra_cues: dict[str, Any] | None = None,
    guess_beats: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Derive sample-accurate `timeline.json` boundaries directly from final word timings."""
    timeline: dict[str, Any] = {}
    if extra_cues:
        timeline.update(extra_cues)

    present = [b for b in beat_order if b in beat_word_indices]
    for idx, b in enumerate(present):
        wi = beat_word_indices[b]
        _, _, bs, _ = _get_word_bounds(words[wi])
        if idx + 1 < len(present):
            next_wi = beat_word_indices[present[idx + 1]]
            _, _, be, _ = _get_word_bounds(words[next_wi])
        else:
            be = total_dur
            next_wi = len(words)

        timeline[f"{b}_start"] = round(bs, 3)
        timeline[f"{b}_end"] = round(be, 3)

        first_acc = bs
        for w in words[wi:next_wi]:
            if w.get("accent"):
                _, _, ws, _ = _get_word_bounds(w)
                first_acc = ws
                break
        timeline[f"{b}_phrase"] = round(first_acc, 3)

    if guess_beats:
        timeline["guess_beats"] = guess_beats
        for gb in guess_beats:
            beat_name = gb.get("beat")
            if beat_name and f"{beat_name}_guess_start" not in timeline:
                timeline[f"{beat_name}_guess_start"] = gb["start"]
                timeline[f"{beat_name}_reveal_t"] = gb["end"]

    timeline["total_dur"] = round(total_dur, 3)
    timeline["total_frames"] = int(np.ceil(total_dur * fps))
    return timeline


def _load_spans(spans_path: str) -> list[tuple[float, float, str, list[str], str | None]]:
    with open(spans_path, encoding="utf-8") as f:
        raw = json.load(f)
    out: list[tuple[float, float, str, list[str], str | None]] = []
    for item in raw:
        if isinstance(item, dict):
            out.append((
                float(item["start"]),
                float(item["end"]),
                str(item["text"]),
                list(item.get("accents", [])),
                item.get("beat"),
            ))
        else:
            s0, s1, text, accents, tag = item
            out.append((float(s0), float(s1), str(text), list(accents), tag))
    return out


def process_voice_file(
    input_path: str,
    spans: list[tuple[float, float, str, list[str], str | None]],
    out_dir: str,
    clamp_gaps: float = 0.0,
    trigger_gap: float = 0.22,
    tail_sec: float = 0.0,
    quiz_split_s: float | None = None,
    quiz_extra_pause_s: float = 0.0,
    beat_order: list[str] | None = None,
    extra_cues: dict[str, Any] | None = None,
) -> tuple[np.ndarray, list[dict[str, Any]], dict[str, Any]]:
    """Run the full ElevenLabs studio vocal chain, word alignment, and optional gap clamping."""
    raw = subprocess.check_output(
        [
            "ffmpeg", "-i", input_path,
            "-af", FFMPEG_VOCAL_CHAIN,
            "-f", "f32le", "-ac", "1", "-ar", str(SR), "-",
            "-loglevel", "error",
        ]
    )
    src = np.frombuffer(raw, dtype=np.float32).copy()

    # Soft analog tape warmth (mandatory channel signature)
    src = np.tanh(src * 1.15) / np.tanh(1.15)

    # Normalize voiced RMS cleanly to channel vocal headroom
    voiced = src[np.abs(src) > 0.015]
    rms_all = float(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if voiced.size > 0 else 0.145
    src = np.clip(src * (0.145 / rms_all), -0.95, 0.95).astype(np.float32)

    if quiz_split_s is not None and quiz_extra_pause_s > 0.0:
        split_idx = int(round(quiz_split_s * SR))
        pause_buf = np.zeros(int(round(quiz_extra_pause_s * SR)), dtype=np.float32)
        src = np.concatenate([src[:split_idx], pause_buf, src[split_idx:]]).astype(np.float32)

    if tail_sec > 0.0:
        tail = np.zeros(int(round(tail_sec * SR)), dtype=np.float32)
        full = np.concatenate([src, tail]).astype(np.float32)
    else:
        full = src.astype(np.float32)

    all_words: list[dict[str, Any]] = []
    beat_word_indices: dict[str, int] = {}
    discovered_beats: list[str] = []
    pending_pauses: list[dict[str, Any]] = []

    for s0, s1, text, accents, tag in spans:
        clean_text, span_markers = parse_guess_markers(text)
        shift = quiz_extra_pause_s if (quiz_split_s is not None and s0 >= quiz_split_s) else 0.0
        base_word_idx = len(all_words)
        sw = align_span_energy(full, s0 + shift, s1 + shift, clean_text, sr=SR)
        mark_accents(sw, accents)
        if tag and sw:
            beat_word_indices[tag] = base_word_idx
            if tag not in discovered_beats:
                discovered_beats.append(tag)
        for m in span_markers:
            pending_pauses.append(
                {
                    "kind": m["kind"],
                    "duration_sec": m["duration_sec"],
                    "after_word_idx": base_word_idx + m["after_word_offset"],
                    "beat": tag,
                }
            )
        all_words.extend(sw)

    # Legacy opt-in Retention v2 silence gap clamping (disabled by default in v3: clamp_gaps == 0.0)
    if clamp_gaps > 0.0:
        full, all_words = clamp_audio_gaps(
            full,
            SR,
            all_words,
            max_gap_sec=clamp_gaps,
            trigger_gap_sec=trigger_gap,
        )

    # Retention v3 explicit [GUESS:X.X] / [PAUSE:X.X] splice (runs AFTER optional clamping so
    # explicit guess pauses are NEVER stripped; no-op for legacy scripts without markers)
    guess_beats: list[dict[str, Any]] = []
    if pending_pauses:
        full, all_words, guess_beats = insert_guess_pauses(full, SR, all_words, pending_pauses)

    total_dur = len(full) / float(SR)
    order = beat_order or discovered_beats
    timeline = build_timeline(
        all_words,
        beat_word_indices,
        order,
        total_dur,
        extra_cues=extra_cues,
        guess_beats=guess_beats or None,
    )

    os.makedirs(out_dir, exist_ok=True)
    write_wav(os.path.join(out_dir, "voice.wav"), full)
    with open(os.path.join(out_dir, "words.json"), "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2, ensure_ascii=False)
    with open(os.path.join(out_dir, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)

    return full, all_words, timeline


def _remap_existing_dir(voice_dir: str, clamp_gaps: float, trigger_gap: float) -> None:
    """Apply opt-in gap clamping in-place to an existing voice.wav + words.json (+ timeline.json)."""
    wav_path = os.path.join(voice_dir, "voice.wav")
    words_path = os.path.join(voice_dir, "words.json")
    tl_path = os.path.join(voice_dir, "timeline.json")

    audio, sr = read_wav(wav_path)
    mono = audio[0] if audio.ndim == 2 else audio
    with open(words_path, encoding="utf-8") as f:
        words = json.load(f)

    orig_starts = [_get_word_bounds(w)[2] for w in words]
    trimmed, new_words = clamp_audio_gaps(
        mono.astype(np.float32),
        sr,
        words,
        max_gap_sec=clamp_gaps,
        trigger_gap_sec=trigger_gap,
    )
    new_starts = [_get_word_bounds(w)[2] for w in new_words]

    write_wav(wav_path, trimmed)
    with open(words_path, "w", encoding="utf-8") as f:
        json.dump(new_words, f, indent=2, ensure_ascii=False)

    if os.path.exists(tl_path):
        with open(tl_path, encoding="utf-8") as f:
            tl = json.load(f)

        def remap_t(val: float) -> float:
            if not orig_starts:
                return val
            idx = int(np.searchsorted(orig_starts, val, side="left"))
            if idx < len(orig_starts) and abs(orig_starts[idx] - val) < 0.02:
                return round(new_starts[idx], 3)
            if idx == 0:
                return round(val, 3)
            ref = min(idx - 1, len(orig_starts) - 1)
            shift = orig_starts[ref] - new_starts[ref]
            return round(max(0.0, val - shift), 3)

        new_dur = len(trimmed) / float(sr)
        for k, v in list(tl.items()):
            if k == "total_dur":
                tl[k] = round(new_dur, 3)
            elif k == "total_frames":
                tl[k] = int(np.ceil(new_dur * 30))
            elif isinstance(v, (int, float)):
                tl[k] = min(round(new_dur, 3), remap_t(float(v)))

        with open(tl_path, "w", encoding="utf-8") as f:
            json.dump(tl, f, indent=2)

    print(
        f"Clamped gaps in {voice_dir} (max_gap={clamp_gaps:.2f}s): "
        f"{len(mono) / sr:.3f}s -> {len(trimmed) / sr:.3f}s ({len(new_words)} words)"
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Process ElevenLabs voiceover with channel vocal chain and optional gap clamping."
    )
    p.add_argument("-i", "--input", help="Path to raw ElevenLabs audio file (.mp3 or .wav).")
    p.add_argument("-s", "--spans", help="Path to JSON spans file describing aligned text segments.")
    p.add_argument("-o", "--out-dir", help="Output directory for voice.wav, words.json, timeline.json.")
    p.add_argument(
        "--in-place-dir",
        help="Apply --clamp-gaps directly to an existing voice/ directory (voice.wav + words.json).",
    )
    p.add_argument(
        "--clamp-gaps",
        type=float,
        default=0.0,
        help=(
            "Legacy opt-in max silent gap between consecutive words in seconds "
            "(default 0.0 = DISABLED; Retention v3 preserves natural unclamped ElevenLabs "
            "pacing for B1 learners — only pass e.g. 0.18 for legacy v2 episodes)."
        ),
    )
    p.add_argument(
        "--trigger-gap",
        type=float,
        default=0.22,
        help="Only clamp inter-word gaps strictly longer than this threshold in seconds (default 0.22).",
    )
    p.add_argument(
        "--tail",
        type=float,
        default=0.0,
        help="Optional silence tail appended after the final sample in seconds (default 0.0).",
    )
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    if args.in_place_dir:
        if args.clamp_gaps <= 0.0:
            print("Nothing to do: --clamp-gaps is 0.0 (disabled).")
            return
        _remap_existing_dir(args.in_place_dir, args.clamp_gaps, args.trigger_gap)
        return

    if not args.input or not args.spans:
        raise SystemExit("Provide either --input & --spans, or --in-place-dir with --clamp-gaps.")

    out_dir = args.out_dir or os.path.dirname(os.path.abspath(args.input))
    spans = _load_spans(args.spans)
    full, words, timeline = process_voice_file(
        input_path=args.input,
        spans=spans,
        out_dir=out_dir,
        clamp_gaps=args.clamp_gaps,
        trigger_gap=args.trigger_gap,
        tail_sec=args.tail,
    )
    print(
        f"Processed ElevenLabs voice.wav: {timeline['total_dur']:.3f}s "
        f"({timeline['total_frames']} frames), {len(words)} words, clamp_gaps={args.clamp_gaps}"
    )


if __name__ == "__main__":
    main()
