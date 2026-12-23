"""Synthese Supertonic 3 (sherpa-onnx). synth(texte, sid, vitesse, pas, sortie)"""
import os, sherpa_onnx, soundfile as sf
D = os.path.join(os.environ.get('ANIME_MODELES', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'models')), 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11')
_tts = None
def tts():
    global _tts
    if _tts is None:
        c = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
            supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(
                duration_predictor=f'{D}/duration_predictor.int8.onnx', text_encoder=f'{D}/text_encoder.int8.onnx',
                vector_estimator=f'{D}/vector_estimator.int8.onnx', vocoder=f'{D}/vocoder.int8.onnx',
                tts_json=f'{D}/tts.json', unicode_indexer=f'{D}/unicode_indexer.bin', voice_style=f'{D}/voice.bin'),
            num_threads=4, provider='cpu'))
        _tts = sherpa_onnx.OfflineTts(c)
    return _tts
def synth(text, sid, speed, steps, out, lang='fr'):
    g = sherpa_onnx.GenerationConfig()
    g.sid = sid; g.num_steps = steps; g.speed = speed; g.extra['lang'] = lang
    a = tts().generate(text, g)
    sf.write(out, a.samples, a.sample_rate, subtype='PCM_16')
    return out
