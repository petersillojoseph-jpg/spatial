const { contextBridge, ipcRenderer } = require('electron')
const actions = [
  'memory',
  'logging',
  'search',
  'read',
  'delegate',
  'pickAttachments',
  'selectImage',
  'cancelJob',
  'pin',
  'importPhoto',
  'imageSource',
  'capture',
  'mirrorStart',
  'mirrorStop',
  'mirrorPoint',
  'mirrorLive',
  'mirrorTransfer',
  'mirrorReturn',
  'connect',
  'voice',
  'wake',
  'wakeStatus',
  'reveal',
  'quit',
  'end',
  'send',
  'stop',
  'folder',
  'buildFiles',
  'buildRead',
  'buildFocus',
  'save',
  'copy',
  'compact',
  'minimize',
  'close',
  'reset',
  'settings',
  'gestures',
]
if (process.isMainFrame && process.argv.includes('--spatial-glasses')) actions.push('orbReady', 'orbFrame')
contextBridge.exposeInMainWorld('jarvis', {
  ...Object.fromEntries(
    actions.map((action) => [action, (...args) => ipcRenderer.invoke('jarvis:' + action, ...args)]),
  ),
  events(handler) {
    const listener = (_event, type, payload) => handler(type, payload)
    ipcRenderer.on('jarvis:event', listener)
    return () => ipcRenderer.removeListener('jarvis:event', listener)
  },
})
