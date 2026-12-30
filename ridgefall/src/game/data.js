// All distances are in world metres. The simulation advances in fixed 100 ms ticks.
export const W = 240, H = 180, DT = 0.1
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
export const dist2 = (a,b) => (a.x-b.x)**2+(a.y-b.y)**2
export const dist = (a,b) => Math.sqrt(dist2(a,b))
export const within = (a,b,r) => dist2(a,b)<=r*r
export const pos = ({x,y}) => ({x,y})
export const mix = (a,b,t) => a+(b-a)*t
export const lerp = (a,b,t) => ({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)})
export const angle = (a,b) => Math.atan2(b.y-a.y,b.x-a.x)
export const offset = (a,t,r) => ({x:a.x+r*Math.cos(t),y:a.y+r*Math.sin(t)})
// Shared by the simulation and the ground preview for a directed deployment.
export function formationSlot(p,bearing,index,total){
  const rank=Math.floor(index/5),width=Math.min(5,total-rank*5)
  const center=offset(p,bearing,-rank*8)
  const dest=offset(center,bearing+Math.PI/2,(index%5-(width-1)/2)*9.6)
  return {x:clamp(dest.x,1,W-1),y:clamp(dest.y,1,H-1)}
}
export const nearest = (items, from, test=()=>true) => {
  let best = null, dd = Infinity
  for (const p of items) {
    const d = dist2(from,p)
    if (d<dd && test(p)) { dd=d; best=p }
  }
  return best
}
export function segment(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y
  return lerp(a,b,clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1))
}
export function seeded(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export const MAPS = {
  vale: {name:'松河谷地',sub:'PINE VALLEY',desc:'河谷贯穿南北，三座桥梁连接两岸。桥头农舍适合驻防。', points:['北林','渡口','粮仓'], icon:'forest'},
  frost: {name:'霜港工区',sub:'FROST YARD',desc:'铁路穿过积雪厂区。仓库遮挡视线，街巷里适合步兵迂回。',points:['货站','工厂','老街'], icon:'snow'},
  dune: {name:'日落盐原',sub:'SALT BASIN',desc:'沙地开阔，石脊和绿洲分隔战线。装甲部队可以快速穿插。',points:['水井','哨塔','油田'],icon:'sun'}
}
export const MODES = {
  practice:{name:'实战演练',desc:'按提示熟悉基本指令，最后占领渡口并守住 5 秒。'},
  front:{name:'前线争夺',desc:'控制信标，每座每秒 +1 分。率先达标或摧毁敌方指挥部获胜。'},
  siege:{name:'基地突袭',desc:'突破防线，摧毁敌方指挥部。占领信标能增加补给收入。'},
  hold:{name:'坚守防线',desc:'在六波进攻中守住指挥部。抵御最后一波或摧毁敌方指挥部即可获胜。'},
  watch:{name:'战地观摩',desc:'观看两位 AI 指挥官争夺信标，可自由移动镜头或切换时间倍率。'}
}
export const FACTIONS = {
  lynx:{name:'山猫旅',sub:'LYNX',desc:'机动步兵 · 视野 +15% · 无人机冷却缩短 40%',icon:'recon',colors:[0x53634c,0xb3b59a,0x354439]},
  basalt:{name:'磐石团',sub:'BASALT',desc:'装甲突击 · 地面载具耐久 +25% · 工事耐久 +20%',icon:'tank',colors:[0x666f71,0xa6b0ad,0x424745]},
  kestrel:{name:'沙隼连',sub:'KESTREL',desc:'游击渗透 · 步兵招募费用 −20% · 可建地下通道',icon:'wing',colors:[0x96805d,0xd3c195,0x534834]}
}
export const LEVELS = ['新兵','常规','精锐']
export const DEFAULTS={map:'vale',mode:'front',faction:'lynx',enemy:'basalt',level:1,goal:480,seed:1947,fog:true}
export function normalize(raw={}){
  const key=(id,obj)=>Object.hasOwn(obj,raw[id])?raw[id]:DEFAULTS[id]
  return {map:key('map',MAPS),mode:key('mode',MODES),faction:key('faction',FACTIONS),enemy:key('enemy',FACTIONS),
    level:[0,1,2].includes(raw.level)?raw.level:1,goal:[240,480,900].includes(raw.goal)?raw.goal:480,
    seed:Number.isSafeInteger(raw.seed)?(raw.seed>>>0):DEFAULTS.seed,fog:raw.fog!==false}
}
export const UNITS={
  rifle:{name:'步兵班',en:'RIFLES',icon:'rifle',desc:'全能步兵，可占领、驻守、投掷手雷与救援战友。',cost:72,time:7,men:['leader','rifle','rifle','gunner','rifle']},
  sapper:{name:'工兵组',en:'ENGINEERS',icon:'tools',desc:'快速修筑防线、排雷、自动维修附近建筑和载具。',cost:64,time:6,men:['engineer','engineer','rifle']},
  aid:{name:'救护组',en:'MEDICS',icon:'aid',desc:'会主动寻找附近的伤员，拖回掩体急救，也能治疗轻伤。',cost:72,time:7,men:['medic','medic','rifle']},
  rocket:{name:'反装甲组',en:'ANTI-ARMOR',icon:'rocket',desc:'携带反装甲火箭，优先攻击装甲目标与防御工事。',cost:105,time:10,men:['rocket','rocket','rifle'],need:'camp'},
  recon:{name:'侦察组',en:'RECON',icon:'recon',desc:'高视野精准射手，适合侧翼侦察和远距离对抗步兵。',cost:90,time:9,men:['sniper','sniper'],need:'camp'},
  mortar:{name:'迫击炮组',en:'MORTARS',icon:'mortar',desc:'高抛弹道越过障碍，需要友军视野。最小射程 16 米。',cost:130,time:13,men:['mortar','rifle'],need:'camp'},
  supply:{name:'补给车',en:'SUPPLY',icon:'truck',desc:'移动弹药库，给 13 米内的友军补弹。回指挥部可以补足库存。',cost:80,time:7,men:['supply'],vehicle:true},
  ifv:{name:'步兵战车',en:'CARRIER',icon:'ifv',desc:'速射机炮支援步兵，可运载两个步兵分队。',cost:155,time:14,men:['ifv'],vehicle:true,capacity:2,need:'factory'},
  tank:{name:'主战坦克',en:'ARMOR',icon:'tank',desc:'重甲主炮，能碾碎矮墙和铁丝网。侧后方装甲较薄。',cost:235,time:21,men:['tank'],vehicle:true,need:'factory'},
  heli:{name:'武装直升机',en:'GUNSHIP',icon:'heli',desc:'空中火力平台，无视地形。可被火箭与机枪击落。',cost:270,time:23,men:['heli'],vehicle:true,air:true,need:'pad'}
}
// Weapon cadence, protection, anti-armor capability and spotting are independent per combatant.
function spec(name, hp, speed, sight, range, damage, cycle, ammo, accuracy, extra={}){
  return {name,hp,speed,sight,range,damage,cycle,ammo,accuracy,...extra}
}
export const ROLES={
  leader:spec('班长',90,3.85,39,28,16,.85,45,.63),
  rifle:spec('步枪手',78,3.85,36,27,15,.9,42,.6),
  gunner:spec('机枪手',84,3.55,37,30,10,.38,85,.54,{pin:.21}),
  engineer:spec('工兵',78,3.75,34,24,13,.95,38,.6),
  medic:spec('卫生员',74,4.35,34,20,12,1,32,.58),
  rocket:spec('火箭手',80,3.6,39,35,84,3.8,9,.83,{ap:true,blast:3.8}),
  sniper:spec('狙击手',72,4,57,42,49,2.4,24,.9),
  mortar:spec('炮手',72,3.4,32,63,54,4.8,13,.68,{blast:6,min:16,arc:true}),
  supply:spec('补给卡车',165,6.55,32,0,0,0,0,0),
  ifv:spec('步兵战车',335,5.8,44,32,27,1.05,48,.76,{armor:.32,blast:2.4}),
  tank:spec('主战坦克',525,4.4,45,38,120,4.6,20,.86,{armor:.105,ap:true,blast:4.8}),
  heli:spec('武装直升机',255,8.4,53,35,40,1.55,28,.78,{ap:true,blast:2.8,air:true}),
  nest:spec('重机枪',335,0,46,34,14,.36,150,.61,{pin:.23}),
  hq:spec('警卫',1500,0,46,31,14,.55,Infinity,.68)
}
export const BUILD={
  hq:{name:'指挥部',icon:'hq',hp:1500,r:6,high:true,desc:'生产、补给和维修中心。失守则战败。'},
  fob:{name:'前哨站',icon:'outpost',cost:125,time:12,hp:520,r:4.1,high:true,desc:'提高 2 个编制上限，前置集结与补弹。补给车自动往返。'},
  camp:{name:'兵营',icon:'tent',cost:95,time:9,hp:355,r:3.7,high:true,desc:'解锁反装甲、侦察和迫击炮组，缩短步兵招募时间。'},
  factory:{name:'车库',icon:'factory',cost:150,time:13,hp:470,r:4.6,high:true,desc:'解锁步兵战车与主战坦克，自动维修周围的友方车辆。'},
  pad:{name:'停机坪',icon:'heli',cost:155,time:14,hp:370,r:4.8,desc:'解锁武装直升机，为附近直升机补充弹药并维修。'},
  clinic:{name:'救护站',icon:'aid',cost:86,time:9,hp:305,r:3,high:true,desc:'自动派出救护组，持续治疗 16 米内的步兵。'},
  trench:{name:'战壕',icon:'trench',cost:30,time:6,hp:365,r:1.2,line:true,desc:'拖动绘制壕沟，步兵可就近入壕。每 10 米一段。'},
  nest:{name:'机枪巢',icon:'nest',cost:95,time:9,hp:335,r:2.1,desc:'自动压制步兵。需定期补充弹药。'},
  wire:{name:'铁丝网',icon:'wire',cost:18,time:4,hp:110,r:1,line:true,desc:'拖动布设，显著减慢步兵。每 10 米一段。'},
  mines:{name:'雷场',icon:'mine',cost:55,time:6,hp:45,r:2,desc:'敌军接近时引爆。敌方工兵可发现并自动清除。'},
  tunnel:{name:'地道口',icon:'tunnel',cost:68,time:7,hp:165,r:1.8,desc:'沙隼连专属。建两座后，步兵可穿行至另一端。'}
}
export const SUPPORT={
  scan:{name:'无人机侦察',icon:'radar',cost:30,cd:42,r:37,desc:'照亮目标周边 37 米区域，持续 20 秒。'},
  smoke:{name:'烟幕掩护',icon:'smoke',cost:22,cd:22,r:10,desc:'制造一道烟幕，遮挡直射火力 14 秒。'},
  drone:{name:'巡飞无人机',icon:'drone',cost:68,cd:36,r:4.8,desc:'从最近的指挥部或前哨站起飞，俯冲攻击可见地点。途中可能被击落。'},
  barrage:{name:'炮火支援',icon:'barrage',cost:110,cd:72,r:12,desc:'延迟 3 秒后对可见区域投射 7 发炮弹。注意友军。'}
}
export const ORDERS = {hold:'坚守',move:'行军',attack:'推进',focus:'集火',retreat:'撤回',build:'施工',board:'登车',garrison:'驻防',tunnel:'穿行',convoy:'运输',repair:'维修'}
export const SIGNALS = ['A','B','C']
export const fmtTime = t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
export const home = team=>({x: team?213:27, y:90})
export const sidePos = (team,x,y)=>team?{x:W-x,y:H-y}:{x,y}
export const colors = ['#61dbff','#ff796c','#e1d9bb']
