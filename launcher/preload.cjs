const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('workspace', {
  invoke: (name, options) => ipcRenderer.invoke('workspace',name,options),
  onState: listener => ipcRenderer.on('workspace-state', (_,data) => listener(data)),
})
