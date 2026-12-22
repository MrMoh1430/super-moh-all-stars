# Super Mario Ultra All-Stars

لانتشر ويندوز يجمع بورتات ماريو الأصلية (بدون محاكي) في مكان واحد، عربي وإنجليزي.
A Windows launcher that gathers native Mario PC ports in one place, in Arabic and English.

**ما فيه ألعاب ولا ينزّل ألعاب.** كل لاعب يستخدم نسخته هو. مشروع معجبين غير رسمي.
**It contains no games and downloads none.** Everyone uses their own copies. Unofficial fan project, not affiliated with Nintendo. All scenery is original vector art.

## Run and build

```sh
npm install && node node_modules/electron/install.js
npm start              # development; data goes to .dev-data/
npm test               # unit tests
npm run test:ui        # screenshots of every page (needs a display, or xvfb-run)
node scripts/e2e.js    # full flow with stand-in ports (Linux)
npm run build          # dist/UltraAllStars-public and dist/UltraAllStars-private
```

## Two editions, one source

| | public | private |
|---|---|---|
| Data | `%APPDATA%\UltraAllStars` | beside the program, so it can live on a USB drive |
| `vault` folder | no | yes: your own files are recognized and matched automatically |
| Game files in the build | never | never; you add yours after unzipping. Do not share a filled vault |

`scripts/check-clean.js` stops either build if a game file, key or save is in the tree.

## How it is put together

- `scripts/gen-catalog.js`: games and ports, taken from each project's README. Edit it, then run it to write `catalog/catalog.json`.
- `src/main/lib/install.js`: downloads from the port's own GitHub release, checks size and SHA-256 when GitHub gives one, keeps saves on update.
- `src/main/lib/settings.js`: one options screen mapped to arguments, environment variables, `.ini` or JSON. Ports without a known format say which key opens their own menu.
- `src/main/lib/rooms.js`, `discord.js`, `discordAuth.js`: room codes, Rich Presence and invites, login (PKCE, no secret stored).
- `src/main/lib/ra.js`: reads RetroAchievements progress. Unlocking happens only inside ports that support it.
