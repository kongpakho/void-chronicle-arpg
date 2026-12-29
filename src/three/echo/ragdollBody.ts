import * as T from 'three'
import type {Segment} from './ragdollTypes.ts'

const up=new T.Vector3(0,1,0)
const radians=T.MathUtils.degToRad
const midpoint=(a:T.Vector3,b:T.Vector3)=>a.clone().lerp(b,.5)

// Sample the current animation once, before physics owns the pose. In the
// supplied 1.82 m knight GLB the local +Y of each limb follows that bone;
// +X is the fallback flexion axis for a nearly straight limb on either side.
export function ragdollBody(avatar:T.Object3D):Segment[]{
  avatar.updateWorldMatrix(true,true)
  const bones=new Map<string,T.Object3D>()
  avatar.traverse(o=>{
    if((o as T.Bone).isBone&&!bones.has(o.name))bones.set(o.name,o)
  })
  function bone(name:string){
    const b=bones.get(name)
    if(!b)throw new Error('缺少人形骨骼 '+name)
    return b
  }
  const at=(name:string,y=0,z=0)=>new T.Vector3(0,y,z).applyMatrix4(bone(name).matrixWorld)
  const model=new T.Matrix3().setFromMatrix4(bone('pelvis').matrixWorld)
  const volume=Math.abs(model.determinant())
  if(!(volume>1e-9&&Number.isFinite(volume)))throw new Error('人形骨架比例無效')
  const inverse=model.invert()
  const parts:Segment[]=[]

  // Segment origins remain the live joint centres, even where the collider
  // is crosswise (hips and chest). Masses sum to 80 kg at unit scale. Area
  // perpendicular to the capsule scales as volume / longitudinal scale.
  function add(name:string,parent:string|null,start:T.Vector3,end:T.Vector3,
    radius:number,mass:number,cone:number,cap=1){
    const direction=end.clone().sub(start)
    const length=direction.length()
    if(!(length>1e-6&&Number.isFinite(length)))throw new Error('骨段長度無效 '+name)
    direction.divideScalar(length)
    const scale=1/direction.clone().applyMatrix3(inverse).length()
    const r=radius*Math.sqrt(volume/scale)
    const part:Segment={
      name,bone:bone(name),parent,center:midpoint(start,end),
      rotation:new T.Quaternion().setFromUnitVectors(up,direction),
      radius:r,halfHeight:Math.max(.01*scale,.5*length-cap*r),mass:mass*volume,
      anchor:at(name),limits:[-radians(cone),radians(cone)]
    }
    parts.push(part)
    return part
  }
  function hinge(part:Segment,proximal:T.Vector3,distal:T.Vector3,maximum:number){
    const before=part.anchor.clone().sub(proximal).normalize()
    const after=distal.clone().sub(part.anchor).normalize()
    const axis=new T.Vector3().crossVectors(before,after)
    const bend=Math.atan2(axis.length(),before.dot(after))
    if(axis.lengthSq()<.0004){
      axis.set(1,0,0).transformDirection(bone(part.parent!).matrixWorld)
      // An actor can be stretched across X. Remove any skew along the limb.
      axis.addScaledVector(before,-axis.dot(before))
    }
    part.axis=axis.normalize()
    // Signed limits are relative to capture. A bent knee can straighten,
    // and even a fully crouched landing starts inside the admissible range.
    part.limits=[-bend,Math.max(0,radians(maximum)-bend)]
  }
  const pelvis='pelvis',abdomen='spine_01',chest='spine_03'
  const left=at('thigh_l'),right=at('thigh_r')
  add(pelvis,null,right,left,.103,11,0,.53)
  add(abdomen,pelvis,at(abdomen),at(chest),.113,9,22,.86)
  const thorax=midpoint(at(chest),at('neck_01'))
  const across=at('upperarm_l').sub(at('upperarm_r')).multiplyScalar(.48)
  add(chest,abdomen,thorax.clone().sub(across),thorax.clone().add(across),.132,19,24)
  add('Head',chest,at('Head',-.02,.012),at('Head',.21,.012),.096,6,43)

  for(const side of ['_l','_r']){
    const arm='upperarm'+side,forearm='lowerarm'+side,hand='hand'+side
    const shoulder=at(arm),elbow=at(forearm),wrist=at(hand)
    add(arm,chest,shoulder,elbow,.074,2.5,70,.86)
    hinge(add(forearm,arm,elbow,wrist,.059,1.5,0,.86),shoulder,wrist,147)
    // End at the gripping fingers. Tracking fingertips would change the
    // collider size when a hand closes around a hilt.
    add(hand,forearm,wrist,wrist.clone().lerp(at('middle_01'+side),1.44),.055,.6,34)
  }
  for(const side of ['_l','_r']){
    const thigh='thigh'+side,calf='calf'+side,foot='foot'+side
    const hip=at(thigh),knee=at(calf),ankle=at(foot)
    add(thigh,pelvis,hip,knee,.091,8,54,.9)
    hinge(add(calf,thigh,knee,ankle,.065,3.7,0,.87),hip,ankle,139)
    // Foot -> ball slopes below the ankle. Project heel and toe through
    // the live foot transform so the sole, not the ankle, touches the floor.
    const heel=at(foot,-.03,.055)
    const toe=at('ball'+side).add(at(foot,.049,-.064).sub(ankle))
    add(foot,calf,heel,toe,.049,1.2,28)
  }
  return parts
}
