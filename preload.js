'use strict';
// Renderer bridge: study-data store, text export, and the updater API.
// No Node access in the renderer; update assets are chosen in main only.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bandmate', {
  load: () => ipcRenderer.invoke('store:load'),
  save: (d) => ipcRenderer.invoke('store:save', d),
  saveText: (name, content) => ipcRenderer.invoke('file:saveText', { name, content }),
  updater: {
    getState: () => ipcRenderer.invoke('updater:get-state'),
    check: () => ipcRenderer.invoke('updater:check'),
    install: () => ipcRenderer.invoke('updater:install'),
    onState: (cb) => {
      const listener = (e, payload) => cb(payload);
      ipcRenderer.on('updater:state', listener);
      return () => ipcRenderer.removeListener('updater:state', listener);
    },
    onProgress: (cb) => {
      const listener = (e, payload) => cb(payload);
      ipcRenderer.on('updater:progress', listener);
      return () => ipcRenderer.removeListener('updater:progress', listener);
    },
  },
});
