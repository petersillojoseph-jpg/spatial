const fs = require('node:fs')
const path = require('node:path')

const assets = new Set([
  'ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
  'melspectrogram.onnx',
  'embedding_model.onnx',
  'hey_jarvis_v0.1.onnx',
])

function preferences(app, profile) {
  const root = path.join(profile.data, 'wake-v1')
  const config = path.join(app.getPath('userData'), 'wake.json')
  const installed = path.join(
    process.env.XDG_DATA_HOME || path.join(app.getPath('home'), '.local/share'),
    'jarvis-desktop/current/jarvis-desktop',
  )
  const startup = path.join(app.getPath('appData'), 'autostart/jarvis-wake.desktop')
  const marker = 'X-Jarvis-Wake=true'
  const available = [...assets].every((name) => fs.existsSync(path.join(root, name)))
  let enabled = false,
    level = 1
  if (fs.existsSync(config)) {
    try {
      const saved = JSON.parse(fs.readFileSync(config, 'utf8'))
      enabled = available && saved.enabled === true
      if ([0, 1, 2].includes(saved.level)) level = saved.level
    } catch {
      /* Missing or invalid preferences leave the mic off. */
    }
  }
  function settings(value, sensitivity = level) {
    if (typeof value === 'boolean') {
      if (value && !available) throw Error('Install the local models and restart Jarvis first.')
      if (![0, 1, 2].includes(sensitivity)) throw Error('Invalid wake sensitivity.')
      if (fs.existsSync(startup) && !fs.readFileSync(startup, 'utf8').split('\n').includes(marker))
        throw Error('Another launcher already uses the Jarvis wake file.')
      if (!value) fs.rmSync(startup, { force: true })
      else if (fs.existsSync(installed)) {
        fs.mkdirSync(path.dirname(startup), { recursive: true })
        const exe = installed.replace(/["`$\\]/g, '\\$&').replaceAll('%', '%%')
        fs.writeFileSync(
          startup,
          [
            '[Desktop Entry]',
            'Type=Application',
            'Name=JARVIS wake word',
            'Exec="' + exe + '" --class=jarvis-desktop --ozone-platform=x11 --background',
            'Terminal=false',
            marker,
            '',
          ].join('\n'),
          { mode: 0o600 },
        )
      }
      fs.writeFileSync(config, JSON.stringify({ enabled: value, level: sensitivity }), { mode: 0o600 })
      enabled = value
      level = sensitivity
    }
    return { enabled, available, level, startup: enabled && fs.existsSync(startup) }
  }
  return { settings, asset: (name) => (assets.has(name) ? path.join(root, name) : null) }
}
module.exports = preferences
