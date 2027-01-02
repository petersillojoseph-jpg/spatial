// Only one frame can be in flight. A worker has no IPC bridge or camera
// access. Failure to start or process a frame retires that worker and loads
// the original detector once for this camera, without re-opening any stream.
export async function cameraDetector(local, signal, spawn = worker) {
  let service, fallback, reply, timeout
  const complete = data => {
    clearTimeout(timeout)
    reply?.(data)
    reply = null
  }
  const stop = () => {
    service?.terminate()
    service = null
    complete(null)
  }
  const wait = ms => new Promise(resolve => {
    reply = resolve
    timeout = setTimeout(stop, ms)
  })
  const localOnly = async () => {
    stop()
    if (signal.aborted) return
    fallback = await local()
  }
  try {
    service = spawn()
    signal.addEventListener('abort', stop, { once:true })
    service.onmessage = ({ data }) => complete(data)
    service.onerror = e => { e.preventDefault(); stop() }
    service.onmessageerror = stop
    const first = await wait(5000)
    if (first?.type !== 'ready') stop()
  } catch {
    stop()
  }
  if (!service) await localOnly()
  return {
    async detectForVideo(video, now) {
      if (fallback) return fallback.detectForVideo(video, now)
      if (service) {
        let frame
        try {
          frame = new VideoFrame(video)
          const result = wait(1000)
          service.postMessage({type:'sample', frame, now}, [frame])
          const response = await result
          if (response?.type === 'result') return response
        } catch {
          frame?.close()
        }
      }
      // Never replay this stale frame or double-apply a gesture on fallback.
      await localOnly()
      if (signal.aborted) fallback?.close()
      return {landmarks:[]}
    },
    close() {
      signal.removeEventListener('abort', stop)
      stop()
      fallback?.close()
    },
  }
}

function worker() {
  if (!globalThis.VideoFrame || !globalThis.OffscreenCanvas) throw Error('Video worker unavailable')
  return new Worker(new URL('./cameraWorker.js', import.meta.url))
}
