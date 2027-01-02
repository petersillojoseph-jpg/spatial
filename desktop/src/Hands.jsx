import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HandMotion, lostAfter } from './handMotion.mjs'
import { classify, clamp } from './spatial.mjs'
import { CameraFocus } from './cameraInput.mjs'
import { CameraStreams } from './cameraStreams.mjs'

export default function Hands({ controller: c, grab }) {
  const current = useRef(c),
    [gesture, setGesture] = useState('Away'),
    cursor = useRef(),
    streams = useRef()
  current.current = c
  useEffect(() => {
    // Only an opaque token outlives this session. A held pose at unlock or
    // after switching sources must never re-trigger a call or a selection.
    const focus = new CameraFocus(current.current.lastCamera.current)
    let ended = false, motion = new HandMotion(), pending = null,
      displayFrame, last = 'Away', triggered = false, held = false, blocked = false

    const release = (slot) => {
      if (pending?.slot === slot) pending.cancelled = true
      focus.queued.delete(slot)
      if (focus.owner !== slot) return
      if (held) grab.current?.end(true)
      grab.current?.resetPinches?.()
      triggered = held = blocked = false
      motion = new HandMotion()
      focus.clear()
      cancelAnimationFrame(displayFrame)
      displayFrame = null
      if (cursor.current) {
        cursor.current.hidden = true
        cursor.current.classList.remove('holding')
      }
      if (!ended) {
        setGesture(last = 'Away')
        current.current.setActiveCamera(null)
      }
    }
    const sample = async source => {
      if (ended || pending) return
      const now = performance.now()
      if (focus.owner && now - focus.seen > lostAfter) release(focus.owner)
      const slot = focus.offer(source, now)
      if (!slot) return
      const request = pending = { slot, token:slot.token, cancelled:false }
      try {
        const { video, detector } = slot
        const result = await detector.detectForVideo(video, now)
        if (ended || slot.closed || request.cancelled || slot.token !== request.token ||
            performance.now() - now > lostAfter) return
        const p = result.landmarks[0]
        const kind = classify(p, motion.pinching, video.videoWidth / video.videoHeight)
        if (kind === 'Away') return
        if (focus.owner !== slot) {
          current.current.lastCamera.current = slot.token
          current.current.setActiveCamera(slot.id)
        }
        focus.accept(slot, now)
        const x = slot.mirrored ? 1 - p[8].x : p[8].x
        motion.sample(kind, clamp((x - 0.12) / 0.76, 0, 1), clamp((p[8].y - 0.12) / 0.76, 0, 1), now)
        // An empty scene costs no continuous pointer animation.
        if (displayFrame == null) displayFrame = requestAnimationFrame(render)
      } catch {
        if (!ended && !slot.closed) streams.current.unavailable(slot, 'Error')
      } finally {
        pending = null
      }
    }
    const render = () => {
      if (ended || !focus.owner) return
      const now = performance.now()
      const position = motion.position(now)
      if (!position) return release(focus.owner)
      const stable = motion.candidate === motion.gesture
      const dwell = motion.seen - motion.since
      const kind = focus.ready(motion.gesture, dwell, stable) ? motion.gesture : 'Point to resume'
      const dot = cursor.current
      if (kind !== last) {
        last = kind
        setGesture(kind)
        triggered = false
      }
      dot.hidden = false
      if (held && kind !== 'Pinch') {
        grab.current?.end(false, motion.since)
        held = false
      }
      const x = position.x * (innerWidth - 1)
      const y = position.y * (innerHeight - 1)
      dot.style.translate = x + 'px ' + y + 'px'
      if (!focus.guarded) {
        if (motion.confirmed && kind === 'Pinch' && !triggered) {
          triggered = true
          held = !!grab.current?.start(x, y, motion.since)
          blocked = held
        }
        if (held && stable) grab.current?.move(x, y)
        const waiting = grab.current?.pose?.(motion.confirmed ? kind : null, now)
        if (kind === 'Point' && dwell > 160 && !waiting) blocked = false
        const c = current.current
        if (stable && !triggered && dwell > 420) {
          if (kind === 'Open palm' && !waiting && !blocked && !c.active && c.connected && !c.pending && !c.work) {
            triggered = true
            c.start()
          }
          if (kind === 'Fist' && c.active) {
            triggered = true
            c.end()
          }
        }
      }
      dot.classList.toggle('holding', held)
      displayFrame = requestAnimationFrame(render)
    }
    streams.current = new CameraStreams({
      frame:sample, release,
      change:states => current.current.setCameraStatus(states),
      fail:message => {
        current.current.cameraUnavailable()
        current.current.fail(message)
      },
    })
    return () => {
      ended = true
      streams.current.dispose()
      current.current.setActiveCamera(null)
      current.current.setCameraStatus([])
    }
  }, [])
  useEffect(() => streams.current.select(c.cameras), [c.cameras])
  useEffect(() => { if (c.cameraRetry) streams.current.retry(true) }, [c.cameraRetry])

  const states = c.cameraStatus
  const count = states.filter(s=>s.state==='Live').length
  const owner = states.findIndex(s=>s.id===c.activeCamera) + 1
  const total = states.length
  let label = 'Opening cameras…'
  if (count) {
    const prefix = total === 1 ? 'Camera on' : owner ? 'Cam ' + owner + ' · ' + count + '/' + total : count + '/' + total + ' cameras'
    label = gesture === 'Point to resume' ? 'Cam ' + owner + ' · ' + gesture : prefix + ' · ' + gesture
  } else if (total && states.every(s=>s.state!=='Opening')) label = 'Check cameras'
  return (
    <>
      <span className="gesture" data-count={count} data-active={owner}>{label}</span>
      {/* Hand coordinates are viewport-relative, independent of the header layout. */}
      {createPortal(<i ref={cursor} hidden className="pointer" />, document.body)}
    </>
  )
}
