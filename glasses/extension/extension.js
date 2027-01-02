import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js'
import * as Main from 'resource:///org/gnome/shell/ui/main.js'
import { BREEZY, inspect, Outputs, Wrap, SIZE, parseFrame, parsePreferences } from './session.js'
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
    this.preferences = folder.get_child('preferences.json')
    this.user = new Gio.Credentials().get_unix_user()
    this.preferenceId = null
    this.nextPreferences = 0
    this.config = config
    this.status = folder.get_child('status.json')
    this.active = folder.get_child('active')
    this.frame = folder.get_child('orb.rgba')
    this.outputs = new Outputs(config.screens, this.launch.bind(this))
    this.beat = this.report = 0
    this.lock = Main.sessionMode.connect('updated', () => this.tick())
    this.loop = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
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

  get reserve() { return this.config.margin === 'roomy' ? 0.2 : 0.1 }

  readPreferences(clock, now) {
    if (clock < this.nextPreferences) return
    this.nextPreferences = clock + 1000
    const file = this.preferences
    try {
      const meta = file.query_info('standard::type,standard::size,unix::uid,unix::mode,unix::inode,time::modified,time::modified-usec',
        noFollow, null)
      if (meta.get_file_type() !== Gio.FileType.REGULAR || meta.get_size() > 512 ||
          meta.get_attribute_uint32('unix::uid') !== this.user ||
          (meta.get_attribute_uint32('unix::mode') & 0o7777) !== 0o600) return
      const id = [meta.get_attribute_uint64('unix::inode'), meta.get_attribute_uint64('time::modified'),
        meta.get_attribute_uint32('time::modified-usec')].join('-')
      if (id === this.preferenceId) return
      const [ok, bytes] = file.load_contents(null)
      if (!ok) return
      this.preferenceId = id
      const next = parsePreferences(bytes)
      if (next) this.configure(next, now)
    } catch (error) {
      if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) console.error(error)
    }
  }

  configure(next, now) {
    const previous = this.config
    this.config = next
    this.report = 0
    if (next.screens !== previous.screens) {
      this.outputs.stop()
      this.outputs.wanted = next.screens
    }
    if (!this.view) return
    if (next.curve !== previous.curve) {
      try {
        this.wrap?.release()
        this.wrap = next.curve ? new Wrap(this.settings) : null
      } catch (error) { console.error(error) }
    }
    if (next.placement === 'off') {
      this.stopFrames()
    } else if (previous.placement === 'off' || this.overlayError) {
      this.attached = now
      this.overlayError = false
      this.watchFrames()
    }
    this.overlay?.configure(next.placement, this.reserve)
  }

  watchFrames() {
    this.nextProbe = 0
    // The publisher atomically renames a temporary file into place. Watch
    // the directory so replacing the inode cannot invalidate our watch.
    try {
      this.monitor = this.frame.get_parent().monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null)
      this.monitor.set_rate_limit(10)
      this.changed = this.monitor.connect('changed', (monitor, file, other) => {
        if (monitor !== this.monitor) return
        if (file?.equal(this.preferences) || other?.equal(this.preferences)) this.nextPreferences = 0
        if (file?.equal(this.frame) || other?.equal(this.frame)) this.queueFrame()
      })
    } catch (error) {
      this.monitor?.cancel()
      this.monitor = null
      console.warn('Spatial using a slower overlay fallback', error)
    }
  }

  queueFrame() {
    if (this.read) {
      this.dirty = true
      return
    }
    if (this.idle) return
    this.idle = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
      this.idle = null
      this.tick(true)
      return GLib.SOURCE_REMOVE
    })
  }

  tick(changed = false) {
    const now = Date.now()
    const clock = Math.floor(GLib.get_monotonic_time() / 1000)
    try {
      const locked = Main.sessionMode.isLocked || Main.sessionMode.isGreeter ||
        (Main.sessionMode.currentMode !== 'user' && Main.sessionMode.parentMode !== 'user')
      const info = locked ? { phase: 'locked' } : inspect(Extension.lookupByUUID(BREEZY), now)
      if (!info.view || info.view !== this.view) this.detach()
      if (!locked) this.readPreferences(clock, now)
      this.outputs.update(info, clock)
      if (info.view) {
        if (!this.view) {
          try {
            if (this.config.curve) this.wrap = new Wrap(info.settings)
          } catch (error) { console.error(error) }
          this.settings = info.settings
          this.view = info.view
          this.attached = now
          if (this.config.placement !== 'off') this.watchFrames()
        }
        if (this.config.placement === 'off') {
          if (this.overlay && !this.overlay.timeline) {
            this.overlay.dispose()
            this.overlay = null
          }
        } else if (!this.overlayError) {
          try {
            if (this.overlay?.failed) return this.suspendOverlay()
            if (clock >= this.beat) {
              write(this.active, '1')
              this.beat = clock + 1000
            }
            // A backwards wall-clock step invalidates both sequence baselines.
            // Release the stale margin without disturbing tracking or outputs.
            if (now + 250 < Math.max(this.attached, this.lastFrame ?? 0)) {
              this.overlay?.dispose()
              this.overlay = this.lastFrame = this.frameId = null
              this.attached = now
            }
            if (this.overlay && clock - this.received > 2500) this.overlay.animate(0)
            this.overlay?.refreshProjection()
            // Check once a second for missed events. With no monitor
            // backend use the 250 ms tracking heartbeat as a slow fallback.
            if (changed || (!this.idle && clock >= this.nextProbe)) {
              this.nextProbe = clock + (this.monitor ? 1000 : 250)
              this.readFrame(info)
            }
          } catch (error) {
            if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) {
              console.error(error)
              this.suspendOverlay()
            }
          }
        }
      }
      if (clock >= this.report || info.phase !== this.phase || this.outputs.state !== this.reportedOutputs) {
        this.reportedOutputs = this.outputs.state
        this.phase = info.phase
        this.report = clock + 1000
        const report = JSON.stringify({
          version: 2, ...this.config, updated: now, phase: this.phase, outputs: this.outputs.state,
          screens: info.screens, target: this.config.screens, refreshHz: info.hz || undefined,
          curved: info.view ? info.view.fov_details?.curvedDisplay === true &&
            info.view.fov_details?.monitorWrappingScheme === 'horizontal' : undefined,
          overlay: this.config.placement === 'off' ? 'disabled' : this.overlayError ? 'unsupported' :
            this.overlay?.goal ? 'visible' : now - (this.lastFrame || 0) < 2500 ? 'standby' : 'waiting',
        })
        try { write(this.status, report) } catch (error) { console.error(error) }
      }
    } catch (error) {
      this.outputs.stop('failed')
      this.detach()
      if (!this.failed) console.error(error)
      this.failed = true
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
        this.received = Math.floor(GLib.get_monotonic_time() / 1000) - Math.max(0, now - frame.stamp)
        if (!frame.label && !this.overlay) return
        this.overlay ??= new Overlay(live, this.reserve, this.config.placement)
        this.overlay.frame(frame)
      } catch (error) {
        if (read.is_cancelled() || error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) return
        console.error(error)
        this.suspendOverlay()
      } finally {
        if (this.read === read) {
          this.read = null
          if (this.dirty) this.queueFrame()
          this.dirty = false
        }
      }
    })
  }

  stopFrames() {
    if (this.changed) this.monitor.disconnect(this.changed)
    this.monitor?.cancel()
    this.changed = this.monitor = null
    if (this.idle) GLib.Source.remove(this.idle)
    this.idle = null
    this.dirty = false
    if (this.beat) remove(this.active)
    this.beat = 0
    this.read?.cancel()
    this.read = null
    this.frameId = this.lastFrame = null
  }

  suspendOverlay() {
    this.stopFrames()
    this.overlay?.dispose()
    this.overlay = null
    this.overlayError = true
  }

  detach() {
    if (!this.view && !this.wrap && !this.overlay) return
    this.suspendOverlay()
    this.overlayError = false
    this.settings = this.view = null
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
    this.status = this.frame = this.active = this.outputs = this.preferences = null
  }
}
