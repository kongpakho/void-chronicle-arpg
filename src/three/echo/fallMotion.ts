import * as T from 'three'
import type {Enemy} from './combat'
import {fallen,fallTilt,type Tumble} from './tumble'

const {smoothstep}=T.MathUtils

// Pose the live rig over the hit clip. The combat clock owns both the height
// and the phase, so repeated draws and recorded slow motion never integrate a
// second arc. Hip and toe bases belong to the mixer and footwork solver.
export function fallMotion(root:T.Group,avatar?:T.Object3D){
  const joints=avatar?['thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r','spine_01','neck_01']
    .map(name=>({joint:avatar.getObjectByName(name)!,prior:new T.Quaternion()})):[]
  const hip=avatar?.getObjectByName('pelvis')
  const axis=new T.Vector3(),anchor=new T.Vector3(),tilt=new T.Quaternion()
  const lastRotation=new T.Quaternion(),lastOffset=new T.Vector3()
  let lastBody:Enemy|undefined,altitude=0,speed=0,gravity=0
  let posed=false
  function restore(){
    if(posed)for(const {joint,prior} of joints)joint.quaternion.copy(prior)
    posed=false
  }
  function pose(t:Tumble,yaw:number,m:Enemy){
    const u=t.progress
    const air=t.phase==='air',landing=t.phase==='down'
    const amount=fallTilt(t)
    const coil=air?.31*Math.sin(Math.PI*u):landing?.12*Math.sin(Math.PI*u):.44*Math.sin(Math.PI*u)
    const side=Math.sin(t.angle-yaw)
    if(avatar){
      for(const {joint,prior} of joints)prior.copy(joint.quaternion)
      posed=true
      // Tuck one leg on take-off and bring the nearer foot in to push off.
      for(let i=0;i<2;i++){
        const nearer=Number(side>0)===i
        const knee=(nearer?.22:.087)*amount+(nearer?1:.54)*coil
        joints[i].joint.rotateX(-knee)
        joints[i+2].joint.rotateX(2*knee)
        joints[i+4].joint.rotateX(-knee*.76)
      }
      joints[6].joint.rotateX(coil*.55-.08*amount)
      joints[7].joint.rotateX(.16*amount+.19*coil)
      axis.set(Math.cos(t.angle),0,-Math.sin(t.angle))
    }else{
      // A quadruped lands on its flank, not vertically on its muzzle.
      const sign=side<0?-1:1
      axis.set(-sign*Math.sin(yaw),0,-sign*Math.cos(yaw))
    }
    tilt.setFromAxisAngle(axis,amount*(avatar?1.51:1.47))
    // Keep the pelvis above the resolver's XZ position. Rotating at the feet
    // instead would add an extra metre of visual knockback through pillars.
    if(hip)hip.getWorldPosition(anchor).sub(root.position)
    else anchor.set(0,.57,0)
    root.position.add(anchor).sub(anchor.applyQuaternion(tilt))
    root.quaternion.premultiply(tilt)
    lastBody=m
    lastRotation.copy(root.quaternion)
    lastOffset.set(root.position.x-m.x,0,root.position.z-m.z)
    altitude=t.height
    speed=t.velocity
    gravity=t.phase==='air'?8*t.maxHeight/(t.duration/60)**2:0
    return amount
  }
  // Killing blows clear combat's live tumble immediately. Carry over the
  // last measured trajectory until touchdown, then use the normal death
  // pose. This cannot survive a reset or transfer to another dungeon enemy.
  function interrupted(m:Enemy|undefined,reset:boolean){
    if(!m||m!==lastBody||reset||m.hp>0||m.dead>=.41){
      lastBody=undefined
      return
    }
    const w=1-smoothstep(m.dead,.08,.41)
    root.quaternion.slerp(lastRotation,w)
    root.position.x=T.MathUtils.lerp(root.position.x,m.x+lastOffset.x,w)
    root.position.z=T.MathUtils.lerp(root.position.z,m.z+lastOffset.z,w)
    return Math.max(0,altitude+speed*m.dead-.5*gravity*m.dead*m.dead)
  }
  return {restore,pose,interrupted}
}
