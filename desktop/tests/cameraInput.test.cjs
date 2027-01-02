const { test } = require('node:test')
const assert = require('node:assert/strict')
const { setImmediate: step } = require('node:timers/promises')
const a = {id:'a',mirrored:true}, b = {id:'b',mirrored:false}, c = {id:'c',mirrored:true}
const input = import('../src/cameraInput.mjs')

test('camera preferences strip labels, reject malformed sources and never request audio', async () => {
  const { readCameras, captureOptions } = await input
  assert.deepEqual(readCameras(undefined), [])
  assert.deepEqual(readCameras(JSON.stringify([{...a,label:'Local camera'}, b,c])), [a,b,c])
  assert.equal(readCameras('{'), null)
  for (const invalid of [null, 4, {}, [a,a], [a,b,c,{...c,id:'d'}], [{id:'x'}], [{...a,id:''}]])
    assert.equal(readCameras(JSON.stringify(invalid)),null)
  assert.equal(captureOptions('').audio, false)
  assert.equal(captureOptions('').video.deviceId, undefined)
  assert.deepEqual(captureOptions('b').video.deviceId, {exact:'b'})
  assert.equal(captureOptions('b').audio, false)
})

test('idle search has a shared budget even with three simultaneous high-rate feeds', async () => {
  const {CameraFocus} = await input
  for (const rates of [[60,60,60],[30,15,60],[30],[10,10,10]]) {
    const samples = rates.map(()=>0)
    const focus = new CameraFocus()
    const sources=rates.map(()=>({token:Symbol()}))
    for (let n=0;n<600;n++) {
      for (const [index,rate] of rates.entries()) {
        if (n % (60/rate)) continue
        const chosen = focus.offer(sources[index],n*1000/60)
        if (chosen) samples[sources.indexOf(chosen)]++
      }
    }
    assert.ok(samples.reduce((sum,n)=>sum+n,0)<=180)
    for (const count of samples) assert.ok(count>=25,'every device must be sampled')
  }
})

test('only the current owner runs inference until loss, a new owner must point to re-arm', async () => {
  const {CameraFocus}=await input
  const f = new CameraFocus()
  const owner={token:Symbol()}, standby={token:Symbol()}
  f.accept(owner,0)
  let calls=0
  for(let n=1;n<=600;n++) {
    const now=n*1000/60
    assert.equal(f.offer(standby,now),null)
    if(f.offer(owner,now)) {
      f.accept(owner,now)
      calls++
    }
  }
  assert.equal(calls,300)
  f.clear()
  f.accept(standby,10500)
  for(const kind of ['Pinch','Open palm','Fist']) assert.equal(f.ready(kind,800,true), false)
  assert.equal(f.ready('Point',500,false),false)
  assert.equal(f.ready('Point',100,true),false)
  assert.equal(f.ready('Point',200,true),true)
  assert.equal(f.ready('Pinch',100,true),true)
  f.clear()
  f.accept(standby,12000)
  assert.equal(f.ready('Pinch',100,true),true)
  f.clear()
  standby.token=Symbol()
  f.accept(standby,13000)
  assert.equal(f.ready('Pinch',100,true),false)
})

test('a held pose must not trigger again after suspend, reconnect or another missed frame',async()=>{
  const {CameraFocus}=await input
  const first={token:Symbol()}, next={token:Symbol()}
  const f = new CameraFocus(first.token)
  f.accept(next,0)
  assert.equal(f.ready('Open palm',600,true),false)
  f.clear()
  f.accept(next,900)
  assert.equal(f.ready('Open palm',600,true),false)
  assert.equal(f.ready('Point',200,true),true)
  assert.equal(f.ready('Open palm',600,true),true)
})

async function fixture({ acquire, model }={}) {
  const {CameraStreams} = await import('../src/cameraStreams.mjs')
  const captures=[], models=[], releases=[], errors=[]
  const devices = new EventTarget()
  const context={captures,models,releases,errors,devices}
  devices.getUserMedia = async options=>{
    const id=options.video.deviceId?.exact || ''
    const track={stops:0,stop(){this.stops++},getSettings:()=>({deviceId:id})}
    const stream={getTracks:()=>[track],getVideoTracks:()=>[track]}
    captures.push({id,track,options})
    await acquire?.(id,track)
    return stream
  }
  const video=()=>({
    play(){return Promise.resolve()}, requestVideoFrameCallback(){return 1},cancelVideoFrameCallback(){},
  })
  const detector=async()=>{
    const instance={closed:0,close(){this.closed++}}
    models.push(instance)
    await model?.()
    return instance
  }
  context.pool=new CameraStreams({
    frame(){},release:slot=>releases.push(slot.id),
    change:states=>context.states=states, fail:message=>errors.push(message),
  },devices,video,detector)
  return context
}

test('streams reconcile by ID and changing mirror never reopens a device',async()=>{
  const {pool,captures,models,releases}=await fixture()
  pool.select([a,b])
  await step()
  const original=pool.slots.get('b')
  pool.select([b,c])
  await step()
  assert.equal(pool.slots.get('b'),original)
  assert.equal(captures[0].track.stops,1)
  assert.equal(captures[1].track.stops,0)
  const before=original.token
  pool.select([{...b,mirrored:true},c])
  assert.notEqual(before,original.token)
  assert.equal(original.mirrored,true)
  assert.deepEqual(releases,['a','b'])
  assert.deepEqual(captures.map(x=>x.id),['a','b','c'])
  pool.dispose()
  for(const record of captures) assert.equal(record.track.stops,1)
  for(const model of models) assert.equal(model.closed,1)
})

test('lock or disable while camera acquisition is pending stops the late stream',async()=>{
  const ready=Promise.withResolvers()
  const {pool,captures,models}=await fixture({acquire:()=>ready.promise})
  pool.select([a])
  pool.dispose()
  ready.resolve()
  await step()
  assert.equal(captures[0].track.stops,1)
  assert.equal(models.length,0)
})

test('disposing a pending detector stops its stream and closes only the late detector',async()=>{
  const ready=Promise.withResolvers()
  const {pool,captures,models}=await fixture({model:()=>ready.promise})
  pool.select([a,b])
  await step()
  assert.equal(models.length,1)
  pool.dispose()
  for (const capture of captures) assert.equal(capture.track.stops,1)
  ready.resolve()
  await step()
  assert.equal(models.length,1)
  assert.equal(models[0].closed,1)
})

test('loss releases a gesture and only the lost camera can be reopened',async()=>{
  const f=await fixture()
  f.pool.select([a,b])
  await step()
  const second=f.captures[1].track
  second.onmute()
  assert.equal(f.states[1].state,'Paused')
  second.onunmute()
  assert.equal(f.states[1].state,'Live')
  second.onended()
  assert.equal(second.stops,1)
  assert.deepEqual(f.states.map(s=>s.state),['Live','Missing'])
  assert.deepEqual(f.releases,['b','b'])
  f.pool.retry()
  await step()
  assert.deepEqual(f.captures.map(x=>x.id),['a','b','b'])
  assert.equal(f.captures[0].track.stops,0)
  assert.deepEqual(f.states.map(s=>s.state),['Live','Live'])
  f.pool.dispose()
})

test('a denied camera is isolated and automatic recovery does not re-request access',async()=>{
  const f=await fixture({ acquire:id=>{
    if(id==='a') throw new DOMException('permission','NotAllowedError')
  }})
  f.pool.select([a,b])
  await step()
  assert.deepEqual(f.states.map(s=>s.state),['Denied','Live'])
  f.pool.retry()
  await step()
  assert.equal(f.captures.length,2)
  assert.deepEqual(f.errors,[])
  f.pool.select([a])
  assert.equal(f.errors.length,1)
  assert.match(f.errors[0],/Camera access denied/)
  f.pool.dispose()
})

test('a mismatched device ID is rejected without silently using the system default',async()=>{
  const f=await fixture({acquire:(_,track)=>{track.getSettings=()=>({deviceId:'unselected'})}})
  f.pool.select([a])
  await step()
  assert.equal(f.captures[0].track.stops,1)
  assert.equal(f.states[0].state,'Missing')
  assert.equal(f.models.length,0)
  f.pool.dispose()
})

function workerFixture(t) {
  const original = globalThis.VideoFrame
  t.after(() => {
    if (original) globalThis.VideoFrame=original
    else delete globalThis.VideoFrame
  })
  const transfers=[]
  globalThis.VideoFrame=class {
    constructor(video) { this.video=video }
    close() { this.closed=true }
  }
  const fallback = {
    runs:0, closes:0, opens:0,
    detectForVideo() { this.runs++; return {landmarks:[]} },
    close() { this.closes++ },
  }
  const local=async()=>{fallback.opens++; return fallback}
  const service = {
    exits:0, terminate(){ this.exits++ },
    notify(type) { this.onmessage({data:{type,landmarks:[]}}) },
    postMessage(message,list) {
      assert.equal(message.type,'sample')
      assert.deepEqual(list,[message.frame])
      transfers.push(message)
    },
  }
  const controller=new AbortController()
  return {service, fallback, transfers, local, controller}
}

test('an in-flight worker frame is discarded on shutdown without restarting detection',async t=>{
  const {cameraDetector}=await import('../src/cameraDetector.mjs')
  const {controller,service,local,fallback,transfers}=workerFixture(t)
  const ready=cameraDetector(local,controller.signal,()=>service)
  service.notify('ready')
  const detector=await ready
  const result=detector.detectForVideo('camera',140)
  assert.equal(transfers.length,1)
  assert.equal(transfers[0].now,140)
  controller.abort()
  detector.close()
  assert.deepEqual(await result,{landmarks:[]})
  assert.equal(service.exits,1)
  assert.equal(fallback.opens,0)
})

test('failed worker load falls back once and an aborted startup never opens a fallback',async t=>{
  const {cameraDetector}=await import('../src/cameraDetector.mjs')
  for(const failure of ['constructor','worker','abort']) {
    const {controller,service,local,fallback}=workerFixture(t)
    const ready=cameraDetector(local,controller.signal,()=>{
      if(failure==='constructor') throw Error('Unavailable')
      return service
    })
    if(failure==='worker') service.notify('error')
    if(failure==='abort') controller.abort()
    const detector=await ready
    assert.equal(fallback.opens,failure==='abort'?0:1)
    detector.close()
    assert.equal(service.exits,failure==='constructor'?0:1)
    assert.equal(fallback.closes,fallback.opens)
  }
})

test('worker detection failure never replays the frame on the fallback detector',async t=>{
  const {cameraDetector}=await import('../src/cameraDetector.mjs')
  const {controller,service,local,fallback}=workerFixture(t)
  const ready=cameraDetector(local,controller.signal,()=>service)
  service.notify('ready')
  const detector=await ready
  const first=detector.detectForVideo('camera',20)
  service.notify('error')
  assert.deepEqual(await first,{landmarks:[]})
  assert.equal(fallback.opens,1)
  assert.equal(fallback.runs,0)
  assert.equal(service.exits,1)
  await detector.detectForVideo('camera',40)
  assert.equal(fallback.runs,1)
  detector.close()
  assert.equal(fallback.closes,1)
})
