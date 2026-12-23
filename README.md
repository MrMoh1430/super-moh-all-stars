# SuperMoh

لانتشر ويندوز يجمع بورتات ماريو الأصلية (بدون محاكي) في مكان واحد، عربي وإنجليزي.
A Windows launcher that gathers native Mario PC ports in one place, in Arabic and English.

**ما فيه ألعاب ولا ينزّل ألعاب.** كل لاعب يستخدم نسخته هو. مشروع معجبين غير رسمي.
**It contains no games and downloads none.** Everyone uses their own copies. Unofficial fan project, not affiliated with Nintendo. All scenery is original vector art.

## Download · التحميل

من صفحة [Releases](../../releases/latest) حمّل ملف `win64.zip`، فك الضغط، وشغّل `SuperMoh.exe`.
Get the `win64.zip` from [Releases](../../releases/latest), unzip it and run `SuperMoh.exe`. The program is not signed, so Windows may show a warning.

## Run and build

```sh
npm install && node node_modules/electron/install.js
npm start              # development; data goes to .dev-data/
npm test               # unit tests
npm run test:ui        # screenshots of every page (needs a display, or xvfb-run)
npm run test:e2e       # full journey with a stand-in port, never a real one (Linux)
npm run build          # dist/SuperMoh-public, -private and -cloud
```

## Three editions, one source

| | public | private | cloud |
|---|---|---|---|
| Data | `%APPDATA%\SuperMoh` | beside the program (USB friendly) | beside the program |
| `vault` folder for your own files | no | yes, matched by content | no |
| Your cloud folder or WebDAV | no | fills it | downloads one game at a time, and "Free up space" keeps saves and mods |
| Game files in the build | never | never; you add yours after unzipping | never |

`scripts/check-clean.js` stops any build if a game file, key or save is in the tree. Do not share a filled vault or cloud folder.

## How it is put together

- `scripts/gen-catalog.js`: games and ports, taken from each project's README. Edit it, then run it to write `catalog/catalog.json`.
- `src/main/lib/install.js`: downloads from the port's own GitHub release, checks size and SHA-256 when GitHub gives one, keeps saves on update.
- `src/main/lib/profile.js`: runs a port's own manifest (`recomplauncher.json`) or the profile in the catalog: which files it needs, how to prepare, the program to start directly, and its real settings, saves and mods folders. Everything stays inside the port's folder.
- `src/main/overlay.js`, `src/renderer/overlay.*`: the Home button menu (Home, View+Menu or Ctrl+Shift+M). It pauses the game. Changes a port cannot take live are kept and applied by restarting it. Save states appear only for ports that have keys for them.
- `src/main/lib/native.js`, `gpu-probe.js`, `pc.js`: Windows calls (koffi): controllers, windows, pausing, and the PC check.
- `src/main/lib/arabic.js`: turns an Arabic pack on when the launcher is in Arabic, for the games that have one.
- `src/main/lib/cloud.js`: the owner's cloud folder and freeing space.
- `src/renderer/nav.js`: controller and arrow keys on every page.
- `src/main/lib/rooms.js`, `discord.js`, `discordAuth.js`: room codes, Rich Presence and invites, login (PKCE, no secret stored).
- `src/main/lib/ra.js`: reads RetroAchievements progress. Unlocking happens only inside ports that support it.
