import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

// A dedicated local worker keeps the synchronous MediaPipe call off the
// display thread. Transfer each video frame once and release it immediately.
let detector
async function open() {
  const files = await FilesetResolver.forVisionTasks(new URL('/wasm', self.location.href).href)
  detector = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('/hand_landmarker.task', self.location.href).href },
    runningMode: 'VIDEO',
    numHands: 1,
    canvas: new OffscreenCanvas(1, 1),
  })
  postMessage({type:'ready'})
}
self.onmessage = ({ data }) => {
  const { frame, now } = data
  try {
    const start = performance.now()
    const { landmarks } = detector.detectForVideo(frame, now)
    postMessage({type:'result', landmarks, duration:performance.now()-start})
  } catch {
    postMessage({type:'error'})
  } finally {
    frame.close()
  }
}
open().catch(()=>postMessage({type:'error'}))
