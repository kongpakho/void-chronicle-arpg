import * as T from 'three'
import {impactSeconds,type Frame} from './combat'
import type {HammerBeat,Reaction} from './reactions'
import type {ClashPose} from './clashRig'

const {clamp,smoothstep}=T.MathUtils
const up=new T.Vector3(0,1,0),right=new T.Vector3(1,0,0)
const wrap=(x:number)=>x-Math.floor(x)
export const shortest=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle))

// The model viewer runs in place. In battle measure displacement per *pose*
// second so hit stops and high refresh rates cannot speed up a replay.
export function stride(size:number,quadruped=false){
  const gait={phase:0,support:0,span:0,side:0,forward:1,pace:0,turn:0}
  let running=false,age=0,x=0,z=0,heading=0,speed=0,travelled=false
  return (f:Frame,yaw:number,dt:number,reset:boolean,nominal:number)=>{
    const elapsed=f.age-age
    const entering=!running||reset||elapsed<0||elapsed>.19
    const distance=Math.hypot(f.x-x,f.z-z)
    if(f.pose==='run'){
      if(entering){
        speed=nominal/size
        gait.side=0;gait.forward=1
        travelled=false
      }else if(elapsed>0){
        if(distance>.00001){
          travelled=true
          speed=Math.min(nominal*1.42,distance/elapsed)/size
          const direction=Math.atan2(f.x-x,f.z-z)-yaw
          gait.side=Math.sin(direction);gait.forward=Math.cos(direction)
        }else if(travelled)speed=0
      }
      const cadence=quadruped?.88+.43*speed:.54+.23*speed
      gait.phase=wrap(entering?f.age*cadence:gait.phase+elapsed*cadence)
      gait.pace=smoothstep(speed,.4,quadruped?2.8:4.7)
      gait.support=quadruped?.56-.14*gait.pace:clamp(.625-.083*speed,.204,.6)
      gait.span=speed/cadence
    }
    if(reset)gait.turn=0
    else if(dt>0)gait.turn=clamp((gait.turn+shortest(yaw-heading))*Math.exp(-dt*12),-.63,.63)
    running=f.pose==='run'
    age=f.age;x=f.x;z=f.z;heading=yaw
    return gait
  }
}
export type Gait=ReturnType<ReturnType<typeof stride>>

// During support the paw or ball of the foot travels backwards at exactly
// root velocity. Return along a curve with matching speed at both contacts.
export function step(g:Gait,offset:number){
  const phase=wrap(g.phase+offset),swing=clamp((phase-g.support)/(1-g.support),0,1)
  const travel=(g.support*.5-phase+smoothstep(swing,0,1))*g.span
  const lift=Math.sin(Math.PI*swing)**2*Math.min(1,g.span*2)
  return {phase,swing,travel,lift}
}

// Solve the two links in unscaled model space. The boss has a wider avatar,
// so measuring world-space bone lengths would make his knees stretch on turns.
function leg(avatar:T.Object3D,side:number){
  const suffix=side>0?'_l':'_r'
  const thigh=avatar.getObjectByName('thigh'+suffix)!,calf=avatar.getObjectByName('calf'+suffix)!
  const foot=avatar.getObjectByName('foot'+suffix)!,ball=avatar.getObjectByName('ball'+suffix)!
  const upper=calf.position.length(),lower=foot.position.length()
  const axis=new T.Vector3(),hip=new T.Vector3(),goal=new T.Vector3()
  const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3()
  const basis=new T.Matrix4(),orientation=new T.Quaternion(),relative=new T.Quaternion()
  const ankle=new T.Quaternion(),toe=new T.Quaternion(),tilt=new T.Quaternion()
  const flip=new T.Quaternion().setFromAxisAngle(up,Math.PI)
  function aim(bone:T.Object3D,parent:T.Quaternion,weight:number){
    z.crossVectors(x,y)
    relative.copy(parent).invert()
    orientation.setFromRotationMatrix(basis.makeBasis(x,y,z))
    bone.quaternion.slerp(relative.multiply(orientation),weight)
  }
  return (g:Gait,weight:number,center:T.Vector3,hips:T.Quaternion,height:number)=>{
    const {phase,swing,travel,lift}=step(g,side>0?0:.5)
    // The heel lifts first. The terminal toe plate stays flat until take-off.
    const rise=smoothstep(phase,g.support*.39,g.support+.08)*(1-smoothstep(swing,.2,.76))*Math.min(1,g.span*2)
    const turn=side*.065+g.side*.28
    const pitch=.536+rise*(.57+.87*g.pace)-lift*.21
    ankle.setFromAxisAngle(up,turn).multiply(tilt.setFromAxisAngle(right,Math.PI/2+pitch))
    const clearance=lift*(.121+.225*g.pace)
    const curl=Math.min(clearance/.115,rise*smoothstep(swing,0,.31)*1.04)
    toe.setFromAxisAngle(up,turn).multiply(tilt.setFromAxisAngle(right,Math.PI/2+curl)).multiply(flip)
    goal.set(side*(.162-.045*g.pace)+travel*g.side*avatar.scale.y/avatar.scale.x,
      .055-height+clearance,.035+travel*g.forward)
    goal.sub(y.copy(ball.position).applyQuaternion(ankle))
    hip.copy(thigh.position).applyQuaternion(hips).add(center)
    axis.subVectors(goal,hip)
    const span=clamp(axis.length(),.1,upper+lower-.001)
    axis.normalize()
    // The knee bends forward, including while an archer backs away.
    x.set(-axis.y,axis.x,0).normalize()
    const cosine=clamp((upper*upper+span*span-lower*lower)/(2*upper*span),-1,1)
    y.crossVectors(axis,x).multiplyScalar(Math.sqrt(1-cosine*cosine)).addScaledVector(axis,cosine)
    aim(thigh,hips,weight)
    y.multiplyScalar(-upper).addScaledVector(axis,span).normalize()
    aim(calf,orientation,weight)
    foot.quaternion.slerp(relative.copy(orientation).invert().multiply(ankle),weight)
    ball.quaternion.slerp(relative.copy(ankle).invert().multiply(toe),weight)
  }
}

export function footwork(avatar:T.Object3D){
  const hips=avatar.getObjectByName('pelvis')!,spine=avatar.getObjectByName('spine_01')!
  const left=leg(avatar,1),rightLeg=leg(avatar,-1)
  const facing=new T.Quaternion(),rotation=new T.Quaternion(),center=new T.Vector3()
  const y=new T.Vector3(),inverse=new T.Quaternion()
  // AnimationMixer may skip unchanged properties (paused clip, hit stop or
  // scrubbing). Restore the authored pose before applying another correction.
  const saved=['pelvis','spine_01','thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r','ball_l','ball_r']
    .map(name=>({joint:avatar.getObjectByName(name)!,q:new T.Quaternion()}))
  const [,,leftThigh,rightThigh,leftCalf,rightCalf,leftFoot,rightFoot]=saved.map(item=>item.joint)
  function brace(knee:number,twist:number){
    // Turn the pelvis into the cut. Counter-rotate the femurs, then flex
    // both knees while keeping the soles parallel to the authored pose.
    rotation.setFromAxisAngle(y.copy(up).applyQuaternion(inverse.copy(facing).invert()),twist)
    hips.quaternion.multiply(rotation)
    rotation.invert()
    leftThigh.quaternion.premultiply(rotation)
    rightThigh.quaternion.premultiply(rotation)
    leftThigh.rotateX(-knee);rightThigh.rotateX(-knee*.82)
    leftCalf.rotateX(2*knee);rightCalf.rotateX(1.64*knee)
    leftFoot.rotateX(-knee);rightFoot.rotateX(-knee*.82)
    facing.multiplyQuaternions(hips.parent!.quaternion,hips.quaternion)
  }
  let sampled=false
  function restore(){
    if(sampled)for(const {joint,q} of saved)joint.quaternion.copy(q)
  }
  function adjust(f:Frame,g:Gait,weight:number,height:number,response?:Reaction,hammer?:HammerBeat,stance?:ClashPose){
    for(const {joint,q} of saved)q.copy(joint.quaternion)
    sampled=true
    const base=hips.parent!.quaternion
    facing.multiplyQuaternions(base,hips.quaternion)
    if(f.pose==='guard'||f.pose==='idle'||f.pose==='run'){
      // Let the leading shoulder turn into guard while the lower body catches
      // up. Counter-rotate at the lumbar joint to keep the weapon facing true.
      const amount=g.turn*(f.pose==='guard'?.91:.67)
      rotation.setFromAxisAngle(y.copy(up).applyQuaternion(inverse.copy(facing).invert()),-amount)
      hips.quaternion.multiply(rotation)
      spine.quaternion.premultiply(rotation.invert())
      facing.multiplyQuaternions(base,hips.quaternion)
    }
    if(stance){
      const w=stance.weight
      brace(stance.knee*w,stance.twist*w)
      spine.rotateX(stance.pitch*w)
      spine.rotateY(stance.twist*w*.52)
      spine.rotateZ(stance.roll*w)
    }else if(f.pose==='swing'&&!f.hit){
      const hit=f.contactAt??impactSeconds[f.combo]
      const load=Math.sin(Math.PI*smoothstep(f.age,0,hit))
      const release=Math.sin(Math.PI*smoothstep(f.age,hit,f.duration))
      const heavy=f.combo===2
      const side=f.combo===0?-1:1
      const turn=side*(load*(heavy?.124:.095)-release*(heavy?.077:.059))
      brace((heavy?.177:.092)*load+(heavy?.23:.064)*release,turn)
      spine.rotateX((heavy?-.115:.048)*load+(heavy?.16:.058)*release)
      spine.rotateY(turn*.54)
      spine.rotateZ(side*(.059*load-(heavy?.124:.057)*release))
    }
    if(hammer&&(hammer.lift||hammer.slam||hammer.brace)){
      brace(.19*hammer.brace,-.16*hammer.lift+.118*hammer.slam)
      spine.rotateX(-.199*hammer.lift+.196*hammer.slam)
      spine.rotateZ(.071*hammer.lift-.114*hammer.slam)
    }
    if(response&&(response.forward||response.side||response.bend)){
      brace(response.bend,.085*response.side)
      spine.rotateX(.18*response.forward+.063*response.fall+.982*response.broken)
      spine.rotateZ(-.22*response.side-.195*response.broken)
    }
    if(weight>0){
      center.copy(hips.position).applyQuaternion(base)
      left(g,weight,center,facing,height)
      rightLeg(g,weight,center,facing,height)
    }
  }
  function hipHeight(){return center.copy(hips.position).applyQuaternion(hips.parent!.quaternion).y}
  return {restore,adjust,hipHeight}
}

// Cross-fading two bent legs interpolates rotations, not floor contacts.
// Check both ends of the heel and toe soles in their respective joint spaces.
export function soleHeight(toe:T.Object3D){
  toe.updateWorldMatrix(true,false)
  const tip=toe.matrixWorld.elements,heel=toe.parent!.matrixWorld.elements
  return Math.min(
    heel[13]-.003*heel[5]+.157*heel[9]-.044*Math.abs(heel[1]),
    heel[13]+.195*heel[5]+.039*heel[9]-.079*Math.abs(heel[1]),
    tip[13]+.115*tip[5]-.05*tip[9]-.029*Math.abs(tip[1]),
    tip[13]+.129*tip[5]+.01*tip[9]-.017*Math.abs(tip[1]),
    tip[13]-.011*tip[5]-.05*tip[9]-.077*Math.abs(tip[1]))
}

// During a roll the supports move from the helmet fins to the backplate
// and then the hip guards. Probe their outer corners in joint space.
export function rollContacts(avatar:T.Object3D){
  const head=avatar.getObjectByName('Head')!,back=avatar.getObjectByName('spine_03')!
  const hips=avatar.getObjectByName('pelvis')!
  return ()=>{
    head.updateWorldMatrix(true,false)
    const h=head.matrixWorld.elements,b=back.matrixWorld.elements,p=hips.matrixWorld.elements
    return Math.min(
      h[13]+.39*h[5]-.179*h[9]-.262*Math.abs(h[1]),
      h[13]+.108*h[5]-.177*h[9],
      h[13]-.011*h[5]-.166*h[9],
      b[13]-.266*b[5]-.15*b[9],
      p[13]-.258*p[5]+.028*p[9]-.185*Math.abs(p[1]))
  }
}
