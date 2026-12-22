// Drives the real launcher and takes screenshots. Usage: xvfb-run node scripts/ui-smoke.js <outdir>
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const out = process.argv[2] || 'dist/shots'; fs.mkdirSync(out, { recursive: true });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'uas-'));
  const app = await _electron.launch({ args: ['--no-sandbox', '.'], cwd: path.join(__dirname, '..'), env: { ...process.env, UAS_HOME: home } });
  const p = await app.firstWindow(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.waitForSelector('.hero');
  const shot = async (n) => { await p.waitForTimeout(450); await p.screenshot({ path: path.join(out, n + '.png') }); };
  await shot('ar-sm64');
  for (const g of ['sunshine', 'galaxy', 'galaxy2', 'nsmbw', 'wonder', 'smw', 'smb3', 'smb1', 'mk64', 'papermario', 'party1']) { await p.click(`.tile[data-arg=${g}]`); await shot('ar-' + g); }
  await p.click('.tile[data-arg=sunshine]'); await p.click('.port[data-arg=smsport]');
  for (const t of ['versions', 'gamefile', 'tune', 'mods', 'look']) { if (t === 'versions') await p.click('[data-act=sheet]'); else await p.click(`[role=tab][data-arg=${t}]`); await shot('sheet-' + t); }
  await p.keyboard.press('Escape');
  for (const v of ['together', 'trophies', 'options']) { await p.click(`nav [data-arg=${v}]`); await shot('ar-' + v); }
  await p.click('[data-act=lang][data-arg=en]'); await shot('en-options');
  await p.click('nav [data-arg=library]'); await shot('en-library');
  await p.keyboard.press('ArrowRight'); await shot('en-next');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(980, 640)); await shot('en-small');
  await p.click('nav [data-arg=options]'); await p.click('[data-act=theme][data-arg=day]'); await p.click('nav [data-arg=library]'); await shot('en-day');
  const over = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await app.close(); console.log('errors:', errs, 'overflow:', over); process.exit(errs.length || over ? 1 : 0);
})();
