import {W,H,UNITS,BUILD,ROLES,colors,SIGNALS,clamp,dist,within,offset,lerp,angle,nearest,pos,seeded,formationSlot} from '../game/data.js'
import {canvas,line} from './ground.js'
import {river} from '../game/terrain.js'
import {icons} from '../ui/icons.js'
const ta=Math.PI*2, gold='#ffcd63',ink='#10191d'
const paths={}
function symbol(c,k,x,y,col,w=16){
  c.save()
  c.translate(x-w/2,y-w/2);c.scale(w/24,w/24)
  c.lineCap='round';c.lineJoin='round';c.lineWidth=2;c.strokeStyle=col
  c.stroke(paths[k]||(paths[k]=new Path2D(icons[k])))
  c.restore()
}
function box(c,x,y,w,h,color,border,r=2){
  c.beginPath();c.roundRect(x,y,w,h,r)
  if(color){c.fillStyle=color;c.fill()}
  if(border){c.lineWidth=1;c.strokeStyle=border;c.stroke()}
}
function text(c,value,x,y,col='#ffffff',size=12,align='center',font='system-ui'){
  c.fillStyle=col;c.textAlign=align;c.textBaseline='middle'
  c.font='700 '+size+'px '+font
  c.fillText(value,x,y+.5)
}
function disk(c,x,y,r,fill,stroke,w=1){
  c.beginPath();c.arc(x,y,r,0,ta)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
}
function paint(c,x,y,r,a,b){
  if(!(r>0))return
  const grad=c.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,a);grad.addColorStop(1,b)
  c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2)
}
function ring(c,v,p,r,color,fill,dash){
  const sc=v.scale,o=v.project(p)
  c.beginPath();c.ellipse(o.x,o.y,r*sc,r*sc*v.se,0,0,ta)
  if(fill){c.fillStyle=fill;c.fill()}
  c.strokeStyle=color;c.lineWidth=1.5
  if(dash)c.setLineDash([5,5])
  c.stroke();if(dash)c.setLineDash([])
}
function diamond(c,o,col,r=13){
  c.save();c.translate(o.x,o.y);c.rotate(Math.PI*.25)
  box(c,-r,-r,r*2,r*2,ink+'e8',col,2);c.restore()
}
function chevrons(c,p,col,sc=1){
  c.save();c.translate(p.x,p.y);c.scale(sc,sc)
  for(let i=0;i<4;i++){
    c.rotate(Math.PI*.5);line(c,[{x:-5,y:-13},{x:0,y:-8},{x:5,y:-13}],col,2.5)
  }
  c.restore()
}
function direction(c,v,at,bearing,col,length=24){
  const a=v.project(at),b=v.project(offset(at,bearing,1)),r=angle(a,b)
  const tip=offset(a,r,length)
  const shaft=[offset(a,r,5),tip]
  const head=[offset(tip,r+2.55,10),tip,offset(tip,r-2.55,10)]
  for(const path of [shaft,head]){
    line(c,path,'#101e24cd',4.7)
    line(c,path,col,2.25)
  }
}
export function briefingMap(s,width=576){
  const can=canvas(width,width*H/W),c=can.getContext('2d')
  const sc=width/W
  c.scale(sc,sc)
  c.fillStyle=s.map==='frost'?'#475354':s.map==='dune'?'#655436':'#364337'
  c.fillRect(0,0,W,H)
  for(const p of s.patches)paint(c,p.x,p.y,p.r,'#1a2928ba','#24383600')
  if(s.map==='vale'){
    const path=Array.from({length:H+1},(_,y)=>({y,x:river(y)}))
    line(c,path,'#71929b',16);line(c,path,'#315564',14)
  }
  for(const r of s.roads)line(c,r.path,'#c1b99a80',r.width*.65)
  for(const p of s.props){
    c.fillStyle=p.kind==='tree'?'#102e20af':p.high?'#bab8a8':'#8f8a71'
    if(p.high)c.fillRect(p.x-3.5,p.y-3,7,6)
    else if(p.kind==='tree')disk(c,p.x,p.y,p.size*2.1,'#192d28bd')
    else c.fillRect(p.x-p.r,p.y-.7,p.r*2,1.4)
  }
  for(let x=0;x<W;x+=30)line(c,[{x,y:0},{x,y:H}],'#e9f5ec26',.42)
  for(let y=0;y<H;y+=30)line(c,[{x:0,y},{x:W,y}],'#e9f5ec26',.42)
  return can
}
export function frontLine(s){
  // Interpolate the control influence of the three objectives along the front.
  const pins=[{y:0,x:W/2},...s.points.map(p=>({
    y:p.y,x:W*.5+(p.progress>=0?Math.max(16,p.x+21-W/2):Math.max(16,W/2-p.x+21))*p.progress
  })),{y:H,x:W/2}]
  const shape=[]
  for(let j=1;j<pins.length;j++){
    for(let n=0;n<18;n++){
      const f=n/18
      shape.push({x:pins[j-1].x+(pins[j].x-pins[j-1].x)*f*f*(3-2*f),y:pins[j-1].y+(pins[j].y-pins[j-1].y)*f})
    }
  }
  shape.push(pins.at(-1))
  return shape
}
function drawFront(c,s,expanded){
  const shape=frontLine(s)
  for(let i=0;i<2;i++){
    c.fillStyle=colors[i]+(expanded?'27':'19');c.beginPath();c.moveTo(i*W,0)
    for(const v of shape)c.lineTo(v.x,v.y)
    c.lineTo(i*W,H);c.closePath();c.fill()
  }
  line(c,shape,'#f5e5ae9b',expanded?.43:.76,[1.7,1.5])
}
export function drawMap(can,base,s,team,world=null,vis=null,selected=[]){
  const c=can.getContext('2d'),w=can.width,h=can.height,ratio=w/W
  const small=!!world,expanded=world&&w>800
  c.drawImage(base,0,0,w,h)
  c.save();c.scale(ratio,ratio)
  if(vis)c.drawImage(vis,-80,-80,W+160,H+160)
  if(!small){
    for(let t=0;t<2;t++){
      const x=t?213:27
      disk(c,x,90,14,colors[t]+'22',colors[t],.45)
      symbol(c,'hq',x,90,colors[t],16)
    }
  }
  if(small){
    drawFront(c,s,expanded)
    if(expanded){
      for(const q of s.squads){
        if(q.dead||q.inside||q.team!==team||!selected.includes(q.id))continue
        if(q.order!=='hold')line(c,[q,...(world.game.members(q).find(m=>!m.down)?.path||[]),q.goal,...(q.pending||[]).map(p=>p.p)],'#faf2cbce',.56,[2,1])
      }
    }
    for(const o of world.game.buildings){
      if(o.dead||o.kind!=='hq'&&!world.game.visible(team,o))continue
      if(o.kind==='hq'){
        box(c,o.x-5,o.y-5,10,10,ink,colors[o.team])
        symbol(c,'hq',o.x,o.y,colors[o.team],9)
      }else if(o.kind!=='wire'&&o.kind!=='trench')box(c,o.x-2,o.y-2,4,4,colors[o.team],null,0)
    }
    for(const m of world.game.alive){
      if(!world.game.visible(team,m)||m.dead||m.inside||m.down)continue
      const col=selected.includes(m.q)?'#ffffea':colors[m.team]
      if(m.vehicle)box(c,m.x-2.5,m.y-2.5,5,5,col,ink,.3)
      else disk(c,m.x,m.y,1.67,col)
    }
    for(const a of s.scans)if(team===a.team||team===-1)disk(c,a.x,a.y,a.r,'#caf9ff0e','#88f2ffb3',.88)
  }
  for(const p of s.points){
    const col=colors[p.owner]||'#ebeddc'
    diamond(c,p,p.contested?gold:col,expanded?4.8:small?6.6:8)
    text(c,SIGNALS[p.i],p.x,p.y,col,expanded?6.8:small?9.5:11)
  }
  if(expanded){
    for(const q of s.squads){
      if(q.dead||q.inside||!world.game.visible(team,q))continue
      const col=colors[q.team],glow=selected.includes(q.id)
      const near=s.points.find(o=>within(q,o,11))
      const y=near?Math.min(q.y-4,near.y-10):q.y-4
      box(c,q.x-3,y-2.4,6,4.8,glow?col:ink,glow?'#fffcdf':col,.55)
      symbol(c,UNITS[q.kind].icon,q.x,y,glow?ink:col,4.6)
    }
  }
  if(world){
    const v=world.view
    line(c,[[0,0],[v.width,0],[v.width,v.height],[0,v.height],[0,0]].map(p=>v.world(...p)),'#f4fbebb8',expanded?.51:1.31)
    if(s.sides[team]?.rally)symbol(c,'flag',s.sides[team].rally.x,s.sides[team].rally.y,gold,12)
  }
  c.restore()
}

export class Intel {
  constructor(el,mini,battle){
    this.el=el;this.mini=mini;this.b=battle
    this.c=el.getContext('2d')
    this.plumes=[];this.fx=[];this.hits=[];this.seen=new Map()
    this.fogLayer=canvas(800,680)
    this.reveal=canvas(800,680)
    this.rand=seeded(33921)
    this.tick=-1
    this.base=briefingMap(battle.game.s,960)
    this.resize()
  }
  resize(){
    const v=this.b.view
    const d=this.dpr=Math.min(devicePixelRatio||1,2)
    this.el.width=Math.floor(v.width*d);this.el.height=Math.floor(v.height*d)
    this.el.style.width=v.width+'px';this.el.style.height=v.height+'px'
    this.c.setTransform(d,0,0,d,0,0)
  }
  fog(){
    const b=this.b,g=b.game,team=b.team,s=g.s
    const u=this.reveal.getContext('2d'),c=this.fogLayer.getContext('2d')
    u.clearRect(0,0,800,680)
    c.clearRect(0,0,800,680)
    c.fillStyle='#051627b3';c.fillRect(0,0,800,680)
    c.clearRect(160,160,W*2,H*2)
    if(!s.config.fog||team===-1)return
    const circles=g.vision[team]
    u.fillStyle='#ffffff';u.beginPath()
    for(const v of circles){
      const x=(v.x+80)*2,y=(v.y+80)*2
      u.moveTo(x+v.sight*1.9,y);u.arc(x,y,v.sight*1.9,0,ta)
    }
    for(const v of s.scans){
      if(v.team!==team)continue
      const x=(v.x+80)*2,y=(v.y+80)*2
      u.moveTo(x+v.r*2,y);u.arc(x,y,v.r*2,0,ta)
    }
    u.fill()
    c.save();c.beginPath();c.rect(160,160,W*2,H*2);c.clip()
    c.fillStyle='#08172998';c.fillRect(0,0,800,680)
    c.globalCompositeOperation='destination-out'
    c.filter='blur(11px)';c.drawImage(this.reveal,0,0);c.restore()
  }
  feed(events){
    const {game,team}=this.b
    for(const e of events){
      if(!game.visible(team,e)&&!['support','order'].includes(e.type))continue
      const t=game.s.time
      if(e.type==='shot')this.fx.push({...e,t,life:.18})
      if(e.type==='healed'||e.type==='down'||e.type==='stock'||e.type==='repair')this.fx.push({...e,t,life:1})
      if(e.type==='blast'){
        this.fx.push({...e,t,life:.75})
        for(let j=0;j<13;j++){
          const a=this.rand()*ta,l=this.rand()*e.size
          this.plumes.push({...e,t,dx:Math.cos(a)*l,dy:Math.sin(a)*l,hot:j<5,life:j<5?.38+this.rand()*.35:1+this.rand()*2.5,r:.63+this.rand()*.72})
        }
      }
    }
    if(this.plumes.length>230)this.plumes.splice(0,this.plumes.length-230)
  }
  ping(p,kind){this.fx.push({...pos(p),type:'order',kind,t:this.b.game.s.time,life:.85})}
  draw(input,fraction,clock,options={}){
    const b=this.b,v=b.view,c=this.c,g=b.game,s=g.s
    this.hits=[]
    c.clearRect(0,0,v.width,v.height)
    const update=this.tick<0||s.tick-this.tick>=2||s.tick<this.tick
    if(update){this.fog();this.tick=s.tick}
    c.save();v.affine(c)
    for(const p of s.scars)paint(c,p.x,p.y,p.r*1.29,'#221912c9','#422e1700')
    for(const o of g.buildings)if(o.kind==='fob'&&(b.team===-1||o.team===b.team)){
      const truck=g.get(o.convoy)
      line(c,[g.hq(o.team),...(truck&&!truck.dead?[truck]:[]),o],colors[o.team]+'c5',.18,[1.4,1.2])
    }
    c.drawImage(this.fogLayer,-80,-80,W+160,H+160)
    c.restore()
    const dark=c.createRadialGradient(v.cx,v.cy,v.width*.21,v.cx,v.cy,Math.hypot(v.width,v.height)*.59)
    dark.addColorStop(0,'#0b192500');dark.addColorStop(1,'#09182673')
    c.fillStyle=dark;c.fillRect(0,0,v.width,v.height)
    for(const a of s.scans){
      if(b.team!==-1&&a.team!==b.team)continue
      ring(c,v,a,a.r,'#84f6ee98','#76f9ee0e',true)
      c.save();v.affine(c)
      const ang=clock*2.25
      c.beginPath();c.moveTo(a.x,a.y);c.arc(a.x,a.y,a.r,ang-.42,ang);c.closePath()
      c.fillStyle='#66fff222';c.fill()
      line(c,[a,offset(a,ang,a.r)],'#92fcefc4',.11)
      c.restore()
    }
    this.commands(input,options)
    this.effects(s.time-(1-fraction)*.1,clock)
    this.markers(input,options)
    this.target(input)
    const size=input.expanded?1440:480
    if(this.mini.width!==size){this.mini.width=size;this.mini.height=size*.75;this.miniTime=undefined}
    if(update||this.miniTime===undefined||clock-this.miniTime>.065||input.pan){
      drawMap(this.mini,this.base,s,b.team,b,this.fogLayer,input.selected)
      this.miniTime=clock
    }
  }
  commands(input,options){
    const b=this.b,g=b.game,v=b.view,c=this.c
    if(input.inspected){
      const o=g.get(input.inspected)
      if(o&&!o.dead&&g.visible(b.team,o)){
        ring(c,v,o,o.r+1,gold,'#fff49c19')
        const range=({hq:21,fob:17,nest:34,clinic:16,house:9})[o.kind]
        if(range)ring(c,v,o,range,'#eee6c081',null,true)
      }
    }
    for(const p of g.s.points){
      const col=colors[p.owner]||'#fff5d2'
      ring(c,v,p,12,col+'a8',col+'15',true)
    }
    for(const id of input.selected){
      const q=g.get(id)
      if(!q||q.dead)continue
      if(q.order!=='hold'&&q.goal&&!within(q,q.goal,3)){
        const m=nearest(g.members(q),q,m=>m.path.length&&!m.down)
        const color=q.order==='attack'||q.order==='focus'?'#ffb665':'#bbf0ff'
        const path=[q,...(m?m.path:[]),q.goal].map(p=>v.project(p))
        line(c,path,'#0b181a88',3,[5,5])
        line(c,path,color,1.44,[5,5])
        chevrons(c,v.project(q.goal),color,.83)
        if(q.bearing!==undefined)direction(c,v,q.goal,q.bearing,color)
      }
      if(q.pending?.length){
        const path=[q.goal,...q.pending.map(p=>p.p)].map(p=>v.project(p))
        line(c,path,'#141d1d95',3,[6,5]);line(c,path,gold,1.5,[6,5])
        path.slice(1).forEach((p,j)=>{disk(c,p.x,p.y,9,ink,gold);text(c,j+2,p.x,p.y,gold,11)})
      }
      if(options.ranges||input.ranges||input.action?.kind==='grenade'){
        const m=g.members(q).find(m=>!m.down)
        if(m){
          const r=input.action?.kind==='grenade'?22:ROLES[m.role].range||13
          ring(c,v,q,r,'#fff6cc91','#ffeca309',true)
        }
      }
      for(const m of g.members(q)){
        const lp=b.locations.get(m.id)
        if(!lp)continue
        ring(c,v,lp,m.vehicle?3.78:input.selected.length>1?1.08:1.31,input.selected.length>1?'#bcf5ffbd':'#bcf5ff','#47cdea18')
      }
    }
    const lesson=g.s.lesson
    if(lesson){
      const p=lesson.n===1?g.s.points[0]:lesson.n===2?input.lessonSpot:lesson.n===4?g.s.points[1]:null
      if(p){
        ring(c,v,p,4.5+Math.sin(g.s.time*4)*.45,gold,'#ffc56323',true)
        chevrons(c,v.project(p),gold,1.12)
      }
    }
    const rally=g.side(b.team)?.rally
    if(rally){
      const z=v.project(rally);symbol(c,'flag',z.x,z.y-10,gold,22)
    }
  }
  effects(t,clock){
    const b=this.b,v=b.view,c=this.c,g=b.game,s=g.s,r=v.scale
    this.fx=this.fx.filter(e=>t-e.t<e.life)
    this.plumes=this.plumes.filter(e=>t-e.t<e.life)
    for(const d of s.drones){
      if(d.dead||!g.visible(b.team,d))continue
      const p=v.project(d,d.alt)
      disk(c,p.x,p.y,2.5,colors[d.team])
      if(b.team===d.team||b.team<0){
        ring(c,v,d.goal,4.8,'#fb9e65','#ff995711',true)
        line(c,[p,v.project(d.goal)],'#ffc67f99',1.4,[4,4])
      }
    }
    for(const st of s.shells){
      const f=1-(st.due-t)/st.flight
      if(st.kind==='barrage'){
        const q=v.project(st)
        if(st.due-t<3.1){disk(c,q.x,q.y,6+Math.sin(clock*8)*3,null,'#ff884e',2);symbol(c,'barrage',q.x,q.y-17,'#ffb277')}
      }
      if(f<=0||(!g.visible(b.team,st)&&!g.visible(b.team,st.from)))continue
      const arc=st.kind==='barrage'?26:st.kind==='mortar'?19:st.kind==='grenade'?5:1.9
      const at=z=>v.project(lerp(st.from,st,z),2*(1-z)+Math.sin(Math.PI*z)*arc)
      const p=at(f)
      line(c,[at(Math.max(0,f-.11)),p],'#ffcd75bb',1.9)
      disk(c,p.x,p.y,2.7,'#fffcd7')
    }
    for(const e of this.fx){
      const h=clamp((t-e.t)/e.life,0,1)
      const p=v.project(e)
      c.save()
      if(e.type==='shot'){
        const m=g.get(e.src),height=m?.air?10:m?.vehicle?2.4:1.68
        const org=v.project(offset(e,angle(e,e.to),m?.vehicle?3.6:1.45),height)
        const end=v.project(e.to,g.get(e.target)?.air?9:1.2)
        c.globalCompositeOperation='lighter'
        c.globalAlpha=1-h
        if(!e.heavy){
          const lo=lerp(org,end,clamp(h*2-.52,0,1)),hi=lerp(org,end,clamp(h*2+.25,0,1))
          line(c,[lo,hi],'#ffb752c6',2.08);line(c,[lo,hi],'#ffe0a2e7',.94)
          if(h>.34)paint(c,end.x,end.y,r*.75,'#ffddb98e','#fe8b2800')
        }
        paint(c,org.x,org.y,(e.heavy?2.36:1.19)*r,'#ffcc5fe5','#ff752300')
        disk(c,org.x,org.y,Math.max(1.9,r*(e.heavy?.43:.19)),'#fff7ba')
      }else if(e.type==='blast'){
        c.globalCompositeOperation='lighter'
        c.globalAlpha=(1-h)**2
        paint(c,p.x,p.y-r*h*3,r*e.size*(.97+h),'#ffd77ff0','#ff5c0b00')
        disk(c,p.x,p.y,r*e.size*h*1.38,null,'#ffe5a8a8',2)
        for(let j=0;j<13;j++){
          const a=j*899.5,len=(j%5+3)*.25*r*e.size*h
          line(c,[.81,1].map(u=>({x:p.x+Math.cos(a)*len*u,y:p.y+Math.sin(a)*v.se*len*u-h*(1-h)*r*9})),'#ffe890',1.64)
        }
      }else if(e.type==='order'){
        c.globalAlpha=1-h
        const col=['focus','attack','barrage'].includes(e.kind)?'#ffb16a':'#b1fcff'
        chevrons(c,p,col,1+h)
        ring(c,v,e,1.4+h*3,col)
      }else{
        c.globalAlpha=1-h
        symbol(c,e.type==='stock'?'money':e.type==='repair'?'tools':'aid',p.x,p.y-24-h*18,e.type==='down'?'#ff5847':'#6dffbf',18)
      }
      c.restore()
    }
    for(const e of this.plumes){
      const h=clamp((t-e.t)/e.life,0,1)
      const q=v.project({x:e.x+(e.dx+h*2)*Math.sqrt(h),y:e.y+e.dy*Math.sqrt(h)},h*(e.hot?4:11))
      c.globalAlpha=1-h
      paint(c,q.x,q.y,r*e.size*(.28+h*.51)*e.r,e.hot?'#ffc752f5':'#28272be4',e.hot?'#ee520400':'#5e514600')
    }
    c.globalAlpha=1
    for(const m of s.men){
      if(!m.vehicle||m.air||!m.moving||m.dead||!b.locations.has(m.id))continue
      for(let j=0;j<5;j++){
        const h=(clock*1.21+j/5)%1,o=v.project(offset(m,m.facing+Math.PI,2+h*4),.43+h)
        paint(c,o.x+7*Math.sin(j*6.5),o.y,r*(1.2+h),'#d5b78745','#e2c7a700')
      }
    }
    for(const o of s.props){
      if(!v.sees(o,8)||o.kind!=='wreck'&&!(o.dead&&o.high)||t-o.death>28||!g.visible(b.team,o))continue
      for(let j=0;j<9;j++){
        const h=(clock*.25+j/9)%1,q=v.project({x:o.x+h*h*4+Math.sin(7*h),y:o.y+.7*Math.cos(5*h)},2+h*13)
        c.globalAlpha=(1-h)*clamp((28-t+o.death)*.12,0,1)
        paint(c,q.x,q.y,r*(1.78+3.7*h),j%3?'#403833d9':'#272729b8','#302b2900')
      }
      c.globalAlpha=1
      const q=v.project(o,1.8)
      paint(c,q.x,q.y,r*(2.31+Math.sin(clock*18)*.5),'#ffc042fa','#fe3b0500')
    }
    for(const o of s.clouds){
      for(let j=0;j<17;j++){
        const q=v.project(offset(o,j*2.4+Math.sin(clock)*.16,(j%6)*1.12),2+Math.sin(clock+j))
        c.globalAlpha=clamp((o.until-t)*.5,0,1)
        paint(c,q.x,q.y,r*(4+Math.cos(j*3.69+clock*.83)),'#eeebdfc5','#c9c5b800')
      }
      c.globalAlpha=1
    }
    if(s.map==='frost'){
      c.fillStyle='#ffffff88'
      for(let i=0;i<150;i++){
        const x=(i*541.56+clock*(16+i%9))%v.width,y=(i*89.71+clock*(38+i%13))%v.height
        c.fillRect(x,y,1.62,1.81)
      }
    }
  }
  markers(input,options){
    const b=this.b,v=b.view,c=this.c,g=b.game,s=g.s
    const spots=[]
    const label=(p,w,h,above=true)=>{
      const x=clamp(p.x,1,v.width-1)
      let y=p.y
      if(!above)return {x,y}
      for(let n=0;n<4;n++){
        const other=spots.find(a=>Math.abs(x-a.x)<(a.w+w)/2+3&&Math.abs(y-a.y)<(a.h+h)/2+2)
        if(!other)break
        y=other.y-(other.h+h)/2-3
      }
      spots.push({x,y,w,h});return {x,y}
    }
    for(const p of s.points){
      if(!v.sees(p,10))continue
      const pt=v.project(p,7.2),pos=label({x:pt.x,y:pt.y-18},40,40)
      const color=colors[p.owner]||'#f7f5df'
      line(c,[pt,pos],color,1)
      diamond(c,pos,p.contested?gold:color,14)
      text(c,SIGNALS[p.i],pos.x,pos.y,color,17,'center','Barlow, sans-serif')
      if(Math.abs(p.progress)<1&&Math.abs(p.progress)>.001){
        box(c,pos.x-21,pos.y+24,42,5,ink)
        box(c,pos.x-20,pos.y+25,40*Math.abs(p.progress),3,p.progress>0?colors[0]:colors[1])
      }
      if(p.contested)text(c,'争夺中',pos.x,pos.y-31,gold)
      this.hits.push({...pos,r:24,p,kind:'point'})
    }
    for(const o of g.buildings){
      if(o.dead||!v.sees(o,8)||!g.visible(b.team,o))continue
      if(['wire','trench','mines'].includes(o.kind)&&o.built&&input.inspected!==o.id)continue
      const col=colors[o.team],title=BUILD[o.kind]
      const pt=v.project(o,o.high?6:2.1)
      const y=pt.y-12,w=(o.kind==='hq'||o.kind==='fob'||input.inspected===o.id)?72:24
      const xy=label({x:pt.x,y},w,23)
      if(y-xy.y>6)line(c,[xy,pt],col+'b0',1)
      const ratio=o.built?o.hp/o.max:o.progress
      box(c,xy.x-w/2,xy.y-11,w,22,'#10191cde',col+'b9',3)
      symbol(c,title.icon,xy.x-w/2+12,xy.y-1,col,14)
      if(w>26)text(c,title.name,xy.x+10,xy.y,'#fbfcf4',11)
      if(!o.built||ratio<.998){
        box(c,xy.x-w/2,xy.y+10,w,3,ink)
        box(c,xy.x-w/2+1,xy.y+10,(w-2)*ratio,2,!o.built?gold:col)
      }
      this.hits.push({...xy,r:w/2,h:15,kind:'prop',p:o})
    }
    for(const q of s.squads){
      if(q.dead||!v.sees(q,24))continue
      const inside=g.get(q.inside)
      if(inside?.kind==='unit')continue
      const men=g.members(q).filter(m=>b.locations.has(m.id)||m.inside&&g.visible(b.team,m))
      if(!men.length)continue
      const selected=input.selected.includes(q.id),hover=input.hover===q.id
      const col=colors[q.team],own=q.team===b.team
      const x=men.reduce((sum,m)=>sum+(b.locations.get(m.id)||m).x,0)/men.length
      const y=men.reduce((sum,m)=>sum+(b.locations.get(m.id)||m).y,0)/men.length
      const center=v.project({x,y},inside?6.6:q.air?11:q.vehicle?3.7:3.1)
      const ready=men.filter(m=>!m.down),suppressed=ready.some(m=>m.pin>.8),empty=ready.length&&ready.every(m=>m.ammo===0&&m.role!=='supply')
      const ammo=empty?'ammo':men.some(m=>m.down)?'aid':suppressed?'down':inside?'home':null
      const full=selected||hover||v.zoom>1.44
      const w=full?55:38
      const loc=label({x:center.x,y:center.y-15},w,21)
      if(center.y-loc.y>21)line(c,[center,loc],col+'ad',1)
      const left=loc.x-w/2,top=loc.y-10
      box(c,left,top,w,20,selected?col:'#0b1319ef',hover||selected?'#fcfff5':col+'d7',3)
      symbol(c,UNITS[q.kind].icon,left+11,top+9,selected?ink:col,16)
      const labelText=full?String(q.number).padStart(2,'0'):q.vehicle?'':ready.length
      text(c,labelText,loc.x+6,loc.y,selected?ink:'#fcfff6',full?13:11,'center','Mono,monospace')
      if(full&&q.kills>=3)symbol(c,'rank',left+w-8,loc.y-1,selected?ink:gold,11)
      const hp=men.reduce((n,m)=>n+m.hp,0)/men.reduce((n,m)=>n+m.max,0)
      box(c,left+1,top+17,w-2,3,'#0c1218')
      box(c,left+1,top+17,hp*(w-2),2,hp<.3?'#ff7153':selected?'#baffee':col)
      if(ammo){
        box(c,left+w+1,top+1,16,16,ink)
        symbol(c,ammo,left+w+9,top+9,ammo==='aid'?'#69f0b2':gold,13)
      }
      if(selected||hover){
        c.fillStyle=selected?col:'#ffffff';c.beginPath();c.moveTo(loc.x-4,top+21);c.lineTo(loc.x+4,top+21);c.lineTo(loc.x,top+26);c.fill()
      }
      if(own||b.team<0||ready.length)this.hits.push({...loc,r:w*.5+2,h:15,kind:'squad',p:q})
      for(const m of men){
        const p=b.locations.get(m.id)
        if(!p)continue
        const point=v.project(p,p.h+1.3)
        const highlight=selected&&input.selected.length===1||hover||options.bars||m.hp<m.max&&v.zoom>1.15
        if(highlight&&!m.down){
          const width=m.vehicle?34:clamp(v.scale*1.4,10,23)
          const x=point.x-width*.5,y=point.y+v.scale*(m.vehicle?2:1.3)
          box(c,x-1,y-1,width+2,4,'#0b1619df')
          box(c,x,y,width*m.hp/m.max,2,m.hp/m.max<.3?'#ff8569':col)
          if(m.cover)symbol(c,'shield',x-6,y,'#fff4cd',10)
        }
        if(m.down){
          box(c,point.x-7,point.y-6,14,14,'#452320bf')
          symbol(c,'aid',point.x,point.y+1,'#ffaa91',12)
        }
        if(m.stance==='heal'||m.stance==='drag')symbol(c,'aid',point.x,point.y-11,'#9fffda',14)
      }
    }
  }
  target(input){
    const b=this.b,g=b.game,v=b.view,c=this.c,a=input.action,mp=input.mouse
    if(input.formation){
      const {p,end,kind}=input.formation,r=angle(p,end),size=input.selected.length
      const col=kind==='attack'?'#ffbd70':'#96e8ff'
      const center=v.project(p),last=v.project(end)
      line(c,[center,last],col,1.6,[5,4])
      for(let j=0;j<size;j++){
        const q=g.get(input.selected[j])
        if(!q||q.dead)continue
        const place=formationSlot(p,r,j,size)
        const slot=q.air?place:g.nav.nearestFree(place,q.vehicle)
        const dot=v.project(slot)
        ring(c,v,slot,q.vehicle?2.9:2.1,col,col+'38')
        direction(c,v,slot,r,col,clamp(3.1*v.scale,19,42))
        disk(c,dot.x,dot.y,10,ink,col)
        text(c,q.number,dot.x,dot.y,col,11)
      }
      const left=clamp(last.x-59,5,v.width-123),yy=clamp(last.y+20,5,v.height-32)
      box(c,left,yy,118,25,ink+'ed',col,3)
      text(c,(kind==='attack'?'推进':'行军')+' · 松开部署',left+59,yy+12,col)
      return
    }
    if(input.box){
      const bb=input.box
      c.fillStyle='#67d6ff24';c.strokeStyle='#99edff';c.lineWidth=1.3
      c.fillRect(bb.x,bb.y,bb.w,bb.h);c.strokeRect(bb.x,bb.y,bb.w,bb.h)
    }
    if(!a||!mp||!input.over)return
    const {x,y}=mp,p=v.world(x,y),friendly='#93f7bf',bad='#ff8568'
    let col=gold
    if(a.type==='build'){
      const k=a.kind,def=BUILD[k],from=input.draw||p
      const plan=g.site(b.team,k,from,p)
      col=plan.error?bad:friendly
      if(def.line){
        const st=v.project(from)
        line(c,[st,mp],col+'6b',Math.max(4,2*v.scale))
        line(c,[st,mp],col,2,[6,4])
        if(!input.draw)line(c,[v.project({x:p.x,y:p.y-5}),v.project({x:p.x,y:p.y+5})],col,4,[5,3])
      }else ring(c,v,p,def.r,col,col+'52')
      const msg=plan.error||def.name+'  ·  '+plan.cost+' 补给'
      const w=msg.length*12.4+26
      const left=clamp(x-w*.5,4,v.width-w-4),yy=clamp(y+25,10,v.height-31)
      box(c,left,yy,w,25,ink+'e9',col,3);text(c,msg,left+w*.5,yy+12,col)
    }else if(a.r){
      col=['barrage','grenade','drone'].includes(a.kind)?'#ff9470':'#90e9fa'
      ring(c,v,p,a.r,col,col+'26',true)
    }
    symbol(c,a.icon||'target',x,y,col,27)
  }
  pick(x,y){
    const {view:v,game:g,team}=this.b
    for(let i=this.hits.length-1;i>=0;i--){
      const h=this.hits[i]
      if(Math.abs(x-h.x)<=h.r&&Math.abs(y-h.y)<=(h.h||h.r))return h
    }
    let chosen=null,d2=Infinity
    for(const [id,p] of this.b.locations){
      const m=g.get(id)
      if(!m||m.dead)continue
      const pt=v.project(p,p.h+1.53)
      const d=(pt.x-x)**2+(pt.y-y)**2
      if(d<d2&&d<(Math.max(13,v.scale*(m.vehicle?3.05:1.53)))**2){
        chosen={kind:'squad',p:g.get(m.q),m};d2=d
      }
    }
    if(chosen)return chosen
    const w=v.world(x,y)
    const pt=nearest(g.s.points,w,p=>within(w,p,4))
    if(pt)return {kind:'point',p:pt}
    const o=nearest(g.s.props,w,a=>{
      if(a.dead||a.team===undefined&&a.kind!=='house'||!g.visible(team,a))return false
      const z=v.project(a,a.high?2:0)
      return Math.hypot(z.x-x,z.y-y)<Math.max(12,v.scale*(a.r+.53))
    })
    return o?{kind:'prop',p:o}:null
  }
}
