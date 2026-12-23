"""Whisper sur chaque replique, prise dans le mix final : python3 audio/verif_voix.py mix.wav"""
import os, re, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voix'))
import numpy as np, soundfile as sf, json
from analyse import transcrire
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
infos = json.load(open(os.path.join(R, 'voix', 'voix.json'), encoding='utf-8'))
cues = re.findall(r"\{ id: '(\w+)', t: ([\d.]+), perso: '\w+', texte", open(os.path.join(R, 'js', 'cues.js'), encoding='utf-8').read())
a, sr = sf.read(sys.argv[1]); m = a.mean(1)
tmp = os.path.join(tempfile.mkdtemp(), 'seg.wav')
for vid, t in cues:
    t = float(t); d = infos[vid]['duree'] + 0.1
    sf.write(tmp, m[int(t * sr):int((t + d) * sr)].astype(np.float32), sr)
    print(f'{vid:4s} attendu: {infos[vid]["texte"]:32s} | entendu: {transcrire(tmp)}')
