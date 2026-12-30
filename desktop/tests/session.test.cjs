const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const Session = require('../electron/session')
const options = { model: 'gpt-6.1-terra', effort: 'low' }
class Mock extends EventEmitter {
  calls = []
  async init() {}
  async rpc(name, params) {
    this.calls.push({ name, params })
    switch (name) {
      case 'account/read':
        return { account: { type: 'chatgpt' } }
      case 'model/list':
        return { data: [{ model: options.model, supportedReasoningEfforts: [{ reasoningEffort: 'low' }] }] }
      case 'config/read':
        return { config: { mcp_servers: { tool: { enabled: true } } } }
      case 'thread/start':
        return {
          thread: { id: 'test' },
          model: params.model,
          reasoningEffort: params.config.model_reasoning_effort,
          sandbox: { type: 'readOnly' },
        }
      case 'thread/images/read':
        return { result: 'iVBORw==' }
    }
  }
  send(data) {
    this.sent = data
  }
  close() {
    this.closed = true
  }
}
async function setup() {
  const events = []
  const host = new Session('/test', (type, data) => events.push({ type, data }), Mock)
  await host.connect()
  return { host, events, c: host.client }
}
test('ephemeral read-only voice, isolated task and media models', async () => {
  const { host, c } = await setup()
  await host.start(options, 'v=0', 1)
  const start = c.calls.find((m) => m.name === 'thread/start').params
  assert.equal(start.ephemeral, true)
  assert.equal(start.model, options.model)
  assert.equal(start.sandbox, 'read-only')
  assert.equal(start.config.mcp_servers.tool.enabled, false)
  const voice = c.calls.at(-1).params
  assert.equal(voice.model, undefined)
  assert.equal(voice.transport.type, 'webrtc')
  await host.send(options, 'Hey')
  assert.equal(c.calls.at(-1).name, 'thread/realtime/appendText')
  await host.stop()
  assert.equal(c.calls.at(-1).name, 'thread/realtime/stop')
})
test('ignore wrong threads and late captions, no replay of speech', async () => {
  const { host, c, events } = await setup()
  await host.start(options, 'v=0', 2)
  const message = {
    method: 'thread/realtime/transcript/done',
    params: { role: 'user', threadId: 'test', text: 'Hello' },
  }
  c.emit('event', { ...message, params: { ...message.params, threadId: 'stranger' } })
  c.emit('event', message)
  await host.stop()
  c.emit('event', message)
  assert.equal(events.length, 1)
  assert.equal(events[0].data.token, 2)
  assert.equal(c.calls.filter((m) => m.name === 'turn/start').length, 0)
})
test('no microphone handshake after cancelling during thread setup', async () => {
  const { host, c } = await setup()
  const start = host.start(options, 'v=0', 1)
  await host.stop()
  await start
  assert.equal(
    c.calls.some((x) => x.name === 'thread/realtime/start'),
    false,
  )
})
test('deny permission escalation and unsupported models', async () => {
  const { host, c } = await setup()
  await assert.rejects(host.ensure({ ...options, effort: 'unsupported' }))
  c.emit('request', { method: 'item/fileChange/requestApproval', id: 18 })
  assert.deepEqual(c.sent, { id: 18, result: { decision: 'decline' } })
})
test('read image by item and deduplicate result', async () => {
  const { host, c, events } = await setup()
  await host.ensure(options)
  const item = {
    threadId: 'test',
    turnId: 'job',
    item: { id: 'image', type: 'imageGeneration', status: 'completed' },
  }
  await host.image(item)
  await host.image(item)
  assert.equal(c.calls.at(-1).params.index, 0)
  assert.equal(events.length, 1)
  assert.ok(events[0].data.url.startsWith('data:image/png;base64,'))
  await host.send(options, 'Change color', 'image')
  assert.equal(c.calls.at(-1).params.input[1].type, 'image')
})

test('History sends directly to a listed chat and releases it when done', async () => {
  const { host, c, events } = await setup()
  const rpc = c.rpc.bind(c)
  c.rpc = async (method, p) => {
    if (method === 'thread/list') {
      assert.equal(p.currentAccountOnly, true)
      return { data: [{ id: 'first', name: 'Fixture' }] }
    }
    if (method === 'thread/turns/list')
      return {
        data: [
          {
            items: [
              { type: 'userMessage', content: [{ type: 'text', text: 'hello' }] },
              { type: 'reasoning', text: 'private' },
            ],
          },
        ],
      }
    if (method === 'thread/resume') {
      assert.equal(p.threadId, 'first')
      assert.equal(p.sandbox, 'read-only')
      return { thread: { id: p.threadId }, sandbox: { type: 'readOnly' } }
    }
    if (method === 'turn/start') {
      assert.equal(p.threadId, 'first')
      return { turn: { id: 'chat-turn' } }
    }
    return rpc(method, p)
  }
  const w = host.space
  await assert.rejects(w.run(options, 'test', 'first'))
  await w.search()
  assert.deepEqual((await w.read('first')).rows, [{ role: 'user', text: 'hello' }])
  host.approve = () => assert.fail('Sending a message must not request approval')
  await w.run(options, 'test', 'first')
  c.emit('event', { method: 'turn/completed', params: { threadId: 'first', turn: { id: 'chat-turn' } } })
  assert.equal(events.at(-1).data.state, 'Complete')
  assert.equal(host.thread, null)
  assert.deepEqual(c.calls.at(-1), { name: 'thread/unsubscribe', params: { threadId: 'first' } })
})
test('parallel workers stay isolated and return results to the caller in task order', async () => {
  const { host, c, events } = await setup()
  await host.ensure(options)
  const rpc = c.rpc.bind(c)
  let n = 0
  c.rpc = async (method, p) => {
    if (method === 'thread/start') {
      assert.equal(p.dynamicTools, undefined)
      assert.equal(p.ephemeral, true)
      return { thread: { id: 'job' + ++n }, sandbox: { type: 'readOnly' } }
    }
    if (method === 'turn/start') return { turn: { id: 't' } }
    return rpc(method, p)
  }
  const promise = host.space.invoke({
    tool: 'jarvis_agents',
    threadId: 'test',
    arguments: { tasks: ['a', 'b', 'c'] },
  })
  await new Promise((r) => setImmediate(r))
  await assert.rejects(host.space.run(options, 'overflow'), /Three/)
  for (const threadId of ['job3', 'job1', 'job2']) {
    c.emit('event', {
      method: 'item/completed',
      params: { threadId, turnId: 't', item: { type: 'agentMessage', text: threadId } },
    })
    c.emit('event', { method: 'turn/completed', params: { threadId, turn: { id: 't' } } })
  }
  assert.deepEqual(
    (await promise).map((v) => v.answer),
    ['job1', 'job2', 'job3'],
  )
  assert.equal(events.filter((x) => x.type === 'reply').length, 0)
  await assert.rejects(host.space.invoke({ threadId: 'job1', tool: 'jarvis_terminal' }), /Unavailable/)
})

test('desktop actions require native approval, reject invalid argv and cannot run on denial', async () => {
  const { host } = await setup()
  const dialog = {
    showMessageBox: async (win, options) => {
      assert.equal(options.buttons[options.defaultId], 'Cancel')
      assert.ok(options.detail.includes('/usr/bin/true'))
      assert.ok(options.detail.includes('["one argument"]'))
      return { response: 0 }
    },
  }
  require('../electron/actions')({ host, dialog, action: () => {} })
  await assert.rejects(host.command('true', ['one argument']), /Cancelled/)
  await assert.rejects(host.command('../true', []), /literal/)
  await assert.rejects(host.command('true', ['bad\narg']), /literal/)
})

test('voice messages to chats held by another writer go to the native queue once without approval', async () => {
  const { host, c, events } = await setup()
  await host.ensure(options)
  host.approve = () => assert.fail('No confirmation for chat messages')
  const rpc = c.rpc.bind(c)
  const queued = []
  c.rpc = async (method, p) => {
    if (method === 'thread/list') return { data: [{ id: 'destination', name: 'Target' }] }
    if (method === 'thread/resume') throw Error('thread destination already has an active writer')
    if (method === 'thread/queue/add') {
      queued.push(p)
      return { queuedSubmission: { id: 'queue1' } }
    }
    return rpc(method, p)
  }
  await host.space.search()
  const send = (id) =>
    host.space.invoke({ threadId: 'test', tool: 'jarvis_message', arguments: { id, message: 'hello' } })
  await assert.rejects(send(undefined))
  await assert.rejects(send('other'))
  assert.deepEqual(await send('destination'), {
    state: 'Queued',
    chat: 'Target',
    queuedSubmissionId: 'queue1',
  })
  assert.equal(queued.length, 1)
  assert.equal(queued[0].threadId, 'destination')
  assert.ok(queued[0].clientUserMessageId)
  assert.deepEqual(queued[0].input, [{ type: 'text', text: 'hello' }])
  assert.equal(events.at(-1).data.state, 'Queued')
  assert.equal(host.space.jobs.size, 0)
  assert.equal(
    c.calls.some((r) => r.name === 'turn/start'),
    false,
  )
})
test('chat send does not enqueue on an unrelated resume error or an ambiguous turn timeout', async () => {
  const { host, c } = await setup()
  const rpc = c.rpc.bind(c)
  let failResume = true
  c.rpc = async (method, p) => {
    if (method === 'thread/list') return { data: [{ id: 'target', name: 'Fixture' }] }
    if (method === 'thread/resume') {
      if (failResume) throw Error('Account unavailable')
      return { thread: { id: 'target' }, sandbox: { type: 'readOnly' } }
    }
    if (method === 'turn/start') throw Error('turn/start timed out')
    return rpc(method, p)
  }
  await host.space.search()
  await assert.rejects(host.space.run(options, 'hello', 'target'), /Account unavailable/)
  failResume = false
  await assert.rejects(host.space.run(options, 'hello', 'target'), /timed out/)
  assert.equal(
    c.calls.some((r) => r.name === 'thread/queue/add'),
    false,
  )
})

test('a local snapshot stays in the HUD and a requested screenshot is shared once per Codex turn', async () => {
  const { pathToFileURL } = require('node:url')
  const { host, c, events } = await setup()
  await host.ensure(options)
  const file = require.resolve('../public/jarvis.png')
  const ui = {}
  let requests = 0
  require('../electron/actions')({
    host,
    action: (name, handler) => { ui[name] = handler },
    dialog: { showMessageBox: () => assert.fail('No screenshot confirmation') },
    runPortal: async (program, args) => {
      assert.equal(program, '/usr/bin/python3')
      assert.equal(args[0], '-I')
      assert.match(args[1], /screenshot\.py$/)
      requests++
      return { stdout: pathToFileURL(file).href + '\n' }
    },
    nativeImage: {
      createFromPath(path) {
        assert.equal(path, file)
        return {
          isEmpty: () => false,
          getSize: () => ({ width: 800, height: 600 }),
          toDataURL: () => 'data:image/png;base64,fixture',
        }
      },
    },
  })
  assert.equal(await ui.capture(), undefined)
  assert.equal(c.sent, undefined)
  assert.equal(host.images.size, 1)
  const params = { threadId: host.thread, tool: 'jarvis_screenshot' }
  for (const turnId of ['one', 'two']) {
    host.event('turn/started', { turn: { id: turnId } })
    if (turnId === 'two') params.supportedResultFormat = 'structuredContent'
    await host.space.handle({ id: turnId, params: { ...params, turnId } })
    assert.equal(c.sent.result.success, true)
    const url = 'data:image/png;base64,fixture'
    if (turnId === 'one') {
      assert.deepEqual(c.sent.result.contentItems, [{ type: 'inputImage', imageUrl: url }])
    } else {
      assert.deepEqual(c.calls.at(-1), {
        name: 'turn/steer',
        params: { threadId: host.thread, expectedTurnId: turnId, input: [{ type: 'image', url }] },
      })
      assert.equal(c.sent.result.contentItems[0].type, 'inputText')
      assert.equal(JSON.stringify(c.sent).includes(url), false)
    }
    await assert.rejects(host.space.invoke({ ...params, turnId }), /fresh request/)
  }
  await assert.rejects(host.space.invoke({ ...params, turnId: 'one' }), /fresh request/)
  await assert.rejects(host.space.invoke({ ...params, threadId: 'other', turnId: 'two' }), /Unavailable/)
  assert.equal(requests, 3)
  assert.equal(events.filter(e => e.type === 'image').length, 3)
})

test('locked, denied, overlapping and cancelled screenshots never deliver an image', async () => {
  const { host } = await setup()
  const pending = Promise.withResolvers()
  let count = 0
  require('../electron/actions')({
    host,
    action: () => {},
    runPortal: async () => {
      if (++count === 1) throw Object.assign(Error('Denied'), { code: 2 })
      return pending.promise
    },
  })
  host.paused = true
  await assert.rejects(host.capture(), /Unlock/)
  assert.equal(count, 0)
  host.paused = false
  await assert.rejects(host.capture(), /denied/)
  const capture = host.capture()
  await assert.rejects(host.capture(), /already in progress/)
  await host.stop()
  pending.resolve({ stdout: 'file:///synthetic.png' })
  await assert.rejects(capture, /cancelled/)
  assert.equal(count, 2)
  assert.equal(host.images.size, 0)
})

test('environment changes are limited to the foreground turn and built-in worlds', async () => {
  const { host, events } = await setup()
  await host.start(options, 'v=0', 1)
  host.current = 'test-turn'
  const request = (args, turnId = host.current, threadId = host.thread) =>
    host.space.invoke({ threadId, turnId, tool: 'jarvis_environment', arguments: args })
  const changes = { scene: 'Orbit', weather: 'Snow', hour: 18.5, zen: true }
  await assert.rejects(request(changes, 'old'))
  await assert.rejects(request(changes, host.current, 'worker'))
  for (const args of [
    { scene: 'new world' },
    { url: 'file:///test' },
    { hour: Infinity },
    { zen: 1 },
    { weather: 'unknown' },
  ]) {
    await assert.rejects(request(args))
  }
  await request(changes)
  assert.deepEqual(
    events.filter((e) => e.type === 'environment'),
    [{ type: 'environment', data: changes }],
  )
})
