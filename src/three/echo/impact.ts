import type {BladeArt,Cue,Enemy,Event,Frame} from './combat.ts'

export type Impact = {
  force:number
  contact:{x:number;y:number;z:number}
  combo?:number
  ghost?:boolean
  blocked?:boolean
  art?:BladeArt
  held?:number
  empowered?:boolean
}

// The same impulse drives visible recoil, sound, particles and local hit stop.
// Chip damage against a shield should feel different from hitting flesh.
export function swordForce(combo:number,ghost:boolean,twin=false,riposte=false){
  const weight=riposte?1:combo===2?.84:combo===1?.5:.31
  return weight*(twin?.52:ghost?.76:1)
}

export function impactAt(m:Enemy,yaw:number,force:number,blade?:Frame,ghost=false,blocked=false):Impact{
  const x=blade?m.x-blade.x:0,z=blade?m.z-blade.z:0
  const d=Math.hypot(x,z)
  const size=m.radius*(blocked?1.02:.78)
  const height=m.kind==='hound'?.51:m.kind==='astron'?2.37:blocked?1.33:1.14
  const y=height+(blade?.combo===1?.09:blade?.combo===2?-.12:0)
  return {
    force,ghost,blocked,combo:blade?.combo,...(blade?.art?{art:blade.art,held:blade.held,empowered:blade.empowered}:{}),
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
export function hitStop(event:Event){
  if(event.kind!=='hit')return stops[event.kind]??0
  if(event.art&&!event.ghost){
    if(event.art==='verdict')return .145
    if(event.art==='smash')return event.held===1?.109:.064
    if(event.art==='rush')return .046
    if(event.blocked)return .025
    return [.026,.037,.068][event.combo??0]??.032
  }
  if(event.blocked)return .012
  const f=event.force??.45
  return (.009+.073*f*f)*(event.ghost?.66:1)
}
