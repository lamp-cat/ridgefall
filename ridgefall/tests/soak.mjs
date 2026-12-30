import {chromium,webkit} from 'playwright'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {strict as assert} from 'node:assert'
const server=spawn(process.execPath,['server.mjs','--testing'],{env:{...process.env,PORT:'0'}})
const browsers=[],errors=[]
try{
 const out=(await once(server.stdout,'data'))[0].toString(),url=out.match(/http:\/\/[^\s]+/)[0]
 browsers.push(await chromium.launch({channel:'chrome',headless:true}))
 browsers.push(process.argv.includes('--dual')?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true}))
 const clients=await Promise.all(browsers.map(async (b,id)=>{
   const p=await b.newPage({viewport:{width:1200,height:720}})
   p.setDefaultTimeout(10000)
   p.on('pageerror',e=>errors.push(id+' '+e.message))
   await p.goto(url)
   await p.evaluate(()=>{
      const a=window.testApp,base=a.step.bind(a)
      window.samples={};window.frames=0;window.start=0
      a.step=()=>{
        base()
        const s=a.game.s
        if(!window.start)window.start=performance.now()
        if([32,92,149,247,393,602,901].includes(s.tick)){
          window.samples[s.tick]=JSON.stringify({
            tick:s.tick,phase:s.random,
            flags:s.points.map(b=>b.owner),stats:s.sides.map(b=>b.stats),amount:s.sides.map(b=>Math.round(b.money)),
            units:s.men.map(m=>[m.id,m.role,Math.round(m.x*100),Math.round(m.y*100),Math.round(m.hp),!!m.down,m.fireAt,m.stance]),
            cover:s.props.filter(b=>b.dead).map(b=>b.id)
          })
        }
      }
      const old=a.frame.bind(a)
      a.frame=(t)=>{if(window.start)window.frames++;old(t)}
   })
   return p
 }))
 const [a,b]=clients
 const click=(p,id)=>p.locator('[data-do="'+id+'"]:visible').first().click()
 await click(a,'network');await click(a,'setupNet');await click(a,'create')
 const code=(await a.locator('.room-code').innerText()).trim()
 await click(b,'network');await b.fill('#room-input',code);await click(b,'join')
 await Promise.all(clients.map(p=>p.locator('#time').filter({hasText:'00:01'}).waitFor()))
 for(const p of clients){
   await p.keyboard.press('Control+a')
   await click(p,'point-1');await p.keyboard.press('f');await p.mouse.click(600,342)
   await click(p,'tab-train');await click(p,'item-rocket');await click(p,'item-rifle');await click(p,'closeTab')
 }
 await a.waitForFunction(()=>testApp.game.s.tick>170,undefined,{timeout:23000})
 for(const p of clients){
   await click(p,'tab-support');await click(p,'item-scan');await p.mouse.click(585,323)
   await click(p,'tab-support');await click(p,'item-drone');await p.mouse.click(589,353)
 }
 await a.waitForFunction(()=>testApp.game.s.tick>410,undefined,{timeout:35000})
 for(const p of clients){
   await p.keyboard.press('Control+a');await p.keyboard.press('f');await p.mouse.click(587,384)
 }
 await Promise.all(clients.map(p=>p.waitForFunction(()=>!!window.samples[901],undefined,{timeout:71000})))
 const state=await Promise.all(clients.map(p=>p.evaluate(()=>({samples:window.samples,fps:window.frames*1000/(performance.now()-window.start),tick:testApp.game.s.tick}))))
 console.log('Approx. frame rates',state.map(r=>Math.round(r.fps)),state.map(r=>r.tick))
 for(const tick of Object.keys(state[0].samples)){
   const x=state[0].samples[tick],y=state[1].samples[tick]
   const delta=Object.keys(JSON.parse(x)).filter(k=>JSON.stringify(JSON.parse(x)[k])!==JSON.stringify(JSON.parse(y)[k]))
   console.log('Tick',tick,'differences',delta)
   assert.deepEqual(delta,[],'world difference at tick '+tick)
 }
 assert.deepEqual(errors,[])
 assert.ok(state[0].samples[901]===state[1].samples[901],'world is synchronized')
}finally{server.kill();await Promise.all(browsers.map(b=>b.close()))}
