'use strict';
// Runs a port the way its author describes it: the open recomplauncher.json file inside the release,
// or, where a release has none, the same kind of profile from our catalog. Everything a manifest says is
// treated as untrusted data: programs must be inside the port's folder, and only files there are written.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WIN = process.platform === 'win32';
const inside = (base, p) => { const r = path.relative(base, p); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
const list = (x) => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);

function readManifest(dir) {
  try {
    const file = path.join(dir, 'recomplauncher.json');
    if (fs.statSync(file).size > 1024 * 1024) return null;
    const m = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return m && typeof m === 'object' && (m.start || m.games) ? m : null;
  } catch { return null; }
}

// The manifest sits beside the program. Older ones name the player's copy `game` at the top level.
function load(port, dir) {
  const own = port.profile || {}, m = (dir && readManifest(dir)) || {};
  const p = { ...own, ...m, saves: [...new Set([...list(own.saves), ...list(m.saves)])], fromPort: !!m.start };
  p.inputs = list(m.inputs).filter((i) => i && typeof i.id === 'string');
  if (!p.inputs.length && m.game) p.inputs = [{ id: 'game', role: 'game', label: m.game.label }];
  if (port.startArgs) p.start = { ...p.start, args: port.startArgs };
  // An option the port's own menu would show again must not come back as a launcher of its own.
  p.settings = list(m.settings || own.settings).filter((s) => s && !/skip.?launcher/i.test(s.id + (typeof s.label === 'string' ? s.label : '')));
  p.config = list(m.config || own.config).map((c) => ({ id: 'main', ...c }));
  return p;
}

const mainInput = (p) => (p.inputs.find((i) => i.role === 'game') || p.inputs.find((i) => !i.role) || p.inputs[0] || { id: 'game' }).id;

function context(dir, files = {}, env = process.env, pad = 'xbox') {
  const home = env.USERPROFILE || env.HOME || '';
  const local = WIN ? env.LOCALAPPDATA || '' : path.join(home, '.local/share'), roaming = WIN ? env.APPDATA || '' : path.join(home, '.config');
  return { install: dir, data: path.join(dir, 'recompdata'), local, config: roaming, appdata: WIN ? roaming : local, home, documents: path.join(home, 'Documents'), pad, files };
}

// Returns null when the text needs a file the player has not chosen: the caller leaves that argument out.
function fill(text, ctx) {
  let missing = false;
  const out = String(text).replace(/\{(input:[\w.-]+|\w+)\}/g, (all, key) => {
    if (key === 'game') key = 'input:game';
    if (key.startsWith('input:')) { const id = key.slice(6), f = ctx.files[id] || (id === 'game' ? ctx.files['@main'] : null); if (!f) missing = true; return f || ''; }
    if (typeof ctx[key] === 'string') return ctx[key];
    return all;
  });
  return missing ? null : out;
}

function args(items, ctx) {
  const out = [];
  for (const a of list(items)) {
    const v = fill(a, ctx);
    if (v !== null) out.push(v);
    else if (/^\{[^}]+\}$/.test(a) && out.length && /^-{1,2}[\w-]+$/.test(out.at(-1))) out.pop(); // "--bios" "{input:bios}"
  }
  return out;
}

// A path is a string, or a list where the first entry whose `if` exists wins.
function place(spec, ctx) {
  for (const e of list(spec)) {
    const o = typeof e === 'string' ? { path: e } : e;
    if (!o || !o.path) continue;
    if (o.if) { const c = fill(o.if, ctx); if (!c || !fs.existsSync(c)) continue; }
    const p = fill(o.path, ctx);
    if (p) return path.normalize(p);
  }
  return null;
}

function program(spec, dir, fallback) {
  for (const name of list(spec)) {
    if (typeof name !== 'string' || name.startsWith('@')) continue;
    const isWin = /\.(exe|cmd|bat)$/i.test(name);
    if (isWin !== WIN) continue;
    const p = path.resolve(dir, name);
    if (inside(dir, p) && p !== dir && fs.existsSync(p)) return p;
  }
  return fallback || null;
}

/* ---- settings files, edited line by line so everything else in them stays ---- */
const split = (key) => { const i = key.lastIndexOf('/'); return i < 0 ? ['', key] : [key.slice(0, i), key.slice(i + 1)]; };
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

function scan(text) {
  const lines = text.split(/\r?\n/), found = [];
  let sec = '';
  lines.forEach((l, i) => {
    const s = l.match(/^\s*\[([^\]]+)\]\s*(?:[;#].*)?$/);
    if (s) { sec = s[1].trim(); found.push({ i, sec, head: true }); return; }
    const m = l.match(/^\s*([^=;#[\s][^=]*?)\s*=\s*(.*?)\s*$/);
    if (m) found.push({ i, sec, key: m[1].replace(/^"(.*)"$/, '$1'), value: m[2] });
  });
  return { lines, found };
}
function readLine(text, key) {
  const [sec, name] = split(key);
  const hit = scan(text).found.filter((f) => !f.head && same(f.sec, sec) && same(f.key, name)).at(-1);
  if (!hit) return undefined;
  return /^"/.test(hit.value) ? (hit.value.match(/^"(?:[^"\\]|\\.)*"/) || [hit.value])[0] : hit.value.replace(/\s+[;#].*$/, '');
}
function writeLine(text, key, value, format) {
  const [sec, name] = split(key), eol = text.includes('\r\n') ? '\r\n' : '\n';
  const { lines, found } = scan(text);
  const keys = found.filter((f) => !f.head), tight = keys.length ? keys.every((f) => !/\s=|=\s/.test(lines[f.i])) : format !== 'toml';
  const row = name + (tight ? '=' : ' = ') + value;
  const hit = keys.filter((f) => same(f.sec, sec) && same(f.key, name)).at(-1);
  if (hit) { lines[hit.i] = lines[hit.i].match(/^\s*/)[0] + row; return lines.join(eol); }
  const mine = found.filter((f) => same(f.sec, sec));
  if (mine.length) lines.splice(mine.at(-1).i + 1, 0, row);
  else if (!sec) lines.splice(found.length ? found[0].i : lines.length && !lines.at(-1) ? lines.length - 1 : lines.length, 0, row);
  else { if (lines.length && lines.at(-1) === '') lines.pop(); lines.push(...(lines.length ? [''] : []), `[${sec}]`, row, ''); }
  return lines.join(eol);
}
const raw = (v) => { try { return JSON.parse(v); } catch { return v; } };
function readJson(obj, key) { let o = obj; for (const k of key.split('/')) { if (o === null || typeof o !== 'object') return undefined; o = o[k]; } return o === undefined ? undefined : JSON.stringify(o); }
function writeJson(obj, key, value) {
  const parts = key.split('/'); let o = obj;
  for (const k of parts) if (['__proto__', 'constructor', 'prototype'].includes(k)) throw new Error('bad_manifest');
  for (const k of parts.slice(0, -1)) { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; }
  o[parts.at(-1)] = raw(value);
}

function configs(p, ctx) {
  const out = {};
  for (const c of p.config) {
    const file = place(c.file, ctx);
    let text = null;
    if (file) try { text = fs.readFileSync(file, 'utf8'); } catch { /* not written yet */ }
    let json = null;
    if (c.format === 'json') { try { json = text ? JSON.parse(text.replace(/^\uFEFF/, '')) : {}; } catch { json = undefined; } }
    out[c.id] = { ...c, path: file, text, json, get: (k) => (c.format === 'json' ? json && readJson(json, k) : text === null ? undefined : readLine(text, k)) };
  }
  return out;
}

// Applies { "Section/Key": value } maps. Only files inside the port's own folder are ever written.
function writeConfig(conf, sets, dir) {
  if (!conf || !conf.path) return false;
  if (!inside(dir, conf.path)) return false;
  const before = conf.text;
  if (conf.format === 'json') {
    if (conf.json === undefined) return false; // broken file: leave it to the port
    for (const [k, v] of Object.entries(sets)) writeJson(conf.json, k, v);
    conf.text = JSON.stringify(conf.json, null, 2);
  } else {
    let t = conf.text === null ? '' : conf.text;
    for (const [k, v] of Object.entries(sets)) { if (/[\r\n]/.test(k + v)) throw new Error('bad_manifest'); t = writeLine(t, k, String(v), conf.format); }
    conf.text = t;
  }
  if (conf.text === before) return false;
  fs.mkdirSync(path.dirname(conf.path), { recursive: true });
  if (before !== null && !fs.existsSync(conf.path + '.before-launcher')) fs.copyFileSync(conf.path, conf.path + '.before-launcher');
  const tmp = conf.path + '.uas-tmp';
  fs.writeFileSync(tmp, conf.text); fs.renameSync(tmp, conf.path);
  return true;
}

const eq = (a, b) => a !== undefined && b !== undefined && String(a).replace(/^"(.*)"$/, '$1').toLowerCase() === String(b).replace(/^"(.*)"$/, '$1').toLowerCase();
function format(fmt, n) {
  const m = /%(?:\.(\d+))?([dfg])/.exec(fmt || '%g');
  if (!m) return String(n);
  const s = m[2] === 'd' ? String(Math.round(n)) : m[2] === 'f' ? n.toFixed(m[1] === undefined ? 6 : Number(m[1])) : String(Number(n.toPrecision(6)));
  return (fmt || '%g').replace(m[0], s);
}

// What the page shows. The port's own file is the truth, so changes made inside the game show up here.
function describe(p, ctx, kept = {}) {
  const conf = configs(p, ctx), adv = new Set(list(p.groups).filter((g) => g.advanced).map((g) => g.id)), rows = [];
  for (const s of p.settings) {
    if (s.bindings) continue;
    const c = conf[s.in || 'main'], look = (k) => { const v = c && c.get(k); return v === undefined || v === '' ? (s.defaults || {})[k] : v; };
    const row = { id: s.id, label: s.label, help: s.help, group: s.group, advanced: !!s.advanced || adv.has(s.group), off: false };
    if (s.when) row.off = Object.entries(s.when).some(([k, v]) => { const x = conf.main && conf.main.get(k); return x !== undefined && !list(v).some((y) => eq(x, y)); });
    if (s.slider) {
      const { key, min, max, step = 1, format: fmt } = s.slider;
      if (![min, max].every(Number.isFinite)) continue;
      const v = s.in === 'args' ? kept[s.id] : look(key);
      Object.assign(row, { type: 'slider', min, max, step, value: v === undefined ? null : Number(String(v).replace(/"/g, '')) });
    } else {
      const ch = list(s.choices);
      if (!ch.length) continue;
      const at = s.in === 'args' || s.in === 'env' ? Number(kept[s.id] ?? 0) : ch.findIndex((o) => Object.entries(o.set || {}).every(([k, v]) => eq(look(k), v)));
      Object.assign(row, { type: 'choice', choices: ch.map((o) => o.label), value: at });
      if (at < 0 && c) { const k = Object.keys(ch[0].set || {})[0]; row.other = k && look(k); }
    }
    rows.push(row);
  }
  return rows;
}

function change(p, ctx, id, value, kept) {
  const s = p.settings.find((x) => x.id === id);
  if (!s) throw new Error('unknown_setting');
  let sets;
  if (s.slider) {
    const n = Number(value), { key, min, max, format: fmt } = s.slider;
    if (!Number.isFinite(n) || n < min || n > max) throw new Error('unknown_setting');
    if (s.in === 'args') { kept[id] = n; return; }
    sets = { [key]: format(fmt, n) };
  } else {
    const o = list(s.choices)[Number(value)];
    if (!o) throw new Error('unknown_setting');
    if (s.in === 'args' || s.in === 'env') { kept[id] = Number(value); return; }
    sets = o.set || {};
  }
  const conf = configs(p, ctx)[s.in || 'main'];
  if (!conf || !conf.path || !inside(ctx.install, conf.path)) throw new Error('config_outside');
  writeConfig(conf, sets, ctx.install);
}

// Before every start: the paths and values the port needs.
function beforeStart(p, ctx) {
  for (const conf of Object.values(configs(p, ctx))) {
    const sets = {};
    if (conf.text === null) Object.assign(sets, conf.new);
    for (const [k, v] of Object.entries(conf.ensure || {})) { const x = conf.get(k); if (x === undefined || x === '' || x === '""') sets[k] = v; }
    Object.assign(sets, conf.always);
    if (conf.game_path && ctx.files['@main']) sets[conf.game_path] = conf.format === 'toml' ? JSON.stringify(ctx.files['@main']) : ctx.files['@main'];
    const ready = {};
    for (const [k, v] of Object.entries(sets)) { const f = fill(v, ctx); if (f !== null) ready[k] = f; }
    if (Object.keys(ready).length) writeConfig(conf, ready, ctx.install);
  }
}

function settingParts(p, kept = {}) {
  const out = { args: [], env: {} };
  for (const s of p.settings) {
    if (s.in === 'args' && s.slider) { if (kept[s.id] !== undefined) out.args.push(...list(s.args).map((a) => a.replace('{value}', format(s.slider.format, Number(kept[s.id]))))); }
    else if ((s.in === 'args' || s.in === 'env') && s.choices) { const o = s.choices[Number(kept[s.id] ?? 0)]; if (o) { out.args.push(...list(o.args)); Object.assign(out.env, o.env); } }
  }
  return out;
}

const RESERVED = /^(PATH|PATHEXT|COMSPEC|SYSTEMROOT|WINDIR|NODE_OPTIONS|LD_PRELOAD|LD_LIBRARY_PATH|ELECTRON_\w+)$/i;
function envOf(spec, ctx) {
  const out = {};
  for (const [k, v] of Object.entries(spec || {})) { if (!/^\w+$/.test(k) || RESERVED.test(k)) continue; const f = fill(v, ctx); if (f !== null) out[k] = f; }
  return out;
}
function baseEnv(p, ctx, big) {
  const env = { ...process.env };
  for (const k of ['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS']) delete env[k];
  if (p.fromPort) Object.assign(env, { RECOMPLAUNCHER: '1', RECOMPLAUNCHER_DATA: ctx.data, RECOMPLAUNCHER_MODE: big ? 'bigpicture' : 'desktop', RECOMPLAUNCHER_PAD: ctx.pad });
  return env;
}

function start(p, ctx, exe, kept, big) {
  const s = p.start || {}, prog = program(s.program, ctx.install, exe);
  if (!prog) throw new Error('not_installed');
  if (p.fromPort) fs.mkdirSync(ctx.data, { recursive: true });
  beforeStart(p, ctx);
  const extra = settingParts(p, kept);
  return { program: prog, args: [...args(s.args, ctx), ...extra.args], env: { ...baseEnv(p, ctx, big), ...envOf(s.env, ctx), ...extra.env } };
}

/* ---- the one-time build from the player's copy ---- */
const donePaths = (p, ctx) => list(p.prepare && p.prepare.done).map((d) => place(d, ctx)).filter(Boolean);
function needsPrepare(p, ctx, stamp, mark) {
  if (!p.prepare) return false;
  const files = donePaths(p, ctx);
  if (files.length) return !files.every((f) => fs.existsSync(f)) || (!!mark && mark !== stamp);
  return mark !== stamp;
}
function consents(p) {
  const os = WIN ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux';
  return list(p.prepare && p.prepare.options).filter((o) => o && o.id && (!o.os || list(o.os).includes(os)))
    .map((o) => ({ id: o.id, label: o.label, note: o.note, required: !!o.required, on: !!o.required || (o.default === true && !o.license), license: o.license && /^https:\/\//.test(o.license.url || '') ? { name: String(o.license.name), url: o.license.url } : null }));
}

function parseProgress(line) {
  let m = /^progress\s+([\d.]+)\s*(.*)$/.exec(line);
  if (m) return { part: Math.max(0, Math.min(1, Number(m[1]))), text: m[2] };
  m = /^@@\w+_STAGE\|([^|]*)\|(\d+)\|\d+/.exec(line);
  return m ? { part: Number(m[2]) / 100, text: m[1] } : null;
}

function prepare(p, ctx, { exe, chosen = [], onProgress = () => {}, signal, log }) {
  const s = p.prepare, prog = s.system && s.program[0] === 'powershell' ? (WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe') : 'pwsh') : program(s.program, ctx.install, exe);
  if (!prog) return Promise.reject(new Error('not_installed'));
  const extra = list(s.options).filter((o) => chosen.includes(o.id)).flatMap((o) => list(o.args));
  const tmp = path.join(ctx.install, '.uas-tmp');
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(ctx.data, { recursive: true });
  const env = { ...baseEnv(p, ctx), ...envOf(s.env, ctx), TMP: tmp, TEMP: tmp, TMPDIR: tmp };
  return new Promise((resolve, reject) => {
    const child = spawn(prog, args([...list(s.args), ...extra], ctx), { cwd: ctx.install, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const tail = []; let rest = '';
    const out = log ? fs.createWriteStream(log) : null;
    const eat = (b) => {
      if (out) out.write(b);
      const parts = (rest + b.toString('utf8')).split(/\r?\n|\r/); rest = parts.pop().slice(-2000);
      for (const l of parts) { if (!l.trim()) continue; const g = parseProgress(l.trim()); if (g) onProgress(g); else { tail.push(l.trim()); if (tail.length > 12) tail.shift(); } }
    };
    child.stdout.on('data', eat); child.stderr.on('data', eat);
    const stop = () => { if (WIN) spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true }); else child.kill('SIGTERM'); };
    if (signal) signal.addEventListener('abort', stop, { once: true });
    const end = (err) => { if (out) out.end(); if (signal) signal.removeEventListener('abort', stop); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); err ? reject(err) : resolve(); };
    child.on('error', () => end(new Error('prepare_failed')));
    child.on('close', (code) => {
      if (signal && signal.aborted) return end(new Error('cancelled'));
      if (code === 0 && donePaths(p, ctx).every((f) => fs.existsSync(f))) return end();
      const e = new Error('prepare_failed'); e.tail = tail.slice(-6).join('\n'); end(e);
    });
  });
}

// Where the port keeps what the player made. Used when space is freed.
function keepPaths(p, ctx) {
  const all = [...p.saves.map((s) => place(s, ctx)), ...p.config.map((c) => place(c.file, ctx)), ...['saves', 'mods', 'states'].map((k) => p.folders && p.folders[k] && place(p.folders[k], ctx))];
  return [...new Set(all.filter((x) => x && inside(ctx.install, x) && x !== ctx.install))];
}
module.exports = { load, context, fill, args, place, program, mainInput, describe, change, start, needsPrepare, consents, prepare, keepPaths, parseProgress, readLine, writeLine, inside, list };
