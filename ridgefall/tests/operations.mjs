// Full matches using the ordinary order API. No added funds, units or invulnerability.
import {strict as assert} from 'node:assert'
import {Game} from '../src/game/sim.js'
const line=['rocket','rifle','recon','rocket','mortar']
const assault=['rocket','rocket','mortar','rifle','aid']
const plans=[
  {map:'vale',mode:'hold',x:39,units:line},
  {map:'frost',mode:'hold',x:39,units:['rocket','rocket','rocket','aid','mortar'],artillery:true},
  {map:'dune',mode:'hold',x:39,units:assault,artillery:true},
  {map:'vale',mode:'siege',stage:true,units:line},
  {map:'frost',mode:'siege',units:assault},
  {map:'dune',mode:'siege',units:assault}
]
function play(plan,reload){
  const {map,mode,units}=plan,defense=mode==='hold'
  let g=new Game({mode,map,level:0,faction:defense?'basalt':'kestrel'})
  const issue=cmd=>g.issue(0,cmd)
  const objective=defense?{x:plan.x,y:90}:{x:g.hq(1).x,y:g.hq(1).y}
  const rally=p=>assert.equal(issue({type:'rally',p}),'')
  rally(plan.stage?{x:40,y:90}:objective)
  let nth=0,loads=0
  function send(action){
    const ids=g.squads(0).filter(q=>!q.inside&&!q.auto).map(q=>q.id)
    if(ids.length)assert.equal(issue({type:'order',ids,action,p:objective}),'')
  }
  while(g.s.tick<6500&&g.s.winner<0){
    const i=g.s.tick
    if(reload&&i&&i%150===0){g=new Game({},JSON.parse(JSON.stringify(g.s)));loads++}
    if(defense&&i===0)send('move')
    if(!defense&&i%240===0&&(i||!plan.stage)){
      if(i===240)rally(objective)
      send('attack')
    }
    const queue=g.side(0).queue
    if(i%25===0&&g.count(0)+queue.length<12&&queue.length<2){
      if(!issue({type:'train',kind:units[nth%units.length]}))nth++
    }
    if(plan.artillery&&i%80===0&&i>=800){
      const enemy=g.enemies[0].find(m=>(m.role==='mortar'||m.role==='tank')&&m.x<95&&g.visible(0,m))
      if(enemy)issue({type:'support',kind:'barrage',p:{x:enemy.x,y:enemy.y}})
    }
    if(!defense&&i%100===0&&i>400&&g.visible(0,objective))issue({type:'support',kind:'barrage',p:objective})
    g.step();g.events.length=0
  }
  const {time,winner,reason,wave}=g.s
  console.log(map,mode,{winner,time,reason,loads})
  assert.equal(winner,0)
  if(defense){assert.equal(wave,6);assert.equal(reason,'成功抵御六波进攻')}
  else assert.ok(g.hq(1).dead)
  return {time,winner,reason,wave,stats:g.s.sides.map(s=>s.stats)}
}
for(const plan of plans)assert.deepEqual(play(plan,true),play(plan,false))
