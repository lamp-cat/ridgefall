import {icon} from './icons.js'
import {within,nearest} from '../game/data.js'
import {$} from './menus.js'

const instructions=[
  ['选择分队','在左侧列表或战场上点选任意一支步兵班。','定位步兵'],
  ['控制北林','点「定位 A」，再点战场上的 A 信标。部队进入圈内后会自动占领。','定位 A'],
  ['修筑战壕','点「选择工兵」，打开右下角的工事，选择战壕，再点击标记处的空地。','选择工兵'],
  ['调集增援','打开右下角的增援，招募反装甲组或其他分队，等待训练完成。','打开增援'],
  ['侦察渡口','点「定位 B」，打开支援，选择无人机侦察，再点战场中央。','定位 B'],
  ['夺取渡口','一支敌军正在接近。集合部队向 B 点推进，占领信标并维持 5 秒。','集结部队']
]
export function practiceStep(app){
  const g=app.game,i=app.input,s=g.s,lesson=s.lesson
  if(!lesson||s.winner!==-1)return
  const start=lesson.n
  if(lesson.n===0&&i.selected.some(id=>g.get(id)?.kind==='rifle'))lesson.n=1
  if(lesson.n===1&&s.points[0].owner===0)lesson.n=2
  if(lesson.n===2&&g.has(0,'trench'))lesson.n=3
  if(lesson.n===3&&g.side(0).number>5)lesson.n=4
  if(lesson.n===4&&s.scans.some(p=>p.team===0)){
    lesson.n=5
    const q=g.squads(1).find(q=>q.kind==='rifle')
    if(q)g.command(q,'attack',s.points[1])
  }
  if(lesson.n!==start){app.audio.cue('notice');i.lessonSpot=null}
  if(lesson.n===2&&!i.lessonSpot){
    const a={x:60,y:94}
    for(let r=0;r<15&&!i.lessonSpot;r++){
      for(let t=0;t<12;t++){
        const p={x:a.x+r*Math.cos(t*.524),y:a.y+r*Math.sin(t*.524)}
        if(!g.site(0,'trench',p).error){i.lessonSpot=p;break}
      }
    }
  }
  const [title,desc,action]=instructions[lesson.n]
  let instruction=desc
  if(lesson.n===2&&s.props.some(o=>o.team===0&&o.kind==='trench'&&!o.dead&&!o.built))instruction='施工命令已下达，保持当前命令，等待第一段战壕完工。'
  if(lesson.n===3&&g.side(0).queue.length)instruction='增援已进入生产队列。可以用右上角的时间倍率加快训练。'
  if(lesson.n===5&&lesson.hold>0)instruction='保持占领，守住渡口 '+Math.floor(lesson.hold)+' / 5 秒。'
  const wrap=$('practice')
  wrap.hidden=i.expanded||i.tab&&innerWidth<700
  const signature=lesson.n+instruction
  if(wrap.dataset.page===signature)return
  wrap.dataset.page=signature
  wrap.innerHTML='<div><b><i>0'+(lesson.n+1)+' / 06</i>'+title+'</b><p>'+instruction+'</p></div><button data-do="lesson">'+icon('target',15)+action+'</button>'
}
export function practiceAction(app){
  const g=app.game,i=app.input,n=g.s.lesson?.n
  const find=kind=>g.squads(0).find(q=>q.kind===kind&&!q.inside)
  if(n===0||n===2){
    const q=find(n===0?'rifle':'sapper')||find('rifle')
    if(q){i.select([q.id]);i.follow(n===2?i.lessonSpot||q:q)}
  }else if(n===3){
    if(i.tab!=='train')i.toggleTab('train')
  }else{
    if(n===5){
      const ids=i.own().filter(q=>q.kind!=='supply'&&!q.inside).map(q=>q.id)
      i.select(ids)
    }
    const p=g.s.points[n===1?0:1]
    i.follow(p)
    if(n===5)i.order('attack',p)
  }
}
