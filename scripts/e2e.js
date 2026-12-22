// Runs the real launcher against stand-in ports: link, verify, configure, launch, host, join, invite.
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert/strict'), crypto = require('crypto');
(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'uas-e2e-')), log = path.join(home, 'log.txt'), out = process.argv[2];
  const fake = (dir, name) => { fs.mkdirSync(path.join(home, dir), { recursive: true }); const f = path.join(home, dir, name); fs.writeFileSync(f, `#!/bin/sh\n{ echo "ARGS $*"; env | grep '^SMS_' | sort; pwd; echo END; } >> '${log}'\nsleep 1.2\n`, { mode: 0o755 }); return f; };
  const coop = fake('coop', 'sm64coopdx'), sms = fake('smsroot/build/linux-64', 'sms'); fs.writeFileSync(path.join(home, 'smsroot/settings.txt'), '');
  const iso = path.join(home, 'my.iso'), b = Buffer.alloc(4096); b.write('GMSE01', 0); fs.writeFileSync(iso, b);
  const wrong = path.join(home, 'wrong.iso'); b.write('GMSP01', 0); fs.writeFileSync(wrong, b);
  const app = await _electron.launch({ args: ['--no-sandbox', '.'], cwd: path.join(__dirname, '..'), env: { ...process.env, UAS_HOME: home } });
  const p = await app.firstWindow(); await p.waitForSelector('.hero');
  const choose = (f) => app.evaluate(({ dialog }, x) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [x] }); }, f);
  const logged = async (re) => { for (let i = 0; i < 40; i++) { if (fs.existsSync(log) && re.test(fs.readFileSync(log, 'utf8'))) return; await p.waitForTimeout(100); } throw new Error('not launched: ' + re + '\n' + (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '')); };
  const idle = () => p.waitForSelector('.cta [data-act=play]');
  await choose(coop); await p.click('.cta [data-act=pickExe]'); await idle();
  await p.click('[data-act=sheet]'); await p.click('[role=tab][data-arg=tune]'); await p.selectOption('[data-set=fullscreen]', 'true'); await p.click('[role=tab][data-arg=mods]');
  const mod = path.join(home, 'fun.lua'); fs.writeFileSync(mod, ''); await choose(mod); await p.click('[data-act=modAdd][data-arg=file]'); await p.waitForSelector('[data-act=mod]'); await p.click('[data-act=mod]'); await p.waitForSelector('[data-act=mod][aria-checked=false]');
  assert.ok(fs.existsSync(path.join(home, 'coop/mods-off/fun.lua'))); if (out) await p.screenshot({ path: path.join(out, 'e2e-mods.png') }); await p.keyboard.press('Escape');
  await p.click('.cta [data-act=play]'); await logged(/ARGS --fullscreen --playername Player\n/); await idle();
  await p.click('.tile[data-arg=sunshine]'); await p.click('.port[data-arg=smsport]'); await choose(sms); await p.click('.cta [data-act=pickExe]');
  await choose(wrong); await p.click('.cta [data-act=pickFile]'); await p.waitForSelector('.toast'); assert.ok(await p.$('.cta [data-act=pickFile]'), 'wrong disc must be refused');
  await choose(iso); await p.click('.cta [data-act=pickFile]'); await idle(); await p.click('.cta [data-act=play]'); await logged(/SMS_DISC_IMAGE=.*my\.iso[\s\S]*smsroot\n/); await idle();
  await p.click('nav [data-arg=together]'); await p.selectOption('#rp', 'coopdx'); await p.click('[data-act=roomHost]'); await p.waitForSelector('[data-act=roomClose]');
  const code = await p.textContent('.codebox'); await logged(/--server 7777 --no-discord/); if (out) await p.screenshot({ path: path.join(out, 'e2e-room.png') });
  await p.waitForSelector('[data-act=roomHost]'); await p.fill('#jc', code); await p.click('[data-act=roomCheck]'); await p.waitForSelector('#dialog [data-act=roomJoin]'); if (out) await p.screenshot({ path: path.join(out, 'e2e-join.png') });
  await p.click('#dialog [data-act=roomJoin]'); await logged(/--client \d+\.\d+\.\d+\.\d+ 7777/);
  const saved = JSON.parse(fs.readFileSync(path.join(home, 'data/launcher.json'))); assert.ok(saved.ports.coopdx.exe.startsWith('@home/')); assert.ok(saved.ports.coopdx.played >= 1);
  await app.close(); console.log('e2e passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
