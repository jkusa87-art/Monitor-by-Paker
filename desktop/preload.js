const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('paker', {
  open: (o) => ipcRenderer.invoke('open', o),
  saveAs: (name, data) => ipcRenderer.invoke('saveAs', name, data),
  write: (token, data) => ipcRenderer.invoke('write', token, data),
  monStart: (o) => ipcRenderer.invoke('monStart', o),
  monRead: () => ipcRenderer.invoke('monRead'),
  monHw: () => ipcRenderer.invoke('monHw'),
  monDriver: () => ipcRenderer.invoke('monDriver'),
  monRestart: () => ipcRenderer.invoke('monRestart'),
  monNotify: (title, body) => ipcRenderer.invoke('monNotify', title, body),
  monWidget: (act) => ipcRenderer.invoke('monWidget', act),
});
contextBridge.exposeInMainWorld('pakerFolder', (a) => ipcRenderer.invoke('paker-folder', a));
