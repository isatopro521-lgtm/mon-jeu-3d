"""Episode 2 : genere toutes les repliques (Supertonic 3 via sherpa-onnx), essaie plusieurs prises
(timbres, vitesses, variantes de texte) et garde celle que Whisper retranscrit le mieux APRES traitement.
Les cris d'attaque sont d'abord dits comme une phrase (voix forte, plus lente), puis l'intensite est ajoutee
au traitement (hauteur un peu plus haute, saturation legere, compression, reverb courte) sans abimer les consonnes.
Sortie : voix/wav/<id>.wav (48 kHz mono) + voix/voix.json (durees, transcriptions, enveloppes).
Usage : python3 voix/generer.py [id1 id2 ...]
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
rng = np.random.default_rng(11)

# Supertonic 3 : 10 timbres (0-4 feminins, 5-9 masculins). Praat recale la hauteur pour garder chaque personnage reconnaissable.
VOIX = {
    'kael':        dict(sids=[8], cri_sids=[8, 7, 5], pitch=150, formant=1.05, rng=1.25),
    'kael_enfant': dict(sids=[1, 0], cri_sids=[1], pitch=250, formant=1.02, rng=1.2),   # garcon double par une voix feminine, comme souvent en anime
    'vorax':       dict(sids=[9], cri_sids=[9], pitch=90, formant=0.98, rng=1.0),
    'mira':        dict(sids=[3], cri_sids=[3], pitch=235, formant=1.04, rng=1.15),
    'malvera':     dict(sids=[4, 2], cri_sids=[4, 2, 1], pitch=178, formant=1.0, rng=0.9),
    'roko':        dict(sids=[7], cri_sids=[7], pitch=118, formant=0.93, rng=1.1),
    'zena':        dict(sids=[0], cri_sids=[0], pitch=215, formant=1.05, rng=1.1),
    'ombre':       dict(sids=[5], cri_sids=[5], pitch=70, formant=0.88, rng=0.7),
    'narrateur':   dict(sids=[6], cri_sids=[6], pitch=112, formant=0.97, rng=1.05),
}

# id, perso, variantes de texte (la 1re = texte attendu), style ('dit' | 'fort' | 'cri' | 'souffle'), options
LIGNES = [
    # --- ouverture a froid : ville de nuit
    ('n1', 'narrateur', ["Précédemment : la chute de Vorax.", "Précédemment... la chute de Vorax."], 'dit', {}),
    ('r1', 'roko', ["Je suis Roko, le géant des Cendres !", "Je suis Roko... le géant des Cendres !"], 'fort', {}),
    ('z1', 'zena', ["Et moi Zéna, la lame des Cendres !", "Et moi, Zéna... la lame des Cendres !"], 'fort', {}),
    ('k1', 'kael', ["Deux contre moi ? Trop facile !", "Deux contre moi ? C'est trop facile !"], 'fort', {}),
    ('r2', 'roko', ["Pas mal...", "Pas mal."], 'dit', {}),
    ('k2', 'kael', ["Je ne fais que commencer !", "Je ne fais que commencer."], 'fort', {}),
    ('r3', 'roko', ["Coup final : le poing des mille", "Coup final... le poing des mille"], 'fort', {}),
    ('v7', 'vorax', ["Maîtresse... pardonnez-moi.", "Maîtresse, pardonnez-moi."], 'dit', {'souffle': True}),
    ('ma1', 'malvera', ["Tu ne sers plus à rien.", "Toi... tu ne sers plus à rien."], 'dit', {}),
    ('kt1', 'kael', ["Cette pression... qui est-elle ?", "Cette pression, qui est-elle ?"], 'pensee', {}),
    # --- generique
    ('n0', 'narrateur', ["Tonnerre et cendres !", "Tonnerre... et cendres !", "Tonnerre, et cendres."], 'fort', {}),
    # --- temple
    ('ma0', 'malvera', ["Je suis Malvéra, la Reine des Cendres.", "Je suis Malvéra... la Reine des Cendres."], 'dit', {}),
    ('k4', 'kael', ["Vorax... c'est toi qui l'as brûlé ?", "Vorax, c'est toi qui l'as brûlé ?"], 'fort', {}),
    ('ma3', 'malvera', ["Je lui ai donné ses flammes.", "Je lui ai donné... ses flammes."], 'dit', {}),
    ('ma8', 'malvera', ["Bien trop lent, petit éclair.", "Bien trop lent... petit éclair."], 'dit', {}),
    ('kc1', 'kael', ["Lame du tonnerre !", "Lame... du tonnerre !", "Lame du tonnerre.", "LAME DU TONNERRE !"], 'cri', {'cri': True}),
    ('ma4', 'malvera', ["Inutile.", "Inutile..."], 'dit', {}),
    # --- creux et souvenir
    ('k8', 'kael', ["Je... ne peux pas... abandonner.", "Je ne peux pas... abandonner."], 'souffle', {}),
    ('ma5', 'malvera', ["Ton pouvoir vient de Mira.", "Ton pouvoir... vient de Mira."], 'dit', {}),
    ('k5', 'kael', ["Mira... ?", "Mira ?"], 'dit', {}),
    ('m2', 'mira', ["Garde ma lumière, d'accord ?", "Garde ma lumière... d'accord ?"], 'dit', {'echo': True}),
    ('kj', 'kael_enfant', ["Je te le promets !", "Oui, je promets !", "D'accord !"], 'fort', {}),
    ('k6', 'kael', ["Pour nous deux... je me relève !", "Pour nous deux, je me relève !"], 'fort', {'souffle': True}),
    # --- combat final
    ('ma9', 'malvera', ["C'est tout ?", "C'est tout ?!"], 'dit', {}),
    ('ma10', 'malvera', ["Du sang ? Le mien ?", "Du sang... ? Le mien ?"], 'dit', {}),
    ('ma7', 'malvera', ["Assez joué.", "Assez... joué."], 'dit', {}),
    ('k10', 'kael', ["Maintenant, à mon tour !", "Maintenant... à mon tour !"], 'fort', {}),
    ('v9', 'vorax', ["Ne crois pas que je fais ça pour toi.", "Ne crois pas... que je fais ça pour toi."], 'fort', {}),
    ('v11', 'vorax', ["Touche pas à mon adversaire !", "Touche pas... à mon adversaire !"], 'fort', {}),
    ('k11', 'kael', ["C'est mon combat !", "C'est mon combat."], 'fort', {}),
    ('mac', 'malvera', ["Nuit éternelle !", "Nuit... éternelle !"], 'cri', {'cri': True}),
    ('kc2', 'kael', ["Lumière jumelle !", "Lumière... jumelle !"], 'cri', {'cri': True}),
    # --- accalmie, menace
    ('v10', 'vorax', ["Pas mal, pour un débutant.", "Pas mal... pour un débutant."], 'dit', {}),
    ('v12', 'vorax', ["Sérieusement ?", "Sérieusement ?!"], 'dit', {}),
    ('om1', 'ombre', ["Le vrai combat... commence maintenant.", "Le vrai combat, commence maintenant."], 'dit', {}),
    ('m3', 'mira', ["Kaël...", "Kaël."], 'souffle', {'echo': True}),
    ('k7', 'kael', ["Mira... ?!", "Mira ?!"], 'fort', {}),
    # --- prochain episode
    ('n2', 'narrateur', ["Prochain épisode : Mira se réveille !", "Prochain épisode : la vraie menace !"], 'fort', {}),
    ('n3', 'narrateur', ["Ne manquez pas la suite !", "Ne manquez pas... la suite !"], 'fort', {}),
    # --- efforts (pas de texte attendu)
    ('k_hah', 'kael', ["Hah !"], 'cri', {'libre': True}),
    ('k_ugh', 'kael', ["Argh !"], 'cri', {'libre': True}),
    ('k_cri', 'kael', ["Haaaaaaaaa !"], 'cri', {'libre': True, 'etire': 2.0}),
    ('v_hah', 'vorax', ["Hah !"], 'fort', {'libre': True}),
    ('v_ugh', 'vorax', ["Argh..."], 'dit', {'libre': True}),
    ('r_hah', 'roko', ["Hah !"], 'fort', {'libre': True}),
    ('z_hah', 'zena', ["Hah !"], 'fort', {'libre': True}),
    ('ma_rire', 'malvera', ["Ha ha ha."], 'dit', {'libre': True}),
]

NOMS = {'kael': ['kael', 'kale', 'kail', 'kayle', 'kyle', 'cael', 'kahel', 'kaelle', 'kaele'],
        'malvera': ['malvera', 'malveira', 'malvira', 'malverra'], 'roko': ['roko', 'roco', 'rocco', 'roquo'],
        'zena': ['zena', 'zenna', 'xena', 'zenas']}
ALIAS = {v: k for k, vs in NOMS.items() for v in vs}   # noms inventes : orthographe inconnue de Whisper
def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.replace("'", ' ').replace('-', ' ')
    return [ALIAS.get(w, w) for w in re.sub(r'[^a-z ]', ' ', s).split()]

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

def biquad(a, kind, f, q=0.7, gain=0.0):
    w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); A = 10 ** (gain / 40); c = np.cos(w)
    if kind == 'hp':
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; aa = [1 + al, -2 * c, 1 - al]
    elif kind == 'lp':
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; aa = [1 + al, -2 * c, 1 - al]
    else:
        b = [1 + al * A, -2 * c, 1 - al * A]; aa = [1 + al / A, -2 * c, 1 - al / A]
    return signal.lfilter(np.array(b) / aa[0], np.array(aa) / aa[0], a)

def compresse(a, seuil=0.25, ratio=4.0, att=0.004, rel=0.12):
    x = np.abs(a); env = np.zeros_like(a); e = 0.0
    ka, kr = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))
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

def souffle(duree=0.35, force=0.05):
    n = int(duree * SR); t = np.linspace(0, 1, n)
    b = rng.standard_normal(n)
    b = biquad(biquad(b, 'hp', 700), 'lp', 3800); b = biquad(b, 'pk', 1500, 1.0, 6)
    env = np.sin(np.pi * t) ** 1.4 * t
    return b * env * force / (np.abs(b).max() + 1e-9)

def praat_voix(a, v, style, etire=1.0):
    snd = parselmouth.Sound(a, SR)
    p = v['pitch'] * {'pensee': 0.98, 'dit': 1.0, 'souffle': 0.97, 'fort': 1.1, 'cri': 1.16}[style]
    r = v['rng'] * {'pensee': 0.95, 'dit': 1.0, 'souffle': 0.9, 'fort': 1.12, 'cri': 1.2}[style]
    try:
        return call(snd, "Change gender", 60, 600, v['formant'], p, r, etire).values[0].astype(np.float64)
    except Exception:
        return a

def traite(a, style, perso, opt):
    a = biquad(a, 'hp', 70 if perso in ('vorax', 'narrateur', 'ombre') else 95)
    a = biquad(a, 'pk', 3200, 1.0, 3.5 if style == 'cri' else 2.5)   # presence (consonnes)
    if perso in ('vorax', 'narrateur', 'ombre'): a = biquad(a, 'pk', 170, 0.8, 3.0)
    a = a / (np.abs(a).max() + 1e-9)
    if style == 'fort': a = np.tanh(a * 1.3) / np.tanh(1.3)
    if style == 'cri':
        # intensite en post-traitement, saturation douce (les consonnes restent nettes)
        a = np.tanh(a * 1.6) / np.tanh(1.6)
        a = biquad(a, 'pk', 1800, 0.9, 2.0)
    if style == 'souffle':
        a = a * 0.8 + souffle(len(a) / SR, 0.08)[: len(a)]
    a = compresse(a / (np.abs(a).max() + 1e-9) * 0.9, 0.3, 3.0 if style in ('dit', 'souffle', 'pensee') else 5.0)
    if opt.get('souffle'): a = np.concatenate([souffle(0.36, 0.05), np.zeros(int(0.05 * SR)), a])
    if style == 'pensee':
        a = biquad(a, 'lp', 6000); a = reverb(a, 0.5, 0.22, 0.004, 3500)
    elif opt.get('echo'):
        a = biquad(a, 'lp', 7500); a = echo(a, 0.3, 0.14, 2); a = reverb(a, 1.8, 0.14, 0.02, 5000)
    elif perso == 'malvera': a = reverb(a, 1.6, 0.16, 0.015, 5000)
    elif perso == 'narrateur': a = reverb(a, 0.6, 0.06)
    elif perso == 'ombre': a = echo(reverb(a, 2.4, 0.25, 0.03, 3000), 0.4, 0.12, 2)
    elif style == 'cri': a = reverb(a, 0.9, 0.1)
    else: a = reverb(a, 1.0, 0.12)
    a = trim(a, 0.004)
    return a / (np.abs(a).max() + 1e-9) * 0.89

def enveloppe(a, fps=24):
    hop = SR // fps; n = len(a) // hop + 1
    e = [float(np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12)) for i in range(n)]
    m = max(e) or 1; return [round(min(1.0, x / m * 1.3), 3) for x in e]

def generer(lid, perso, variantes, style, opt):
    v = VOIX[perso]; libre = opt.get('libre')
    if opt.get('cri'):
        sids, vits = v['cri_sids'], [0.78, 0.86, 0.94]      # dit lentement, fort
    elif libre:
        sids, vits = v['sids'][:1], [1.0]
    else:
        sids, vits = v['sids'], ([0.88, 0.96, 1.04] if style in ('dit', 'souffle', 'pensee') else [0.86, 0.94, 1.02])
    cands = []
    for vi, texte in enumerate(variantes):
        for si, sid in enumerate(sids):
            for k, sp in enumerate(vits):
                f = os.path.join(TMP, hashlib.md5(f'{texte}|{sid}|{sp}|40'.encode()).hexdigest()[:12] + '.wav')
                if not os.path.exists(f): synth(texte, sid, sp, 40, f)
                a, sr = lire(f); a = trim(reech(a, sr))
                a = praat_voix(a, v, style, opt.get('etire', 1.06 if opt.get('cri') else 1.0))
                a = traite(a, style, perso, opt)
                g = os.path.join(TMP, f'{lid}_{vi}_{sid}_{sp}.wav'); sf.write(g, a.astype(np.float32), SR, subtype='PCM_16')
                hyp = '' if libre else transcrire(g)
                sc = 1.0 if libre else score(variantes[0], hyp)
                # a qualite egale : timbre principal du personnage, 1re variante, vitesse moyenne
                bonus = 0.02 * (si == 0) + 0.005 * (vi == 0) + (0.004 * (k == 1) if opt.get('cri') else 0.003 * (k == 0))
                cands.append((sc + bonus, sc, a, hyp, sp, sid, texte))
                if libre: break
            if libre: break
        if libre: break
    cands.sort(key=lambda c: -c[0])
    return cands

def main(ids):
    chemin = os.path.join(ICI, 'voix.json')
    infos = json.load(open(chemin, encoding='utf-8')) if os.path.exists(chemin) else {}
    for lid, perso, variantes, style, opt in LIGNES:
        if ids and lid not in ids: continue
        cands = generer(lid, perso, variantes, style, opt)
        _, sc, a, hyp, sp, sid, texte = cands[0]
        sf.write(os.path.join(OUT, f'{lid}.wav'), a.astype(np.float32), SR, subtype='PCM_16')
        exactes = sum(1 for c in cands if c[1] >= 0.999)
        infos[lid] = dict(perso=perso, texte=variantes[0], prise=texte, timbre=sid, vitesse=sp, duree=round(len(a) / SR, 3),
                          whisper=hyp, score=round(sc, 3), prises=len(cands), prises_exactes=exactes, env=enveloppe(a))
        print(f'{lid:8s} {perso:9s} sid{sid} v{sp} {len(a)/SR:5.2f}s score {sc:.2f} ({exactes}/{len(cands)} exactes) | {texte} | Whisper : {hyp}', flush=True)
        json.dump(infos, open(chemin, 'w'), ensure_ascii=False)

if __name__ == '__main__':
    main(sys.argv[1:])
