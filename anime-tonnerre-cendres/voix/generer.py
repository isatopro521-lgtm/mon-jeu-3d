"""Genere toutes les repliques (Supertonic 3 via sherpa-onnx), choisit la meilleure prise avec Whisper,
puis applique le traitement "doublage anime" (hauteur/formants, souffles, saturation des cris, reverb, echo).
Sortie : voix/wav/<id>.wav (48 kHz mono) + voix/voix.json (durees, enveloppes pour la synchro des levres).
Usage : python3 voix/generer.py
"""
import os, sys, json, difflib, re, unicodedata, hashlib
import numpy as np, soundfile as sf, parselmouth
from parselmouth.praat import call
from scipy import signal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from supertonic import synth
from analyse import transcrire

ICI = os.path.dirname(os.path.abspath(__file__))
TMP = os.path.join(ICI, 'tmp'); OUT = os.path.join(ICI, 'wav')
os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
SR = 48000
rng = np.random.default_rng(7)

# Voix : Supertonic 3 a 10 timbres (0-4 feminins, 5-9 masculins)
VOIX = {
    'kael':  dict(sid=8, pitch=152, formant=1.06, rng=1.25),
    'vorax': dict(sid=9, pitch=88, formant=0.98, rng=1.1),
    'mira':  dict(sid=1, pitch=232, formant=1.04, rng=1.15),
}

# id, perso, variantes de texte, styles des parties (separees par "..."), pause ajoutee (s), options
# style : 'dit' | 'fort' | 'cri'
LIGNES = [
    ('v1', 'vorax', ["Alors, Kaël... on tremble ?", "Alors, Kaël... on tremble ?"], ['dit', 'dit'], 0.1, {}),
    ('k1', 'kael', ["Je tremble... d'impatience."], ['dit', 'dit'], 0.3, {'souffle_rire': True}),
    ('v2', 'vorax', ["Trop lent."], ['dit'], 0, {}),
    ('v3', 'vorax', ["Reste à terre. C'est fini."], ['dit'], 0, {}),
    ('m1', 'mira', ["Relève-toi, Kaël. Toujours.", "Relève-toi, Kaël... Toujours."], ['dit', 'dit'], 0.25, {'echo': True}),
    ('k2', 'kael', ["Ce n'est... pas fini !"], ['fort', 'cri'], 0.3, {'souffle': True}),
    ('v4', 'vorax', ["Cette foudre... impossible !", "Cette foudre-là... impossible !"], ['fort', 'fort'], 0.15, {}),
    ('v5', 'vorax', ["Brasier du néant !", "Brasier... du néant !"], ['fort', 'fort'], 0.1, {}),
    ('k3', 'kael', ["Croc de foudre... azur !"], ['cri', 'cri'], 0.2, {}),
    ('v6', 'vorax', ["Ce n'était... que le début."], ['dit', 'dit'], 0.25, {'souffle': True}),
    # cris et efforts (pas de controle Whisper)
    ('k_hah', 'kael', ["Hah !"], ['cri'], 0, {'libre': True}),
    ('k_ugh', 'kael', ["Argh !"], ['cri'], 0, {'libre': True}),
    ('v_hah', 'vorax', ["Hah !"], ['fort'], 0, {'libre': True}),
    ('v_hmph', 'vorax', ["Hmph."], ['dit'], 0, {'libre': True}),
    ('k_cri', 'kael', ["Haaaaaaaaaaa !"], ['cri'], 0, {'libre': True, 'etire': 2.1}),
    ('v_cri', 'vorax', ["Haaaaaaa !"], ['cri'], 0, {'libre': True, 'etire': 1.6}),
]
SIDS = {'kael': [8], 'vorax': [9], 'mira': [1, 3]}  # un seul timbre par personnage (coherence)

def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z ]', ' ', s).split()

def score(ref, hyp):
    return difflib.SequenceMatcher(None, norm(ref), norm(hyp)).ratio()

def lire(f):
    a, sr = sf.read(f, dtype='float64')
    if a.ndim > 1: a = a.mean(1)
    return a, sr

def reech(a, sr, sr2=SR):
    if sr == sr2: return a
    from math import gcd
    g = gcd(sr, sr2); return signal.resample_poly(a, sr2 // g, sr // g)

def trim(a, th=0.012):
    env = np.convolve(np.abs(a), np.ones(480) / 480, 'same')
    idx = np.where(env > th * max(env.max(), 1e-6))[0]
    if len(idx) == 0: return a
    return a[max(0, idx[0] - 960): idx[-1] + 2400]

def praat_voix(a, v, style, etire=1.0):
    snd = parselmouth.Sound(a, SR)
    p = v['pitch'] * (1.0 if style == 'dit' else 1.12 if style == 'fort' else 1.28)
    r = v['rng'] * (1.0 if style == 'dit' else 1.15 if style == 'fort' else 1.3)
    try:
        out = call(snd, "Change gender", 60, 600, v['formant'], p, r, etire)
        return out.values[0].astype(np.float64)
    except Exception:
        return a

def biquad(a, kind, f, q=0.7, gain=0.0):
    w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); A = 10 ** (gain / 40); c = np.cos(w)
    if kind == 'hp':
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; aa = [1 + al, -2 * c, 1 - al]
    elif kind == 'lp':
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; aa = [1 + al, -2 * c, 1 - al]
    else:  # peak
        b = [1 + al * A, -2 * c, 1 - al * A]; aa = [1 + al / A, -2 * c, 1 - al / A]
    return signal.lfilter(np.array(b) / aa[0], np.array(aa) / aa[0], a)

def compresse(a, seuil=0.25, ratio=4.0, att=0.004, rel=0.12):
    env = np.zeros_like(a); e = 0.0
    ka, kr = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))
    x = np.abs(a)
    for i in range(len(a)):
        k = ka if x[i] > e else kr
        e = k * e + (1 - k) * x[i]; env[i] = e
    g = np.ones_like(a); m = env > seuil
    g[m] = (seuil + (env[m] - seuil) / ratio) / env[m]
    return a * g

def reverb(a, duree=1.2, mix=0.18, pre=0.012, sombre=4000):
    n = int(duree * SR); t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t * 6.9 / duree)
    ir = biquad(ir, 'lp', sombre); ir[: int(pre * SR)] = 0; ir /= np.sqrt((ir ** 2).sum())
    dry = np.concatenate([a, np.zeros(n)])
    wet = signal.fftconvolve(a, ir)[: len(dry)]
    wet = np.pad(wet, (0, len(dry) - len(wet)))
    return dry * (1 - mix) + wet * mix * 2.2

def echo(a, d=0.28, fb=0.38, n=4):
    out = np.concatenate([a, np.zeros(int(d * SR * n))])
    for k in range(1, n + 1):
        s = int(d * SR * k); out[s:s + len(a)] += a * (fb ** k) * (0.7 if k % 2 else 1.0)
    return out

def souffle(duree=0.35, force=0.05, inspire=True):
    n = int(duree * SR); t = np.linspace(0, 1, n)
    b = rng.standard_normal(n)
    b = biquad(biquad(b, 'hp', 700), 'lp', 3800); b = biquad(b, 'pk', 1500, 1.0, 6)
    env = np.sin(np.pi * t) ** (1.4 if inspire else 0.8) * (t if inspire else (1 - t) + 0.2)
    return b * env * force / (np.abs(b).max() + 1e-9)

def rire_nez(force=0.06):
    # petit souffle par le nez (2 bouffees) : "hm-hm"
    return np.concatenate([souffle(0.09, force, False), np.zeros(int(0.05 * SR)), souffle(0.11, force * 0.8, False)])

def traite_style(a, style, perso):
    a = biquad(a, 'hp', 70 if perso == 'vorax' else 95)
    a = biquad(a, 'pk', 3000, 1.0, 3.0)       # presence
    if perso == 'vorax':
        a = biquad(a, 'pk', 180, 0.8, 3.5)     # poitrine
    if style == 'fort':
        a = np.tanh(a / (np.abs(a).max() + 1e-9) * 1.4) * 0.8
    if style == 'cri':
        a = a / (np.abs(a).max() + 1e-9)
        a = np.tanh(a * 2.2) * 0.85            # saturation de cri
        a = biquad(a, 'pk', 2200, 0.8, 4.0)
    return compresse(a / (np.abs(a).max() + 1e-9) * 0.9, 0.3, 3.5 if style == 'dit' else 6)

def sous_octave(a):
    snd = parselmouth.Sound(a, SR)
    low = call(snd, "Change gender", 50, 400, 0.85, 52, 1.0, 1.0).values[0]
    n = min(len(a), len(low)); out = a.copy(); out[:n] += biquad(low[:n], 'lp', 700) * 0.07
    return out

def prise(variantes, perso, styles, libre):
    """essaie plusieurs textes / timbres / vitesses et garde la prise la mieux comprise par Whisper"""
    cands = []
    sids = SIDS[perso] if not libre else SIDS[perso][:1]
    vit = [0.94, 1.02] if styles[-1] == 'dit' else [1.0, 1.08]
    for vi, texte in enumerate(variantes):
        for si, sid in enumerate(sids):
            for k, sp in enumerate(vit):
                f = os.path.join(TMP, hashlib.md5(f'{texte}|{sid}|{sp}'.encode()).hexdigest()[:12] + '.wav')
                if not os.path.exists(f): synth(texte, sid, sp, 32, f)
                hyp = '' if libre else transcrire(f)
                sc = 1.0 if libre else score(variantes[0], hyp)
                sc += 0.03 * (si == 0) + 0.01 * (vi == 0) + 0.005 * (k == 0)
                cands.append((sc, f, hyp, sp, sid, texte))
    return sorted(cands, key=lambda c: -c[0])

def coupe(a, n):
    """coupe en n parties aux n-1 plus longs silences internes"""
    if n <= 1: return [a]
    hop = SR // 100; e = np.array([np.sqrt(np.mean(a[i:i + hop] ** 2)) for i in range(0, len(a) - hop, hop)])
    th = e.max() * 0.04; sil = e < th
    runs = []; i = 0
    while i < len(sil):
        if sil[i]:
            j = i
            while j < len(sil) and sil[j]: j += 1
            if i > 5 and j < len(sil) - 5: runs.append((j - i, i, j))
            i = j
        else: i += 1
    runs = [r for r in sorted(runs, reverse=True) if r[1] * hop > 0.3 * SR and len(a) - r[2] * hop > 0.3 * SR][: n - 1]
    if len(runs) < n - 1: return [a]
    cuts = sorted(((i + j) // 2) * hop for _, i, j in runs)
    parts = []; prev = 0
    for c in cuts: parts.append(a[prev:c]); prev = c
    parts.append(a[prev:])
    return parts

def enveloppe(a, fps=24):
    hop = SR // fps; n = len(a) // hop + 1
    e = [float(np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12)) for i in range(n)]
    m = max(e) or 1; return [round(min(1.0, x / m * 1.3), 3) for x in e]

def traiter(f, perso, styles, pause, opt):
    v = VOIX[perso]; parts = []
    a, sr = lire(f); a = trim(reech(a, sr))
    morceaux = coupe(a, len(styles))
    if opt.get('souffle'): parts.append(souffle(0.38, 0.05)); parts.append(np.zeros(int(0.05 * SR)))
    if len(morceaux) < len(styles): styles = [styles[-1]]
    for i, (m, style) in enumerate(zip(morceaux, styles)):
        m = trim(m, 0.02)
        m = praat_voix(m, v, style, opt.get('etire', 1.0))
        m = traite_style(m, style, perso)
        if perso == 'vorax': m = sous_octave(m)
        parts.append(m)
        if i < len(morceaux) - 1:
            gap = np.zeros(int((0.18 + pause) * SR))
            if opt.get('souffle_rire'):
                r = rire_nez(0.07); o = int(0.06 * SR); gap[o:o + len(r)] += r[: len(gap) - o]
            elif styles[i + 1] != 'dit':
                s2 = souffle(len(gap) / SR * 0.8, 0.07); o = int(len(gap) * 0.1); gap[o:o + len(s2)] += s2
            parts.append(gap)
    a = np.concatenate(parts)
    if opt.get('echo'):
        a = biquad(a, 'lp', 7000); a = echo(a, 0.3, 0.14, 2); a = reverb(a, 1.8, 0.14, 0.02, 5000)
    elif perso == 'vorax':
        a = reverb(a, 1.4, 0.2)
    else:
        a = reverb(a, 1.0, 0.14)
    a = trim(a, 0.004)
    return a / (np.abs(a).max() + 1e-9) * 0.89

def main():
    infos = {}
    for lid, perso, variantes, styles0, pause, opt in LIGNES:
        cands = prise(variantes, perso, styles0, opt.get('libre'))
        meilleur = None
        for sc, f, hyp, sp, sid, texte in cands[: (1 if opt.get('libre') else 4)]:
            a = traiter(f, perso, list(styles0), pause, opt)
            out = os.path.join(OUT, f'{lid}.wav'); sf.write(out, a.astype(np.float32), SR, subtype='PCM_16')
            verif = '' if opt.get('libre') else transcrire(out)
            sf2 = 1.0 if opt.get('libre') else score(variantes[0], verif) + 0.3 * score(variantes[0], hyp)
            if meilleur is None or sf2 > meilleur[0]: meilleur = (sf2, a, hyp, sp, sid, texte, verif)
            if sf2 >= 1.29: break
        _, a, hyp, sp, sid, texte, verif = meilleur
        out = os.path.join(OUT, f'{lid}.wav'); sf.write(out, a.astype(np.float32), SR, subtype='PCM_16')
        infos[lid] = dict(perso=perso, texte=variantes[0], prise=texte, timbre=sid, vitesse=sp, duree=round(len(a) / SR, 3), whisper_brut=hyp, whisper=verif, env=enveloppe(a))
        print(f'{lid:7s} {perso:6s} sid{sid} v{sp} {len(a)/SR:5.2f}s | {texte} | brut: {hyp} | final: {verif}', flush=True)
    json.dump(infos, open(os.path.join(ICI, 'voix.json'), 'w'), ensure_ascii=False)

if __name__ == '__main__':
    main()
