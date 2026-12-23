'use strict';
// Puts a fan translation into a port's mods folder when the app is in Arabic, and takes it out when it is not.
// The translation comes from its author's own release and must match the size and hash in our catalog.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const inst = require('./install');
const mods = require('./mods');

const sha256 = (file) => { const h = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), b = Buffer.alloc(1 << 20); try { for (let n; (n = fs.readSync(fd, b)); ) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex'); };
const nameOf = (port) => 'Arabic_' + port.id;

function state(port, exeDir) {
  if (!port.ar) return null;
  const dir = mods.modsDir(port, exeDir), n = nameOf(port);
  return dir && fs.existsSync(path.join(dir, n)) ? 'on' : dir && fs.existsSync(path.join(dir + '-off', n)) ? 'off' : 'none';
}

async function fetchPack(port, cache, onProgress, signal) {
  const file = path.join(cache, port.ar.sha256 + '.zip');
  if (fs.existsSync(file) && sha256(file) === port.ar.sha256) return file;
  return inst.download({ url: port.ar.url, size: port.ar.size, digest: 'sha256:' + port.ar.sha256 }, file, onProgress, signal);
}

// The zips hold <mod name>/romfs/...: the folder that has romfs in it is the mod.
function modRoot(dir, depth = 2) {
  const list = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (list.some((e) => e.name.toLowerCase() === 'romfs')) return dir;
  if (depth) for (const e of list) { const r = modRoot(path.join(dir, e.name), depth - 1); if (r) return r; }
  return null;
}

async function apply(port, exeDir, want, cache, { onProgress, signal } = {}) {
  const now = state(port, exeDir);
  if (now === null || (want ? now === 'on' : now !== 'on')) return now;
  if (now === 'off') { mods.toggle(port, exeDir, nameOf(port), true); return 'on'; }
  if (!want) { mods.toggle(port, exeDir, nameOf(port), false); return 'off'; }
  const zip = await fetchPack(port, cache, onProgress, signal), tmp = path.join(cache, port.id + '.new'), dir = mods.modsDir(port, exeDir);
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  try {
    await inst.unzip(zip, tmp);
    const root = modRoot(tmp);
    if (!root) throw new Error('unsafe_archive');
    fs.mkdirSync(dir, { recursive: true });
    fs.cpSync(root, path.join(dir, nameOf(port)), { recursive: true });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return 'on';
}
module.exports = { state, apply, nameOf, sha256, modRoot };
