import {W,H,MAPS,seeded,segment,dist2,within,sidePos,home,clamp} from './data.js'

export const crossings = [36,90,144]
export const river = y=>120 + Math.sin((y-90)/18)*5 + Math.sin((y-90)/8)*2.2
export const onBridge = (x,y)=>Math.abs(x-120)<18 && crossings.some(z=>Math.abs(y-z)<6)
export const water = (map,x,y)=>map==='vale' && Math.abs(x-river(y))<7.2 && !onBridge(x,y)
export const inMap = (p,r=0)=>p && isFinite(p.x)&&isFinite(p.y) && p.x>=r && p.y>=r && p.x<=W-r && p.y<=H-r
export const paved = (roads,p,margin=0)=>roads.some(({path,width})=>path.some((v,i)=>i && within(p,segment(p,path[i-1],v),width/2+margin)))

const xy = (x,y)=>({x,y})
export function terrain(config){
  const {map,seed}=config, rand=seeded(seed),points=[],roads=[],props=[],patches=[]
  const at=map==='vale'?[[88,36],[120,90],[152,144]]:map==='frost'?[[121,31],[120,90],[119,149]]:[[76,49],[120,90],[164,131]]
  const role=MAPS[map]
  at.forEach(([x,y],i)=>points.push({x,y,name:role.points[i],i,owner:-1,progress:0,contested:false}))
  // Road centre lines are shared by terrain painting, route costs and the command map.
  function road(width,...path){roads.push({width,path:path.map(([x,y])=>xy(x,y))})}
  const both=(w,...p)=>{road(w,...p);road(w,...p.map(([x,y])=>[W-x,H-y]))}
  road(7,[-40,90],[26,90],[68,90],[110,90],[168,90],[280,90])
  if(map==='vale'){
    both(5.4,[26,90],[44,65],[61,51],[85,36],[154,36],[184,55],[214,90])
    both(4.6,[86,-8],[88,36],[72,68],[68,90],[75,111],[90,144],[91,190])
    both(3.2,[26,90],[26,134],[58,150],[90,144])
  }else if(map==='frost'){
    for(const x of [38,77,116,163,202]) road(5.8,[x,-20],[x,200])
    for(const y of [31,61,119,149]) road(5.5,[-20,y],[260,y])
    both(4,[42,90],[77,61],[116,31])
  }else{
    both(5,[26,90],[48,82],[76,49],[125,37],[176,52],[214,90])
    both(4,[76,49],[103,63],[120,90],[152,93],[176,52],[193,0])
    both(3,[30,0],[37,40],[26,90],[22,115],[53,167],[58,190])
  }
  let id=1
  const add=(kind,x,y,r,hp,extra={})=>{
    const p={id:id++,x,y,kind,r,hp,max:hp,model:Math.floor(rand()*5),...extra}
    props.push(p)
    return p
  }
  const notClear=(p,r,pad=.6)=>props.some(o=>within(p,o,o.r+r+pad))
  const block=(p,r)=>!inMap(p,r)||[0,1].some(i=>within(p,home(i),r+24))||points.some(q=>within(p,q,r+3.5))||
      (map==='vale'&&Math.abs(p.x-river(p.y))<8+r)||paved(roads,p,r+.3)||notClear(p,r)
  function twins(kind,x,y,r,hp,extra={}) {
    for(let t=0;t<2;t++) {
      const p=sidePos(t,x,y)
      if(!block(p,r))add(kind,p.x,p.y,r,hp,extra)
    }
  }
  // Always leave a clear staging area between each command post and the main road.
  for(const team of [0,1]){
    for(const [x,y,k] of [[17,79,'crate'],[20,79,'crate'],[18,102,'barrel'],[16,104,'crate'],[32,73,'crate'],[35,74,'barrel'],[43,100,'wall'],[47,100,'wall'],[52,81,'wall'],[52,77,'wall']]){
      const p=sidePos(team,x,y)
      add(k,p.x,p.y,k==='wall'?1.95:1.1,k==='wall'?120:70,{rot:x===52?1.571:0})
    }
  }
  if(map==='frost'){
    for(const x of [16,56,95,139,183,222]){
      for(const y of [14,45,75,105,135,166]){
        for(let j=0;j<2;j++){
          const p=xy(x+j*12-6,y+rand()*3-1.5)
          if(!block(p,4.8)&&rand()<.76)add('house',p.x,p.y,4.8,450,{high:true,rot:rand()<.5?0:1.571})
        }
      }
    }
  }else{
    for(const [x,y] of [[62,35],[76,21],[75,30],[69,42],[92,19],[98,52],[88,56],[82,77],[92,81],[97,101],[84,104],[88,115],[40,144],[45,159],[54,161],[68,120],[26,30],[20,41]]){
      if(map==='dune' && rand()<.54)continue
      twins('house',x,y,4.6,390,{high:true,rot:rand()<.5?0:1.571})
    }
  }
  for (let n=0;n<65;n++){
    const x=10+rand()*108,y=5+rand()*170,k=rand()
    if(k<.32)twins('crate',x,y,1.35,65)
    else if(k<.5)twins('truck',x,y,2.5,100,{rot:rand()*3.14})
    else {
      const v=rand()<.5
      for(let j=0;j<3;j++)twins('wall',x+(!v?j*4:0),y+(v?j*4:0),1.68,120,{rot:v?1.571:0})
    }
  }
  // Cover near each beacon makes a controlled approach useful even on sparse layouts.
  for(const p of points){
    for(const s of [-1,1]){
      for(const dx of [-3.6,0,3.6]){
        let q=xy(p.x+dx,p.y+s*7)
        if(!notClear(q,1.6,0)&&!water(map,q.x,q.y)) add('wall',q.x,q.y,1.65,120,{rot:0})
      }
    }
  }
  for(let j=0;j<(map==='dune'?24:12);j++){
    const x=5+rand()*109,y=rand()*H
    for(let i=0;i<4;i++)twins('rock',x+rand()*9-4,y+rand()*12-6,.9+rand()*1.5,185,{rot:rand()*6})
  }
  for(let k=0;k<(map==='vale'?47:25);k++){
    const cx=rand()*W,cy=rand()*H
    patches.push({x:cx,y:cy,r:5+rand()*14})
    for(let j=0;j<(map==='dune'?4:10);j++){
      const p=xy(cx+rand()*18-9,cy+rand()*18-9)
      if(!block(p,1.15))add('tree',p.x,p.y,.81,72,{rot:rand()*6,size:.7+rand()*.55})
    }
  }
  for(const t of [0,1]){
    for(let j=0;j<32;j++){
      const p=sidePos(t,3+rand()*58,54+rand()*72)
      if(!inMap(p,2)||paved(roads,p,2)||notClear(p,1.15)||within(p,home(t),20)|| (p.x>22&&p.x<47&&p.y>67&&p.y<112))continue
      add('tree',p.x,p.y,.8,75,{rot:rand()*6,size:.8+rand()*.55})
    }
  }
  return {map,seed,roads,points,props,patches,nextId:id}
}

// Grid navigation for infantry / vehicles. Local line smoothing removes grid artefacts.
const G=2, NX=W/G,NY=H/G,N=NX*NY
const cell=(x,y)=>clamp(Math.floor(y/G),0,NY-1)*NX+clamp(Math.floor(x/G),0,NX-1)
const mid=i=>({x:(i%NX+.5)*G,y:(Math.floor(i/NX)+.5)*G})
const neighbours=[1,-1,NX,-NX,NX+1,NX-1,-NX+1,-NX-1]
export class Navigation{
  constructor(s) {
    this.road=new Uint8Array(N)
    this.water=new Uint8Array(N)
    for(let i=0;i<N;i++){
      const p=mid(i)
      this.road[i]=paved(s.roads,p)?1:0
      this.water[i]=water(s.map,p.x,p.y)?1:0
    }
    this.seen=new Uint32Array(N)
    this.step=0
    this.cost=new Float64Array(N)
    this.previous=new Int32Array(N)
    this.rebuild(s)
  }
  rebuild(s){
    this.walk=this.water.slice();this.drive=this.water.slice();this.block=new Int32Array(N);this.slow=new Uint8Array(N)
    this.cover=[];this.bins=Array.from({length:300},()=>[])
    for(const o of s.props){
      if(o.dead)continue
      const low=['trench','wire','mines','pad','tunnel'].includes(o.kind),wall=o.kind==='wall'
      const r=o.r+(o.high?1.2:.3)
      if(!['wire','mines','pad','tunnel'].includes(o.kind)&&o.built!==false) {
        this.cover.push(o)
        this.bins[this.bin(o)].push(o)
      }
      if(low&&o.kind!=='wire')continue
      for(let i=Math.min(NY-1,Math.floor((o.y+r+1.5)/G));i>=Math.max(0,Math.floor((o.y-r-1.5)/G));i--){
        for(let j=Math.max(0,Math.floor((o.x-r-1.5)/G));j<=Math.min(NX-1,Math.floor((o.x+r+1.5)/G));j++){
          const ix=i*NX+j,p=mid(ix)
          const d=wall?Math.hypot(Math.max(0,Math.abs((o.rot?p.y-o.y:p.x-o.x))-1.7),o.rot?p.x-o.x:p.y-o.y):Math.sqrt(dist2(p,o))
          if(o.high && d<o.r)this.block[ix]=o.id
          if(low){if(d<o.r+1.5)this.slow[ix]=1;continue}
          if(d<(wall?1:o.r+(o.high?.6:.14)))this.walk[ix]=1
          if(!wall&&!['tree','crate','barrel'].includes(o.kind)&&d<o.r+1.45)this.drive[ix]=1
        }
      }
    }
  }
  bin(p){return clamp(Math.floor(p.x/12),0,19)+20*clamp(Math.floor(p.y/12),0,14)}
  near(p,r){
    const found=[]
    for(let y=Math.max(0,Math.floor((p.y-r)/12));y<=Math.min(14,Math.floor((p.y+r)/12));y++){
      for(let x=Math.max(0,Math.floor((p.x-r)/12));x<=Math.min(19,Math.floor((p.x+r)/12));x++){
        for(const o of this.bins[y*20+x])if(!o.dead&&within(p,o,r))found.push(o)
      }
    }
    return found
  }
  rate(p,vehicle){const i=cell(p.x,p.y);return !vehicle&&this.slow[i]?.27:this.road[i]?(vehicle?1.24:1.06):1}
  open(p,vehicle){return inMap(p,.35)&&!(vehicle?this.drive:this.walk)[cell(p.x,p.y)]}
  nearestFree(p,vehicle=false){
    const grid=vehicle?this.drive:this.walk
    const i=cell(p.x,p.y)
    if(!grid[i]&&inMap(p,.6))return {x:p.x,y:p.y}
    for(let r=1;r<20;r++){
      let best=-1,bd=Infinity
      for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
        if(Math.max(Math.abs(x),Math.abs(y))!==r)continue
        const t=i+y*NX+x
        if(t<0||t>=N||grid[t]||Math.abs(t%NX-i%NX)>r)continue
        const d=dist2(mid(t),p)
        if(d<bd){bd=d;best=t}
      }
      if(best!==-1)return mid(best)
    }
    return mid(i)
  }
  clear(a,b,grid=this.block,from=-1,to=-1){
    // Traverse every grid boundary. Even a very thin intersection at a corner counts.
    const dx=b.x-a.x,dy=b.y-a.y,sx=Math.sign(dx),sy=Math.sign(dy)
    let x=Math.floor(a.x/G),y=Math.floor(a.y/G)
    const gx=Math.floor(b.x/G),gy=Math.floor(b.y/G)
    const tx=sx?G/Math.abs(dx):Infinity,ty=sy?G/Math.abs(dy):Infinity
    let nextX=sx?((x+(sx>0?1:0))*G-a.x)/dx:Infinity
    let nextY=sy?((y+(sy>0?1:0))*G-a.y)/dy:Infinity
    const occupied=i=>{const id=grid[i];return id&&id!==from&&id!==to}
    for(let n=0;(x!==gx||y!==gy)&&n<NX+NY+3;n++){
      if(x!==gx&&y!==gy&&Math.abs(nextX-nextY)<1e-9){
        if(grid!==this.block&&(occupied(y*NX+x+sx)||occupied((y+sy)*NX+x)))return false
        x+=sx;y+=sy;nextX+=tx;nextY+=ty
      }else if(x!==gx&&(y===gy||nextX<nextY)){
        x+=sx;nextX+=tx
      }else{
        y+=sy;nextY+=ty
      }
      if(occupied(y*NX+x))return false
    }
    return true
  }
  route(a,dest,vehicle=false){
    const grid=vehicle?this.drive:this.walk,b=this.nearestFree(dest,vehicle)
    if(this.clear(a,b,grid))return [b]
    const start=cell(a.x,a.y),goal=cell(b.x,b.y),token=++this.step
    const {cost,previous,seen,road,slow}=this
    const heap=[],score=[]
    function push(id,f){
      let n=heap.length
      while(n>0){
        let parent=(n-1)>>1
        if(score[parent]<=f)break
        score[n]=score[parent];heap[n]=heap[parent];n=parent
      }
      score[n]=f;heap[n]=id
    }
    function pop(){
      const first=heap[0],last=heap.pop(),f=score.pop()
      if(heap.length){
        let i=0
        while(i*2+1<heap.length){
          let c=i*2+1;if(c+1<heap.length&&score[c+1]<score[c])c++
          if(f<=score[c])break
          heap[i]=heap[c];score[i]=score[c];i=c
        }
        heap[i]=last;score[i]=f
      }
      return first
    }
    const gx=goal%NX,gy=Math.floor(goal/NX)
    let closest=start,bd=Infinity
    cost[start]=0;seen[start]=token;push(start,0)
    while(heap.length){
      const i=pop()
      if(i===goal){closest=i;break}
      const d=(i%NX-gx)**2+(Math.floor(i/NX)-gy)**2
      if(d<bd){closest=i;bd=d}
      for(let k=0;k<8;k++){
        const j=i+neighbours[k]
        if(j<0||j>=N||grid[j]||Math.abs(j%NX-i%NX)>1)continue
        if(k>3&&(grid[i+(j%NX-i%NX)]||grid[i+(j>i?NX:-NX)])&&!grid[i])continue
        const next=cost[i]+(k<4?1:1.4142)*(slow[j]&&!vehicle?3.6:road[j]?(vehicle?.77:.93):1)
        if(seen[j]===token&&cost[j]<=next)continue
        seen[j]=token;cost[j]=next;previous[j]=i
        const x=Math.abs(j%NX-gx),y=Math.abs(Math.floor(j/NX)-gy)
        push(j,next+(Math.max(x,y)+.4142*Math.min(x,y))*.85)
      }
    }
    const raw=[closest===goal?b:mid(closest)]
    for(let j=closest;j!==start&&previous[j]!==start;j=previous[j])raw.push(mid(previous[j]))
    raw.reverse()
    if(!grid[start]&&!this.clear(a,raw[0],grid))raw.unshift(mid(start))
    const path=[]
    let last=a
    for(let j=0;j<raw.length;){
      let k=j
      while(k+1<raw.length&&k-j<14&&this.clear(last,raw[k+1],grid))k++
      last=raw[k];path.push(last);j=k+1
    }
    return path
  }
}
