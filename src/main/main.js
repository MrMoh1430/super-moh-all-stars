'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, clipboard, session, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Store } = require('./lib/store');
const { loadCatalog } = require('./lib/catalog');
const { checkFile, scanVault, normalize } = require('./lib/romcheck');
const inst = require('./lib/install');
const profile = require('./lib/profile');
const arabic = require('./lib/arabic');
const cloud = require('./lib/cloud');
const pc = require('./lib/pc');
const native = require('./lib/native');
const { Overlay, SHORTCUT } = require('./overlay');
const mods = require('./lib/mods');
const rooms = require('./lib/rooms');
const { Discord } = require('./lib/discord');
const auth = require('./lib/discordAuth');
const ra = require('./lib/ra');

const ROOT = path.join(__dirname, '../..');
const WIN = process.platform === 'win32';
const edition = (() => { if (!app.isPackaged && process.env.UAS_EDITION) return process.env.UAS_EDITION; try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'edition.json'), 'utf8')).edition; } catch { return 'public'; } })();
const isPrivate = edition === 'private', isCloud = edition === 'cloud', portable = isPrivate || isCloud;
// The private and cloud editions are portable: everything it writes stays beside the program.
const home = process.env.UAS_HOME || (app.isPackaged ? path.dirname(process.execPath) : path.join(ROOT, '.dev-data'));
const dataDir = portable || process.env.UAS_HOME || !app.isPackaged ? path.join(home, 'data') : ['UltraAllStars', 'SuperMoh'].map((n) => path.join(app.getPath('appData'), n)).find((d, i) => i || fs.existsSync(d)); // the first name this program had
fs.mkdirSync(dataDir, { recursive: true });
app.setPath('userData', path.join(dataDir, 'browser'));
const vaultDir = path.join(home, 'vault');
const portsDir = path.join(portable ? home : dataDir, 'ports');

const catalog = loadCatalog(path.join(ROOT, 'catalog/catalog.json'));
const store = new Store(path.join(dataDir, 'launcher.json'), {
  prefs: { lang: 'ar', theme: 'night', motion: true, discordId: '', playerName: '', presence: true, minimize: true, pauseGame: true, combo: true, arabic: true },
  files: {}, ports: {}, games: {}, discord: null, ra: null, cloud: null
});
const discord = new Discord();
let win = null, room = null, pendingJoin = null, machine = null, cloudFiles = null, bulk = null;
let quitting = false;
const running = new Map(), jobs = new Map(), parsed = new Map();

const send = (name, data) => { if (win && !win.isDestroyed()) win.webContents.send('event', name, data); };
const portState = (id) => (store.data.ports[id] ||= {});
const gameState = (id) => (store.data.games[id] ||= {});
const portDir = (id) => path.join(portsDir, id);
// Several entries can be one program (the All-Stars port opens each of its games directly).
const homeOf = (port) => port.home || port.id;
// Paths inside the portable folder are stored relative, so it survives a change of drive letter.
const pack = (p) => { const r = path.relative(home, p); return r && !r.startsWith('..') && !path.isAbsolute(r) ? '@home/' + r.split(path.sep).join('/') : p; };
const unpackPath = (p) => (p && p.startsWith('@home/') ? path.join(home, p.slice(6)) : p);
const exeOf = (id) => { const p = unpackPath(portState(id).exe); return p && fs.existsSync(p) ? p : null; };
const slotOf = (game, port) => game.id + '.' + port.file;
const fileAt = (slot) => unpackPath(store.data.files[slot]);

function fileStatus(game, key, port) {
  const p = fileAt(game.id + '.' + key);
  if (!p) return null;
  return { name: path.basename(p), ...checkFile(game.files[key], p, port) };
}

const seal = (s) => (safeStorage.isEncryptionAvailable() ? { enc: safeStorage.encryptString(s).toString('base64') } : { mem: true });
const mem = {};
const unseal = (o, name = 'ra') => { try { return o && o.enc ? safeStorage.decryptString(Buffer.from(o.enc, 'base64')) : mem[name]; } catch { return null; } };

// How a port is run: its own release says so in recomplauncher.json, our catalog fills in for the others.
function profileOf(port) {
  const exe = exeOf(homeOf(port)), dir = exe && path.dirname(exe);
  let stamp = 0; try { stamp = dir ? fs.statSync(path.join(dir, 'recomplauncher.json')).mtimeMs : 0; } catch { /* most ports have none */ }
  const key = dir + '|' + stamp, hit = parsed.get(port.id);
  if (hit && hit.key === key) return hit.value;
  const value = { p: profile.load(port, dir), dir, exe };
  parsed.set(port.id, { key, value });
  return value;
}

// Files besides the game itself: a console BIOS, a key, an update.
function extrasOf(game, port) {
  const { p } = profileOf(port), main = profile.mainInput(p), file = fileAt(slotOf(game, port)), out = [];
  for (const [id, r] of Object.entries(port.extra || {})) out.push({ id, label: r.label, ext: r.ext || [], rule: { kind: 'raw', ...r }, required: true });
  const first = p.inputs.find((i) => i.id === main), ext = file ? path.extname(file).slice(1).toLowerCase() : '';
  const wanted = new Set(profile.list(first && first.formats).filter((f) => f && profile.list(f.extensions).includes(ext)).flatMap((f) => profile.list(f.requires)));
  // A key that only some file types ask for is needed only with those.
  const named = new Set(profile.list(first && first.formats).flatMap((f) => profile.list(f && f.requires)));
  for (const i of p.inputs) {
    if (i.id === main || out.some((o) => o.id === i.id)) continue;
    const formats = profile.list(i.formats).filter(Boolean);
    out.push({ id: i.id, label: i.label || i.id, ext: formats.flatMap((f) => profile.list(f.extensions)), folder: formats.length > 0 && formats.every((f) => f.type === 'folder'), rule: null, required: i.optional ? false : named.has(i.id) ? wanted.has(i.id) : true });
  }
  return out.map((o) => { const f = fileAt(`x.${port.id}.${o.id}`), there = f && fs.existsSync(f); return { ...o, path: there ? f : null, name: there ? path.basename(f) : null }; });
}

function contextOf(game, port) {
  const { p, dir } = profileOf(port), files = {}, main = fileAt(slotOf(game, port));
  if (main && fs.existsSync(main)) { files['@main'] = main; files[profile.mainInput(p)] = main; }
  for (const x of extrasOf(game, port)) if (x.path) files[x.id] = x.path;
  return profile.context(dir || portDir(homeOf(port)), files);
}

// Ports whose author gives a one-time tool instead of a ready download: has it finished its job?
function helperDone(port) {
  const ps = portState(homeOf(port));
  if (port.builder) {
    const exe = exeOf(homeOf(port));
    if (exe && !port.builder.includes(path.basename(exe))) return true;
    const real = exe && inst.findExe(portDir(homeOf(port)), port.exe);
    if (real) { ps.exe = pack(real); store.save(); }
    return !!real;
  }
  if (!port.helper) return true;
  const h = port.helper, ctx = profile.context(portDir(homeOf(port)));
  const roots = h.find ? h.find.map((f) => profile.fill(f, ctx)) : [portDir(homeOf(port))];
  const names = h.done.map((d) => path.posix.basename(d));
  for (const r of roots) {
    const hit = r && fs.existsSync(r) && inst.findExe(r, names, 5);
    if (!hit) continue;
    if (h.find && ps.exe !== pack(hit)) { ps.exe = pack(hit); store.save(); }
    return true;
  }
  return false;
}

// The next thing the Play button has to do.
function stage(game, port) {
  const f = fileStatus(game, port.file, port), id = homeOf(port), ps = portState(id);
  if (!(f && f.ok) && !port.own) return cloudFiles && cloudFiles[slotOf(game, port)] ? 'cloud' : 'file';
  if (!exeOf(id)) {
    if (port.helper && port.helper.find && helperDone(port)) return 'ready';
    if (ps.setup && fs.existsSync(unpackPath(ps.setup))) return port.helper ? 'helper' : 'setup';
    return ['source', 'link'].includes(port.install) ? 'locate' : 'install';
  }
  if (!helperDone(port)) return 'helper';
  if (extrasOf(game, port).some((x) => x.required && !x.path)) return 'extra';
  const { p } = profileOf(port);
  if (profile.needsPrepare(p, contextOf(game, port), ps.tag || 'linked', ps.prepared)) return 'prepare';
  return 'ready';
}

const inCache = (p) => p && inst.inside(path.join(dataDir, 'files'), p);
function features(port) {
  const { p } = profileOf(port), k = port.keys || {};
  return { arabic: !!port.ar, arabicUi: !!port.arUi, arNote: !!port.arNote, mods: !!port.mods, states: !!(k.save || k.states || k.pad), cheats: !!(k.cheats || p.settings.some(isCheat)), ra: !!port.ra, own: port.ach === 'own', rewind: !!k.rewind, online: port.online.type };
}
const isCheat = (s) => /cheat|infinite|invincib|moon.?jump|unlock.?all/i.test([s.id, s.group, typeof s.label === 'string' ? s.label : ''].join(' '));

function state() {
  const free = pc.diskFree(portsDir), L = store.data;
  return {
    edition, version: app.getVersion(), platform: WIN ? 'win' : 'linux', prefs: L.prefs, verified: catalog.verified, shortcut: SHORTCUT,
    redirect: auth.REDIRECT, vault: isPrivate ? vaultDir : null, pc: machine, free, bulk,
    cloud: L.cloud ? { type: L.cloud.type, at: L.cloud.path || L.cloud.url, user: L.cloud.user || '', count: cloudFiles ? Object.keys(cloudFiles).length : null } : null,
    discord: { state: discord.state, user: L.discord }, ra: L.ra ? { user: L.ra.user } : null,
    room: room && { ...room }, pendingJoin, last: L.lastGame || null,
    games: catalog.games.map((g) => ({
      ...g, look: gameState(g.id), selected: g.ports.some((p) => p.id === gameState(g.id).port) ? gameState(g.id).port : (g.ports[0] || {}).id,
      ports: g.ports.map((p) => {
        const s = portState(p.id), h = portState(homeOf(p)), exe = exeOf(homeOf(p)), slot = slotOf(g, p), c = cloudFiles && cloudFiles[slot];
        return { ...p, profile: undefined, homeId: homeOf(p), installed: !!exe, tag: h.tag || null, played: s.played || 0, last: s.last || 0, running: running.has(p.id), busy: jobs.has(homeOf(p)),
          stage: stage(g, p), fileState: fileStatus(g, p.file, p), extras: extrasOf(g, p).map(({ id, label, ext, folder, required, name }) => ({ id, label, ext, folder, required, name })),
          has: features(p), arabicOn: h.arabic !== false && L.prefs.arabic !== false, arabicIn: exe ? arabic.state(p, path.dirname(exe)) : null,
          cloudSize: c ? c.size : 0, cached: inCache(fileAt(slot)), shelved: fs.existsSync(path.join(dataDir, 'kept', homeOf(p))),
          check: machine ? pc.compare(p.need || {}, machine, free, !!exe) : null };
      })
    }))
  };
}
const changed = () => { store.save(); send('state', state()); };
const say = (code, kind = 'bad') => send('toast', { kind, code });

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

// Copies the player's file to the name a port looks for beside its program.
function placeFile(game, port, dir, ps) {
  const name = port.profile && port.profile.place, src = fileAt(slotOf(game, port));
  if (!name || !src || !fs.existsSync(src)) return;
  const to = path.join(dir, name), st = fs.statSync(src), mark = src + '|' + st.size + '|' + st.mtimeMs;
  if (ps.placed === mark && fs.existsSync(to)) return;
  fs.writeFileSync(to, normalize(game.files[port.file].kind, fs.readFileSync(src)));
  ps.placed = mark;
}

// Changes made while a game runs wait here, because most games write their own files when they close.
function applyPending(port, ps, dir, p, ctx) {
  for (const [name, on] of Object.entries(ps.modQueue || {})) try { mods.toggle(port, dir, name, on); } catch (e) { console.error('mod:', e.message); }
  for (const [id, v] of Object.entries(ps.setQueue || {})) try { profile.change(p, ctx, id, v, (ps.kept ||= {})); } catch (e) { console.error('setting:', e.message); }
  delete ps.modQueue; delete ps.setQueue;
}

function launch(portId, extra = { args: [], env: {} }) {
  const { game, port } = catalog.find(portId), id = homeOf(port), ps = portState(id);
  if (running.size) throw new Error('already_running');
  const { p, dir, exe } = profileOf(port);
  if (!exe) throw new Error('not_installed');
  const ctx = contextOf(game, port);
  placeFile(game, port, dir, ps);
  applyPending(port, ps, dir, p, ctx);
  const run = profile.start(p, ctx, exe, ps.kept || {}, win && win.isFullScreen());
  const args = [...run.args, ...(port.nameArg && !extra.args.length ? port.nameArg.map((a) => a.replace('{name}', playerName())) : []), ...extra.args];
  if (!WIN) fs.chmodSync(run.program, 0o755);
  if (WIN && /\.(cmd|bat)$/i.test(run.program)) throw new Error('start_failed');
  const child = spawn(run.program, args, { cwd: path.dirname(run.program), env: { ...run.env, ...extra.env }, stdio: 'ignore', detached: true });
  const since = Date.now(), root = path.dirname(exe);
  const s = { id: portId, since, pid: child.pid, dir: root, online: !!extra.args.length, args: extra, owns: (pid, img) => pid === child.pid || (!!img && inst.inside(root.toLowerCase(), img.toLowerCase())) };
  running.set(portId, s); store.data.lastGame = game.id;
  const over = (code) => {
    if (running.get(portId) !== s) return;
    running.delete(portId); overlay.unwatch();
    const secs = Math.round((Date.now() - since) / 1000), me = portState(portId);
    me.played = (me.played || 0) + secs; me.last = Date.now();
    if (code && secs < 5) say('closed_early');
    if (room && room.port === portId && room.launched) room = null;
    changed(); presence();
    if (s.again) { try { launch(portId, extra); } catch (e) { say(e.message); } return; }
    if (win && !win.isDestroyed() && !quitting) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  };
  child.on('error', (e) => { running.delete(portId); overlay.unwatch(); say(e.code === 'EACCES' ? 'no_exec' : 'start_failed'); changed(); presence(); });
  child.on('exit', (code) => {
    const rest = native.processesIn(root).filter((x) => x !== child.pid);
    if (!rest.length) return over(code);
    s.pid = rest[0];
    const t = setInterval(() => { if (!native.processesIn(root).length) { clearInterval(t); over(0); } }, 2000);
  });
  child.unref();
  overlay.watch();
  if (store.data.prefs.minimize && win) win.minimize();
  changed(); presence();
}

const overlay = new Overlay({
  session: () => [...running.values()][0] || null, prefs: () => store.data.prefs,
  preload: path.join(__dirname, 'preload.js'), page: path.join(ROOT, 'src/renderer/overlay.html'),
  onOpen: (shot) => overlay.win.webContents.send('event', 'open', { shot, ...overlayState() })
});

function stopGame(s) {
  if (WIN) {
    const ids = [...new Set([s.pid, ...native.processesIn(s.dir)])];
    for (const id of ids) spawn('taskkill', ['/pid', String(id)], { windowsHide: true });
    setTimeout(() => { if (running.get(s.id) === s) for (const id of new Set([s.pid, ...native.processesIn(s.dir)])) spawn('taskkill', ['/pid', String(id), '/f'], { windowsHide: true }); }, 6000);
  } else try { process.kill(-s.pid, 'SIGTERM'); } catch { /* already closed */ }
}

function overlayState() {
  const s = [...running.values()][0];
  if (!s) return null;
  const { game, port } = catalog.find(s.id), k = port.keys || {}, keys = native.available();
  return { prefs: store.data.prefs, game: { id: game.id, title: game.title, theme: { ...game.theme, ...Object.fromEntries(Object.entries(gameState(game.id)).filter(([x]) => x in game.theme)) }, scene: game.scene }, port: { id: port.id, name: port.name, ra: port.ra, has: features(port) }, since: s.since, frozen: !!overlay.frozen,
    keys: { save: keys && !!k.save, load: keys && !!k.load, slots: /\{n\}/.test(k.save || '') ? k.slots || 1 : 1, menu: keys && !!k.menu, cheats: keys && !!k.cheats, mods: keys && !!k.mods, statesIn: k.states === 'menu', browser: keys && !!k.browser, pad: k.pad || null, name: k.menu || null }, ra: !!store.data.ra };
}

// One job per port at a time, with progress the page can show and a way to stop it.
async function job(id, fn) {
  if (jobs.has(id)) throw new Error('busy');
  const ctl = new AbortController();
  jobs.set(id, ctl); send('state', state());
  try { return await fn(ctl.signal, (d) => send('progress', { port: id, ...d })); }
  catch (e) { if (ctl.signal.aborted) throw new Error('cancelled'); throw e; }
  finally { jobs.delete(id); changed(); }
}

const raw = (rule) => !!(rule.sha1 || rule.sha256 || rule.crc32);
function linkFile(gameId, key, p) {
  const rule = catalog.game(gameId).files[key];
  store.data.files[gameId + '.' + key] = pack(p);
  // The same cartridge serves several games in the list: choose it once.
  if (raw(rule)) for (const g of catalog.games) for (const [k, r] of Object.entries(g.files)) if (!store.data.files[g.id + '.' + k] && r.kind === rule.kind && raw(r) && checkFile(r, p).ok) store.data.files[g.id + '.' + k] = pack(p);
}

// Everything between the button and the game, in one go. Returns what is needed from the player, if anything.
async function play(portId, opts = {}) {
  const { game, port } = catalog.find(portId), id = homeOf(port), ps = portState(id);
  if (!opts.only && running.size) throw new Error('already_running');
  for (let round = 0; round < 8; round++) {
    const st = stage(game, port);
    if (st === 'cloud') {
      const slot = slotOf(game, port);
      const p = await job(id, (signal, tell) => cloud.pull(cloudSource(), slot, cloudFiles[slot], path.join(dataDir, 'files'), (done, total) => tell({ done, total, step: 'cloud' }), signal));
      const r = checkFile(game.files[port.file], p, port);
      if (!r.ok) throw new Error('cloud_wrong');
      linkFile(game.id, port.file, p);
    } else if (st === 'file') return { need: 'file', key: port.file, state: fileStatus(game, port.file, port) };
    else if (st === 'install') { const r = await install(portId); if (!r.done && r.code === 'choose_exe') return { need: 'locate' }; }
    else if (st === 'locate' || st === 'setup') return { need: st };
    else if (st === 'helper') return { need: 'helper' };
    else if (st === 'extra') return { need: 'extra', id: extrasOf(game, port).find((x) => x.required && !x.path).id };
    else if (st === 'prepare') {
      const { p, exe, dir } = profileOf(port), ask = profile.consents(p);
      if (ask.length && !opts.agreed && !ps.agreed) return { need: 'consent', options: ask, label: p.prepare.label };
      if (opts.agreed) {
        ps.agreed = ask.filter((o) => opts.agreed.includes(o.id)).map((o) => o.id);
        if (ask.some((o) => o.required && !ps.agreed.includes(o.id))) { delete ps.agreed; throw new Error('consent_needed'); }
      }
      const room = pc.diskFree(dir); if (room !== null && room < 1) throw new Error('disk_full');
      const log = path.join(dataDir, 'logs', id + '-prepare.log'); fs.mkdirSync(path.dirname(log), { recursive: true });
      await job(id, async (signal, tell) => { tell({ step: 'prepare', part: 0, text: '' }); await profile.prepare(p, contextOf(game, port), { exe, chosen: ps.agreed || [], onProgress: (g) => tell({ step: 'prepare', ...g }), signal, log }); });
      ps.prepared = ps.tag || 'linked';
    } else break;
  }
  const { dir } = profileOf(port);
  if (port.ar && dir) {
    const want = store.data.prefs.lang === 'ar' && store.data.prefs.arabic !== false && ps.arabic !== false;
    // The translation is a bonus: the game still starts when it cannot be fetched.
    try { await job(id, (signal, tell) => arabic.apply(port, dir, want, path.join(dataDir, 'downloads', 'arabic'), { signal, onProgress: (done, total) => tell({ done, total, step: 'arabic' }) })); }
    catch (e) { if (e.message === 'cancelled') throw e; console.error('arabic:', e.message); say('arabic_failed'); }
  }
  store.save();
  if (opts.only) return { ready: true };
  launch(portId, opts.extra);
  return { started: true };
}

const cloudSource = () => { const c = store.data.cloud; if (!c) throw new Error('cloud_none'); return c.type === 'folder' ? c : { ...c, pass: c.pass ? unseal(c.pass, 'cloud') : '' }; };
async function cloudRefresh() { cloudFiles = null; if (store.data.cloud) cloudFiles = await cloud.index(cloudSource()); }

async function install(portId, asset) {
  const { port } = catalog.find(portId), id = homeOf(port);
  if ([...running.keys()].some((r) => homeOf(catalog.find(r).port) === id)) throw new Error('already_running');
  return job(id, async (signal, tell) => {
    tell({ step: 'look' });
    const rel = await inst.latest(port);
    // The address always comes from the project's release, never from the page.
    const pick = rel.assets.find((a) => a.name === asset) || (asset ? null : rel.assets[0]);
    if (!pick) throw new Error('no_asset');
    const name = path.basename(pick.name), dl = path.join(dataDir, 'downloads', id, name), ps = portState(id), target = portDir(id);
    await inst.download(pick, dl, (done, total) => tell({ done, total, step: 'download' }), signal);
    delete ps.placed;
    if (inst.ARCHIVE.test(name)) {
      tell({ step: 'unpack' });
      const { p, dir } = profileOf(port), keep = dir && inst.inside(portsDir, dir) ? profile.keepPaths(p, contextOf(catalog.find(portId).game, port)).map((k) => path.relative(target, k)) : [];
      await inst.unpack(dl, target, keep);
      fs.rmSync(dl, { force: true });
      cloud.unshelve(target, path.join(dataDir, 'kept', id));
      const exe = inst.findExe(target, port.exe) || (port.builder && inst.findExe(target, port.builder)) || inst.guessExe(target);
      if (exe) { ps.exe = pack(exe); if (!WIN) fs.chmodSync(exe, 0o755); }
      ps.tag = rel.tag; ps.date = rel.date;
      return { done: !!exe, code: exe ? 'installed' : 'choose_exe' };
    }
    if (!WIN) fs.chmodSync(dl, 0o755);
    ps.tag = rel.tag; ps.date = rel.date;
    // Portable programs are the port itself; installers are only opened when the user presses the button.
    if (/portable|\.appimage$/i.test(name)) {
      const dest = path.join(target, name);
      fs.mkdirSync(target, { recursive: true });
      const old = exeOf(id); if (old && inst.inside(target, old)) fs.rmSync(old, { force: true });
      fs.rmSync(dest, { force: true }); fs.renameSync(dl, dest);
      cloud.unshelve(target, path.join(dataDir, 'kept', id));
      ps.exe = pack(dest);
      return { done: true, code: 'installed' };
    }
    ps.setup = pack(dl);
    return { done: false, code: 'run_setup' };
  });
}

const ask = async (opts) => { const r = await dialog.showOpenDialog(win, opts); return r.canceled ? null : r.filePaths[0]; };

const handlers = {
  state,
  prefs(p) {
    const cur = store.data.prefs, before = cur.discordId;
    if (['ar', 'en'].includes(p.lang)) cur.lang = p.lang;
    if (['night', 'day', 'sunset', 'oled'].includes(p.theme)) cur.theme = p.theme;
    for (const k of ['motion', 'presence', 'minimize', 'pauseGame', 'combo', 'arabic', 'full']) if (typeof p[k] === 'boolean') cur[k] = p[k];
    if (typeof p.playerName === 'string') cur.playerName = p.playerName.replace(/[\u0000-\u001f"]/g, '').trim().slice(0, 23);
    if (typeof p.discordId === 'string') cur.discordId = p.discordId.replace(/\D/g, '').slice(0, 20);
    if (cur.discordId !== before) discordStart();
    changed(); presence();
  },
  async pickFile(gameId, key, folder) {
    const game = catalog.game(gameId), rule = game.files[key];
    if (!rule) throw new Error('unknown_game');
    const dir = rule.folder && (folder || !(rule.ext || []).length);
    const p = await ask(dir ? { properties: ['openDirectory'] } : { properties: ['openFile'], filters: [{ name: rule.ext.join(', '), extensions: rule.ext }, { name: '*', extensions: ['*'] }] });
    if (!p) return null;
    const r = checkFile(rule, p);
    if (r.ok) { delete store.data.files[gameId + '.' + key]; linkFile(gameId, key, p); changed(); }
    return r;
  },
  async pickExtra(portId, id) {
    const { game, port } = catalog.find(portId), x = extrasOf(game, port).find((e) => e.id === id);
    if (!x) throw new Error('unknown_game');
    const p = await ask(x.folder ? { properties: ['openDirectory'] } : { properties: ['openFile'], filters: [...(x.ext.length ? [{ name: x.ext.join(', '), extensions: x.ext }] : []), { name: '*', extensions: ['*'] }] });
    if (!p) return null;
    const r = x.rule ? checkFile(x.rule, p) : { ok: true, code: 'unverified' };
    if (!r.ok) return r;
    store.data.files[`x.${portId}.${id}`] = pack(p);
    if (x.rule) for (const { port: q } of catalog.ports.values()) for (const [k, e] of Object.entries(q.extra || {})) if (checkFile({ kind: 'raw', ...e }, p).code === 'verified') store.data.files[`x.${q.id}.${k}`] = pack(p);
    changed();
    return r;
  },
  clearFile(gameId, key) { catalog.game(gameId); delete store.data.files[gameId + '.' + key]; changed(); },
  async pickExe(portId) {
    const { port } = catalog.find(portId);
    const p = await ask({ properties: ['openFile'], filters: WIN ? [{ name: 'Program', extensions: ['exe'] }] : [] });
    if (!p) return false;
    const ps = portState(homeOf(port)); ps.exe = pack(p); delete ps.setup; delete ps.placed; changed(); return true;
  },
  unlink(portId) { const s = portState(homeOf(catalog.find(portId).port)); for (const k of ['exe', 'tag', 'setup', 'placed', 'prepared']) delete s[k]; changed(); },
  async release(portId) {
    const { port } = catalog.find(portId);
    const r = await inst.latest(port);
    return { tag: r.tag, date: r.date, assets: r.assets.map(({ name, size }) => ({ name, size })) };
  },
  install, cancelInstall(portId) { const j = jobs.get(homeOf(catalog.find(portId).port)); if (j) j.abort(); if (bulk) bulk.stop = true; },
  play(portId, o = {}) { return play(portId, { only: !!o.only, agreed: Array.isArray(o.agreed) ? o.agreed.map(String) : null }); },
  // The one time an author's own tool is opened. Once it has made the game, Play never opens it again.
  async runHelper(portId) {
    const { port } = catalog.find(portId), id = homeOf(port), ps = portState(id), exe = exeOf(id), setup = unpackPath(ps.setup);
    const file = exe || setup;
    if (!file || !fs.existsSync(file)) throw new Error('not_installed');
    if (await shell.openPath(file)) throw new Error('start_failed');
    let n = 0;
    const t = setInterval(() => { if (++n > 2400 || !port.helper && !port.builder) return clearInterval(t); if (helperDone(port)) { clearInterval(t); changed(); say('helper_done', 'good'); } }, 3000);
  },
  async free(portId) {
    const { game, port } = catalog.find(portId), id = homeOf(port), ps = portState(id), dir = portDir(id);
    if (jobs.has(id)) throw new Error('busy');
    if (running.size) throw new Error('already_running');
    const { p, dir: at } = profileOf(port), shelf = path.join(dataDir, 'kept', id), mod = port.mods && at && mods.modsDir(port, at);
    let freed = 0, kept = false;
    // Only what the launcher itself brought here is ever deleted, never the player's own copy.
    const file = fileAt(slotOf(game, port));
    if (inCache(file)) { const slotDir = path.join(dataDir, 'files', path.relative(path.join(dataDir, 'files'), file).split(path.sep)[0]); freed += cloud.sizeOf(slotDir); fs.rmSync(slotDir, { recursive: true, force: true, maxRetries: 3 }); for (const [k, v] of Object.entries(store.data.files)) if (unpackPath(v) === file) delete store.data.files[k]; }
    if (at && inst.inside(portsDir, at) || at === dir) {
      const keep = [...profile.keepPaths(p, contextOf(game, port)), ...(mod ? [mod, mod + '-off'] : [])];
      if (!p.saves.length) kept = true; // we do not know where it saves, so its folder stays
      else {
        const before = cloud.sizeOf(dir);
        cloud.shelve(dir, keep, shelf);
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
        freed += before - cloud.sizeOf(shelf);
        for (const k of ['exe', 'tag', 'setup', 'placed', 'prepared']) delete ps[k];
      }
    }
    changed();
    return { freed: Math.max(0, freed), kept };
  },
  size(portId) { const { game, port } = catalog.find(portId), f = fileAt(slotOf(game, port)); return cloud.sizeOf(portDir(homeOf(port))) + (inCache(f) ? cloud.sizeOf(f) : 0); },
  arabic(portId, on) { const { port } = catalog.find(portId); portState(homeOf(port)).arabic = !!on; changed(); },
  // Gets every game ready ahead of time: whatever has its file here, its port is downloaded and built.
  async prepareAll() {
    if (bulk) throw new Error('busy');
    const todo = catalog.games.flatMap((g) => { const p = g.ports.find((x) => x.id === gameState(g.id).port) || g.ports[0]; const st = p && stage(g, p); return p && ['install', 'cloud', 'prepare'].includes(st) ? [p.id] : []; });
    bulk = { done: 0, total: todo.length, ready: 0 };
    try {
      for (const id of todo) {
        if (bulk.stop) break;
        bulk.now = id; send('state', state());
        try { if ((await play(id, { only: true })).ready) bulk.ready++; } catch (e) { if (e.message === 'cancelled') break; console.error(id, e.message); }
        bulk.done++;
      }
      return { total: todo.length, ready: bulk.ready };
    } finally { bulk = null; changed(); }
  },
  async cloudPick() { const p = await ask({ properties: ['openDirectory'] }); if (!p) return null; store.data.cloud = { type: 'folder', path: p }; let empty = false; try { await cloudRefresh(); } catch (e) { if (e.message !== 'cloud_empty') throw e; empty = true; } finally { changed(); } return { count: cloudFiles ? Object.keys(cloudFiles).length : 0, empty }; },
  async cloudDav(url, user, pass) {
    let u; try { u = new URL(String(url).trim()); } catch { throw new Error('cloud_https'); }
    if (u.protocol !== 'https:' || u.username || u.password) throw new Error('cloud_https');
    const src = { type: 'webdav', url: u.href, user: String(user || '').slice(0, 200), pass: String(pass || '') };
    const files = await cloud.index(src);
    mem.cloud = src.pass; store.data.cloud = { ...src, pass: src.pass ? seal(src.pass) : null }; cloudFiles = files; changed();
    return { count: Object.keys(files).length };
  },
  async cloudRefresh() { try { await cloudRefresh(); } finally { changed(); } return { count: Object.keys(cloudFiles || {}).length }; },
  cloudForget() { store.data.cloud = null; cloudFiles = null; changed(); },
  async cloudPush() {
    if (!isPrivate) throw new Error('private_only');
    const c = store.data.cloud; if (!c || c.type !== 'folder') throw new Error('cloud_none');
    const files = {};
    for (const g of catalog.games) for (const k of Object.keys(g.files)) { const p = fileAt(g.id + '.' + k); if (p && checkFile(g.files[k], p).ok) files[g.id + '.' + k] = p; }
    if (!Object.keys(files).length) throw new Error('cloud_nothing');
    const r = await job('@cloud', (signal, tell) => cloud.push(c.path, files, (done, total) => tell({ done, total, step: 'push' }), signal));
    await cloudRefresh(); changed();
    return r;
  },
  cloudStop() { const j = jobs.get('@cloud'); if (j) j.abort(); },
  openFolder(what, id) {
    let dir = null;
    if (what === 'port') dir = profileOf(catalog.find(id).port).dir;
    if (what === 'mods') { const { port } = catalog.find(id); dir = mods.modsDir(port, profileOf(port).dir); if (dir) fs.mkdirSync(dir, { recursive: true }); }
    if (what === 'vault' && isPrivate) { fs.mkdirSync(vaultDir, { recursive: true }); dir = vaultDir; }
    if (what === 'file') { const [g, k] = String(id).split('.'); const p = unpackPath(store.data.files[g + '.' + k]); if (p && fs.existsSync(p)) return shell.showItemInFolder(p); }
    if (!dir) throw new Error('not_installed');
    return shell.openPath(dir);
  },
  openLink(what, id) {
    const LINKS = { discordDev: 'https://discord.com/developers/applications', raKey: 'https://retroachievements.org/settings', tailscale: 'https://tailscale.com/download' };
    if (what === 'arabic') { const { port } = catalog.find(id), a = port.ar || port.arNote; if (a && /^https:\/\//.test(a.page || '')) return shell.openExternal(a.page); return; }
    if (what === 'license') { const { port } = catalog.find(id.port), o = profile.consents(profileOf(port).p).find((x) => x.id === id.id); if (o && o.license) return shell.openExternal(o.license.url); return; }
    if (what === 'repo') return shell.openExternal('https://github.com/' + catalog.find(id).port.repo);
    if (what === 'raGame' && Number.isInteger(id)) return shell.openExternal('https://retroachievements.org/game/' + id);
    if (LINKS[what]) return shell.openExternal(LINKS[what]);
  },
  portSettings(portId) {
    const { game, port } = catalog.find(portId), { p, exe } = profileOf(port), ps = portState(homeOf(port));
    const rows = exe || p.settings.length ? profile.describe(p, contextOf(game, port), ps.kept || {}) : [];
    for (const r of rows) { if (ps.setQueue && r.id in ps.setQueue) { r.value = ps.setQueue[r.id]; r.waiting = true; } r.cheat = isCheat(r); }
    return { rows, groups: profile.list(p.groups).map((g) => ({ id: g.id, label: g.label })), installed: !!exe, later: !exe && !p.settings.length, menu: (port.keys || {}).menu || null, waiting: !!(ps.setQueue || ps.modQueue) };
  },
  setSetting(portId, id, value) {
    const { game, port } = catalog.find(portId), { p, exe } = profileOf(port), ps = portState(homeOf(port));
    if (!exe && !p.settings.some((x) => x.id === id && ['args', 'env'].includes(x.in))) throw new Error('not_installed');
    if (!p.settings.some((x) => x.id === id) || typeof value !== 'number') throw new Error('unknown_setting');
    if (running.has(portId)) { (ps.setQueue ||= {})[id] = value; store.save(); return { waiting: true }; }
    profile.change(p, contextOf(game, port), id, value, (ps.kept ||= {})); store.save();
    return { waiting: false };
  },
  mods(portId) { const { port } = catalog.find(portId), r = mods.list(port, profileOf(port).dir), q = portState(homeOf(port)).modQueue || {}; for (const m of r.mods) { if (m.name in q) { m.on = q[m.name]; m.waiting = true; } if (port.ar && m.name === arabic.nameOf(port)) m.arabic = true; } return r; },
  modToggle(portId, name, on) {
    const { port } = catalog.find(portId), dir = profileOf(port).dir, ps = portState(homeOf(port));
    if (port.ar && name === arabic.nameOf(port)) { ps.arabic = !!on; if (running.has(portId)) { store.save(); return { waiting: true }; } }
    if (running.has(portId)) { if (!mods.list(port, dir).mods.some((m) => m.name === name)) throw new Error('bad_name'); (ps.modQueue ||= {})[name] = !!on; store.save(); return { waiting: true }; }
    mods.toggle(port, dir, name, !!on); return { waiting: false };
  },
  async modAdd(portId, folder) {
    const { port } = catalog.find(portId);
    const p = await ask({ properties: [folder ? 'openDirectory' : 'openFile'], filters: folder ? undefined : [{ name: 'Mod', extensions: port.mods.accept || ['*'] }] });
    return p ? mods.add(port, profileOf(port).dir, p) : null;
  },
  modDrop(portId, p) { const { port } = catalog.find(portId); if (typeof p !== 'string' || !path.isAbsolute(p)) throw new Error('mod_type'); return mods.add(port, profileOf(port).dir, p); },
  overlayState,
  async overlayDo(what, n) {
    const s = [...running.values()][0]; if (!s) return overlay.close();
    const k = catalog.find(s.id).port.keys || {};
    if (what === 'resume') return overlay.close();
    if (what === 'home') { await overlay.close(); if (win) { win.restore(); win.show(); win.focus(); } return; }
    if (what === 'quit' || what === 'restart') { s.again = what === 'restart'; await overlay.close(); return stopGame(s); }
    const combo = { save: k.save, load: k.load, menu: k.menu, cheats: k.cheats, mods: k.mods, browser: k.browser }[what];
    if (!combo) throw new Error('unexpected_key');
    return overlay.close(combo.replace('{n}', String(Math.min(k.slots || 1, Math.max(1, Number(n) || 1)))));
  },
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
  roomRead(code) { const r = rooms.decode(code); const { game, port } = catalog.find(r.p); return { port: r.p, game: game.id, host: r.h || null, installed: ['ready'].includes(stage(game, port)), type: port.online.type }; },
  // Always started by a click: an incoming invite only opens the confirmation in the page.
  roomJoin(code) { const r = rooms.decode(code); const { port } = catalog.find(r.p); pendingJoin = null; launch(r.p, rooms.launchParts(port, 'join', r, playerName())); },
  copy(text) { clipboard.writeText(String(text).slice(0, 500)); },
  async discordLogin() {
    const id = store.data.prefs.discordId;
    if (!/^\d{17,20}$/.test(id)) throw new Error('discord_id');
    const ar = store.data.prefs.lang === 'ar';
    store.data.discord = await auth.login({ clientId: id, open: (u) => shell.openExternal(u), page: `<!doctype html><meta charset="utf-8"><title>SuperMoh</title><body dir="${ar ? 'rtl' : 'ltr'}" style="font:600 22px system-ui;background:#14122b;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><p>${ar ? 'تم، ارجع للانتشر.' : 'Done. Go back to the launcher.'}</p>` });
    changed(); if (win) win.focus();
  },
  discordLogout() { store.data.discord = null; changed(); },
  async raSave(user, key) {
    const u = String(user || '').trim(), k = String(key || '').trim();
    if (!/^\w{2,20}$/.test(u) || !/^\w{16,64}$/.test(k)) throw new Error('ra_auth');
    const rows = await ra.progress({ user: u, key: k });
    mem.ra = k; store.data.ra = { user: u, key: seal(k) }; changed();
    return rows;
  },
  raLoad() { if (!store.data.ra) return null; return ra.progress({ user: store.data.ra.user, key: unseal(store.data.ra.key) }); },
  raGame(portId) { const { port } = catalog.find(portId); if (!store.data.ra || !port.ra) return null; return ra.game({ user: store.data.ra.user, key: unseal(store.data.ra.key), id: port.ra.game }); },
  raForget() { store.data.ra = null; mem.ra = null; changed(); },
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

const OVERLAY = new Set(['overlayState', 'overlayDo', 'portSettings', 'setSetting', 'mods', 'modToggle', 'raGame']);
for (const [name, fn] of Object.entries(handlers)) {
  ipcMain.handle('api:' + name, async (e, ...args) => {
    const main = win && !win.isDestroyed() && e.sender === win.webContents, over = overlay.is(e.sender) && OVERLAY.has(name);
    if (!(main || over) || e.senderFrame !== e.sender.mainFrame) throw new Error('denied');
    try { return { ok: true, value: await fn(...args) }; }
    catch (err) {
      const net = err.cause || /fetch failed/i.test(err.message);
      const code = net ? 'offline' : /^[a-z][a-z0-9_]+$/.test(err.message) ? err.message : 'unexpected';
      if (code === 'unexpected') console.error(name, err);
      return { ok: false, code, detail: code === 'unexpected' ? String(err.message).slice(0, 200) : err.tail };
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
      width: 1360, height: 840, minWidth: 980, minHeight: 640, frame: false, show: false, backgroundColor: '#14122b', title: 'SuperMoh',
      icon: path.join(ROOT, 'assets/icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged }
    });
    if (store.data.prefs.full) win.setFullScreen(true);
    win.on('closed', () => { quitting = true; overlay.unwatch(); win = null; });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.once('ready-to-show', () => win.show());
    win.loadFile(path.join(ROOT, 'src/renderer/index.html'));
    discordStart(); presence();
    pc.read().then((r) => { machine = r; send('state', state()); }).catch((e) => console.error('pc:', e.message));
    if (store.data.cloud) cloudRefresh().then(changed, (e) => console.error('cloud:', e.message));
  });
  app.on('window-all-closed', () => { if (quitting || !running.size) { discord.close(); app.quit(); } });
  app.on('before-quit', () => { quitting = true; overlay.unwatch(); });
}
if (!app.isPackaged) global.uasTest = { overlay, running };
