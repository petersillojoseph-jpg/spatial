import React, { useEffect, useRef, useState } from 'react'
import Blood from './Blood'
import { MonitorUp, Square, X } from 'lucide-react'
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
  const current = useRef()
  current.current = { c, leaveRoom }
  useEffect(() => {
    if (!room) return
    const win = frame.current.contentWindow
    win.document.querySelector('#view').focus()
    const position = (x, y) => {
      const rect = frame.current.getBoundingClientRect()
      return [x - rect.left, y - rect.top]
    }
    const controller = {
      start: (x, y) => document.elementFromPoint(x, y) === frame.current && room.hold(...position(x, y)),
      move: (x, y) => room.move(...position(x, y)),
      end: (cancel) => room.release(cancel),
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
      <video ref={share.video} hidden={!share.flat} muted playsInline className="desktopVideo" />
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
              {share.status} · {live ? 'Stop' : 'Cancel'}
            </button>
          ) : (
            room && (
              <button
                className="shareStart"
                title="Share desktop"
                onClick={() => {
                  help(false)
                  room.closeWorlds()
                  share.start()
                }}
              >
                <MonitorUp size={16} />
                <span>Share desktop</span>
              </button>
            )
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
                    <strong>{live ? 'Live desktop · View only' : 'Simulated monitors'}</strong>
                    <p>
                      Share a single window or a different monitor to avoid a repeating mirror. Sharing stays
                      local to this PC.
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
              Choose a window or another monitor in GNOME to avoid mirroring JARVIS itself.
            </div>
          )}
        </div>
      )}
    </>
  )
}
