// UI fixtures exercise the actual portable launcher against recorded-style
// status shapes. The labels describe the scenario, never physical hardware.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER})
  try {
    for(const kind of ['gnome','kde','other']) {
      const page=await browser.newPage({viewport:{width:946,height:782},offline:true,reducedMotion:'reduce'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.addInitScript(kind=>{
        let current={kind,started:false,state:kind==='other'?'unsupported':'idle',data:{},
          message:kind==='other'?'Use Bazzite Desktop Mode with GNOME or Plasma 6 on Wayland. The preview works without glasses.':'',
          pref:{screens:3,curve:true,placement:kind==='kde'?'off':'side',margin:'compact'}}
        window.testCalls=[]
        window.workspace={
          invoke:async(name,pref)=>{
            testCalls.push(name)
            if(name==='set')current.pref=pref
            if(name==='start')Object.assign(current,{state:'ready',started:true,
              message:'Look left or right to switch screens. Use your keyboard and mouse as usual.',
              data:{screens:3,refreshHz:120,overlay:'standby'}})
            if(name==='stop')Object.assign(current,{state:'idle',started:false,data:{},message:''})
            return structuredClone(current)
          },onState: fn=>window.fixture=update=>{Object.assign(current,update);fn(structuredClone(current))}
        }
      },kind)
      await page.goto(pathToFileURL('launcher/index.html').href)
      await page.waitForSelector('#main:enabled',{timeout:4000})
      const shot=async name=>{
        if(process.env.CAPTURE)await page.screenshot({path:join(process.env.CAPTURE,name+'.png')})
      }
      const click=s=>page.locator(s).click({timeout:3000})
      assert(await page.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)))
      await shot(kind)
      if(kind==='other'){await click('#main');assert.equal(await page.evaluate(()=>testCalls.at(-1)),'trial')}
      else{
        if(kind==='kde') {
          await page.evaluate(()=>fixture({state:'blocked',message:'Follow the Distrobox guide.',data:{needsSetup:true}}))
          await click('#main')
          assert.equal(await page.evaluate(()=>testCalls.at(-1)),'guide')
          await page.evaluate(()=>fixture({state:'idle',message:'',data:{}}))
        }
        await click('#main')
        if(kind==='gnome'){
          assert.equal(await page.evaluate(()=>testCalls.includes('start')),false)
          await click('#proceed')
        }
        await page.waitForSelector('body[data-state=ready]')
        await click('[data-v=overlay]')
        await page.selectOption('#margin','roomy')
        await shot(kind+'-overlay')
        assert.equal(await page.getAttribute('body','data-place'),'overlay')
        await click('#more');await shot(kind+'-menu');await click('#stop')
        if(kind==='gnome')await click('#proceed')
        await page.waitForSelector('body[data-state=idle]')
      }
      for(const [width,height] of [[740,640],[800,670],[946,782],[1280,840]]) {
        await page.setViewportSize({width,height})
        for(const count of [1,2,3]) {
          await click('[data-v="'+count+'"]')
          if(width===740 && count===2) await shot(kind+'-small')
          const issues=await page.evaluate(()=>{
            const blocked=Array.from(document.querySelectorAll('button,select')).filter(el=>{
              const r=el.getBoundingClientRect()
              if(!r.width || el.disabled)return false
              return r.left<0 || r.right>innerWidth || !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
            }).map(x=>x.id||x.textContent)
            return {blocked,overflow:document.documentElement.scrollWidth>innerWidth}
          })
          assert.deepEqual(issues,{blocked:[],overflow:false},JSON.stringify({kind,width,count,issues}))
        }
      }
      assert.deepEqual(errors,[])
      console.log('Launcher controls and responsive layout passed',kind)
      await page.close()
    }
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
