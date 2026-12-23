'use strict';
// The Home menu over a running game. It lists only what this port can really do.
let O = null, page = 'resume', tune = null, modList = null, ach = null, asking = null, dirty = false;
const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ltr = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;
const btn = (act, label, cls = '', arg = '') => `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}">${esc(label)}</button>`;
const lum = (h) => { h = Scenes.full(h); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).reduce((a, x, i) => a + x * [0.299, 0.587, 0.114][i], 0); };
function toast(text) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; $('#toasts').append(d); setTimeout(() => d.remove(), 4500); }
async function call(name, ...a) { const r = await api[name](...a); if (r.ok) return r.value; const k = 'e_' + r.code; toast(TEXT[k] ? T(k, r.detail) : T('e_unexpected', r.code)); throw new Error(r.code); }

const cheatRows = () => (tune ? tune.rows.filter((r) => r.cheat) : []), rows = () => (tune ? tune.rows.filter((r) => !r.cheat && !r.advanced) : []);
function pages() {
  const h = O.port.has, k = O.keys;
  return ['resume', (k.save || k.load || (k.statesIn && k.menu) || k.pad || k.browser) && 'states', (rows().length || k.menu) && 'tune', (h.mods || k.mods) && 'mods', (cheatRows().length || k.cheats) && 'cheats', O.port.ra && 'ach'].filter(Boolean);
}
const NAME = { resume: 'ovResume', states: 'ovStates', tune: 'ovTune', mods: 'ovMods', cheats: 'ovCheats', ach: 'ovAch' };

function optRow(r) {
  const val = r.type === 'slider' ? (r.value === null ? T('unread') : String(Math.round(r.value * 100) / 100)) : r.value >= 0 ? P(r.choices[r.value]) : T('other');
  return `<button class="opt" data-step data-act="opt" data-arg="${esc(r.id)}" ${r.off ? 'disabled' : ''}><span class="grow">${esc(P(r.label))}</span><span class="val"><i data-by="-1"></i><b>${/^[\u0000-\u024f]*$/.test(val) ? ltr(val) : esc(val)}${r.type === 'slider' && r.value !== null ? `<u style="--p:${((r.value - r.min) / (r.max - r.min)) * 100}%"></u>` : ''}</b><i data-by="1"></i></span></button>`;
}
const PAGE = {
  resume() { const m = Math.floor((Date.now() - O.since) / 60000); return `<h2>${T(O.frozen ? 'ovPaused' : 'ovRunning')}</h2><p>${T('ovBack')}</p><p class="note">${m ? T('ovMinutes', ltr(m)) : ''}</p>`; },
  states() {
    const k = O.keys, pads = { back: 'View', lb: 'LB', rb: 'RB' }, name = (l) => ltr(l.map((x) => pads[x] || x).join(' + '));
    const slots = k.save && k.slots > 1 ? `<div class="slots">${[...Array(k.slots)].map((_, i) => `<div class="slot"><b>${T('ovSlot', ltr(i + 1))}</b><div class="row">${btn('do', T('ovSave'), 'main', 'save.' + (i + 1))}${btn('do', T('ovLoad'), '', 'load.' + (i + 1))}</div></div>`).join('')}</div>` : k.save ? `<div class="row">${btn('do', T('ovSaveOne'), 'main', 'save.1')}${btn('do', T('ovLoadOne'), '', 'load.1')}</div>` : '';
    return `<h2>${T('ovStates')}</h2><p class="note">${T('ovStateNote')}</p>${slots}${k.pad ? `<p>${T('ovPad', name(k.pad.save), name(k.pad.load))}</p>` : ''}<div class="row">${k.browser ? btn('do', T('ovRewind'), 'main', 'browser') : ''}${k.statesIn && k.menu && !k.save ? btn('do', T('ovStateMenu'), 'main', 'menu') : ''}</div>`;
  },
  tune: () => `<h2>${T('ovTune')}</h2>${rows().length ? `<p class="note">${T('waiting')}</p><div class="opts">${rows().map(optRow).join('')}</div>` : ''}${O.keys.menu ? `<div class="row">${btn('do', T('ovPortMenu'), rows().length ? '' : 'main', 'menu')}</div>` : ''}${apply()}`,
  mods() {
    const d = modList && modList.mods;
    return `<h2>${T('ovMods')}</h2>${d ? `${d.length ? `<p class="note">${T('waiting')}</p>` : `<p>${T('modsNone')}</p>`}${d.map((m) => `<div class="line"><div class="grow">${m.arabic ? T('arTitle') : ltr(m.name)}</div><button class="switch" role="switch" aria-checked="${m.on}" aria-label="${esc(m.arabic ? T('arTitle') : m.name)}" data-act="mod" data-arg="${esc(m.name)}"></button></div>`).join('')}` : ''}${O.keys.mods ? `<div class="row">${btn('do', T('ovModMenu'), 'main', 'mods')}</div>` : ''}${apply()}`;
  },
  cheats: () => `<h2>${T('ovCheats')}</h2>${cheatRows().length ? `<p class="note">${T('waiting')}</p><div class="opts">${cheatRows().map(optRow).join('')}</div>` : ''}${O.keys.cheats ? `<div class="row">${btn('do', T('ovCheatMenu'), 'main', 'cheats')}</div>` : ''}${apply()}`,
  ach() {
    if (!O.ra) return `<h2>${T('ovAch')}</h2><p>${T('raIn')}</p>`;
    if (!ach) return `<h2>${T('ovAch')}</h2><p class="note">...</p>`;
    return `<h2>${T('raCount', ltr(ach.filter((a) => a.done).length), ltr(ach.length))}</h2><p class="note">${T('raCasual')}</p><div class="achs">${ach.map((x) => `<div class="${x.done ? 'got' : ''}"><b>${ltr(x.title)}</b><i>${ltr(x.points)}</i><small dir="ltr">${esc(x.text)}</small></div>`).join('')}</div>`;
  }
};
const apply = () => (dirty || (tune && tune.waiting) ? `<div class="apply"><span>${T('ovReady')}</span>${btn('ask', T('ovApply'), 'main', 'restart')}</div>` : '');

function draw(focus) {
  const d = document.documentElement; LANG = O.prefs.lang; d.lang = LANG; d.dir = LANG === 'ar' ? 'rtl' : 'ltr'; d.dataset.theme = O.prefs.theme === 'day' ? 'night' : O.prefs.theme;
  document.body.classList.toggle('still', !O.prefs.motion);
  d.style.setProperty('--accent', Scenes.full(O.game.theme.accent)); d.style.setProperty('--on-accent', lum(O.game.theme.accent) > 140 ? '#1a1430' : '#ffffff');
  const cur = document.activeElement, was = cur && cur.dataset && [cur.dataset.act, cur.dataset.arg], y = $('#pane').scrollTop;
  $('#rail').innerHTML = `<h1>${esc(L(O.game.title))}</h1><p>${ltr(O.port.name)}</p>${pages().map((k) => `<button data-act="page" data-arg="${k}" ${k === 'resume' ? 'data-first' : ''} aria-current="${k === page}">${T(NAME[k])}</button>`).join('')}
  <div class="end">${asking ? `<p>${T('ovSure')}</p>${`<button data-act="do" data-arg="${asking}" data-sure>${T('ovYes')}، ${T(asking === 'quit' ? 'ovQuit' : 'ovRestart')}</button><button data-act="ask" data-arg="">${T('cancel')}</button>`}` : `<button data-act="ask" data-arg="restart">${T('ovRestart')}</button><button data-act="ask" data-arg="quit">${T('ovQuit')}</button>`}</div>`;
  $('#pane').innerHTML = `<div>${PAGE[page]()}</div>`; $('#pane').scrollTop = y;
  $('#hints').innerHTML = [['A', 'Enter', 'pick'], ['B', 'Esc', 'ovResume']].map(([p, k, t]) => `<span><i class="p"><kbd>${p}</kbd></i><i class="k"><kbd class="kb">${k}</kbd></i>${T(t)}</span>`).join('');
  const to = focus ? $(focus) : was && was[0] && $(`[data-act="${CSS.escape(was[0])}"][data-arg="${CSS.escape(was[1])}"]`);
  (to || $('#rail [data-first]')).focus({ preventScroll: true });
}
const inPane = () => $('#pane').contains(document.activeElement);
const refresh = async () => { const r = await api.portSettings(O.port.id); if (r.ok) tune = r.value; if (O.port.has.mods) { const m = await api.mods(O.port.id); if (m.ok) modList = m.value; } };
async function setOpt(id, by) {
  const r = tune.rows.find((x) => x.id === id); if (!r) return;
  let v; if (r.type === 'slider') { const n = (r.value === null ? r.min : r.value) + by * r.step * Math.max(1, Math.round((r.max - r.min) / r.step / 20)); v = Math.max(r.min, Math.min(r.max, Math.round(n / r.step) * r.step)); } else v = (Math.max(0, r.value) + by + r.choices.length) % r.choices.length;
  if (v === r.value) return;
  const x = await call('setSetting', O.port.id, id, v); dirty ||= x.waiting; await refresh(); draw();
}
const ACT = {
  page(k) { if (k === 'resume') return call('overlayDo', 'resume'); page = k; draw(); const f = $('#pane button:not([disabled])'); if (f) Nav.go(f); if (k === 'ach' && O.ra && !ach) api.raGame(O.port.id).then((r) => { ach = (r.ok && r.value) || []; if (page === 'ach') draw(); }); },
  do(a) { const [w, n] = a.split('.'); return call('overlayDo', w, n); },
  ask(w) { asking = w || null; draw(asking ? '[data-sure]' : '[data-act=ask]'); },
  opt: (id, el, e) => setOpt(id, e && e.target.dataset.by ? Number(e.target.dataset.by) : 1),
  async mod(name, el) { const x = await call('modToggle', O.port.id, name, el.getAttribute('aria-checked') !== 'true'); dirty ||= x.waiting; await refresh(); draw(); }
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const r = ACT[b.dataset.act](b.dataset.arg, b, e); if (r && r.catch) r.catch(() => {}); });
// Moving along the list shows each page, the way a console menu does.
Nav.start({
  scope: () => document, live: () => !!O && document.hasFocus(), step: (el, by) => setOpt(el.dataset.arg, by).catch(() => {}),
  focus(el) { if (el.dataset.act === 'page' && el.dataset.arg !== page) { page = el.dataset.arg; draw(); if (page === 'ach' && O.ra && !ach) ACT.page('ach'); } },
  b() { if (asking) return ACT.ask(''); if (inPane()) return Nav.go($(`#rail [data-arg=${page}]`)); call('overlayDo', 'resume'); }, home: () => call('overlayDo', 'resume'), start: () => call('overlayDo', 'resume')
});
api.on(async (name, data) => {
  if (name !== 'open' || !data.game) return;
  O = data; page = 'resume'; asking = null; dirty = false; ach = null; tune = null; modList = null;
  $('#shot').innerHTML = data.shot ? `<img alt="" src="${esc(data.shot)}">` : Scenes.draw(data.game.scene, data.game.theme);
  Nav.swallow(); await refresh(); draw('#rail [data-first]');
});
