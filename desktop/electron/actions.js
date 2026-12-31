const { promisify } = require('node:util')
const run = promisify(require('node:child_process').execFile)
const { randomUUID } = require('node:crypto')
const { fileURLToPath } = require('node:url')
const path = require('node:path')
const fs = require('node:fs/promises')

function actions({ host, win, action, dialog, nativeImage, runPortal = run }) {
  let reviewing = false
  host.approve = async (message, detail) => {
    if (reviewing) throw Error('Another request is awaiting review.')
    reviewing = true
    const generation = host.generation
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message,
        detail,
        buttons: ['Cancel', 'Approve once'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      if (response !== 1 || generation !== host.generation) throw Error('Cancelled.')
    } finally {
      reviewing = false
    }
  }
  host.command = async (program, args) => {
    if (
      typeof program !== 'string' ||
      !/^([a-zA-Z0-9][\w.+-]{0,80})$/.test(program) ||
      !Array.isArray(args) ||
      args.length > 50 ||
      args.some((a) => typeof a !== 'string' || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(a)) ||
      JSON.stringify(args).length > 1200
    )
      throw Error('Use one program name and short, literal arguments.')
    const cwd = host.cwd,
      executable = path.join('/usr/bin', program)
    await fs.access(executable, 1)
    await host.approve(
      'Run a command on this computer?',
      `This runs outside the Codex sandbox and may change your system. Output is shared with Codex.\n\nFolder: ${cwd}\nExecutable: ${executable}\nArguments: ${JSON.stringify(args)}`,
    )
    const env = { PATH: '/usr/bin:/bin' }
    for (const key of [
      'HOME',
      'USER',
      'LANG',
      'DISPLAY',
      'XDG_RUNTIME_DIR',
      'WAYLAND_DISPLAY',
      'DBUS_SESSION_BUS_ADDRESS',
    ])
      if (process.env[key]) env[key] = process.env[key]
    try {
      const result = await run(executable, args, { cwd, timeout: 20000, maxBuffer: 64000, env })
      return { exit: 0, output: (result.stdout + result.stderr).slice(0, 12000) }
    } catch (e) {
      return { exit: e.code || 'error', output: String(e.stderr || e.message).slice(0, 12000) }
    }
  }
  async function picture(file, generation = host.generation, turnId) {
    const stat = await fs.stat(file)
    if (host.generation !== generation || (turnId && turnId !== host.current))
      throw Error('Capture cancelled.')
    if (!stat.isFile() || stat.size > 24000000) throw Error('Choose an image under 24 MB.')
    let pic = nativeImage.createFromPath(file)
    if (pic.isEmpty()) throw Error('Could not open this picture.')
    const { width, height } = pic.getSize()
    if (Math.max(width, height) > 3072) pic = pic.resize(width > height ? { width: 3072 } : { height: 3072 })
    const url = pic.toDataURL()
    host.addImage(randomUUID(), url)
    return url
  }
  let capturing = false
  host.capture = async (turnId) => {
    if (host.paused) throw Error('Unlock the desktop to take a screenshot.')
    if (capturing) throw Error('A screenshot is already in progress.')
    capturing = true
    const generation = host.generation
    try {
      const { stdout } = await runPortal('/usr/bin/python3', ['-I', path.join(__dirname, 'screenshot.py')], {
        timeout: 120000,
      }).catch((error) => {
        if (error.code === 2) throw Error('Screenshot denied or cancelled. Check desktop privacy settings.')
        throw Error('Desktop screenshot portal unavailable. Import a saved screenshot instead.')
      })
      if (!stdout.trim() || host.generation !== generation) throw Error('Capture cancelled.')
      return await picture(fileURLToPath(stdout.trim()), generation, turnId)
    } finally {
      capturing = false
    }
  }
  // The toolbar and shortcut keep the image local. Only the Codex tool returns it.
  action('capture', async () => {
    await host.capture()
  })
  action('importPhoto', async () => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpeg', 'jpg', 'webp'] }],
    })
    if (filePaths.length) await picture(filePaths[0])
  })
  action('pin', (v) => {
    win.setAlwaysOnTop(!!v)
    return win.isAlwaysOnTop()
  })
  action('memory', () => host.space.memory())
  action('search', (...a) => host.space.search(...a))
  action('read', (...a) => host.space.read(...a))
  action('delegate', ({ model, effort }, task, id, mode, refs) =>
    host.space.run({ model, effort }, task, id, false, mode, refs),
  )
  action('pickAttachments', async () => {
    const space = host.space
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: 'Attach files to a Codex message',
      properties: ['openFile', 'multiSelections'],
    })
    space.check()
    return space.attachments.pick(filePaths)
  })
  action('selectImage', (id) => {
    host.selectedImage = host.images.has(id) ? id : null
  })
  action('cancelJob', (id) => host.space.stop(id))
}
module.exports = actions
