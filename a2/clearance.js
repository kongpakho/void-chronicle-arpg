import * as T from 'three'

// A2 plates use a single rigid skin influence. Keep support points in
// bone space once, so ground contact does not need GPU readback.
function supports(avatar){
  const parts=new Map(),point=new T.Vector3(),inverse=new T.Matrix4()
  avatar.traverseVisible(o=>{
    if(!o.isSkinnedMesh)return
    const {position,skinIndex}=o.geometry.attributes
    const indices=o.geometry.index
    let last=-1,points
    for(const i of indices?new Set(indices.array):Array.from({length:position.count},(_,j)=>j)){
      const k=skinIndex.getX(i),bone=o.skeleton.bones[k]
      if(k!==last){
        if(!parts.has(bone))parts.set(bone,[])
        points=parts.get(bone)
        inverse.multiplyMatrices(o.skeleton.boneInverses[k],o.bindMatrix)
        last=k
      }
      point.fromBufferAttribute(position,i).applyMatrix4(inverse)
      points.push(point.x,point.y,point.z)
    }
  })
  return Array.from(parts,([bone,a])=>{
    const p=new Float32Array(a),box=new T.Box3().setFromArray(p)
    const shaft=!['hand_r','lowerarm_r'].includes(bone.name)
    return {bone,p,box,guard:shaft?box.clone().expandByScalar(.035):null,inv:new T.Matrix4()}
  })
}

export function clearance(avatar,weapon,boss){
  let parts
  const center=new T.Vector3(),axis=new T.Vector3(),point=new T.Vector3()
  const parent=new T.Matrix4(),world=new T.Matrix4(),rotation=new T.Quaternion()
  const spheres=[
    ['Head',.19,.08],['neck_01',.13],['spine_03',.205],['spine_02',.176],
    ['spine_01',.17],['pelvis',.176],['upperarm_l',.16],['upperarm_r',.14],
    ['lowerarm_l',.116],['hand_l',.085],['thigh_l',.115],['thigh_r',.115],
    ['calf_l',.135],['calf_r',.135],['foot_l',.09],['foot_r',.09]
  ].map(([name,r,y=0])=>({node:avatar.getObjectByName(name),r:r+.048,y,p:new T.Vector3()}))
  const delta=new T.Vector3(),desired=new T.Vector3(),up=new T.Vector3(0,1,0)
  const low=boss?.15:.335,high=boss?1.43:1.69
  function safe(f){
    // Work in unscaled avatar space even under the wider boss transform.
    world.copy(avatar.matrixWorld).invert()
    parent.multiplyMatrices(world,weapon.parent.matrixWorld)
    center.copy(weapon.position).applyMatrix4(parent)
    axis.copy(up).applyQuaternion(weapon.quaternion).transformDirection(parent)
    desired.copy(axis)
    for(const s of spheres){
      s.p.set(0,s.y,0).applyMatrix4(s.node.matrixWorld).applyMatrix4(world).sub(center)
    }
    if(!boss&&f.pose==='run'){
      // Carry the blade on the sword side, clear of the helmet and plume.
      desired.set(-.76,.23+.16*Math.sin(f.age*9),.62).normalize()
    }
    for(let pass=0;pass<5;pass++){
      let clear=true
      for(const {p,r} of spheres){
        const t=T.MathUtils.clamp(desired.dot(p),low,high)
        delta.copy(desired).multiplyScalar(t).sub(p)
        const d=delta.length()
        if(d>=r||d<.00001)continue
        desired.addScaledVector(delta,(r-d+.006)/(t*d)).normalize()
        clear=false
      }
      if(clear)break
    }
    if(desired.dot(axis)>.999999)return
    desired.transformDirection(parent.invert())
    rotation.setFromUnitVectors(axis.copy(up).applyQuaternion(weapon.quaternion),desired)
    weapon.quaternion.premultiply(rotation)
  }
  // After the floor correction, check the full length of the shaft against
  // oriented armour bounds. Search only when a limb still blocks the path.
  const ray=new T.Ray(),end=new T.Vector3(),hit=new T.Vector3()
  const startQ=new T.Quaternion(),candidate=new T.Quaternion()
  const xAxis=new T.Vector3(1,0,0),zAxis=new T.Vector3(0,0,1)
  const offsets=[]
  for(const arc of [.08,.16,.27,.43,.66,.95,1.3,1.65]){
    for(let i=0;i<8;i++){
      const a=Math.PI*i/4
      offsets.push(new T.Quaternion().setFromAxisAngle(point.copy(xAxis).multiplyScalar(Math.cos(a)).addScaledVector(zAxis,Math.sin(a)),arc))
    }
  }
  function blocked(){
    weapon.updateWorldMatrix(true,false)
    for(const {guard,inv} of parts){
      if(!guard)continue
      world.multiplyMatrices(inv,weapon.matrixWorld)
      ray.origin.set(0,low,0).applyMatrix4(world)
      end.set(0,high,0).applyMatrix4(world)
      ray.direction.subVectors(end,ray.origin).normalize()
      if(guard.containsPoint(ray.origin)||ray.intersectBox(guard,hit)&&
         hit.distanceToSquared(ray.origin)<end.distanceToSquared(ray.origin))return true
    }
    return false
  }
  return (f,floor,warning)=>{
    if(!parts)parts=supports(avatar)
    avatar.updateWorldMatrix(true,true)
    let bottom=.002
    for(const {bone,p,box} of parts){
      const e=bone.matrixWorld.elements
      point.set(e[1]<0?box.max.x:box.min.x,e[5]<0?box.max.y:box.min.y,e[9]<0?box.max.z:box.min.z)
      if(point.x*e[1]+point.y*e[5]+point.z*e[9]+e[13]>=bottom)continue
      for(let i=0;i<p.length;i+=3)
        bottom=Math.min(bottom,e[1]*p[i]+e[5]*p[i+1]+e[9]*p[i+2]+e[13])
    }
    safe(f)
    if(bottom<.002){
      avatar.parent.position.y+=.002-bottom
      avatar.updateWorldMatrix(true,true)
    }
    floor(warning)
    // The wide hammer passes alongside the shoulder guard. Its box
    // overlaps the socket even on a clean swing, so keep its authored arc.
    if(boss)return
    for(const part of parts)if(part.guard)part.inv.copy(part.bone.matrixWorld).invert()
    if(!blocked())return
    startQ.copy(weapon.quaternion)
    let best=Infinity
    for(const offset of offsets){
      weapon.quaternion.multiplyQuaternions(startQ,offset)
      floor(warning)
      const diff=startQ.angleTo(weapon.quaternion)
      if(diff<best&&!blocked()){
        candidate.copy(weapon.quaternion);best=diff
      }
      if(best<=2*Math.acos(offset.w)+.0001)break
    }
    weapon.quaternion.copy(best<Infinity?candidate:startQ)
  }
}
