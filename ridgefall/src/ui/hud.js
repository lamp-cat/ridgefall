import {practiceStep} from './training.js'
import {icon,emblem} from './icons.js'
import {$,pad,tip,esc} from './menus.js'
import {UNITS,BUILD,SUPPORT,ROLES,MODES,MAPS,FACTIONS,colors,SIGNALS,ORDERS,fmtTime,clamp} from '../game/data.js'

const tabIcons={train:'members',build:'tools',support:'radar'},tabs={train:'增援',build:'工事',support:'支援'}
const statuses={aid:'前往救援',drag:'拖救',heal:'救护',fire:'交火',refill:'补弹',work:'施工',pinned:'受压制',cover:'掩护',house:'驻楼'}
const pct=(n,d)=>clamp(Math.round(n/Math.max(1,d)*100),0,100)
const set=(id,html)=>{const el=$(id);if(el&&el._html!==html){el.innerHTML=html;el._html=html}}
const meter=(val,cls='')=>'<span class="meter '+cls+'"><i style="width:'+val+'%"></i></span>'
const tool=(action,ic,label,key,active='',hint=label)=>`<button class="tool ${active}" data-do="${action}" data-tip="${esc(hint)}">${icon(ic,21)}<span>${label}</span>${key?'<kbd>'+key+'</kbd>':''}</button>`
function status(group,men,g){
  if(group.rearm)return '补给中'
  if(group.doctrine==='silent'&&group.order!=='focus')return '静默'
  if(group.inside)return g.get(group.inside)?.kind==='house'?'驻楼':'车内'
  if(!men.some(m=>!m.down))return '待救'
  for(const k of ['drag','heal','aid','pinned','fire','refill','work','cover']){
    if(men.some(m=>m.stance===k))return statuses[k]
  }
  return ORDERS[group.order]||'待命'
}
function unitData(group,g){
  const men=g.members(group),ready=men.filter(m=>!m.down)
  return {men,ready,hp:pct(men.reduce((n,m)=>n+m.hp,0),men.reduce((n,m)=>n+m.max,0)),state:status(group,men,g),
    ammo:group.kind==='supply'?pct(men[0]?.stock??0,210):pct(ready.reduce((n,m)=>n+m.ammo,0),ready.reduce((n,m)=>n+ROLES[m.role].ammo,0))}
}
export function newHUD(app){
  const {game:g,team}=app,watch=team===-1
  $('hud').innerHTML=`
  <div class="battle-top">
    <section class="resources glass">
      <button data-do="homeBase" class="homebase" data-tip="定位指挥部  H">${emblem}<div><b>${MAPS[g.s.map].name}</b><small>${MODES[g.s.config.mode].name}</small></div></button>
      <div id="supplies"></div>
    </section>
    <section class="scoreboard glass" id="score"></section>
    <section class="timebox glass">
      <div class="timer" id="time"></div>
      ${app.net?'<span class="live">'+icon('network',14)+' 联机</span>':'<button id="speed" data-do="speed" data-tip="切换时间倍率"></button>'+tip('pause','战术暂停 · 空格','freeze')}
      ${tip('book','战地手册','manual')}${tip('settings','战局菜单 · Esc','pause')}
    </section>
  </div>
  <div id="left-col" ${watch?'hidden':''}>
    <button id="roster-title" data-do="roster"></button>
    <div id="roster"></div>
  </div>
  <div id="notices"></div><section id="practice" class="glass" hidden></section>
  <section id="minibox" class="glass">
    <div class="map-heading"><b>${icon('map',17)} 战术地图</b><span>虚线表示信标控制前线</span><button data-do="overview" aria-label="收起地图">${icon('close',18)}</button></div>
    <canvas id="mini" width="480" height="360" aria-label="小地图"></canvas>
    <button class="map-expand" data-do="overview" aria-label="展开战术地图" data-tip="战术地图 · Y">${icon('full',14)}</button>
    <div class="map-legend">点击定位　·　右键移动部队　·　Y 收起</div>
    <div class="miniTools">${tip('hq','镜头回到基地 · H','homeBase',16)}${tip('minus','缩小视野','zoomOut',16)}${tip('plus','放大视野','zoomIn',16)}<button id="north" data-do="north" data-tip="恢复初始视角">${icon('compass',16)}</button></div>
  </section>
  <section id="selection" class="glass"></section>
  <div id="tipline"></div>
  <section id="operations" class="glass" ${watch?'hidden':''}>
    <div id="queue"></div>
    <div class="ops-nav">${Object.keys(tabs).map((k,i)=>tool('tab-'+k,tabIcons[k],tabs[k],['N','B','T'][i],'',tabs[k]+'菜单')).join('')}</div>
  </section>
  <section id="purchase" class="glass" hidden></section>
  <section id="focus-pause" hidden></section>`
}
function scoreboard(g){
  const s=g.s,config=s.config,goal=config.goal
  const area=s.points.map((p,i)=>`<button data-do="point-${i}" class="${p.contested?'contested':''}" data-tip="定位 ${SIGNALS[i]} · ${p.name}" style="--team:${colors[p.owner]||'#e8ecdc'}"><b>${SIGNALS[i]}</b></button>`).join('')
  if(s.lesson){
    return '<span class="counter">演练</span><div class="areas">'+area+'</div><span class="counter">'+(s.lesson.n+1)+' / 6</span>'
  }
  if(config.mode==='hold'){
    return '<span class="counter">'+icon('shield',19)+' 第 '+s.wave+' / 6 波</span><div class="areas">'+area+'</div><span class="counter">'+(s.wave>=6?'最后一波':fmtTime(Math.max(0,s.nextWave-s.time)))+'</span>'
  }
  const castle=config.mode==='siege'
  const score=t=>{
    const value=castle?pct(g.hq(t).hp,g.hq(t).max):Math.floor(g.side(t).score)
    const distance=castle?value:pct(value,goal)
    return '<div class="score-item" style="--team:'+colors[t]+'"><b>'+value+(castle?'%':'')+'</b>'+meter(distance)+'</div>'
  }
  return score(0)+'<div class="areas">'+area+'<span>'+(castle?'指挥部耐久':'目标 '+goal)+'</span></div>'+score(1)
}
function selection(app,groups){
  const {game:g,input:i,team}=app,watch=team<0
  const inspected=g.get(i.inspected)
  if(inspected&&!inspected.dead&&g.visible(team,inspected)){
    const def=BUILD[inspected.kind]||{name:'民房',icon:'home',desc:'可驻扎一支步兵分队，驻军从窗口射击。'}
    const occupying=g.s.squads.find(q=>!q.dead&&q.inside===inspected.id)
    const info=inspected.built===false?'建造中 · '+pct(inspected.progress,1)+'%':inspected.kind==='fob'?'弹药库存 '+Math.round(inspected.stock):inspected.kind==='nest'?'弹药 '+Math.round(inspected.ammo):def.desc
    return `<div class="inspect">${icon(def.icon,36)}<div><b>${def.name}　${Math.ceil(inspected.hp)} / ${inspected.max}</b>${meter(pct(inspected.hp,inspected.max))}<p>${info}</p></div>${occupying&&occupying.team===team?'<button class="flat" data-do="group-'+occupying.id+'">选择驻军</button>':''}</div>`
  }
  if(watch||!groups.length){
    const desc=watch?'双方正在自主作战。拖动小地图查看战况。':'选择分队后，在地面下令。右键点击敌军可指定集火。'
    return `<div class="inspect">${icon(watch?'recon':'flag',32)}<div><b>${watch?'自由观战':MODES[g.s.config.mode].name}</b><p>${watch?desc:MODES[g.s.config.mode].desc}</p></div>${!watch?'<button class="flat" data-do="all">全选部队</button>':''}</div>`
  }
  const q=groups[0],u=UNITS[q.kind],many=groups.length>1
  const stats=groups.map(a=>unitData(a,g)),count=stats.reduce((n,d)=>n+d.ready.length,0)
  const data=stats[0],health=Math.round(stats.reduce((n,d)=>n+d.hp,0)/stats.length)
  const ammo=Math.round(stats.reduce((n,d)=>n+d.ammo,0)/stats.length)
  const title=many?groups.length+' 支分队':u.name+' '+pad(q.number)
  const detail=many?'联合编队':data.state
  const infantry=groups.filter(a=>!a.vehicle)
  const cd=infantry.length?Math.ceil(Math.max(0,Math.min(...infantry.map(a=>a.grenade))-g.s.time)):0
  const panel=`<button class="selected-unit" data-do="inspectSquad" data-tip="分队详情 · 交战方式与补给  I">
      <div class="unit-heading">${icon(many?'members':u.icon,22)}<b>${title}</b><small>${detail}</small></div>
      <div class="gauge">${icon('aid',13)}${meter(health,health<=25?'low':'')}<span>${health}%</span></div>
      <div class="gauge">${icon('ammo',13)}${meter(ammo,'yellow')}<span>${ammo}%</span></div>
      <div class="dynamic">${icon(q.vehicle&&!many?u.icon:'members',14)}${count}${many?' 单位':q.vehicle?' 辆':' / '+u.men.length}${icon('rank',14)}${groups.reduce((n,a)=>n+a.kills,0)} 击破</div>
    </button>`
  const leave=groups.some(a=>a.inside||a.kind==='ifv'&&g.s.squads.some(b=>b.inside===a.members[0]&&!b.dead))
  return panel+`<div class="orders">
      ${tool('advance','attack','推进','F',i.action?.kind==='attack'?'active':'','交战推进，遭遇敌人会停下射击')}
      ${tool('hold','hold','坚守','X','','停止行进，留在原地防御')}
      ${tool('retreat','retreat','撤回','R','','撤回指挥部，恢复兵力和弹药')}
      ${leave?tool('leave','exit','离开','V','','离开驻防建筑或卸下乘员'):infantry.length?tool('grenade','grenade',cd?cd+' 秒':'手雷','G',i.action?.kind==='grenade'?'active':cd?'cool':'','投掷范围 22 米，可能误伤友军'):tool('march','move','行军','M','','只向目标移动，优先抵达')}
    </div>`
}
function packageMenu(app){
  const {game:g,input:i,team:t}=app,tab=i.tab
  const side=g.side(t),table={train:UNITS,build:BUILD,support:SUPPORT}[tab]
  const item=(k,def)=>{
    if(k==='hq'||(k==='tunnel'&&side.faction!=='kestrel'))return ''
    const cost=g.cost(t,k),locked=def.need&&!g.has(t,def.need)
    const cd=tab==='support'?Math.max(0,Math.ceil(side.cd[k]-g.s.time)):0
    const reason=locked?'需要'+BUILD[def.need].name:cd?cd+' 秒':cost+''
    const warn=locked||cd||cost>side.money
    const context=locked?'需先修筑'+BUILD[def.need].name+'。':def.time?'预计 '+(tab==='train'&&!def.vehicle&&g.has(t,'camp')?Math.ceil(def.time*.8):def.time)+' 秒。':('冷却 '+Math.round(def.cd*(k==='scan'&&side.faction==='lynx'?.6:1))+' 秒。')
    return `<button class="item ${warn?'warn':''} ${i.action?.kind===k?'chosen':''}" data-do="item-${k}" data-tip="${def.desc} ${context}">${icon(def.icon,24)}<span>${def.name}<small>${icon(locked?'lock':cd?'clock':'money',12)}${reason}</small></span></button>`
  }
  const bottom=tab==='train'?'<button class="rally" data-do="rally">'+icon('flag',16)+' 设置集结点</button>':tab==='build'?'<p>拖动可连续布设战壕与铁丝网</p>':'<p>选择支援后，点击地图指定位置</p>'
  return '<header><b>'+icon(tabIcons[tab],18)+tabs[tab]+'</b>'+tip('close','关闭面板','closeTab',17)+'</header><div class="items">'+
    Object.entries(table).map(([k,d])=>item(k,d)).join('')+'</div>'+bottom
}
export function updateHUD(app){
  const {game:g,team:t,input:i,options:o}=app,s=g.s,watch=t===-1
  const side=watch?s.sides[0]:g.side(t)
  if(s.lesson)practiceStep(app)
  $('minibox').classList.toggle('expanded',i.expanded)
  const squads=watch?[]:g.squads(t).filter(q=>!q.auto)
  i.selected=i.selected.filter(id=>g.get(id)&&!g.get(id).dead)
  const groups=i.selected.map(id=>g.get(id))
  const state=watch?'<span class="value">'+icon('recon',16)+'观战</span>':
    `<span class="value" data-tip="补给 · 每秒收入 +${side.income}">${icon('money',18)}<b>${Math.floor(side.money)}</b><small>+${+side.income.toFixed(2)}</small></span>
    <span class="value" data-tip="现有分队 / 编制上限">${icon('members',17)}<b>${g.count(t)}</b><small> /${g.cap(t)}</small></span>`
  set('supplies',state)
  set('score',scoreboard(g))
  set('time',fmtTime(s.time))
  if(!app.net){
    set('speed',app.speed+'×')
    const btn=document.querySelector('[data-do="freeze"]')
    if(btn&&btn.dataset.paused!==String(app.frozen)){btn.dataset.paused=String(app.frozen);btn.innerHTML=icon(app.frozen?'play':'pause',17)}
  }
  if(!watch){
    set('roster-title',icon('members',15)+' 分队 '+pad(squads.length)+' '+icon(i.collapsed?'down':'up',15))
    $('roster').hidden=i.collapsed
    if(!i.collapsed)set('roster',squads.map(q=>{
      const {hp,men,ready,state,ammo}=unitData(q,g)
      const alert=ready.length<men.length?'aid':ammo<16?'ammo':men.some(m=>m.pin>.77)?'down':null
      return `<button class="roster-row ${i.selected.includes(q.id)?'selected':''}" data-do="group-${q.id}" data-tip="${UNITS[q.kind].name} ${pad(q.number)} · ${state} · 再次点击定位" data-hov="${q.id}">${icon(UNITS[q.kind].icon,17)}<div><span>${UNITS[q.kind].name}</span>${meter(hp,hp<28?'low':'')}</div><small>${alert?icon(alert,13):pad(q.number)}</small></button>`
    }).join(''))
    const queue=side.queue
    set('queue',queue.map(({kind,rem,time},j)=>`<button data-do="cancel-${j}" data-tip="${UNITS[kind].name} · 点击取消并返还补给">${icon(UNITS[kind].icon,18)}${j===0?'<span>'+Math.ceil(rem)+'s</span>'+meter(pct(time-rem,time)):''}</button>`).join(''))
    $('queue').hidden=!queue.length
    for(const button of document.querySelectorAll('.ops-nav button'))button.classList.toggle('active',button.dataset.do==='tab-'+i.tab)
    $('purchase').hidden=!i.tab
    if(i.tab)set('purchase',packageMenu(app))
  }
  set('selection',selection(app,groups))
  set('notices',side.log.slice(0,3).map((e,j)=>s.time-e.time<7?`<button class="${e.kind}" data-do="note-${j}">${icon(e.kind==='danger'?'target':e.kind==='good'?'check':'flag',15)}${esc(e.text)}</button>`:'').join(''))
  const prompt=i.action
  const hints=app.touch?'点选分队，点空地下令 · 单指拖动，双指缩放':'左键框选　右键下令　WASD 移屏　滚轮缩放'
  $('tipline').hidden=!prompt&&(s.lesson||watch||i.tab||!o.hints||i.tipDone||s.time>52)
  set('tipline',prompt?icon(prompt.icon||'target',16)+esc(prompt.text)+'<button data-do="cancelAction">'+icon('close',16)+'</button>':hints+'<button data-do="hideTips">'+icon('close',16)+'</button>')
  $('focus-pause').hidden=!app.frozen
  if(app.frozen)set('focus-pause','<button data-do="freeze">'+icon('play',17)+' 已暂停 · 点击继续</button>')
}
