import {Game} from '../src/game/sim.js'
import {MAPS,FACTIONS,within} from '../src/game/data.js'
const start=performance.now()
const fs=Object.keys(FACTIONS)
for(const map of Object.keys(MAPS)){
 for(const mode of ['watch','front','siege','hold']){
  let fails=0,longOrders=[],last=[],blue=0,total=0,avg=0,rescue=0,deliver=0,shots=0
  const n=Number(process.argv[2])||6
  for(let i=0;i<n;i++){
   const g=new Game({map,mode,faction:fs[i%3],enemy:fs[(i+1)%3],level:i%3,seed:1947+i,goal:480})
   const s=g.s
   for(let j=0;j<11000&&s.winner===-1;j++){
    g.step()
    shots+=g.events.filter(e=>e.type==='shot').length
    g.events.length=0
    if(j%100===0){
      for(const m of g.active){
        if(!Number.isFinite(m.x+m.y+m.hp+m.cd+m.pin)||m.hp>m.max+.1)throw Error('invalid actor '+JSON.stringify(m))
      }
      for(const q of s.squads){
        if(q.dead||q.order==='hold'||s.time-q.since<60||within(q,q.goal,10))continue
        if(!longOrders.includes(q.kind+q.order))longOrders.push(q.kind+q.order)
      }
    }
   }
   avg+=s.time
   if(s.winner===-1){fails++;last=s.squads.map(q=>[q.team,q.kind,q.order,Math.round(q.x),Math.round(q.y)])}
   if(!s.winner)blue++
   total++
   rescue+=s.sides.reduce((n,b)=>n+b.stats.saved,0)
   deliver+=s.sides.reduce((n,b)=>n+b.stats.delivered,0)
  }
  console.log(map,mode, {fails,blue,total,duration:Math.round(avg/n),rescue,deliver,shots,longOrders},fails?JSON.stringify(last):'')
  if(fails)process.exitCode=1
 }
}
console.log(Math.round(performance.now()-start),'ms')
