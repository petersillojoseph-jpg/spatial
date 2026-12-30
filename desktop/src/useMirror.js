import { useLayoutEffect, useRef, useState } from 'react'
import { api } from './useCall'

// No microphone, data channel, remote input or outgoing tracks. This peer is
// independent of Codex voice and is released even when the picker is cancelled.
export function useMirror(room, onLive) {
  const active = useRef(null)
  const video = useRef(null)
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState('')
  const [extended, extend] = useState(false)
  const [edgeOnly, setEdgeOnly] = useState(false)
  const [control, setControl] = useState('')
  const [flat, setFlat] = useState(false)

  function end(session, reason = '') {
    if (!session || session !== active.current) return
    active.current = null
    clearTimeout(session.timeout)
    api.mirrorStop(session.id).catch(() => {})
    session.pc?.close()
    session.track?.stop()
    session.video.onplaying = null
    session.video.srcObject = null
    session.room.setDesktop(null)
    setStatus('')
    setProblem(reason)
    setFlat(false)
    extend(false)
    setEdgeOnly(false)
    setControl('')
  }
  // Detach the texture while the iframe is still mounted on Exit 3D.
  useLayoutEffect(() => {
    const off = api.events((type, data) => {
      const session = active.current
      if (!session) return
      if (type === 'mirror-edge' && session.id === data.id) {
        setEdgeOnly(true)
        setControl('')
      }
      if (type === 'suspend') end(session)
      if (type === 'mirror-ended' && data.id === session.id) end(session, data.reason)
    })
    return () => {
      off()
      end(active.current)
    }
  }, [room])

  async function start(interactive = false) {
    if (!room || !video.current || active.current) return
    const session = { id: crypto.randomUUID(), room, video: video.current }
    active.current = session
    extend(interactive)
    setProblem('')
    setStatus('Connecting')
    const current = () => active.current === session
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
        player.onplaying = () => {
          if (!current()) return
          player.onplaying = null
          clearTimeout(session.timeout)
          room.setDesktop(player)
          onLive()
          setStatus('Live')
        }
        player.srcObject = new MediaStream([track])
        player.play().catch(fail)
      }
      await pc.setLocalDescription(await pc.createOffer())
      if (!current()) return
      const sdp = await api.mirrorStart(session.id, pc.localDescription.sdp, interactive)
      if (!current()) return
      setStatus(interactive ? 'Virtual monitor' : 'Choose a source')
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
    extended,
    edgeOnly,
    control,
    sessionId: active.current?.id,
    async toggleControl(uv) {
      const session = active.current
      if (!session || status !== 'Live' || !extended || edgeOnly || session.busy) return
      session.busy = true
      setProblem('')
      try {
        if (control) {
          const returned = await api.mirrorReturn(session.id)
          if (session !== active.current) return
          setControl('')
          if (!returned)
            setProblem(
              'Move the mouse back across the display edge if needed, then click JARVIS to focus it.',
            )
        } else if (uv) {
          const result = await api.mirrorPoint(session.id, ...uv, true)
          if (session !== active.current) return
          if (result) setControl(result)
          else setProblem('Focus JARVIS and double-pinch the live desktop again.')
        }
      } catch {
        if (session === active.current) setProblem('Use the shared display edge to move between screens.')
      } finally {
        session.busy = false
      }
    },
    enter(x, y) {
      if (extended && status === 'Live' && active.current && !edgeOnly) {
        const session = active.current
        api.mirrorPoint(session.id, x, y).catch(() => {
          if (session === active.current) setEdgeOnly(true)
        })
      }
    },
    status,
    problem,
    flat,
    setFlat,
    start,
    stop: () => end(active.current),
    dismiss: () => setProblem(''),
  }
}
