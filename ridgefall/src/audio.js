import {clamp,dist,seeded} from './game/data.js'

// All impulses are generated locally. No fetch, decoding or external audio service at play time.
export class Radio{
  constructor(options){this.o=options;this.hits=0;this.last=0}
  unlock(){
    if(this.o.muted)return
    try{
      if(!this.c){
        const Context=window.AudioContext||window.webkitAudioContext
        if(!Context)return
        const c=this.c=new Context(),master=this.master=c.createGain()
        const limiter=c.createDynamicsCompressor()
        limiter.threshold.value=-17;limiter.ratio.value=6
        master.connect(limiter);limiter.connect(c.destination)
        const r=seeded(903),buffer=this.buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate)
        const mono=buffer.getChannelData(0)
        for(let i=0;i<mono.length;i++)mono[i]=r()*2-1
        this.apply()
      }
      if(this.c.state==='suspended')this.c.resume().catch(()=>{})
    }catch{}
  }
  apply(){
    if(this.master)this.master.gain.setTargetAtTime(this.o.muted?0:this.o.volume/100*.81,this.c.currentTime,.025)
  }
  voice(source,volume,length,time,pan,attack=.003){
    const c=this.c,g=c.createGain()
    g.gain.setValueAtTime(.0001,time)
    g.gain.exponentialRampToValueAtTime(Math.max(.0001,volume),time+attack)
    g.gain.exponentialRampToValueAtTime(.0001,time+length)
    source.connect(g)
    if(c.createStereoPanner&&pan){
      const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(this.master)
    }else g.connect(this.master)
  }
  noise(volume,frequency,length,delay=0,pan=0,low=false){
    const c=this.c,t=c.currentTime+delay
    const src=c.createBufferSource(),filter=c.createBiquadFilter()
    src.buffer=this.buffer;filter.type=low?'lowpass':'bandpass'
    filter.frequency.value=frequency;filter.Q.value=.76
    src.connect(filter);this.voice(filter,volume,length,t,pan)
    src.start(t,Math.random()*.25);src.stop(t+length+.018)
  }
  tone(hz,to,volume,length,delay=0,pan=0,wave='sine'){
    const c=this.c,t=c.currentTime+delay,osc=c.createOscillator()
    osc.type=wave;osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(to,t+length)
    this.voice(osc,volume,length,t,pan);osc.start(t);osc.stop(t+length+.018)
  }
  cue(key){
    if(!this.c||this.o.muted||!this.o.volume)return
    if(key==='click'){this.noise(.16,2100,.065);this.tone(530,270,.048,.068);return}
    if(key==='start'){
      this.noise(.48,500,.5,0,0,true);this.tone(146,59,.19,.78)
      this.tone(487,487,.05,.24,.079);this.tone(718,718,.057,.26,.17);return
    }
    if(key==='win'||key==='loss'){
      const pitches=key==='win'?[293.66,370,440,587]:[293.66,246.94,220,147]
      pitches.forEach((hz,i)=>this.tone(hz,hz,.096,.98,.158*i,0,'triangle'));return
    }
    if(key==='error'){this.tone(258,146,.096,.24);return}
    if(key==='notice'){this.tone(718,690,.049,.25);this.tone(510,530,.041,.22,.12);return}
    this.noise(.054,2550,.122)
    const base=key==='select'?710:key==='attack'?344:590
    this.tone(base,base,.047,.127)
    if(key!=='select')this.tone(base*1.3,base*1.3,.041,.148,.079)
  }
  world(events,view,team){
    if(!this.c||this.o.muted||!this.o.volume||document.hidden)return
    const clock=this.c.currentTime
    if(clock-this.last>.095){this.hits=0;this.last=clock}
    for(const evt of events){
      if(evt.type==='notice'&&evt.team===team){this.cue('notice');continue}
      if(!['shot','blast','throw','support'].includes(evt.type)||this.hits>=5)continue
      const far=dist(evt,view)
      if(far>122)continue
      const mix=clamp((127-far)/119,.03,1)**1.7
      const pan=(view.project(evt).x/view.width-.5)*1.5
      this.hits++
      if(evt.type==='shot'){
        const mag=mix*(evt.heavy?.6:.36),hz=evt.heavy?211:334
        this.noise(mag,1400+mix*2100,.12,0,pan)
        this.noise(mag*.67,510,.33,.007,pan,true)
        this.tone(hz,67,mag*.35,.138,0,pan,'triangle')
        this.noise(mag*.23,820,.35,.12,pan*.4,true)
      }else if(evt.type==='blast'){
        this.noise(mix*1.32,352,.79,0,pan,true)
        this.noise(mix*.72,2615,.21,.006,pan)
        this.tone(110,28,mix*.66,.88,.01,pan)
        this.noise(mix*.84,190,1.56,.18,pan*.5,true)
      }else if(evt.type==='throw')this.noise(.17*mix,910,.45,.02,pan)
      else this.tone(1100,380,.037,.22)
    }
  }
}
