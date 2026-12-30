import {Game} from '../src/game/sim.js'
import {MAPS,FACTIONS,within,pos} from '../src/game/data.js'
const factions=Object.keys(FACTIONS),n=Number(process.argv[2])||6
let count=0,units=0,longest={}
for(const map of Object.keys(MAPS)){
 for(const mode of ['watch','front','siege','hold']){
  for(let i=0;i<n;i++){
   const g=new Game({map,mode,faction:factions[i%3],enemy:factions[(i+1)%3],level:i%3,seed:1947+i,goal:480})
   const s=g.s,track=new Map()
   for(let j=0;j<9500&&s.winner===-1;j++){
    g.step();g.events.length=0
    if(j%20===0){
      for(const m of g.alive){
        const q=g.get(m.q),a=track.get(m.id)
        if(!a)units++
        if(!a||s.time-m.lastHit<5||s.time-m.lastShot<3||q.auto&&q.returning&&within(m,g.hq(q.team),11)||q.order==='hold'||m.inside||m.down||m.dead||m.stance==='work'||m.fireAt||m.aid||within(m,q.goal,9)||!within(m,a,1.3)){
         track.set(m.id,{...pos(m),start:s.time});continue
        }
        const t=Math.round(s.time-a.start)
        longest[q.order]=Math.max(longest[q.order]||0,t)
        if(t===14){
          count++
          if(count<=10)console.log('stop',map,mode,i,s.time,q.kind,q.order,m.id,JSON.stringify({p:pos(m),goal:q.goal,wp:m.path[0],head:m.heading,inside:m.inside,stance:m.stance,cover:m.cover,blocked:!g.nav.open(m,m.vehicle),turn:m.repath}))
        }
      }
    }
   }
  }
 }
}
console.log({count,units,longest})
if(count)process.exitCode=1
