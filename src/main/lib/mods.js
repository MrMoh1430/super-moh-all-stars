'use strict';
// Mods are switched off by moving them to a sibling "<folder>-off" folder: every port ignores it
// and nothing is ever deleted or renamed inside the mod itself.
const fs = require('fs');
const path = require('path');

function findMarker(dir, marker) {
  let d = dir;
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(d, marker))) return d;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return dir;
}

function modsDir(port, exeDir, env = process.env) {
  const m = port.mods;
  if (!m) return null;
  if (m.base === 'localappdata') {
    const base = process.platform === 'win32' ? env.LOCALAPPDATA : path.join(env.HOME || '', '.config');
    return base ? path.join(base, m.dir) : null;
  }
  if (!exeDir) return null;
  return path.join(m.base === 'marker' ? findMarker(exeDir, port.cwdMarker) : exeDir, m.dir);
}

const safeName = (n) => typeof n === 'string' && n && n === path.basename(n) && n !== '.' && n !== '..' && !/[\\/]/.test(n);
const isMod = (rule, name, dir) => dir ? !!rule.folders && !(rule.protect || []).includes(name) && !name.startsWith('.') && !name.startsWith('~')
  : (rule.accept || []).includes(path.extname(name).slice(1).toLowerCase());

function list(port, exeDir) {
  const dir = modsDir(port, exeDir);
  if (!dir) return { dir: null, mods: [] };
  const read = (d, on) => {
    try {
      return fs.readdirSync(d, { withFileTypes: true }).filter((e) => isMod(port.mods, e.name, e.isDirectory()))
        .map((e) => ({ name: e.name, on, folder: e.isDirectory() }));
    } catch { return []; }
  };
  return { dir, mods: [...read(dir, true), ...read(dir + '-off', false)].sort((a, b) => a.name.localeCompare(b.name)) };
}

function toggle(port, exeDir, name, on) {
  if (!safeName(name)) throw new Error('bad_name');
  const dir = modsDir(port, exeDir);
  const from = path.join(on ? dir + '-off' : dir, name), to = path.join(on ? dir : dir + '-off', name);
  if (fs.existsSync(to)) throw new Error('mod_exists');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
}

function add(port, exeDir, source) {
  const dir = modsDir(port, exeDir);
  if (!dir) throw new Error('not_linked');
  const name = path.basename(source), st = fs.statSync(source);
  if (!safeName(name) || !isMod(port.mods, name, st.isDirectory())) throw new Error('mod_type');
  const to = path.join(dir, name);
  if (fs.existsSync(to) || fs.existsSync(path.join(dir + '-off', name))) throw new Error('mod_exists');
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(source, to, { recursive: true, errorOnExist: true, force: false });
  return name;
}
module.exports = { list, toggle, add, modsDir, findMarker };
