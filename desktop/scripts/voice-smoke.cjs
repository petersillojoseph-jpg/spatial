const {app,BrowserWindow,ipcMain}=require('electron')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {execFileSync}=require('node:child_process')
const Codex=require('../electron/codex')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-voice-'))
const c=new Codex(root)
let id,w,done=false
async function finish(ok){
 if(done)return
 done=true
 if(id)await c.rpc('thread/realtime/stop',{threadId:id},2000).catch(()=>{})
 c.close()
 fs.rmSync(root,{recursive:true,force:true})
 app.exit(ok?0:1)
}
app.whenReady().then(async()=>{
 const sample=execFileSync('espeak-ng',['--stdout','-s','145','Hello. Please say hello back. Just one word.'])
 w=new BrowserWindow({show:false,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false}})
 w.webContents.setAudioMuted(true)
 w.webContents.on('console-message',d=>{
   if(d.message.startsWith('offer:'))return void c.rpc('thread/realtime/start',{threadId:id,outputModality:'audio',version:process.env.VERSION||'v3',transport:{type:'webrtc',sdp:JSON.parse(d.message.slice(6))}}).catch(e=>{console.error(e);finish(false)})
   console.log(d.message.slice(0,180))
   if(d.message.startsWith('PASS'))setTimeout(()=>finish(true),900)
 })
 c.on('request',m=>c.send({id:m.id,error:{code:-32601,message:'Not available in test'}}))
 c.on('event',({method,params})=>{
  if(method==='thread/realtime/sdp') w.webContents.executeJavaScript('v.answer('+JSON.stringify(params.sdp)+')')
  else if(method.startsWith('thread/realtime/')) {
    console.log(method,params.message||params.reason||params.version||params.text||params.item?.type||'')
    if(method.endsWith('/error'))finish(false)
  }
 })
 console.log('initialize');await c.init()
 const t=await c.rpc('thread/start',{model:'gpt-6.1-terra',cwd:root,sandbox:'read-only',approvalPolicy:'on-request',ephemeral:true,config:{model_reasoning_effort:'low'}})
 console.log('thread');id=t.thread.id
 await w.loadURL('about:blank')
 const source=fs.readFileSync(path.join(__dirname,'../src/voice.mjs'),'utf8').replace('export class','class')
 await w.webContents.executeJavaScript(`(async()=>{
 ${source}
 let input, sent=false, heard=false, played=false
 window.v=new Voice({
   signal:s=>console.log('offer:'+JSON.stringify(s)),
   state:s=>{console.log(s);if(!played){played=true;setTimeout(()=>{input.start();sent=true},1200)}},
   message:m=>console.log('rtc '+m.type),
   failure:console.error,
   meter:(a,b)=>{if(sent&&b>0.02&&!heard){heard=true;console.log('PASS audio level '+b)}},
   capture:async ctx=>{
    const dest=ctx.createMediaStreamDestination()
    input=ctx.createBufferSource()
    input.buffer=await ctx.decodeAudioData(Uint8Array.from(atob('${sample.toString('base64')}'),c=>c.charCodeAt(0)).buffer)
    input.connect(dest)
    return dest.stream
   }
 })
 console.log('starting');await v.start()
 })()`,true)
}).catch(e=>{console.error(e.message.slice(0,200));finish(false)})
setTimeout(()=>finish(false),40000)
