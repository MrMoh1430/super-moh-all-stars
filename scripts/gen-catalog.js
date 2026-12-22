// The catalog is written here (easier to read than raw JSON) and emitted to catalog/catalog.json.
// Every fact comes from the port's own README, read on VERIFIED.
const fs = require('fs'), path = require('path');
const VERIFIED = '2026-12-22';
const t = (ar, en) => ({ ar, en });

const N64 = (label, ...sha1) => ({ kind: 'n64', label, sha1, ext: ['z64', 'n64', 'v64'] });
const DISC = (label, ids, rev) => ({ kind: 'disc', label, ids, rev, ext: ['iso', 'gcm', 'ciso', 'rvz', 'wia', 'wbfs'] });
const SWITCH = (label) => ({ kind: 'folder', label });

const LUS = (cfg) => ({ type: 'json', file: cfg, keys: { fullscreen: 'Window.Fullscreen.Enabled', width: 'Window.Width', height: 'Window.Height' } });
const INGAME = (key) => ({ type: 'ingame', key });

const games = [
  {
    id: 'sm64', title: t('سوبر ماريو 64', 'Super Mario 64'), year: 1996, system: 'N64', scene: 'castle',
    theme: { a: '#2f7de1', b: '#8fd0ff', ground: '#3f9e4d', accent: '#ffcf33' },
    blurb: t('القلعة واللوحات و120 نجمة، لحالك أو مع أخوياك أونلاين.', 'The castle, the paintings and 120 stars, alone or online with friends.'),
    files: { rom: N64(t('روم Super Mario 64 أمريكي أو ياباني', 'Super Mario 64 ROM, US or JP'), '9bef1128717f958171a4afac3ed78ee2bb4e86ce', '8a20a5c83d6ceb0f0506cfc9fa20d8f438cafe51') },
    ports: [
      { id: 'coopdx', name: 'sm64coopdx', repo: 'coop-deluxe/sm64coopdx', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['sm64coopdx.exe', 'sm64coopdx'], file: 'rom', fileNote: t('أول تشغيل يطلب منك الروم الأمريكي مرة وحدة.', 'It asks for the US ROM once, on first start.'),
        why: t('الأفضل للعب مع الأخويا: كل المراحل متزامنة أونلاين ومودات Lua.', 'Best with friends: every level synced online, plus Lua mods.'),
        settings: { type: 'args', map: { fullscreen: { on: ['--fullscreen'], off: ['--windowed'] }, width: ['--width', '{v}'], height: ['--height', '{v}'], skipIntro: { on: ['--skip-intro'] }, playerName: ['--playername', '{v}'] } },
        mods: { dir: 'mods', base: 'exe', accept: ['lua'], folders: true },
        online: { type: 'direct', max: 16, port: 7777, host: { args: ['--server', '{port}'] }, join: { args: ['--client', '{host}', '{port}'] }, extra: { args: ['--no-discord'] } } },
      { id: 'ghostship', name: 'Ghostship', repo: 'HarbourMasters/Ghostship', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['Ghostship.exe', 'Ghostship.appimage'], file: 'rom', fileNote: t('أول تشغيل يطلب منك الروم.', 'It asks for the ROM on first start.'),
        why: t('الأفضل للعب الفردي: من فريق Ship of Harkinian، بقائمة إعدادات كاملة.', 'Best solo: from the Ship of Harkinian team, with a full settings menu.'),
        settings: LUS('ghostship.cfg.json'), mods: { dir: 'mods', base: 'exe', accept: ['o2r', 'otr'] }, online: { type: 'none' } }
    ]
  },
  {
    id: 'sunshine', title: t('سوبر ماريو سنشاين', 'Super Mario Sunshine'), year: 2002, system: 'GameCube', scene: 'sea',
    theme: { a: '#ff8a3c', b: '#ffd98a', ground: '#1597a8', accent: '#fff3c4' },
    blurb: t('جزيرة دلفينو و120 شاين، وأونلاين لين 8 لاعبين.', 'Isle Delfino and its Shines, with online play for up to eight.'),
    files: { disc: { ...DISC(t('نسخة قرص Sunshine أمريكية (GMSE01)', 'US Sunshine disc image (GMSE01)'), ['GMSE01'], 0), ext: ['iso', 'gcm', 'ciso'] } },
    ports: [
      { id: 'smslauncher', name: 'SMS Launcher', repo: 'chasem-dev/sms-launcher', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'exe', asset: { win: 'win-portable\\.exe$', linux: '\\.AppImage$' }, exe: [], file: 'disc',
        why: t('الأسهل: يجهز لك بورت Sunshine بنفسه من نسختك.', 'Easiest: it builds the Sunshine port for you from your own disc.'),
        settings: INGAME('Settings'), online: { type: 'ingame', max: 8, how: t('زر Multiplayer داخل SMS Launcher.', 'The Multiplayer button inside SMS Launcher.') } },
      { id: 'smsport', name: 'sms-pc-port', repo: 'chasem-dev/sms-pc-port', method: 'decomp', status: 'beta', platforms: ['win', 'linux'], install: 'source', exe: ['sms.exe', 'sms', 'sms-standalone.exe', 'sms-standalone'], cwdMarker: 'settings.txt', file: 'disc', filePass: { env: 'SMS_DISC_IMAGE' },
        why: t('تحكم كامل من هنا: اربط ملف sms.exe اللي جهزه SMS Launcher.', 'Full control from here: link the sms.exe that SMS Launcher built.'),
        settings: { type: 'env', map: { fullscreen: { on: { SMS_FULLSCREEN: '1' }, off: { SMS_FULLSCREEN: '0' } }, vsync: { on: { SMS_VSYNC: '1' }, off: { SMS_VSYNC: '0' } }, scale: { SMS_GX_SCALE: '{v}' }, msaa: { SMS_MSAA: '{v}' }, fps: { SMS_FRAME_RATE: '{v}' }, widescreen: { SMS_WIDESCREEN: '{v}' }, volume: { SMS_VOLUME: '{v}' }, skipIntro: { on: { SMS_SKIP_INTRO: '1' } } }, choices: { fps: ['30', '60', '120'], widescreen: ['16:9', '16:10', '21:9'] } },
        mods: { dir: 'mods', base: 'marker', folders: true, protect: ['textures', 'languages', 'characters', 'maps'] },
        online: { type: 'direct', max: 8, port: 24002, udp: true, host: { env: { SMS_MULTIPLAYER: 'host', SMS_MULTIPLAYER_PORT: '{port}', SMS_MULTIPLAYER_NAME: '{name}' } }, join: { env: { SMS_MULTIPLAYER: 'join', SMS_MULTIPLAYER_ADDRESS: '{hostport}', SMS_MULTIPLAYER_NAME: '{name}' } } } }
    ]
  },
  {
    id: 'galaxy', title: t('سوبر ماريو جالكسي', 'Super Mario Galaxy'), year: 2007, system: 'Wii / Switch', scene: 'space',
    theme: { a: '#1b1f5e', b: '#6a4fc9', ground: '#f2b84b', accent: '#ffe27a' },
    blurb: t('من كوكب لكوكب مع روزالينا واللوما.', 'Planet to planet with Rosalina and the Lumas.'),
    files: {
      disc: DISC(t('نسخة قرص Galaxy للوي، مراجعة 0 (أمريكي أو أوروبي أو ياباني)', 'Wii Galaxy disc image, revision 0 (US, EU or JP)'), ['RMGE01', 'RMGP01', 'RMGJ01'], 0),
      nx: SWITCH(t('مجلد نسختك من إصدار السويتش (1.2.0 أو 1.3.1) مفكوك', 'Extracted folder of your Switch copy (1.2.0 or 1.3.1)'))
    },
    ports: [
      { id: 'nebula', name: 'Nebula', repo: 'keepvaibin/nebula', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'exe', asset: { win: 'Setup\\.exe$', linux: '\\.AppImage$' }, exe: ['Nebula.exe'], file: 'disc', fileNote: t('برنامج التثبيت يطلب القرص مرة وحدة.', 'Its installer asks for the disc once.'),
        why: t('يشتغل على نسخة الوي، مع DLSS وFSR ومودات بصيغة luma.', 'Runs from the Wii disc, with DLSS, FSR and .luma mods.'), settings: INGAME('F1'), online: { type: 'none' } },
      { id: 'supernova1', name: 'SuperNova1', repo: 'gminustwo/SuperNova1', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['nova1recomp.exe'], file: 'nx', playArgs: ['--play'],
        why: t('فيه إنجازات RetroAchievements، ويبي نسخة السويتش.', 'Has RetroAchievements built in; needs the Switch version.'), settings: INGAME('Start screen'), mods: { dir: 'mods/smg1', base: 'exe', accept: ['zip'], folders: true }, ra: { mode: 'casual' }, online: { type: 'none' } }
    ]
  },
  {
    id: 'galaxy2', title: t('سوبر ماريو جالكسي 2', 'Super Mario Galaxy 2'), year: 2010, system: 'Wii / Switch', scene: 'space2',
    theme: { a: '#0d3b66', b: '#1fa2a6', ground: '#e4572e', accent: '#b8f2c8' },
    blurb: t('يوشي معك بين المجرات، والبورت توه نازل هالشهر.', 'Yoshi joins across the galaxies. The Wii port only landed this month.'),
    files: {
      disc: DISC(t('نسخة قرص Galaxy 2 للوي', 'Wii Galaxy 2 disc image'), ['SB4E01', 'SB4P01', 'SB4J01', 'SB4W01'], null),
      nx: SWITCH(t('مجلد نسختك من إصدار السويتش (1.2.0 أو 1.4.0) مفكوك', 'Extracted folder of your Switch copy (1.2.0 or 1.4.0)'))
    },
    ports: [
      { id: 'supernova2', name: 'SuperNova2', repo: 'gminustwo/SuperNova2', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['nova2recomp.exe'], file: 'nx', playArgs: ['--play'],
        why: t('فيه إنجازات RetroAchievements، ويبي نسخة السويتش.', 'Has RetroAchievements built in; needs the Switch version.'), settings: INGAME('Start screen'), mods: { dir: 'mods/smg2', base: 'exe', accept: ['zip'], folders: true }, ra: { mode: 'casual', game: 190 }, online: { type: 'none' } },
      { id: 'faceship', name: 'FaceShip', repo: 'tangerineturtle1/Faceship', method: 'recomp', status: 'stable', platforms: ['win', 'linux'], install: 'exe', asset: { win: 'Setup.*windows.*\\.exe$', linux: 'Setup.*linux.*\\.AppImage$' }, exe: ['sb4-launcher.exe', 'sb4-launcher'], file: 'disc',
        warn: t('التثبيت يبني اللعبة على جهازك ويحتاج أدوات مايكروسوفت، تقريباً 5 جيجا. وفيه مستودعات تقلد الاسم، هذا الرابط هو الأصلي.', 'Setup builds the game on your PC and needs Microsoft build tools, about 5 GB. Look-alike repositories exist; this link is the original.'),
        why: t('يشتغل على نسخة الوي، مع Path Tracing ومودات Riivolution.', 'Runs from the Wii disc, with path tracing and Riivolution mods.'), settings: INGAME('Launcher'), online: { type: 'none' } }
    ]
  },
  {
    id: 'nsmbw', title: t('نيو سوبر ماريو بروس وي', 'New Super Mario Bros. Wii'), year: 2009, system: 'Wii', scene: 'hills',
    theme: { a: '#19a7e0', b: '#b5ecff', ground: '#58b947', accent: '#ff4d4d' },
    blurb: t('أربعة لاعبين وفوضى كاملة على نفس الشاشة أو من بعيد.', 'Four players and total chaos, on one couch or apart.'),
    files: { disc: DISC(t('نسخة القرص مراجعة 1 (أمريكي، أو أوروبي مع NSMBWiicompiled)', 'Disc image revision 1 (US, or EU with NSMBWiicompiled)'), ['SMNE01', 'SMNP01'], 1) },
    ports: [
      { id: 'nsmbwmp', name: 'NSMB Wii Multiplayer', repo: 'WitherBlitz/NSMB-Wii-Recompilation', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', asset: { win: 'windows-x64\\.zip$', linux: 'linux.*(x64|x86_64)' }, exe: ['NSMBW.exe', 'NSMBW'], altExe: { name: 'Newer SMBW', exe: ['NewerSMBW.exe', 'NewerSMBW'] }, file: 'disc', fileIds: ['SMNE01'],
        why: t('الأفضل أونلاين: LAN أو Tailscale، ومعه Newer SMBW.', 'Best for playing apart: LAN or Tailscale, and Newer SMBW included.'), settings: INGAME('F10'),
        online: { type: 'lan', max: 4, how: t('من شاشة اختيار الملف: Couch / LAN ثم LAN، والمضيف Create Room والباقي Join. لازم كلكم على نفس الشبكة أو نفس Tailscale.', 'On the file screen choose Couch / LAN, then LAN. The host picks Create Room, everyone else Join. All players must share a network or a Tailscale tailnet.') } },
      { id: 'nsmbwc', name: 'NSMBWiicompiled', repo: 'ral1009/NSMBWiicompiled', method: 'recomp', status: 'early', platforms: ['win'], install: 'zip', exe: ['NSMBWCompiled.exe'], file: 'disc', portableFlag: 'portable.txt',
        why: t('الأفضل على نفس الجهاز: لين 240 فريم و6K ومودات Riivolution.', 'Best on one PC: up to 240 fps, 6K and Riivolution mods.'), settings: INGAME('F10'), online: { type: 'local', max: 4 } }
    ]
  },
  {
    id: 'wonder', title: t('سوبر ماريو بروس ووندر', 'Super Mario Bros. Wonder'), year: 2023, system: 'Switch', scene: 'flower',
    theme: { a: '#7b2ff7', b: '#f9a8ff', ground: '#19b38a', accent: '#ffe14d' },
    blurb: t('زهرة الووندر تقلب المرحلة فوق تحت.', 'One Wonder Flower and the whole level turns inside out.'),
    files: {
      nx: SWITCH(t('مجلد ExeFS وRomFS من نسختك (1.0.0 أو 1.2.1)', 'ExeFS and RomFS folder from your copy (1.0.0 or 1.2.1)')),
      nx2: SWITCH(t('نسختك من إصدار Switch 2', 'Your Switch 2 Edition dump'))
    },
    ports: [
      { id: 'superwonders', name: 'SuperWonders', repo: 'vfjoo888/SuperWonders', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['wonder.exe'], builder: ['Start WonderBuilder.cmd'], file: 'nx',
        warn: t('لا تنسخ أي أمر PowerShell من التعليقات، صاحب المشروع نفسه محذر منها.', 'Never paste PowerShell commands from comments; the project itself warns about them.'),
        why: t('لنسخة السويتش الأولى، وواجهته فيها عربي.', 'For the original Switch version, with an Arabic menu.'), settings: INGAME('F1'), online: { type: 'ingame', how: t('Nextendo Online من قائمة F1.', 'Nextendo Online, from the F1 menu.') } },
      { id: 'wondershot', name: 'Wondershot', repo: 'Kendoismebutmaybenot/wondershot', method: 'recomp', status: 'early', platforms: ['win', 'linux'], install: 'zip', exe: [], builder: ['WondershotBuilder.exe'], file: 'nx2',
        why: t('لنسخة Switch 2، وفيه أونلاين بغرف بدون فتح بورتات.', 'For the Switch 2 Edition, with online rooms and no port forwarding.'), settings: INGAME('F1'), online: { type: 'ingame', how: t('F1 ثم Online ثم Online multiplayer، وبعدها Play via Local Wireless من Bellabel Park.', 'F1, Online, Online multiplayer, then Play via Local Wireless in Bellabel Park.') } }
    ]
  },
  {
    id: 'smw', title: t('سوبر ماريو وورلد', 'Super Mario World'), year: 1990, system: 'SNES', scene: 'dino',
    theme: { a: '#3a86c8', b: '#ffe8b0', ground: '#d98032', accent: '#7ee081' },
    blurb: t('جزيرة الديناصورات وأول ظهور ليوشي.', "Dinosaur Land and Yoshi's first ride."),
    files: { rom: { kind: 'snes', label: t('روم Super Mario World أمريكي', 'Super Mario World ROM, US'), sha1: ['6b47bb75d16514b6a476aa0c73a683a2a4c18765'], ext: ['sfc', 'smc'] } },
    ports: [
      { id: 'smwrecomp', name: 'SuperMarioWorldRecomp', repo: 'mstan/SuperMarioWorldRecomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: [], file: 'rom', fileNote: t('يطلب الروم من شاشته.', 'It asks for the ROM on its own screen.'),
        why: t('الأسهل: شاشة عريضة وكوب للاعبين بنفس الوقت.', 'Easiest: widescreen and simultaneous co-op.'), settings: INGAME('Launcher'), online: { type: 'local', max: 2 } },
      { id: 'snesrevsmw', name: 'snesrev/smw', repo: 'snesrev/smw', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'source', exe: ['smw.exe', 'smw'], file: 'rom',
        why: t('الكلاسيكي المجرب، بس لازم تبنيه بنفسك مرة وحدة.', 'The proven classic, but you build it yourself once.'),
        settings: { type: 'ini', file: 'smw.ini', keys: { fullscreen: ['Graphics', 'Fullscreen', '1', '0'], scale: ['Graphics', 'WindowScale'], smooth: ['Graphics', 'LinearFiltering', '1', '0'], audio: ['Sound', 'EnableAudio', '1', '0'] } }, online: { type: 'none' } }
    ]
  },
  {
    id: 'smb3', title: t('سوبر ماريو بروس 3', 'Super Mario Bros. 3'), year: 1988, system: 'NES', scene: 'stage',
    theme: { a: '#c8102e', b: '#ffb199', ground: '#2b2d42', accent: '#ffd166' },
    blurb: t('بدلة الراكون والستارة الحمراء.', 'The raccoon suit and the red curtain.'),
    files: { rom: { kind: 'nes', label: t('روم Super Mario Bros. 3 أمريكي Rev 1', 'Super Mario Bros. 3 ROM, US Rev 1'), sha1: [], ext: ['nes'] } },
    ports: [{ id: 'mushroom', name: 'Mushroom Recompiled', repo: 'gorigamia/mushroomrecompiled', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: ['MushroomRecompiled.exe'], file: 'rom', fileNote: t('يطلب الروم من قائمته أول مرة.', 'It asks for the ROM the first time.'), why: t('شاشة عريضة حقيقية، بس صاحبه يقول ما جرب اللعبة كاملة للحين.', 'True widescreen, though its author has not validated the full game yet.'), settings: INGAME('Esc'), online: { type: 'none' } }]
  },
  {
    id: 'smb1', title: t('سوبر ماريو بروس', 'Super Mario Bros.'), year: 1985, system: 'NES', scene: 'blocks',
    theme: { a: '#5c94fc', b: '#a9c6ff', ground: '#b5532a', accent: '#fcbc3c' },
    blurb: t('اللي بدأ كل شي.', 'The one that started it all.'),
    files: { rom: { kind: 'nes', label: t('روم Super Mario Bros. (World)', 'Super Mario Bros. ROM (World)'), sha1: ['facee9c577a5262dbe33ac4930bb0b58c8c037f7'], ext: ['nes'] } },
    ports: [{ id: 'smb1recomp', name: 'SuperMarioBrosRecomp', repo: 'mstan/SuperMarioBrosNESRecomp', method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', asset: { win: 'windows-x64\\.zip$', linux: 'linux' }, exe: ['SuperMarioBrosRecomp.exe', 'SuperMarioBrosRecomp'], file: 'rom', fileNote: t('يطلب الروم أول مرة ويحفظ مكانه.', 'It asks for the ROM once and remembers it.'), why: t('ينلعب كامل، وفيه كوب محلي وأونلاين.', 'Fully playable, with local and online co-op.'), settings: INGAME('Esc'), online: { type: 'ingame', max: 2, how: t('Netplay من داخل اللعبة.', 'Netplay, inside the game.') } }]
  },
  {
    id: 'mk64', title: t('ماريو كارت 64', 'Mario Kart 64'), year: 1996, system: 'N64', scene: 'track',
    theme: { a: '#f25f3a', b: '#ffc76b', ground: '#4a4e69', accent: '#6df0c2' },
    blurb: t('قوس قزح، وصدفة زرقاء في آخر لفة.', 'Rainbow Road, and a blue shell on the last lap.'),
    files: { rom: N64(t('روم Mario Kart 64 أمريكي', 'Mario Kart 64 ROM, US'), '579c48e211ae952530ffc8738709f078d5dd215e') },
    ports: [{ id: 'spaghetti', name: 'SpaghettiKart', repo: 'HarbourMasters/SpaghettiKart', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['Spaghettify.exe', 'spaghetti.appimage'], file: 'rom', fileNote: t('أول تشغيل يطلب منك الروم.', 'It asks for the ROM on first start.'), why: t('من HarbourMasters، مع مودات بصيغة o2r.', 'From HarbourMasters, with .o2r mods.'), settings: LUS('spaghettify.cfg.json'), mods: { dir: 'mods', base: 'exe', accept: ['o2r', 'zip'] }, online: { type: 'local', max: 4 } }]
  },
  {
    id: 'papermario', title: t('بيبر ماريو', 'Paper Mario'), year: 2000, system: 'N64', scene: 'paper',
    theme: { a: '#e8505b', b: '#ffe3d8', ground: '#7fb77e', accent: '#fff' },
    blurb: t('ماريو ورق في قصة كاملة.', 'A paper-thin Mario in a full-size story.'),
    files: { rom: N64(t('روم Paper Mario أمريكي', 'Paper Mario ROM, US'), '3837f44cda784b466c9a2d99df70d77c322b97a0') },
    ports: [{ id: 'paperboat', name: 'PaperBoat', repo: 'HarbourMasters/PaperBoat', method: 'decomp', status: 'stable', platforms: ['win', 'linux'], install: 'zip', exe: ['paperboat.exe', 'paperboat.appimage'], file: 'rom', fileNote: t('أول تشغيل يطلب منك الروم.', 'It asks for the ROM on first start.'), why: t('من HarbourMasters، مع مودات بصيغة o2r.', 'From HarbourMasters, with .o2r mods.'), settings: INGAME('Esc'), mods: { dir: 'mods', base: 'exe', accept: ['o2r', 'otr'] }, online: { type: 'none' } }]
  },
  ...[[1, 1998, '1159bd56730094bfc71be30113e1cfc8bacf34f3', 'MarioPartyRecompiled', 'mario-party-recomp', '#00a5a8', '#ffd1dc'], [2, 1999, '166eda1c05670d337e2c3f15a5db528ae1e5d6e3', 'MarioParty2Recompiled', 'mario-party-2-recomp', '#8a4fff', '#ffcf9f'], [3, 2000, '6beb80ff822b96bcf85dcdb512e8b2b7969d8259', 'MarioParty3Recompiled', 'mario-party-3-recomp', '#e63973', '#a8e0ff']].map(([n, year, sha, exe, repo, a, b]) => ({
    id: 'party' + n, title: t('ماريو بارتي' + (n > 1 ? ' ' + n : ''), 'Mario Party' + (n > 1 ? ' ' + n : '')), year, system: 'N64', scene: 'party',
    theme: { a, b, ground: '#3d2c6b', accent: '#ffe14d' },
    blurb: t('ألعاب صغيرة، نجوم، وصداقات تنتهي.', 'Minigames, stars and ruined friendships.'),
    files: { rom: N64(t(`روم Mario Party ${n > 1 ? n + ' ' : ''}أمريكي`, `Mario Party ${n > 1 ? n + ' ' : ''}ROM, US`), sha) },
    ports: [{ id: 'mp' + n, name: 'Mario Party' + (n > 1 ? ' ' + n : '') + ': Recompiled', repo: 'n64hub/' + repo, method: 'recomp', status: 'beta', platforms: ['win', 'linux'], install: 'zip', exe: [exe + '.exe', exe], file: 'rom', fileNote: t('اختر Load ROM أول مرة.', 'Choose Load ROM the first time.'), why: t('ينلعب بشاشة عريضة، لين أربعة على نفس الجهاز.', 'Plays in widescreen, up to four on one PC.'), settings: INGAME('Launcher'), mods: { dir: exe + '/mods', base: 'localappdata', accept: ['nrm'] }, online: { type: 'local', max: 4 } }]
  }))
];
fs.writeFileSync(path.join(__dirname, '../catalog/catalog.json'), JSON.stringify({ schema: 1, verified: VERIFIED, games }, null, 1) + '\n');
console.log(games.length, 'games', games.flatMap((g) => g.ports).length, 'ports');
