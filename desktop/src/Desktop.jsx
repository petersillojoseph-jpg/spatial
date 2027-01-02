import React, { useEffect, useRef, useState } from 'react'
import {
  Box,
  Scan,
  AudioLines,
  Settings2,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
  Minus,
  PictureInPicture2,
  Maximize2,
  MessageSquareText,
  Captions,
  CaptionsOff,
  ArrowUp,
  Square,
  Image as Photo,
  Folder,
  Plus,
  Hand,
  ChevronLeft,
  Pin,
  PinOff,
  History,
  Orbit,
  Camera,
  ImagePlus,
  Terminal,
  ChevronRight,
  Code2,
} from 'lucide-react'
import { api, label, useCall } from './useCall'
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react'
import Stage from './Stage'
import Room from './Room'
import Network from './Network'
import Hud from './Hud'
import Blood, { Still } from './Blood'
import Hands from './Hands'
import CameraChoices from './CameraChoices'
import Build from './Build'

function Button({ title, icon: Icon, selected = false, action, ...props }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={'icon ' + (selected ? 'sel' : '')}
      onClick={action}
      {...props}
    >
      <Icon size={19} strokeWidth={1.65} />
    </button>
  )
}
function Timer({ since }) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.floor((now - since) / 1000)
  return (
    <span className="time">
      {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </span>
  )
}
function HudMotion({ reduced, children }) {
  return (
    <Still.Provider value={reduced}>
      <MotionConfig reducedMotion={reduced ? 'always' : 'user'} transition={spring}>
        {children}
      </MotionConfig>
    </Still.Provider>
  )
}

function Preferences({ c, still, setStill }) {
  const [devices, setDevices] = useState([]),
    [voice, setVoice] = useState('Codex default')
  const canSeeCameras = c.cameraStatus.some(s => s.state === 'Live')
  useEffect(() => {
    let mounted = true
    const refresh = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then((d) => {
          if (mounted) setDevices(d)
        })
        .catch(c.fail)
    refresh()
    navigator.mediaDevices.addEventListener('devicechange', refresh)
    return () => {
      mounted = false
      navigator.mediaDevices.removeEventListener('devicechange', refresh)
    }
  }, [canSeeCameras])
  useEffect(() => {
    let mounted = true
    api
      .settings()
      .then((v) => {
        if (mounted) setVoice(v)
      })
      .catch(() => {})
    return () => { mounted = false }
  }, [])
  const busy = c.active || !!c.work || c.pending
  const prefs = c.prefs.current
  const save = (key, value) => {
    prefs[key] = value
    c.refreshWake()
    localStorage.setItem('devices', JSON.stringify(prefs))
  }
  const model = c.models.find((m) => m.id === c.model)

  const tabs = ['Intelligence', 'Audio', 'Motion']
  const [tab, choose] = useState('Intelligence')
  return (
    <div className="preferences">
      <nav>
        <Blood kind="tabs" args={[tabs.indexOf(tab)]} />
        {tabs.map((v) => (
          <button key={v} aria-pressed={v === tab} onClick={() => choose(v)}>
            {v}
            {tab === v && <motion.i layoutId="tab" />}
          </button>
        ))}
      </nav>
      <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        {tab === 'Intelligence' && model && (
          <>
            <Slider
              title="Task model"
              value={c.model}
              choices={c.models}
              disabled={busy}
              onChange={(m) => {
                c.setModel(m.id)
                c.setEffort(m.default)
              }}
            />
            <Slider
              title="Thinking"
              value={c.effort}
              choices={model.levels.map((id) => ({ id, name: label(id) }))}
              disabled={busy}
              onChange={(m) => c.setEffort(m.id)}
            />
            <p>
              Full local access · Commands can run without prompts · GitHub{' '}
              {c.github ? 'connected' : 'unavailable'}
            </p>
            <div className="folder">
              <Blood />
              <button
                disabled={busy}
                title={c.folder}
                onClick={() =>
                  api
                    .folder()
                    .then((v) => {
                      if (v != null) c.setFolder(v)
                    })
                    .catch(c.fail)
                }
              >
                <Folder size={17} />
                <span>{c.folder || 'Choose project folder'}</span>
              </button>
              {c.folder && (
                <Button
                  title="Restore default project folder"
                  disabled={busy}
                  icon={X}
                  action={() => api.folder(true).then(c.setFolder).catch(c.fail)}
                />
              )}
            </div>

            <p>
              {busy
                ? 'End voice and finish tasks to change models.'
                : 'Changes start a new task context. Voice stays on Codex realtime.'}
            </p>
            <label>
              Save chats for 30 days
              <span className="toggle">
                <Blood kind="switch" args={[+c.logging]} />
                <input
                  type="checkbox"
                  checked={c.logging}
                  disabled={busy}
                  onChange={(e) => c.setLogging(e.target.checked)}
                />
              </span>
            </label>
            <p>
              Stores text and voice transcripts locally. Search with /logs. Turning this off stops new logs.
              Saved chats still expire. Indexed memory stays separate.
            </p>
          </>
        )}
        {tab === 'Audio' && (
          <>
            <h3>
              Codex voice <span>{voice}</span>
            </h3>
            {['microphone', 'speaker'].map((key, i) => (
              <label key={key}>
                {i ? 'Speakers' : 'Microphone'}
                <span className="device">
                  <Blood />
                  <select
                    disabled={c.active}
                    defaultValue={prefs[key] || ''}
                    key={devices.length}
                    onChange={(e) => save(key, e.target.value)}
                  >
                    <option value="">System default</option>
                    {devices
                      .filter(
                        (d) =>
                          d.kind === (i ? 'audiooutput' : 'audioinput') &&
                          d.deviceId &&
                          d.deviceId !== 'default',
                      )
                      .map((d, j) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || 'Device ' + (j + 1)}
                        </option>
                      ))}
                  </select>
                </span>
              </label>
            ))}

            <label>
              Listen for “Hey Jarvis”
              <span className="toggle">
                <Blood kind="switch" args={[+c.wake.enabled]} />
                <input
                  type="checkbox"
                  disabled={!c.wake.available || c.active}
                  checked={c.wake.enabled}
                  onChange={(e) => c.setWake(e.target.checked)}
                />
              </span>
            </label>
            <p>
              {c.wake.available
                ? 'Local microphone detection, including in the background. After activation, audio goes to Codex. Anyone nearby can trigger commands.'
                : 'For optional wake words, install the local models with scripts/install-wake.sh and restart Jarvis.'}
            </p>
            {c.wake.enabled && (
              <>
                <Slider
                  title="Sensitivity"
                  value={c.wake.level}
                  choices={['Low', 'Balanced', 'High'].map((name, id) => ({ name, id }))}
                  disabled={c.active}
                  onChange={(m) => c.setWake(true, m.id)}
                />
                <p>
                  {c.wake.startup && 'Starts at login. '}Close hides Jarvis. Say “open the UI” or “go to
                  sleep” during voice.
                </p>
                <button className="device" onClick={() => api.quit()}>
                  Quit Jarvis
                </button>
              </>
            )}
          </>
        )}
        {tab === 'Motion' && (
          <>
            <label>
              Reduce motion
              <span className="toggle">
                <Blood kind="switch" args={[+still]} />
                <input
                  type="checkbox"
                  checked={still}
                  onChange={() => {
                    localStorage.setItem('still', String(!still))
                    setStill(!still)
                  }}
                />
              </span>
            </label>
            <label>
              <span>
                <Hand size={16} /> Camera gestures
              </span>
              <span className="toggle">
                <Blood kind="switch" args={[+c.hand]} />
                <input id="camera-enabled" type="checkbox" checked={c.hand} onChange={(e) => c.setHand(e.target.checked)} />
              </span>
            </label>

            <CameraChoices c={c} devices={devices} />
          </>
        )}
      </motion.div>
    </div>
  )
}
function Slider({ title, value, choices, disabled, onChange }) {
  const i = choices.findIndex((v) => v.id === value),
    end = choices.length - 1
  return (
    <div className="slider">
      <div className="row">
        <small>{title}</small>
        <button
          disabled={disabled || i <= 0}
          onClick={() => onChange(choices[i - 1])}
          aria-label={'Previous ' + title}
        >
          <ChevronLeft />
        </button>
        <motion.strong initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} key={value}>
          {choices[i]?.name}
        </motion.strong>
        <button
          disabled={disabled || i >= end}
          onClick={() => onChange(choices[i + 1])}
          aria-label={'Next ' + title}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="rail">
        <Blood kind="rail" args={[i / (end || 1), end]} />
        <input
          type="range"
          min="0"
          max={end}
          step="1"
          aria-label={title}
          aria-valuetext={choices[i]?.name}
          disabled={disabled || !end}
          value={i}
          onChange={(e) => onChange(choices[+e.target.value])}
          style={{ '--pct': (i / (end || 1)) * 100 + '%' }}
        />
      </div>
      <div className="row ticks">
        {choices.map((m, k) => (
          <button
            key={m.id}
            title={m.name}
            disabled={disabled}
            aria-pressed={i === k}
            onClick={() => onChange(m)}
          >
            {title === 'Thinking' ? m.name : k + 1}
          </button>
        ))}
      </div>
    </div>
  )
}
function Transcript({ c }) {
  const bottom = useRef()
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [c.history, c.work])
  return (
    <div className="log">
      {!c.history.length && !c.work && (
        <div className="empty">
          <MessageSquareText />
          Speak or type a message to begin.
        </div>
      )}
      {c.history.map((m, i) => (
        <div key={i}>
          <h4>{m.role === 'user' ? 'You' : 'Jarvis'}</h4>
          <div>{m.text}</div>
        </div>
      ))}
      {c.work && <p>{c.work}…</p>}
      <div ref={bottom} />
    </div>
  )
}
const modes = {
  chat: 'Conversation',
  images: 'Images',
  settings: 'Settings',
  history: 'Codex history',
  agents: 'Agents',
}
const dock = [
  ['chat', MessageSquareText],
  ['history', History],
  ['images', Photo],
  ['agents', Orbit],
]
const spring = { type: 'spring', stiffness: 180, damping: 23 }
export default function Desktop() {
  const c = useCall(),
    { panel, setPanel } = c
  const [still, setStill] = useState(() => localStorage.still === 'true'),
    reduced = useReducedMotion() || still
  const [inRoom, enterRoom] = useState(false)
  const [room, setRoom] = useState(null)
  const [changes, setChanges] = useState([])
  useEffect(() => {
    if (!room || !changes.length) return
    for (const change of changes) room.environment(change)
    setChanges((pending) => pending.slice(changes.length))
  }, [room, changes])
  const [focus, setFocus] = useState(() => localStorage.focusMode === 'true')
  const [compact, setCompact] = useState(false),
    [pinned, pin] = useState(true)
  const [captions, setCaptions] = useState(() => localStorage.captions !== 'false')
  const [text, setText] = useState(''),
    [prompt, setPrompt] = useState(''),
    [edit, setEdit] = useState(null)
  const [generating, generatingImage] = useState(false)
  const [confirm, setConfirm] = useState(false),
    [jobs, setJobs] = useState([])
  const grab = useRef(),
    input = useRef(),
    scene = useRef()
  const [pos, place] = useState({ x: 0, y: 0 })
  useEffect(() => place({ x: 0, y: 0 }), [focus])
  const [narrow, resize] = useState(innerWidth < 750)
  const live = c.state === 'live',
    busy = c.state === 'closing' || c.pending
  const latest = c.history.at(-1)
  const photo = panel === 'images',
    building = panel === 'build' && !inRoom,
    split = panel && !photo
  const model = c.models.find((m) => m.id === c.model)
  const running = jobs.filter((j) => j.state === 'Running').length
  const start = () => (c.link === 'Offline' ? c.connect() : c.start())
  const toggle = (key) => {
    setFocus(false)
    setPanel(panel === key ? '' : key)
    setConfirm(false)
    setEdit(null)
  }
  const hudOnly = () => {
    setFocus(!focus)
    setPanel('')
  }
  useEffect(() => {
    localStorage.focusMode = String(focus)
  }, [focus])
  useEffect(() => {
    if (panel) setFocus(false)
  }, [panel])
  useEffect(() => {
    setEdit(null)
  }, [c.selected])
  useEffect(() => {
    const onSize = () => {
      resize(innerWidth < 750)
      place({ x: 0, y: 0 })
    }
    window.addEventListener('resize', onSize)
    const off = api.events((k, j) => {
      if (k === 'environment' && __WORKSPACE__) {
        setPanel('')
        setFocus(false)
        enterRoom(true)
        setChanges((pending) => [...pending, j])
      }
      if (k === 'work') generatingImage(j === 'Creating image')
      if (k === 'image' || k === 'offline') generatingImage(false)
      if (k === 'job') setJobs((old) => [j, ...old.filter((i) => i.id !== j.id)].slice(0, 24))
    })
    return () => {
      off()
      window.removeEventListener('resize', onSize)
    }
  }, [])
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') {
        const zoom = document.querySelector('.zoom')
        if (zoom) zoom.click()
        else if (focus) setFocus(false)
        else if (panel) toggle('')
        else if (c.active) c.end()
      }
      if (!e.ctrlKey || e.repeat) return
      if (e.key.toLowerCase() === 'b' && !inRoom && api.buildFiles) toggle('build')
      else if (e.key === 'h') hudOnly()
      else if (e.key === 'm' && live) c.mute()
      else if (e.key === 'Enter') c.active ? c.end() : start()
      else if (e.key.toLowerCase() === 's' && e.shiftKey) api.capture().catch(c.fail)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function send(e) {
    e.preventDefault()
    const value = photo ? prompt : text
    if (!value.trim() || busy || c.work) return
    const prefix = edit
      ? 'Edit this image: '
      : photo
        ? 'Image request (generate unless I ask to find existing images): '
        : ''
    if (await c.submit(prefix + value.trim(), edit)) {
      setEdit(null)
      if (photo) setPrompt('')
      else setText('')
    }
  }
  function composer() {
    return (
      <form className="composer" onSubmit={send}>
        <Blood />
        {edit && (
          <button type="button" onClick={() => setEdit(null)}>
            Editing <X />
          </button>
        )}
        <input
          ref={input}
          value={photo ? prompt : text}
          maxLength={16000}
          placeholder={edit ? 'Describe changes…' : photo ? 'Describe or find an image…' : 'Ask Jarvis…'}
          onChange={(e) => (photo ? setPrompt : setText)(e.target.value)}
        />
        {c.work ? (
          <Button title="Stop task" icon={Square} action={() => api.stop().catch(c.fail)} />
        ) : (
          <button
            className="icon"
            title="Send"
            disabled={!c.connected || !(photo ? prompt : text).trim() || busy || !c.effort}
          >
            <ArrowUp />
          </button>
        )}
      </form>
    )
  }
  const showArt = photo && (c.selected || generating)
  const shift = split ? (narrow ? 0 : -26) : showArt && !narrow ? -29 : 0
  const scale = split
    ? narrow
      ? 0.25
      : 0.57
    : photo
      ? showArt
        ? narrow
          ? 0.24
          : 0.48
        : 0.8
      : Math.max(0.55, 1 - (2 * Math.abs(pos.y)) / Math.max(1, innerHeight - 220))
  const voiceTitle = c.active
    ? 'End voice'
    : c.link === 'Offline'
      ? 'Reconnect'
      : c.connected
        ? 'Start voice'
        : 'Connecting'
  const act = () => (c.active ? c.end() : start())
  const disabled = busy || (!c.active && ((!c.connected && c.link !== 'Offline') || !!c.work))
  const [hover, highlight] = useState(-1)
  const slot = (id) => ['chat', 'history', '', 'images', 'agents'].indexOf(id)
  const roomView = inRoom && !split
  const leaveRoom = () => {
    setChanges([])
    enterRoom(false)
    setRoom(null)
  }
  useEffect(() => {
    if (c.background && inRoom) leaveRoom()
  }, [c.background])
  const hud = {
    levels: c.levels,
    status: c.status,
    still: reduced,
    working: !!c.work && c.status === c.work,
  }
  if (c.background) return api.orbFrame ? <Hud {...hud} overlayOnly /> : null
  const item = ([id, Icon]) => (
    <motion.button
      type="button"
      key={id}
      title={modes[id]}
      aria-pressed={panel === id}
      onClick={() => toggle(id)}
      onPointerEnter={() => highlight(slot(id))}
      whileTap={{ scale: 0.96 }}
    >
      <Icon />
      {modes[id] === 'Codex history' ? 'History' : modes[id]}
      {panel === id && <motion.i layoutId="dock-active" transition={spring} />}
      {id === 'agents' && running > 0 && <sup>{running}</sup>}
    </motion.button>
  )
  return (
    <HudMotion reduced={reduced}>
      <main
        className={[
          inRoom ? 'spatial' : '',
          focus ? 'focused' : '',
          panel ? 'mode ' + panel : '',
          reduced ? 'still' : '',
        ].join(' ')}
        onPointerMove={(e) => {
          if (reduced) return
          const s = scene.current.style
          s.setProperty('--rx', (e.clientX / innerWidth - 0.5) * -14 + 'px')
          s.setProperty('--ry', (e.clientY / innerHeight - 0.5) * -10 + 'px')
        }}
      >
        <div className="room" ref={scene} />
        {inRoom && <Room {...{ room, setRoom, grab, c, focus, reduced, leaveRoom }} />}
        <div className="mist" />
        <header>
          <div className="connection">
            <i className={c.connected ? 'ready' : ''}>
              <Blood kind="link" args={[+c.connected]} />
            </i>
            {live ? 'Codex live' : c.link}
            {c.started > 0 && <Timer since={c.started} />}
            <span className="micState">
              {live && !c.muted
                ? 'Mic on'
                : c.state === 'connecting'
                  ? 'Connecting'
                  : c.listening
                    ? 'Wake word on'
                    : 'Mic off'}
            </span>
          </div>
          <div className="roomControls">
            {!inRoom && !building && api.buildFiles && (
              <button className="roomButton" id="open-build" title="Build (Ctrl B)" aria-label="Build"
                onClick={() => toggle('build')}>
                <Code2 /><span>Build</span>
              </button>
            )}
            {__WORKSPACE__ && !building && (
              <button
                className="roomButton"
                aria-pressed={inRoom}
                title={inRoom ? 'Leave 3D workspace' : 'Open 3D workspace'}
                onClick={() => {
                  if (inRoom) leaveRoom()
                  else {
                    setPanel('')
                    setFocus(false)
                    enterRoom(true)
                  }
                }}
              >
                <Box />
                <span>{inRoom ? 'Exit 3D' : '3D room'}</span>
              </button>
            )}
            {c.hand && !c.handPaused && <Hands controller={c} grab={grab} />}
          </div>
          <div className="tools">
            <Blood kind="tools" args={[+pinned, +(panel === 'settings')]} />
            <Button
              icon={Scan}
              title={focus ? 'Show controls (Ctrl H)' : 'HUD only (Ctrl H)'}
              action={hudOnly}
            />
            <Button
              icon={pinned ? Pin : PinOff}
              title={pinned ? 'Unpin window' : 'Always on top'}
              selected={pinned}
              action={() => api.pin(!pinned).then(pin).catch(c.fail)}
            />
            <Button
              icon={compact ? Maximize2 : PictureInPicture2}
              title={compact ? 'Full window' : 'Compact view'}
              action={() => api.compact().then(setCompact)}
            />
            <Button
              icon={Settings2}
              title="Settings"
              selected={panel === 'settings'}
              action={() => toggle('settings')}
            />
            <span className="separate" />
            <Button icon={Minus} title="Minimize" action={() => api.minimize()} />
            <Button
              icon={X}
              title={c.wake.enabled ? 'Hide JARVIS' : 'Close JARVIS'}
              action={() => api.close()}
            />
          </div>
        </header>
        <section className={roomView ? 'scene roomOrb' : 'scene'}>
          <motion.div
            className="display"
            animate={{
              x: roomView || building ? 0 : panel ? shift + 'vw' : pos.x + 'px',
              y: roomView || panel ? 0 : pos.y,
              scale: roomView || building ? 1 : scale,
              opacity: !building && narrow && (split || showArt) ? 0 : 1,
            }}
            transition={spring}
          >
            <Hud {...hud} />
            <div
              className="grip"
              title="Drag orb · Double-click to recenter"
              onDoubleClick={() => place({ x: 0, y: 0 })}
              onPointerDown={(e) => {
                if (panel) return
                const el = e.currentTarget,
                  initial = { x: e.clientX - pos.x, y: e.clientY - pos.y }
                el.setPointerCapture(e.pointerId)
                el.onpointermove = (v) => {
                  const maxX = Math.max(0, (innerWidth - el.offsetWidth) / 2)
                  const maxY = el.parentElement.parentElement.clientHeight * 0.19
                  place({
                    x: Math.min(maxX, Math.max(-maxX, v.clientX - initial.x)),
                    y: Math.min(maxY, Math.max(-maxY, v.clientY - initial.y)),
                  })
                }
                el.onlostpointercapture = () => {
                  el.onpointermove = null
                }
              }}
            />
            <button
              className="nameplate"
              onClick={act}
              disabled={disabled}
              title={c.active ? 'Click to end voice' : 'Click to start voice'}
            >
              <Blood args={[1]} />
              <b>JARVIS</b>
              <span role="status">
                {c.status}
                {['Listening', 'Connecting', 'Thinking', 'Speaking'].includes(c.status) ? '…' : ''}
              </span>
            </button>
            <i className="glint" />
            {running > 0 && !panel && (
              <button className="inFlight" onClick={() => toggle('agents')}>
                <Orbit className="spin" />
                {running} running
              </button>
            )}
          </motion.div>
          {captions && latest && !panel && !focus && (
            <button className="subtitles" title="View transcript" onClick={() => toggle('chat')}>
              {latest.text.slice(-150)}
            </button>
          )}
        </section>
        {building && <Build key={c.folder} {...{ c, grab, act, disabled, voiceTitle }} close={() => toggle('')} />}
        <AnimatePresence mode="wait">
          {panel && !building && (
            <motion.section
              className={'workspace ' + (photo ? 'gallery' : '')}
              key={panel}
              initial={{ opacity: 0, rotateY: -12, x: 28 }}
              animate={{ opacity: 1, rotateY: 0, x: 0 }}
              exit={{ opacity: 0, x: 18 }}
              transition={{ duration: reduced ? 0 : 0.21 }}
            >
              <div className="heading">
                <Button title="Back to HUD" icon={ChevronLeft} action={() => toggle('')} />
                <h2>{modes[panel]}</h2>
                {panel === 'chat' && (
                  <Button
                    title="New conversation"
                    icon={Plus}
                    disabled={!!(c.active || c.work || busy || running)}
                    action={() => setConfirm(true)}
                  />
                )}
                {photo && (
                  <>
                    <Button
                      title="Import image"
                      icon={ImagePlus}
                      action={() => api.importPhoto().catch(c.fail)}
                    />
                    <Button
                      title="Capture full desktop locally (Ctrl Shift S)"
                      icon={Camera}
                      action={() => api.capture().catch(c.fail)}
                    />
                  </>
                )}
              </div>
              {confirm && panel === 'chat' && (
                <div className="row">
                  {c.logging
                    ? 'Clear view? Saved logs still expire after 30 days.'
                    : 'Clear conversation and images?'}
                  <button
                    onClick={() => {
                      setJobs([])
                      setText('')
                      setPrompt('')
                      c.connect(true)
                    }}
                  >
                    Clear
                  </button>
                  <button onClick={() => setConfirm(false)}>Cancel</button>
                </div>
              )}
              {panel === 'settings' && <Preferences {...{ c, still, setStill }} />}
              {panel === 'chat' && (
                <>
                  <Transcript c={c} />
                  {!text && (
                    <button
                      className="shortcut"
                      onClick={() => {
                        setText('Run the terminal command ')
                        input.current.focus()
                      }}
                    >
                      <Terminal /> Request a command
                    </button>
                  )}
                  {composer()}
                </>
              )}
              {(panel === 'agents' || panel === 'history') && <Network {...{ c, jobs }} />}
              {photo && (
                <>
                  {!c.images.length && !generating && (
                    <button className="import" onClick={() => api.importPhoto().catch(c.fail)}>
                      <ImagePlus /> Open a photo
                    </button>
                  )}
                  {generating && (
                    <div className="synthesis" role="status">
                      <Blood kind="scan" />
                      <span>Creating image…</span>
                    </div>
                  )}
                  <Stage
                    {...{ c, grab, still: reduced, room }}
                    edit={() => {
                      setEdit(c.selected.id)
                      input.current?.focus()
                    }}
                  />
                  {c.selected?.source && (
                    <button
                      className="imageCredit"
                      title={c.selected.source.url}
                      onClick={() => api.imageSource(c.selected.source.url).catch(c.fail)}
                    >
                      {[
                        c.selected.source.title,
                        c.selected.source.creator,
                        c.selected.source.license,
                        'Openverse ↗',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </button>
                  )}
                  <div className="film">
                    {c.images.map((im) => (
                      <button
                        key={im.id}
                        title={im.source?.title || 'Select image'}
                        aria-pressed={im === c.selected}
                        onClick={() => {
                          if (room && im === c.selected) room.reset()
                          c.setSelected(im)
                        }}
                      >
                        <img src={im.url} alt={im.source?.title || 'Thumbnail'} />
                      </button>
                    ))}
                  </div>
                  {composer()}
                </>
              )}
            </motion.section>
          )}
        </AnimatePresence>
        <footer>
          {c.active && (
            <div className="audioTools">
              <Blood />
              <Button
                icon={c.muted ? MicOff : Mic}
                title={c.muted ? 'Unmute (Ctrl M)' : 'Mute (Ctrl M)'}
                selected={c.muted}
                action={c.mute}
                disabled={!live}
              />
              <Button
                icon={c.quiet ? VolumeX : Volume2}
                title={c.quiet ? 'Restore audio' : 'Silence audio'}
                selected={c.quiet}
                action={c.silence}
                disabled={!live}
              />
            </div>
          )}
          <nav className="dock" onPointerLeave={() => highlight(-1)}>
            <Blood
              kind="dock"
              bleed={44}
              enabled={!focus}
              levels={c.levels}
              args={[panel ? slot(panel) : -1, hover, c.active ? 1 : disabled ? 2 : 0, +generating]}
            />
            {dock.slice(0, 2).map(item)}
            <button
              onPointerEnter={() => highlight(2)}
              className={'primary ' + (c.active ? 'hang' : '')}
              title={c.active ? 'End voice (Esc)' : voiceTitle}
              disabled={disabled}
              onClick={act}
            >
              <span>{c.active ? <PhoneOff /> : <AudioLines />}</span>
              {voiceTitle}
            </button>
            {dock.slice(2).map(item)}
          </nav>
          <div className="hint">
            <Button
              icon={Hand}
              title={c.hand ? 'Disable hand tracking' : 'Enable hand tracking'}
              selected={c.hand}
              action={() => c.setHand(!c.hand)}
            />
            {c.work ? (
              <button onClick={() => api.stop().catch(c.fail)}>Stop task</button>
            ) : (
              <button title="Voice and model settings" onClick={() => toggle('settings')}>
                {model ? model.name + '  ·  ' + label(c.effort) : c.link}
              </button>
            )}
            <Button
              icon={captions ? Captions : CaptionsOff}
              title={captions ? 'Hide captions' : 'Show captions'}
              selected={captions}
              action={() => {
                localStorage.captions = String(!captions)
                setCaptions(!captions)
              }}
            />
          </div>
        </footer>
        {c.error && !building && (
          <div className="warning" role="alert">
            {c.error}
            <Button title="Dismiss" icon={X} action={() => c.setError('')} />
          </div>
        )}
      </main>
    </HudMotion>
  )
}
