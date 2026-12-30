import React, { useEffect, useRef, useState } from 'react'
import Blood from './Blood'
import { MousePointer2, MonitorUp, Square, X } from 'lucide-react'
import { ScreenPinch } from './handMotion.mjs'
import { useMirror } from './useMirror'

// The room gets pictures chosen in this app. Model selection, agent activity,
// permissions and the one Codex voice session stay in the parent window.
export default function Room({ room, setRoom, grab, c, reduced, focus, leaveRoom }) {
  const frame = useRef()
  const [folded, fold] = useState(false)
  const [guide, help] = useState(false)
  const [light, setLight] = useState(85)
  const [tips, showTips] = useState(true)
  const [sample, showSample] = useState(false)
  const share = useMirror(room, () => fold(false))
  const live = share.status === 'Live'
  const controls = !focus && !c.panel
  const [arrange, setArrange] = useState(false)
  const [hint, setHint] = useState(false)
  const interactive = live && share.extended
  function start(extended) {
    help(false)
    room.closeWorlds()
    setArrange(false)
    setHint(extended)
    share.start(extended)
  }
  const current = useRef()
  function point({ clientX, clientY }) {
    if (!share.flat) return room.desktopPoint(clientX, clientY)
    const target = share.video.current
    const { left, top, width, height } = target.getBoundingClientRect()
    const scale = Math.min(width / target.videoWidth, height / target.videoHeight)
    const uv = [
      0.5 + (clientX - left - width / 2) / (target.videoWidth * scale),
      0.5 + (clientY - top - height / 2) / (target.videoHeight * scale),
    ]
    if (uv.every((v) => v >= 0 && v <= 1)) return uv
  }
  const screenMode =
    interactive && controls && !guide && !share.edgeOnly && (share.flat || !folded)
      ? [share.sessionId, share.flat, arrange, share.control].join('/')
      : null
  current.current = { c, leaveRoom, share, screenMode, point, arrange }
  useEffect(() => {
    if (!screenMode || share.control || (!share.flat && arrange)) return
    const target = share.flat ? share.video.current : frame.current.contentDocument.querySelector('#view')
    // Consume just the entry click. Never warp during a drag or while a
    // physical button is down. Right drag and modifiers still arrange the room.
    let down
    function press(e) {
      if (e.buttons !== 1 || e.button || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !point(e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      target.setPointerCapture(e.pointerId)
      down = e
    }
    function release(e) {
      if (down?.pointerId !== e.pointerId) return
      const start = down
      down = null
      e.stopImmediatePropagation()
      if (e.buttons || Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 6) return
      const uv = point(e)
      if (!uv) return
      current.current.share.enter(...uv)
      setHint(false)
    }
    const cancel = () => {
      down = null
    }
    target.addEventListener('pointerdown', press, true)
    target.addEventListener('pointerup', release, true)
    target.addEventListener('lostpointercapture', cancel)
    return () => {
      target.removeEventListener('pointerdown', press, true)
      target.removeEventListener('pointerup', release, true)
      target.removeEventListener('lostpointercapture', cancel)
    }
  }, [screenMode, room])
  useEffect(() => {
    if (share.edgeOnly) setHint(true)
  }, [share.edgeOnly])
  useEffect(() => {
    if (!room) return
    const win = frame.current.contentWindow
    win.document.querySelector('#view').focus()
    const position = (x, y) => {
      const rect = frame.current.getBoundingClientRect()
      return [x - rect.left, y - rect.top]
    }
    const pinch = new ScreenPinch()
    function surface(x, y) {
      const { screenMode, share, point } = current.current
      if (!screenMode || document.hidden) return
      const top = document.elementFromPoint(x, y)
      if (share.flat) return top === share.video.current && point({ clientX: x, clientY: y })
      if (top !== frame.current) return
      const [clientX, clientY] = position(x, y)
      if (win.document.elementFromPoint(clientX, clientY)?.id !== 'view') return
      return point({ clientX, clientY })
    }
    const controller = {
      start(x, y, time) {
        if (surface(x, y)) {
          pinch.start(x, y, time, current.current.screenMode)
          return true
        }
        pinch.reset()
        return document.elementFromPoint(x, y) === frame.current && room.hold(...position(x, y))
      },
      move(x, y) {
        if (!pinch.down) return room.move(...position(x, y))
        const { share, screenMode } = current.current
        const delta = pinch.move(x, y)
        if (delta && screenMode === pinch.down.target && !share.flat && !share.control)
          room.shiftDesktop(...delta)
      },
      end(cancel, time) {
        if (!pinch.down) return room.release(cancel)
        const { share, screenMode, arrange } = current.current
        const uv = !cancel && surface(pinch.down.x, pinch.down.y)
        if (!uv || (!share.flat && arrange)) return pinch.reset()
        if (pinch.release(time, screenMode)) {
          setHint(false)
          share.toggleControl(uv)
        }
      },
      resetPinches: () => pinch.reset(),
    }
    grab.current = controller
    room.options.energy = () => current.current.c.levels.current.energy
    room.onSelect = (id) => {
      const { c } = current.current
      const image = c.images.find((im) => im.id === id)
      if (image || id === 'sample') c.setSelected(image || null)
    }
    // Keep desktop call shortcuts working when the scene has keyboard focus.
    function forward(e) {
      if (e.key === 'Escape' || (e.ctrlKey && ['h', 'm', 'Enter', 'S'].includes(e.key))) {
        e.preventDefault()
        window.dispatchEvent(new KeyboardEvent('keydown', e))
      }
    }
    win.addEventListener('keydown', forward)
    return () => {
      if (grab.current === controller) grab.current = null
      win.removeEventListener('keydown', forward)
      room.options.energy = null
      room.onSelect = null
      room.release(true)
    }
  }, [room, grab])
  useEffect(() => {
    if (room) Object.assign(room.options, { motion: !reduced, brightness: light / 100, tips })
  }, [room, reduced, light, tips])
  useEffect(() => {
    if (!room) return
    const ids = new Set(c.images.map((im) => im.id))
    room.retain(ids)
    if (c.selected && room.selected !== c.selected.id) {
      if (folded) {
        room.fold()
        fold(false)
      }
      room.add(c.selected.id, c.selected.url).catch(c.fail)
    }
  }, [room, c.images, c.selected])
  useEffect(() => {
    const start = performance.now()
    const timer = setInterval(() => {
      const win = frame.current.contentWindow
      if (win.room) {
        clearInterval(timer)
        setRoom(win.room)
      } else if (win.roomFailed || performance.now() - start > 30000) {
        clearInterval(timer)
        current.current.leaveRoom()
        current.current.c.fail('The 3D room could not start. Check WebGL 2 availability.')
      }
    }, 100)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      <video
        ref={share.video}
        hidden={!share.flat}
        muted
        playsInline
        className="desktopVideo"
        data-control={interactive && controls}
      />
      <iframe
        className="roomFrame"
        title="3D workspace"
        ref={frame}
        src="./room/index.html?desktop"
        allow="camera 'none'; microphone 'none'; display-capture 'none'"
      />
      {(controls || share.status) && (
        <div className="roomBar">
          {share.status ? (
            <button
              className="shareStop"
              title={live ? 'Stop sharing' : 'Cancel sharing'}
              onClick={share.stop}
            >
              <Square size={12} fill="currentColor" />
              {interactive ? 'Live desktop' : share.status} · {live ? 'Stop' : 'Cancel'}
            </button>
          ) : (
            room && (
              <>
                <button className="shareStart" title="Control desktop" onClick={() => start(true)}>
                  <MousePointer2 size={16} />
                  <span>Control desktop</span>
                </button>
                <button className="shareStart" title="Share desktop" onClick={() => start(false)}>
                  <MonitorUp size={16} />
                  <span>View only</span>
                </button>
              </>
            )
          )}
          {interactive && share.control && (
            <button
              className="releaseDesktop"
              onClick={() => share.toggleControl()}
              title="Double-pinch the screen again to return to JARVIS"
            >
              <MousePointer2 size={15} />
              {share.control === 'manual' ? 'Click an app · Release' : 'In control · Release'}
            </button>
          )}
          {interactive && controls && !share.control && !share.flat && !share.edgeOnly && (
            <button
              className="entryMode"
              aria-pressed={arrange}
              onClick={() => {
                setArrange(!arrange)
                setHint(false)
              }}
              title={arrange ? 'Click the screen to enter the desktop' : 'Drag to reposition the monitor'}
            >
              {arrange ? 'Resume control' : 'Arrange'}
            </button>
          )}
          {live && controls && (
            <button
              onClick={() => {
                help(false)
                room.closeWorlds()
                share.setFlat(!share.flat)
              }}
            >
              {share.flat ? '3D' : 'Flat'}
            </button>
          )}
          {controls &&
            !share.flat &&
            (!room ? (
              <span>Preparing the room…</span>
            ) : (
              <>
                <button
                  onClick={() => {
                    room.fold()
                    fold(!folded)
                  }}
                >
                  {folded ? 'Unfold' : 'Collapse'}
                </button>
                <button
                  onClick={() => {
                    room.center()
                    if (live) fold(false)
                  }}
                >
                  Recenter
                </button>
                <button
                  onClick={() => {
                    help(false)
                    room.openWorlds()
                  }}
                >
                  Worlds
                </button>
                <button
                  aria-pressed={guide}
                  onClick={() => {
                    room.closeWorlds()
                    help(!guide)
                  }}
                >
                  Room controls
                </button>
                {guide && (
                  <div className="roomHelp">
                    <strong>
                      {interactive
                        ? 'Control desktop'
                        : live
                          ? 'Live desktop · View only'
                          : 'Simulated monitors'}
                    </strong>
                    <p>
                      {interactive && share.edgeOnly
                        ? 'Move your mouse across the shared edge to enter the desktop or return. Click an app to type.'
                        : interactive
                          ? 'Click the display to move your cursor there, then click an app to type. Move back across the shared edge to return. Choose Arrange to drag the monitor.'
                          : 'Control desktop adds a temporary GNOME display. View only mirrors one existing window or monitor. Stop sharing to switch modes.'}
                    </p>
                    {interactive && !share.edgeOnly && (
                      <p>
                        With hand tracking on, pinch and drag to move the screen. Double-pinch a safe spot in
                        an app to click it once and take control. Double-pinch the screen again to return to
                        JARVIS.
                      </p>
                    )}
                    <p>
                      To move an app onto a display on the right, focus its window and press Super + Shift +
                      →. Use ← for the left.
                    </p>
                    <p>
                      Drag to move. Shift-drag to resize, Alt-drag to turn and scroll for depth. Right-drag to
                      look around. Press K for the desk or F1–F5 to try gestures.
                    </p>
                    <label>
                      Edge light
                      <span className="rail">
                        <Blood kind="rail" args={[light / 100, 10]} />
                        <input type="range" value={light} onChange={(e) => setLight(+e.target.value)} />
                      </span>
                    </label>
                    <label>
                      Fingertip feedback
                      <input type="checkbox" checked={tips} onChange={() => showTips(!tips)} />
                    </label>
                    <button
                      onClick={async () => {
                        if (sample) {
                          room.remove('sample')
                          c.setSelected(c.images.find((im) => im.id === room.selected) || null)
                        } else {
                          if (folded) {
                            room.fold()
                            fold(false)
                          }
                          await room.add('sample')
                          c.setSelected(null)
                        }
                        showSample(!sample)
                        help(false)
                      }}
                    >
                      {sample ? 'Remove sample' : 'Try sample image'}
                    </button>
                  </div>
                )}
              </>
            ))}
          {controls && share.problem && (
            <div className="shareNotice" role="status">
              {share.problem}
              <button aria-label="Dismiss sharing message" onClick={share.dismiss}>
                <X size={14} />
              </button>
            </div>
          )}
          {controls && share.status && !live && (
            <div className="shareNotice" role="status">
              {share.extended
                ? 'Choose Virtual Monitor in GNOME. Allow pointer access to enter with a click. This adds a temporary display to your desktop.'
                : 'Choose a window or another monitor in GNOME to avoid mirroring JARVIS itself.'}
            </div>
          )}
          {interactive && controls && !guide && hint && (
            <div className="shareNotice" role="status">
              <span>
                {share.edgeOnly
                  ? 'Move your mouse across the shared display edge to enter.'
                  : c.hand
                    ? 'Double-pinch an app to click once and take control. Double-pinch again to release. Pinch and drag to move the screen.'
                    : 'Click the screen to enter, then click an app to type.'}{' '}
                Move back across the shared edge to return. Use Alt + Tab to focus another app, then Super +
                Shift + → or ← to move it here.
              </span>
              <button aria-label="Dismiss desktop tip" onClick={() => setHint(false)}>
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
