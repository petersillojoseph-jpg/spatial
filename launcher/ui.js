'use strict'
const bridge = window.workspace
const id = key => document.getElementById(key)
const fields = ['screens','placement']
const body = document.body
let session, busy = false, noticeTimer, action, confirm
const press = (key,fn) => { id(key).onclick = fn }
function clock() {
  const now=new Date()
  document.querySelector('time').textContent=now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  id('day').textContent=now.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'})
  setTimeout(clock,60010-now.getSeconds()*1000-now.getMilliseconds())
}
function options(pref) {
  body.dataset.place=pref.placement
  body.dataset.size=pref.margin
  body.dataset.count=pref.screens
  body.dataset.curve=pref.curve
  for(const field of fields) for(const button of id(field).children)
    button.setAttribute('aria-pressed',button.dataset.v===String(pref[field]))
  id('margin').value=pref.margin
  id('margin').disabled=pref.placement==='off'
  id('curve').setAttribute('aria-checked',pref.curve)
  id('placeHint').textContent=pref.placement==='overlay'?
    (session.kind==='kde'?'Float on the desktop under the pointer':'Float over your work without resizing it'):
    pref.placement==='off'?'Keep the assistant in its own window':'Make room beside your work during a call or task'
}
function render(next) {
  session=next
  const {pref,started,state,kind,message,data}=session
  const kde=kind==='kde', linux=kind!=='other'
  const first=['install','installing','relogin','activation'].includes(state)
  body.dataset.state=state
  id('steps').hidden=!first
  id('options').hidden=first
  id('helpSetup').hidden=!first
  id('buildTitle').textContent=kde?'Build Breezy Desktop in Distrobox':'Download Breezy Desktop for GNOME'
  id('buildDetail').textContent=kde?
    'A temporary Fedora container matches KWin and Qt to your desktop. The first build can take several minutes.':
    'Workspace verifies the release and installs the Breezy and Workspace extensions for your account.'
  id('finishDetail').textContent=state==='relogin'?'Keep the extracted folder in place. After signing in, check access and calibration in Breezy.':
    'Workspace reopens to enable XR. Check your Breezy access, connect the glasses and calibrate.'
  const active=state==='install'?0:data.step<4?1:data.step<6?2:3
  const steps=document.querySelectorAll('#steps .step')
  steps.forEach((s,i)=>{
    s.className='step'+(active>i+1?' done':active===i+1?' active':'')
    s.textContent=active>i+1?'✓':i+1
  })
  id('diagram').textContent=state==='installing'?'Setting up · '+active+' of 3':'Layout preview'
  options(pref)
  const [heading,label,command]=({
    install:[data.retry?'Finish setting up Breezy':'Set up Breezy Desktop',data.retry?'Retry setup':'Install & start','install'],
    installing:['Setting up your workspace','Installing…','inspect'],
    relogin:['Ready for sign-in','Check again','init'],
    activation:['Finish setup','Check again','init'],
    manual:['Check your installation','Setup guide','guide'],
    idle:['Set up your workspace','Start workspace','start'],
    setup:['Breezy Desktop required','Setup guide','guide'],
    login:['Sign back in to finish','Check again','start'],
    blocked:kde && data.needsSetup ?
      ['Enable Breezy Desktop','Setup guide','guide'] : ['Check your setup','Try again','start'],
    ready:['Your workspace is ready','Open Jarvis','jarvis'],
    waiting:[data.phase==='calibration'?'Calibrating…':data.outputs==='recovering'?'Restoring displays…':
      data.phase==='tracking'?'Preparing displays…':data.connected?'Checking your connection':'Connect your glasses',
      started?'Check again':'Start workspace',started?'inspect':'start'],
    unsupported:['Try the offline workspace','Open preview','trial'],
  })[state] || ['Check your desktop','Try again','start']
  action=command
  id('heading').textContent=heading
  id('description').textContent=message||(first?'Install Breezy 2.13.1 and its driver for this Bazzite desktop. You can try the preview without installing.':
    'Start with one extended XREAL display. The companion adds the remaining monitors.')
  id('action').textContent=label
  id('main').disabled=busy || state==='installing'
  id('count').textContent=data.screens ? data.screens+' connected · '+pref.screens+' requested'+(data.refreshHz?' · '+data.refreshHz+' Hz':''):'Includes the display in your glasses'
  id('system').textContent=kde?'Plasma 6 · Wayland':kind==='gnome'?'GNOME · Wayland':'Offline preview'
  id('curveRow').hidden=kde
  id('curveHint').textContent=pref.curve?'Wrap your screens around your field of view':'Use the current Breezy display shape'
  id('placement').querySelector('[data-v="side"]').hidden=kde
  id('stop').hidden=!started && state!=='login'
  id('displays').hidden=!linux
  id('jarvis').hidden=action==='jarvis'
  id('trial').hidden=action==='trial'
  id('breezy').hidden=!linux || (first && state!=='activation')
  id('extensions').hidden=id('remove').hidden=kind!=='gnome' || first
  id('shortcut').hidden=!linux
  id('check').hidden=!linux
  id('instructions').textContent=first?
    'Setup uses the official installer, which can report an installation event. The driver sets up hardware access and a user service that can run after sign-out. Keep the extracted folder in place until setup finishes.':
    kde?'Enable Breezy in Desktop Effects and turn on XR. Use a separate 1080p display. The optional XWayland overlay follows the pointer. Set the curve in Breezy.':
    !linux?'The diagram shows a sample layout. Use the workspace menu in the preview to change its settings.':
    'Install Breezy Desktop with its driver first. Connect USB video and data, choose Join Displays and turn off the glasses’ built-in anchoring.'
  id('detail').textContent=(data.overlay?'Overlay · '+data.overlay+'    ':'')+
    'The preview uses local samples. Open Jarvis for Build and Codex voice.'
}
function notify(text) {
  id('toast').textContent=text
  id('toast').hidden=false
  clearTimeout(noticeTimer)
  noticeTimer=setTimeout(()=>id('toast').hidden=true,5500)
}
let requested
async function run(name,value) {
  if(busy) {
    if(name==='set') requested=value
    return
  }
  busy=true
  id('main').disabled=true
  if(['start','init','inspect'].includes(name)) id('action').textContent='Checking…'
  try {
    const result=await bridge.invoke(name,value)
    if(result?.pref) render(result)
    if(result?.notice) notify(result.notice)
  } catch {
    notify('Unable to reach the companion. Close and reopen the workspace.')
  } finally {
    busy=false
    if(session) render(session)
    if(requested) {
      const value=requested
      requested=null
      session.pref=value
      options(value)
      run('set',value)
    }
  }
}
function change(key,val) {
  if(!session) return
  const pref={...session.pref,...requested,[key]:val}
  session.pref=pref
  options(pref)
  run('set',pref)
}
function request(name) {
  if(name==='remove' || (name==='stop' && session.kind==='gnome') ||
     (name==='start' && session.kind==='gnome' && !session.started && session.state!=='login')) {
    confirm=name
    id('confirmTitle').textContent=name==='start'?'Enable the workspace companion?':
      name==='stop'?'Stop the workspace?':'Remove the workspace companion?'
    id('confirmText').textContent=name==='start'?
      'Install or update the extension for this user. It can add temporary displays and show the Jarvis indicator while the glasses are connected. GNOME may need one sign-out.':
      'This releases the temporary displays and can move open windows. Breezy Desktop and Jarvis will stay installed.'
    id('proceed').textContent=name==='start'?'Enable':name==='stop'?'Stop':'Remove'
    id('confirm').showModal()
  } else run(name)
}
for (const name of fields) for(const button of id(name).children) {
  button.onclick=()=>change(name,name==='screens'?Number(button.dataset.v):button.dataset.v)
}
id('margin').onchange=()=>change('margin',id('margin').value)
press('curve',()=>change('curve',id('curve').getAttribute('aria-checked')!=='true'))
press('helpSetup',()=>run('guide'))
press('more',()=>id('menu').showModal())
window.addEventListener('focus',()=>{
  if(!busy && (action==='guide'||session?.state==='installing'))run(session.started?'inspect':'init')
})
press('main',()=>request(action))
press('proceed',()=>{id('confirm').close();run(confirm)})
for(const b of document.querySelectorAll('[data-close]')) b.onclick=()=>b.closest('dialog').close()
for(const name of ['trial','breezy','jarvis','check','extensions','guide','displays','codex','shortcut','stop','remove'])
  press(name,()=>{
    id('menu').close()
    request(name==='check'?(session.started?'inspect':'init'):name)
  })
bridge.onState(data=>{if(!busy) render(data)})
clock()
run('init')
