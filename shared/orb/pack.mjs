// Keep the original Blood module intact and append a named custom section.
// The host bridge already pins the two public filenames. No extra asset fetch
// is needed, and an older adapter can still use the original callback ABI.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const [input, compiled, destination] = process.argv.slice(2)
const name = 'spatial.orb.buffer.v1'
function uleb(n) {
  const bytes = []
  do {
    bytes.push((n & 127) | (n > 127 ? 128 : 0))
    n >>>= 7
  } while (n)
  return Buffer.from(bytes)
}
function section(bytes) {
  const content = Buffer.concat([uleb(name.length), Buffer.from(name), bytes])
  return Buffer.concat([Buffer.of(0), uleb(content.length), content])
}
const source = readFileSync(input)
const orb = new WebAssembly.Module(source)
const old = WebAssembly.Module.customSections(orb, name)
assert(old.length <= 1)
const end = old.length ? section(Buffer.from(old[0])) : Buffer.alloc(0)
assert(source.subarray(source.length - end.length).equals(end), 'Unexpected WASM suffix')
const helper = readFileSync(compiled)
const batch = new WebAssembly.Module(helper)
for (const i of WebAssembly.Module.imports(batch))
  assert(i.module === 'env' && i.kind === 'function' && ['sin', 'cos'].includes(i.name), i.name)
const packed = Buffer.concat([source.subarray(0, source.length - end.length), section(helper)])
const kernel = new WebAssembly.Module(packed)
const env = new WebAssembly.Instance(batch, {env: Math}).exports
const { draw_orb } = new WebAssembly.Instance(kernel, {env}).exports
env.beginFrame(2 / 800, -2 / 458)
draw_orb(0, 0, 1)
assert(env.endFrame() > 0, 'Empty Blood frame')
writeFileSync(destination, packed)
