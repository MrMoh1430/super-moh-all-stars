'use strict';
// One way of moving for every screen: the controller, the arrow keys and the Home menu all come through here.
// It looks at where things are on screen, so it works the same in Arabic and English.
const Nav = (() => {
  const SEL = 'button:not([disabled]), input:not([disabled]), select:not([disabled])';
  let scope = () => document, hooks = {}, held = {}, padSeen = false;
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden], [inert]') && el.tabIndex >= 0; };
  const all = () => [...scope().querySelectorAll(SEL)].filter(shown);

  function move(dir) {
    const cur = document.activeElement, list = all();
    if (!cur || !list.includes(cur)) { const first = scope().querySelector('[data-first]') || list[0]; if (first) go(first); return !!first; }
    if (cur.dataset.step !== undefined && (dir === 'left' || dir === 'right')) { hooks.step(cur, (dir === 'right') === (document.documentElement.dir === 'ltr') ? 1 : -1); return true; }
    const a = cur.getBoundingClientRect(), flat = dir === 'left' || dir === 'right';
    let best = null, score = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const ahead = { right: b.left - a.right, left: a.left - b.right, down: b.top - a.bottom, up: a.top - b.bottom }[dir];
      const past = { right: b.left + b.width / 2 - a.left - a.width / 2, left: a.left + a.width / 2 - b.left - b.width / 2, down: b.top + b.height / 2 - a.top - a.height / 2, up: a.top + a.height / 2 - b.top - b.height / 2 }[dir];
      if (past <= 1 || ahead < -Math.min(flat ? b.width : b.height, flat ? a.width : a.height) * 0.6) continue;
      // How far the two are from lining up: nothing while they share a row (or a column).
      const off = flat ? Math.max(0, b.top - a.bottom + 4, a.top - b.bottom + 4) : Math.max(0, b.left - a.right, a.left - b.right);
      if (flat && off > 0) continue;
      const s = Math.max(0, ahead) + off * 2.2 + (flat ? Math.abs(b.top - a.top) : Math.abs(b.left + b.width / 2 - a.left - a.width / 2)) * 0.12;
      if (s < score) { score = s; best = el; }
    }
    if (best) go(best);
    return !!best;
  }
  function go(el) { el.focus({ preventScroll: true, focusVisible: true }); el.scrollIntoView({ block: 'nearest', inline: el.dataset.center !== undefined ? 'center' : 'nearest', behavior: document.body.classList.contains('still') ? 'auto' : 'smooth' }); if (hooks.focus) hooks.focus(el); }

  function press(k) {
    if (['up', 'down', 'left', 'right'].includes(k)) return hooks.dir && hooks.dir(k) ? true : move(k);
    if (k === 'a') { const el = document.activeElement; if (el && el !== document.body && scope().contains(el)) el.click(); else move('down'); return; }
    if (hooks[k]) hooks[k]();
  }
  const MAP = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 9: 'start', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 16: 'home' };
  function poll() {
    if (hooks.live && !hooks.live()) { held = {}; return; }
    const now = {};
    for (const p of navigator.getGamepads()) {
      if (!p) continue;
      for (const [i, k] of Object.entries(MAP)) if (p.buttons[i] && p.buttons[i].pressed) now[k] = 1;
      const [x, y] = p.axes;
      if (Math.abs(x) > 0.6 && Math.abs(x) > Math.abs(y)) now[x > 0 ? 'right' : 'left'] = 1; if (Math.abs(y) > 0.6 && Math.abs(y) >= Math.abs(x)) now[y > 0 ? 'down' : 'up'] = 1;
    }
    const t = performance.now();
    for (const k in now) {
      const h = held[k];
      if (!h) { held[k] = { at: t, next: t + 380 }; if (!padSeen) { padSeen = true; document.body.classList.add('pad'); } press(k); }
      else if (t > h.next && /up|down|left|right/.test(k)) { h.next = t + 105; press(k); }
    }
    for (const k in held) if (!now[k]) delete held[k];
  }
  // A button still held from the screen before must be let go first.
  const swallow = () => { for (const p of navigator.getGamepads()) if (p) for (const [i, k] of Object.entries(MAP)) if (p.buttons[i] && p.buttons[i].pressed) held[k] = { at: 0, next: Infinity }; };
  document.addEventListener('keydown', (e) => {
    const el = e.target, typing = /INPUT|SELECT/.test(el.tagName) && el.type !== 'color';
    const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
    if (document.body.classList.contains('pad')) { document.body.classList.remove('pad'); padSeen = false; }
    if (k && !(typing && (el.tagName === 'SELECT' || k === 'left' || k === 'right'))) { e.preventDefault(); press(k); }
    else if (e.key === 'Escape') { e.preventDefault(); if (hooks.b) hooks.b(); }
    else if (!typing && hooks.key) hooks.key(e);
  });
  return { start(h) { hooks = h; scope = h.scope; setInterval(poll, 33); }, go, move, all, swallow, press };
})();
