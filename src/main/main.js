'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, clipboard, session, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Store } = require('./lib/store');
const { loadCatalog } = require('./lib/catalog');
const { checkFile, scanVault } = require('./lib/romcheck');
const inst = require('./lib/install');
const settings = require('./lib/settings');
const mods = require('./lib/mods');
const rooms = require('./lib/rooms');
const { Discord } = require('./lib/discord');
const auth = require('./lib/discordAuth');
const ra = require('./lib/ra');

const ROOT = path.join(__dirname, '../..');
const WIN = process.platform === 'win32';
const edition = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'edition.json'), 'utf8')).edition; } catch { return 'public'; } })();
const isPrivate = edition === 'private';
// The private edition is portable: everything it writes stays beside the program.
const home = process.env.UAS_HOME || (app.isPackaged ? path.dirname(process.execPath) : path.join(ROOT, '.dev-data'));
const dataDir = isPrivate || process.env.UAS_HOME || !app.isPackaged ? path.join(home, 'data') : path.join(app.getPath('appData'), 'UltraAllStars');
fs.mkdirSync(dataDir, { recursive: true });
app.setPath('userData', path.join(dataDir, 'browser'));
const vaultDir = path.join(home, 'vault');
const portsDir = path.join(isPrivate ? home : dataDir, 'ports');

const catalog = loadCatalog(path.join(ROOT, 'catalog/catalog.json'));
const store = new Store(path.join(dataDir, 'launcher.json'), {
  prefs: { lang: 'ar', theme: 'night', motion: true, discordId: '', playerName: '', presence: true },
  files: {}, ports: {}, games: {}, discord: null, ra: null
});
const discord = new Discord();
let win = null, room = null, pendingJoin = null;
const running = new Map(), jobs = new Map();

const send = (name, data) => { if (win && !win.isDestroyed()) win.webContents.send('event', name, data); };
const portState = (id) => (store.data.ports[id] ||= {});
const gameState = (id) => (store.data.games[id] ||= {});
const portDir = (id) => path.join(portsDir, id);
// Paths inside the portable folder are stored relative, so it survives a change of drive letter.
const pack = (p) => { const r = path.relative(home, p); return r && !r.startsWith('..') && !path.isAbsolute(r) ? '@home/' + r.split(path.sep).join('/') : p; };
const unpackPath = (p) => (p && p.startsWith('@home/') ? path.join(home, p.slice(6)) : p);
const exeOf = (id) => { const p = unpackPath(portState(id).exe); return p && fs.existsSync(p) ? p : null; };
const slotOf = (game, port) => game.id + '.' + port.file;

function fileStatus(game, key, port) {
  const p = unpackPath(store.data.files[game.id + '.' + key]);
  if (!p) return null;
  return { name: path.basename(p), ...checkFile(game.files[key], p, port) };
}

const seal = (s) => (safeStorage.isEncryptionAvailable() ? { enc: safeStorage.encryptString(s).toString('base64') } : { mem: true });
let raMem = null;
const unseal = (o) => { try { return o && o.enc ? safeStorage.decryptString(Buffer.from(o.enc, 'base64')) : raMem; } catch { return null; } };

function state() {
  return {
    edition, version: app.getVersion(), platform: WIN ? 'win' : 'linux', prefs: store.data.prefs, verified: catalog.verified,
    redirect: auth.REDIRECT, vault: isPrivate ? vaultDir : null,
    discord: { state: discord.state, user: store.data.discord }, ra: store.data.ra ? { user: store.data.ra.user } : null,
    room: room && { ...room }, pendingJoin,
    games: catalog.games.map((g) => ({
      ...g, look: gameState(g.id), selected: g.ports.some((p) => p.id === gameState(g.id).port) ? gameState(g.id).port : g.ports[0].id,
      ports: g.ports.map((p) => {
        const s = portState(p.id);
        return { ...p, exePath: exeOf(p.id), tag: s.tag || null, played: s.played || 0, last: s.last || 0, running: running.has(p.id), busy: jobs.has(p.id), downloaded: !!(s.setup && fs.existsSync(unpackPath(s.setup))), fileState: fileStatus(g, p.file, p) };
      })
    }))
  };
}
const changed = () => { store.save(); send('state', state()); };

function presence() {
  if (!store.data.prefs.presence) return discord.presence();
  const ar = store.data.prefs.lang === 'ar';
  const L = (o) => (ar ? o.ar : o.en);
  if (room) {
    const { game, port } = catalog.find(room.port);
    return discord.presence({ details: L(game.title), state: ar ? 'غرفة مفتوحة' : 'Open room', start: room.since, party: { id: room.id, size: 1, max: port.online.max || 4 }, secret: room.code });
  }
  const id = [...running.keys()].at(-1);
  if (id) { const { game, port } = catalog.find(id); return discord.presence({ details: L(game.title), state: port.name, start: running.get(id).since }); }
  return discord.presence({ details: ar ? 'يتصفح المكتبة' : 'Browsing the library' });
}

function discordStart() {
  const id = store.data.prefs.discordId;
  if (!id) return discord.close();
  // Lets Discord open the launcher when a friend accepts an invite while it is closed.
  if (/^\d{17,20}$/.test(id) && app.isPackaged) app.setAsDefaultProtocolClient('discord-' + id);
  discord.connect(id);
}

const playerName = () => store.data.prefs.playerName || (store.data.discord && store.data.discord.name) || 'Player';

function launch(portId, extra = { args: [], env: {} }, alt = false) {
  const { game, port } = catalog.find(portId);
  if (running.has(portId)) throw new Error('already_running');
  let exe = exeOf(portId);
  if (!exe) throw new Error('not_installed');
  if (alt) { exe = port.altExe && inst.findExe(path.dirname(exe), port.altExe.exe, 0); if (!exe) throw new Error('not_installed'); }
  const values = { ...portState(portId).settings };
  const dir = path.dirname(exe);
  if (port.settings && port.settings.map && port.settings.map.playerName && !values.playerName) values.playerName = playerName();
  settings.writeFiles(port, values, dir);
  const s = settings.launchParts(port, values);
  const env = { ...process.env, ...s.env, ...extra.env };
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  if (port.filePass) {
    const st = fileStatus(game, port.file, port);
    if (!st || !st.ok) throw new Error('file_needed');
    env[port.filePass.env] = unpackPath(store.data.files[slotOf(game, port)]);
  }
  const cwd = port.cwdMarker ? mods.findMarker(dir, port.cwdMarker) : dir;
  const args = [...(alt ? [] : port.playArgs && portState(portId).played ? port.playArgs : []), ...s.args, ...extra.args];
  const script = WIN && /\.(cmd|bat)$/i.test(exe);
  if (script) { shell.openPath(exe); return; }
  const child = spawn(exe, args, { cwd, env, stdio: 'ignore', detached: true });
  const since = Date.now();
  running.set(portId, { since, child });
  child.on('error', (e) => { running.delete(portId); send('toast', { kind: 'bad', code: e.code === 'EACCES' ? 'no_exec' : 'start_failed' }); changed(); presence(); });
  child.on('exit', (code) => {
    if (!running.delete(portId)) return;
    const secs = Math.round((Date.now() - since) / 1000), ps = portState(portId);
    ps.played = (ps.played || 0) + secs; ps.last = Date.now();
    if (code && secs < 5) send('toast', { kind: 'bad', code: 'closed_early' });
    if (room && room.port === portId && room.launched) room = null;
    changed(); presence();
  });
  child.unref();
  if (store.data.prefs.minimize && win) win.minimize();
  changed(); presence();
}

async function install(portId, asset) {
  const { port } = catalog.find(portId);
  if (jobs.has(portId)) throw new Error('busy');
  if (running.has(portId)) throw new Error('already_running');
  const ctl = new AbortController();
  jobs.set(portId, ctl); send('state', state());
  try {
    const rel = await inst.latest(port);
    // The address always comes from the project's release, never from the page.
    const pick = rel.assets.find((a) => a.name === asset) || (asset ? null : rel.assets[0]);
    if (!pick) throw new Error('no_asset');
    const name = path.basename(pick.name);
    const dl = path.join(dataDir, 'downloads', portId, name);
    await inst.download(pick, dl, (d, t) => send('progress', { port: portId, done: d, total: t, step: 'download' }), ctl.signal);
    const ps = portState(portId);
    if (inst.ARCHIVE.test(name)) {
      send('progress', { port: portId, step: 'unpack' });
      const oldExe = exeOf(portId);
      const cfg = port.settings && port.settings.file && oldExe && path.join(path.relative(portDir(portId), path.dirname(oldExe)), port.settings.file);
      await inst.unpack(dl, portDir(portId), cfg && !cfg.startsWith('..') ? [cfg] : []);
      fs.rmSync(dl, { force: true });
      const exe = inst.findExe(portDir(portId), [...port.exe, ...(port.builder || [])]) || inst.guessExe(portDir(portId));
      if (exe) { ps.exe = pack(exe); if (!WIN) fs.chmodSync(exe, 0o755); }
      ps.tag = rel.tag; ps.date = rel.date;
      return { done: !!exe, code: exe ? 'installed' : 'choose_exe' };
    }
    if (!WIN) fs.chmodSync(dl, 0o755);
    ps.tag = rel.tag; ps.date = rel.date;
    // Portable programs are the port itself; installers are only opened when the user presses the button.
    if (/portable|\.appimage$/i.test(name)) {
      const dest = path.join(portDir(portId), name);
      fs.mkdirSync(portDir(portId), { recursive: true }); fs.rmSync(dest, { force: true }); fs.renameSync(dl, dest);
      ps.exe = pack(dest);
      return { done: true, code: 'installed' };
    }
    ps.setup = pack(dl);
    return { done: false, code: 'run_setup' };
  } catch (e) {
    if (ctl.signal.aborted) throw new Error('cancelled');
    throw e;
  } finally { jobs.delete(portId); changed(); }
}

const ask = async (opts) => { const r = await dialog.showOpenDialog(win, opts); return r.canceled ? null : r.filePaths[0]; };

const handlers = {
  state,
  prefs(p) {
    const cur = store.data.prefs, before = cur.discordId;
    if (['ar', 'en'].includes(p.lang)) cur.lang = p.lang;
    if (['night', 'day', 'sunset', 'oled'].includes(p.theme)) cur.theme = p.theme;
    for (const k of ['motion', 'presence', 'minimize']) if (typeof p[k] === 'boolean') cur[k] = p[k];
    if (typeof p.playerName === 'string') cur.playerName = p.playerName.replace(/[\u0000-\u001f"]/g, '').trim().slice(0, 23);
    if (typeof p.discordId === 'string') cur.discordId = p.discordId.replace(/\D/g, '').slice(0, 20);
    if (cur.discordId !== before) discordStart();
    changed(); presence();
  },
  async pickFile(gameId, key) {
    const game = catalog.game(gameId), rule = game.files[key];
    if (!rule) throw new Error('unknown_game');
    const p = await ask(rule.kind === 'folder' ? { properties: ['openDirectory'] } : { properties: ['openFile'], filters: [{ name: rule.ext.join(', '), extensions: rule.ext }, { name: '*', extensions: ['*'] }] });
    if (!p) return null;
    const r = checkFile(rule, p);
    if (r.ok) { store.data.files[gameId + '.' + key] = pack(p); changed(); }
    return r;
  },
  clearFile(gameId, key) { catalog.game(gameId); delete store.data.files[gameId + '.' + key]; changed(); },
  async pickExe(portId) {
    catalog.find(portId);
    const p = await ask({ properties: ['openFile'], filters: WIN ? [{ name: 'Program', extensions: ['exe', 'cmd', 'bat'] }] : [] });
    if (!p) return false;
    portState(portId).exe = pack(p); changed(); return true;
  },
  unlink(portId) { catalog.find(portId); const s = portState(portId); delete s.exe; delete s.tag; delete s.setup; changed(); },
  async release(portId) {
    const { port } = catalog.find(portId);
    const r = await inst.latest(port);
    return { tag: r.tag, date: r.date, assets: r.assets.map(({ name, size }) => ({ name, size })) };
  },
  install, cancelInstall(portId) { const j = jobs.get(portId); if (j) j.abort(); },
  async launch(portId, mode) {
    const { port } = catalog.find(portId);
    if (mode === 'setup') { const f = unpackPath(portState(portId).setup); if (!f || !fs.existsSync(f)) throw new Error('not_installed'); const err = await shell.openPath(f); if (err) throw new Error('start_failed'); return; }
    if (port.install === 'source' && !exeOf(portId)) throw new Error('not_installed');
    launch(portId, undefined, mode === 'alt');
  },
  openFolder(what, id) {
    let dir = null;
    if (what === 'port') { const e = exeOf(id); dir = e && path.dirname(e); }
    if (what === 'mods') { const { port } = catalog.find(id), e = exeOf(id); dir = mods.modsDir(port, e && path.dirname(e)); if (dir) fs.mkdirSync(dir, { recursive: true }); }
    if (what === 'vault' && isPrivate) { fs.mkdirSync(vaultDir, { recursive: true }); dir = vaultDir; }
    if (what === 'file') { const [g, k] = String(id).split('.'); const p = unpackPath(store.data.files[g + '.' + k]); if (p && fs.existsSync(p)) return shell.showItemInFolder(p); }
    if (!dir) throw new Error('not_installed');
    return shell.openPath(dir);
  },
  openLink(what, id) {
    const LINKS = { discordDev: 'https://discord.com/developers/applications', raKey: 'https://retroachievements.org/settings', tailscale: 'https://tailscale.com/download' };
    if (what === 'repo') return shell.openExternal('https://github.com/' + catalog.find(id).port.repo);
    if (what === 'raGame' && Number.isInteger(id)) return shell.openExternal('https://retroachievements.org/game/' + id);
    if (LINKS[what]) return shell.openExternal(LINKS[what]);
  },
  portSettings(portId) { const { port } = catalog.find(portId); return { fields: settings.schema(port), values: portState(portId).settings || {} }; },
  savePortSettings(portId, values) { const { port } = catalog.find(portId); portState(portId).settings = settings.clean(port, values || {}); store.save(); },
  mods(portId) { const { port } = catalog.find(portId), e = exeOf(portId); return mods.list(port, e && path.dirname(e)); },
  modToggle(portId, name, on) { const { port } = catalog.find(portId), e = exeOf(portId); if (running.has(portId)) throw new Error('already_running'); mods.toggle(port, e && path.dirname(e), name, !!on); },
  async modAdd(portId, folder) {
    const { port } = catalog.find(portId), e = exeOf(portId);
    const p = await ask({ properties: [folder ? 'openDirectory' : 'openFile'], filters: folder ? undefined : [{ name: 'Mod', extensions: port.mods.accept || ['*'] }] });
    return p ? mods.add(port, e && path.dirname(e), p) : null;
  },
  modDrop(portId, p) { const { port } = catalog.find(portId), e = exeOf(portId); if (typeof p !== 'string' || !path.isAbsolute(p)) throw new Error('mod_type'); return mods.add(port, e && path.dirname(e), p); },
  gameLook(gameId, look) {
    catalog.game(gameId);
    const g = gameState(gameId);
    for (const k of ['a', 'b', 'ground', 'accent']) if (k in look) { if (/^#[0-9a-f]{6}$/i.test(look[k] || '')) g[k] = look[k]; else delete g[k]; }
    if ('port' in look && catalog.game(gameId).ports.some((p) => p.id === look.port)) g.port = look.port;
    if (look.cover === null) delete g.cover;
    if (typeof look.fav === 'boolean') g.fav = look.fav;
    changed();
  },
  async pickCover(gameId) {
    catalog.game(gameId);
    const p = await ask({ properties: ['openFile'], filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (!p) return;
    if (fs.statSync(p).size > 6 * 1024 * 1024) throw new Error('image_big');
    const ext = path.extname(p).slice(1).toLowerCase().replace('jpg', 'jpeg');
    if (!['png', 'jpeg', 'webp'].includes(ext)) throw new Error('image_type');
    gameState(gameId).cover = `data:image/${ext};base64,${fs.readFileSync(p).toString('base64')}`;
    changed();
  },
  roomInfo() { return { addresses: rooms.addresses(), name: playerName() }; },
  roomHost(portId, host, port) {
    const { port: P } = catalog.find(portId);
    if (!P.online || !['direct', 'lan', 'ingame'].includes(P.online.type)) throw new Error('no_online');
    const r = P.online.type === 'direct' ? { p: portId, h: String(host || ''), o: Number(port) || P.online.port } : { p: portId };
    const code = rooms.encode(r);
    room = { port: portId, code, id: 'uas-' + require('crypto').randomBytes(8).toString('hex'), since: Date.now(), launched: true };
    try { launch(portId, rooms.launchParts(P, 'host', r, playerName())); } catch (e) { room = null; throw e; }
    return code;
  },
  roomClose() { room = null; changed(); presence(); },
  roomRead(code) { const r = rooms.decode(code); const { game, port } = catalog.find(r.p); return { port: r.p, game: game.id, host: r.h || null, installed: !!exeOf(r.p), type: port.online.type }; },
  // Always started by a click: an incoming invite only opens the confirmation in the page.
  roomJoin(code) { const r = rooms.decode(code); const { port } = catalog.find(r.p); pendingJoin = null; launch(r.p, rooms.launchParts(port, 'join', r, playerName())); },
  copy(text) { clipboard.writeText(String(text).slice(0, 500)); },
  async discordLogin() {
    const id = store.data.prefs.discordId;
    if (!/^\d{17,20}$/.test(id)) throw new Error('discord_id');
    const ar = store.data.prefs.lang === 'ar';
    store.data.discord = await auth.login({ clientId: id, open: (u) => shell.openExternal(u), page: `<!doctype html><meta charset="utf-8"><title>Ultra All-Stars</title><body dir="${ar ? 'rtl' : 'ltr'}" style="font:600 22px system-ui;background:#14122b;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><p>${ar ? 'تم، ارجع للانتشر.' : 'Done. Go back to the launcher.'}</p>` });
    changed(); if (win) win.focus();
  },
  discordLogout() { store.data.discord = null; changed(); },
  async raSave(user, key) {
    const u = String(user || '').trim(), k = String(key || '').trim();
    if (!/^\w{2,20}$/.test(u) || !/^\w{16,64}$/.test(k)) throw new Error('ra_auth');
    const rows = await ra.progress({ user: u, key: k });
    raMem = k; store.data.ra = { user: u, key: seal(k) }; changed();
    return rows;
  },
  raLoad() { if (!store.data.ra) return null; return ra.progress({ user: store.data.ra.user, key: unseal(store.data.ra.key) }); },
  raForget() { store.data.ra = null; raMem = null; changed(); },
  vaultScan() {
    if (!isPrivate) throw new Error('private_only');
    fs.mkdirSync(vaultDir, { recursive: true });
    const hits = scanVault(vaultDir, catalog);
    let n = 0;
    for (const [slot, p] of Object.entries(hits)) if (!store.data.files[slot] || !fs.existsSync(unpackPath(store.data.files[slot]))) { store.data.files[slot] = pack(p); n++; }
    changed();
    return { found: Object.keys(hits).length, added: n };
  },
  window(what) { if (what === 'min') win.minimize(); if (what === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); if (what === 'close') win.close(); if (what === 'full') win.setFullScreen(!win.isFullScreen()); }
};

for (const [name, fn] of Object.entries(handlers)) {
  ipcMain.handle('api:' + name, async (e, ...args) => {
    if (!win || e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) throw new Error('denied');
    try { return { ok: true, value: await fn(...args) }; }
    catch (err) {
      const net = err.cause || /fetch failed/i.test(err.message);
      const code = net ? 'offline' : /^[a-z][a-z0-9_]+$/.test(err.message) ? err.message : 'unexpected';
      if (code === 'unexpected') console.error(name, err);
      return { ok: false, code, detail: code === 'unexpected' ? String(err.message).slice(0, 200) : undefined };
    }
  });
}

function incoming(code) {
  try { rooms.decode(code); } catch { return send('toast', { kind: 'bad', code: 'bad_room' }); }
  pendingJoin = code;
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  send('state', state());
}
discord.on('join', incoming);
discord.on('state', () => send('state', state()));
discord.on('problem', (m) => console.error('discord:', m));

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
    if (isPrivate) { fs.mkdirSync(vaultDir, { recursive: true }); try { handlers.vaultScan(); } catch (e) { console.error(e); } }
    win = new BrowserWindow({
      width: 1360, height: 840, minWidth: 980, minHeight: 640, frame: false, show: false, backgroundColor: '#14122b', title: 'Super Mario Ultra All-Stars',
      icon: path.join(ROOT, 'assets/icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: !app.isPackaged }
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.once('ready-to-show', () => win.show());
    win.loadFile(path.join(ROOT, 'src/renderer/index.html'));
    discordStart(); presence();
  });
  app.on('window-all-closed', () => { discord.close(); app.quit(); });
}
