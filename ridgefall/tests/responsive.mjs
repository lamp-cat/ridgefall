import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true})
const errors=[]
p.setDefaultTimeout(6500)
p.on('pageerror',e=>errors.push(String(e)))
const tap=name=>p.locator('[data-do="'+name+'"]:visible').first().tap()
const shot=async name=>{
  await p.waitForTimeout(335)
  await p.screenshot({path:'tests/out/mobile-'+name+'.jpg',quality:93})
  const bad=await p.evaluate(()=>{
    const boxes=[]
    const invalid=[]
    for(const el of document.querySelectorAll('#home button,#home .logo,#hud>.glass,.battle-top .glass,#left-col,#tipline')){
      const r=el.getBoundingClientRect()
      if(!r.width||!r.height)continue
      if(r.left<-.8||r.top<-.8||r.right>innerWidth+.8||r.bottom>innerHeight+.8)invalid.push(el.id||el.className)
      for(const [id,a] of boxes)if(Math.min(a.right,r.right)-Math.max(a.left,r.left)>3&&Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>3)invalid.push([id,el.id||el.className])
      boxes.push([el.id||el.className,r])
    }
    return invalid
  })
  assert.deepEqual(bad,[],'layout collisions at '+name)
}
const viewport=async(width,height)=>{await p.setViewportSize({width,height});await p.waitForTimeout(140)}
try{
await p.goto(pathToFileURL('tests/out/dev.html').href)
await shot('home')
await tap('setup')
await shot('setup')
await tap('back')
await tap('quick')
await p.locator('#loading').waitFor({state:'hidden'})
await shot('start')
await tap('tab-train')
await shot('train')
await tap('item-rifle')
await tap('closeTab')
await tap('advance')
await p.touchscreen.tap(240,310)
const after=await p.evaluate(()=>({order:testApp.game.s.squads[0].order,trained:testApp.game.side(0).queue[0].kind}))
assert.deepEqual(after,{order:'attack',trained:'rifle'})
const cdp=await p.context().newCDPSession(p)
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:140,y:310},{x:215,y:310}]})
for(let i=0;i<6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:140-i*6,y:310},{x:215+i*6,y:310}]})
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
assert.ok(await p.evaluate(()=>testApp.battle.view.zoom>1.33))
await tap('freeze')
await p.evaluate(()=>{testApp.input.tipDone=false;testApp.battle.view.zoom=1;testApp.battle.view.recalc()})
for(const [w,h] of [[360,740],[320,568],[844,390],[667,375],[740,360],[1024,768],[768,1024],[900,600],[1280,720],[1920,1080]]){
 await viewport(w,h)
 await shot(w+'x'+h)
}
await viewport(844,390)
await tap('pause')
await shot('pause')
await tap('quit')
await shot('landscape')
await tap('setup')
await shot('custom')
await tap('back')
await tap('continue')
await p.locator('#loading').waitFor({state:'hidden'})
assert.ok(await p.evaluate(()=>testApp.game.s.tick>3))
assert.deepEqual(errors,[])
console.log('Touch input and reload passed')
}finally{if(errors.length)console.log(errors);await browser.close()}
