'use strict';
// The few Windows calls Node does not have: the Home button of a controller while a game is in front,
// pausing the game behind the overlay, and pressing the game's own shortcut keys for the player.
// Everything returns a harmless value where a call is missing, so nothing here can stop the launcher.
let W = null;

function lib() {
  if (W !== null) return W;
  W = false;
  if (process.platform !== 'win32') return W;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll'), ntdll = koffi.load('ntdll.dll');
    const GAMEPAD = koffi.struct('UAS_XINPUT_STATE', { packet: 'uint32', buttons: 'uint16', lt: 'uint8', rt: 'uint8', lx: 'int16', ly: 'int16', rx: 'int16', ry: 'int16' });
    let xget = null;
    for (const dll of ['xinput1_4.dll', 'xinput1_3.dll']) {
      try {
        const x = koffi.load(dll);
        // Entry 100 is the same call as XInputGetState with the Home button included.
        try { xget = x.func('__stdcall', 100, 'uint32', ['uint32', koffi.out(koffi.pointer(GAMEPAD))]); } catch { xget = x.func('uint32 __stdcall XInputGetState(uint32 user, _Out_ UAS_XINPUT_STATE *state)'); }
        break;
      } catch { /* try the next one */ }
    }
    W = {
      xget,
      foreground: user32.func('intptr_t __stdcall GetForegroundWindow()'),
      setForeground: user32.func('bool __stdcall SetForegroundWindow(intptr_t hwnd)'),
      isWindow: user32.func('bool __stdcall IsWindow(intptr_t hwnd)'),
      owner: user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32 *pid)'),
      key: user32.func('void __stdcall keybd_event(uint8 vk, uint8 scan, uint32 flags, uintptr_t extra)'),
      scan: user32.func('uint32 __stdcall MapVirtualKeyW(uint32 code, uint32 type)'),
      open: kernel32.func('intptr_t __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
      enumerate: kernel32.func('bool __stdcall K32EnumProcesses(_Out_ void *ids, uint32 size, _Out_ uint32 *used)'),
      image: kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr_t handle, uint32 flags, _Out_ void *name, _Inout_ uint32 *size)'),
      close: kernel32.func('bool __stdcall CloseHandle(intptr_t handle)'),
      suspend: ntdll.func('int32 __stdcall NtSuspendProcess(intptr_t handle)'),
      resume: ntdll.func('int32 __stdcall NtResumeProcess(intptr_t handle)'),
      feature: kernel32.func('bool __stdcall IsProcessorFeaturePresent(uint32 feature)')
    };
  } catch (e) { console.error('native calls unavailable:', e.message); W = false; }
  return W;
}

const BUTTONS = { up: 1, down: 2, left: 4, right: 8, start: 0x10, back: 0x20, l3: 0x40, r3: 0x80, lb: 0x100, rb: 0x200, home: 0x400, a: 0x1000, b: 0x2000, x: 0x4000, y: 0x8000 };
function pads() {
  const w = lib(), out = [];
  if (!w || !w.xget) return out;
  for (let i = 0; i < 4; i++) { const s = {}; if (w.xget(i, s) === 0) out.push(s); }
  return out;
}

// Watches for Home (or View + Menu held for half a second) on any controller.
function watchHome(fn, { every = 50, combo = () => true } = {}) {
  let was = false, held = 0;
  return setInterval(() => {
    let home = false, both = false;
    for (const p of pads()) { home ||= !!(p.buttons & BUTTONS.home); both ||= (p.buttons & 0x30) === 0x30; }
    held = both && combo() ? held + every : 0;
    const now = home || held >= 500;
    if (now && !was) fn();
    was = now || both;
  }, every);
}

function front() {
  const w = lib();
  if (!w) return null;
  const hwnd = w.foreground(), pid = [0];
  if (!hwnd) return null;
  w.owner(hwnd, pid);
  return { hwnd, pid: pid[0] };
}
// The program behind a window, so only the running game is ever paused or sent keys.
function imageOf(pid) {
  const w = lib(), h = w && w.open(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
  if (!h) return null;
  try { const name = Buffer.alloc(2048), n = [1023]; return w.image(h, 0, name, n) ? name.toString('utf16le', 0, n[0] * 2) : null; } finally { w.close(h); }
}
// Some ports start the real game from a small starter that closes itself.
function processesIn(dir) {
  const w = lib(), out = [];
  if (!w) return out;
  const ids = Buffer.alloc(16384), used = [0], root = dir.toLowerCase().replace(/[\\/]+$/, '') + '\\';
  if (!w.enumerate(ids, ids.length, used)) return out;
  for (let i = 0; i < used[0]; i += 4) { const pid = ids.readUInt32LE(i), img = pid > 4 && imageOf(pid); if (img && img.toLowerCase().startsWith(root)) out.push(pid); }
  return out;
}
function focus(hwnd) {
  const w = lib();
  if (!w || !hwnd || !w.isWindow(hwnd)) return false;
  if (w.setForeground(hwnd) && w.foreground() === hwnd) return true;
  // Windows only lets the program the player last used hand over the front: a tap of Alt counts as that.
  w.key(0x12, 0, 0, 0); w.key(0x12, 0, 2, 0);
  return w.setForeground(hwnd);
}
function freeze(pid, on) {
  const w = lib();
  if (!w || !pid || pid === process.pid) return false;
  const h = w.open(0x0800, false, pid); // PROCESS_SUSPEND_RESUME and nothing else
  if (!h) return false;
  try { return (on ? w.suspend(h) : w.resume(h)) >= 0; } finally { w.close(h); }
}

const VK = { shift: 0x10, ctrl: 0x11, alt: 0x12, escape: 0x1b, enter: 0x0d, tab: 0x09, space: 0x20, backspace: 0x08 };
function codes(combo) {
  return combo.split('+').map((k) => { k = k.trim().toLowerCase(); const f = /^f(\d{1,2})$/.exec(k); return VK[k] || (f ? 0x6f + Number(f[1]) : /^[a-z0-9]$/.test(k) ? k.toUpperCase().charCodeAt(0) : 0); });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function press(combo, hold = 90) {
  const w = lib(), list = codes(combo);
  if (!w || list.includes(0)) return false;
  for (const v of list) { w.key(v, w.scan(v, 0) & 0xff, 0, 0); await wait(25); }
  await wait(hold);
  for (const v of [...list].reverse()) { w.key(v, w.scan(v, 0) & 0xff, 2, 0); await wait(15); }
  return true;
}
function cpu() {
  const w = lib();
  return w ? { sse42: w.feature(38), avx2: w.feature(40) } : null;
}
module.exports = { available: () => !!lib(), pads, watchHome, front, imageOf, processesIn, focus, freeze, press, codes, cpu, BUTTONS };
