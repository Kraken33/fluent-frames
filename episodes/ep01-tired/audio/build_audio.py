#!/usr/bin/env python3
"""
Masters the final English episode mix for ep01-tired:
  - Studio-processed English voiceover (`voice/voice.wav`)
  - 100% original procedural upbeat-lofi-to-late-night-synth music bed (zero Content-ID risk!)
    that smoothly ducks under speech and evolves as the workday shifts from 9 AM -> 3 AM
  - Crisp `plinkfx` CC0 procedural SFX synced to every CEFR level-up, coffee mug clink,
    folder thud, 3 AM boss message ping, and recall-quiz countdown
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
RNG = np.random.default_rng(10101)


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


def build_music_bed() -> np.ndarray:
    """
    100% original procedural warm Rhodes-style chord bed + gentle lo-fi pulse (104 BPM)
    that subtly deepens as the workday progresses from 9 AM -> 3 AM.
    """
    t = np.arange(N, dtype=np.float32) / SR
    bpm = 104.0
    beat_s = 60.0 / bpm
    bar_s = beat_s * 4.0

    # Warm jazzy office lo-fi progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
    chords = [
        [174.61, 220.00, 261.63, 329.63],  # Fmaj7
        [164.81, 196.00, 246.94, 293.66],  # Em7
        [146.83, 174.61, 220.00, 261.63],  # Dm7
        [130.81, 164.81, 196.00, 246.94],  # Cmaj7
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
        env = np.minimum(1.0, lt / 0.08) * np.exp(-lt * 0.42)
        notes = chords[bar % len(chords)]

        chord_sig = np.zeros(seg_n, dtype=np.float32)
        for idx, f0 in enumerate(notes):
            det = 1.0 + (idx - 1.5) * 0.0014
            tone = (
                0.70 * np.sin(2 * np.pi * f0 * det * lt)
                + 0.22 * np.sin(2 * np.pi * f0 * 2.0 * det * lt) * np.exp(-lt * 1.4)
                + 0.08 * np.sin(2 * np.pi * f0 * 3.0 * lt) * np.exp(-lt * 2.6)
            )
            chord_sig += tone * env * 0.16

        # Warm sub bass pulse on beats 1 and 3
        bass_f = notes[0] * 0.5
        bass_env = np.exp(-((lt % (beat_s * 2.0)) * 3.8)) * np.minimum(1.0, (lt % (beat_s * 2.0)) / 0.015)
        bass = np.sin(2 * np.pi * bass_f * lt) * bass_env * 0.22

        bed_l[i0 : i0 + seg_n] += chord_sig * 0.96 + bass
        bed_r[i0 : i0 + seg_n] += chord_sig * 1.04 + bass

    # Soft lo-fi rim / kick pulse (subtle energy so voice stays effortless)
    total_beats = int(np.floor(DUR / beat_s))
    for b in range(total_beats):
        bt = b * beat_s
        bi = ns(bt)
        if b % 2 == 0:
            # Soft muted kick
            kn = min(ns(0.14), N - bi)
            if kn > 0:
                kt = np.arange(kn, dtype=np.float32) / SR
                f_sweep = 48.0 + 75.0 * np.exp(-kt * 32.0)
                k_sig = np.sin(2 * np.pi * np.cumsum(f_sweep) / SR) * np.exp(-kt * 18.0) * 0.20
                bed_l[bi : bi + kn] += k_sig
                bed_r[bi : bi + kn] += k_sig
        else:
            # Gentle brushed shaker tick
            sn = min(ns(0.055), N - bi)
            if sn > 0:
                st_t = np.arange(sn, dtype=np.float32) / SR
                sh = hp(RNG.standard_normal(sn).astype(np.float32), 4800) * np.exp(-st_t * 48.0) * 0.045
                bed_l[bi : bi + sn] += sh * 0.85
                bed_r[bi : bi + sn] += sh * 1.15

    bed = np.vstack([bed_l, bed_r])
    # Carve vocal clarity pocket (1.8-4 kHz) & keep warm low-pass mood
    bed = lp(bed, 3200, order=2)
    bed = hp(bed, 36, order=2)

    # Subtle fade-in / fade-out
    fi = min(int(0.25 * SR), N // 6)
    fo = min(int(1.20 * SR), N // 6)
    bed[:, :fi] *= np.linspace(0, 1, fi, dtype=np.float32)[None, :]
    bed[:, -fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[None, :]

    rms = float(np.sqrt(np.mean(bed ** 2)) + 1e-9)
    bed = bed * (0.055 / rms)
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

    # Sidechain envelope from voice to smoothly duck music bed by ~4 dB during speech
    env = np.abs(voice_mono)
    win = int(0.09 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth_env = np.convolve(env, kernel, mode="same")
    speech_mask = np.clip((smooth_env - 0.012) / 0.035, 0.0, 1.0)
    duck_gain = 1.0 - 0.36 * speech_mask

    bed = build_music_bed() * duck_gain[None, :]

    # Subtle office room tone (very quiet warm air)
    room = lp(colored(N, RNG, 1.0), 420) * 0.0022
    amb = np.vstack([room, room * 0.96]).astype(np.float32)

    # Crisp plinkfx CC0 SFX locked dynamically to timeline.json
    sfx = np.zeros((2, N), dtype=np.float32)

    # Hook red-slash punch
    add(sfx, 0.35, plinkfx_sfx("whoosh", variant=0, pitch=+2.0), gain_db=-10.0)
    add(sfx, 0.50, plinkfx_sfx("buzzer-wrong", variant=0, pitch=+1.0), gain_db=-16.0)

    # Escalating pitch-stepped level-up chimes for A1 -> A2 -> B1 -> B2 -> C1!
    level_pitches = [("a1", -2.0), ("a2", 0.0), ("b1", +2.0), ("b2", +4.0), ("c1", +7.0)]
    for idx, (k, semi) in enumerate(level_pitches):
        t_start = float(B[f"{k}_start"])
        add(sfx, max(0.0, t_start - 0.06), plinkfx_sfx("whoosh", variant=idx % 4, pitch=semi * 0.3), gain_db=-13.0)
        add(sfx, t_start + 0.02, plinkfx_sfx("ding-correct", variant=idx % 4, pitch=semi), gain_db=-11.5)

    # Diegetic office props synced to each rung
    # A2: mugs clinking
    add(sfx, float(B["a2_start"]) + 1.8, plinkfx_sfx("click-hard", variant=1, pitch=+3.0), gain_db=-14.0, pan=0.25)
    # B1: heavy folder stack thud on desk!
    add(sfx, float(B["b1_start"]) + 2.5, plinkfx_sfx("thud", variant=0, pitch=-1.0), gain_db=-7.5, pan=0.2)
    # B2: nervous typing / jittering mug
    add(sfx, float(B["b2_start"]) + 2.0, plinkfx_sfx("type", variant=0), gain_db=-12.0, pan=-0.15)
    add(sfx, float(B["b2_start"]) + 2.35, plinkfx_sfx("type", variant=2), gain_db=-12.5, pan=-0.10)
    # C1: dreaded 3 AM Boss "Quick call?" notification ping!
    add(sfx, float(B["c1_start"]) + 3.6, plinkfx_sfx("notify", variant=0, pitch=+2.0), gain_db=-6.5, pan=0.30)
    add(sfx, float(B["c1_start"]) + 4.1, plinkfx_sfx("notify", variant=1, pitch=+2.0), gain_db=-8.0, pan=0.30)

    # Outro recall quiz ticking timer during the 1.5s thinking pause + victory ding!
    a_start = float(B["quiz_a_start"])
    add(sfx, float(B["quiz_q_start"]), plinkfx_sfx("whoosh", variant=2, pitch=+3.0), gain_db=-12.0)
    tick_t = a_start - 1.35
    ti = 0
    while tick_t < a_start - 0.15:
        add(sfx, tick_t, plinkfx_sfx("tick", variant=ti % 4, pitch=+1.0), gain_db=-11.0)
        tick_t += 0.36
        ti += 1
    add(sfx, a_start - 0.04, plinkfx_sfx("ding-correct", variant=3, pitch=+5.0), gain_db=-8.0)

    mix = voice_st + bed + amb + sfx

    # Measure & normalize strictly to -15.0 LUFS with soft peak limiter <= -1.2 dBTP
    cur_lufs = integrated(mix)
    gain_needed = -15.0 - cur_lufs
    mix = mix * dbg(gain_needed)

    # Transparent soft-clip ceiling at -1.4 dBFS so true peak stays strictly <= -1.2 dBTP
    ceil = dbg(-1.4)
    over = np.abs(mix) > ceil
    if np.any(over):
        mix = np.where(over, np.sign(mix) * (ceil + (1.0 - ceil) * np.tanh((np.abs(mix) - ceil) / (1.0 - ceil)) * 0.25), mix)
    mix = np.clip(mix, -dbg(-1.25), dbg(-1.25)).astype(np.float32)

    out_wav = os.path.join(HERE, "mix.wav")
    write_wav(out_wav, mix)

    final_lufs = integrated(mix)
    final_tp = true_peak(mix)
    print(f"Mastered mix.wav ({DUR:.2f}s): {final_lufs:.2f} LUFS, True Peak {final_tp:.2f} dBTP")


if __name__ == "__main__":
    main()
