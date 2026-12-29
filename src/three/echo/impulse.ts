import type {Duel,Enemy,Frame,Point} from './combat.ts'
import {travel} from './courts.ts'
import {displacement,lastPulse,type Impact} from './impact.ts'

type Launch={angle:number;art:Frame['art']}
export type WallImpact=Launch & {speed:number;normal:Point}
type Motion=Point & {drag:number;friction:number;launch?:Launch}
// Remaining travel in metres, stored on this particular spawn only. The
// vector decays as dr/dt = -drag * r - friction until it reaches zero.
// Keeping distance instead of per-frame deltas makes a classic hit retain
// its original total shove at both ordinary and slowed enemy time.
const motion=new WeakMap<Enemy,Motion>()
const drag=8.2,cutoff=.32,frame=1/60
// Match the original break launch's first 60 Hz step and speed at every
// subsequent wall check. Its final step now ends exactly at the cutoff.
const metres=frame/-Math.expm1(-drag*frame)
const eligible=(g:Duel,m:Enemy)=>g.weaponId&&m.hp>0&&m.kind!=='astron'&&!g.eclipse
// Launch on the first airborne frame, then let that same impulse carry
// through the fall. Subsequent hits still hurt but cannot juggle the body.
const recovering=({tumble:t}:Enemy)=>t&&(t.phase==='air'&&t.elapsed>0||t.phase==='down'||t.phase==='rise')

export function clearImpulse(m:Enemy){
  motion.delete(m)
}

export function hitImpulse(g:Duel,m:Enemy,yaw:number,hit:Impact){
  if(!eligible(g,m)||recovering(m)||!Number.isFinite(yaw))return
  // Break melee launches are selected in slash() after resolve, guarding
  // and interruption have been resolved. Do not add a second shove here,
  // including when a wall invokes wound() again for its impact damage.
  if(g.clash&&(!hit.weaponSkill||hit.ghost||hit.blocked))return
  const d=displacement(m,hit)
  if(!(d>0&&Number.isFinite(d)))return
  const ux=Math.sin(yaw),uz=Math.cos(yaw)
  if(!hit.weapon||hit.ghost||hit.blocked){
    // Keep chip, echo and hazard contact intact without touching the
    // body's previous momentum or creating a source of wall damage.
    if(!g.clash)travel(g.court,m,ux*d,uz*d,m.radius)
    return
  }
  const old=motion.get(m)
  if(old?.launch&&Math.hypot(old.x,old.z)/metres+cutoff>3)return
  if(hit.weaponSkill&&!lastPulse(hit)){
    // Early contacts keep the target inside multi-hit spells. Only the
    // final pulse can send it out of reach.
    const tap=.32*d/(hit.pulses??1)
    travel(g.court,m,ux*tap,uz*tap,m.radius)
    return
  }
  const skill=!!hit.weaponSkill
  const total=d*(skill?(hit.technique===3?3.4:hit.chained?2.75:2.2):1)
  const contact=total*(skill?.18:.32)
  const normal=travel(g.court,m,ux*contact,uz*contact,m.radius)
  const amount=total-contact
  const x=ux*amount+(old?.x??0),z=uz*amount+(old?.z??0)
  const scale=Math.min(1,(m.elite?.29:.63)/Math.max(1e-9,Math.hypot(x,z)))
  const body={x:x*scale,z:z*scale,drag:m.tumble?.phase==='air'?6:skill?9:14,friction:.052}
  if(normal)damp(body,normal)
  motion.set(m,body)
}

export function launchImpulse(g:Duel,m:Enemy,angle:number,speed:number,art:Frame['art']){
  if(!eligible(g,m)||recovering(m)||!g.clash||!Number.isFinite(angle)||!Number.isFinite(speed)||speed<=0)return
  // Replace, rather than stack, successive launches. An elite's greater
  // mass reduces travel and also makes a wall follow-up harder to earn.
  const mass=m.elite?.55:m.kind==='warden'?.8:1
  const magnitude=Math.min(15,speed)*mass
  if(magnitude<=cutoff)return
  const distance=(magnitude-cutoff)*metres
  motion.set(m,{x:Math.sin(angle)*distance,z:Math.cos(angle)*distance,
    drag,friction:cutoff*metres*drag,launch:{angle,art}})
}

// The sweep has already slid along the obstacle during this step. Retain
// a little tangential motion, reflect a smaller normal component and spend
// the launch token before the caller applies wall damage.
function damp(body:Motion,n:Point){
  const dot=body.x*n.x+body.z*n.z
  if(dot>=0)return
  body.x=(body.x-dot*n.x)*.34-dot*n.x*.085
  body.z=(body.z-dot*n.z)*.34-dot*n.z*.085
  body.launch=undefined
  body.drag=17;body.friction=.08
}

export function advanceImpulse(g:Duel,m:Enemy,dt:number):WallImpact|undefined{
  const body=motion.get(m)
  if(!body)return
  if(!eligible(g,m)){clearImpulse(m);return}
  if(!(dt>0&&Number.isFinite(dt)))return
  let wall:WallImpact|undefined
  // travel() performs a swept test against pillars, chamfers and bounds.
  // Keep the wall speed test at most one simulation tick from contact.
  for(let remaining=dt;remaining>1e-10;remaining-=frame){
    const length=Math.hypot(body.x,body.z)
    if(length<1e-7){clearImpulse(m);break}
    const interval=Math.min(frame,remaining)
    const amount=Math.min(length,(length+body.friction/body.drag)*-Math.expm1(-body.drag*interval))
    const fraction=amount/length
    const normal=travel(g.court,m,body.x*fraction,body.z*fraction,m.radius)
    if(normal&&body.x*normal.x+body.z*normal.z<0){
      if(body.launch){
        const speed=length/metres+cutoff
        if(speed>3)wall={...body.launch,speed,normal}
      }
      damp(body,normal)
    }
    if(amount>=length){clearImpulse(m);break}
    body.x*=1-fraction;body.z*=1-fraction
  }
  return wall
}
