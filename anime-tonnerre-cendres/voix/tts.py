"""Synthese brute sherpa-onnx. Usage: tts.py modele sid vitesse "texte" sortie.wav [noise] [noise_w]"""
import sys, os, sherpa_onnx, soundfile as sf
M = os.path.join(os.path.dirname(__file__), '..', '..', 'models')
def make(model, noise=0.667, noise_w=0.8):
    d = os.path.join(M, model)
    if model.startswith('kokoro'):
        cfg = sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
            model=f'{d}/model.onnx', voices=f'{d}/voices.bin', tokens=f'{d}/tokens.txt',
            data_dir=f'{d}/espeak-ng-data', lexicon=f'{d}/lexicon-us-en.txt,{d}/lexicon-zh.txt'), num_threads=4)
    else:
        onnx = [f for f in os.listdir(d) if f.endswith('.onnx')][0]
        cfg = sherpa_onnx.OfflineTtsModelConfig(vits=sherpa_onnx.OfflineTtsVitsModelConfig(
            model=f'{d}/{onnx}', tokens=f'{d}/tokens.txt', data_dir=f'{d}/espeak-ng-data',
            noise_scale=noise, noise_scale_w=noise_w), num_threads=4)
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=cfg))
_cache = {}
def synth(model, sid, speed, text, out, noise=0.667, noise_w=0.8):
    k = (model, noise, noise_w)
    if k not in _cache: _cache[k] = make(model, noise, noise_w)
    a = _cache[k].generate(text, sid=sid, speed=speed)
    sf.write(out, a.samples, a.sample_rate)
    return out
if __name__ == '__main__':
    a = sys.argv
    synth(a[1], int(a[2]), float(a[3]), a[4], a[5], *(float(x) for x in a[6:8]))
