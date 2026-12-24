// Planche d'instants : node rendu/instants.mjs sortie.jpg t1,t2,... [ech=0.5] [colonnes=5]
import { chromium } from 'playwright';
import { execFileSync } from 'child_process';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const TMP = mkdtempSync(join(tmpdir(), 'instants-'));
const [out, liste, ech = '0.5', cols = '5'] = process.argv.slice(2);
const W = Math.round(1080 * ech), H = Math.round(1920 * ech);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
const erreurs = [];
p.on('pageerror', (e) => { erreurs.push(e.message); console.log('[pageerror]', e.message); });
p.on('console', (m) => { if (m.type() === 'error') { erreurs.push(m.text()); console.log('[console]', m.text().slice(0, 400)); } });
await p.goto(`http://127.0.0.1:8123/episode-2/index.html?ech=${ech}`);
await p.addStyleTag({ content: `#ecran,#ecran canvas{width:${W}px!important;height:${H}px!important}` });
await p.evaluate(() => window.pret);
const fs = [];
for (const t of liste.split(',')) {
  const i = Math.round(parseFloat(t) * 24);
  const t0 = Date.now();
  await p.evaluate((i) => window.rendre(i), i);
  const f = join(TMP, `i_${t}.png`);
  await p.screenshot({ path: f, timeout: 0 }); fs.push(f);
  console.log('t', t, Date.now() - t0, 'ms');
}
await b.close();
execFileSync('python3', ['-c', `
import sys; from PIL import Image, ImageDraw
out=sys.argv[1]; C=int(sys.argv[2]); fs=sys.argv[3:]; s=(270,480)
im=Image.new('RGB',(C*s[0],((len(fs)+C-1)//C)*s[1]))
for i,f in enumerate(fs):
    a=Image.open(f).convert('RGB').resize(s); ImageDraw.Draw(a).text((6,6),f.split('i_')[1][:-4],fill=(255,255,0)); im.paste(a,((i%C)*s[0],(i//C)*s[1]))
im.save(out, quality=88)`, out, cols, ...fs]);
