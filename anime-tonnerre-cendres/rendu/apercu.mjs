// Apercu : node rendu/apercu.mjs URL sortie.png [scriptJS avant rendu] [image]
import { chromium } from 'playwright';
const [url, out, avant = '', img = '0'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto(url);
await p.waitForFunction(() => window.pret !== undefined, null, { timeout: 0 });
await p.evaluate(() => window.pret);
if (avant) await p.evaluate(avant);
const t0 = Date.now();
for (const i of img.split(',')) {
  await p.evaluate((i) => window.rendre(i), parseInt(i));
}
console.log('rendu ms', Date.now() - t0);
await p.screenshot({ path: out, timeout: 0 });
await b.close();
