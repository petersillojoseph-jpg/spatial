import { useEffect, useRef, useState } from 'react'
import { Voice } from './voice.mjs'

export const api = window.jarvis
export const describe = (error) =>
  String(error?.message || error)
    .split('Error: ')
    .pop()
    .slice(0, 340)
export const label = (level) =>
  level === 'xhigh' ? 'Extra high' : level?.charAt(0).toUpperCase() + level?.slice(1)
const blank = () => ({ energy: 0, bands: [0, 0, 0] })
export function useCall() {
  const [link, setLink] = useState('Checking Codex'),
    [state, setState] = useState('idle')
  const [models, setModels] = useState([]),
    [model, setModel] = useState(''),
    [effort, setEffort] = useState('')
  const [github, setGithub] = useState(false)
  const [folder, setFolder] = useState(''),
    [work, setWork] = useState(''),
    [muted, setMuted] = useState(false)
  const [speaking, setSpeaking] = useState(false),
    [quiet, setQuiet] = useState(false)
  const [error, setError] = useState(''),
    [history, setHistory] = useState([]),
    [images, setImages] = useState([])
  const [panel, setPanel] = useState(''),
    [selected, setSelected] = useState(null),
    [started, setStarted] = useState(0)
  const [hand, setHandEnabled] = useState(false),
    [handPaused, setHandPaused] = useState(true),
    [pending, setPending] = useState(false)
  const call = useRef(),
    sequence = useRef(0),
    levels = useRef(blank()),
    lastSound = useRef(0)
  const prefs = useRef(null)
  if (!prefs.current) {
    try {
      prefs.current = JSON.parse(localStorage.devices)
    } catch {
      prefs.current = {}
    }
  }
  const active = state !== 'idle',
    connected = link === 'Codex ready'
  function fail(e) {
    setError(describe(e))
  }
  async function setHand(enabled) {
    try {
      const result = await api.gestures(enabled)
      setHandEnabled(result.enabled)
      setHandPaused(result.paused)
    } catch (e) {
      if (enabled === false) setHandEnabled(false)
      fail(e)
    }
  }
  async function connect(reset = false) {
    setError('')
    setLink('Checking Codex')
    try {
      const result = await (reset ? api.reset() : api.connect())
      const choice =
        result.models.find((m) => m.id === localStorage.model) ||
        result.models.find((m) => m.id === 'gpt-6.1-terra') ||
        result.models[0]
      setModels(result.models)
      setModel(choice.id)
      setEffort(choice.levels.includes(localStorage.effort) ? localStorage.effort : choice.default)
      setLink('Codex ready')
      setFolder(result.folder)
      setGithub(result.github)
      if (reset) {
        setHistory([])
        setImages([])
        setSelected(null)
        setPanel('')
      }
    } catch (e) {
      setLink('Offline')
      fail(e)
    }
  }
  useEffect(() => {
    if (model && effort) {
      localStorage.model = model
      localStorage.effort = effort
    }
  }, [model, effort])
  useEffect(() => {
    api.selectImage(selected?.id).catch(fail)
  }, [selected?.id])
  function caption({ role, text, done }) {
    if (typeof text !== 'string' || !['assistant', 'user'].includes(role)) return
    setHistory((old) => {
      if (done) text = text.replace(/ +([,.!?])/g, '$1').trim()
      const lines = old.slice(-199)
      const idx = lines.findLastIndex((m) => m.role === role && !m.done)
      if (idx === -1) lines.push({ role, text, done })
      else lines[idx] = { role, text: done ? text : lines[idx].text + text, done }
      return lines
    })
  }
  function end(reason = '') {
    const session = call.current
    if (!session) return
    call.current = null
    session.close()
    levels.current = blank()
    lastSound.current = 0
    setHistory((rows) => rows.map((m) => ({ ...m, done: true })))
    setSpeaking(false)
    setMuted(false)
    setQuiet(false)
    setStarted(0)
    if (reason) fail(reason)
    setState('closing')
    api
      .end()
      .catch(fail)
      .finally(() => setState('idle'))
  }
  function start() {
    if (call.current || active || !connected || !effort || pending || work) return
    setError('')
    setState('connecting')
    const token = ++sequence.current
    try {
      const voice = new Voice({
        microphone: prefs.current.microphone,
        speaker: prefs.current.speaker,
        signal: (sdp) => api.voice({ model, effort }, sdp, token),
        state: () => {
          if (call.current === voice) {
            setState('live')
            setStarted(Date.now())
          }
        },
        message: (m) => {
          if (m.type === 'error' && m.error?.message) fail(m.error.message)
        },
        failure: (reason) => {
          if (call.current === voice) end(reason)
        },
        meter: (a, b, bands) => {
          if (call.current !== voice) return
          const now = performance.now()
          if (b > 0.019) lastSound.current = now
          setSpeaking(lastSound.current > 0 && now - lastSound.current < 400)
          levels.current = { energy: Math.max(a, b), bands }
        },
      })
      call.current = voice
      voice.start().catch((e) => {
        if (call.current === voice)
          end(e.name === 'NotAllowedError' ? 'Allow microphone access to start voice.' : e)
      })
    } catch (e) {
      setState('idle')
      fail(e)
    }
  }
  useEffect(() => {
    const unbind = api.events((kind, data) => {
      if (data?.token != null && (!call.current || data.token !== sequence.current)) return
      switch (kind) {
        case 'offline':
          setLink('Offline')
          setWork('')
          end()
          fail(data)
          break
        case 'suspend':
          setHandPaused(true)
          end()
          break
        case 'resume':
          setHandPaused(false)
          break
        case 'answer': {
          const v = call.current
          v?.answer(data.value).catch((e) => {
            if (v === call.current) end(e)
          })
          break
        }
        case 'caption':
          caption(data.value)
          break
        case 'ended':
          end(data.value)
          break
        case 'folder':
          setFolder(data)
          break
        case 'reply':
          caption({ role: 'assistant', text: data, done: true })
          break
        case 'work':
          setWork(data)
          break
        case 'warning':
          fail(data)
          break
        case 'image':
          setImages((prev) => [...prev.slice(-5), data])
          setSelected(data)
          setPanel('images')
          break
      }
    })
    setHand()
    connect()
    return () => {
      unbind()
      call.current?.close()
    }
  }, [])
  function mute() {
    if (!call.current) return
    call.current.mute(!muted)
    setMuted(!muted)
  }
  function silence() {
    if (!call.current) return
    call.current.output.muted = !quiet
    setQuiet(!quiet)
  }
  async function submit(text, ref) {
    setError('')
    setPending(true)
    try {
      await api.send({ model, effort }, text, ref)
      if (!active || ref) caption({ role: 'user', text, done: true })
      return true
    } catch (e) {
      fail(e)
      return false
    } finally {
      setPending(false)
    }
  }
  const status =
    state === 'connecting'
      ? 'Connecting'
      : state === 'closing'
        ? 'Ending call'
        : speaking && !quiet
          ? 'Speaking'
          : muted
            ? 'Mic muted'
            : work || (state === 'live' ? 'Listening' : connected ? 'Standing by' : link)
  return {
    models,
    model,
    setModel,
    effort,
    setEffort,
    folder,
    github,
    setFolder,
    link,
    state,
    active,
    connected,
    work,
    error,
    fail,
    setError,
    panel,
    setPanel,
    started,
    history,
    images,
    selected,
    setSelected,
    levels,
    prefs,
    muted,
    quiet,
    connect,
    start,
    end,
    mute,
    silence,
    submit,
    hand,
    handPaused,
    setHand,
    cameraUnavailable: () => setHandEnabled(false),
    status,
    pending,
  }
}
