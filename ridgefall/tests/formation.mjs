import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
const b=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
 for(const touch of [false,true]){
  const width=touch?390:1440,height=touch?844:900
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:touch,hasTouch:touch})
  p.setDefaultTimeout(5500)
  p.on('pageerror',e=>errors.push(String(e)))
  const hit=async id=>p.locator('[data-do="'+id+'"]:visible').first()[touch?'tap':'click']()
  await p.goto(pathToFileURL('tests/out/dev.html').href)
  await hit('quick')
  await p.locator('#time').waitFor()
  await hit('freeze')
  await hit('tab-train');await hit('tab-train')
  assert.ok(!await p.locator('#purchase').isVisible())
  if(!touch)await p.keyboard.press('Control+a')
  if(touch)await hit('advance')
  const coords=touch?[180,380,280,363]:[858,379,989,354]
  const [x,y,x2,y2]=coords
  const expected=await p.evaluate(([x,y,tx,ty])=>{
   const v=testApp.battle.view,a=v.world(x,y),b=v.world(tx,ty)
   return {p:a,bearing:Math.atan2(b.y-a.y,b.x-a.x),camera:[v.x,v.y]}
  },coords)
  const cdp=await p.context().newCDPSession(p)
  if(!touch){
   await p.mouse.move(x,y);await p.mouse.down({button:'right'})
   await p.mouse.move(x2,y2,{steps:8})
  }else{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x2,y:y2}]})
  }
  await p.waitForFunction(()=>!!testApp.input.formation)
  await p.waitForTimeout(185)
  await p.screenshot({path:'tests/out/formation-'+(touch?'touch':'mouse')+'.jpg',quality:95})
  if(!touch)await p.mouse.up({button:'right'})
  else await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  const result=await p.evaluate(()=>{
   const a=testApp,v=a.battle.view
   return {orders:a.input.selected.map(id=>{const q=a.game.get(id);return [q.order,q.bearing,q.goal]}),camera:[v.x,v.y],formation:a.input.formation}
  })
  assert.equal(result.formation,null)
  assert.deepEqual(result.camera,expected.camera)
  assert.equal(result.orders.length,touch?1:5)
  for(const [kind,bearing] of result.orders){
   assert.equal(kind,touch?'attack':'move')
   assert.ok(Math.abs(expected.bearing-bearing)<.01)
  }
  const goal=result.orders[Math.floor(result.orders.length/2)][2]
  assert.ok(Math.hypot(goal.x-expected.p.x,goal.y-expected.p.y)<.2)
  console.log(touch?'Touch':'Mouse','formation passed',result.orders.length,result.orders[0][0])
  await p.close()
 }
 assert.deepEqual(errors,[])
}finally{if(errors.length)console.log(errors);await b.close()}
