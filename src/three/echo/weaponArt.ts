import {HZ,STEP,dist,face,impactSeconds,type Duel,type Input,type Point} from './combat.ts'
import {blocked,originalBounds,rayLimit,travel} from './courts.ts'
import {weapons,type WeaponId} from './weapons.ts'

// All cast times use the simulation clock. The renderer reads this state,
// but only the simulation commits costs, movement and damage.
export type WeaponCast=Point & {
  id:WeaponId
  tick:number
  yaw:number
  origin:Point
  targets:Point[]
}
export type WeaponArt={id:WeaponId;cooldown:number;pending:number;effect:WeaponCast|null}
export const weaponArtState=(id:WeaponId):WeaponArt=>({id,cooldown:0,pending:0,effect:null})
const thrustStart=5
export function thrusting(g:Duel){
  const e=g.weaponArt?.effect
  return e?.id==='spear'&&e.tick>=thrustStart&&e.tick<=weapons.spear.skillHits[0]
}

export function interruptWeaponArt(g:Duel){
  const state=g.weaponArt,h=g.hero
  if(state){state.pending=0;state.effect=null}
  if(!h.weaponSkill)return
  h.weaponSkill=undefined
  h.hit=false
  if(h.pose==='cast'){
    h.pose='idle'
    h.age=h.duration=0
  }
}
export function resetWeaponArt(g:Duel){
  interruptWeaponArt(g)
  if(g.weaponArt)g.weaponArt.cooldown=0
}

function fighting(g:Duel){
  return (g.mode==='fight'||g.mode==='ready')&&g.health>0&&!g.exploring&&!g.interlude&&
    g.field?.kind!=='puzzle'&&g.enemies.some(m=>m.hp>0)
}
export function weaponSkillReady(g:Duel):boolean{
  const state=g.weaponArt
  if(!state||state.cooldown||state.effect||g.astral?.effect||!fighting(g))return false
  if(state.id!=='staff')return true
  const foe=g.astralTarget
  return !!foe&&dist(g.hero,foe)<=weapons.staff.skillReach
}

// Clip before animating a line attack. A spear needs space for the hero;
// the sword wave is a ray. Clipping the centre line (rather than repeatedly
// sliding against a surface) keeps the preview, swept path and damage aligned.
export function lineEnd(g:Duel,p:Point,yaw:number,reach:number,dash:boolean):Point{
  const c=g.court,bounds=c??originalBounds
  const dx=Math.sin(yaw),dz=Math.cos(yaw)
  let d=rayLimit(c,p,yaw,reach,dash?.39:0)
  function limit(separation:number,speed:number){
    if(speed>1e-9)d=Math.min(d,Math.max(0,separation)/speed)
  }
  for(const sign of [-1,1]){
    limit(bounds.x-sign*p.x,sign*dx)
    limit(bounds.z-sign*p.z,sign*dz)
    if(c)for(const side of [-1,1])
      limit(c.x+c.z-c.cut-sign*p.x-side*p.z,sign*dx+side*dz)
  }
  return {x:p.x+d*dx,z:p.z+d*dz}
}
function begin(g:Duel,state:WeaponArt,keys:Input){
  const h=g.hero,id=state.id,spec=weapons[id],foe=g.astralTarget
  const yaw=foe?face(h,foe):Math.hypot(keys.x,keys.z)>.1?Math.atan2(keys.x,keys.z):h.yaw
  const origin={x:h.x,z:h.z}
  const center=id==='staff'&&foe?{x:foe.x,z:foe.z}:origin
  const target=id==='sword'||id==='spear'?lineEnd(g,origin,yaw,spec.skillReach,id==='spear'):center
  state.effect={id,tick:0,yaw,origin,...center,targets:spec.skillHits.map(()=>({...target}))}
  state.cooldown=spec.cd*HZ
  state.pending=g.chain=g.nextCombo=g.buffer=0
  if(g.astral)g.astral.pending=0
  g.cancelCharge()
  h.art=h.range=h.arc=h.held=h.empowered=h.contactAt=h.invocation=undefined
  h.weaponSkill=id;h.pose='cast';h.yaw=yaw;h.duration=spec.skillTicks*STEP
  g.events.push({kind:'windup',weaponSkill:id,x:h.x,z:h.z,angle:yaw,value:0})
}
function moveSpear(g:Duel,e:WeaponCast){
  const h=g.hero,end=e.targets[0]
  // Contact with another actor can nudge the hero during the wind-up.
  if(e.tick===thrustStart){
    e.origin.x=h.x;e.origin.z=h.z
    Object.assign(end,lineEnd(g,h,e.yaw,weapons.spear.skillReach,true))
  }
  const u=(e.tick-thrustStart+1)/(weapons.spear.skillHits[0]-thrustStart+1)
  const k=u*(2-u)
  travel(g.court,h,e.origin.x+(end.x-e.origin.x)*k-h.x,e.origin.z+(end.z-e.origin.z)*k-h.z)
  e.x=h.x;e.z=h.z
  if(u===1){end.x=h.x;end.z=h.z}
  g.invulnerable=Math.max(g.invulnerable,STEP)
}
function strike(g:Duel,e:WeaponCast,hit:number){
  const spec=weapons[e.id],center=e.targets[hit]
  const straight=e.id==='sword'||e.id==='spear'
  const length=straight?dist(e.origin,center):0
  for(const foe of g.enemies){
    if(!foe.hp||blocked(g.court,e.origin,foe))continue
    if(straight){
      const dx=foe.x-e.origin.x,dz=foe.z-e.origin.z
      const forward=dx*Math.sin(e.yaw)+dz*Math.cos(e.yaw)
      const side=dx*Math.cos(e.yaw)-dz*Math.sin(e.yaw)
      if(forward<0||forward>length+foe.radius||Math.abs(side)>spec.skillRadius+foe.radius)continue
    }else if(dist(center,foe)>spec.skillRadius+foe.radius||blocked(g.court,center,foe))continue
    g.weaponStrike(foe,spec.skillDamage*(1+g.power),straight?e.yaw:face(center,foe))
  }
}

// True consumes the control frame. On all other frames the caller runs its
// ordinary controls (including the separate astral clock) exactly once.
export function advanceWeaponArt(g:Duel,keys:Input,dt:number):boolean{
  const state=g.weaponArt
  if(!state)return false
  if(dt<=0)return !!state.effect
  if(state.cooldown)state.cooldown--
  if(!fighting(g)||g.astral?.effect){
    interruptWeaponArt(g)
    return false
  }
  const h=g.hero
  if(state.effect){
    const e=state.effect
    if(h.pose!=='cast'||h.weaponSkill!==e.id||state.id!==e.id||++e.tick>=weapons[e.id].skillTicks){
      interruptWeaponArt(g)
      return false
    }
  }else{
    if(keys.weaponSkill&&weaponSkillReady(g))state.pending=24
    if(!state.pending)return false
    state.pending--
    if(keys.dash||keys.parry||keys.heavy||keys.swap)return false
    if(h.pose!=='idle'&&h.pose!=='run'&&!(h.pose==='swing'&&h.art!=='charge'&&
      h.age>(h.contactAt??impactSeconds[h.combo])+.045))return false
    if(!weaponSkillReady(g)){state.pending=0;return false}
    begin(g,state,keys)
  }
  const e=state.effect!
  h.age=e.tick*STEP
  h.hit=false;h.warp=false
  if(g.astral?.cooldown)g.astral.cooldown--
  g.invulnerable=Math.max(0,g.invulnerable-dt)
  g.parryCD=Math.max(0,g.parryCD-dt)
  g.dashCD=Math.max(0,g.dashCD-dt)
  if(thrusting(g))moveSpear(g,e)
  if(e.id==='greatsword'||e.id==='twins'){
    e.x=h.x;e.z=h.z
  }
  const hit=weapons[e.id].skillHits.indexOf(e.tick)
  if(hit>=0){
    if(e.id==='greatsword'||e.id==='twins')Object.assign(e.targets[hit],{x:h.x,z:h.z})
    strike(g,e,hit)
  }
  return true
}
