// TEST BRANCH ONLY. Opens the home page in one Playwright WebKit version, both ways of drawing.
import { createRequire } from 'module'; import fs from 'fs';
const [,, dir, name] = process.argv; const { webkit } = createRequire(dir + '/')('playwright');
fs.mkdirSync('out', { recursive: true });
const b = await webkit.launch({ headless: false }); console.log('=====', name, 'WebKit', b.version());
for (const [way, w, h, dsf] of [['auto', 1470, 840, 2], ['direct', 1470, 840, 2], ['auto', 390, 760, 3]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, reducedMotion: 'no-preference' });
  if (way !== 'auto') await c.addInitScript(`try{localStorage.setItem('blackhole','${way}')}catch(e){}`);
  const p = await c.newPage(); p.on('pageerror', e => console.log('  PAGEERROR', String(e).slice(0, 400)));
  p.on('console', m => { if (m.type() === 'error') console.log('  console error', m.text().slice(0, 300)); });
  p.on('request', r => { if (r.url().endsWith('/gl-report')) console.log('  REPORT', r.postData()); });
  try {
    await p.goto('http://localhost:3123/', { waitUntil: 'domcontentloaded' });
    for (const at of [1500, 3000, 4600, 6600, 9500]) { await p.waitForTimeout(at === 1500 ? 1500 : 1); }
  } catch (e) { console.log('ERR', String(e).slice(0, 300)); }
  await c.close();
  const c2 = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, reducedMotion: 'no-preference' });
  if (way !== 'auto') await c2.addInitScript(`try{localStorage.setItem('blackhole','${way}')}catch(e){}`);
  const q = await c2.newPage(); q.on('request', r => { if (r.url().endsWith('/gl-report')) console.log('  REPORT', r.postData()); }); q.on('pageerror', e => console.log('  PAGEERROR', String(e).slice(0, 400)));
  try {
    await q.goto('http://localhost:3123/', { waitUntil: 'domcontentloaded' }); let last = 0;
    for (const at of [1500, 2800, 4400, 6800, 10500]) { await q.waitForTimeout(at - last); last = at; await q.screenshot({ path: `out/${name}-${way}-${w}-${at}.png`, scale: 'css' }).catch(e => console.log('shot', String(e).slice(0, 100)));
      console.log(`  ${way} ${w}x${h} at ${at}:`, JSON.stringify(await q.evaluate(() => { const c = document.querySelector('.eh-void canvas'); return { canvas: c.width + 'x' + c.height, void: document.querySelector('.eh-void').style.display, end: document.querySelector('.eh-end').className }; }))); }
  } catch (e) { console.log('ERR', String(e).slice(0, 300)); }
  await c2.close();
}
await b.close();
