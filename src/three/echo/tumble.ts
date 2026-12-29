import type {Duel,Enemy} from './combat.ts'

// The horizontal impulse is resolved separately against the court. This
// state owns altitude and the short interval in which enemy AI is suspended.
export type Tumble={
  phase:'air'|'down'|'rise'|'stagger'|'ready'
  angle:number
  height:number
  maxHeight:number
  velocity:number
  progress:number
  elapsed:number
  duration:number
  downTicks:number
  chain:number
  window:number
  resist:number
  immune:number
}
type Trigger={
  basic?:boolean
  heavy?:boolean
  finish?:boolean
  ultimate?:boolean
  ghost?:boolean
  blocked?:boolean
}
const hz=60,gravity=41.25,riseTicks=15
const idle=():Tumble=>({
  phase:'ready',angle:0,height:0,maxHeight:0,velocity:0,progress:0,
  elapsed:0,duration:0,downTicks:0,chain:0,window:0,resist:0,immune:0
})
function phase(t:Tumble,next:Tumble['phase'],ticks:number){
  t.phase=next
  t.elapsed=t.progress=t.height=t.velocity=0
  t.duration=ticks
}

export function fallen(m:Enemy):boolean{
  const phase=m.tumble?.phase
  return m.hp>0&&!m.broken&&(phase==='air'||phase==='down'||phase==='rise')
}

// One pitch envelope drives the rig, the contact spark and the floor shadow.
export function fallTilt(t:Tumble){
  if(t.phase==='down')return 1
  if(t.phase!=='air'&&t.phase!=='rise')return 0
  const u=Math.max(0,Math.min(1,t.phase==='air'?t.progress/.97:(t.progress-.06)/.88))
  const eased=u*u*(3-2*u)
  return t.phase==='air'?eased:1-eased
}

// Trigger exactly once on a confirmed damage contact. Airborne hits may
// still deal damage, but never refresh a flight or its landing recovery.
export function tumbleHit(g:Duel,m:Enemy,angle:number,hit:Trigger={}){
  if(m.hp<=0||g.eclipse||m.kind==='astron'||m.broken||m.armored||m.poise>0||
    hit.ghost||hit.blocked||!Number.isFinite(angle))return false
  const launch=hit.ultimate||hit.finish||hit.heavy
  if(!launch&&(hit.basic===false||m.warning||m.stun>0))return false
  const t=m.tumble??=idle()
  if(t.immune>0||(!launch&&t.resist>0)||t.phase!=='ready'&&!(launch&&t.phase==='stagger'))return false
  t.angle=angle
  if(launch){
    const level=hit.ultimate?2:hit.finish?1:0
    const ticks=24+4*level
    phase(t,'air',ticks)
    t.downTicks=14+2*level
    t.velocity=gravity*ticks/(2*hz)
    t.maxHeight=t.velocity*t.velocity/(2*gravity)
    t.chain=t.window=t.resist=0
    m.warning=null
    // This is a movement lock, not a longer skill stun. Anything that
    // grants bonus damage during a true stun keeps its original duration.
    m.duration=(ticks+t.downTicks+riseTicks)/hz
  }else{
    // Allow a small combo, then give the actor an uninterrupted chance to
    // act. Recovery is local to flinches; it does not consume break posture.
    t.chain++
    t.window=47
    phase(t,'stagger',t.chain===1?6:t.chain===2?8:9)
    m.duration=m.stun=t.duration/hz
  }
  m.pose='stagger'
  m.age=0
  return true
}

// dt is enemy simulation time in seconds, including slow motion. Counts in
// ticks allow exact half-rate transitions without quantising the clock twice.
export function stepTumble(m:Enemy,dt:number){
  const t=m.tumble
  if(!t)return false
  if(m.hp<=0||m.broken||m.kind==='astron'){
    m.tumble=undefined
    return false
  }
  const ticks=dt*hz
  if(!(ticks>0))return t.phase!=='ready'
  if(t.window>0){
    t.window=Math.max(0,t.window-ticks)
    if(!t.window)t.chain=0
  }
  if(t.phase==='ready'){
    t.immune=Math.max(0,t.immune-ticks)
    t.resist=Math.max(0,t.resist-ticks)
    if(!t.immune&&!t.resist&&!t.window)m.tumble=undefined
    return false
  }
  if(m.stun>0)m.stun=m.stun<=dt+1e-9?0:m.stun-dt
  let left=ticks
  while(left>0){
    const step=Math.min(left,t.duration-t.elapsed)
    t.elapsed+=step;left-=step
    t.progress=t.elapsed/t.duration
    if(t.phase==='air'){
      // Sample a ballistic arc directly. The body starts and ends at the
      // same floor height even when time slows halfway through a launch.
      t.height=4*t.maxHeight*t.progress*(1-t.progress)
      t.velocity=gravity*(t.duration*.5-t.elapsed)/hz
    }
    if(t.elapsed<t.duration)break
    if(t.phase==='air')phase(t,'down',t.downTicks)
    else if(t.phase==='down')phase(t,'rise',riseTicks)
    else{
      // A completed light combo resists more light flinches, but still
      // allows a committed launcher. A completed launch resists both.
      t.immune=t.phase==='rise'?Math.max(0,78-left):0
      t.resist=t.chain===3?Math.max(0,75-left):0
      phase(t,'ready',0)
      if(t.immune||t.resist)t.chain=t.window=0
      if(!m.stun&&m.pose==='stagger'){
        m.pose='idle'
        m.duration=m.age=0
      }
      break
    }
  }
  return true
}
