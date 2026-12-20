# Own small DSP kit for "The Bridge That Fell for a Song" soundtrack (numpy + scipy only, no third-party audio code):
# filters, noise colours, envelopes, STFT spectral shaping, modal / additive helpers, stereo placement,
# synthetic reverb impulse responses, BS.1770-4 loudness (integrated / momentary / short-term / LRA), true peak,
# 16/24-bit WAV read/write.
import hashlib
import json
import os
import subprocess
import wave
import numpy as np
from scipy import signal

SR = 48000
TAU = 2 * np.pi


def ns(t):
    return int(round(t * SR))


def tt(dur):
    return np.arange(ns(dur)) / SR


def dbg(db):
    return 10.0 ** (db / 20.0)


def rng(seed):
    return np.random.default_rng(seed)


# ---------------------------------------------------------------- filters
def _sos(kind, f, order):
    return signal.butter(order, f, btype=kind, fs=SR, output="sos")


def lp(x, f, order=2):
    return signal.sosfilt(_sos("lowpass", min(f, SR * 0.45), order), x, axis=-1)


def hp(x, f, order=2):
    return signal.sosfilt(_sos("highpass", f, order), x, axis=-1)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(_sos("bandpass", [lo, min(hi, SR * 0.45)], order), x, axis=-1)


def biquad(kind, f0, q=0.707, gain_db=0.0):
    A = 10 ** (gain_db / 40)
    w = TAU * f0 / SR
    cw, sw = np.cos(w), np.sin(w)
    al = sw / (2 * q)
    if kind == "peak":
        b = [1 + al * A, -2 * cw, 1 - al * A]
        a = [1 + al / A, -2 * cw, 1 - al / A]
    elif kind == "bpf":
        b = [al, 0.0, -al]
        a = [1 + al, -2 * cw, 1 - al]
    elif kind == "lowshelf":
        sa = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * cw + sa), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sa)]
        a = [(A + 1) + (A - 1) * cw + sa, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sa]
    elif kind == "highshelf":
        sa = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * cw + sa), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sa)]
        a = [(A + 1) - (A - 1) * cw + sa, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sa]
    else:
        raise ValueError(kind)
    a = np.array(a, float)
    return np.array(b, float) / a[0], a / a[0]


def peq(x, f0, gain_db, q=1.0):
    b, a = biquad("peak", f0, q, gain_db)
    return signal.lfilter(b, a, x, axis=-1)


def shelf(x, f0, gain_db, kind="high", q=0.707):
    b, a = biquad("highshelf" if kind == "high" else "lowshelf", f0, q, gain_db)
    return signal.lfilter(b, a, x, axis=-1)


def reson(x, f0, q):
    b, a = biquad("bpf", f0, q)
    return signal.lfilter(b, a, x, axis=-1)


def resbank(x, modes):
    """parallel resonators: modes = [(freq, q, gain)]"""
    y = np.zeros_like(x)
    for f, q, g in modes:
        if f < SR * 0.45:
            y += g * reson(x, f, q)
    return y


# ---------------------------------------------------------------- noise
def colored(n, r, slope=0.0, lo=20.0):
    """noise with power spectrum ~ f^-slope (0 white, 1 pink, 2 brown), unit std"""
    X = np.fft.rfft(r.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    f = np.maximum(f, lo)
    X *= f ** (-slope / 2)
    x = np.fft.irfft(X, n)
    return x / (np.std(x) + 1e-12)


def smooth_noise(n, r, rate_hz, ctrl=200):
    """slow random curve in [-1, 1]-ish (low-passed control noise), e.g. for gusts or pitch drift"""
    m = max(4, int(n / SR * ctrl) + 4)
    c = r.standard_normal(m)
    c = signal.sosfiltfilt(signal.butter(2, min(rate_hz / (ctrl / 2), 0.99), output="sos"), c)
    c /= np.max(np.abs(c)) + 1e-12
    return np.interp(np.arange(n) / SR * ctrl, np.arange(m), c)


# ---------------------------------------------------------------- envelopes / shaping
def ramp(n, kind="cos"):
    u = np.linspace(0, 1, max(n, 1))
    return 0.5 - 0.5 * np.cos(np.pi * u) if kind == "cos" else u


def fades(x, fin=0.003, fout=0.01):
    x = np.array(x, dtype=float, copy=True)
    a, b = ns(fin), ns(fout)
    n = x.shape[-1]
    if a > 0:
        x[..., : min(a, n)] *= ramp(a)[: min(a, n)]
    if b > 0:
        x[..., max(0, n - b):] *= ramp(b)[::-1][-min(b, n):]
    return x


def curve(n, pts, t0=0.0):
    """piecewise-linear automation sampled per audio sample: pts = [(time_s, value)] relative to t0"""
    xs = np.array([p[0] for p in pts], float)
    ys = np.array([p[1] for p in pts], float)
    return np.interp(t0 + np.arange(n) / SR, xs, ys)


def shape(x, gain, nper=1024, hop=256):
    """time-varying spectral gain via STFT; gain(times[F], freqs[B]) -> (B, F) magnitude multipliers"""
    n = len(x)
    f, t, Z = signal.stft(x, fs=SR, window="hann", nperseg=nper, noverlap=nper - hop, boundary="zeros", padded=True)
    G = gain(t, f)
    _, y = signal.istft(Z * G, fs=SR, window="hann", nperseg=nper, noverlap=nper - hop, boundary=True)
    y = y[:n]
    if len(y) < n:
        y = np.pad(y, (0, n - len(y)))
    return y


def phase(f):
    """instantaneous frequency (Hz per sample) -> phase (rad)"""
    return TAU * np.cumsum(f) / SR


def modal(dur, modes, r=None, glide=0.0, glide_tau=0.02):
    """sum of exponentially decaying sines: modes = [(freq, amp, tau)]; optional common pitch glide (fraction)"""
    t = tt(dur)
    y = np.zeros_like(t)
    g = 1 + glide * np.exp(-t / glide_tau) if glide else None
    for m in modes:
        f, a, tau = m[0], m[1], m[2]
        if f >= SR * 0.45:
            continue
        ph0 = r.uniform(0, TAU) if r is not None else 0.0
        if g is None:
            y += a * np.exp(-t / tau) * np.sin(TAU * f * t + ph0)
        else:
            y += a * np.exp(-t / tau) * np.sin(phase(f * g) + ph0)
    return y


def impulse_train(times, dur, amps=None):
    x = np.zeros(ns(dur) + 1)
    for i, tm in enumerate(times):
        k = ns(tm)
        if 0 <= k < len(x):
            x[k] += 1.0 if amps is None else amps[i]
    return x


# ---------------------------------------------------------------- stereo
def pan(x, p=0.0):
    """constant-power pan of a mono signal; centre gives L = R = x"""
    th = (float(np.clip(p, -1, 1)) + 1) * np.pi / 4
    return np.stack([x * np.cos(th), x * np.sin(th)]) * np.sqrt(2)


def st(x):
    x = np.asarray(x, float)
    if x.ndim == 1:
        return np.stack([x, x])
    return np.concatenate([x, x]) if x.shape[0] == 1 else x


def place(buf, x, t, gain=1.0):
    """add x (mono or stereo) into buf (2, N) starting at time t (s)"""
    x = st(x)
    i = ns(t)
    a, b = max(0, i), min(buf.shape[1], i + x.shape[1])
    if b > a:
        buf[:, a:b] += gain * x[:, a - i: b - i]


def widen(x, r, ms=11.0, amount=0.5):
    """decorrelate a mono sound into stereo (short complementary delays), keeps the centre image"""
    d = ns(ms / 1000)
    y = np.pad(x, (0, d))
    dl = np.pad(x, (d, 0))
    L = y + amount * 0.5 * dl
    R = y - amount * 0.5 * dl
    return np.stack([L, R])[:, : len(x)] / (1 + 0.25 * amount)


# ---------------------------------------------------------------- reverb
def make_ir(rt60, seed, length=None, pre=0.012, hf=1.0, early=(), density_lp=None):
    """stereo IR: decorrelated decaying noise, highs decay faster (hf), optional early reflections [(t, gain, pan)]"""
    r = rng(seed)
    n = ns(length or rt60 * 1.25)
    t = np.arange(n) / SR
    ir = np.zeros((2, n))
    for ch in range(2):
        z = r.standard_normal(n) * np.exp(-6.91 * t / rt60)
        z = shape(z, lambda T, F: np.exp(-6.91 * np.maximum(T[None, :], 0) / rt60 * hf * (F[:, None] / 5000.0) ** 1.2), 512, 128)
        z *= ramp(min(n, ns(0.02)))[np.minimum(np.arange(n), ns(0.02) - 1)]
        ir[ch] = z
    if density_lp:
        ir = lp(ir, density_lp, 1)
    for et, eg, ep in early:
        k = ns(et)
        if k < n:
            spike = np.zeros(n)
            spike[k] = 1.0
            spike = lp(spike, 6000, 1)
            ir += eg * pan(spike, ep) * np.sqrt(np.mean(ir ** 2) * 2000)
    ir /= np.sqrt(np.sum(ir ** 2) / 2)
    return np.concatenate([np.zeros((2, ns(pre))), ir], axis=1)


def convolve_st(x, ir):
    """x mono (n) or stereo (2, n) send -> stereo wet (2, n) (tail cropped)"""
    n = x.shape[-1]
    if x.ndim == 1:
        return np.stack([signal.fftconvolve(x, ir[c])[:n] for c in range(2)])
    return np.stack([signal.fftconvolve(x[c], ir[c])[:n] for c in range(2)])


# ---------------------------------------------------------------- loudness (ITU-R BS.1770-4 / EBU R128)
_KB1 = np.array([1.53512485958697, -2.69169618940638, 1.19839281085285])
_KA1 = np.array([1.0, -1.69065929318241, 0.73248077421585])
_KB2 = np.array([1.0, -2.0, 1.0])
_KA2 = np.array([1.0, -1.99004745483398, 0.99007225036621])


def kfilt(x):
    return signal.lfilter(_KB2, _KA2, signal.lfilter(_KB1, _KA1, x, axis=-1), axis=-1)


def _blocks(x, win, hop):
    x = st(x)
    z2 = kfilt(x) ** 2
    c = np.concatenate([np.zeros((2, 1)), np.cumsum(z2, axis=-1)], axis=-1)
    w, h = ns(win), ns(hop)
    if x.shape[1] < w:
        z = (c[:, -1] / w).sum()
        return np.array([-0.691 + 10 * np.log10(z + 1e-30)]), np.array([z])
    s = np.arange(0, x.shape[1] - w + 1, h)
    z = ((c[:, s + w] - c[:, s]) / w).sum(0)
    return -0.691 + 10 * np.log10(z + 1e-30), z


def integrated(x):
    L, z = _blocks(x, 0.4, 0.1)
    keep = L > -70
    if not keep.any():
        return -np.inf
    rel = -0.691 + 10 * np.log10(z[keep].mean()) - 10
    k2 = keep & (L > rel)
    return -0.691 + 10 * np.log10(z[k2].mean())


def momentary(x, hop=0.01):
    return _blocks(x, 0.4, hop)[0]


def momentary_max(x):
    return float(momentary(x).max())


def short_term(x, hop=0.1):
    return _blocks(x, 3.0, hop)[0]


def lra(x):
    L, z = _blocks(x, 3.0, 0.1)
    keep = L > -70
    if keep.sum() < 2:
        return 0.0
    rel = -0.691 + 10 * np.log10(z[keep].mean()) - 20
    v = L[keep & (L > rel)]
    return float(np.percentile(v, 95) - np.percentile(v, 10))


def true_peak(x):
    up = signal.resample_poly(st(x), 4, 1, axis=-1)
    return 20 * np.log10(np.abs(up).max() + 1e-30)


def norm_to(x, target_lufs, mode="momentary"):
    """scale x so its max momentary (events) or integrated (beds) loudness hits target"""
    cur = momentary_max(x) if mode == "momentary" else integrated(x)
    if not np.isfinite(cur):
        return x
    return x * dbg(target_lufs - cur)


# ---------------------------------------------------------------- wav io
def read_wav(path):
    with wave.open(path, "rb") as w:
        n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()
        raw = w.readframes(n)
    if sw == 2:
        x = np.frombuffer(raw, "<i2").astype(np.float64) / 32768.0
    elif sw == 3:
        b = np.frombuffer(raw, np.uint8).reshape(-1, 3).astype(np.int32)
        v = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        x = np.where(v >= 1 << 23, v - (1 << 24), v).astype(np.float64) / float(1 << 23)
    elif sw == 4:
        x = np.frombuffer(raw, "<i4").astype(np.float64) / float(1 << 31)
    else:
        raise ValueError(sw)
    return x.reshape(-1, ch).T, sr


def write_wav(path, x, bits=24):
    x = st(x)
    ch, n = x.shape
    if bits == 24:
        q = np.clip(np.round(x.T * 8388607.0), -8388608, 8388607).astype("<i4")
        data = np.ascontiguousarray(q).view(np.uint8).reshape(n, ch, 4)[:, :, :3].tobytes()
        sw = 3
    else:
        q = np.clip(np.round(x.T * 32767.0), -32768, 32767).astype("<i2")
        data = q.tobytes()
        sw = 2
    with wave.open(path, "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(sw)
        w.setframerate(SR)
        w.writeframes(data)


# ---------------------------------------------------------------- plinkfx CC0 SFX bridge
_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_PLINKFX_BIN = os.path.join(_REPO_ROOT, "node_modules", ".bin", "plinkfx")
_PLINKFX_CACHE = os.path.join(_REPO_ROOT, ".cache", "plinkfx")


def plinkfx_sfx(sound, variant=0, pitch=0.0, gain_db=0.0, png_path=None):
    """
    Renders a 100% CC0 procedural SFX via local `plinkfx` at 48 kHz (cached in `.cache/plinkfx/`).
      - `sound`: catalogue name (e.g. 'horror-sting', 'step-stone', 'door-heavy', 'radar-ping'),
                 path to a .json recipe, or an inline recipe dict.
      - `variant`: 0..3 built-in take index so repeated sounds never loop mechanically.
      - `pitch`: optional semitone shift (e.g. -3.0 darker, +2.0 brighter) via polyphase/FFT resample.
      - `gain_db`: optional linear dB gain scaling.
      - `png_path`: optional path to also render plinkfx's waveform + log-spectrogram PNG.
    Returns a 1D float64 mono array at `SR` (48 kHz).
    """
    if not os.path.exists(_PLINKFX_BIN):
        raise RuntimeError("plinkfx is not installed. Run `npm i -D plinkfx` in repo root.")

    os.makedirs(_PLINKFX_CACHE, exist_ok=True)
    if isinstance(sound, dict):
        spec_arg = json.dumps(sound, sort_keys=True, separators=(",", ":"))
        key_src = f"json:{spec_arg}:v{variant}:sr{SR}"
    else:
        spec_arg = str(sound)
        if os.path.isfile(spec_arg):
            with open(spec_arg, "rb") as f:
                key_src = f"file:{hashlib.sha1(f.read()).hexdigest()}:v{variant}:sr{SR}"
        else:
            key_src = f"cat:{spec_arg}:v{variant}:sr{SR}"

    h = hashlib.sha1(key_src.encode("utf-8")).hexdigest()[:16]
    wav_path = os.path.join(_PLINKFX_CACHE, f"{h}.wav")

    if not os.path.exists(wav_path) or png_path is not None:
        cmd = [_PLINKFX_BIN, "render", spec_arg, "-o", wav_path, "--rate", str(SR), "--variant", str(int(variant) % 4)]
        if png_path is not None:
            os.makedirs(os.path.dirname(os.path.abspath(png_path)), exist_ok=True)
            cmd += ["--png", png_path]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)

    data, sr = read_wav(wav_path)
    y = data[0] if data.ndim == 2 else data
    if sr != SR:
        y = signal.resample_poly(y, SR, sr)
    if abs(pitch) > 1e-4:
        ratio = 2.0 ** (pitch / 12.0)
        new_len = max(16, int(round(len(y) / ratio)))
        y = signal.resample(y, new_len)
    if abs(gain_db) > 1e-4:
        y = y * dbg(gain_db)
    return np.asarray(y, dtype=np.float64)


def plinkfx_measure(target):
    """Returns parsed JSON acoustic telemetry (LUFS, true peak, centroid, DC) from `plinkfx measure`."""
    res = subprocess.run([_PLINKFX_BIN, "measure", str(target), "--json"], check=True, capture_output=True, text=True)
    return json.loads(res.stdout)


def plinkfx_check(target, cat=None):
    """Runs `plinkfx check --json` (clicks, cut tails, DC, clipping, loudness) on a WAV or recipe."""
    cmd = [_PLINKFX_BIN, "check", str(target), "--json"]
    if cat:
        cmd += ["--cat", cat]
    res = subprocess.run(cmd, capture_output=True, text=True)
    try:
        return json.loads(res.stdout)
    except Exception:
        return {"exit_code": res.returncode, "stdout": res.stdout, "stderr": res.stderr}


# ---------------------------------------------------------------- Retention v2 editorial SFX
def eval_reel_pos(
    t,
    total_steps=14,
    spin_dur=1.55,
    wobble_dur=0.30,
    overshoot=0.36,
    decel_power=2.4,
    wobble_decay=9.0,
    wobble_freq=2.5,
):
    """
    Exact closed-form vertical word-picker reel position matching `config/topicReel.ts`:
      - t <= 0: 0.0
      - t < spin_dur: (total_steps + overshoot) * (1 - (1 - u)^decel_power)
      - t < spin_dur + wobble_dur: total_steps + overshoot * exp(-wobble_decay * u) * cos(wobble_freq * pi * u)
      - t >= spin_dur + wobble_dur: float(total_steps)
    """
    t = float(t)
    if t <= 0.0:
        return 0.0
    if t < spin_dur:
        u = t / spin_dur
        return float((total_steps + overshoot) * (1.0 - (1.0 - u) ** decel_power))
    if t < spin_dur + wobble_dur:
        u = (t - spin_dur) / wobble_dur
        return float(total_steps + overshoot * np.exp(-wobble_decay * u) * np.cos(wobble_freq * np.pi * u))
    return float(total_steps)


def detect_reel_crossings(
    total_steps=14,
    spin_dur=1.55,
    wobble_dur=0.30,
    overshoot=0.36,
    decel_power=2.4,
    wobble_decay=9.0,
    wobble_freq=2.5,
    ctrl_hz=1000,
):
    """
    Sample `eval_reel_pos` at `ctrl_hz` (1 kHz default) and return a list of
    `(time_sec, direction)` tuples for every integer slot crossing
    `floor(pos[k]) != floor(pos[k-1])`, where `direction` is `+1` (forward)
    or `-1` (reverse detent during near-miss wobble).
    """
    end_t = float(spin_dur) + float(wobble_dur)
    n_pts = max(2, int(np.ceil(end_t * ctrl_hz)) + 1)
    prev_slot = int(np.floor(eval_reel_pos(
        0.0,
        total_steps=total_steps,
        spin_dur=spin_dur,
        wobble_dur=wobble_dur,
        overshoot=overshoot,
        decel_power=decel_power,
        wobble_decay=wobble_decay,
        wobble_freq=wobble_freq,
    )))
    crossings = []
    for k in range(1, n_pts):
        tk = k / float(ctrl_hz)
        pos = eval_reel_pos(
            tk,
            total_steps=total_steps,
            spin_dur=spin_dur,
            wobble_dur=wobble_dur,
            overshoot=overshoot,
            decel_power=decel_power,
            wobble_decay=wobble_decay,
            wobble_freq=wobble_freq,
        )
        slot = int(np.floor(pos))
        if slot != prev_slot:
            crossings.append((tk, 1 if slot > prev_slot else -1))
            prev_slot = slot
    return crossings


def _sr_butter_filt(x, kind, freq, sr, order=2):
    nyq = sr * 0.5
    if isinstance(freq, (list, tuple)):
        lo = max(1.0, min(float(freq[0]), nyq * 0.92))
        hi = max(lo + 1.0, min(float(freq[1]), nyq * 0.95))
        wn = [lo, hi]
    else:
        wn = max(1.0, min(float(freq), nyq * 0.95))
    sos = signal.butter(order, wn, btype=kind, fs=sr, output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def _add_mono(buf, clip, t_sec, sr, gain=1.0):
    i0 = int(round(t_sec * sr))
    a = max(0, i0)
    b = min(len(buf), i0 + len(clip))
    if b > a:
        buf[a:b] += gain * clip[a - i0 : b - i0]


def _synth_detent_click(sr, r, pitch_semi=0.0, reverse=False):
    """Tasteful warm wooden/watch-detent mechanical click (zero harsh casino clack)."""
    dur = 0.024
    n = max(16, int(round(dur * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    ratio = 2.0 ** (pitch_semi / 12.0)

    # Slight downward micro-glide gives authentic wooden/mechanical body
    glide = 1.0 + (0.025 if not reverse else 0.015) * np.exp(-t / 0.0020)
    if reverse:
        # Slightly darker, damped reverse catch-back click
        modes = [
            (740.0 * ratio, 0.52, 0.0042),
            (1580.0 * ratio, 0.24, 0.0024),
            (2850.0 * ratio, 0.11, 0.0011),
        ]
    else:
        modes = [
            (920.0 * ratio, 0.56, 0.0046),
            (1960.0 * ratio, 0.30, 0.0028),
            (3480.0 * ratio, 0.16, 0.0013),
        ]

    body = np.zeros(n, dtype=np.float64)
    for f0, amp, tau in modes:
        if f0 >= sr * 0.44:
            continue
        ph = TAU * np.cumsum(f0 * glide) / sr
        body += amp * np.exp(-t / tau) * np.sin(ph)

    # Tight band-passed tactile transient for watch-crown / wood escapement feel
    raw_n = r.standard_normal(n)
    burst = raw_n * np.exp(-t / (0.0016 if not reverse else 0.0013))
    transient = _sr_butter_filt(burst, "bandpass", (1100.0, 4200.0), sr, order=2)
    t_pk = float(np.max(np.abs(transient))) + 1e-12
    transient = (transient / t_pk) * (0.20 if not reverse else 0.14)

    y = body + transient
    # Smooth 0.5ms attack + 3ms tail fade so zero DC step or click
    a_n = max(2, int(round(0.0005 * sr)))
    f_n = max(4, int(round(0.0030 * sr)))
    y[:a_n] *= ramp(a_n)
    y[-f_n:] *= ramp(f_n)[::-1]
    pk = float(np.max(np.abs(y))) + 1e-12
    return y / pk


def synth_word_picker_hook(
    sr=48000,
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
):
    """
    Synthesizes the tasteful, tactile editorial Word Picker intro hook (mono float32):
      - Crisp wooden/watch-detent ticks synced 1:1 to `eval_reel_pos` integer crossings
        (sampled at 1 kHz, including the reverse detent click on near-miss wobble),
        with gentle upward pitch inflection on the final 4 spin ticks (0 -> +0.8 -> +1.6 -> +2.5 st).
      - Warm editorial 2-note glass/marimba harmonic lock chime (D5 + A5) + soft low thump
        (85 -> 50 Hz) at `lock_time = spin_dur + wobble_dur` (1.85s), leveled ~-12 dB under voice peak.
      - Gentle filtered airy whoosh at `exit_start` (2.30s) transitioning smoothly into the room.
    """
    r = rng(seed)
    lock_time = float(spin_dur) + float(wobble_dur)
    whoosh_dur = max(0.16, min(float(exit_dur), 0.28)) if exit_dur >= 0.25 else max(0.14, float(exit_dur))
    chime_tail = 0.62
    total_dur = max(lock_time + chime_tail, float(exit_start) + whoosh_dur + 0.08)
    n_total = max(64, int(round(total_dur * sr)))
    out = np.zeros(n_total, dtype=np.float64)

    # 1. Mechanical wooden/watch-detent clicks synced to 1 kHz reel crossings
    crossings = detect_reel_crossings(
        total_steps=total_steps,
        spin_dur=spin_dur,
        wobble_dur=wobble_dur,
        overshoot=overshoot,
        decel_power=decel_power,
        wobble_decay=wobble_decay,
        wobble_freq=wobble_freq,
    )
    spin_fwd_indices = [idx for idx, (tc, d) in enumerate(crossings) if d > 0 and tc <= spin_dur + 1e-6]
    final4_map = {}
    inflections = [0.0, 0.8, 1.6, 2.5]
    for pos_in_tail, c_idx in enumerate(spin_fwd_indices[-4:]):
        offset = 4 - len(spin_fwd_indices[-4:])
        final4_map[c_idx] = inflections[offset + pos_in_tail]

    prev_t = -1.0
    for idx, (tc, direction) in enumerate(crossings):
        dt = tc - prev_t if prev_t >= 0.0 else 0.05
        prev_t = tc
        if direction < 0:
            # Subtle reverse detent click during near-miss wobble
            pitch = -1.4 + float(r.uniform(-0.15, 0.15))
            click = _synth_detent_click(sr, r, pitch_semi=pitch, reverse=True)
            gain = 0.115
        elif tc > spin_dur + 1e-6:
            # Feather-light settle click as wobble returns across integer boundary
            pitch = 0.5 + float(r.uniform(-0.12, 0.12))
            click = _synth_detent_click(sr, r, pitch_semi=pitch, reverse=False)
            gain = 0.075
        else:
            if idx in final4_map:
                pitch = final4_map[idx]
                density_scale = 1.0
            else:
                pitch = float(r.uniform(-0.18, 0.18))
                # Soften rapid early spin ticks so fast wheel purrs cleanly without buildup
                density_scale = 0.44 + 0.56 * float(np.clip(dt / 0.055, 0.0, 1.0))
            click = _synth_detent_click(sr, r, pitch_semi=pitch, reverse=False)
            gain = 0.165 * density_scale
        _add_mono(out, click, tc, sr, gain=gain)

    # 2. Warm editorial 2-note glass/marimba harmonic lock chime (D5 + A5) + soft low thump
    chime_n = max(32, int(round(chime_tail * sr)))
    tc_arr = np.arange(chime_n, dtype=np.float64) / sr
    chime = np.zeros(chime_n, dtype=np.float64)
    for note_off, freq, weight, decay_tau in (
        (0.000, 587.33, 0.62, 0.165),  # D5
        (0.032, 880.00, 0.48, 0.150),  # A5 (warm open fifth)
    ):
        i0 = int(round(note_off * sr))
        if i0 >= chime_n:
            continue
        tn = tc_arr[: chime_n - i0]
        atk = np.minimum(1.0, tn / 0.0055)
        atk = 0.5 - 0.5 * np.cos(np.pi * atk)
        # Warm marimba/glass partial structure (clean fundamental, gentle 2nd, soft 4th bar mode)
        sig = (
            1.00 * np.sin(TAU * freq * tn) * np.exp(-tn / decay_tau)
            + 0.15 * np.sin(TAU * (freq * 2.0) * tn) * np.exp(-tn / 0.060)
            + 0.045 * np.sin(TAU * (freq * 3.98) * tn) * np.exp(-tn / 0.022)
        )
        chime[i0:] += weight * atk * sig

    chime = _sr_butter_filt(chime, "lowpass", 5600.0, sr, order=2)
    c_fade = max(8, int(round(0.035 * sr)))
    chime[-c_fade:] *= ramp(c_fade)[::-1]
    c_pk = float(np.max(np.abs(chime))) + 1e-12
    chime = chime / c_pk

    # Subtle warm low thump (85 -> 50 Hz) anchoring the tile lock
    thump_n = max(16, int(round(0.14 * sr)))
    tt_arr = np.arange(thump_n, dtype=np.float64) / sr
    f_thump = 50.0 + 35.0 * np.exp(-tt_arr / 0.024)
    ph_thump = TAU * np.cumsum(f_thump) / sr
    atk_t = np.minimum(1.0, tt_arr / 0.003)
    thump = np.sin(ph_thump) * atk_t * np.exp(-tt_arr / 0.040)
    thump = _sr_butter_filt(thump, "lowpass", 220.0, sr, order=2)
    thump /= float(np.max(np.abs(thump))) + 1e-12

    # Leveled ~-12 dB relative to voice peak (~0.85-0.95) so Frame-0 voice stays crystal clear
    _add_mono(out, chime, lock_time, sr, gain=0.22)
    _add_mono(out, thump, lock_time, sr, gain=0.14)

    # 3. Gentle airy whoosh at exit_start (0.28s colored-noise sweep into room ambience)
    wn = max(32, int(round(whoosh_dur * sr)))
    tw = np.arange(wn, dtype=np.float64) / sr
    u = tw / max(whoosh_dur, 1e-6)
    # Pink-ish noise generated at requested sr
    X = np.fft.rfft(r.standard_normal(wn))
    freqs = np.maximum(np.fft.rfftfreq(wn, 1.0 / sr), 30.0)
    X *= freqs ** (-1.15 / 2.0)
    base_noise = np.fft.irfft(X, wn)
    base_noise /= float(np.std(base_noise)) + 1e-12

    # Smooth low-to-air spectral sweep via dual band crossfade (zero zipper noise)
    low_band = _sr_butter_filt(base_noise, "bandpass", (280.0, 1150.0), sr, order=2)
    high_band = _sr_butter_filt(base_noise, "bandpass", (850.0, 3200.0), sr, order=2)
    sweep_mix = (1.0 - u) * low_band + u * high_band
    w_env = (np.sin(np.pi * np.clip(u, 0.0, 1.0)) ** 1.35) * np.exp(-0.45 * u)
    whoosh = sweep_mix * w_env
    w_pk = float(np.max(np.abs(whoosh))) + 1e-12
    whoosh /= w_pk
    _add_mono(out, whoosh, float(exit_start), sr, gain=0.13)

    # Clean DC removal + edge fades + safe headroom ceiling
    out = _sr_butter_filt(out, "highpass", 32.0, sr, order=2)
    fi = min(n_total // 8, max(4, int(round(0.002 * sr))))
    fo = min(n_total // 4, max(8, int(round(0.015 * sr))))
    out[:fi] *= ramp(fi)
    out[-fo:] *= ramp(fo)[::-1]

    pk = float(np.max(np.abs(out)))
    if pk > 0.45:
        out *= 0.45 / pk
    return out.astype(np.float32)


def synth_tactile_stop(sr=48000, dur=0.22):
    """
    Subtle vinyl/tape micro-stop for the mid-video stakes pivot (~30s).
    Warm damped pitch-brake + soft mechanical relay settle (mono float32, no cartoon scratch).
    """
    dur = max(0.08, float(dur))
    n = max(32, int(round(dur * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    r = rng(3031)

    brake_dur = dur * 0.76
    u = np.clip(t / max(brake_dur, 1e-6), 0.0, 1.0)
    speed = 0.08 + 0.92 * ((1.0 - u) ** 2.4)

    # Warm muted chordal tape carrier decelerating smoothly
    carrier = np.zeros(n, dtype=np.float64)
    for f0, amp in ((196.0, 0.55), (293.66, 0.36), (392.0, 0.22)):
        ph = TAU * np.cumsum(f0 * speed) / sr
        carrier += amp * np.sin(ph)

    # Subtle filtered vinyl/tape friction texture following the brake
    noise = _sr_butter_filt(r.standard_normal(n), "bandpass", (420.0, 2200.0), sr, order=2)
    noise /= float(np.std(noise)) + 1e-12
    brake_env = np.minimum(1.0, t / 0.006) * ((1.0 - u) ** 1.15)
    tape_sig = (carrier + 0.16 * noise) * brake_env
    tape_sig = _sr_butter_filt(tape_sig, "lowpass", 2400.0, sr, order=2)

    # Soft mechanical stop thud right where the reel halts
    stop_t = brake_dur * 0.88
    thud_n = max(16, int(round(0.055 * sr)))
    tt_arr = np.arange(thud_n, dtype=np.float64) / sr
    f_thud = 52.0 + 68.0 * np.exp(-tt_arr / 0.012)
    thud = np.sin(TAU * np.cumsum(f_thud) / sr) * np.minimum(1.0, tt_arr / 0.002) * np.exp(-tt_arr / 0.018)
    thud = _sr_butter_filt(thud, "lowpass", 320.0, sr, order=2)
    thud /= float(np.max(np.abs(thud))) + 1e-12

    out = tape_sig.copy()
    _add_mono(out, thud, stop_t, sr, gain=0.45)

    out = _sr_butter_filt(out, "highpass", 35.0, sr, order=2)
    fi = min(n // 8, max(4, int(round(0.004 * sr))))
    fo = min(n // 3, max(8, int(round(0.025 * sr))))
    out[:fi] *= ramp(fi)
    out[-fo:] *= ramp(fo)[::-1]

    pk = float(np.max(np.abs(out))) + 1e-12
    out = out * (0.55 / pk)
    return out.astype(np.float32)


def synth_unlock_chime(sr=48000, dur=0.55):
    """
    Clean crystalline unlock chord for the Level 6 `IRL` reveal (~58.5s).
    Subtle tactile latch release + rolled warm D-major-9 crystalline shimmer (mono float32).
    """
    dur = max(0.25, float(dur))
    n = max(64, int(round(dur * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    r = rng(6061)
    out = np.zeros(n, dtype=np.float64)

    # Subtle tactile latch click at t=0 signaling the lock popping open
    latch = _synth_detent_click(sr, r, pitch_semi=2.0, reverse=False)
    _add_mono(out, latch, 0.0, sr, gain=0.22)

    # Rolled crystalline D-add9 unlock chord (D5 -> F#5 -> A5 -> airy E6)
    notes = (
        (0.008, 587.33, 0.56, 0.175),   # D5
        (0.048, 739.99, 0.48, 0.165),   # F#5
        (0.088, 880.00, 0.44, 0.155),   # A5
        (0.128, 1318.51, 0.22, 0.125),  # E6 crystalline sparkle
    )
    for onset, freq, weight, tau in notes:
        i0 = int(round(onset * sr))
        if i0 >= n:
            continue
        tn = t[: n - i0]
        atk = np.minimum(1.0, tn / 0.006)
        atk = 0.5 - 0.5 * np.cos(np.pi * atk)
        sig = (
            1.00 * np.sin(TAU * freq * tn) * np.exp(-tn / tau)
            + 0.18 * np.sin(TAU * (freq * 2.0) * tn) * np.exp(-tn / (tau * 0.45))
            + 0.04 * np.sin(TAU * (freq * 2.756) * tn) * np.exp(-tn / 0.024)
        )
        out[i0:] += weight * atk * sig

    out = _sr_butter_filt(out, "lowpass", 7200.0, sr, order=2)
    out = _sr_butter_filt(out, "highpass", 40.0, sr, order=2)
    fo = min(n // 3, max(16, int(round(0.040 * sr))))
    out[-fo:] *= ramp(fo)[::-1]

    pk = float(np.max(np.abs(out))) + 1e-12
    out = out * (0.62 / pk)
    return out.astype(np.float32)


# ---------------------------------------------------------------- Retention v3 Guess-Before-Reveal SFX
def synth_guess_tension(sr=48000, dur=0.65, tier_idx=0, seed=710):
    """
    Subtle anticipation riser for Retention v3 mental-guess pauses (mono float32):
      - Soft rising filtered pink-noise air inhale (320-1200 Hz -> 900-3400 Hz, u^2.1)
      - 3 accelerating warm watch-detent micro-ticks buried cleanly under narration
      - Ends with a crisp 15ms pre-impact silence vacuum so the following BAM slam hits harder
    Peak strictly capped <= 0.30 for -15.0 LUFS / <= -1.2 dBTP headroom safety.
    """
    dur = max(0.18, float(dur))
    tier_idx = max(0, min(4, int(tier_idx)))
    n = max(64, int(round(dur * sr)))
    r = rng(int(seed) + tier_idx * 31)
    out = np.zeros(n, dtype=np.float64)

    vac_n = min(n // 4, max(8, int(round(0.015 * sr))))
    active_n = max(32, n - vac_n)
    t_act = np.arange(active_n, dtype=np.float64) / sr
    u = t_act / max(float(active_n - 1) / sr, 1e-6)

    # 1. Rising pink-noise air inhale (dual-band crossfade for zero zipper artifacts)
    X = np.fft.rfft(r.standard_normal(active_n))
    freqs = np.maximum(np.fft.rfftfreq(active_n, 1.0 / sr), 30.0)
    X *= freqs ** (-1.05 / 2.0)
    pink = np.fft.irfft(X, active_n)
    pink /= float(np.std(pink)) + 1e-12

    low_b = _sr_butter_filt(pink, "bandpass", (320.0, 1200.0), sr, order=2)
    high_b = _sr_butter_filt(pink, "bandpass", (900.0, 3400.0), sr, order=2)
    sweep = (1.0 - u) * low_b + u * high_b

    # Subtle upward pitch/energy scale across higher tiers
    tier_boost = 0.86 + 0.055 * tier_idx
    inhale_env = np.minimum(1.0, t_act / 0.025) * (0.14 + 0.86 * (u ** 2.1))
    inhale = sweep * inhale_env
    inhale /= float(np.max(np.abs(inhale))) + 1e-12
    out[:active_n] += inhale * (0.19 * tier_boost)

    # 2. Three accelerating subtle watch-detent ticks inside active window
    active_dur = active_n / float(sr)
    tick_fracs = (0.18, 0.56, 0.82)
    for k, frac in enumerate(tick_fracs):
        t_tick = frac * active_dur
        pitch = -0.8 + tier_idx * 0.45 + k * 0.9
        tick = _synth_detent_click(sr, r, pitch_semi=pitch, reverse=False)
        tick_gain = (0.095 + 0.030 * k) * tier_boost
        _add_mono(out[:active_n], tick, t_tick, sr, gain=tick_gain)

    # High-pass >= 32 Hz on active region, smooth fade into the 15ms pre-impact vacuum
    active_sig = _sr_butter_filt(out[:active_n], "highpass", 36.0, sr, order=2)
    fi = min(active_n // 8, max(4, int(round(0.008 * sr))))
    fo = min(active_n // 6, max(4, int(round(0.006 * sr))))
    active_sig[:fi] *= ramp(fi)
    active_sig[-fo:] *= ramp(fo)[::-1]

    out[:] = 0.0
    out[:active_n] = active_sig

    pk = float(np.max(np.abs(out))) + 1e-12
    target_pk = min(0.30, 0.24 + 0.015 * tier_idx)
    if pk > target_pk:
        out *= target_pk / pk
    return out.astype(np.float32)


def synth_bam_reveal(sr=48000, tier_idx=0, dur=0.38, seed=820):
    """
    Tactile 3-layer BAM reveal sting for Retention v3 (mono float32):
      A) Pitch-drop sub-thump (110 + 18*tier Hz -> 52 Hz, LP 260 Hz, escalating weight)
      B) Crisp band-passed card-snap transient (1.4-4.8 kHz) + tactile detent click
      C) Editorial marimba/glass pop ascending in D-major pentatonic:
         tier 0: D5 (587.33 Hz)
         tier 1: E5 (659.25 Hz)
         tier 2: F#5 (739.99 Hz)
         tier 3: A5 (880.00 Hz)
         tier 4 (C1): B5 + D6 unresolved tension dyad (987.77 + 1174.66 Hz) so ear craves IRL unlock
    Peak strictly capped <= 0.58, HP >= 32 Hz.
    """
    dur = max(0.18, float(dur))
    tier_idx = max(0, min(4, int(tier_idx)))
    n = max(64, int(round(dur * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    r = rng(int(seed) + tier_idx * 47)
    out = np.zeros(n, dtype=np.float64)

    # Layer A: Pitch-drop sub-thump
    f_start = 110.0 + 18.0 * tier_idx
    f_end = 52.0
    f_inst = f_end + (f_start - f_end) * np.exp(-t / 0.022)
    ph_sub = TAU * np.cumsum(f_inst) / sr
    sub_atk = np.minimum(1.0, t / 0.0025)
    sub = np.sin(ph_sub) * sub_atk * np.exp(-t / 0.058)
    sub = _sr_butter_filt(sub, "lowpass", 260.0, sr, order=2)
    sub /= float(np.max(np.abs(sub))) + 1e-12
    sub_gain = 0.35 + (0.27 * tier_idx / 4.0)  # 0.35 -> 0.62
    out += sub * sub_gain

    # Layer B: Card-snap transient + tactile watch/card detent click
    burst = r.standard_normal(n) * np.exp(-t / 0.0045)
    snap = _sr_butter_filt(burst, "bandpass", (1400.0, 4800.0), sr, order=2)
    snap /= float(np.max(np.abs(snap))) + 1e-12
    out += snap * (0.24 + 0.02 * tier_idx)

    detent = _synth_detent_click(sr, r, pitch_semi=0.5 + 0.6 * tier_idx, reverse=False)
    _add_mono(out, detent, 0.0, sr, gain=0.28)

    # Layer C: Ascending editorial marimba/glass pop (D5, E5, F#5, A5, B5+D6 tension dyad)
    tier_notes = (
        [(587.33, 1.00, 0.145)],                             # 0: D5
        [(659.25, 1.00, 0.145)],                             # 1: E5
        [(739.99, 1.00, 0.150)],                             # 2: F#5
        [(880.00, 1.00, 0.155)],                             # 3: A5
        [(987.77, 0.72, 0.170), (1174.66, 0.52, 0.160)],     # 4: B5 + D6 unresolved C1 tension
    )
    pop = np.zeros(n, dtype=np.float64)
    atk_p = 0.5 - 0.5 * np.cos(np.pi * np.minimum(1.0, t / 0.004))
    for freq, w, tau in tier_notes[tier_idx]:
        tone = (
            1.00 * np.sin(TAU * freq * t) * np.exp(-t / tau)
            + 0.16 * np.sin(TAU * (freq * 2.0) * t) * np.exp(-t / (tau * 0.42))
            + 0.045 * np.sin(TAU * (freq * 3.98) * t) * np.exp(-t / 0.018)
        )
        pop += w * atk_p * tone
    pop = _sr_butter_filt(pop, "lowpass", 6400.0, sr, order=2)
    pop /= float(np.max(np.abs(pop))) + 1e-12
    out += pop * (0.42 + 0.03 * tier_idx)

    # Clean HP >= 32 Hz, micro-attack & tail fade, strict peak ceiling <= 0.58
    out = _sr_butter_filt(out, "highpass", 34.0, sr, order=2)
    fi = min(n // 16, max(2, int(round(0.0015 * sr))))
    fo = min(n // 4, max(8, int(round(0.025 * sr))))
    out[:fi] *= ramp(fi)
    out[-fo:] *= ramp(fo)[::-1]

    pk = float(np.max(np.abs(out))) + 1e-12
    target_pk = min(0.58, 0.46 + 0.03 * tier_idx)
    out *= target_pk / pk
    return out.astype(np.float32)


def synth_irl_tease_bed(sr=48000, dur=3.5, seed=930):
    """
    Warm suspense bed for the redacted `[ ████████ ]` IRL tease window (mono float32):
      - Warm D2 (73.42 Hz) fundamental pulse with gentle harmonic warmth
      - Accelerating shimmer tremolo (2 Hz -> 7 Hz) building editorial curiosity
      - Cuts cleanly to a 40ms silence vacuum at the end right before `synth_unlock_chime`
    Peak strictly capped <= 0.35, HP >= 32 Hz.
    """
    dur = max(0.30, float(dur))
    n = max(64, int(round(dur * sr)))
    r = rng(int(seed))
    out = np.zeros(n, dtype=np.float64)

    vac_n = min(n // 5, max(16, int(round(0.040 * sr))))
    active_n = max(48, n - vac_n)
    t_act = np.arange(active_n, dtype=np.float64) / sr
    active_dur = max(float(active_n - 1) / sr, 1e-6)
    u = t_act / active_dur

    # Accelerating modulation rate: 2 Hz -> 7 Hz
    mod_rate = 2.0 + 5.0 * (u ** 1.45)
    mod_ph = TAU * np.cumsum(mod_rate) / sr
    pulse_lfo = 0.62 + 0.38 * np.sin(mod_ph)

    # 1. Warm D2 (73.42 Hz) bass pulse + subtle octave D3 / fifth A3 body
    d2_carrier = (
        0.72 * np.sin(TAU * 73.42 * t_act)
        + 0.22 * np.sin(TAU * 146.83 * t_act)
        + 0.08 * np.sin(TAU * 220.00 * t_act)
    )
    d2_carrier = _sr_butter_filt(d2_carrier, "lowpass", 420.0, sr, order=2)
    bed_env = np.minimum(1.0, t_act / 0.12) * (0.52 + 0.48 * (u ** 1.25))
    d2_bed = d2_carrier * pulse_lfo * bed_env

    # 2. Accelerating airy D-major shimmer (A4 + D5 + filtered airy dust)
    shimmer_lfo = 0.50 + 0.50 * np.sin(mod_ph + 0.7)
    tones = (
        0.55 * np.sin(TAU * 440.00 * t_act)
        + 0.45 * np.sin(TAU * 587.33 * t_act)
        + 0.22 * np.sin(TAU * 880.00 * t_act)
    )
    air_noise = _sr_butter_filt(r.standard_normal(active_n), "bandpass", (1400.0, 4600.0), sr, order=2)
    air_noise /= float(np.std(air_noise)) + 1e-12
    shimmer = (tones * 0.22 + air_noise * 0.14) * shimmer_lfo * (0.15 + 0.85 * (u ** 1.8))

    active_sig = d2_bed + shimmer
    active_sig = _sr_butter_filt(active_sig, "highpass", 36.0, sr, order=2)

    fi = min(active_n // 8, max(8, int(round(0.030 * sr))))
    fo = min(active_n // 8, max(8, int(round(0.012 * sr))))
    active_sig[:fi] *= ramp(fi)
    active_sig[-fo:] *= ramp(fo)[::-1]

    out[:active_n] = active_sig

    pk = float(np.max(np.abs(out))) + 1e-12
    if pk > 0.35:
        out *= 0.35 / pk
    return out.astype(np.float32)
