import Clutter from 'gi://Clutter'
import Cogl from 'gi://Cogl'
import GLib from 'gi://GLib'
import Shell from 'gi://Shell'
import St from 'gi://St'
import { WIDTH, HEIGHT, project } from './session.js'

// Render one private orb texture above the XR output, outside the desktop
// cloned by Breezy. No focus, event handlers, input grabs or desktop pixels.
export class Overlay {
  constructor(sample, reserve) {
    this.view = sample.view
    this.reserve = reserve
    this.width = sample.width
    this.effects = sample.view.monitor_actors.map(actor => actor.effect)
    this.gap = this.goal = 0
    this.stamp = 0
    const w = Math.round(sample.width * reserve)
    const size = Math.min(w * 0.94, 1.25 * sample.height)
    const height = size * HEIGHT / WIDTH
    this.edge = sample.x + sample.width
    this.root = new St.Widget({ reactive: false, can_focus: false, visible: false,
      width: w, height: sample.height, x: this.edge, y: sample.y,
      clip_to_allocation: true, style: 'background-color: black;' })
    this.orb = new Clutter.Actor({ reactive: false, width: size, height,
      x: (w - size) / 2, y: (sample.height - height) / 2 })
    this.label = new St.Label({ reactive: false, can_focus: false, text: '',
      style: 'color: #bddcff; font-weight: 500; font-size: ' + Math.min(20, w / 9) + 'px;' })
    this.root.add_child(this.orb)
    this.root.add_child(this.label)
    Shell.util_set_hidden_from_pick(this.root, true)
    global.stage.add_child(this.root)
    this.watcher = sample.box.connect('destroy', () => {
      this.watcher = null
      // Breezy has already detached and disposed its effects.
      this.effects = []
      this.dispose()
    })
    this.box = sample.box
  }

  frame({ label, pixels, stamp }) {
    if (stamp <= this.stamp) return
    this.stamp = stamp
    if (!label) return this.animate(0)
    if (Clutter.Image) {
      this.image ??= new Clutter.Image()
      this.image.set_data(pixels, Cogl.PixelFormat.RGBA_8888, WIDTH, HEIGHT, WIDTH * 4)
    } else {
      const backend = global.stage.get_context?.().get_backend() ?? Clutter.get_default_backend()
      this.image ??= St.ImageContent.new_with_preferred_size(WIDTH, HEIGHT)
      this.image.set_bytes(backend.get_cogl_context(), new GLib.Bytes(pixels),
        Cogl.PixelFormat.RGBA_8888, WIDTH, HEIGHT, WIDTH * 4)
    }
    this.orb.set_content(this.image)
    this.orb.queue_redraw()
    if (this.label.text !== label) {
      this.label.text = label
      const [, width] = this.label.get_preferred_width(-1)
      this.label.set_position((this.root.width - width) / 2,
        (this.root.height + this.orb.height) / 2)
    }
    this.animate(this.reserve)
  }

  applyProjection() {
    project(this.effects, this.gap)
    this.pipelines = this.effects.map(effect => effect._prepared_pipeline)
  }

  refreshProjection() {
    // Breezy writes its default uniforms when Cogl supplies a new pipeline.
    if (this.gap && this.effects.some((e, i) => e._prepared_pipeline !== this.pipelines[i]))
      this.applyProjection()
  }

  stopAnimation() {
    if (!this.timeline) return
    this.timeline.disconnect(this.frameSignal)
    this.timeline.disconnect(this.endSignal)
    this.timeline.stop()
    this.timeline = null
  }

  animate(goal) {
    if (this.goal === goal) return
    this.stopAnimation()
    this.goal = goal
    const from = this.gap
    const step = t => {
      try {
        this.gap = t === 1 ? goal : from + (goal - from) * (t * t * (3 - 2 * t))
        this.applyProjection()
        const revealed = Math.round(this.width * this.gap)
        this.root.x = this.edge - revealed
        this.root.set_clip(0, 0, revealed, this.root.height)
        this.root.opacity = Math.round(255 * this.gap / this.reserve)
        this.root.visible = this.gap > 0
      } catch (error) {
        this.failed = true
        console.error(error)
        this.stopAnimation()
        this.restore()
      }
    }
    if (!St.Settings.get().enable_animations || from === goal) return step(1)
    // Bind to Breezy's mapped output, since our own root starts hidden.
    this.timeline = Clutter.Timeline.new_for_actor(this.box, 300)
    this.frameSignal = this.timeline.connect('new-frame', (_, ms) => step(Math.min(1, ms / 300)))
    this.endSignal = this.timeline.connect('completed', () => {
      this.stopAnimation()
      if (this.gap !== goal) step(1)
    })
    this.timeline.start()
  }

  restore() {
    this.root.hide()
    // Restore each surviving effect independently if a monitor was removed.
    if (this.gap || this.goal || this.failed) {
      for (const effect of this.effects) {
        try { project([effect], 0) } catch { /* already disposed */ }
      }
    }
    this.gap = this.goal = 0
  }

  dispose() {
    if (!this.root) return
    this.stopAnimation()
    if (this.watcher) this.box.disconnect(this.watcher)
    this.restore()
    this.root.destroy()
    this.effects = this.pipelines = []
    this.root = this.image = this.view = this.box = null
  }
}
