#!/usr/bin/env python3
"""
Masters the final English episode mix for ep01-tired-beach (Version 2 — Beach Contrast):
  - Same studio-processed English voiceover (`voice/voice.wav`) for clean A/B comparison
  - 100% original procedural sunny tropical bossa-lofi Rhodes + warm marimba plucks
  - Gentle stereo ocean surf swells (band-passed modulated pink noise)
  - Crisp `plinkfx` CC0 SFX synced to level-ups, cocktail clinks, "drained" empty-straw gag,
    beach crab scuttle, 3 AM red boss phone ping, and recall-quiz timer
  - Mastered to -15.0 LUFS, True Peak <= -1.2 dBTP, 48 kHz stereo.
"""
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
    plinkfx_sfx,
    read_wav,
    true_peak,
    write_wav,
)

with open(os.path.join(EP_DIR, "voice", "timeline.json"), encoding="utf-8") as _f:
    B = json.load(_f)

DUR = float(B["total_dur"])
N = ns(DUR)
RNG = np.random.default_rng(20202)


def add(buf: np.ndarray, t0: float, clip: np.ndarray, gain_db: float = 0.0, pan: float = 0.0):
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
    buf[:, i0 : i0 + n] += c[:, :n] * dbg(gain_db)


def lp(x: np.ndarray, fc: float, order: int = 3) -> np.ndarray:
    sos = signal.butter(order, min(fc / (SR * 0.5), 0.99), btype="low", output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def hp(x: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, max(fc / (SR * 0.5), 1e-4), btype="high", output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def build_ocean_ambience() -> np.ndarray:
    """Soft stereo rolling ocean surf waves — calm, tropical, non-distracting under voice."""
    t = np.arange(N, dtype=np.float32) / SR
    noise_l = colored(N, RNG, 1.05).astype(np.float32)
    noise_r = colored(N, RNG, 1.05).astype(np.float32)

    # Gentle wave swells (~5.6s cycle, slight stereo phase offset so waves wash across)
    wave_l = 0.42 + 0.58 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 5.6 + 0.3)) ** 1.7
    wave_r = 0.42 + 0.58 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 5.6 - 0.18)) ** 1.7

    surf_l = hp(lp(noise_l * wave_l, 980, order=2), 95, order=2)
    surf_r = hp(lp(noise_r * wave_r, 980, order=2), 95, order=2)
    amb = np.vstack([surf_l, surf_r])
    rms = float(np.sqrt(np.mean(amb ** 2)) + 1e-9)
    return (amb * (0.011 / rms)).astype(np.float32)


def build_tropical_bed() -> np.ndarray:
    """
    100% original sunny island bossa-lofi electric piano + warm wooden marimba plucks (98 BPM).
    """
    bpm = 98.0
    beat_s = 60.0 / bpm
    bar_s = beat_s * 4.0

    # Breezy tropical progression: Cmaj9 -> Am9 -> Fmaj7 -> G6
    chords = [
        [261.63, 329.63, 392.00, 493.88],  # Cmaj7
        [220.00, 261.63, 329.63, 392.00],  # Am7
        [174.61, 220.00, 261.63, 329.63],  # Fmaj7
        [196.00, 246.94, 293.66, 329.63],  # G6
    ]
    bed_l = np.zeros(N, dtype=np.float32)
    bed_r = np.zeros(N, dtype=np.float32)

    num_bars = int(np.ceil(DUR / bar_s))
    for bar in range(num_bars):
        t0 = bar * bar_s
        i0 = ns(t0)
        seg_n = min(ns(bar_s), N - i0)
        if seg_n <= 0:
            break
        lt = np.arange(seg_n, dtype=np.float32) / SR
        env = np.minimum(1.0, lt / 0.06) * np.exp(-lt * 0.48)
        notes = chords[bar % len(chords)]

        chord_sig = np.zeros(seg_n, dtype=np.float32)
        for idx, f0 in enumerate(notes):
            det = 1.0 + (idx - 1.5) * 0.0012
            tone = (
                0.74 * np.sin(2 * np.pi * f0 * det * lt)
                + 0.18 * np.sin(2 * np.pi * f0 * 2.0 * lt) * np.exp(-lt * 1.8)
            )
            chord_sig += tone * env * 0.15

        # Gentle bossa bass on beat 1 and syncopated 2.5
        bass_f = notes[0] * 0.5
        for sub_b in (0.0, 1.5, 2.0, 3.5):
            bi = i0 + ns(sub_b * beat_s)
            bn = min(ns(0.38), N - bi)
            if bn > 0:
                bt = np.arange(bn, dtype=np.float32) / SR
                b_env = np.minimum(1.0, bt / 0.015) * np.exp(-bt * 5.2)
                b_sig = np.sin(2 * np.pi * bass_f * bt) * b_env * 0.21
                bed_l[bi : bi + bn] += b_sig
                bed_r[bi : bi + bn] += b_sig

        # Warm wooden marimba plucks on sunny island off-beats
        pluck_beats = [0.5, 1.5, 2.25, 3.0]
        for pi, pb in enumerate(pluck_beats):
            mi = i0 + ns(pb * beat_s)
            mn = min(ns(0.24), N - mi)
            if mn > 0:
                mt = np.arange(mn, dtype=np.float32) / SR
                mf = notes[(pi + bar) % len(notes)] * 2.0
                m_env = np.minimum(1.0, mt / 0.004) * np.exp(-mt * 14.0)
                m_sig = (
                    0.82 * np.sin(2 * np.pi * mf * mt)
                    + 0.18 * np.sin(2 * np.pi * mf * 4.0 * mt) * np.exp(-mt * 38.0)
                ) * m_env * 0.095
                pan_l = 0.85 if pi % 2 == 0 else 1.15
                pan_r = 1.15 if pi % 2 == 0 else 0.85
                bed_l[mi : mi + mn] += m_sig * pan_l
                bed_r[mi : mi + mn] += m_sig * pan_r

        bed_l[i0 : i0 + seg_n] += chord_sig * 0.96
        bed_r[i0 : i0 + seg_n] += chord_sig * 1.04

    # Soft brushed cabasa shaker on eighth notes
    total_eighths = int(np.floor(DUR / (beat_s * 0.5)))
    for e in range(total_eighths):
        ei = ns(e * beat_s * 0.5)
        sn = min(ns(0.045), N - ei)
        if sn > 0:
            st = np.arange(sn, dtype=np.float32) / SR
            accent = 0.036 if e % 2 == 1 else 0.020
            sh = hp(RNG.standard_normal(sn).astype(np.float32), 5400) * np.exp(-st * 58.0) * accent
            bed_l[ei : ei + sn] += sh * 0.9
            bed_r[ei : ei + sn] += sh * 1.1

    bed = np.vstack([bed_l, bed_r])
    bed = lp(bed, 3600, order=2)
    bed = hp(bed, 38, order=2)

    fi = min(int(0.25 * SR), N // 6)
    fo = min(int(1.20 * SR), N // 6)
    bed[:, :fi] *= np.linspace(0, 1, fi, dtype=np.float32)[None, :]
    bed[:, -fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[None, :]

    rms = float(np.sqrt(np.mean(bed ** 2)) + 1e-9)
    bed = bed * (0.052 / rms)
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

    # Smooth sidechain ducking under speech
    env = np.abs(voice_mono)
    win = int(0.09 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth_env = np.convolve(env, kernel, mode="same")
    speech_mask = np.clip((smooth_env - 0.012) / 0.035, 0.0, 1.0)
    duck_gain = 1.0 - 0.38 * speech_mask

    bed = build_tropical_bed() * duck_gain[None, :]
    amb = build_ocean_ambience() * (1.0 - 0.25 * speech_mask)[None, :]

    sfx = np.zeros((2, N), dtype=np.float32)

    # Hook red-slash + tropical cocktail glass clink
    add(sfx, 0.35, plinkfx_sfx("whoosh", variant=0, pitch=+2.0), gain_db=-10.5)
    add(sfx, 0.50, plinkfx_sfx("buzzer-wrong", variant=0, pitch=+1.0), gain_db=-16.5)
    add(sfx, 2.20, plinkfx_sfx("gem", variant=0, pitch=+4.0), gain_db=-13.5, pan=-0.28)

    # Escalating level-up chimes for A1 -> A2 -> B1 -> B2 -> C1
    level_pitches = [("a1", -2.0), ("a2", 0.0), ("b1", +2.0), ("b2", +4.0), ("c1", +7.0)]
    for idx, (k, semi) in enumerate(level_pitches):
        t_start = float(B[f"{k}_start"])
        add(sfx, max(0.0, t_start - 0.06), plinkfx_sfx("whoosh", variant=idx % 4, pitch=semi * 0.3), gain_db=-13.0)
        add(sfx, t_start + 0.02, plinkfx_sfx("ding-correct", variant=idx % 4, pitch=semi), gain_db=-11.5)

    # Diegetic beach + office-invasion gags synced to each rung
    # A1: first coffee mug clinks down
    add(sfx, float(B["a1_start"]) + 1.5, plinkfx_sfx("gem", variant=0, pitch=+2.0), gain_db=-14.0, pan=-0.24)
    # A2: three coffee mugs clinking
    add(sfx, float(B["a2_start"]) + 1.8, plinkfx_sfx("gem", variant=1, pitch=+3.0), gain_db=-13.0, pan=-0.28)
    # B1 ("drained"): heavy URGENT folder stack slams onto beach table + bubbly drained cocktail slurp!
    b1_drop = float(B.get("b1_drop_t", float(B["b1_start"]) + 3.66))
    add(sfx, b1_drop, plinkfx_sfx("thud", variant=0, pitch=-1.0), gain_db=-7.5, pan=-0.24)
    add(sfx, b1_drop + 0.09, plinkfx_sfx("bubble", variant=0, pitch=-1.0), gain_db=-10.0, pan=-0.26)
    # B2 ("running on fumes"): empty fuel gauge pops up + tiki torch ignites!
    add(sfx, float(B["b2_start"]) + 0.25, plinkfx_sfx("pop", variant=2, pitch=+1.0), gain_db=-11.5, pan=-0.30)
    add(sfx, float(B["b2_start"]) + 0.40, plinkfx_sfx("ignite", variant=0, pitch=-1.0), gain_db=-10.5, pan=0.35)
    add(sfx, float(B["b2_start"]) + 1.40, plinkfx_sfx("fire-crackle", variant=0), gain_db=-16.0, pan=0.35)
    # C1 ("dead on my feet"): 0% battery sign pops + dreaded 3 AM red Boss "Quick call?" ping!
    c1_ping = float(B.get("c1_ping_t", float(B["c1_start"]) + 5.97))
    add(sfx, float(B["c1_start"]) + 0.25, plinkfx_sfx("pop", variant=0, pitch=-2.0), gain_db=-11.5, pan=-0.30)
    add(sfx, c1_ping, plinkfx_sfx("notify", variant=0, pitch=+2.0), gain_db=-6.5, pan=0.32)
    add(sfx, c1_ping + 0.58, plinkfx_sfx("notify", variant=1, pitch=+2.0), gain_db=-8.0, pan=0.32)

    # Outro recall quiz ticking timer + celebratory ding & fresh glass clink!
    a_start = float(B["quiz_a_start"])
    add(sfx, float(B["quiz_q_start"]), plinkfx_sfx("whoosh", variant=2, pitch=+3.0), gain_db=-12.0)
    tick_t = a_start - 1.50
    ti = 0
    while tick_t < a_start - 0.15:
        add(sfx, tick_t, plinkfx_sfx("tick", variant=ti % 4, pitch=+1.0), gain_db=-11.0)
        tick_t += 0.36
        ti += 1
    add(sfx, a_start - 0.04, plinkfx_sfx("ding-correct", variant=3, pitch=+5.0), gain_db=-8.0)
    add(sfx, a_start + 0.35, plinkfx_sfx("gem", variant=2, pitch=+5.0), gain_db=-12.5, pan=-0.25)

    # Outro Follow & Like CTA pointing pops & sparkle chimes synced to "Follow" and "like"!
    cta_t = float(B.get("cta_start", a_start + 1.48))
    like_t = float(B.get("cta_like_t", cta_t + 0.59))
    add(sfx, max(0.0, cta_t - 0.14), plinkfx_sfx("whoosh", variant=1, pitch=+3.0), gain_db=-13.0, pan=+0.15)
    add(sfx, cta_t, plinkfx_sfx("pop", variant=1, pitch=+3.0), gain_db=-8.5, pan=+0.32)
    add(sfx, like_t, plinkfx_sfx("ding-correct", variant=2, pitch=+6.0), gain_db=-8.5, pan=+0.36)
    add(sfx, like_t + 0.05, plinkfx_sfx("gem", variant=3, pitch=+7.0), gain_db=-10.0, pan=+0.36)

    mix = voice_st + bed + amb + sfx

    # Normalize strictly to -15.0 LUFS, true peak <= -1.2 dBTP
    cur_lufs = integrated(mix)
    mix = mix * dbg(-15.0 - cur_lufs)

    ceil = dbg(-1.4)
    over = np.abs(mix) > ceil
    if np.any(over):
        mix = np.where(over, np.sign(mix) * (ceil + (1.0 - ceil) * np.tanh((np.abs(mix) - ceil) / (1.0 - ceil)) * 0.25), mix)
    mix = np.clip(mix, -dbg(-1.25), dbg(-1.25)).astype(np.float32)

    out_wav = os.path.join(HERE, "mix.wav")
    write_wav(out_wav, mix)

    final_lufs = integrated(mix)
    final_tp = true_peak(mix)
    print(f"Mastered beach mix.wav ({DUR:.2f}s): {final_lufs:.2f} LUFS, True Peak {final_tp:.2f} dBTP")


if __name__ == "__main__":
    main()
