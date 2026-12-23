"""Bande son complete (musique synthetisee + bruitages + voix), calee sur js/cues.js.
Usage : python3 audio/son.py sortie.wav
Tout est synthetise ici (numpy/scipy) : aucun echantillon externe.
"""
import json, os, re, sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
R = np.random.default_rng(7)

# ---------------------------------------------------------------- lecture de cues.js (sans Node)
def lire_cues():
    s = open(os.path.join(RACINE, 'js', 'cues.js'), encoding='utf-8').read()
    duree = float(re.search(r'DUREE\s*=\s*([\d.]+)', s).group(1))
    voix = [(m.group(1), float(m.group(2))) for m in re.finditer(r"\{ id: '(\w+)', t: ([\d.]+)", s)]
    bloc = s[s.index('export const SFX'):s.index('export const MUSIQUE')]
    sfx = [(float(a), b, float(c)) for a, b, c in re.findall(r"\[([\d.]+), '(\w+)', ([\d.]+)\]", bloc)]
    bloc = s[s.index('export const MUSIQUE'):]
    mus = [(float(a), float(b), c) for a, b, c in re.findall(r"\[([\d.]+), ([\d.]+), '(\w+)'\]", bloc)]
    return duree, voix, sfx, mus

# ---------------------------------------------------------------- outils
def T(d): return np.arange(int(d * SR)) / SR
def filt(a, kind, f, order=2):
    if kind == 'bp': sos = butter(order, [f[0] / (SR / 2), min(0.99, f[1] / (SR / 2))], 'bandpass', output='sos')
    else: sos = butter(order, min(0.99, f / (SR / 2)), {'lp': 'lowpass', 'hp': 'highpass'}[kind], output='sos')
    return sosfilt(sos, a)
def bruit(d): return R.standard_normal(int(d * SR))
def env_ad(d, att, dec, courbe=4.0):
    t = T(d); e = np.minimum(1, t / max(att, 1e-4)); e *= np.exp(-np.maximum(0, t - att) * courbe / max(dec, 1e-3)); return e
def fondu(a, fi=0.005, fo=0.02):
    n1, n2 = int(fi * SR), int(fo * SR); a = a.copy()
    if n1: a[:n1] *= np.linspace(0, 1, n1)
    if n2: a[-n2:] *= np.linspace(1, 0, n2)
    return a
def sat(a, k=2.0): return np.tanh(a * k) / np.tanh(k)
def saw(f, t, phase=0.0):
    ph = np.cumsum(np.broadcast_to(f, t.shape) / SR) + phase; return 2 * (ph % 1) - 1
def sine_f(f, t):
    ph = np.cumsum(np.broadcast_to(f, t.shape) / SR); return np.sin(2 * np.pi * ph)
_IR = {}
def reverb(a, duree=2.0, mix=0.25, hp=200, lp=7000):
    cle = (duree, hp, lp)
    if cle not in _IR:
        n = int(duree * SR); t = np.arange(n) / SR
        ir = R.standard_normal((2, n)) * np.exp(-t * 6.9 / duree)
        ir = np.stack([filt(filt(x, 'hp', hp), 'lp', lp) for x in ir]); ir[:, :int(0.012 * SR)] *= 0.2
        _IR[cle] = ir / np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
    ir = _IR[cle]
    if a.ndim == 1: a = np.stack([a, a])
    w = np.stack([fftconvolve(a[i], ir[i])[: a.shape[1]] for i in range(2)])
    return a * (1 - mix) + w * mix * 1.6
def pan(a, p=0.0):
    if a.ndim == 2: return a
    return np.stack([a * np.sqrt(0.5 * (1 - p)), a * np.sqrt(0.5 * (1 + p))]) * 1.414

class Bus:
    def __init__(self, d): self.a = np.zeros((2, int(d * SR) + SR))
    def add(self, t, x, g=1.0, p=0.0):
        x = pan(x, p) * g; i = int(t * SR)
        if i < 0: x = x[:, -i:]; i = 0
        n = min(x.shape[1], self.a.shape[1] - i)
        if n > 0: self.a[:, i:i + n] += x[:, :n]

NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
def hz(n):
    m = re.match(r'([A-G][#b]?)(-?\d)', n); return 440.0 * 2 ** ((NOTE[m.group(1)] + 12 * (int(m.group(2)) + 1) - 69) / 12)

# ---------------------------------------------------------------- instruments
def taiko(g=1.0, grave=1.0):
    d = 1.1; t = T(d)
    f = 55 * grave + 70 * grave * np.exp(-t * 28)
    corps = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.5)
    peau = filt(bruit(d), 'lp', 900) * np.exp(-t * 30) * 0.6
    claque = filt(bruit(d), 'bp', (1500, 5000)) * np.exp(-t * 90) * 0.25
    return sat((corps + peau + claque) * g * 1.2, 1.5)
def shime(g=1.0):
    d = 0.25; t = T(d)
    a = np.sin(2 * np.pi * (380 + 200 * np.exp(-t * 60)) * t) * np.exp(-t * 30) + filt(bruit(d), 'bp', (2000, 7000)) * np.exp(-t * 60) * 0.5
    return a * g * 0.5
def caisse(g=1.0):
    d = 0.3; t = T(d)
    return (np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25) * 0.6 + filt(bruit(d), 'bp', (1200, 8000)) * np.exp(-t * 18)) * g * 0.45
def cordes(notes, d, g=1.0, att=0.25, rel=0.5, brillance=2400, vib=True):
    t = T(d + rel); out = np.zeros_like(t)
    for n in notes:
        f0 = hz(n)
        for k, det in enumerate((-0.11, -0.04, 0.0, 0.05, 0.12)):
            f = f0 * 2 ** (det / 12) * (1 + (0.004 * np.sin(2 * np.pi * (5.1 + k * 0.3) * t + k) if vib else 0))
            out += saw(f, t, phase=R.random())
    out = filt(out, 'lp', brillance) / (5 * max(1, len(notes)) ** 0.7)
    e = np.minimum(1, t / att) * np.where(t > d, np.exp(-(t - d) * 5 / rel), 1)
    return out * e * g
def ostinato(note, d, bpm, g=1.0, motif=(0, 0, 12, 0, 7, 0, 12, 10)):
    pas = 60 / bpm / 4; t = T(d); out = np.zeros_like(t)
    for i in range(int(d / pas)):
        f = hz(note) * 2 ** (motif[i % len(motif)] / 12); tt = T(pas * 0.9)
        x = (saw(f, tt) + saw(f * 1.006, tt)) * np.exp(-tt * 14) * 0.5
        x = filt(x, 'lp', 3500); j = int(i * pas * SR); out[j:j + len(x)] += x[: len(out) - j]
    return out * g
def cuivres(notes, d, g=1.0):
    t = T(d + 0.3); out = np.zeros_like(t)
    for n in notes:
        for det in (-0.06, 0.06): out += saw(hz(n) * 2 ** (det / 12), t)
    fc = 600 + 2600 * np.exp(-t * 3) * np.minimum(1, t / 0.04)
    # filtre variable approche par 3 bandes melangees
    lo, hi = filt(out, 'lp', 700), filt(out, 'lp', 3200)
    k = (fc - 600) / 2600; out = lo * (1 - k) + hi * k
    e = np.minimum(1, t / 0.03) * np.where(t > d, np.exp(-(t - d) * 12), 1)
    return sat(out * e * g * 0.35, 1.8)
def choeur(notes, d, g=1.0, att=0.6):
    t = T(d + 0.8); out = np.zeros_like(t)
    for n in notes:
        for det in (-0.08, 0.0, 0.07):
            f = hz(n) * 2 ** (det / 12) * (1 + 0.005 * np.sin(2 * np.pi * 5.5 * t + R.random() * 6))
            out += saw(f, t, R.random())
    a = filt(out, 'bp', (650, 1250)) + 0.6 * filt(out, 'bp', (250, 450)) + 0.25 * filt(out, 'bp', (2400, 3000))
    e = np.minimum(1, t / att) * np.where(t > d, np.exp(-(t - d) * 4), 1)
    return a * e * g / (2 * len(notes) ** 0.7)
def boite(n, g=1.0):
    d = 1.6; t = T(d); f = hz(n)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 3) + 0.15 * np.sin(2 * np.pi * f * 4.07 * t) * np.exp(-t * 6)) * np.exp(-t * 2.6) * g * 0.4
def basse(n, d, g=1.0):
    t = T(d + 0.1); f = hz(n)
    a = np.sin(2 * np.pi * f * t) + 0.4 * filt(saw(f, t), 'lp', 400)
    return a * np.minimum(1, t / 0.01) * np.where(t > d, np.exp(-(t - d) * 30), 1) * g * 0.6
def riser(d, g=1.0):
    t = T(d); k = t / d
    a = filt(bruit(d), 'hp', 300) * k ** 2 * 0.5
    a = a * (0.6 + 0.4 * np.sin(2 * np.pi * (2 + 18 * k ** 2) * t))
    s = saw(110 * 2 ** (k * 3), t) * k ** 1.5 * 0.25
    return (filt(a, 'lp', 9000) + filt(s, 'lp', 4000)) * g
def boom(g=1.0, d=2.5, f0=48):
    t = T(d)
    a = np.sin(2 * np.pi * np.cumsum(f0 + 90 * np.exp(-t * 9)) / SR) * np.exp(-t * 1.8)
    a += filt(bruit(d), 'lp', 400) * np.exp(-t * 2.2) * 0.8 + filt(bruit(d), 'bp', (600, 4000)) * np.exp(-t * 14) * 0.5
    return sat(a * g, 2.0)

# ---------------------------------------------------------------- musique
def musique(D, sections):
    B = Bus(D); bpm = 150; noire = 60 / bpm
    PROG = [['D3', 'F3', 'A3'], ['Bb2', 'D3', 'F3'], ['G2', 'Bb2', 'D3'], ['A2', 'C#3', 'E3']]
    BASSES = ['D2', 'Bb1', 'G1', 'A1']
    for a, b, typ in sections:
        d = b - a
        if typ == 'intro':
            B.add(a, choeur(['D3', 'A3'], d, 0.35, att=2.0), 0.9)
            B.add(a, cordes(['D2', 'A2'], d, 0.6, att=2.5, brillance=900), 1.0)
            for i, tt in enumerate(np.arange(a + 0.5, b - 0.2, noire * 2)):
                B.add(tt, taiko(0.55 + 0.15 * (i % 4 == 0), 0.9), 0.8)
            B.add(b - 1.2, riser(1.2, 0.6))
        elif typ == 'tension':
            B.add(a, cordes(['D4', 'Eb4'], d, 0.5, att=0.2, brillance=5000), 0.6)  # cluster tendu
            for tt in np.arange(a, b, noire / 2): B.add(tt, shime(0.6 + 0.4 * (tt - a) / d))
        elif typ == 'combat':
            mes = noire * 4
            for i, tt in enumerate(np.arange(a, b, mes)):
                k = i % 4; dd = min(mes, b - tt)
                B.add(tt, cordes(PROG[k], dd, 0.5, att=0.05, brillance=3000), 0.8, -0.3)
                B.add(tt, ostinato(PROG[k][0].replace('3', '4').replace('2', '4'), dd, bpm, 0.32), 1.0, 0.3)
                B.add(tt, basse(BASSES[k], dd * 0.95), 1.0)
                for j, pat in enumerate([1, 0, 0.6, 0, 1, 0.5, 0.7, 0.5]):
                    if pat and tt + j * noire / 2 < b: B.add(tt + j * noire / 2, taiko(0.5 * pat + 0.2, 1.0), 0.8, (j % 2 - 0.5) * 0.4)
                for j in range(16):
                    if tt + j * noire / 4 < b: B.add(tt + j * noire / 4, shime(0.35 if j % 4 else 0.6), 1.0, 0.4)
                if k == 0: B.add(tt, cuivres(['D3', 'A3', 'D4'], noire * 1.5, 0.7))
                if k == 3: B.add(tt + noire * 2, cuivres(['A2', 'E3', 'C#4'], noire * 1.5, 0.6))
        elif typ == 'chute':
            B.add(a, cordes(['D2', 'F2', 'A2'], d, 0.55, att=0.8, brillance=900), 1.0)
            B.add(a + 1.5, choeur(['D3', 'F3'], d - 1.5, 0.25, att=2.5), 1.0)
            for tt in np.arange(a + 0.2, b - 0.5, noire * 4): B.add(tt, taiko(0.5, 0.7), 0.7)
        elif typ == 'souvenir':
            mel = ['A5', 'F5', 'E5', 'D5', 'E5', 'F5', 'A5', 'G5', 'F5', 'E5', 'D5', 'C#5', 'D5']
            for i, n in enumerate(mel):
                tt = a + 0.3 + i * 0.36
                if tt < b - 0.3: B.add(tt, reverb(boite(n, 0.55), 2.5, 0.45), 1.0, (i % 3 - 1) * 0.3)
            B.add(a, cordes(['D4', 'F4', 'A4'], d, 0.18, att=1.0, brillance=2500), 1.0)
        elif typ == 'montee':
            B.add(a, cordes(['D3', 'A3', 'D4'], d, 0.25, att=d * 0.8, brillance=3500), 1.0)
            B.add(a, choeur(['D4', 'A4'], d, 0.3, att=d * 0.9), 1.0)
            n = 0; tt = a + 0.4
            while tt < b - 0.05:
                k = (tt - a) / d; B.add(tt, caisse(0.3 + 0.7 * k)); tt += max(0.05, 0.45 * (1 - k) ** 1.5); n += 1
            B.add(b - 2.2, riser(2.2, 1.0))
        elif typ in ('drop', 'final'):
            mes = noire * 4
            prog = PROG if typ == 'drop' else [['D3', 'F3', 'A3'], ['C3', 'E3', 'G3'], ['Bb2', 'D3', 'F3'], ['A2', 'C#3', 'E3']]
            B.add(a, boom(1.0, 2.5, 40), 1.0)
            theme = ['D5', 'E5', 'F5', 'A5', 'G5', 'F5', 'E5', 'C#5']
            for i, tt in enumerate(np.arange(a, b, mes)):
                k = i % 4; dd = min(mes, b - tt)
                B.add(tt, cordes(prog[k], dd, 0.55, att=0.05, brillance=4200), 0.9, -0.3)
                B.add(tt, cordes([n.replace('3', '5').replace('2', '5') for n in prog[k][:1]], dd, 0.35, att=0.05, brillance=6000), 0.8, 0.3)
                B.add(tt, choeur([n.replace('3', '4').replace('2', '4') for n in prog[k]], dd, 0.35, att=0.2), 1.0)
                B.add(tt, basse(BASSES[k], dd * 0.95, 1.2), 1.0)
                B.add(tt, cuivres(prog[k], noire * 1.0, 0.8))
                for j, pat in enumerate([1, 0.4, 0.8, 0.4, 1, 0.4, 0.9, 0.7]):
                    if tt + j * noire / 2 < b: B.add(tt + j * noire / 2, taiko(0.55 * pat + 0.25, 0.95), 0.9, (j % 2 - 0.5) * 0.5)
                for j in range(16):
                    if tt + j * noire / 4 < b: B.add(tt + j * noire / 4, shime(0.3 if j % 4 else 0.55), 1.0, 0.4)
                for j in range(2):
                    n = theme[(i * 2 + j) % len(theme)]
                    if tt + j * noire * 2 < b: B.add(tt + j * noire * 2, cordes([n], noire * 1.9, 0.4, att=0.04, brillance=5500), 0.9, 0.1)
            if typ == 'final': B.add(b - 1.5, riser(1.5, 0.9))
        elif typ == 'charge':
            B.add(a, cordes(['D2', 'D3'], d, 0.5, att=0.5, brillance=1800), 1.0)
            tr = cordes(['A3', 'D4', 'F4'], d, 0.35, att=1.0, brillance=4000)
            tr *= 0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 12 * T(len(tr) / SR)))   # tremolo
            B.add(a, tr, 1.0)
            B.add(a, choeur(['D3', 'A3', 'D4'], d, 0.45, att=1.5), 1.0)
            for i, tt in enumerate(np.arange(a, b, noire)):
                B.add(tt, taiko(0.6 if i % 2 == 0 else 0.35, 0.8), 0.9)
            B.add(50.3, boom(0.6, 1.5, 50), 1.0)
            B.add(b - 1.6, riser(1.6, 0.8))
        elif typ == 'silence':
            t = T(d); ton = np.sin(2 * np.pi * 5200 * t) * 0.012 * np.exp(-t * 1.2) * np.minimum(1, t / 0.3)
            B.add(a + 0.4, ton, 1.0)
        elif typ == 'apres':
            B.add(a, cordes(['D3', 'F3', 'A3'], d, 0.25, att=1.5, brillance=1500), 1.0)
            B.add(a + 0.5, choeur(['A3'], d - 0.5, 0.2, att=2.0), 1.0)
            for i, n in enumerate(['D5', 'C5', 'A4', 'F4']):
                B.add(a + 0.6 + i * 0.8, reverb(boite(n, 0.4), 2.5, 0.5), 1.0)
        elif typ == 'titre':
            B.add(a + 0.2, boom(1.0, 3.0, 42), 1.0)
            B.add(a + 0.2, taiko(1.2, 0.8), 1.0)
            for i, (ch, bs) in enumerate([(['D3', 'F3', 'A3'], 'D2'), (['Bb2', 'D3', 'F3'], 'Bb1'), (['F3', 'A3', 'C4'], 'F2'), (['A2', 'C#3', 'E3'], 'A1')]):
                tt = a + 0.2 + i * 1.15
                B.add(tt, cordes(ch, 1.2, 0.5, att=0.1, brillance=3500), 1.0)
                B.add(tt, choeur([n.replace('3', '4').replace('2', '4') for n in ch], 1.2, 0.4, att=0.15), 1.0)
                B.add(tt, cuivres(ch, 0.5, 0.7)); B.add(tt, basse(bs, 1.1))
                B.add(tt, taiko(0.8, 0.9), 0.9)
    a = B.a
    # fondu de fin + coupure franche au choc (silence)
    t = np.arange(a.shape[1]) / SR
    a *= np.clip((70.0 - t) / 1.2, 0, 1)
    coupe = (t >= 58.62) & (t < 59.0)
    a[:, coupe] *= 0.0
    return reverb(a, 1.8, 0.18)

# ---------------------------------------------------------------- bruitages
def whoosh(g=1.0, d=0.38, f0=400, f1=2500):
    t = T(d); n = bruit(d); out = np.zeros_like(t)
    seg = 8
    for i in range(seg):
        a, b = int(i * len(t) / seg), int((i + 1) * len(t) / seg); k = i / (seg - 1)
        fc = f0 + (f1 - f0) * np.sin(np.pi * k)
        out[a:b] = filt(n, 'bp', (fc * 0.6, fc * 1.6))[a:b]
    return out * np.sin(np.pi * t / d) ** 1.5 * g * 0.8
def impact(g=1.0, lourd=False):
    d = 1.2 if lourd else 0.5; t = T(d)
    sub = np.sin(2 * np.pi * np.cumsum((45 if lourd else 70) + 120 * np.exp(-t * 25)) / SR) * np.exp(-t * (4 if lourd else 9))
    crunch = filt(bruit(d), 'bp', (300, 2500)) * np.exp(-t * (14 if lourd else 22))
    clic = filt(bruit(d), 'hp', 3000) * np.exp(-t * 120) * 0.6
    a = sat((sub * 1.2 + crunch * 0.8 + clic) * g, 3.0 if lourd else 2.2)
    return reverb(a, 0.9, 0.12) if lourd else a
def tonnerre(g=1.0):
    d = 3.5; t = T(d)
    crack = filt(bruit(d), 'hp', 1500) * np.exp(-t * 18) * 0.6
    gr = filt(bruit(d), 'lp', 180) * (np.exp(-t * 1.1) * (0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 1.7 * t)))) * 1.6
    return reverb(sat((crack + gr) * g, 1.5), 3.0, 0.3)
def vent(g=1.0, d=4.0):
    t = T(d); n = filt(bruit(d), 'bp', (250, 1400))
    return n * (0.5 + 0.5 * np.sin(2 * np.pi * 0.35 * t) ** 2) * np.minimum(1, t / 0.8) * np.minimum(1, (d - t) / 1.0) * g * 0.25
def shing(g=1.0):
    d = 1.2; t = T(d); a = np.zeros_like(t)
    for f in (3150, 4420, 5960, 7300, 9100): a += np.sin(2 * np.pi * f * t + R.random() * 6) * np.exp(-t * (3 + f / 2500))
    a += filt(bruit(d), 'hp', 5000) * np.exp(-t * 40) * 0.5
    return reverb(a * g * 0.18, 1.5, 0.3)
def elec(g=1.0, d=0.7):
    t = T(d); a = np.zeros_like(t)
    for _ in range(int(d * 60)):
        i = R.integers(0, len(t) - 600); l = R.integers(80, 600)
        a[i:i + l] += R.standard_normal(l) * np.exp(-np.arange(l) / (l / 4)) * R.uniform(0.3, 1)
    a = filt(a, 'hp', 1200)
    buzz = filt(saw(120 + 30 * np.sin(2 * np.pi * 7 * t), t), 'bp', (300, 3000)) * 0.25 * (R.random(len(t)) > 0.3)
    return (a * 0.7 + buzz) * np.minimum(1, t / 0.01) * np.minimum(1, (d - t) / 0.1) * g * 0.6
def glisse(g=1.0, d=1.3):
    t = T(d); n = filt(bruit(d), 'bp', (700, 3500))
    gr = (R.random(len(t)) > 0.92) * R.standard_normal(len(t)) * 2
    return (n + filt(gr, 'bp', (1500, 6000)) * 0.5) * np.exp(-t * 1.8) * np.minimum(1, t / 0.02) * g * 0.5
def debris(g=1.0, d=1.6, n=40):
    out = np.zeros(int(d * SR))
    for _ in range(n):
        tt = R.random() ** 1.6 * (d - 0.15); i = int(tt * SR); x = T(0.08)
        c = np.sin(2 * np.pi * R.uniform(800, 3500) * x) * np.exp(-x * 80) * R.uniform(0.2, 1)
        out[i:i + len(c)] += c
    return out * g * 0.4
def feu(g=1.0, d=1.2):
    t = T(d); n = filt(bruit(d), 'lp', 1400)
    cr = filt((R.random(len(t)) > 0.996) * R.standard_normal(len(t)) * 4, 'hp', 2000)
    fl = 0.6 + 0.4 * filt(np.abs(bruit(d)), 'lp', 8) * 3
    return (n * fl + cr * 0.4) * np.minimum(1, t / 0.15) * np.minimum(1, (d - t) / 0.3) * g * 0.7
def rayon(g=1.0, d=4.0):
    t = T(d); f = 90 + 8 * np.sin(2 * np.pi * 6 * t)
    a = filt(saw(f, t) + saw(f * 1.5, t) * 0.5 + saw(f * 2.01, t) * 0.4, 'lp', 2500) * 0.5
    a += filt(bruit(d), 'bp', (500, 5000)) * 0.4 * (0.7 + 0.3 * np.sin(2 * np.pi * 13 * t))
    return sat(a * np.minimum(1, t / 0.08) * np.minimum(1, (d - t) / 0.1) * g, 1.8) * 0.8
def souvenir(g=1.0):
    d = 2.5; out = np.zeros(int(d * SR))
    for i, n in enumerate(['A6', 'E6', 'C#6', 'A5', 'E5']):
        x = boite(n, 0.4); j = int(i * 0.07 * SR); out[j:j + len(x)] += x[: len(out) - j]
    return reverb(out[::-1] * g, 2.5, 0.5)
def teleport(g=1.0):
    d = 0.35; t = T(d)
    return (whoosh(1.0, d, 4000, 500)[::-1] * 0.7 + np.sin(2 * np.pi * np.cumsum(2500 - 2000 * t / d) / SR) * np.exp(-t * 8) * 0.2) * g

def mx(*xs, decal=None):
    """additionne des sons de longueurs differentes (decal = retard en s de chacun)"""
    decal = decal or [0] * len(xs)
    n = max(int(d * SR) + len(x) for x, d in zip(xs, decal)); out = np.zeros(n)
    for x, d in zip(xs, decal): i = int(d * SR); out[i:i + len(x)] += x
    return out

def bruitage(typ, g):
    if typ == 'vent': return vent(g)
    if typ == 'tonnerre': return tonnerre(g)[0]
    if typ == 'stinger': return mx(taiko(1.0) * 0.8, cuivres(['D3', 'A3', 'D4'], 0.4, 0.8) * 0.8)
    if typ == 'shing': return shing(g)[0]
    if typ == 'tension':
        t = T(1.5); return np.sin(2 * np.pi * 55 * t) * (t / 1.5) ** 2 * 0.5 * g + filt(bruit(1.5), 'bp', (100, 400)) * (t / 1.5) ** 2 * 0.3 * g
    if typ == 'whoosh': return whoosh(g)
    if typ == 'sol': return mx(impact(0.5 * g), debris(0.5 * g, 0.8, 12))
    if typ == 'impact': return impact(g)
    if typ == 'impactLourd': return impact(g, True)[0]
    if typ == 'onde': return mx(boom(0.5 * g, 1.6, 60), whoosh(0.6 * g, 0.7, 200, 1500))
    if typ == 'elec': return elec(g)
    if typ == 'elecLong': return elec(g * 0.8, 3.0)
    if typ == 'glisse': return glisse(g)
    if typ == 'cratere': return mx(boom(1.0 * g, 2.5, 45), debris(1.0 * g, 2.0, 60), decal=[0, 0.15])
    if typ == 'teleport': return teleport(g)
    if typ == 'rocher': return mx(impact(g, True)[0], debris(1.2 * g, 1.6, 70))
    if typ == 'souvenir': return souvenir(g)[0]
    if typ == 'montee': return riser(0.6, g)
    if typ == 'explosionAura': return mx(boom(g, 2.0, 50), elec(0.8 * g, 1.5))
    if typ == 'feu': return feu(g, 1.2)
    if typ == 'feuLong': return feu(g, 3.4)
    if typ == 'rayon': return rayon(g, 4.0 if g > 1.05 else 1.5)
    if typ == 'choc': return mx(impact(g, True)[0], elec(g, 1.0))
    if typ == 'explosion':
        b = boom(1.6 * g, 3.0, 38); i = int(0.4 * SR); b[i:] *= np.exp(-np.arange(len(b) - i) / SR * 40); return b
    if typ == 'disparition': return mx(whoosh(0.8 * g, 0.9, 3000, 300)[::-1], shing(0.6 * g)[0])
    if typ == 'titre': return taiko(1.0 * g) * 0.6
    raise ValueError(typ)

# ---------------------------------------------------------------- mixage
def main(sortie):
    D, cues, sfx, sections = lire_cues()
    print('musique...', flush=True)
    M = musique(D, sections)
    print('bruitages...', flush=True)
    S = Bus(D)
    for t, typ, g in sfx:
        x = bruitage(typ, g)
        if x.ndim == 2: x = x[0]
        p = {'whoosh': R.uniform(-0.5, 0.5), 'impact': R.uniform(-0.3, 0.3)}.get(typ, 0.0)
        S.add(t, fondu(x, 0.001, 0.03), 0.8, p)
    print('voix...', flush=True)
    V = Bus(D)
    infos = json.load(open(os.path.join(RACINE, 'voix', 'voix.json'), encoding='utf-8'))
    for vid, t in cues:
        w, sr = sf.read(os.path.join(RACINE, 'voix', 'wav', f'{vid}.wav'), dtype='float32')
        if w.ndim > 1: w = w.mean(axis=1)
        assert sr == SR, sr
        p = {'vorax': 0.12, 'kael': -0.12, 'mira': 0.0}[infos[vid]['perso']]
        g = 0.55 if vid.endswith(('hah', 'ugh', 'hmph')) else 0.75 if 'cri' in vid else 1.0
        V.add(t, w, g, p)
    # ducking : la musique et les bruitages baissent sous les voix
    env = np.abs(V.a).max(axis=0); env = np.maximum(filt(env, 'lp', 4), 0)
    duck = 1 - 0.85 * np.clip(env / 0.06, 0, 1)
    n = min(M.shape[1], S.a.shape[1], V.a.shape[1])
    mix = M[:, :n] * 0.55 * duck[:n] + S.a[:, :n] * 0.9 * (0.2 + 0.8 * duck[:n]) + V.a[:, :n] * 1.6
    mix = mix[:, : int(D * SR)]
    mix = sat(mix / (np.abs(mix).max() + 1e-9) * 1.1, 1.2) * 0.9
    sf.write(sortie, mix.T.astype(np.float32), SR, subtype='PCM_24')
    print('ecrit', sortie, mix.shape[1] / SR, 's')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(RACINE, '..', 'out', 'mix_brut.wav'))
