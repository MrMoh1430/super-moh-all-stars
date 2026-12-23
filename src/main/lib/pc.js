'use strict';
// Reads this computer once and compares it with what a port says it needs. Nothing is sent anywhere.
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const native = require('./native');

const GB = 1024 ** 3;
let known = null;
function gpus() {
  return new Promise((resolve) => execFile(process.execPath, [path.join(__dirname, 'gpu-probe.js')], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 15000, windowsHide: true },
    (err, stdout) => { try { resolve(JSON.parse(String(stdout).trim().split('\n').at(-1))); } catch { resolve(null); } }));
}
const rank = (g) => ({ dgpu: 3, igpu: 2, virtual: 1, other: 1, cpu: 0 }[g.kind] ?? 0) * 1e6 + g.vram / 1e6;
async function read() {
  if (known) return known;
  const list = await gpus(), best = list && list.sort((a, b) => rank(b) - rank(a))[0];
  let flags = native.cpu();
  if (!flags && process.platform === 'linux') try { const t = fs.readFileSync('/proc/cpuinfo', 'utf8'); flags = { sse42: /\bsse4_2\b/.test(t), avx2: /\bavx2\b/.test(t) }; } catch { /* unknown */ }
  const cpus = os.cpus(), build = process.platform === 'win32' ? Number(os.release().split('.')[2]) : 0;
  known = { cpu: cpus[0] ? cpus[0].model.replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ').trim() : '', threads: cpus.length, sse42: flags ? flags.sse42 : null, avx2: flags ? flags.avx2 : null,
    ram: os.totalmem() / GB, os: process.platform === 'win32' ? (build >= 22000 ? '11' : os.release().split('.')[0]) : process.platform, gpu: best || null };
  return known;
}
function diskFree(dir) {
  let d = dir;
  while (d && !fs.existsSync(d) && path.dirname(d) !== d) d = path.dirname(d);
  try { const s = fs.statfsSync(d); return (s.bavail * s.bsize) / GB; } catch { return null; }
}

const num = (v) => v.split('.').map(Number).reduce((a, x, i) => a + x / 100 ** i, 0);
// Each line: ok = meets the recommended, low = only the minimum, no = below it, unknown = could not be read.
function compare(need, pc, free, installed) {
  const rows = [], est = new Set(need.est || []), add = (key, state, min, rec, have) => rows.push({ key, state, min, rec, have, est: est.has(key) });
  const [ramMin, ramRec] = need.ram || [4, 4];
  // 8 GB of memory is reported a little under 8, so a tenth of slack.
  add('ram', pc.ram >= ramRec * 0.9 ? 'ok' : pc.ram >= ramMin * 0.9 ? 'low' : 'no', ramMin, ramRec, Math.round(pc.ram));
  if (need.cpu) {
    const has = (f) => pc[f];
    const [a, b] = need.cpu;
    add('cpu', has(a) === null ? 'unknown' : !has(a) ? 'no' : has(b) ? 'ok' : 'low', a, b, pc.cpu);
  } else add('cpu', 'ok', null, null, pc.cpu);
  const g = pc.gpu, [gMin, gRec] = need.gpu || ['any', 'any'];
  const real = g && g.kind !== 'cpu';
  if (need.vk) add('vk', !g ? 'unknown' : !real || num(g.vulkan) < num(need.vk) ? 'no' : 'ok', need.vk, need.vk, g ? g.vulkan : null);
  const level = (want) => want === 'any' ? real : g.kind === 'dgpu' && g.vram >= 3.5 * GB;
  add('gpu', !g ? 'unknown' : level(gRec) ? 'ok' : level(gMin) ? 'low' : 'no', gMin, gRec, g ? g.name : null);
  if (need.os) { const n = Number(pc.os); add('os', Number.isNaN(n) ? 'unknown' : n >= Number(need.os) ? 'ok' : 'no', need.os, need.os, pc.os); }
  if (need.disk) add('disk', installed ? 'ok' : free === null ? 'unknown' : free >= need.disk ? 'ok' : 'no', need.disk, need.disk, free === null ? null : Math.round(free));
  const has = (s) => rows.some((r) => r.state === s);
  return { verdict: has('no') ? 'no' : has('low') ? 'low' : has('unknown') ? 'unknown' : 'ok', rows };
}
module.exports = { read, compare, diskFree };
