// Exercise the production launcher against a disposable data home and fake
// adapter responses. Never invoke a host command, modify a login or touch XR.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { Workspace, desktop, preferences, flags, status, describe, atomic } = require('../launcher/host.cjs')

const defaults = { screens: 3, curve: true, margin: 'compact', placement: 'side' }
const stock = 'breezydesktop@xronlinux.com'
const report = (patch = {}) => ({
  version: 2, updated: Date.now(), phase: 'tracking', target: 3, screens: 3,
  outputs: 'ready', placement: 'side', margin: 'compact', curve: true, ...patch,
})
const plasma = (patch = {}) => ({
  state: 'waiting', message: 'Connected', connected: true, target: 3, screens: 1, canStart: true, ...patch,
})
const json = (value, ok = true) => ({ ok, text: JSON.stringify(value) })

async function fixture(t, kind = 'gnome') {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'workspace-launcher-'))
  t.after(() => fs.rm(tmp, {recursive: true, force: true}))
  const runtime = path.join(tmp, 'runtime')
  const directory = path.join(tmp, 'user data')
  const root = path.join(tmp, 'Wired Workspace')
  await fs.mkdir(runtime, {mode: 0o700})
  const f = {runtime, directory, calls: [], stock: true, report: null,
    prepare: 'enabled', configure: 'configured', check: plasma(), start: plasma({state:'ready',screens:3,canStart:false})}
  f.file = path.join(directory, 'workspace.json')
  f.hud = path.join(runtime, 'spatial-glasses', 'desktop-hud.json')
  f.run = async (command, args, timeout) => {
    if (command === '/usr/bin/gnome-extensions') {
      assert.deepEqual(args, ['list'])
      return {ok: true, text: f.stock ? stock : ''}
    }
    assert.equal(command, '/usr/bin/python3')
    assert.equal(timeout, 30000)
    assert.deepEqual(args.slice(0,3), ['-E','-s','-B'])
    assert.equal(args[3], path.join(root, 'glasses', kind === 'kde' ? 'kde.py' : 'setup.py'))
    f.calls.push(args.slice(4))
    const action = args[4]
    if (action === 'disable') return {ok: !f.failStop, text: ''}
    if (action === 'prepare' || action === 'configure')
      return json({state: f[action], message: 'Host response'}, f[action] !== 'blocked')
    assert.ok(['check','start'].includes(action))
    return json(f[action])
  }
  f.open = (type = kind) => new Workspace({ directory, root, kind: type, runtime, run: f.run, report: async () => f.report })
  f.ws = f.open()
  return f
}

test('only GNOME and Plasma 6 Wayland on Linux select native helpers', () => {
  const gnome = {XDG_CURRENT_DESKTOP:'custom:GNOME', XDG_SESSION_TYPE:'wayland'}
  const kde = {...gnome, XDG_CURRENT_DESKTOP:'KDE', KDE_SESSION_VERSION:'6'}
  assert.equal(desktop(gnome, 'linux'), 'gnome')
  assert.equal(desktop(kde, 'linux'), 'kde')
  assert.equal(desktop({...kde, KDE_SESSION_VERSION:'5'}, 'linux'), 'other')
  assert.equal(desktop({...gnome, XDG_SESSION_TYPE:'x11'}, 'linux'), 'other')
  assert.equal(desktop(gnome, 'darwin'), 'other')
  assert.equal(desktop({}, 'linux'), 'other')
  assert.deepEqual(preferences({screens:'2',curve:0,placement:'--bogus',margin:'x'},'gnome'), defaults)
  assert.equal(preferences(defaults, 'kde').placement, 'off')
  assert.deepEqual(flags({...defaults, curve:false}), ['--screens','3','--placement','side','--margin','compact','--keep-curve'])
})

test('unsupported sessions start only in preview and never invoke a helper', async t => {
  const f = await fixture(t, 'other')
  assert.equal((await f.ws.init()).state, 'unsupported')
  assert.equal((await f.ws.start()).state, 'unsupported')
  assert.deepEqual(f.calls, [])
})

test('GNOME setup stages once, resumes after login and accepts live updates', async t => {
  const f = await fixture(t)
  f.stock = false
  assert.equal((await f.ws.init()).state, 'setup')
  f.stock = true
  assert.equal((await f.ws.init()).state, 'idle')
  assert.deepEqual(f.calls, [])
  f.prepare = 'login'
  assert.equal((await f.ws.start()).state, 'login')
  assert.equal(f.ws.started, false)
  const pref = {screens:2,placement:'overlay',curve:false,margin:'roomy'}
  await f.ws.set(pref)
  assert.deepEqual(f.calls, [['prepare',...flags(defaults)],['configure',...flags(pref)]])
  assert.equal((await fs.stat(f.file)).mode & 0o777, 0o600)
  assert.deepEqual(JSON.parse(await fs.readFile(f.file)).gnome, {...pref, resume:true})
  f.prepare = 'enabled'
  const resumed = f.open()
  assert.equal((await resumed.init()).state, 'waiting')
  assert.deepEqual(f.calls.at(-1), ['prepare', ...flags(pref)])
  f.report = report({screens:2, target:2, placement:'overlay'})
  assert.equal((await resumed.inspect()).state, 'ready')
  f.configure = 'blocked'
  await assert.rejects(resumed.set(defaults), /Host response/)
  assert.deepEqual(resumed.pref, pref)
  f.failStop = true
  await assert.rejects(resumed.stop(), /Unable to stop/)
  assert.equal(resumed.started, true)
  f.failStop = false
  assert.equal((await resumed.stop()).state, 'idle')
  assert.equal(JSON.parse(await fs.readFile(f.file)).gnome.resume, false)
})

test('GNOME adopts existing reports with no install and refuses incomplete or expired status', async t => {
  const f = await fixture(t)
  f.report = report({target:2, screens:2, placement:'overlay'})
  assert.equal((await f.ws.init()).state, 'ready')
  assert.equal(f.ws.pref.screens, 2)
  assert.deepEqual(f.calls, [])
  f.report = report({target:2, screens:1})
  assert.equal((await f.ws.inspect()).state, 'waiting')
  assert.equal(describe(report({target:1}), 3)[0], 'waiting')
  assert.equal(describe(report({outputs:'failed'}), 3)[0], 'blocked')
  assert.equal(describe(report({phase:'locked'}), 3)[0], 'waiting')
  f.report = null
  f.ws.enabledAt = Date.now() - 6000
  assert.equal((await f.ws.inspect()).state, 'blocked')
})

test('status accepts fresh private files only and cannot follow a linked runtime subdirectory', async t => {
  const f = await fixture(t)
  const dir = path.dirname(f.hud), file = path.join(dir, 'status.json')
  await fs.mkdir(dir, {mode:0o700})
  for (const data of [report({version:1}), report({updated:Date.now()-5000}), report({updated:Date.now()+5000})]) {
    await atomic(file, JSON.stringify(data))
    assert.equal(await status(f.runtime), null)
  }
  const valid = report()
  await atomic(file, JSON.stringify(valid))
  assert.deepEqual(await status(f.runtime), valid)
  await fs.chmod(file, 0o644)
  assert.equal(await status(f.runtime), null)
  await fs.chmod(file, 0o600)
  await fs.rename(dir, dir + '-outside')
  await fs.symlink(dir + '-outside', dir)
  assert.equal(await status(f.runtime), null)
})

test('malformed saved preferences recover and a blocked prepare never enables polling', async t => {
  const f = await fixture(t)
  await fs.mkdir(f.directory)
  await atomic(f.file, '"damaged"')
  await f.ws.init()
  f.prepare = 'blocked'
  assert.equal((await f.ws.start()).state, 'blocked')
  assert.equal(f.ws.started, false)
  assert.deepEqual(JSON.parse(await fs.readFile(f.file)).gnome, {...defaults, resume:false})
})

test('Plasma adds at most once until disconnect, leaves displays alone on stop, writes private HUD settings', async t => {
  const f = await fixture(t, 'kde')
  assert.equal((await f.ws.init()).state, 'idle')
  const pref = {...defaults, placement:'overlay', margin:'roomy'}
  await f.ws.set(pref)
  assert.deepEqual(JSON.parse(await fs.readFile(f.hud)), {placement:'overlay', margin:'roomy'})
  assert.equal((await fs.stat(f.hud)).mode & 0o777, 0o600)
  assert.equal((await f.ws.start()).state, 'ready')
  assert.deepEqual(f.calls.at(-1), ['start','--screens','3'])
  assert.equal((await f.ws.inspect()).state, 'blocked')
  f.check = plasma({connected:false,canStart:false,screens:0})
  assert.equal((await f.ws.inspect()).state, 'waiting')
  f.check = plasma()
  assert.equal((await f.ws.inspect()).state, 'ready')
  assert.equal(f.calls.filter(([name]) => name === 'start').length, 2)
  await f.ws.stop()
  await f.ws.inspect()
  assert.equal(f.calls.filter(([name]) => name === 'start').length, 2)
  assert.equal(JSON.parse(await fs.readFile(f.file)).kde.resume, false)
})

test('a rejected KDE runtime cannot leave automatic display requests armed', async t => {
  const f = await fixture(t, 'kde')
  await f.ws.init()
  await fs.chmod(f.runtime, 0o755)
  await assert.rejects(f.ws.start(), /private/)
  assert.equal(f.ws.started, false)
  await f.ws.inspect()
  assert.equal(f.calls.some(([name]) => name === 'start'), false)
})

test('malformed KDE check data cannot authorize a start command', async t => {
  const f = await fixture(t, 'kde')
  await f.ws.init()
  for (const check of [
    plasma({canStart:'false'}), plasma({connected:false}), plasma({target:1}),
    plasma({state:'blocked'}), plasma({state:'ready',screens:1,canStart:false}),
  ]) {
    f.check = check
    await assert.rejects(f.ws.start(), /valid response/)
  }
  assert.equal(f.calls.some(([name]) => name === 'start'), false)
})

test('a settings save failure restores the previous KDE desktop HUD and launcher state', async t => {
  const f = await fixture(t, 'kde')
  await f.ws.init()
  await f.ws.set({...defaults,placement:'off'})
  f.ws.file = path.join(f.directory, 'missing', 'workspace.json')
  await assert.rejects(f.ws.set({...defaults,placement:'overlay'}), {code:'ENOENT'})
  assert.equal(f.ws.pref.placement, 'off')
  assert.equal(f.ws.all.kde.placement, 'off')
  assert.equal(JSON.parse(await fs.readFile(f.hud)).placement, 'off')
})

test('a KDE service failure does not allow repeated creation and target changes count only missing displays', async t => {
  const f = await fixture(t, 'kde')
  await f.ws.init()
  await f.ws.start()
  f.check = plasma({state:'blocked', connected:false,canStart:false,screens:0})
  assert.equal((await f.ws.inspect()).state, 'blocked')
  f.check = plasma()
  await f.ws.inspect()
  assert.equal(f.calls.filter(([name]) => name === 'start').length, 1)
  f.check = plasma({target:2, screens:3, state:'ready', canStart:false})
  assert.equal((await f.ws.set({...defaults, screens:2, placement:'off'})).state,'ready')
  assert.equal(f.calls.filter(([name]) => name === 'start').length, 1)
  f.check = plasma({screens:2})
  await f.ws.set({...defaults,placement:'overlay'})
  assert.equal(f.calls.filter(([name]) => name === 'start').length, 2)
  assert.equal((await f.ws.stop()).started, false)
})

test('a GNOME helper failure cannot claim an enabled session even if stdout says enabled', async t => {
  const f = await fixture(t)
  await f.ws.init()
  f.ws.run = async () => json({state:'enabled',message:'Incomplete response'},false)
  await assert.rejects(f.ws.start(), /valid response/)
  assert.equal(f.ws.started,false)
})
