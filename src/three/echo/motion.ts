import {guardSeconds,impactSeconds,rollSeconds,STEP,strikeSeconds,swingSeconds,warningFor,type Frame,type Enemy} from './combat'

export type Clip='idle'|'run'|'attack'|'guard'|'roll'|'stagger'
// The duel cannot start a new pose between two simulation ticks.
const ticks=(seconds:number)=>Math.ceil(seconds/STEP-1e-9)*STEP
const segments=swingSeconds.map(ticks)
const swing=segments.reduce((sum,t)=>sum+t,0)
export function clipsFor(enemy?:Enemy):[Clip,string][]{
  const common:[Clip,string][]=[['idle','待機'],['run',enemy&&enemy.kind!=='hound'?'行進':'奔跑']]
  if(!enemy)return [...common,['attack','三連斬'],['guard','格擋'],['roll','翻滾']]
  const attack=enemy.kind==='archer'?'射箭':enemy.kind==='oracle'?'施法':enemy.kind==='astron'?'重錘':'攻擊'
  return [...common,['attack',attack],['stagger','硬直']]
}

// Studio time is independent of wall time, with the same windups, contact ticks
// and recoveries as battle. A single action finishes on the resting pose.
export function previewPose(f:Frame,m:Enemy|undefined,clip:Clip,seconds:number,once=false){
  const wind=m&&clip==='attack'?warningFor(m,f):null
  const windTime=wind?ticks(wind.full):0
  const duration=clip==='attack'?(wind?windTime+ticks(strikeSeconds):swing):
    clip==='guard'?ticks(guardSeconds):clip==='roll'?ticks(rollSeconds):clip==='stagger'?.72:0
  const elapsed=once||!duration?seconds:seconds%(duration+ticks(.62))
  f.pose='idle';f.hit=false;f.age=elapsed;f.duration=0;f.combo=0
  if(m){m.stun=0;m.warning=null}
  if(!duration){
    f.pose=clip==='run'?'run':'idle'
  }else if(elapsed+1e-9>=duration){
    f.age=Math.max(0,elapsed-duration)
  }else if(clip!=='attack'){
    f.pose=clip;f.duration=clip==='guard'?guardSeconds:clip==='roll'?rollSeconds:duration
    if(m)m.stun=duration-elapsed
  }else if(wind&&m){
    if(elapsed+1e-9<windTime){
      m.warning=wind;wind.time=Math.max(0,wind.time-elapsed)
      f.pose=m.kind==='archer'||m.kind==='oracle'?'cast':'guard';f.duration=wind.full
    }else{
      f.pose='strike';f.duration=strikeSeconds;f.age=Math.max(0,elapsed-windTime)
    }
  }else{
    f.pose='swing'
    while(f.combo<2&&f.age+1e-9>=segments[f.combo])f.age=Math.max(0,f.age-segments[f.combo++])
    f.duration=swingSeconds[f.combo]
    const impact=impactSeconds[f.combo]
    f.hit=f.age>=impact&&f.age<impact+STEP
  }
  return once&&seconds+1e-9>=duration
}
