import {Game} from './game/sim.js'
import {W,H,DT,DEFAULTS,UNITS,BUILD,SUPPORT,MODES,MAPS,FACTIONS,clamp,normalize,pos,fmtTime} from './game/data.js'
import {Battle} from './render/battle.js'
import {Intel} from './render/intel.js'
import {homeScreen,setup,manual,settings,results,squadPanel,dialog,pauseMenu,$,tip,esc} from './ui/menus.js'
import {icon,emblem} from './ui/icons.js'
import {newHUD,updateHUD} from './ui/hud.js'
import {Controls} from './input.js'
import {Radio} from './audio.js'
import {Link} from './link.js'
import {practiceAction} from './ui/training.js'

const keys={options:'ridgefall.options.v1',save:'ridgefall.save.v3',config:'ridgefall.config.v1'}
function read(name,fallback=null){
  try{return JSON.parse(localStorage.getItem(keys[name]))??fallback}catch{return fallback}
}
function store(name,data){
  try{localStorage.setItem(keys[name],JSON.stringify(data));return true}catch{return false}
}
const waitFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
class App{
  constructor(){
    this.options={quality:'medium',volume:56,muted:false,angle:.81,bars:false,ranges:false,edge:false,hints:true,...read('options',{})}
    this.config=normalize(read('config',DEFAULTS))
    this.roommode='duel'
    this.speed=1;this.team=0;this.net=null
    this.audio=new Radio(this.options)
    this.input=new Controls(this)
    this.touch=matchMedia('(pointer:coarse)').matches
    this.game=null;this.runId=0;this.elapsed=0;this.lastFrame=performance.now();this.lastHUD=-10
    this.bind()
    this.home()
    requestAnimationFrame(now=>this.frame(now))
  }
  bind(){
    window.addEventListener('resize',()=>this.resize())
    document.addEventListener('pointerdown',e=>{
      this.audio.unlock();this.pointer=e.pointerType
      if(e.target.closest('button')){$('tooltip').hidden=true;this.audio.cue('click')}
    },true)
    window.addEventListener('keydown',()=>this.audio.unlock(),true)
    document.addEventListener('click',e=>{
      const btn=e.target.closest('[data-do]')
      if(!btn||btn.disabled||this.busy)return
      this.click(btn.dataset.do,btn,e)
    })
    document.addEventListener('input',e=>{
      if(e.target.id==='volume'){
        this.options.volume=+e.target.value;this.options.muted=false
        e.target.nextElementSibling.textContent=this.options.volume+'%'
        this.audio.apply();store('options',this.options)
      }
    })
    document.addEventListener('pointerover',e=>{
      const t=e.target.closest('[data-tip]')
      if(!t||e.pointerType==='touch'||t===this.tipTarget)return
      this.tipTarget=t
      if(t.dataset.hov)this.input.hover=+t.dataset.hov
      clearTimeout(this.tipTimer)
      this.tipTimer=setTimeout(()=>{
        if(this.tipTarget!==t||!t.isConnected)return
        const box=$('tooltip'),rect=t.getBoundingClientRect()
        box.textContent=t.dataset.tip;box.hidden=false
        box.style.left=clamp(rect.left+(rect.width-box.offsetWidth)/2,7,innerWidth-box.offsetWidth-7)+'px'
        box.style.top=(rect.top>box.offsetHeight+15?rect.top-box.offsetHeight-7:rect.bottom+7)+'px'
      },280)
    })
    document.addEventListener('pointerout',e=>{
      if(this.tipTarget&&!this.tipTarget.contains(e.relatedTarget)){
        this.tipTarget=null;$('tooltip').hidden=true
        if(e.target.closest('[data-hov]'))this.input.hover=0
      }
    })
    document.addEventListener('visibilitychange',()=>{
      this.lastFrame=performance.now()
      if(document.hidden&&this.playingSolo()){
        this.save(false);this.frozen=true
      }
    })
    window.addEventListener('pagehide',()=>{if(this.playingSolo())this.save(false)})
    $('modal').addEventListener('click',e=>{if(e.target===$('modal'))this.back()})
  }
  playingSolo(){
    return this.game&&!this.game.s.lesson&&!this.busy&&!this.net&&this.team>=0&&this.game.s.winner===-1
  }
  resize(){
    if(!this.game||!this.intel)return
    this.battle.view.eye=this.options.angle
    this.battle.resize(innerWidth,innerHeight,this.options.quality)
    this.intel.resize()
  }
  toast(message){
    const el=$('toast')
    el.textContent=message;el.hidden=false;clearTimeout(this.toastTimer)
    this.toastTimer=setTimeout(()=>el.hidden=true,2650)
  }
  modal(name,page=0){
    this.dialogName=name
    this.input.release()
    this.tipTarget=null;$('tooltip').hidden=true
    if(!name){
      $('modal').hidden=true;$('modal').replaceChildren();return
    }
    const show={
      setup:()=>setup(this.config,false),settings:()=>settings(this.options),
      squad:()=>squadPanel(this),network:()=>Link.menu(this),setupNet:()=>setup(this.config,true,this.roommode),
      manual:()=>{this.guideIndex=page;manual(page,!this.game)},
      pause:()=>pauseMenu(this.net,this.team<0||this.game.s.lesson),
      results:()=>results(this.game,this.team,this.net),
      restart:()=>dialog('重新开始','RESTART','<p class="confirm-msg">重置当前战局并使用相同地图重新部署？</p>','small','<button class="flat" data-do="back">取消</button><button class="gold" data-do="again">重新部署</button>'),
      leaveNet:()=>dialog('退出房间','DISCONNECT','<p class="confirm-msg">退出会结束双方的联机战局，确定继续？</p>','small','<button class="flat" data-do="back">继续作战</button><button class="gold" data-do="disconnect">退出房间</button>'),
      overwrite:()=>dialog('开始新战局','NEW OPERATION','<p class="confirm-msg">新战局的自动存档会替换之前的单人进度，确定开始？</p>','small','<button class="flat" data-do="back">取消</button><button class="gold" data-do="replace">开始作战</button>')
    }
    show[name]?.()
  }
  back(){
    if(this.busy)return
    const d=this.dialogName
    if(d==='results'||d==='lost'||d==='error'){this.home();return}
    if(d==='lobby'||d==='connecting'){this.net?.close();this.net=null;this.modal('network');return}
    if(d==='setupNet'){this.modal('network');return}
    if(d==='overwrite'){this.modal('setup');return}
    if(d==='leaveNet'||d==='restart'||((d==='settings'||d==='manual')&&this.returnPause)){
      this.returnPause=false;this.modal('pause');return
    }
    this.modal(null)
    if(!this.game)homeScreen(this.saveData,this.options)
  }
  home(){
    this.net?.close();this.net=null
    this.battle?.disposeMap();this.game=null;this.intel=null
    this.input.reset();this.modal(null);this.returnPause=false
    this.saveData=read('save')
    if(!this.saveData?.state?.config||!MAPS[this.saveData?.state?.map]||this.saveData.state.winner!==-1)this.saveData=null
    homeScreen(this.saveData,this.options)
    $('field').hidden=true;$('home').hidden=false;$('loading').hidden=true;$('toast').hidden=true
    $('hud').replaceChildren();this.busy=false
  }
  save(feedback=true){
    if(!this.playingSolo())return
    const v=this.battle.view
    const ok=store('save',{state:this.game.s,view:{x:v.x,y:v.y,zoom:v.zoom,angle:v.angle},selected:this.input.selected,groups:this.input.groups})
    if(feedback)this.toast(ok?'战局进度已保存在本机':'浏览器未允许本地存档')
    return ok
  }
  async start(config,save=null,team=0){
    if(this.busy)return
    this.busy=true
    config=normalize(config)
    const run=++this.runId
    this.modal(null);this.returnPause=false;$('toast').hidden=true
    const loader=$('loading')
    loader.innerHTML='<div>'+emblem+'<h2>'+MAPS[config.map].name+'</h2><p>'+MODES[config.mode].name+'　/　部署部队</p></div>'
    loader.hidden=false
    this.audio.cue('start')
    await waitFrame()
    if(this.runId!==run)return
    try{
      this.team=config.mode==='watch'?-1:team
      this.game=new Game(config,save?.state)
      if(this.net)this.game.s.network=this.net.mode
      $('home').hidden=true;$('field').hidden=false
      $('field').style.setProperty('--own',this.team===1?'var(--red)':'var(--blue)')
      $('field').classList.toggle('watch',this.team<0)
      this.battle||=new Battle($('scene'),this.options.quality)
      this.battle.load(this.game,this.team)
      if(save?.view)Object.assign(this.battle.view,save.view)
      else if(innerWidth/innerHeight<.84&&this.team!==-1){
        this.battle.view.x=this.team===1?199:41
        this.battle.view.zoom=Math.min(1,innerWidth/(innerHeight/77*46))
      }
      this.battle.view.eye=this.options.angle;this.battle.view.recalc()
      this.elapsed=0;this.clock=this.game.s.time;this.lastHUD=-10;this.frozen=false;this.speed=1
      newHUD(this)
      this.intel=new Intel($('tactical'),$('mini'),this.battle)
      this.input.init()
      if(save?.selected){
        this.input.selected=save.selected;this.input.groups=save.groups||{};this.input.tipDone=true
      }
      this.input.updateCursor()
      this.hud(true)
      this.battle.render(1,this.clock);this.intel.draw(this.input,1,this.clock,this.options)
      await waitFrame()
      if(this.runId!==run)return
      this.lastFrame=performance.now()
      this.busy=false;loader.hidden=true
      if(this.net)this.net.ready()
      else if(this.playingSolo())this.save(false)
    }catch(error){
      console.error(error)
      this.net?.close();this.net=null;this.busy=false;this.game=null;this.intel=null
      loader.hidden=true;this.dialogName='error';$('home').hidden=false;$('field').hidden=true
      dialog('无法部署','SYSTEM','<p class="confirm-msg">'+(String(error).includes('WebGL')?'当前浏览器无法启动 WebGL 2，请启用硬件加速或使用较新版 Chrome、Safari。':esc(error.message))+'</p>','small','<button class="gold" data-do="back">返回主菜单</button>')
    }
  }
  issue(command){
    if(!this.game||this.team===-1||this.game.s.winner!==-1)return false
    if(this.net){this.net.order(command);return true}
    const error=this.game.issue(this.team,command)
    if(error){this.toast(error);this.audio.cue('error');return false}
    this.hud(true)
    return true
  }
  hud(force=false){
    if(!this.game||!this.intel)return
    const now=performance.now()
    if(force||now-this.lastHUD>130){
      updateHUD(this);this.lastHUD=now
      if(this.tipTarget&&!this.tipTarget.isConnected){this.tipTarget=null;$('tooltip').hidden=true}
    }
  }
  choose(field,v){
    const menu=this.dialogName
    if(field==='doctrine'){
      if(this.issue({type:'doctrine',kind:v,ids:this.input.selected})){
        if(this.net){this.modal(null);this.toast('分队指令已发送')}
        else this.modal('squad')
      }
      return
    }
    if(field==='guide'){this.modal('manual',+v);return}
    if(menu==='settings'){
      this.options[field]=field==='quality'?v:field==='angle'?+v:v==='true'
      this.audio.apply();store('options',this.options);this.resize();this.modal(menu);return
    }
    if(field==='network'){
      this.roommode=v
      if(v==='duel'&&this.config.mode==='hold')this.config.mode='front'
    }else this.config[field]=['level','goal'].includes(field)?Number(v):field==='fog'?v==='true':v
    this.modal(menu)
  }
  click(id,btn,e={}){
    const i=this.input,g=this.game,net=this.net
    if(id==='back')return this.back()
    if(id==='choose')return this.choose(btn.dataset.field,btn.dataset.value)
    if(id==='practice')return this.start({...DEFAULTS,mode:'practice',level:0})
    if(id==='lesson')return practiceAction(this)
    if(id==='quick')return this.start({...DEFAULTS})
    if(id==='continue')return this.start(this.saveData.state.config,this.saveData)
    if(id==='sound'){
      this.options.muted=!this.options.muted;this.audio.unlock();this.audio.apply()
      if(!this.options.muted)this.audio.cue('select')
      store('options',this.options);homeScreen(this.saveData,this.options);return
    }
    if(id==='fullscreen'){
      const op=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.()
      if(!op)this.toast('请使用浏览器的全屏功能')
      else op.catch(()=>this.toast('浏览器未允许全屏'))
      return
    }
    if(id==='quit'||id==='disconnect'){
      if(net&&g?.s.winner===-1&&id==='quit')return this.modal('leaveNet')
      if(id!=='disconnect'&&this.playingSolo()&&!this.save(false)){
        this.dialogName='leaveNet'
        return dialog('暂时无法存档','STORAGE','<p class="confirm-msg">当前浏览器未允许本地存档。现在离开将丢失本局未保存的进度。</p>','small','<button class="flat" data-do="back">取消</button><button class="gold" data-do="disconnect">放弃进度并离开</button>')
      }
      return this.home()
    }
    if(['settings','manual','setup','pause','network','restart'].includes(id)){
      this.returnPause=this.dialogName==='pause';this.modal(id);return
    }
    if(id==='save'){this.save();return}
    if(id==='guidePrev'||id==='guideNext'){this.modal('manual',(this.guideIndex+(id==='guideNext'?1:3))%4);return}
    if(id==='reroll'){this.config.seed=1000+Math.floor(Math.random()*9000);this.modal(this.dialogName);return}
    if(id==='defaults'){this.config={...DEFAULTS};this.modal(this.dialogName);return}
    if(id==='deploy'||id==='replace'){
      if(id==='deploy'&&this.saveData&&this.config.mode!=='watch')return this.modal('overwrite')
      store('config',this.config);return this.start({...this.config})
    }
    if(id==='again'){return this.start(g.s.config)}
    if(id==='setupNet'){
      if(this.config.mode==='watch'||this.roommode==='duel'&&this.config.mode==='hold')this.config.mode='front'
      this.modal(id);return
    }
    if(id==='create'||id==='join'){
      const code=id==='join'?$('room-input').value.trim():''
      if(id==='join'&&!/^\d{6}$/.test(code))return this.toast('请输入六位房间号')
      this.net=new Link(this);this.net.connect(code);return
    }
    if(id==='copy'){this.net?.copy();return}
    if(!g)return
    const [action,args]=id.split('-')
    if(action==='group'){
      const q=g.get(+args)
      if(!q||q.dead)return
      if(i.selected.includes(q.id))i.follow(q)
      i.select([q.id],e.shiftKey);return
    }
    if(action==='point'){i.follow(g.s.points[+args]);return}
    if(action==='note'){
      const log=g.side(Math.max(0,this.team)).log[+args]
      if(log?.x!==undefined)i.follow(log)
      return
    }
    if(action==='tab'){i.toggleTab(args);return}
    if(action==='cancel'){this.issue({type:'cancel',index:+args});return}
    if(action==='item'){
      if(i.tab==='train'){
        if(this.issue({type:'train',kind:args})){this.audio.cue('order');this.toast(UNITS[args].name+' 已加入增援队列')}
      }else if(i.tab){
        const def=(i.tab==='build'?BUILD:SUPPORT)[args]
        if(g.cost(this.team,args)>g.side(this.team).money)return this.toast('补给不足')
        if(i.tab==='support'&&g.side(this.team).cd[args]>g.s.time)return this.toast('支援正在冷却')
        i.setAction({type:i.tab,kind:args,icon:def.icon,r:def.r,text:def.name+' · '+(def.line?'按住拖动布设，或点选单段':i.tab==='build'?'选择施工地点':'选择支援区域')})
      }
      return
    }
    switch(id){
      case 'overview':i.expanded=!i.expanded;i.tab=null;break
      case 'inspectSquad':if(i.selected.length&&this.team>=0)this.modal('squad');break
      case 'locate':if(i.selected.length)i.follow(g.get(i.selected[0]));this.modal(null);break
      case 'roster':i.collapsed=!i.collapsed;break
      case 'zoomIn':i.v.magnify(1.23);break
      case 'zoomOut':i.v.magnify(1/1.23);break
      case 'north':i.v.angle=this.team===1?Math.PI-.46:-.46;i.v.zoom=this.team<0?.71:1;i.v.recalc();break
      case 'homeBase':i.home();break
      case 'all':i.select(i.own().map(q=>q.id));break
      case 'hold':i.order('hold');break
      case 'retreat':i.order('retreat');break
      case 'advance':i.setAction({type:'order',kind:'attack',icon:'attack',text:'交战推进 · 点选位置或拖动指定朝向'});break
      case 'march':i.setAction({type:'order',kind:'move',icon:'move',text:'行军 · 点选位置或拖动指定朝向'});break
      case 'grenade':i.setAction({type:'grenade',kind:'grenade',icon:'grenade',r:5.7,text:'手雷 · 点击 22 米以内的位置'});break
      case 'leave':this.issue({type:'leave',ids:i.selected});break
      case 'cancelAction':case 'closeTab':i.setAction(null);break
      case 'rally':i.setAction({type:'rally',kind:'rally',icon:'flag',text:'选择新分队的集结点'});break
      case 'hideTips':i.tipDone=true;break
      case 'speed':if(!net)this.speed=({1:1.5,1.5:2,2:.5,.5:1})[this.speed];break
      case 'freeze':if(!net)this.frozen=!this.frozen;break
    }
    this.hud(true)
  }
  step(){
    this.battle.beforeStep()
    this.game.step()
    const s=this.game.s
    if(s.tick%150===0&&this.playingSolo())this.save(false)
    if(s.winner!==-1){
      this.frozen=true
      if(!this.net&&!s.lesson&&this.team!==-1){try{localStorage.removeItem(keys.save)}catch{}}
      this.audio.cue(s.winner===this.team?'win':'loss')
      this.modal('results')
    }
  }
  frame(now){
    const dt=clamp((now-this.lastFrame)/1000,0,.19)
    this.lastFrame=now
    if(this.game&&!this.busy&&this.intel){
      if(this.dialogName&&!this.net&&now-(this.lastDraw||0)<150){requestAnimationFrame(t=>this.frame(t));return}
      this.lastDraw=now
      const s=this.game.s
      this.input.frame(dt)
      if(!this.frozen&&(!this.dialogName||this.net)&&s.winner===-1){
        if(this.net)this.net.advance()
        else{
          this.elapsed+=dt*this.speed
          while(this.elapsed>=DT&&s.winner===-1){this.step();this.elapsed-=DT}
        }
        this.clock+=dt*(this.net?1:this.speed)
      }
      if(this.game.events.length){
        this.intel.feed(this.game.events)
        this.audio.world(this.game.events,this.battle.view,this.team)
        this.game.events.length=0
      }
      const fraction=clamp(this.net?(now-this.net.lastTick)/100:this.elapsed/DT,0,1)
      this.battle.render(fraction,this.clock)
      this.intel.draw(this.input,fraction,this.clock,this.options)
      this.hud()
    }
    requestAnimationFrame(t=>this.frame(t))
  }
}
const gameApp=new App()
if(__TEST__)window.testApp=gameApp
