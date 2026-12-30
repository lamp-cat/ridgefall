import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
const server=spawn(process.execPath,process.argv.includes('--release')?['relay.cjs']:['server.mjs','--testing'],{env:{...process.env,PORT:'0'}})
let browser
const errors=[]
try{
  const out=(await once(server.stdout,'data'))[0].toString()
  const address=out.match(/http:\/\/[^\s]+/)[0]
  browser=await chromium.launch({channel:'chrome',headless:true})
  const clients=await Promise.all([0,1].map(async()=>{
    const p=await browser.newPage({viewport:{width:1260,height:790}})
    p.setDefaultTimeout(8000)
    p.on('pageerror',e=>errors.push(String(e)))
    p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text().slice(0,120))})
    await p.goto(address)
    if(!process.argv.includes('--release'))await p.evaluate(()=>{
      const a=window.testApp,base=a.step.bind(a)
      a.step=()=>{base();if(a.game.s.tick===37)window.exactSnapshot=JSON.stringify(a.game.s)}
    })
    return p
  }))
  const [a,b]=clients
  const click=(p,name)=>p.locator('[data-do="'+name+'"]:visible').first().click()
  for(const mode of ['duel','coop']){
    await click(a,'network')
    await click(a,'setupNet')
    if(mode==='coop')await a.locator('[data-value="coop"]').click()
    await click(a,'create')
    const code=(await a.locator('.room-code').innerText()).trim()
    assert.match(code,/^\d{6}$/)
    await click(b,'network')
    await b.fill('#room-input',code)
    await click(b,'join')
    await Promise.all(clients.map(p=>p.locator('#time').filter({hasText:'00:01'}).waitFor()))
    await click(a,'tab-train')
    await click(a,'item-rifle')
    await click(a,'closeTab')
    await b.keyboard.press('Control+a')
    await b.mouse.move(670,300);await b.mouse.down({button:'right'})
    await b.mouse.move(750,309,{steps:5});await b.mouse.up({button:'right'})
    await click(b,'tab-support')
    await click(b,'item-scan')
    await b.mouse.click(734,316)
    await Promise.all(clients.map(p=>p.locator('#time').filter({hasText:'00:04'}).waitFor()))
    const scores=await Promise.all(clients.map(p=>p.locator('#supplies').innerText()))
    console.log(mode,scores)
    const difference=Math.abs(parseInt(scores[0])-parseInt(scores[1]))
    if(mode==='coop')assert.ok(difference<=2)
    else assert.ok(difference>20)
    if(!process.argv.includes('--release')){
      const exact=await Promise.all(clients.map(p=>p.evaluate(()=>window.exactSnapshot)))
      assert.ok(exact[0]?.length>20000&&exact[0]===exact[1],'identical world at tick 37')
      const snapshots=await Promise.all(clients.map(p=>p.evaluate(()=>{
        const app=window.testApp,s=app.game.s
        return {tick:s.tick,network:s.network,allies:app.team,scans:s.scans.map(x=>[x.team,x.x,x.y]),queue:s.sides.map(x=>x.queue.length),order:s.squads.map(q=>q.order),bearings:s.squads.map(q=>q.bearing).filter(Number.isFinite)}
      })))
      assert.equal(snapshots[0].allies,0);assert.equal(snapshots[1].allies,mode==='coop'?0:1)
      assert.deepEqual(snapshots[0].scans,snapshots[1].scans)
      assert.equal(snapshots[1].scans[0][0],mode==='coop'?0:1)
      assert.deepEqual(snapshots[1].queue,[1,0])
      assert.deepEqual(snapshots[0].order,snapshots[1].order)
      assert.equal(snapshots[0].bearings.length,5)
      assert.deepEqual(snapshots[0].bearings,snapshots[1].bearings)
      assert.ok(snapshots[0].order.includes('move'))
      assert.ok(Math.abs(snapshots[0].tick-snapshots[1].tick)<4)
    }
    await click(a,'pause')
    await click(a,'quit')
    await click(a,'disconnect')
    await b.getByText('联机已结束',{exact:true}).waitFor()
    await click(b,'back')
    await b.locator('#home:visible').waitFor()
  }
  assert.deepEqual(errors,[])
  console.log('Both LAN game modes passed')
}finally{
  if(errors.length)console.log(errors)
  server.kill();await browser?.close()
}
