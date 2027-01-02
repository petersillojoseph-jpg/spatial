const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const Session = require('../electron/session')

class Client extends EventEmitter {
  calls = []
  async rpc(method, params) {
    this.calls.push({ method, params })
    if (method === 'thread/realtime/start') await this.handshake
    if (method === 'thread/realtime/appendText') await this.append
  }
}

async function fixture(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'source-view-'))
  t.after(() => fs.rm(folder, { recursive: true, force: true }))
  const notices = []
  const host = new Session(folder, (type, text) => notices.push({ type, text }))
  host.client = new Client()
  host.ensure = async () => (host.thread = 'local')
  const file = path.join(folder, 'src/motion.ts')
  await fs.mkdir(path.dirname(file))
  await fs.writeFile(file, 'first line\r\nlocal canvas text\r\nthird line')
  const build = host.build
  const data = await build.read('src/motion.ts')
  const target = { path: 'src/motion.ts', start: 2, end: 3, revision: data.revision }
  return { host, calls: host.client.calls, build, data, target, notices, file, folder }
}

test('Build lists and reads bounded UTF-8 sources within the chosen project', async t => {
  const { folder, build, data, file } = await fixture(t)
  assert.equal(data.text, 'first line\nlocal canvas text\nthird line')
  assert.deepEqual(await build.read('src/motion.ts'), data)
  for (const dir of ['node_modules', 'dist', '.hidden', 'vendor']) {
    await fs.mkdir(path.join(folder, dir))
    await fs.writeFile(path.join(folder, dir, 'x.js'), 'hidden')
  }
  for (const [name, text] of Object.entries({
    '.env': 'hidden', 'private.key': 'hidden', 'secrets.json': '{}', 'id_rsa.txt': 'hidden',
    'vars.js': 'const password = "fixture only"', 'remote.pem': 'hidden',
    'logo.png': 'not source', 'binary.js': 'x\0x', 'invalid.py': Buffer.from([255]),
    'huge.cpp': 'x'.repeat(262145), 'long.md': '\n'.repeat(5000), 'package-lock.json': '{}',
  })) {
    await fs.writeFile(path.join(folder, name), text)
    await assert.rejects(build.read(name))
  }
  await fs.symlink(file, path.join(folder, 'link.ts'))
  await fs.symlink(path.dirname(file), path.join(folder, 'alias'))
  await fs.link(path.join(folder, 'vars.js'), path.join(folder, 'other.js'))
  for (const name of ['link.ts', 'alias/motion.ts', 'node_modules/x.js', '../x.ts', file, 'src/../src/motion.ts',
    'x\n.ts', 'src\\motion.ts', 'other.js', null]) await assert.rejects(build.read(name))
  assert.deepEqual(await build.files(), { folder, files: ['src/motion.ts'], truncated: false })
})

test('Build rejects stale versions, invalid ranges and cross-folder races', async t => {
  const { build, file, host, target, calls } = await fixture(t)
  for (const patch of [{ start: 0 }, { start: 1.1 }, { end: 1 }, { end: 4 }, { start: 1, end: 501 },
    { path: '../motion.ts' }, { revision: 'old' }])
    await assert.rejects(build.focus({ ...target, ...patch }))
  const pending = build.focus(target)
  await build.focus(null)
  await assert.rejects(pending, /Selection changed/)
  assert.equal(build.target, null)
  const selecting = build.focus(target)
  host.cwd = path.dirname(file)
  await assert.rejects(selecting)
  assert.equal(build.target, null)
  assert.equal(calls.length, 0)
})

test('Build attaches only a line reference to a new or live CLI call and never submits a task', async t => {
  const { host, calls, build, target, file } = await fixture(t)
  assert.equal(await build.focus(target), true)
  await host.start({}, 'v=0', 1)
  const ref = calls[0].params.initialItems.at(-1)
  assert.equal(ref.role, 'developer')
  assert.ok(ref.text.includes('"path":"src/motion.ts","start":2,"end":3'))
  await build.focus({ ...target, start: 1 })
  assert.equal(calls.at(-1).method, 'thread/realtime/appendText')
  assert.equal(calls.at(-1).params.role, 'developer')
  await build.focus(null)
  assert.match(calls.at(-1).params.text, /cleared/)
  await build.focus(target)
  await fs.writeFile(file, 'changed\nmore\nlines')
  await build.read(target.path)
  assert.match(calls.at(-1).params.text, /cleared/)
  assert.equal(build.target, null)
  assert.ok(calls.every(({ method }) => method.startsWith('thread/realtime/')))
  assert.ok(!JSON.stringify(calls).includes('local canvas text'))
  assert.ok(!JSON.stringify(calls).includes(target.revision))
})

test('Build skips expired targets on call start and clears a live target on project changes', async t => {
  const { host, calls, notices, build, target, file } = await fixture(t)
  await build.focus(target)
  await fs.writeFile(file, 'one\ntwo\nthree')
  await host.start({}, 'v=0', 1)
  assert.equal(calls[0].params.initialItems.length, 1)
  assert.match(notices.at(-1).text, /target changed/)
  await build.focus({ ...target, revision: (await build.read(target.path)).revision })
  host.cwd = path.dirname(file)
  await build.stream.queue
  assert.match(calls.at(-1).params.text, /cleared/)
  assert.equal(build.target, null)
})

test('Build coalesces changes during handshake and cannot leak a queued update into a replacement call', async t => {
  const { host, calls, build, target } = await fixture(t)
  const gate = Promise.withResolvers()
  host.client.handshake = gate.promise
  const start = host.start({}, 'v=0', 1)
  await new Promise(resolve => setImmediate(resolve))
  await build.focus(target)
  assert.equal(calls.length, 1)
  gate.resolve()
  await start
  await build.stream.queue
  assert.equal(calls.length, 2)
  const pending = Promise.withResolvers()
  host.client.append = pending.promise
  const first = build.focus(null)
  await new Promise(resolve => setImmediate(resolve))
  const queued = build.focus(target)
  await new Promise(resolve => setImmediate(resolve))
  await host.stop()
  pending.resolve()
  await Promise.all([first, queued])
  assert.equal(calls.at(-1).method, 'thread/realtime/stop')
})
