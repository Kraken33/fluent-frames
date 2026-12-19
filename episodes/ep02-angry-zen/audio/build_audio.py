#!/usr/bin/env python3
"""
Masters the final English episode mix for ep02-angry-zen (Zen Garden Ironic Contrast):
  - Studio-processed English voiceover (`voice/voice.wav`)
  - 100% original procedural Japanese pentatonic koto/kalimba lo-fi bed (88 BPM)
  - Soft stereo Zen garden trickling stream ambience + gentle bamboo shishi-odoshi clacks
  - Beat-synced `plinkfx` & synthesized SFX: train departure ping, delay tick,
    taxi splash, whistling teapot steam burst (B2 "fuming"), red Boss email ping (C1),
    recall-quiz timer, and Follow/Like CTA chimes
  - Mastered strictly to -15.0 LUFS, True Peak <= -1.2 dBTP, 48 kHz stereo.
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
RNG = np.random.default_rng(20262)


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


def synth_bamboo_clack() -> np.ndarray:
    """Hollow wooden bamboo shishi-odoshi knock."""
    n = ns(0.28)
    t = np.arange(n, dtype=np.float32) / SR
    sig = (
        0.65 * np.sin(2 * np.pi * 410.0 * t) * np.exp(-t * 28.0)
        + 0.40 * np.sin(2 * np.pi * 685.0 * t) * np.exp(-t * 36.0)
        + 0.25 * np.sin(2 * np.pi * 1140.0 * t) * np.exp(-t * 52.0)
    )
    click = lp(RNG.standard_normal(n).astype(np.float32), 2600) * np.exp(-t * 95.0) * 0.35
    y = (sig + click) * np.minimum(1.0, t / 0.002)
    return (y / max(1e-6, float(np.max(np.abs(y)))) * 0.85).astype(np.float32)


def synth_kettle_steam(dur_s: float = 1.65) -> np.ndarray:
    """Whistling teapot steam burst for B2 ('fuming')."""
    n = ns(dur_s)
    t = np.arange(n, dtype=np.float32) / SR
    env = np.minimum(1.0, t / 0.14) * np.exp(-np.maximum(0.0, t - 0.55) * 2.2)
    hiss = hp(lp(RNG.standard_normal(n).astype(np.float32), 7800, order=2), 2400, order=2)
    # Soft comic teapot whistle harmonic sweeping slightly up
    freq = 1580.0 + 180.0 * np.minimum(1.0, t / 0.45)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    whistle = (0.35 * np.sin(phase) + 0.12 * np.sin(2.0 * phase)) * np.exp(-np.maximum(0.0, t - 0.45) * 3.0)
    y = (hiss * 0.55 + whistle * 0.45) * env
    return (y / max(1e-6, float(np.max(np.abs(y)))) * 0.85).astype(np.float32)


def build_zen_stream_ambience() -> np.ndarray:
    """Gentle stereo Zen garden stream + soft sakura breeze."""
    t = np.arange(N, dtype=np.float32) / SR
    n_l = colored(N, RNG, 1.0).astype(np.float32)
    n_r = colored(N, RNG, 1.0).astype(np.float32)

    mod_l = 0.55 + 0.45 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 4.2 + 0.4))
    mod_r = 0.55 + 0.45 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 4.2 - 0.5))

    s_l = hp(lp(n_l * mod_l, 1600, order=2), 260, order=2)
    s_r = hp(lp(n_r * mod_r, 1600, order=2), 260, order=2)
    amb = np.vstack([s_l, s_r])
    rms = float(np.sqrt(np.mean(amb ** 2)) + 1e-9)
    return (amb * (0.0095 / rms)).astype(np.float32)


def build_zen_lofi_bed() -> np.ndarray:
    """
    100% original serene Japanese Yo-pentatonic (D-E-G-A-B) koto plucks + warm Rhodes pad (88 BPM).
    """
    bpm = 88.0
    beat_s = 60.0 / bpm
    bar_s = beat_s * 4.0

    # Peaceful floating pentatonic harmonies: Dsus2 -> Bm7 -> Gmaj9 -> Asus4
    chords = [
        [293.66, 329.63, 440.00, 587.33],  # Dsus2
        [246.94, 293.66, 369.99, 440.00],  # Bm7
        [196.00, 293.66, 392.00, 493.88],  # Gmaj9
        [220.00, 293.66, 329.63, 440.00],  # Asus4
    ]
    koto_scale = [293.66, 329.63, 392.00, 440.00, 493.88, 587.33, 659.25]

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
        env = np.minimum(1.0, lt / 0.10) * np.exp(-lt * 0.42)
        notes = chords[bar % len(chords)]

        # Warm Rhodes pad
        chord_sig = np.zeros(seg_n, dtype=np.float32)
        for idx, f0 in enumerate(notes):
            det = 1.0 + (idx - 1.5) * 0.0011
            tone = (
                0.78 * np.sin(2 * np.pi * f0 * det * lt)
                + 0.14 * np.sin(2 * np.pi * f0 * 2.0 * lt) * np.exp(-lt * 1.6)
            )
            chord_sig += tone * env * 0.135

        # Soft sub-bass pulse on beats 1 & 3
        bass_f = notes[0] * 0.5
        for sub_b in (0.0, 2.0):
            bi = i0 + ns(sub_b * beat_s)
            bn = min(ns(0.55), N - bi)
            if bn > 0:
                bt = np.arange(bn, dtype=np.float32) / SR
                b_env = np.minimum(1.0, bt / 0.025) * np.exp(-bt * 4.2)
                b_sig = np.sin(2 * np.pi * bass_f * bt) * b_env * 0.19
                bed_l[bi : bi + bn] += b_sig
                bed_r[bi : bi + bn] += b_sig

        # Crisp koto-style pentatonic plucks
        pluck_beats = [0.5, 1.25, 2.5, 3.25]
        for pi, pb in enumerate(pluck_beats):
            mi = i0 + ns(pb * beat_s)
            mn = min(ns(0.42), N - mi)
            if mn > 0:
                mt = np.arange(mn, dtype=np.float32) / SR
                mf = koto_scale[(bar * 2 + pi * 2) % len(koto_scale)]
                # Slight characteristic koto string pitch settle
                pitch_bend = 1.0 + 0.012 * np.exp(-mt * 28.0)
                ph = 2 * np.pi * np.cumsum(mf * pitch_bend) / SR
                m_env = np.minimum(1.0, mt / 0.003) * np.exp(-mt * 7.5)
                m_sig = (
                    0.68 * np.sin(ph)
                    + 0.24 * np.sin(2.0 * ph) * np.exp(-mt * 12.0)
                    + 0.10 * np.sin(3.0 * ph) * np.exp(-mt * 20.0)
                ) * m_env * 0.088
                pan_l = 0.82 if pi % 2 == 0 else 1.18
                pan_r = 1.18 if pi % 2 == 0 else 0.82
                bed_l[mi : mi + mn] += m_sig * pan_l
                bed_r[mi : mi + mn] += m_sig * pan_r

        bed_l[i0 : i0 + seg_n] += chord_sig * 0.96
        bed_r[i0 : i0 + seg_n] += chord_sig * 1.04

    bed = np.vstack([bed_l, bed_r])
    bed = lp(bed, 3800, order=2)
    bed = hp(bed, 38, order=2)

    fi = min(int(0.25 * SR), N // 6)
    fo = min(int(1.20 * SR), N // 6)
    bed[:, :fi] *= np.linspace(0, 1, fi, dtype=np.float32)[None, :]
    bed[:, -fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[None, :]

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

    # Smooth sidechain ducking under speech
    env = np.abs(voice_mono)
    win = int(0.09 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth_env = np.convolve(env, kernel, mode="same")
    speech_mask = np.clip((smooth_env - 0.012) / 0.035, 0.0, 1.0)
    duck_gain = 1.0 - 0.38 * speech_mask

    bed = build_zen_lofi_bed() * duck_gain[None, :]
    amb = build_zen_stream_ambience() * (1.0 - 0.25 * speech_mask)[None, :]

    sfx = np.zeros((2, N), dtype=np.float32)
    clack = synth_bamboo_clack()
    steam = synth_kettle_steam(1.75)

    # Hook slash + serene bamboo clack right on the Zen garden zoom-out reveal!
    add(sfx, 0.30, plinkfx_sfx("whoosh", variant=0, pitch=+2.0), gain_db=-10.5)
    add(sfx, 0.45, plinkfx_sfx("buzzer-wrong", variant=0, pitch=+1.0), gain_db=-16.5)
    hook_zoom = float(B.get("hook_zoom_start", 1.90))
    add(sfx, hook_zoom + 0.55, clack, gain_db=-11.5, pan=0.35)
    add(sfx, hook_zoom + 0.90, plinkfx_sfx("gem", variant=0, pitch=+3.0), gain_db=-14.0, pan=-0.25)

    # Escalating level-up chimes for A1 -> A2 -> B1 -> B2 -> C1
    level_pitches = [("a1", -2.0), ("a2", 0.0), ("b1", +2.0), ("b2", +4.0), ("c1", +7.0)]
    for idx, (k, semi) in enumerate(level_pitches):
        t_start = float(B[f"{k}_start"])
        add(sfx, max(0.0, t_start - 0.06), plinkfx_sfx("whoosh", variant=idx % 4, pitch=semi * 0.3), gain_db=-13.0)
        add(sfx, t_start + 0.02, plinkfx_sfx("ding-correct", variant=idx % 4, pitch=semi), gain_db=-11.5)

    # Beat-synced Zen & comic gag SFX
    # A1 ("miss train"): mini transit board pop + gentle bamboo clack
    add(sfx, float(B["a1_start"]) + 1.4, plinkfx_sfx("pop", variant=0, pitch=+1.0), gain_db=-12.5, pan=-0.28)
    # A2 ("delayed 20 minutes"): frustrated double tick
    add(sfx, float(B["a2_start"]) + 1.6, plinkfx_sfx("pop", variant=1, pitch=-1.0), gain_db=-12.0, pan=-0.25)
    add(sfx, float(B["a2_start"]) + 2.6, clack, gain_db=-14.5, pan=0.38)
    # B1 ("furious" + taxi splash): whoosh + water bubble splash!
    b1_splash = float(B.get("b1_splash_t", float(B["b1_start"]) + 4.8))
    add(sfx, max(0.0, b1_splash - 0.18), plinkfx_sfx("whoosh", variant=1, pitch=+4.0), gain_db=-10.0, pan=-0.25)
    add(sfx, b1_splash, plinkfx_sfx("bubble", variant=0, pitch=+1.0), gain_db=-9.0, pan=-0.22)
    # B2 ("fuming" + boiling kettle): lantern ignite + whistling Zen teapot steam burst!
    b2_steam = float(B.get("b2_steam_t", float(B["b2_start"]) + 6.5))
    add(sfx, float(B["b2_start"]) + 0.35, plinkfx_sfx("ignite", variant=0, pitch=-1.0), gain_db=-12.5, pan=0.35)
    add(sfx, max(float(B["b2_start"]) + 0.8, b2_steam - 0.45), steam, gain_db=-11.5, pan=-0.24)
    # C1 ("beside myself" + "Great job, Dave!"): sharp red phone notify ping + double ping
    c1_ping = float(B.get("c1_ping_t", float(B["c1_start"]) + 4.5))
    add(sfx, max(0.0, c1_ping - 0.12), plinkfx_sfx("notify", variant=0, pitch=+2.0), gain_db=-6.5, pan=0.30)
    add(sfx, c1_ping + 0.42, plinkfx_sfx("notify", variant=1, pitch=+2.0), gain_db=-8.5, pan=0.30)
    add(sfx, c1_ping + 1.35, clack, gain_db=-12.0, pan=0.35)

    # Outro recall quiz ticking timer + celebratory chime
    a_start = float(B["quiz_a_start"])
    add(sfx, float(B["quiz_q_start"]), plinkfx_sfx("whoosh", variant=2, pitch=+3.0), gain_db=-12.0)
    tick_t = a_start - 1.50
    ti = 0
    while tick_t < a_start - 0.15:
        add(sfx, tick_t, plinkfx_sfx("tick", variant=ti % 4, pitch=+1.0), gain_db=-11.0)
        tick_t += 0.36
        ti += 1
    add(sfx, a_start - 0.04, plinkfx_sfx("ding-correct", variant=3, pitch=+5.0), gain_db=-8.0)
    add(sfx, a_start + 0.30, clack, gain_db=-13.0, pan=0.32)

    # Outro Follow & Like CTA pointing pops & sparkle chimes
    cta_t = float(B.get("cta_start", a_start + 1.30))
    like_t = float(B.get("cta_like_t", cta_t + 0.65))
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
    print(f"Mastered Zen garden mix.wav ({DUR:.2f}s): {final_lufs:.2f} LUFS, True Peak {final_tp:.2f} dBTP")


if __name__ == "__main__":
    main()
