import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Rigid pieces are authored in their joint's local coordinates. With identity
// inverse binds each vertex follows one bone, including tools in either hand.
// Cloth, skin and metal each cost one draw per material, independent of joints.
export function folkRig(){
  const root=new T.Group()
  const bones:T.Bone[]=[],layers:T.Group[]=[]
  function joint(parent:T.Object3D=root){
    const bone=new T.Bone(),part=new T.Group()
    parent.add(bone)
    bones.push(bone);layers.push(part)
    return {bone,part}
  }
  function assemble(){
    const groups=new Map<T.Material,T.BufferGeometry[]>()
    layers.forEach((layer,i)=>{
      for(const piece of layer.children){
        if(!(piece instanceof T.Mesh))continue
        piece.updateMatrix()
        const g:T.BufferGeometry=piece.geometry.index?piece.geometry.toNonIndexed():piece.geometry
        g.applyMatrix4(piece.matrix)
        const n=g.attributes.position.count
        const index=new Uint8Array(n*4),weight=new Uint8Array(n*4)
        for(let v=0;v<n;v++){index[4*v]=i;weight[4*v]=255}
        g.setAttribute('skinIndex',new T.BufferAttribute(index,4))
        g.setAttribute('skinWeight',new T.BufferAttribute(weight,4,true))
        if(!groups.has(piece.material))groups.set(piece.material,[])
        groups.get(piece.material)!.push(g)
      }
      layer.clear()
    })
    const rig=new T.Skeleton(bones,bones.map(()=>new T.Matrix4()))
    for(const [material,geometries] of groups){
      const skin=new T.SkinnedMesh(mergeGeometries(geometries),material)
      skin.bind(rig,new T.Matrix4())
      // Includes the raised hammer and staff. Mobile cameras can then cull
      // a stall behind the player without rescanning every animated vertex.
      skin.boundingSphere=new T.Sphere(new T.Vector3(0,1,.1),1.45)
      skin.castShadow=skin.receiveShadow=true
      root.add(skin)
      for(const geometry of geometries)geometry.dispose()
    }
    layers.length=0
  }
  return {root,joint,assemble}
}

// Hold a wrist on its work surface as the shoulders move. Project an elbow
// pole onto the arm plane, then solve the shoulder-elbow-wrist triangle.
export function reach(torso:T.Bone,upper:T.Bone,lower:T.Bone,hand:T.Bone,x:number){
  const down=new T.Vector3(0,-1,0),axis=new T.Vector3(),pole=new T.Vector3()
  function aim(bone:T.Bone,end:T.Vector3){
    axis.subVectors(end,bone.position)
    bone.scale.y=axis.length()/.34
    bone.quaternion.setFromUnitVectors(down,axis.normalize())
  }
  return ()=>{
    upper.position.set(x,.48,.018).applyQuaternion(torso.quaternion).add(torso.position)
    axis.subVectors(hand.position,upper.position)
    const length=axis.length()
    axis.normalize()
    const height=Math.sqrt(Math.max(0,.34**2-length**2/4))
    pole.set(Math.sign(x)*.67,-.6,-.77).projectOnPlane(axis).normalize()
    lower.position.lerpVectors(upper.position,hand.position,.5).addScaledVector(pole,height)
    aim(upper,lower.position)
    aim(lower,hand.position)
  }
}
