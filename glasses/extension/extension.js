import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js'
import * as Main from 'resource:///org/gnome/shell/ui/main.js'
import { BREEZY, inspect, Outputs, Wrap, SIZE, parseFrame } from './session.js'
import { Overlay } from './overlay.js'
import config from './config.js'

const noFollow = Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS
function privateFolder(folder) {
  const info = folder.query_info('standard::type,unix::mode,unix::uid', noFollow, null)
  if (info.get_file_type() !== Gio.FileType.DIRECTORY ||
      info.get_attribute_uint32('unix::uid') !== new Gio.Credentials().get_unix_user() ||
      (info.get_attribute_uint32('unix::mode') & 0o777) !== 0o700)
    throw Error('Expected a private user runtime directory')
}

function write(file, message) {
  file.replace_contents(new TextEncoder().encode(message), null, false,
    Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null)
}

function remove(file) {
  try { file?.delete(null) } catch (error) {
    if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) console.error(error)
  }
}

export default class WiredWorkspace extends Extension {
  enable() {
    if (GLib.getenv('XDG_SESSION_TYPE') !== 'wayland') throw Error('Sign in to GNOME on Wayland')
    const runtime = Gio.File.new_for_path(GLib.getenv('XDG_RUNTIME_DIR'))
    privateFolder(runtime)
    const folder = runtime.get_child('spatial-glasses')
    if (GLib.mkdir_with_parents(folder.get_path(), 0o700) !== 0) throw Error('Runtime folder unavailable')
    privateFolder(folder)
    this.status = folder.get_child('status.json')
    this.active = folder.get_child('active')
    this.frame = folder.get_child('orb.rgba')
    this.outputs = new Outputs(config.screens, this.launch.bind(this))
    this.beat = this.report = this.check = 0
    this.lock = Main.sessionMode.connect('updated', () => this.tick())
    this.loop = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
      this.tick()
      return GLib.SOURCE_CONTINUE
    })
    this.tick()
  }

  launch(count, exited) {
    const process = Gio.Subprocess.new(
      ['/usr/bin/python3', this.path + '/monitors.py', '--count', String(count)],
      Gio.SubprocessFlags.STDIN_PIPE)
    const pipe = process.get_stdin_pipe()
    process.wait_async(null, (proc, result) => {
      try { proc.wait_finish(result) } finally { exited() }
    })
    return { stop() { if (!pipe.is_closed()) pipe.close(null) } }
  }

  tick() {
    const now = Date.now()
    const clock = Math.floor(GLib.get_monotonic_time() / 1000)
    try {
      const locked = Main.sessionMode.isLocked || Main.sessionMode.isGreeter ||
        (Main.sessionMode.currentMode !== 'user' && Main.sessionMode.parentMode !== 'user')
      // Poll slowly when disconnected. Check on session changes immediately.
      if (!locked && clock < this.check) return
      const info = locked ? { phase: 'locked' } : inspect(Extension.lookupByUUID(BREEZY), now)
      this.check = locked ? 0 : clock + (info.view && config.overlay ? 40 : 250)
      this.outputs.update(info, clock)
      if (!info.view || info.view !== this.view) this.detach()
      if (info.view) {
        if (!this.view) {
          try {
            if (config.curve) this.wrap = new Wrap(info.settings)
          } catch (error) { console.error(error) }
          this.view = info.view
          this.attached = now
        }
        if (config.overlay && !this.overlayError) {
          try {
            if (this.overlay?.failed) return this.suspendOverlay()
            if (clock >= this.beat) {
              write(this.active, '1')
              this.beat = clock + 1000
            }
            if (this.overlay && now - this.overlay.stamp > 2500) this.overlay.animate(0)
            this.readFrame(info)
          } catch (error) {
            if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) {
              console.error(error)
              this.suspendOverlay()
            }
          }
        }
      }
      if (clock >= this.report || info.phase !== this.phase) {
        this.phase = info.phase
        this.report = clock + 1000
        const report = JSON.stringify({
          updated: now, phase: this.phase, outputs: this.outputs.state,
          screens: info.screens, target: config.screens, refreshHz: info.hz || undefined,
          curved: info.view ? info.view.fov_details?.curvedDisplay === true &&
            info.view.fov_details?.monitorWrappingScheme === 'horizontal' : undefined,
          overlay: !config.overlay ? 'disabled' : this.overlayError ? 'unsupported' :
            this.overlay?.goal ? 'visible' : now - (this.lastFrame || 0) < 2500 ? 'standby' : 'waiting',
        })
        try { write(this.status, report) } catch (error) { console.error(error) }
      }
    } catch (error) {
      this.outputs.stop('failed')
      this.detach()
      if (!this.failed) console.error(error)
      this.failed = true
      this.check = clock + 1000
    }
  }

  readFrame(info) {
    if (this.read || !this.frame.query_exists(null)) return
    // Only read a new fixed-size, private regular file, never a stream.
    const meta = this.frame.query_info('standard::type,standard::size,unix::mode,unix::inode,time::modified,time::modified-usec',
      noFollow, null)
    if (meta.get_file_type() !== Gio.FileType.REGULAR || meta.get_size() !== SIZE ||
        (meta.get_attribute_uint32('unix::mode') & 0o777) !== 0o600) return
    const id = [meta.get_attribute_uint64('unix::inode'), meta.get_attribute_uint64('time::modified'),
      meta.get_attribute_uint32('time::modified-usec')].join('-')
    if (id === this.frameId) return
    const read = new Gio.Cancellable()
    this.read = read
    this.frame.load_contents_async(read, (file, result) => {
      try {
        const [ok, bytes] = file.load_contents_finish(result)
        if (!ok || this.read !== read || !this.loop || info.view !== this.view || Main.sessionMode.isLocked) return
        this.frameId = id
        const now = Date.now()
        const frame = parseFrame(bytes, now)
        if (!frame || frame.stamp < this.attached || frame.stamp <= (this.lastFrame || 0)) return
        const live = inspect(Extension.lookupByUUID(BREEZY), now)
        if (live.view !== info.view || !live.view) return
        this.lastFrame = frame.stamp
        if (!frame.label && !this.overlay) return
        this.overlay ??= new Overlay(live, config.margin)
        this.overlay.frame(frame)
      } catch (error) {
        if (read.is_cancelled() || error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) return
        console.error(error)
        this.suspendOverlay()
      } finally {
        if (this.read === read) this.read = null
      }
    })
  }

  suspendOverlay() {
    if (this.beat) remove(this.active)
    this.beat = 0
    this.read?.cancel()
    this.read = null
    this.overlay?.dispose()
    this.overlay = null
    this.overlayError = true
  }

  detach() {
    if (!this.view && !this.wrap && !this.overlay) return
    this.suspendOverlay()
    this.overlayError = false
    this.frameId = this.lastFrame = this.view = null
    this.wrap?.release()
    this.wrap = null
  }

  disable() {
    if (this.loop) GLib.Source.remove(this.loop)
    this.loop = null
    if (this.lock) Main.sessionMode.disconnect(this.lock)
    this.lock = null
    this.outputs?.stop()
    this.detach()
    remove(this.active)
    remove(this.status)
    this.status = this.frame = this.active = this.outputs = null
  }
}
