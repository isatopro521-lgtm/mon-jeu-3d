// Rendu d'une tranche d'images : node rendu/rendu.mjs debut fin dossier
import { chromium } from 'playwright';
import fs from 'fs';
const [a, b, dossier] = process.argv.slice(2); const debut = +a, fin = +b;
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await br.newPage({ viewport: { width: 1080, height: 1920 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });
await p.goto('http://127.0.0.1:8123/episode-2/index.html?ech=1', { timeout: 0 });
await p.evaluate(() => window.pret);
const t0 = Date.now();
for (let i = debut; i < fin; i++) {
  const f = `${dossier}/${String(i).padStart(5, '0')}.jpg`;
  if (fs.existsSync(f) && fs.statSync(f).size > 1000) continue;
  await p.evaluate((i) => window.rendre(i), i);
  await p.screenshot({ path: f + '.tmp.jpg', type: 'jpeg', quality: 93, timeout: 0 });
  fs.renameSync(f + '.tmp.jpg', f);
  if (i % 50 === 0) console.log(`image ${i} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await br.close();
console.log('fini', debut, fin);
