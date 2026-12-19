#!/usr/bin/env python3
"""
Masters the final English episode mix for ep03-happy-rain (Rainy Noir Bus Stop Contrast):
  - Studio-processed English voiceover (`voice/voice.wav`)
  - 100% original procedural rainy-city lo-fi jazz Rhodes & vibraphone bed (84 BPM)
  - Soft stereo rain-on-shelter ambience + delicate glass-roof raindrop plinks
  - Beat-synced `plinkfx` & synthesized SFX: $20 bill sparkle (A1), free coffee clink (A2),
    vacation stamp thump (B1), inbox offer chime + sparkle burst (B2), airport first-class
    boarding chime + starry shimmer (C1), recall-quiz timer, and Follow/Like CTA chimes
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
RNG = np.random.default_rng(20263)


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


def synth_airport_chime() -> np.ndarray:
    """Warm 3-note airport boarding-gate chime (G4 -> B4 -> D5) for C1 first-class upgrade!"""
    dur = 1.45
    n = ns(dur)
    y = np.zeros(n, dtype=np.float32)
    notes = [(0.00, 392.00), (0.24, 493.88), (0.48, 587.33)]
    for t_off, freq in notes:
        i0 = ns(t_off)
        ln = n - i0
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.minimum(1.0, t / 0.012) * np.exp(-t * 3.4)
        tone = (
            0.70 * np.sin(2 * np.pi * freq * t)
            + 0.22 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 5.0)
            + 0.08 * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 8.0)
        )
        y[i0:] += tone * env * 0.45
    return (y / max(1e-6, float(np.max(np.abs(y)))) * 0.85).astype(np.float32)


def synth_stamp_thump() -> np.ndarray:
    """Crisp rubber-stamp 'VACATION APPROVED' thump for B1."""
    n = ns(0.24)
    t = np.arange(n, dtype=np.float32) / SR
    body = np.sin(2 * np.pi * (145.0 * np.exp(-t * 14.0) + 52.0) * t) * np.exp(-t * 24.0)
    click = lp(RNG.standard_normal(n).astype(np.float32), 2400) * np.exp(-t * 65.0) * 0.42
    y = (body * 0.78 + click) * np.minimum(1.0, t / 0.002)
    return (y / max(1e-6, float(np.max(np.abs(y)))) * 0.85).astype(np.float32)


def build_rain_ambience() -> np.ndarray:
    """Soft stereo city rain on glass bus-shelter roof + subtle rhythmic puddle drips."""
    t = np.arange(N, dtype=np.float32) / SR
    n_l = colored(N, RNG, 0.65).astype(np.float32)
    n_r = colored(N, RNG, 0.65).astype(np.float32)

    # Gentle natural gust swells
    swell_l = 0.78 + 0.22 * np.sin(2 * np.pi * t / 6.8 + 0.3)
    swell_r = 0.78 + 0.22 * np.sin(2 * np.pi * t / 6.8 - 0.7)

    # Rain curtain band-limited cleanly so it never competes with speech sibilance
    r_l = hp(lp(n_l * swell_l, 2900, order=2), 340, order=2)
    r_r = hp(lp(n_r * swell_r, 2900, order=2), 340, order=2)

    # Soft distant rumble (rain on city rooftops)
    low_l = lp(colored(N, RNG, 1.4).astype(np.float32), 180, order=2) * 0.22
    low_r = lp(colored(N, RNG, 1.4).astype(np.float32), 180, order=2) * 0.22

    amb = np.vstack([r_l + low_l, r_r + low_r])

    # Delicate sparse water-droplet plips in the stereo field
    drop_t = 0.75
    while drop_t < DUR - 0.5:
        dn = ns(0.065)
        dt = np.arange(dn, dtype=np.float32) / SR
        f0 = float(RNG.uniform(760.0, 1480.0))
        f_sweep = f0 * (1.0 + 0.32 * (dt / 0.065))
        ph = 2 * np.pi * np.cumsum(f_sweep) / SR
        drop = np.sin(ph) * np.minimum(1.0, dt / 0.003) * np.exp(-dt * 48.0) * 0.14
        pan = float(RNG.uniform(-0.75, 0.75))
        add(amb, drop_t, drop.astype(np.float32), gain_db=-12.0, pan=pan)
        drop_t += float(RNG.uniform(0.65, 1.65))

    rms = float(np.sqrt(np.mean(amb ** 2)) + 1e-9)
    return (amb * (0.0115 / rms)).astype(np.float32)


def build_rain_jazz_bed() -> np.ndarray:
    """
    100% original rainy-noir lo-fi jazz Rhodes & vibraphone bed (84 BPM).
    Warm bittersweet rainy-city chords: Fmaj9 -> Em7 -> Dm9 -> Cmaj9.
    """
    bpm = 84.0
    beat_s = 60.0 / bpm
    bar_s = beat_s * 4.0

    chords = [
        [174.61, 220.00, 261.63, 329.63, 392.00],  # Fmaj9
        [164.81, 196.00, 246.94, 293.66, 392.00],  # Em7
        [146.83, 174.61, 220.00, 261.63, 329.63],  # Dm9
        [130.81, 196.00, 246.94, 293.66, 329.63],  # Cmaj9
    ]
    vibe_scale = [392.00, 440.00, 493.88, 523.25, 587.33, 659.25, 783.99]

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
        env = np.minimum(1.0, lt / 0.08) * np.exp(-lt * 0.40)
        notes = chords[bar % len(chords)]

        # Warm electric Rhodes piano pad with soft bell tine attack
        chord_sig = np.zeros(seg_n, dtype=np.float32)
        for idx, f0 in enumerate(notes):
            det = 1.0 + (idx - 2.0) * 0.0012
            tone = (
                0.76 * np.sin(2 * np.pi * f0 * det * lt)
                + 0.16 * np.sin(2 * np.pi * f0 * 2.0 * lt) * np.exp(-lt * 1.9)
                + 0.05 * np.sin(2 * np.pi * f0 * 3.0 * lt) * np.exp(-lt * 4.5)
            )
            chord_sig += tone * env * 0.115

        # Mellow walking upright bass pulse on beats 1 & 3
        bass_f = notes[0] * 0.5
        for sub_b in (0.0, 2.0):
            bi = i0 + ns(sub_b * beat_s)
            bn = min(ns(0.60), N - bi)
            if bn > 0:
                bt = np.arange(bn, dtype=np.float32) / SR
                b_env = np.minimum(1.0, bt / 0.020) * np.exp(-bt * 3.8)
                bf = bass_f if sub_b == 0.0 else bass_f * 1.122
                b_sig = (
                    0.85 * np.sin(2 * np.pi * bf * bt)
                    + 0.15 * np.sin(2 * np.pi * bf * 2.0 * bt) * np.exp(-bt * 6.0)
                ) * b_env * 0.19
                bed_l[bi : bi + bn] += b_sig
                bed_r[bi : bi + bn] += b_sig

        # Shimmering vibraphone jazz raindrop notes
        vibe_beats = [0.5, 1.5, 2.75, 3.5]
        for vi, vb in enumerate(vibe_beats):
            mi = i0 + ns(vb * beat_s)
            mn = min(ns(0.65), N - mi)
            if mn > 0:
                mt = np.arange(mn, dtype=np.float32) / SR
                mf = vibe_scale[(bar * 3 + vi * 2) % len(vibe_scale)]
                trem = 0.88 + 0.12 * np.sin(2 * np.pi * 5.2 * mt)
                m_env = np.minimum(1.0, mt / 0.005) * np.exp(-mt * 4.4) * trem
                m_sig = (
                    0.78 * np.sin(2 * np.pi * mf * mt)
                    + 0.18 * np.sin(2 * np.pi * mf * 4.0 * mt) * np.exp(-mt * 14.0)
                ) * m_env * 0.078
                pan_l = 0.80 if vi % 2 == 0 else 1.20
                pan_r = 1.20 if vi % 2 == 0 else 0.80
                bed_l[mi : mi + mn] += m_sig * pan_l
                bed_r[mi : mi + mn] += m_sig * pan_r

        bed_l[i0 : i0 + seg_n] += chord_sig * 0.96
        bed_r[i0 : i0 + seg_n] += chord_sig * 1.04

    bed = np.vstack([bed_l, bed_r])
    bed = lp(bed, 3600, order=2)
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

    bed = build_rain_jazz_bed() * duck_gain[None, :]
    amb = build_rain_ambience() * (1.0 - 0.28 * speech_mask)[None, :]

    sfx = np.zeros((2, N), dtype=np.float32)
    stamp = synth_stamp_thump()
    boarding = synth_airport_chime()

    # Hook slash + moody rainy reveal shimmer
    add(sfx, 0.30, plinkfx_sfx("whoosh", variant=0, pitch=+2.0), gain_db=-10.5)
    add(sfx, 0.45, plinkfx_sfx("buzzer-wrong", variant=0, pitch=+1.0), gain_db=-16.5)
    hook_zoom = float(B.get("hook_zoom_start", 1.90))
    add(sfx, hook_zoom + 0.20, plinkfx_sfx("whoosh", variant=2, pitch=-1.0), gain_db=-13.0)
    add(sfx, hook_zoom + 0.85, plinkfx_sfx("gem", variant=1, pitch=+2.0), gain_db=-14.0, pan=-0.25)

    # Escalating level-up chimes for A1 -> A2 -> B1 -> B2 -> C1
    level_pitches = [("a1", -2.0), ("a2", 0.0), ("b1", +2.0), ("b2", +4.0), ("c1", +7.0)]
    for idx, (k, semi) in enumerate(level_pitches):
        t_start = float(B[f"{k}_start"])
        add(sfx, max(0.0, t_start - 0.06), plinkfx_sfx("whoosh", variant=idx % 4, pitch=semi * 0.3), gain_db=-13.0)
        add(sfx, t_start + 0.02, plinkfx_sfx("ding-correct", variant=idx % 4, pitch=semi), gain_db=-11.5)

    # Beat-synced joyful prop SFX
    # A1 ($20 bill found): crisp bill pop + sparkle
    a1_bill = float(B.get("a1_bill_t", float(B["a1_start"]) + 2.8))
    add(sfx, a1_bill - 0.08, plinkfx_sfx("pop", variant=0, pitch=+2.0), gain_db=-11.0, pan=-0.28)
    add(sfx, a1_bill + 0.12, plinkfx_sfx("gem", variant=0, pitch=+4.0), gain_db=-12.5, pan=-0.28)

    # A2 (free coffee): cozy cup pop + warm chime
    a2_free = float(B.get("a2_free_t", float(B["a2_start"]) + 4.4))
    add(sfx, a2_free - 0.10, plinkfx_sfx("pop", variant=2, pitch=+1.0), gain_db=-11.5, pan=-0.26)
    add(sfx, a2_free + 0.06, plinkfx_sfx("gem", variant=1, pitch=+5.0), gain_db=-11.5, pan=-0.26)

    # B1 (vacation approved): crisp rubber stamp thump + excited sparkle!
    b1_app = float(B.get("b1_approve_t", float(B["b1_start"]) + 3.0))
    add(sfx, b1_app - 0.04, stamp, gain_db=-9.0, pan=-0.25)
    add(sfx, b1_app + 0.14, plinkfx_sfx("ding-correct", variant=1, pitch=+4.0), gain_db=-10.5, pan=-0.25)

    # B2 (dream job offer): inbox notify chime + celebratory sparkle burst!
    b2_off = float(B.get("b2_offer_t", float(B["b2_start"]) + 3.8))
    add(sfx, b2_off - 0.12, plinkfx_sfx("notify", variant=0, pitch=+4.0), gain_db=-8.0, pan=-0.22)
    add(sfx, b2_off + 0.18, plinkfx_sfx("gem", variant=2, pitch=+6.0), gain_db=-9.5, pan=+0.22)
    add(sfx, b2_off + 0.36, plinkfx_sfx("gem", variant=3, pitch=+9.0), gain_db=-10.5, pan=-0.22)

    # C1 (first-class upgrade + golden crescent moon rising!): warm airport boarding chime + starry shimmer!
    c1_up = float(B.get("c1_upgrade_t", float(B["c1_start"]) + 4.2))
    add(sfx, max(0.0, c1_up - 0.18), boarding, gain_db=-8.5, pan=+0.18)
    add(sfx, c1_up + 0.55, plinkfx_sfx("gem", variant=3, pitch=+8.0), gain_db=-9.5, pan=-0.18)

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
    add(sfx, a_start + 0.12, plinkfx_sfx("gem", variant=2, pitch=+7.0), gain_db=-10.5, pan=0.25)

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
    print(f"Mastered rainy-noir mix.wav ({DUR:.2f}s): {final_lufs:.2f} LUFS, True Peak {final_tp:.2f} dBTP")


if __name__ == "__main__":
    main()
