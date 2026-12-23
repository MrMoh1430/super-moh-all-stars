'use strict';
// The Home menu: a window over the running game. It takes a picture of the game, pauses it, and gives the
// game back exactly as it was once the player lets go of the buttons.
const { BrowserWindow, desktopCapturer, screen, globalShortcut } = require('electron');
const path = require('path');
const native = require('./lib/native');

const SHORTCUT = 'Control+Shift+M';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class Overlay {
  // host: { session(), prefs(), preload, page, onOpen(shot) }
  constructor(host) { this.host = host; this.win = null; this.open = false; this.busy = false; this.frozen = null; this.timer = null; this.hwnd = null; }

  watch() {
    if (this.timer) return;
    this.timer = native.watchHome(() => this.toggle(), { combo: () => this.host.prefs().combo !== false && !this.open });
    try { globalShortcut.register(SHORTCUT, () => this.toggle()); } catch { /* taken by another program */ }
    this.make();
  }
  unwatch() {
    clearInterval(this.timer); this.timer = null;
    globalShortcut.unregister(SHORTCUT);
    this.thaw(); this.open = false;
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
  make() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    this.win = new BrowserWindow({ show: false, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, hasShadow: false, title: 'Ultra All-Stars',
      webPreferences: { preload: this.host.preload, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false } });
    this.win.setAlwaysOnTop(true, 'screen-saver');
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    // If the menu itself fails, the game must not stay paused behind it.
    this.win.webContents.on('render-process-gone', () => this.close());
    this.ready = this.win.loadFile(this.host.page).catch(() => {});
    return this.win;
  }
  is(contents) { return !!this.win && !this.win.isDestroyed() && contents === this.win.webContents; }

  toggle() { return this.open ? this.close() : this.show(); }

  async show() {
    const s = this.host.session();
    if (!s || this.busy || this.open) return false;
    this.busy = true;
    try {
      const front = native.front();
      if (native.available()) {
        // Only ever over the game itself: Home pressed in another program is not ours.
        const img = front && native.imageOf(front.pid);
        if (!img || !s.owns(front.pid, img)) return false;
        this.hwnd = front.hwnd;
      }
      const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      let shot = null;
      try {
        const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 960, height: Math.round((960 * display.bounds.height) / display.bounds.width) } });
        const hit = src.find((x) => x.display_id === String(display.id)) || src[0];
        if (hit && !hit.thumbnail.isEmpty()) shot = 'data:image/jpeg;base64,' + hit.thumbnail.toJPEG(82).toString('base64');
      } catch { /* the page draws the game's own scenery instead */ }
      if (this.host.session() !== s) return false;
      if (this.host.prefs().pauseGame !== false && !s.online) this.freeze(s, front && front.pid);
      const win = this.make();
      await this.ready;
      if (win.isDestroyed()) { this.thaw(); return false; }
      win.setBounds(display.bounds);
      this.open = true;
      this.host.onOpen(shot);
      win.show(); win.moveTop(); win.focus();
      if (native.available()) native.focus(Number(win.getNativeWindowHandle().readBigInt64LE(0)));
      return true;
    } finally { this.busy = false; }
  }

  freeze(s, pid) {
    if (native.available()) { if (native.freeze(pid, true)) this.frozen = () => native.freeze(pid, false); }
    else if (process.platform !== 'win32') try { process.kill(-s.pid, 'SIGSTOP'); this.frozen = () => { try { process.kill(-s.pid, 'SIGCONT'); } catch { /* already closed */ } }; } catch { /* not ours to pause */ }
  }
  thaw() { const f = this.frozen; this.frozen = null; if (f) f(); }

  // `keys`: the port's own shortcut, pressed once the game is back in front.
  async close(keys) {
    if (!this.open) return;
    this.open = false;
    // Otherwise the A that chose "Resume" also makes Mario jump.
    for (let i = 0; i < 30 && native.pads().some((p) => p.buttons); i++) await wait(40);
    if (this.win && !this.win.isDestroyed()) this.win.hide();
    this.thaw();
    if (this.hwnd) native.focus(this.hwnd);
    if (!keys) return true;
    await wait(260);
    const front = native.front(), s = this.host.session();
    if (!front || !s || !s.owns(front.pid, native.imageOf(front.pid))) return false; // never type into another program
    return native.press(keys);
  }
}
module.exports = { Overlay, SHORTCUT };
