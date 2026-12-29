import * as T from 'three'
import type {Enemy} from './combat.ts'

const {smoothstep,clamp}=T.MathUtils
export function hurtPose(){
  return {pitch:0,twist:0,tilt:0,nod:0,turn:0,roll:0,left:0,right:0,shield:0,knee:0}
}
export type HurtPose=ReturnType<typeof hurtPose>

// A warning is still in progress unless combat explicitly cancelled it.
// Keep the enemy's aiming lane, weapon and feet readable through the strike.
export function recoilScale(m:Enemy){
  if(m.dead||m.hp<=0||m.stun>0||m.broken)return 1
  if(m.warning||m.pose==='strike'||m.pose==='cast')return .09
  if(m.armored&&!m.fracture)return .32
  const mass=m.kind!=='astron'&&m.max>=500?.53:m.elite?.74:1
  const brace=m.resolveMax&&m.resolve!==undefined?clamp(m.resolve/m.resolveMax,0,1):0
  return mass*(1-.18*brace)
}

// Sample a finite, damped response from the hit clock. There is no integration
// step, so drawing the same held frame twice never compounds an impulse.
export function hurtAt(out:HurtPose,m:Enemy,yaw:number,size:number,age:number,
  side:number,forward:number,scale:number){
  out.pitch=out.twist=out.tilt=out.nod=out.turn=out.roll=out.left=out.right=out.shield=out.knee=0
  const force=clamp(m.impactForce||0,0,1)
  if(!force||m.hp<=0||m.dead||!scale||age>=.43)return
  const blocked=m.impactBlocked&&!m.broken
  const weapon=m.impactWeapon
  const fast=weapon==='twins',heavy=weapon==='greatsword',pierce=weapon==='spear'
  const duration=blocked?.215:fast?.18+.05*force:heavy?.31+.10*force:pierce?.26:.25+.095*force
  const u=age/duration
  if(u>=1)return
  const yieldToHit=(.6+.4*smoothstep(age,0,fast?.021:.042))*(1-smoothstep(u,.18,.62))
  const rebound=Math.sin(Math.PI*smoothstep(u,.48,1))
  const weight=m.kind==='astron'?.47:m.kind==='warden'?.79:m.kind==='hound'?.72:1
  const gain=scale*weight*force*(m.broken?.4:1)
  const push=gain*(yieldToHit-(fast?.11:heavy?.24:.18)*rebound)
  if(blocked){
    out.shield=scale*(.12+force*.24)*(yieldToHit-.16*rebound)
    out.tilt=-side*push*.07
    out.nod=forward*push*.053
    return
  }

  // Resolve contact about the victim's local centre. A straight thrust into
  // the left shoulder turns the ribs opposite to a thrust into the right.
  const x=m.impactX??0,z=m.impactZ??0,sn=Math.sin(yaw),cs=Math.cos(yaw)
  const lateral=clamp((x*cs-z*sn)/m.radius,-1,1)
  const depth=clamp((x*sn+z*cs)/m.radius,-1,1)
  const torque=clamp(depth*side-lateral*forward,-1,1)
  const level=(m.impactHeight??(m.kind==='hound'?.51:1.14*size))/(m.kind==='hound'?.45:size)
  const high=smoothstep(level,1.07,1.5)
  const low=1-smoothstep(level,.78,1.16)
  const middle=1-high-low
  const shoulder=clamp(1.65*lateral-.42*side,-1,1)
  const cut=fast?.26:pierce?.024:weapon==='staff'?.055:.14
  const press=heavy?.12:weapon==='staff'?-.06:0
  const shock=push*(.025+high*.2+middle*.09)
  out.pitch=push*(forward*(.035+middle*(pierce?.152:.094))+.078*low+press)
  out.twist=push*(torque*(.22+.14*high)+side*cut)
  out.tilt=-side*push*(.05+.078*middle+.098*high)
  out.nod=push*(forward*(.253*high+.079*middle-.108*low)+press*.62)
  out.turn=push*(.22*torque+.16*side)*(.43+.57*high)
  out.roll=-side*shock*1.12
  const shrug=shock*(-forward+.62*Math.abs(side))*.68
  out.left=shrug*(1+shoulder)
  out.right=shrug*(1-shoulder)
  out.knee=gain*low*.12*Math.sin(Math.PI*smoothstep(u,0,.92))
}

// Add small rotations in avatar space, including on mirrored clavicles.
// Preserve the clip sample before every correction. Three may skip writing
// unchanged tracks during hit-stop, scrubbing or successive idle frames.
export function hurtRig(avatar:T.Object3D){
  const bones=['spine_02','spine_03','neck_01','Head','clavicle_l','clavicle_r']
    .map(name=>({joint:avatar.getObjectByName(name)!,saved:new T.Quaternion()}))
  const axis=new T.Euler(0,0,0,'YXZ'),offset=new T.Quaternion(),parent=new T.Quaternion()
  let applied=false
  function restore(){
    if(!applied)return
    for(const {joint,saved} of bones)joint.quaternion.copy(saved)
    applied=false
  }
  function bend(i:number,x:number,y:number,z:number){
    const b=bones[i].joint
    parent.identity()
    for(let p=b.parent;p&&p!==avatar;p=p.parent)parent.premultiply(p.quaternion)
    parent.normalize()
    offset.setFromEuler(axis.set(x,y,z)).multiply(parent).premultiply(parent.invert())
    b.quaternion.premultiply(offset).normalize()
  }
  function apply(p:HurtPose){
    if(!(p.pitch||p.twist||p.tilt||p.nod||p.turn||p.roll||p.left||p.right))return
    for(const {joint,saved} of bones)saved.copy(joint.quaternion)
    applied=true
    bend(0,p.pitch*.64,p.twist*.36,p.tilt*.4)
    bend(1,p.pitch*.36,p.twist*.64,p.tilt*.6)
    bend(2,p.nod*.52,p.turn*.46,p.roll*.5)
    bend(3,p.nod*.48,p.turn*.54,p.roll*.5)
    bend(4,-p.left*.2,p.left,p.left*.72)
    bend(5,-p.right*.2,-p.right,-p.right*.72)
  }
  return Object.assign(apply,{restore})
}
