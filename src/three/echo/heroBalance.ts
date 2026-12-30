import * as T from 'three'
import {HZ,impactSeconds,type Frame} from './combat'
import type {MocapClip} from './mocapMotion'
import {strikeCapture} from './strikeCapture'

const {clamp,smoothstep}=T.MathUtils
const up=new T.Vector3(0,1,0)
const mass={sword:.84,twins:.56,greatsword:1.14,spear:1,staff:.68}
const peak=(t:number,at:number)=>smoothstep(t,0,at)*(1-smoothstep(t,at,1))

// Preserve the mixer and gait solver's ankle positions, orientations and
// preferred knee planes as the weight shifts across the stance. Work in the
// unscaled rig frame so the same correction works for echoes and the viewer.
function plantedLeg(avatar:T.Object3D,side:string){
  const thigh=avatar.getObjectByName('thigh_'+side)!
  const calf=avatar.getObjectByName('calf_'+side)!
  const foot=avatar.getObjectByName('foot_'+side)!
  const a=calf.position.length(),b=foot.position.length()
  const upper=new T.Quaternion(),lower=new T.Quaternion(),ankle=new T.Quaternion()
  const inv=new T.Quaternion(),turn=new T.Quaternion()
  const u=new T.Vector3(),v=new T.Vector3(),end=new T.Vector3()
  const axis=new T.Vector3(),pole=new T.Vector3(),aim=new T.Vector3()
  function sample(facing:T.Quaternion){
    upper.multiplyQuaternions(facing,thigh.quaternion).normalize()
    lower.multiplyQuaternions(upper,calf.quaternion).normalize()
    ankle.multiplyQuaternions(lower,foot.quaternion)
    u.copy(calf.position).applyQuaternion(upper).normalize()
    v.copy(foot.position).applyQuaternion(lower).normalize()
    end.copy(thigh.position).applyQuaternion(facing).addScaledVector(u,a).addScaledVector(v,b)
    axis.copy(u).multiplyScalar(a).addScaledVector(v,b).normalize()
    pole.copy(u).addScaledVector(axis,-u.dot(axis))
    // Preserve the source knee plane even when the clip twists the thigh.
    // At full extension take the lateral axis as a fallback.
    if(pole.lengthSq()<1e-8)pole.crossVectors(u,aim.set(1,0,0).applyQuaternion(upper))
    pole.normalize()
    return end.z
  }
  function drop(facing:T.Quaternion,shift:T.Vector3){
    axis.copy(thigh.position).applyQuaternion(facing).add(shift)
    axis.subVectors(end,axis)
    const range=(a+b)**2-axis.x**2-axis.z**2
    return range<0?Infinity:Math.max(0,-axis.y-Math.sqrt(range))
  }
  function solve(facing:T.Quaternion,lowerBy:number){
    axis.y+=lowerBy
    const d=axis.length()
    axis.normalize()
    pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    const cos=clamp((a*a+d*d-b*b)/(2*a*d),-1,1)
    aim.copy(axis).multiplyScalar(cos).addScaledVector(pole,Math.sqrt(1-cos*cos))
    upper.premultiply(turn.setFromUnitVectors(u,aim))
    aim.multiplyScalar(-a).addScaledVector(axis,d).normalize()
    lower.premultiply(turn.setFromUnitVectors(v,aim))
    thigh.quaternion.copy(inv.copy(facing).invert()).multiply(upper)
    calf.quaternion.copy(inv.copy(upper).invert()).multiply(lower)
    foot.quaternion.copy(inv.copy(lower).invert()).multiply(ankle)
  }
  return {sample,drop,solve}
}

export function strikeBalance(avatar:T.Object3D,strike?:MocapClip,openGame=false){
  const capture=strike&&strikeCapture(avatar,strike)
  const pelvis=avatar.getObjectByName('pelvis')!
  const left=plantedLeg(avatar,'l'),right=plantedLeg(avatar,'r')
  const facing=new T.Quaternion(),rotated=new T.Quaternion(),base=new T.Quaternion()
  const desired=new T.Vector3(),shift=new T.Vector3(),origin=new T.Vector3()
  const motion={pitch:0,yaw:0,roll:0}
  let moved=false
  function clearance(yaw:number,weight:number,layer:typeof capture){
    shift.copy(desired).multiplyScalar(weight)
    rotated.setFromAxisAngle(up,yaw*weight).multiply(facing)
    layer?.pivot(rotated,weight)
    return Math.max(left.drop(rotated,shift),right.drop(rotated,shift))
  }
  function restore(){
    if(moved)pelvis.position.copy(origin)
    moved=false
  }
  function apply(f:Frame){
    if(f.pose!=='swing'||f.hit)return
    const contact=f.contactAt??impactSeconds[f.combo]
    const hold=f.art==='charge',release=f.art==='smash'
    // Stop the extra layer on both sides of the actual contact sample. A
    // held smash starts at the same load as the last frame of its charge.
    // Keep the three-tick technique cancel window on its authored pose.
    const before=contact-1/HZ,after=contact+3/HZ
    const held=smoothstep(f.held??0,0,1)
    const wind=before>0?clamp(f.age/before,0,1):1
    const tail=f.duration>after?clamp((f.age-after)/(f.duration-after),0,1):0
    const draw=hold?held:release?held*(1-smoothstep(wind,.08,1)):
      peak(wind,.43)*Math.min(1,before*HZ/8)
    const step=hold?0:peak(tail,.27),recover=hold?0:peak((tail-.4)/.6,.55)
    // Only one capture may drive the spine. Retain CMU for charged sweeps.
    const imported=openGame&&f.weapon&&(!f.art||f.art==='quick')
    const layer=!imported&&capture?.sample(f,wind,tail,(tail>0?f.duration-after:before)*HZ)?capture:undefined
    if(!draw&&!step&&!recover&&!layer)return
    const scale=mass[f.weapon??'sword']*(hold||release?1.13:1)*
      (tail>0?Math.min(1,(f.duration-after)*HZ/12):1)
    const side=f.combo===1?1:-1
    base.copy(pelvis.parent!.quaternion).normalize()
    facing.multiplyQuaternions(base,pelvis.quaternion).normalize()
    // Bias the transfer towards the actual leading foot, blending through
    // neutral when the stance is square instead of snapping sides.
    const lead=clamp((left.sample(facing)-right.sample(facing))/.28,-1,1)
    const transfer=step-.78*draw-.16*recover
    desired.set(lead*.022*transfer+side*.009*(draw-step),
      -.027*draw-.022*step-.006*recover,.047*transfer).multiplyScalar(scale)
    layer?.load(desired)
    const yaw=-side*.068*transfer*scale
    // An extended stride can run out of reach. Reduce the whole correction
    // together instead of stretching the knee or translating a planted shoe.
    const limit=f.weapon ? .008 : .025
    let weight=1,lowerBy=clearance(yaw,weight,layer)
    if(lowerBy>limit&&f.weapon){
      // Near full extension the reverse cut can alternate between a full
      // and a half shift. Locate the reachable limit to within 1/64 instead.
      let lo=0,hi=1
      for(let i=0;i<6;i++){
        const mid=(lo+hi)*.5
        if(clearance(yaw,mid,layer)>limit)hi=mid
        else lo=mid
      }
      if(!lo)return
      weight=lo
      lowerBy=clearance(yaw,weight,layer)
    }else{
      while(lowerBy>limit&&weight>.125){
        weight*=.5
        lowerBy=clearance(yaw,weight,layer)
      }
    }
    if(lowerBy>limit)return
    shift.y-=lowerBy
    origin.copy(pelvis.position);moved=true
    base.invert()
    pelvis.position.add(shift.applyQuaternion(base))
    pelvis.quaternion.multiplyQuaternions(base,rotated)
    left.solve(rotated,lowerBy);right.solve(rotated,lowerBy)
    layer?.upper(rotated)
    // Hips lead the shoulders into the swing. Let the sternum continue
    // briefly after the hips have started braking, then return to rest.
    const shoulder=hold?held:release?held*(1-smoothstep(wind,.18,1)):
      peak(wind,.60)*Math.min(1,before*HZ/8)
    const follow=hold?0:peak(tail,.39)
    motion.pitch=scale*weight*(-.061*shoulder+.078*follow-.032*recover)
    motion.yaw=scale*weight*side*(.098*shoulder-.108*follow+.038*recover)
    motion.roll=scale*weight*(.044*side*(follow-shoulder)-.036*lead*transfer)
    return motion
  }
  return {apply,restore}
}
