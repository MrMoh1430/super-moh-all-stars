'use strict';
let S = null, view = 'library', gameId = null, tab = 'versions', sheetPort = null;
const prog = {}, news = {};
let raRows = null, raBusy = false, raErr = null, roomForm = {}, sheetData = {}, lastBack = '', asked = null;
const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const game = () => S.games.find((g) => g.id === gameId) || S.games[0];
const portOf = (g, id) => g.ports.find((p) => p.id === (id || g.selected)) || g.ports[0];
const findPort = (id) => { for (const g of S.games) for (const p of g.ports) if (p.id === id) return { g, p }; };
const themeOf = (g) => { const t = { ...g.theme }; for (const k in t) if (g.look[k]) t[k] = g.look[k]; return t; };
const art = (g) => (g.look.cover ? `<img alt="" src="${esc(g.look.cover)}">` : Scenes.draw(g.scene, themeOf(g)));
const lum = (h) => { h = Scenes.full(h); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).reduce((a, x, i) => a + x * [0.299, 0.587, 0.114][i], 0); };
const btn = (act, label, cls = '', arg = '', more = '') => `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}" ${more}>${esc(label)}</button>`;
const sw = (act, on, label, arg = '') => `<button class="switch" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-act="${act}" data-arg="${esc(arg)}"></button>`;
const bytes = (n) => (n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
const ltr = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;

function toast(text, ms = 4600) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; $('#toasts').append(d); setTimeout(() => d.remove(), ms); }
async function call(name, ...a) {
  const r = await api[name](...a);
  if (r.ok) return r.value;
  toast(T('e_' + r.code, r.detail) === 'e_' + r.code ? T('e_unexpected', r.code) : T('e_' + r.code, r.detail));
  throw new Error(r.code);
}
const quiet = (p) => p.catch(() => {});

function chrome() {
  const d = document.documentElement; LANG = S.prefs.lang;
  d.lang = LANG; d.dir = LANG === 'ar' ? 'rtl' : 'ltr'; d.dataset.theme = S.prefs.theme;
  document.body.dataset.view = view; document.body.classList.toggle('still', !S.prefs.motion);
  const t = themeOf(game()); d.style.setProperty('--accent', Scenes.full(t.accent)); d.style.setProperty('--on-accent', lum(t.accent) > 140 ? '#1a1430' : '#ffffff');
  const u = S.discord.user, st = S.discord.state;
  $('#bar').innerHTML = `<div class="brand"><bdi dir="ltr">Super Mario <b>Ultra</b> All-Stars</bdi></div><nav>${['library', 'together', 'trophies', 'options'].map((v) => `<button data-act="go" data-arg="${v}" ${v === view ? 'aria-current="page"' : ''}>${T(v)}</button>`).join('')}</nav>
  <button class="me" data-act="${u ? 'go' : S.prefs.discordId ? 'discordLogin' : 'go'}" data-arg="options" title="${esc(T('d_' + st))}">${u && u.avatar ? `<img alt="" src="https://cdn.discordapp.com/avatars/${esc(u.id)}/${esc(u.avatar)}.png?size=64">` : ''}<i class="dot ${st}"></i><span>${esc(u ? u.name : T('dIn'))}</span></button>
  <div class="win"><button data-act="win" data-arg="min" aria-label="${T('min')}"><svg viewBox="0 0 11 11"><path d="M0 5.5h11"/></svg></button><button data-act="win" data-arg="max" aria-label="${T('max')}"><svg viewBox="0 0 11 11"><path d="M.7.7h9.6v9.6H.7z"/></svg></button><button data-act="win" data-arg="close" aria-label="${T('close')}"><svg viewBox="0 0 11 11"><path d="m.5.5 10 10m0-10-10 10"/></svg></button></div>`;
  const key = gameId + JSON.stringify(themeOf(game())) + (game().look.cover || '').length;
  if (key !== lastBack) { lastBack = key; $('#backdrop').innerHTML = `<div>${art(game())}</div>`; }
}

function meterHtml(id) {
  const p = prog[id] || {}, pc = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const txt = p.step === 'unpack' ? T('unpacking') : p.step ? `${T('downloading')} ${p.total ? pc + '%' : ''} ${ltr(bytes(p.done))}` : T('checking');
  return `<div class="meter" data-meter="${id}" style="--p:${p.step === 'unpack' ? 100 : pc}%"><span>${txt}</span><i></i></div>`;
}

function cta(g, p, big) {
  const c = big ? 'main big' : 'main';
  if (p.busy) return meterHtml(p.id) + btn('cancelInstall', T('cancel'), '', p.id);
  if (p.running) return btn('none', T('playing'), c, '', 'disabled');
  if (p.exePath) {
    if (p.filePass && !(p.fileState && p.fileState.ok)) return btn('pickFile', T('pickFile'), c, g.id + '.' + p.file);
    return btn('play', T('play'), c, p.id) + (p.altExe ? btn('playAlt', T('altPlay', p.altExe.name), '', p.id) : '');
  }
  if (p.downloaded) return btn('runSetup', T('runSetup'), c, p.id) + btn('pickExe', T('linkAfter'), '', p.id);
  if (p.install === 'source') return btn('pickExe', T('link'), c, p.id) + btn('repo', T('project'), '', p.id);
  return btn('install', T('download', p.name), c, p.id) + btn('pickExe', T('linkHave'), '', p.id);
}

function library() {
  const g = game(), p = portOf(g), f = p.fileState;
  const mins = Math.round(p.played / 60);
  const fileNote = f && f.ok ? `<span class="good">${T(f.code === 'verified' ? 'fileOk' : 'fileSet')}</span>` : f ? `<span class="bad">${T('f_' + f.code, f.detail)}</span>` : p.exePath && !p.filePass ? `<span>${esc(L(p.fileNote || g.files[p.file].label))}</span>` : `<span>${T('fileNo')}: ${esc(L(g.files[p.file].label))}</span>`;
  return `<section class="lib"><div class="hero"><p class="meta">${ltr(g.system)} · ${ltr(g.year)}${mins ? ' · ' + T('played', mins >= 60 ? T('hours', (mins / 60).toFixed(1)) : T('minutes', mins)) : ''}</p><h1>${esc(L(g.title))}</h1><p class="blurb">${esc(L(g.blurb))}</p>
  <div class="picker" role="group" aria-label="${T('versions')}">${g.ports.map((x) => `<button class="port" data-act="use" data-arg="${x.id}" aria-pressed="${x.id === p.id}"><strong>${ltr(x.name)}</strong><small>${esc(L(x.why))}</small></button>`).join('')}</div>
  <div class="cta">${cta(g, p, true)}${btn('sheet', T('manage'), '', 'versions')}</div><p class="note state">${fileNote}</p></div>
  <div class="strip" role="listbox" aria-label="${T('library')}">${S.games.map((x) => `<button class="tile" role="option" data-act="game" data-arg="${x.id}" ${x.id === g.id ? 'aria-current="true" aria-selected="true"' : ''}>${art(x)}<span>${esc(L(x.title))}</span>${x.ports.some((q) => q.exePath) ? '<em></em>' : ''}</button>`).join('')}</div></section>`;
}

const onlinePorts = () => S.games.flatMap((g) => g.ports.filter((p) => ['direct', 'lan', 'ingame'].includes(p.online.type)).map((p) => ({ g, p })));
function together() {
  const list = onlinePorts(), cur = findPort(roomForm.port) || list.find((x) => x.p.exePath) || list[0], o = cur.p.online, direct = o.type === 'direct';
  const addr = roomForm.info ? roomForm.info.addresses : [];
  const host = S.room ? `<h2>${T('roomOpen')}</h2><p>${esc(L(findPort(S.room.port).g.title))} · ${ltr(findPort(S.room.port).p.name)}</p><p class="note">${T('code')}</p><div class="codebox">${esc(S.room.code)}</div><div class="row">${btn('copy', T('copy'), 'main', S.room.code)}${btn('roomClose', T('roomClose'))}</div><p class="note" style="margin-top:14px">${S.discord.state === 'ready' ? T('roomDiscord') : T('d_' + S.discord.state)}</p>${findPort(S.room.port).p.online.how ? `<p style="margin-top:10px">${esc(L(findPort(S.room.port).p.online.how))}</p>` : ''}`
    : `<h2>${T('host')}</h2><div class="field"><label for="rp">${T('which')}</label><select id="rp">${list.map(({ g, p }) => `<option value="${p.id}" ${p.id === cur.p.id ? 'selected' : ''}>${esc(L(g.title))} (${esc(p.name)})</option>`).join('')}</select></div>
    ${direct ? `<div class="field"><label for="ra">${T('address')}</label><select id="ra">${addr.map((a) => `<option value="${a.ip}" ${roomForm.addr === a.ip ? 'selected' : ''}>${T(a.kind === 'tailscale' ? 'addrTail' : 'addrLan')}: ${a.ip}</option>`).join('')}<option value="" ${roomForm.addr === '' || !addr.length ? 'selected' : ''}>${T('addrOther')}</option></select>${roomForm.addr === '' || !addr.length ? `<input type="text" class="ltr" id="ro" maxlength="64" placeholder="example.ddns.net" value="${esc(roomForm.other || '')}" aria-label="${T('addrOther')}">` : ''}</div>` : `<p style="margin-bottom:16px">${esc(L(o.how))}</p>`}
    ${cur.p.exePath ? btn('roomHost', T('hostGo'), 'main', cur.p.id) : `<p class="note" style="margin-bottom:10px">${T('needHost', ltr(cur.p.name))}</p>${btn('openGame', T('manage'), 'main', cur.g.id + '.' + cur.p.id)}`}`;
  return `<section class="page"><div><h1>${T('together')}</h1><p class="lead">${T('togetherLead')}</p><div class="cols"><div class="card">${host}</div><div class="card"><h2>${T('join')}</h2><div class="field"><label for="jc">${T('paste')}</label><input type="text" class="ltr" id="jc" placeholder="UAS1-..." maxlength="130" autocomplete="off" spellcheck="false" value="${esc(roomForm.code || '')}"></div>${btn('roomCheck', T('check'), 'main')}<p class="note" style="margin:22px 0 10px">${T('netHelp')}</p>${btn('tailscale', T('getTail'), 'small quiet')}</div></div></div></section>`;
}

function trophies() {
  const ports = S.games.flatMap((g) => g.ports.filter((p) => p.ra).map((p) => ({ g, p })));
  const left = !S.ra ? `<h2>RetroAchievements</h2><form data-form="ra"><div class="field"><label for="ru">${T('raUser')}</label><input type="text" id="ru" class="ltr" maxlength="20" autocomplete="off" spellcheck="false"></div><div class="field"><label for="rk">${T('raKey')}</label><input type="password" id="rk" class="ltr" maxlength="64" autocomplete="off"></div><div class="row"><button class="btn main" ${raBusy ? 'disabled' : ''}>${T('raGo')}</button>${btn('raKey', T('raWhere'), 'quiet', '', 'type="button"')}</div></form><p class="note" style="margin-top:14px">${T('raKeep')}</p>`
    : `<div class="row apart"><h2>${ltr(S.ra.user)}</h2><div class="row">${btn('raRefresh', T('refresh'), 'small', '', raBusy ? 'disabled' : '')}${btn('raForget', T('raOut'), 'small quiet')}</div></div>${raErr ? `<p class="bad">${T('e_' + raErr)}</p>` : raRows === null ? '<p class="note">...</p>' : raRows.length ? raRows.map((r) => `<div class="line"><button class="grow" style="text-align:start" data-act="raGame" data-arg="${r.id}">${ltr(r.title)}<small>${esc(r.system)}</small><div class="bar" style="--p:${r.total ? (r.earned / r.total) * 100 : 0}%"></div></button>${ltr(r.earned + ' / ' + r.total)}</div>`).join('') : `<p>${T('raNone')}</p>`}`;
  return `<section class="page"><div><h1>${T('trophies')}</h1><p class="lead">${T('raLead')}</p><div class="cols"><div class="card">${left}</div><div class="card"><h2>${T('raPorts')}</h2>${ports.map(({ g, p }) => `<div class="line"><div class="grow">${esc(L(g.title))}<small>${ltr(p.name)}</small></div>${btn('openGame', T('choose'), 'small', g.id + '.' + p.id)}</div>`).join('')}<p class="note" style="margin-top:12px">${T('raRule')}</p></div></div></div></section>`;
}

function options() {
  const P = S.prefs, seg = (act, list, cur) => `<div class="seg">${list.map(([v, l]) => `<button data-act="${act}" data-arg="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  const line = (label, ctl) => `<div class="line"><div class="grow">${label}</div>${ctl}</div>`;
  return `<section class="page"><div><h1>${T('options')}</h1><div class="cols" style="margin-top:18px"><div><div class="card">${line(T('sLang'), seg('lang', [['ar', 'عربي'], ['en', 'English']], P.lang))}${line(T('sTheme'), seg('theme', ['night', 'day', 'sunset', 'oled'].map((t) => [t, T('th_' + t)]), P.theme))}${line(T('sMotion'), sw('pref', P.motion, T('sMotion'), 'motion'))}${line(T('sMin'), sw('pref', P.minimize, T('sMin'), 'minimize'))}
  <form class="line" data-form="name"><label class="grow" for="pn">${T('sName')}</label><input type="text" id="pn" maxlength="23" value="${esc(P.playerName)}" placeholder="${esc(S.discord.user ? S.discord.user.name : 'Player')}" style="width:190px"><button class="btn small">${T('save')}</button></form></div>
  ${S.edition === 'private' ? `<div class="card"><h2>${T('sVault')}</h2><p style="margin-bottom:14px">${T('vaultLead')}</p><div class="row">${btn('vaultScan', T('vaultScan'), 'main')}${btn('vaultOpen', T('folder'), 'quiet')}</div></div>` : ''}</div>
  <div><div class="card"><h2>${T('sDiscord')}</h2><p class="row" style="margin-bottom:12px"><i class="dot ${S.discord.state}"></i>${T('d_' + S.discord.state)}</p><p class="note">${T('sSteps')}</p><div class="codebox" style="margin-top:10px">${esc(S.redirect)}</div><div class="row" style="margin-bottom:16px">${btn('copy', T('copy').split(' ')[0], 'small', S.redirect)}${btn('discordDev', T('openDev'), 'small quiet')}</div>
  <form data-form="discord" class="field"><label for="di">${T('sId')}</label><div class="row"><input type="text" id="di" class="ltr grow" inputmode="numeric" maxlength="20" value="${esc(P.discordId)}"><button class="btn">${T('save')}</button></div></form>${line(T('sPres'), sw('pref', P.presence, T('sPres'), 'presence'))}<div class="line"><div class="grow">${S.discord.user ? esc(S.discord.user.name) : ''}</div>${S.discord.user ? btn('discordLogout', T('dOut'), 'small quiet') : btn('discordLogin', T('dIn'), 'main', '', P.discordId ? '' : 'disabled')}</div></div></div></div>
  <p class="note" style="margin-top:24px">${T(S.edition === 'private' ? 'edPrivate' : 'edPublic')} ${ltr(S.version)}. ${T('about', ltr(S.verified))}</p></div></section>`;
}

const PAGES = { library, together, trophies, options };
function render(keep) {
  chrome();
  const v = $('#view'), strip = $('.strip'), sx = strip && strip.scrollLeft, page = $('.page'), sy = page && page.scrollTop, act = document.activeElement, fid = act && act.id, fa = act && act.dataset && act.dataset.act, fg = act && act.dataset && act.dataset.arg;
  const typed = [...v.querySelectorAll('input[id]')].map((i) => [i.id, i.value]);
  v.innerHTML = PAGES[view]();
  if (keep) {
    for (const [id, val] of typed) { const i = document.getElementById(id); if (i && val) i.value = val; }
    if ($('.strip') && sx !== undefined) $('.strip').scrollLeft = sx; if ($('.page') && sy) $('.page').scrollTop = sy;
    const back = fid ? document.getElementById(fid) : fa && v.querySelector(`[data-act="${CSS.escape(fa)}"][data-arg="${CSS.escape(fg)}"]`);
    if (back) back.focus({ preventScroll: true });
    const h = $('.hero'); if (h) h.style.animation = 'none';
  }
  const cur = $('.tile[aria-current]'); if (cur) cur.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  if (!$('#sheet').hidden) sheet();
}

function versionsTab(g) {
  return g.ports.map((p) => {
    const n = news[p.id];
    return `<div class="ver"><h3>${ltr(p.name)}</h3><div><span class="tag">${T('method_' + p.method)}</span><span class="tag">${T('st_' + p.status)}</span><span class="tag">${T('on_' + p.online.type)}</span>${p.ra ? `<span class="tag">${T('ra_yes')}</span>` : ''}</div><p>${esc(L(p.why))}</p>${p.warn ? `<p class="warn">${esc(L(p.warn))}</p>` : ''}${p.install === 'source' && !p.exePath ? `<p class="note">${T('sourceNote')}</p>` : ''}
    <p class="note ${p.exePath ? 'good' : ''}">${p.exePath ? (p.tag ? T('installedTag', ltr(p.tag)) : T('linked')) : T('notInstalled')}</p>
    <div class="row">${p.id === g.selected ? cta(g, p) : btn('use', T('use'), '', p.id)}</div>
    <div class="row" style="margin-top:10px">${p.install !== 'source' && !p.busy ? (n && n.tag !== p.tag && p.exePath ? btn('install', T('updateTo', n.tag), 'small', p.id) : p.tag && p.exePath ? btn('checkUpdate', T('update'), 'small quiet', p.id) : '') + btn('assets', T('otherFile'), 'small quiet', p.id) : ''}${p.exePath ? btn('folder', T('folder'), 'small quiet', p.id) + btn('pickExe', T('relink'), 'small quiet', p.id) + btn('unlink', T('unlink'), 'small quiet', p.id) : ''}${p.install === 'source' && !p.exePath && p.id === g.selected ? '' : btn('repo', T('project'), 'small quiet', p.id)}</div></div>`;
  }).join('');
}
function fileTab(g) {
  return `<p class="note">${T('fileWhy')}</p>` + Object.entries(g.files).map(([k, r]) => {
    const p = g.ports.find((x) => x.file === k && x.id === g.selected) || g.ports.find((x) => x.file === k), f = p && p.fileState, slot = g.id + '.' + k;
    return `<div class="ver"><h3>${esc(L(r.label))}</h3><p class="note">${g.ports.filter((x) => x.file === k).map((x) => ltr(x.name)).join('، ')}${r.ext ? ' · ' + ltr(r.ext.map((e) => '.' + e).join(' ')) : ''}</p><p>${f ? `${ltr(f.name)} <span class="${f.ok ? 'good' : 'bad'}">${T('f_' + f.code, f.detail)}</span>` : T('none')}</p>${p && p.fileNote ? `<p class="note">${esc(L(p.fileNote))}</p>` : ''}<div class="row">${btn('pickFile', f ? T('change') : T('choose'), f ? '' : 'main', slot)}${f ? btn('showFile', T('show'), 'quiet', slot) + btn('clearFile', T('forget'), 'quiet', slot) : ''}</div></div>`;
  }).join('');
}
function tuneTab(g, p) {
  if (p.settings.type === 'ingame') return `<p>${T('tuneIn', ltr(p.name), ltr(p.settings.key))}</p>`;
  const d = sheetData.settings; if (!d) return '';
  return `<p class="note">${ltr(p.name)} · ${T(['json', 'ini'].includes(p.settings.type) ? 'tuneFile' : 'tuneArgs')}</p>` + d.fields.map((f) => {
    const v = d.values[f.key], lab = T('o_' + f.key), id = 'o-' + f.key;
    const sel = (opts) => `<select id="${id}" data-set="${f.key}" style="width:170px"><option value="">${T('portDefault')}</option>${opts.map(([a, b]) => `<option value="${a}" ${String(v) === a ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
    const ctl = f.type === 'bool' ? sel([['true', T('on')], ['false', T('off')]]) : f.type === 'choice' ? sel(f.choices.map((c) => [c, f.key === 'scale' ? c + 'x' : f.key === 'msaa' && c === '0' ? T('off') : c])) : `<input id="${id}" data-set="${f.key}" type="${f.type === 'text' ? 'text' : 'number'}" ${f.type === 'percent' ? 'min="0" max="100"' : f.type === 'int' ? 'min="320" max="16384"' : 'maxlength="23"'} value="${esc(v ?? '')}" placeholder="${T('portDefault')}" style="width:170px">`;
    return `<div class="line"><label class="grow" for="${id}">${lab}</label>${ctl}</div>`;
  }).join('');
}
function modsTab(g, p) {
  if (!p.mods) return `<p>${T('modsIn', ltr(p.name), ltr(p.settings.key || 'Settings'))}</p>`;
  const d = sheetData.mods; if (!d) return '';
  if (!d.dir) return `<p>${T('modsNeed')}</p>`;
  return `<p class="note">${ltr(p.name)} · ${T('modsHint')}</p>${d.mods.map((m) => `<div class="line"><div class="grow">${ltr(m.name)}</div>${sw('mod', m.on, m.name, m.name)}</div>`).join('')}<div class="drop" id="drop">${T(d.mods.length ? 'modsMore' : 'modsNone')}</div><div class="row">${p.mods.accept ? btn('modAdd', T('addFile'), 'main', 'file') : ''}${p.mods.folders ? btn('modAdd', T('addFolder'), p.mods.accept ? '' : 'main', 'folder') : ''}${btn('modFolder', T('folder'), 'quiet', p.id)}</div>`;
}
function lookTab(g) {
  const t = themeOf(g);
  return `<div class="preview">${art(g)}</div>${['a', 'b', 'ground', 'accent'].map((k) => `<div class="line"><label class="grow" for="c-${k}">${T('c_' + k)}</label><input type="color" id="c-${k}" data-color="${k}" value="${Scenes.full(t[k])}"></div>`).join('')}<div class="line"><div class="grow">${T('cover')}</div>${g.look.cover ? btn('coverNo', T('coverNo'), 'small quiet') : ''}${btn('cover', T('coverPick'), 'small')}</div><div style="margin-top:14px">${btn('lookReset', T('reset'), 'quiet')}</div>`;
}
function sheet() {
  const g = game(), p = portOf(g), el = $('#sheet'), old = $('.body', el), y = old && old.scrollTop, was = !el.hidden, f = document.activeElement && document.activeElement.id;
  el.hidden = false; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', L(g.title));
  if (was) el.style.animation = 'none'; else el.style.animation = '';
  el.innerHTML = `<header><h2>${esc(L(g.title))}</h2>${btn('sheetClose', T('close'), 'small quiet')}</header><div class="tabs" role="tablist">${[['versions'], ['gamefile'], ['tune'], ['mods'], ['look']].map(([k]) => `<button role="tab" data-act="tab" data-arg="${k}" aria-selected="${k === tab}">${T(k)}</button>`).join('')}</div><div class="body">${{ versions: versionsTab, gamefile: fileTab, tune: tuneTab, mods: modsTab, look: lookTab }[tab](g, p)}</div>`;
  if (was && y) $('.body', el).scrollTop = y;
  if (f && el.querySelector('#' + CSS.escape(f))) el.querySelector('#' + CSS.escape(f)).focus();
}
async function openSheet(t) {
  tab = t; const p = portOf(game()); sheetData = {};
  if (t === 'tune' && p.settings.type !== 'ingame') sheetData.settings = await call('portSettings', p.id);
  if (t === 'mods' && p.mods) sheetData.mods = await call('mods', p.id);
  sheet();
}
const closeSheet = () => { $('#sheet').hidden = true; const b = $('[data-act=sheet]'); if (b) b.focus(); };

function dialog(html) { const d = $('#dialog'); d.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; d.hidden = false; const b = $('button', d); if (b) b.focus(); }
const closeDialog = () => { $('#dialog').hidden = true; };
async function askJoin(code) {
  const r = await call('roomRead', code), { g, p } = findPort(r.port);
  if (!r.installed) return dialog(`<h2>${esc(L(g.title))}</h2><p>${T('needPort', ltr(p.name))}</p><div class="row">${btn('openGame', T('manage'), 'main', g.id + '.' + p.id)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
  dialog(`<h2>${T('joinAsk', esc(L(g.title)))}</h2>${r.type === 'direct' ? `<p>${T('joinAt', ltr(r.host))}</p>` : `<p>${T('joinSteps')}</p><p style="margin-top:8px">${esc(L(p.online.how))}</p>`}<div class="row">${btn('roomJoin', T('joinGo'), 'main', code)}${btn('dialogClose', T('cancel'), 'quiet')}</div>`);
}

async function install(id, asset) {
  delete prog[id];
  const r = await call('install', id, asset); delete news[id];
  if (r) toast(T(r.code), 7000);
}
async function loadRa() { raBusy = true; raErr = null; const r = await api.raLoad(); raBusy = false; if (r.ok) raRows = r.value; else { raErr = TEXT['e_' + r.code] ? r.code : 'ra_down'; } if (view === 'trophies') render(true); }
function step(n) { const i = S.games.findIndex((g) => g.id === game().id); gameId = S.games[(i + n + S.games.length) % S.games.length].id; render(true); const h = $('.hero'); if (h) h.style.animation = ''; }

const ACT = {
  none() {}, win: (a) => api.window(a),
  go(v) { view = v; closeSheetQuiet(); render(); $('#view').focus(); if (v === 'together') { api.roomInfo().then((r) => { if (r.ok) { roomForm.info = r.value; if (view === 'together') render(true); } }); } if (v === 'trophies' && S.ra && raRows === null && !raBusy) loadRa(); },
  game(id) { gameId = id; render(true); $('.hero').style.animation = ''; },
  use: (id) => call('gameLook', game().id, { port: id }),
  sheet: (t) => openSheet(t), tab: (t) => openSheet(t), sheetClose: closeSheet, dialogClose: closeDialog,
  play: (id) => call('launch', id), playAlt: (id) => call('launch', id, 'alt'), runSetup: (id) => call('launch', id, 'setup'),
  install: (id) => install(id), cancelInstall: (id) => api.cancelInstall(id), pickExe: (id) => call('pickExe', id), unlink: (id) => call('unlink', id), repo: (id) => call('openLink', 'repo', id), folder: (id) => call('openFolder', 'port', id),
  async checkUpdate(id) { const r = await call('release', id); news[id] = r; if (r.tag === findPort(id).p.tag) toast(T('upToDate')); sheet(); },
  async assets(id) { const r = await call('release', id); if (!r.assets.length) return toast(T('e_no_asset')); dialog(`<h2>${ltr(findPort(id).p.name + ' ' + r.tag)}</h2><div class="picks">${r.assets.map((a) => `<button class="pick" data-act="asset" data-arg="${esc(id + '|' + a.name)}">${esc(a.name)} <small>${bytes(a.size)}</small></button>`).join('')}</div><div class="row">${btn('dialogClose', T('cancel'), 'quiet')}</div>`); },
  asset(a) { const i = a.indexOf('|'); closeDialog(); return install(a.slice(0, i), a.slice(i + 1)); },
  async pickFile(slot) { const [g, k] = slot.split('.'); const r = await call('pickFile', g, k); if (r && !r.ok) toast(T('f_' + r.code, r.detail), 7000); },
  clearFile: (s) => call('clearFile', ...s.split('.')), showFile: (s) => call('openFolder', 'file', s),
  async mod(name, el) { await call('modToggle', portOf(game()).id, name, el.getAttribute('aria-checked') !== 'true'); return openSheet('mods'); },
  async modAdd(kind) { if (await call('modAdd', portOf(game()).id, kind === 'folder')) toast(T('modAdded')); return openSheet('mods'); },
  modFolder: (id) => call('openFolder', 'mods', id),
  cover: () => call('pickCover', game().id), coverNo: () => call('gameLook', game().id, { cover: null }), lookReset: () => call('gameLook', game().id, { a: null, b: null, ground: null, accent: null, cover: null }),
  lang: (v) => call('prefs', { lang: v }), theme: (v) => call('prefs', { theme: v }), pref: (k, el) => call('prefs', { [k]: el.getAttribute('aria-checked') !== 'true' }),
  async copy(t) { await call('copy', t); toast(T('copied')); },
  openGame(a) { const [g, p] = a.split('.'); closeDialog(); view = 'library'; gameId = g; return call('gameLook', g, { port: p }).then(() => openSheet('versions')); },
  roomHost(id) { const addr = $('#ra'), o = $('#ro'); return call('roomHost', id, addr ? (o ? o.value.trim() : addr.value) : ''); }, roomClose: () => call('roomClose'),
  roomCheck() { roomForm.code = $('#jc').value.trim(); return askJoin(roomForm.code); }, roomJoin(code) { closeDialog(); return call('roomJoin', code); },
  tailscale: () => call('openLink', 'tailscale'), raKey: () => call('openLink', 'raKey'), discordDev: () => call('openLink', 'discordDev'), raGame: (id) => call('openLink', 'raGame', Number(id)),
  raRefresh: loadRa, raForget() { raRows = null; return call('raForget'); }, discordLogin: () => call('discordLogin'), discordLogout: () => call('discordLogout'),
  async vaultScan() { const r = await call('vaultScan'); toast(T('vaultFound', r.found, r.added)); }, vaultOpen: () => call('openFolder', 'vault')
};
const closeSheetQuiet = () => { $('#sheet').hidden = true; };
const FORM = {
  async ra() { raBusy = true; try { raRows = await call('raSave', $('#ru').value, $('#rk').value); raErr = null; } finally { raBusy = false; render(true); } },
  async name() { await call('prefs', { playerName: $('#pn').value }); toast(T('saved')); }, async discord() { await call('prefs', { discordId: $('#di').value }); toast(T('saved')); }
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { const r = ACT[b.dataset.act](b.dataset.arg, b); if (r && r.catch) quiet(r); return; }
  if (e.target.id === 'dialog') closeDialog(); else if (!$('#sheet').hidden && !e.target.closest('#sheet, #dialog, #toasts')) closeSheet();
});
document.addEventListener('submit', (e) => { e.preventDefault(); quiet(FORM[e.target.dataset.form]()); });
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.set) { const p = portOf(game()); sheetData.settings.values[t.dataset.set] = t.value; quiet(call('savePortSettings', p.id, sheetData.settings.values)); }
  if (t.dataset.color) quiet(call('gameLook', game().id, { [t.dataset.color]: t.value }));
  if (t.id === 'rp') { roomForm.port = t.value; render(true); } if (t.id === 'ra') { roomForm.addr = t.value; render(true); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'ro') roomForm.other = e.target.value; if (e.target.id === 'jc') roomForm.code = e.target.value; });
document.addEventListener('keydown', (e) => {
  if (e.key === 'F11') return api.window('full');
  if (e.key === 'Escape') { if (!$('#dialog').hidden) closeDialog(); else if (!$('#sheet').hidden) closeSheet(); return; }
  if (view !== 'library' || !$('#sheet').hidden || !$('#dialog').hidden || /INPUT|SELECT/.test(e.target.tagName)) return;
  const fwd = LANG === 'ar' ? 'ArrowLeft' : 'ArrowRight', back = LANG === 'ar' ? 'ArrowRight' : 'ArrowLeft';
  if (e.key === fwd) { e.preventDefault(); step(1); } if (e.key === back) { e.preventDefault(); step(-1); }
});
for (const n of ['dragover', 'dragleave', 'drop']) document.addEventListener(n, async (e) => {
  e.preventDefault(); const d = $('#drop'); if (!d) return; d.classList.toggle('over', n === 'dragover');
  if (n === 'drop' && !$('#sheet').hidden) { for (const f of e.dataTransfer.files) { try { await call('modDrop', portOf(game()).id, api.pathOf(f)); toast(T('modAdded')); } catch { /* the toast already says why */ } } quiet(openSheet('mods')); }
});
document.addEventListener('wheel', (e) => { const s = e.target.closest('.strip'); if (s && Math.abs(e.deltaY) > Math.abs(e.deltaX)) s.scrollLeft += (LANG === 'ar' ? -1 : 1) * e.deltaY; }, { passive: true });
document.addEventListener('visibilitychange', () => document.body.classList.toggle('asleep', document.hidden));
window.addEventListener('blur', () => document.body.classList.add('asleep')); window.addEventListener('focus', () => document.body.classList.remove('asleep'));

// Controller: left/right picks a game, A presses the main button, B goes back.
let held = {};
setInterval(() => {
  if (!document.hasFocus()) return;
  for (const pad of navigator.getGamepads()) {
    if (!pad) continue;
    const x = pad.axes[0] || 0, now = { l: pad.buttons[14]?.pressed || x < -0.6, r: pad.buttons[15]?.pressed || x > 0.6, a: pad.buttons[0]?.pressed, b: pad.buttons[1]?.pressed }, was = held[pad.index] || {};
    const hit = (k) => now[k] && !was[k], free = view === 'library' && $('#sheet').hidden && $('#dialog').hidden;
    if (free && hit('r')) step(LANG === 'ar' ? -1 : 1); if (free && hit('l')) step(LANG === 'ar' ? 1 : -1);
    if (free && hit('a')) { const b = $('.cta .main'); if (b && !b.disabled) b.click(); }
    if (hit('b')) { if (!$('#dialog').hidden) closeDialog(); else if (!$('#sheet').hidden) closeSheet(); else if (view !== 'library') ACT.go('library'); }
    held[pad.index] = now;
  }
}, 60);

api.on((name, data) => {
  if (name === 'state') { S = data; render(true); if (S.pendingJoin && S.pendingJoin !== asked) { asked = S.pendingJoin; quiet(askJoin(S.pendingJoin)); } if (!S.pendingJoin) asked = null; }
  if (name === 'progress') { prog[data.port] = data; for (const m of document.querySelectorAll(`[data-meter="${data.port}"]`)) m.outerHTML = meterHtml(data.port); }
  if (name === 'toast') toast(T('e_' + data.code), 7000);
});
api.state().then((r) => { S = r.value; gameId = S.games[0].id; render(); });
