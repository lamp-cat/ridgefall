import {W,H,seeded,offset,angle,dist,home,sidePos,within} from '../game/data.js'
import {river,water,paved} from '../game/terrain.js'

export const RANGE=82
export const LAND_W=W+2*RANGE, LAND_H=H+2*RANGE
export function canvas(w,h){
  const el=document.createElement('canvas')
  el.width=w;el.height=h;return el
}
export function line(c,path,color,width,dash=[]){
  c.beginPath()
  for(const p of path)c.lineTo(p.x,p.y)
  c.lineWidth=width;c.strokeStyle=color;c.setLineDash(dash);c.stroke();c.setLineDash([])
}
function fill(c,pts,color){
  c.beginPath()
  for(const p of pts)c.lineTo(p.x,p.y)
  c.closePath();c.fillStyle=color;c.fill()
}
function noise(c,seed,strength=1){
  const rand=seeded(seed)
  c.save()
  c.resetTransform()
  c.globalCompositeOperation='soft-light'
  for(const [size,opacity] of [[14,.34],[32,.21],[64,.18],[128,.21],[256,.16],[512,.14],[1024,.13],[2048,.15]]){
    const patch=canvas(size,size)
    const ctx=patch.getContext('2d'), d=ctx.createImageData(size,size)
    const data=new Uint32Array(d.data.buffer)
    for(let i=0;i<data.length;i++)data[i]=0xff000000+0x10101*(rand()*255|0)
    ctx.putImageData(d,0,0);c.globalAlpha=opacity*strength
    c.drawImage(patch,0,0,c.canvas.width,c.canvas.height)
    patch.width=patch.height=1
  }
  c.restore()
}
export function paintLand(s,detail=8){
  const output=canvas(LAND_W*detail,LAND_H*detail)
  const c=output.getContext('2d',{alpha:false})
  c.scale(detail,detail);c.translate(RANGE,RANGE)
  const rand=seeded(s.seed+21),cold=s.map==='frost',dry=s.map==='dune'
  const colors=cold?['#c5cfd0','#a7b6bb','#dde4e4','#acb4ab','#999e97']:dry?
    ['#c9a874','#deb883','#b49261','#dfb881','#a37a4d']:['#909553','#a0a259','#858c4a','#b4a65d','#67743a']
  c.fillStyle=colors[0];c.fillRect(-RANGE,-RANGE,LAND_W,LAND_H)
  function gradient(x,y,r,color){
    const g=c.createRadialGradient(x,y,.001,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  for(let j=0;j<800;j++){
    gradient(rand()*LAND_W-RANGE,rand()*LAND_H-RANGE,rand()*28+4,colors[Math.floor(1+rand()*4)]+'9b')
  }
  if(!cold){
    for(let k=0;k<86;k++){
      const x=rand()*310-35,y=rand()*250-35,w=rand()*28+12,h=rand()*30+5
      c.save();c.translate(x,y);c.rotate((rand()-.5)*.74)
      c.globalAlpha=dry?.18:.39
      c.fillStyle=colors[1+(rand()*4|0)];c.fillRect(-w/2,-h/2,w,h)
      c.globalAlpha=dry?.067:.093
      for(let j=0;j<h;j+=.96){
        c.fillStyle=rand()>.44?'#534f33':'#f9df8a';c.fillRect(-w/2,j-h/2,w,.28+rand()*.21)
      }
      c.restore()
    }
  }
  for(const p of s.patches){
    gradient(p.x,p.y,p.r,cold?'#61737780':dry?'#9f6c409e':'#435926b9')
  }
  for(let j=0;j<22000;j++){
    const x=rand()*LAND_W-RANGE,y=rand()*LAND_H-RANGE
    c.fillStyle=rand()>.5?'#322e2319':'#ffe9a21b'
    c.fillRect(x,y,rand()*1.67+.21,.11+rand()*.29)
  }
  // Gravel aprons and wheel turns.
  for(let t=0;t<2;t++){
    const o=home(t)
    gradient(o.x,o.y,28,cold?'#707471cf':dry?'#9f8052af':'#a6956eff')
    c.save();c.translate(o.x,o.y);c.rotate(t*Math.PI)
    c.fillStyle=cold?'#94989586':'#b8a78280';c.fillRect(-13,-13,33,27)
    c.strokeStyle='#42392842';c.lineWidth=.34
    for(let i=0;i<5;i++){
      c.beginPath();c.arc(9,0,5+i*1.46,-1.3,1.85);c.stroke()
    }
    for(let j=0;j<7;j++){
      c.fillStyle='#e3d6ac60'
      c.fillRect(-9+j*3,-10, .19,5.82)
    }
    c.restore()
  }
  c.lineCap='round';c.lineJoin='round'
  for(const o of s.props)if(o.kind==='house'){
    gradient(o.x,o.y,11,cold?'#7b817b9e':dry?'#a58157c0':'#aa9267df')
    c.fillStyle=cold?'#969d9d80':'#b59f79b5';c.fillRect(o.x-5.3,o.y-5,10.6,10)
  }
  const broad=cold?'#999b96':dry?'#a98254':'#a49270'
  for(const {path,width:w} of s.roads){
    line(c,path,'#6954381f',w+3.2)
    line(c,path,'#99867175',w+1.25)
    line(c,path,broad,w+.18)
  }
  for(const {path,width:w} of s.roads){
    const asphalt=w>=6.2||cold
    line(c,path,asphalt?(cold?'#727b7b':'#78786b'):dry?'#d5b380':'#c5b08a',w-.6)
    if(asphalt){
      line(c,path,'#edddab8f',.14,[2.06,2.72])
    }else line(c,path,'#84765840',w*.16)
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],dir=angle(a,b),len=dist(a,b)
      c.save();c.translate(a.x,a.y);c.rotate(dir)
      for(let t=0;t<len*2.7;t++){
        c.fillStyle=rand()>.5?'#42372519':'#faf1d128'
        c.fillRect(rand()*len,(rand()-.5)*w*1.17,rand()*1.82,.08+rand()*.26)
      }
      for(const s of [-1,1]){
        c.fillStyle='#251d141b'
        c.fillRect(0,s*w*.245,len,.46)
        c.fillStyle=asphalt?'#eee0b580':'#9a836048'
        c.fillRect(0,s*(w*.5-.5),len,.118)
      }
      c.restore()
    }
  }
  if(s.map==='vale'){
    const path=[]
    for(let y=-RANGE;y<H+RANGE+2;y++)path.push({x:river(y),y})
    for(const [width,color] of [[23,'#957c514a'],[20,'#b8aa7a'],[17,'#d2c197'],[15.4,'#91ab96'],[14.5,'#709990'],[12.9,'#628e8a'],[10,'#517c80'],[7,'#49747a'],[4,'#436e77']])line(c,path,color,width)
    for(let j=0;j<1700;j++){
      const y=rand()*LAND_H-RANGE,x=river(y)+(rand()-.5)*14
      const dy=rand()*.87+.24
      line(c,[{x,y},{x:x+(river(y+dy)-river(y))*.88,y:y+dy}],rand()<.52?'#aed5c551':'#143f4b38',rand()*.1+.04)
    }
  }
  if(cold){
    for(const x of [63,176]){
      c.fillStyle='#858682';c.fillRect(x-2,-RANGE,4,LAND_H)
      for(let y=-RANGE;y<H+RANGE;y+=1.16){c.fillStyle='#605950';c.fillRect(x-1.53,y,3.1,.34)}
      for(const k of [-1,1]){c.fillStyle='#454747';c.fillRect(x+k*1.06,-RANGE,.21,LAND_H)}
    }
  }
  for(const p of s.points){
    if(!water(s.map,p.x,p.y)&&!(s.map==='vale'&&p.i===1))gradient(p.x,p.y,8,cold?'#787a77bd':'#b09265e8')
  }
  c.lineCap='butt'
  for(const [w,col] of [[.67,'#47331870'],[.34,'#eee8bbbd']]){
    line(c,[{x:0,y:0},{x:W,y:0},{x:W,y:H},{x:0,y:H},{x:0,y:0}],col,w,[2.9,1.6])
  }
  noise(c,s.seed,cold?.74:.94)
  return output
}
export function scatter(s,put){
  const rand=seeded(s.seed+222),vale=s.map==='vale',dry=s.map==='dune'
  function outside(x,y){return x<0||x>W||y<0||y>H}
  if(vale)for(const y of [36,90,144])put('bridge',120,y,0,0,1)
  for(let j=0;j<1080;j++){
    const x=rand()*LAND_W-RANGE,y=rand()*LAND_H-RANGE
    if(!outside(x,y)||paved(s.roads,{x,y},2)||(vale&&Math.abs(river(y)-x)<10))continue
    if(dry&&rand()<.8)put('rock/'+(j%5),x,y,0,j,1.5+rand()*2.7)
    else put('tree/'+(j%5),x,y,0,j,.76+rand()*.91)
  }
  for(let j=0;j<2100;j++){
    const x=rand()*W,y=rand()*H
    if(water(s.map,x,y)||paved(s.roads,{x,y},.34)||s.points.some(p=>within(p,{x,y},2.43)))continue
    const kind=rand()<(dry?.09:.18)?'shrub':'grass'
    put(kind+'/'+j%3,x,y,0,j,.33+rand()*.86)
  }
  for(let j=0;j<95;j++){
    const x=rand()*W,y=rand()*H
    if(water(s.map,x,y)||paved(s.roads,{x,y},1.3))continue
    put('rock/'+j%5,x,y,0,j,.24+rand()*.37)
  }
  for(const t of [0,1]){
    for(let i=0;i<5;i++){
      const p=sidePos(t,i*16+22,84)
      if(!s.props.some(o=>o.high&&within(o,p,6)))put('pole',p.x,p.y,0,0,.96)
    }
    if(!dry)for(const [x,y,n] of [[4,69,6],[3,111,5],[54,128,4],[87,70,3],[156,17,5]]){
      for(let j=0;j<n;j++){
        const p=sidePos(t,x+j*4.66,y)
        if(!water(s.map,p.x,p.y)&&!paved(s.roads,p,2.8))put('fence',p.x,p.y,0,0,.96)
      }
    }
  }
}
