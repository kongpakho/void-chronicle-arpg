import * as T from 'three'
import type {Frame} from './combat'
import {mocapFrames,sampleMocap,type MocapClip} from './mocapMotion'

// CMU 02_07 is a two-handed cut. Its hips lead the turn and the chest
// continues turning after the pelvis has slowed. Retain that timing by
// sampling the joints independently on either side of the marked impact.
const names=['pelvis','spine_01','spine_02','spine_03','clavicle_l','clavicle_r','upperarm_l','upperarm_r']
const parents=[-1,0,1,2,3,3,4,5]
const {smoothstep,clamp}=T.MathUtils
export function strikeCapture(avatar:T.Object3D,clip:MocapClip){
  if(!clip.contact||clip.contact>=mocapFrames(clip)-1)return
  const contact=clip.contact/(mocapFrames(clip)-1)
  const tracks=names.map(name=>({
    name,bone:avatar.getObjectByName(name)!,sample:new T.Quaternion(),
    mount:new T.Quaternion(),inverse:new T.Quaternion(),delta:new T.Quaternion()
  }))
  if(tracks.some(t=>!t.bone||!sampleMocap(clip,t.name,contact,t.sample,false)))return
  const base=tracks[0].bone.parent!.quaternion.clone().normalize()
  // Contact is the additive reference. Express every change in the actor's
  // coordinate system before mirroring; the bind axes differ on each side.
  for(let i=0;i<tracks.length;i++){
    const t=tracks[i]
    if(i===0)t.mount.copy(base)
    else{
      const parent=tracks[parents[i]]
      t.mount.multiplyQuaternions(parent.mount,parent.sample)
    }
    t.inverse.multiplyQuaternions(t.mount,t.sample).invert()
  }
  const travel=new T.Vector3(),anchor=new T.Vector3()
  function shoulder(out:T.Vector3){
    out.set(0,0,0)
    for(let i=7;i>0;i=parents[i]){
      const t=tracks[i]
      out.applyQuaternion(t.sample).add(t.bone.position)
    }
    return out.applyQuaternion(tracks[0].sample).applyQuaternion(base)
  }
  shoulder(anchor)
  const parent=new T.Quaternion(),local=new T.Quaternion(),turn=new T.Quaternion()
  let weight=0,mirror=false

  function sample(f:Frame,wind:number,tail:number,span:number){
    if(!f.weapon||f.weapon==='staff'||f.weapon==='spear')return false
    const sweep=f.art==='smash'&&f.combo===1
    if(f.art&&f.art!=='quick'&&!sweep)return false
    if(wind===0||wind===1&&tail===0||tail===1)return false
    const phase=tail>0?contact+(1-contact)*tail:contact*wind
    const mix=tail>0?1-smoothstep(tail,.56,1):smoothstep(wind,0,.35)
    // Quick paired cuts have far less time to shift the centre of mass.
    // Keep the overhead finisher principally on its own vertical plane.
    weight=mix*Math.min(1,span/(tail>0?13:9))*(f.combo===2?.36:1)*
      (f.weapon==='greatsword'?1:f.weapon==='twins'?.52:.78)
    mirror=f.combo===1
    for(const t of tracks){
      sampleMocap(clip,t.name,phase,t.sample,false)
      t.delta.multiplyQuaternions(t.mount,t.sample).multiply(t.inverse).normalize()
      if(mirror){
        t.delta.y*=-1
        t.delta.z*=-1
      }
    }
    shoulder(travel).sub(anchor)
    return true
  }
  function load(shift:T.Vector3){
    // No world-space root motion enters combat. A fraction of the measured
    // shoulder translation feeds the existing planted-leg reach solver.
    shift.x+=clamp(travel.x*.062,-.016,.016)*weight*(mirror?-1:1)
    shift.y+=clamp(travel.y*.16,-.012,.012)*weight
    shift.z+=clamp(travel.z*.078,-.021,.021)*weight
  }
  function pivot(facing:T.Quaternion,amount:number){
    facing.premultiply(turn.identity().slerp(tracks[0].delta,.144*weight*amount))
  }
  function applyJoint(i:number,source:number,factor:number){
    const b=tracks[i].bone
    turn.identity().slerp(tracks[source].delta,weight*factor)
    local.copy(parent).invert().multiply(turn).multiply(parent)
    b.quaternion.premultiply(local).normalize()
  }
  function upper(facing:T.Quaternion){
    parent.copy(facing)
    for(let i=1;i<=3;i++){
      applyJoint(i,i,.57)
      parent.multiply(tracks[i].bone.quaternion).normalize()
    }
    // The weapon grip IK owns the upper arms. Drive their shoulder girdle
    // from the captured arm swing so the solver can still reach both palms.
    applyJoint(4,mirror?7:6,.2)
    applyJoint(5,mirror?6:7,.2)
  }
  return {sample,load,pivot,upper}
}
