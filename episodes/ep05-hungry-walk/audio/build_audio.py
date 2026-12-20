#!/usr/bin/env python3
"""
Masters the 100% original / Content-ID-free Retention v3 audio mix for `ep05-hungry-walk`
(Indie / Hilda & Gravity Falls Game-Stages + Paper-Tear Transitions):
  - Studio voiceover (`voice/voice.wav`)
  - Original 108 BPM indie-game storybook acoustic pluck + warm Rhodes chords + stage-shifted moods:
      * A1/A2 Midnight Kitchen: playful sneaky marimba-pluck groove
      * B1 Rainy Neon Diner: melancholic dusk Rhodes + gentle rain patter
      * B2 Sizzling Night Market: energetic upbeat bouncy rhythm + grill sizzle
      * C1 Surreal Banquet: whimsical waltzing/mystery storybook chords
      * IRL Café Boss-Fight -> Burger Halo: bright sunny snap-back + flame burst + angel shimmer
  - Signature Paper-Tear Cliff Transition SFX (`synth_paper_rip`) synced to all 5 stage rips!
  - Retention v3 synths (`synth_word_picker_hook`, `synth_bam_reveal`, `synth_tactile_stop`,
    `synth_irl_tease_bed`, `synth_unlock_chime`).
  - Mastered strictly to -15.0 LUFS, True Peak <= -1.2 dBTP, 48 kHz stereo (`audio/mix.wav`), 0ms dead tail.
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
RNG = np.random.default_rng(20260512)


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


def midi_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synth_pluck(freq: float, dur: float = 0.38) -> np.ndarray:
    n = ns(dur)
    t = np.arange(n) / SR
    sig = (
        1.0 * np.sin(2 * np.pi * freq * t)
        + 0.42 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 9.0)
        + 0.16 * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 15.0)
    )
    env = np.exp(-t * 7.2)
    att = min(ns(0.005), n)
    env[:att] *= ramp(att)
    return sig * env * 0.35


def synth_rhodes(freqs: list[float], dur: float) -> np.ndarray:
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f in freqs:
        out += np.sin(2 * np.pi * f * t) + 0.18 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 4.5)
    out /= max(1, len(freqs))
    env = np.exp(-t * 1.45)
    att = min(ns(0.018), n)
    rel = min(ns(0.08), n)
    env[:att] *= ramp(att)
    env[-rel:] *= ramp(rel)[::-1]
    return out * env * 0.28


def synth_bass(freq: float, dur: float = 0.45) -> np.ndarray:
    n = ns(dur)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 6.0)
    env = np.exp(-t * 4.4)
    att = min(ns(0.010), n)
    env[:att] *= ramp(att)
    return sig * env * 0.42


def synth_brush_step(accent: bool = False) -> np.ndarray:
    n = ns(0.08)
    t = np.arange(n) / SR
    noise = hp(lp(colored(n, RNG, slope=-0.3), 4800), 900)
    thump = np.sin(2 * np.pi * (118 * np.exp(-t * 18.0)) * t) * np.exp(-t * 28.0)
    env = np.exp(-t * (22.0 if accent else 35.0))
    return noise * env * (0.28 if accent else 0.14) + thump * (0.34 if accent else 0.12)


def synth_paper_rip(dur: float = 0.42, pitch_shift: float = 1.0) -> np.ndarray:
    """Signature crisp sketchbook paper-tear + punchy stage-drop BAM!"""
    n = ns(dur)
    t = np.arange(n) / SR
    # Fibrous crinkly tearing noise with rapid micro-fiber flutter
    raw = colored(n, RNG, slope=0.15)
    band = hp(lp(raw, min(7200 * pitch_shift, 14000)), 1150)
    flutter = 0.55 + 0.45 * np.sin(2 * np.pi * (38.0 * pitch_shift + 22.0 * t / dur) * t)
    rip_env = np.exp(-t * 6.5) * np.clip(t / 0.025, 0.0, 1.0)
    rip = band * flutter * rip_env * 0.62

    # Crisp page-snap transient + satisfying stage-landing bass thump around t = 0.14s
    hit_t = np.maximum(0.0, t - 0.12)
    mask = (t >= 0.12).astype(np.float64)
    thump_f = 135.0 * np.exp(-hit_t * 22.0) + 46.0
    thump = np.sin(2 * np.pi * np.cumsum(thump_f) / SR) * np.exp(-hit_t * 16.0) * mask * 0.52
    snap = hp(colored(n, RNG), 2400) * np.exp(-hit_t * 48.0) * mask * 0.35

    out = rip + thump + snap
    # Stereo widening left->right rip sweep
    pan = np.linspace(-0.45, 0.45, n)
    l_g = np.cos((pan + 1.0) * np.pi / 4.0) * np.sqrt(2.0)
    r_g = np.sin((pan + 1.0) * np.pi / 4.0) * np.sqrt(2.0)
    return np.vstack([out * l_g, out * r_g])


def synth_fridge_open() -> np.ndarray:
    n = ns(0.32)
    t = np.arange(n) / SR
    seal = lp(hp(colored(n, RNG, slope=-0.2), 320), 2600) * np.exp(-t * 15.0) * 0.45
    pop = np.sin(2 * np.pi * (190 * np.exp(-t * 16.0)) * t) * np.exp(-t * 26.0) * 0.45
    hum = np.sin(2 * np.pi * 120 * t) * np.exp(-t * 3.0) * 0.10
    return seal + pop + hum


def synth_stomach_growl(dur: float = 0.72) -> np.ndarray:
    n = ns(dur)
    t = np.arange(n) / SR
    f = 78.0 + 26.0 * np.sin(2 * np.pi * 6.5 * t) - 18.0 * (t / dur)
    ph = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.22 * np.sin(3 * ph)
    am = 0.55 + 0.45 * np.sin(2 * np.pi * 11.0 * t)
    env = np.sin(np.pi * t / dur) ** 0.75
    return lp(sig * am * env, 420) * 0.55


def synth_rain_bed(dur: float) -> np.ndarray:
    n = ns(dur)
    raw = colored(n, RNG, slope=-0.25)
    rain = hp(lp(raw, 6500), 900) * 0.14
    f_in = min(ns(0.35), n // 3)
    f_out = min(ns(0.25), n // 3)
    rain[:f_in] *= ramp(f_in)
    rain[-f_out:] *= ramp(f_out)[::-1]
    return rain


def synth_neon_buzz_clack() -> np.ndarray:
    n = ns(0.34)
    t = np.arange(n) / SR
    buzz = (np.sin(2 * np.pi * 120 * t) + 0.5 * np.sin(2 * np.pi * 360 * t)) * np.exp(-t * 8.0) * 0.22
    spark = hp(colored(n, RNG), 2800) * np.exp(-t * 45.0) * 0.45
    clack = np.sin(2 * np.pi * 430 * t) * np.exp(-t * 36.0) * 0.48
    return buzz + spark + clack


def synth_pizza_slam() -> np.ndarray:
    n = ns(0.38)
    t = np.arange(n) / SR
    thud = np.sin(2 * np.pi * (130 * np.exp(-t * 18.0) + 45.0) * t) * np.exp(-t * 15.0) * 0.65
    sizzle = hp(lp(colored(n, RNG), 7500), 1800) * np.exp(-t * 6.5) * 0.30
    return thud + sizzle


def synth_banquet_sparkle() -> np.ndarray:
    n = ns(0.70)
    t = np.arange(n) / SR
    notes = [587.3, 740.0, 880.0, 1174.7]
    out = np.zeros(n)
    for k, freq in enumerate(notes):
        dt = np.maximum(0.0, t - k * 0.065)
        mask = (t >= k * 0.065).astype(np.float64)
        out += np.sin(2 * np.pi * freq * dt) * np.exp(-dt * 7.5) * mask * 0.24
    return out


def synth_flame_burst(dur: float = 0.58) -> np.ndarray:
    n = ns(dur)
    t = np.arange(n) / SR
    roar = lp(hp(colored(n, RNG, slope=-0.35), 180), 3200)
    hiss = hp(lp(colored(n, RNG, slope=0.0), 6200), 1400)
    env = np.exp(-t * 5.2)
    att = min(ns(0.015), n)
    env[:att] *= ramp(att)
    return (roar * 0.48 + hiss * 0.36) * env


def synth_halo_bell() -> np.ndarray:
    n = ns(0.62)
    t = np.arange(n) / SR
    s = (
        np.sin(2 * np.pi * 1046.5 * t) * np.exp(-t * 5.5)
        + 0.55 * np.sin(2 * np.pi * 1318.5 * t) * np.exp(-t * 6.2)
        + 0.45 * np.sin(2 * np.pi * 1568.0 * t) * np.exp(-t * 7.0)
        + 0.28 * np.sin(2 * np.pi * 2093.0 * t) * np.exp(-t * 9.0)
    )
    att = min(ns(0.006), n)
    s[:att] *= ramp(att)
    return s * 0.32


def build_music_bed() -> np.ndarray:
    bed = np.zeros((2, N), dtype=np.float64)
    bpm = 108.0
    beat = 60.0 / bpm
    bar = beat * 4.0

    prog_sunny = [
        ([53, 57, 60, 64], 41),  # Fmaj7
        ([55, 59, 62, 65], 43),  # G7/6
        ([52, 55, 59, 62], 40),  # Em7
        ([57, 60, 64, 67], 45),  # Am7
    ]
    prog_dusk = [
        ([50, 53, 57, 60], 38),  # Dm7
        ([46, 50, 53, 57], 34),  # Bbmaj7
        ([48, 52, 55, 58], 36),  # C7
        ([53, 57, 60, 64], 41),  # Fmaj7
    ]
    prog_market = [
        ([57, 60, 64, 67], 45),  # Am7
        ([53, 57, 60, 64], 41),  # Fmaj7
        ([55, 59, 62, 67], 43),  # G6
        ([52, 56, 59, 64], 40),  # E7
    ]

    b1_t = float(B.get("b1_start", 17.5))
    b2_t = float(B.get("b2_start", 35.0))
    tease_t = float(B.get("tease_start", 58.0))
    irl_t = float(B.get("irl_start", 62.5))

    bar_idx = 0
    t = 0.0
    while t < DUR:
        if b1_t <= t < b2_t:
            prog = prog_dusk
            energy = -13.8
        elif b2_t <= t < tease_t:
            prog = prog_market
            energy = -12.4
        else:
            prog = prog_sunny
            energy = -12.6

        chord, root = prog[bar_idx % len(prog)]
        ch_clip = synth_rhodes([midi_hz(m) for m in chord], min(bar * 0.96, DUR - t))
        add(bed, t, ch_clip, gain_db=energy, pan=0.0)

        add(bed, t, synth_bass(midi_hz(root), beat * 1.4), gain_db=-10.8, pan=-0.06)
        if t + beat * 2 < DUR:
            add(bed, t + beat * 2, synth_bass(midi_hz(root + 7), beat * 1.2), gain_db=-12.2, pan=0.06)

        arp_pattern = [0, 2, 1, 3, 2, 1, 3, 2]
        for step_i, note_i in enumerate(arp_pattern):
            ts = t + step_i * (beat * 0.5)
            if ts >= DUR:
                break
            oct_bump = 12 if (step_i % 4 == 3 or ts >= irl_t) else 0
            p = synth_pluck(midi_hz(chord[note_i % len(chord)] + oct_bump), 0.34)
            pan_v = -0.32 if step_i % 2 == 0 else 0.32
            add(bed, ts, p, gain_db=-14.2 if ts < tease_t else -12.8, pan=pan_v)

        for b_i in range(4):
            tb = t + b_i * beat
            if tb >= DUR:
                break
            add(bed, tb, synth_brush_step(accent=(b_i % 2 == 1)), gain_db=-17.2, pan=0.12 if b_i % 2 else -0.12)

        t += bar
        bar_idx += 1

    return bed


def main() -> None:
    voice_raw, _ = read_wav(os.path.join(EP_DIR, "voice", "voice.wav"))
    if voice_raw.ndim == 1:
        voice = np.vstack([voice_raw, voice_raw])
    else:
        voice = voice_raw[:2, :]
    if voice.shape[1] < N:
        voice = np.pad(voice, ((0, 0), (0, N - voice.shape[1])))
    else:
        voice = voice[:, :N]

    bed = build_music_bed()
    sfx = np.zeros((2, N), dtype=np.float64)

    # 1. Word Picker Hook (0.0s .. 2.55s, lock @ 1.85s)
    add(sfx, 0.0, synth_word_picker_hook(sr=SR), gain_db=-5.5)

    # 2. Signature Paper-Tear Cliff Transitions across all 5 level jumps!
    tear_keys = ["tear_a2_t", "tear_b1_t", "tear_b2_t", "tear_c1_t", "tear_irl_t"]
    for idx, tk in enumerate(tear_keys):
        tt = float(B.get(tk, 0.0))
        if tt > 0.2:
            rip = synth_paper_rip(dur=0.44, pitch_shift=0.95 + idx * 0.05)
            add(sfx, max(0.0, tt - 0.10), rip, gain_db=-4.2)

    # 3. Retention v3 BAM reveals on each Cloze slot-in + gentle bed micro-ducks
    duck = np.ones(N, dtype=np.float64)

    def duck_window(t_c: float, half_w: float = 0.14, db: float = -4.5) -> None:
        i0 = max(0, ns(t_c - half_w))
        i1 = min(N, ns(t_c + half_w))
        if i1 > i0:
            env = np.sin(np.pi * np.linspace(0, 1, i1 - i0))
            duck[i0:i1] *= 1.0 - (1.0 - dbg(db)) * env

    for idx, key in enumerate(["a2_reveal_t", "b1_reveal_t", "b2_reveal_t", "c1_reveal_t"]):
        tr = float(B.get(key, 0))
        if tr > 0:
            bam = synth_bam_reveal(sr=SR, tier_idx=idx, dur=0.38, seed=820 + idx * 17)
            add(sfx, max(0.0, tr - 0.04), bam, gain_db=-7.2)
            duck_window(tr)

    # 4. Mid-Pivot rain-freeze tactile stop + Tease + Golden IRL Unlock Chime
    piv_t = float(B.get("pivot_freeze_t", B.get("pivot_start", 29.5)))
    add(sfx, piv_t, synth_tactile_stop(sr=SR), gain_db=-6.2)
    duck_window(piv_t, 0.22, -6.0)

    tease_t = float(B.get("tease_start", 58.0))
    irl_t = float(B.get("irl_reveal_t", B.get("irl_start", 62.5)))
    tease_dur = max(1.0, irl_t - tease_t)
    add(sfx, tease_t, synth_irl_tease_bed(sr=SR, dur=tease_dur, seed=935), gain_db=-10.0)
    add(sfx, max(0.0, irl_t - 0.03), synth_unlock_chime(sr=SR, dur=0.58), gain_db=-5.0)
    duck_window(irl_t, 0.20, -4.5)

    # 5. Stage-specific atmosphere & comedic foley!
    # A2: fridge open + loud stomach growl
    add(sfx, float(B.get("a2_fridge_t", 8.2)), synth_fridge_open(), gain_db=-7.5, pan=0.28)
    add(sfx, float(B.get("a2_growl_t", 11.4)), synth_stomach_growl(0.72), gain_db=-8.0, pan=-0.12)

    # B1: subtle rainy diner bed + neon OPEN->CLOSED spark clack
    b1_s = float(B.get("b1_start", 17.5))
    b1_rain_dur = max(2.0, float(B.get("tear_b2_t", 34.5)) - b1_s)
    add(sfx, b1_s, synth_rain_bed(b1_rain_dur), gain_db=-14.5, pan=0.0)
    add(sfx, float(B.get("b1_closed_t", 23.0)), synth_neon_buzz_clack(), gain_db=-6.0, pan=0.22)

    # B2: giant pizza slam + sizzle
    add(sfx, float(B.get("b2_pizza_t", 38.5)), synth_pizza_slam(), gain_db=-6.5, pan=0.18)

    # C1: whimsical banquet sparkle + giant stomach echo
    add(sfx, float(B.get("c1_table_t", 48.0)), synth_banquet_sparkle(), gain_db=-9.5, pan=0.0)
    add(sfx, float(B.get("c1_horse_t", 51.5)), synth_stomach_growl(0.78), gain_db=-8.5, pan=-0.15)

    # IRL: fiery hangry flame burst -> angel halo burger chime!
    add(sfx, irl_t + 0.04, synth_flame_burst(0.55), gain_db=-7.5, pan=-0.15)
    add(sfx, float(B.get("irl_snack_t", irl_t + 2.3)), synth_halo_bell(), gain_db=-8.0, pan=0.15)

    # Voice-follower auto-ducking on music bed (-3.5 dB when voice active)
    v_mono = 0.5 * (voice[0] + voice[1])
    v_env = lp(np.abs(v_mono), 5.0, order=2)
    v_gate = np.clip(v_env / (np.percentile(v_env, 92) + 1e-6), 0.0, 1.0)
    bed_duck = duck * (1.0 - (1.0 - dbg(-3.5)) * v_gate)

    mix = voice * dbg(0.0) + bed * bed_duck + sfx * dbg(-0.8)

    # Master strictly to -15.0 LUFS with smooth oversampled true-peak ceiling <= -1.2 dBTP
    for _ in range(5):
        cur_lufs = integrated(mix)
        mix = mix * dbg(-15.0 - cur_lufs)
        tp = true_peak(mix)
        if tp <= -1.35:
            break
        # Soft-saturate peaks cleanly below -1.6 dBFS to prevent inter-sample overs
        ceil = dbg(-1.75)
        mix = ceil * np.tanh(mix / ceil)

    # Final safety trim if inter-sample peak still edges above -1.3 dBTP
    tp_final = true_peak(mix)
    if tp_final > -1.3:
        mix = mix * dbg(-1.35 - tp_final)

    fi = ns(0.012)
    fo = ns(0.008)
    mix[:, :fi] *= ramp(fi)
    mix[:, -fo:] *= ramp(fo)[::-1]

    out_path = os.path.join(HERE, "mix.wav")
    write_wav(out_path, mix, bits=24)
    print(f"Mastered {out_path}: dur={DUR:.2f}s, LUFS={integrated(mix):.2f}, TP={true_peak(mix):.2f} dBTP")


if __name__ == "__main__":
    main()
