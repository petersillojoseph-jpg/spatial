// Private, local transcripts. Expiry depends on the creation time in our own
// filenames, never on a content scan, read time, or the last use of a chat.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const lifetime = 30 * 86400000
const recordName = /^(\d{13})-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.json$/

function requested(text) {
  if (typeof text !== 'string') return false
  const s = text.toLowerCase().trim().replace(/[’]/g, "'")
  if (/^\/logs(?:\s|$)/.test(s)) return true
  if (/\b(?:no|not|never|without|avoid|don't|unless|except|stop|disable|only if)\b/.test(s)) return false
  const command = s.replace(/^(?:(?:hey )?jarvis[, ]+)?(?:(?:can|would|could|will) you )?(?:please )?/, '')
  const target = command.match(
    /^(?:search|read|check|open|find|review|look (?:up|in|through|at|back at)|show(?: me)?|summari[sz]e|pull up|retrieve) (?:in |through )?(?:my |our |the |your )?(.+)$/,
  )?.[1]
  if (!target) return false
  // Deliberately fail closed on generic logs, hypothetical/quoted commands,
  // questions about logging policy and other apps' history.
  return (
    /^(?:(?:previous|past|old|recent|last|saved|local) )?(?:jarvis )?(?:chat logs?|conversation logs?|chat transcripts?|voice transcripts?|jarvis logs?)(?:[.!?,]*$| (?:for|from|about|on|where|containing|and|please)\b)/.test(
      target,
    ) ||
    /^(?:past|previous|last|old|recent|saved) (?:jarvis )?(?:chats?|conversations?)(?:[.!?,]*$| (?:for|from|about|on|where|containing|and|please)\b)/.test(
      target,
    )
  )
}

function files(root) {
  const dir = fs.lstatSync(root, { throwIfNoEntry: false })
  if (!dir) return []
  if (!dir.isDirectory()) throw Error('Invalid transcript directory')
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isFile() && recordName.test(e.name))
    .map((e) => e.name)
}

function prune(root, now = Date.now()) {
  for (const name of files(root))
    if (Number(name.slice(0, 13)) <= now - lifetime) fs.rmSync(path.join(root, name), { force: true })
}

class ChatLog {
  constructor(data, warn) {
    this.root = path.join(data, 'chat-logs')
    this.warn = warn
    this.enabled = false
    this.reset()
  }
  reset() {
    this.id = randomUUID()
    this.grant = null
  }
  prune() {
    try {
      prune(this.root)
    } catch {
      this.warn('Could not clean up expired Jarvis chats.')
    }
  }
  append(role, text, source, partial = false) {
    if (!this.enabled || !['user', 'assistant'].includes(role) || typeof text !== 'string' || !text.trim())
      return
    try {
      const time = Date.now()
      fs.mkdirSync(this.root, { mode: 0o700, recursive: true })
      if (!fs.lstatSync(this.root).isDirectory()) throw Error()
      const file = path.join(this.root, time + '-' + randomUUID() + '.json')
      fs.writeFileSync(
        file,
        JSON.stringify({
          time: new Date(time).toISOString(),
          chat: this.id,
          role,
          source,
          text,
          ...(partial && { partial: true }),
        }) + '\n',
        { mode: 0o600, flag: 'wx' },
      )
    } catch {
      this.warn('Jarvis could not save this chat message. Check disk space and folder permissions.')
    }
  }
  // Only the actual user input can grant access. Tool arguments and model
  // output cannot create or renew the grant.
  request(text, turnId = null) {
    this.grant = this.enabled && requested(text) ? { before: Date.now(), turnId } : null
  }
  async search(turnId, query = '', before) {
    const grant = this.grant
    const check = () => {
      if (
        !this.enabled ||
        !grant ||
        grant !== this.grant ||
        !turnId ||
        grant.turnId !== turnId ||
        Date.now() - grant.before > 120000
      )
        throw Error('Ask explicitly to search Jarvis chat logs, or start a message with /logs.')
    }
    check()
    if (typeof query !== 'string' || query.length > 200) throw Error('Choose a shorter search.')
    if (before && (typeof before !== 'string' || !recordName.test(before))) throw Error('Invalid cursor.')
    const match = query.trim().toLowerCase()
    const rows = []
    let size = 0
    const cutoff = Date.now() - lifetime
    for (const name of files(this.root).sort().reverse()) {
      const time = Number(name.slice(0, 13))
      if (time <= cutoff || time >= grant.before || (before && name >= before)) continue
      check()
      let handle
      try {
        handle = await fs.promises.open(
          path.join(this.root, name),
          fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
        )
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024) continue
        check()
        const entry = JSON.parse(await handle.readFile('utf8'))
        if (typeof entry.text !== 'string' || !entry.text.toLowerCase().includes(match)) continue
        const offset = match ? Math.max(0, entry.text.toLowerCase().indexOf(match) - 3000) : 0
        const text = entry.text.slice(offset, offset + 8000)
        rows.push({
          time: entry.time,
          chat: entry.chat,
          role: entry.role,
          text,
          partial: entry.partial === true,
        })
        size += text.length
        if (rows.length >= 20 || size >= 32000) {
          check()
          return { rows, cursor: name }
        }
      } catch (e) {
        if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e
      } finally {
        await handle?.close()
      }
    }
    check()
    return { rows, cursor: null }
  }
}
module.exports = { ChatLog, prune, requested }

if (require.main === module && process.argv[2] === '--prune')
  prune(path.join(require('node:os').homedir(), '.local', 'share', 'jarvis', 'chat-logs'))
