#!/usr/bin/env python3
"""
Masters the Retention Format v2 audio mix for `ep02-angry-zen-v2`
(Zen Garden Ironic Contrast + Word Picker + A1 -> C1 -> IRL):
  - Studio-processed English voiceover (`voice/voice.wav`)
  - 100% original procedural Japanese Yo-pentatonic koto/Rhodes lo-fi bed (88 BPM)
  - Soft stereo Zen garden trickling stream ambience + gentle bamboo shishi-odoshi clacks
  - Editorial Word Picker hook (`synth_word_picker_hook`) synced 1:1 to `TopicSlotHook` at 0.0s
  - Mid-video stakes pivot (`synth_tactile_stop` at `pivot_start`)
  - Escalating interactive prop SFX: train departure pop (A1), rain/delay ticks (A2),
    taxi splash (B1), lantern ignite + whistling Zen teapot steam burst (B2),
    red Boss email ping + rising astral rage swell (C1)
  - Crisp Zen calm snap-back (`synth_tactile_stop` + hollow bamboo clack at `tease_start`)
  - Golden Level 6 `IRL` crystalline reveal (`synth_unlock_chime` at `irl_start`)
  - Hard cut on the final word (0ms dead tail, zero quiz timer / subscribe CTA)
  - Mastered strictly to -15.0 LUFS, True Peak <= -1.2 dBTP, 48 kHz stereo (`audio/mix.wav`).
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
    ramp,
    read_wav,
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
RNG = np.random.default_rng(202622)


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
    freq = 1580.0 + 180.0 * np.minimum(1.0, t / 0.45)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    whistle = (0.35 * np.sin(phase) + 0.12 * np.sin(2.0 * phase)) * np.exp(-np.maximum(0.0, t - 0.45) * 3.0)
    y = (hiss * 0.55 + whistle * 0.45) * env
    return (y / max(1e-6, float(np.max(np.abs(y)))) * 0.85).astype(np.float32)


def synth_astral_rage_swell(dur_s: float) -> np.ndarray:
    """Warm dramatic low-end astral tension riser during C1 climax, cutting cleanly on tease_start."""
    dur_s = max(1.0, float(dur_s))
    n = ns(dur_s)
    t = np.arange(n, dtype=np.float32) / SR
    u = t / dur_s
    # Rising sub-drone + airy crimson shimmer
    f_sub = 55.0 + 28.0 * (u ** 1.8)
    ph = 2 * np.pi * np.cumsum(f_sub) / SR
    drone = 0.65 * np.sin(ph) + 0.25 * np.sin(2.0 * ph) * u
    shimmer_n = hp(lp(colored(n, RNG, 0.8).astype(np.float32), 2200, order=2), 450, order=2)
    env = (u ** 1.6) * np.minimum(1.0, t / 0.35)
    # Crisp 25ms cutoff at climax edge so Zen calm snaps back sharply
    fo = min(n // 4, ns(0.025))
    y = (drone * 0.72 + shimmer_n * 0.28) * env
    y[-fo:] *= ramp(fo)[::-1].astype(np.float32)
    y = hp(y, 35, order=2)
    return (y / max(1e-6, float(np.max(np.abs(y)))) * 0.75).astype(np.float32)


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

        chord_sig = np.zeros(seg_n, dtype=np.float32)
        for idx, f0 in enumerate(notes):
            det = 1.0 + (idx - 1.5) * 0.0011
            tone = (
                0.78 * np.sin(2 * np.pi * f0 * det * lt)
                + 0.14 * np.sin(2 * np.pi * f0 * 2.0 * lt) * np.exp(-lt * 1.6)
            )
            chord_sig += tone * env * 0.135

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

        pluck_beats = [0.5, 1.25, 2.5, 3.25]
        for pi, pb in enumerate(pluck_beats):
            mi = i0 + ns(pb * beat_s)
            mn = min(ns(0.42), N - mi)
            if mn > 0:
                mt = np.arange(mn, dtype=np.float32) / SR
                mf = koto_scale[(bar * 2 + pi * 2) % len(koto_scale)]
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

    # Gentle entry after Word Picker lock (1.85s) & exit whoosh (2.30s) + clean hard-cut micro fade at very end
    t_arr = np.arange(N, dtype=np.float32) / SR
    intro_env = np.clip((t_arr - 1.80) / 0.70, 0.26, 1.0)
    bed *= intro_env[None, :]

    # Brief micro-dip at pivot_start and tease_start so tactile stops punch cleanly
    for dip_t in (float(B["pivot_start"]), float(B["tease_start"])):
        d0 = max(0, ns(dip_t - 0.04))
        d1 = min(N, ns(dip_t + 0.26))
        if d1 > d0:
            u = np.linspace(0.0, 1.0, d1 - d0, dtype=np.float32)
            bed[:, d0:d1] *= (1.0 - 0.72 * np.sin(np.pi * u))[None, :]

    fo = min(ns(0.035), N // 12)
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
    tactile_stop = synth_tactile_stop(sr=SR, dur=0.22)
    unlock_chime = synth_unlock_chime(sr=SR, dur=0.55)
    picker_hook = synth_word_picker_hook(
        sr=SR,
        total_steps=14,
        spin_dur=1.55,
        wobble_dur=0.30,
        exit_start=2.30,
        exit_dur=0.25,
        overshoot=0.36,
        decel_power=2.4,
        wobble_decay=9.0,
        wobble_freq=2.5,
        seed=42,
    )

    # 1. Editorial Word Picker Hook (0.0s -> 2.55s, lock @ 1.85s) + serene bamboo clack into Zen room
    add(sfx, 0.0, picker_hook, gain_db=-2.0, pan=0.0)
    add(sfx, 2.48, clack, gain_db=-12.5, pan=0.34)

    # 2. Escalating level-up chimes for A1 -> A2 -> B1 -> B2 -> C1
    level_pitches = [("a1", -2.0), ("a2", 0.0), ("b1", +2.0), ("b2", +4.0), ("c1", +7.0)]
    for idx, (k, semi) in enumerate(level_pitches):
        t_start = float(B[f"{k}_start"])
        add(sfx, max(0.0, t_start - 0.05), plinkfx_sfx("whoosh", variant=idx % 4, pitch=semi * 0.3), gain_db=-13.5)
        add(sfx, t_start + 0.02, plinkfx_sfx("ding-correct", variant=idx % 4, pitch=semi), gain_db=-12.0)

    # 3. Interactive Zen & comic prop SFX
    # A1 ("missed your train"): transit board pop
    add(sfx, float(B["a1_start"]) + 1.25, plinkfx_sfx("pop", variant=0, pitch=+1.0), gain_db=-12.5, pan=-0.26)
    # A2 ("delayed 20 minutes in the rain"): delay pop + raindrop tick + bamboo clack
    add(sfx, float(B["a2_start"]) + 1.55, plinkfx_sfx("pop", variant=1, pitch=-1.0), gain_db=-12.0, pan=-0.24)
    add(sfx, float(B["a2_start"]) + 3.00, clack, gain_db=-14.5, pan=0.36)
    # B1 ("furious" + taxi splash): whoosh + water bubble splash!
    b1_splash = float(B.get("b1_splash_t", float(B["b1_start"]) + 4.5))
    add(sfx, max(0.0, b1_splash - 0.16), plinkfx_sfx("whoosh", variant=1, pitch=+4.0), gain_db=-10.0, pan=-0.25)
    add(sfx, b1_splash, plinkfx_sfx("bubble", variant=0, pitch=+1.0), gain_db=-9.0, pan=-0.22)

    # 4. Mid-Video Stakes Pivot (~29-35s): tactile micro-stop + subtle IRL lock tease glint!
    pivot_t = float(B["pivot_start"])
    add(sfx, max(0.0, pivot_t - 0.04), tactile_stop, gain_db=-7.5, pan=0.0)
    if "pivot_irl_tease_t" in B:
        add(sfx, float(B["pivot_irl_tease_t"]), plinkfx_sfx("gem", variant=0, pitch=+2.0), gain_db=-14.0, pan=+0.22)

    # B2 ("fuming" + boiling kettle): lantern ignite + whistling Zen teapot steam burst!
    b2_steam = float(B.get("b2_steam_t", float(B["b2_start"]) + 6.0))
    add(sfx, float(B["b2_start"]) + 0.35, plinkfx_sfx("ignite", variant=0, pitch=-1.0), gain_db=-12.5, pan=0.35)
    add(sfx, max(float(B["b2_start"]) + 0.8, b2_steam - 0.45), steam, gain_db=-11.0, pan=-0.24)

    # C1 ("beside myself" + "Great job, Dave!"): sharp red phone ping + rising astral rage swell!
    c1_ping = float(B.get("c1_ping_t", float(B["c1_start"]) + 4.0))
    tease_t = float(B["tease_start"])
    add(sfx, max(0.0, c1_ping - 0.10), plinkfx_sfx("notify", variant=0, pitch=+2.0), gain_db=-6.5, pan=0.30)
    add(sfx, c1_ping + 0.40, plinkfx_sfx("notify", variant=1, pitch=+2.0), gain_db=-8.5, pan=0.30)
    swell_dur = max(1.2, tease_t - (c1_ping + 0.25))
    add(sfx, c1_ping + 0.25, synth_astral_rage_swell(swell_dur), gain_db=-11.5, pan=0.0)

    # 5. Redacted Tease (`tease_start`): tactile stop + crisp Zen calm snap-back bamboo clack!
    add(sfx, max(0.0, tease_t - 0.03), tactile_stop, gain_db=-7.0, pan=0.0)
    add(sfx, tease_t + 0.16, clack, gain_db=-10.5, pan=0.30)

    # 6. Golden Level 6 `IRL` Reveal (`irl_start`): crystalline unlock chord!
    irl_t = float(B["irl_start"])
    add(sfx, max(0.0, irl_t - 0.02), unlock_chime, gain_db=-6.5, pan=0.0)

    mix = voice_st + bed + amb + sfx

    # Clean 12ms anti-click micro-fade at hard-cut end (0ms dead air)
    end_fade = min(N // 20, ns(0.012))
    mix[:, -end_fade:] *= ramp(end_fade)[::-1].astype(np.float32)[None, :]

    # Normalize strictly to -15.0 LUFS, true peak <= -1.2 dBTP
    cur_lufs = integrated(mix)
    mix = mix * dbg(-15.0 - cur_lufs)

    ceil = dbg(-1.4)
    over = np.abs(mix) > ceil
    if np.any(over):
        mix = np.where(
            over,
            np.sign(mix) * (ceil + (1.0 - ceil) * np.tanh((np.abs(mix) - ceil) / (1.0 - ceil)) * 0.25),
            mix,
        )
    mix = np.clip(mix, -dbg(-1.25), dbg(-1.25)).astype(np.float32)

    out_wav = os.path.join(HERE, "mix.wav")
    write_wav(out_wav, mix)

    final_lufs = integrated(mix)
    final_tp = true_peak(mix)
    print(f"Mastered Retention v2 Zen garden mix.wav ({DUR:.3f}s): {final_lufs:.2f} LUFS, True Peak {final_tp:.2f} dBTP")


if __name__ == "__main__":
    main()
