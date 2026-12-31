// openWakeWord v0.5.1 ONNX inputs. Single-threaded inference, no remote resources.
import { env, InferenceSession, Tensor } from './wake-v1/ort.wasm.min.mjs'
env.wasm.numThreads = 1
env.wasm.wasmPaths = new URL('./wake-v1/', import.meta.url).href
env.logLevel = 'error'

async function model(name, dims) {
  const res = await fetch('./wake-v1/' + name + '.onnx')
  if (!res.ok) throw Error('Missing model')
  const session = await InferenceSession.create(await res.arrayBuffer(), { executionProviders: ['wasm'] })
  return async (data) => {
    const result = await session.run({ [session.inputNames[0]]: new Tensor('float32', data, dims) })
    return result[session.outputNames[0]].data
  }
}

async function listen() {
  const mel = await model('melspectrogram', [1, 1760])
  const embed = await model('embedding_model', [1, 76, 32, 1])
  const classify = await model('hey_jarvis_v0.1', [1, 16, 96])
  const pcm = new Float32Array(1760)
  const bands = new Float32Array(76 * 32).fill(1)
  const features = new Float32Array(16 * 96)
  let frames = 0
  self.onmessage = async ({ data }) => {
    try {
      // 80 ms of PCM16 amplitude with 30 ms overlap yields eight new spectral frames.
      pcm.copyWithin(0, 1280)
      pcm.set(data, 480)
      const spectrum = await mel(pcm)
      bands.copyWithin(0, 256)
      for (let i = 0; i < 256; i++) bands[bands.length - 256 + i] = spectrum[i] / 10 + 2
      features.copyWithin(0, 96)
      features.set(await embed(bands), features.length - 96)
      const [score] = await classify(features)
      self.postMessage(++frames >= 16 ? score : 0)
    } catch {
      self.postMessage('failed')
    }
  }
  self.postMessage('ready')
}
listen().catch(() => self.postMessage('failed'))
