'use strict';
// One set of options in the launcher, translated to whatever each port really reads:
// command line arguments, environment variables, an .ini file or a JSON config.
const fs = require('fs');
const path = require('path');

const KINDS = {
  fullscreen: 'bool', vsync: 'bool', skipIntro: 'bool', smooth: 'bool', audio: 'bool',
  scale: ['1', '2', '3', '4', '6', '8'], msaa: ['0', '2', '4', '8'],
  width: 'int', height: 'int', volume: 'percent', playerName: 'text'
};

function keysOf(port) {
  const s = port.settings || {};
  return Object.keys(s.map || s.keys || {});
}

function schema(port) {
  return keysOf(port).map((key) => {
    const choices = port.settings.choices && port.settings.choices[key];
    const k = choices || KINDS[key];
    return Array.isArray(k) ? { key, type: 'choice', choices: k } : { key, type: k };
  });
}

// Rejects anything the schema does not describe, so values can be passed on safely.
function clean(port, values) {
  const out = {};
  for (const f of schema(port)) {
    const v = values[f.key];
    if (v === undefined || v === null || v === '') continue;
    if (f.type === 'bool') out[f.key] = v === true || v === 'true';
    else if (f.type === 'choice') { if (f.choices.includes(String(v))) out[f.key] = String(v); }
    else if (f.type === 'int') { const n = parseInt(v, 10); if (n >= 320 && n <= 16384) out[f.key] = String(n); }
    else if (f.type === 'percent') { const n = parseInt(v, 10); if (n >= 0 && n <= 100) out[f.key] = String(n); }
    else if (f.type === 'text') {
      const s = String(v).replace(/[\u0000-\u001f"]/g, '').replace(/^-+/, '').trim().slice(0, 23);
      if (s) out[f.key] = s;
    }
  }
  return out;
}

function launchParts(port, values) {
  const args = [], env = {};
  const s = port.settings;
  if (!s || !s.map) return { args, env };
  const v = clean(port, values);
  for (const [key, val] of Object.entries(v)) {
    let rule = s.map[key];
    if (typeof val === 'boolean') { rule = val ? rule.on : rule.off; if (!rule) continue; }
    if (s.type === 'args') args.push(...rule.map((x) => x.replace('{v}', val)));
    else for (const [n, x] of Object.entries(rule)) env[n] = x.replace('{v}', val);
  }
  return { args, env };
}

function setIni(text, section, key, value) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  let cur = '', last = -1, commented = -1;
  for (let i = 0; i < lines.length; i++) {
    const sec = lines[i].match(/^\s*\[(.+?)\]\s*$/);
    if (sec) { cur = sec[1]; if (cur === section) last = i; continue; }
    if (cur !== section) continue;
    if (lines[i].trim()) last = i;
    const m = lines[i].match(/^\s*(#?)\s*([A-Za-z0-9_]+)\s*=/);
    if (m && m[2] === key) {
      if (!m[1]) { lines[i] = `${key} = ${value}`; return lines.join(eol); }
      if (commented < 0) commented = i;
    }
  }
  if (commented >= 0) lines[commented] = `${key} = ${value}`;
  else if (last >= 0) lines.splice(last + 1, 0, `${key} = ${value}`);
  else lines.push(`[${section}]`, `${key} = ${value}`);
  return lines.join(eol);
}

function setDeep(obj, dotted, value) {
  const parts = dotted.split('.');
  let o = obj;
  for (const p of parts.slice(0, -1)) { if (typeof o[p] !== 'object' || o[p] === null) o[p] = {}; o = o[p]; }
  o[parts.at(-1)] = value;
}

// Writes file-based settings. Unknown keys in the port's own file are always kept.
function writeFiles(port, values, exeDir) {
  const s = port.settings;
  if (!s || !s.file || !exeDir) return false;
  const v = clean(port, values);
  if (!Object.keys(v).length) return false;
  const file = path.join(exeDir, s.file);
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    if (s.type === 'ini') return false; // the port ships its own ini; do not invent one
  }
  let next;
  if (s.type === 'ini') {
    next = text;
    for (const [key, val] of Object.entries(v)) {
      const [sec, name, on, off] = s.keys[key];
      next = setIni(next, sec, name, typeof val === 'boolean' ? (val ? on : off) : val);
    }
  } else {
    const json = text.trim() ? JSON.parse(text) : {};
    for (const [key, val] of Object.entries(v)) setDeep(json, s.keys[key], typeof val === 'boolean' ? val : Number(val));
    next = JSON.stringify(json, null, 4);
  }
  if (next === text) return false;
  if (text && !fs.existsSync(file + '.before-launcher')) fs.copyFileSync(file, file + '.before-launcher');
  fs.writeFileSync(file, next);
  return true;
}
module.exports = { schema, clean, launchParts, writeFiles, setIni };
