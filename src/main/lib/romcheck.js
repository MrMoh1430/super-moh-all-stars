'use strict';
// Identifies the user's own game files locally. Nothing here ever leaves the computer.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const zlib = require('zlib');
const hashes = { sha1: (b) => crypto.createHash('sha1').update(b).digest('hex'), sha256: (b) => crypto.createHash('sha256').update(b).digest('hex'), crc32: (b) => (zlib.crc32(b) >>> 0).toString(16).padStart(8, '0') };
// A file is hashed once per change, not every time the page asks for the state.
const memo = new Map();

// N64 dumps come in three byte orders; every published hash is for the big-endian one (.z64).
function toZ64(buf) {
  const magic = buf.readUInt32BE(0);
  if (magic === 0x80371240) return buf;
  const out = Buffer.from(buf);
  if (magic === 0x37804012) return out.swap16();
  if (magic === 0x40123780) return out.swap32();
  return null;
}

function readAt(file, pos, len) {
  const fd = fs.openSync(file, 'r');
  try {
    const b = Buffer.alloc(len);
    const n = fs.readSync(fd, b, 0, len, pos);
    return b.subarray(0, n);
  } finally { fs.closeSync(fd); }
}

// Finds the GameCube/Wii disc header (6 character ID, revision at byte 7) in the common containers.
function discHeader(file) {
  const head = readAt(file, 0, 0x100);
  if (head.length < 0x60) return null;
  const tag = head.toString('latin1', 0, 4);
  let off = 0;
  if (tag === 'WBFS') off = 0x200;
  else if (tag === 'CISO') off = 0x8000;
  else if (tag === 'RVZ\x01' || tag === 'WIA\x01') off = 0x58;
  const h = readAt(file, off, 8);
  const id = h.toString('latin1', 0, 6);
  return /^[A-Z0-9]{6}$/.test(id) ? { id, rev: h[7] } : null;
}

function checkFile(rule, file, port) {
  let st;
  try { st = fs.statSync(file); } catch { return { ok: false, code: 'missing' }; }
  if (st.isDirectory()) {
    if (rule.kind === 'folder') return { ok: true, code: 'unverified' };
    if (!rule.folder) return { ok: false, code: 'not_file' };
    const has = new Set(fs.readdirSync(file).map((n) => n.toLowerCase()));
    const miss = rule.folder.filter((n) => !has.has(n));
    if (miss.length) return { ok: false, code: 'folder_missing', detail: miss.join(' + ') };
    if (rule.kind === 'nx' && !fs.existsSync(path.join(file, fs.readdirSync(file).find((n) => n.toLowerCase() === 'exefs'), 'main'))) return { ok: false, code: 'folder_missing', detail: 'exefs/main' };
    return { ok: true, code: 'unverified' };
  }
  if (!st.isFile()) return { ok: false, code: 'not_file' };
  const ext = path.extname(file).slice(1).toLowerCase();
  if (rule.ext && !rule.ext.includes(ext)) return { ok: false, code: rule.ext.length ? 'bad_ext' : 'need_folder', detail: rule.ext.map((e) => '.' + e).join(' ') };
  const id = [file, st.size, st.mtimeMs, JSON.stringify(rule.sha1 || rule.ids || rule.id || 0), rule.crc32, rule.sha256, port && port.fileIds].join('|');
  if (!memo.has(id)) { if (memo.size > 300) memo.clear(); memo.set(id, inspect(rule, file, st, port)); }
  return memo.get(id);
}

// The byte order and headers every port expects, whatever tool made the dump.
function normalize(kind, buf) {
  if (kind === 'n64') return toZ64(buf);
  if (kind === 'snes' && buf.length % 1024 === 512) return buf.subarray(512); // copier header
  return buf;
}

function inspect(rule, file, st, port) {
  if (rule.kind === 'nx' || rule.kind === 'wiiu') return { ok: true, code: 'unverified' }; // containers are checked by the port itself
  if (rule.kind === 'disc') {
    const h = discHeader(file);
    if (!h) return { ok: false, code: 'not_disc' };
    const ids = (port && port.fileIds) || rule.ids;
    if (!ids.includes(h.id)) return { ok: false, code: 'wrong_region', detail: h.id };
    if (rule.rev !== null && h.rev !== rule.rev) return { ok: false, code: 'wrong_rev', detail: String(h.rev) };
    return { ok: true, code: 'verified', detail: `${h.id} rev ${h.rev}` };
  }

  if (rule.kind === '3ds') {
    const h = readAt(file, 0, 0x200), magic = h.toString('latin1', 0x100, 0x104);
    if (/\.zc/i.test(file)) return { ok: true, code: 'unverified' };
    if (!['NCSD', 'NCCH'].includes(magic)) return { ok: false, code: 'not_3ds' };
    const title = Buffer.from(magic === 'NCSD' ? h.subarray(0x108, 0x110) : h.subarray(0x118, 0x120)).reverse().toString('hex');
    if (rule.ids && !rule.ids.includes(title)) return { ok: false, code: 'wrong_region', detail: title };
    return { ok: true, code: rule.ids ? 'verified' : 'unverified', detail: title };
  }
  if (rule.kind === 'nds') {
    const id = readAt(file, 12, 4).toString('latin1');
    if (id !== rule.id) return { ok: false, code: 'wrong_region', detail: /^\w{4}$/.test(id) ? id : '?' };
  }

  if (st.size > 128 * 1024 * 1024 || st.size < 1024) return { ok: false, code: 'bad_size' };
  const buf = normalize(rule.kind, fs.readFileSync(file));
  if (!buf) return { ok: false, code: 'not_n64' };
  if (rule.kind === 'nes') { if (buf.toString('latin1', 0, 4) !== 'NES\x1a') return { ok: false, code: 'not_nes' }; }
  const body = rule.kind === 'nes' ? buf.subarray(16) : buf;
  const kinds = ['sha1', 'sha256', 'crc32'].filter((k) => rule[k] && rule[k].length);
  if (!kinds.length) return { ok: true, code: 'unverified' };
  for (const k of kinds) { const h = hashes[k](body); if (rule[k].includes(h)) return { ok: true, code: 'verified', detail: h.slice(0, 8) }; }
  return { ok: false, code: 'wrong_hash', detail: hashes[kinds[0]](body).slice(0, 8) };
}

// Private edition: looks through the portable vault folder and matches each file to a game.
function scanVault(dir, catalog, max = 2000) {
  const found = {};
  const queue = [[dir, 0]];
  let seen = 0;
  while (queue.length && seen < max) {
    const [d, depth] = queue.shift();
    let list;
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of list) {
      if (++seen > max) break;
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        // Folders cannot tell which game they are, so they are matched by the game's id: vault/galaxy/...
        const g = catalog.games.find((x) => x.id === path.relative(dir, d).split(path.sep)[0] || (depth === 0 && x.id === e.name));
        const hit = g && Object.entries(g.files).find(([, r]) => r.folder && checkFile(r, p).ok);
        if (hit) { found[g.id + '.' + hit[0]] ||= p; continue; }
        if (depth < 4) queue.push([p, depth + 1]);
        continue;
      }
      if (!e.isFile()) continue;
      const ext = path.extname(e.name).slice(1).toLowerCase();
      for (const g of catalog.games) for (const [key, rule] of Object.entries(g.files)) {
        const slot = g.id + '.' + key;
        if (found[slot] || !rule.ext || !rule.ext.includes(ext)) continue;
        // Only a positive match is assigned; an unverifiable file is left for the user to pick.
        const r = checkFile(rule, p);
        if (r.ok && r.code === 'verified') found[slot] = p;
      }
    }
  }
  return found;
}
module.exports = { hashes, normalize, checkFile, scanVault, discHeader, toZ64 };
