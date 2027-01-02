import Clutter from 'gi://Clutter'
import Cogl from 'gi://Cogl'
import GLib from 'gi://GLib'
import Shell from 'gi://Shell'
import St from 'gi://St'
import { WIDTH, HEIGHT, project } from './session.js'

// Render one private orb texture above the XR output, outside the desktop
// cloned by Breezy. No focus, event handlers, input grabs or desktop pixels.
export class Overlay {
  constructor(sample, reserve, placement = 'side') {
    this.view = sample.view
    this.reserve = reserve
    this.placement = placement
    this.width = sample.width
    this.effects = sample.view.monitor_actors.map(actor => actor.effect)
    this.reveal = this.gap = this.goal = 0
    this.stamp = 0
    this.edge = sample.x + sample.width
    this.root = new St.Widget({ reactive: false, can_focus: false, visible: false,
      height: sample.height, x: this.edge, y: sample.y, clip_to_allocation: true })
    this.panel = new St.Widget({ reactive: false, can_focus: false, height: sample.height,
      style: 'background-color: black;' })
    this.backdrop = new St.Widget({ reactive: false, can_focus: false,
      style: 'background-color: rgba(5, 10, 19, 0.84); border-radius: 18px;' })
    this.orb = new Clutter.Actor({ reactive: false })
    this.label = new St.Label({ reactive: false, can_focus: false, text: '' })
    this.layout(reserve)
    this.root.add_child(this.panel)
    this.root.add_child(this.backdrop)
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

  layout(fraction) {
    this.fraction = fraction
    const w = Math.round(this.width * fraction)
    if (this.layoutWidth === w) return
    this.layoutWidth = w
    const size = Math.min(w * 0.94, 1.25 * this.root.height)
    const height = size * HEIGHT / WIDTH
    this.panel.width = this.root.width = w
    this.orb.width = size
    this.orb.height = height
    this.orb.x = (w - size) / 2
    this.orb.y = (this.root.height - height) / 2
    const font = Math.min(20, w / 9)
    this.label.style = 'color: #bddcff; font-weight: 500; font-size: ' + font + 'px;'
    this.backdrop.width = w - 8
    this.backdrop.height = height + 2 * font + 16
    this.backdrop.x = 4
    this.backdrop.y = this.orb.y - 8
    if (this.label.text) this.positionLabel()
  }

  positionLabel() {
    const [, width] = this.label.get_preferred_width(-1)
    this.label.set_position((this.root.width - width) / 2, (this.root.height + this.orb.height) / 2)
  }

  configure(placement, reserve) {
    if (placement === this.placement && reserve === this.reserve) return
    this.placement = placement
    this.reserve = reserve
    this.animate(this.goal && placement !== 'off' ? reserve : 0, true)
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
      this.positionLabel()
    }
    this.animate(this.reserve)
  }

  applyProjection() {
    project(this.effects, this.gap)
    this.pipelines = this.gap ? this.effects.map(effect => effect._prepared_pipeline) : []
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

  animate(goal, changed = false) {
    if (this.goal === goal && !changed) return
    this.stopAnimation()
    this.goal = goal
    const start = this.reveal
    const from = this.gap
    const width = this.fraction
    const target = this.placement === 'side' ? goal : 0
    const step = t => {
      try {
        const ease = t * t * (3 - 2 * t)
        this.reveal = t === 1 ? goal : start + (goal - start) * ease
        const gap = t === 1 ? target : from + (target - from) * ease
        // The overlay is a separate stage actor. Its ordinary show/hide
        // path never touches a single desktop or cursor projection uniform.
        if (gap !== this.gap) {
          this.gap = gap
          this.applyProjection()
        }
        this.layout(t === 1 ? this.reserve : width + (this.reserve - width) * ease)
        const revealed = Math.round(this.width * this.reveal)
        this.root.x = this.edge - revealed
        this.root.set_clip(0, 0, revealed, this.root.height)
        this.panel.opacity = this.reveal ? Math.round(255 * this.gap / this.reveal) : 0
        this.backdrop.opacity = 255 - this.panel.opacity
        this.root.opacity = Math.round(255 * this.reveal / this.fraction)
        this.root.visible = this.reveal > 0
      } catch (error) {
        this.failed = true
        console.error(error)
        this.stopAnimation()
        this.restore()
      }
    }
    if (!St.Settings.get().enable_animations || (!start && !goal)) return step(1)
    // Bind to Breezy's mapped output, since our own root starts hidden.
    this.timeline = Clutter.Timeline.new_for_actor(this.box, 300)
    this.frameSignal = this.timeline.connect('new-frame', (_, ms) => step(Math.min(1, ms / 300)))
    this.endSignal = this.timeline.connect('completed', () => {
      this.stopAnimation()
      if (this.gap !== target || this.reveal !== goal) step(1)
    })
    this.timeline.start()
  }

  restore() {
    this.root.hide()
    // Restore each surviving effect independently if a monitor was removed.
    if (this.gap || this.pipelines?.length) {
      for (const effect of this.effects) {
        try { project([effect], 0) } catch { /* already disposed */ }
      }
    }
    this.reveal = this.gap = this.goal = 0
    this.pipelines = []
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
