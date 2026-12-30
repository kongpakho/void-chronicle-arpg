import * as T from 'three'
import {hero} from './keyframes.mjs'

// World-space support during the sword phrase. Blender supplies the transfer
// windows. The live root includes lunges, contact pushback and steering.
export function footwork(avatar,toes,steps,heavy=false){
  const feet=toes.map((toe,i)=>({
    toe,previous:new T.Vector3(),anchor:new T.Vector3(),
    start:new T.Vector3(),local:new T.Vector3(),mark:null,
    thigh:toe.parent.parent.parent.position
  }))
  const offset=new T.Vector3()
  const belt=new T.Quaternion(),base=new T.Vector3(),facing=new T.Quaternion(),center=new T.Vector3()
  const hips=avatar.getObjectByName('pelvis')
  let last=-1,valid=false,age=0,current=null
  function remember(){
    for(const f of feet)f.toe.getWorldPosition(f.previous)
    valid=true
  }
  function place(clip,tick,reset,center,facing,height,plan=steps,air=0){
    const t=tick+(clip===hero.return?18:clip===hero.finish?39:0)
    const enter=plan!==current||last<0||t<last-.001||t-last>3
    current=plan
    last=t
    age=0
    for(const [i,f] of feet.entries()){
      const sign=i?-1:1
      const p=f.local
      if(reset||!valid){
        avatar.localToWorld(f.previous.set((heavy?.34:.21)*sign,0,i?-.18:.3))
      }
      if(enter||reset){
        f.anchor.copy(f.previous)
        f.mark=null
      }
      const mark=plan[i].find(r=>t>=r[0]&&t<=r[1])
      f.lift=0
      if(mark){
        if(mark!==f.mark)f.start.copy(f.anchor)
        const [a,b,x,z,lift]=mark
        const u=(t-a)/(b-a)
        avatar.localToWorld(p.set(x*.01,0,z*.01))
        f.anchor.lerpVectors(f.start,p,u*u*(3-2*u))
        f.lift=.01*lift*Math.sin(Math.PI*u)**2
      }
      f.mark=mark
      // While both feet are free, carry them with the body and establish
      // a new world anchor before the first grounded frame.
      if(air>.001){
        const side=heavy?.34:.23
        avatar.localToWorld(p.set(side*sign,0,i?-.26:.39))
        f.anchor.lerp(p,T.MathUtils.smoothstep(air,0,.14))
        f.lift+=air*(i?.84:1.05)
      }
      avatar.worldToLocal(p.copy(f.anchor))
      // Release on a forced pivot or displacement beyond a leg's reach.
      if(p.x*sign<-.09||Math.abs(p.x)>.63||Math.abs(p.z)>.96){
        p.set((heavy?.34:.2)*sign,0,i?-.08:.31)
        avatar.localToWorld(f.anchor.copy(p))
      }
      f.x=p.x;f.z=p.z
      f.turn=sign*(heavy?.36:p.z>center.z?.09:.32)
      const back=T.MathUtils.smoothstep(center.z-p.z,0,.56)
      f.pitch=.536+back*.66+f.lift*.92
      // A loaded leg must still reach its fixed toe. Flex the pelvis
      // rather than dragging the foot to match an overextended knee.
      if(air>.02)continue
      offset.copy(f.thigh).applyQuaternion(facing).add(center)
      const heel=.159*Math.cos(f.pitch)
      const dx=p.x-heel*Math.sin(f.turn)-offset.x
      const goalZ=p.z-heel*Math.cos(f.turn)
      // The first lunge can carry the capsule farther than one leg can
      // reach. Let the torso lead while the pelvis trails the capsule.
      const reach=Math.sqrt(Math.max(.14,.875**2-dx*dx-.45**2))
      const lag=T.MathUtils.clamp(offset.z-goalZ-reach,0,.23)
      center.z-=lag
      const dz=goalZ-offset.z+lag
      const rise=.05+f.lift+.159*Math.sin(f.pitch)
      const ceiling=rise+Math.sqrt(Math.max(.10,.875**2-dx*dx-dz*dz))
      center.y-=T.MathUtils.clamp(offset.y+height-ceiling,0,.18)
    }
    belt.copy(hips.quaternion)
    base.copy(center);base.y+=height
  }
  // On a tap the next controller frame is already idle. Gather the feet
  // one at a time instead of snapping the entire lower body to that pose.
  function release(f,dt,reset){
    if(last<0)return false
    if(reset||f.warp||!['idle','run'].includes(f.pose)){last=-1;return false}
    if(heavy){last=-1;return false}
    age+=dt*60
    if(age>=(f.pose==='run'?6:13)){last=-1;return false}
    return true
  }
  function settle(legs,running){
    const parent=hips.parent.quaternion
    const height=(avatar.position.y+avatar.parent.position.y/avatar.parent.scale.y)/avatar.scale.y
    const u=age/(running?6:13)
    const mix=T.MathUtils.smoothstep(u,0,1)
    for(const f of feet)avatar.worldToLocal(f.toe.getWorldPosition(f.local))
    center.copy(hips.position).applyQuaternion(parent)
    center.y+=height
    center.lerp(base,1-mix)
    center.y-=height
    hips.position.copy(center).applyQuaternion(facing.copy(parent).invert())
    hips.quaternion.slerp(belt,1-mix)
    facing.multiplyQuaternions(parent,hips.quaternion)
    for(const [i,f] of feet.entries()){
      const first=current===steps?(last<18?0:1):(feet[0].z>feet[1].z?0:1)
      const phase=running?u:T.MathUtils.clamp(u*2-(i===first?0:1),0,1)
      const target=f.local
      const origin=avatar.worldToLocal(offset.copy(f.anchor))
      const lift=Math.min(.10,.28*Math.hypot(target.x-origin.x,target.z-origin.z))
      target.lerp(origin,1-T.MathUtils.smoothstep(phase,0,1))
      f.x=target.x;f.z=target.z;f.curl=0
      f.lift=lift*Math.sin(Math.PI*phase)**2
      legs[i].solve(f,1-T.MathUtils.smoothstep(u,running?0:.75,1),center,facing,height,0,.217)
    }
  }
  return {remember,place,feet,release,settle}
}
