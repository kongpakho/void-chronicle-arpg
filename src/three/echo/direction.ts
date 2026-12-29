import type {Duel,Event,Point} from './combat.ts'
import {hitStop} from './impact.ts'

type Beat='arrival'|'phase'|'finish'|'execute'|'play'
const lengths={arrival:2.65,phase:.8,finish:1.7,execute:1.7,play:0}
export const clampUnit=(v:number)=>Math.min(1,Math.max(0,v))
export function ease(from:number,to:number,t:number){
  const u=clampUnit((t-from)/(to-from))
  return u*u*(3-2*u)
}

// Presentation time is separate from the fixed 60 Hz simulation. Do not run
// this clock while paused, during time preview, or behind an overlay.
export class Direction {
  beat:Beat='play'
  elapsed=0
  freeze=0
  slow=0
  phase=1
  enabled=true
  center:Point={x:0,z:0}
  bearing=0
  private executed=false
  get fraction(){return this.beat==='play'?1:clampUnit(this.elapsed/lengths[this.beat])}
  get finishing(){return this.beat==='execute'||this.beat==='finish'}
  reset(){
    this.beat='play';this.elapsed=this.freeze=this.slow=0
    this.phase=1;this.executed=false
  }
  start(g:Duel){
    this.reset()
    if(this.enabled&&g.wave===2&&g.mode==='ready'){
      this.beat='arrival'
      const boss=g.enemies[0]
      return {kind:'arrival',x:boss.x,z:boss.z,value:1,angle:boss.yaw,foe:'astron'} as Event
    }
  }
  skip(){
    if(this.beat==='arrival'){this.beat='play';this.elapsed=0}
  }
  cue(e:Event){
    // Several enemies can be struck in one simulation tick. Only the
    // strongest contact should stop time, even for a double replay.
    this.freeze=Math.max(this.freeze,hitStop(e))
    if(e.kind==='intercept'||e.kind==='evade')this.slow=Math.max(this.slow,.27)
    if(e.kind==='execute'){
      this.slow=Math.max(this.slow,.43)
      if(e.foe==='astron')this.executed=true
    }
    if(e.kind==='quake'){
      this.phase=e.value
      this.slow=.62
      this.beat='phase'
      this.elapsed=0
      this.center={x:e.x,z:e.z}
    }
    if(e.kind==='drop'&&e.foe==='astron'){
      this.beat=this.executed?'execute':'finish'
      this.center={x:e.x,z:e.z}
      this.bearing=e.angle
      this.elapsed=0
      this.freeze=Math.max(this.freeze,.108)
      this.slow=1.26
    }
  }
  advance(dt:number,ready:boolean){
    if(!ready||!this.enabled)this.skip()
    this.elapsed+=dt
    if(this.fraction>=1&&!this.finishing)this.beat='play'
    const active=Math.max(0,dt-this.freeze)
    this.freeze=Math.max(0,this.freeze-dt)
    const slow=Math.min(active,this.slow)
    this.slow-=slow
    return active-slow*(this.finishing?.68:.48)
  }
}
