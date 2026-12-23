'use strict';
// Downloads a port from its own official GitHub release, on the user's click, and unpacks it.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const { Readable, Transform } = require('stream');
const yauzl = require('yauzl');

const HOSTS = new Set(['github.com', 'api.github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
const UA = { 'User-Agent': 'ultra-all-stars-launcher' };
const PLAT = process.platform === 'win32' ? 'win' : 'linux';

function assertHost(u) {
  const x = new URL(u);
  if (x.protocol !== 'https:' || !HOSTS.has(x.hostname)) throw new Error('bad_host');
}

// Follows redirects by hand so every hop is checked against the allowed hosts.
async function get(url, headers = {}, signal) {
  for (let i = 0; i < 6; i++) {
    assertHost(url);
    const r = await fetch(url, { headers: { ...UA, ...headers }, redirect: 'manual', signal });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location'), url).href; continue; }
    if (r.status === 403 || r.status === 429) throw new Error('rate_limited');
    if (r.status === 404) throw new Error('no_release');
    if (!r.ok) throw new Error('http_' + r.status);
    return r;
  }
  throw new Error('redirects');
}

const ARCHIVE = /\.(zip|7z|tar\.gz|tgz|tar\.xz)$/i;

// Orders the release files by how well they fit this computer; the user can still pick another.
function rankAssets(port, assets, plat = PLAT, arch = process.arch) {
  const hint = port.asset && port.asset[plat] && new RegExp(port.asset[plat], 'i');
  return assets.map((a) => {
    const n = a.name.toLowerCase();
    let s = 0;
    if (hint && hint.test(a.name)) s += 100;
    const win = /win|\.exe$/.test(n.replace('darwin', '')), lin = /linux|appimage/.test(n), other = /mac|osx|darwin|\.dmg|android|\.apk|switch|\.nro|\.ipa|ios|xbox|vita|\.msix/.test(n);
    if (plat === 'win') s += win ? 20 : lin ? -80 : 0; else s += lin ? 20 : win ? -80 : 0;
    if (other) s -= 200;
    if (/arm64|aarch64/.test(n) !== (arch === 'arm64')) s -= /arm64|aarch64/.test(n) ? 60 : 5;
    if (/(win32|x86(?!_64)|i686)/.test(n) && !/x64|x86_64/.test(n)) s -= 15;
    if (/\.(sig|sha256|txt|json|asc|blockmap|yml|pdb)$|symbols|debug|source/.test(n)) s -= 300;
    if (port.install === 'zip' ? ARCHIVE.test(n) : /\.(exe|appimage)$/.test(n)) s += 10;
    return { name: a.name, size: a.size, url: a.browser_download_url, digest: a.digest || null, score: s };
  }).filter((a) => a.score > -150).sort((a, b) => b.score - a.score);
}

async function latest(port) {
  let j;
  try { j = await (await get(`https://api.github.com/repos/${port.repo}/releases/latest`, { Accept: 'application/vnd.github+json' })).json(); }
  catch (e) {
    if (e.message !== 'no_release') throw e;
    // Projects that only publish pre-releases have no "latest".
    const all = await (await get(`https://api.github.com/repos/${port.repo}/releases?per_page=5`, { Accept: 'application/vnd.github+json' })).json();
    j = all.find((r) => !r.draft);
    if (!j) throw e;
  }
  return { tag: j.tag_name, date: j.published_at, page: j.html_url, assets: rankAssets(port, j.assets || []) };
}

async function download(asset, dest, onProgress, signal, fetcher = get) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const r = await fetcher(asset.url, {}, signal);
  const total = Number(r.headers.get('content-length')) || asset.size || 0;
  const hash = crypto.createHash('sha256');
  let done = 0, tick = 0;
  const meter = new Transform({ transform(c, _e, cb) {
    hash.update(c); done += c.length;
    if (Date.now() - tick > 120) { tick = Date.now(); onProgress && onProgress(done, total); }
    cb(null, c);
  } });
  const part = dest + '.part';
  try {
    await pipeline(Readable.fromWeb(r.body), meter, fs.createWriteStream(part), { signal });
    if (asset.size && done !== asset.size) throw new Error('size_mismatch');
    if (asset.digest && asset.digest.startsWith('sha256:') && asset.digest.slice(7) !== hash.digest('hex')) throw new Error('hash_mismatch');
  } catch (e) { fs.rmSync(part, { force: true }); throw e; }
  fs.rmSync(dest, { force: true });
  fs.renameSync(part, dest);
  onProgress && onProgress(done, done);
  return dest;
}

function inside(root, p) { const r = path.relative(root, p); return r && !r.startsWith('..') && !path.isAbsolute(r); }

function unzip(file, dir) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      const fail = (e) => { zip.close(); reject(e); };
      zip.on('error', fail);
      zip.on('end', resolve);
      zip.on('entry', (e) => {
        const out = path.resolve(dir, e.fileName);
        if (!inside(dir, out)) return fail(new Error('unsafe_archive'));
        const mode = e.externalFileAttributes >>> 16;
        if ((mode & 0o170000) === 0o120000) return zip.readEntry(); // links are not needed and not safe
        if (/\/$/.test(e.fileName)) { fs.mkdirSync(out, { recursive: true }); return zip.readEntry(); }
        fs.mkdirSync(path.dirname(out), { recursive: true });
        zip.openReadStream(e, (er, rs) => {
          if (er) return fail(er);
          pipeline(rs, fs.createWriteStream(out, { mode: mode & 0o111 ? 0o755 : 0o644 })).then(() => zip.readEntry(), fail);
        });
      });
      zip.readEntry();
    });
  });
}

// Windows 10 and later ship bsdtar, which also reads .7z and refuses paths that leave the folder.
function untar(file, dir) {
  return new Promise((resolve, reject) => {
    const bin = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    const p = spawn(bin, ['-xf', file, '-C', dir], { windowsHide: true, stdio: 'ignore' });
    p.on('error', reject);
    p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('extract_failed'))));
  });
}

function findExe(dir, names, depth = 4) {
  const want = names.map((n) => n.toLowerCase());
  let level = [dir];
  for (let d = 0; d <= depth && level.length; d++) {
    const next = [], hits = [];
    for (const f of level) {
      let list; try { list = fs.readdirSync(f, { withFileTypes: true }); } catch { continue; }
      for (const e of list) {
        if (e.isDirectory()) next.push(path.join(f, e.name));
        else if (want.includes(e.name.toLowerCase())) hits.push(path.join(f, e.name));
      }
    }
    if (hits.length) return hits.sort((a, b) => want.indexOf(path.basename(a).toLowerCase()) - want.indexOf(path.basename(b).toLowerCase()))[0];
    level = next;
  }
  return null;
}

// When the catalog does not know the program's name: only an unambiguous top-level program counts.
function guessExe(dir) {
  const hits = [];
  const walk = (d, n) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (n < 1) walk(p, n + 1); } else if (process.platform === 'win32' ? /\.exe$/i.test(e.name) && !/unins|crash|setup|redist/i.test(e.name) : /\.appimage$/i.test(e.name)) hits.push(p);
    }
  };
  walk(dir, 0);
  return hits.length === 1 ? hits[0] : null;
}

// Unpacks beside the current version, then moves the new files over it. A prepared game can be tens of
// gigabytes, so the folder itself is never copied. `keep` lists files where the player's copy wins.
async function unpack(archive, target, keep = []) {
  const fresh = target + '.new', held = new Set(keep.map((k) => path.normalize(k)));
  fs.rmSync(fresh, { recursive: true, force: true });
  fs.mkdirSync(fresh, { recursive: true });
  try {
    if (/\.zip$/i.test(archive)) await unzip(archive, fresh); else await untar(archive, fresh);
    if (!fs.existsSync(target)) return fs.renameSync(fresh, target);
    const isHeld = (rel) => { for (let d = rel; d && d !== '.'; d = path.dirname(d)) if (held.has(d)) return true; return false; };
    const merge = (rel) => {
      for (const e of fs.readdirSync(path.join(fresh, rel), { withFileTypes: true })) {
        const r = path.join(rel, e.name), to = path.join(target, r);
        if (e.isDirectory()) { fs.mkdirSync(to, { recursive: true }); merge(r); continue; }
        if (fs.existsSync(to) && isHeld(r)) continue;
        fs.rmSync(to, { force: true }); fs.renameSync(path.join(fresh, r), to);
      }
    };
    merge('');
  } finally { fs.rmSync(fresh, { recursive: true, force: true }); }
}

module.exports = { latest, download, get, inside, unpack, unzip, findExe, guessExe, rankAssets, assertHost, ARCHIVE };
