import * as T from 'three'
import {W,H,clamp,mix,dist,within,offset,seeded} from '../game/data.js'
import {model} from './models.js'
import {canvas,paintLand,scatter,LAND_W,LAND_H} from './ground.js'
import {onBridge} from '../game/terrain.js'

const pi=Math.PI
const rotMix=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f
export class View {
  constructor(team=0){
    this.x=team===-1?120:team?186:54;this.y=90
    this.angle=team===1?pi-.46:-.46
    this.zoom=team===-1?.71:1
    this.width=1;this.height=1;this.eye=.81
    this.recalc()
  }
  recalc(){
    this.co=Math.cos(this.angle);this.si=Math.sin(this.angle)
    this.ce=Math.cos(this.eye);this.se=Math.sin(this.eye)
    this.scale=clamp(Math.max(this.width/113,this.height/77),7,24)*this.zoom
    this.cx=this.width*.5;this.cy=this.height*.47
  }
  size(w,h){this.width=w;this.height=h;this.recalc()}
  project(p,z=0){
    const x=p.x-this.x,y=p.y-this.y
    return {x:this.cx+this.scale*(x*this.co-y*this.si),y:this.cy+this.scale*((x*this.si+y*this.co)*this.se-z*this.ce)}
  }
  world(x,y){
    const u=(x-this.cx)/this.scale,v=(y-this.cy)/this.scale/this.se
    return {x:this.x+this.co*u+this.si*v,y:this.y-this.si*u+this.co*v}
  }
  affine(ctx){
    const o=this.project({x:0,y:0}),r=this.scale
    ctx.transform(r*this.co,r*this.si*this.se,-r*this.si,r*this.co*this.se,o.x,o.y)
  }
  move(x,y){
    this.x=clamp(x,0,W);this.y=clamp(y,0,H)
  }
  pan(dx,dy){
    const p=this.world(this.cx+dx,this.cy+dy);this.move(p.x,p.y)
  }
  magnify(ratio,x=this.cx,y=this.cy){
    const a=this.world(x,y)
    this.zoom=clamp(this.zoom*ratio,.47,2.62);this.recalc()
    const b=this.world(x,y);this.move(this.x-b.x+a.x,this.y-b.y+a.y)
  }
  rotate(d){this.angle+=d;this.recalc()}
  sees(a,margin=0){
    const x=a.x-this.x,y=a.y-this.y
    return Math.abs(x*this.co-y*this.si)<this.width*.5/this.scale+margin&&Math.abs(x*this.si+y*this.co)<this.height*.54/(this.scale*this.se)+margin
  }
  update(cam){
    const hw=this.width*.5/this.scale,hh=this.height*.5/this.scale
    cam.left=-hw;cam.right=hw;cam.top=hh*.94;cam.bottom=-hh*1.06
    cam.position.set(this.x+this.si*this.ce*270,this.se*270,this.y+this.co*this.ce*270)
    cam.lookAt(this.x,0,this.y);cam.updateProjectionMatrix()
  }
}
class Pool {
  constructor(scene,settings){
    this.scene=scene;this.settings=settings
    this.material=new T.MeshLambertMaterial({vertexColors:true})
    this.cache=new Map();this.matrix=new T.Matrix4()
    this.dummy=new T.Object3D()
    const disc=canvas(96,96),c=disc.getContext('2d')
    let g=c.createRadialGradient(48,48,2,48,48,48)
    g.addColorStop(0,'#000000a6');g.addColorStop(.55,'#00000063');g.addColorStop(1,'#00000000')
    c.fillStyle=g;c.fillRect(0,0,96,96)
    this.shadow=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:new T.CanvasTexture(disc),opacity:.73})
    this.ao=new T.PlaneGeometry(2,2).rotateX(-pi/2)
  }
  reset(){for(const v of this.cache.values())v.n=0}
  put(key,x,y,h=0,a=0,w=1,d=w,z=w,tilt=0,lean=0){
    let bucket=this.cache.get(key)
    const old=bucket?.mesh
    if(!bucket||bucket.n>=old.instanceMatrix.count){
      const shadow=key==='ao'
      const geom=old?.geometry||(shadow?this.ao:model(key,this.settings))
      const mesh=new T.InstancedMesh(geom,shadow?this.shadow:this.material,old?old.instanceMatrix.count*2:shadow?512:key.startsWith('grass')?256:32)
      mesh.count=0
      mesh.castShadow=!shadow&&!key.startsWith('grass')
      mesh.receiveShadow=!shadow
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      if(old){mesh.instanceMatrix.array.set(old.instanceMatrix.array);this.scene.remove(old);old.dispose()}
      bucket={mesh,n:bucket?.n||0}
      this.scene.add(mesh);this.cache.set(key,bucket)
    }
    const o=this.dummy
    o.position.set(x,h,y);o.rotation.set(lean,-a,tilt,'YXZ');o.scale.set(w,z,d);o.updateMatrix()
    bucket.mesh.setMatrixAt(bucket.n++,o.matrix)
  }
  end(){
    for(const {mesh,n} of this.cache.values()){
      mesh.count=n;mesh.visible=n>0
      if(n){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,n*16);mesh.instanceMatrix.needsUpdate=true}
    }
  }
  dispose(){
    for(const {mesh} of this.cache.values()){
      this.scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()
    }
    this.cache.clear()
    this.shadow.map.dispose();this.shadow.dispose();this.ao.dispose();this.material.dispose()
  }
}
export class Battle {
  constructor(el,quality){
    this.el=el
    this.renderer=new T.WebGLRenderer({canvas:el,alpha:false,antialias:true,powerPreference:'high-performance'})
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.setClearColor(0x444c40)
    this.cam=new T.OrthographicCamera(-60,60,50,-50,.1,650)
    this.quality=quality;this.last=new Map();this.locations=new Map()
  }
  load(game,side=0,view){
    this.disposeMap()
    this.game=game;this.team=side;this.view=view||new View(side)
    this.scene=new T.Scene()
    const s=game.s
    this.pool=new Pool(this.scene,s)
    const tex=new T.CanvasTexture(paintLand(s,8))
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
    const mat=new T.MeshLambertMaterial({map:tex})
    this.land=new T.Mesh(new T.PlaneGeometry(LAND_W,LAND_H),mat)
    this.land.rotation.x=-pi/2;this.land.position.set(W/2,0,H/2)
    this.land.receiveShadow=true
    this.scene.add(this.land)
    this.decoration=[]
    scatter(s,(key,x,y,h,a,size)=>this.decoration.push({x,y,h,key,a,size}))
    const amb=new T.HemisphereLight(s.map==='frost'?0xe2efff:0xfff9eb,0xaba9a1,1.79)
    const sun=new T.DirectionalLight(s.map==='dune'?0xffdfac:0xffebc6,2.22)
    sun.castShadow=true
    sun.shadow.normalBias=.045;sun.shadow.bias=-.00028
    sun.shadow.mapSize.set(2048,2048)
    this.sun=sun;this.scene.add(amb,sun,sun.target)
    this.last.clear();this.locations.clear()
    this.resize(window.innerWidth,window.innerHeight,this.quality)
    this.beforeStep()
  }
  beforeStep(){
    this.last.clear()
    for(const m of this.game.s.men)this.last.set(m.id,{x:m.x,y:m.y,aim:m.aim,facing:m.facing,step:m.step})
  }
  resize(w,h,quality=this.quality){
    this.view.size(w,h);this.quality=quality
    this.renderer.shadowMap.enabled=quality!=='low'
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,quality==='high'?2:quality==='low'?1:1.4,Math.sqrt(4800000/(w*h))))
    this.renderer.setSize(w,h,false)
  }
  height(p){return this.game.s.map==='vale'&&onBridge(p.x,p.y)?.26:0}
  render(alpha,clock){
    const {scene,cam,pool,game,view:v,sun}=this,s=game.s
    v.update(cam)
    const r=Math.min(152,Math.max(48,(v.width+v.height)*.39/v.scale+18))
    const sc=sun.shadow.camera
    sun.position.set(v.x-55,94,v.y-51)
    sun.target.position.set(v.x,0,v.y)
    sc.left=-r;sc.right=r;sc.bottom=-r;sc.top=r;sc.far=350;sc.updateProjectionMatrix()
    pool.reset()
    for(const item of this.decoration){
      const {key,x,y,h,a,size}=item
      if(!v.sees(item,key==='bridge'?20:8))continue
      if(this.quality==='low'&&key.startsWith('grass'))continue
      pool.put(key,x,y,h,a,size)
      if(key.startsWith('tree'))pool.put('ao',x,y,.045,0,3.64*size)
      if(key.startsWith('shrub'))pool.put('ao',x,y,.045,0,2*size)
    }
    for(const o of s.props){
      if(!v.sees(o,13))continue
      const {x,y,kind:k,rot=0,team:t}=o,h=this.height(o)
      if(o.dead){
        if(o.high){pool.put('rubble',x,y,h,rot);pool.put('ao',x,y,h+.04,0,6)}
        else if(k==='tree')pool.put('log',x,y,h,rot)
        else if(k==='wall')pool.put('rubble',x,y,h,rot,.43,.23,.34)
        continue
      }
      if(t!==undefined&&!game.visible(this.team,o)&&k!=='hq')continue
      const size=o.size||(k==='rock'?o.r*.74:1)
      const r=k==='tree'?3:k==='wall'?2.7:o.r*1.52
      const f=t===undefined?'':s.sides[t].faction
      const key=t===undefined?k+'/'+(k==='wreck'?0:o.model):k+'/'+t+'/'+f
      pool.put('ao',x,y,h+.055,rot,r,k==='wall'?1.1:r)
      if(o.built===false&&!o.len){
        pool.put('scaffold',x,y,h,rot,o.r/3.7)
      }
      const rise=o.built===false?.16+.8*o.progress:1
      pool.put(key,x,y,h,k==='nest'?o.aim||0:rot,o.len?o.len/3.32:size,size,size*rise)
    }
    for(const p of s.points)pool.put('point/'+p.owner,p.x,p.y,this.height(p))
    this.locations.clear()
    for(const m of s.men){
      if(m.inside||m.dead&&m.vehicle||!v.sees(m,15)||!game.visible(this.team,m))continue
      const old=this.last.get(m.id)||m
      const x=mix(old.x,m.x,alpha),y=mix(old.y,m.y,alpha)
      const aim=rotMix(old.aim,m.aim,alpha),dir=rotMix(old.facing,m.facing,alpha)
      const step=mix(old.step,m.step,alpha),t=m.team,role=m.role
      const h=this.height(m),f=s.sides[t].faction
      const alt=m.air?8+Math.sin(clock*2.4+m.id)*.34:0
      const loc={x,y,h:h+alt,aim,dir}
      this.locations.set(m.id,loc)
      if(m.vehicle){
        const turret=role==='tank'?'turret':role==='ifv'?'cannon':null
        const face=m.air&&m.fireAt?aim:dir
        pool.put('ao',x,y,h+.08,face,5.4,3.13)
        pool.put(role+'/'+t+'/'+f,x,y,h+alt,face,1,1,1,m.air&&m.moving?-.126:0)
        if(turret)pool.put(turret+'/'+t+'/'+f,x,y,h+(role==='tank'?1.94:2.22),aim)
        if(m.air)pool.put('rotor/'+t+'/'+f,x,y,h+alt+3.99,clock*27)
      }else{
        const low=m.down||m.dead
        const crouch=(m.cover&&!m.moving)||m.stance==='work'||m.stance==='heal'||m.pin>.7
        const scale=1.26
        const body=m.moving&&!m.fireAt?dir:aim
        const swing=low?0:m.moving?Math.sin(step*3.67)*.62:crouch?.37:.07
        const rise=m.moving?Math.abs(Math.sin(step*3.67))*.097:0
        pool.put('ao',x,y,h+.055,dir,low?1.93:1.24,.91)
        if(low){
          const p=offset(loc,dir,-1.2)
          pool.put('body/'+t+'/'+f+'/'+role,p.x,p.y,h+.48,dir,1.1,1,1,-pi/2,.12)
          for(const i of [-1,1])pool.put('leg/'+t+'/'+f,x+Math.sin(dir)*.19*i,y-Math.cos(dir)*.19*i,h+.27,dir,1,1,1,-1.5+i*.07)
        }else{
          const stance=crouch?.73:1
          pool.put('body/'+t+'/'+f+'/'+role,x,y,h+rise,body,scale,scale,scale*stance,m.moving?-.126:crouch?-.15:0)
          for(const j of [-1,1]){
            pool.put('leg/'+t+'/'+f,x+Math.sin(dir)*.25*j,y-Math.cos(dir)*.25*j,h+1.14*stance+rise,dir,scale,scale,scale*stance,j*swing)
          }
        }
      }
    }
    for(const dr of s.drones){
      if(dr.dead||!v.sees(dr,12)||!game.visible(this.team,dr))continue
      pool.put('drone/'+dr.team,dr.x,dr.y,dr.alt,dr.facing,1,1,1,-.17)
      pool.put('ao',dr.x,dr.y,.09,dr.facing,1.53)
    }
    for(const dr of s.scans){
      if(this.team!==-1&&dr.team!==this.team)continue
      const p=offset(dr,clock*.51,dr.r*.48)
      pool.put('drone/'+dr.team,p.x,p.y,10.3,clock*.51+1.57,1.07)
      pool.put('ao',p.x,p.y,.08,clock*.51,1.33)
    }
    pool.end()
    this.renderer.render(scene,cam)
  }
  disposeMap(){
    if(!this.land)return
    this.pool.dispose()
    const mat=this.land.material
    mat.map.image.width=1;mat.map.dispose();mat.dispose();this.land.geometry.dispose()
    this.sun.shadow.dispose();this.scene.clear();this.land=null;this.game=null;this.renderer.renderLists.dispose()
  }
}
