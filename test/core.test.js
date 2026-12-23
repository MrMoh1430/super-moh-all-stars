'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), crypto = require('crypto');
const lib = (n) => require('../src/main/lib/' + n);
const { checkFile, scanVault } = lib('romcheck'), inst = lib('install'), rooms = lib('rooms'), mods = lib('mods'), profile = lib('profile'), native = lib('native'), pc = lib('pc'), cloud = lib('cloud'), arabic = lib('arabic');
const { Discord, encode } = lib('discord'), auth = lib('discordAuth'), ra = lib('ra'), { Store } = lib('store');
const catalog = lib('catalog').loadCatalog(path.join(__dirname, '../catalog/catalog.json'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'uas-t-'));
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const port = (id) => catalog.find(id).port;

const { zip } = require('./zip');

test('catalog: the 29 core games in order, every port complete', () => {
  assert.deepEqual(catalog.games.map((g) => g.id), 'mariobros smb1 smb2j smb2 smb3 sml smw sml2 allstars yoshi sm64 sma1 sma2 sma3 sma4 sunshine sm64ds nsmb galaxy nsmbw galaxy2 3dland nsmb2 nsmbu 3dworld smm odyssey smm2 wonder'.split(' '));
  const ids = new Set(), scenes = fs.readFileSync(path.join(__dirname, '../src/renderer/scenes.js'), 'utf8');
  for (const g of catalog.games) {
    assert.match(scenes, new RegExp(`\\n    ${g.scene}\\(`), g.scene); assert.ok(g.year >= 1983 && g.blurb.ar && g.blurb.en);
    if (!g.ports.length) assert.ok(catalog.game(g.instead));
    for (const p of g.ports) {
      assert.ok(!ids.has(p.id)); ids.add(p.id);
      assert.match(p.id, /^[a-z0-9-]{2,24}$/); assert.match(p.repo, /^[\w.-]+\/[\w.-]+$/);
      assert.ok(g.files[p.file], p.id); assert.ok(p.why.ar && p.why.en && p.online && p.need && p.need.gpu, p.id);
      if (['lan', 'ingame'].includes(p.online.type)) assert.ok(p.online.how.ar && p.online.how.en, p.id);
      if (p.home) assert.ok(catalog.find(p.home));
      if (p.ar) { inst.assertHost(p.ar.url); assert.match(p.ar.sha256, /^[0-9a-f]{64}$/); assert.ok(p.mods && p.mods.folders, p.id); }
      if (p.keys) for (const k of ['save', 'load', 'menu', 'cheats', 'mods', 'browser']) if (p.keys[k]) assert.ok(!native.codes(p.keys[k].replace('{n}', '9')).includes(0), p.id + ' ' + k);
      for (const r of Object.values(p.asset || {})) new RegExp(r);
      const pr = profile.load(p, null); profile.describe(pr, profile.context('/x'));
    }
  }
});

test('N64 dumps verify in all three byte orders', () => {
  const d = tmp(), z = crypto.randomBytes(4096); z.writeUInt32BE(0x80371240, 0);
  const rule = { kind: 'n64', sha1: [sha1(z)], ext: ['z64', 'n64', 'v64'] };
  for (const [n, b] of [['a.z64', z], ['a.v64', Buffer.from(z).swap16()], ['a.n64', Buffer.from(z).swap32()]]) { fs.writeFileSync(path.join(d, n), b); assert.equal(checkFile(rule, path.join(d, n)).code, 'verified', n); }
  z[99] ^= 1; fs.writeFileSync(path.join(d, 'b.z64'), z); assert.equal(checkFile(rule, path.join(d, 'b.z64')).code, 'wrong_hash');
});

test('SNES copier header and NES header are ignored when hashing', () => {
  const d = tmp(), body = crypto.randomBytes(32768);
  fs.writeFileSync(path.join(d, 'a.smc'), Buffer.concat([Buffer.alloc(512), body]));
  assert.equal(checkFile({ kind: 'snes', sha1: [sha1(body)], ext: ['smc'] }, path.join(d, 'a.smc')).code, 'verified');
  fs.writeFileSync(path.join(d, 'a.nes'), Buffer.concat([Buffer.from('NES\x1a'), Buffer.alloc(12), body]));
  assert.equal(checkFile({ kind: 'nes', sha1: [sha1(body)], ext: ['nes'] }, path.join(d, 'a.nes')).code, 'verified');
});

test('disc ID and revision are read from every container; region and revision enforced', () => {
  const d = tmp(), g = catalog.game('nsmbw').files.disc;
  const mk = (name, tag, off, id, rev) => { const b = Buffer.alloc(off + 0x100); b.write(tag, 0, 'latin1'); b.write(id, off, 'latin1'); b[off + 7] = rev; const p = path.join(d, name); fs.writeFileSync(p, b); return p; };
  for (const [n, t, o] of [['a.iso', '', 0], ['a.wbfs', 'WBFS', 0x200], ['a.ciso', 'CISO', 0x8000], ['a.rvz', 'RVZ\x01', 0x58]]) assert.equal(checkFile(g, mk(n, t, o, 'SMNE01', 1)).code, 'verified', n);
  assert.equal(checkFile(g, mk('r0.iso', '', 0, 'SMNE01', 0)).code, 'wrong_rev');
  assert.equal(checkFile(g, mk('jp.iso', '', 0, 'SMNJ01', 1)).code, 'wrong_region');
  const eu = mk('eu.iso', '', 0, 'SMNP01', 1);
  assert.equal(checkFile(g, eu, port('nsmbwmp')).code, 'wrong_region'); assert.equal(checkFile(g, eu, port('nsmbwc')).code, 'verified');
  fs.mkdirSync(path.join(d, 'sub')); fs.renameSync(eu, path.join(d, 'sub/eu.iso'));
  assert.ok(scanVault(path.join(d, 'sub'), catalog)['nsmbw.disc'].endsWith('eu.iso'));
});

test('port settings: read from the port\'s file, changed in place, everything else kept', () => {
  const d = tmp(), ini = path.join(d, 'c.ini');
  const p = { inputs: [], saves: [], config: [{ id: 'main', format: 'ini', file: '{install}/c.ini', ensure: { 'A/Path': '{input:game}' } }], settings: [
    { id: 'full', label: 'Fullscreen', choices: [{ label: 'Off', set: { 'Graphics/Fullscreen': '0' } }, { label: 'On', set: { 'Graphics/Fullscreen': '1' } }] },
    { id: 'vol', slider: { key: 'Audio/Volume', min: 0, max: 1, step: 0.05, format: '%.2f' }, defaults: { 'Audio/Volume': '1' } },
    { id: 'lives', in: 'args', choices: [{ label: 'Off' }, { label: 'On', args: ['--lives'] }] }] };
  const text = '[Graphics]\r\n; note\r\nFullscreen = 0\r\n\r\n[KeyMap]\r\nFullscreen = Alt+Return\r\n'; fs.writeFileSync(ini, text);
  const c = profile.context(d, { game: '/g/x.iso', '@main': '/g/x.iso' }), kept = {};
  assert.deepEqual(profile.describe(p, c, kept).map((r) => r.value), [0, 1, 0]);
  profile.change(p, c, 'full', 1, kept); profile.change(p, c, 'vol', 0.35, kept); profile.change(p, c, 'lives', 1, kept);
  assert.equal(fs.readFileSync(ini, 'utf8'), text.replace('Fullscreen = 0', 'Fullscreen = 1').trimEnd() + '\r\n\r\n[Audio]\r\nVolume = 0.35\r\n');
  assert.equal(fs.readFileSync(ini + '.before-launcher', 'utf8'), text);
  assert.throws(() => profile.change(p, c, 'vol', 7, kept), /unknown_setting/); assert.throws(() => profile.change(p, c, 'full', 9, kept), /unknown_setting/);
  fs.writeFileSync(path.join(d, 'g.exe'), ''); p.start = { program: ['g.exe'], args: ['--rom', '{input:game}', '--bios', '{input:bios}', '--k={input:none}'], env: { PATH: '/evil', GOOD: '{install}' } };
  const run = profile.start(p, c, path.join(d, 'g.exe'), kept);
  assert.deepEqual(run.args, ['--rom', '/g/x.iso', '--lives']); assert.notEqual(run.env.PATH, '/evil'); assert.equal(run.env.GOOD, d);
  assert.match(fs.readFileSync(ini, 'utf8'), /\[A\]\r\nPath = \/g\/x\.iso/);
});

test('a port cannot make the launcher write or run anything outside its folder', () => {
  const d = tmp(), out = path.join(path.dirname(d), 'outside.ini'); fs.writeFileSync(path.join(path.dirname(d), 'evil.exe'), '');
  const p = { inputs: [], saves: ['{install}/../..', '{home}', '{install}/saves'], config: [{ id: 'main', format: 'ini', file: '{install}/../outside.ini', always: { 'a/b': '1' } }], settings: [{ id: 's', choices: [{ set: { 'a/b': '1' } }] }], start: { program: ['../evil.exe', '/bin/sh'] } };
  const c = profile.context(d); assert.throws(() => profile.change(p, c, 's', 0, {}), /config_outside/);
  assert.throws(() => profile.start(p, c, null, {}), /not_installed/); assert.ok(!fs.existsSync(out));
  assert.deepEqual(profile.keepPaths(p, c), [path.join(d, 'saves')]);
});

test('one-time build: consent options, progress, done check, again after an update', { skip: process.platform === 'win32' }, async () => {
  const d = tmp(), exe = path.join(d, 'tool'); fs.writeFileSync(exe, '#!/bin/sh\necho "progress 0.5 halfway"\necho "$@" > "$3/args.txt"\n[ "$1" = bad ] && { echo broken; exit 3; }\necho ok > "$3/done.txt"\n', { mode: 0o755 });
  const p = { inputs: [], saves: [], config: [], settings: [], prepare: { program: ['tool'], args: ['make', '{input:game}', '{data}'], done: ['{data}/done.txt'], options: [{ id: 'rust', label: 'Rust', required: true, args: ['--accept'], license: { name: 'MIT', url: 'https://x.org' } }, { id: 'win', os: ['windows'], label: 'w' }, { id: 'hd', label: 'HD', args: ['--hd'], license: { name: 'z', url: 'javascript:x' } }] } };
  const c = profile.context(d, { game: 'G' });
  assert.deepEqual(profile.consents(p).map((o) => [o.id, o.on, !!o.license]), [['rust', true, true], ['hd', false, false]]);
  assert.ok(profile.needsPrepare(p, c, 'v1')); const seen = [];
  await profile.prepare(p, c, { chosen: ['rust'], onProgress: (g) => seen.push(g) });
  assert.deepEqual(seen, [{ part: 0.5, text: 'halfway' }]); assert.equal(fs.readFileSync(path.join(d, 'recompdata/args.txt'), 'utf8').trim(), `make G ${d}/recompdata --accept`);
  assert.ok(!profile.needsPrepare(p, c, 'v1', 'v1')); assert.ok(profile.needsPrepare(p, c, 'v2', 'v1'));
  p.prepare.args[0] = 'bad'; await assert.rejects(profile.prepare(p, c, {}), (e) => e.message === 'prepare_failed' && e.tail === 'broken');
  assert.deepEqual(profile.parseProgress('@@NSMB_STAGE|Building|40|60'), { part: 0.4, text: 'Building' });
});

test('PC check compares with the port\'s needs and says when it does not know', () => {
  const me = { cpu: 'x', sse42: true, avx2: true, ram: 15.7, os: '11', gpu: { name: 'g', kind: 'dgpu', vulkan: '1.3', vram: 8 * 1024 ** 3 } }, need = { ram: [8, 16], cpu: ['sse42', 'avx2'], vk: '1.3', gpu: ['any', 'dgpu'], disk: 10, os: '10', est: ['gpu'] };
  const v = (pcs, free = 50, n = need) => pc.compare(n, { ...me, ...pcs }, free).verdict;
  assert.equal(v({}), 'ok'); assert.equal(v({ ram: 7.8 }), 'low'); assert.equal(v({ ram: 3.9 }), 'no'); assert.equal(v({ avx2: false }), 'low'); assert.equal(v({ sse42: null, avx2: null }), 'unknown');
  assert.equal(v({ gpu: { ...me.gpu, kind: 'igpu' } }), 'low'); assert.equal(v({ gpu: { ...me.gpu, vulkan: '1.2' } }), 'no'); assert.equal(v({ gpu: null }), 'unknown'); assert.equal(v({ os: '7' }), 'no'); assert.equal(v({}, 3), 'no');
  assert.equal(pc.compare(need, me, 3, true).verdict, 'ok'); assert.ok(pc.compare(need, me, 50).rows.find((r) => r.key === 'gpu').est);
});

test('Arabic: placed once, moved aside when the app is in English', async () => {
  const d = tmp(), cache = tmp(), body = zip([['Arabic_X/romfs/a.arc', 'عربي']]), sum = crypto.createHash('sha256').update(body).digest('hex');
  const p = { id: 'x', mods: { dir: 'mods/g', base: 'exe', folders: true }, ar: { url: 'https://github.com/a/b/x.zip', sha256: sum, size: body.length } };
  fs.writeFileSync(path.join(cache, sum + '.zip'), body);
  assert.equal(await arabic.apply(p, d, true, cache), 'on'); assert.ok(fs.existsSync(path.join(d, 'mods/g/Arabic_x/romfs/a.arc')));
  assert.equal(await arabic.apply(p, d, false, cache), 'off'); assert.ok(!fs.existsSync(path.join(d, 'mods/g/Arabic_x'))); fs.rmSync(cache, { recursive: true });
  assert.equal(await arabic.apply(p, d, true, cache), 'on');
});

test('cloud: own files go up and come back identical; damage and escapes are refused', async () => {
  const up = tmp(), down = tmp(), src = tmp(), game = path.join(src, 'My Game'); fs.mkdirSync(path.join(game, 'romfs/a b'), { recursive: true }); fs.writeFileSync(path.join(game, 'romfs/a b/x#1.bin'), crypto.randomBytes(70000)); fs.writeFileSync(path.join(game, 'main'), 'm'); fs.writeFileSync(path.join(src, 'r.z64'), 'rom');
  await cloud.push(up, { 'galaxy.nx': game, 'sm64.rom': path.join(src, 'r.z64') }); const S = { type: 'folder', path: up }, ix = await cloud.index(S);
  assert.deepEqual(Object.keys(ix).sort(), ['galaxy.nx', 'sm64.rom']);
  const got = await cloud.pull(S, 'galaxy.nx', ix['galaxy.nx'], down); assert.deepEqual(fs.readFileSync(path.join(got, 'romfs/a b/x#1.bin')), fs.readFileSync(path.join(game, 'romfs/a b/x#1.bin')));
  assert.equal(fs.readFileSync(await cloud.pull(S, 'sm64.rom', ix['sm64.rom'], down), 'utf8'), 'rom');
  fs.writeFileSync(path.join(up, 'sm64/rom/r.z64'), 'bad'); await assert.rejects(cloud.pull(S, 'sm64.rom', ix['sm64.rom'], tmp()), /hash_mismatch/);
  await cloud.push(up, { 'sm64.rom': path.join(src, 'r.z64') }); assert.deepEqual(Object.keys(await cloud.index(S)).sort(), ['galaxy.nx', 'sm64.rom']);
  const part = { p: 'x', size: 1, sha256: '0'.repeat(64) };
  for (const bad of [{ 'a.b': { name: '../x', parts: [part] } }, { 'a.b': { name: 'x', parts: [{ ...part, p: '../../x' }] } }, { '../a.b': { name: 'x', parts: [part] } }]) assert.throws(() => cloud.validIndex({ format: 1, files: bad }), /cloud_index/);
  await assert.rejects(cloud.index({ type: 'webdav', url: 'http://x.org' }), /cloud_https/);
});

test('freeing space keeps saves and mods, and brings them back', () => {
  const d = path.join(tmp(), 'port'), shelf = path.join(tmp(), 's'); fs.mkdirSync(path.join(d, 'saves/deep'), { recursive: true }); fs.writeFileSync(path.join(d, 'saves/deep/1.sav'), 'mine'); fs.writeFileSync(path.join(d, 'big.bin'), 'x');
  cloud.shelve(d, [path.join(d, 'saves'), path.join(d, 'none'), '/etc'], shelf); fs.rmSync(d, { recursive: true }); fs.mkdirSync(d);
  assert.ok(cloud.unshelve(d, shelf)); assert.equal(fs.readFileSync(path.join(d, 'saves/deep/1.sav'), 'utf8'), 'mine'); assert.ok(!fs.existsSync(shelf));
});

test('mods switch off and on without loss, and names cannot escape', () => {
  const d = tmp(), src = path.join(tmp(), 'skin.o2r'), p = port('ghostship'); fs.writeFileSync(src, 'x');
  mods.add(p, d, src); mods.toggle(p, d, 'skin.o2r', false);
  assert.deepEqual(mods.list(p, d).mods, [{ name: 'skin.o2r', on: false, folder: false }]);
  assert.throws(() => mods.add(p, d, src), /mod_exists/); mods.toggle(p, d, 'skin.o2r', true); assert.ok(fs.existsSync(path.join(d, 'mods/skin.o2r')));
  assert.throws(() => mods.toggle(p, d, '../x', false), /bad_name/);
  const bad = path.join(tmp(), 'x.exe'); fs.writeFileSync(bad, ''); assert.throws(() => mods.add(p, d, bad), /mod_type/);
});

test('downloads check size and checksum; archives cannot write outside', async () => {
  const d = tmp(), body = zip([['port/game.exe', 'v2'], ['port/data/a.txt', 'a']]), digest = 'sha256:' + crypto.createHash('sha256').update(body).digest('hex');
  const f = async () => new Response(body), dl = path.join(d, 'a.zip');
  await inst.download({ url: 'x', size: body.length, digest }, dl, null, undefined, f);
  await assert.rejects(inst.download({ url: 'x', size: body.length, digest: 'sha256:00' }, dl + '2', null, undefined, f), /hash_mismatch/);
  await assert.rejects(inst.download({ url: 'x', size: 5 }, dl + '3', null, undefined, f), /size_mismatch/);
  assert.deepEqual(fs.readdirSync(d), ['a.zip']);
  const t = path.join(d, 'port'); fs.mkdirSync(path.join(t, 'port/saves'), { recursive: true });
  fs.writeFileSync(path.join(t, 'port/game.exe'), 'v1'); fs.writeFileSync(path.join(t, 'port/saves/me.sav'), 'mine');
  await inst.unpack(dl, t);
  assert.equal(fs.readFileSync(path.join(t, 'port/game.exe'), 'utf8'), 'v2'); assert.equal(fs.readFileSync(path.join(t, 'port/saves/me.sav'), 'utf8'), 'mine');
  assert.ok(inst.findExe(t, ['GAME.EXE']).endsWith('game.exe'));
  fs.writeFileSync(path.join(d, 'evil.zip'), zip([['../evil.txt', 'x']]));
  await assert.rejects(inst.unpack(path.join(d, 'evil.zip'), t)); assert.ok(!fs.existsSync(path.join(d, 'evil.txt'))); assert.ok(fs.existsSync(path.join(t, 'port/game.exe')));
  assert.throws(() => inst.assertHost('https://github.com.evil.io/x'), /bad_host/); assert.throws(() => inst.assertHost('http://github.com/x'), /bad_host/);
});

test('the right release file is chosen', () => {
  const a = (...n) => n.map((name) => ({ name, size: 1, browser_download_url: 'u' }));
  const top = (id, plat, ...n) => inst.rankAssets(port(id), a(...n), plat, 'x64')[0].name;
  assert.equal(top('faceship', 'win', 'FaceShip-1.1.4-windows-x64.zip', 'FaceShip-Setup-v1.1.4-windows-x64.exe', 'FaceShip-Setup-v1.1.4-linux-x86_64.AppImage', 'SHA256SUMS.txt'), 'FaceShip-1.1.4-windows-x64.zip');
  assert.equal(top('nsmbwmp', 'win', 'NSMBW-0.5.0-android.apk', 'NSMBW-0.5.0-linux-x86_64.tar.gz', 'NSMBW-0.5.0-windows-x64.zip'), 'NSMBW-0.5.0-windows-x64.zip');
  assert.equal(top('nebula', 'win', 'Nebula-Setup.exe.sig', 'Nebula-Setup.exe', 'Nebula-macos.zip'), 'Nebula-Setup.exe');
  assert.equal(top('sms', 'win', 'SMS-Launcher-1-win.exe', 'SMS-Launcher-1-win-portable.exe', 'SMS-Launcher.AppImage'), 'SMS-Launcher-1-win-portable.exe');
  assert.equal(top('coopdx', 'win', 'sm64coopdx_v1.5.1_MacOS_ARM.zip', 'sm64coopdx_v1.5.1_Linux.zip', 'sm64coopdx_v1.5.1_Windows_OpenGL.zip'), 'sm64coopdx_v1.5.1_Windows_OpenGL.zip');
});

test('room codes round-trip, fit Discord, and reject hostile input', () => {
  const code = rooms.encode({ p: 'coopdx', h: 'some-long-hostname.example.com', o: 7777 });
  assert.ok(code.length <= 128); assert.deepEqual(rooms.decode(code), { p: 'coopdx', h: 'some-long-hostname.example.com', o: 7777 });
  for (const h of ['--server', 'a b', '1.2.3.4;calc', '$(x)']) assert.throws(() => rooms.encode({ p: 'coopdx', h }), /bad_room/);
  assert.throws(() => rooms.decode('UAS1-' + Buffer.from('{"p":"../x"}').toString('base64url')), /bad_room/);
  assert.deepEqual(rooms.launchParts(port('coopdx'), 'join', { h: '100.70.1.2', o: 7777 }, 'M').args, ['--client', '100.70.1.2', '7777', '--no-discord']);
  const ip = (address) => [{ address, family: 'IPv4', internal: false }];
  assert.deepEqual(rooms.addresses({ eth: ip('192.168.1.5'), tail: ip('100.101.1.1'), 'vEthernet (WSL)': ip('172.20.0.1') }).map((x) => x.kind), ['tailscale', 'lan']);
});

test('Discord IPC: handshake, split frames, presence with invite, incoming join', { skip: process.platform === 'win32' }, async () => {
  const sock = path.join(tmp(), 'discord-ipc-0'), got = []; let peer;
  const srv = net.createServer((c) => { peer = c; c.on('data', (b) => { while (b.length) { const n = b.readInt32LE(4); const m = JSON.parse(b.subarray(8, 8 + n)); got.push(m); b = b.subarray(8 + n); if (m.client_id) { const f = encode(1, { evt: 'READY', data: { user: { id: '1' } } }); c.write(f.subarray(0, 5)); setTimeout(() => c.write(f.subarray(5)), 20); } } }); }).listen(sock);
  const d = new Discord([sock]); d.presence({ details: 'سوبر ماريو 64', party: { id: 'r', size: 1, max: 16 }, secret: 'UAS1-abc' });
  const ready = new Promise((r) => d.on('state', (s) => s === 'ready' && r())); await d.connect('123456789012345678'); await ready; await new Promise((r) => setTimeout(r, 50));
  assert.ok(got.some((m) => m.cmd === 'SUBSCRIBE' && m.evt === 'ACTIVITY_JOIN'));
  const act = got.find((m) => m.cmd === 'SET_ACTIVITY').args.activity; assert.equal(act.secrets.join, 'UAS1-abc'); assert.deepEqual(act.party.size, [1, 16]);
  const join = new Promise((r) => d.on('join', r)); peer.write(encode(1, { cmd: 'DISPATCH', evt: 'ACTIVITY_JOIN', data: { secret: 'S' } })); assert.equal(await join, 'S');
  d.close(); srv.close();
});

test('Discord login uses PKCE, checks state and keeps no token', async () => {
  const seen = []; let first;
  const fetcher = async (u, o) => { seen.push([u, o]); return Response.json(u.endsWith('token') ? { access_token: 'T' } : { id: '9', username: 'moh', global_name: 'Mohammed', avatar: null }); };
  const me = await auth.login({ clientId: '1', port: 53991, fetcher, open: async (u) => {
    const q = new URL(u).searchParams; first = q; const cb = 'http://127.0.0.1:53991/callback?code=C&state=';
    assert.equal((await fetch(cb + 'wrong')).status, 400); await fetch(cb + q.get('state'));
  } });
  assert.deepEqual(me, { id: '9', name: 'Mohammed', avatar: null });
  const body = seen[0][1].body; assert.equal(crypto.createHash('sha256').update(body.get('code_verifier')).digest('base64url'), first.get('code_challenge')); assert.equal(body.get('client_secret'), null);
});

test('RetroAchievements keeps Mario games only', async () => {
  const rows = await ra.progress({ user: 'u', key: 'k', fetcher: async () => Response.json({ Results: [{ GameID: 1, Title: 'Super Mario 64', NumAwarded: 3, MaxPossible: 10 }, { GameID: 2, Title: 'Sonic' }, { GameID: 3, Title: '~Hack~ Mario X' }] }) });
  assert.deepEqual(rows.map((r) => r.id), [1]);
  await assert.rejects(ra.progress({ user: 'u', key: 'k', fetcher: async () => new Response('', { status: 401 }) }), /ra_auth/);
});

test('a damaged settings file is set aside, not lost', () => {
  const f = path.join(tmp(), 'a.json'); fs.writeFileSync(f, '{bad'); const s = new Store(f, { x: 1 }); assert.equal(s.data.x, 1); assert.ok(fs.existsSync(f + '.damaged')); s.save(); assert.equal(new Store(f).data.x, 1);
});
