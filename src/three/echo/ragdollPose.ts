import * as T from 'three'
import type {BodyRead,Segment} from './ragdollTypes.ts'

// A rotated bone below the king's non-uniformly scaled avatar may have a
// sheared world basis. Preserve its long axis (+Y) and recover twist with
// the transformed surface normal (+Z), without putting shear into a joint.
function basisReader(){
  const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),basis=new T.Matrix4()
  return (m:T.Matrix4,out:T.Quaternion)=>{
    y.setFromMatrixColumn(m,1).normalize()
    z.setFromMatrixColumn(m,2)
    x.crossVectors(y,z).normalize()
    z.crossVectors(x,y)
    out.setFromRotationMatrix(basis.makeBasis(x,y,z)).normalize()
  }
}

function driver(s:Segment){
  return {
    name:s.name,center:s.center.clone(),delta:new T.Quaternion(),position:new T.Vector3(),
    valid:false,
  }
}
type Driver=ReturnType<typeof driver>

export function ragdollPose(avatar:T.Object3D,segments:Segment[]){
  avatar.updateWorldMatrix(true,true)
  const bodies=new Map(segments.map(s=>[s.bone,driver(s)]))
  const owners=new Map<T.Object3D,Driver>()
  // Keep the unmapped spine, neck and clavicles rigidly attached to their
  // actual parent. Their offsets place the shoulder and head hinges. Finger
  // and toe animation also has to stop when the body has settled.
  const path=new Set<T.Object3D>()
  for(const s of segments){
    let node:T.Object3D|null=s.bone
    while(node&&node!==avatar&&!path.has(node)){
      path.add(node)
      node=node.parent
      if(node&&bodies.has(node))break
    }
  }
  function capture(bone:T.Object3D,parent:Driver|undefined,body:Driver){
    const start=bone.matrixWorld.clone()
    const span=new T.Vector3().setFromMatrixPosition(start)
    const from=parent?new T.Vector3().setFromMatrixPosition(bone.parent!.matrixWorld):body.center
    span.sub(from)
    return {
      bone,body,parent,start,span,linked:path.has(bone),
      gripPosition:bone.position.clone(),gripRotation:bone.quaternion.clone(),
      position:new T.Vector3(),rotation:new T.Quaternion(),
    }
  }
  const joints:ReturnType<typeof capture>[]=[]
  avatar.traverse(bone=>{
    const parent=bone.parent?owners.get(bone.parent):undefined
    const body=bodies.get(bone)??parent
    if(!body||(!path.has(bone)&&!(bone instanceof T.Bone)))return
    owners.set(bone,body)
    joints.push(capture(bone,parent,body))
  })
  const inv=new T.Matrix4(),target=new T.Matrix4(),origin=new T.Vector3()
  const orientation=basisReader()
  let posed=false
  function restore(){
    if(!posed)return
    for(const j of joints){
      j.bone.position.copy(j.position)
      j.bone.quaternion.copy(j.rotation)
    }
    avatar.updateWorldMatrix(true,true)
    posed=false
  }
  function apply(read:BodyRead,weight:number){
    restore()
    if(!(weight>0))return
    let active=false
    for(const d of bodies.values()){
      const pose=read(d.name)
      d.valid=false
      if(!pose)continue
      d.position.copy(pose.position)
      d.delta.copy(pose.rotation)
      const norm=d.delta.lengthSq()
      if(!Number.isFinite(norm+d.position.lengthSq())||norm<1e-12)continue
      d.delta.normalize()
      d.valid=active=true
    }
    if(!active)return
    avatar.updateWorldMatrix(true,true)
    // First solve a complete physical pose parent-first, then blend once
    // locally. Solving with already blended parents over-rotates the hands.
    for(const j of joints){
      const {bone,parent,body}=j
      j.position.copy(bone.position)
      j.rotation.copy(bone.quaternion)
      if(body.valid){
        if(j.linked){
          const parentWorld=bone.parent!.matrixWorld
          inv.copy(parentWorld).invert()
          target.makeRotationFromQuaternion(body.delta).multiply(j.start).premultiply(inv)
          orientation(target,bone.quaternion)
          // Only the pelvis takes a free translation. Child positions are
          // advanced along captured world-length bone segments, not noisy
          // independent body centres, so shoulder and limb seams stay closed.
          if(!parent){
            bone.position.copy(j.span).applyQuaternion(body.delta).add(body.position).applyMatrix4(inv)
          }else if(parent.valid){
            origin.setFromMatrixPosition(parentWorld)
            bone.position.copy(j.span).applyQuaternion(parent.delta).add(origin).applyMatrix4(inv)
          }
        }else{
          bone.position.copy(j.gripPosition)
          bone.quaternion.copy(j.gripRotation)
        }
      }
      bone.updateWorldMatrix(false,false)
    }
    if(weight<1)for(const j of joints){
      j.bone.position.lerp(j.position,1-weight)
      j.bone.quaternion.slerp(j.rotation,1-weight)
    }
    avatar.updateWorldMatrix(true,true)
    posed=true
  }
  return {restore,apply}
}

// The tower shield is parented to the actor, unlike the hand-held weapon.
// Retain its authored offset from the left forearm over a pose substitution.
export function shieldGrip(root:T.Object3D,avatar:T.Object3D,wall:T.Object3D){
  const arm=avatar.getObjectByName('lowerarm_l')!
  const offset=new T.Matrix4(),local=new T.Matrix4()
  const orientation=basisReader()
  function capture(){
    arm.updateWorldMatrix(true,false)
    wall.updateWorldMatrix(true,false)
    offset.copy(arm.matrixWorld).invert().multiply(wall.matrixWorld)
  }
  function apply(){
    arm.updateWorldMatrix(true,false)
    local.copy(root.matrixWorld).invert().multiply(arm.matrixWorld).multiply(offset)
    wall.position.setFromMatrixPosition(local)
    orientation(local,wall.quaternion)
    wall.updateWorldMatrix(false,true)
  }
  return {capture,apply}
}
