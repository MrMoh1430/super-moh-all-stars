'use strict';
// Identifies the user's own game files locally. Nothing here ever leaves the computer.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');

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
  if (rule.kind === 'folder') return { ok: true, code: 'unverified' };
  if (!st.isFile()) return { ok: false, code: 'not_file' };
  const ext = path.extname(file).slice(1).toLowerCase();
  if (rule.ext && !rule.ext.includes(ext)) return { ok: false, code: 'bad_ext', detail: rule.ext.map((e) => '.' + e).join(' ') };

  if (rule.kind === 'disc') {
    const h = discHeader(file);
    if (!h) return { ok: false, code: 'not_disc' };
    const ids = (port && port.fileIds) || rule.ids;
    if (!ids.includes(h.id)) return { ok: false, code: 'wrong_region', detail: h.id };
    if (rule.rev !== null && h.rev !== rule.rev) return { ok: false, code: 'wrong_rev', detail: String(h.rev) };
    return { ok: true, code: 'verified', detail: `${h.id} rev ${h.rev}` };
  }

  if (st.size > 128 * 1024 * 1024 || st.size < 1024) return { ok: false, code: 'bad_size' };
  let buf = fs.readFileSync(file);
  if (rule.kind === 'n64') {
    buf = toZ64(buf);
    if (!buf) return { ok: false, code: 'not_n64' };
  } else if (rule.kind === 'snes') {
    if (buf.length % 1024 === 512) buf = buf.subarray(512); // copier header
  } else if (rule.kind === 'nes') {
    if (buf.toString('latin1', 0, 4) !== 'NES\x1a') return { ok: false, code: 'not_nes' };
    buf = buf.subarray(16);
  }
  if (!rule.sha1.length) return { ok: true, code: 'unverified' };
  const hash = sha1(buf);
  return rule.sha1.includes(hash) ? { ok: true, code: 'verified', detail: hash.slice(0, 8) } : { ok: false, code: 'wrong_hash', detail: hash.slice(0, 8) };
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
      if (e.isDirectory()) { if (depth < 3) queue.push([p, depth + 1]); continue; }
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
module.exports = { checkFile, scanVault, discHeader, toZ64 };
