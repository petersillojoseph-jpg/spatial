import { useLayoutEffect, useRef, useState } from 'react'
import { api } from './useCall'

// Keep only a small, in-memory sample of the title bar during a pull.
// The picker can take seconds. Never replay a drag on visibly changed content.
function titleSample(video, [x, y]) {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 8
  const ctx = canvas.getContext('2d')
  ctx.drawImage(video, x * video.videoWidth - 96, y * video.videoHeight - 14, 192, 28, 0, 0, 32, 8)
  return ctx.getImageData(0, 0, 32, 8).data
}

export function useMirror(room, onLive) {
  const active = useRef([])
  const video = useRef(null)
  const busy = useRef(false)
  const [sessions, publishList] = useState([])
  const [problem, setProblem] = useState('')
  const [control, setControl] = useState(null)
  const [flat, setFlat] = useState(false)
  const publish = () => publishList([...active.current])
  const players = () => active.current.filter((s) => s.live).map((s) => s.video)
  const root = sessions[0]
  const pending = sessions.find((s) => !s.live)
  const status = !root
    ? ''
    : root.live
      ? 'Live'
      : !root.waiting
        ? 'Connecting'
        : root.interactive
          ? 'Virtual monitor'
          : 'Choose a source'

  function end(session, reason = '') {
    const list = active.current
    if (!session || !list.includes(session)) return
    const all = session === list[0]
    const closing = all ? list.splice(0) : list.splice(list.indexOf(session), 1)
    for (const item of closing) {
      clearTimeout(item.timeout)
      api.mirrorStop(item.id).catch(() => {})
      item.pc?.close()
      item.track?.stop()
      item.video.onplaying = null
      item.video.srcObject = null
    }
    setControl((previous) => (closing.includes(previous?.session) ? null : previous))
    if (all) {
      session.room.setDesktop(null)
      setFlat(false)
    } else if (session.live) session.room.setScreens(players())
    publish()
    setProblem(reason)
  }

  useLayoutEffect(() => {
    const off = api.events((type, data) => {
      if (type === 'suspend') return end(active.current[0])
      if (type !== 'mirror-ended' && type !== 'mirror-edge') return
      const session = active.current.find((s) => s.id === data.id)
      if (!session) return
      if (type === 'mirror-ended') return end(session, data.reason)
      session.edgeOnly = true
      setControl((previous) => (previous?.session === session ? null : previous))
      publish()
    })
    return () => {
      off()
      end(active.current[0])
    }
  }, [room])

  async function moveWindow(transfer, destination) {
    const { source, uv, sample } = transfer
    const list = active.current
    if (!list.includes(source) || !list.includes(destination) || busy.current) return
    busy.current = true
    try {
      const fresh = titleSample(source.video, uv)
      transfer.sample = null
      const difference = fresh.reduce((sum, v, i) => sum + Math.abs(sample[i] - v), 0) / fresh.length
      if (difference > 12 || source.video.readyState < 2 || document.hidden) {
        setProblem('The source changed. Drag the title bar onto the new screen again.')
        return
      }
      if (!(await api.mirrorTransfer(source.id, destination.id, ...uv)))
        setProblem(
          'The screen is ready. Drag the title bar onto it again or move the app across the display edge.',
        )
    } catch {
      setProblem('Could not move that window. Try dragging its title bar again.')
    } finally {
      busy.current = false
    }
  }

  async function start(interactive = false, transfer = null) {
    if (
      !room ||
      !video.current ||
      busy.current ||
      control ||
      active.current.length >= 4 ||
      active.current.some((s) => !s.live)
    )
      return
    const root = active.current[0]
    if (root && (!interactive || !root.interactive)) return
    const player = root ? document.createElement('video') : video.current
    player.muted = true
    player.playsInline = true
    const session = { id: crypto.randomUUID(), room, video: player, interactive }
    active.current.push(session)
    publish()
    setProblem('')
    const current = () => active.current.includes(session)
    const fail = () => end(session, 'No desktop video. Check the screen picker and try again.')
    try {
      const pc = new RTCPeerConnection({ iceServers: [] })
      session.pc = pc
      const codecs = RTCRtpReceiver.getCapabilities('video').codecs.filter(
        (c) =>
          c.mimeType.toLowerCase() === 'video/h264' &&
          /packetization-mode=1/.test(c.sdpFmtpLine) &&
          /profile-level-id=42e0/i.test(c.sdpFmtpLine),
      )
      if (!codecs.length) return end(session, 'This build needs H.264 playback support.')
      pc.addTransceiver('video', { direction: 'recvonly' }).setCodecPreferences(codecs)
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) fail()
      }
      pc.ontrack = ({ track }) => {
        if (!current() || track.kind !== 'video') return track.stop()
        session.track = track
        track.onended = fail
        const player = session.video
        player.onplaying = async () => {
          if (!current()) return
          player.onplaying = null
          clearTimeout(session.timeout)
          if (interactive) await api.mirrorLive(session.id).catch(() => false)
          if (!current()) return
          session.live = true
          publish()
          if (root) {
            room.setScreens(players(), transfer?.left)
            if (transfer) await moveWindow(transfer, session)
          } else {
            room.setDesktop(player)
            onLive()
          }
        }
        player.srcObject = new MediaStream([track])
        player.play().catch(fail)
      }
      await pc.setLocalDescription(await pc.createOffer())
      if (!current()) return
      const sdp = await api.mirrorStart(session.id, pc.localDescription.sdp, interactive, root?.id)
      if (!current()) return
      session.waiting = true
      publish()
      session.timeout = setTimeout(fail, 120000)
      await pc.setRemoteDescription({ type: 'answer', sdp })
    } catch (error) {
      if (current())
        end(
          session,
          error.message.includes('screen-bridge')
            ? 'Screen Viewer helper missing. Install screen-bridge and try again.'
            : 'Could not connect to Screen Viewer. Please try again.',
        )
    }
  }

  return {
    video,
    status,
    problem,
    flat,
    setFlat,
    start,
    control: control?.result,
    extended: root?.interactive,
    edgeOnly: root?.edgeOnly,
    sessionId: root?.id,
    ids: sessions.filter((s) => s.live).map((s) => s.id),
    controlled: sessions.indexOf(control?.session),
    adding: !!root?.live && !!pending,
    cancelAdd: () => end(pending),
    stop: () => end(active.current[0]),
    close: (index) => end(sessions[index]),
    dismiss: () => setProblem(''),
    pull(hit, left, destination) {
      const source = sessions[hit.index]
      if (!source?.live || source.edgeOnly || control || pending || busy.current) return
      const transfer = { source, uv: hit.uv, left, sample: titleSample(source.video, hit.uv) }
      if (destination !== undefined) {
        if (hit.index !== destination) moveWindow(transfer, sessions[destination])
      } else if (sessions.length < 4) start(true, transfer)
      else setProblem('Four screens are open. Drop on an existing screen or close one first.')
    },
    async toggleControl(hit) {
      const target = hit && sessions[hit.index]
      if (busy.current || pending || !root?.interactive) return
      busy.current = true
      setProblem('')
      try {
        if (control) {
          const returned = await api.mirrorReturn(control.session.id)
          setControl(null)
          if (!returned) {
            setProblem('Move back across the display edge if needed, then click JARVIS to focus it.')
            return
          }
          if (target === control.session) return
        }
        if (!target || !active.current.includes(target)) return
        if (target.edgeOnly) return setProblem('Move across the shared display edge to enter this screen.')
        const result = await api.mirrorPoint(target.id, ...hit.uv, true)
        if (!active.current.includes(target)) return
        if (result) {
          room.focusScreen(hit.index)
          setControl({ session: target, result })
        } else setProblem('Focus JARVIS, then pinch, open your palm and pinch again.')
      } catch {
        if (active.current.length) setProblem('Use the shared display edge to move between screens.')
      } finally {
        busy.current = false
      }
    },
    enter({ index, uv }) {
      const session = sessions[index]
      if (session?.live && !session.edgeOnly && !control && !pending && !busy.current)
        api.mirrorPoint(session.id, ...uv).catch(() => setProblem('Move across the shared edge to enter.'))
    },
  }
}
