import {W,H,BUILD,UNITS,ROLES,SIGNALS,clamp,dist,dist2,within,offset,angle,nearest,sidePos,home,pos} from './data.js'
import {killObject} from './combat.js'

function dispatchConvoy(g,post){
  const now=g.s.time,h=g.hq(post.team)
  let q=g.get(post.convoy)
  if(!q||q.dead){
    if(post.cooldown>now||post.stock>90)return
    const source=sidePos(post.team,36,88)
    q=g.spawn(post.team,'supply',source,{auto:true,post:post.id,returning:false})
    post.convoy=q.id;post.cooldown=now+24
    g.command(q,'convoy',post)
  }
  const truck=g.get(q.members[0])
  if(!q.returning&&within(truck,post,post.r+3.8)){
    post.stock=Math.min(380,post.stock+180)
    truck.stock=0;q.returning=true;post.cooldown=now+16
    g.side(post.team).stats.delivered++
    g.emit('stock',post,{team:post.team})
    g.command(q,'convoy',h)
  }else if(q.returning&&within(truck,h,h.r+4.2)){
    truck.stock=210
    if(post.stock<170&&post.cooldown<=now){q.returning=false;g.command(q,'convoy',post)}
    else if(truck.path.length)truck.path=[]
  }else if(now-q.since>60){
    g.command(q,'convoy',q.returning?h:post)
  }
}
function structures(g,dt){
  for(const o of g.buildings){
    if(o.dead)continue
    if(!o.built){
      const q=g.get(o.crew)
      if(q?.dead||q?.order!=='build'||!q.tasks.includes(o.id)){
        const crew=nearest(g.squads(o.team),o,a=>a.order==='hold'&&!a.inside&&!a.vehicle&&within(a,o,21)&&g.members(a).some(m=>!m.down))
        if(crew){
          const orphan=g.buildings.filter(a=>!a.built&&!a.dead&&a.team===o.team&&a.crew===o.crew)
          crew.tasks=orphan.map(a=>a.id)
          for(const item of orphan)item.crew=crew.id
          g.command(crew,'build',o,o.id)
        }
      }
      continue
    }
    if(o.kind==='fob')dispatchConvoy(g,o)
    if(o.kind==='mines'){
      const enemy=nearest(g.enemies[o.team],o,m=>!m.air&&!m.dead&&!m.down)
      const sapper=nearest(g.enemies[o.team],o,m=>m.role==='engineer'&&!m.dead&&!m.down&&within(o,m,7))
      if(sapper){
        killObject(g,o,sapper);g.note(sapper.team,'工兵已清除雷场',o,'good')
      }else if(enemy&&within(o,enemy,3.7)){
        g.s.shells.push({x:o.x,y:o.y,from:pos(o),team:o.team,kind:'mines',power:176,r:6.8,due:g.s.time+.1,flight:.1})
        killObject(g,o)
      }
    }
    if(o.kind==='nest'&&o.ammo<150){
      const provider=stockNear(g,o,o.team)
      if(provider){
        const qty=Math.min(150-o.ammo,dt*20,provider.kind==='hq'?150:provider.stock)
        o.ammo+=qty;if(provider.kind!=='hq')provider.stock-=qty
      }
    }
  }
}
function stockNear(g,m,team){
  let v=nearest(g.buildings,m,b=>b.team===team&&b.built&&!b.dead&&(
    (b.kind==='hq'&&within(m,b,21))||(b.kind==='fob'&&b.stock>0&&within(m,b,17))||(m.air&&b.kind==='pad'&&within(m,b,16))))
  if(!v)v=nearest(g.active,m,b=>b.team===team&&b.role==='supply'&&!g.get(b.q).auto&&b.stock>0&&within(b,m,13))
  return v
}
function maintain(g,dt){
  for(const m of g.active){
    if(m.dead||m.down||m.inside)continue
    const t=m.team,d=ROLES[m.role],q=g.get(m.q)
    if(m.role==='supply'){
      if(within(m,g.hq(t),21))m.stock=Math.min(210,m.stock+dt*35)
      if(q.auto&&g.get(q.post)?.dead){q.auto=false;q.order='hold';m.path=[]}
    }
    if(m.ammo<d.ammo){
      const b=stockNear(g,m,t)
      if(b){
        const unlimited=b.kind==='hq'||b.kind==='pad'
        const n=Math.min(d.ammo-m.ammo,Math.ceil(d.ammo*dt*.23),unlimited?d.ammo:b.stock)
        m.ammo+=n;if(!unlimited)b.stock-=n
        if(!m.moving&&m.stance==='ready')m.stance='refill'
      }
    }
    if(m.hp<m.max){
      const health=g.buildings.some(b=>b.team===t&&b.built&&(
        (b.kind==='hq'&&within(m,b,18))||(b.kind==='clinic'&&!m.vehicle&&within(m,b,16))||
        (m.vehicle&&b.kind===(m.air?'pad':'factory')&&within(m,b,16))))
      if(health)m.hp=Math.min(m.max,m.hp+dt*(m.vehicle?12:6))
    }
    if(m.role==='engineer'&&!m.moving&&q.order==='hold'){
      const v=nearest([...g.buildings,...g.active],m,o=>o.team===t&&!o.dead&&(o.vehicle||o.built)&&o.hp<o.max&&within(o,m,o.r+5.5))
      if(v){v.hp=Math.min(v.max,v.hp+dt*4.5);m.stance='work';g.emit('repair',v,{team:t})}
    }
    if(m.role==='medic'&&!m.aid){
      const v=nearest(g.active,m,a=>!a.dead&&!a.down&&a.team===t&&!a.vehicle&&a.hp<a.max&&within(a,m,6))
      if(v){v.hp=Math.min(v.max,v.hp+dt*4.2);if(g.s.tick%10===0)g.emit('healed',v,{team:t})}
    }
    if(!m.vehicle&&!m.ammo&&g.s.tick%20===0){
      const leftover=nearest(g.s.men,m,v=>v.dead&&!v.vehicle&&v.ammo>=3&&within(m,v,5))
      if(leftover){m.ammo=Math.min(d.ammo,leftover.ammo);leftover.ammo=0}
    }
  }
}
// Once a fighting squad runs out of ammunition it may fetch a fresh load and
// return to its assigned position. Explicit player orders always interrupt this.
function resupply(g,q){
  if(q.dead||q.auto||q.inside||q.kind==='supply')return
  const members=g.members(q).filter(m=>!m.down)
  if(!members.length)return
  const armed=q.kind==='mortar'?members.filter(m=>m.role==='mortar'):members
  if(!armed.length)return
  const ratio=armed.reduce((sum,m)=>sum+m.ammo/ROLES[m.role].ammo,0)/armed.length
  if(q.rearm){
    const route=q.rearm
    const provider=g.get(route.source)
    if(!q.restock||ratio>=.77||g.s.time-route.t>50){
      g.command(q,'attack',route.post,0,true,route.bearing)
      q.drySince=null
    }else if(!provider||provider.dead||provider.stock<=0&&provider.kind!=='hq'&&provider.kind!=='pad'){
      const base=g.hq(q.team)
      g.command(q,'retreat',base,0,true)
      q.rearm={...route,source:base.id}
    }else if(provider.vehicle&&!within(q.goal,provider,7)){
      g.command(q,'retreat',provider,0,true);q.rearm=route
    }
    return
  }
  if(!q.restock||ratio>.065||!['attack','hold','focus'].includes(q.order)){q.drySince=null;return}
  q.drySince??=g.s.time
  if(g.s.time-q.drySince<3)return
  const inbound=g.buildings.find(o=>o.kind==='fob'&&o.team===q.team&&o.built&&!o.dead&&within(o,q,14)&&g.get(o.convoy)&&!g.get(o.convoy).dead)
  if(inbound&&g.s.time-q.drySince<28)return
  const providers=g.buildings.filter(o=>o.team===q.team&&!o.dead&&o.built&&(o.kind==='hq'||q.air&&o.kind==='pad'||o.kind==='fob'&&o.stock>8))
  const truck=nearest(g.active,q,o=>o.team===q.team&&o.stock>10&&o.role==='supply'&&!g.get(o.q).auto)
  if(truck)providers.push(truck)
  const pick=nearest(providers,q)
  if(!pick||within(q,pick,10))return
  const route={source:pick.id,t:g.s.time,post:pos(q.order==='hold'?q:q.goal),bearing:q.bearing}
  g.command(q,'retreat',pick,0,true)
  q.rearm=route
  g.note(q.team,UNITS[q.kind].name+' 正在回撤补弹',q)
}
export function updateEconomy(g,dt){
  const s=g.s
  structures(g,dt)
  maintain(g,dt)
  for(const q of s.squads)resupply(g,q)
  for(const side of s.sides){
    const t=side.id,controlled=s.points.filter(p=>p.owner===t).length
    side.income=3+controlled*1.25
    side.money=Math.min(1800,side.money+side.income*dt)
    const queue=side.queue
    if(!queue.length)continue
    const item=queue[0]
    item.rem-=dt
    if(item.rem>0)continue
    queue.shift()
    const forward=nearest(g.buildings,side.rally||{x:120,y:90},o=>o.team===t&&o.kind==='fob'&&o.stock>0&&o.built&&!o.dead)
    const origin=forward||g.hq(t)
    const out=offset(origin,angle(origin,side.rally||{x:120,y:90})+g.rand()*.8-.4,origin.r+4)
    const q=g.spawn(t,item.kind,g.nav.nearestFree(out,UNITS[item.kind].vehicle))
    if(forward)forward.stock=Math.max(0,forward.stock-14)
    if(side.rally)g.command(q,'attack',side.rally)
    g.note(t,UNITS[item.kind].name+' 已就绪',q,'good')
  }
}
export function updateControl(g,dt){
  const s=g.s
  for(const p of s.points){
    const count=[0,0]
    for(const m of g.active){
      if(m.dead||m.down||m.air||m.inside||m.role==='supply'||!within(m,p,12))continue
      count[m.team]+=m.vehicle?1.7:1
    }
    p.contested=count[0]>0&&count[1]>0
    if(!p.contested&&(count[0]||count[1])){
      const t=count[0]?0:1,dir=t===0?1:-1
      p.progress=clamp(p.progress+dt*dir*(.095+Math.min(6,count[t])*.025),-1,1)
      if(p.owner===1-t&&p.progress*dir>=0){
        p.owner=-1;g.note(1-t,SIGNALS[p.i]+' · '+p.name+' 失守',p,'danger')
      }
      if(p.owner!==t&&p.progress*dir>=1){
        p.owner=t;g.side(t).stats.captures++
        g.note(-1,SIGNALS[p.i]+' · '+p.name+' 已被'+(t?'红方':'蓝方')+'控制',p,t?'red':'blue')
      }
    }
    if(p.owner>=0&&!p.contested&&['front','watch'].includes(s.config.mode)){
      const side=g.side(p.owner)
      side.score=Math.min(s.config.goal,Math.round((side.score+dt)*10)/10)
      if(side.score>=s.config.goal)g.finish(p.owner,'信标积分达到 '+s.config.goal)
    }
  }
  if(s.lesson?.n===5){
    const b=s.points[1],step=s.lesson
    step.hold=b.owner===0&&!b.contested?step.hold+dt:0
    if(step.hold>=5)g.finish(0,'演练完成，渡口已控制')
  }
  if(s.config.mode==='hold'&&s.wave>=6&&g.squads(1).every(q=>q.guard||q.auto))g.finish(0,'成功抵御六波进攻')
}

function wave(g){
  const s=g.s,level=s.config.level
  if(s.wave<6&&s.time>=s.nextWave){
    s.wave++
    const list=['rifle','rifle','rocket','ifv','tank','mortar','heli','rifle']
    const count=Math.min(list.length,1+Math.floor(s.wave*.84)+level)
    for(let i=0;i<count;i++){
      const kind=list[i],entry=sidePos(1,41+i%3*3,60+(i*27+s.wave*11)%62)
      const q=g.spawn(1,kind,g.nav.nearestFree(entry,!!UNITS[kind].vehicle))
      g.command(q,'attack',g.hq(0))
    }
    s.nextWave=s.time+64-level*4
    g.note(0,'第 '+s.wave+' / 6 波敌军已出动',g.hq(1),'danger')
  }
  if(s.tick%60===1)for(const q of g.squads(1)){
    if(q.guard||q.auto||q.rearm)continue
    if(q.order==='hold'||s.time-q.since>22){
      // The first soldier may have been removed well before this save was made.
      const m=g.members(q).find(soldier=>!soldier.down)
      if(!m)continue
      if(m.ammo<=0&&!within(m,g.hq(1),23))g.command(q,'retreat',sidePos(1,40,90))
      else g.command(q,'attack',g.hq(0))
    }
  }
}
function trySite(g,t,k,locations){
  for(const loc of locations){
    if(!g.issue(t,{type:'build',kind:k,p:loc}))return true
  }
  return false
}
function aiDevelopment(g,t,level){
  const side=g.side(t),s=g.s,ai=side.ai,units=g.squads(t).filter(q=>!q.auto)
  const has=k=>g.buildings.some(o=>o.kind===k&&!o.dead&&o.team===t)
  if(s.time>=ai.build){
    ai.build=s.time+10
    const want=!has('camp')?'camp':!has('factory')?'factory':!has('fob')?'fob':!has('nest')?'nest':!has('pad')?'pad':!has('clinic')?'clinic':null
    if(want&&side.money>=BUILD[want].cost&&units.some(q=>q.kind==='sapper'&&q.order!=='build')){
      const locations=want==='fob'||want==='nest'?[[61,81],[66,98],[57,96],[64,72],[51,105],[46,75]]:[[18,70],[32,108],[16,118],[43,112],[42,66],[18,89]]
      const crew=units.find(q=>q.kind==='sapper'&&q.order!=='build')
      if(crew)trySite(g,t,want,locations.map(([x,y])=>sidePos(t,x,y)))
    }
  }
  if(s.time<ai.next||side.queue.length>=2||units.length>=([8,13,17][level]))return
  const needs=k=>!units.some(q=>q.kind===k)&&!side.queue.some(q=>q.kind===k)
  const enemyArmor=g.enemies[t].some(b=>b.vehicle&&!b.air&&b.role!=='supply'&&g.visible(t,b))
  let kind=needs('sapper')?'sapper':needs('aid')?'aid':needs('rifle')?'rifle':needs('rocket')&&enemyArmor?'rocket':
    needs('tank')&&g.has(t,'factory')?'tank':needs('heli')&&g.has(t,'pad')?'heli':
    ['rifle','rifle','rocket','ifv','recon','mortar','tank'][Math.floor(g.rand()*7)]
  const requires=UNITS[kind].need
  if(requires&&!g.has(t,requires))kind='rifle'
  if(!g.issue(t,{type:'train',kind}))ai.next=s.time+[24,14,9][level]
}
function aiOrders(g,t,level){
  const s=g.s,side=g.side(t),ai=side.ai
  const squads=g.squads(t).filter(q=>!q.auto&&!q.inside)
  const hq=g.hq(t),targetHQ=g.hq(1-t)
  const threats=g.enemies[t].filter(m=>!m.dead&&g.visible(t,m))
  const danger=nearest(threats,hq,m=>within(m,hq,47))
  const chosen=s.points.map(()=>0)
  for(const q of squads)if(q.order==='attack'||q.order==='hold'){
    const flag=nearest(s.points,q.goal)
    if(flag&&within(q.goal,flag,16))chosen[flag.i]++
  }
  const siege=s.config.mode==='siege'
  const owns=s.points.filter(p=>p.owner===t).length
  for(const q of squads){
    if(q.rearm||q.order==='build'||(q.kind==='sapper'&&s.time<70))continue
    const men=g.members(q).filter(b=>!b.down)
    if(!men.length)continue
    const critical=men.every(m=>m.ammo<=0)||men.reduce((n,m)=>n+m.hp/m.max,0)/men.length<.24
    const heal=q.order==='retreat'&&!within(q,hq,22)
    if(critical||heal){
      if(q.order!=='retreat'&&!within(q,hq,18))g.command(q,'retreat',sidePos(t,38,88+g.rand()*8))
      continue
    }
    if(q.order==='retreat'&&men.some(m=>m.hp<m.max*.72))continue
    if(q.kind==='sapper'&&!danger&&s.time<150)continue
    if(danger&&(within(q,hq,67)||q.number%3===1)){
      if(!within(q.goal,danger,12))g.command(q,'attack',danger)
      continue
    }
    if(q.kind==='aid'){
      const casualty=nearest(g.alive,q,m=>m.team===t&&m.down&&!m.dead)
      if(casualty){
        if(!within(q,casualty,20))g.command(q,'attack',casualty)
        continue
      }
      const buddy=nearest(squads,q,b=>!b.vehicle&&b.kind==='rifle')
      if(buddy&&!within(q.goal,buddy.goal,13))g.command(q,'attack',offset(buddy.goal,t?0:Math.PI,6))
      continue
    }
    if(s.time-q.since<8&&q.order!=='hold')continue
    if(q.order==='attack'&&s.time-q.since<28&& !within(q,q.goal,10))continue
    if(men.some(m=>m.fireAt)&&s.time-q.since<22)continue
    if((siege&&(owns>=1||s.time>52)&&q.number%4!==0)||(owns===3&&q.number%2===0)||q.air){
      g.command(q,'attack',targetHQ)
      continue
    }
    const at=nearest(s.points,q,p=>within(q,p,13))
    if(at&&(at.owner!==t||chosen[at.i]<2||at.contested))continue
    let best=null,cost=Infinity
    for(const p of s.points){
      const expense=dist(q,p)*.38+chosen[p.i]*21+(p.owner===t?27:0)+(p.contested?-15:0)+g.rand()*(level===0?35:8)
      if(expense<cost){cost=expense;best=p}
    }
    if(best){
      const dest=offset(best,g.rand()*6.28,g.rand()*5.2)
      chosen[best.i]++;g.command(q,'attack',dest)
    }
  }
  if(level&&s.time>=ai.support&&side.money>132&&threats.length){
    const cluster=threats.reduce((best,m)=> {
      const n=threats.filter(b=>within(b,m,12)).length
      return n>best.n?{n,p:m}:best
    },{n:0})
    if(cluster.n>=4&&!g.issue(t,{type:'support',kind:'barrage',p:pos(cluster.p)}))ai.support=s.time+(level===2?77:120)
    else ai.support=s.time+12
  }
}
export function stepAI(g){
  const s=g.s
  if(s.network==='duel'||s.lesson)return
  if(s.config.mode==='hold'){wave(g);return}
  for(const t of s.config.mode==='watch'?[0,1]:[1]){
    const level=s.config.level,ai=g.side(t).ai
    if(s.time<[20,9,3][level]||s.time<ai.think)continue
    ai.think=s.time+[7,4,2.5][level]
    aiDevelopment(g,t,level)
    aiOrders(g,t,level)
  }
}
