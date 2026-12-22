'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const CALLS = ['state', 'prefs', 'pickFile', 'clearFile', 'pickExe', 'unlink', 'release', 'install', 'cancelInstall', 'launch', 'openFolder', 'openLink',
  'portSettings', 'savePortSettings', 'mods', 'modToggle', 'modAdd', 'modDrop', 'gameLook', 'pickCover', 'roomInfo', 'roomHost', 'roomClose', 'roomRead', 'roomJoin', 'copy',
  'discordLogin', 'discordLogout', 'raSave', 'raLoad', 'raForget', 'vaultScan', 'window'];
const api = {};
for (const c of CALLS) api[c] = (...a) => ipcRenderer.invoke('api:' + c, ...a);
api.on = (fn) => ipcRenderer.on('event', (_e, name, data) => fn(name, data));
api.pathOf = (file) => webUtils.getPathForFile(file);
contextBridge.exposeInMainWorld('api', api);
