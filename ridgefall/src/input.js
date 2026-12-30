import {W,H,clamp,dist,nearest,BUILD} from './game/data.js'
import {inMap} from './game/terrain.js'
import {$} from './ui/menus.js'

export class Controls{
  constructor(app){
    this.app=app
    this.reset()
    const board=$('tactical')
    for(const k of ['pointerdown','pointermove','pointerup','pointercancel','pointerenter','pointerleave','lostpointercapture']){
      board.addEventListener(k,e=>this.pointer(e))
    }
    board.addEventListener('wheel',e=>{
      if(!this.enabled())return
      e.preventDefault()
      if(e.shiftKey)this.v.rotate(e.deltaY*.0018)
      else this.v.magnify(Math.exp(clamp(-e.deltaY*(e.deltaMode===1?.044:.00185),-.45,.45)),e.clientX,e.clientY)
    },{passive:false})
    window.addEventListener('contextmenu',e=>e.preventDefault())
    window.addEventListener('keydown',e=>this.key(e))
    window.addEventListener('keyup',e=>{this.keys.delete(e.code);if(e.code==='KeyZ')this.ranges=false})
    window.addEventListener('blur',()=>this.release())
  }
  get g(){return this.app.game}
  get v(){return this.app.battle.view}
  get team(){return this.app.team}
  enabled(){return !!this.g&&this.g.s.winner===-1&&!this.app.dialogName&&!this.app.busy}
  reset(){
    this.selected=[];this.inspected=0;this.hover=0;this.tipDone=false
    this.lessonSpot=null;this.expanded=false;this.tab=null;this.action=null;this.lastTap=null;this.mouse={x:0,y:0};this.groups={};this.collapsed=false
    this.release()
  }
  release(){
    this.press=null;this.box=null;this.pan=false;this.draw=null;this.formation=null;this.touches=new Map()
    this.keys=new Set();this.ranges=false;this.over=false;this.miniPan=false;this.pinch=null
  }
  init(){
    this.reset()
    if(this.team>=0&&!this.g.s.lesson)this.selected=this.g.squads(this.team).filter(q=>!q.auto).slice(0,1).map(q=>q.id)
    const mini=$('mini')
    const navigate=e=>{
      const r=mini.getBoundingClientRect()
      const p={x:clamp((e.clientX-r.left)*W/r.width,0,W),y:clamp((e.clientY-r.top)*H/r.height,0,H)}
      if(this.miniPan==='view')this.v.move(p.x,p.y)
      else if(this.miniPan==='order')this.target(p,null,true)
    }
    mini.onpointerdown=e=>{
      if(!this.enabled())return
      mini.setPointerCapture(e.pointerId)
      this.miniPan=e.button===2||this.action?'order':'view'
      navigate(e)
    }
    mini.onpointermove=e=>{if(this.miniPan==='view')navigate(e)}
    mini.onpointerup=()=>{
      if(this.expanded&&this.miniPan==='view'){this.expanded=false;this.app.hud(true)}
      this.miniPan=false
    }
    mini.onpointercancel=mini.onlostpointercapture=()=>{this.miniPan=false}
  }
  setAction(action){
    if(['order','grenade'].includes(action?.type)&&!this.selected.length){this.app.toast('先选择一支分队');return}
    this.action=action;this.tab=null;this.draw=null;this.formation=null
    if(action)this.tipDone=true
    this.updateCursor()
    this.app.hud(true)
  }
  updateCursor(){
    $('tactical').className=this.pan?'pan':this.action?'targeting':this.hover?'over':''
  }
  toggleTab(tab){
    if(this.team<0)return
    const open=this.tab===tab
    this.setAction(null)
    this.expanded=false;this.tab=open?null:tab
    this.app.hud(true)
  }
  own(){return this.g.squads(this.team).filter(q=>!q.auto)}
  select(ids,add=false){
    if(this.team<0)return
    const valid=ids.filter(id=>{const q=this.g.get(id);return q?.members&&q.team===this.team&&!q.auto&&!q.dead})
    this.selected=add?[...new Set([...this.selected,...valid])]:[...new Set(valid)]
    this.inspected=0;this.action=null;this.tab=null
    if(valid.length)this.app.audio.cue('select')
    this.updateCursor();this.app.hud(true)
  }
  follow(p){
    this.v.move(p.x,p.y);this.expanded=false
    this.app.hud(true)
  }
  home(){
    const t=this.team===-1?0:this.team
    this.v.move(t?192:48,90)
  }
  order(kind,p,target=0,ids=this.selected,append=false,end){
    const ok=this.app.issue({type:'order',action:kind,p,target,ids,append,end})
    if(ok){
      if(p&&kind!=='hold')this.app.intel.ping(p,kind)
      this.tipDone=true;this.setAction(null)
      this.app.audio.cue(kind==='focus'?'attack':'order')
    }
    return ok
  }
  target(p,hit,quick=false,shift=false,dbl=false){
    if(this.team===-1)return
    const a=this.action,g=this.g,t=this.team
    const cancel=()=>this.setAction(null)
    if(a){
      if(a.type==='order')this.order(a.kind,p,0,this.selected,shift)
      else{
        const cmd={type:a.type,kind:a.kind,p,ids:this.selected}
        if(a.type==='build'&&this.draw){cmd.p=this.draw;cmd.end=p}
        if(this.app.issue(cmd)){this.app.intel.ping(p,a.kind);this.app.audio.cue('order');cancel()}
      }
      return
    }
    if(this.tab){this.tab=null;this.app.hud(true);if(!quick)return}
    const q=hit?.p
    const selected=this.selected.map(id=>g.get(id)).filter(v=>v&&!v.dead)
    const infantry=selected.some(a=>!a.vehicle)
    if(hit?.kind==='squad'){
      if(q.team===t){
        if(quick&&q.kind==='ifv'&&infantry)return this.order('board',q,q.members[0])
        if(quick&&q.vehicle&&selected.some(a=>a.kind==='sapper'))return this.order('repair',q,q.members[0])
        if(q.auto){this.app.toast('前哨运输车会自动往返补给');return}
        if(dbl)this.select(this.own().filter(a=>a.kind===q.kind).map(a=>a.id),shift)
        else if(shift&&this.selected.includes(q.id))this.select(this.selected.filter(id=>id!==q.id))
        else this.select([q.id],shift)
        return
      }
      const m=hit.m||nearest(g.members(q),p,m=>!m.down&&g.visible(t,m))
      if(m&&selected.length){
        if(m.inside)return this.order('focus',m,m.inside)
        return this.order('focus',m,m.id)
      }
      return
    }
    if(hit?.kind==='prop'){
      if(q.team===1-t&&selected.length)return this.order('focus',q,q.id)
      if((quick||this.app.touch)&&selected.length){
        if(q.kind==='house'&&infantry)return this.order('garrison',q,q.id)
        if(q.kind==='tunnel'&&infantry&&q.team===t)return this.order('tunnel',q,q.id)
        if(q.team===t&&q.hp<q.max&&selected.some(a=>a.kind==='sapper'))return this.order('repair',q,q.id)
      }
      if(!quick){
        this.select([]);this.inspected=q.id;this.app.hud(true);return
      }
    }
    if(hit?.kind==='point'&&selected.length)return this.order('attack',q,0,this.selected,shift)
    if(!selected.length){this.inspected=0;this.app.hud(true);return}
    if(inMap(p))this.order(quick?'move':'attack',p,0,this.selected,shift)
  }
  pointer(e){
    if(!this.enabled())return
    const el=$('tactical'),type=e.type,touch=e.pointerType==='touch'
    const pt={x:e.clientX,y:e.clientY},id=e.pointerId
    if(type==='pointerenter'){this.over=true;return}
    if(type==='pointerleave'){this.over=false;this.hover=0;return}
    if(type==='lostpointercapture'||type==='pointercancel'){
      this.touches.delete(id);if(this.press?.id===id)this.press=this.box=this.draw=this.formation=null
      this.pan=false;if(this.touches.size<2)this.pinch=null
      this.updateCursor();return
    }
    this.mouse=pt;this.over=true
    if(touch&&type!=='pointerup'){
      this.app.touch=true
      this.touches.set(id,pt)
      if(this.touches.size>=2){
        if(type==='pointerdown')el.setPointerCapture(id)
        const [a,b]=[...this.touches.values()],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2},d=dist(a,b)
        if(this.pinch&&this.pinch.d>4){
          this.v.magnify(d/this.pinch.d,mid.x,mid.y);this.v.pan(this.pinch.x-mid.x,this.pinch.y-mid.y)
        }
        this.pinch={...mid,d};this.press=this.box=this.draw=this.formation=null;return
      }
    }
    if(type==='pointerdown'){
      if(e.button===2&&(this.action||this.tab)){this.setAction(null);return}
      el.setPointerCapture(id)
      const hit=this.app.intel.pick(pt.x,pt.y)
      this.press={id,x:pt.x,y:pt.y,prev:pt,btn:e.button,hit,drag:false,since:performance.now()}
      if(this.selected.length&&!e.altKey&&this.team>=0&&(e.button===2||(e.button===0&&this.action?.type==='order'))){
        const start=this.v.world(pt.x,pt.y)
        if(inMap(start))this.press.deploy={p:start,kind:this.action?.kind||'move'}
      }
      if(this.action?.type==='build'&&BUILD[this.action.kind].line)this.draw=this.v.world(pt.x,pt.y)
    }
    const pr=this.press
    if(type==='pointermove'){
      if(pr&&pr.id===id){
        if(dist(pr,pt)>(touch?8:5))pr.drag=true
        if(pr.drag&&!this.draw){
          const pan=pr.btn===1||pr.btn===2||touch||this.keys.has('AltLeft')||this.team===-1
          if(pr.deploy){
            const end=this.v.world(pt.x,pt.y)
            this.formation={...pr.deploy,end:{x:clamp(end.x,0,W),y:clamp(end.y,0,H)}}
          }else if(pan){
            this.v.pan(pr.prev.x-pt.x,pr.prev.y-pt.y);this.pan=true
          }else if(!this.action)this.box={x:pr.x,y:pr.y,w:pt.x-pr.x,h:pt.y-pr.y}
        }
        pr.prev=pt
      }else{
        const obj=this.app.intel.pick(pt.x,pt.y)
        this.hover=obj?.p.id||0
      }
      this.updateCursor()
      return
    }
    if(type==='pointerup'){
      this.touches.delete(id);this.pinch=null
      if(!pr||pr.id!==id)return
      if(this.formation){
        const {p,end,kind}=this.formation
        this.order(kind,p,0,this.selected,e.shiftKey,end)
      }else if(this.box){
        const x1=Math.min(pr.x,pt.x),x2=Math.max(pr.x,pt.x),y1=Math.min(pr.y,pt.y),y2=Math.max(pr.y,pt.y)
        const ids=[]
        for(const [mid,loc] of this.app.battle.locations){
          const m=this.g.get(mid),a=this.v.project(loc,loc.h+1)
          if(a.x>=x1&&a.x<=x2&&a.y>=y1&&a.y<=y2&&!m.dead&&m.team===this.team)ids.push(m.q)
        }
        this.select(ids,e.shiftKey)
      }else if(!this.pan&&pr.btn!==1){
        const time=performance.now()
        const dbl=this.lastTap&&time-this.lastTap.time<330&&dist(this.lastTap,pt)<16
        const quick=pr.btn===2||e.ctrlKey||touch&&time-pr.since>380
        this.target(this.v.world(pt.x,pt.y),pr.hit,quick,e.shiftKey,dbl)
        this.lastTap={...pt,time}
      }
      this.pan=false;this.box=null;this.draw=null;this.formation=null;this.press=null;this.updateCursor()
    }
  }
  key(e){
    const code=e.code,app=this.app
    if(code==='Escape'){
      e.preventDefault()
      if(e.repeat)return
      if(this.formation){this.release();this.updateCursor()}
      else if(app.dialogName)app.back()
      else if(this.action||this.tab)this.setAction(null)
      else if(this.expanded)app.click('overview')
      else if(this.enabled())app.click('pause')
      return
    }
    if(!this.enabled()||e.target.tagName==='INPUT')return
    const group=/^Digit([1-9])$/.exec(code)
    if((e.metaKey||e.ctrlKey)&&!group&&code!=='KeyA')return
    if(code==='Tab'||code==='Space'||group||code==='KeyA')e.preventDefault()
    this.keys.add(code)
    if(e.repeat)return
    if(group){
      const i=group[1]
      if(e.metaKey||e.ctrlKey){
        this.groups[i]=this.selected.slice()
        app.toast('编队 '+i+' · '+this.selected.length+' 支分队')
      }else if(this.groups[i]){
        const ids=this.groups[i].filter(id=>{const q=this.g.get(id);return q&&!q.dead})
        if(ids.length&&this.lastKey===i&&performance.now()-this.lastKeyTime<420)this.follow(this.g.get(ids[0]))
        this.select(ids);this.lastKey=i;this.lastKeyTime=performance.now()
      }
      return
    }
    if(code==='KeyA'&&(e.metaKey||e.ctrlKey)){this.keys.delete('KeyA');app.click('all');return}
    if(code==='KeyZ')this.ranges=true
    if(code==='Tab'){
      const list=this.own()
      if(list.length){
        const next=list[(list.findIndex(q=>q.id===this.selected[0])+1)%list.length]
        this.select([next.id]);this.follow(next)
      }
      return
    }
    const act=({KeyY:'overview',KeyI:'inspectSquad',KeyF:'advance',KeyX:'hold',KeyR:'retreat',KeyG:'grenade',KeyV:'leave',KeyM:'march',KeyN:'tab-train',KeyB:'tab-build',KeyT:'tab-support',KeyH:'homeBase',Space:'freeze',Equal:'zoomIn',Minus:'zoomOut',F1:'manual'})[code]
    if(act){e.preventDefault();app.click(act)}
  }
  frame(dt){
    if(!this.enabled())return
    const v=this.v,k=code=>this.keys.has(code)?1:0
    let dx=k('KeyD')-k('KeyA')+k('ArrowRight')-k('ArrowLeft'),dy=k('KeyS')-k('KeyW')+k('ArrowDown')-k('ArrowUp')
    if(this.app.options.edge&&this.over&&!this.press&&!this.app.touch){
      if(this.mouse.x<7)dx--;if(this.mouse.x>v.width-7)dx++
      if(this.mouse.y<7)dy--;if(this.mouse.y>v.height-7)dy++
    }
    if(dx||dy){
      const amount=dt*(k('ShiftLeft')?1.22:.68)*Math.max(v.width,920)
      v.pan(amount*dx,amount*dy)
    }
    const direction=k('KeyE')-k('KeyQ')
    if(direction)v.rotate(direction*dt*1.8)
  }
}
