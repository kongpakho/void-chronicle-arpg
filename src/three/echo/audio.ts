import type {Event} from './combat.ts'
import {channel,cuts,mixEvent,shapes,type Cut} from './battleMix.ts'

type Voice={priority:number;stop:()=>void}
const limit=20

async function loadBank(){
  try{
    const response=await fetch('./echo/arsenal.mp3')
    if(response.ok)return await response.arrayBuffer()
  }catch{ /* The battle can run without audio. */ }
}

// Reserve headroom for coincident transients even before compression reacts.
// Volume is downstream so a quieter setting doesn't trigger less compression.
function output(ctx:AudioContext,volume:number){
  const compressor=ctx.createDynamicsCompressor()
  compressor.threshold.value=-12
  compressor.knee.value=9
  compressor.ratio.value=7
  compressor.attack.value=.002
  compressor.release.value=.135
  const peaks=ctx.createWaveShaper()
  const curve=new Float32Array(1025)
  for(let i=0;i<curve.length;i++){
    const x=i/512-1
    curve[i]=x/(1+.1*x*x)
  }
  peaks.curve=curve
  const master=ctx.createGain()
  master.gain.value=volume
  compressor.connect(peaks).connect(master).connect(ctx.destination)
  return {compressor,master}
}

export class BattleAudio {
  private context?:AudioContext
  private bus?:ReturnType<typeof output>
  private bank?:AudioBuffer
  private bytes=loadBank()
  private volume=.77
  private voices=new Set<Voice>()
  private next=new Map<string,number>()
  private arrival?:{event:Event;listenerX:number}
  on=true

  private async decode(ctx:AudioContext){
    try{
      const bytes=await this.bytes
      if(!bytes||this.context!==ctx)return
      const buffer=await ctx.decodeAudioData(bytes.slice(0))
      if(this.context!==ctx)return
      this.bank=buffer
      this.startArrival()
    }catch{ /* An unavailable decoder must not stop combat. */ }
  }

  wake(){
    if(!this.on||!this.volume||typeof window==='undefined')return
    let ctx=this.context
    try{
      if(!ctx||ctx.state==='closed'){
        if(!window.AudioContext)return
        if(ctx)this.stopVoices()
        ctx=new window.AudioContext({latencyHint:'interactive'})
        this.bus=output(ctx,this.volume)
        this.context=ctx
        this.bank=undefined
        void this.decode(ctx)
      }
      if(ctx.state!=='running'){
        void ctx.resume().then(()=>this.startArrival()).catch(()=>{})
      }else this.startArrival()
    }catch{
      // A blocked constructor or output can be retried at the next gesture.
      if(ctx&&ctx!==this.context){
        try{void ctx.close().catch(()=>{})}catch{ /* Device already detached. */ }
      }
    }
  }

  private startArrival(){
    const cue=this.arrival
    if(!cue||!this.bank||this.context?.state!=='running')return
    this.arrival=undefined
    this.play(cue.event,cue.listenerX)
  }

  endIntro(){
    this.arrival=undefined
  }

  setVolume(fraction:number){
    this.volume=Number.isFinite(fraction)?Math.min(1,Math.max(0,fraction)):0
    if(!this.volume)this.silence()
    const master=this.bus?.master.gain,ctx=this.context
    if(!master||!ctx||ctx.state==='closed')return
    master.cancelScheduledValues(ctx.currentTime)
    master.setTargetAtTime(this.volume,ctx.currentTime,.012)
  }

  toggle(){
    this.on=!this.on
    if(this.on){
      this.wake()
      this.play({kind:'block',x:0,z:0,value:0,angle:0})
    }else this.silence()
  }

  silence(){
    this.arrival=undefined
    this.stopVoices()
  }

  private stopVoices(){
    for(const voice of this.voices)voice.stop()
    this.next.clear()
  }

  private sample(cut:Cut,gain:number,rate:number,pan:number,delay:number,lowpass:number,priority:number){
    const ctx=this.context,bus=this.bus
    if(!ctx||!bus||!this.bank)return
    if(this.voices.size>=limit){
      // Let a phase transition or parry displace a quieter layer, never a
      // second simultaneous hit. Iterate in order of original scheduling.
      let victim:Voice|undefined
      for(const v of this.voices)if(v.priority<(victim?.priority??priority))victim=v
      if(!victim)return
      victim.stop()
    }
    const [at,span]=cuts[cut]
    const duration=Math.min(span,this.bank.duration-at)
    if(duration<=0)return
    const start=ctx.currentTime+delay,life=duration/rate
    const source=ctx.createBufferSource(),level=ctx.createGain(),position=ctx.createStereoPanner()
    source.buffer=this.bank
    source.playbackRate.value=rate
    position.pan.value=Math.max(-.86,Math.min(.86,pan))
    // Envelope times are in the device clock, while source.start's duration
    // describes the source buffer. High-speed cuts need a shorter release.
    const shape=shapes[cut]
    const hold=life*(shape?.hold??.62)
    const levelAtPeak=gain/Math.sqrt(Math.max(1,this.voices.size/6))
    level.gain.setValueAtTime(0,start)
    level.gain.linearRampToValueAtTime(levelAtPeak,start+Math.min(shape?.attack??.003,life*.08))
    level.gain.setValueAtTime(levelAtPeak,start+hold)
    if(shape)level.gain.linearRampToValueAtTime(levelAtPeak*.22,start+(hold+life)*.5)
    level.gain.linearRampToValueAtTime(0,start+life)
    const frequency=lowpass||shape?.highpass||0
    const tone=frequency?ctx.createBiquadFilter():null
    if(tone){
      tone.type=lowpass?'lowpass':'highpass'
      tone.frequency.value=Math.min(frequency,ctx.sampleRate*.45)
      tone.Q.value=.25
      source.connect(tone).connect(level)
    }else source.connect(level)
    level.connect(position).connect(bus.compressor)
    const release=()=>{
      this.voices.delete(voice)
      source.onended=null
      source.disconnect();tone?.disconnect();level.disconnect();position.disconnect()
    }
    const voice:Voice={priority,stop:()=>{
      try{source.stop()}catch{ /* Already stopped by the device. */ }
      release()
    }}
    this.voices.add(voice)
    source.onended=release
    try{source.start(start,at,duration)}catch{release()}
  }

  playFrame(events:readonly Event[],listenerX=0){
    if(!events.length||!this.on||!this.volume)return
    // One physical contact may emit a swing, a cut, armour breaking and
    // a special cue in any order. Pick its sound before scheduling voices.
    const accent=events.find(e=>e.kind==='intercept')??events.find(e=>e.kind==='flashcut')
    if(accent){
      const fracture=events.some(e=>e.kind==='rupture')
      // A flashcut can still meet the front of an intact shield.
      const shield=events.some(e=>e.kind==='block'&&e.foe===accent.foe)
      this.play({...accent,brokeArmor:fracture||accent.brokeArmor,blocked:shield||accent.blocked},listenerX)
    }
    for(const e of events){
      if(accent){
        if(e.kind==='intercept'||e.kind==='flashcut'||e.kind==='rupture')continue
        if(!e.ghost&&(e.kind==='windup'||e.kind==='blade'||e.kind==='riposte'||e.kind==='hit'||e.kind==='block'))continue
      }
      this.play(e,listenerX)
    }
  }

  play(ev:Event,listenerX=0){
    if(!this.on||!this.volume)return
    const key=channel(ev)
    if(!key)return
    const ctx=this.context
    if(!ctx||ctx.state!=='running'||!this.bank){
      // Only the entrance may precede the first gesture/MP3 decode. Do not
      // accumulate a backlog of old attacks while an audio device is asleep.
      if(ev.kind==='arrival')this.arrival={event:ev,listenerX}
      else if(ev.kind==='quake'||ev.kind==='drop')this.arrival=undefined
      return
    }
    const now=ctx.currentTime
    if((this.next.get(key)??0)>now)return
    const boss=ev.kind==='arrival'||ev.kind==='quake'||ev.kind==='drop'
    const clash=ev.kind==='intercept'||ev.kind==='flashcut'
    const accent=key==='contact'||ev.kind==='rupture'||ev.kind==='wall'||ev.kind==='charged'||
      ev.kind==='evade'||(ev.kind==='block'&&!!ev.art)||ev.kind==='counter'||ev.kind==='execute'||ev.kind==='damage'
    const priority=boss||clash?3:accent?2:ev.ghost||ev.kind==='blue'||ev.kind==='twin'||ev.kind==='hit'?0:1
    this.next.set(key,now+(boss?.24:.061))
    if(ev.kind==='counter')this.next.set('hit',now+.04)
    if(ev.kind==='evade')this.next.set('slow',now+.04)
    try{
      mixEvent(ev,(cut,gain,rate,delay=0,lowpass=0,x=ev.contact?.x??ev.x)=>{
        this.sample(cut,gain,rate,(x-listenerX)*.155,delay,lowpass,priority)
      })
    }catch{ /* Device interruptions should not affect the simulation. */ }
  }
}
