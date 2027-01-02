// The Wasm module is lazy, local and shared across refreshes. Repeated lines
// use exact Map identity, so no hash collision can conceal a changed line.
let pending
const split = text => text === '' ? [] : text.replaceAll('\r\n', '\n').split('\n')
async function load() {
  const url = new URL('./changes.wasm', import.meta.url)
  const bytes = await fetch(url).then(response => response.arrayBuffer())
  return (await WebAssembly.instantiate(bytes)).instance.exports
}

export function compareText(before, after, wasm) {
  const left = split(before), right = split(after)
  let prefix = 0, n = left.length, m = right.length
  while (prefix < n && prefix < m && left[prefix] === right[prefix]) prefix++
  while (prefix < n && prefix < m && left[n-1] === right[m-1]) { n--; m-- }
  const rows = []
  let i = 0, j = 0
  const equal = () => rows.push({type:'same', text:left[i], oldLine:++i, newLine:++j})
  const add = () => rows.push({type:'add', text:right[j], oldLine:null, newLine:++j})
  const remove = () => rows.push({type:'remove', text:left[i], oldLine:++i, newLine:null})
  while (i < prefix) equal()
  if (wasm && n > i && m > j && Math.max(n-i, m-j) <= wasm.capacity()) {
    const ids = new Map()
    const data = new Uint32Array(wasm.memory.buffer, wasm.input(), n-i+m-j)
    let at = 0
    const intern = line => {
      if (!ids.has(line)) ids.set(line, ids.size + 1)
      data[at++] = ids.get(line)
    }
    for (let k=i; k<n; k++) intern(left[k])
    for (let k=j; k<m; k++) intern(right[k])
    const count = wasm.compare(n-i, m-j)
    if (count >= 0) {
      for (const op of new Uint8Array(wasm.memory.buffer, wasm.steps(), count)) {
        if (op === 0) equal()
        else if (op === 1) add()
        else remove()
      }
    }
  }
  // Oversized rewrites and unavailable WebAssembly show a single exact
  // replacement. Never drop rows or run quadratic work on the UI thread.
  while (i < n) remove()
  while (j < m) add()
  while (i < left.length) equal()
  return rows
}
export async function diffLines(before, after) {
  pending ??= load().catch(() => null)
  return compareText(before,after,await pending)
}
