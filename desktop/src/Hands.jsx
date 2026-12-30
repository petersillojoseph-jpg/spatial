import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { HandMotion } from './handMotion.mjs'
import { classify, clamp } from './spatial.mjs'
export default function Hands({ controller: c, grab }) {
  const current = useRef(c),
    [gesture, setGesture] = useState('Starting'),
    cursor = useRef()
  current.current = c
  useEffect(() => {
    const video = document.createElement('video')
    const motion = new HandMotion()
    let ended = false,
      detector,
      stream,
      cameraFrame,
      displayFrame,
      last = '',
      triggered = false,
      held = false,
      blocked = false
    video.muted = true
    const close = () => {
      if (held) grab.current?.end(true)
      grab.current?.resetPinches?.()
      held = false
      if (cameraFrame != null) video.cancelVideoFrameCallback(cameraFrame)
      cancelAnimationFrame(displayFrame)
      stream?.getTracks().forEach((t) => t.stop())
      detector?.close()
      detector = null
      video.srcObject = null
    }
    const fail = (e) => {
      close()
      if (!ended) {
        current.current.cameraUnavailable()
        current.current.fail(e)
      }
    }
    const sample = () => {
      if (ended) return
      try {
        const now = performance.now()
        const p = detector.detectForVideo(video, now).landmarks[0]
        const kind = classify(p, motion.pinching, video.videoWidth / video.videoHeight)
        if (kind !== 'Away') {
          motion.sample(kind, clamp((0.88 - p[8].x) / 0.76, 0, 1), clamp((p[8].y - 0.12) / 0.76, 0, 1), now)
        }
        cameraFrame = video.requestVideoFrameCallback(sample)
      } catch (e) {
        fail(e)
      }
    }
    const render = () => {
      if (ended) return
      const now = performance.now()
      const position = motion.position(now)
      const kind = motion.gesture
      const dot = cursor.current
      if (kind !== last) {
        last = kind
        setGesture(kind)
        triggered = false
      }
      dot.hidden = !position
      if (held && kind !== 'Pinch') {
        grab.current?.end(!position, motion.since)
        held = false
      }
      if (!position) {
        blocked = false
        grab.current?.resetPinches?.()
      } else {
        const x = position.x * (innerWidth - 1)
        const y = position.y * (innerHeight - 1)
        dot.style.translate = x + 'px ' + y + 'px'
        const stable = motion.candidate === kind
        const dwell = motion.seen - motion.since
        if (motion.confirmed && kind === 'Pinch') {
          if (!triggered) {
            triggered = true
            held = !!grab.current?.start(x, y, motion.since)
            blocked = held
          }
        }
        if (held && stable) grab.current?.move(x, y)
        const waiting = grab.current?.pose?.(motion.confirmed ? kind : null, now)
        if (kind === 'Point' && dwell > 160 && !waiting) blocked = false
        const c = current.current
        if (stable && !triggered && dwell > 420) {
          if (
            kind === 'Open palm' &&
            !waiting &&
            !blocked &&
            !c.active &&
            c.connected &&
            !c.pending &&
            !c.work
          ) {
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
    ;(async () => {
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
      const files = await FilesetResolver.forVisionTasks(new URL('/wasm', location.href).href)
      if (ended) return
      detector = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: new URL('/hand_landmarker.task', location.href).href },
        runningMode: 'VIDEO',
        numHands: 1,
      })
      if (ended) return close()
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 }, audio: false })
      if (ended) return close()
      stream.getVideoTracks()[0].onended = () => fail('Camera disconnected')
      video.srcObject = stream
      await video.play()
      if (ended) return close()
      cameraFrame = video.requestVideoFrameCallback(sample)
      displayFrame = requestAnimationFrame(render)
    })().catch(fail)
    return () => {
      ended = true
      close()
    }
  }, [])
  return (
    <>
      <span className="gesture">Camera on · {gesture}</span>
      {/* Hand coordinates are viewport-relative, independent of the header layout. */}
      {createPortal(<i ref={cursor} hidden className="pointer" />, document.body)}
    </>
  )
}
