'use strict';
// Runs in its own short-lived process: a broken graphics driver can then only crash this, not the launcher.
// Prints one JSON line with every Vulkan device: name, version, kind and dedicated memory.
const koffi = require('koffi');
const vk = koffi.load(process.platform === 'win32' ? 'vulkan-1.dll' : 'libvulkan.so.1');
const make = vk.func('int32 __stdcall vkCreateInstance(void *info, void *alloc, _Out_ uintptr_t *instance)');
const enumerate = vk.func('int32 __stdcall vkEnumeratePhysicalDevices(uintptr_t instance, _Inout_ uint32 *count, _Out_ uintptr_t *devices)');
const props = vk.func('void __stdcall vkGetPhysicalDeviceProperties(uintptr_t device, void *out)');
const memory = vk.func('void __stdcall vkGetPhysicalDeviceMemoryProperties(uintptr_t device, void *out)');
const info = Buffer.alloc(64); info.writeUInt32LE(1, 0); // VkInstanceCreateInfo with nothing asked for
const inst = [0];
if (make(info, null, inst) !== 0) process.exit(1);
const n = [8], devs = new BigUint64Array(8);
enumerate(inst[0], n, devs);
const out = [];
for (let i = 0; i < n[0]; i++) {
  const p = Buffer.alloc(2048), m = Buffer.alloc(1024);
  props(devs[i], p); memory(devs[i], m);
  const v = p.readUInt32LE(0), type = p.readUInt32LE(16), name = p.toString('utf8', 20, 276).split('\0')[0];
  let vram = 0;
  for (let h = 0; h < Math.min(16, m.readUInt32LE(260)); h++) if (m.readUInt32LE(264 + h * 16 + 8) & 1) vram = Math.max(vram, Number(m.readBigUInt64LE(264 + h * 16)));
  out.push({ name, vulkan: `${(v >> 22) & 0x7f}.${(v >> 12) & 0x3ff}`, kind: ['other', 'igpu', 'dgpu', 'virtual', 'cpu'][type] || 'other', vram });
}
console.log(JSON.stringify(out));
