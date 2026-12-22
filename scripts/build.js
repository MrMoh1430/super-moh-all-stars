'use strict';
// node scripts/build.js <public|private> : one source tree, two Windows builds.
const fs = require('fs'), path = require('path');
const { check } = require('./check-clean');
const root = path.join(__dirname, '..'), edition = process.argv[2];
if (!['public', 'private'].includes(edition)) { console.error('usage: build.js public|private'); process.exit(2); }
(async () => {
  const bad = check(root); // neither edition is ever built with game files inside
  if (bad.length) throw new Error('game files in the source tree:\n' + bad.join('\n'));
  const { packager } = await import('@electron/packager');
  const stage = path.join(root, 'dist/stage-' + edition);
  fs.rmSync(stage, { recursive: true, force: true }); fs.mkdirSync(stage, { recursive: true });
  for (const d of ['src', 'catalog', 'assets', 'node_modules/yauzl', 'node_modules/pend', 'node_modules/buffer-crc32']) if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(stage, d), { recursive: true });
  const { devDependencies, scripts, ...pkg } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(pkg, null, 2));
  fs.writeFileSync(path.join(stage, 'edition.json'), JSON.stringify({ edition }));
  const electronVersion = require('electron/package.json').version;
  const [out] = await packager({ dir: stage, out: path.join(root, 'dist'), name: 'UltraAllStars', platform: process.env.UAS_PLATFORM || 'win32', arch: 'x64', electronVersion, asar: true, overwrite: true, prune: false, icon: path.join(root, 'assets/icon'), appCopyright: 'Unofficial fan project', win32metadata: { CompanyName: 'Ultra All-Stars', FileDescription: 'Super Mario Ultra All-Stars', ProductName: 'Super Mario Ultra All-Stars' } });
  const dest = path.join(root, 'dist', 'UltraAllStars-' + edition);
  fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(out, dest); fs.rmSync(stage, { recursive: true, force: true });
  if (edition === 'private') { fs.mkdirSync(path.join(dest, 'vault')); fs.writeFileSync(path.join(dest, 'vault/README.txt'), 'حط ملفات ألعابك هنا (نسخك أنت)، وافتح اللانتشر.\r\nPut your own game files here, then open the launcher.\r\n'); }
  const left = check(dest); if (left.length) throw new Error('build is not clean:\n' + left.join('\n'));
  console.log('built', dest);
})().catch((e) => { console.error(e.message); process.exit(1); });
