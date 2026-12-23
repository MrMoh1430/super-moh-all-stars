'use strict';
let S = null, view = 'home', gameId = null, tab = 'about', advanced = false;
const prog = {}, news = {}, sizes = {};
let raRows = null, raBusy = false, raErr = null, raList = {}, roomForm = {}, tune = {}, modList = {}, lastBack = '', asked = null, after = null;
const artCache = new Map();
const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const game = () => S.games.find((g) => g.id === gameId) || S.games[0];
const portOf = (g, id) => g.ports.find((p) => p.id === (id || g.selected)) || g.ports[0];
const findPort = (id) => { for (const g of S.games) for (const p of g.ports) if (p.id === id) return { g, p }; };
const themeOf = (g) => { const t = { ...g.theme }; for (const k in t) if (g.look[k]) t[k] = g.look[k]; return t; };
function art(g) {
  if (g.look.cover) return `<img alt="" src="${esc(g.look.cover)}">`;
  const key = g.scene + JSON.stringify(themeOf(g));
  if (!artCache.has(key)) artCache.set(key, Scenes.draw(g.scene, themeOf(g)));
  return artCache.get(key);
}
const lum = (h) => { h = Scenes.full(h); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).reduce((a, x, i) => a + x * [0.299, 0.587, 0.114][i], 0); };
const btn = (act, label, cls = '', arg = '', more = '') => `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}" ${more}>${esc(label)}</button>`;
const sw = (act, on, label, arg = '') => `<button class="switch" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-act="${act}" data-arg="${esc(arg)}"></button>`;
const bytes = (n) => (n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
const ltr = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;
const line = (label, ctl, note) => `<div class="line"><div class="grow">${label}${note ? `<small>${note}</small>` : ''}</div>${ctl}</div>`;

function toast(text, ms = 4600) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; $('#toasts').append(d); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); setTimeout(() => d.remove(), ms); }
async function call(name, ...a) {
  const r = await api[name](...a);
  if (r.ok) return r.value;
  toast(T('e_' + r.code, r.detail) === 'e_' + r.code ? T('e_unexpected', r.code) : T('e_' + r.code, r.detail), r.detail ? 9000 : 4600);
  throw new Error(r.code);
}
const quiet = (p) => p.catch(() => {});

function chrome() {
  const d = document.documentElement; LANG = S.prefs.lang;
  d.lang = LANG; d.dir = LANG === 'ar' ? 'rtl' : 'ltr'; d.dataset.theme = S.prefs.theme;
  document.body.dataset.view = view; document.body.classList.toggle('still', !S.prefs.motion);
  const t = themeOf(game()); d.style.setProperty('--accent', Scenes.full(t.accent)); d.style.setProperty('--on-accent', lum(t.accent) > 140 ? '#1a1430' : '#ffffff');
  const u = S.discord.user, st = S.discord.state, on = view === 'game' ? 'home' : view;
  $('#bar').innerHTML = `<div class="brand"><bdi dir="ltr">Super Mario <b>Ultra</b> All-Stars</bdi></div><nav>${['home', 'together', 'trophies', 'options'].map((v) => `<button data-act="go" data-arg="${v}" ${v === on ? 'aria-current="page"' : ''}>${T(v)}</button>`).join('')}</nav>
  <button class="me" data-act="${u ? 'go' : S.prefs.discordId ? 'discordLogin' : 'go'}" data-arg="options" title="${esc(T('d_' + st))}">${u && u.avatar ? `<img alt="" src="https://cdn.discordapp.com/avatars/${esc(u.id)}/${esc(u.avatar)}.png?size=64">` : ''}<i class="dot ${st}"></i><span>${esc(u ? u.name : T('dIn'))}</span></button>
  <div class="win"><button tabindex="-1" data-act="win" data-arg="min" aria-label="${T('wmin')}"><svg viewBox="0 0 11 11"><path d="M0 5.5h11"/></svg></button><button tabindex="-1" data-act="win" data-arg="max" aria-label="${T('max')}"><svg viewBox="0 0 11 11"><path d="M.7.7h9.6v9.6H.7z"/></svg></button><button tabindex="-1" data-act="win" data-arg="close" aria-label="${T('close')}"><svg viewBox="0 0 11 11"><path d="m.5.5 10 10m0-10-10 10"/></svg></button></div>`;
  const key = gameId + JSON.stringify(themeOf(game())) + (game().look.cover || '').length;
  if (key !== lastBack) { lastBack = key; $('#backdrop').innerHTML = `<div>${art(game())}</div>`; }
  hints();
}

const glyph = (k) => `<kbd data-k="${k}">${{ A: 'A', B: 'B', LB: 'LB', RB: 'RB', S: '☰' }[k]}</kbd>`, key = (k) => `<kbd class="kb">${k}</kbd>`;
function hints() {
  const h = [[glyph('A'), key('Enter'), T(view === 'home' ? 'details' : 'pick')]];
  if (view !== 'home' || !$('#dialog').hidden) h.push([glyph('B'), key('Esc'), T('back')]);
  if (view !== 'game' || game().ports.length) h.push([glyph('LB') + glyph('RB'), key('Q') + key('E'), T('tabsHint')]);
  if (game().ports.length && (view === 'home' || view === 'game')) h.push([glyph('S'), key('P'), T('play')]);
  $('#hints').innerHTML = h.map(([p, k, t]) => `<span><i class="p">${p}</i><i class="k">${k}</i>${esc(t)}</span>`).join('');
}

/* ---- the Play button ---- */
function meterHtml(id) {
  const p = prog[id] || { step: 'look' }, part = p.step === 'prepare' ? p.part || 0 : p.step === 'unpack' ? 1 : p.total ? p.done / p.total : 0, pc = Math.round(part * 100);
  return `<div class="meter" data-meter="${esc(id)}" style="--p:${pc}%" role="progressbar" aria-valuenow="${pc}"><span>${T('p_' + p.step)} ${p.step === 'look' || p.step === 'unpack' ? '' : ltr(pc + '%')}</span><i></i><small>${p.step === 'prepare' ? ltr(p.text || '') : p.done ? ltr(bytes(p.done) + (p.total ? ' / ' + bytes(p.total) : '')) : ''}</small></div>`;
}
function playBtn(p) {
  if (p.busy) return meterHtml(p.homeId) + btn('cancelInstall', T('stop'), '', p.id);
  if (p.running) return btn('none', T('playing'), 'main big', '', 'disabled');
  return btn('play', T('st_' + p.stage), 'main big', p.id, 'data-first');
}
async function play(id, more = {}) {
  after = null;
  const r = await call('play', id, more);
  if (r && r.need) need(id, r);
}
function need(id, r) {
  const { g, p } = findPort(id), again = `data-then="${id}"`;
  if (view !== 'game' || gameId !== g.id) { gameId = g.id; view = 'game'; tab = 'about'; render(); }
  if (r.need === 'file') {
    const f = g.files[r.key], both = f.folder && (f.ext || []).length, slot = g.id + '.' + r.key;
    return dialog(`<h2>${T('nTitle_file')}</h2><p>${esc(L(f.label))}</p>${r.state && !r.state.ok ? `<p class="bad">${T('f_' + r.state.code, esc(r.state.detail))}</p>` : ''}<p class="note">${T('nFile')}</p><div class="row">${both ? btn('needFile', T('pickD'), 'main', slot + '.d', again) + btn('needFile', T('pickF'), '', slot + '.f', again) : btn('needFile', T(f.folder ? 'pickD' : 'pickF'), 'main', slot + (f.folder ? '.d' : '.f'), again)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
  }
  if (r.need === 'extra') { const x = p.extras.find((e) => e.id === r.id); return dialog(`<h2>${esc(P(x.label))}</h2><p class="note">${T('nExtra')}</p><div class="row">${btn('needExtra', T(x.folder ? 'pickD' : 'pickF'), 'main', x.id, again)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`); }
  if (r.need === 'helper') return dialog(`<h2>${T('nHelper')}</h2><p>${esc(p.helper ? L(p.helper.note) : L(p.own || p.why))}</p><p class="note">${T('nHelperWait')}</p><div class="row">${btn('runHelper', T('nHelperGo'), 'main', id)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
  if (r.need === 'locate' || r.need === 'setup') return dialog(`<h2>${T('nLocate')}</h2><p>${T(r.need === 'setup' ? 'nSetupText' : 'nLocateText')}</p>${p.warn ? `<p class="warn">${esc(L(p.warn))}</p>` : ''}<div class="row">${r.need === 'setup' ? btn('runHelper', T('runSetup'), 'main', id) : btn('repo', T('project'), 'main', id)}${btn('needExe', T('pickF'), '', id, again)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
  if (r.need === 'consent') return dialog(`<h2>${T('nConsent')}</h2><p>${T('nConsentText')}</p><div class="asks">${r.options.map((o) => `<label class="ask"><input type="checkbox" value="${esc(o.id)}" ${o.on ? 'checked' : ''} ${o.required ? 'disabled' : ''}><span><b>${ltr(o.label)}</b> <em>${T(o.required ? 'must' : 'opt')}</em>${o.note ? `<small dir="ltr">${esc(o.note)}</small>` : ''}</span>${o.license ? btn('license', T('license', o.license.name), 'small quiet', id + '|' + o.id, 'type="button"') : ''}</label>`).join('')}</div><div class="row">${btn('agree', T('nAgree'), 'main', id)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
}

/* ---- home ---- */
const stateOf = (g) => { const p = portOf(g); return !p ? 'none' : ({ ready: 'ready', file: 'file', cloud: 'cloud', install: 'get', prepare: 'build', helper: 'build', setup: 'build', locate: 'build', extra: 'file' })[p.stage]; };
const time = (p) => { const m = Math.round(((p && p.played) || 0) / 60); return m ? T('played', m >= 60 ? T('hours', (m / 60).toFixed(1)) : T('minutes', m)) : ''; };
function heroText(g) {
  const p = portOf(g);
  return `<p class="meta">${ltr(g.year)} · ${ltr(g.system)}${time(p) ? ' · ' + time(p) : ''}</p><h1>${esc(L(g.title))}</h1><p class="blurb">${esc(L(g.blurb))}</p>`;
}
function home() {
  const g = game();
  return `<section class="home"><div class="hero" id="hero">${heroText(g)}</div>
  <div class="reel" role="listbox" aria-label="${T('home')}">${S.games.map((x) => `<button class="card3" role="option" data-act="open" data-arg="${x.id}" data-center ${x.id === g.id ? 'data-first aria-selected="true"' : 'aria-selected="false"'}><i class="yr">${ltr(x.year)}</i><span class="pic">${art(x).replace('viewBox="0 0 1600 900"', 'viewBox="740 0 720 900"')}<b>${esc(L(x.short || x.title))}</b><em class="s-${stateOf(x)}">${T('c_' + stateOf(x))}</em></span></button>`).join('')}</div></section>`;
}
function choose(id) {
  if (id === gameId) return;
  gameId = id; chrome();
  const h = $('#hero'); h.innerHTML = heroText(game()); h.style.animation = 'none'; void h.offsetWidth; h.style.animation = '';
  for (const c of document.querySelectorAll('.card3')) { const on = c.dataset.arg === id; c.setAttribute('aria-selected', on); c.toggleAttribute('data-first', on); }
}

/* ---- one game ---- */
const TABS = (g) => { const p = portOf(g); return ['about', 'tune', 'mods', ...(p.has.ra ? ['ach'] : []), 'files', 'look']; };
function chips(p, g) {
  const h = p.has, on = { direct: 'on_direct', lan: 'on_lan', ingame: 'on_ingame' }[h.online];
  const list = [h.arabic && 'x_arabic', h.arabicUi && 'x_arUi', on, h.states && 'x_states', h.rewind && 'x_rewind', h.cheats && 'x_cheats', h.mods && 'x_mods', h.ra && 'x_ra', h.own && 'x_own', h.online === 'local' && 'x_couch'].filter(Boolean);
  return list.length ? `<ul class="chips">${list.map((k) => `<li>${T(k)}</li>`).join('')}</ul>` : `<p class="note">${T('noExtras')}</p>`;
}
function page() {
  const g = game(), p = portOf(g);
  if (!p) { const o = g.instead && S.games.find((x) => x.id === g.instead); return `<section class="game"><div class="top"><div class="hero">${heroText(g)}<p class="none">${T('noPort')}</p>${o ? `<div class="cta">${btn('open', T('instead', L(o.title)), 'main', o.id, 'data-first')}</div>` : ''}</div></div></section>`; }
  if (!TABS(g).includes(tab)) tab = 'about';
  const who = g.players === 2 ? T('players2') : g.players > 1 ? T('players', ltr(g.players)) : T('players1');
  return `<section class="game"><div class="top"><div class="hero">${heroText(g).replace('</p><h1>', ` · ${who}</p><h1>`)}<div class="cta">${playBtn(p)}${under(g, p)}</div></div></div>
  <div class="tabs" role="tablist">${TABS(g).map((k) => `<button role="tab" data-act="tab" data-arg="${k}" aria-selected="${k === tab}">${T('t_' + k)}</button>`).join('')}</div>
  <div class="body" id="body">${{ about, tune: tuneTab, mods: modsTab, files: filesTab, ach: achTab, look: lookTab }[tab](g, p)}</div></section>`;
}
function under(g, p) {
  const f = p.fileState;
  const file = f && f.ok ? `<span class="good">${T(f.code === 'verified' ? 'fileOk' : 'fileSet')}</span>` : f ? `<span class="bad">${T('f_' + f.code, esc(f.detail))}</span>` : p.stage === 'file' ? `${T('fileNo')}: ${esc(L(g.files[p.file].label))}` : p.stage === 'cloud' ? `${T('c_cloud')} · ${ltr(bytes(p.cloudSize))}` : '';
  return p.busy ? '' : `<p class="note state">${file}${p.shelved ? ' ' + T('shelved') : ''}</p>`;
}
const WORDS = {
  ram: (v) => T('gb', ltr(v)), disk: (v) => T('gb', ltr(v)), vk: (v) => ltr(v), os: (v) => T('winN', ltr(v)), cpu: (v) => T('c_' + (v || 'any')), gpu: (v) => T('g_' + v)
};
function specs(p) {
  const c = p.check; if (!c) return `<div class="specs"><h2>${T('v_wait')}</h2></div>`;
  const have = (r) => (r.have === null || r.have === undefined || r.have === '' ? T('unread') : ['cpu', 'gpu'].includes(r.key) ? ltr(r.have) : r.key === 'os' && !/^\d/.test(r.have) ? ltr(r.have) : WORDS[r.key](r.have));
  return `<div class="specs v-${c.verdict}"><h2><i class="mark" aria-hidden="true"></i>${T('v_' + c.verdict)}</h2><table><thead><tr><th></th><th>${T('min')}</th><th>${T('rec')}</th><th>${T('yours')}</th></tr></thead><tbody>${c.rows.map((r) => `<tr class="r-${r.state}"><th>${T('r_' + r.key)}</th><td>${WORDS[r.key](r.min)}</td><td>${WORDS[r.key](r.rec)}${r.est ? ` <small>${T('est')}</small>` : ''}</td><td>${have(r)}</td></tr>`).join('')}</tbody></table><p class="note">${T('v_sure')}${c.rows.some((r) => r.est) ? ' ' + T('estNote') : ''}</p></div>`;
}
const pick = (g, p) => (g.ports.length > 1 ? `<h2>${T('version')}</h2><div class="picker" role="group" aria-label="${T('version')}">${g.ports.map((x) => `<button class="port" data-act="use" data-arg="${x.id}" aria-pressed="${x.id === p.id}"><strong>${ltr(x.name)}</strong><small>${esc(L(x.why))}</small></button>`).join('')}</div>` : `<h2>${T('version')}</h2><p><strong>${ltr(p.name)}</strong><br>${esc(L(p.why))}</p>`);
function about(g, p) {
  return `<div class="two"><div>${pick(g, p)}<h2>${T('has')}</h2>${chips(p, g)}${p.own ? `<p class="note">${esc(L(p.own))}</p>` : ''}${p.warn ? `<p class="warn">${esc(L(p.warn))}</p>` : ''}</div>${specs(p)}</div>`;
}

function optRow(r) {
  const val = r.type === 'slider' ? (r.value === null ? T('unread') : String(Math.round(r.value * 100) / 100)) : r.value >= 0 ? P(r.choices[r.value]) : T('other');
  const bar = r.type === 'slider' && r.value !== null ? `<u style="--p:${((r.value - r.min) / (r.max - r.min)) * 100}%"></u>` : '';
  return `<button class="opt" data-step data-act="opt" data-arg="${esc(r.id)}" ${r.off ? 'disabled' : ''}><span class="grow">${esc(P(r.label))}${r.waiting ? `<small>${T('waiting')}</small>` : ''}</span><span class="val"><i data-by="-1" aria-hidden="true"></i><b>${/^[\u0000-\u024f]*$/.test(val) ? ltr(val) : esc(val)}${bar}</b><i data-by="1" aria-hidden="true"></i></span></button>`;
}
function optList(rows, groups) {
  const names = Object.fromEntries((groups || []).map((x) => [x.id, x.label])); let last = null, out = '';
  for (const r of rows) { if (r.group && r.group !== last) { last = r.group; out += `<h3>${esc(P(names[r.group] || r.group))}</h3>`; } out += optRow(r); }
  return out;
}
function tuneTab(g, p) {
  const d = tune[p.id]; if (!d) return '';
  const main = d.rows.filter((r) => !r.cheat && !r.advanced), adv = d.rows.filter((r) => r.advanced && !r.cheat), cheat = d.rows.filter((r) => r.cheat);
  if (!d.rows.length) return `<p>${d.later ? T('needPortFirst') : d.menu ? T('menuKey', ltr(d.menu)) : T('noTune')}</p>`;
  const lead = d.installed ? T('tuneNote') : T('needPortFirst');
  return `<p class="note">${lead}</p><div class="opts ${d.installed ? '' : 'dim'}">${optList(main, d.groups)}${cheat.length ? `<h3>${T('cheats')}</h3>${optList(cheat.map((r) => ({ ...r, group: null })))}` : ''}${adv.length ? `${btn('advanced', T('advanced'), 'quiet', '', `aria-expanded="${advanced}"`)}${advanced ? optList(adv, d.groups) : ''}` : ''}</div>`;
}
function arabicBox(p) {
  const a = p.ar;
  if (!a) return p.arNote ? `<h2>${T('arTitle')}</h2><p>${T('arOnlyNote', esc(L(p.arNote.by)))}</p>${btn('arPage', T('arPage'), 'small quiet', p.id)}` : `<h2>${T('arTitle')}</h2><p>${T(p.has.arabicUi ? 'x_arUi' : 'arNone')}</p>`;
  return `<h2>${T('arTitle')}</h2>${line(T('arBy', esc(L(a.by))), sw('arabic', p.arabicOn, T('arTitle'), p.id), esc(L(a.scope)))}<p class="note">${T(LANG === 'ar' ? 'arOn' : 'arOffLang')} ${a.made ? T('arMade', ltr(a.made)) : T('arMade0')}</p>${btn('arPage', T('arPage'), 'small quiet', p.id)}`;
}
function modsTab(g, p) {
  const d = modList[p.id], right = arabicBox(p);
  let left = `<h2>${T('mods')}</h2>`;
  if (!p.has.mods) left += `<p>${p.keys && p.keys.mods ? T('modsIn', ltr(p.name), ltr(p.keys.mods)) : T('modsNo')}</p>`;
  else if (!p.installed || !d || !d.dir) left += `<p>${T('needPortFirst')}</p>`;
  else left += `${d.mods.filter((m) => !m.arabic).map((m) => line(ltr(m.name), sw('mod', m.on, m.name, m.name))).join('')}<div class="drop" id="drop">${T(d.mods.length ? 'modsMore' : 'modsNone')}</div><div class="row">${p.mods.accept ? btn('modAdd', T('addFile'), 'main', 'file') : ''}${p.mods.folders ? btn('modAdd', T('addFolder'), p.mods.accept ? '' : 'main', 'folder') : ''}${btn('modFolder', T('folder'), 'quiet', p.id)}</div><p class="note">${T('modsHint')}</p>`;
  return `<div class="two"><div>${left}</div><div>${right}</div></div>`;
}
function filesTab(g, p) {
  const n = news[p.id], f = p.fileState, slot = g.id + '.' + p.file, r = g.files[p.file], both = r.folder && (r.ext || []).length;
  const file = `<h2>${T('gamefile')}</h2><p>${esc(L(r.label))}</p><p>${f ? `${ltr(f.name)} <span class="${f.ok ? 'good' : 'bad'}">${T('f_' + f.code, esc(f.detail))}</span>` : T('none')}</p><div class="row">${both ? btn('pickFile', T('pickD'), f ? '' : 'main', slot + '.d') + btn('pickFile', T('pickF'), '', slot + '.f') : btn('pickFile', T(f ? 'change' : r.folder ? 'pickD' : 'pickF'), f ? '' : 'main', slot + (r.folder ? '.d' : '.f'))}${f ? btn('showFile', T('show'), 'quiet', slot) + btn('clearFile', T('forget'), 'quiet', slot) : ''}</div>${p.extras.map((x) => line(esc(P(x.label)), btn('pickExtra', T(x.name ? 'change' : 'choose'), 'small', x.id), x.name ? ltr(x.name) : T(x.required ? 'must' : 'opt'))).join('')}<p class="note">${T('fileWhy')}</p>`;
  const ver = `<h2>${ltr(p.name)}</h2><p><span class="tag">${T('method_' + p.method)}</span><span class="tag">${T('st_' + p.status)}</span></p><p class="note ${p.installed ? 'good' : ''}">${p.installed ? (p.tag ? T('installedTag', ltr(p.tag)) : T('linked')) : T('notInstalled')}</p>
    <div class="row">${['source', 'link'].includes(p.install) || p.busy ? '' : (n && n.tag !== p.tag && p.installed ? btn('install', T('updateTo', n.tag), 'main', p.id) : p.tag && p.installed ? btn('checkUpdate', T('update'), '', p.id) : '') + btn('assets', T('otherRelease'), 'quiet', p.id)}${btn('pickExe', T(p.installed ? 'relink' : 'linkHave'), 'quiet', p.id)}${p.installed ? btn('folder', T('openPort'), 'quiet', p.id) + btn('unlink', T('unlink'), 'quiet', p.id) : ''}${btn('repo', T('project'), 'quiet', p.id)}</div>
    ${p.installed || p.cached ? `<div class="line"><div class="grow">${T('free')}<small>${T('shelvedWhy')}</small></div>${btn('freeAsk', T('free'), '', p.id)}</div>` : ''}`;
  return `<div class="two"><div>${ver}</div><div>${file}</div></div>`;
}
function achTab(g, p) {
  if (!S.ra) return `<p>${T('raIn')}</p>${btn('go', T('trophies'), 'main', 'trophies')}`;
  const d = raList[p.id]; if (!d) return '<p class="note">...</p>';
  const got = d.filter((x) => x.done).length;
  return `<div class="row apart"><h2>${T('raCount', ltr(got), ltr(d.length))}</h2></div><p class="note">${T('raCasual')}</p><div class="achs">${d.map((x) => `<div class="${x.done ? 'got' : ''}"><b>${ltr(x.title)}</b><i>${ltr(x.points)}</i><small dir="ltr">${esc(x.text)}</small></div>`).join('')}</div>`;
}
function lookTab(g) {
  const t = themeOf(g);
  return `<div class="two"><div>${['a', 'b', 'ground', 'accent'].map((k) => `<div class="line"><label class="grow" for="c-${k}">${T('c_' + k)}</label><input type="color" id="c-${k}" data-color="${k}" value="${Scenes.full(t[k])}"></div>`).join('')}</div><div><div class="preview">${art(g)}</div>${line(T('cover'), (g.look.cover ? btn('coverNo', T('coverNo'), 'small quiet') : '') + btn('cover', T('coverPick'), 'small'))}<div class="row">${btn('lookReset', T('reset'), 'quiet')}</div></div></div>`;
}
async function loadTab() {
  const p = portOf(game()); if (view !== 'game' || !p) return;
  if (tab === 'tune') { const r = await api.portSettings(p.id); if (r.ok) tune[p.id] = r.value; }
  if (tab === 'mods' && p.has.mods && p.installed) { const r = await api.mods(p.id); if (r.ok) modList[p.id] = r.value; }
  if (tab === 'ach' && S.ra && !raList[p.id]) { const r = await api.raGame(p.id); raList[p.id] = (r.ok && r.value) || []; if (!r.ok) toast(T('e_' + r.code)); }
  if (view === 'game' && portOf(game()) === p) render(true);
}

const onlinePorts = () => S.games.flatMap((g) => g.ports.filter((p) => ['direct', 'lan', 'ingame'].includes(p.online.type)).map((p) => ({ g, p })));
function together() {
  const list = onlinePorts(), cur = findPort(roomForm.port) || list.find((x) => x.p.stage === 'ready') || list[0], o = cur.p.online, direct = o.type === 'direct';
  const addr = roomForm.info ? roomForm.info.addresses : [];
  const host = S.room ? `<h2>${T('roomOpen')}</h2><p>${esc(L(findPort(S.room.port).g.title))} · ${ltr(findPort(S.room.port).p.name)}</p><p class="note">${T('code')}</p><div class="codebox">${esc(S.room.code)}</div><div class="row">${btn('copy', T('copy'), 'main', S.room.code)}${btn('roomClose', T('roomClose'))}</div><p class="note" style="margin-top:14px">${S.discord.state === 'ready' ? T('roomDiscord') : T('d_' + S.discord.state)}</p>${findPort(S.room.port).p.online.how ? `<p style="margin-top:10px">${esc(L(findPort(S.room.port).p.online.how))}</p>` : ''}`
    : `<h2>${T('host')}</h2><div class="field"><label for="rp">${T('which')}</label><select id="rp">${list.map(({ g, p }) => `<option value="${p.id}" ${p.id === cur.p.id ? 'selected' : ''}>${esc(L(g.title))} (${esc(p.name)})</option>`).join('')}</select></div>
    ${direct ? `<div class="field"><label for="ra">${T('address')}</label><select id="ra">${addr.map((a) => `<option value="${a.ip}" ${roomForm.addr === a.ip ? 'selected' : ''}>${T(a.kind === 'tailscale' ? 'addrTail' : 'addrLan')}: ${a.ip}</option>`).join('')}<option value="" ${roomForm.addr === '' || !addr.length ? 'selected' : ''}>${T('addrOther')}</option></select>${roomForm.addr === '' || !addr.length ? `<input type="text" class="ltr" id="ro" maxlength="64" placeholder="example.ddns.net" value="${esc(roomForm.other || '')}" aria-label="${T('addrOther')}">` : ''}</div>` : `<p style="margin-bottom:16px">${esc(L(o.how))}</p>`}
    ${cur.p.stage === 'ready' ? btn('roomHost', T('hostGo'), 'main', cur.p.id) : `<p class="note" style="margin-bottom:10px">${T('needHost', ltr(cur.p.name))}</p>${btn('openGame', T('manage'), 'main', cur.g.id + '.' + cur.p.id)}`}`;
  return `<section class="page"><div><h1>${T('together')}</h1><p class="lead">${T('togetherLead')}</p><div class="cols"><div class="card">${host}</div><div class="card"><h2>${T('join')}</h2><div class="field"><label for="jc">${T('paste')}</label><input type="text" class="ltr" id="jc" placeholder="UAS1-..." maxlength="130" autocomplete="off" spellcheck="false" value="${esc(roomForm.code || '')}"></div>${btn('roomCheck', T('check'), 'main')}<p class="note" style="margin:22px 0 10px">${T('netHelp')}</p>${btn('tailscale', T('getTail'), 'small quiet')}</div></div></div></section>`;
}

function trophies() {
  const ports = S.games.flatMap((g) => g.ports.filter((p) => p.ra).map((p) => ({ g, p })));
  const left = !S.ra ? `<h2>RetroAchievements</h2><form data-form="ra"><div class="field"><label for="ru">${T('raUser')}</label><input type="text" id="ru" class="ltr" maxlength="20" autocomplete="off" spellcheck="false"></div><div class="field"><label for="rk">${T('raKey')}</label><input type="password" id="rk" class="ltr" maxlength="64" autocomplete="off"></div><div class="row"><button class="btn main" ${raBusy ? 'disabled' : ''}>${T('raGo')}</button>${btn('raKey', T('raWhere'), 'quiet', '', 'type="button"')}</div></form><p class="note" style="margin-top:14px">${T('raKeep')}</p>`
    : `<div class="row apart"><h2>${ltr(S.ra.user)}</h2><div class="row">${btn('raRefresh', T('refresh'), 'small', '', raBusy ? 'disabled' : '')}${btn('raForget', T('raOut'), 'small quiet')}</div></div>${raErr ? `<p class="bad">${T('e_' + raErr)}</p>` : raRows === null ? '<p class="note">...</p>' : raRows.length ? raRows.map((r) => `<div class="line"><button class="grow" style="text-align:start" data-act="raGame" data-arg="${r.id}">${ltr(r.title)}<small>${esc(r.system)}</small><div class="bar" style="--p:${r.total ? (r.earned / r.total) * 100 : 0}%"></div></button>${ltr(r.earned + ' / ' + r.total)}</div>`).join('') : `<p>${T('raNone')}</p>`}`;
  return `<section class="page"><div><h1>${T('trophies')}</h1><p class="lead">${T('raLead')}</p><div class="cols"><div class="card">${left}</div><div class="card"><h2>${T('raPorts')}</h2>${ports.map(({ g, p }) => `<div class="line"><div class="grow">${esc(L(g.title))}<small>${ltr(p.name)}</small></div>${btn('openGame', T('choose'), 'small', g.id + '.' + p.id)}</div>`).join('')}<p class="note" style="margin-top:12px">${T('raRule')}</p></div></div></div></section>`;
}

function options() {
  const P_ = S.prefs, seg = (act, list, cur) => `<div class="seg">${list.map(([v, l]) => `<button data-act="${act}" data-arg="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  const pref = (label, k, note) => line(T(label), sw('pref', P_[k] !== false && (k !== 'full' || P_[k]), T(label), k), note), C = S.cloud;
  const cloudMeter = prog['@cloud'] && prog['@cloud'].live ? meterHtml('@cloud') + btn('cloudStop', T('stop'), 'small') : '';
  const cloudCard = S.edition === 'public' ? '' : `<div class="card"><h2>${T('sCloud')}</h2><p>${T(S.edition === 'private' ? 'cloudMake' : 'cloudLead')}</p>${C ? `<div class="codebox">${esc(C.at)}</div><p class="note">${C.count ? T('cloudHas', ltr(C.count)) : T('cloudEmpty')}</p>` : ''}<div class="row">${cloudMeter || `${btn('cloudPick', T('cloudFolder'), C ? '' : 'main')}${S.edition === 'private' && C && C.type === 'folder' ? btn('cloudPush', T('cloudGo'), 'main') : ''}${C ? btn('cloudRefresh', T('refresh'), 'quiet') + btn('cloudForget', T('cloudOff'), 'quiet') : ''}`}</div>
  ${S.edition === 'cloud' && !(C && C.type === 'folder') ? `<form data-form="dav" class="dav"><div class="field"><label for="du">${T('cloudUrl')}</label><input type="text" class="ltr" id="du" value="${esc(C ? C.at : '')}" placeholder="https://" spellcheck="false"></div><div class="row"><div class="field grow"><label for="dn">${T('cloudUser')}</label><input type="text" class="ltr" id="dn" value="${esc(C ? C.user : '')}" autocomplete="off"></div><div class="field grow"><label for="dp">${T('cloudPass')}</label><input type="password" class="ltr" id="dp" autocomplete="off"></div></div><button class="btn">${T('connect')}</button></form>` : ''}</div>`;
  const all = S.edition === 'public' ? '' : `<div class="card"><h2>${T('allGo')}</h2><p>${T('allLead')}</p>${S.bulk ? `<p class="note">${T('allNow', ltr(S.bulk.done + 1), ltr(S.bulk.total))}: ${esc(L((findPort(S.bulk.now) || { g: game() }).g.title))}</p>${S.bulk.now ? meterHtml((findPort(S.bulk.now) || { p: {} }).p.homeId) : ''}${btn('cancelInstall', T('stop'), 'small', S.bulk.now || S.games[0].ports[0].id)}` : btn('prepareAll', T('allGo'), 'main')}</div>`;
  const vault = S.edition === 'private' ? `<div class="card"><h2>${T('sVault')}</h2><p>${T('vaultLead')}</p><div class="row">${btn('vaultScan', T('vaultScan'), 'main')}${btn('vaultOpen', T('folder'), 'quiet')}</div></div>` : '';
  return `<section class="page"><div><h1>${T('options')}</h1><div class="cols"><div>
  <div class="card">${line(T('sLang'), seg('lang', [['ar', 'عربي'], ['en', 'English']], P_.lang))}${pref('sArabic', 'arabic')}${line(T('sTheme'), seg('theme', ['night', 'day', 'sunset', 'oled'].map((t) => [t, T('th_' + t)]), P_.theme))}${pref('sFull', 'full')}${pref('sMotion', 'motion')}${pref('sMin', 'minimize')}
  <form class="line" data-form="name"><label class="grow" for="pn">${T('sName')}</label><input type="text" id="pn" maxlength="23" value="${esc(P_.playerName)}" placeholder="${esc(S.discord.user ? S.discord.user.name : 'Player')}" style="width:190px"><button class="btn small">${T('save')}</button></form></div>
  ${all}${vault}${cloudCard}</div>
  <div><div class="card"><h2>${T('sHome')}</h2>${pref('sPause', 'pauseGame', T('sPauseN'))}${pref('sCombo', 'combo', T('sComboN', ltr(S.shortcut.replace('Control', 'Ctrl'))))}<p class="note">${T('sGameBar')}</p></div>
  <div class="card"><h2>${T('sDiscord')}</h2><p class="row"><i class="dot ${S.discord.state}"></i>${T('d_' + S.discord.state)}</p><p class="note">${T('sSteps')}</p><div class="codebox">${esc(S.redirect)}</div><div class="row">${btn('copy', T('copy').split(' ')[0], 'small', S.redirect)}${btn('discordDev', T('openDev'), 'small quiet')}</div>
  <form data-form="discord" class="field"><label for="di">${T('sId')}</label><div class="row"><input type="text" id="di" class="ltr grow" inputmode="numeric" maxlength="20" value="${esc(P_.discordId)}"><button class="btn">${T('save')}</button></div></form>${pref('sPres', 'presence')}<div class="line"><div class="grow">${S.discord.user ? esc(S.discord.user.name) : ''}</div>${S.discord.user ? btn('discordLogout', T('dOut'), 'small quiet') : btn('discordLogin', T('dIn'), 'main', '', P_.discordId ? '' : 'disabled')}</div></div></div></div>
  <p class="note about">${T({ private: 'edPrivate', cloud: 'edCloud', public: 'edPublic' }[S.edition])} ${ltr(S.version)}. ${T('about', ltr(S.verified))}</p></div></section>`;
}

const PAGES = { home, game: page, together, trophies, options };
function render(keep) {
  chrome();
  const v = $('#view'), reel = $('.reel'), rx = reel && reel.scrollLeft, pg = $('.page, .game'), py = pg && pg.scrollTop, act = document.activeElement, fid = act && act.id, fa = act && act.dataset && act.dataset.act, fg = act && act.dataset && act.dataset.arg, had = v.contains(act);
  const typed = [...v.querySelectorAll('input[id]:not([type=color])')].map((i) => [i.id, i.value]);
  v.innerHTML = PAGES[view]();
  if (keep) {
    for (const [id, val] of typed) { const i = document.getElementById(id); if (i && val) i.value = val; }
    if ($('.reel') && rx !== undefined) $('.reel').scrollLeft = rx; if ($('.page, .game') && py) $('.page, .game').scrollTop = py;
    const h = $('.hero'); if (h) h.style.animation = 'none';
  } else if (view === 'home') { const c = $('.card3[data-first]'); if (c) c.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  if (!$('#dialog').hidden) return;
  const back = keep && had && (fid ? document.getElementById(fid) : fa && v.querySelector(`[data-act="${CSS.escape(fa)}"][data-arg="${CSS.escape(fg)}"]:not([disabled])`));
  const first = back || (!keep || had ? v.querySelector('[data-first]') : null);
  if (first) first.focus({ preventScroll: true });
}

let returnTo = null;
function dialog(html) { const d = $('#dialog'); if (d.hidden) { const a = document.activeElement; returnTo = a && a.dataset ? [a.dataset.act, a.dataset.arg] : null; } d.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; d.hidden = false; const b = $('.main', d) || $('button', d); if (b) b.focus(); hints(); }
function closeDialog() { $('#dialog').hidden = true; const b = returnTo && $(`#view [data-act="${CSS.escape(returnTo[0] || '')}"][data-arg="${CSS.escape(returnTo[1] || '')}"]`) || $('#view [data-first]'); if (b) b.focus({ preventScroll: true }); hints(); }
async function askJoin(code) {
  const r = await call('roomRead', code), { g, p } = findPort(r.port);
  if (!r.installed) return dialog(`<h2>${esc(L(g.title))}</h2><p>${T('needPort', ltr(p.name))}</p><div class="row">${btn('openGame', T('manage'), 'main', g.id + '.' + p.id)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
  dialog(`<h2>${T('joinAsk', esc(L(g.title)))}</h2>${r.type === 'direct' ? `<p>${T('joinAt', ltr(r.host))}</p>` : `<p>${T('joinSteps')}</p><p>${esc(L(p.online.how))}</p>`}<div class="row">${btn('roomJoin', T('joinGo'), 'main', code)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
}
async function loadRa() { raBusy = true; raErr = null; const r = await api.raLoad(); raBusy = false; if (r.ok) raRows = r.value; else { raErr = TEXT['e_' + r.code] ? r.code : 'ra_down'; } if (view === 'trophies') render(true); }
async function setOpt(id, by) {
  const p = portOf(game()), r = tune[p.id].rows.find((x) => x.id === id); if (!r) return;
  let v; if (r.type === 'slider') { const n = (r.value === null ? r.min : r.value) + by * r.step * Math.max(1, Math.round((r.max - r.min) / r.step / 20)); v = Math.max(r.min, Math.min(r.max, Math.round(n / r.step) * r.step)); } else v = (Math.max(0, r.value) + by + r.choices.length) % r.choices.length;
  if (v === r.value) return;
  await call('setSetting', p.id, id, v); await loadTab();
}
async function pickSlot(a) { const [g, k, d] = a.split('.'); const r = await call('pickFile', g, k, d === 'd'); if (r && !r.ok) toast(T('f_' + r.code, r.detail), 7000); return !!(r && r.ok); }

const ACT = {
  none() {}, win: (a) => api.window(a),
  go(v) { view = v; $('#dialog').hidden = true; render(); if (v !== 'home') Nav.go($('#view button, #view input') || $('nav [aria-current]')); if (v === 'together') { api.roomInfo().then((r) => { if (r.ok) { roomForm.info = r.value; if (view === 'together') render(true); } }); } if (v === 'trophies' && S.ra && raRows === null && !raBusy) loadRa(); },
  open(id) { gameId = id; view = 'game'; tab = 'about'; advanced = false; render(); $('.game').scrollTop = 0; },
  tab(t) { tab = t; render(true); const b = $(`[role=tab][data-arg=${t}]`); if (b) b.focus({ preventScroll: true }); return loadTab(); },
  use: (id) => call('gameLook', game().id, { port: id }), play: (id) => play(id), dialogClose: closeDialog,
  opt: (id, el, e) => setOpt(id, e && e.target.dataset.by ? Number(e.target.dataset.by) : 1), advanced() { advanced = !advanced; render(true); },
  async needFile(a, el) { const id = el.dataset.then; if (await pickSlot(a)) { closeDialog(); return play(id); } },
  async needExtra(x, el) { const id = el.dataset.then, r = await call('pickExtra', id, x); if (r && !r.ok) return toast(T('f_' + r.code, r.detail), 7000); if (r) { closeDialog(); return play(id); } },
  async needExe(id) { if (await call('pickExe', id)) { closeDialog(); return play(id); } },
  async runHelper(id) { closeDialog(); await call('runHelper', id); },
  agree(id) { const agreed = [...document.querySelectorAll('#dialog input:checked')].map((i) => i.value); closeDialog(); return play(id, { agreed }); },
  license(a) { const i = a.indexOf('|'); return call('openLink', 'license', { port: a.slice(0, i), id: a.slice(i + 1) }); },
  async install(id, asset) { delete news[id]; const r = await call('install', id, typeof asset === 'string' ? asset : undefined); if (r) toast(T(r.code), 7000); },
  cancelInstall: (id) => api.cancelInstall(id), pickExe: (id) => call('pickExe', id), unlink: (id) => call('unlink', id), repo: (id) => call('openLink', 'repo', id), folder: (id) => call('openFolder', 'port', id),
  async checkUpdate(id) { const r = await call('release', id); news[id] = r; if (r.tag === findPort(id).p.tag) toast(T('upToDate')); render(true); },
  async assets(id) { const r = await call('release', id); if (!r.assets.length) return toast(T('e_no_asset')); dialog(`<h2>${ltr(findPort(id).p.name + ' ' + r.tag)}</h2><div class="picks">${r.assets.map((a) => `<button class="pick" data-act="asset" data-arg="${esc(id + '|' + a.name)}">${esc(a.name)} <small>${bytes(a.size)}</small></button>`).join('')}</div><div class="row">${btn('dialogClose', T('cancel'), 'quiet')}</div>`); },
  asset(a) { const i = a.indexOf('|'); closeDialog(); return ACT.install(a.slice(0, i), a.slice(i + 1)); },
  async freeAsk(id) { const n = await call('size', id), { g } = findPort(id); dialog(`<h2>${T('freeAsk', esc(L(g.title)))}</h2><p>${T('freeText', ltr(bytes(n)))}</p><div class="row">${btn('free', T('free'), 'main', id)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`); },
  async free(id) { closeDialog(); const r = await call('free', id); toast(T(r.kept ? 'freeKept' : 'freeDone', bytes(r.freed)), 7000); },
  pickFile: pickSlot, clearFile: (s) => call('clearFile', ...s.split('.')), showFile: (s) => call('openFolder', 'file', s),
  async pickExtra(x) { const r = await call('pickExtra', portOf(game()).id, x); if (r && !r.ok) toast(T('f_' + r.code, r.detail), 7000); },
  async mod(name, el) { await call('modToggle', portOf(game()).id, name, el.getAttribute('aria-checked') !== 'true'); return loadTab(); },
  async modAdd(kind) { if (await call('modAdd', portOf(game()).id, kind === 'folder')) toast(T('modAdded')); return loadTab(); },
  modFolder: (id) => call('openFolder', 'mods', id), arabic: (id, el) => call('arabic', id, el.getAttribute('aria-checked') !== 'true'), arPage: (id) => call('openLink', 'arabic', id),
  cover: () => call('pickCover', game().id), coverNo: () => call('gameLook', game().id, { cover: null }), lookReset: () => call('gameLook', game().id, { a: null, b: null, ground: null, accent: null, cover: null }),
  lang: (v) => call('prefs', { lang: v }), theme: (v) => call('prefs', { theme: v }), pref: (k, el) => call('prefs', { [k]: el.getAttribute('aria-checked') !== 'true' }),
  async copy(t) { await call('copy', t); toast(T('copied')); },
  openGame(a) { const [g, p] = a.split('.'); $('#dialog').hidden = true; gameId = g; view = 'game'; tab = 'about'; return call('gameLook', g, { port: p }).then(() => render()); },
  roomHost(id) { const addr = $('#ra'), o = $('#ro'); return call('roomHost', id, addr ? (o ? o.value.trim() : addr.value) : ''); }, roomClose: () => call('roomClose'),
  roomCheck() { roomForm.code = $('#jc').value.trim(); return askJoin(roomForm.code); }, roomJoin(code) { closeDialog(); return call('roomJoin', code); },
  tailscale: () => call('openLink', 'tailscale'), raKey: () => call('openLink', 'raKey'), discordDev: () => call('openLink', 'discordDev'), raGame: (id) => call('openLink', 'raGame', Number(id)),
  raRefresh: loadRa, raForget() { raRows = null; raList = {}; return call('raForget'); }, discordLogin: () => call('discordLogin'), discordLogout: () => call('discordLogout'),
  async vaultScan() { const r = await call('vaultScan'); toast(T('vaultFound', r.found, r.added)); }, vaultOpen: () => call('openFolder', 'vault'),
  async prepareAll() { const r = await call('prepareAll'); toast(T('allDone', r.ready, r.total), 8000); },
  async cloudPick() { const r = await call('cloudPick'); if (r) toast(r.empty ? T('cloudEmpty') : T('cloudHas', r.count)); }, async cloudRefresh() { const r = await call('cloudRefresh'); toast(T('cloudHas', r.count)); }, cloudForget: () => call('cloudForget'), cloudStop: () => api.cloudStop(),
  async cloudPush() { prog['@cloud'] = { live: true, step: 'push' }; try { const r = await call('cloudPush'); toast(T('cloudDone', r.games), 7000); } finally { delete prog['@cloud']; render(true); } }
};
const FORM = {
  async ra() { raBusy = true; try { raRows = await call('raSave', $('#ru').value, $('#rk').value); raErr = null; } finally { raBusy = false; render(true); } },
  async name() { await call('prefs', { playerName: $('#pn').value }); toast(T('saved')); }, async discord() { await call('prefs', { discordId: $('#di').value }); toast(T('saved')); },
  async dav() { const r = await call('cloudDav', $('#du').value, $('#dn').value, $('#dp').value); toast(T('cloudHas', r.count)); }
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { const r = ACT[b.dataset.act](b.dataset.arg, b, e); if (r && r.catch) quiet(r); return; }
  if (e.target.id === 'dialog') closeDialog();
});
document.addEventListener('submit', (e) => { e.preventDefault(); quiet(FORM[e.target.dataset.form]()); });
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.color) quiet(call('gameLook', game().id, { [t.dataset.color]: t.value }));
  if (t.id === 'rp') { roomForm.port = t.value; render(true); } if (t.id === 'ra') { roomForm.addr = t.value; render(true); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'ro') roomForm.other = e.target.value; if (e.target.id === 'jc') roomForm.code = e.target.value; });
document.addEventListener('focusin', (e) => { const c = e.target.closest('.card3'); if (c && view === 'home') choose(c.dataset.arg); });
document.addEventListener('pointerover', (e) => { const c = e.target.closest('.card3'); if (c && view === 'home' && !document.body.classList.contains('pad')) { choose(c.dataset.arg); c.focus({ preventScroll: true }); } });
for (const n of ['dragover', 'dragleave', 'drop']) document.addEventListener(n, async (e) => {
  e.preventDefault(); const d = $('#drop'); if (!d) return; d.classList.toggle('over', n === 'dragover');
  if (n === 'drop') { for (const f of e.dataTransfer.files) { try { await call('modDrop', portOf(game()).id, api.pathOf(f)); toast(T('modAdded')); } catch { /* the toast already says why */ } } quiet(loadTab()); }
});
document.addEventListener('wheel', (e) => { const s = e.target.closest('.reel'); if (s && Math.abs(e.deltaY) > Math.abs(e.deltaX)) s.scrollLeft += (LANG === 'ar' ? -1 : 1) * e.deltaY; }, { passive: true });
window.addEventListener('blur', () => document.body.classList.add('asleep')); window.addEventListener('focus', () => { document.body.classList.remove('asleep'); Nav.swallow(); });

function section(by) {
  if (!$('#dialog').hidden) return;
  if (view === 'game' && game().ports.length) { const t = TABS(game()); quiet(ACT.tab(t[(t.indexOf(tab) + by + t.length) % t.length])); return; }
  if (view === 'game') return;
  const v = ['home', 'together', 'trophies', 'options']; ACT.go(v[(v.indexOf(view) + by + 4) % 4]);
}
const goBack = () => { if (!$('#dialog').hidden) return closeDialog(); if (view !== 'home') ACT.go('home'); };
const startNow = () => { const p = portOf(game()); if (p && !p.busy && !p.running && $('#dialog').hidden && (view === 'home' || view === 'game')) quiet(play(p.id)); };
Nav.start({
  scope: () => ($('#dialog').hidden ? document : $('#dialog')), live: () => document.hasFocus(), b: goBack, start: startNow, lb: () => section(-1), rb: () => section(1), step: (el, by) => quiet(setOpt(el.dataset.arg, by)),
  key(e) { if (e.ctrlKey || e.altKey || e.metaKey) return; if (e.key === 'F11') api.window('full'); if (e.code === 'KeyQ') section(-1); if (e.code === 'KeyE') section(1); if (e.code === 'KeyP') startNow(); }
});

api.on((name, data) => {
  if (name === 'state') { S = data; render(true); if (view === 'game' && ['tune', 'mods'].includes(tab)) quiet(refreshTab()); if (S.pendingJoin && S.pendingJoin !== asked) { asked = S.pendingJoin; quiet(askJoin(S.pendingJoin)); } if (!S.pendingJoin) asked = null; }
  if (name === 'progress') { prog[data.port] = { ...data, live: true }; for (const m of document.querySelectorAll(`[data-meter="${CSS.escape(data.port)}"]`)) m.outerHTML = meterHtml(data.port); }
  if (name === 'toast') toast(T('e_' + data.code), 7000);
});
let fresh = '';
async function refreshTab() { const p = portOf(game()), k = p.id + tab + p.installed + p.tag + p.arabicIn + p.stage; if (k === fresh) return; fresh = k; await loadTab(); }
api.state().then((r) => { S = r.value; gameId = S.games.some((g) => g.id === S.last) ? S.last : S.games[0].id; render(); });
