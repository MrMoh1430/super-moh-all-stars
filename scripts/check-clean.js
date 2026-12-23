'use strict';
// Fails if anything that looks like a game, a key or a personal file is inside a folder.
const fs = require('fs'), path = require('path');
const EXT = /\.(z64|n64|v64|sfc|smc|nes|iso|gcm|ciso|rvz|wia|wbfs|nsp|xci|nca|nsz|nup|gb|gba|gbc|nds|3ds|cci|cxi|zcci|zcxi|fds|wua|wud|wux|gcz|o2r|otr|keys|sav)$/i;
const MAGIC = [[0, '80371240'], [0, '37804012'], [0, '40123780'], [0, '4e45531a'], [0, '57424653'], [0, '52565a01'], [0, '57494101'], [0x18, '5d1c9ea3'], [0x1c, 'c2339f3d'], [0x100, '48454144']];
function check(dir) {
  const bad = [], walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', '.dev-data'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (EXT.test(e.name) || /^(prod|title)\.keys$|^launcher\.json$|^\.env/.test(e.name)) { bad.push(p); continue; }
    const fd = fs.openSync(p, 'r'), b = Buffer.alloc(0x110); fs.readSync(fd, b, 0, 0x110, 0); fs.closeSync(fd);
    if (MAGIC.some(([o, h]) => b.subarray(o, o + h.length / 2).toString('hex') === h)) bad.push(p);
  } };
  walk(dir); return bad;
}
module.exports = { check };
if (require.main === module) { const dir = process.argv[2] || path.join(__dirname, '..'), bad = check(dir); if (bad.length) { console.error('Not clean:\n' + bad.join('\n')); process.exit(1); } console.log('Clean:', dir); }
