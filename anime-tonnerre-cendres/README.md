# TONNERRE & CENDRES — Épisode 1 (animé court, v3)

Court animé de combat vertical (1080×1920, 24 i/s, 70 s, son −14 LUFS) entièrement fabriqué par du code :
rendu Three.js « toon » dans Chromium sans écran, musique et bruitages synthétisés en Python,
voix de synthèse locales (Supertonic 3 via sherpa-onnx). Sans rapport avec le jeu NEXUS FRONTIER.

Personnages originaux : **Kaël** (foudre bleue, écharpe rouge), **Vorax** (flammes noires et violettes), **Mira** (souvenir).

## Régénérer la vidéo

Prérequis : Node 22 + Playwright (Chromium), Python 3 avec numpy, scipy, soundfile, praat-parselmouth,
sherpa-onnx 2.0.4, ffmpeg.

1. **Modèles à retélécharger** (non inclus, trop gros), dans `../models/` (ou variable `ANIME_MODELES`) :
   - `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`
   - `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2` (contrôle Whisper)
2. **Personnages VRM** (non inclus), dans `assets/vrm/`, depuis
   `https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/` :
   `stable/AvatarSample_A.vrm` (Mira), `stable/AvatarSample_C.vrm` (Vorax), `beta/HairSample_Male.vrm` (Kaël).
   Ils sont recolorés et « toonisés » à l'exécution (`js/persos.js`).
3. Voix (déjà incluses dans `voix/wav` et `voix/mp3`) : `python3 voix/generer.py` (choisit la meilleure prise avec Whisper).
4. Images : servir ce dossier (`python3 -m http.server 8123 --bind 127.0.0.1`), puis
   `node rendu/rendu.mjs 0 1680 ../out/frames` (on peut lancer 4 tranches en parallèle).
   Aperçu de quelques instants : `node rendu/instants.mjs planche.jpg 1.0,12.3,38.5`.
5. Son : `python3 audio/son.py ../out/mix_brut.wav && bash audio/finaliser.sh ../out/mix_brut.wav ../out/mix.wav`
   (contrôle des répliques : `python3 audio/verif_voix.py ../out/mix.wav`).
6. Montage :
   `ffmpeg -framerate 24 -i ../out/frames/%05d.jpg -i ../out/mix.wav -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac -b:a 256k -shortest -movflags +faststart anime-combat-v3.mp4`

## Organisation

- `js/cues.js` : chronologie commune image/son (répliques, bruitages, sections musicales).
- `js/plans.js` : les 22 plans (poses clés, caméras, effets, arrêts sur image, ralentis).
- `js/poses.js` : bibliothèque de poses et pistes d'animation pose-à-pose.
- `js/toon.js`, `js/post.js` : matériaux toon (ombres franches, reflet des cheveux, contre-jour), contours, bloom, impact frames, grain.
- `js/decor.js`, `js/fx3d.js`, `js/fx2d.js` : décor peint, auras, orbes, rayons, ondes de choc, débris, éclairs, textes.
- `audio/son.py` : musique (taiko, cordes, chœur, cuivres, montée, drop, silence au choc) + bruitages + mixage.
