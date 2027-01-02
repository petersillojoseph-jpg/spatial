// This window has a receive-only channel and no access to the Jarvis IPC API.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('hud', {
  frames(draw) {
    ipcRenderer.on('desktop:frame', (_event, status, pixels) => draw(status, pixels))
  },
})
