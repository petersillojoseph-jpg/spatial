// The portable build ships one runtime and separate single-instance locks.
if (process.argv.includes('--open-jarvis')) {
  const {app} = require('electron')
  const path = require('node:path')
  app.setName('JARVIS')
  const folder=path.join(app.getPath('appData'),'JARVIS')
  require('node:fs').mkdirSync(folder,{recursive:true,mode:0o700})
  app.setPath('userData',folder)
  app.setPath('sessionData',folder)
  require('./desktop/electron/main.js')
} else {
  require('./launcher/main.cjs')
}
