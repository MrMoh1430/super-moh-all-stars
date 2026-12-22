'use strict';
// Rich Presence and invites over the local Discord client's own IPC socket.
// Needs only the public Application ID, never a bot token or a client secret.
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');

function encode(op, data) {
  const body = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0); head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

function pipePaths(env = process.env) {
  const n = [...Array(10).keys()];
  if (process.platform === 'win32') return n.map((i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  const base = env.XDG_RUNTIME_DIR || env.TMPDIR || '/tmp';
  return ['', 'app/com.discordapp.Discord', 'snap.discord'].flatMap((d) => n.map((i) => path.join(base, d, `discord-ipc-${i}`)));
}

class Discord extends EventEmitter {
  constructor(paths) { super(); this.paths = paths; this.state = 'off'; this.user = null; this.buf = Buffer.alloc(0); this.want = null; this.gen = 0; }

  set(state) { if (this.state !== state) { this.state = state; this.emit('state', state); } }

  async connect(clientId) {
    this.close();
    if (!/^\d{17,20}$/.test(clientId || '')) { this.set('no_id'); return; }
    this.clientId = clientId;
    const gen = ++this.gen;
    this.set('connecting');
    for (const p of this.paths || pipePaths()) {
      const s = await new Promise((res) => { const c = net.createConnection(p); c.once('connect', () => res(c)); c.once('error', () => res(null)); });
      if (gen !== this.gen) { if (s) s.destroy(); return; }
      if (s) return this.attach(s);
    }
    this.set('not_running');
    this.retry();
  }

  retry() { clearTimeout(this.timer); this.timer = setTimeout(() => this.connect(this.clientId), 20000); if (this.timer.unref) this.timer.unref(); }

  attach(sock) {
    this.sock = sock; this.buf = Buffer.alloc(0);
    sock.on('data', (d) => this.read(d));
    sock.on('error', () => {});
    sock.on('close', () => { if (this.sock === sock) { this.sock = null; this.user = null; if (this.state !== 'bad_id') { this.set('not_running'); this.retry(); } } });
    sock.write(encode(0, { v: 1, client_id: this.clientId }));
  }

  read(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 8) {
      const op = this.buf.readInt32LE(0), len = this.buf.readInt32LE(4);
      if (len < 0 || len > 1 << 20) { this.sock.destroy(); return; }
      if (this.buf.length < 8 + len) return;
      let msg = null;
      try { msg = JSON.parse(this.buf.toString('utf8', 8, 8 + len)); } catch { /* ignore a bad frame */ }
      this.buf = this.buf.subarray(8 + len);
      if (op === 3) this.sock.write(encode(4, msg));
      else if (op === 2) { if (msg && msg.code === 4000) this.set('bad_id'); this.sock.destroy(); return; }
      else if (msg) this.handle(msg);
    }
  }

  handle(m) {
    if (m.evt === 'READY') {
      this.user = m.data && m.data.user;
      this.send('SUBSCRIBE', undefined, 'ACTIVITY_JOIN');
      this.set('ready');
      if (this.want) this.flush();
    } else if (m.evt === 'ACTIVITY_JOIN' && m.data && m.data.secret) this.emit('join', m.data.secret);
    else if (m.evt === 'ERROR') this.emit('problem', (m.data && m.data.message) || 'error');
  }

  send(cmd, args, evt) { if (this.sock) this.sock.write(encode(1, { cmd, args, evt, nonce: crypto.randomUUID() })); }
  flush() { this.send('SET_ACTIVITY', { pid: process.pid, activity: this.want || undefined }); }

  presence({ details, state, start, party, secret } = {}) {
    if (!details) this.want = null;
    else {
      const cut = (s) => String(s).slice(0, 128);
      this.want = { details: cut(details), instance: true };
      if (state) this.want.state = cut(state);
      if (start) this.want.timestamps = { start };
      if (party) this.want.party = { id: party.id, size: [party.size, party.max] };
      if (secret && party) this.want.secrets = { join: secret };
    }
    if (this.state === 'ready') this.flush();
  }

  close() { this.gen++; clearTimeout(this.timer); const s = this.sock; this.sock = null; this.user = null; if (s) s.destroy(); this.set('off'); }
}
module.exports = { Discord, encode, pipePaths };
