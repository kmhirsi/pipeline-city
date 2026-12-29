"""The Night shift instruments: original synthesis (numpy only), no samples and no recordings. `gen_band.py` renders them as the note files the
game's band plays, and the cue generator plays the same family. Each voice is a mono float array at 48 kHz; m is a MIDI note, d seconds, v the touch (0..1)."""
import numpy as np

SR = 48000
rng = np.random.default_rng(7)
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)
db = lambda d: 10 ** (d / 20)


def filt(x, lo=None, hi=None, order=2):
    """Zero-phase Butterworth-shaped filter by FFT (padded, so nothing wraps)."""
    n = x.shape[-1]; m = n + SR; f = np.fft.rfftfreq(m, 1 / SR); g = np.ones_like(f)
    if hi: g /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo: g *= (f / lo) ** order / np.sqrt(1 + (f / lo) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x, m) * g, m)[..., :n]


def env(n, a, r):
    """Attack and release (s), both cosine shaped."""
    e = np.ones(n); a = max(2, int(a * SR)); r = max(2, int(r * SR))
    e[:a] = 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a); e[-r:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(r) / r)
    return e


def add(buf, t, x, pan=0.0, g=1.0):
    """Puts a mono sound in a stereo buffer at t seconds, equal power pan."""
    i = int(t * SR); x = x[: buf.shape[1] - i]; a = (pan + 1) * np.pi / 4
    buf[0, i:i + len(x)] += x * g * np.cos(a); buf[1, i:i + len(x)] += x * g * np.sin(a)


# ---------------- the band (the notes of the music) ----------------
def keys(m, d, v=1.0):
    """Electric piano of the music: a sine tine with a decaying FM index, so a harder touch is brighter."""
    n = int(d * SR); t = np.arange(n) / SR; f = hz(m)
    mod = 1.9 * v * np.exp(-t * 5) * np.sin(2 * np.pi * f * t)
    return (np.sin(2 * np.pi * f * t + mod) + 0.1 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 14)) * np.exp(-t * 1.1) * env(n, 0.004, 0.3)


def pluck(m, d=1.6, bright=0.4):
    """The soft plucked lead."""
    n = int(d * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for k in range(1, 8): y += bright ** (k - 1) / k * np.sin(2 * np.pi * hz(m) * k * t) * np.exp(-t * (2.2 + 1.8 * k))
    return y * env(n, 0.003, 0.1)


def round_bass(m, d):
    """The bass of the music: a round tone with two harmonics, and a little finger at the start."""
    n = int(d * SR); t = np.arange(n) / SR; f = hz(m)
    y = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 0.7)
    return (y + 0.12 * filt(rng.standard_normal(n), 150, 900) * np.exp(-t * 90)) * env(n, 0.012, 0.12)


def kick():
    n = int(0.3 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * np.cumsum(48 + 60 * np.exp(-t * 38)) / SR) * np.exp(-t * 13) * env(n, 0.002, 0.05)


def noise(d, lo, hi, dec):
    """A brush tap or a hat: filtered noise that dies away."""
    n = int(d * SR); x = filt(rng.standard_normal(n), lo, hi) * np.exp(-np.arange(n) / SR * dec) * env(n, 0.002, 0.02)
    return x / np.max(np.abs(x))


# ---------------- shared by the music and the cues ----------------
def vibes(m, d, v=0.8, trem=5.0):
    """Vibraphone bar: partials 1 : 4 : 10, felt mallet, slow motor."""
    n = int(d * SR); t = np.arange(n) / SR; f = hz(m)
    y = np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2) + 0.22 * v * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 8)
    if 9.9 * f < 15000: y = y + 0.05 * v * np.sin(2 * np.pi * 9.9 * f * t) * np.exp(-t * 40)
    return v * y * (1 - 0.22 * (0.5 - 0.5 * np.cos(2 * np.pi * trem * t))) * env(n, 0.003, min(0.3, d / 3))


def brush(d=0.22, v=0.5):
    """A brush drawn over the drum."""
    n = int(d * SR); t = np.arange(n) / n
    return v * 0.5 * filt(rng.standard_normal(n), 1500, 6500) * np.sin(np.pi * t ** 0.6) ** 2


def room(secs, hi=4500, seed=3):
    """A stereo room (noise that decays), of unit energy per side: convolve a sound with it, then add it at the wet level."""
    r = np.random.default_rng(seed); n = int(secs * SR)
    ir = r.standard_normal((2, n)) * np.exp(-np.arange(n) / SR * 6.9 / secs) * env(n, 0.012, 0.2)
    ir = filt(ir, 200, hi)
    return ir / np.sqrt((ir ** 2).sum(1, keepdims=True))


def verb(x, secs=2.8, wet=0.25, hi=4500):
    ir = room(secs, hi); m = x.shape[1] + ir.shape[1]
    return x + wet * np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:, : x.shape[1]]


# ---------------- loudness (BS.1770) ----------------
def kweight(x):
    m = x.shape[1] + SR; z = np.exp(-2j * np.pi * np.fft.rfftfreq(m, 1 / SR) / SR)
    a = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z ** 2) / (1 - 1.69065929318241 * z + 0.73248077421585 * z ** 2)
    b = (1 - 2 * z + z ** 2) / (1 - 1.99004745483398 * z + 0.99007225036621 * z ** 2)
    return np.fft.irfft(np.fft.rfft(x, m) * a * b, m)[:, : x.shape[1]]


def max_momentary(x, step=480):
    """The loudest 0.4 s (LUFS), looked at every 10 ms."""
    y = np.pad(kweight(x), ((0, 0), (SR // 2, SR // 2))); c = np.cumsum((y ** 2).sum(0)); w = int(0.4 * SR)
    hi = c[w::step]; return float(-0.691 + 10 * np.log10(max((hi - c[:-w:step][: len(hi)]).max() / w, 1e-12)))
