import {W,H,normalize,home,sidePos,BUILD,UNITS,ROLES,SUPPORT,clamp,dist,within,angle,offset,pos,lerp,nearest,formationSlot} from './data.js'
import {terrain,Navigation,water,inMap,onBridge} from './terrain.js'
import {advanceUnits,fireWeapons,resolveShells,killObject,refreshVision} from './combat.js'
import {updateEconomy,stepAI,updateControl} from './strategy.js'

const at=p=>({x:clamp(p.x,1,W-1),y:clamp(p.y,1,H-1)})
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&inMap(p)
const serial = 3
export class Game {
  constructor(options={},saved){
    this.events=[]
    if(saved && saved.serial!==serial)throw new Error('阶段存档与当前版本不兼容')
    const config=normalize(options)
    this.s=saved||{
      ...terrain(config),config,serial,tick:0,time:0,random:config.seed,
      squads:[],men:[],clouds:[],shells:[],scars:[],scans:[],drones:[],winner:-1,reason:'',wave:0,nextWave:30,
      sides:[0,1].map(i=>({id:i,faction:i?config.enemy:config.faction,money:310,score:0,queue:[],rally:null,
        cd:{scan:0,smoke:0,barrage:0,drone:0},spawn:0,number:0,income:3,log:[],ai:{think:6,next:12,build:14,support:48},
        stats:{kills:0,loss:0,saved:0,built:0,captures:0,spent:0,delivered:0}}))
    }
    if(!saved&&config.mode==='practice'){
      this.s.lesson={n:0,hold:0}
      this.s.sides[0].money=870
    }
    this.s.drones??=[]
    this.byId=new Map()
    this.dirty=false
    for(const item of [...this.s.props,...this.s.men,...this.s.squads,...this.s.drones])this.byId.set(item.id,item)
    if(!saved){
      for(const t of [0,1]){
        const h=this.prop(t,'hq',home(t))
        this.s.sides[t].hq=h.id
        const start=sidePos(t,19,103)
        this.prop(t,'camp',start)
        if(config.mode==='hold'&&t===1)this.prop(1,'factory',sidePos(1,20,75))
      }
    }
    this.nav=new Navigation(this.s)
    if(!saved){
      for(const team of [0,1]){
        const roster=[['rifle',48,87],['rifle',39,96],['sapper',34,83],['aid',31,99],['ifv',40,90]]
        for(const [kind,x,y] of roster)this.spawn(team,kind,sidePos(team,x,y))
        if(team===1&&config.mode==='hold'){
          this.s.sides[1].money=0
          this.s.squads.filter(q=>q.team).forEach(q=>q.guard=true)
        }
      }
    }
    this.clearCaches()
    refreshVision(this)
  }
  clearCaches(){
    this.buildings=this.s.props.filter(p=>p.team!==undefined&&!p.dead)
    this.alive=this.s.men.filter(m=>!m.dead)
    this.active=this.alive.filter(m=>!m.down&&!m.inside)
    this.enemies=[1,0].map(t=>this.active.filter(m=>m.team===t))
  }
  get(id){return this.byId.get(id)}
  add(obj,list){obj.id=this.s.nextId++;list.push(obj);this.byId.set(obj.id,obj);return obj}
  rand(){return (this.s.random=(Math.imul(this.s.random,1664525)+1013904223)>>>0)/4294967296}
  emit(type,p,data={}){this.events.push({type,x:p.x,y:p.y,...data})}
  note(team,text,p,kind='info'){
    const s=this.s
    for(const side of s.sides)if(side.id===team||team===-1){
      side.log.unshift({text,time:s.time,x:p?.x,y:p?.y,kind})
      if(side.log.length>12)side.log.pop()
      this.emit('notice',p||home(side.id),{team:side.id,text,kind})
    }
  }
  members(q){return q.members.map(id=>this.get(id)).filter(m=>m&&!m.dead)}
  side(t){return this.s.sides[t]}
  hq(t){return this.get(this.side(t).hq)}
  squads(t){return this.s.squads.filter(q=>!q.dead&&q.team===t)}
  has(t,k){return this.buildings.some(o=>o.team===t&&o.built&&!o.dead&&o.kind===k)}
  cap(t){return Math.min(24,12+this.buildings.filter(o=>o.team===t&&o.built&&!o.dead&&o.kind==='fob').length*2)}
  count(t){return this.squads(t).filter(q=>!q.auto).length}
  cost(t,k){
    const u=UNITS[k]
    return u?Math.round(u.cost*(this.side(t).faction==='kestrel'&&!u.vehicle?.8:1)):BUILD[k]?.cost||SUPPORT[k]?.cost||0
  }
  spend(team,cost){
    const side=this.side(team)
    if(side.money+1e-6<cost)return false
    side.money-=cost;side.stats.spent+=cost
    return true
  }
  prop(team,kind,p,built=true,extra={}){
    const def=BUILD[kind],max=Math.round(def.hp*(this.side(team).faction==='basalt'&&kind!=='hq'?1.2:1))
    const o=this.add({x:p.x,y:p.y,team,kind,hp:built?max:max*.22,max,r:def.r,high:!!def.high,
      progress:built?1:0,built,stock:kind==='fob'?120:0,cd:0,ammo:kind==='nest'?150:0,rot:0,...extra},this.s.props)
    if(this.buildings)this.buildings.push(o)
    this.dirty=true
    return o
  }
  spawn(team,kind,p,extras={}){
    const side=this.side(team),faction=side.faction,u=UNITS[kind]
    const q=this.add({team,kind,x:p.x,y:p.y,members:[],number:++side.number,order:'hold',goal:pos(p),target:0,
      since:this.s.time,grenade:0,inside:0,kills:0,doctrine:'auto',restock:true,pending:[],vehicle:!!u.vehicle,air:!!u.air,...extras},this.s.squads)
    const a=team?Math.PI:0
    for(let n=0;n<u.men.length;n++){
      const role=u.men[n],d=ROLES[role],max=Math.round(d.hp*(u.vehicle&&!u.air&&faction==='basalt'?1.25:1))
      const loc=u.vehicle?p:offset(p,a+n*Math.PI*2/u.men.length,1.7)
      const v=u.air?at(loc):this.nav.nearestFree(loc,u.vehicle)
      const m=this.add({team,role,q:q.id,num:n,...v,kind:'unit',r:u.vehicle?2:.55,vehicle:q.vehicle,air:q.air,
        hp:max,max,ammo:d.ammo,facing:a,aim:a,cd:this.rand()*.7,pin:0,down:0,inside:0,kills:0,
        path:[],heading:null,lastHit:-90,lastShot:-90,nextDecide:0,stance:'ready',cover:0,aid:0,rescuer:0,
        stock:role==='supply'?210:0,revives:0,step:0,spot:d.sight*(faction==='lynx'&&!q.vehicle?1.15:1)},this.s.men)
      q.members.push(m.id)
      if(this.alive){this.alive.push(m);this.active.push(m);this.enemies[1-team].push(m)}
    }
    return q
  }
  steer(m,dest,force=false){
    dest=at(dest)
    if(!force&&m.heading&&within(dest,m.heading,1.15)&&m.path.length)return
    m.heading=dest
    m.path=m.air?[dest]:this.nav.route(m,dest,m.vehicle)
  }
  abandon(m){
    const rescued=this.get(m.aid)
    if(rescued&&rescued.rescuer===m.id)rescued.rescuer=0
    m.aid=0;m.drag=null;m.treat=0
  }
  command(q,action,target,id=0,keepQueue=false,bearing){
    if(q.dead)return
    if(!keepQueue)q.pending=[]
    q.rearm=null
    if(q.inside)this.unload(q)
    q.order=action;q.goal=at(target);q.since=this.s.time;q.target=id;q.arrived=0
    if(action!=='build')q.tasks=[]
    q.bearing=bearing
    const facing=bearing??angle(q,target)
    const group=this.members(q)
    for(let j=0;j<group.length;j++){
      const m=group[j]
      this.abandon(m)
      m.path=[];m.heading=null;m.anchor=null;m.fireAt=0;m.cover=0;m.nextDecide=0
      let dest=q.goal
      if(action==='hold'){
        m.anchor=pos(m);continue
      }
      if(!q.vehicle && !['board','tunnel','garrison'].includes(action)){
        dest=offset(q.goal,facing+Math.PI/2,(j-(group.length-1)/2)*1.96)
        if(j%2===1)dest=offset(dest,facing,-1.7)
      }
      m.anchor=this.nav.nearestFree(at(dest),q.vehicle)
      if(!m.down)this.steer(m,m.air?q.goal:m.anchor,true)
    }
  }
  unload(q){
    const o=this.get(q.inside)
    if(!o)return
    q.inside=0;q.target=0;q.order='hold'
    const p=this.nav.nearestFree(at(offset(o,q.team?0:Math.PI,(o.r||2)+2)))
    Object.assign(q,p,{goal:pos(p)})
    for(const m of this.members(q)){
      const loc=this.nav.nearestFree(at(offset(p,m.num*2.4,1.65)))
      Object.assign(m,loc,{inside:0,anchor:loc,cover:0,path:[],heading:null,fireAt:0,stance:'ready'})
    }
  }
  // Both local games and network peers use this command validator. No frame input changes game state.
  issue(team,c){
    if(this.s.winner!==-1||!c||!this.s.sides[team])return '战局已结束'
    const side=this.side(team),k=c.kind,p=c.p
    const chosen=Array.isArray(c.ids)?[...new Set(c.ids)].map(id=>this.get(id)).filter(q=>q&&!q.dead&&q.members&&q.team===team&&!q.auto):[]
    if(c.type==='train'){
      if(!Object.hasOwn(UNITS,k))return '无效的分队'
      const u=UNITS[k],cost=this.cost(team,k)
      if(u.need&&!this.has(team,u.need))return '需要先建造'+BUILD[u.need].name
      if(this.count(team)+side.queue.length>=this.cap(team))return '编制已满，建造前哨站可扩编'
      if(side.queue.length>=5)return '增援队列已满'
      if(!this.spend(team,cost))return '补给不足'
      const time=u.time*(!u.vehicle&&this.has(team,'camp')?.8:1)
      side.queue.push({kind:k,rem:time,time,cost})
      return ''
    }
    if(c.type==='cancel'){
      if(!Number.isInteger(c.index)||!side.queue[c.index])return '队列已更新'
      const [item]=side.queue.splice(c.index,1)
      side.money+=item.cost;side.stats.spent-=item.cost
      return ''
    }
    if(c.type==='rally'){
      if(!valid(p))return '请选择地图内的位置'
      side.rally=pos(p)
      return ''
    }
    if(c.type==='build')return this.startBuild(team,k,p,c.end,chosen)
    if(c.type==='support'){
      if(!Object.hasOwn(SUPPORT,k)||!valid(p))return '选择地图内的支援目标'
      const a=SUPPORT[k]
      if(side.cd[k]>this.s.time)return '支援准备中'
      if((k==='barrage'||k==='drone')&&!this.visible(team,p))return '先侦察目标区域'
      if(!this.spend(team,a.cost))return '补给不足'
      side.cd[k]=this.s.time+a.cd*(k==='scan'&&side.faction==='lynx'?.6:1)
      if(k==='scan')this.s.scans.push({...pos(p),team,r:a.r,until:this.s.time+20})
      if(k==='smoke'){
        for(let j=-1;j<=1;j++)this.s.clouds.push({...offset(p,Math.PI/2,j*6),team,r:7,until:this.s.time+14})
      }
      if(k==='drone'){
        const pad=nearest(this.buildings,p,o=>o.team===team&&o.built&&!o.dead&&['hq','fob'].includes(o.kind))
        const d=Math.max(.9,dist(pad,p)/14.8)
        this.add({...pos(pad),from:pos(pad),goal:pos(p),team,r:.5,kind:'drone',hp:64,max:64,air:true,
          facing:angle(pad,p),alt:1.5,launched:this.s.time,flight:d},this.s.drones)
      }
      if(k==='barrage'){
        for(let j=0;j<7;j++){
          const dest=offset(p,this.rand()*6.28,Math.sqrt(this.rand())*a.r)
          this.s.shells.push({...at(dest),from:{x:p.x-25,y:p.y-45},team,kind:'barrage',power:98,r:6.5,due:this.s.time+3+j*.48,flight:1.6})
        }
        this.note(-1,'区域炮击即将抵达',p,'danger')
      }
      this.emit('support',p,{team,kind:k})
      return ''
    }
    if(!chosen.length)return '先选择我方分队'
    if(c.type==='doctrine'){
      if(!['auto','silent','fixed','resupply','manual'].includes(k))return '无效的作战指令'
      for(const q of chosen){
        if(k==='resupply'||k==='manual')q.restock=k==='resupply'
        else{
          q.doctrine=k
          for(const m of this.members(q)){
            m.fireAt=0;m.nextDecide=0
            if(k==='fixed'&&q.order==='hold'&&!m.aid)m.path=[]
          }
        }
      }
      return ''
    }
    if(c.type==='leave'){
      for(const q of chosen){
        if(q.inside)this.unload(q)
        if(q.kind==='ifv')for(const passenger of this.squads(team).filter(a=>a.inside===q.members[0]))this.unload(passenger)
      }
      return ''
    }
    if(c.type==='grenade'){
      if(!valid(p))return '选择投掷位置'
      const who=nearest(chosen,p,q=>!q.vehicle&&!q.inside&&q.grenade<=this.s.time&&this.members(q).some(m=>!m.down))
      if(!who)return '没有可用手雷'
      const m=nearest(this.members(who),p,m=>!m.down)
      if(!within(m,p,22))return '投掷距离不能超过 22 米'
      who.grenade=this.s.time+22
      this.s.shells.push({...pos(p),from:pos(m),team,kind:'grenade',power:84,r:5.7,due:this.s.time+1.65,flight:1.65,src:m.id})
      this.emit('throw',m,{team})
      return ''
    }
    if(c.type!=='order'||!['hold','retreat','focus','move','attack','board','garrison','tunnel','repair'].includes(c.action))return '未知命令'
    let action=c.action,dest=p
    const o=this.get(c.target)
    const special=['focus','board','garrison','tunnel','repair'].includes(action)
    if(special){
      if(!o||o.dead||!o.r)return '目标已失效'
      dest=o
      if(action==='focus'&&(o.team===team||!this.visible(team,o)))return '敌人已脱离视野'
      if(action==='board'&&(o.team!==team||o.role!=='ifv'))return '需要己方步兵战车'
      if(action==='repair'&&(o.team!==team||(!o.vehicle&&o.kind==='unit')))return '请选择受损的建筑或载具'
      if(action==='garrison'&&o.kind!=='house')return '请选择可驻防的房屋'
      if(action==='tunnel'&&(o.team!==team||o.kind!=='tunnel'||!o.built))return '请选择地道口'
      if(['board','garrison','tunnel'].includes(action)&&!chosen.some(q=>!q.vehicle))return '仅步兵可以进入'
      if(action==='tunnel'&&!this.exitFor(o))return '至少需要两座地道口'
      if(['board','garrison'].includes(action)){
        const occupied=this.s.squads.filter(s=>!s.dead&&s.inside===o.id)
        if(occupied.some(s=>s.team!==team)||occupied.length>=(action==='board'?2:1))return '目标已被占用'
      }
    }
    if(!special&&action!=='retreat'&&action!=='hold'&&!valid(dest))return '请选择战场内的位置'
    const size=Math.ceil(Math.sqrt(chosen.length))
    const bearing=(action==='move'||action==='attack')&&valid(c.end)&&!within(dest,c.end,.25)?angle(dest,c.end):undefined
    let accepted=0
    for(let j=0;j<chosen.length;j++){
      const q=chosen[j]
      if(q.vehicle&&['board','garrison','tunnel'].includes(action))continue
      if(action==='repair'&&q.kind!=='sapper')continue
      let goal=dest
      if(action==='hold')goal=q
      else if(action==='retreat')goal=sidePos(team,37+(j%3)*3,84+j%4*4)
      else if(bearing!==undefined)goal=formationSlot(dest,bearing,j,chosen.length)
      else if(!special&&chosen.length>1){
        const rows=Math.ceil(chosen.length/size),col=j%size,row=Math.floor(j/size)
        goal=at({x:dest.x+(col-(Math.min(size,chosen.length-row*size)-1)/2)*7,y:dest.y+(row-(rows-1)/2)*7})
      }
      if(c.append&&!special&&['attack','move'].includes(action)&&['attack','move','retreat'].includes(q.order)){
        q.pending??=[]
        if(q.pending.length>=8)continue
        q.pending.push({action,p:pos(goal),bearing})
      }else this.command(q,action,goal,special?o.id:0,false,bearing)
      accepted++
    }
    return accepted?'':c.append?'路径最多保留 8 个后续目标':'需要工兵组'
  }
  exitFor(o){return nearest(this.buildings,o,p=>p.team===o.team&&!p.dead&&p.built&&p.kind==='tunnel'&&p.id!==o.id)}
  site(team,k,p,end){
    const def=BUILD[k]
    if(!Object.hasOwn(BUILD,k)||k==='hq'||!valid(p))return {error:'选择地图内的建造位置'}
    if(k==='tunnel'&&this.side(team).faction!=='kestrel')return {error:'仅沙隼连可修筑地道'}
    const line=def.line
    let a=pos(p),b=valid(end)?pos(end):pos(a)
    if(line&&dist(a,b)<2){a.y-=5;b.y+=5}
    if(line&&dist(a,b)>40.01)return {error:'每次最多修筑 40 米'}
    const length=line?dist(a,b):0,count=Math.max(1,Math.ceil(length/10)),n=line?Math.max(2,Math.ceil(length/3.3)):1,spots=[]
    for(let i=0;i<n;i++){
      const loc=line?lerp(a,b,(i+.5)/n):pos(a)
      const info={...loc,rot:angle(a,b),len:line?length/n:0}
      const limit=def.r
      if(!inMap(loc,limit+1))return {error:'建筑超出边界'}
      if(!this.visible(team,loc))return {error:'需要友军视野'}
      if(this.s.map==='vale'&&(onBridge(loc.x,loc.y)||[0,1,2,3,4,5,6,7].some(i=>{
        const v=offset(loc,i*.785,limit);return water(this.s.map,v.x,v.y)
      })))return {error:'无法在河道或桥梁上施工'}
      if(this.s.points.some(o=>within(loc,o,limit+2.4)))return {error:'请避开信标底座'}
      if(this.s.props.some(o=>!o.dead&&within(o,loc,o.r+limit+(line?-.25:.65))))return {error:'和其他建筑或掩体重叠'}
      if(!line&&this.active.some(m=>!m.air&&within(m,loc,m.r+limit*.8)))return {error:'请先移开该处部队'}
      spots.push(info)
    }
    return {spots,cost:def.cost*count,time:def.time*count}
  }
  startBuild(team,k,p,end,chosen){
    const plan=this.site(team,k,p,end)
    if(plan.error)return plan.error
    const can=q=>!q.vehicle&&!q.auto&&!q.inside&&q.order!=='build'&&this.members(q).some(m=>!m.down)
    const crews=this.squads(team)
    const who=nearest(chosen,p,can)||nearest(crews,p,q=>q.kind==='sapper'&&can(q))||nearest(crews,p,can)
    if(!who)return '没有可施工的步兵分队'
    if(!this.spend(team,plan.cost))return '补给不足'
    const tasks=plan.spots.map(s=>this.prop(team,k,s,false,{rot:s.rot,len:s.len,work:plan.time/plan.spots.length,crew:who.id}).id)
    who.tasks=tasks;this.command(who,'build',this.get(tasks[0]),tasks[0])
    return ''
  }
  visible(team,p){
    if(team<0||p.team===team)return true
    if(p.kind==='mines'&&!this.active.some(m=>m.team===team&&m.role==='engineer'&&within(m,p,10)))return false
    if(!this.s.config.fog)return true
    if(this.s.scans.some(d=>d.team===team&&within(p,d,d.r)))return true
    const items=this.vision[team]
    for(const v of items){
      if(within(v,p,v.sight)&& (v.air||within(v,p,10)||this.nav.clear(v,p,this.nav.block,v.id,p.id)))return true
    }
    return false
  }
  finish(winner,reason){
    if(this.s.winner!==-1)return
    this.s.winner=winner;this.s.reason=reason
  }
  step(){
    const s=this.s
    if(s.winner!==-1)return
    s.time=++s.tick/10
    if(this.dirty){this.nav.rebuild(s);this.dirty=false}
    this.clearCaches()
    if(s.tick%3===1)refreshVision(this)
    if(s.tick%5===1)stepAI(this)
    advanceUnits(this)
    fireWeapons(this)
    resolveShells(this)
    if(s.tick%5===0)updateEconomy(this,.5)
    if(s.tick%2===0)updateControl(this,.2)
    s.clouds=s.clouds.filter(c=>c.until>s.time)
    s.scans=s.scans.filter(c=>c.until>s.time)
    if(s.tick%100===0){
      s.scars=s.scars.slice(-140)
      s.men=s.men.filter(m=>!m.dead||s.time-m.death<25)
      s.squads=s.squads.filter(q=>!q.dead)
      if(this.events.length>400)this.events=this.events.slice(-80)
    }
  }
}
