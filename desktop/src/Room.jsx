import React, { useEffect, useRef, useState } from 'react'
import Blood from './Blood'
import { MousePointer2, MonitorUp, Square, X } from 'lucide-react'
import { ScreenPinch } from './handMotion.mjs'
import { useMirror } from './useMirror'

// The room gets pictures chosen in this app. Model selection, agent activity,
// permissions and the one Codex voice session stay in the parent window.
export default function Room({ room, setRoom, grab, c, reduced, focus, leaveRoom }) {
  const frame = useRef()
  const labels = useRef()
  const [folded, fold] = useState(false)
  const [guide, help] = useState(false)
  const [light, setLight] = useState(85)
  const [tips, showTips] = useState(true)
  const [sample, showSample] = useState(false)
  const share = useMirror(room, () => fold(false))
  const live = share.status === 'Live'
  const controls = !focus && !c.panel
  const [arrange, setArrange] = useState(false)
  const [pullMode, setPullMode] = useState(false)
  const [drop, setDrop] = useState(null)
  const [cue, setCue] = useState('')
  const [hint, setHint] = useState(false)
  const interactive = live && share.extended
  function start(extended) {
    help(false)
    room.closeWorlds()
    setArrange(false)
    setPullMode(false)
    setHint(extended)
    share.start(extended)
  }
  const current = useRef()
  useEffect(() => {
    if (!room) return
    room.controlled = share.controlled
    room.tagScreen = (index, p) => {
      const label = labels.current?.children[index]
      if (!label) return
      label.hidden = !p
      if (p) label.style.translate = p[0] * 100 + 'vw ' + p[1] * 100 + 'vh'
    }
    return () => {
      room.tagScreen = null
      room.controlled = -1
    }
  }, [room, share.controlled])
  function point({ clientX, clientY }) {
    if (!share.flat) return room.desktopHit(clientX, clientY)
    const target = share.video.current
    const { left, top, width, height } = target.getBoundingClientRect()
    const scale = Math.min(width / target.videoWidth, height / target.videoHeight)
    const uv = [
      0.5 + (clientX - left - width / 2) / (target.videoWidth * scale),
      0.5 + (clientY - top - height / 2) / (target.videoHeight * scale),
    ]
    if (uv.every((v) => v >= 0 && v <= 1)) return { index: 0, uv }
  }
  const screenMode =
    interactive && controls && !guide && !share.adding && !share.edgeOnly && (share.flat || !folded)
      ? [...share.ids, share.flat, arrange, pullMode, share.control, share.controlled].join('/')
      : null
  function dragApp(hit, x, y, finish = false) {
    const dest = room.desktopHit(x, y)?.index
    const clear =
      document.elementFromPoint(x, y) === frame.current &&
      frame.current.contentDocument.elementFromPoint(x, y)?.id === 'view' &&
      !room.over(x, y)
    const valid = clear && dest !== hit.index
    if (finish) {
      setDrop(null)
      if (valid) share.pull(hit, x < innerWidth / 2, dest)
    } else
      setDrop({
        x,
        y,
        text: !valid
          ? 'Drag beyond this screen'
          : dest != null
            ? 'Move to screen ' + (dest + 1)
            : 'Release for a new screen',
      })
  }
  current.current = { c, leaveRoom, share, screenMode, point, arrange, pullMode, dragApp }
  useEffect(() => {
    if (!room) return
    room.onAddScreen = () => {
      if (interactive && !share.control) share.start(true)
    }
    room.onCloseScreen = (index) => {
      if (index > 0) share.close(index)
    }
    return () => {
      room.onAddScreen = room.onCloseScreen = null
    }
  }, [room, interactive, share])
  useEffect(() => {
    setDrop(null)
    setCue('')
  }, [screenMode])
  useEffect(() => {
    if (!screenMode || share.control || (!share.flat && arrange)) return
    const target = share.flat ? share.video.current : frame.current.contentDocument.querySelector('#view')
    // A click enters the desktop. A drag across the screen edge requests a
    // window move only after release. Modifiers still arrange the room.
    let down
    function press(e) {
      if (e.buttons !== 1 || e.button || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !point(e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      target.setPointerCapture(e.pointerId)
      down = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, hit: point(e) }
    }
    function move(e) {
      if (down?.pointerId !== e.pointerId || share.flat) return
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 16) return
      down.dragging = true
      setHint(false)
      current.current.dragApp(down.hit, e.clientX, e.clientY)
    }
    function release(e) {
      if (down?.pointerId !== e.pointerId) return
      const start = down
      down = null
      e.stopImmediatePropagation()
      if (e.buttons) return setDrop(null)
      if (start.dragging) return current.current.dragApp(start.hit, e.clientX, e.clientY, true)
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return
      const hit = point(e)
      if (!hit || hit.index !== start.hit.index) return
      current.current.share.enter(hit)
      setHint(false)
    }
    const cancel = () => {
      setDrop(null)
      down = null
    }
    target.addEventListener('pointerdown', press, true)
    target.addEventListener('pointermove', move, true)
    target.addEventListener('pointerup', release, true)
    target.addEventListener('lostpointercapture', cancel)
    return () => {
      target.removeEventListener('pointerdown', press, true)
      target.removeEventListener('pointermove', move, true)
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
    const targetKey = (hit) => current.current.screenMode + ':' + hit.index
    function resetPinches() {
      if (pinch.first || pinch.down) {
        pinch.reset()
        setCue('')
        setDrop(null)
      }
    }
    const controller = {
      start(x, y, time) {
        const hit = surface(x, y)
        if (hit) {
          const { share, arrange } = current.current
          const paired = pinch.start(x, y, time, targetKey(hit))
          pinch.down.hit = hit
          setHint(false)
          setCue('')
          if (paired && (!arrange || share.flat)) share.toggleControl(hit)
          return true
        }
        resetPinches()
        return document.elementFromPoint(x, y) === frame.current && room.hold(...position(x, y))
      },
      move(x, y) {
        if (!pinch.down) return room.move(...position(x, y))
        const { share, pullMode, dragApp } = current.current
        const { target, hit } = pinch.down
        if (targetKey(hit) !== target) return resetPinches()
        const delta = pinch.move(x, y)
        if (!delta || share.flat || share.control) return
        if (pullMode) dragApp(hit, x, y)
        else room.shiftDesktop(...delta, hit.index)
      },
      end(cancel, time) {
        if (!pinch.down) return room.release(cancel)
        const { share, arrange, pullMode, dragApp } = current.current
        const { dragging, x, y, hit, target } = pinch.down
        if (cancel || targetKey(hit) !== target || (!share.flat && arrange)) return resetPinches()
        if (dragging && pullMode && !share.control && !share.flat) {
          dragApp(hit, x, y, true)
          setPullMode(false)
        }
        if (pinch.release(time, target)) setCue('Open palm')
      },
      pose(kind, time) {
        if (!pinch.first) return false
        const waiting = pinch.pose(kind, time)
        setCue(!waiting ? '' : pinch.first.open ? 'Pinch again' : 'Open palm')
        return waiting
      },
      resetPinches,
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
      {share.ids.length > 1 && !share.flat && !folded && controls && (
        <div className="screenLabels" ref={labels}>
          {share.ids.map((id, i) => (
            <span key={id} hidden data-active={share.controlled === i}>
              {share.controlled === i ? 'In control' : 'Screen'} {i + 1}
            </span>
          ))}
        </div>
      )}
      {cue && screenMode && (
        <div className="pinchCue" role="status">
          {cue}
        </div>
      )}
      {drop && (
        <div
          className="pinchCue pullCue"
          style={{ left: Math.max(110, Math.min(innerWidth - 110, drop.x)), top: Math.max(60, drop.y - 48) }}
        >
          {drop.text}
        </div>
      )}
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
              title="Pinch, open your palm and pinch again to return"
            >
              <MousePointer2 size={15} />
              {share.control === 'manual'
                ? 'Click an app · Release'
                : 'In control · ' + (share.controlled + 1) + ' · Release'}
            </button>
          )}
          {interactive && controls && !share.control && !share.flat && !folded && (
            <>
              {share.adding ? (
                <button className="shareStop" onClick={share.cancelAdd}>
                  Cancel new screen
                </button>
              ) : (
                <>
                  {share.ids.length < 4 && (
                    <button
                      title="Add a virtual display"
                      className="shareStart"
                      onClick={() => {
                        setHint(false)
                        share.start(true)
                      }}
                    >
                      + Screen
                    </button>
                  )}
                  {c.hand && (
                    <button
                      className="entryMode"
                      aria-pressed={pullMode}
                      title="Pinch an app title bar and pull it off the screen"
                      onClick={() => {
                        setPullMode(!pullMode)
                        setArrange(false)
                        setHint(false)
                      }}
                    >
                      Pull app
                    </button>
                  )}
                </>
              )}
            </>
          )}
          {interactive && controls && !share.adding && !share.control && !share.flat && !share.edgeOnly && (
            <button
              className="entryMode"
              aria-pressed={arrange}
              onClick={() => {
                setArrange(!arrange)
                setPullMode(false)
                setHint(false)
              }}
              title={arrange ? 'Click the screen to enter the desktop' : 'Drag to reposition the monitor'}
            >
              {arrange ? 'Resume control' : 'Arrange'}
            </button>
          )}
          {live && controls && !share.adding && !share.control && (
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
                    {interactive &&
                      share.ids.length > 1 &&
                      share.ids.slice(1).map((id, i) => (
                        <button key={id} onClick={() => share.close(i + 1)}>
                          Remove screen {i + 2}
                        </button>
                      ))}
                    {interactive && !share.edgeOnly && (
                      <p>
                        Pinch, show your open palm, then pinch the same screen to click once. Repeat to return
                        or target another screen to switch. Drag an app by its title bar into empty space for
                        a new screen. For hands, choose Pull app first. Otherwise a held pinch moves the
                        screen itself.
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
          {controls && share.adding && (
            <div className="shareNotice" role="status">
              Choose Virtual Monitor in GNOME for the new screen.
            </div>
          )}
          {controls && pullMode && !guide && !share.adding && !share.control && !share.flat && (
            <div className="shareNotice pullTip" role="status">
              Pinch the app’s title bar and drag it beyond the screen.
            </div>
          )}
          {controls && !guide && share.problem && (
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
          {interactive && controls && !guide && !share.problem && !share.adding && hint && (
            <div className="shareNotice" role="status">
              <span>
                {share.edgeOnly
                  ? 'Move your mouse across the shared display edge to enter.'
                  : c.hand
                    ? 'Pinch, open your palm, then pinch the app to click once. Repeat to release. Drag a title bar out to float an app.'
                    : 'Click to enter. Drag an app’s title bar off the screen to float it separately.'}{' '}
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
