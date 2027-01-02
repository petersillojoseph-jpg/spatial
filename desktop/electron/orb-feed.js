// The Shell extension owns the heartbeat. Only the most recent orb frame is
// shared. Directories and the destination never come from the renderer.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

module.exports = function orbFeed({ runtime, paused, action, now = Date.now }) {
  if (!runtime || !path.isAbsolute(runtime)) return null
  const dir = path.join(runtime, 'spatial-glasses')
  const marker = path.join(dir, 'active')
  const output = path.join(dir, 'orb.rgba')
  const uid = process.getuid()
  let last = -Infinity, writing = false, sent = false, generation = 0

  function privateDirectory(file) {
    const s = fs.lstatSync(file)
    return s.isDirectory() && s.uid === uid && (s.mode & 0o777) === 0o700
  }
  function clear() {
    generation++
    if (!sent) return
    sent = false
    try {
      if (privateDirectory(runtime) && privateDirectory(dir)) fs.unlinkSync(output)
    } catch {
      // The Shell may have already removed the runtime directory.
    }
  }
  function ready() {
    try {
      if (!paused() && privateDirectory(runtime) && privateDirectory(dir)) {
        const s = fs.lstatSync(marker)
        const elapsed = now() - s.mtimeMs
        if (s.isFile() && s.uid === uid && elapsed >= -1 && elapsed <= 3000) return true
      }
    } catch {
      // No running companion. Jarvis is also usable on its own.
    }
    clear()
    return false
  }
  action('orbReady', ready)
  action('orbFrame', async (status, pixels) => {
    const time = now()
    const valid = status === 0 ? pixels === null : pixels instanceof Uint8Array && pixels.length === 256 * 160 * 4
    if (
      writing || (time >= last && time - last < 50) ||
      !Number.isInteger(status) || status < 0 || status > 5 ||
      !valid || !ready()
    ) return false
    const frame = Buffer.alloc(16 + 256 * 160 * 4)
    frame.write('ORB1')
    frame[4] = status
    frame.writeDoubleLE(time, 8)
    if (pixels) frame.set(pixels, 16)
    const temp = path.join(dir, '.orb-' + randomUUID())
    const session = generation
    let published = false
    writing = true
    last = time
    try {
      await fs.promises.writeFile(temp, frame, { mode: 0o600, flag: 'wx' })
      // Drop in-flight frames across a lock, suspend or session teardown.
      if (session !== generation || !ready()) return false
      fs.renameSync(temp, output)
      published = sent = true
      return true
    } catch {
      return false
    } finally {
      writing = false
      if (!published) await fs.promises.unlink(temp).catch(() => {})
    }
  })
  return clear
}
