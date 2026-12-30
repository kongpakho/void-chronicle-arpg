import * as T from 'three'
import {impactSeconds,type Frame} from './combat.ts'
import {sampleMocap,mocapFrames,type MocapClip} from './mocapMotion.ts'
import type {ClashPose} from './clashRig.ts'

const combos={
  sword:['slashA','slashB','slashC'],greatsword:['heavyA','heavyB','heavyC'],
  twins:['stab','stab','stab'],spear:['thrust','thrust','thrust'],staff:['magic','magic','magic']
} as const
type CutId=typeof combos[keyof typeof combos][number]|'inward'|'outward'
type Cut=MocapClip & {contact:number;left:number[];right:number[]}
export type StrikePack=Record<CutId,Cut>
type Grip=Pick<ClashPose,'handle'|'heading'|'elevation'>
const {smoothstep,clamp}=T.MathUtils

// Keep movement, foot planting and contact on the game's 60 Hz timeline.
// Both halves have a separate duration so the weapon never arrives late.
export function openGameCuts(avatar:T.Object3D,pack:StrikePack){
  const joints=Object.entries({
    spine_01:.48,spine_02:.63,spine_03:.69,neck_01:.42,Head:.32,
    clavicle_r:.75,clavicle_l:.8,upperarm_l:.72,lowerarm_l:.74,hand_l:.62
  }).map(([name,weight])=>({name,weight,bone:avatar.getObjectByName(name)!,original:new T.Quaternion()}))
  const sample=new T.Quaternion(),pelvis=new T.Quaternion(),reference=new T.Quaternion()
  const point=new T.Vector3(),next=new T.Vector3(),anchor=new T.Vector3()
  let clip:Cut|undefined,phase=0,amount=0,applied=false
  function restore(){
    if(applied)for(const {bone,original} of joints)bone.quaternion.copy(original)
    applied=false
  }
  function wrist(grip:Grip,track:number[],weight:number,mirror=false){
    if(!clip)return
    const frame=phase*(mocapFrames(clip)-1),i=Math.floor(frame)
    point.fromArray(track,i*3)
    if(frame>i)point.lerp(next.fromArray(track,(i+1)*3),frame-i)
    anchor.fromArray(track,clip.contact*3)
    point.sub(anchor)
    if(mirror)point.x*=-1
    // Transfer the recorded path around the calibrated contact, in metres.
    // Keep the wrist in front of the visor and the off-hand on its shaft.
    const h=grip.handle
    h.x+=weight*clamp(point.x*.51,-.22,.22)
    h.y+=weight*clamp(point.y*.57,-.18,.21)
    h.z+=weight*clamp(point.z*.24,-.14,.13)
    grip.heading+=weight*clamp(point.x*.56,-.26,.26)
    grip.elevation+=weight*clamp(point.y*.49,-.19,.21)
  }
  function prepare(f:Frame,grip:ClashPose|undefined,other:Grip){
    clip=undefined
    if(!grip||!f.weapon||f.pose!=='swing'||f.art&&f.art!=='quick')return
    const hit=f.contactAt??impactSeconds[f.combo]
    if(hit<=0||hit>=f.duration)return
    const classic=f.weapon==='sword'&&!f.art
    const id=classic&&f.combo<2?(f.combo===0?'outward':'inward'):combos[f.weapon][f.combo]
    clip=pack[id]
    if(!clip)return
    const contact=clip.contact/(mocapFrames(clip)-1)
    const pre=clamp(f.age/hit,0,1),tail=clamp((f.age-hit)/(f.duration-hit),0,1)
    phase=f.hit?contact:pre*contact+tail*(1-contact)
    amount=smoothstep(pre,0,.54)*(1-smoothstep(tail,.33,.96))
    // The classic clips supply an authored wrist on the contact tick.
    // Fade to it from both directions. On a two-handed backswing the
    // supporting elbow needs room to fold behind the moving front grip.
    if(classic)amount*=1-smoothstep(pre,.29,.71)+smoothstep(tail,0,.31)
    if(f.weapon==='greatsword')amount*=.65*(1-smoothstep(pre,.58,.98)+smoothstep(tail,.09,.44))
    if(f.weapon==='sword'&&f.combo===2)amount*=smoothstep(pre,.22,.58)
    if(f.hit||!amount)return
    const mix=amount*(f.weapon==='sword'?.62:f.weapon==='greatsword'?.78:1)
    if(f.weapon==='twins'){
      if(f.combo!==1)wrist(grip,clip.right,mix)
      if(f.combo!==0)wrist(other,f.combo===1?clip.right:clip.left,mix,f.combo===1)
    }else wrist(grip,clip.right,mix)
  }
  function apply(){
    if(!clip||!amount)return
    sampleMocap(clip,'pelvis',phase,pelvis,false)
    sampleMocap(clip,'pelvis',clip.contact/(mocapFrames(clip)-1),reference,false)
    reference.invert().multiply(pelvis)
    // Fold a portion of the source hip turn into the spine. Neither feet
    // nor root acquire the clip's forward travel or its starting heading.
    pelvis.identity().slerp(reference,.45)
    for(const {bone,original,name,weight} of joints){
      original.copy(bone.quaternion)
      sampleMocap(clip,name,phase,sample,false)
      if(name==='spine_01')sample.premultiply(pelvis)
      bone.quaternion.slerp(sample,amount*weight).normalize()
    }
    applied=true
  }
  return {prepare,apply,restore}
}
