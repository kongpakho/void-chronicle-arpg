import type {BladeArt,Cue,Enemy,Event,Frame} from './combat.ts'
import {weapons,type WeaponId} from './weapons.ts'
import {techniqueFor} from './techniques.ts'
import {fallTilt} from './tumble.ts'

export type Impact = {
  force:number
  contact:{x:number;y:number;z:number}
  combo?:number
  ghost?:boolean
  blocked?:boolean
  art?:BladeArt
  held?:number
  empowered?:boolean
  weapon?:WeaponId
  weaponSkill?:WeaponId
  technique?:number
  chained?:boolean
  pulse?:number
  pulses?:number
  tint?:number
}

// Weight affects both the physical shove and the short recoil on the rig.
// Multi-hit skills have their own short pauses so the cadence stays legible.
const weights:Record<WeaponId,{weight:number;pause:number;skillStop:number;height:number}>={
  sword:     {weight:1,   pause:1,   skillStop:.072,height:0},
  twins:     {weight:.72, pause:.59, skillStop:.014,height:-.075},
  greatsword:{weight:1.46,pause:1.38,skillStop:.124,height:.09},
  spear:     {weight:1.13,pause:1.05,skillStop:.053,height:-.035},
  staff:     {weight:.91, pause:.79, skillStop:.037,height:.16},
}

// Resolve the cut in world space once for the particle fan and body recoil.
// Do not alter the combat bearing used by shields, aim or replay.
export function cutYaw(yaw:number,weapon?:WeaponId,combo=0,blocked=false){
  if(blocked)return yaw
  const side=combo===1?-1:1
  return yaw+(weapon==='twins'?.62*side:weapon==='sword'&&combo!==2?.16*side:0)
}

// The same impulse drives visible recoil, sound, particles and local hit stop.
// Chip damage against a shield should feel different from hitting flesh.
export function swordForce(combo:number,ghost:boolean,twin=false,riposte=false){
  const weight=riposte?1:combo===2?.84:combo===1?.5:.31
  return weight*(twin?.52:ghost?.76:1)
}

export function impactAt(m:Enemy,yaw:number,force:number,blade?:Frame,ghost=false,blocked=false):Impact{
  // The thrust has already passed the target on its damage frame. Use the
  // strike bearing, not the hero's final location on the far side.
  const skill=blade?.weaponSkill
  const x=blade&&!skill?m.x-blade.x:0,z=blade&&!skill?m.z-blade.z:0
  const d=Math.hypot(x,z)
  const size=m.radius*(blocked?1.02:skill==='staff'?.14:.78)
  const height=m.kind==='hound'?.51:m.kind==='astron'?2.37:blocked?1.33:1.14
  const weapon=skill??blade?.weapon
  const tuning=weapon&&!blocked?weights[weapon]:undefined
  if(tuning)force=Math.min(1,force*tuning.weight)
  let combo=blade?.combo,pulse=0,pulses=1,tint:number|undefined
  if(skill&&blade){
    const spec=weapons[skill]
    const move=blade.technique===undefined?undefined:techniqueFor(skill,blade.technique)
    const timeline=move?.hits??spec.skillHits
    const tick=blade.duration?Math.round((move?.ticks??spec.skillTicks)*blade.age/blade.duration):0
    pulse=Math.max(0,timeline.indexOf(tick))
    pulses=timeline.length
    tint=move?.color
    combo=skill==='twins'?pulse%2:0
  }
  const offset=combo===1?.09:combo===2?-.12:0
  const standing=height+(weapon==='spear'&&!blocked?0:offset)+(tuning?.height??0)
  const y=m.tumble?m.tumble.height+standing*(1-.65*fallTilt(m.tumble)):standing
  return {
    ...(weapon?{weapon,weaponSkill:skill}:{}),
    ...(skill?{pulse,pulses,technique:blade?.technique,chained:blade?.chained,tint}:{}),
    force,ghost,blocked,combo,...(blade?.art?{art:blade.art,held:blade.held,empowered:blade.empowered}:{}),
    contact:{x:m.x-size*(d>.001?x/d:Math.sin(yaw)),y,z:m.z-size*(d>.001?z/d:Math.cos(yaw))}
  }
}

export function displacement(m:Enemy,impact:Impact){
  if(m.kind==='astron')return 0
  if(impact.blocked)return .016
  const mass=m.elite?.52:m.kind==='warden'?.79:m.kind==='hound'?1.2:1
  return mass*(.021+.158*impact.force)
}

const stops:Partial<Record<Cue,number>>={
  block:.023, damage:.054, shatter:.069, counter:.088, sync:.072, pincer:.105, execute:.15,
  rupture:.12,wall:.076,evade:.038,
  intercept:.108,flashcut:.084,
  quake:.12, swap:.028, rewind:.04, cleave:.068, riposte:.062
}
export const lastPulse=(e:Pick<Impact,'pulse'|'pulses'>)=>(e.pulse??0)+1>=(e.pulses??1)

// Impulses are in world units. A flurry only moves the lens on the final
// beat. The world takes the strongest contact of each tick, never the sum.
export function cameraHit(e:Event){
  const f=Math.min(1,Math.max(0,e.force??.45))
  const yaw=cutYaw(e.angle,e.weapon,e.combo,e.blocked)
  if(e.blocked)return {strength:.011,accent:0,yaw}
  if(e.ghost)return {strength:.008+.026*f*f,accent:0,yaw}
  if(e.weaponSkill){
    const ultimate=e.technique===3
    const scale=.72+.28*f
    if(!lastPulse(e))return {strength:(ultimate?.028:.016)*scale,accent:0,yaw}
    const strength=ultimate?.134:e.chained?.107:e.technique!==undefined?.084:.072
    const accent=ultimate?.054:e.chained?.036:e.technique!==undefined?.024:.018
    return {strength:strength*scale,accent:accent*scale,yaw}
  }
  const emphasis=e.art==='verdict'?.091:e.art==='smash'&&e.held===1?.062:.026
  return {strength:.014+.077*f*f,accent:f>=.8?emphasis:0,yaw}
}

export function hitStop(event:Event){
  if(event.kind!=='hit')return stops[event.kind]??0
  if(event.technique!==undefined&&!event.blocked&&!event.ghost){
    // One budget per cast, not per enemy or pulse. Keep most of the stop
    // for the last hit so multi-hit techniques don't stall the animation.
    const total=(event.technique===3?.142:event.chained?.113:.083)*(.77+.23*(event.force??.8))
    const n=event.pulses??1
    return n<2?total:lastPulse(event)?total*.58:total*.42/(n-1)
  }
  if(event.weaponSkill&&!event.blocked&&!event.ghost)return weights[event.weaponSkill].skillStop
  const pause=event.weapon&&!event.blocked?weights[event.weapon].pause:1
  if(event.art&&!event.ghost){
    if(event.art==='verdict')return .145
    if(event.art==='smash')return event.held===1?.109:.064
    if(event.art==='rush')return .046
    if(event.blocked)return .025
    return ([.026,.037,.068][event.combo??0]??.032)*pause
  }
  if(event.blocked)return .012
  const f=event.force??.45
  return (.009+.073*f*f)*(event.ghost?.66:1)*pause
}
