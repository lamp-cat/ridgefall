import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game/sim.js'
import {ROLES,UNITS,BUILD,SUPPORT,within,dist,MAPS,offset,nearest} from '../src/game/data.js'
import {terrain,Navigation,water} from '../src/game/terrain.js'
import {refreshVision,killObject} from '../src/game/combat.js'
import {View} from '../src/render/battle.js'

function advance(g,t,cb=()=>{}){
  for(let i=0;i<Math.round(t*10)&&g.s.winner<0;i++){g.step();cb(g,i);g.events=[]}
}
function clean(options={}){
  const g=new Game({map:'dune',...options})
  g.s.network='duel'
  g.s.squads=[];g.s.men=[]
  g.s.props=g.s.props.filter(x=>x.team!==undefined)
  g.nav.rebuild(g.s);g.clearCaches();refreshVision(g)
  return g
}
const troop=(g,t,kind,x,y)=>g.spawn(t,kind,{x,y})
const order=(g,q,action,x,y,target=0)=>g.issue(q.team,{type:'order',ids:[q.id],action,p:{x,y},target})
const prop=(g,kind,x,y,extra={})=>g.add({kind,x,y,hp:400,max:400,r:2.2,rot:0,model:0,...extra},g.s.props)
const ready=g=>{g.nav.rebuild(g.s);g.clearCaches();refreshVision(g)}
const first=(g,q)=>g.get(q.members[0])
const msg=(t)=>t===0?'west':'east'
test('same seed reproduces terrain, changing seed redistributes cover',()=>{
  for(const map of Object.keys(MAPS)){
    const config={map,seed:712}
    assert.deepEqual(terrain(config),terrain(config))
    assert.notDeepEqual(terrain(config).props,terrain({...config,seed:113}).props)
  }
})
test('every beacon is reachable from both sides, including the bridge edge regression',()=>{
  for(let seed=1947;seed<1954;seed++)for(const map of Object.keys(MAPS)){
    const s=terrain({map,seed}),n=new Navigation(s)
    for(const vehicle of [true,false])for(const p of s.points)for(const t of [0,1]){
      const from={x:t?201:39,y:90},route=n.route(from,p,vehicle)
      assert.ok(within(route.at(-1),p,7),[map,seed,p.name,msg(t),vehicle])
      let last=from
      for(const v of route){assert.ok(n.clear(last,v,vehicle?n.drive:n.walk)||!n.open(last,vehicle),[map,seed,p.name]);last=v}
    }
  }
  const s=terrain({map:'vale',seed:1947}),n=new Navigation(s)
  const start={x:109.77769622714132,y:83.83330886814238}
  let last=start
  for(const v of n.route(start,{x:202,y:88.723},true)){assert.ok(n.clear(last,v,n.drive));last=v}
})
test('camera screen coordinates round trip even after turning and zooming',()=>{
  const view=new View()
  for(const [w,h] of [[390,844],[1440,900],[844,390]]){
    view.size(w,h)
    for(let i=0;i<14;i++){
      const p={x:i*10,y:i*6},a=view.project(p)
      assert.ok(within(view.world(a.x,a.y),p,.0001))
      view.rotate(.432);view.magnify(i%2?1.25:.821)
    }
  }
})
test('players cannot spend enemy resources or give orders to opposing units',()=>{
  const g=new Game(),other=g.squads(1)[0],amount=g.side(0).money
  assert.ok(g.issue(0,{type:'order',ids:[other.id],action:'attack',p:{x:90,y:90}}))
  assert.equal(other.order,'hold')
  for(const k of ['tank','undefined','toString','__proto__'])assert.ok(g.issue(0,{type:'train',kind:k}))
  assert.ok(g.issue(0,{type:'support',kind:'barrage',p:{x:NaN,y:45}}))
  assert.equal(g.side(0).money,amount)
})
test('resource charges, purchase queue cancellation and timing',()=>{
  const g=clean({faction:'kestrel'})
  assert.equal(g.cost(0,'rifle'),58)
  const cash=g.side(0).money
  assert.equal(g.issue(0,{type:'train',kind:'rifle'}),'')
  assert.equal(g.side(0).money,cash-58)
  assert.equal(g.issue(0,{type:'cancel',index:0}),'')
  assert.equal(g.side(0).money,cash)
  assert.equal(g.issue(0,{type:'train',kind:'rocket'}),'')
  advance(g,8.1)
  assert.equal(g.squads(0)[0].kind,'rocket')
  g.side(0).money=0
  assert.ok(g.issue(0,{type:'train',kind:'rifle'}))
})
test('workers dig continuous segments and can construct a working factory',()=>{
  const g=clean(),worker=troop(g,0,'sapper',50,76)
  ready(g)
  let error=g.issue(0,{type:'build',kind:'trench',p:{x:55,y:71},end:{x:55,y:88},ids:[worker.id]})
  assert.equal(error,'')
  assert.equal(g.side(0).money,250)
  advance(g,22)
  const line=g.buildings.filter(o=>o.kind==='trench')
  assert.ok(line.length>=5&&line.every(o=>o.built))
  assert.equal(g.side(0).stats.built,1)
  error=g.issue(0,{type:'build',kind:'factory',p:{x:43,y:90},ids:[worker.id]})
  assert.equal(error,'')
  advance(g,25)
  assert.ok(g.has(0,'factory'))
  g.side(0).money=300
  assert.equal(g.issue(0,{type:'train',kind:'tank'}),'')
  advance(g,22)
  assert.ok(g.squads(0).some(q=>q.kind==='tank'))
})
test('an outpost receives a truck, replenishes infantry and opens slots',()=>{
  const g=clean(),f=g.prop(0,'fob',{x:93,y:90}),q=troop(g,0,'rifle',85,87)
  f.stock=0
  ready(g)
  for(const m of g.members(q))m.ammo=0
  assert.equal(g.cap(0),14)
  advance(g,2)
  assert.ok(g.get(f.convoy).auto)
  advance(g,22)
  assert.equal(g.side(0).stats.delivered,1)
  assert.equal(g.members(q).reduce((n,m)=>n+m.ammo,0),180)
  advance(g,15)
  assert.equal(g.side(0).stats.delivered,2)
  assert.equal(f.stock,104)
  assert.ok(g.members(q).every(m=>m.ammo===ROLES[m.role].ammo))
  killObject(g,f)
  advance(g,1)
  assert.equal(g.cap(0),12)
})
test('medical aid drags an exposed casualty before treatment, untreated casualties bleed out',()=>{
  const g=clean()
  const q=troop(g,0,'rifle',90,90),patient=first(g,q)
  g.members(q).slice(1).forEach(m=>{m.x=42;m.y=74})
  const medic=troop(g,0,'aid',87,90)
  const threat=troop(g,1,'supply',120,90)
  Object.assign(patient,{down:24,hp:0,lastHit:0})
  const origin={x:patient.x,y:patient.y}
  let dragged=false
  advance(g,9,()=>{if(g.events.some(e=>e.type==='drag'))dragged=true})
  assert.ok(dragged);assert.ok(dist(origin,patient)>1);assert.equal(patient.down,0);assert.ok(patient.hp>0)
  assert.equal(g.side(0).stats.saved,1)
  const other=first(g,troop(g,1,'rifle',178,130))
  for(const m of g.members(g.get(other.q)))Object.assign(m,{down:11,hp:0})
  advance(g,3)
  assert.ok(other.dead)
})
test('nearby cover is evaluated in relation to a live opponent',()=>{
  const g=clean()
  const q=troop(g,0,'rifle',77,93),enemy=troop(g,1,'rifle',98,93)
  for(let j=0;j<4;j++)prop(g,'wall',80.5,88+j*3.3,{rot:1.571,r:1.55})
  ready(g)
  advance(g,1.5)
  assert.ok(g.members(q).some(m=>m.cover))
  assert.ok(g.members(enemy).some(m=>m.lastShot>=0))
  assert.ok(g.members(q).some(m=>m.pin>0))
})
test('buildings and smoke block direct fire, drone spotting allows an artillery strike',()=>{
  const g=clean()
  const a=troop(g,0,'rifle',72,90),b=troop(g,1,'rifle',96,90)
  const house=prop(g,'house',84,90,{r:5.1,high:true})
  ready(g);advance(g,1)
  assert.ok(!g.visible(0,b))
  assert.ok(g.issue(0,{type:'support',kind:'barrage',p:b}))
  assert.equal(g.issue(0,{type:'support',kind:'scan',p:b}),'')
  assert.ok(g.visible(0,b))
  assert.equal(g.issue(0,{type:'support',kind:'barrage',p:b}),'')
  assert.equal(g.s.shells.length,7)
  assert.ok(g.issue(0,{type:'support',kind:'barrage',p:b}))
  killObject(g,house)
  assert.equal(g.issue(0,{type:'support',kind:'smoke',p:{x:84,y:90}}),'')
  advance(g,2)
  assert.ok(g.members(a).every(m=>m.lastShot<0))
  advance(g,16)
  assert.ok(g.s.scars.length>0&&g.s.clouds.length===0)
})
test('boarding, unloading and house garrisons transfer the complete squad',()=>{
  const g=clean(),q=troop(g,0,'rifle',66,86),car=troop(g,0,'ifv',71,90)
  const house=prop(g,'house',97,90,{r:4.6,high:true})
  ready(g)
  assert.equal(order(g,q,'board',0,0,car.members[0]),'')
  advance(g,3)
  assert.equal(q.inside,car.members[0])
  assert.equal(order(g,car,'move',82,90),'')
  advance(g,4)
  assert.equal(g.issue(0,{type:'leave',ids:[car.id]}),'')
  assert.ok(g.members(q).every(m=>!m.inside&&within(m,car,7)))
  assert.equal(order(g,q,'garrison',0,0,house.id),'')
  advance(g,8)
  assert.equal(q.inside,house.id)
  killObject(g,house)
  assert.ok(g.members(q).every(m=>!m.inside&&m.hp<m.max))
})
test('only a connected tunnel permits passage, passengers arrive at the other end',()=>{
  const g=clean({faction:'kestrel'}),q=troop(g,0,'rifle',72,68)
  const a=g.prop(0,'tunnel',{x:80,y:68})
  assert.ok(order(g,q,'tunnel',0,0,a.id))
  const b=g.prop(0,'tunnel',{x:166,y:100})
  assert.equal(order(g,q,'tunnel',0,0,a.id),'')
  advance(g,4);assert.ok(within(q,b,6))
})
test('contested flags do not score and uncontested control leads to a final result',()=>{
  const g=clean({goal:240})
  const a=troop(g,0,'rifle',120,90)
  advance(g,8)
  assert.equal(g.s.points[1].owner,0)
  const score=g.side(0).score
  const b=troop(g,1,'rifle',122,90)
  for(const m of [...g.members(a),...g.members(b)])m.ammo=0
  advance(g,2);assert.equal(g.side(0).score,score)
  order(g,b,'move',180,56)
  advance(g,255)
  assert.equal(g.s.winner,0)
  assert.ok(g.issue(0,{type:'train',kind:'rifle'}))
})
test('every mode can end by destruction of the command post',()=>{
  for(const mode of ['front','watch','siege','hold']){
    const g=clean({mode})
    troop(g,0,'tank',193,90);troop(g,0,'tank',194,99)
    troop(g,0,'rocket',194,84);troop(g,0,'rocket',193,78)
    advance(g,55)
    assert.equal(g.s.winner,0)
  }
})
test('a JSON save restores the world, including deterministic AI, casualties and resources',()=>{
  const g=new Game({mode:'watch',map:'vale',seed:4332})
  advance(g,66)
  const copy=new Game({},JSON.parse(JSON.stringify(g.s)))
  advance(g,60);advance(copy,60)
  const summarize=h=>({stats:h.s.sides.map(s=>s.stats),random:h.s.random,tick:h.s.tick,points:h.s.points,units:h.active.map(m=>[m.id,m.x,m.y,m.hp])})
  assert.deepEqual(summarize(g),summarize(copy))
})
test('a restored defense wave can still receive orders after its original leader has been removed',()=>{
  const g=new Game({mode:'hold'})
  const q=troop(g,1,'rifle',195,90)
  killObject(g,first(g,q))
  g.s.network='duel'
  advance(g,30)
  delete g.s.network
  const copy=new Game({},JSON.parse(JSON.stringify(g.s)))
  assert.equal(first(copy,q),undefined)
  advance(copy,1)
  assert.equal(copy.get(q.id).order,'attack')
  assert.equal(copy.members(q).length,4)
})
test('capturing several points does not add score beyond the winning threshold',()=>{
  const g=clean({goal:240})
  g.side(0).score=239.8
  for(const p of g.s.points){p.owner=0;p.progress=1}
  advance(g,.2)
  assert.equal(g.s.winner,0)
  assert.equal(g.side(0).score,240)
})
test('a wounded soldier rejoining after treatment follows the latest squad order',()=>{
  const g=clean(),q=troop(g,0,'rifle',68,85),m=first(g,q)
  troop(g,0,'aid',66,87)
  Object.assign(m,{down:24,hp:0,lastHit:0})
  order(g,q,'attack',128,60)
  advance(g,24)
  assert.equal(m.revives,1)
  assert.ok(within(m,q.goal,8))
})
test('shift orders are queued and normal orders override them',()=>{
  const g=clean(),q=troop(g,0,'rifle',55,64)
  order(g,q,'move',90,64)
  g.issue(0,{type:'order',ids:[q.id],action:'attack',p:{x:90,y:105},append:true})
  assert.equal(q.pending.length,1)
  assert.equal(q.goal.y,64)
  advance(g,27)
  assert.ok(within(q,{x:90,y:105},5))
  order(g,q,'move',88,130)
  g.issue(0,{type:'order',ids:[q.id],action:'move',p:{x:144,y:120},append:true})
  order(g,q,'hold',0,0)
  assert.equal(q.pending.length,0)
})
test('dragged movement orders align squads and turn hulls without changing their destinations',()=>{
  const g=clean()
  const teams=[troop(g,0,'rifle',40,68),troop(g,0,'tank',43,60),troop(g,0,'ifv',45,72)]
  const ids=teams.map(q=>q.id)
  assert.equal(g.issue(0,{type:'order',ids,action:'move',p:{x:80,y:80},end:{x:80,y:65}}),'')
  assert.deepEqual(teams.map(q=>q.goal.y),[80,80,80])
  assert.ok(teams[0].goal.x<80&&teams[2].goal.x>80)
  advance(g,23)
  for(const team of teams){
    assert.ok(within(team,team.goal,3))
    assert.ok(g.members(team).every(m=>Math.sin(m.facing)<-.995))
  }
  order(g,teams[1],'move',90,80)
  assert.equal(teams[1].bearing,undefined)
})
test('a queued facing persists through a game save when the final direction is due east',()=>{
  const g=clean(),q=troop(g,0,'tank',66,89)
  order(g,q,'move',86,84)
  g.issue(0,{type:'order',ids:[q.id],action:'move',p:{x:86,y:115},end:{x:99,y:115},append:true})
  const restored=new Game({},JSON.parse(JSON.stringify(g.s)))
  advance(restored,26)
  assert.equal(restored.get(q.id).bearing,0)
  assert.ok(within(restored.get(q.id),{x:86,y:115},2))
  assert.ok(Math.cos(first(restored,q).facing)>.995)
})
test('dry squads return from resupply, manual stance stays in position',()=>{
  const g=clean(),q=troop(g,0,'rifle',83,80),m=troop(g,0,'rifle',77,129)
  for(const a of g.s.men)a.ammo=0
  g.issue(0,{type:'doctrine',kind:'manual',ids:[m.id]})
  advance(g,12)
  assert.ok(q.rearm&&q.x<65)
  advance(g,37)
  assert.ok(within(q,{x:83,y:80},7))
  assert.ok(g.members(q).every(a=>a.ammo>0))
  assert.ok(within(m,{x:77,y:129},5))
})
test('silent stance defers opening fire until a focus order',()=>{
  const g=clean(),a=troop(g,0,'rifle',73,121),b=troop(g,1,'supply',93,120)
  ready(g)
  assert.equal(g.issue(0,{type:'doctrine',kind:'silent',ids:[a.id]}),'')
  advance(g,3)
  assert.ok(g.members(a).every(m=>m.lastShot<0))
  order(g,a,'focus',0,0,b.members[0])
  advance(g,1.5)
  assert.ok(g.members(a).some(m=>m.lastShot>0))
})
test('drone support flies from a base, can be intercepted, and expends itself on arrival',()=>{
  const g=clean(),a=troop(g,0,'recon',111,102),b=troop(g,1,'supply',119,90)
  ready(g)
  assert.equal(g.issue(0,{type:'doctrine',kind:'silent',ids:[a.id]}),'')
  const strike={type:'support',kind:'drone',p:{x:119,y:90}}
  assert.equal(g.issue(0,strike),'')
  advance(g,2)
  assert.ok(g.s.drones.length===1&&g.s.drones[0].x>50)
  killObject(g,g.s.drones[0],first(g,b))
  advance(g,10)
  assert.equal(first(g,b).hp,first(g,b).max)
  advance(g,25)
  assert.equal(g.issue(0,strike),'')
  advance(g,10)
  assert.ok(first(g,b).hp<first(g,b).max)
  assert.equal(g.s.drones.length,0)
})
