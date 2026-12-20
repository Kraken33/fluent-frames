#!/usr/bin/env python3
"""
Masters the Retention Format v3 audio mix for `ep04-scared-bakery`
(Pastel Candy Bakery Ironic Contrast + Skip-A1 + Dynamic Context -> Word -> Construction):
  - Studio-processed English voiceover (`voice/voice.wav`) — natural unclamped flow (ZERO quiz pauses)
  - 100% original procedural Pastel Candy Bakery soundtrack (98 BPM):
      * Sunny opening & A2: warm bouncy café Rhodes + playful marimba + pizzicato plucks
      * B1 3 AM crash -> Mid-Pivot -> B2 stone freeze -> C1 flying bug: subtle eerie tension
        harmony shift (minor/suspended voicings + warm pulse) contrasting the pastel room
      * Redacted Tease (`tease_start`): instant sweet sunny bakery snap-back!
      * Golden IRL Unlock (`irl_start`): bright celebratory shimmer burst
  - Crisp editorial Retention v3 synths from `scripts/audio/dsp.py`:
      * `synth_word_picker_hook` (0.0s..2.55s, lock @ 1.85s)
      * Short subtle ~0.28s editorial breath swoosh right into `synth_bam_reveal` (tiers 1..4,
        with unresolved C1 dyad + 140ms / -4.5 dB bed micro-ducks) when each word slots cleanly
        into the top Cloze-Sentence card — NO quiz countdown ticks!
      * `synth_tactile_stop` on Mid-Pivot freeze & Redacted Tease snap-back
      * Subtle `synth_irl_tease_bed` across the short IRL tease -> `synth_unlock_chime` on IRL
  - Playful procedural skit foley:
      * A2: bubbly chat typing-dot blips (`• • •`)
      * B1: 3 AM digital alarm beep + ceramic porcelain plate shatter
      * B2: city bus zooming whoosh + pocket tap / missing-phone hollow drop
      * C1: comedic buzzing winged-bug flutter + swoop
      * IRL: crisp paper-bag pop (`"BOO!"`) + airy cyan ghost-ascend shimmer + teacup rattle
  - Mastered strictly to -15.0 LUFS, True Peak <= -1.2 dBTP, 48 kHz stereo (`audio/mix.wav`),
    0ms dead tail.
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
EP_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(EP_DIR))
sys.path.insert(0, os.path.join(ROOT, "scripts", "audio"))

from dsp import (
    SR,
    colored,
    dbg,
    integrated,
    ns,
    ramp,
    read_wav,
    synth_bam_reveal,
    synth_irl_tease_bed,
    synth_tactile_stop,
    synth_unlock_chime,
    synth_word_picker_hook,
    true_peak,
    write_wav,
)

with open(os.path.join(EP_DIR, "voice", "timeline.json"), encoding="utf-8") as _f:
    B = json.load(_f)

DUR = float(B.get("total_s", B["total_dur"]))
N = ns(DUR)
RNG = np.random.default_rng(20260404)


def add(buf: np.ndarray, t0: float, clip: np.ndarray, gain_db: float = 0.0, pan: float = 0.0) -> None:
    i0 = max(0, ns(t0))
    if i0 >= N:
        return
    if clip.ndim == 2:
        c = clip
    else:
        l_g = np.cos((pan + 1.0) * np.pi / 4.0) * np.sqrt(2.0)
        r_g = np.sin((pan + 1.0) * np.pi / 4.0) * np.sqrt(2.0)
        c = np.vstack([clip * l_g, clip * r_g])
    n = min(c.shape[1], N - i0)
    if n > 0:
        buf[:, i0 : i0 + n] += c[:, :n] * dbg(gain_db)


def lp(x: np.ndarray, fc: float, order: int = 3) -> np.ndarray:
    sos = signal.butter(order, min(fc / (SR * 0.5), 0.99), btype="low", output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def hp(x: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, max(fc / (SR * 0.5), 1e-4), btype="high", output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def bp(x: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, [max(lo / (SR * 0.5), 1e-4), min(hi / (SR * 0.5), 0.99)], btype="bandpass", output="sos")
    return signal.sosfilt(sos, x, axis=-1)


# ---------------------------------------------------------------- Skit Procedural Foley
def synth_sneak_tiptoes() -> np.ndarray:
    """Two tiny, playful wooden pizzicato tiptoe steps during the short pause while Bestie sneaks up."""
    dur = 0.48
    n = ns(dur)
    out = np.zeros(n, dtype=np.float64)
    for onset, freq in ((0.02, 392.0), (0.24, 466.16)):
        sn = ns(0.09)
        st = np.arange(sn, dtype=np.float64) / SR
        pizz = (np.sin(2.0 * np.pi * freq * st) + 0.22 * np.sin(4.0 * np.pi * freq * st)) * np.minimum(1.0, st / 0.003) * np.exp(-st / 0.024)
        i0 = ns(onset)
        i1 = min(n, i0 + sn)
        out[i0:i1] += pizz[: i1 - i0]
    out = hp(lp(out, 3600.0, order=2), 90.0, order=2)
    pk = float(np.max(np.abs(out))) + 1e-12
    return (out / pk * 0.42).astype(np.float32)


def synth_hook_scare_sting() -> np.ndarray:
    """Snappy camera pull-back whoosh + comedic gothic scare sting right on 'I'm scared!'."""
    dur = 0.72
    n = ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    r_local = np.random.default_rng(40499)

    # 1) Crisp camera pull-back air whoosh (0.00..0.18s) leading straight into the scare impact at 0.14s
    pink = colored(n, r_local, 1.0)
    whoosh_env = np.exp(-((t - 0.11) / 0.055) ** 2)
    whoosh = bp(pink, 420.0, 2600.0, order=2) * whoosh_env * 0.42

    # 2) Playful gothic scare hit at t = 0.14s: tight sub thump + dissonant diminished/minor organ-strings stab
    th = np.maximum(0.0, t - 0.14)
    hit_mask = (t >= 0.14).astype(np.float64)
    sub_f = 58.0 + 95.0 * np.exp(-th / 0.028)
    sub_ph = 2.0 * np.pi * np.cumsum(sub_f) / SR
    sub = np.sin(sub_ph) * np.exp(-th / 0.13) * np.minimum(1.0, th / 0.004) * hit_mask * 0.72

    # Spooky-comic D-diminished / gothic harpsichord-bell stab (D5, F5, Ab5, B5) with subtle vibrato
    vib = 1.0 + 0.009 * np.sin(2.0 * np.pi * 7.5 * th)
    chord = np.zeros(n, dtype=np.float64)
    for freq, amp, dec in ((293.66, 0.34, 0.28), (587.33, 0.38, 0.24), (698.46, 0.34, 0.21), (830.61, 0.30, 0.19), (1108.73, 0.18, 0.15)):
        ph = 2.0 * np.pi * np.cumsum(freq * vib) / SR
        chord += (np.sin(ph) + 0.28 * np.sin(2.0 * ph) + 0.12 * np.sin(3.0 * ph)) * amp * np.exp(-th / dec)
    chord *= np.minimum(1.0, th / 0.006) * hit_mask * 0.44

    # Tiny startle gasp-pop transient right on the impact
    pop = bp(r_local.standard_normal(n), 1400.0, 4800.0, order=2) * np.exp(-th / 0.014) * hit_mask * 0.36

    y = hp(lp(whoosh + sub + chord + pop, 6800.0, order=2), 38.0, order=2)
    fo = ns(0.04)
    y[-fo:] *= ramp(fo)[::-1]
    pk = float(np.max(np.abs(y))) + 1e-12
    return (y / pk * 0.76).astype(np.float32)


def synth_slot_breath(dur_s: float = 0.28, seed: int = 700) -> np.ndarray:
    """Short, airy editorial breath swoosh (~0.28s, zero quiz ticks) leading right into a Cloze slot-in."""
    n = max(64, ns(dur_s))
    r_local = np.random.default_rng(seed)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / max(dur_s, 1e-4)
    pink = colored(n, r_local, 1.05)
    low_b = bp(pink, 320.0, 1250.0, order=2)
    high_b = bp(pink, 950.0, 3400.0, order=2)
    sweep = (1.0 - u) * low_b + u * high_b
    # Gentle smooth swell fading cleanly into a 12ms vacuum right before the slot-in snap
    vac_n = min(n // 5, ns(0.012))
    act_n = max(32, n - vac_n)
    ua = np.linspace(0.0, 1.0, act_n, dtype=np.float64)
    env = np.zeros(n, dtype=np.float64)
    env[:act_n] = (np.sin(np.pi * ua) ** 1.15) * (0.25 + 0.75 * (ua ** 1.6))
    y = hp(sweep * env, 45.0, order=2)
    y /= float(np.max(np.abs(y))) + 1e-12
    return (y * 0.28).astype(np.float32)


def synth_padlock_ping() -> np.ndarray:
    """Crisp, subtle metallic padlock glint/chime when 'real-life bonus' illuminates IRL 🔒 at Mid-Pivot."""
    dur = 0.34
    n = ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    # Tiny metallic latch click + bright high D6/A6 crystalline shimmer
    click = bp(RNG.standard_normal(n), 2400.0, 6800.0, order=2) * np.exp(-t / 0.004) * 0.35
    chime = (
        0.72 * np.sin(2.0 * np.pi * 1174.66 * t) * np.exp(-t / 0.095)  # D6
        + 0.45 * np.sin(2.0 * np.pi * 1760.00 * t) * np.exp(-t / 0.075)  # A6
        + 0.18 * np.sin(2.0 * np.pi * 2349.32 * t) * np.exp(-t / 0.045)  # D7 glint
    ) * np.minimum(1.0, t / 0.003)
    y = hp(lp(click + chime, 7600.0, order=2), 180.0, order=2)
    fo = ns(0.025)
    y[-fo:] *= ramp(fo)[::-1]
    pk = float(np.max(np.abs(y))) + 1e-12
    return (y / pk * 0.52).astype(np.float32)


def synth_typing_blips() -> np.ndarray:
    """Three soft bouncy pastel chat-bubble typing dot blips (• • •) repeating lightly."""
    dur = 1.65
    n = ns(dur)
    out = np.zeros(n, dtype=np.float64)
    events = [
        (0.00, 660.0, 0.70),
        (0.22, 784.0, 0.78),
        (0.44, 987.77, 0.85),
        (0.95, 660.0, 0.55),
        (1.17, 784.0, 0.62),
        (1.39, 987.77, 0.68),
    ]
    for onset, freq, amp in events:
        bn = ns(0.085)
        bt = np.arange(bn, dtype=np.float64) / SR
        f_inst = freq * (1.0 + 0.08 * np.exp(-bt / 0.012))
        ph = 2.0 * np.pi * np.cumsum(f_inst) / SR
        blip = (np.sin(ph) + 0.18 * np.sin(2.0 * ph)) * np.minimum(1.0, bt / 0.004) * np.exp(-bt / 0.022)
        i0 = ns(onset)
        i1 = min(n, i0 + bn)
        out[i0:i1] += amp * blip[: i1 - i0]
    out = hp(lp(out, 4800, order=2), 80, order=2)
    pk = float(np.max(np.abs(out))) + 1e-12
    return (out / pk * 0.72).astype(np.float32)


def synth_alarm_beep() -> np.ndarray:
    """Subtle eerie 3:00 AM digital alarm double-chirp."""
    dur = 0.42
    n = ns(dur)
    out = np.zeros(n, dtype=np.float64)
    for onset in (0.0, 0.17):
        bn = ns(0.11)
        bt = np.arange(bn, dtype=np.float64) / SR
        sig = (0.85 * np.sin(2.0 * np.pi * 1760.0 * bt) + 0.20 * np.sin(2.0 * np.pi * 3520.0 * bt))
        env = np.minimum(1.0, bt / 0.004) * np.minimum(1.0, (0.11 - bt) / 0.010)
        i0 = ns(onset)
        out[i0 : i0 + bn] += sig * env
    out = hp(lp(out, 5200, order=2), 180, order=2)
    return (out / (float(np.max(np.abs(out))) + 1e-12) * 0.60).astype(np.float32)


def synth_plate_shatter() -> np.ndarray:
    """Crisp ceramic porcelain plate crash + scattering high-ring shards (B1 3 AM scare)."""
    dur = 1.05
    n = ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)

    # Initial porcelain impact crack
    crack = bp(RNG.standard_normal(n), 900.0, 7200.0, order=2) * np.exp(-t / 0.032)
    thump = lp(np.sin(2.0 * np.pi * 135.0 * t) * np.exp(-t / 0.025), 320.0, order=2)
    out += crack * 0.75 + thump * 0.35

    # 11 scattering ceramic shard clinks
    for k in range(11):
        onset = 0.015 + (k ** 1.32) * 0.036 + float(RNG.uniform(0.0, 0.018))
        if onset >= dur - 0.06:
            continue
        sn = ns(0.14)
        st = np.arange(sn, dtype=np.float64) / SR
        f1 = float(RNG.uniform(2100.0, 5600.0))
        f2 = f1 * float(RNG.uniform(1.42, 1.88))
        shard = (
            0.70 * np.sin(2.0 * np.pi * f1 * st) * np.exp(-st / 0.036)
            + 0.45 * np.sin(2.0 * np.pi * f2 * st) * np.exp(-st / 0.020)
        ) * np.minimum(1.0, st / 0.0015)
        gain = 0.42 * np.exp(-onset * 2.4)
        i0 = ns(onset)
        i1 = min(n, i0 + sn)
        out[i0:i1] += gain * shard[: i1 - i0]

    out = hp(lp(out, 9200, order=2), 95, order=2)
    fo = ns(0.05)
    out[-fo:] *= ramp(fo)[::-1]
    pk = float(np.max(np.abs(out))) + 1e-12
    return (out / pk * 0.80).astype(np.float32)


def synth_bus_whoosh() -> np.ndarray:
    """Stylized city bus zooming past (Doppler low rumble + air sweep, stereo pan L->R)."""
    dur = 1.35
    n = ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur
    env = (np.sin(np.pi * np.clip(u, 0.0, 1.0)) ** 1.4)

    # Doppler engine hum dropping 125 -> 68 Hz
    f_eng = 125.0 - 57.0 * (u ** 1.2)
    ph = 2.0 * np.pi * np.cumsum(f_eng) / SR
    engine = (0.65 * np.sin(ph) + 0.30 * np.sin(2.0 * ph)) * env

    air = bp(colored(n, RNG, 0.9), 260.0, 2400.0, order=2) * (env ** 1.25)
    mono = hp(engine * 0.48 + air * 0.52, 42.0, order=2)
    mono /= float(np.max(np.abs(mono))) + 1e-12

    # Smooth left-to-right stereo pass-by
    pan_pos = -0.78 + 1.56 * u
    th = (pan_pos + 1.0) * np.pi / 4.0
    st = np.vstack([mono * np.cos(th), mono * np.sin(th)]) * 0.78
    return st.astype(np.float32)


def synth_pocket_drop() -> np.ndarray:
    """Comedic hollow stomach-drop pitch bend when Alex realizes the phone is gone (B2)."""
    dur = 0.48
    n = ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur
    f_drop = 420.0 * np.exp(-1.75 * u) + 85.0
    ph = 2.0 * np.pi * np.cumsum(f_drop) / SR
    sig = np.sin(ph) * np.minimum(1.0, t / 0.008) * np.exp(-t / 0.22)
    sig = hp(lp(sig, 1800, order=2), 45, order=2)
    return (sig / (float(np.max(np.abs(sig))) + 1e-12) * 0.62).astype(np.float32)


def synth_bug_buzz(dur_s: float = 2.4) -> np.ndarray:
    """Comedic buzzing winged beetle flutter accelerating into a face dive-bomb (C1)."""
    n = ns(dur_s)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s

    # Wing-beat buzz frequency rises & wobbles wildly during the dive
    f_wing = 148.0 + 72.0 * (u ** 1.7) + 18.0 * np.sin(2.0 * np.pi * 11.5 * t)
    ph = 2.0 * np.pi * np.cumsum(f_wing) / SR
    # Soft saw-like harmonic buzz filtered to insect wing resonance (400-3600 Hz)
    buzz = (
        0.55 * np.sin(ph)
        + 0.42 * np.sin(2.0 * ph)
        + 0.34 * np.sin(3.0 * ph)
        + 0.26 * np.sin(4.0 * ph)
        + 0.18 * np.sin(6.0 * ph)
    )
    buzz = bp(buzz, 340.0, 3400.0, order=2)
    env = np.minimum(1.0, t / 0.15) * (0.30 + 0.70 * (u ** 1.5))
    fo = ns(0.08)
    y = buzz * env
    y[-fo:] *= ramp(fo)[::-1]
    y /= float(np.max(np.abs(y))) + 1e-12

    # Stereo darting wobble L <-> R as bug swoops
    pan_pos = 0.65 * np.sin(2.0 * np.pi * (1.2 + 1.8 * u) * t)
    th = (pan_pos + 1.0) * np.pi / 4.0
    return (np.vstack([y * np.cos(th), y * np.sin(th)]) * 0.68).astype(np.float32)


def synth_paper_bag_pop() -> np.ndarray:
    """Crisp playful paper-bag pop behind Alex right on IRL unlock!"""
    dur = 0.18
    n = ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    f_pop = 70.0 + 210.0 * np.exp(-t / 0.008)
    body = np.sin(2.0 * np.pi * np.cumsum(f_pop) / SR) * np.exp(-t / 0.022)
    snap = bp(RNG.standard_normal(n), 600.0, 5200.0, order=2) * np.exp(-t / 0.011)
    y = hp(body * 0.65 + snap * 0.60, 40.0, order=2)
    y[: max(2, ns(0.001))] *= ramp(max(2, ns(0.001)))
    return (y / (float(np.max(np.abs(y))) + 1e-12) * 0.85).astype(np.float32)


def synth_ghost_ascend(dur_s: float = 2.6) -> np.ndarray:
    """Playful airy cyan ghost floating upward shimmer (IRL payoff) + soft teacup clink."""
    n = ns(dur_s)
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s

    # Ethereal rising theremin-like whistle (D5 -> A5 -> D6 with gentle vibrato)
    vib = 1.0 + 0.014 * np.sin(2.0 * np.pi * 5.8 * t)
    f_ghost = (587.33 + 587.33 * (u ** 1.15)) * vib
    ph = 2.0 * np.pi * np.cumsum(f_ghost) / SR
    theremin = (0.78 * np.sin(ph) + 0.18 * np.sin(2.0 * ph)) * np.minimum(1.0, t / 0.18) * np.exp(-1.1 * u)

    air = bp(colored(n, RNG, 0.7), 900.0, 4800.0, order=2) * (np.sin(np.pi * u) ** 1.1) * 0.28
    # Tiny porcelain teacup rattle clinks at the start
    rattle = np.zeros(n, dtype=np.float64)
    for onset in (0.08, 0.18, 0.30, 0.44):
        cn = ns(0.07)
        ct = np.arange(cn, dtype=np.float64) / SR
        clink = np.sin(2.0 * np.pi * 3120.0 * ct) * np.exp(-ct / 0.018) * 0.35
        i0 = ns(onset)
        rattle[i0 : i0 + cn] += clink

    y = hp(theremin * 0.62 + air + rattle, 60.0, order=2)
    fo = ns(0.12)
    y[-fo:] *= ramp(fo)[::-1]
    return (y / (float(np.max(np.abs(y))) + 1e-12) * 0.65).astype(np.float32)


# ---------------------------------------------------------------- Pastel Bakery Soundtrack
def build_bakery_ambience() -> np.ndarray:
    """Warm airy sunlit café room tone (soft pastel breeze, zero harsh hiss)."""
    t = np.arange(N, dtype=np.float32) / SR
    n_l = colored(N, RNG, 1.1).astype(np.float32)
    n_r = colored(N, RNG, 1.1).astype(np.float32)
    mod_l = 0.65 + 0.35 * np.sin(2.0 * np.pi * t / 5.4 + 0.3)
    mod_r = 0.65 + 0.35 * np.sin(2.0 * np.pi * t / 5.4 - 0.6)
    s_l = hp(lp(n_l * mod_l, 1450.0, order=2), 220.0, order=2)
    s_r = hp(lp(n_r * mod_r, 1450.0, order=2), 220.0, order=2)
    amb = np.vstack([s_l, s_r])
    rms = float(np.sqrt(np.mean(amb ** 2)) + 1e-9)
    return (amb * (0.0075 / rms)).astype(np.float32)


def build_bakery_soundtrack() -> np.ndarray:
    """
    100% original procedural Pastel Candy Bakery bed (98 BPM, key of D major / B minor):
      - Hook, A2, Tease, IRL: bright bouncy café Rhodes + playful marimba + pizzicato
      - B1 (after 3 AM crash), Pivot, B2, C1: shifts to playful eerie minor/suspended tension
        (Bm9 -> Gm6 -> Em7 -> A7sus4) with tighter low pulse while keeping bakery irony intact!
      - Applies crisp 140ms / -4.5 dB micro-ducks on every BAM reveal + deeper dips on Pivot/Tease.
    """
    bpm = 98.0
    beat_s = 60.0 / bpm
    bar_s = beat_s * 4.0

    # Sunny Pastel Bakery progression (Dmaj9 -> Bm7 -> Gmaj7 -> A6)
    sunny_chords = [
        [293.66, 369.99, 440.00, 554.37],  # Dmaj7
        [246.94, 293.66, 369.99, 440.00],  # Bm7
        [196.00, 246.94, 293.66, 369.99],  # Gmaj7
        [220.00, 277.18, 329.63, 440.00],  # A6
    ]
    sunny_marimba = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66]

    # Eerie midnight / panic bakery progression (Bm9 -> Gm(maj7) -> Em9 -> F#7b9)
    tense_chords = [
        [246.94, 293.66, 369.99, 493.88],  # Bm
        [196.00, 233.08, 293.66, 369.99],  # Gm(maj7) eerie mystery
        [164.81, 196.00, 246.94, 329.63],  # Em
        [185.00, 220.00, 277.18, 329.63],  # F#7sus eerie tension
    ]
    tense_pizz = [493.88, 523.25, 587.33, 659.25, 739.99, 783.99]

    eerie_start = float(B.get("b1_crash_t", float(B["b1_start"]) + 2.5))
    tease_start = float(B["tease_start"])

    bed_l = np.zeros(N, dtype=np.float32)
    bed_r = np.zeros(N, dtype=np.float32)

    num_bars = int(np.ceil(DUR / bar_s))
    for bar in range(num_bars):
        t0 = bar * bar_s
        i0 = ns(t0)
        seg_n = min(ns(bar_s), N - i0)
        if seg_n <= 0:
            break

        is_tense = eerie_start <= (t0 + bar_s * 0.35) < tease_start
        chords = tense_chords if is_tense else sunny_chords
        scale = tense_pizz if is_tense else sunny_marimba

        lt = np.arange(seg_n, dtype=np.float32) / SR
        env = np.minimum(1.0, lt / 0.06) * np.exp(-lt * (0.65 if is_tense else 0.45))
        notes = chords[bar % len(chords)]

        # Warm Rhodes pad
        chord_sig = np.zeros(seg_n, dtype=np.float32)
        for idx, f0 in enumerate(notes):
            det = 1.0 + (idx - 1.5) * 0.0014
            tone = (
                0.78 * np.sin(2.0 * np.pi * f0 * det * lt)
                + 0.16 * np.sin(2.0 * np.pi * f0 * 2.0 * lt) * np.exp(-lt * 2.0)
            )
            chord_sig += tone * env * (0.115 if is_tense else 0.13)

        # Bouncy pizzicato bass on beats 0, 1.5, 2, 3 (tighter suspense pulse in tense bars)
        bass_f = notes[0] * 0.5
        bass_beats = (0.0, 1.0, 2.0, 3.0) if is_tense else (0.0, 1.5, 2.5)
        for sub_b in bass_beats:
            bi = i0 + ns(sub_b * beat_s)
            bn = min(ns(0.32), N - bi)
            if bn > 0:
                bt = np.arange(bn, dtype=np.float32) / SR
                b_env = np.minimum(1.0, bt / 0.012) * np.exp(-bt * (8.5 if is_tense else 5.8))
                b_sig = (np.sin(2.0 * np.pi * bass_f * bt) + 0.18 * np.sin(4.0 * np.pi * bass_f * bt)) * b_env * 0.18
                bed_l[bi : bi + bn] += b_sig
                bed_r[bi : bi + bn] += b_sig

        # Playful marimba / sneaky pizzicato arpeggio
        pluck_beats = [0.5, 1.5, 2.25, 3.0, 3.5] if not is_tense else [0.5, 1.25, 2.5, 3.25]
        for pi, pb in enumerate(pluck_beats):
            mi = i0 + ns(pb * beat_s)
            mn = min(ns(0.26), N - mi)
            if mn > 0:
                mt = np.arange(mn, dtype=np.float32) / SR
                mf = scale[(bar * 3 + pi * 2) % len(scale)]
                m_env = np.minimum(1.0, mt / 0.004) * np.exp(-mt * (14.0 if is_tense else 9.5))
                m_sig = (
                    0.76 * np.sin(2.0 * np.pi * mf * mt)
                    + 0.16 * np.sin(2.0 * np.pi * mf * 2.0 * mt) * np.exp(-mt * 18.0)
                    + 0.05 * np.sin(2.0 * np.pi * mf * 3.98 * mt) * np.exp(-mt * 32.0)
                ) * m_env * (0.072 if is_tense else 0.092)
                pan_l = 0.80 if pi % 2 == 0 else 1.20
                pan_r = 1.20 if pi % 2 == 0 else 0.80
                bed_l[mi : mi + mn] += m_sig * pan_l
                bed_r[mi : mi + mn] += m_sig * pan_r

        bed_l[i0 : i0 + seg_n] += chord_sig * 0.96
        bed_r[i0 : i0 + seg_n] += chord_sig * 1.04

    bed = np.vstack([bed_l, bed_r])
    bed = lp(bed, 4200, order=2)
    bed = hp(bed, 38, order=2)

    # Seamless loop café bed: starts warmly at t=0.00s so ending -> 0:00 loops smoothly without a volume jump,
    # dips cleanly during the brief gothic scare beat on "SCARED!", and bounces back into sunny pastel on "Skip A1"!
    t_arr = np.arange(N, dtype=np.float32) / SR
    scare_t = float(B.get("hook_scare_t", B.get("hook_phrase", 2.61)))
    skip_t = float(B.get("a1_skip_t", 3.97))
    intro_env = np.clip(0.76 + 0.14 * (t_arr / 1.5), 0.76, 0.90)
    # Dip cleanly ONLY during the brief gothic scare beat on "SCARED!" so the scare sting punches
    scare_dip = 1.0 - 0.65 * np.exp(-(((t_arr - (scare_t + 0.25)) / 0.38) ** 2))
    post_skip = np.clip((t_arr - (skip_t - 0.30)) / 0.40, 0.0, 1.0)
    bed *= (intro_env * scare_dip * (1.0 - post_skip) + post_skip)[None, :]

    # Deep micro-dip on Mid-Pivot & Redacted Tease so tactile stops cut sharply
    for dip_t in (float(B["pivot_start"]), float(B["tease_start"])):
        d0 = max(0, ns(dip_t - 0.04))
        d1 = min(N, ns(dip_t + 0.24))
        if d1 > d0:
            u = np.linspace(0.0, 1.0, d1 - d0, dtype=np.float32)
            bed[:, d0:d1] *= (1.0 - 0.72 * np.sin(np.pi * u))[None, :]

    # 140ms / -4.5 dB bed micro-duck at each BAM reveal so BAM stings punch without pushing LUFS
    duck_factor = 1.0 - dbg(-4.5)  # ~0.404 reduction -> leaves -4.5 dB floor
    for rev_key in ("a2_reveal_t", "b1_reveal_t", "b2_reveal_t", "c1_reveal_t", "irl_reveal_t"):
        if rev_key not in B:
            continue
        rt = float(B[rev_key])
        d0 = max(0, ns(rt - 0.02))
        d1 = min(N, ns(rt + 0.12))
        if d1 > d0:
            u = np.linspace(0.0, 1.0, d1 - d0, dtype=np.float32)
            bed[:, d0:d1] *= (1.0 - duck_factor * np.sin(np.pi * u))[None, :]

    # Slight hush under the redacted IRL tease so synth_irl_tease_bed owns the suspense
    t0_i = max(0, ns(float(B["tease_start"])))
    t1_i = min(N, ns(float(B["irl_start"])))
    if t1_i > t0_i:
        bed[:, t0_i:t1_i] *= 0.55

    fo = min(ns(0.008), N // 20)
    bed[:, -fo:] *= ramp(fo)[::-1].astype(np.float32)[None, :]

    rms = float(np.sqrt(np.mean(bed ** 2)) + 1e-9)
    bed = bed * (0.048 / rms)
    return bed.astype(np.float32)


def main() -> None:
    voice_mono, _sr = read_wav(os.path.join(EP_DIR, "voice", "voice.wav"))
    if voice_mono.ndim == 2:
        voice_mono = voice_mono.mean(axis=0)
    if len(voice_mono) < N:
        voice_mono = np.pad(voice_mono, (0, N - len(voice_mono)))
    else:
        voice_mono = voice_mono[:N]

    voice_st = np.vstack([voice_mono, voice_mono]).astype(np.float32)

    # Smooth sidechain ducking under narration
    env = np.abs(voice_mono)
    win = int(0.09 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth_env = np.convolve(env, kernel, mode="same")
    speech_mask = np.clip((smooth_env - 0.012) / 0.035, 0.0, 1.0)
    duck_gain = 1.0 - 0.38 * speech_mask

    bed = build_bakery_soundtrack() * duck_gain[None, :]
    amb = build_bakery_ambience() * (1.0 - 0.25 * speech_mask)[None, :]
    sfx = np.zeros((2, N), dtype=np.float32)

    # 1. Gothic Scare Sting RIGHT on "SCARED!" (role-reversal hook: Alex lunges & scares Bestie!)
    scare_t = float(B.get("hook_scare_t", B.get("hook_phrase", 2.61)))
    add(sfx, max(0.0, scare_t - 0.14), synth_hook_scare_sting(), gain_db=-4.5, pan=0.0)

    # Crisp subtle swipe tick when A1 is struck through & café lighting snaps back to sunny pastel
    if "a1_skip_t" in B:
        add(sfx, float(B["a1_skip_t"]), synth_tactile_stop(sr=SR, dur=0.12), gain_db=-13.0, pan=-0.20)

    # 2. Crisp Editorial Slot-In SFX for A2, B1, B2, C1 (NO long quiz countdowns!)
    #    Short 0.28s airy breath swoosh leading right into ascending `synth_bam_reveal` (tiers 1..4)
    #    the exact moment each target word snaps into the Cloze-Sentence card!
    v3_tiers = [
        ("a2", 1, 711, 821),
        ("b1", 2, 712, 822),
        ("b2", 3, 713, 823),
        ("c1", 4, 714, 824),
    ]
    for bkey, tidx, g_seed, b_seed in v3_tiers:
        rev_t = float(B[f"{bkey}_reveal_t"])
        swoosh_dur = 0.28
        add(sfx, max(0.0, rev_t - swoosh_dur), synth_slot_breath(swoosh_dur, seed=g_seed), gain_db=-10.0, pan=0.0)
        add(sfx, max(0.0, rev_t - 0.015), synth_bam_reveal(sr=SR, tier_idx=tidx, dur=0.38, seed=b_seed), gain_db=-4.0, pan=0.0)

    # 3. Playful Concrete Skit Foley (synced directly to timeline.json word cues)
    # A2: Three typing dots blips
    add(sfx, float(B["a2_typing_t"]), synth_typing_blips(), gain_db=-10.5, pan=0.22)

    # B1: 3 AM alarm chirp + ceramic plate shatter!
    add(sfx, float(B["b1_clock_t"]), synth_alarm_beep(), gain_db=-12.5, pan=-0.28)
    add(sfx, float(B["b1_crash_t"]), synth_plate_shatter(), gain_db=-7.5, pan=0.18)

    # Mid-Video Stakes Pivot (~28s): tactile micro-stop + crisp metallic lock-ping on "real-life bonus"!
    add(sfx, max(0.0, float(B["pivot_start"]) - 0.03), synth_tactile_stop(sr=SR, dur=0.22), gain_db=-7.5, pan=0.0)
    if "pivot_irl_tease_t" in B:
        add(sfx, float(B["pivot_irl_tease_t"]), synth_padlock_ping(), gain_db=-8.5, pan=0.28)

    # B2: City bus zooming past + pocket stomach-drop!
    add(sfx, max(0.0, float(B["b2_bus_t"]) - 0.15), synth_bus_whoosh(), gain_db=-8.5, pan=0.0)
    add(sfx, float(B["b2_gone_t"]), synth_pocket_drop(), gain_db=-9.5, pan=-0.18)

    # C1: Winged beetle buzzing + face dive-bomb!
    bug_dur = max(1.4, float(B["c1_reveal_t"]) - float(B["c1_bug_dive_t"]) + 0.25)
    add(sfx, max(0.0, float(B["c1_bug_dive_t"]) - 0.10), synth_bug_buzz(min(3.2, bug_dur)), gain_db=-8.5, pan=0.0)

    # 4. Short IRL Tease -> Golden IRL Slot-In (`"Bro, my soul left my body!"`)
    tease_t = float(B["tease_start"])
    irl_t = float(B["irl_start"])
    irl_rev_t = float(B.get("irl_reveal_t", irl_t))
    add(sfx, max(0.0, tease_t - 0.03), synth_tactile_stop(sr=SR, dur=0.20), gain_db=-8.0, pan=0.0)
    tease_bed_dur = max(1.2, irl_rev_t - tease_t)
    add(sfx, tease_t, synth_irl_tease_bed(sr=SR, dur=tease_bed_dur, seed=934), gain_db=-7.5, pan=0.0)

    # IRL Payoff: crisp paper-bag pop + golden unlock chime + floating cyan Ghost-Alex shimmer!
    add(sfx, max(0.0, irl_t - 0.04), synth_paper_bag_pop(), gain_db=-6.5, pan=-0.15)
    add(sfx, max(0.0, irl_rev_t - 0.01), synth_unlock_chime(sr=SR, dur=0.55), gain_db=-5.0, pan=0.0)
    add(sfx, float(B.get("irl_ghost_t", irl_rev_t + 0.15)), synth_ghost_ascend(2.8), gain_db=-9.0, pan=0.12)

    # Subtle airy ghost-zip-back swoosh as Ghost-Alex snaps back into body on "so next time..." loop wrap
    if "loop_tail_t" in B:
        add(sfx, float(B["loop_tail_t"]), synth_slot_breath(0.32, seed=991), gain_db=-13.0, pan=0.0)

    mix = voice_st + bed + amb + sfx

    # Clean 6ms zero-crossing anti-click micro-fade at loop seam (0ms dead air into 0:00!)
    end_fade = min(N // 20, ns(0.006))
    mix[:, -end_fade:] *= ramp(end_fade)[::-1].astype(np.float32)[None, :]

    # Master strictly to -15.0 LUFS, true peak <= -1.2 dBTP
    cur_lufs = integrated(mix)
    mix = mix * dbg(-15.0 - cur_lufs)

    ceil = dbg(-1.55)
    over = np.abs(mix) > ceil
    if np.any(over):
        mix = np.where(
            over,
            np.sign(mix) * (ceil + (1.0 - ceil) * np.tanh((np.abs(mix) - ceil) / (1.0 - ceil)) * 0.25),
            mix,
        )
    mix = np.clip(mix, -dbg(-1.35), dbg(-1.35)).astype(np.float32)

    # Second quick loudness trim if limiter shaved >0.15 dB
    post_lufs = integrated(mix)
    if abs(post_lufs - (-15.0)) > 0.15 and true_peak(mix * dbg(-15.0 - post_lufs)) <= -1.30:
        mix = (mix * dbg(-15.0 - post_lufs)).astype(np.float32)

    out_wav = os.path.join(HERE, "mix.wav")
    write_wav(out_wav, mix)

    final_lufs = integrated(mix)
    final_tp = true_peak(mix)
    print(
        f"Mastered Retention v3 Pastel Candy Bakery mix.wav ({DUR:.3f}s, 48kHz stereo): "
        f"{final_lufs:.2f} LUFS, True Peak {final_tp:.2f} dBTP"
    )


if __name__ == "__main__":
    main()
