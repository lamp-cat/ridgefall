// Procedural miniature models. Local +X is the nose of every vehicle and person.
// Vertex colours and a single material let distant objects share instanced draws.
import * as T from 'three'
import {seeded,FACTIONS} from '../game/data.js'
const primitive=new Map()
function geo(id,create){
  if(!primitive.has(id)){
    let obj=create()
    if(obj.index)obj=obj.toNonIndexed()
    primitive.set(id,obj)
  }
  return primitive.get(id).attributes.position.array
}
const pi=Math.PI,half=pi/2,rand=seeded
const black=0x252c2c,rubber=0x202423,iron=0x576064,steel=0x93a0a0,cream=0xe2dfc6,wood=0x8f7455
export const teamColor=t=>t===0?0x33bceb:t===1?0xeb5643:0xc2b991
class Parts{
  p=[];c=[]
  shape(v,col,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const {r,g,b}=new T.Color(col)
    const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).elements
    for(let i=0;i<v.length;i+=3){
      const a=v[i]*w,l=v[i+1]*h,n=v[i+2]*d
      this.p.push(x+m[0]*a+m[4]*l+m[8]*n,y+m[1]*a+m[5]*l+m[9]*n,z+m[2]*a+m[6]*l+m[10]*n)
      this.c.push(r,g,b)
    }
    return this
  }
  box(col,x,y,z,w,h,d,rx,ry,rz){return this.shape(geo('box',()=>new T.BoxGeometry()),col,x,y,z,w,h,d,rx,ry,rz)}
  cyl(col,x,y,z,rt,rb,h,n=8,rx=0,ry=0,rz=0){
    const ratio=rt/rb
    return this.shape(geo('c'+ratio+'-'+n,()=>new T.CylinderGeometry(ratio,1,1,n)),col,x,y,z,rb,h,rb,rx,ry,rz)
  }
  rock(col,x,y,z,w,h,d,rx,ry,rz){
    return this.shape(geo('rock',()=>new T.DodecahedronGeometry(.55,0)),col,x,y,z,w,h,d,rx,ry,rz)
  }
  tri(col,x,y,z,w,h,d,rx,ry,rz){
    return this.shape(geo('tri',()=>new T.IcosahedronGeometry(.59,0)),col,x,y,z,w,h,d,rx,ry,rz)
  }
  end(){
    const o=new T.BufferGeometry()
    o.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    o.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    o.computeVertexNormals();o.computeBoundingSphere()
    return o
  }
}
function crate(b,x,y,z,size=1){
  b.box(0x745b3e,x,y+.53*size,z,1.35*size,1.06*size,1.06*size)
  b.box(0xab9066,x,y+size,z,1.4*size,.12*size,1.1*size)
  for(const j of [-1,1])b.box(0x4e523e,x+j*.49*size,y+.54*size,z,.12*size,1.12*size,1.1*size)
}
function radio(b,x,y,z,h,accent){
  b.cyl(steel,x,y+h*.48,z,.07,.15,h,6)
  for(let i=0;i<3;i++){
    b.box(i===0?accent:iron,x,y+h-1.65-.67*i,z,.9+i*.32,.1,.17)
    b.box(cream,x+.38,y+h-2.2-.68*i,z,.26,.38,.3)
  }
  b.cyl(0xff8956,x,y+h,z,.11,.1,.31,6)
}
function flag(b,x,y,z,accent,sz=1){
  b.cyl(iron,x,y*.5,z,.08,.11,y)
  b.box(accent,x+.8*sz,y-.55*sz,z,1.64*sz,1.05*sz,.08,0,-.12)
  b.box(accent,x+2.04*sz,y-.64*sz,z+.08*sz,.94*sz,1*sz,.08,0,.28,-.09)
  b.box(cream,x+.35*sz,y-.54*sz,z,.17*sz,1.03*sz,.18)
}
function sandbag(b,x,y,z,rot=0){
  b.cyl(0xb1a180,x,y,z,.48,.49,1.65,6,0,-rot,half)
  b.box(0x988b6d,x,y+.38,z,1.51,.26,.86,0,-rot)
}
function cross(b,x,y,z,sz,ground=false){
  b.box(0xebf1dc,x,y,z,sz,ground?.09:sz,.13,ground?0:0)
  if(ground)b.box(0xebf1dc,x,y,z,sz,.1,sz)
  b.box(0x40b99d,x,y+.08,z+.02,sz*.66,ground?.09:sz*.2,ground?sz*.23:.18)
  b.box(0x40b99d,x,y+.09,z+.02,sz*.22,ground?.11:sz*.66,ground?sz*.65:.2)
}
function tree(b,variant,map){
  const r=rand(151+variant*1234),snow=map==='frost'
  const trunk=0x634e39
  if(map==='dune'){
    b.cyl(wood,0,2.55,0,.24,.45,5.4,7,0,0,.08)
    for(let j=0;j<10;j++){
      const t=j*2.4
      b.tri(j%2?0x787f43:0x89934c,-.22+Math.cos(t)*1.4,5.1+r()*.6,Math.sin(t)*1.4,3.7,.56,.99,0,-t,j%3===0?.2:-.28)
    }
    return
  }
  if(variant===1||variant===3){
    b.cyl(trunk,0,2.43,0,.22,.47,5.15,6)
    const leaf=snow?[0x818e88,0xb4c2b9,0xd8dcd6]:variant===1?[0x606d34,0x859041,0xa2a94b]:[0x425c37,0x668041,0x8b963d]
    for(let j=0;j<9;j++){
      const a=j*2.4,t=(j%3)*.62+.27
      b.rock(leaf[j%3],Math.cos(a)*t,4.55+r()*1.26+j*.18,Math.sin(a)*t,3.4+r(),3.5,3.65,.03,a)
    }
    return
  }
  b.cyl(trunk,0,1.9,0,.16,.37,4.2,7)
  const palette=variant===0?[0x213f35,0x35583d,0x436646,0x577c4e]:[0x304c37,0x46633d,0x5d7743,0x738648]
  for(let k=0;k<4;k++){
    const w=2.57-k*.43+r()*.25,h=3.4-k*.26
    b.cyl(palette[k],0,3.06+k*1.52,0,.08,w,h,8,0,k*.47)
    if(snow)b.cyl(0xd4deda,0,3.43+k*1.52,0,.06,w*.88,h*.91,8,0,k*.47)
    else for(let j=0;j<3;j++){
      const t=j*2.094+k
      b.tri(palette[Math.min(3,k+1)],Math.cos(t)*w*.6,2.19+k*1.52,Math.sin(t)*w*.6,w*.85,1.15,w*.76,0,-t,-.44)
    }
  }
}
function house(b,v,map){
  const desert=map==='dune',frost=map==='frost'
  const body=(desert?[0xc9a376,0xd6bb88,0xc2976e,0xe3cd9b,0xc7ac86]:[0xbeb6a0,0xd9c9ab,0xac9e86,0xe1d5bd,0xbab6aa])[v]
  const tile=frost?0xe1e6e0:[0x925446,0x635748,0x5d696c,0x934933,0x785448][v]
  const h=v%3===1?6.25:3.95
  b.box(0x878472,0,.45,0,8.44,.88,6.62)
  b.box(body,0,h/2+.45,0,8.1,h,6.27)
  for(const s of [-1,1]){
    for(const j of [-1,0,1]){
      for(let k=0;k<(h>5?2:1);k++){
        const door=k===0&&j===0&&s>0
        const y=door?1.58:2.25+k*2.58
        b.box(0x746a5b,j*2.76,y,s*3.16,1.49,door?2.6:1.73,.18)
        b.box(door?wood:0x34484c,j*2.76,y,s*3.25,1.16,door?2.36:1.33,.15)
        if(!door){
          b.box(0xb6b29f,j*2.76,y,s*3.37,.065,1.42,.095)
          b.box(cream,j*2.76,y-.79,s*3.31,1.57,.14,.4)
        }
      }
    }
    for(const j of [-1,1])b.box(0x3d494a,s*4.08,h*.58,j*1.72,.16,1.45,1.16)
  }
  if(desert){
    b.box(0xc7b298,0,h+.54,0,8.56,.32,6.8)
    for(const j of [-1,1]){
      b.box(body,0,h+.99,j*3.23,8.48,.71,.31)
      b.box(body,j*4.08,h+.99,0,.3,.74,6.5)
    }
    b.cyl(iron,-1.93,h+1.3,.6,.83,.85,1.45,10)
  }else{
    for(const s of [-1,1]){
      b.box(tile,0,h+1.2,1.79*s,8.93,.27,4.18,.47*s)
      for(let j=-4;j<=4;j++)b.box(frost?0xbac6c6:0x55483e,j,h+1.3,s*1.79,.07,.15,4.22,.47*s)
      for(let i=0;i<6;i++)b.box(body,s*4,h+.46+i*.28,0,.14,.31,6.23-i*.99)
    }
    b.box(iron,0,h+2.15,0,9,.23,.3)
    b.box(0x6c5348,2.52,h+1.8,-1.36,.82,2.8,.86)
    b.box(0x524d48,2.52,h+3.19,-1.36,1,.25,1)
  }
  b.box(0xb3a48e,0,.28,3.56,2.1,.56,.92)
}
function facility(b,key,t,faction){
  const [c,light,dark]=FACTIONS[faction].colors,accent=teamColor(t)
  if(key==='hq'||key==='fob'){
    const main=key==='hq',w=main?10.4:7.2,d=main?8.1:5.8,h=main?4.01:3.1
    b.box(0x777a71,0,.31,0,w+.75,.62,d+1.1)
    b.box(dark,0,h*.5,0,w,h,d)
    b.box(c,0,h*.68,0,w+.18,h*.56,d+.21)
    for(const z of [-1,1]){
      b.box(0x273638,0,h*.68,z*(d/2+.13),w-.7,1,.12)
      for(let j=-2;j<3;j++)b.box(light,j*w*.18,h*.67,z*(d/2+.21),.18,1.31,.28)
      for(let j=-2;j<3;j++)b.box(dark,z*w*.473,h*.67,j*d*.19,.69,h*.8,.28)
      b.box(accent,0,h-.23,z*(d/2+.21),w+.43,.28,.23)
    }
    b.box(light,0,h,0,w+.54,.43,d+.37)
    b.box(c,0,h+.31,0,w-.14,.34,d-.3)
    for(let i=-2;i<=2;i++)b.box(dark,i*w*.18,h+.5,0,.091,.09,d-.3)
    b.box(dark,-w*.25,h+.72,-d*.2,w*.3,.49,d*.24)
    for(let i=-1;i<=1;i++)b.box(iron,-w*.25+i*.64,h+1,-d*.2,.38,.2,d*.2)
    b.box(accent,0,h+.52,d*.18,2.61,.07,.49)
    b.box(accent,0,h+.53,d*.18,.55,.08,2.19)
    radio(b,-w*.35,h,1.42,main?8.1:5.3,accent)
    if(main){
      b.cyl(iron,2.74,h+1.05,-1.42,.23,.46,1.23)
      b.cyl(steel,2.74,h+1.75,-1.42,1.76,.54,.83,14,-.6,.18,-.47)
      b.cyl(0xd6d9ca,2.84,h+2.02,-1.64,1.75,1.77,.17,14,-.6,.18,-.47)
      b.cyl(black,3.28,h+2.75,-2.32,.14,.17,1.42,7,-.6,.18,-.47)
    }
    crate(b,1,.07,d*.5+.75,1.11)
    crate(b,-.86,.07,d*.5+.68,.93)
    flag(b,w*.5-.38,h+3.45,d*.5+.24,accent)
  }else if(key==='pad'){
    b.cyl(0x525e60,0,.1,0,5.22,5.31,.26,16)
    b.cyl(0xcabf9c,0,.25,0,4.05,4,.05,24)
    b.cyl(iron,0,.31,0,3.77,3.8,.06,24)
    for(const i of [-1,1])b.box(cream,1.34*i,.37,0,.62,.1,4.24)
    b.box(cream,0,.38,0,2.4,.11,.56)
    for(let i=0;i<8;i++)b.cyl(accent,Math.cos(i*pi/4)*4.85,.44,Math.sin(i*pi/4)*4.85,.15,.18,.57)
  }else if(key==='factory'){
    b.box(dark,0,1.7,0,8.22,3.4,6.87)
    for(let j=-4;j<=4;j++){
      b.box(c,j,1.7,0,.76,3.41,7.1)
      b.box(light,j,3.65,0,.9,.31,7.1)
    }
    for(let j=-1;j<=1;j++){
      b.box(black,j*2.6,1.5,3.6,2.3,2.98,.38)
      b.box(iron,j*2.6,2.14,3.86,2.14,1.69,.26)
      b.box(accent,j*2.6,3.12,3.9,2.32,.26,.21)
    }
    for(let j=0;j<2;j++){
      b.cyl(iron,-2.46,4.62,j*2.31-1.4,.47,.49,2.36,10)
      b.cyl(cream,-2.46,5.47,j*2.31-1.4,.52,.52,.48,10)
    }
    crate(b,2.25,.1,-4.12)
  }else if(key==='camp'||key==='clinic'){
    const medic=key==='clinic',body=medic?0xcdcbb2:c
    b.box(dark,0,.24,0,6.83,.47,5.35)
    b.box(body,0,1.39,0,6.6,2.37,5.12)
    for(const i of [-1,1]){
      b.box(body,0,3.18,i*1.35,7.1,.28,3.12,i*.52)
      for(let j=0;j<5;j++)b.box(body,i*3.3,2.68+j*.26,0,.2,.3,4.9-j*.94)
      for(const k of [-1,0,1]){
        b.box(dark,k*3.4,3.29,i*1.38,.12,.2,3.12,i*.52)
        b.box(dark,k*3.4,1.3,i*2.64,.2,2.67,.2)
      }
      b.box(black,-1.5,1.3,i*2.61,1.56,2.22,.2)
      b.box(accent,0,2.36,i*2.72,6.78,.22,.18)
    }
    if(medic)cross(b,1.43,1.51,2.68,1.78)
    flag(b,3.4,5.39,2.59,medic?0x54c69e:accent,.73)
    crate(b,.6,0,-3.35)
  }else if(key==='nest'){
    for(let i=0;i<9;i++){
      const t=i*2*pi/9
      sandbag(b,Math.cos(t)*2.1,.55,Math.sin(t)*2.1,t+half)
    }
    b.cyl(black,0,.84,0,.21,.41,1.68)
    b.box(iron,0,1.74,0,2.26,.6,.56)
    b.box(dark,0,1.62,-.48,.98,.82,.47)
    b.box(black,1.67,1.77,0,2.2,.21,.23)
    b.box(accent,0,2.09,0,.61,.09,.45)
  }else if(key==='trench'){
    b.box(0x42382f,0,.09,0,3.36,.18,2.87)
    for(let i=-2;i<=2;i++)b.box(0x6b573e,i*.61,.18,0,.56,.1,1.76)
    for(const i of [-1,1]){
      b.box(0x795e41,0,.42,i*1.23,3.36,.81,.49)
      for(const j of [-1,1])sandbag(b,j*.83,1.04,i*1.34)
    }
  }else if(key==='wire'){
    for(const i of [-1,1]){
      b.box(wood,i*1.3,.78,0,.18,1.6,.2)
      b.box(iron,0,.93,0,3.46,.07,.08,0,0,i*.16)
    }
    for(let i=-2;i<=2;i++)b.cyl(iron,i*.68,.94,0,.06,.07,.64,5,0,0,.49)
  }else if(key==='tunnel'){
    b.cyl(wood,0,.3,0,1.51,2.4,.64,9)
    b.cyl(black,0,.66,0,1.26,1.3,.12,9)
    b.box(accent,0,.76,1.47,1.5,.19,.22)
  }else if(key==='mines'){
    for(let i=0;i<3;i++)b.cyl(dark,Math.cos(i*2.1)*1.1,.17,Math.sin(i*2.1)*1.1,.44,.58,.32,7)
    b.box(wood,0,.81,0,.18,1.65,.19)
    b.box(0xf7c367,0,1.45,0,1.07,1.06,.16,0,0,.79)
    b.box(black,0,1.45,0,.27,.66,.18)
  }
}
function vehicle(b,key,t,faction){
  const [c,light,dark]=FACTIONS[faction].colors,accent=teamColor(t)
  const tank=key==='tank'||key==='turret',h=tank?1.9:2.22
  if(key==='turret'||key==='cannon'){
    b.cyl(dark,0,.14,0,1.26,1.36,.31,10)
    b.cyl(c,0,.67,0,tank?1.36:.95,tank?1.78:1.17,tank?1.09:.86,8,0,.39)
    b.box(c,-.55,.83,0,tank?2.34:1.47,.88,tank?2.49:1.95)
    b.box(dark,1.16,.71,0,.73,.73,1.06)
    b.cyl(dark,tank?3.56:2.5,.78,0,tank?.148:.103,tank?.19:.124,tank?5:3.31,9,0,0,-half)
    if(tank){
      b.cyl(c,2.1,.78,0,.23,.24,1.46,9,0,0,-half)
      b.cyl(black,5.94,.78,0,.197,.21,.68,9,0,0,-half)
      for(const i of [-1,1])b.box(light,0,.75,i*1.45,1.98,.52,.34)
      b.box(dark,-1.72,.92,0,.33,.56,2.15)
    }
    b.cyl(dark,-.33,1.32,.51,.41,.51,.24)
    b.box(black,.13,1.59,.57,1.25,.23,.24)
    b.box(accent,-.52,1.3,-.62,.82,.14,.53)
    b.cyl(black,-.94,2.1,-.77,.026,.044,2.54,4)
  }else if(key==='rotor'){
    b.cyl(iron,0,.1,0,.47,.42,.31)
    for(let j=0;j<2;j++){
      b.box(0x262d30,0,.16,0,14.4,.074,.38,0,j*half)
      for(const s of [-1,1])b.box(0xc9b372,j?0:6.87*s,.19,j?6.87*s:0,j?.38:.61,.082,j?.61:.38)
    }
  }else if(key==='heli'){
    b.rock(c,0,1.73,0,7.9,3.08,2.84)
    b.rock(0x375362,2.08,1.94,0,3.26,2.38,2.48,0,0,-.2)
    b.box(dark,0,2.72,0,3.71,1.16,1.93)
    b.cyl(iron,0,3.47,0,.21,.34,1.11)
    b.cyl(c,-5.14,2.11,0,.71,.22,6.39,8,0,0,-1.68)
    b.box(c,-7.81,3.33,0,1.26,2.71,.17,0,0,.5)
    b.box(accent,-7.97,3.67,0,1.2,.45,.22)
    b.box(c,-6.42,2.54,0,1.11,.13,3.25)
    b.box(c,.43,1.21,0,1.42,.23,6.33)
    for(let s of [-1,1]){
      b.cyl(black,-.49,2.74,1.01*s,.39,.44,2.33,8,0,0,half)
      b.cyl(iron,.52,.93,2.41*s,.39,.44,2.51,8,0,0,half)
      b.box(rubber,0,.23,1.11*s,4.41,.18,.18)
      b.box(iron,0,.64,.94*s,.29,.92,.17,.38*s)
      b.box(accent,.92,1.38,s*1.82,.86,.06,.57)
    }
  }else if(key==='supply'||key==='truck'){
    const paint=key==='supply'?c:0x967755
    b.box(black,0,.81,0,6.45,.69,2.46)
    b.box(paint,2.05,1.72,0,2.17,2.09,2.56)
    b.box(0x2c414b,2.16,2.19,0,2.1,.85,2.62)
    b.box(paint,2.09,2.76,0,2.19,.32,2.73)
    b.box(key==='supply'?light:0x645950,-1.27,1.77,0,4.08,1.73,2.68)
    for(let i=0;i<3;i++)b.box(dark,-2.78+i*1.58,1.94,0,.14,1.62,2.8)
    b.box(iron,3.22,1.32,0,.17,.69,1.82)
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const x=i===2?2.19:-2.37+i*1.43
        b.cyl(rubber,x,.73,s*1.25,.66,.66,.51,10,half)
        b.cyl(iron,x,.73,s*1.52,.31,.31,.1,8,half)
      }
      b.box(cream,3.26,1.41,s, .17,.35,.31)
    }
    if(key==='supply')b.box(accent,2,2.94,0,.74,.07,2.41)
  }else{
    const w=tank?7.48:6.22,track=tank?1.73:1.54
    b.box(dark,0,.92,0,w-.34,1.03,track*1.61)
    b.box(c,-.37,h-.37,0,w-.65,.92,track*2)
    b.box(c,w*.42,h-.49,0,1.36,.81,track*2,0,0,-.42)
    b.box(dark,-w*.35,h+.15,0,1.46,.22,2.15)
    for(let j=0;j<5;j++)b.box(black,-w*.42+j*.22,h+.28,0,.12,.1,1.74)
    for(let s of [-1,1]){
      b.box(rubber,0,.74,s*track,w,1.21,.92)
      for(let i=0;i<6;i++){
        const x=(i-2.5)*(w-.41)/6
        b.cyl(dark,x,.73,s*(track+.44),.53,.53,.19,9,half)
        b.cyl(iron,x,.73,s*(track+.56),.27,.27,.12,8,half)
        b.box(i===4?accent:c,x,1.48,s*(track+.15),(w-.66)/6,.76,.92)
      }
      b.box(cream,w*.495,h-.56,s*(track-.23),.23,.25,.46)
      b.box(dark,0,h-.04,s*track,w-.41,.13,.72)
      b.box(accent,1.76,h+.036,s*track,.46,.1,.66)
    }
  }
}
function soldier(b,part,t,faction,role){
  const [c,light,dark]=FACTIONS[faction].colors,accent=teamColor(t)
  if(part==='leg'){
    b.box(c,.035,-.21,0,.32,.51,.31,0,0,.23)
    b.box(dark,.137,-.38,0,.25,.27,.32,0,0,.17)
    b.box(c,-.02,-.6,0,.29,.48,.27,0,0,-.25)
    b.box(rubber,.019,-.85,0,.46,.27,.31)
    return
  }
  if(part==='body'){
    b.box(c,0,1.21,0,.57,.85,.71,0,0,-.13)
    b.box(dark,.12,1.29,0,.55,.68,.78,0,0,-.13)
    b.box(0x343731,0,.92,0,.61,.17,.77)
    b.box(c,-.32,1.33,0,.41,.78,.71,0,0,-.13)
    b.box(light,-.339,1.65,0,.39,.22,.73,0,0,-.13)
    b.box(accent,-.56,1.39,0,.09,.21,.56)
    for(let s of [-1,1]){
      b.box(light,.35,1.2,s*.22,.23,.27,.26)
      b.box(dark,.03,1.12,s*.43,.25,.26,.19)
      b.box(c,.26,1.41,s*.436,.34,.66,.29,0,0,.64)
      b.box(accent,.204,1.49,s*.446,.35,.17,.31,0,0,.64)
      b.box(c,.638,1.297+s*.076,s*.27,.62,.25,.24,.13,s*.68,.28)
      b.box(0x3e3931,.87,1.41+s*.07,s*.13,.23,.21,.21)
    }
    b.box(0xb99373,.151,1.85,0,.43,.5,.479)
    b.box(0x282e2e,.34,1.919,0,.18,.16,.512)
    b.cyl(role==='medic'?0xc2d0c9:c,.14,2.09,0,.28,.41,.36,8)
    b.cyl(dark,.14,1.961,0,.406,.415,.087,9)
    b.box(accent,.066,2.272,0,.28,.053,.44)
    b.box(dark,.076,1.92,.31,.21,.31,.119)
    if(role==='medic')cross(b,-.25,1.35,.38,.45)
    if(role==='leader'||role==='engineer')b.cyl(black,-.43,1.94,-.27,.022,.027,1.13,4)
    if(role==='rocket'||role==='mortar'){
      b.cyl(iron,.71,1.69,.31,.15,.17,2.13,7,0,0,-half)
      b.cyl(dark,1.55,1.69,.31,.22,.22,.46,8,0,0,-half)
    }else{
      const length=role==='sniper'?1.54:role==='gunner'?1.27:.97
      b.box(black,.68,1.53,.19,1.18,.194,.188)
      b.box(iron,1.11,1.55,.19,length,.12,.116)
      b.box(black,.82,1.72,.19,.39,.15,.15)
      b.box(black,.75,1.33,.18,.19,.41,.16,0,0,.21)
      b.box(black,1.15+length*.5,1.55,.19,.24,.159,.151)
    }
  }
}
export function model(key,opts){
  const [kind,a='0',faction='lynx',role='rifle']=key.split('/'),v=+a,b=new Parts(),map=opts.map
  const cold=map==='frost',dry=map==='dune'
  if(kind==='tree')tree(b,v,map)
  else if(kind==='house')house(b,v,map)
  else if(kind==='crate'){crate(b,-.46,0,0);crate(b,.58,0,.33,.8);if(v%2)crate(b,-.46,1.09,0,.75)}
  else if(kind==='wall'){
    b.box(0x867e6b,0,.59,0,4,1.22,.81)
    for(let j=0;j<4;j++)b.box(cold?0xd0d5cc:0xb3aa94,-1.49+j,1.3,0,.96,.26,.92)
    b.box(0x938a73,1.75,.81,0,.41,1.59,1.06)
  }else if(kind==='barrel'){
    for(const i of [-1,1]){
      b.cyl(0x89583e,i*.48,.71,0,.48,.48,1.47,10)
      for(const y of [.35,1.17])b.cyl(iron,i*.48,y,0,.5,.5,.104,10)
    }
  }else if(kind==='rock'){
    const stone=dry?0xa86946:0x76786c
    b.rock(stone,.13,.68,.04,2.41,2.79,2.36,.03,v,.18)
    b.rock(dry?0xd6a474:0x919183,-.57,.45,.59,1.92,1.63,1.82,.47,v)
    if(cold)b.rock(0xe4e8e1,.18,1.65,-.11,2.17,.84,2.18,.19,v,.19)
  }else if(kind==='rubble'){
    const r=rand(722)
    for(let j=0;j<13;j++)b.box(j%2?0x7b7467:0x605953,r()*6-3,r()*.57,r()*5-2.5,.63+r()*1.49,.48+r()*.72,.48+r()*1.07,r()*.77,r()*pi,r()*.48)
    b.box(0x786f60,-2.44,1.12,-1.7,.55,2.61,3.74,.06,.23)
    b.box(0x8f8674,-.82,.81,-2.41,3.5,1.78,.58)
  }else if(kind==='wreck'){
    b.box(0x382f28,0,.92,0,5.73,1.95,3.34,0,0,.09)
    b.box(0x4b4031,0,1.84,.16,2.84,1.16,2.97,0,.6,.14)
    for(let i=-2;i<=2;i++)b.cyl(black,i*1.05,.6,1.61,.51,.51,.38,7,half)
  }else if(kind==='log'){
    b.cyl(0x624e39,0,.36,0,.26,.52,5,7,0,0,half)
    b.tri(0x415a36,2,.39,0,3.55,1.38,2.14)
  }else if(kind==='point'){
    b.cyl(0x716f62,0,.22,0,1.55,1.86,.46,8)
    b.box(0x4c5550,0,1.11,0,1.68,1.75,1.55)
    flag(b,0,7,0,teamColor(v),1.27)
    b.cyl(0xa3aaa5,-.48,3.05,-.14,.055,.081,4.49,6)
    b.box(teamColor(v),0,1.45,.82,1.61,.31,.06)
    crate(b,1.1,.09,-.65,.76)
  }else if(kind==='drone'){
    b.box(iron,0,0,0,1.5,.47,.77)
    b.box(teamColor(v),.04,.27,0,1.16,.09,.49)
    for(const i of [-1,1]){
      b.box(black,0,0,0,3.04,.13,.15,0,i*.785)
      for(const j of [-1,1]){
        b.cyl(iron,i,.08,j,.19,.19,.41)
        b.cyl(black,i,.29,j,.57,.57,.046,12)
        b.cyl(teamColor(v),i,.34,j,.14,.14,.13)
      }
    }
  }else if(kind==='bridge'){
    b.box(0x77736a,0,.07,0,34,.22,11.86)
    b.box(0x736c5f,0,.16,0,33.96,.13,9.38)
    for(let j=-4;j<=4;j++)b.box(0xd8d0a6,j*3.84,.235,0,2.4,.032,.16)
    for(const i of [-1,1]){
      b.box(0x8f918a,0,.57,i*5.74,34,.93,.52)
      b.box(0xbdbaaa,0,1.11,i*5.77,34,.21,.69)
      for(let j=-5;j<=5;j++)b.box(0x858477,j*3.31,.8,i*5.68,.86,1.67,.9)
    }
  }else if(kind==='grass'){
    const r=rand(117+v)
    const palette=dry?[0xb58a4a,0xcaac66,0x8f7b47]:cold?[0x9aa79d,0x929383,0x777854]:[0x81883a,0xb7a957,0x657833,0x95a04c]
    for(let j=0;j<9;j++)b.tri(palette[j%palette.length],r()*1.81-.91,.28,r()*1.6-.8,.16,.42+r()*.83,.21,.15,r()*pi,r()*.86-.43)
  }else if(kind==='shrub'){
    const palette=dry?[0x99874b,0xc0965b,0xa89c49]:cold?[0x72867d,0x99a8a1,0xc9d2c4]:[0x546734,0x77903b,0x90a045]
    for(let j=0;j<5;j++)b.rock(palette[(v+j)%3],Math.sin(j*2.4)*.83,.45+(j%3)*.18,Math.cos(j*2.4)*.62,1.65,1.27,1.4,0,j*.23)
  }else if(kind==='fence'){
    for(const j of [-1,1])b.box(wood,j*2.27,.97,0,.22,1.97,.27)
    for(const h of [.68,1.42])b.box(0x9f885e,0,h,0,4.8,.21,.15)
  }else if(kind==='pole'){
    b.cyl(wood,0,3.69,0,.12,.18,7.4,6)
    for(const h of [6.39,7.13]){
      b.box(wood,0,h,0,.2,.19,2.21)
      for(const i of [-1,1])b.cyl(cream,0,h+.22,i*.93,.13,.18,.34,6)
    }
  }else if(kind==='scaffold'){
    for(const i of [-1,1]){
      for(const j of [-1,1])b.box(wood,i*2.72,1.94,j*2.74,.2,3.9,.26)
      for(const y of [.85,2.48,3.71]){
        b.box(0xc0a16e,i*2.73,y,0,.13,.19,5.5)
        b.box(0xc0a16e,0,y,i*2.73,5.5,.19,.13)
      }
    }
    crate(b,1.45,0,1)
  }else if(['leg','body'].includes(kind))soldier(b,kind,v,faction,role)
  else if(['heli','rotor','supply','tank','truck','ifv','cannon','turret'].includes(kind))vehicle(b,kind,v,faction)
  else facility(b,kind,v,faction)
  return b.end()
}
