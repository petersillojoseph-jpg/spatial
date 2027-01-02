// Only a fixed, host-side command may start setup. The Electron renderer
// never supplies an executable, a path, a URL, command flags or a password.
const fs = require('node:fs/promises')
const path = require('node:path')
const {flags} = require('./host.cjs')
const terminals = new Map([
  ['ptyxis',['--new-window','--']],
  ['konsole',['--nofork','-e']],
  ['gnome-terminal',['--wait','--']],
  ['kgx',['--']],
  ['xdg-terminal-exec',[]],
])
const marker = 'X-Wired-First-Run=true'
async function nextLogin(config, executable, enable) {
  if (!config || !executable || !path.isAbsolute(config) || !path.isAbsolute(executable) ||
      /[\r\n"\x60$\\%]/.test(executable)) return false
  const directory = path.join(config,'autostart')
  const file = path.join(directory, 'wired-workspace-finish.desktop')
  try {
    if (enable) await fs.mkdir(directory, {recursive:true,mode:0o700})
    const stat = await fs.lstat(directory)
    if (!stat.isDirectory() || stat.uid !== process.getuid() || stat.mode & 0o022) return false
    const entry=['[Desktop Entry]','Type=Application','Name=Finish Wired Workspace setup',
      'Exec="'+executable+'" --finish-setup','Terminal=false','X-GNOME-Autostart-Delay=4',marker,''].join('\n')
    if (enable) await fs.writeFile(file, entry, {flag:'wx',mode:0o600}).catch(e=>{if(e.code!=='EEXIST')throw e})
    const meta=await fs.lstat(file)
    if(!meta.isFile() || meta.uid!==process.getuid() || meta.size>4096 ||
        await fs.readFile(file,'utf8')!==entry) return false
    if(!enable) await fs.unlink(file)
    return true
  } catch { return false }
}

class FirstRun {
  constructor(desk,{open, config, executable, breezy, now=Date.now}) {
    Object.assign(this,{desk,open,config,executable,breezy,now})
    this.launchUntil=0
    this.serviceUntil=0
    this.watching=false
    this.scheduled=false
  }
  args(operation) {
    return ['-E','-s','-B',path.join(this.desk.root,'glasses','first_run.py'),operation,this.desk.kind]
  }
  async ask(operation) {
    const output=await this.desk.run('/usr/bin/python3',this.args(operation),45000)
    const info=JSON.parse(output.text)
    if(!info || typeof info.message!=='string' || (!output.ok && info.phase!=='manual'))
      throw Error('Could not check the desktop setup.')
    return info
  }
  async init() {
    const d=this.desk
    if(d.kind==='other') return d.init()
    if(this.watching) return this.refresh()
    // Do not attempt a saved launch while both extensions are still staged.
    await d.loadPreferences()
    let info
    try { info=await this.ask('probe') } catch { return d.init() }
    if(info.phase==='unsupported') return d.init()
    if(!this.scheduled) await nextLogin(this.config,this.executable,false)
    if(info.phase==='existing') return d.init()
    if(info.phase==='manual') {
      // A system-wide installation can be active without per-user files.
      const current=await d.init().catch(()=>null)
      if(current && (current.state==='ready' || current.started ||
        (d.kind==='gnome' && current.state==='idle') ||
        (d.kind==='kde' && current.state!=='blocked'))) return current
    }
    return this.render(info)
  }
  async launch() {
    const d=this.desk
    if(d.kind==='other' || d.state!=='install' || this.watching) return d.snapshot()
    const info=await this.ask('probe')
    if(info.phase!=='offer') return this.render(info)
    const args=terminals.get(info.terminal)
    if(!args) return d.change('manual','A supported host terminal is required for the driver.')
    await d.persist(false)
    await this.open('/usr/bin/'+info.terminal,[...args,'/usr/bin/python3',...this.args('install'),...flags(d.pref)])
    this.scheduled=await nextLogin(this.config,this.executable,true)
    this.watching=true
    this.launchUntil=this.now()+16000
    return d.change('installing','Opening the installer in your desktop terminal…',{step:1})
  }
  async refresh() {
    let info
    try { info=await this.ask('probe') } catch(error) {
      this.serviceUntil=0
      throw error
    }
    if(info.phase==='offer' && this.launchUntil>this.now()) return this.desk.snapshot()
    if(info.phase==='offer' && this.launchUntil && !info.retry) {
      info.message='The installer did not start. Check your host terminal, then retry.'
      info.retry=true
    }
    return this.render(info)
  }
  get awaitingService() {
    return this.serviceUntil>0
  }
  async render(info) {
    const d=this.desk
    const deadline=this.serviceUntil
    this.serviceUntil=0
    this.watching=info.phase==='running'
    this.launchUntil=0
    if(this.scheduled && !['login','running','finish'].includes(info.phase)) {
      await nextLogin(this.config,this.executable,false)
      this.scheduled=false
    }
    if(info.phase==='finish') {
      info=await this.ask('finish')
      // A login can start Workspace before the systemd user service. Only
      // retry this transient condition. Never repeat installer approval.
      if(info.phase==='retry' && info.starting===true) {
        const until=deadline || this.now()+24000
        if(this.now()<until) {
          this.serviceUntil=until
          return d.change('installing','Waiting for the XR driver to start…',{step:7})
        }
      }
      if(info.phase==='complete') {
        await nextLogin(this.config,this.executable,false)
        this.scheduled=false
        await d.persist(true)
        const state=await d.start()
        try { await this.breezy() } catch { return {...state,notice:'Open Breezy Desktop to check access and calibration.'} }
        return state
      }
    }
    switch(info.phase) {
      case 'running':
        return d.change('installing',info.message,{step:info.step})
      case 'login': {
        this.scheduled=await nextLogin(this.config,this.executable,true)
        const resume=this.scheduled?'Workspace will reopen automatically.':'Reopen Workspace after signing in.'
        return d.change('relogin',info.message+' '+resume,{step:7})
      }
      case 'retry': return d.change('activation',info.message,{step:7})
      case 'manual': return d.change('manual',info.message)
      case 'offer': return d.change('install',info.message,{retry:info.retry===true})
      default: return d.init()
    }
  }
}
module.exports={FirstRun,nextLogin}
