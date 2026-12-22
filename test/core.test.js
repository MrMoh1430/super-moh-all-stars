'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), crypto = require('crypto');
const lib = (n) => require('../src/main/lib/' + n);
const { checkFile, scanVault } = lib('romcheck'), inst = lib('install'), rooms = lib('rooms'), settings = lib('settings'), mods = lib('mods');
const { Discord, encode } = lib('discord'), auth = lib('discordAuth'), ra = lib('ra'), { Store } = lib('store');
const catalog = lib('catalog').loadCatalog(path.join(__dirname, '../catalog/catalog.json'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'uas-t-'));
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const port = (id) => catalog.find(id).port;

function zip(entries) { // stored entries only, enough to exercise the unpacker
  const crcT = [...Array(256)].map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const out = [], cen = []; let off = 0;
  for (const [name, text] of entries) {
    const n = Buffer.from(name), d = Buffer.from(text), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt32LE(crc(d), 14); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc(d), 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    out.push(l, n, d); cen.push(c, n); off += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...out, cd, e]);
}

test('catalog is complete and consistent', () => {
  const ids = new Set();
  for (const g of catalog.games) for (const p of g.ports) {
    assert.ok(!ids.has(p.id)); ids.add(p.id);
    assert.match(p.id, /^[a-z0-9]{2,24}$/); assert.match(p.repo, /^[\w.-]+\/[\w.-]+$/);
    assert.ok(g.files[p.file], p.id); assert.ok(p.why.ar && p.why.en && p.settings && p.online);
    if (['lan', 'ingame'].includes(p.online.type)) assert.ok(p.online.how.ar && p.online.how.en, p.id);
    for (const r of Object.values(p.asset || {})) new RegExp(r);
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

test('settings reach each port in its own form', () => {
  const sms = settings.launchParts(port('smsport'), { fullscreen: true, vsync: false, fps: '120', volume: 55, scale: '99', evil: 'x' });
  assert.deepEqual(sms.env, { SMS_FULLSCREEN: '1', SMS_VSYNC: '0', SMS_FRAME_RATE: '120', SMS_VOLUME: '55' });
  assert.deepEqual(settings.launchParts(port('coopdx'), { fullscreen: false, playerName: '--server"x' }).args, ['--windowed', '--playername', 'serverx']);
  const d = tmp();
  fs.writeFileSync(path.join(d, 'smw.ini'), '[Graphics]\r\n# note\r\nFullscreen = 0\r\n#LinearFiltering = 0\r\n\r\n[KeyMap]\r\nFullscreen = Alt+Return\r\n');
  settings.writeFiles(port('snesrevsmw'), { fullscreen: true, smooth: true }, d);
  assert.equal(fs.readFileSync(path.join(d, 'smw.ini'), 'utf8'), '[Graphics]\r\n# note\r\nFullscreen = 1\r\nLinearFiltering = 1\r\n\r\n[KeyMap]\r\nFullscreen = Alt+Return\r\n');
  fs.writeFileSync(path.join(d, 'ghostship.cfg.json'), '{"CVars":{"gX":1},"Window":{"Width":640}}');
  settings.writeFiles(port('ghostship'), { fullscreen: true, width: '1920' }, d);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'ghostship.cfg.json'))), { CVars: { gX: 1 }, Window: { Width: 1920, Fullscreen: { Enabled: true } } });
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
  assert.equal(top('faceship', 'win', 'FaceShip-1.1.4-windows-x64.zip', 'FaceShip-Setup-v1.1.4-windows-x64.exe', 'FaceShip-Setup-v1.1.4-linux-x86_64.AppImage', 'SHA256SUMS.txt'), 'FaceShip-Setup-v1.1.4-windows-x64.exe');
  assert.equal(top('nsmbwmp', 'win', 'NSMBW-0.5.0-android.apk', 'NSMBW-0.5.0-linux-x86_64.tar.gz', 'NSMBW-0.5.0-windows-x64.zip'), 'NSMBW-0.5.0-windows-x64.zip');
  assert.equal(top('nebula', 'win', 'Nebula-Setup.exe.sig', 'Nebula-Setup.exe', 'Nebula-macos.zip'), 'Nebula-Setup.exe');
  assert.equal(top('smslauncher', 'win', 'SMS-Launcher-1-win.exe', 'SMS-Launcher-1-win-portable.exe', 'SMS-Launcher.AppImage'), 'SMS-Launcher-1-win-portable.exe');
  assert.equal(top('coopdx', 'win', 'sm64coopdx_v1.5.1_MacOS_ARM.zip', 'sm64coopdx_v1.5.1_Linux.zip', 'sm64coopdx_v1.5.1_Windows_OpenGL.zip'), 'sm64coopdx_v1.5.1_Windows_OpenGL.zip');
});

test('room codes round-trip, fit Discord, and reject hostile input', () => {
  const code = rooms.encode({ p: 'coopdx', h: 'some-long-hostname.example.com', o: 7777 });
  assert.ok(code.length <= 128); assert.deepEqual(rooms.decode(code), { p: 'coopdx', h: 'some-long-hostname.example.com', o: 7777 });
  for (const h of ['--server', 'a b', '1.2.3.4;calc', '$(x)']) assert.throws(() => rooms.encode({ p: 'coopdx', h }), /bad_room/);
  assert.throws(() => rooms.decode('UAS1-' + Buffer.from('{"p":"../x"}').toString('base64url')), /bad_room/);
  assert.deepEqual(rooms.launchParts(port('coopdx'), 'join', { h: '100.70.1.2', o: 7777 }, 'M').args, ['--client', '100.70.1.2', '7777', '--no-discord']);
  assert.deepEqual(rooms.launchParts(port('smsport'), 'join', { h: '10.0.0.2' }, 'محمد').env, { SMS_MULTIPLAYER: 'join', SMS_MULTIPLAYER_ADDRESS: '10.0.0.2:24002', SMS_MULTIPLAYER_NAME: 'محمد' });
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
