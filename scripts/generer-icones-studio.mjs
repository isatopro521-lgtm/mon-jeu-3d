// Génère les icônes de l'application Fabobine (dossier studio/icones) à partir de studio/icones/logo.svg.
// Usage : node scripts/generer-icones-studio.mjs   (Playwright + Chromium nécessaires, comme generer-icones.mjs)
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const dossier = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../studio/icones');
const logo = fs.readFileSync(path.join(dossier, 'logo.svg'), 'utf8');

// part : largeur du logo dans l'icône (0,6 pour la version « maskable » : zone sûre de 80 %)
const ICONES = [['icone-192.png', 192, 0.76], ['icone-512.png', 512, 0.76], ['icone-maskable-512.png', 512, 0.6], ['apple-touch-icon-180.png', 180, 0.76], ['favicon-32.png', 32, 0.96]];
const navigateur = await chromium.launch();
for (const [fichier, taille, part] of ICONES) {
  const page = await navigateur.newPage({ viewport: { width: taille, height: taille } }), petit = taille === 32;
  const pli = taille / 8;
  await page.setContent(`<style>*{margin:0}body{width:${taille}px;height:${taille}px;display:grid;place-items:center;overflow:hidden;background:${petit ? 'transparent' : `repeating-linear-gradient(90deg,#8f1234 0 ${pli / 2}px,#b0183f ${pli / 2}px ${pli}px)`}}svg{width:${taille * part}px;height:${taille * part}px}</style>${logo}`);
  await page.screenshot({ path: path.join(dossier, fichier), omitBackground: petit });
  await page.close(); console.log('Créé :', fichier);
}
await navigateur.close();
