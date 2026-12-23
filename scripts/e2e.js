// The whole journey against stand-in ports: one Play button from nothing to the running game, the Home menu
// over it, freeing space and getting it back, the cloud, and rooms. No real port or game is used.
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert/strict');
const { zip } = require('../test/zip');
const out = process.argv[2], root = path.join(__dirname, '..');
const GAME = `#!/bin/sh
if [ "$1" = --prepare ]; then echo "progress 0.4 reading"; sleep 0.3; echo "$@" >> "$UAS_LOG"; mkdir -p "$RECOMPLAUNCHER_DATA"; echo ok > "$RECOMPLAUNCHER_DATA/done"; exit 0; fi
{ echo "ARGS $*"; echo "MODE $RECOMPLAUNCHER_MODE"; cat config.toml 2>/dev/null; ls mods/smg1 2>/dev/null; } >> "$UAS_LOG"
mkdir -p saves; echo mine > saves/1.sav
trap 'echo BYE >> "$UAS_LOG"; exit 0' TERM
i=0; while [ $i -lt 300 ]; do sleep 0.1; i=$((i+1)); done
`;
const MANIFEST = { format: 1, inputs: [{ id: 'base', role: 'game', formats: [{ type: 'folder' }] }],
  prepare: { program: ['SuperNova1.AppImage'], args: ['--prepare', '--game={input:base}'], done: ['{data}/done'], options: [{ id: 'tool', label: 'Build tool', note: 'Needed to build.', required: true, args: ['--accept-tool'], license: { name: 'MIT', url: 'https://example.org/l' } }] },
  start: { program: ['SuperNova1.AppImage'], args: ['--start'] }, saves: ['{install}/saves'],
  config: [{ format: 'toml', file: '{install}/config.toml', game_path: 'paths/game' }], groups: [{ id: 'g', label: 'Graphics' }],
  settings: [{ id: 'res', group: 'g', label: 'Resolution', choices: [{ label: '1080p', set: { 'video/scale': '1' } }, { label: '4K', set: { 'video/scale': '2' } }], defaults: { 'video/scale': '1' } }, { id: 'vol', label: 'Volume', slider: { key: 'audio/volume', min: 0, max: 100, step: 5, format: '%d' }, defaults: { 'audio/volume': '80' } }, { id: 'inf', label: 'Infinite lives', choices: [{ label: 'Off', set: { 'cheat/lives': 'false' } }, { label: 'On', set: { 'cheat/lives': 'true' } }], defaults: { 'cheat/lives': 'false' } }] };

async function start(home, edition) {
  const app = await _electron.launch({ args: ['--no-sandbox', '.'], cwd: root, env: { ...process.env, UAS_HOME: home, UAS_EDITION: edition, UAS_LOG: path.join(home, 'log.txt') } });
  const p = await app.firstWindow(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(9000); app.context().setDefaultTimeout(9000); await p.waitForSelector('.card3');
  // Stands in for GitHub: one release holding the stand-in port. The Arabic pack is refused, as if offline.
  const pack = zip([['SuperNova1.AppImage', GAME], ['recomplauncher.json', JSON.stringify(MANIFEST)]]).toString('base64');
  await app.evaluate((_e, b64) => { const body = Buffer.from(b64, 'base64'); globalThis.fetch = async (u) => { u = String(u); if (/releases\/latest$/.test(u)) return Response.json({ tag_name: 'v9', assets: [{ name: 'SuperNova1-linux-x86_64.zip', size: body.length, browser_download_url: 'https://github.com/x/y/releases/download/v9/a.zip' }] }); if (/v9\/a\.zip$/.test(u)) return new Response(body); throw new TypeError('fetch failed'); }; }, pack);
  const choose = (f) => app.evaluate(({ dialog }, x) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [x] }); }, f);
  const log = path.join(home, 'log.txt');
  const logged = async (re, ms = 9000) => { for (let i = 0; i < ms / 100; i++) { if (fs.existsSync(log) && re.test(fs.readFileSync(log, 'utf8'))) return; await p.waitForTimeout(100); } throw new Error('not seen: ' + re + '\n' + (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : 'no log')); };
  const open = async (id) => { await p.click('nav [data-arg=home]'); await p.focus(`.card3[data-arg="${id}"]`); await p.keyboard.press('Enter'); await p.waitForSelector('.game'); };
  const shot = async (w, n) => { if (out) { await w.waitForTimeout(400); await w.screenshot({ path: path.join(out, 'e2e-' + n + '.png') }); } };
  return { app, p, errs, choose, log, logged, open, shot };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'uas-e2e-'));
const stand = () => { const d = path.join(tmp(), 'My Switch copy'); fs.mkdirSync(path.join(d, 'exefs'), { recursive: true }); fs.mkdirSync(path.join(d, 'romfs')); fs.writeFileSync(path.join(d, 'exefs/main'), 'stand-in'); fs.writeFileSync(path.join(d, 'romfs/a'), 'x'); return d; };

async function journey() {
  const home = tmp(), nx = stand(), x = await start(home, 'private'), { app, p } = x;
  await x.open('galaxy'); await x.choose(nx); await p.click('.cta [data-act=play]');
  await p.click('#dialog [data-act=needFile]'); await p.waitForSelector('#dialog [data-act=agree]'); await x.shot(p, 'consent'); await p.click('#dialog [data-act=agree]');
  await x.logged(/--prepare --game=.*My Switch copy --accept-tool\n/); await x.logged(/ARGS --play\nMODE desktop/);
  await p.waitForSelector('.toast'); assert.match(await p.textContent('.toast'), /التعريب/); // offline: the game still starts, and it says so
  const saved = () => JSON.parse(fs.readFileSync(path.join(home, 'data/launcher.json')));
  assert.ok(saved().ports.supernova1.exe.startsWith('@home/')); assert.match(fs.readFileSync(path.join(home, 'ports/supernova1/config.toml'), 'utf8'), /game = ".*My Switch copy"/);

  // The Home menu
  assert.equal(await app.evaluate(() => global.uasTest.overlay.toggle()), true);
  let o; for (let i = 0; i < 50 && !o; i++) { o = app.windows().find((w) => w.url().endsWith('overlay.html')); await p.waitForTimeout(50); }
  await o.waitForSelector('#rail [data-arg=tune]');
  const pid = await app.evaluate(() => [...global.uasTest.running.values()][0].pid), stat = () => fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1][0];
  assert.equal(stat(), 'T', 'the game is paused'); await x.shot(o, 'home-menu');
  await o.keyboard.press('ArrowDown'); assert.equal(await o.getAttribute('#rail [aria-current=true]', 'data-arg'), 'tune'); await x.shot(o, 'home-settings');
  await o.click('#pane [data-arg=res] [data-by="1"]'); await o.waitForSelector('.apply');
  assert.ok(!/scale = 2/.test(fs.readFileSync(path.join(home, 'ports/supernova1/config.toml'), 'utf8')), 'waits for the restart');
  await o.click('#rail [data-arg=cheats]'); await o.click('#pane [data-arg=inf] [data-by="1"]'); await o.waitForSelector('.apply'); await x.shot(o, 'home-cheats');
  await o.click('.apply [data-act=ask]'); await o.click('[data-sure]'); await x.logged(/BYE[\s\S]*ARGS --play[\s\S]*scale = 2[\s\S]*lives = true/);
  await app.evaluate(() => global.uasTest.overlay.toggle()); o = null; for (let i = 0; i < 50 && !o; i++) { o = app.windows().find((w) => w.url().endsWith('overlay.html')); await p.waitForTimeout(50); }
  await o.waitForSelector('#rail button'); await o.keyboard.press('Escape'); await p.waitForTimeout(500);
  const now = await app.evaluate(() => [...global.uasTest.running.values()][0].pid); assert.notEqual(fs.readFileSync(`/proc/${now}/stat`, 'utf8').split(') ')[1][0], 'T', 'the game goes on');
  await app.evaluate(() => global.uasTest.overlay.toggle()); await o.waitForTimeout(400); await o.click('#rail [data-arg=quit]'); await o.click('[data-sure]');
  await p.waitForSelector('.cta [data-act=play]'); assert.equal(await app.evaluate(() => global.uasTest.running.size), 0);

  // The launcher's own settings page reads the same file; the controller-style row changes it.
  await p.click('[role=tab][data-arg=tune]'); await p.waitForSelector('[data-arg=vol]'); await p.focus('[data-arg=vol]'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(400);
  assert.match(fs.readFileSync(path.join(home, 'ports/supernova1/config.toml'), 'utf8'), /volume = 85/); await x.shot(p, 'settings');

  // Free the space: the game goes, the save stays, and it returns.
  await p.click('[role=tab][data-arg=files]'); await p.click('[data-act=freeAsk]'); await p.waitForSelector('#dialog [data-act=free]'); await x.shot(p, 'free'); await p.click('#dialog [data-act=free]');
  for (let i = 0; i < 40 && fs.existsSync(path.join(home, 'ports/supernova1')); i++) await p.waitForTimeout(100);
  assert.ok(!fs.existsSync(path.join(home, 'ports/supernova1'))); assert.ok(fs.existsSync(path.join(home, 'data/kept/supernova1/files/saves/1.sav'))); assert.ok(fs.existsSync(path.join(nx, 'exefs/main')), 'the own copy is never touched');
  fs.writeFileSync(path.join(home, 'data/kept/supernova1/files/saves/2.sav'), 'old'); fs.rmSync(x.log); await p.waitForTimeout(300);
  await p.click('.cta [data-act=play]'); await x.logged(/ARGS --play[\s\S]*volume = 85/); assert.equal(fs.readFileSync(path.join(home, 'ports/supernova1/saves/2.sav'), 'utf8'), 'old');
  await app.evaluate(() => process.kill(-[...global.uasTest.running.values()][0].pid, 'SIGTERM')); await p.waitForSelector('.cta [data-act=play]');

  // Fill the cloud from here, then play from it on "another PC".
  const cl = tmp(); await x.choose(cl); await p.click('nav [data-arg=options]'); await p.click('[data-act=cloudPick]'); await p.waitForSelector('[data-act=cloudPush]'); await p.click('[data-act=cloudPush]');
  for (let i = 0; i < 50 && !fs.existsSync(path.join(cl, 'ultra-cloud.json')); i++) await p.waitForTimeout(100); await x.shot(p, 'private-options');
  assert.deepEqual(x.errs, []); await app.close(); return cl;
}
async function fromCloud(cl) {
  const home = tmp(), x = await start(home, 'cloud'), { p, app } = x;
  await p.click('nav [data-arg=options]'); await x.choose(cl); await p.click('[data-act=cloudPick]'); await p.waitForSelector('[data-act=cloudForget]'); await x.shot(p, 'cloud-options');
  await x.open('galaxy'); await x.shot(p, 'cloud-game'); await p.click('.cta [data-act=play]'); await p.click('#dialog [data-act=agree]'); await x.logged(/ARGS --play/);
  assert.ok(fs.existsSync(path.join(home, 'data/files/galaxy.nx/My Switch copy/exefs/main')));
  await app.evaluate(() => process.kill(-[...global.uasTest.running.values()][0].pid, 'SIGTERM')); await p.waitForSelector('.cta [data-act=play]');
  await p.click('[role=tab][data-arg=files]'); await p.click('[data-act=freeAsk]'); await p.click('#dialog [data-act=free]');
  for (let i = 0; i < 40 && fs.existsSync(path.join(home, 'data/files/galaxy.nx')); i++) await p.waitForTimeout(100);
  assert.ok(!fs.existsSync(path.join(home, 'data/files/galaxy.nx')) && !fs.existsSync(path.join(home, 'ports/supernova1'))); assert.ok(fs.existsSync(path.join(cl, 'galaxy/nx/My Switch copy/exefs/main')));
  assert.deepEqual(x.errs, []); await app.close();
}
async function roomsAndRules() {
  const home = tmp(), x = await start(home, 'public'), { p, app } = x, dir = path.join(home, 'coop'); fs.mkdirSync(dir);
  const exe = path.join(dir, 'sm64coopdx'); fs.writeFileSync(exe, '#!/bin/sh\necho "ARGS $*" >> "$UAS_LOG"\nsleep 1\n', { mode: 0o755 });
  assert.equal(await p.$('[data-act=cloudPick], [data-act=vaultScan]'), null);
  await x.open('sm64'); await p.click('[role=tab][data-arg=files]'); await x.choose(exe); await p.click('[data-act=pickExe]'); await p.waitForSelector('[data-act=unlink]');
  const wrong = path.join(home, 'x.z64'), b = Buffer.alloc(4096); b.writeUInt32BE(0x80371240, 0); fs.writeFileSync(wrong, b); await x.choose(wrong);
  await p.click('.cta [data-act=play]'); await p.click('#dialog [data-act=needFile]'); await p.waitForSelector('.toast'); assert.ok(await p.$('#dialog:not([hidden])'), 'a wrong ROM is refused'); await p.keyboard.press('Escape');
  assert.deepEqual(x.errs, []); await app.close();
}
(async () => { const t = Date.now(); const [cl] = await Promise.all([journey(), roomsAndRules()]); await fromCloud(cl); console.log('e2e passed', Math.round((Date.now() - t) / 1000) + 's'); process.exit(0); })().catch((e) => { console.error(e); process.exit(1); });
