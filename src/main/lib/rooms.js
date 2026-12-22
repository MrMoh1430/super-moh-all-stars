'use strict';
// A room is "which port, which address". It travels as a short code: in a Discord join secret
// (delivered only to the friend who accepts) or pasted by hand.
const os = require('os');
const net = require('net');

const HOST_RE = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,62}[a-zA-Z0-9])?$/;

function validRoom(r) {
  if (!r || typeof r !== 'object') return null;
  const { p, h, o } = r;
  if (typeof p !== 'string' || !/^[a-z0-9]{2,24}$/.test(p)) return null;
  if (h !== undefined && !(typeof h === 'string' && (net.isIP(h) || HOST_RE.test(h)))) return null;
  if (o !== undefined && !(Number.isInteger(o) && o > 0 && o < 65536)) return null;
  return { p, h, o };
}

function encode(room) {
  const r = validRoom(room);
  if (!r) throw new Error('bad_room');
  return 'UAS1-' + Buffer.from(JSON.stringify(r)).toString('base64url');
}

function decode(code) {
  const m = String(code || '').trim().match(/^UAS1-([A-Za-z0-9_-]{8,120})$/);
  if (!m) throw new Error('bad_room');
  let r = null;
  try { r = validRoom(JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'))); } catch { /* handled below */ }
  if (!r) throw new Error('bad_room');
  return r;
}

const isTailscale = (ip) => { const [a, b] = ip.split('.').map(Number); return a === 100 && b >= 64 && b <= 127; };

function addresses(ifaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(ifaces)) for (const i of list || []) {
    if (i.internal || i.family !== 'IPv4' || i.address.startsWith('169.254.')) continue;
    const tail = isTailscale(i.address);
    if (!tail && /vethernet|virtualbox|vmware|docker|wsl/i.test(name)) continue;
    out.push({ ip: i.address, kind: tail ? 'tailscale' : 'lan' });
  }
  return out.sort((a, b) => (a.kind === 'tailscale' ? 0 : 1) - (b.kind === 'tailscale' ? 0 : 1));
}

function fill(part, v) {
  const sub = (s) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  return {
    args: (part.args || []).map(sub),
    env: Object.fromEntries(Object.entries(part.env || {}).map(([k, x]) => [k, sub(x)]).filter(([, x]) => x))
  };
}

// Turns a role into launch arguments for ports that can host/join from outside.
function launchParts(port, role, room, name) {
  const o = port.online;
  if (!o || o.type !== 'direct') return { args: [], env: {} };
  const host = room.h || '', prt = String(room.o || o.port);
  const v = { host, port: prt, hostport: `${net.isIPv6(host) ? `[${host}]` : host}:${prt}`, name: String(name || 'Player').replace(/[\u0000-\u001f"]/g, '').replace(/^-+/, '').slice(0, 23) || 'Player' };
  if (role === 'join' && !host) throw new Error('bad_room');
  const a = fill(o[role], v), b = fill(o.extra || {}, v);
  return { args: [...a.args, ...b.args], env: { ...a.env, ...b.env } };
}
module.exports = { encode, decode, addresses, launchParts, validRoom };
