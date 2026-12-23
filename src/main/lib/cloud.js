'use strict';
// The player's own cloud: a private folder that syncs to this PC (Google Drive, OneDrive, a NAS) or a WebDAV
// address. It holds copies of the player's own files, made by the private edition, and one index file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { Readable, Transform } = require('stream');

const INDEX = 'ultra-cloud.json';
const SLOT = /^[a-z0-9]+\.[a-z0-9]+$/;
const safeRel = (r) => typeof r === 'string' && r.length > 0 && r.length < 1024 && !path.isAbsolute(r) && !/[\\:\u0000-\u001f]/.test(r) && !r.split('/').some((p) => p === '..' || p === '.' || !p);

function walk(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(dir, r)); else if (e.isFile()) out.push(r);
  }
  return out;
}

function meter(total, onProgress, hash) {
  let done = 0, tick = 0;
  return { made: () => done, stream: () => new Transform({ transform(c, _e, cb) {
    if (hash.now) hash.now.update(c); done += c.length;
    if (Date.now() - tick > 150) { tick = Date.now(); onProgress(done, total); }
    cb(null, c);
  } }) };
}

function validIndex(j) {
  if (!j || j.format !== 1 || typeof j.files !== 'object' || !j.files) throw new Error('cloud_index');
  const files = {};
  for (const [slot, f] of Object.entries(j.files)) {
    if (!SLOT.test(slot) || !f || !safeRel(f.name) || f.name.includes('/') || !Array.isArray(f.parts)) throw new Error('cloud_index');
    for (const p of f.parts) if (!safeRel(p.p) || !Number.isSafeInteger(p.size) || p.size < 0 || !/^[0-9a-f]{64}$/.test(p.sha256)) throw new Error('cloud_index');
    files[slot] = { name: f.name, folder: !!f.folder, size: f.parts.reduce((a, p) => a + p.size, 0), parts: f.parts };
  }
  return files;
}

// `source` = { type: 'folder', path } or { type: 'webdav', url, user, pass }
function reader(source) {
  if (source.type === 'folder') return {
    async text(rel) { try { return fs.readFileSync(path.join(source.path, rel), 'utf8'); } catch (e) { if (e.code === 'ENOENT') throw new Error('cloud_empty'); throw e; } },
    async open(rel) { try { return fs.createReadStream(path.join(source.path, ...rel.split('/'))); } catch { throw new Error('cloud_down'); } }
  };
  const base = new URL(source.url.endsWith('/') ? source.url : source.url + '/');
  if (base.protocol !== 'https:') throw new Error('cloud_https');
  const headers = source.user ? { Authorization: 'Basic ' + Buffer.from(source.user + ':' + source.pass).toString('base64') } : {};
  const go = async (rel, signal) => {
    // Never follow a redirect with the password attached.
    const r = await fetch(new URL(rel.split('/').map(encodeURIComponent).join('/'), base), { headers, redirect: 'manual', signal });
    if (r.status === 401 || r.status === 403) throw new Error('cloud_auth');
    if (r.status === 404) throw new Error('cloud_empty');
    if (!r.ok) throw new Error('cloud_down');
    return r;
  };
  return { text: async (rel) => (await go(rel)).text(), open: async (rel, signal) => Readable.fromWeb((await go(rel, signal)).body) };
}

async function index(source) {
  let j;
  const text = await reader(source).text(INDEX);
  try { j = JSON.parse(text); } catch { throw new Error('cloud_index'); }
  return validIndex(j);
}

// Brings one game file down, checks every part, and returns its place on this PC.
async function pull(source, slot, entry, destRoot, onProgress = () => {}, signal) {
  const r = reader(source), dir = path.join(destRoot, slot), tmp = dir + '.part', hash = {}, m = meter(entry.size, onProgress, hash);
  // Parts that already arrived are kept, so a broken connection does not start a big game over.
  fs.mkdirSync(tmp, { recursive: true });
  let skipped = 0;
  for (const p of entry.parts) {
    const to = path.join(tmp, ...(entry.folder ? [entry.name, ...p.p.split('/')] : [entry.name]));
    if (fs.existsSync(to) && fs.statSync(to).size === p.size) { skipped += p.size; continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    hash.now = crypto.createHash('sha256');
    const half = to + '.half';
    await pipeline(await r.open(slot.replace('.', '/') + '/' + (entry.folder ? entry.name + '/' : '') + p.p, signal), m.stream(), fs.createWriteStream(half), { signal });
    if (fs.statSync(half).size !== p.size || hash.now.digest('hex') !== p.sha256) { fs.rmSync(half, { force: true }); throw new Error('hash_mismatch'); }
    fs.renameSync(half, to);
    onProgress(m.made() + skipped, entry.size);
  }
  fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
  return path.join(dir, entry.name);
}

// Private edition: copies the player's own files into their cloud folder. Unchanged files are not copied again.
async function push(folder, files, onProgress = () => {}, signal) {
  let old = {};
  try { old = await index({ type: 'folder', path: folder }); } catch (e) { if (e.message !== 'cloud_empty') throw e; }
  const plan = Object.entries(files).map(([slot, from]) => { const st = fs.statSync(from), rels = st.isDirectory() ? walk(from) : [path.basename(from)]; return { slot, from, folder: st.isDirectory(), rels: rels.map((r) => ({ r, abs: st.isDirectory() ? path.join(from, ...r.split('/')) : from })) }; });
  const total = plan.reduce((a, p) => a + p.rels.reduce((b, x) => b + (x.size = fs.statSync(x.abs).size), 0), 0), hash = {}, m = meter(total, onProgress, hash);
  const write = () => { const f = path.join(folder, INDEX); fs.writeFileSync(f + '.tmp', JSON.stringify({ format: 1, files: old }, null, 1)); fs.renameSync(f + '.tmp', f); };
  for (const p of plan) {
    const name = path.basename(p.from), parts = [], was = old[p.slot], base = path.join(folder, ...p.slot.split('.'), ...(p.folder ? [name] : []));
    if (!safeRel(name) || p.rels.some((x) => !safeRel(x.r))) throw new Error('bad_name');
    for (const x of p.rels) {
      const to = path.join(base, ...x.r.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      hash.now = crypto.createHash('sha256');
      const prev = was && was.name === name && was.parts.find((q) => q.p === x.r && q.size === x.size);
      if (prev && fs.existsSync(to) && fs.statSync(to).size === x.size) { for await (const c of fs.createReadStream(x.abs, { signal })) hash.now.update(c); const h = hash.now.digest('hex'); if (h === prev.sha256) { parts.push(prev); continue; } hash.now = crypto.createHash('sha256'); }
      await pipeline(fs.createReadStream(x.abs), m.stream(), fs.createWriteStream(to + '.half'), { signal });
      fs.renameSync(to + '.half', to);
      parts.push({ p: x.r, size: x.size, sha256: hash.now.digest('hex') });
    }
    old[p.slot] = { name, folder: p.folder, parts };
    write();
  }
  return { games: plan.length, bytes: total };
}

const sizeOf = (p) => { try { const st = fs.lstatSync(p); return st.isDirectory() ? fs.readdirSync(p).reduce((a, n) => a + sizeOf(path.join(p, n)), 0) : st.size; } catch { return 0; } };

// Moves saves, settings and mods out before a port's folder is deleted, and back after it is downloaded again.
function shelve(portDir, keep, shelf) {
  const list = [];
  for (const k of keep) {
    const rel = path.relative(portDir, k);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(k)) continue;
    const to = path.join(shelf, 'files', rel);
    fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(path.dirname(to), { recursive: true });
    try { fs.renameSync(k, to); } catch { fs.cpSync(k, to, { recursive: true }); }
    list.push(rel.split(path.sep).join('/'));
  }
  return list;
}
function unshelve(portDir, shelf) {
  const from = path.join(shelf, 'files');
  if (!fs.existsSync(from)) return false;
  fs.cpSync(from, portDir, { recursive: true, force: true });
  fs.rmSync(shelf, { recursive: true, force: true });
  return true;
}
module.exports = { index, pull, push, sizeOf, shelve, unshelve, validIndex, INDEX };
