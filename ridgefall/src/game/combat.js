import {DT,ROLES,BUILD,UNITS,home,clamp,dist2,dist,angle,lerp,offset,within,pos,nearest,segment} from './data.js'
import {inMap} from './terrain.js'

export function refreshVision(g){
  g.vision=[[],[]]
  for(const m of g.alive)if(!m.dead && (!m.inside || g.get(m.inside)?.kind==='house')){
    g.vision[m.team].push({id:m.inside||m.id,x:m.x,y:m.y,sight:m.down?8:m.spot+(m.inside?7:0),air:m.air})
  }
  for(const o of g.buildings)if(o.built&&!o.dead&&o.kind!=='mines'){
    g.vision[o.team].push({id:o.id,x:o.x,y:o.y,sight:o.kind==='nest'?44:o.kind==='hq'||o.kind==='fob'?40:17})
  }
}
function sight(g,a,b){
  if(!a.air&&!b.air&&!g.nav.clear(a,b,g.nav.block,a.inside||a.id,b.id))return false
  if(!within(a,b,5)&&g.s.clouds.some(c=>within(c,segment(c,a,b),c.r)))return false
  return true
}
function frontOf(p,o,enemy){
  return (p.x-o.x)*(enemy.x-o.x)+(p.y-o.y)*(enemy.y-o.y)<.22
}
function protectedBy(g,m,enemy){
  const o=g.get(m.cover)
  if(!o||o.dead||!within(m,o,o.r+2.35))return 0
  if(o.kind==='trench')return .68
  if(!frontOf(m,o,enemy))return .04
  return o.high?.59:o.kind==='tree'?.34:.49
}
function findCover(g,m,enemy,radius,avoid){
  let best=null,score=-Infinity
  for(const o of g.nav.near(m,radius+4)){
    if(o.id===avoid||o.built===false||o.dead||o.hp<=0)continue
    const ditch=o.kind==='trench'
    const heading=angle(enemy,o)
    const loc=ditch?pos(o):offset(o,heading,o.r+.92)
    let p=g.nav.open(loc)?loc:g.nav.nearestFree(loc)
    if(!within(m,p,radius)||(!ditch&&!frontOf(p,o,enemy)))continue
    if(!g.nav.clear(m,p,g.nav.walk))continue
    if(g.active.some(a=>a!==m&&!a.air&&within(p,a,1.12)))continue
    const weight=(ditch?6:o.kind==='tree'?2.7:4.8)-dist(m,p)*.43-
      (o.high&&!g.nav.clear(p,enemy,g.nav.block,o.id,enemy.id)?1:0)
    if(weight>score){best={p,id:o.id};score=weight}
  }
  return best
}
function seekCover(g,m,threat){
  if(m.vehicle||m.inside||m.aid||!threat)return
  const o=g.get(m.cover)
  if(o&&!o.dead&&within(m,o,o.r+2.4)&&(o.kind==='trench'||frontOf(m,o,threat)))return
  const choice=findCover(g,m,threat,6.5)
  if(choice){
    m.cover=choice.id
    if(!within(m,choice.p,.62))g.steer(m,choice.p)
  }else m.cover=0
}
function move(g,m,speed=1){
  while(m.path.length>1&&within(m,m.path[0],.86)&&g.nav.clear(m,m.path[1],m.vehicle?g.nav.drive:g.nav.walk))m.path.shift()
  const p=m.path[0], d=ROLES[m.role]
  m.moving=false
  if(!p)return
  if(m.navChanged&&m.heading){g.steer(m,m.heading,true);m.navChanged=false;return}
  const t=angle(m,p), distance=dist(m,p)
  const suppression=m.vehicle?1:m.pin>.88?.3:1-m.pin*.42
  const step=Math.min(distance,DT*d.speed*speed*suppression*(m.air?1:g.nav.rate(m,m.vehicle)))
  const next=offset(m,t,step)
  if(!m.air && !g.nav.open(next,m.vehicle) && g.nav.open(m,m.vehicle)){
    if(g.s.time>=(m.repath||0)){g.steer(m,m.heading||p,true);m.repath=g.s.time+1}
    return
  }
  if(distance<step+.025){m.path.shift();m.x=p.x;m.y=p.y}
  else{m.x=next.x;m.y=next.y}
  m.facing=t;m.moving=true;m.step+=step
  if(!m.fireAt)m.aim=t
  if(m.cover&&g.get(m.cover)&&!within(m,g.get(m.cover),g.get(m.cover).r+3.6))m.cover=0
  if(m.vehicle&&!m.air&&g.s.tick%3===0){
    if(m.role!=='supply'&&g.nav.rate(m,false)<.5)for(const o of g.buildings){
      if(o.kind==='wire'&&!o.dead&&within(o,m,2.45))killObject(g,o,m)
    }
    for(const o of g.nav.near(m,2.4)){
      if(['tree','crate','barrel','wall'].includes(o.kind))killObject(g,o,m)
    }
  }
}
function dodge(g,m){
  if(m.vehicle||m.inside||m.aid||m.dodge>g.s.time)return
  const danger=g.s.shells.find(b=>b.kind==='grenade'&&b.due-g.s.time>.36&&within(m,b,5.5))
  if(!danger||g.rand()>.62)return
  const p=offset(m,angle(danger,m),4)
  if(inMap(p)&&g.nav.open(p)){m.cover=0;m.dodge=danger.due+.6;g.steer(m,p,true);m.stance='evade'}
}
function selectTarget(g,m,weapon,focus){
  if(!weapon.damage||m.down||m.aid)return null
  let best=null,bestScore=Infinity
  function evaluate(v){
    if(!v||v.dead||v.down||v.inside||v.team===m.team||v.hp<=0||v.kind==='mines')return
    const distTo=Math.max(0,dist(m,v)-(v.r||0))
    if(distTo>weapon.range+(m.inside?4:0)||distTo<(weapon.min||0))return
    if(v.air&&(weapon.arc||m.role==='tank'||m.role==='engineer'||m.role==='medic'))return
    if(weapon.arc?!g.visible(m.team,v):!sight(g,m,v))return
    const fort=v.kind!=='unit'&&v.kind!=='drone',hard=fort||v.vehicle
    let w=distTo+ (hard?(weapon.ap?-16:12):0)+(fort?14:0)
    if(fort&&(v.kind==='nest'||v.kind==='hq'||v.occupied))w-=13
    if(v.kind==='drone')w-=24
    if(v.id===focus)w-=100
    if(m.fireAt===v.id)w-=6
    if(v.role==='supply'&&weapon.ap)w-=4
    if(w<bestScore){best=v;bestScore=w}
  }
  if(focus)evaluate(g.get(focus))
  if(best?.id===focus)return best
  for(const b of g.enemies[m.team])evaluate(b)
  for(const b of g.s.drones)evaluate(b)
  for(const o of g.buildings)if(o.team!==m.team&&o.kind!=='trench'&&o.kind!=='wire'&&o.kind!=='tunnel')evaluate(o)
  for(const q of g.s.squads)if(q.team!==m.team&&q.inside&&g.get(q.inside)?.kind==='house')evaluate(g.get(q.inside))
  return best
}

function medicWork(g,m,q){
  let patient=g.get(m.aid)
  const now=g.s.time
  if(patient&&(patient.dead||!patient.down||patient.rescuer!==m.id||!within(m,patient,30))){
    g.abandon(m);patient=null
  }
  const trained=m.role==='medic'
  if(!patient&&(g.s.tick+m.id)%6===0){
    patient=nearest(g.alive,m,b=>b.down&&!b.dead&&b.team===m.team&&!b.rescuer&&
      within(m,b,trained?26:9)&&(trained||b.q===m.q))
    if(patient){
      m.aid=patient.id;patient.rescuer=m.id;m.fireAt=0;m.cover=0;m.treat=0;m.drag=null
      g.steer(m,patient,true)
    }
  }
  if(!patient)return false
  if(!m.drag&&!m.treat&&!within(m,patient,2)){
    m.stance='aid'
    if(!m.path.length){
      if(within(m,patient,3.35)){m.x=patient.x;m.y=patient.y}
      else{g.abandon(m);return false}
    }
    move(g,m,1.18)
    return true
  }
  if(!m.drag&&!m.treat&&now-patient.lastHit<11){
    const threat=nearest(g.enemies[m.team],m,b=>!b.dead&&!b.down)
    if(threat&&within(threat,m,45)){
      const safe=findCover(g,m,threat,6.5)
      let back=safe?.p||offset(m,angle(threat,m),3.25)
      if(within(m,back,1.4)||!g.nav.open(back))back=null
      if(back){
        m.drag=back;m.cover=safe?.id||0;g.steer(m,back,true)
        g.emit('drag',m,{team:m.team})
      }
    }
  }
  if(m.drag&&m.path.length&&!within(m,m.drag,.48)){
    m.stance='drag';move(g,m,.68)
    patient.x=m.x-Math.cos(m.facing)*.82;patient.y=m.y-Math.sin(m.facing)*.82
    patient.facing=m.facing+Math.PI
    return true
  }
  m.drag=null;m.stance='heal';m.path=[];m.treat+=DT;m.aim=angle(m,patient)
  if(m.treat>=(trained?2.5:5)){
    patient.down=0;patient.hp=Math.round(patient.max*(trained?.68:.39));patient.revives++
    patient.stance='ready';patient.pin=.18;patient.rescuer=0;patient.fireAt=0
    patient.path=[];patient.cover=0
    const squad=g.get(patient.q)
    // Rejoin the most recent squad order even if it was issued during evacuation.
    if(squad&&squad.order!=='hold'){
      patient.anchor=patient.anchor||pos(squad.goal)
      g.steer(patient,patient.anchor,true)
    }else{
      const back=squad&&!within(squad,patient,10)?g.nav.nearestFree(squad):pos(patient)
      patient.anchor=back
      if(!within(back,patient,1.2))g.steer(patient,back,true)
    }
    g.side(m.team).stats.saved++
    g.emit('healed',patient,{team:m.team})
    g.abandon(m);m.stance='ready'
  }
  return true
}
function squadState(g,q){
  const s=g.s, men=g.members(q),ready=men.filter(m=>!m.down)
  if(!men.length){q.dead=true;return}
  const group=ready.length?ready:men
  q.x=group.reduce((x,m)=>x+m.x,0)/group.length
  q.y=group.reduce((y,m)=>y+m.y,0)/group.length
  if(!ready.length)return
  if(q.order==='hold'&&q.pending?.length&&!q.rearm&&!q.inside){
    const next=q.pending.shift()
    g.command(q,next.action,next.p,0,true,next.bearing)
  }
  const obj=g.get(q.target)
  if(q.inside){
    const o=g.get(q.inside)
    if(!o||o.dead){g.unload(q);return}
    q.x=o.x;q.y=o.y
    for(const m of men){m.x=q.x;m.y=q.y}
    return
  }
  if(q.target&&(!obj||obj.dead||obj.down)){
    g.command(q,'hold',q)
    return
  }
  if(q.order==='build'){
    if(!obj||obj.built){g.command(q,'hold',q);return}
    const here=ready.filter(m=>within(m,obj,obj.r+3.25))
    if(here.length){
      const delta=DT*(q.kind==='sapper'?1.6:.88)/obj.work
      obj.progress=clamp(obj.progress+delta,0,1)
      obj.hp=Math.min(obj.max,obj.hp+obj.max*.78*delta)
      if(obj.progress>=1){
        obj.built=true;g.dirty=true
        const next=g.get(q.tasks?.[1])
        if(next){q.tasks.shift();g.command(q,'build',next,next.id)}
        else{
          g.side(q.team).stats.built++
          g.note(q.team,BUILD[obj.kind].name+' 已完工',obj,'good')
          g.command(q,'hold',q)
          if(obj.kind==='trench')g.command(q,'move',obj)
        }
        if(obj.kind==='clinic'){
          const tile=g.nav.nearestFree(offset(obj,0,obj.r+1.9))
          g.spawn(obj.team,'aid',tile,{station:obj.id})
        }
      }
    }
    return
  }
  if(q.order==='garrison'||q.order==='board'||q.order==='tunnel'){
    if(q.order==='board'&&s.tick%10===0&&!within(q.goal,obj,2))g.command(q,'board',obj,obj.id)
    if(ready.some(m=>within(m,obj,obj.r+2.5))&&ready.length===men.length){
      if(q.order==='tunnel'){
        const out=g.exitFor(obj)
        const dst=out?g.nav.nearestFree(offset(out,0,3)):null
        if(dst){
          for(const m of ready)Object.assign(m,g.nav.nearestFree(offset(dst,m.num*1.4,2)))
          Object.assign(q,dst)
          g.emit('tunnel',q,{team:q.team})
        }
        g.command(q,'hold',q)
      }else{
        const occupants=s.squads.filter(a=>a.inside===obj.id&&!a.dead)
        if(occupants.length<(q.order==='board'?2:1)){
          q.inside=obj.id;q.order='hold';q.target=0
          for(const m of men){
            g.abandon(m);Object.assign(m,{inside:obj.id,x:obj.x,y:obj.y,path:[],cover:0,fireAt:0})
          }
        }else g.command(q,'hold',q)
      }
    }
    return
  }
  if(q.order==='repair'){
    if(obj.hp>=obj.max){g.command(q,'hold',q);return}
    if(ready.some(m=>within(m,obj,obj.r+3))){
      obj.hp=Math.min(obj.max,obj.hp+DT*15)
      if(s.tick%6===0)g.emit('repair',obj,{team:q.team})
    }else if(s.tick%15===0)g.command(q,'repair',obj,obj.id)
    return
  }
  if(q.order==='focus'){
    if(!g.visible(q.team,obj)){g.command(q,'attack',q.goal);return}
    if(!within(obj,q.goal,4)&&s.tick%8===0)g.command(q,'focus',obj,obj.id)
  }
  if(['move','attack','retreat'].includes(q.order)&&ready.every(m=>!m.path.length&&!m.aid)&&
    (within(q,q.goal,8.2)||s.time-q.since>55)){
    q.order='hold';q.goal=pos(q);q.target=0;q.arrived=s.time
  }
}
function advanceOne(g,m){
  const q=g.get(m.q), now=g.s.time
  m.moving=false
  if(m.dead)return
  if(m.down){
    if(now>=m.down)killObject(g,m,g.get(m.attacker))
    return
  }
  m.pin=clamp(m.pin-DT*.125,0,1)
  m.cd=Math.max(0,m.cd-DT)
  if(m.inside&&g.get(m.inside)?.kind!=='house')return
  const d=ROLES[m.role], posture=q.order
  if(!m.inside&&!m.vehicle){
    if((g.s.tick+m.id)%3===0)dodge(g,m)
    if(m.dodge>now){move(g,m,1.4);return}
    if(!['move','retreat','build','repair','board','tunnel','garrison'].includes(posture)&&medicWork(g,m,q))return
    const site=g.get(q.target)
    if((posture==='build'||posture==='repair')&&site&&within(m,site,site.r+3.3)){
      m.path=[];m.fireAt=0;m.aim=angle(m,site);m.stance='work'
      return
    }
  }
  const aimed=posture==='focus'?q.target:0
  const walking=['move','retreat','build','convoy','board','garrison','tunnel','repair'].includes(posture)
  let target=g.get(m.fireAt)
  if(now>=m.nextDecide||target?.dead||target?.down){
    target=m.ammo>0&&(q.doctrine!=='silent'||aimed)?selectTarget(g,m,d,aimed):null
    m.fireAt=target?.id||0;m.nextDecide=now+.32+(m.id%3)*.08
    if(!walking&&!m.vehicle&&!m.inside&&q.doctrine!=='fixed'){
      if(target||now-m.lastHit<4){
        const threat=target||g.get(m.attacker)
        if(!m.coverUntil||now>=m.coverUntil){
          if(target&&posture!=='hold'&&!m.cover)m.path=[]
          seekCover(g,m,threat);m.coverUntil=now+1.5
        }
      }else if(!m.path.length&&!m.cover){
        const ditch=g.nav.near(m,4.4).find(o=>o.kind==='trench')
        if(ditch){m.cover=ditch.id;g.steer(m,ditch)}
      }
    }
  }
  if(target)m.aim=angle(m,target)
  if(m.inside){m.stance='house';return}
  if(posture==='attack'||posture==='focus'){
    if(!target&&!m.path.length&&!within(m,q.goal,5)&&now>(m.retry||0)){
      m.cover=0;g.steer(m,m.anchor||q.goal,true);m.retry=now+2
    }
  }
  if(target&&!walking&&(!m.cover||m.vehicle))m.path=[]
  if(!m.path.length&&walking&&m.anchor&&!within(m,m.anchor,2.5)&&now>(m.retry||0)){
    g.steer(m,m.anchor,true);m.retry=now+2.5
  }
  move(g,m)
  // Turrets track targets independently while the hull turns to present its armor.
  if(!m.moving&&q.bearing!==undefined&&m.anchor&&within(m,m.anchor,3.5)){
    const delta=q.bearing-m.facing,step=(m.vehicle?2.2:5)*DT
    m.facing+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-step,step)
    if(!target)m.aim=m.facing
  }
  m.stance=m.pin>.76?'pinned':m.moving?'move':target?'fire':m.cover?'cover':'ready'
}
function separate(g){
  // A small spatial hash keeps overlapping soldiers apart without pushing them through buildings.
  const cells=new Map()
  for(const m of g.active){
    if(m.air||m.inside||m.down||m.aid||m.dead)continue
    const i=Math.floor(m.x/4)+Math.floor(m.y/4)*80
    for(const j of [i-81,i-80,i-79,i-1,i,i+1,i+79,i+80,i+81]){
      const bin=cells.get(j)
      if(!bin)continue
      for(const b of bin){
        const r=(m.vehicle?1.84:.76)+(b.vehicle?1.84:.76)
        if(!within(m,b,r))continue
        const d=dist(m,b),t=d<.01?m.id:angle(b,m)
        const force=Math.min(m.moving||b.moving?.19:.32,(r-d)*.38)
        for(const who of [m,b]){
          const push=(who===m?force:-force)*(who.moving?.55:1)
          const p=offset(who,t,push*(who.vehicle&&(!m.vehicle||!b.vehicle)?.18:1))
          if(g.nav.open(p,who.vehicle)){who.x=p.x;who.y=p.y}
        }
      }
    }
    if(!cells.has(i))cells.set(i,[])
    cells.get(i).push(m)
  }
}
function advanceDrones(g){
  const s=g.s
  for(const d of s.drones){
    if(d.dead)continue
    const f=clamp((s.time-d.launched)/d.flight,0,1)
    const p=lerp(d.from,d.goal,f)
    d.x=p.x;d.y=p.y;d.alt=1.5+8*Math.min(1,5*f,(1-f)*5)
    if(f>=1){
      d.dead=true
      s.shells.push({...pos(d),team:d.team,kind:'drone',power:142,r:4.8,from:d.from,flight:.1,due:s.time})
    }
  }
  if(s.drones.some(d=>d.dead))s.drones=s.drones.filter(d=>!d.dead)
}
export function advanceUnits(g){
  advanceDrones(g)
  for(const q of g.s.squads)if(!q.dead)squadState(g,q)
  for(const m of g.alive)advanceOne(g,m)
  separate(g)
}

export function killObject(g,v,src){
  if(!v||v.dead)return
  const team=src?.team??v.attackerTeam
  v.dead=true;v.death=g.s.time;v.hp=0
  if(v.kind==='drone'){
    g.emit('blast',v,{size:2.7})
    g.note(v.team,'巡飞无人机被拦截',v,'danger')
    return
  }
  const prop=v.kind!=='unit',building=prop&&v.team!==undefined
  if(prop||v.vehicle){
    for(const q of g.s.squads)if(q.inside===v.id){
      g.unload(q)
      for(const m of g.members(q))damage(g,m,44,src,true)
    }
  }
  if(prop){
    g.dirty=true
    if(v.kind==='hq')g.finish(1-v.team,'指挥部被摧毁')
    if(building&&v.kind!=='mines'&&v.kind!=='wire'&&v.kind!=='trench')g.note(v.team,BUILD[v.kind].name+' 被摧毁',v,'danger')
    if(v.high)g.emit('blast',v,{size:v.r*1.6})
    if(v.kind==='tree')g.emit('fall',v)
    return
  }
  g.abandon(v)
  const medic=g.get(v.rescuer)
  if(medic)g.abandon(medic)
  const q=g.get(v.q)
  if(team!==undefined&&team!==v.team){
    g.side(team).stats.kills++
    if(src?.q){
      src.kills++
      const sq=g.get(src.q)
      if(sq)sq.kills++
    }
  }
  g.side(v.team).stats.loss++
  if(v.vehicle){
    g.emit('blast',v,{size:6})
    g.add({kind:'wreck',x:v.x,y:v.y,r:1.9,hp:120,max:120,rot:v.facing,model:v.role,death:g.s.time},g.s.props)
    g.dirty=true
  }
  if(!g.members(q).length){
    q.dead=true
    if(!q.auto)g.note(q.team,UNITS[q.kind].name+' '+String(q.number).padStart(2,'0')+' 失联',q,'danger')
    else g.note(q.team,'运输车损失，补给延误',q,'danger')
  }
}
function damage(g,v,power,src,blast=false){
  if(v.dead||v.down)return
  if(v.kind==='unit'&&src){
    v.attacker=src.id;v.attackerTeam=src.team
    v.lastHit=g.s.time
    if(!v.vehicle)v.pin=clamp(v.pin+(blast?.48:.17),0,1)
  }
  v.hp-=power
  if(v.hp>0)return
  if(v.kind==='unit'&&!v.vehicle&&!v.inside&&v.revives<2){
    v.hp=0;v.down=g.s.time+24;v.path=[];v.moving=false;v.fireAt=0;v.stance='down'
    g.abandon(v)
    g.emit('down',v,{team:v.team})
    return
  }
  killObject(g,v,src)
}
function armorScale(v,d,src){
  if(v.kind==='drone')return .73
  if(v.kind!=='unit')return d.ap?1.35:d.arc?.8:v.high?.2:.56
  if(!v.vehicle)return 1
  if(v.air)return d.ap?1:.44
  const hitSide=src?Math.cos(angle(v,src)-v.facing):1
  return (d.ap?1:ROLES[v.role].armor||.74)*(hitSide<-.35?1.47:hitSide<.5?1.18:1)
}
function shoot(g,m,target,d){
  const s=g.s
  if(target.dead||target.down||target.inside||(!d.arc&&!sight(g,m,target))||!within(m,target,d.range+(target.r||0)+(m.inside?4:.6)))return
  const veteran=Math.min(m.kills||0,5)
  const moving=m.moving&&(!m.vehicle||m.role==='tank')
  if(d.arc&&moving)return
  m.aim=angle(m,target)
  m.lastShot=s.time
  m.cd=d.cycle*(.88+g.rand()*.24)*(1+(m.pin||0)*.78)/(1+veteran*.035)
  if(m.kind!=='hq')m.ammo--
  const range=dist(m,target)/d.range
  const cover=protectedBy(g,target,m)
  const accuracy=clamp((target.kind==='drone'?.43:1)*(d.accuracy+veteran*.036+(target.vehicle||target.kind!=='unit'?.18:0))*
    (1.1-range*.21)*(moving?.57:1)*(1-(m.pin||0)*.48)*(1-cover*.86),.065,.98)
  const hit=g.rand()<accuracy
  const to=hit?pos(target):offset(target,g.rand()*6.28,1.6+g.rand()*(d.blast?4.2:2.4))
  const gun=m.role||m.kind
  if(d.blast){
    const t=d.arc?1.8:.15+range*.42
    s.shells.push({...to,from:pos(m),src:m.id,team:m.team,kind:gun,r:d.blast,power:d.damage,due:s.time+t,flight:t,hit:hit?target.id:0})
    g.emit('shot',m,{team:m.team,to,gun,src:m.id,target:target.id,heavy:true})
  }else{
    g.emit('shot',m,{team:m.team,to,gun,src:m.id,target:target.id,hit})
    if(target.kind==='unit'&&!target.vehicle){
      target.pin=clamp(target.pin+(d.pin||.076)*(1-cover*.55),0,1)
      if(!hit){target.attacker=m.id;target.lastHit=s.time}
    }
    if(hit)damage(g,target,d.damage*(.85+g.rand()*.3)*armorScale(target,d,m)*(1-cover*.36),m)
    else if(cover&&g.rand()<.25){
      const shield=g.get(target.cover)
      if(shield)damage(g,shield,d.damage*.3,m)
    }
  }
}
export function fireWeapons(g){
  for(const m of g.alive){
    if(!m.fireAt||m.cd>0||m.dead||m.down||m.aid||m.ammo<=0||m.dodge>g.s.time||m.stance==='work')continue
    if(m.inside&&g.get(m.inside)?.kind!=='house')continue
    const v=g.get(m.fireAt)
    if(v)shoot(g,m,v,ROLES[m.role])
  }
  for(const o of g.buildings){
    if(!o.built||o.dead||!['nest','hq'].includes(o.kind))continue
    o.cd=Math.max(0,o.cd-DT)
    if(o.cd>0||(o.kind==='nest'&&o.ammo<=0))continue
    const d=ROLES[o.kind]
    const t=selectTarget(g,o,d)
    if(t)shoot(g,o,t,d)
    else o.cd=.35
  }
}
export function resolveShells(g){
  const {s}=g
  if(s.shells.length===0)return
  const remain=[]
  for(const b of s.shells){
    if(b.due>s.time){remain.push(b);continue}
    const source=g.get(b.src)||{team:b.team,x:b.from.x,y:b.from.y}
    const d=ROLES[b.kind]||{ap:true}
    g.emit('blast',b,{size:b.r,team:b.team,gun:b.kind})
    if(b.r>=3.5)s.scars.push({x:b.x,y:b.y,r:b.r*.62,t:s.time})
    const target=g.get(b.hit)
    if(target?.air&&!target.dead)damage(g,target,b.power,source,true)
    for(const m of g.alive){
      if(m.dead||m.down||m.inside||m.air)continue
      const edge=dist(m,b)-m.r
      if(edge>b.r)continue
      const cover=protectedBy(g,m,b)
      const scale=armorScale(m,d,source)*(m.team===b.team?(b.kind==='barrage'||b.kind==='grenade'?.65:.16):1)
      damage(g,m,b.power*scale*clamp(1-edge/b.r,.13,1)*(1-cover*.72),source,true)
    }
    for(const o of s.props){
      if(o.dead||!within(b,o,b.r+o.r))continue
      const ratio=clamp(1-(dist(b,o)-o.r)/b.r,.15,1)
      damage(g,o,b.power*ratio*armorScale(o,d,source)*(o.team===b.team?.35:1),source,true)
    }
  }
  s.shells=remain
}
