// Record the playable engine at a fixed 30 fps. Only the camera and input sequence
// are scripted. Fast-forwarding uses the same fixed-step world as the game.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {writeFileSync,mkdirSync} from 'node:fs'

const ff=process.env.FFMPEG||'ffmpeg',dir='tests/out',fps=30,total=33
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
await page.addInitScript(duration=>{
  // Drive the game's own Web Audio nodes with a controllable audio clock.
  window.offline=new OfflineAudioContext(2,48000*duration,48000)
  window.videoTime=0
  Object.defineProperty(window.offline,'currentTime',{get(){return window.videoTime}})
  window.AudioContext=class{constructor(){return window.offline}}
},total)
await page.goto(pathToFileURL(dir+'/dev.html').href)
await page.evaluate(async()=>{
  const a=window.testApp
  a.frame=()=>{}
  a.options.quality='high';a.options.hints=false
  a.audio.unlock()
  await document.fonts.ready
})
const ffproc=spawn(ff,['-y','-v','error','-f','image2pipe','-framerate',String(fps),'-i','pipe:0','-an','-vf','fade=t=in:d=0.22,fade=t=out:st=32.4:d=0.6,format=yuv420p','-c:v','libx264','-preset','fast','-crf','17',dir+'/film.mp4'],{stdio:['pipe','inherit','inherit']})
const onDone=once(ffproc,'exit')
try{
  for(let j=0;j<total*fps;j++){
    const result=await page.evaluate(async j=>{
      const a=window.testApp,input=a.input
      window.videoTime=j/30
      const t=j/30
      if(j<60)return
      const watch={map:'vale',level:2,seed:1947,mode:'watch',goal:900,fog:false}
      if(j===60){
        await a.start({map:'vale',mode:'front'})
        input.select(input.own().map(q=>q.id))
        input.order('attack',{x:116,y:90})
      }
      if(j===210)await a.start(watch)
      if(j===450)await a.start({...watch,map:'frost'})
      if(j===660){
        await a.start({map:'dune',mode:'front',level:1,goal:480})
        const crew=input.own()[2]
        a.issue({type:'build',kind:'pad',p:{x:42,y:73},ids:[crew.id]})
      }
      const g=a.game,s=g.s,v=a.battle.view
      let tic,x,y,z,turn=-.46
      if(t<7){
        const h=t-2;tic=h*10;x=41+h*4.29;y=89;z=1.58-h*.063;turn+=h*.028
      }else if(t<15){
        const h=t-7;tic=209+10*h;x=121+h*.47;y=89.5;z=1.12+h*.036;turn+=h*.031
      }else if(t<22){
        const h=t-15;tic=1812+10*h;x=74-h*1.08;y=95+h*.55;z=1.44-h*.036;turn=.23-h*.05
      }else{
        const h=t-22;tic=642+10*h;x=44+h*3.14;y=91-h*.53;z=1.55-h*.049;turn=-.7+h*.032
      }
      const next=Math.floor(tic+1e-6)
      while(s.tick<next){
        if(s.map==='dune'){
          if(s.tick===410)a.issue({type:'train',kind:'heli'})
          if(s.tick===650){
            input.select(input.own().map(q=>q.id));input.order('attack',{x:120,y:90})
          }
          if(s.tick===669)input.select([input.own().find(q=>q.kind==='heli').id])
          if(s.tick===681)a.issue({type:'support',kind:'scan',p:{x:102,y:89}})
          if(s.tick===684)a.issue({type:'support',kind:'barrage',p:{x:95,y:92}})
        }
        a.step()
        if(s.tick<next-4)g.events=[]
      }
      v.move(x,y);v.zoom=z;v.angle=turn;v.recalc()
      const f=Math.max(0,tic-next)
      a.clock=tic/10
      a.intel.feed(g.events);a.audio.world(g.events,v,a.team);g.events=[]
      a.battle.render(f,a.clock);a.intel.draw(input,f,a.clock,a.options);a.hud(true)
      return s.time
    },j)
    // Capture the emulated viewport without resizing the WebGL and HUD canvases.
    const buffer=await page.screenshot({type:'jpeg',quality:95})
    if(j%90===0){console.log('Frame',j,'sim time',result);writeFileSync(dir+'/shot-'+j+'.jpg',buffer)}
    if(!ffproc.stdin.write(buffer))await once(ffproc.stdin,'drain')
  }
  ffproc.stdin.end()
  const status=await onDone
  if(status[0])throw Error('video encoder failed')
  const raw=await page.evaluate(async()=>{
    delete window.offline.currentTime
    const buffer=await window.offline.startRendering()
    const left=buffer.getChannelData(0),right=buffer.getChannelData(1)
    const pcm=new Int16Array(buffer.length*2)
    for(let i=0;i<left.length;i++){
      pcm[i*2]=Math.max(-32767,Math.min(left[i]*32767,32767))
      pcm[i*2+1]=Math.max(-32767,Math.min(right[i]*32767,32767))
    }
    const u=new Uint8Array(pcm.buffer),chunks=[]
    for(let i=0;i<u.length;i+=24576)chunks.push(btoa(String.fromCharCode(...u.subarray(i,i+24576))))
    return chunks.join('')
  })
  writeFileSync(dir+'/fx.raw',Buffer.from(raw,'base64'))
  execFileSync(ff,['-v','error','-y','-i',dir+'/film.mp4','-f','s16le','-ar','48000','-ac','2','-i',dir+'/fx.raw','-c:v','copy','-af','volume=1.25,afade=t=out:st=32.3:d=0.7','-c:a','aac','-b:a','128k','-movflags','+faststart','docs/实机预览.mp4'])
  if(errors.length)throw Error(errors.join(', '))
  console.log('Recorded the complete preview')
}finally{ffproc.stdin.end();await browser.close()}
