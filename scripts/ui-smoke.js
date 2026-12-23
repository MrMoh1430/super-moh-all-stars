// Drives the real launcher and takes screenshots. Usage: xvfb-run node scripts/ui-smoke.js <outdir>
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const out = process.argv[2] || 'dist/shots'; fs.mkdirSync(out, { recursive: true });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'uas-'));
  const app = await _electron.launch({ args: ['--no-sandbox', '.'], cwd: path.join(__dirname, '..'), env: { ...process.env, UAS_HOME: home } });
  const p = await app.firstWindow(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.waitForSelector('.card3'); await p.waitForTimeout(700);
  const wide = []; const shot = async (n) => { await p.waitForTimeout(420); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wide.push(n); await p.screenshot({ path: path.join(out, n + '.png') }); };
  await shot('ar-home');
  for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowLeft'); await shot('ar-home-sm64');
  if (!(await p.evaluate(() => document.activeElement.dataset.arg === 'sm64'))) errs.push('arrows should walk the series in order');
  const open = async (id) => { if (!(await p.$('.reel'))) await p.keyboard.press('Escape'); await p.focus(`.card3[data-arg="${id}"]`); await p.keyboard.press('Enter'); await p.waitForSelector('.game'); };
  await open('sm64'); await shot('ar-game-sm64');
  for (const t of ['tune', 'mods', 'files', 'look']) { await p.keyboard.press('e'); await shot('ar-tab-' + t); if ((await p.getAttribute('[role=tab][aria-selected=true]', 'data-arg')) !== t) errs.push('tab ' + t); }
  await open('galaxy'); await shot('ar-game-galaxy'); await p.click('[role=tab][data-arg=mods]'); await shot('ar-galaxy-mods');
  await open('sma1'); await shot('ar-game-none'); await open('sunshine'); await p.click('[role=tab][data-arg=tune]'); await shot('ar-sunshine-tune');
  await open('odyssey'); await p.keyboard.press('p'); await p.waitForSelector('#dialog:not([hidden])'); await shot('ar-need-file'); await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  for (const v of ['together', 'trophies', 'options']) { await p.click(`nav [data-arg=${v}]`); await shot('ar-' + v); }
  await p.click('[data-act=lang][data-arg=en]'); await shot('en-options');
  await p.keyboard.press('Escape'); await shot('en-home'); await p.keyboard.press('ArrowRight'); await open('3dworld'); await shot('en-game');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(980, 640)); await shot('en-game-small'); await p.keyboard.press('Escape'); await shot('en-home-small');
  await p.click('nav [data-arg=options]'); await p.click('[data-act=theme][data-arg=day]'); await open('nsmb'); await shot('en-day-game'); await p.keyboard.press('Escape'); await shot('en-day-home');
  await app.close(); console.log('errors:', errs, 'overflow:', wide); process.exit(errs.length || wide.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
