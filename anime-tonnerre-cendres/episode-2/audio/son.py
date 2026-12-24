"""Episode 2 — bande son complete (musique synthetisee + bruitages + voix), calee sur js/cues.js.
Usage : python3 audio/son.py sortie.wav
Tout est synthetise ici (numpy/scipy) : aucun echantillon externe.
"""
import json, os, re, sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
from scipy import signal

SR = 48000
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
R = np.random.default_rng(7)

# ---------------------------------------------------------------- lecture de cues.js (sans Node)
def lire_cues():
    """lit js/cues.js avec Node (les instants y sont calcules a partir du decoupage en plans)"""
    import subprocess
    url = 'file://' + os.path.join(RACINE, 'js', 'cues.js')
    j = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
        f"const m = await import('{url}'); console.log(JSON.stringify({{D: m.DUREE, V: m.VOIX_CUES, S: m.SFX, M: m.MUSIQUE, T0: m.T0}}))"]))
    return j['D'], j['V'], [tuple(x) for x in j['S']], [tuple(x) for x in j['M']], j['T0']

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

# ---------------------------------------------------------------- nouveaux instruments (episode 2)
def guitare(notes, d, g=1.0, mute=False):
    """guitare saturee : accord de puissance (fondamentale + quinte + octave), tres saturee, coupe-haut"""
    t = T(d + 0.15); out = np.zeros_like(t)
    for n in notes:
        for det in (-0.07, 0.07): out += saw(hz(n) * 2 ** (det / 12), t, R.random())
    out = filt(out, 'hp', 90)
    e = np.minimum(1, t / 0.004) * (np.exp(-t * 9) if mute else np.where(t > d, np.exp(-(t - d) * 25), 1) * (0.75 + 0.25 * np.exp(-t * 3)))
    a = np.tanh(out * e * 6.0) * 0.5
    a = filt(filt(a, 'lp', 3800 if not mute else 1800), 'bp', (120, 5000))
    return a * g
def kick(g=1.0):
    d = 0.4; t = T(d); f = 50 + 140 * np.exp(-t * 40)
    return sat((np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) + filt(bruit(d), 'hp', 2000) * np.exp(-t * 200) * 0.3) * g, 1.5)
def snare(g=1.0):
    d = 0.35; t = T(d)
    return (np.sin(2 * np.pi * 200 * t) * np.exp(-t * 22) * 0.5 + filt(bruit(d), 'bp', (1500, 9000)) * np.exp(-t * 16)) * g * 0.6
def charley(g=1.0, ouvert=False):
    d = 0.4 if ouvert else 0.08; t = T(d)
    return filt(bruit(d), 'hp', 7000) * np.exp(-t * (8 if ouvert else 60)) * g * 0.3
def crash(g=1.0):
    d = 2.2; t = T(d)
    return filt(bruit(d), 'hp', 4000) * np.exp(-t * 2.2) * g * 0.35
def piano(n, d=2.5, g=1.0):
    t = T(d); f = hz(n); a = np.zeros_like(t)
    for k, amp in enumerate((1, 0.5, 0.25, 0.14, 0.08, 0.05)):
        a += amp * np.sin(2 * np.pi * f * (k + 1) * (1 + 0.0004 * k * k) * t) * np.exp(-t * (1.4 + k * 0.9))
    return a * np.minimum(1, t / 0.003) * g * 0.35
def pizz(n, g=1.0):
    d = 0.35; t = T(d); f = hz(n)
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 14) * g * 0.45
def koto(n, g=1.0, d=1.4):
    """corde pincee (Karplus-Strong simplifie)"""
    f = hz(n); N = int(SR / f); buf = R.uniform(-1, 1, N); out = np.zeros(int(d * SR))
    for i in range(len(out)):
        out[i] = buf[i % N]; buf[i % N] = 0.996 * 0.5 * (buf[i % N] + buf[(i + 1) % N])
    return filt(out, 'lp', 5000) * g * 0.5
def flute(n, d, g=1.0):
    t = T(d + 0.3); f = hz(n) * (1 + 0.006 * np.sin(2 * np.pi * 5 * t) * np.minimum(1, t / 0.6))
    a = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.15 * np.sin(4 * np.pi * np.cumsum(f) / SR) + filt(bruit(d + 0.3), 'bp', (hz(n) * 0.9, hz(n) * 2.5)) * 0.15
    return a * np.minimum(1, t / 0.12) * np.where(t > d, np.exp(-(t - d) * 10), 1) * g * 0.3
def pad_grave(notes, d, g=1.0):
    return cordes(notes, d, g, att=min(1.5, d * 0.4), brillance=700)

# themes (en temps : 1 = une noire)
THEME_KAEL = [('D5', 1), ('A4', 0.5), ('D5', 0.5), ('F5', 1), ('E5', 0.5), ('D5', 0.5), ('C5', 1), ('D5', 1),
              ('F5', 1), ('G5', 0.5), ('A5', 1.5), ('G5', 0.5), ('F5', 0.5), ('E5', 1), ('D5', 2)]
MOTIF_OMBRE = [('D3', 1.5), ('Eb3', 0.5), ('D3', 1), ('Ab2', 2), ('G2', 1), ('Ab2', 2)]
PROG_K = [['D3', 'F3', 'A3'], ['Bb2', 'D3', 'F3'], ['C3', 'E3', 'G3'], ['A2', 'C#3', 'E3']]
BAS_K = ['D2', 'Bb1', 'C2', 'A1']
PROG_O = [['D3', 'F3', 'Ab3'], ['Eb3', 'G3', 'Bb3'], ['D3', 'F3', 'A3'], ['C#3', 'E3', 'G3']]
BAS_O = ['D2', 'Eb2', 'D2', 'C#2']
def octave(n, k):
    m = re.match(r'([A-G][#b]?)(-?\d)', n); return f'{m.group(1)}{int(m.group(2)) + k}'

def melodie(B, a, b, theme, bpm, inst, g=1.0, oct=0, pan_=0.0):
    noire = 60 / bpm; tt = a; i = 0
    while tt < b - 0.05:
        n, l = theme[i % len(theme)]; d = min(l * noire, b - tt)
        B.add(tt, inst(octave(n, oct), d, g), 1.0, pan_); tt += l * noire; i += 1

def batterie_rock(B, a, b, bpm, g=1.0, double=True):
    noire = 60 / bpm
    for i, tt in enumerate(np.arange(a, b - 0.02, noire / 2)):
        j = i % 8
        if j in (0, 3, 4) or (double and j == 7): B.add(tt, kick(0.9 * g))
        if j in (2, 6): B.add(tt, snare(0.9 * g), 1.0, 0.1)
        B.add(tt, charley(0.6 * g, ouvert=(j == 7)), 1.0, 0.35)

def musique(D, sections, sfx, cris):
    B = Bus(D)
    for a, b, typ in sections:
        d = b - a
        if d <= 0.01: continue
        if typ == 'stingerIntro':
            B.add(a, boom(0.8, 2.0, 44)); B.add(a, cuivres(['D3', 'A3', 'D4'], 0.6, 0.9)); B.add(a, crash(0.8))
            B.add(a + 0.3, choeur(['D4', 'A4'], d - 0.3, 0.3, att=0.3), 0.7)
            melodie(B, a + 1.75, b, [('D4', 1), ('F4', 1), ('E4', 1), ('A3', 1)], 100, lambda n, dd, gg: pad_grave([n], dd, gg), 0.5)
        elif typ == 'nuitTension':
            B.add(a, pad_grave(['D2', 'A2'], d, 0.6))
            for i, tt in enumerate(np.arange(a, b, 60 / 170 / 2)):
                B.add(tt, shime(0.25 + 0.35 * (tt - a) / d), 1.0, 0.3)
            for tt in np.arange(a, b, 60 / 170 * 2): B.add(tt, taiko(0.5, 0.9), 0.8)
            B.add(b - 1.0, riser(1.0, 0.7))
        elif typ == 'combatRock':      # combat 1 : rock / taiko 170 BPM, guitare
            bpm = 170; noire = 60 / bpm; mes = noire * 4
            B.add(a, crash(1.0)); B.add(a, boom(0.5, 1.2, 55))
            for i, tt in enumerate(np.arange(a, b - 0.02, mes)):
                k = i % 4; dd = min(mes, b - tt); ch = PROG_K[k]
                for j in range(8):
                    if tt + j * noire / 2 < b: B.add(tt + j * noire / 2, guitare([ch[0], ch[2]], noire / 2, 0.55, mute=(j % 4 != 0)), 1.0, -0.35)
                B.add(tt, guitare([ch[0], ch[2]], dd * 0.95, 0.35), 1.0, 0.35)
                B.add(tt, basse(BAS_K[k], dd * 0.95, 1.1))
                B.add(tt, ostinato(octave(ch[0], 1), dd, bpm, 0.25), 1.0, 0.2)
                for j in (0, 3, 6):
                    if tt + j * noire / 2 < b: B.add(tt + j * noire / 2, taiko(0.6, 1.0), 0.7, -0.2)
            batterie_rock(B, a, b, bpm, 1.0)
            melodie(B, a + mes * 2, b, THEME_KAEL, bpm, lambda n, dd, gg: cuivres([n], dd * 0.9, gg), 0.55, oct=-1)
        elif typ == 'gag':
            for i, n in enumerate(['D5', 'A4', 'D5', 'E5', 'F5', 'E5', 'D5', 'A4', 'Bb4', 'A4', 'G4', 'A4']):
                tt = a + i * 0.2
                if tt < a + 2.1: B.add(tt, pizz(n, 0.8), 1.0, (i % 2 - 0.5) * 0.4)
            B.add(a + 2.25, cordes(['D5', 'A5'], 0.3, 0.3, att=0.01, brillance=6000))   # "dzing" au moment du coup
        elif typ == 'menace':
            B.add(a, pad_grave(['D1', 'D2'], d, 0.9))
            B.add(a, choeur(['D3', 'Ab3'], d, 0.35, att=1.0), 1.0)
            melodie(B, a + 0.2, b, MOTIF_OMBRE, 80, lambda n, dd, gg: cuivres([n, octave(n, -1)], dd, gg), 0.8)
            for tt in np.arange(a, b, 60 / 80 * 2): B.add(tt, taiko(0.7, 0.6), 0.8)
        elif typ == 'opening':          # generique : theme de Kael, orchestre + rock
            bpm = 150; noire = 60 / bpm; mes = noire * 4
            B.add(a, boom(1.0, 2.0, 42)); B.add(a, crash(1.0))
            for i, tt in enumerate(np.arange(a, b - 0.02, mes)):
                k = i % 4; dd = min(mes, b - tt); ch = PROG_K[k]
                B.add(tt, cordes(ch, dd, 0.5, att=0.05, brillance=4200), 0.9, -0.3)
                B.add(tt, guitare([ch[0], octave(ch[0], 1)], dd * 0.95, 0.4), 1.0, 0.35)
                B.add(tt, choeur([octave(n, 1) for n in ch], dd, 0.3, att=0.1), 1.0)
                B.add(tt, basse(BAS_K[k], dd * 0.95, 1.2))
            batterie_rock(B, a, b, bpm, 1.0)
            melodie(B, a, b, THEME_KAEL, bpm, lambda n, dd, gg: cordes([n], dd * 0.95, gg, att=0.03, brillance=6000), 0.6)
            melodie(B, a, b, THEME_KAEL, bpm, lambda n, dd, gg: cuivres([n], dd * 0.9, gg), 0.45, oct=-1)
            B.add(b - 0.05, crash(0.6))
        elif typ == 'temple':
            B.add(a, pad_grave(['D3', 'A3'], d, 0.35))
            for i, n in enumerate(['D5', 'A4', 'C5', 'D5', 'F5', 'E5', 'D5', 'A4', 'G4', 'A4', 'D5']):
                tt = a + 0.2 + i * 0.6
                if tt < b - 0.2: B.add(tt, koto(n, 0.6), 1.0, (i % 3 - 1) * 0.3)
            B.add(a + 1.3, flute('A5', min(3, d - 1.3), 0.6))
            melodie(B, a + 2.5, b, MOTIF_OMBRE, 70, lambda n, dd, gg: choeur([octave(n, 1)], dd, gg, att=0.4), 0.35)
        elif typ == 'silence':
            t = T(d); B.add(a, np.sin(2 * np.pi * 4800 * t) * 0.006 * np.minimum(1, t / 0.4), 1.0)
        elif typ == 'combatSombre':     # combat 2 : lourd, choeur sombre, cuivres graves, se delite a la fin
            bpm = 140; noire = 60 / bpm; mes = noire * 4
            for i, tt in enumerate(np.arange(a, b - 0.02, mes)):
                k = i % 4; dd = min(mes, b - tt); ch = PROG_O[k]; fin = (tt - a) / d
                B.add(tt, choeur(ch, dd, 0.45 * (1 - 0.5 * fin), att=0.15), 1.0)
                B.add(tt, cuivres([octave(ch[0], -1), ch[0]], noire * 1.5, 0.8))
                B.add(tt, basse(BAS_O[k], dd * 0.95, 1.2))
                B.add(tt, guitare([octave(ch[0], 0)], dd * 0.9, 0.35 * (1 - fin)), 1.0, 0.3)
                for j, pat in enumerate([1, 0, 0.5, 0.8, 1, 0, 0.6, 0.4]):
                    if pat and tt + j * noire / 2 < b and R.random() > fin * 0.6: B.add(tt + j * noire / 2, taiko(0.7 * pat, 0.75), 0.9, (j % 2 - 0.5) * 0.4)
            melodie(B, a, b, MOTIF_OMBRE, bpm, lambda n, dd, gg: cuivres([n, octave(n, 1)], dd, gg), 0.6)
            B.add(b - 1.2, riser(1.2, 0.5))
        elif typ == 'eyecatch':
            for i, n in enumerate(['D5', 'F5', 'A5', 'D6']): B.add(a + 0.9 + i * 0.07, boite(n, 0.6))
        elif typ == 'creux':
            B.add(a, pad_grave(['D2', 'F2'], d, 0.35))
            for i, n in enumerate(['A4', 'F4', 'D4', 'E4', 'C#4', 'D4']):
                tt = a + 0.6 + i * 1.1
                if tt < b: B.add(tt, reverb(piano(n, 2.5, 0.8), 2.5, 0.4), 1.0, (i % 2 - 0.5) * 0.3)
        elif typ == 'emotion':          # piano + cordes : theme de Kael lent
            B.add(a, cordes(['D4', 'F4', 'A4'], d, 0.22, att=1.2, brillance=2500), 1.0)
            B.add(a, cordes(['D3', 'A3'], d, 0.25, att=1.2, brillance=1500), 1.0)
            melodie(B, a + 0.2, b, THEME_KAEL, 92, lambda n, dd, gg: reverb(piano(n, max(dd, 1.2), gg), 2.4, 0.4), 0.8)
        elif typ == 'montee':
            B.add(a, cordes(['D3', 'A3', 'D4'], d, 0.3, att=d * 0.8, brillance=3500), 1.0)
            B.add(a, choeur(['D4', 'A4'], d, 0.35, att=d * 0.9), 1.0)
            tt = a + 0.2
            while tt < b - 0.05:
                k = (tt - a) / d; B.add(tt, taiko(0.3 + 0.6 * k, 0.9)); tt += max(0.07, 0.4 * (1 - k) ** 1.5)
            B.add(b - min(d, 3.0), riser(min(d, 3.0), 1.0))
        elif typ in ('drop', 'final', 'duo'):
            bpm = 160 if typ != 'duo' else 150; noire = 60 / bpm; mes = noire * 4
            if typ != 'duo': B.add(a, boom(1.2, 2.5, 38)); B.add(a, crash(1.2))
            prog = PROG_K
            for i, tt in enumerate(np.arange(a, b - 0.02, mes)):
                k = i % 4; dd = min(mes, b - tt); ch = prog[k]
                B.add(tt, cordes(ch, dd, 0.55, att=0.04, brillance=4500), 0.9, -0.3)
                B.add(tt, choeur([octave(n, 1) for n in ch], dd, 0.4, att=0.1), 1.0)
                B.add(tt, guitare([ch[0], octave(ch[0], 1)], dd * 0.95, 0.45), 1.0, 0.35)
                B.add(tt, basse(BAS_K[k], dd * 0.95, 1.3))
                for j, pat in enumerate([1, 0.4, 0.8, 0.4, 1, 0.4, 0.9, 0.7]):
                    if tt + j * noire / 2 < b: B.add(tt + j * noire / 2, taiko(0.5 * pat + 0.25, 0.95), 0.8, (j % 2 - 0.5) * 0.5)
            batterie_rock(B, a, b, bpm, 0.9)
            melodie(B, a, b, THEME_KAEL, bpm, lambda n, dd, gg: cuivres([n, octave(n, -1)], dd * 0.95, gg), 0.6)
            melodie(B, a, b, THEME_KAEL, bpm, lambda n, dd, gg: cordes([octave(n, 1)], dd, gg, att=0.03, brillance=7000), 0.35)
            if typ in ('duo', 'final'):   # le motif de Vorax/l'ombre en contrepoint (themes fusionnes)
                melodie(B, a, b, MOTIF_OMBRE, bpm, lambda n, dd, gg: choeur([n, octave(n, 1)], dd, gg, att=0.05), 0.4)
            if typ == 'final': B.add(b - 0.05, boom(1.0, 2.0, 40))
        elif typ == 'charge':
            B.add(a, pad_grave(['D1', 'D2'], d, 1.0))
            tr = cordes(['D4', 'Eb4', 'Ab4'], d, 0.35, att=0.6, brillance=4000)
            tr *= 0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 12 * T(len(tr) / SR)))
            B.add(a, tr, 1.0)
            melodie(B, a, b, MOTIF_OMBRE, 110, lambda n, dd, gg: cuivres([n, octave(n, -1)], dd, gg), 0.9)
            B.add(a, choeur(['D3', 'Ab3', 'D4'], d, 0.5, att=0.8), 1.0)
            for i, tt in enumerate(np.arange(a, b, 60 / 110)): B.add(tt, taiko(0.7 if i % 2 == 0 else 0.4, 0.7))
            B.add(b - 1.4, riser(1.4, 1.0))
        elif typ == 'apaise':
            B.add(a, cordes(['D4', 'F4', 'A4'], d, 0.2, att=1.0, brillance=2200), 1.0)
            melodie(B, a + 0.5, b, THEME_KAEL[8:], 84, lambda n, dd, gg: flute(n, dd * 0.95, gg), 0.6)
            melodie(B, a + 0.5, b, [('D3', 4), ('Bb2', 4), ('F3', 4)], 84, lambda n, dd, gg: reverb(piano(n, dd, gg), 2.0, 0.3), 0.5)
        elif typ == 'suspense':
            t = T(d); dr = filt(saw(36.7, t) + saw(37.2, t), 'lp', 200) * 0.5 * np.minimum(1, t / 1.0)
            B.add(a, dr, 1.0)
            B.add(a + 0.3, cordes(['D5', 'Eb5'], d - 0.3, 0.18, att=2.0, brillance=6000), 1.0)
            melodie(B, a + 2.2, b, MOTIF_OMBRE, 60, lambda n, dd, gg: choeur([n, octave(n, 1)], dd, gg, att=0.5), 0.45)
        elif typ == 'ending':
            melodie(B, a, b, THEME_KAEL, 120, lambda n, dd, gg: reverb(piano(n, max(dd, 1.0), gg), 2.0, 0.35), 0.7)
            B.add(a, cordes(['D3', 'F3', 'A3'], d, 0.25, att=0.6, brillance=2500), 1.0)
            for tt in np.arange(a, b, 0.5): B.add(tt, guitare(['D3'], 0.25, 0.15, mute=True), 1.0, 0.3)
        elif typ == 'prochain':
            bpm = 170; noire = 60 / bpm
            batterie_rock(B, a, b - 0.6, bpm, 0.9)
            for i, tt in enumerate(np.arange(a, b - 0.6, noire * 2)):
                ch = PROG_K[i % 4]; B.add(tt, guitare([ch[0], octave(ch[0], 1)], noire * 1.9, 0.45), 1.0, 0.3); B.add(tt, basse(BAS_K[i % 4], noire * 1.9, 1.1))
            melodie(B, a, b - 0.6, THEME_KAEL, bpm, lambda n, dd, gg: cuivres([n], dd * 0.9, gg), 0.5, oct=-1)
            B.add(b - 0.6, boom(0.9, 1.5, 42)); B.add(b - 0.6, crash(0.8))
    # accents synchronises sur les gros impacts pendant les combats
    for t, ty, g in sfx:
        if ty in ('impactLourd', 'mur', 'explosion', 'choc', 'cratere'):
            B.add(t, taiko(0.9, 0.8), 0.9); B.add(t, crash(0.5))
    a = B.a; tt = np.arange(a.shape[1]) / SR
    # silence bref juste avant chaque cri (puis le cri tombe dans le vide), et pas de coup sur la 1re syllabe
    for t0 in cris:
        m = (tt > t0 - 0.32) & (tt < t0 + 0.4); a[:, m] *= 0.25
    a *= np.clip((D - tt) / 0.6, 0, 1)
    return reverb(a, 1.6, 0.16)
# ---------------------------------------------------------------- nouveaux bruitages (episode 2)
def bonk(g=1.0):   # coup comique, creux
    d = 0.5; t = T(d); f = 900 * np.exp(-t * 9) + 180
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8) + filt(bruit(d), 'bp', (800, 3000)) * np.exp(-t * 60) * 0.4) * g * 0.7
def pouf(g=1.0):
    d = 0.6; t = T(d); return filt(bruit(d), 'lp', 900) * np.exp(-t * 7) * np.minimum(1, t / 0.02) * g * 0.6
def parade(g=1.0):  # choc metallique
    d = 1.0; t = T(d); a = np.zeros_like(t)
    for f in (1180, 1735, 2410, 3220, 4410): a += np.sin(2 * np.pi * f * t + R.random() * 6) * np.exp(-t * (6 + f / 900))
    return mx(impact(0.7 * g), reverb(a * 0.25 * g, 0.8, 0.2)[0])
def rafale(g=1.0):
    return mx(*[impact(0.55 * g) for _ in range(6)], decal=[i * 0.085 for i in range(6)])
def coeur(g=1.0):
    def bat(gg):
        d = 0.3; t = T(d); return np.sin(2 * np.pi * np.cumsum(45 + 30 * np.exp(-t * 30)) / SR) * np.exp(-t * 14) * gg
    return sat(mx(bat(1.0 * g), bat(0.7 * g), decal=[0, 0.22]) * 1.4, 1.5)
def cloche(g=1.0):
    d = 4.0; t = T(d); a = np.zeros_like(t)
    for f, k in ((220, 1), (440 * 1.19, 0.5), (660 * 1.02, 0.35), (880 * 1.33, 0.2)): a += k * np.sin(2 * np.pi * f * t) * np.exp(-t * (0.8 + f / 900))
    return reverb(a * g * 0.35, 3.0, 0.35)[0]
def cercle(g=1.0):  # cercle magique : scintillement cristallin + bourdonnement qui monte
    d = 1.8; t = T(d); a = np.zeros_like(t)
    for _ in range(26):
        i = int(R.random() * (len(t) - SR * 0.5)); x = T(0.5); c = np.sin(2 * np.pi * R.uniform(2500, 7000) * x) * np.exp(-x * 9)
        a[i:i + len(c)] += c * R.uniform(0.2, 0.6)
    hum = (np.sin(2 * np.pi * np.cumsum(110 + 110 * t / d) / SR) + 0.5 * np.sin(2 * np.pi * np.cumsum(165 + 165 * t / d) / SR)) * np.minimum(1, t / 0.3) * 0.35
    return reverb((a * 0.2 + hum) * np.minimum(1, (d - t) / 0.2) * g, 1.5, 0.3)[0]
def chaines(g=1.0):
    d = 1.2; out = np.zeros(int(d * SR))
    for k in range(18):
        i = int((k * 0.06 + R.random() * 0.02) * SR); x = T(0.15); c = sum(np.sin(2 * np.pi * f * x) for f in R.uniform(2000, 6000, 3)) * np.exp(-x * 40)
        out[i:i + len(c)] += c * 0.25
    return out * g
def gravite(g=1.0):
    d = 1.8; t = T(d); return sat(np.sin(2 * np.pi * np.cumsum(70 - 30 * t / d) / SR) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t)) * np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.3) * g, 1.8) * 0.8
def drone(g=1.0, d=3.0):
    t = T(d); return filt(saw(41, t) + saw(41.4, t), 'lp', 260) * np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.6) * g * 0.45
def goutte(g=1.0):
    d = 0.4; t = T(d); return np.sin(2 * np.pi * np.cumsum(900 + 1400 * np.exp(-t * 30)) / SR) * np.exp(-t * 18) * g * 0.35
def soin(g=1.0):
    out = np.zeros(int(2.5 * SR))
    for i, n in enumerate(['D6', 'F#6', 'A6', 'D7', 'A6']):
        x = boite(n, 0.4); j = int(i * 0.12 * SR); out[j:j + len(x)] += x[: len(out) - j]
    return reverb(out * g, 2.5, 0.5)[0]
def grondement(g=1.0, d=3.0):
    t = T(d); return filt(bruit(d), 'lp', 120) * np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.8) * (0.7 + 0.3 * np.sin(2 * np.pi * 1.3 * t)) * g * 2.0
def vroom(g=1.0):   # deflagration d'aura qui "decolle"
    d = 1.6; t = T(d); f = 60 * 2 ** (t / d * 3)
    a = filt(saw(f, t) + saw(f * 1.5, t), 'lp', 3000) * 0.4 + filt(bruit(d), 'bp', (300, 4000)) * 0.5
    return sat(mx(a * np.exp(-t * 1.2) * np.minimum(1, t / 0.01) * g, boom(0.9 * g, 1.8, 40)), 1.6)
def rugissement(g=1.0):  # dragon d'energie
    d = 1.8; t = T(d); f = 90 + 40 * np.sin(2 * np.pi * 3 * t) * np.exp(-t)
    voix_ = filt(saw(f, t) + saw(f * 1.01, t), 'bp', (200, 2200)) * 0.6
    souffle = filt(bruit(d), 'bp', (500, 2500)) * 0.5
    form = filt(voix_ + souffle, 'bp', (600, 1400)) * 0.8 + voix_ * 0.4
    return reverb(sat(form * np.minimum(1, t / 0.1) * np.exp(-t * 1.1) * g * 1.5, 1.8), 1.5, 0.3)[0]
def hexa(g=1.0):
    d = 1.5; t = T(d); return (np.sin(2 * np.pi * 523 * t) + np.sin(2 * np.pi * 784 * t) * 0.6 + np.sin(2 * np.pi * 1046 * t) * 0.3) * np.exp(-t * 2.5) * g * 0.25
def etincelle_s(g=1.0):
    return elec(0.7 * g, 0.25)
def ventre(g=1.0):  # gargouillis
    d = 1.3; t = T(d); f = 120 + 60 * np.sin(2 * np.pi * 2.2 * t) + 40 * np.sin(2 * np.pi * 7 * t)
    a = filt(saw(f, t), 'lp', 500) * (0.5 + 0.5 * np.sin(2 * np.pi * 3 * t) ** 2)
    return a * np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.2) * g * 0.6
def boomLointain(g=1.0):
    return filt(boom(1.2 * g, 3.5, 34), 'lp', 300) * 1.4
def film(g=1.0):
    d = 0.5; out = np.zeros(int(d * SR))
    for k in range(8): i = int(k * 0.06 * SR); x = T(0.01); out[i:i + len(x)] += filt(bruit(0.01), 'hp', 2000) * 0.4
    return out * g
def freeze(g=1.0):  # arret sur image : declic + souffle
    return mx(filt(bruit(0.03), 'hp', 2500) * 0.8, whoosh(0.5, 0.3, 3000, 800), boom(0.4, 0.8, 70)) * g
def atterrit(g=1.0): return mx(impact(0.8 * g, True)[0], debris(0.5 * g, 0.8, 15))
def pas_(g=1.0):
    return mx(*[filt(bruit(0.06), 'lp', 600) * np.exp(-T(0.06) * 40) * 0.6 for _ in range(4)], decal=[0, 0.45, 0.9, 1.35]) * g
def pluie_s(g=1.0, d=4.5):
    t = T(d); n = filt(bruit(d), 'bp', (800, 9000)) * 0.3 + filt((R.random(len(t)) > 0.995) * R.standard_normal(len(t)), 'hp', 3000) * 0.6
    return n * np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.6) * g * 0.5
def mur(g=1.0): return mx(impact(1.2 * g, True)[0], debris(1.3 * g, 1.6, 70), decal=[0, 0.05])

def bruitage(typ, g):
    T_ = {
        'vent': lambda: vent(g), 'tonnerre': lambda: tonnerre(g)[0], 'shing': lambda: shing(g)[0],
        'stinger': lambda: mx(taiko(1.0) * 0.8, cuivres(['D3', 'A3', 'D4'], 0.4, 0.8) * 0.8) * g,
        'whoosh': lambda: whoosh(g), 'impact': lambda: impact(g), 'impactLourd': lambda: impact(g, True)[0],
        'onde': lambda: mx(boom(0.5 * g, 1.6, 60), whoosh(0.6 * g, 0.7, 200, 1500)), 'elec': lambda: elec(g), 'elecLong': lambda: elec(g * 0.8, 2.0),
        'cratere': lambda: mx(boom(1.0 * g, 2.5, 45), debris(1.0 * g, 2.0, 60), decal=[0, 0.15]), 'teleport': lambda: teleport(g),
        'souvenir': lambda: souvenir(g)[0], 'montee': lambda: riser(0.8, g), 'explosionAura': lambda: mx(boom(g, 2.0, 50), elec(0.8 * g, 1.5)),
        'rayon': lambda: rayon(g, 2.4), 'choc': lambda: mx(impact(g, True)[0], elec(g, 1.4), rayon(0.8 * g, 2.0)),
        'explosion': lambda: mx(boom(1.8 * g, 3.5, 34), debris(1.0 * g, 2.5, 80), decal=[0, 0.1]),
        'disparition': lambda: mx(whoosh(0.8 * g, 0.9, 3000, 300)[::-1], shing(0.6 * g)[0]),
        'bonk': lambda: bonk(g), 'pouf': lambda: pouf(g), 'parade': lambda: parade(g), 'rafale': lambda: rafale(g), 'coeur': lambda: coeur(g),
        'cloche': lambda: cloche(g), 'cercle': lambda: cercle(g), 'chaines': lambda: chaines(g), 'gravite': lambda: gravite(g), 'drone': lambda: drone(g),
        'goutte': lambda: goutte(g), 'soin': lambda: soin(g), 'grondement': lambda: grondement(g), 'vroom': lambda: vroom(g), 'dragon': lambda: rugissement(g),
        'hexa': lambda: hexa(g), 'etincelle': lambda: etincelle_s(g), 'ventre': lambda: ventre(g), 'boomLointain': lambda: boomLointain(g), 'film': lambda: film(g),
        'freeze': lambda: freeze(g), 'atterrit': lambda: atterrit(g), 'pas': lambda: pas_(g), 'pluie': lambda: pluie_s(g), 'mur': lambda: mur(g),
        'feuNoir': lambda: filt(feu(g, 1.4), 'lp', 900) * 1.6, 'boomGrave': lambda: boom(g, 2.0, 36), 'eyecatch': lambda: shing(0.6 * g)[0],
        'coupe': lambda: np.zeros(4800),
    }
    if typ not in T_: raise ValueError(typ)
    x = T_[typ]()
    return x[0] if x.ndim == 2 else x

# ---------------------------------------------------------------- mixage
def lisse(env, att, rel):
    """suiveur d'enveloppe rapide (attaque / relachement en secondes)"""
    a1, r1 = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)); out = np.empty_like(env); y = 0.0
    # vectorise par blocs de 1 ms pour rester rapide
    pas = 48; blocs = env[: len(env) // pas * pas].reshape(-1, pas).max(axis=1); res = np.empty_like(blocs)
    a1, r1 = np.exp(-1 / (att * SR / pas)), np.exp(-1 / (rel * SR / pas))
    for i, v in enumerate(blocs):
        y = a1 * y + (1 - a1) * v if v > y else r1 * y + (1 - r1) * v; res[i] = y
    out = np.repeat(res, pas); return np.pad(out, (0, len(env) - len(out)), 'edge')

def main(sortie):
    D, cues, sfx, sections, T0 = lire_cues()
    cris = [c['t'] for c in cues if c.get('cri')]
    print('musique...', flush=True)
    M = musique(D, sections, sfx, cris)
    print('bruitages...', flush=True)
    S = Bus(D)
    for t, typ, g in sfx:
        x = bruitage(typ, g)
        p = {'whoosh': R.uniform(-0.5, 0.5), 'impact': R.uniform(-0.3, 0.3)}.get(typ, 0.0)
        S.add(t, fondu(x, 0.001, 0.03), 0.8, p)
    print('voix...', flush=True)
    V = Bus(D); VC = Bus(D)
    infos = json.load(open(os.path.join(RACINE, 'voix', 'voix.json'), encoding='utf-8'))
    PAN = {'vorax': 0.12, 'kael': -0.12, 'kael_enfant': -0.1, 'mira': 0.0, 'malvera': 0.15, 'roko': 0.2, 'zena': 0.25, 'ombre': 0.0, 'narrateur': 0.0}
    for c in cues:
        vid, t = c['id'], c['t']
        w, sr = sf.read(os.path.join(RACINE, 'voix', 'wav', f'{vid}.wav'), dtype='float32')
        if w.ndim > 1: w = w.mean(axis=1)
        assert sr == SR, sr
        if c.get('coupe'): n = int(c['coupe'] * SR); w = w[:n].copy(); w[-480:] *= np.linspace(1, 0, 480)   # replique coupee net
        effort = vid.endswith(('hah', 'ugh', 'cri', 'rire'))
        g = 0.6 if effort else 1.0
        (VC if c.get('cri') else V).add(t, w, g, PAN.get(infos[vid]['perso'], 0.0))
    # voix : egaliseur de presence (+5 dB vers 2,5 kHz) et compresseur doux pour que les fins de phrase restent audibles
    def presence(x):
        b, a = signal.butter(2, [1800 / (SR / 2), 4200 / (SR / 2)], 'band'); return x + 0.8 * signal.lfilter(b, a, x, axis=1)
    def comp(x, seuil=0.12, ratio=3.0):
        e = lisse(np.abs(x).max(axis=0), 0.003, 0.12); g = np.ones_like(e); m = e > seuil
        g[m] = (seuil * (e[m] / seuil) ** (1 / ratio)) / e[m]; return x * g
    Vt = V.a + VC.a * 1.15   # voix brutes : l'egaliseur et le compresseur abimaient la diction (verifie a Whisper)
    # sidechain avec anticipation de 90 ms : la musique s'efface AVANT la premiere syllabe
    av = int(0.09 * SR)
    def avance(e): return np.concatenate([e[av:], np.zeros(av, e.dtype)])
    env = avance(lisse(np.abs(V.a + VC.a).max(axis=0), 0.004, 0.25)); envc = avance(lisse(np.abs(VC.a).max(axis=0), 0.004, 0.35))
    k = np.clip(env / 0.02, 0, 1); kc = np.clip(envc / 0.02, 0, 1)
    dB = lambda d: 10 ** (d / 20)
    duckM = (1 - (1 - dB(-13)) * k) * (1 - (1 - dB(-8)) * kc)      # -13 dB sous les voix, -21 dB sous les cris
    duckS = (1 - (1 - dB(-10)) * k) * (1 - (1 - dB(-10)) * kc)     # -10 / -20 dB
    # creux de frequences 1-4 kHz dans la musique et les bruitages pendant les voix (la ou se trouve l'intelligibilite)
    def creux(x, kk, prof):
        b, a = signal.butter(2, [1000 / (SR / 2), 4000 / (SR / 2)], 'band'); bande = signal.lfilter(b, a, x, axis=1)
        return x - bande * (1 - dB(-prof)) * kk
    n = min(M.shape[1], S.a.shape[1], Vt.shape[1])
    Mc = creux(M[:, :n], k[:n], 8); Sc = creux(S.a[:, :n], k[:n], 6)
    fond = Mc * 0.5 * duckM[:n] + Sc * 0.85 * duckS[:n]; voix = Vt[:, :n] * 1.9
    # garantie d'intelligibilite : sur chaque replique, le fond est baisse jusqu'a laisser la voix 16 dB au-dessus (20 dB pour un cri)
    g = np.ones(n)
    for c in cues:
        if c['id'].endswith(('hah', 'ugh', 'cri', 'rire')): continue
        d = c.get('coupe') or infos[c['id']]['duree']; a0, b0 = int(c['t'] * SR), min(n, int((c['t'] + d) * SR))
        if b0 <= a0: continue
        rv = np.sqrt(np.mean(voix[:, a0:b0] ** 2)) + 1e-9; rf = np.sqrt(np.mean((fond[:, a0:b0] * g[a0:b0]) ** 2)) + 1e-9
        cible = 20 if c.get('cri') else 16; manque = cible - 20 * np.log10(rv / rf)
        if manque <= 0: continue
        att = 10 ** (-min(manque, 30) / 20); f0 = int(0.12 * SR)
        w = np.full(b0 - a0 + 2 * f0, att); w[:f0] = np.linspace(1, att, f0); w[-f0:] = np.linspace(att, 1, f0)
        x0 = max(0, a0 - f0); x1 = min(n, b0 + f0); g[x0:x1] = np.minimum(g[x0:x1], w[x0 - (a0 - f0): x0 - (a0 - f0) + x1 - x0])
    fond = fond * g
    mix = fond + voix
    if os.environ.get('STEMS'):   # pistes separees pour le diagnostic
        for nom, x in (('voix', voix), ('fond', fond)): sf.write(os.environ['STEMS'] + nom + '.wav', x.T.astype(np.float32), SR)
    mix = mix[:, : int(D * SR)]
    ref = np.percentile(np.abs(mix), 99.97) + 1e-9   # les crêtes des explosions sont arrondies par la saturation douce
    mix = sat(mix / ref * 0.85, 1.4) * 0.92
    sf.write(sortie, mix.T.astype(np.float32), SR, subtype='PCM_24')
    print('ecrit', sortie, mix.shape[1] / SR, 's')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(RACINE, '..', 'out', 'mix_brut.wav'))
