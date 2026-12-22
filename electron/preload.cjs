// Мост между игрой и окном: только настройки и полный экран.
const { contextBridge, ipcRenderer } = require('electron');

const first = ipcRenderer.sendSync('load');
if (first) contextBridge.exposeInMainWorld('shell', {
  mac: process.platform === 'darwin',
  full: first.full,
  saved: first.page,
  save: (key, value) => ipcRenderer.send('save', key, value),
  fullscreen: (on) => ipcRenderer.send('fullscreen', on),
  onFullscreen: (fn) => { ipcRenderer.on('full', (_e, on) => fn(on)); },
});
