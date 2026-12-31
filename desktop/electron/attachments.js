// Native media inputs carry the actual image/audio. Other formats get a private
// file snapshot on this machine so a queued message survives a move or restart.
const fs = require('node:fs/promises')
const { constants } = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { pipeline } = require('node:stream/promises')
const { createWriteStream } = require('node:fs')
const MiB = 1024 * 1024
const maxFiles = 8
const imageTypes = new Map([
  ['.jpg', 'jpeg'],
  ['.jpeg', 'jpeg'],
  ['.png', 'png'],
  ['.webp', 'webp'],
])

class Attachments {
  constructor(host) {
    this.host = host
    this.picks = new Map()
  }

  // The renderer receives opaque handles, never a general-purpose file reader.
  pick(paths) {
    if (paths.length > maxFiles) throw Error('Choose up to eight files.')
    return paths.map((file) => {
      const id = randomUUID()
      this.picks.set(id, file)
      if (this.picks.size > 64) this.picks.delete(this.picks.keys().next().value)
      return { id, name: path.basename(file) }
    })
  }

  async prepare(refs = [], fromTool) {
    if (!Array.isArray(refs) || refs.length > maxFiles) throw Error('Attach up to eight files.')
    const media = [],
      files = []
    let total = 0,
      inline = 0,
      folder
    try {
      for (const ref of refs) {
        if (typeof ref !== 'string' || !ref || ref.length > 4096 || /[\x00-\x1f]/.test(ref))
          throw Error('Invalid attachment.')
        let file = fromTool || ref.startsWith('image:') ? ref : this.picks.get(ref)
        if (file === 'selected-image') file = 'image:' + this.host.selectedImage
        if (!file) throw Error('Select the attachment again.')
        if (file === 'latest-image' || file.startsWith('image:')) {
          const image =
            file === 'latest-image'
              ? [...this.host.images.values()].at(-1)
              : this.host.images.get(file.slice(6))
          if (!image) throw Error('The selected image is unavailable.')
          inline += image.length
          if (inline > 32 * MiB) throw Error('Send fewer inline images at once.')
          media.push({ type: 'image', url: image })
          continue
        }

        const name = path.basename(file)
        if (/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name))
          throw Error('Rename this file before sending.')
        const source = file.startsWith('~/')
          ? path.resolve(os.homedir(), file.slice(2))
          : path.resolve(this.host.cwd, file)
        const handle = await fs.open(source, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
        try {
          const stat = await handle.stat()
          if (!stat.isFile() || !stat.size) throw Error('Select a nonempty regular file.')
          total += stat.size
          if (total > 512 * MiB) throw Error('Attachments exceed 512 MiB.')
          const ext = path.extname(name).toLowerCase()
          if (imageTypes.has(ext) && stat.size <= 18 * MiB) {
            if (inline + (stat.size * 4) / 3 > 32 * MiB) throw Error('Send fewer inline images at once.')
            const bytes = await handle.readFile()
            const url = 'data:image/' + imageTypes.get(ext) + ';base64,' + bytes.toString('base64')
            inline += url.length
            media.push({ type: 'image', url })
            continue
          }

          if (!folder) {
            const base = path.join(this.host.profile.data, 'attachments')
            await fs.mkdir(base, { mode: 0o700, recursive: true })
            folder = await fs.mkdtemp(path.join(base, 'send-'))
          }
          const dest = path.join(folder, name)
          if (files.some((f) => f.path === dest)) throw Error('Choose files with distinct names.')
          await pipeline(
            handle.createReadStream({ end: stat.size - 1, autoClose: false }),
            createWriteStream(dest, { mode: 0o600, flags: 'wx' }),
          )
          if ((await fs.stat(dest)).size !== stat.size) throw Error('Attachment changed during copying.')
          const audio = ['.wav', '.mp3'].includes(ext) && stat.size <= 16 * MiB
          files.push({ name, path: dest, bytes: stat.size, audio })
          if (audio) media.push({ type: 'localAudio', path: dest })
        } finally {
          await handle.close()
        }
      }
      if (inline > 32 * MiB) throw Error('Send fewer inline images at once.')
      const local = files.filter((f) => !f.audio)
      const suffix = local.length
        ? '\n\nAttached local files (use these exact paths):\n' +
          local.map((f) => JSON.stringify(f.path)).join('\n')
        : ''
      const mentions = local.map(({ name, path }) => ({ type: 'mention', name, path }))
      return {
        parts: [...media, ...mentions],
        suffix,
        files: local,
        folder,
        summary: {
          images: media.filter((m) => m.type === 'image').length,
          audio: media.filter((m) => m.type === 'localAudio').length,
          localFiles: local.map((f) => f.name),
        },
      }
    } catch (e) {
      if (folder) await fs.rm(folder, { recursive: true, force: true })
      throw e
    }
  }
}

module.exports = Attachments
