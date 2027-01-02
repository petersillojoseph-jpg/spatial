const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER})
  try {
    for (const kind of ['gnome','kde']) {
      const page=await browser.newPage({viewport:{width:946,height:782},offline:true,reducedMotion:'reduce'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.addInitScript(kind=>{
        let current={kind,state:'install',started:false,data:{},message:'',
          pref:{screens:3,curve:true,placement:kind==='kde'?'off':'side',margin:'compact'}}
        window.requests=[]
        window.workspace={
          invoke:async(name)=>{
            requests.push(name)
            if(name==='install') Object.assign(current,{state:'installing',data:{step:2},
              message:kind==='kde'?'Compiling the Breezy desktop effect and settings panel':'Downloading and verifying Breezy Desktop…'})
            return structuredClone(current)
          },onState: fn=>window.fixture=update=>{Object.assign(current,update);fn(structuredClone(current))}
        }
      },kind)
      const shot=async name=>{
        if(process.env.CAPTURE) await page.screenshot({path:join(process.env.CAPTURE,name+'.png')})
      }
      await page.goto(pathToFileURL('launcher/index.html').href)
      await page.waitForSelector('#main:enabled',{timeout:5000})
      assert.deepEqual(await page.evaluate(()=>requests),['init'])
      const fit=async()=>{
        for (const [width,height] of [[740,640],[800,670],[946,782]]) {
          await page.setViewportSize({width,height})
          const issue=await page.evaluate(()=>[...document.querySelectorAll('main button:not(:disabled),#steps .line')].filter(el=>{
            const r=el.getBoundingClientRect()
            return r.width && (r.bottom>innerHeight || r.right>innerWidth || r.left<0 || !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          }).map(el=>el.id||el.textContent.slice(0,20)))
          assert.deepEqual(issue,[],kind+' '+width+ ' '+await page.getAttribute('body','data-state'))
        }
      }
      await fit()
      await shot(kind+'-first')
      await page.click('#main')
      await page.waitForSelector('body[data-state=installing]')
      assert(await page.isDisabled('#main'))
      await fit()
      await shot(kind+'-running')
      await page.evaluate(()=>fixture({data:{step:4},message:'Approve the XR driver in the terminal. Your password stays with sudo.'}))
      await fit()
      assert.equal(await page.locator('#steps .done').count(),1)
      await page.evaluate(()=>fixture({state:'relogin',data:{step:7},message:'Save your work, then sign out and back in once to load Breezy Desktop. Workspace will reopen automatically.'}))
      await fit()
      await shot(kind+'-login')
      assert.equal(await page.locator('#steps .done').count(),2)
      await page.evaluate(()=>fixture({state:'activation',data:{step:7},message:'Open Breezy Desktop, enable XR and check your access.'}))
      assert.equal(await page.locator('#breezy').getAttribute('hidden'),null)
      await fit()
      await page.evaluate(()=>fixture({state:'manual',data:{},message:'Decky XR Gaming detected. Its driver conflicts with Breezy. Review the setup guide before continuing.'}))
      assert(await page.isHidden('#steps'))
      await page.click('#main')
      assert.deepEqual(await page.evaluate(()=>requests),['init','install','guide'])
      assert.deepEqual(errors,[])
      await page.close()
      console.log('First launch, setup, sign-in and conflict UI passed',kind)
    }
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
