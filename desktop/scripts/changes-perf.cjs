// Reference implementation for this benchmark only. Both paths produce the
// same complete row objects. The reference stores the full LCS table.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')

function reference(before, after) {
  const a=before.split('\n'), b=after.split('\n')
  const n=a.length, m=b.length, stride=m+1
  const table = new Uint16Array((n+1)*stride)
  for(let i=n-1;i>=0;i--){
    for(let j=m-1;j>=0;j--){
      const at=i*stride+j
      table[at]=a[i]===b[j] ? 1+table[at+stride+1] : Math.max(table[at+stride],table[at+1])
    }
  }
  let i=0,j=0
  const rows=[]
  while(i<n || j<m){
    const at=i*stride+j
    if(i<n && j<m && a[i]===b[j]) rows.push({type:'same',text:a[i],oldLine:++i,newLine:++j})
    else if(j===m || (i<n && table[at+stride]>=table[at+1]))
      rows.push({type:'remove',text:a[i],oldLine:++i,newLine:null})
    else rows.push({type:'add',text:b[j],oldLine:null,newLine:++j})
  }
  return rows
}

async function main() {
  const {compareText} = await import('../src/buildDiff.mjs')
  const bytes=fs.readFileSync(path.join(__dirname,'../src/changes.wasm'))
  const wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
  const size=1800, substitutions=20, warmups=10, pairs=60
  const original=Array.from({length:size},(_,i)=>'const step'+i+' = '+i)
  const modified=original.slice()
  for(let i=0;i<substitutions;i++) modified[Math.round(i*(size-1)/(substitutions-1))]+=' + 2'
  const before=original.join('\n'), after=modified.join('\n')
  const fns=[()=>reference(before,after),()=>compareText(before,after,wasm)]
  assert.deepEqual(fns[0](),fns[1]())
  const timings=[[],[]]
  for(let i=-warmups;i<pairs;i++){
    for(const k of i%2?[1,0]:[0,1]){
      const start=performance.now(), rows=fns[k](), t=performance.now()-start
      assert.equal(rows.length,size+substitutions)
      if(i>=0) timings[k].push(Number(t.toFixed(4)))
    }
  }
  function stats(samples) {
    const sorted=[...samples].sort((a,b)=>a-b)
    return {medianMs:(sorted[pairs/2-1]+sorted[pairs/2])/2,p95Ms:sorted[Math.ceil(.95*pairs)-1],samples}
  }
  const [jsLcs,rustWasmMyers]=timings.map(stats)
  console.log(JSON.stringify({
    method:'Alternating order, warm in-process line splitting through row allocation, identical result asserted. New feature compared to a reference algorithm. Omits module load, file I/O, rendering and Codex.',
    node:process.version,cpu:os.cpus()[0].model,platform:process.platform,arch:process.arch,
    size,substitutions,warmups,pairs,moduleBytes:bytes.length,jsLcs,rustWasmMyers
  },null,2))
}
main().catch(e=>{console.error(e);process.exitCode=1})
