import {HZ,STEP,dist,face,impactSeconds,type Duel,type Enemy,type Frame,type Input,type Point} from './combat.ts'
import {blocked,travel} from './courts.ts'
import {techniqueFor,type TechniqueSlot,type TechniqueSpec} from './techniques.ts'
import {lineEnd} from './weaponArt.ts'
import type {WeaponId} from './weapons.ts'

export type TechniqueCast=Point & {
  id:WeaponId;slot:number;rank:number;spec:TechniqueSpec;ultimate:boolean;chained:boolean
  tick:number;yaw:number;origin:Point;targets:Point[]
  struck:Set<Enemy>
}
export type Technique={
  id:WeaponId;slot:TechniqueSlot;rank:number
  energy:number;cooldown:number;combo:number;window:number
  pending:number;requestedUltimate:boolean;effect:TechniqueCast|null
}

export function createTechnique(id:WeaponId,slot:TechniqueSlot,rank:number):Technique{
  return {id,slot,rank,energy:0,cooldown:0,combo:0,window:0,pending:0,requestedUltimate:false,effect:null}
}
// Called once per real swing that damaged an enemy, not per target. Echoes,
// containers and environmental damage never build the next finisher.
export function comboContact(s:Technique,f:Frame){
  const basic=!f.art||f.art==='quick'
  s.energy=Math.min(100,s.energy+(basic&&f.combo===2?15:10))
  if(basic){
    s.combo=Math.min(99,s.combo+1)
    s.window=72
  }
}
export function interruptTechnique(g:Duel){
  const s=g.technique,h=g.hero
  if(!s)return
  s.pending=s.combo=s.window=0
  s.effect=null
  if(h.technique===undefined)return
  h.technique=h.weaponSkill=h.chained=h.contactAt=undefined
  h.hit=false
  if(h.pose==='cast'){h.pose='idle';h.age=h.duration=0}
}
function specFor(s:Technique,ultimate:boolean){
  return techniqueFor(s.id,ultimate?3:s.slot,ultimate?1:s.rank)
}
export function techniqueReady(g:Duel,ultimate=false):boolean{
  const s=g.technique
  if(!s||s.effect||s.id!==g.weaponId||g.weaponArt?.effect||g.astral?.effect||
    (ultimate?s.energy<100:s.cooldown>0)||!g.health||g.interlude||g.exploring||
    (g.mode!=='fight'&&g.mode!=='ready')||g.field?.kind==='puzzle'||!g.enemies.some(m=>m.hp>0))return false
  const spec=specFor(s,ultimate)
  if(spec.shape!=='target')return true
  const m=g.astralTarget
  return !!m&&dist(g.hero,m)<=spec.reach
}
function begin(g:Duel,s:Technique,k:Input){
  const ultimate=s.requestedUltimate
  const spec=specFor(s,ultimate),h=g.hero,target=g.astralTarget
  const yaw=target?face(h,target):Math.hypot(k.x,k.z)>.1?Math.atan2(k.x,k.z):h.yaw
  const origin={x:h.x,z:h.z}
  const center=spec.shape==='target'&&target?{x:target.x,z:target.z}:origin
  const end=spec.shape==='dash'||spec.shape==='line'||spec.shape==='cone'
    ?lineEnd(g,origin,yaw,spec.reach,spec.shape==='dash'):center
  const chained=!ultimate&&s.window>0&&s.combo>=spec.threshold
  const slot=ultimate?3:s.slot
  s.effect={id:s.id,slot,rank:ultimate?1:s.rank,spec,ultimate,chained,tick:0,yaw,
    ...center,origin,targets:spec.hits.map(()=>({...end})),struck:new Set()}
  if(ultimate)s.energy=0
  else s.cooldown=Math.round(spec.cd*HZ)
  s.combo=s.window=s.pending=g.buffer=g.chain=g.nextCombo=0
  g.cancelCharge()
  h.art=h.arc=h.range=h.held=h.empowered=h.invocation=undefined
  h.pose='cast';h.weaponSkill=s.id;h.technique=slot;h.chained=chained
  h.yaw=yaw;h.duration=spec.ticks*STEP;h.contactAt=spec.hits[0]*STEP
  if(spec.effect==='ward')g.invulnerable=Math.max(g.invulnerable,.6)
  g.emit('windup',h,yaw)
}

// Recalculate on take-off: another actor may push the caster during windup.
// Stop before the pillar's near face and never slide into the room beyond.
const launch=(e:TechniqueCast)=>Math.max(1,e.spec.hits[0]-6)
export function dashingTechnique(g:Duel){
  const e=g.technique?.effect
  return e?.spec.shape==='dash'&&e.tick>=launch(e)&&e.tick<=e.spec.hits[0]
}
function dash(g:Duel,e:TechniqueCast){
  const h=g.hero,start=launch(e),end=e.targets[0]
  if(e.tick===start){
    e.origin.x=h.x;e.origin.z=h.z
    Object.assign(end,lineEnd(g,h,e.yaw,e.spec.reach,true))
  }
  const u=(e.tick-start+1)/(e.spec.hits[0]-start+1)
  const k=u*(2-u)
  travel(g.court,h,e.origin.x+(end.x-e.origin.x)*k-h.x,e.origin.z+(end.z-e.origin.z)*k-h.z)
  e.x=h.x;e.z=h.z
  if(u===1){end.x=h.x;end.z=h.z}
}
function connects(g:Duel,e:TechniqueCast,p:Point,m:Enemy){
  const {shape,radius,reach}=e.spec
  if(!m.hp||blocked(g.court,e.origin,m))return false
  if(shape==='circle'||shape==='target')return dist(p,m)<=radius+m.radius&&!blocked(g.court,p,m)
  const d=dist(e.origin,m),angle=face(e.origin,m)-e.yaw
  if(shape==='cone')return d<=reach+m.radius&&(!d||Math.cos(angle)>=Math.cos(radius))
  const forward=d*Math.cos(angle)
  return forward>=0&&forward<=dist(e.origin,p)+m.radius&&Math.abs(d*Math.sin(angle))<=radius+m.radius
}
function pulse(g:Duel,s:Technique,e:TechniqueCast,hit:number){
  const {spec}=e,p=e.targets[hit]
  if(hit===0){
    if(spec.effect==='heal')g.heal(8)
    if(spec.effect==='slow')g.slow(1.5)
  }
  const center=spec.shape==='circle'||spec.shape==='target'?p:e.origin
  const power=spec.damage*(1+g.power)*(e.chained?1+spec.bonus:1)
  for(const m of g.enemies){
    if(!connects(g,e,p,m))continue
    const phase=m.phase,hp=m.hp
    g.weaponStrike(m,power,face(center,m))
    if(m.hp>=hp||e.struck.has(m))continue
    if(!e.ultimate&&!e.struck.size)s.energy=Math.min(100,s.energy+8)
    if(spec.effect==='stun'&&m.hp&&m.phase===phase)g.techniqueStun(m)
    e.struck.add(m)
  }
}

// Exactly one casting system owns controls on a tick. Cooldowns still
// elapse on the shared 60 Hz clock while another ability has the controls.
export function advanceTechnique(g:Duel,keys:Input):boolean{
  const s=g.technique,h=g.hero
  if(!s)return false
  if(s.cooldown>0)s.cooldown--
  if(s.window>0&&--s.window===0)s.combo=0
  if(s.effect){
    const e=s.effect
    if(h.pose!=='cast'||h.technique!==e.slot||++e.tick>=e.spec.ticks){
      interruptTechnique(g)
      return false
    }
  }else{
    const ultimate=!!keys.ultimate&&techniqueReady(g,true)
    if(ultimate||keys.technique&&techniqueReady(g)){
      s.pending=24;s.requestedUltimate=ultimate
      if(g.astral)g.astral.pending=0
      if(g.weaponArt)g.weaponArt.pending=0
    }
    if(!s.pending)return false
    s.pending--
    if(!techniqueReady(g,s.requestedUltimate)){s.pending=0;return false}
    if(keys.parry||keys.dash||keys.heavy||keys.swap)return false
    if(h.pose!=='idle'&&h.pose!=='run'&&!(h.pose==='swing'&&h.art!=='charge'&&
      h.age>(h.contactAt??impactSeconds[h.combo])+.045))return false
    begin(g,s,keys)
  }
  const e=s.effect!
  h.hit=h.warp=false;h.age=e.tick*STEP
  if(g.astral?.cooldown)g.astral.cooldown--
  if(g.weaponArt?.cooldown)g.weaponArt.cooldown--
  g.dashCD=Math.max(0,g.dashCD-STEP);g.parryCD=Math.max(0,g.parryCD-STEP)
  g.invulnerable=Math.max(0,g.invulnerable-STEP)
  if(dashingTechnique(g))dash(g,e)
  if(e.spec.shape==='circle'){
    e.x=h.x;e.z=h.z
    for(let i=0;i<e.targets.length;i++)if(e.tick<=e.spec.hits[i]){
      e.targets[i].x=h.x;e.targets[i].z=h.z
    }
  }
  const hit=e.spec.hits.indexOf(e.tick)
  if(hit>=0)pulse(g,s,e,hit)
  return true
}
