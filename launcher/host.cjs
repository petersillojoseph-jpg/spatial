// The only subprocess entry points are fixed local programs with validated,
// enumerated arguments. Never place source paths or shell commands in the UI.
const {execFile} = require('node:child_process')
const fs = require('node:fs/promises')
const {constants} = require('node:fs')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const uid = () => process.getuid?.()

function desktop(env = process.env, platform = process.platform) {
  const names = (env.XDG_CURRENT_DESKTOP || '').toUpperCase().split(':')
  if (platform !== 'linux' || env.XDG_SESSION_TYPE !== 'wayland') return 'other'
  if (names.includes('GNOME')) return 'gnome'
  if (names.includes('KDE') && env.KDE_SESSION_VERSION === '6') return 'kde'
  return 'other'
}
function preferences(value, kind) {
  const placements = kind === 'kde' ? ['off','overlay'] : ['side','overlay','off']
  return {
    screens: [1,2,3].includes(value?.screens) ? value.screens : 3,
    curve: value?.curve !== false,
    margin: value?.margin === 'roomy' ? 'roomy' : 'compact',
    placement: placements.includes(value?.placement) ? value.placement : placements[0],
  }
}
function flags(p) {
  return ['--screens', String(p.screens), '--placement', p.placement, '--margin', p.margin,
    ...(p.curve ? [] : ['--keep-curve'])]
}
function command(file, args, timeout = 10000) {
  return new Promise((resolve, reject) => {
    execFile(file,args,{timeout, maxBuffer:65536, encoding:'utf8', env:{...process.env,LC_ALL:'C.UTF-8'}},
      (error,stdout) => {
        if (error?.killed || typeof error?.code === 'string')
          return reject(Error(error?.killed ? 'The desktop took too long. Check Breezy and retry.' : 'A required desktop program is unavailable.'))
        resolve({ok:!error, text:stdout.trim()})
      })
  })
}
async function atomic(file, value) {
  const tmp = file + '.' + randomUUID()
  try {
    await fs.writeFile(tmp,value,{mode:0o600,flag:'wx'})
    await fs.rename(tmp,file)
  } finally { await fs.rm(tmp,{force:true}) }
}
async function privateDir(runtime, create=true) {
  if (!runtime || !path.isAbsolute(runtime)) throw Error('No desktop runtime. Sign into Wayland and try again.')
  const dir = path.join(runtime,'spatial-glasses')
  for (const name of [runtime,dir]) {
    if (create && name === dir) {
      try { await fs.mkdir(name,{mode:0o700}) } catch(e) { if(e.code !== 'EEXIST') throw e }
    }
    const info = await fs.lstat(name)
    if (!info.isDirectory() || info.uid !== uid() || (info.mode & 0o7777) !== 0o700)
      throw Error('A private desktop runtime directory is required.')
  }
  return dir
}
async function readJSON(file) {
  const fd = await fs.open(file,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const meta = await fd.stat()
    if (!meta.isFile() || meta.size > 8192 || meta.uid !== uid() || meta.nlink !== 1 || (meta.mode & 0o7777) !== 0o600) return null
    return JSON.parse(await fd.readFile('utf8'))
  } finally { await fd.close() }
}
async function status(runtime) {
  if (!runtime || !path.isAbsolute(runtime)) return null
  try {
    const report = await readJSON(path.join(await privateDir(runtime,false),'status.json'))
    if (report?.version !== 2 || typeof report.phase !== 'string' || ![1,2,3].includes(report.target) ||
        typeof report.outputs !== 'string' || !Number.isFinite(report.updated) ||
        Math.abs(report.updated-Date.now()) > 4000) return null
    return report
  } catch { return null }
}
function describe(report, screens) {
  if (report.phase === 'tracking') {
    if (report.outputs === 'failed') return ['blocked','Breezy could not create the displays. Check PipeWire and try a single display first.']
    if (['ready','existing'].includes(report.outputs) && Number.isInteger(report.screens) &&
        report.screens >= screens && report.target === screens)
      return ['ready',report.overlay === 'unsupported' ? 'Screens are ready. This Breezy version could not attach the Jarvis overlay.' :
        'Look left or right to switch screens. Use your keyboard and mouse as usual.']
    return ['waiting',report.outputs === 'recovering' ? 'Restoring the missing display…' : 'Waiting for Breezy to finish arranging your displays…']
  }
  return ['waiting',({
    'waiting-for-breezy':'Enable Breezy Desktop in GNOME Extensions.',
    'waiting-for-effect':'Connect your glasses and turn on XR in Breezy Desktop.',
    'waiting-for-xreal':'Connect your XREAL glasses with USB data and video. Choose Join Displays.',
    'waiting-for-tracking':'Video is connected. Check USB data and enable tracking in Breezy.',
    'waiting-for-displays':'Waiting for GNOME to finish arranging the extended displays…',
    'use-2d-mode':'Switch the glasses to standard 2D mode.',
    'simulated-device':'Turn off simulated tracking in Breezy and connect your XREAL glasses.',
    locked:'Unlock the desktop to resume.',
    calibration:'Keep your head still while Breezy calibrates.',
  })[report.phase] || 'Waiting for live tracking from Breezy Desktop.']
}
class Workspace {
  constructor({directory, root, kind=desktop(), run=command, report=status, runtime=process.env.XDG_RUNTIME_DIR}) {
    this.dir=directory
    this.root=root
    this.kind=kind
    this.run=run
    this.report=report
    this.runtime=runtime
    this.file=path.join(directory,'workspace.json')
    this.pref=preferences(null,kind)
    this.started=false
    this.state='idle'
    this.message=''
    this.data={}
  }
  async loadPreferences() {
    await fs.mkdir(this.dir,{recursive:true,mode:0o700})
    const saved=await readJSON(this.file).catch(()=>null)
    this.pref=preferences(saved?.[this.kind],this.kind)
    this.all=saved && typeof saved==='object' && !Array.isArray(saved) ? saved : {}
  }
  async init() {
    await this.loadPreferences()
    if (this.kind === 'other') return this.change('unsupported','Use Bazzite Desktop Mode with GNOME or Plasma 6 on Wayland. The preview works without glasses.')
    if (this.all[this.kind]?.resume === true) return this.start()
    if (this.kind === 'gnome') {
      const current=await this.report(this.runtime)
      if (current) {
        this.pref=preferences({...current,screens:current.target},this.kind)
        this.started=true
        return this.updateGNOME(current)
      }
      const check=await this.run('/usr/bin/gnome-extensions',['list'])
      if(!check.ok || !check.text.split(/\r?\n/).includes('breezydesktop@xronlinux.com'))
        return this.change('setup','Set up Breezy Desktop and its driver once, then return here and press Start.')
      return this.change('idle')
    }
    return this.inspect()
  }
  async persist(resume=this.started) {
    const next={...this.all,[this.kind]:{...this.pref,resume}}
    await atomic(this.file,JSON.stringify(next)+'\n')
    this.all=next
  }
  change(state,message='',data={}) {
    this.state=state
    this.message=message
    this.data=data
    return this.snapshot()
  }
  snapshot() {
    return {kind:this.kind, pref:this.pref, state:this.state, message:this.message, data:this.data, started:this.started}
  }
  async python(which,...args) {
    const result=await this.run('/usr/bin/python3',['-E','-s','-B',path.join(this.root,'glasses',which+'.py'),...args],30000)
    if (which==='setup' && args[0]==='disable') {
      if (!result.ok) throw Error('Unable to stop the managed extension. Check GNOME Extensions.')
      return
    }
    try {
      const data=JSON.parse(result.text)
      if (typeof data.message==='string') {
        if (which==='setup') {
          const expected=args[0]==='prepare' ? ['enabled','login'] : ['configured']
          if (data.state==='blocked' || (result.ok && expected.includes(data.state))) return data
        } else if (result.ok && ['ready','waiting','blocked'].includes(data.state) &&
            typeof data.connected==='boolean' && typeof data.canStart==='boolean' &&
            data.target===this.pref.screens && Number.isSafeInteger(data.screens) && data.screens>=0 &&
            (!data.canStart || (data.connected && !data.updating && data.state==='waiting' &&
              data.screens>0 && data.screens<data.target)) &&
            (data.state!=='ready' || (data.connected && data.screens>=data.target))) return data
      }
    } catch {}
    throw Error('No valid response from the desktop. Check the session and retry.')
  }
  async applyPreferences() {
    if(this.kind==='gnome' && (this.started || this.state==='login')) {
      const answer=await this.python('setup','configure',...flags(this.pref))
      if(answer.state!=='configured') throw Error(answer.message)
    }
    if(this.kind==='kde') await this.hud()
  }
  async set(value) {
    const old=this.pref
    this.pref=preferences(value,this.kind)
    let applied=false
    try {
      await this.applyPreferences()
      applied=true
      await this.persist(this.started || this.state==='login')
    } catch (error) {
      this.pref=old
      if(applied) await this.applyPreferences()
      throw error
    }
    if(this.kind==='kde' && this.started && old.screens!==this.pref.screens) this.fill=true
    return this.inspect()
  }
  async hud() {
    const dir=await privateDir(this.runtime)
    const {placement,margin}=this.pref
    await atomic(path.join(dir,'desktop-hud.json'),JSON.stringify({placement,margin}))
  }
  async start() {
    if(this.kind==='other') return this.snapshot()
    if(this.kind==='gnome') {
      const p=await this.python('setup','prepare',...flags(this.pref))
      this.started=p.state==='enabled'
      await this.persist(this.started || p.state==='login')
      if(!this.started) return this.change(p.state,p.message)
      this.enabledAt=Date.now()
    } else {
      // Arm display creation only after private runtime and saved settings succeed.
      await this.hud()
      await this.persist(true)
      this.started=true
      this.fill=true
    }
    return this.inspect()
  }
  async stop() {
    if(this.kind==='gnome' && this.started) await this.python('setup','disable')
    this.started=false
    this.fill=false
    await this.persist(false)
    return this.change('idle',this.kind==='kde'?'Automatic setup stopped. Manage existing screens in Breezy.':'The companion is off. Your settings are saved.')
  }
  updateGNOME(g) {
    const [state,message]=describe(g,this.pref.screens)
    return this.change(state,message,g)
  }
  async inspect() {
    if (this.kind==='kde') {
      const count=['--screens',String(this.pref.screens)]
      let data=await this.python('kde','check',...count)
      if(!data.connected && data.state==='waiting') this.fill=true
      if(this.started && data.canStart && this.fill) {
        this.fill=false
        data=await this.python('kde','start',...count)
      }
      if(!this.started && data.canStart) return this.change('idle','Breezy detected the glasses. Start to add the missing displays.',data)
      if(this.started && data.canStart && data.state!=='ready') return this.change('blocked',data.message,data)
      return this.change(data.state,data.message,data)
    }
    if (this.kind!=='gnome' || !this.started) return this.snapshot()
    const info=await this.report(this.runtime)
    if (info) return this.updateGNOME(info)
    return Date.now()-this.enabledAt<5000 ? this.change('waiting','Starting the GNOME companion…') :
      this.change('blocked','The companion stopped reporting. Check GNOME Extensions or sign back in.')
  }
}
module.exports={Workspace,desktop,preferences,flags,describe,atomic,command,privateDir,status}
