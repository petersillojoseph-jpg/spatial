// A saved camera is always opened by exact device ID. An empty list means
// "system default". Invalid preferences never fall back to another device.
export const maxCameras = 3
export const defaultCamera = Object.freeze({ id: '', mirrored: true })

export function readCameras(text) {
  if (text == null) return []
  try {
    const list = JSON.parse(text)
    if (!Array.isArray(list) || list.length > maxCameras ||
        list.some(d => !d || typeof d.id !== 'string' || !d.id.trim() || d.id.length > 512 ||
          typeof d.mirrored !== 'boolean') ||
        new Set(list.map(d => d.id)).size !== list.length) return null
    return list.map(({id, mirrored}) => ({id, mirrored}))
  } catch {
    return null
  }
}

export function captureOptions(id) {
  return {
    audio: false,
    video: {
      width: 480, height: 360, frameRate: { ideal: 30 },
      ...(id ? { deviceId: { exact: id } } : {}),
    },
  }
}

// Run at most one detector per sample. During a gesture, standby streams
// remain live but cost no inference. Search all ready cameras on a shared
// budget while idle. A slow or missing camera never holds up the others.
export class CameraFocus {
  owner = null
  seen = -Infinity
  next = -Infinity
  queued = new Map()
  guarded = false

  constructor(previous = null) {
    this.previous = previous
  }

  clear() {
    this.owner = null
    this.next = -Infinity
    this.queued.clear()
  }

  // The owner object is unique for each open stream. Reconnecting even
  // the same camera requires a neutral point before another action.
  accept(source, time) {
    if (this.owner !== source) {
      this.guarded ||= this.previous !== null && this.previous !== source.token
      this.previous = source.token
      this.owner = source
      this.queued.clear()
      this.next = time + 1000 / 30
    }
    this.seen = time
  }

  ready(kind, dwell, stable) {
    if (kind === 'Point' && stable && dwell >= 160) this.guarded = false
    return !this.guarded
  }

  offer(source, time) {
    const interval = 1000 / (this.owner === null ? 18 : 30)
    // Map retains insertion order when newer frames replace an unprocessed
    // one. Rotate idle cameras fairly even when their frame rates differ.
    if (this.owner === null) this.queued.set(source, time)
    else if (this.owner !== source) return null
    if (time < this.next - 4) return null
    this.next = Math.max(time, this.next) + interval
    if (this.owner !== null) return source
    for (const [slot, timestamp] of this.queued) {
      this.queued.delete(slot)
      if (time - timestamp < 150) return slot
    }
    return null
  }
}
