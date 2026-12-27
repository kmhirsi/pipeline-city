"""Cuts the recorded sounds (the hands on the machine, the keys, the letters, the power, the machine's fans) out of CC0 recordings.
`organic_cuts.py` says which seconds of which recording make each take, `organic_clips.json` says who recorded it and where its page is.
Each layer: a window of the clip in mono, its steady noise taken down, high-passed, faded at both ends, then placed and summed. Each take:
trimmed, faded to zero and set to its level token by `finish` (sfxlib.py) with a peak of -6 dBTP at most, stereo, Ogg Vorbis q6.
Writes public/audio/{sfx,ui,ambience}/*.ogg, manifest_organic.json and this package's rows in reference/checks/checks.json.
Run: python gen_organic.py <folder with <id>/clip.flac> [cue ...]"""
import glob, json, os, sys, tempfile
import numpy as np
from scipy import ndimage, signal
from check_all import check
from levels import AMBIENCE, TARGETS
from organic_cuts import CUES, LOOPS
from sfxlib import HERE, PKG, SR, encode_ogg, ffmpeg_measure, finish, kweight, true_peak_db, write_wav

TP_MAX = -6.0   # dBTP: a dry click is all peak. At the level token its peak alone would be the loudest thing in the mix
REPO = os.path.join(PKG, "..", "..", ".."); AUDIO = os.path.join(REPO, "public", "audio")
INFO = json.load(open(os.path.join(HERE, "organic_clips.json"), encoding="utf8"))
_clips = {}

def clip(folder, cid):
    if cid not in _clips:
        import subprocess
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(folder, str(cid), "clip.flac"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
        _clips[cid] = np.frombuffer(raw, "<f4").astype(float)
    return _clips[cid]

def denoise(x, whole, depth_db):
    """Spectral gate: the clip's quietest tenth is its noise; a bin near that level goes down by up to `depth_db`."""
    kw = dict(fs=SR, nperseg=512, noverlap=384)
    _, _, W = signal.stft(whole, **kw); lv = np.abs(W).mean(axis=0); on = lv > 1e-7
    if not on.any(): return x
    noise = np.sqrt(np.mean(np.abs(W[:, on & (lv <= np.percentile(lv[on], 10))]) ** 2, axis=1))[:, None]
    _, _, X = signal.stft(np.pad(x, 512), **kw)
    snr = np.abs(X) / (noise + 1e-12); g = np.clip((snr - 1.5) / 3.0, 0, 1)
    g = signal.convolve2d(g, np.ones((3, 3)) / 9, mode="same", boundary="symm"); floor = 10 ** (-depth_db / 20)
    _, y = signal.istft(X * (floor + (1 - floor) * g), **kw)
    return y[512:512 + x.size]

def layer(folder, cid, a, b, at=0.0, gain=0.0, hp=70, lp=None, rate=1.0, fi=1.5, fo=None, nr=18):
    """Seconds a..b of a clip. at: where it starts in the take (s). gain: dB, on a layer peak-normalised to 1. rate: played faster (>1) or
    slower. fi / fo: fades (ms; fo: a third of the length by default). nr: how far its steady noise goes down (dB; 0: left)."""
    whole = clip(folder, cid); i = int(a * SR); pad = int(0.02 * SR); j = min(whole.size, int(b * SR))
    x = whole[max(0, i - pad):j].copy(); lead = i - max(0, i - pad)
    if nr: x = denoise(x, whole, nr)
    if hp: x = signal.sosfiltfilt(signal.butter(2, hp, "high", fs=SR, output="sos"), x)
    if lp: x = signal.sosfiltfilt(signal.butter(2, lp, "low", fs=SR, output="sos"), x)
    x = x[lead:]
    if rate != 1.0: x = np.interp(np.arange(int(x.size / rate)) * rate, np.arange(x.size), x)
    n = max(2, int(fi / 1000 * SR)); x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    m = min(x.size - 1, int((fo / 1000 if fo else x.size / SR / 3) * SR)); x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return at, x / (np.abs(x).max() + 1e-12) * 10 ** (gain / 20)

def take(folder, layers):
    ls = [layer(folder, *l[:3], **(l[3] if len(l) > 3 else {})) for l in layers]
    y = np.zeros(max(int(at * SR) + x.size for at, x in ls))
    for at, x in ls: y[int(at * SR):int(at * SR) + x.size] += x
    env = np.abs(y); i = max(0, int(np.argmax(env > env.max() * 0.01)) - int(0.002 * SR)); y = y[i:]   # it starts 2 ms before it is heard
    n = int(0.0015 * SR); y[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    return y

def tame(x, over_db):
    """A loop's steady tones go down to `over_db` over the noise round them (a whistle tires the ear within minutes). In one transform of the whole loop, so it stays periodic."""
    X = np.fft.rfft(x); hz = SR / x.size; near, wide = int(2 / hz) | 1, int(160 / hz) | 1
    p = np.maximum(ndimage.uniform_filter1d(np.abs(X) ** 2, near), 1e-20); step = max(1, near // 2)
    base = np.interp(np.arange(p.size), np.arange(0, p.size, step), ndimage.median_filter(p[::step], wide // step | 1))
    return np.fft.irfft(X * np.sqrt(np.minimum(1, base * 10 ** (over_db / 10) / p)), x.size)

def loop(folder, spec, seconds):
    """An exactly periodic loop out of a steady recording: its end is cross-faded (equal power) into what comes before its start."""
    n = int(seconds * SR); f = int(spec["fade"] * SR); tot = np.zeros((2, n))
    for cid, a, gain, pan, opt in spec["layers"]:
        r = opt.get("rate", 1.0); x = clip(folder, cid); i = int((a - spec["fade"] * r) * SR); x = x[i:i + int((n + f) * r) + 2]
        assert i >= 0 and x.size == int((n + f) * r) + 2, (cid, "too short")
        x = np.interp(np.arange(n + f) * r, np.arange(x.size), x) if r != 1.0 else x[:n + f].copy()   # rate: played faster (>1), as in `layer`
        x = signal.sosfiltfilt(signal.butter(2, opt.get("hp", 30), "high", fs=SR, output="sos"), x)
        if opt.get("lp"): x = signal.sosfiltfilt(signal.butter(2, opt["lp"], "low", fs=SR, output="sos"), x)
        u = np.linspace(0, np.pi / 2, f); y = x[f:].copy(); y[-f:] = y[-f:] * np.cos(u) + x[:f] * np.sin(u)
        y = y / np.sqrt(np.mean(y ** 2)) * 10 ** (gain / 20)
        tot += np.stack([y * np.cos((pan + 1) * np.pi / 4), y * np.sin((pan + 1) * np.pi / 4)])
    return np.stack([tame(y, spec["tame"]) for y in tot]) if "tame" in spec else tot

def loudness(x): return -0.691 + 10 * np.log10(np.mean(kweight(np.concatenate([x, x], axis=1))[:, x.shape[1]:] ** 2, axis=1).sum())

def source(parts):
    out = []
    for cid, a, b in parts:
        c = INFO[str(cid)]; out.append(dict(clip=cid, title=c["title"], author=c["author"], licence="CC0-1.0", page=c["page"], seconds=[a, b]))
    return out

def put(kind, name, y):
    os.makedirs(os.path.join(AUDIO, kind), exist_ok=True); ogg = os.path.join(AUDIO, kind, name + ".ogg")
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, "m.wav"); write_wav(wav, y); encode_ogg(wav, ogg)
        r, x = check(ogg, None, loop=kind == "ambience")
    r.update(file=f"assets/{kind}/{name}.ogg", decoded_samples=x.shape[1])
    r["issues"] = [i for i in r["issues"] if i != "click in tail"]   # a recording has late small sounds of its own
    return r

def main():
    folder, only = sys.argv[1], set(sys.argv[2:]); mf = os.path.join(HERE, "manifest_organic.json"); cf = os.path.join(PKG, "reference", "checks", "checks.json")
    rows = json.load(open(mf, encoding="utf8")) if os.path.exists(mf) else []; checks = json.load(open(cf, encoding="utf8"))
    for cue, c in CUES.items():
        if only and cue not in only: continue
        kind = c.get("dir", "sfx")
        for old in glob.glob(os.path.join(AUDIO, kind, cue + "__*.ogg")): os.remove(old)
        old = {r["file"] for r in rows if r["id"] == cue}; rows = [r for r in rows if r["id"] != cue]; checks = [k for k in checks if k["file"] not in old]
        for v, layers in enumerate(c["takes"], 1):
            y, info = finish(take(folder, layers), TARGETS[c["level"]], tp_ceiling=TP_MAX, fade_ms=8, tail_db=-56); name = f"{cue}__{v}"
            k = put(kind, name, y); checks.append(k)
            rows.append(dict(file=k["file"], master=None, repo_path=f"public/audio/{kind}/{name}.ogg", seconds=k["seconds"], id=cue, family="recorded", level=c["level"], pitched=False, root=None,
                             variant=v, trigger=c["trigger"], source=source([l[:3] for l in layers]), **info))
            print(f"{name:20} {k['seconds']:.2f}s M{k['max_momentary']} TP{k['tp_ours']} lead{k['lead_ms']} tail{k['tail_last5ms_db_rel_peak']} {k['issues'] or ''}")
    for name, spec in LOOPS.items():
        if only and name not in only: continue
        y = loop(folder, spec, spec["seconds"]); y *= 10 ** ((AMBIENCE[name] - loudness(y)) / 20); assert true_peak_db(y) < -1.2
        k = put("ambience", name, y); checks = [c for c in checks if c["file"] != k["file"]] + [k]; print(name, k)
        af = os.path.join(HERE, "manifest_ambience.json"); amb = json.load(open(af, encoding="utf8")); row = next((r for r in amb if r["id"] == name), None)
        if row is None:
            row = dict(file=k["file"], master=None, repo_path=f"public/audio/ambience/{name}.ogg", seconds=0, id=name, family="ambience", level="ambience", pitched=False, root=None, loop=True, integrated_target=AMBIENCE[name]); amb.append(row)
        row["trigger"] = spec.get("trigger", row.get("trigger"))
        row.update(master=None, seconds=k["seconds"], integrated=round(float(loudness(y)), 2), tp=k["tp_ours"], source=source([(c, round(a - spec["fade"] * o.get("rate", 1), 3), round(a + spec["seconds"] * o.get("rate", 1), 3)) for c, a, _, _, o in spec["layers"]]))
        json.dump(amb, open(af, "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False)
    order = {c: i for i, c in enumerate(CUES)}; rows.sort(key=lambda r: (order.get(r["id"], 999), r["variant"])); checks.sort(key=lambda c: c["file"])
    json.dump(rows, open(mf, "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False); json.dump(checks, open(cf, "w", encoding="utf8", newline="\n"), indent=1)

if __name__ == "__main__": main()
