'use strict';
// One JSON document per file, written atomically so a crash cannot leave half a file.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(file, defaults = {}) {
    this.file = file;
    this.data = structuredClone(defaults);
    try {
      this.data = { ...this.data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    } catch (e) {
      // A damaged file is kept aside instead of being silently overwritten.
      if (e.code !== 'ENOENT') { try { fs.renameSync(file, file + '.damaged'); } catch { /* nothing to keep */ } }
    }
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
module.exports = { Store };
