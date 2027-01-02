const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const wasm = new WebAssembly.Instance(new WebAssembly.Module(
  fs.readFileSync(path.join(__dirname, '../src/changes.wasm'))
)).exports

const lines = s => s === '' ? [] : s.replaceAll('\r\n','\n').split('\n')
function check(rows, a, b) {
  const left = lines(a), right = lines(b)
  let i = 0, j = 0
  for (const {type,text,oldLine,newLine} of rows) {
    assert.ok(['same','add','remove'].includes(type))
    if (type !== 'add') assert.equal(text,left[i])
    if (type !== 'remove') assert.equal(text,right[j])
    assert.equal(oldLine,type === 'add' ? null : ++i)
    assert.equal(newLine,type === 'remove' ? null : ++j)
  }
  assert.equal(i,left.length)
  assert.equal(j,right.length)
}
test('Wasm rows reproduce both sides and line numbers with mixed endings and repeated lines', async () => {
  const {compareText} = await import('../src/buildDiff.mjs')
  const samples = ['', '\n', 'α\r\n\nβ', 'a\na', 'a\n', '🌌\nα\n\n', 'x\na\na\ny', 'a\nb\na']
  for (const a of samples) for (const b of samples) check(compareText(a,b,wasm), a,b)
  const rows=compareText('x\na\nb\na\ny','q\na\nb\na\nz',wasm)
  assert.deepEqual(rows.filter(r=>r.type==='same').map(r=>r.text),['a','b','a'])
})
test('Missing Wasm and over-budget rewrites preserve every line', async () => {
  const {compareText} = await import('../src/buildDiff.mjs')
  for (const n of [128,129,wasm.capacity(),wasm.capacity()+1]) {
    const a = 'a\n'.repeat(n) + 'same\nend'
    const b = 'b\n'.repeat(n) + 'same\nend'
    for (const engine of [wasm,null]) check(compareText(a,b,engine),a,b)
  }
})
test('Randomized edits agree with the reference minimal edit distance', async () => {
  const {compareText} = await import('../src/buildDiff.mjs')
  let seed=42
  function next(n) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return (seed>>>10)%n
  }
  const file = () => Array.from({length:next(42)},()=>String(next(7))).join('\n')
  for(let sample=0;sample<400;sample++){
    const a=file(), b=file(), left=lines(a), right=lines(b)
    let prev=Array.from({length:right.length+1},(_,i)=>i)
    for(let i=1;i<=left.length;i++){
      const row=[i]
      for(let j=1;j<=right.length;j++)
        row[j]=left[i-1]===right[j-1]?prev[j-1]:1+Math.min(row[j-1],prev[j])
      prev=row
    }
    const rows=compareText(a,b,wasm)
    check(rows,a,b)
    assert.equal(rows.filter(r=>r.type!=='same').length,prev.at(-1))
  }
})
