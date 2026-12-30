import * as T from 'three'
import {impactSeconds,type Frame} from './combat'

const {clamp,lerp,smoothstep}=T.MathUtils
const ease=(u:number)=>smoothstep(u,0,1)
// Authored forearm roll at each classic GLB contact, in avatar space.
const classicRoll=[-1.034,1.391,-2.176]

// The lower body still follows the authored clip. Articulated hands drive
// the handle through a separate arc, including a real held pose. Neither
// the preview nor a second replay needs to know when a button was pressed.
export function clashMotion(){
  const stance={sample:0,knee:0,twist:0,pitch:0,roll:0,weight:0,both:0,entering:false,
    handle:new T.Vector3(),elevation:0,heading:0}
  return (f:Frame,contact:number)=>{
    // An equipped v11 longsword can follow the same hand path in classic
    // combat. Its original clip still owns the exact contact sample.
    if(f.pose!=='swing'||!f.art&&(f.weapon!=='sword'||f.hit))return
    const s=stance
    const hit=Math.max(.001,f.contactAt??impactSeconds[f.combo])
    const wind=f.hit?1:clamp(f.age/hit,0,1)
    const tail=f.hit||f.art==='charge'?0:clamp((f.age-hit)/Math.max(.001,f.duration-hit),0,1)
    const lift=ease(clamp(f.held??0,0,1))
    const hold=f.art==='charge',smash=f.art==='smash'
    const overhead=hold||smash
    const sweep=smash&&f.combo===1
    const rush=f.art==='rush',verdict=f.art==='verdict'
    const recover=smoothstep(tail,.21,1)
    const settle=1-recover
    const into=hold?0:ease(wind)
    const after=smoothstep(tail,0,.36)
    const enter=smoothstep(f.age,0,hold?.106:Math.min(hit*.8,.071))
    s.entering=hold||wind<1
    const release=smash?Math.max(enter,smoothstep(f.held??0,0,.25)):enter
    s.weight=(f.hit?1:release)*(1-smoothstep(tail,.59,1))
    s.both=0
    if(overhead){
      // Lower the hips as the sword rises. A full charge and the first
      // frame of a heavy release use exactly the same sample and grip.
      const drive=into**1.6
      const follow=after*settle
      const loaded=.186+.103*lift
      s.sample=hold?loaded:lerp(sweep?.373:loaded,contact,drive)+tail*(sweep?.45:.292)
      s.knee=(.089+.257*lift)*(1-drive)+(.283+.124*follow)*drive*settle
      s.pitch=lerp(.031-.133*lift,sweep?.082:.172,drive)*settle
      s.twist=lerp(-.12+.19*lift,sweep?-.239:.038,drive)*settle
      s.roll=(sweep?.114:-.045)*drive*settle
      s.handle.set(lerp(-.22+.215*lift,sweep?-.22:.008,drive),
        lerp(1.16+.607*lift,sweep?.931:.723,drive)-.096*follow+.265*recover,
        lerp(.34-.135*lift,.85,drive)-.158*after)
      s.elevation=lerp(.32+1.608*lift,sweep?.012:-.172,drive)-(sweep?.066:.275)*follow
      s.heading=lerp(-.494+.502*lift,sweep?.136:0,drive)
        +(sweep?1.52*Math.sin(Math.PI*into)-1.74*after:.132*follow)
      s.both=sweep?1-smoothstep(wind,.14,.84):1
    }else if(rush){
      // The point leads from a tucked elbow to a fully extended thrust.
      const thrust=smoothstep(wind,.175,1)*(1-smoothstep(tail,.14,.84))
      s.sample=.449+.139*into+.249*tail
      s.knee=.185+.148*thrust
      s.twist=.23*thrust;s.pitch=.282*thrust;s.roll=-.116*thrust
      s.handle.set(-.32+.213*thrust,1.074-.112*thrust,.116+.87*thrust)
      s.heading=.156-.092*thrust
      s.elevation=.054-.063*thrust
    }else{
      const third=f.combo===2
      const side=f.combo===0?-1:1
      const travel=(1-into)-after*.84
      const start=third?.254:f.combo===1?.378:.45
      s.sample=lerp(start,contact,wind)+tail*(third?.342:.369)
      s.knee=(.087+(third?.186:.093)*into+.061*after)*settle
      s.twist=side*travel*(verdict?.363:.216)
      s.pitch=(.02+(verdict?.213:.112)*into)*settle
      s.roll=side*travel*(third?.136:.061)
      s.handle.set(side*travel*.345,.97+(third?.524:.085)*(1-into)-.12*after,.846-.544*Math.abs(travel))
      s.elevation=third?lerp(verdict?1.36:1.1,verdict?-.06:-.124,into)-.351*after:
        (.344-.719*f.combo)*(into-.9+after)
      s.heading=side*travel*(verdict?1.29:third?.673:1.53)
      s.both=verdict?1-smoothstep(tail,.06,.43):0
    }
    return s
  }
}
export type ClashPose=NonNullable<ReturnType<ReturnType<typeof clashMotion>>>

// Solve each chain in the avatar's unscaled coordinates. Keep bone lengths
// and authored twist. The elbow pole lies outside the chest, not behind it.
export function arm(avatar:T.Object3D,left:boolean){
  const side=left?1:-1,suffix=left?'_l':'_r'
  const shoulder=avatar.getObjectByName('upperarm'+suffix)!
  const elbow=avatar.getObjectByName('lowerarm'+suffix)!
  const hand=avatar.getObjectByName('hand'+suffix)!
  const lengths=[elbow.position.length(),hand.position.length()]
  const joints=[shoulder,elbow,hand].map(joint=>({joint,q:new T.Quaternion()}))
  const origin=new T.Vector3(),joint=new T.Vector3(),target=new T.Vector3()
  const pole=new T.Vector3(),line=new T.Vector3(),before=new T.Vector3(),after=new T.Vector3()
  const parent=new T.Quaternion(),rotation=new T.Quaternion(),grip=new T.Quaternion()
  const tilt=new T.Euler(0,0,0,'YXZ')
  const wrist=new T.Vector3(),oldGrip=new T.Quaternion(),oldPole=new T.Vector3()
  const start=new T.Vector3(),startGrip=new T.Quaternion(),startElbow=new T.Vector3()
  const swing=new T.Quaternion(),turn=new T.Quaternion(),zAxis=new T.Vector3(0,0,1)
  const minSpan=Math.sqrt(lengths[0]**2+lengths[1]**2-2*lengths[0]*lengths[1]*Math.cos(.68))
  let adjusted=false,captured=false,lastTwist=0
  function capture(enabled:boolean){
    captured=enabled
    lastTwist=0
    if(!enabled)return
    avatar.worldToLocal(hand.getWorldPosition(start))
    avatar.worldToLocal(elbow.getWorldPosition(startElbow))
    startGrip.identity()
    for(let node:T.Object3D|null=hand;node&&node!==avatar;node=node.parent)startGrip.premultiply(node.quaternion)
    startGrip.normalize()
  }
  function restore(){
    if(adjusted)for(const {joint,q} of joints)joint.quaternion.copy(q)
    adjusted=false
  }
  function aim(bone:T.Object3D,offset:T.Vector3,from:T.Vector3,to:T.Vector3){
    rotation.multiplyQuaternions(parent,bone.quaternion)
    before.copy(offset).applyQuaternion(rotation).normalize()
    after.subVectors(to,from).normalize()
    rotation.setFromUnitVectors(before,after).multiply(parent).multiply(bone.quaternion)
    rotation.premultiply(parent.invert())
    bone.quaternion.copy(rotation).normalize()
    parent.invert().multiply(bone.quaternion).normalize()
  }
  function solve(s:ClashPose,handle:T.Vector3,offset:T.Vector3,weight:number,longsword=false,clipRoll?:number){
    if(weight<=0&&(!s.entering||!captured))return
    for(const {joint,q} of joints)q.copy(joint.quaternion)
    adjusted=true
    parent.identity()
    for(let node=shoulder.parent;node&&node!==avatar;node=node.parent)parent.premultiply(node.quaternion)
    parent.normalize()
    avatar.worldToLocal(shoulder.getWorldPosition(origin))
    grip.setFromEuler(tilt.set(-s.elevation,s.heading,clipRoll??side*1.25))
    target.copy(handle).sub(before.copy(offset).applyQuaternion(grip))
    // Classic B/C lean far forward. Follow the animated wrist so that
    // the hilt stays in front of the helmet while the blade rotates.
    if(clipRoll!==undefined)avatar.worldToLocal(hand.getWorldPosition(target))
    if(weight>=1)lastTwist=0
    if(weight<1){
      // Blend Cartesian endpoints, not three separate joint angles.
      // During an interrupted cut this keeps the point on a short arc.
      if(s.entering&&captured){
        wrist.copy(start);oldGrip.copy(startGrip);oldPole.copy(startElbow)
      }else{
        avatar.worldToLocal(hand.getWorldPosition(wrist))
        oldGrip.copy(parent).multiply(shoulder.quaternion).multiply(elbow.quaternion).multiply(hand.quaternion)
        avatar.worldToLocal(elbow.getWorldPosition(oldPole))
      }
      if(longsword){
        // Blend the blade axis separately from wrist pronation. Slerping
        // the whole grip can switch arcs when the opposing cut crosses π.
        before.copy(zAxis).applyQuaternion(oldGrip)
        after.copy(zAxis).applyQuaternion(grip)
        swing.setFromUnitVectors(before,after)
        turn.multiplyQuaternions(swing,oldGrip).invert().multiply(grip)
        const roll=2*Math.atan2(turn.z,turn.w)
        // Unwrap on the same branch until the current blend has finished.
        const twist=roll+Math.round((lastTwist-roll)/(2*Math.PI))*2*Math.PI
        lastTwist=twist
        grip.identity().slerp(swing,weight).multiply(oldGrip)
          .multiply(turn.setFromAxisAngle(zAxis,weight*twist))
      }else grip.slerp(oldGrip,1-weight)
      target.lerp(wrist,1-weight)
      oldPole.sub(origin)
    }
    line.subVectors(target,origin)
    const [a,b]=lengths
    const distance=clamp(line.length(),longsword?minSpan:Math.abs(a-b)+.009,a+b-.001)
    line.normalize()
    target.copy(origin).addScaledVector(line,distance)
    const along=(a*a-b*b+distance*distance)/(2*distance)
    pole.set(side*.87,-.64,-.372).projectOnPlane(line).normalize()
    if(weight<1)pole.lerp(oldPole.projectOnPlane(line).normalize(),1-weight).normalize()
    joint.copy(origin).addScaledVector(line,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
    aim(shoulder,elbow.position,origin,joint)
    aim(elbow,hand.position,joint,target)
    hand.quaternion.copy(grip.premultiply(parent.invert())).normalize()
  }
  return {solve,restore,capture}
}

export function clashHands(avatar:T.Object3D,weapon:T.Group){
  const right=arm(avatar,false),left=arm(avatar,true)
  const pommel=new T.Vector3()
  let art:Frame['art'],age=-1,combo=-1,longsword=false,classic=false
  return {
    restore(f:Frame,reset:boolean){
      const next=f.pose==='swing'?f.art??(f.weapon==='sword'?'quick':undefined):undefined
      longsword=f.weapon==='sword'&&(next==='quick'||f.pose==='idle'||f.pose==='run')
      classic=longsword&&next==='quick'&&!f.art
      if(next&&(reset||next!==art||f.combo!==combo||f.age<age)){
        right.capture(!reset);left.capture(!reset)
      }
      art=next;age=f.age;combo=f.combo
      right.restore();left.restore()
    },
    drive(s:ClashPose){
      right.solve(s,s.handle,weapon.position,s.weight,longsword,classic?classicRoll[combo]:undefined)
      if(!s.both)return
      // Follow the real handle after the right elbow's reach is clamped.
      avatar.worldToLocal(weapon.localToWorld(pommel.set(0,-.184,0)))
      left.solve(s,pommel,weapon.position,s.weight*s.both)
    }
  }
}
