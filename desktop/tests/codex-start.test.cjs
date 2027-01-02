const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const Codex = require('../electron/codex')

test('a missing local CLI and an early exit give actionable offline status', async t => {
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'codex-offline-'))
  const original=process.env.JARVIS_CODEX
  t.after(()=>{
    if (original===undefined) delete process.env.JARVIS_CODEX
    else process.env.JARVIS_CODEX=original
    fs.rmSync(cwd,{recursive:true,force:true})
  })
  for(const [name,message] of [['absent',/Install Codex CLI/],['stopped',/Codex CLI stopped/]]) {
    const file=path.join(cwd,name)
    if(name==='stopped') fs.writeFileSync(file,'#!/bin/sh\nexit 1\n',{mode:0o700})
    process.env.JARVIS_CODEX=file
    const client=new Codex(cwd)
    const notices=[]
    client.on('disconnect',reason=>notices.push(reason))
    await assert.rejects(client.init(),message)
    assert.equal(client.calls.size,0)
    assert.equal(notices.length,1)
    assert.match(notices[0],message)
    assert.doesNotMatch(notices[0],/EPIPE|ENOENT|codex-offline-/)
  }
})
