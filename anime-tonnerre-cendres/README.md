# TONNERRE & CENDRES — Épisodes 1 et 2 (animés courts)

> **Épisode 2 : « La Reine des Cendres »** (149 s) — code dans [`episode-2/`](episode-2/), voir plus bas.

## Épisode 1 (v3)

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

## Épisode 2 : « La Reine des Cendres »

Vertical 1080×1920, 24 i/s, 148,9 s, son −14 LUFS (crête vraie −1,5 dBTP). Même chaîne que l'épisode 1, dans `episode-2/`
(il réutilise `../lib`, `../assets/fonts` et `../assets/vrm`).

Histoire : après la chute de Vorax, Kaël affronte Roko et Zéna, deux sbires des Cendres, sous la pluie. Malvéra, la Reine des
Cendres, punit Vorax, puis écrase Kaël au temple et lui révèle que son pouvoir vient de Mira. Le souvenir d'une promesse réveille
la **Forme Orage**. Vorax revient se battre à ses côtés : la « Lumière jumelle » brise la « Nuit éternelle ». Mais une ombre
géante se réveille… avec les yeux de Mira.

Personnages : Kaël, Vorax, Mira (épisode 1) + **Malvéra** (AvatarSample_B, cornes), **Roko** (HairSample_Female agrandi, masque),
**Zéna** (HairSample_Female, masque blanc), l'**Ombre** et trois dragons d'énergie (bleu, violet, rouge).

Régénérer (depuis `anime-tonnerre-cendres/`, prérequis et modèles comme pour l'épisode 1 ; VRM en plus :
`stable/AvatarSample_B.vrm`, `beta/HairSample_Female.vrm`) :

1. Voix : `ANIME_MODELES=…/models python3 episode-2/voix/generer.py [ids…]` — au moins 6 prises par réplique (18 à 36 pour
   les cris), sur plusieurs timbres ; Whisper choisit la prise la plus fidèle. Résultat dans `voix/wav` et `voix/voix.json`.
2. Images : `python3 -m http.server 8123 --bind 127.0.0.1`, puis depuis `episode-2/` :
   `node rendu/rendu.mjs 0 3574 ../../out/frames` (4 tranches en parallèle conseillées) ;
   aperçu : `node rendu/instants.mjs planche.jpg 12.5,60,95 0.5 5`.
3. Son : `python3 audio/son.py mix_brut.wav && bash audio/finaliser.sh mix_brut.wav mix.wav` ;
   contrôle de chaque réplique dans le mix : `python3 audio/verif_voix.py mix.wav`.
4. Montage haute qualité :
   `ffmpeg -framerate 24 -i frames/%05d.jpg -i mix.wav -c:v libx264 -preset slow -crf 17 -tune animation -pix_fmt yuv420p -c:a aac -b:a 320k -shortest -movflags +faststart anime-episode2.mp4`
   (version légère : 720×1280, 2 passes à 2100 kb/s).

Nouveautés techniques : `cues.js` découpe l'épisode en ~70 plans (durées) et en déduit les temps ; cadrage automatique des
champs/contrechamps en vertical (`cadre2`, `camVisage` dans `plans.js`) ; smears et images fantômes derrière les personnages ;
cercles magiques, bouclier hexagonal, colonnes d'aura derrière le corps, explosions en aplats, dragons ; kanji au pinceau
simulé ; sang stylisé ; distorsion de chaleur, flou radial, voile lumineux (`post.js`) ; musique à thèmes (thème de Kaël,
motif de l'ombre) ; mixage qui garantit 16 dB de voix au-dessus du fond (20 dB sous les cris).
