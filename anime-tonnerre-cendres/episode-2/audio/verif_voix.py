"""Whisper sur chaque replique : prise isolee ET extrait du mix final.
Usage : python3 audio/verif_voix.py mix.wav [rapport.json]"""
import os, sys, json, tempfile, subprocess, difflib
ICI = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(ICI)
sys.path.insert(0, os.path.join(R, 'voix'))
import numpy as np, soundfile as sf
from analyse import transcrire
from generer import norm
infos = json.load(open(os.path.join(R, 'voix', 'voix.json'), encoding='utf-8'))
url = 'file://' + os.path.join(R, 'js', 'cues.js')
cues = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"const m = await import('{url}'); console.log(JSON.stringify(m.VOIX_CUES))"]))
a, sr = sf.read(sys.argv[1]); m = a.mean(1) if a.ndim > 1 else a
tmp = os.path.join(tempfile.mkdtemp(), 'seg.wav'); res = []
sc = lambda x, y: difflib.SequenceMatcher(None, norm(x), norm(y)).ratio()
for c in cues:
    if c['pasDeTexte']: continue
    vid = c['id']; i = infos[vid]; ref = i['prise']; d = (c.get('coupe') or i['duree']) + 0.1
    iso = i['whisper']
    z = np.zeros(int(0.3 * sr))   # 0,3 s de silence autour de l'extrait : Whisper deraille sur un debut coupe net
    sf.write(tmp, np.concatenate([z, m[int(c['t'] * sr):int((c['t'] + d) * sr)], z]).astype(np.float32), sr); mix = transcrire(tmp)
    r = dict(id=vid, perso=i['perso'], cri=bool(c.get('cri')), texte=ref, isole=iso, mix=mix, s_iso=round(sc(ref, iso), 2), s_mix=round(sc(ref, mix), 2))
    res.append(r); print(f"{vid:5s} {'CRI ' if r['cri'] else '    '}{ref:45s} | isolé {r['s_iso']:.2f} : {iso:40s} | mix {r['s_mix']:.2f} : {mix}", flush=True)
if len(sys.argv) > 2: json.dump(res, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
