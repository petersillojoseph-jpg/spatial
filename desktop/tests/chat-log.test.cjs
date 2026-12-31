const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { ChatLog, prune, requested } = require('../electron/chat-log')
const Profile = require('../electron/profile')

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'jarvis-log-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const profile = new Profile(dir)
  const logs = new ChatLog(profile.data, assert.fail)
  logs.append('user', 'off by default', 'text')
  assert.equal(fs.existsSync(logs.root), false)
  logs.enabled = true
  return { profile, logs }
}
test('only direct requests for chat logs enable text search', () => {
  for (const s of [
    'Search my Jarvis chat logs for blue',
    '/logs yesterday',
    'Hey Jarvis, please read our previous chats.',
    'Could you check my chat logs?',
    'Search my chat logs for logs',
  ])
    assert.ok(requested(s), s)
  for (const s of [
    'What do you remember?',
    'Check my preferences',
    'Review the logs',
    'Search Codex chats',
    'Do not read my chat logs',
    'How do I search my chat logs?',
    'Check chat log settings',
    'Save my chat logs for 30 days',
    'If I say “search my chat logs”',
    'Check our conversations',
    'Please delete chat logs',
    'Read chat logs only if I ask',
  ])
    assert.ok(!requested(s), s)
})

test('30 day cutoff uses creation time without reading content and protects unrelated files', async (t) => {
  const { profile, logs } = fixture(t)
  const now = Date.now(),
    cutoff = now - 30 * 86400000
  const index = path.join(profile.memory, 'index.md')
  const original = fs.readFileSync(index, 'utf8')
  logs.append('user', 'New message', 'text')
  const [file] = fs.readdirSync(logs.root)
  assert.equal(fs.statSync(logs.root).mode & 0o777, 0o700)
  assert.equal(fs.statSync(path.join(logs.root, file)).mode & 0o777, 0o600)
  const at = (time) => path.join(logs.root, time + '-' + randomUUID() + '.json')
  const old = at(cutoff),
    fresh = at(cutoff + 1),
    link = at(cutoff - 1)
  fs.writeFileSync(old, 'expired')
  fs.writeFileSync(fresh, 'fresh')
  fs.symlinkSync(index, link)
  const other = path.join(logs.root, 'unrelated.json')
  fs.writeFileSync(other, 'leave alone')
  const read = t.mock.method(fs, 'readFileSync', () => assert.fail('Pruning read content'))
  prune(logs.root, now)
  read.mock.restore()
  assert.ok(!fs.existsSync(old))
  for (const f of [fresh, link, other]) assert.ok(fs.existsSync(f))
  assert.equal(fs.readFileSync(index, 'utf8'), original)
})

test('search is restricted to a single active request, skips expired entries and cannot follow links', async (t) => {
  const { logs, profile } = fixture(t)
  const time = Date.now()
  logs.append('assistant', 'one', 'text')
  const expired = path.join(logs.root, time - 31 * 86400000 + '-' + randomUUID() + '.json')
  fs.writeFileSync(expired, JSON.stringify({ text: 'expired' }))
  fs.symlinkSync(
    path.join(profile.memory, 'index.md'),
    path.join(logs.root, time - 5 + '-' + randomUUID() + '.json'),
  )
  const now = t.mock.method(Date, 'now', () => time + 50)
  await assert.rejects(logs.search('a'), /explicitly/)
  logs.request('Search my chat logs', 'a')
  await assert.rejects(logs.search('b'), /explicitly/)
  assert.deepEqual(
    (await logs.search('a')).rows.map((m) => m.text),
    ['one'],
  )
  now.mock.mockImplementation(() => time + 121000)
  await assert.rejects(logs.search('a'), /explicitly/)
  logs.request('/logs', 'a')
  logs.request('Hello', 'a')
  await assert.rejects(logs.search('a'), /explicitly/)
})

test('index refresh reads only matching Markdown topics, never symlinks or traversals', (t) => {
  const { profile } = fixture(t)
  const p = (name) => path.join(profile.memory, name)
  fs.writeFileSync(p('plan.md'), 'Orion is active')
  fs.writeFileSync(p('private.md'), 'sensitive')
  fs.symlinkSync(p('private.md'), p('linked.md'))
  assert.doesNotMatch(profile.context('Orion'), /Orion is active/)
  fs.appendFileSync(
    p('index.md'),
    '\n- [Orion](plan.md)\n- [Other](private.md)\n- [Orion](linked.md)\n- [Orion](../private.md)\n',
  )
  const value = profile.context('Orion')
  assert.match(value, /Orion is active/)
  assert.doesNotMatch(value, /sensitive/)
  assert.doesNotMatch(profile.context('Another question'), /Orion is active/)
})
