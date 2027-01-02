const {app, BrowserWindow, ipcMain, screen, session, shell} = require('electron')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const fs = require('node:fs/promises')
const {spawn} = require('node:child_process')
const {Workspace,atomic,command} = require('./host.cjs')

const {FirstRun} = require('./install.cjs')
const root = path.resolve(__dirname,'..')
const ui = path.join(__dirname,'index.html')
const origin = pathToFileURL(ui).href
const marker = 'X-Wired-Workspace=true'
const application = 'wired-workspace.desktop'
const home = app.getPath('home')
const binaryHome = process.env.XDG_BIN_HOME || path.join(home,'.local/bin')
let win, preview, desk, setup, timer, watch, last, pending = Promise.resolve()
app.setName('Wired Workspace')
app.setDesktopName(application)
function raise(w) {
  if(!w || w.isDestroyed()) return
  if(w.isMinimized()) w.restore()
  w.show()
  w.focus()
}
function standalone() {
  if (preview && !preview.isDestroyed()) return raise(preview)
  preview=new BrowserWindow({width:1320,height:825,minWidth:560,minHeight:370,title:'Offline preview',
    backgroundColor:'#050c17',autoHideMenuBar:true,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,partition:'preview'}})
  const s=preview.webContents.session
  restrict(s)
  preventNavigation(preview)
  preview.on('closed',()=>{preview=null})
  return preview.loadFile(path.join(root,app.isPackaged?'preview':'build','Spatial-Mac.html'))
}
function preventNavigation(w) {
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.webContents.on('will-attach-webview',e=>e.preventDefault())
}
function restrict(s) {
  s.setPermissionRequestHandler((_w,_p,cb)=>cb(false))
  s.setPermissionCheckHandler(()=>false)
  s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
    (_,callback)=>callback({cancel:true}))
}
async function open(executable,args=[],extra={}) {
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,args,{detached:true,stdio:'ignore',cwd:home,
      env:{...process.env,...extra}})
    child.once('error',()=>reject(Error('Could not open that application. Check that it is installed.')))
    child.once('spawn',()=>{child.unref();resolve()})
  })
}
async function available(file) {
  try {await fs.access(file,fs.constants.X_OK);return (await fs.stat(file)).isFile()} catch{return false}
}
async function codex() {
  for(const dir of [binaryHome,path.join(home,'.npm-global/bin'),'/usr/lib/chatgpt/resources',
      ...(process.env.PATH || '').split(path.delimiter)]) {
    const name=path.join(dir,'codex')
    if(path.isAbsolute(name) && await available(name)) return name
  }
}
async function jarvis() {
  const env={SPATIAL_GLASSES:desk.kind==='gnome'?'1':'0',WORKSPACE_DESKTOP_HUD:'0'}
  const cli=await codex()
  if(cli) env.JARVIS_CODEX=cli
  const args=app.isPackaged ? ['--open-jarvis'] : [path.join(root,'desktop')]
  if (desk.kind==='kde') {
    await desk.hud()
    if(process.env.DISPLAY) {
      env.WORKSPACE_DESKTOP_HUD='1'
      args.unshift('--ozone-platform=x11')
    } else if(desk.pref.placement==='overlay') throw Error('This desktop overlay needs XWayland. Choose Off to use standalone Jarvis.')
  }
  await open(process.execPath,args,env)
  return {notice:cli?'Opening Jarvis. Start voice or choose Build.':'Opening Jarvis. Install and sign in to Codex CLI to use tasks and voice.'}
}
async function breezy() {
  if(desk.kind==='kde') return open('/usr/bin/kcmshell6',['breezy_desktop_config'])
  for (const dir of [process.env.BINDIR,binaryHome,'/usr/bin']) {
    if(!dir||!path.isAbsolute(dir))continue
    const file=path.join(dir,'breezydesktop')
    if (await available(file)) return open(file)
  }
  throw Error('Install Breezy Desktop using the setup guide, then reopen the workspace.')
}
async function shortcut() {
  if(!app.isPackaged) throw Error('Use the portable download to add this shortcut.')
  const base=process.env.XDG_DATA_HOME || path.join(home,'.local/share')
  const dir=path.join(base,'applications')
  const file=path.join(dir,application)
  const icon=path.join(__dirname,'art','mark.svg')
  if(!path.isAbsolute(dir)||/[\r\n"\x60$\\%]/.test(process.execPath+icon)) throw Error('Move the workspace to a regular folder and try again.')
  await fs.mkdir(dir,{recursive:true})
  const stat=await fs.lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e})
  if(stat&&(!stat.isFile()||stat.uid!==process.getuid()||stat.size>5000||!(await fs.readFile(file,'utf8')).split('\n').includes(marker)))
    throw Error('There is already an unrelated shortcut. It was left alone.')
  if(stat) { await fs.unlink(file); return {pinned:false,notice:'Removed from Applications.'} }
  await atomic(file,['[Desktop Entry]','Type=Application','Name=Wired Workspace',
    'Comment=Connect XREAL displays or open Jarvis','Exec="'+process.execPath+'"',
    'Icon='+icon.replaceAll('\\','\\\\'),'Terminal=false','Categories=Utility;',marker,''].join('\n'))
  return {pinned:true,notice:'Added to Applications. Keep this folder in place.'}
}
async function dispatch(name,value) {
  if (['install','installing','relogin','activation'].includes(desk.state) &&
      ['set','start','stop','remove','extensions'].includes(name)) return desk.snapshot()
  switch(name) {
    case 'init': return setup.init()
    case 'install': return setup.launch()
    case 'inspect': return setup.watching || setup.awaitingService ? setup.refresh() : desk.inspect()
    case 'start': return desk.start()
    case 'set': return desk.set(value)
    case 'stop': return desk.stop()
    case 'trial': await standalone(); return {}
    case 'jarvis': return jarvis()
    case 'breezy': await breezy(); return {}
    case 'displays':
      if(desk.kind==='gnome') await open('/usr/bin/gnome-control-center',['display'])
      else if(desk.kind==='kde') await open('/usr/bin/systemsettings',['kcm_kscreen'])
      return {}
    case 'extensions':
      if(desk.kind!=='gnome') throw Error('Use the GNOME desktop to manage extensions.')
      if(!(await command('/usr/bin/gnome-extensions',['enable','breezydesktop@xronlinux.com'])).ok)
        throw Error('Install the Breezy extension, then sign back in before enabling it.')
      return {notice:'Breezy enabled. Press Start to continue.'}
    case 'shortcut': return shortcut()
    case 'guide':
      await shell.openExternal(desk.kind==='kde'
        ? 'https://github.com/wheaney/breezy-desktop/wiki/Breezy-KDE-Distrobox-setup'
        : 'https://github.com/wheaney/breezy-desktop#gnome-setup')
      return {}
    case 'codex': await shell.openExternal('https://developers.openai.com/codex/cli/'); return {}
    case 'remove':
      if(desk.kind!=='gnome') throw Error('The companion is only installed on GNOME.')
      await desk.stop()
      if(!(await command('/usr/bin/python3',['-E','-s','-B',path.join(root,'glasses/setup.py'),'uninstall'])).ok)
        throw Error('No recognized installation could be removed. Other files were left alone.')
      return desk.change('idle','Removed the managed companion. Breezy and Jarvis are unchanged.')
    default: throw Error('Unknown workspace action')
  }
}
function watchInstaller() {
  if (!setup.watching || !win || win.isDestroyed()) {
    watch?.close()
    watch=null
  } else if (!watch) {
    try {
      watch=require('node:fs').watch(path.join(home,'.local/state/wired-workspace'),(_,name)=>{
        if(!name || name===desk.kind+'.json') pulse(180)
      })
      watch.on('error',()=>{watch?.close();watch=null;pulse(1000)})
    } catch { /* The timer also checks terminal exit and missed writes. */ }
  }
}
function pulse(ms) {
  clearTimeout(timer)
  if(!win || win.isDestroyed() || !(desk.started || setup.watching || setup.awaitingService)) return
  timer=setTimeout(async()=>{
    try {
      const state=await serial('inspect')
      if(win && !win.isDestroyed()) {
        const key=JSON.stringify(state,(k,v)=>k==='updated'?undefined:v)
        if(key!==last){last=key;win.webContents.send('workspace-state',state)}
      }
    } catch { /* errors are sent as a state */ }
  },ms)
}
function serial(name,value) {
  clearTimeout(timer)
  const work=pending.then(async()=>{
    try {
      const result=await dispatch(name,value)
      if(name!=='inspect') last=null
      return result
    } catch(error) {
      const notice=error.code?'Check the desktop session and local file permissions.':error.message
      if(['start','init','inspect'].includes(name)) return desk.change('blocked',notice)
      return {notice,error:true,...desk.snapshot()}
    } finally {
      watchInstaller()
      if(win && !win.isDestroyed()) pulse(setup.awaitingService?2000:setup.watching?(watch && !setup.launchUntil?20000:2000):
        desk.kind==='kde'?6000:win.isVisible()&&!win.isMinimized()?1250:12000)
    }
  })
  pending=work.catch(()=>{})
  return work
}
function boot() {
  restrict(session.defaultSession)
  desk=new Workspace({root,directory:app.getPath('userData')})
  setup=new FirstRun(desk,{open,breezy,config:app.getPath('appData'),executable:app.isPackaged?process.execPath:null})
  win=new BrowserWindow({width:946,height:802,minWidth:740,minHeight:670,show:false,
    title:'Wired Workspace',autoHideMenuBar:true,backgroundColor:'#0b111d',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  preventNavigation(win)
  ipcMain.handle('workspace',(event,name,value)=>{
    if (!win || event.sender!==win.webContents || event.senderFrame!==win.webContents.mainFrame ||
        event.senderFrame.url!==origin) throw Error('Unknown window')
    return serial(name,value)
  })
  win.once('ready-to-show',()=>win.show())
  win.on('restore',()=>pulse(100))
  win.on('closed',()=>{clearTimeout(timer);watch?.close();watch=null;win=null;preview?.close()})
  for (const name of ['display-added','display-removed','display-metrics-changed'])
    screen.on(name,()=>pulse(650))
  win.loadFile(ui)
}
if(!app.requestSingleInstanceLock())app.quit()
else {
  app.on('second-instance',()=>raise(win))
  app.whenReady().then(boot)
  app.on('window-all-closed',()=>app.quit())
}
