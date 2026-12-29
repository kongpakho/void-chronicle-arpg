import type {Object3D} from 'three'
import {fallen} from './tumble.ts'
import {ragdollBody} from './ragdollBody.ts'
import {ragdollPhysics} from './ragdollPhysics.ts'
import {ragdollPose} from './ragdollPose.ts'
import type {Launch,RagdollInput,RagdollSimulation,Rapier,Segment} from './ragdollTypes.ts'

const hz=60
const gravity=41.25
const epsilon=1e-8
let live=0
/** Number of live Rapier worlds, not the number of cached character models. */
export const activeRagdolls=()=>live
type Motion={
  kind:'launch'|'death'|'defeat'
  age:number
  weight:number
  angle:number
  lift:number
  gravity:number
}
type Session={
  pose:ReturnType<typeof ragdollPose>
  sim:RagdollSimulation
  kind:Motion['kind']
  time:number
  weight:number
  deathWeight:number
  lastStrike:number
}
type Snapshot={segments:Segment[];pose:ReturnType<typeof ragdollPose>}
function smooth(t:number){
  const a=Math.max(0,Math.min(1,t))
  return a*a*(3-2*a)
}

// Advance from the authoritative phase clock, never the renderer's wall
// clock. A paused preview and a hit stop can both receive a positive frame dt.
function motion(input:RagdollInput):Motion|undefined{
  const m=input.enemy
  if(!m){
    if(input.defeat===undefined)return
    return {kind:'defeat',age:input.defeat,weight:1,angle:input.angle??0,lift:1.25,gravity:19}
  }
  if(m.hp<=0){
    const boss=m.kind==='astron'
    return {kind:'death',age:m.dead,weight:1,angle:m.impactYaw,
      lift:boss?.6:.55+1.3*m.impactForce,gravity:boss?24:19}
  }
  if(!fallen(m))return
  const t=m.tumble!
  // duration is replaced on each phase change. Recover the original flight
  // from its apex even if the renderer missed the first landing frame.
  const flight=t.phase==='air'?t.duration:Math.round(hz*Math.sqrt(8*t.maxHeight/gravity))
  const age=(t.elapsed+(t.phase==='air'?0:flight)+(t.phase==='rise'?t.downTicks:0))/hz
  return {kind:'launch',age,angle:t.angle,gravity,lift:gravity*flight/(2*hz),
    weight:t.phase==='rise'?1-smooth((t.progress-.03)/.94):1}
}

function target(segments:Segment[],input:RagdollInput){
  const m=input.enemy
  if(!m||m.impactHeight===undefined)return 'spine_03'
  const x=input.x+(m.impactX??0),z=input.z+(m.impactZ??0)
  let closest=Infinity,name='spine_03'
  for(const s of segments){
    const c=s.center
    const d=(c.x-x)**2+(c.y-m.impactHeight)**2+(c.z-z)**2
    if(d<closest){closest=d;name=s.name}
  }
  return name
}

/** Two passes surround the ordinary mixer and IK sample. The first hit
 * captures the last displayed pose, except on a fresh or rewound model,
 * when the current frame's authored pose is the only valid starting point. */
export function ragdollRuntime(avatar:Object3D,R?:Rapier|null,capture?:()=>Snapshot){
  let session:Session|undefined
  let frame:RagdollInput|undefined,plan:Motion|undefined
  let sampled=false,lastX=0,lastZ=0
  let lastCourt:RagdollInput['court']=null

  function release(){
    if(!session)return
    const prior=session
    session=undefined
    prior.pose.restore()
    prior.sim.dispose()
    live--
  }
  function reset(){
    release()
    sampled=false
    lastCourt=null
    frame=plan=undefined
  }
  function launch(input:RagdollInput,p:Motion,x:number,z:number){
    if(!R)return
    const snapshot=capture?.()
    const segments=snapshot?.segments??ragdollBody(avatar)
    const launch:Launch={angle:p.angle,force:input.enemy?.impactForce??.78,
      gravity:p.gravity,lift:p.lift,hitBone:target(segments,input)}
    if(p.kind==='launch'&&p.lift>0){
      // The combat parabola tracks the soles. The pelvis needs to fall
      // farther after the character turns onto its side. Preserve apex H
      // and solve T = sqrt(2H/g) + sqrt(2(H + drop)/g) for the same T.
      const hips=segments.find(s=>s.name==='pelvis')!
      const drop=Math.max(0,Math.min(.9,hips.center.y-3*hips.radius))
      const ratio=(1+Math.sqrt(1+2*p.gravity*drop/(p.lift*p.lift)))*.5
      launch.lift*=ratio
      launch.gravity*=ratio*ratio
    }
    const pose=snapshot?.pose??ragdollPose(avatar,segments)
    const sim=ragdollPhysics(R,segments,input.court,launch)
    session={pose,sim,kind:p.kind,time:0,weight:1,deathWeight:1,lastStrike:input.enemy?.impactSerial??0}
    live++
    // The solver follows changes to the combat anchor. Seed with the anchor
    // at capture, not the potentially displaced one from this render.
    sim.step(0,x,z)
  }
  function begin(input:RagdollInput){
    frame=input
    plan=R&&(capture||input.enemy?.kind!=='hound')?motion(input):undefined
    const sameTime=!!session&&plan?.kind===session.kind&&Math.abs(plan.age-session.time)<epsilon
    const fresh=(input.reset&&!(sameTime&&input.dt===0))||input.court!==lastCourt
    lastCourt=input.court
    if(fresh)sampled=false
    if(!plan||fresh)release()
    if(!plan)return
    if(session){
      if(session.kind==='launch'&&plan.kind==='death'){
        // Keep the same joints, collision contacts and airborne momentum.
        // If death came during get-up, ease the partial blend back in.
        session.kind='death'
        session.time=0
        session.deathWeight=session.weight
      }else if(plan.kind!==session.kind||plan.age+epsilon<session.time){
        release()
        sampled=false
      }
    }
    if(session)session.pose.restore()
    else if(sampled)launch(input,plan,lastX,lastZ)
  }
  function apply(){
    if(!frame)return !!session
    const input=frame
    frame=undefined
    const initialX=sampled?lastX:input.x,initialZ=sampled?lastZ:input.z
    lastX=input.x;lastZ=input.z;sampled=true
    if(!plan)return false
    if(!session)launch(input,plan,input.x,input.z)
    if(!session)return false
    const m=input.enemy
    if(m?.impactSerial&&m.impactSerial!==session.lastStrike){
      session.lastStrike=m.impactSerial
      session.sim.strike({x:input.x+(m.impactX??0),y:m.impactHeight??1,z:input.z+(m.impactZ??0)},
        m.impactYaw,m.impactForce)
    }
    // Normally one call, even at 30 Hz. A seek into a landing or a replay
    // after a frame skip may exceed the solver's 250 ms per-call limit.
    const dt=Math.min(1.5,plan.age-session.time)
    if(dt>epsilon){
      const count=Math.ceil(dt/.25)
      for(let i=1;i<=count;i++){
        const x=initialX+(input.x-initialX)*i/count,z=initialZ+(input.z-initialZ)*i/count
        session.sim.step(dt/count,x,z)
      }
    }
    session.time=plan.age
    session.weight=plan.kind==='death'?
      session.deathWeight+(1-session.deathWeight)*smooth(plan.age/.14):plan.weight
    session.pose.apply(session.sim.read,session.weight)
    return true
  }
  return {begin,apply,reset,
    get active(){return !!plan},
    get weight(){return session?.weight??plan?.weight??0},
  }
}
