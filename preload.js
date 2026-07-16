const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: (opts) => ipcRenderer.invoke('open-file', opts),
  saveFile: (fileName, content) => ipcRenderer.invoke('save-file', fileName, content),
  capture: () => ipcRenderer.send('capture'),
  quit: () => ipcRenderer.send('quit')
});
