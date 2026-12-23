"""Transcription Whisper (sherpa-onnx) + hauteur mediane (Praat). analyse.py f1.wav f2.wav ..."""
import os, sys, sherpa_onnx, soundfile as sf, numpy as np, parselmouth
W = os.path.join(os.environ.get('ANIME_MODELES', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'models')), 'sherpa-onnx-whisper-small')
_r = None
def rec():
    global _r
    if _r is None:
        _r = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f'{W}/small-encoder.int8.onnx',
            decoder=f'{W}/small-decoder.int8.onnx', tokens=f'{W}/small-tokens.txt', language='fr', task='transcribe', num_threads=4)
    return _r
def lire16k(f):
    a, sr = sf.read(f, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    if sr != 16000:
        n = int(len(a) * 16000 / sr); a = np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype('float32')
    return a
def transcrire(f):
    s = rec().create_stream(); s.accept_waveform(16000, lire16k(f)); rec().decode_stream(s); return s.result.text.strip()
def hauteur(f):
    p = parselmouth.Sound(f).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']
    p = p[p > 0]; return float(np.median(p)) if len(p) else 0.0
if __name__ == '__main__':
    for f in sys.argv[1:]:
        print(f'{os.path.basename(f):28s} F0={hauteur(f):5.0f}Hz dur={sf.info(f).duration:4.1f}s | {transcrire(f)}')
