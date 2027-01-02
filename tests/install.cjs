const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {Workspace}=require('../launcher/host.cjs')
const {FirstRun,nextLogin}=require('../launcher/install.cjs')

async function fixture(t, kind='gnome') {
  const config=await fs.mkdtemp(path.join(os.tmpdir(),'wired-onboarding-'))
  t.after(()=>fs.rm(config,{recursive:true,force:true}))
  const f={config, executable:path.join(config,'Wired Workspace/.runtime/Workspace'),
    info:{phase:'offer',terminal:'ptyxis'},windows:[],calls:[],opens:0,clock:100}
  const run=async (file,args)=>{
    assert.equal(file,'/usr/bin/python3')
    assert.equal(args[3],path.join(config,'glasses/first_run.py'))
    assert.equal(args[5],kind)
    f.calls.push(args[4])
    const response=args[4]==='finish'?f.finish:f.info
    return {ok:true,text:JSON.stringify({message:'',...response})}
  }
  f.file=path.join(config,'autostart/wired-workspace-finish.desktop')
  f.desk=new Workspace({directory:path.join(config,'prefs'),root:config,kind,run})
  f.first=new FirstRun(f.desk,{config,executable:f.executable,open:async(...args)=>f.windows.push(args),
    now:()=>f.clock,breezy:async()=>{f.opens++}})
  return f
}

for (const kind of ['gnome','kde']) test(kind+' first launch through terminal, login, activation and automatic workspace',async t=>{
  const f=await fixture(t,kind)
  const {desk,first}=f
  assert.equal((await first.init()).state,'install')
  assert.equal(f.windows.length,0)
  assert.equal((await first.launch()).state,'installing')
  assert.equal((await first.launch()).state,'installing')
  assert.equal(f.windows.length,1)
  const [terminal,args]=f.windows[0]
  assert.equal(terminal,'/usr/bin/ptyxis')
  assert.deepEqual(args.slice(0,9),['--new-window','--','/usr/bin/python3','-E','-s','-B',path.join(f.config,'glasses/first_run.py'),'install',kind])
  assert.equal((await first.refresh()).state,'installing')
  f.info={phase:'running',step:3,message:'Checking the XR driver libraries…'}
  assert.equal((await first.refresh()).data.step,3)
  f.info={phase:'login'}
  assert.equal((await first.refresh()).state,'relogin')
  assert.match(await fs.readFile(f.file,'utf8'),/Workspace" --finish-setup/)
  assert.equal(first.watching,false)
  f.info={phase:'finish'}
  f.finish={phase:'retry'}
  assert.equal((await first.init()).state,'activation')
  f.finish={phase:'complete'}
  desk.start=async()=>desk.change('waiting')
  assert.equal((await first.init()).state,'waiting')
  assert.equal(f.opens,1)
  await assert.rejects(fs.stat(f.file),{code:'ENOENT'})
  assert.equal(JSON.parse(await fs.readFile(desk.file))[kind].resume,true)
})

test('delayed login service retries automatically, with a fixed deadline',async t=>{
  const f=await fixture(t)
  f.info={phase:'finish'}
  f.finish={phase:'retry',starting:true}
  assert.equal((await f.first.init()).state,'installing')
  assert.equal(f.first.awaitingService,true)
  f.clock+=12000
  assert.equal((await f.first.refresh()).state,'installing')
  f.clock+=13000
  assert.equal((await f.first.refresh()).state,'activation')
  assert.equal(f.first.awaitingService,false)
  assert.equal(f.windows.length,0)
  assert.equal((await f.first.init()).state,'installing')
  f.finish={phase:'complete'}
  f.desk.start=async()=>f.desk.change('waiting')
  assert.equal((await f.first.refresh()).state,'waiting')
  assert.equal(f.first.awaitingService,false)
  assert.equal(f.opens,1)
})
test('no command from unexpected desktop or terminal choices',async t=>{
  const f=await fixture(t)
  f.info.terminal='ptyxis; command'
  await f.first.init()
  assert.equal((await f.first.launch()).state,'manual')
  assert.equal(f.windows.length,0)
  const other=await fixture(t,'other')
  assert.equal((await other.first.init()).state,'unsupported')
  assert.deepEqual(other.calls,[])
})
test('setup rechecks the host and never launches if the preflight changed',async t=>{
  const f=await fixture(t)
  await f.first.init()
  f.info={phase:'manual',message:'A driver appeared'}
  assert.equal((await f.first.launch()).state,'manual')
  assert.equal(f.windows.length,0)
})
test('a terminal that never starts returns a retry instead of waiting indefinitely',async t=>{
  const f=await fixture(t)
  await f.first.init()
  await f.first.launch()
  f.clock+=20000
  assert.equal((await f.first.refresh()).data.retry,true)
  assert.equal(f.first.watching,false)
})
test('preserve foreign autostart files and refuse ambiguous entry paths',async t=>{
  const f=await fixture(t)
  assert.equal(await nextLogin(f.config,f.executable+'%',true),false)
  await fs.mkdir(path.dirname(f.file))
  await fs.writeFile(f.file,'unrelated')
  for (const flag of [true,false]) assert.equal(await nextLogin(f.config,f.executable,flag),false)
  assert.equal(await fs.readFile(f.file,'utf8'),'unrelated')
})
