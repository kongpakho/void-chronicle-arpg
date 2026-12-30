import {campaignDuel} from '../src/three/echo/clash.ts'
import {enemy,emptyInput,face,dist,danger,STEP} from '../src/three/echo/combat.ts'
import {astral} from '../src/three/echo/astral.ts'

// A standalone arena. It never opens the campaign vault or touches checkpoints.
export function encounter(){
  const g=campaignDuel(42,'blade')
  const court={x:7.35,z:6.15,cut:3.65,slideContact:true,blocks:[],pads:[]}
  Object.defineProperty(g,'court',{value:court})
  const m=enemy('astron',0,0,5.25)
  Object.assign(m,{hp:2650,max:2650,resolve:185,resolveMax:185,broken:0,power:16})
  g.enemies=[m]
  g.astral=astral()
  g.setWeapon('sword')
  g.setTechnique(0,1)
  Object.assign(g.hero,{x:1.92,z:-1.48})
  m.yaw=face(m,g.hero);g.hero.yaw=face(g.hero,m)
  return g
}

// These are ordinary controller inputs, including the opening 4-second tape.
// The player's side of the flanking strike is aimed from across the dial.
export function choreography(g,n){
  const k=emptyInput(),m=g.enemies[0],h=g.hero
  const walk=(x,z)=>{
    const d=Math.hypot(x-h.x,z-h.z)
    if(d>.1){k.x=(x-h.x)/d;k.z=(z-h.z)/d}
  }
  if(n<240){
    if(n===0)k.weaponSkill=true
    if(n>=35&&n<84)k.attack=true
    if(n>=84&&n<174){
      const a=-.65+Math.PI*(n-84)/89
      walk(2.66*Math.cos(a),2.66*Math.sin(a))
    }
    if(n>=174)walk(-2.42,1.91)
    return k
  }
  k.echo=g.hasEcho
  if(n===240)k.technique=true
  if(n<268)return k
  const d=dist(h,m)
  const w=m.warning
  if(w&&danger(w,h)&&w.time<.15){
    if(w.type==='circle'||g.parryCD>STEP){
      k.dash=g.dashCD<=STEP
      k.x=Math.cos(w.yaw);k.z=-Math.sin(w.yaw)
    }else k.parry=true
  }else if(g.punish&&d<3.5)k.heavy=true
  else{
    if(d>2.45)walk(m.x,m.z)
    if(d<=3.15){
      if(g.technique.energy>=100)k.ultimate=true
      else if(!g.astral.cooldown&&n>525)k.astral=true
      else if(!g.weaponArt.cooldown)k.weaponSkill=true
      else if(!g.technique.cooldown)k.technique=true
      else k.attack=true
    }
  }
  if(g.canSkill&&g.echoTime>90&&d<3)k.swap=true
  return k
}

// Presentation time runs at 60 Hz. All camera holds and slow beats map
// back onto simulation ticks, so no collision frames are ever skipped.
export function at(f){
  let i=f-204
  for(const [start,extra] of [[240,120],[490,60],[698,120]]){
    if(i<start)break
    if(i<start+extra+60)return Math.floor(start+(i-start)*60/(60+extra))
    i-=extra
  }
  return Math.max(0,i)
}
