'use strict';
// "Log in with Discord": OAuth2 with PKCE as a public client. No secret is stored in the app.
// Only the "identify" scope is asked for; the token is used once for the profile and then dropped.
const http = require('http');
const crypto = require('crypto');

const PORT = 53682;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;

function login({ clientId, open, fetcher = fetch, port = PORT, timeout = 180000, page }) {
  const verifier = crypto.randomBytes(48).toString('base64url');
  const state = crypto.randomBytes(16).toString('hex');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const redirect = `http://127.0.0.1:${port}/callback`;
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (fn, v) => { clearTimeout(timer); server.close(); server.closeAllConnections(); fn(v); };
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, redirect);
      if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
      if (u.searchParams.get('state') !== state) { res.writeHead(400).end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
      res.end(page || '<!doctype html><meta charset="utf-8"><p>OK</p>');
      const code = u.searchParams.get('code');
      if (!code) return finish(reject, new Error('login_denied'));
      try {
        const r = await fetcher('https://discord.com/api/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier }) });
        if (!r.ok) throw new Error('login_failed');
        const tok = await r.json();
        const me = await fetcher('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${tok.access_token}` } });
        if (!me.ok) throw new Error('login_failed');
        const p = await me.json();
        finish(resolve, { id: String(p.id), name: String(p.global_name || p.username), avatar: p.avatar ? String(p.avatar) : null });
      } catch (e) { finish(reject, e); }
    });
    server.on('error', () => { clearTimeout(timer); reject(new Error('login_port')); });
    server.listen(port, '127.0.0.1', () => {
      timer = setTimeout(() => finish(reject, new Error('login_timeout')), timeout);
      open('https://discord.com/oauth2/authorize?' + new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: 'identify', state, code_challenge: challenge, code_challenge_method: 'S256' }));
    });
  });
}
module.exports = { login, REDIRECT };
