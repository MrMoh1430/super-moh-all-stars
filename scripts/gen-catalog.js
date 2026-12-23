// The catalog is written here (easier to read than raw JSON) and emitted to catalog/catalog.json.
// Every fact comes from the port's own README, manifest or source, read on VERIFIED.
// `profile` uses the open recomplauncher.json format; a manifest inside the release always wins over it.
const fs = require('fs'), path = require('path');
const VERIFIED = '2026-12-23';
const t = (ar, en) => ({ ar, en });

/* ---- the player's own files ---- */
const N64 = (label, ...sha1) => ({ kind: 'n64', label, sha1, ext: ['z64', 'n64', 'v64'] });
const NES = (label, h = {}) => ({ kind: 'nes', label, ...h, ext: ['nes'] });
const SNES = (label, h = {}) => ({ kind: 'snes', label, ...h, ext: ['sfc', 'smc'] });
const RAW = (label, ext, h = {}) => ({ kind: 'raw', label, ...h, ext });
const DISC = (label, ids, rev, ext = ['iso', 'gcm', 'ciso', 'rvz', 'wia', 'wbfs']) => ({ kind: 'disc', label, ids, rev, ext });
const NDS = (label, id, h = {}) => ({ kind: 'nds', label, id, ...h, ext: ['nds'] });
const CTR = (label, ids) => ({ kind: '3ds', label, ids, ext: ['3ds', 'cci', 'cxi', 'zcci', 'zcxi'] });
const NX = (label, more = []) => ({ kind: 'nx', label, folder: ['exefs', 'romfs'], ext: more });
const WIIU = (label, more = []) => ({ kind: 'wiiu', label, folder: ['code', 'content', 'meta'], ext: more });

/* ---- settings the launcher writes for ports that ship no manifest ---- */
const ON = t('شغال', 'On'), OFF = t('طافي', 'Off');
const toggle = (id, label, key, on = '1', off = '0', def) => ({ id, label, choices: [{ label: OFF, set: { [key]: off } }, { label: ON, set: { [key]: on } }], ...(def !== undefined && { defaults: { [key]: def } }) });
const pick = (id, label, key, list, def) => ({ id, label, choices: list.map(([l, v]) => ({ label: l, set: { [key]: v } })), ...(def !== undefined && { defaults: { [key]: def } }) });
const slide = (id, label, key, min, max, step, def, format = '%d') => ({ id, label, slider: { key, min, max, step, format }, defaults: { [key]: String(def) } });
const flag = (id, label, off, on) => ({ id, label, in: 'args', choices: [{ label: t('مثل ما هي', 'As it is'), args: [] }, { label: OFF, args: off }, { label: ON, args: on }] });
const FULL = t('ملء الشاشة', 'Fullscreen'), VSYNC = t('المزامنة V-Sync', 'V-Sync'), VOL = t('مستوى الصوت', 'Volume');

// nesrecomp's cycle runner (runner/cyc/cyc_settings.h) and its "--no-launcher <rom>" start.
const NESR = (exe) => ({
  start: { program: exe, args: ['--no-launcher', '{input:game}'] },
  config: [{ id: 'main', format: 'ini', file: '{install}/config.ini' }],
  settings: [
    pick('window', FULL, 'Display/Fullscreen', [[t('نافذة', 'Window'), '0'], [t('بدون إطار', 'Borderless'), '1'], [t('حصري', 'Exclusive'), '2']], '0'),
    slide('scale', t('حجم النافذة', 'Window scale'), 'Display/WindowScale', 1, 10, 1, 3), toggle('integer', t('بكسلات متساوية', 'Integer scale'), 'Display/IntegerScale', '1', '0', '1'),
    toggle('smooth', t('تنعيم البكسلات', 'Smooth pixels'), 'Display/LinearFilter', '1', '0', '0'), toggle('vsync', VSYNC, 'Display/VSync', '1', '0', '0'),
    toggle('audio', t('الصوت', 'Sound'), 'Audio/Enabled', '1', '0', '1'), slide('volume', VOL, 'Audio/Volume', 0, 100, 5, 100),
    toggle('rewind', t('الرجوع بالزمن', 'Rewind'), 'Rewind/Enabled', '1', '0', '1')],
  saves: ['{install}/saves', '{install}/config.ini', '{install}/keybinds.ini']
});
const SNESR = (exe) => ({ start: { program: exe, args: ['--no-launcher', '--rom', '{input:game}'] }, saves: ['{install}/saves', '{install}/config.ini', '{install}/keybinds.ini'] });
const GBAR = (exe) => ({ start: { program: [exe], args: ['--no-launcher', '--rom', '{input:game}', '--bios', '{input:bios}'] }, saves: ['{install}/saves', '{install}/config.ini'],
  settings: [flag('fullscreen', FULL, [], ['--fullscreen']), { id: 'scale', label: t('حجم النافذة', 'Window scale'), in: 'args', choices: [{ label: t('مثل ما هو', 'As it is'), args: [] }, ...['2', '3', '4', '5', '6'].map((n) => ({ label: n + 'x', args: ['--scale', n] }))] }] });
const LUS = (cfg) => [{ id: 'main', format: 'json', file: '{install}/' + cfg, create: true }];
const SWITCH_NEED = { ram: [8, 16], vk: '1.3', cpu: ['sse42', 'avx2'], disk: 8, gpu: ['any', 'dgpu'], est: ['gpu'] };
const RETRO = { ram: [4, 4], disk: 0.2, gpu: ['any', 'any'], est: ['ram', 'disk', 'gpu'] };
const F = (a, b) => ({ save: a, load: b });
const NOAR = null;

const games = [
  { id: 'mariobros', title: t('ماريو بروس', 'Mario Bros.'), year: 1983, system: 'NES', scene: 'pipes', players: 2,
    theme: { a: '#0b1033', b: '#23408f', ground: '#2fae5b', accent: '#ffd23f' },
    blurb: t('قبل بيتش والقلاع، ماريو ولويجي سباكين ينظفون المواسير من السلاحف. اضرب الأرض من تحتهم واقلبهم.', 'Before castles and princesses, two plumbers cleared turtles out of the pipes. Punch the floor from below and flip them over.'),
    files: { rom: NES(t('روم Mario Bros. بصيغة ‎.nes', 'Mario Bros. ROM (.nes)'), { sha256: ['a2a0aa437a735cd36ed29a8e7c5b3dfa10590c6203e893f1668c7995bad2b309'] }) },
    ports: [{ id: 'arcadebros', name: 'Arcade Bros 1983 Recomp', repo: 'JojitaGamerHD/ArcadeBros1983-Recomp', method: 'recomp', status: 'stable', platforms: ['win'], install: 'zip', asset: { win: 'Windows-x64\\.zip$' }, exe: ['ArcadeBros1983Recomp.exe'], file: 'rom',
      why: t('أربع أطوار، ولاعبين على نفس الجهاز.', 'Four modes, and two players on one PC.'), own: t('الروم من «Cargar ROM» في قائمته، مرة وحدة.', 'Load the ROM once from “Cargar ROM” in its menu.'),
      profile: { start: { program: ['ArcadeBros1983Recomp.exe'] }, saves: ['{install}/data', '{install}/rom'] }, keys: { menu: 'Escape' }, online: { type: 'local', max: 2 }, need: { ...RETRO, os: '10', gl: '3.3', disk: 0.4 } }] },

  { id: 'smb1', title: t('سوبر ماريو بروس', 'Super Mario Bros.'), year: 1985, system: 'NES', scene: 'blocks', players: 2,
    theme: { a: '#5c94fc', b: '#a9c6ff', ground: '#b5532a', accent: '#fcbc3c' },
    blurb: t('اللعبة اللي بدأ منها كل شي: ثمان عوالم، وأول قفزة على أول غومبا.', 'The one that started it all: eight worlds, and that first jump over that first Goomba.'),
    files: { rom: NES(t('روم Super Mario Bros. (World)', 'Super Mario Bros. ROM (World)'), { sha1: ['facee9c577a5262dbe33ac4930bb0b58c8c037f7'] }), smas: SNES(t('روم Super Mario All-Stars أمريكي', 'Super Mario All-Stars ROM, US'), { crc32: ['925637c7'] }) },
    ports: [
      { id: 'smb1recomp', name: 'SuperMarioBrosRecomp', repo: 'mstan/SuperMarioBrosNESRecomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', asset: { win: 'windows-x64\\.zip$', linux: 'linux' }, exe: ['SuperMarioBrosRecomp.exe', 'SuperMarioBrosRecomp'], file: 'rom',
        why: t('النسخة الأصلية، مع شاشة عريضة وكوب محلي وأونلاين.', 'The original, with widescreen and local or online co-op.'), profile: NESR(['SuperMarioBrosRecomp.exe', 'SuperMarioBrosRecomp']), keys: { ...F('F8', 'F9'), menu: 'Escape' }, online: { type: 'ingame', max: 2, how: t('Netplay من قائمة Esc داخل اللعبة.', 'Netplay, in the game’s Esc menu.') }, need: RETRO },
      { id: 'smas-smb1', shares: 'smas', name: 'All-Stars PC', repo: 'Darhkfox/SuperMarioAllStars', args: ['--game', 'smb1'], why: t('رسوم السوبر نينتندو، وإنجازات وغش ورجوع بالزمن.', 'The Super NES look, with achievements, cheats and rewind.') }] },

  { id: 'smb2j', title: t('سوبر ماريو بروس 2 (المستويات المفقودة)', 'Super Mario Bros. 2 (The Lost Levels)'), short: t('المستويات المفقودة', 'The Lost Levels'), year: 1986, system: 'FDS', scene: 'night', players: 1,
    theme: { a: '#1a1446', b: '#7a4fb3', ground: '#3b5a8c', accent: '#ff8fa3' },
    blurb: t('الجزء اللي نينتندو شافته أصعب من اللازم على باقي العالم. فطر مسموم وهواء يدفك وحفر ما ترحم.', 'The sequel Nintendo thought too cruel to export. Poison mushrooms, gusts of wind and gaps with no mercy.'),
    files: { fds: RAW(t('قرص Super Mario Bros. 2 الياباني ‎.fds', 'Super Mario Bros. 2 (Japan) disk image (.fds)'), ['fds'], { sha1: ['3b8c8998b4887d6dd676965943d69a320738ab9c'] }), smas: SNES(t('روم Super Mario All-Stars أمريكي', 'Super Mario All-Stars ROM, US'), { crc32: ['925637c7'] }) },
    ports: [
      { id: 'smas-smbll', shares: 'smas', name: 'All-Stars PC', repo: 'Darhkfox/SuperMarioAllStars', args: ['--game', 'smbll'], why: t('الأسهل: روم واحد يشغّل أربع ألعاب، وحفظ في أي لحظة.', 'Easiest: one ROM runs four games, and you can save anywhere.') },
      { id: 'smb2jrecomp', name: 'SMB2 Japan FDS Recomp', repo: 'mstan/SuperMarioBros2JapanFDSRecomp', method: 'recomp', status: 'beta', platforms: ['win'], install: 'zip', exe: ['SuperMarioBros2JapanFDSRecomp.exe'], file: 'fds', extra: { bios: { label: t('ملف FDS BIOS من جهازك (8 كيلوبايت)', 'FDS BIOS from your own console (8 KB)'), ext: ['rom', 'bin'], crc32: ['5e607dcf'] } },
        why: t('نسخة الفاميكوم الأصلية بالضبط، وتبي ملف BIOS من جهازك.', 'The exact Famicom Disk original. Needs your own BIOS file.'), profile: (() => { const p = NESR(['SuperMarioBros2JapanFDSRecomp.exe']); p.start.args = ['--no-launcher', '--fds-bios', '{input:bios}', '{input:game}']; return p; })(), keys: { ...F('F8', 'F9'), menu: 'Escape' }, online: { type: 'none' }, need: RETRO }] },

  { id: 'smb2', title: t('سوبر ماريو بروس 2', 'Super Mario Bros. 2 (USA)'), year: 1988, system: 'NES', scene: 'veggie', players: 4,
    theme: { a: '#2a6fdb', b: '#ffd9a0', ground: '#58a83b', accent: '#ff5a4f' },
    blurb: t('اختر ماريو أو لويجي أو تود أو بيتش، واقلع الخضار وارمها على الأعداء.', 'Pick Mario, Luigi, Toad or Peach, then pull vegetables out of the ground and throw them.'),
    files: { rom: NES(t('روم Super Mario Bros. 2 أمريكي (الإصدار الأول)', 'Super Mario Bros. 2 ROM, US (first revision)'), { crc32: ['57ac67af'] }), smas: SNES(t('روم Super Mario All-Stars أمريكي', 'Super Mario All-Stars ROM, US'), { crc32: ['925637c7'] }) },
    ports: [
      { id: 'smas-smb2', shares: 'smas', name: 'All-Stars PC', repo: 'Darhkfox/SuperMarioAllStars', args: ['--game', 'smb2'], why: t('جاهز على طول، مع كوب للاعبين.', 'Ready to go, with two-player co-op.') },
      { id: 'smb2recomp', name: 'SuperMarioBros2Recomp', repo: 'mstan/SuperMarioBros2Recomp', method: 'recomp', status: 'early', platforms: ['win', 'linux'], install: 'source', exe: ['SuperMarioBros2Recomp.exe', 'SuperMarioBros2Recomp'], file: 'rom',
        why: t('كوب لأربعة، كل واحد بشخصيته، بس لازم ينبني مرة وحدة.', 'Four-player co-op, one character each, but it has to be built once.'), profile: NESR(['SuperMarioBros2Recomp.exe', 'SuperMarioBros2Recomp']), keys: { browser: 'F7', rewind: 'F8', menu: 'Escape' }, online: { type: 'ingame', max: 4, how: t('Netplay من قائمة اللعبة. صاحبه يقول ما تجرب للحين.', 'Netplay in the game menu. Its author says it is untested.') }, need: RETRO }] },

  { id: 'smb3', title: t('سوبر ماريو بروس 3', 'Super Mario Bros. 3'), year: 1988, system: 'NES', scene: 'stage', players: 2,
    theme: { a: '#c8102e', b: '#ffb199', ground: '#2b2d42', accent: '#ffd166' },
    blurb: t('الستارة الحمراء وبدلة الراكون وخريطة لكل عالم، وسفن باوزر تنتظرك في الآخر.', 'A red curtain, a raccoon tail, a map for every world and an airship waiting at the end.'),
    files: { rom: NES(t('روم Super Mario Bros. 3 أمريكي Rev 1', 'Super Mario Bros. 3 ROM, US Rev 1')), smas: SNES(t('روم Super Mario All-Stars أمريكي', 'Super Mario All-Stars ROM, US'), { crc32: ['925637c7'] }) },
    ports: [
      { id: 'mushroom', name: 'Mushroom Recompiled', repo: 'gorigamia/mushroomrecompiled', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['MushroomRecompiled.exe'], file: 'rom',
        why: t('النسخة الأصلية بشاشة عريضة حقيقية.', 'The original, in true widescreen.'), own: t('يسألك عن الروم أول مرة، وبعدها يفتح على اللعبة مباشرة.', 'It asks for the ROM once, then always opens straight into the game.'), profile: { start: { program: ['MushroomRecompiled.exe'] } }, keys: { menu: 'Escape', states: 'menu' }, online: { type: 'none' }, need: RETRO },
      { id: 'smas-smb3', shares: 'smas', name: 'All-Stars PC', repo: 'Darhkfox/SuperMarioAllStars', args: ['--game', 'smb3'], why: t('رسوم السوبر نينتندو، وإنجازات وغش.', 'The Super NES look, with achievements and cheats.') }] },

  { id: 'sml', title: t('سوبر ماريو لاند', 'Super Mario Land'), year: 1989, system: 'Game Boy', scene: 'pocket', players: 1,
    theme: { a: '#6d8f2a', b: '#c9dc87', ground: '#2f4a1e', accent: '#e8f5b0' },
    blurb: t('ماريو في جيبك أول مرة: أهرامات وغواصة وطيارة، كلها بأربع درجات أخضر.', 'Mario’s first trip in your pocket: pyramids, a submarine and a plane, all in four shades of green.'),
    files: { gb: RAW(t('روم Super Mario Land ‎.gb', 'Super Mario Land ROM (.gb)'), ['gb'], { sha1: ['3a4ddb39b234a67ffb361ee7abc3d23e0a8b1c89'] }) },
    ports: [{ id: 'smlrecomp', name: 'supermarioland-recomp', repo: 'sp00nznet/supermarioland-recomp', method: 'recomp', status: 'early', platforms: ['win', 'linux'], install: 'source', exe: ['rom.exe', 'rom'], file: 'gb',
      why: t('يشتغل، بس للحين ما أحد ختمه كامل. تبنيه Setup.cmd لحالها مرة وحدة.', 'It plays, but nobody has finished it yet. Its Setup.cmd builds it for you once.'), profile: { start: { program: ['rom.exe', 'rom'] } }, online: { type: 'none' }, need: RETRO }] },

  { id: 'smw', title: t('سوبر ماريو وورلد', 'Super Mario World'), year: 1990, system: 'SNES', scene: 'dino', players: 2,
    theme: { a: '#3a86c8', b: '#ffe8b0', ground: '#d98032', accent: '#7ee081' },
    blurb: t('جزيرة الديناصورات، و96 مخرج، وأول مرة نركب يوشي.', 'Dinosaur Land, 96 exits and the first time anyone rode Yoshi.'),
    files: { rom: SNES(t('روم Super Mario World أمريكي', 'Super Mario World ROM, US'), { sha1: ['6b47bb75d16514b6a476aa0c73a683a2a4c18765'] }) },
    ports: [
      { id: 'smwrecomp', name: 'SuperMarioWorldRecomp', repo: 'mstan/SuperMarioWorldRecomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['SuperMarioWorldRecomp.exe', 'SuperMarioWorldRecomp'], file: 'rom',
        why: t('شاشة عريضة وكوب للاعبين بنفس الوقت.', 'Widescreen, and two players at the same time.'), profile: SNESR(['SuperMarioWorldRecomp.exe', 'SuperMarioWorldRecomp']), keys: { menu: 'Escape' }, online: { type: 'local', max: 2 }, need: RETRO },
      { id: 'snesrevsmw', name: 'snesrev/smw', repo: 'snesrev/smw', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'source', exe: ['smw.exe', 'smw'], file: 'rom',
        why: t('الكلاسيكي المجرب، وفيه عشر خانات حفظ. ينبني مرة وحدة.', 'The proven classic, with ten save slots. Built once.'),
        profile: { start: { program: ['smw.exe', 'smw'] }, config: [{ id: 'main', format: 'ini', file: '{install}/smw.ini' }], saves: ['{install}/saves', '{install}/smw.ini'], settings: [toggle('fullscreen', FULL, 'Graphics/Fullscreen'), slide('scale', t('حجم النافذة', 'Window scale'), 'Graphics/WindowScale', 1, 8, 1, 3), toggle('smooth', t('تنعيم البكسلات', 'Smooth pixels'), 'Graphics/LinearFiltering'), toggle('audio', t('الصوت', 'Sound'), 'Sound/EnableAudio')] },
        keys: { save: 'Shift+F{n}', load: 'F{n}', slots: 10 }, online: { type: 'none' }, need: RETRO }] },

  { id: 'sml2', title: t('سوبر ماريو لاند 2', 'Super Mario Land 2: 6 Golden Coins'), year: 1992, system: 'Game Boy', scene: 'coins', players: 1,
    theme: { a: '#33582f', b: '#a9c46c', ground: '#1f3520', accent: '#ffd94a' },
    blurb: t('واريو سرق قلعة ماريو. اجمع ست عملات ذهبية ورجّعها.', 'Wario has taken Mario’s castle. Collect six golden coins and take it back.'),
    files: { gb: RAW(t('روم Super Mario Land 2 إنجليزي V1.0', 'Super Mario Land 2 ROM, English V1.0'), ['gb'], { sha256: ['5450dce1bd0c073964c374b5b5b5729dce8d00f2e807892c34af32b8bce1392e'] }) },
    ports: [{ id: 'sml2recomp', name: 'SuperMarioLand2Recomp', repo: 'mstan/SuperMarioLand2Recomp', method: 'recomp', status: 'beta', platforms: ['win'], install: 'zip', exe: [], file: 'gb',
      why: t('بألوان DX وشاشة عريضة.', 'In DX colour and widescreen.'), own: t('اختر الروم من شاشته أول مرة.', 'Choose the ROM on its own screen the first time.'), profile: { start: {}, saves: ['{install}/saves'] }, keys: { menu: 'Escape' }, online: { type: 'none' }, need: RETRO }] },

  { id: 'allstars', title: t('سوبر ماريو أول ستارز', 'Super Mario All-Stars'), year: 1993, system: 'SNES', scene: 'quad', players: 2,
    theme: { a: '#1c2a6b', b: '#4a7be0', ground: '#e23b3b', accent: '#ffd23f' },
    blurb: t('أول أربع مغامرات في شريط واحد، برسوم وصوت أجمل.', 'The first four adventures on one cartridge, redrawn and re-scored.'),
    files: { smas: SNES(t('روم Super Mario All-Stars أمريكي (1993)', 'Super Mario All-Stars ROM, US (1993)'), { crc32: ['925637c7'] }), smas25: SNES(t('روم إصدار 25th Anniversary أمريكي', '25th Anniversary ROM, US'), { sha256: ['411c7036750fbc79d60b84602414dbe713074de8204d3c4a5ad762679c103c61'] }) },
    ports: [
      { id: 'smas', name: 'All-Stars PC', repo: 'Darhkfox/SuperMarioAllStars', method: 'recomp', status: 'stable', platforms: ['win'], install: 'zip', asset: { win: 'PC.*\\.zip$' }, exe: ['SuperMarioAllStars.exe'], file: 'smas',
        why: t('شاشة عريضة حقيقية، و82 إنجاز، وغش، ورجوع بالزمن.', 'True widescreen, 82 achievements, cheats and rewind.'),
        profile: { start: { program: ['SuperMarioAllStars.exe'], args: ['--game', 'allstars'] }, place: 'Super Mario All-Stars (USA).sfc', saves: ['{install}/saves', '{install}/smas_port.ini', '{install}/screenshots'] },
        keys: { ...F('F5', 'F8'), menu: 'Escape', cheats: 'Escape' }, ach: 'own', online: { type: 'local', max: 2 }, need: { ...RETRO, os: '10', dx: '11' } },
      { id: 'smas25', name: 'SuperMarioAllStarsRecomp', repo: 'TanookiStudios/SuperMarioAllStarsRecomp', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', asset: { win: 'Windows\\.zip$', linux: 'Linux\\.tar\\.gz$' }, exe: ['SuperMarioAllStars.exe', 'SuperMarioAllStars'], file: 'smas25',
        why: t('لو عندك إصدار الذكرى 25، هذا بورته.', 'For the 25th Anniversary cartridge.'), profile: { ...SNESR(['SuperMarioAllStars.exe', 'SuperMarioAllStars']), saves: ['{install}/saves', '{install}/config.ini'] }, keys: { menu: 'Escape', cheats: 'Escape', states: 'menu' }, online: { type: 'local', max: 2 }, need: RETRO }] },

  { id: 'yoshi', title: t('سوبر ماريو وورلد 2: جزيرة يوشي', 'Super Mario World 2: Yoshi’s Island'), short: t('جزيرة يوشي', 'Yoshi’s Island'), year: 1995, system: 'SNES', scene: 'crayon', players: 1,
    theme: { a: '#7ec8f5', b: '#fff1c9', ground: '#7dbb4e', accent: '#ff8fb8' },
    blurb: t('يوشي يشيل ماريو البيبي على ظهره في عالم مرسوم بألوان الشمع.', 'Yoshi carries baby Mario through a world drawn in crayon.'),
    files: { rom: SNES(t('روم Yoshi’s Island أمريكي 1.0', 'Yoshi’s Island ROM, US 1.0'), { sha1: ['c807f2856f44fb84326fac5b462340dcdd0471f8'], crc32: ['d138f224'] }) },
    ports: [
      { id: 'yi', name: 'SMW2Recomp', repo: 'mpolizel/SMW2Recomp', method: 'recomp', status: 'stable', platforms: ['win'], install: 'zip', asset: { win: 'windows-x64\\.zip$' }, exe: ['SuperMarioWorld2YoshisIslandSNESRecomp.exe'], file: 'rom', startArgs: ['--no-launcher', '--rom', '{input:game}'],
        why: t('فلاتر شاشة، وغش، ويجهز نفسه من الروم بدقايق.', 'Screen filters and cheats. Prepares itself from your ROM in minutes.'), keys: { menu: 'Ctrl+L', cheats: 'Ctrl+L', states: 'menu' }, online: { type: 'ingame', how: t('Netplay من قائمة Ctrl+L.', 'Netplay, in the Ctrl+L menu.') }, need: { ...RETRO, disk: 3 } },
      { id: 'yi2', name: 'YoshisIslandRecomp', repo: 'Zaxaerith/SuperMarioWorld2YoshisIslandRecomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['YoshisIslandRecomp.exe', 'YoshisIslandRecomp'], file: 'rom', why: t('بديل أبسط.', 'A simpler alternative.'), own: t('يفتح على شاشته: اختر الروم واضغط Play.', 'It opens on its own screen: choose the ROM and press Play.'), profile: { start: {}, saves: ['{install}/saves', '{install}/keybinds.ini'] }, online: { type: 'none' }, need: RETRO }] },

  { id: 'sm64', title: t('سوبر ماريو 64', 'Super Mario 64'), year: 1996, system: 'N64', scene: 'castle', players: 16,
    theme: { a: '#2f7de1', b: '#8fd0ff', ground: '#3f9e4d', accent: '#ffcf33' },
    blurb: t('القلعة واللوحات و120 نجمة. أول مرة ماريو يركض بأي اتجاه يبيه، والحين مع أخوياك أونلاين.', 'The castle, the paintings and 120 stars. The first time Mario could run any way he liked, now online with friends.'),
    files: { rom: N64(t('روم Super Mario 64 أمريكي', 'Super Mario 64 ROM, US'), '9bef1128717f958171a4afac3ed78ee2bb4e86ce') },
    ports: [
      { id: 'coopdx', name: 'sm64coopdx', repo: 'coop-deluxe/sm64coopdx', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['sm64coopdx.exe', 'sm64coopdx'], file: 'rom',
        why: t('الأفضل مع الأخويا: كل المراحل متزامنة أونلاين، ومودات Lua.', 'Best with friends: every level synced online, plus Lua mods.'),
        profile: { start: { program: ['sm64coopdx.exe', 'sm64coopdx'] }, place: 'baserom.us.z64', saves: ['{appdata}/sm64coopdx'], settings: [
          { id: 'window', label: FULL, in: 'args', choices: [{ label: t('مثل ما هو', 'As it is'), args: [] }, { label: t('نافذة', 'Window'), args: ['--windowed'] }, { label: FULL, args: ['--fullscreen'] }] },
          { id: 'size', label: t('حجم النافذة', 'Window size'), in: 'args', choices: [{ label: t('مثل ما هو', 'As it is'), args: [] }, ...[[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]].map(([w, h]) => ({ label: `${w} × ${h}`, args: ['--width', String(w), '--height', String(h)] }))] },
          { id: 'intro', label: t('تخطي المقدمة', 'Skip the intro'), in: 'args', choices: [{ label: OFF, args: [] }, { label: ON, args: ['--skip-intro'] }] }] },
        nameArg: ['--playername', '{name}'], mods: { dir: 'mods', base: 'exe', accept: ['lua'], folders: true }, keys: { menu: 'Escape' },
        online: { type: 'direct', max: 16, port: 7777, host: { args: ['--server', '{port}'] }, join: { args: ['--client', '{host}', '{port}'] }, extra: { args: ['--no-discord'] } }, need: { ...RETRO, disk: 1, gl: '3.3', est: ['ram', 'disk', 'gpu', 'gl'] } },
      { id: 'ghostship', name: 'Ghostship', repo: 'HarbourMasters/Ghostship', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['Ghostship.exe', 'Ghostship.appimage'], file: 'rom',
        why: t('الأفضل للعب الفردي، من فريق Ship of Harkinian.', 'Best solo, from the Ship of Harkinian team.'), own: t('أول مرة يسألك تستخدم الروم اللي حطيناه له جنبه، وافق وبس.', 'The first time it asks whether to use the ROM we placed beside it. Just accept.'),
        profile: { start: { program: ['Ghostship.exe', 'Ghostship.appimage'] }, place: 'baserom.us.z64', config: LUS('ghostship.cfg.json'), saves: ['{install}/ghostship.cfg.json', '{install}/Save', '{install}/saves'], settings: [toggle('fullscreen', FULL, 'Window/Fullscreen/Enabled', 'true', 'false', 'false')] },
        mods: { dir: 'mods', base: 'exe', accept: ['o2r', 'otr'] }, keys: { menu: 'Escape' }, online: { type: 'none' }, need: { ...RETRO, disk: 1 } }] },

  { id: 'sma1', title: t('سوبر ماريو أدفانس', 'Super Mario Advance'), year: 2001, system: 'GBA', scene: 'advance', players: 4, theme: { a: '#5b4bd1', b: '#c5b8ff', ground: '#ff7a59', accent: '#ffe066' },
    blurb: t('سوبر ماريو بروس 2 بأصوات وأحجام أكبر، ومعه Mario Bros. لأربعة.', 'Super Mario Bros. 2 with voices and bigger everything, plus four-player Mario Bros.'), files: {}, ports: [], instead: 'smb2' },
  { id: 'sma2', title: t('سوبر ماريو أدفانس 2: سوبر ماريو وورلد', 'Super Mario Advance 2: Super Mario World'), short: t('أدفانس 2: وورلد', 'Advance 2: World'), year: 2001, system: 'GBA', scene: 'advance', players: 1, theme: { a: '#1f9e8f', b: '#c9f5df', ground: '#e8833a', accent: '#fff07c' },
    blurb: t('جزيرة الديناصورات في يدك، ولويجي له قفزته الخاصة.', 'Dinosaur Land in your hands, with Luigi’s own floaty jump.'),
    files: { gba: RAW(t('روم Super Mario Advance 2 أمريكي', 'Super Mario Advance 2 ROM, US'), ['gba'], { sha1: ['5101ddf223d1d918928fe1f306b63a42ada14a5e'] }) },
    ports: [{ id: 'sma2recomp', name: 'SuperMarioAdvance2Recomp', repo: 'mstan/SuperMarioAdvance2Recomp', method: 'recomp', status: 'early', platforms: ['win'], install: 'zip', exe: ['SuperMarioWorldRecomp.exe'], file: 'gba', extra: { bios: { label: t('ملف GBA BIOS من جهازك', 'GBA BIOS from your own console'), ext: ['bin', 'rom'], sha1: ['300c20df6731a33952ded8c436f7f186d25d3492'] } },
      why: t('معاينة مبكرة: لا تعتمد عليه لختم اللعبة للحين.', 'An early preview. Don’t count on finishing the game with it yet.'), profile: GBAR('SuperMarioWorldRecomp.exe'), keys: { save: 'Shift+F{n}', load: 'F{n}', slots: 9 }, online: { type: 'none' }, need: RETRO }] },
  { id: 'sma3', title: t('سوبر ماريو أدفانس 3: جزيرة يوشي', 'Super Mario Advance 3: Yoshi’s Island'), short: t('أدفانس 3: جزيرة يوشي', 'Advance 3: Yoshi'), year: 2002, system: 'GBA', scene: 'advance', players: 1, theme: { a: '#f08a24', b: '#ffe3b8', ground: '#63b04a', accent: '#8be0ff' },
    blurb: t('جزيرة يوشي مع ست مراحل جديدة سرية.', 'Yoshi’s Island with six new secret levels.'), files: {}, ports: [], instead: 'yoshi' },
  { id: 'sma4', title: t('سوبر ماريو أدفانس 4: سوبر ماريو بروس 3', 'Super Mario Advance 4: Super Mario Bros. 3'), short: t('أدفانس 4: ماريو 3', 'Advance 4: Mario 3'), year: 2003, system: 'GBA', scene: 'advance', players: 1, theme: { a: '#d12f3f', b: '#ffc9b5', ground: '#3454a4', accent: '#ffe066' },
    blurb: t('سوبر ماريو 3 بنسخة أدفانس، بأصوات ورسوم مصقولة.', 'Super Mario Bros. 3 reworked for Advance, with voices and polished art.'),
    files: { gba: RAW(t('روم Super Mario Advance 4 أمريكي Rev 1', 'Super Mario Advance 4 ROM, US Rev 1'), ['gba'], { sha1: ['532f3307021637474b6dd37da059ca360f612337'] }) },
    ports: [{ id: 'sma4recomp', name: 'SuperMarioAdvance4Recomp', repo: 'mstan/SuperMarioAdvance4Recomp', method: 'recomp', status: 'early', platforms: ['win'], install: 'zip', exe: ['SuperMarioAdvance4Recomp.exe'], file: 'gba', extra: { bios: { label: t('ملف GBA BIOS من جهازك', 'GBA BIOS from your own console'), ext: ['bin', 'rom'], sha1: ['300c20df6731a33952ded8c436f7f186d25d3492'] } },
      why: t('تجريبي، بشاشة عريضة وتسع خانات حفظ.', 'Experimental, with widescreen and nine save slots.'), profile: GBAR('SuperMarioAdvance4Recomp.exe'), keys: { save: 'Shift+F{n}', load: 'F{n}', slots: 9 }, online: { type: 'none' }, need: RETRO }] },

  { id: 'sunshine', title: t('سوبر ماريو سنشاين', 'Super Mario Sunshine'), year: 2002, system: 'GameCube', scene: 'sea', players: 8,
    theme: { a: '#ff8a3c', b: '#ffd98a', ground: '#1597a8', accent: '#fff3c4' },
    blurb: t('إجازة في جزيرة دلفينو تخرب من أولها. نظّف الجزيرة بمضخة FLUDD، ولين ثمانية أونلاين.', 'A holiday on Isle Delfino goes wrong on day one. Clean the island with FLUDD, with up to eight of you online.'),
    files: { disc: DISC(t('قرص Sunshine أمريكي (GMSE01)', 'US Sunshine disc image (GMSE01)'), ['GMSE01'], 0, ['iso', 'gcm', 'ciso']) },
    ports: [{ id: 'sms', name: 'Super Mario Sunshine PC', repo: 'chasem-dev/sms-launcher', method: 'decomp', status: 'stable', platforms: ['win'], install: 'helper', asset: { win: 'win-portable\\.exe$' }, exe: [], file: 'disc',
      helper: { name: 'SMS Launcher', done: ['SMS-Launcher-Portable/**/sms.exe'], note: t('مرة وحدة بس: يفتح برنامج صاحب البورت ويبني اللعبة من قرصك. بعدها ما تشوفه أبداً، «العب» يدخلك اللعبة على طول.', 'Only once: the port author’s own tool opens and builds the game from your disc. After that you never see it again; Play goes straight into the game.') },
      why: t('يدخل اللعبة مباشرة، مع 60 فريم وشاشة عريضة و4K.', 'Straight into the game, at 60 fps, widescreen and up to 4K.'),
      profile: { start: { program: ['@helper'], args: ['--play'] }, saves: ['{install}/SMS-Launcher-Portable/preferences.json', '{install}/SMS-Launcher-Portable/saves', '{install}/SMS-Launcher-Portable/savestates', '{install}/SMS-Launcher-Portable/bindings.txt'],
        config: [{ id: 'main', format: 'json', file: '{install}/SMS-Launcher-Portable/preferences.json' }], settings: [
          toggle('fullscreen', FULL, 'settings/fullscreen', 'true', 'false', 'false'), pick('resolution', t('الدقة', 'Resolution'), 'settings/resolution', [['1x', '1'], ['2x', '2'], ['3x', '3'], ['4x', '4']], '4'), pick('fps', t('الفريمات', 'Frame rate'), 'settings/frameRate', [['30', '30'], ['60', '60'], ['120', '120']], '60'),
          pick('wide', t('أبعاد الشاشة', 'Aspect ratio'), 'settings/widescreen', [['4:3', '"off"'], ['16:9', '"16:9"'], ['16:10', '"16:10"'], ['21:9', '"21:9"']], '"16:9"'), pick('vsync', VSYNC, 'settings/vsync', [[OFF, '"off"'], [ON, '"on"'], [t('مرن', 'Adaptive'), '"adaptive"']], '"off"'),
          pick('msaa', t('تنعيم الحواف', 'Anti-aliasing'), 'settings/msaa', [[OFF, '0'], ['2x', '2'], ['4x', '4'], ['8x', '8']], '0'), slide('volume', VOL, 'settings/volume', 0, 100, 5, 100), toggle('intro', t('تخطي المقدمة', 'Skip the intro'), 'settings/skipIntro', 'true', 'false', 'false'), toggle('movies', t('تخطي المشاهد', 'Skip cutscenes'), 'settings/skipMovies', 'true', 'false', 'false'),
          toggle('radar', t('رادار الشاين', 'Shine radar'), 'settings/radar', 'true', 'false', 'false'), toggle('hdr', 'HDR', 'settings/hdr', 'true', 'false', 'false')] },
      keys: { ...F('F5', 'F6'), menu: 'F1', mods: 'F1' }, online: { type: 'ingame', max: 8, how: t('من قائمة الإيقاف داخل اللعبة: Multiplayer.', 'In the game’s own pause menu: Multiplayer.') }, need: { ram: [8, 8], gl: '3.3', disk: 6, gpu: ['any', 'dgpu'], est: ['ram', 'disk', 'gpu', 'gl'] } }] },

  { id: 'sm64ds', title: t('سوبر ماريو 64 دي إس', 'Super Mario 64 DS'), year: 2004, system: 'DS', scene: 'twin', players: 1,
    theme: { a: '#2b9bd8', b: '#ffe08a', ground: '#3ba35a', accent: '#ff6f61' },
    blurb: t('القلعة من جديد، بس تبدأ بيوشي، وتفك ماريو ولويجي وواريو، و150 نجمة.', 'The castle again, but you start as Yoshi, rescue Mario, Luigi and Wario, and chase 150 stars.'),
    files: { nds: NDS(t('روم Super Mario 64 DS أوروبي', 'Super Mario 64 DS ROM, Europe'), 'ASMP', { sha1: ['1367529f2cb23e76ef295cb1727333ae8f0a6cd7'] }) },
    ports: [{ id: 'sm64dspc', name: 'SM64DS PC Port', repo: 'tangosdev/sm64ds-pc-port', site: 'https://tangos.dev/downloads', method: 'decomp', status: 'beta', platforms: ['win'], install: 'link', exe: ['walk_window.exe'], file: 'nds',
      why: t('نزّله من موقع صاحبه الرسمي، واربطه هنا مرة وحدة.', 'Download it from its official site, then link it here once.'), profile: { start: {} }, online: { type: 'none' }, need: { ...RETRO, os: '10' } }] },

  { id: 'nsmb', title: t('نيو سوبر ماريو بروس', 'New Super Mario Bros.'), year: 2006, system: 'DS', scene: 'hills', players: 2,
    theme: { a: '#4db8ff', b: '#d9f3ff', ground: '#6abf4b', accent: '#ffb703' },
    blurb: t('رجعة ماريو للجري الجانبي بعد سنين، ومعه الفطر العملاق اللي يكسر كل شي.', 'Mario’s return to side-scrolling, with a Mega Mushroom that flattens everything.'),
    files: { nds: NDS(t('روم New Super Mario Bros. أمريكي', 'New Super Mario Bros. ROM, US'), 'A2DE', { sha256: ['9f67fef1b4c73e966767f6153431ada3751dc1b0da2c70f386c14a5e3017f354'] }) },
    ports: [{ id: 'nsmbds', name: 'NSMB DS Vanilla+', repo: 'xcoffeetommyx/NSMB-DS-VanillaPlus-Releases', method: 'recomp', status: 'beta', platforms: ['win'], install: 'zip', asset: { win: 'Offline-Builder\\.zip$' }, exe: ['Play-VanillaPlus.exe', 'VanillaPlus Builder.exe'], file: 'nds',
      why: t('شاشة وحدة عريضة، وكوب للاعبين. يجهز نفسه من الروم بدون إنترنت.', 'One wide screen and two-player co-op. Prepares itself from your ROM offline.'),
      profile: { prepare: { program: ['powershell'], system: true, args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '{install}/Support/Build-From-ROM.ps1', '-Rom', '{input:game}'], done: ['{install}/Support/native/output/package.json'], label: 'Building the game from your ROM' }, start: { program: ['Play-VanillaPlus.exe'] }, saves: ['{install}/Support/native/saves'] },
      keys: { menu: 'Escape' }, online: { type: 'local', max: 2 }, need: { ram: [8, 8], disk: 6, os: '10', gpu: ['any', 'any'], gl: '4.3', est: ['ram', 'disk', 'gpu', 'gl'] } }] },

  { id: 'galaxy', title: t('سوبر ماريو جالكسي', 'Super Mario Galaxy'), year: 2007, system: 'Wii / Switch', scene: 'space', players: 2,
    theme: { a: '#1b1f5e', b: '#6a4fc9', ground: '#f2b84b', accent: '#ffe27a' },
    blurb: t('اقفز من كوكب لكوكب والجاذبية تلف معك، مع روزالينا واللوما في مرصد المذنبات.', 'Leap from planet to planet while gravity turns with you, alongside Rosalina and the Lumas.'),
    files: { nx: NX(t('مجلد نسختك من السويتش (exefs وromfs)، تحديث 1.2.0 أو 1.3.1', 'Your Switch copy extracted (exefs + romfs), update 1.2.0 or 1.3.1')), disc: DISC(t('قرص Galaxy للوي، مراجعة 0', 'Wii Galaxy disc image, revision 0'), ['RMGE01', 'RMGP01', 'RMGJ01'], 0) },
    ports: [
      { id: 'supernova1', name: 'SuperNova1', repo: 'gminustwo/SuperNova1', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['nova1recomp.exe', 'SuperNova1.AppImage'], file: 'nx', startArgs: ['--play'],
        why: t('الأكمل: إعداداته ومودات وإنجازات RetroAchievements وتعريب.', 'The most complete: settings, mods, RetroAchievements and an Arabic translation.'), mods: { dir: 'mods/smg1', base: 'exe', accept: ['zip'], folders: true }, keys: { menu: 'F1', cheats: 'F1' }, ra: { mode: 'casual', game: 189 },
        ar: { by: t('هشام (Arabic Hesham)', 'Arabic Hesham'), page: 'https://arabichesham.com/games/super-mario-galaxy', url: 'https://github.com/7akeem0/Arabic_Hesham-Downloads/releases/download/localizations-2026-09/Arabic_Hesham_Super_Mario_Galaxy.zip', sha256: 'ffca49d2ba27a7e9d9c6bf2ca9134b75ef5c98c337ff295b71f965992ef991f0', size: 16688986, made: '1.0.0', lang: 'en', scope: t('الحوارات والقوائم وأسماء المجرات وقصة روزالينا والشعار.', 'Dialogue, menus, galaxy names, Rosalina’s storybook and the logo.') },
        online: { type: 'none' }, need: { ram: [8, 8], vk: '1.1', cpu: ['sse42', 'avx2'], disk: 4, os: '10', gpu: ['any', 'dgpu'], est: ['gpu'] } },
      { id: 'nebula', name: 'Nebula', repo: 'keepvaibin/nebula', method: 'decomp', status: 'stable', platforms: ['win'], install: 'helper', asset: { win: 'Setup\\.exe$' }, exe: ['Nebula.exe'], file: 'disc',
        helper: { name: 'Nebula Setup', find: ['{local}/Programs/Nebula'], done: ['**/Nebula.exe'], note: t('مرة وحدة بس: برنامج التثبيت يجهز اللعبة من قرص الوي. بعدها «العب» يدخلك اللعبة على طول.', 'Only once: its setup prepares the game from your Wii disc. After that, Play goes straight into the game.') },
        why: t('لو عندك قرص الوي بدل السويتش، مع DLSS وFSR.', 'If you have the Wii disc instead of Switch, with DLSS and FSR.'), profile: { start: {}, saves: [] }, keys: { menu: 'F1' }, online: { type: 'none' }, need: { ram: [4, 8], cpu: ['sse42', 'avx2'], dx: '11', disk: 6, gpu: ['any', 'dgpu'], est: ['disk', 'gpu'] } }] },

  { id: 'nsmbw', title: t('نيو سوبر ماريو بروس وي', 'New Super Mario Bros. Wii'), year: 2009, system: 'Wii', scene: 'hills', players: 4,
    theme: { a: '#19a7e0', b: '#b5ecff', ground: '#58b947', accent: '#ff4d4d' },
    blurb: t('أربعة لاعبين على شاشة وحدة، كل واحد يدف الثاني بالغلط، أو يمكن مو بالغلط.', 'Four players on one screen, all bumping into each other by accident. Probably by accident.'),
    files: { disc: DISC(t('قرص اللعبة مراجعة 1 (أمريكي أو أوروبي)', 'Disc image revision 1 (US or EU)'), ['SMNE01', 'SMNP01'], 1) },
    ports: [
      { id: 'nsmbwc', name: 'NSMBWiicompiled', repo: 'ral1009/NSMBWiicompiled', method: 'recomp', status: 'beta', platforms: ['win'], install: 'zip', exe: ['NSMBWCompiled.exe'], file: 'disc', why: t('لين 240 فريم و4K، وكل إعداداته من هنا.', 'Up to 240 fps and 4K, with every setting right here.'), keys: { menu: 'F10' }, online: { type: 'local', max: 4 }, need: { ram: [4, 8], cpu: ['sse42', 'avx2'], dx: '12', os: '10', disk: 5, gpu: ['any', 'any'], est: ['ram', 'disk'] } },
      { id: 'nsmbwmp', name: 'NSMB Wii Multiplayer', repo: 'WitherBlitz/NSMB-Wii-Recompilation', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', asset: { win: 'windows-x64\\.zip$', linux: 'linux.*(x64|x86_64)' }, exe: ['NSMBW.exe', 'NSMBW'], file: 'disc', fileIds: ['SMNE01'],
        why: t('للعب من بيوت مختلفة: LAN أو Tailscale. قرص أمريكي بس.', 'For playing apart: LAN or Tailscale. US disc only.'), own: t('يسألك عن القرص أول مرة.', 'It asks for the disc once.'), profile: { start: { program: ['NSMBW.exe', 'NSMBW'] } }, keys: { menu: 'F10', cheats: 'F10', states: null },
        online: { type: 'lan', max: 4, how: t('من شاشة اختيار الملف: Couch / LAN ثم LAN، والمضيف Create Room والباقي Join. لازم كلكم على نفس الشبكة أو نفس Tailscale.', 'On the file screen choose Couch / LAN, then LAN. The host picks Create Room, everyone else Join. All players must share a network or a Tailscale tailnet.') }, need: { ram: [8, 8], disk: 5, gpu: ['any', 'any'], est: ['ram', 'disk', 'gpu'] } }] },

  { id: 'galaxy2', title: t('سوبر ماريو جالكسي 2', 'Super Mario Galaxy 2'), year: 2010, system: 'Wii / Switch', scene: 'space2', players: 2,
    theme: { a: '#0d3b66', b: '#1fa2a6', ground: '#e4572e', accent: '#b8f2c8' },
    blurb: t('مجرات أكثر وأفكار أغرب، ويوشي معك هالمرة، على سفينة شكلها راس ماريو.', 'More galaxies, stranger ideas and Yoshi along for the ride, on a ship shaped like Mario’s head.'),
    files: { nx: NX(t('مجلد نسختك من السويتش (exefs وromfs)، تحديث 1.2.0 أو 1.4.0', 'Your Switch copy extracted (exefs + romfs), update 1.2.0 or 1.4.0')), disc: DISC(t('قرص Galaxy 2 للوي', 'Wii Galaxy 2 disc image'), ['SB4E01', 'SB4P01', 'SB4J01', 'SB4W01'], null) },
    ports: [
      { id: 'supernova2', name: 'SuperNova2', repo: 'gminustwo/SuperNova2', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['nova2recomp.exe', 'SuperNova2.AppImage'], file: 'nx', startArgs: ['--play'],
        why: t('الأكمل: مودات وإنجازات RetroAchievements وتعريب.', 'The most complete: mods, RetroAchievements and an Arabic translation.'), mods: { dir: 'mods/smg2', base: 'exe', accept: ['zip'], folders: true }, keys: { menu: 'F1', cheats: 'F1' }, ra: { mode: 'casual', game: 190 },
        ar: { by: t('هشام (Arabic Hesham)', 'Arabic Hesham'), page: 'https://arabichesham.com/games/super-mario-galaxy-2', url: 'https://github.com/7akeem0/Arabic_Hesham-Downloads/releases/download/localizations-2026-09/Arabic_Hesham_Super_Mario_Galaxy_2.zip', sha256: '84ff33f67b4032501ced9f9b5e961cf4c3154fa2169263d7df829108f76cd774', size: 13006558, made: '1.0.0', lang: 'en', scope: t('الحوارات والقوائم وأسماء المجرات.', 'Dialogue, menus and galaxy names.') },
        online: { type: 'none' }, need: { ram: [8, 8], vk: '1.1', cpu: ['sse42', 'avx2'], disk: 4, os: '10', gpu: ['any', 'dgpu'], est: ['gpu'] } },
      { id: 'faceship', name: 'FaceShip', repo: 'tangerineturtle1/Faceship', method: 'recomp', status: 'stable', platforms: ['win'], install: 'zip', asset: { win: '^FaceShip-v?[\\d.]+-windows-x64\\.zip$' }, exe: ['FaceShip.exe', 'FaceShip'], file: 'disc',
        warn: t('يبني اللعبة على جهازك ويحتاج أدوات مايكروسوفت، تقريباً 5 جيجا. وفيه مستودعات تقلد الاسم، هذا الرابط هو الأصلي.', 'Builds the game on your PC and needs Microsoft build tools, about 5 GB. Look-alike repositories exist; this link is the original.'),
        why: t('لقرص الوي، مع إضاءة Path Tracing.', 'For the Wii disc, with path-traced lighting.'), online: { type: 'none' }, need: { ram: [16, 32], disk: 20, os: '10', vk: '1.3', gpu: ['dgpu', 'dgpu'], cpu: ['avx2', 'avx2'], est: ['ram', 'gpu', 'cpu', 'disk'] } }] },

  { id: '3dland', title: t('سوبر ماريو 3D لاند', 'Super Mario 3D Land'), year: 2011, system: '3DS', scene: 'diorama', players: 2,
    theme: { a: '#38b6ff', b: '#fff3c9', ground: '#62b34a', accent: '#ff9f43' },
    blurb: t('مراحل صغيرة مرتبة مثل علبة ألعاب، وبدلة التانوكي راجعة.', 'Tight little levels like dioramas, and the Tanooki suit is back.'),
    files: { ctr: CTR(t('نسختك المفكوكة التشفير من Super Mario 3D Land', 'Your decrypted dump of Super Mario 3D Land'), ['0004000000054000', '0004000000053f00', '0004000000054100', '0004000000089d00', '0004000000089e00']) },
    ports: [{ id: '3dnewland', name: '3DNewLand', repo: 'gminustwo/3DNewLand', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['3dnewland.exe', '3dnewland-x86_64.AppImage'], file: 'ctr',
      why: t('يفتح على اللعبة مباشرة، وفيه حفظ لحظي وغش وكوب أونلاين.', 'Opens straight into the game, with save states, cheats and online co-op.'), mods: { dir: 'recompdata/user/mods', base: 'exe', folders: true, accept: ['zip'] }, keys: { pad: { save: ['back', 'rb'], load: ['back', 'lb'] }, menu: 'F1', cheats: 'F1', states: 'menu' },
      online: { type: 'ingame', max: 2, how: t('F1 ثم CO-OP: المضيف يعطي كود الغرفة، والثاني يكتبه.', 'F1, then CO-OP: the host shares a room code and the friend types it.') }, need: { ram: [8, 8], vk: '1.1', disk: 3, gpu: ['any', 'any'], est: ['ram', 'disk', 'gpu', 'vk'] } }] },

  { id: 'nsmb2', title: t('نيو سوبر ماريو بروس 2', 'New Super Mario Bros. 2'), year: 2012, system: '3DS', scene: 'gold', players: 1,
    theme: { a: '#c98a12', b: '#ffe9a3', ground: '#8a5a00', accent: '#fff3a0' },
    blurb: t('الهدف مليون عملة. كل شي يتحول ذهب.', 'The goal is one million coins. Everything turns to gold.'),
    files: { ctr: CTR(t('نسختك الأوروبية المفكوكة التشفير', 'Your decrypted European dump'), null) },
    ports: [{ id: 'nsmb2recomp', name: 'NSMB2 Recompiled', repo: 'Okxmir/new-super-mario-bros-2-recompiled', method: 'recomp', status: 'early', platforms: ['win'], install: 'source', exe: ['NewSuperMarioBros2.exe'], file: 'ctr',
      why: t('شاشة وحدة عريضة ودقة أعلى. لازم ينبني مرة بأدوات Visual Studio.', 'One wide screen and higher resolution. Has to be built once with Visual Studio.'), profile: { start: { program: ['NewSuperMarioBros2.exe'] }, saves: ['{install}/userdata'] }, online: { type: 'none' }, need: { ...RETRO, ram: [8, 8], disk: 4 } }] },

  { id: 'nsmbu', title: t('نيو سوبر ماريو بروس يو ديلوكس', 'New Super Mario Bros. U Deluxe'), year: 2012, system: 'Wii U / Switch', scene: 'hills', players: 4,
    theme: { a: '#2d9cdb', b: '#ffe5b4', ground: '#4caf50', accent: '#ff7eb6' },
    blurb: t('خريطة وحدة كبيرة وسنجاب طاير وتوديت، ولين أربعة مع بعض.', 'One big map, a flying squirrel suit, Toadette, and up to four together.'),
    files: { nx: NX(t('مجلد نسختك من السويتش، 1.0.0 أو 1.0.2', 'Your Switch copy extracted, 1.0.0 or 1.0.2'), ['nup']), wiiu: WIIU(t('نسختك من Wii U: مجلد أو ‎.wua', 'Your Wii U copy: a folder or .wua'), ['wua', 'wud', 'wux']) },
    ports: [
      { id: 'reluxe', name: 'Reluxe', repo: 'gminustwo/reluxe', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['reluxe.exe', 'Reluxe.AppImage'], file: 'nx', why: t('نسخة ديلوكس، لين 240 فريم، والغش من هنا.', 'The Deluxe version, up to 240 fps, with cheats right here.'), keys: { menu: 'F1', cheats: 'F1' },
        online: { type: 'ingame', max: 4, how: t('من شاشة بداية Reluxe: Online co-op، وتشاركون كود من ست خانات.', 'Online co-op on Reluxe’s start screen, sharing a six-character code.') }, need: { ram: [8, 8], vk: '1.3', cpu: ['sse42', 'avx2'], disk: 4, gpu: ['any', 'dgpu'], est: ['gpu'] } },
      { id: 'nsmburecomp', name: 'NSMBU Recomp', repo: 'nsmbu-recomp/nsmbu-recomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['NSMBU.exe', 'nsmbu-launcher'], file: 'wiiu', why: t('لنسخة Wii U، مع خمس خانات حفظ لحظي وغش.', 'For the Wii U version, with five save-state slots and cheats.'), keys: { save: 'Shift+F{n}', load: 'F{n}', slots: 5, menu: 'F12', cheats: 'F12' }, online: { type: 'local', max: 4 }, need: { ram: [8, 8], vk: '1.1', os: '10', disk: 28, gpu: ['any', 'any'], est: ['ram', 'gpu', 'disk'] } }] },

  { id: '3dworld', title: t('سوبر ماريو 3D وورلد + غضب باوزر', 'Super Mario 3D World + Bowser’s Fury'), short: t('3D وورلد + غضب باوزر', '3D World + Bowser’s Fury'), year: 2013, system: 'Switch', scene: 'kingdom', players: 4,
    theme: { a: '#ff5d8f', b: '#ffd6a5', ground: '#38b48b', accent: '#ffe14d' },
    blurb: t('بدلة القطة تتسلق كل شي، ومعها جزيرة مفتوحة وباوزر عملاق يغضب كل شوي.', 'A cat suit that climbs anything, plus an open island where a giant Bowser keeps losing his temper.'),
    files: { nx: NX(t('مجلد نسختك من السويتش، 1.0.0 أو 1.2.2', 'Your Switch copy extracted, 1.0.0 or 1.2.2'), ['nup']) },
    ports: [{ id: '3dnewworld', name: '3DNewWorld', repo: 'gminustwo/3dnew-world', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['3dnewworld.exe', '3DNewWorld.AppImage'], file: 'nx',
      why: t('أكثر من أربعين إعداد من هنا، وكوب لأربعة محلي وأونلاين.', 'More than forty settings right here, and four-player co-op local or online.'), mods: { dir: 'mods', base: 'exe', folders: true }, keys: { menu: 'F1', cheats: 'F1' },
      arNote: { by: t('الحلم المتجدد', 'Eternal Dream'), page: 'https://etrdream.com/game/super-mario-3d-world-bowsers-fury/', made: '1.1.0' },
      online: { type: 'ingame', max: 4, how: t('من قائمة اللعبة: Local/Online ثم Online Play، وشاركوا الكود.', 'In the game menu: Local/Online, then Online Play, and share the code.') }, need: { ram: [8, 16], vk: '1.3', cpu: ['sse42', 'avx2'], disk: 4, gpu: ['any', 'dgpu'], est: ['gpu'] } }] },

  { id: 'smm', title: t('سوبر ماريو ميكر', 'Super Mario Maker'), year: 2015, system: 'Wii U', scene: 'grid', players: 1,
    theme: { a: '#ffc93c', b: '#fff3d1', ground: '#e8505b', accent: '#2f6fed' },
    blurb: t('الحين دورك: ابن المرحلة بنفسك، وخل غيرك يتعذب فيها.', 'Your turn: build the level yourself, then watch someone else suffer through it.'),
    files: { wiiu: WIIU(t('مجلد نسختك الأوروبية من Wii U مفكوك', 'Your European Wii U copy, unpacked')) },
    ports: [{ id: 'smmnative', name: 'super-mario-maker-native', repo: 'SirWinstonChurchillTheFirst/super-mario-maker-native', method: 'recomp', status: 'early', platforms: ['win', 'linux'], install: 'source', exe: [], file: 'wiiu',
      why: t('يبني نفسه من نسختك بأمر واحد، ويحتاج ملفات Mii من جهازك.', 'Builds from your copy with one command, and needs the Mii files from your console.'), profile: { start: {} }, online: { type: 'none' }, need: { ram: [8, 16], cpu: ['avx2', 'avx2'], vk: '1.1', os: '10', disk: 6, gpu: ['any', 'dgpu'], est: ['gpu', 'vk'] } }] },

  { id: 'odyssey', title: t('سوبر ماريو أوديسي', 'Super Mario Odyssey'), year: 2017, system: 'Switch', scene: 'city', players: 2,
    theme: { a: '#2a1a5e', b: '#ff8c61', ground: '#1f1b3a', accent: '#ffd35c' },
    blurb: t('سافر بالقبعة الطايرة من مملكة لمملكة، وارمِ كابي على أي شي وصِر هو.', 'Fly from kingdom to kingdom, throw Cappy at almost anything, and become it.'),
    files: { nx: NX(t('مجلد نسختك من السويتش 1.0.0 (exefs وromfs)', 'Your Switch copy extracted, 1.0.0 (exefs + romfs)')) },
    ports: [
      { id: 'odysseyrecomp', name: 'Odyssey Recomp', repo: 'rwwo8/OdysseyRecomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['OdysseyRecomp.exe', 'OdysseyRecomp.sh'], file: 'nx',
        why: t('لين 8K و240 فريم، ومودات وتعريب، وكل إعداداته من هنا.', 'Up to 8K and 240 fps, with mods, an Arabic translation, and every setting right here.'), mods: { dir: 'mods', base: 'exe', folders: true }, keys: { menu: 'F1' },
        ar: { by: t('هشام (Arabic Hesham)', 'Arabic Hesham'), page: 'https://arabichesham.com/games/super-mario-odyssey', url: 'https://github.com/7akeem0/Arabic_Hesham-Downloads/releases/download/localizations-2026-09/Arabic_Hesham_Super_Mario_Odyssey.zip', sha256: 'e74e8ae980cc8382d4dbc2b9087700eb25b7c775863e7469e81e660dab1a089d', size: 1460093, made: null, lang: 'en', scope: t('الحوارات والقوائم وأسماء الأقمار والخريطة.', 'Dialogue, menus, moon names and the map.') },
        online: { type: 'local', max: 2 }, need: { ...SWITCH_NEED, cpu: ['avx2', 'avx2'], os: '10', disk: 7 } },
      { id: 'superodyssey', name: 'Super Odyssey PC Recomp', repo: 'GiovanniBorrelli/super-odyssey-pc-recomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['SuperOdysseyRecomp.exe', 'Super.Odyssey.PC.Recomp-linux-x86_64.AppImage'], file: 'nx',
        why: t('يقبل 1.4.1 بعد، وفيه DLSS وFSR 4 وXeSS.', 'Also takes 1.4.1, with DLSS, FSR 4 and XeSS.'), mods: { dir: 'mods', base: 'exe', folders: true }, keys: { menu: 'F1' }, arFrom: 'odysseyrecomp', online: { type: 'local', max: 2 }, need: { ...SWITCH_NEED, os: '10', disk: 12 } }] },

  { id: 'smm2', title: t('سوبر ماريو ميكر 2', 'Super Mario Maker 2'), year: 2019, system: 'Switch', scene: 'grid', players: 4,
    theme: { a: '#f7b32b', b: '#ffe9c7', ground: '#2d3047', accent: '#e84855' },
    blurb: t('منحدرات وعواصف رملية وأدوات أكثر، ومعها قصة من مئة مرحلة.', 'Slopes, sandstorms and more parts, plus a hundred-level story.'),
    files: { nx: NX(t('مجلد نسختك من السويتش 3.0.3', 'Your Switch copy extracted, 3.0.3'), ['nup', 'nsp', 'xci']) },
    ports: [
      { id: 'smm2dx', name: 'smm2-dx', repo: 'sometimes-steve/smm2-dx', method: 'recomp', status: 'beta', platforms: ['win'], install: 'zip', exe: ['smm2-dx-windows-x64.exe'], file: 'nx', why: t('معمول للأونلاين عبر OpenCourse World.', 'Built for online play through OpenCourse World.'), keys: { menu: 'F1' }, online: { type: 'ingame', how: t('F1 ثم Online، بحساب OpenCourse World.', 'F1, then Online, with an OpenCourse World account.') }, need: { ...SWITCH_NEED, est: ['ram', 'vk', 'cpu', 'disk', 'gpu'] } },
      { id: 'smm2recomp', name: 'SMM2 Recomp', repo: 'smm2recomp/smm2recomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', asset: { win: 'windows-x86_64\\.zip$', linux: 'linux.*x86_64' }, exe: [], file: 'nx', why: t('بديل، ومعه حزمة مراحل تلعب بدون نت.', 'An alternative, with an offline course pack.'), own: t('يطلب ملفاتك من شاشته أول مرة.', 'It asks for your files on its own screen the first time.'), profile: { start: {} }, online: { type: 'none' }, need: { ...SWITCH_NEED, est: ['ram', 'disk', 'gpu'] } }] },

  { id: 'wonder', title: t('سوبر ماريو بروس ووندر', 'Super Mario Bros. Wonder'), year: 2023, system: 'Switch', scene: 'flower', players: 4,
    theme: { a: '#7b2ff7', b: '#f9a8ff', ground: '#19b38a', accent: '#ffe14d' },
    blurb: t('المس زهرة الووندر وتنقلب المرحلة فوق تحت: مواسير تمشي وفيلة تقفز.', 'Touch a Wonder Flower and the level turns inside out: pipes walk, and Mario is an elephant.'),
    files: { nx: NX(t('مجلد نسختك من السويتش (1.0.0 أو 1.2.1)', 'Your Switch copy extracted (1.0.0 or 1.2.1)')), nx2: NX(t('نسخة Switch 2: ‎.nup أو مجلد', 'Switch 2 Edition: a .nup or folder'), ['nup']) },
    ports: [
      { id: 'superwonders', name: 'SuperWonders', repo: 'vfjoo888/SuperWonders', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['wonder.exe'], builder: ['Start WonderBuilder.cmd'], file: 'nx',
        warn: t('لا تنسخ أي أمر PowerShell من التعليقات، صاحب المشروع نفسه محذر منها.', 'Never paste PowerShell commands from comments; the project itself warns about them.'), own: t('أول مرة تختار ملفاتك وتضغط Build game، وبعدها يشتغل wonder.exe على طول.', 'The first time you choose your files and press Build game. After that wonder.exe starts directly.'),
        why: t('لنسخة السويتش الأولى، وقوائم البورت نفسها بالعربي.', 'For the original Switch version. The port’s own menus speak Arabic.'), profile: { start: { program: ['wonder.exe'] } }, keys: { menu: 'F1', cheats: 'F1' }, arUi: true, online: { type: 'ingame', how: t('Nextendo Online من قائمة F1.', 'Nextendo Online, from the F1 menu.') }, need: { ...SWITCH_NEED, ram: [16, 32], cpu: ['sse42', 'avx2'], disk: 12, est: ['disk', 'gpu'] } },
      { id: 'wondershot', name: 'Wondershot', repo: 'Kendoismebutmaybenot/wondershot', method: 'recomp', status: 'early', platforms: ['win', 'linux'], install: 'zip', exe: ['WondershotBuilder.exe', 'Wondershot-Builder-x86_64.AppImage'], file: 'nx2',
        why: t('لنسخة Switch 2، مع DLSS وأونلاين بغرف.', 'For the Switch 2 Edition, with DLSS and online rooms.'), keys: { menu: 'F1', cheats: 'F1' }, online: { type: 'ingame', how: t('F1 ثم Online، وبعدها Play via Local Wireless من Bellabel Park.', 'F1, then Online, then Play via Local Wireless in Bellabel Park.') }, need: { ...SWITCH_NEED, disk: 14, est: ['ram', 'cpu', 'disk', 'gpu', 'vk'] } }] }
];

// Ports that are one program shared by several games keep one install.
const byId = Object.fromEntries(games.flatMap((g) => g.ports).map((p) => [p.id, p]));
for (const g of games) g.ports = g.ports.map((p) => {
  if (!p.shares) return p;
  const { profile, online, ...base } = byId[p.shares];
  return { ...base, ...p, home: p.shares, online, file: 'smas', profile: { ...profile, start: { ...profile.start, args: p.args } }, args: undefined, shares: undefined };
});
for (const p of games.flatMap((g) => g.ports)) if (p.arFrom) { p.ar = byId[p.arFrom].ar; delete p.arFrom; }
fs.writeFileSync(path.join(__dirname, '../catalog/catalog.json'), JSON.stringify({ schema: 2, verified: VERIFIED, games }, null, 1) + '\n');
console.log(games.length, 'games', games.flatMap((g) => g.ports).length, 'ports', games.filter((g) => !g.ports.length).map((g) => g.id));
