// TEST BRANCH ONLY. Opens the black hole test page and the home page in one Playwright WebKit version.
import { createRequire } from 'module'; import fs from 'fs';
const [,, dir, name] = process.argv; const { webkit } = createRequire(dir + '/')('playwright');
fs.mkdirSync('out', { recursive: true });
const b = await webkit.launch({ headless: false }); console.log('=====', name, 'WebKit', b.version());
const c = await b.newContext({ viewport: { width: 1000, height: 640 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' });
const p = await c.newPage(); p.on('console', m => console.log('  console', m.type(), m.text().slice(0, 300))); p.on('pageerror', e => console.log('  PAGEERROR', String(e).slice(0, 600)));
try { await p.goto('http://localhost:8123/bh.html'); await p.waitForTimeout(14000); console.log(await p.innerText('body')); await p.screenshot({ path: `out/${name}-test.png`, fullPage: true, scale: 'css' }); } catch (e) { console.log('ERR', String(e).slice(0, 500)); }
try {
  await p.goto('http://localhost:3123/', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(1000); await p.screenshot({ path: `out/${name}-home-${String(i).padStart(2, '0')}.png`, scale: 'css' }).catch(() => {});
    console.log(i, JSON.stringify(await p.evaluate(() => { const c = document.querySelector('.eh-void canvas'); return { w: c.width, void: document.querySelector('.eh-void').style.display, end: document.querySelector('.eh-end').className, bloom: document.querySelector('.eh-bloom').className, clock: document.querySelector('.eh-clock').textContent.slice(0, 20), calm: matchMedia('(prefers-reduced-motion: reduce)').matches }; }))); }
} catch (e) { console.log('ERR', String(e).slice(0, 500)); }
await b.close();
