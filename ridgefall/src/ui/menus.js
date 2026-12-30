import {icon,emblem} from './icons.js'
import {MAPS,FACTIONS,LEVELS,MODES,DEFAULTS,fmtTime,UNITS,BUILD,ROLES} from '../game/data.js'
import {terrain} from '../game/terrain.js'
import {briefingMap,drawMap} from '../render/intel.js'
export const $=id=>document.getElementById(id)
export const pad=n=>String(n).padStart(2,'0')
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const tip=(name,label,what=name,size=20)=>'<button class="square" aria-label="'+label+'" data-tip="'+label+'" data-do="'+what+'">'+icon(name,size)+'</button>'
const choice=(field,value,txt,selected,extra='')=>'<button data-do="choose" data-field="'+field+'" data-value="'+value+'" class="'+(value===selected?'on ':'')+extra+'" aria-pressed="'+(value===selected)+'">'+txt+'</button>'
const field=(name,content,extra='')=>'<div class="field '+extra+'"><label>'+name+'</label><div class="options">'+content+'</div></div>'
const basic=(fieldName,values,match)=>values.map(([v,txt])=>choice(fieldName,v,txt,match)).join('')
const splash=(i,title,hint,action,primary=false)=>'<button class="launch '+(primary?'primary':'')+'" data-do="'+action+'">'+icon(i,23)+'<span><strong>'+title+'</strong>'+(hint?'<small>'+hint+'</small>':'')+'</span>'+icon('fast',22)+'</button>'
export function homeScreen(save,opts){
  const available=!!save
  const last=save?.state
  const sub=available?MAPS[last.map].name+'　/　'+MODES[last.config.mode].name+'　/　'+fmtTime(last.time):'松河谷地　/　前线争夺　/　常规'
  $('home').innerHTML=`
  <div class="art"></div>
  <div class="dust">${Array.from({length:22},(_,j)=>'<i style="--x:'+(j*613%96)+'%;--y:'+(j*307%91)+'%;--t:'+(7+j%10)+'s;--d:-'+(j*7%13)+'s"></i>').join('')}</div>
  <header class="home-top">
    <div class="identity">${emblem}<div><b>RIDGEFALL</b><small>TACTICAL COMMAND</small></div></div>
    <nav>${tip(opts.muted?'mute':'audio',opts.muted?'打开声音':'静音','sound')}${tip('full','切换全屏','fullscreen')}${tip('settings','设置','settings')}</nav>
  </header>
  <div class="menu">
    <div class="logo"><h1>越岭行动</h1><div><i></i><b>RIDGEFALL</b><i></i></div></div>
    <div class="launches">
      ${splash(available?'play':'attack',available?'继续作战':'快速开战',sub,available?'continue':'quick',true)}
      ${splash('sliders','自定义战局','','setup')}
      ${splash('network','双人联机','','network')}
      ${splash('book','战地手册','','manual')}
    </div>
  </div>
  <footer class="home-bottom"><span><i></i> ${location.protocol==='file:'?'本地模式':document.querySelector('meta[name="ridgefall-relay"]')?'局域网模式':'网页模式'}</span><span>V 1.0.0</span></footer>`
}
export function dialog(title,sub,body,cls='',footer=''){
  const el=$('modal')
  el.innerHTML=`<section class="panel ${cls}" role="dialog" aria-modal="true" aria-label="${title}">
    <header class="panel-title"><div><span class="ticks"></span><h2>${title}</h2><span class="panel-sub">${sub}</span></div>${tip('close','关闭','back')}</header>
    <div class="inside">${body}</div>${footer?'<footer class="panel-foot">'+footer+'</footer>':''}</section>`
  el.hidden=false
}
export function setup(config,network,roommode='duel'){
  const map=MAPS[config.map],f=FACTIONS[config.faction],mode=MODES[config.mode]
  const tabs=Object.entries(MAPS).map(([k,m])=>choice('map',k,icon(m.icon,16)+m.name,config.map)).join('')
  const kinds=Object.keys(MODES).filter(k=>k!=='practice').filter(k=>!network||['front','siege'].includes(k)||(k==='hold'&&roommode==='coop')).map(k=>choice('mode',k,MODES[k].name,config.mode)).join('')
  const forces=Object.keys(FACTIONS).map(k=>[k,icon(FACTIONS[k].icon,18)+FACTIONS[k].name])
  dialog(network?'创建房间':'自定义战局',network?'CREATE ROOM':'MISSION SETUP',`
  <div class="setup-grid">
    <div class="map-brief">
      <div class="options map-tabs">${tabs}</div>
      <div class="map-box"><canvas id="preview" width="640" height="480"></canvas><div class="crosses"></div></div>
      <div class="map-footer"><span class="mono">${map.sub}</span><button id="seed" data-do="reroll" data-tip="更换地图种子，重新布置掩体">${icon('retry',15)} ${config.seed}</button></div>
      <p>${map.desc}</p>
    </div>
    <div class="brief">
      ${network?field('联机方式',basic('network',[['duel','双方对战'],['coop','协同对抗电脑']],roommode)):''}
      ${field('作战模式',kinds)}<p>${mode.desc}</p>
      ${field(network&&roommode==='duel'?'蓝方阵营 · 房主':'我方阵营',basic('faction',forces,config.faction))}
      <p>${f.desc}</p>
      ${field(network&&roommode==='duel'?'红方阵营 · 访客':'对方阵营',basic('enemy',forces,config.enemy))}
      ${network&&roommode==='duel'?'':field('电脑难度',basic('level',LEVELS.map((k,i)=>[i,k]),config.level))}
      <div class="setting-row">${['front','watch'].includes(config.mode)?field('目标积分',basic('goal',[240,480,900].map(i=>[i,i]),config.goal)):''}
      ${config.mode!=='watch'?field('战争迷雾',basic('fog',[[true,'开'],[false,'关']],config.fog)):''}</div>
    </div>
  </div>`,'setup',`<button class="flat" data-do="defaults">${icon('retry',17)} 恢复默认</button><button class="gold" data-do="${network?'create':'deploy'}">${network?'创建房间':'开始作战'} ${icon('fast')}</button>`)
  const s=terrain(config),preview=$('preview')
  drawMap(preview,briefingMap(s,640),s,-1)
}
export function settings(o){
  const tog=(k,t)=>field(t,basic(k,[[true,'开'],[false,'关']],o[k]))
  dialog('设置','SETTINGS',`
    <div class="setting-list">
      <div class="volume"><b>${icon(o.muted?'mute':'audio')} 游戏音量</b><input id="volume" type="range" aria-label="游戏音量" value="${o.volume}" min="0" max="100"><output>${o.volume}%</output></div>
      ${field('画面质量',basic('quality',[['low','流畅'],['medium','均衡'],['high','精细']],o.quality))}
      ${field('视角高度',basic('angle',[[.66,'低'],[.81,'标准'],[1.06,'高']],o.angle))}
      ${tog('bars','常显士兵血条')}${tog('ranges','选中时显示射程')}${tog('edge','鼠标贴边移屏')}${tog('hints','操作提示')}
    </div>
  `,'small',`<button class="flat" data-do="fullscreen">${icon('full',17)} 切换全屏</button><button class="gold" data-do="back">完成 ${icon('check',17)}</button>`)
}
const shortcut=[
  ['左键 · 拖框','选择分队，Shift 加选。双击分队选中同类。'],['右键','行军、集火、进入民房或登车。单键鼠标也可直接左键点击空地。'],
  ['右键拖动','在目的地按下，朝防守方向拖动后松开。多支分队会横向展开。也可按 F 或 M 再拖动。'],
  ['Shift + 右键','在已有的行军或推进命令后追加路径，最多八个目标。'],['Y','展开战术地图。虚线依据三个信标的占领进度显示控制前线。'],['I','查看所选分队的战斗状态，设置静默或自动补弹。'],
  ['W A S D','移动镜头，也可按住中键拖动或拖动小地图。'],['滚轮 · Q E','在光标处缩放，Q / E 旋转视角，H 回到指挥部。'],
  ['F · X · R','交战推进、就地坚守、撤回基地。'],['G · V','指定手雷落点、离开建筑或让乘员下车。'],
  ['N · B · T','打开增援、工事和支援面板。'],['Ctrl / ⌘ + 1–9','建立编队。按数字召回，连按两次定位。'],
  ['Tab · Z','切换分队，按住 Z 临时显示射程。'],['空格 · Esc','战术暂停，取消当前命令或打开暂停菜单。']
]
const guide=[
  ['快速上手',[
    ['flag','夺取信标','先选中步兵班，按 F 或点「推进」，再点战场里的 A、B、C 信标。也可以直接在小地图上右键下令。'],
    ['shield','守住阵地','在信标白圈内停留至进度满格。只要双方都在圈内，争夺就会暂停。交战推进会遇敌停下并开火压制，行军则优先抵达指定位置。'],
    ['money','增加兵力','右下角打开「增援」，用补给招募分队。开局已有兵营，建车库解锁主战坦克，建停机坪解锁直升机。'],
    ['target','结束战斗','前线争夺中，每个无人争夺的己方信标每秒增加 1 分。任意模式下摧毁敌指挥部也能取胜。'],
    ['mouse','触控操作','单指点选，点空地下令，拖动地面移动镜头。双指捏合缩放。拖动战壕起点可以连续挖掘。']
  ]],['部队与掩体',[
    ['rifle','就近隐蔽','士兵会借助石块、树木、墙体和战壕。掩体能挡住正面火力，侧后方来袭时效果减弱。密集射击会让步兵受压制。'],
    ['aid','战场救助','伤员有 24 秒等待救援。同班战友和附近卫生员能拖救并止血，卫生员还能治疗轻伤。每人至多复苏两次。'],
    ['home','房屋与运输','选中步兵后右键民房驻防，右键己方步战车登车。车辆可搭载两队。选中乘员或载具，按 V 离开。'],
    ['ammo','补弹维修','步兵和载具都消耗弹药。靠近指挥部、前哨站或补给车即可补弹。工兵会自动维修近处友军，也可右键指定受损设施。'],
    ['sliders','分队详情','点底部的分队名称或按 I，可查看每名士兵的状态，设置自主掩护、保持队形、静默待命和自动补弹。'],
    ['rank','老兵与特殊能力','每次击破敌军都会提升个人命中和射速，最多叠加五次。山猫旅擅侦察，磐石团装甲坚固，沙隼连可用两座地道口转移步兵。']
  ]],['后勤与工事',[
    ['outpost','补给线','每秒基础收入 3，每座信标额外增加 1.25。前哨站增加 2 个编制位，补给车会从指挥部出发运送弹药。保护车队，避免前线断供。'],
    ['tools','建造流程','在工事面板选项目，再选择我方视野内的空地。选中的空闲步兵会优先施工，未选择时自动调用工兵。工兵建造更快。'],
    ['trench','规划防线','点一次布置一段战壕或铁丝网，也可以按住拖动，最多延伸 40 米。战壕提供环形掩护，铁丝网减慢步兵，工兵能排除地雷。'],
    ['radar','战场支援','支援消耗补给且需要冷却。无人机可观察迷雾中的敌军，烟幕会阻断直射视线。炮击需要视野，落弹有延迟，也会误伤友军。'],
    ['tank','联合行动','装甲对步枪火力抗性高，遇到坦克可派反装甲组或呼叫炮击。迫击炮可以越过房屋攻击视野内目标，但有最小射程。']
  ]],['快捷键',shortcut]
]
export function manual(active=0,training=false){
  dialog('战地手册','FIELD MANUAL',`<div class="options guide-nav">${basic('guide',guide.map(([v],i)=>[i,v]),active)}</div>
    ${active===3?'<dl class="key-list">'+shortcut.map(([key,desc])=>'<dt>'+key+'</dt><dd>'+desc+'</dd>').join('')+'</dl>':
      '<div class="guide-list">'+guide[active][1].map(([ic,title,desc])=>'<div>'+icon(ic,24)+'<article><b>'+title+'</b><p>'+desc+'</p></article></div>').join('')+'</div>'}
  `,'guide',`${training&&active===0?'<button class="flat train-btn" data-do="practice">'+icon('target',17)+' 实战演练</button>':'<button class="flat" data-do="guidePrev">'+icon('back',17)+' 上一页</button>'}<span class="mono">${pad(active+1)} / 04</span><button class="gold" data-do="${active===3?'back':'guideNext'}">${active===3?'完成':'下一页'} ${icon('arrow',17)}</button>`)
}
export function pauseMenu(net,watch){
  dialog(net?'联机菜单':'战术暂停',net?'LIVE SESSION':'PAUSED',`
    ${net?'<p class="warning">联机战局仍在进行。</p>':''}
    <div class="pause-menu">
      ${splash('play','继续作战','','back',true)}
      ${!net&&!watch?splash('save','保存进度','','save'):''}
      ${splash('settings','设置','','settings')}${splash('book','战地手册','','manual')}
      ${net?'':splash('retry','重新开始','','restart')}
      ${splash('home','返回主菜单','','quit')}
    </div>`,'small paused')
}
export function results(g,t,net){
  const s=g.s,a=t<0?0:t,b=1-a,won=t===s.winner
  const title=t===-1?['蓝方胜利','红方胜利'][s.winner]:won?'作战胜利':'作战失利'
  const stat=(k,txt)=>'<div><span>'+s.sides[a].stats[k]+'</span><label>'+txt+'</label><span>'+s.sides[b].stats[k]+'</span></div>'
  dialog(title,t<0?'AFTER ACTION':won?'VICTORY':'DEFEAT',`
    <div class="final-summary">${icon('flag',21)}${s.reason}<span class="mono">${fmtTime(s.time)}</span></div>
    <div class="table" style="--a:${a?'var(--red)':'var(--blue)'};--b:${b?'var(--red)':'var(--blue)'}">
      <div class="sides"><b>${FACTIONS[s.sides[a].faction].name}</b><small>${MAPS[s.map].name}</small><b>${FACTIONS[s.sides[b].faction].name}</b></div>
      ${['front','watch'].includes(s.config.mode)?'<div class="points"><span>'+Math.floor(s.sides[a].score)+'</span><label>信标积分</label><span>'+Math.floor(s.sides[b].score)+'</span></div>':''}
      ${stat('captures','夺取信标')}${stat('kills','击破敌军')}${stat('loss','损失')}${stat('saved','救助伤员')}${stat('built','修筑设施')}${stat('delivered','完成运输')}${stat('spent','消耗补给')}
    </div>`,'report',`<button class="flat" data-do="quit">${icon('home',18)} 返回主菜单</button>${net?'':'<button class="gold" data-do="again">再来一局 '+icon('retry',17)+'</button>'}`)
}

const calls=['栎木','雨燕','白蜡','霜叶','原野','溯流','火石','孤鹭','铁杉','远望','云杉','雪松','苔原','青岩','风铃','鸢尾','云雀','风笛','林鸮','海松']
const statusCodes={aid:'前往救援',drag:'拖救伤员',heal:'止血包扎',fire:'正在交火',refill:'补给',work:'作业',pinned:'受压制',cover:'隐蔽',house:'驻楼',ready:'待命',move:'移动',evade:'躲避'}
export function squadPanel(app){
  const g=app.game,groups=app.input.selected.map(id=>g.get(id)).filter(q=>q&&!q.dead)
  if(!groups.length)return
  const q=groups[0],u=UNITS[q.kind],multi=groups.length>1
  const title=multi?groups.length+' 支分队':u.name+' '+pad(q.number)
  const behavior=q.doctrine||'auto',stock=q.restock===false?'manual':'resupply'
  const stance=[['auto','自主掩护'],['fixed','保持队形'],['silent','静默待命']]
  const desc={auto:'遇敌时选择附近掩体，主动还击。',fixed:'保持命令指定的队形，不主动转移到掩体。',silent:'仅执行指定集火命令时开火，其余时间保持隐蔽。'}
  const members=groups.map(w=>{
    const rows=g.members(w).map(m=>{
      const role=ROLES[m.role],rank=m.kills>=5?'精英':m.kills>=2?'老兵':'列兵'
      const active=m.down?'待救 '+Math.ceil(m.down-g.s.time)+'s':m.inside&&g.get(m.inside)?.kind==='unit'?'已登车':statusCodes[m.stance]||'待命'
      return `<tr>
        <td><b>${m.vehicle?role.name:calls[m.id%calls.length]}</b><small>${m.vehicle?'车组':role.name} · ${rank}</small></td>
        <td><b>${Math.max(0,Math.ceil(m.hp))} / ${m.max}</b><i><em style="width:${Math.max(0,m.hp/m.max*100)}%;background:${m.hp<m.max*.3?'var(--red)':'var(--green)'}"></em></i></td>
        <td>${m.role==='supply'?Math.floor(m.stock)+' 库存':Math.floor(m.ammo)+' / '+role.ammo}</td>
        <td>${m.kills}</td><td class="${m.down||m.pin>.78?'hurt':''}">${active}</td></tr>`
    }).join('')
    return (multi?'<tr class="squad-divider"><th colspan="5">'+UNITS[w.kind].name+' '+pad(w.number)+'</th></tr>':'')+rows
  }).join('')
  const message=multi?'将战术设置应用到所选的全部分队。':u.desc
  const primary=ROLES[u.men[0]]
  const stats=multi?'':`<div class="readings">
    <span>${icon('recon',16)}视野 <b>${Math.round(g.members(q)[0]?.spot||primary.sight)} m</b></span>
    <span>${icon('target',16)}射程 <b>${primary.min?primary.min+'–':''}${primary.range} m</b></span>
    <span>${icon('move',16)}速度 <b>${primary.speed} m/s</b></span>
  </div>`
  dialog(title,'UNIT STATUS',`
    <p>${message}</p>${stats}
    <table class="soldiers"><thead><tr><th>编制</th><th>生命</th><th>弹药</th><th>击破</th><th>状态</th></tr></thead><tbody>${members}</tbody></table>
    <div class="tactics">${field('交战方式',basic('doctrine',stance,behavior))}${field('耗尽时补弹',basic('doctrine',[['resupply','自动返回'],['manual','手动']],stock))}</div>
    <p class="stance-desc">${desc[behavior]}${stock==='resupply'?' 缺弹会前往补给点，补齐后返回。':' 补给点附近仍会自动补弹。'}</p>`,'unit-panel',
    '<button class="flat" data-do="locate">'+icon('target',16)+' 定位分队</button><button class="gold" data-do="back">返回战场 '+icon('arrow',16)+'</button>')
}
