import * as T from 'three'
import type {BodyRead,Segment} from './ragdollTypes.ts'

type Legs={thigh:T.InstancedMesh;shin:T.InstancedMesh;paw:T.InstancedMesh;upper:number;lower:number}
type Joint={
  part:Segment;parent?:Joint;index?:number
  local:T.Matrix4;start:T.Quaternion;offset:T.Vector3;scale:T.Vector3
  animated:T.Vector3;animatedQ:T.Quaternion
  position:T.Vector3;rotation:T.Quaternion
}
const up=new T.Vector3(0,1,0)
const rad=T.MathUtils.degToRad

// The hound has no imported skeleton. Each of its three instanced meshes
// carries four independent joints. Capture those exact matrices, including
// the gait solver's variable leg lengths, without allocating new draw calls.
export function ragdollHound(root:T.Group,body:T.Group,head:T.Group,tail:T.Group,legs:Legs){
  root.updateWorldMatrix(true,true)
  const joints:Joint[]=[]
  const world=new T.Matrix4(),local=new T.Matrix4(),inverse=new T.Matrix4()
  const v=new T.Vector3(),k=new T.Vector3(),scale=new T.Vector3(),q=new T.Quaternion()
  function sample(object:T.Object3D,index:number|undefined,save:T.Matrix4){
    if(index===undefined){
      save.copy(object.matrix)
      return world.copy(object.matrixWorld)
    }
    const piece=object as T.InstancedMesh
    piece.getMatrixAt(index,save)
    return world.multiplyMatrices(object.matrixWorld,save)
  }
  function write(j:Joint,matrix:T.Matrix4){
    const o=j.part.bone
    if(j.index===undefined)matrix.decompose(o.position,o.quaternion,o.scale)
    else{
      const piece=o as T.InstancedMesh
      piece.setMatrixAt(j.index,matrix)
      piece.instanceMatrix.needsUpdate=true
    }
  }
  function add(name:string,bone:T.Object3D,parent:Joint|undefined,index:number|undefined,
    from:T.Vector3,to:T.Vector3,radius:number,mass:number,cone:number){
    const save=new T.Matrix4(),w=sample(bone,index,save)
    const anchor=new T.Vector3(),start=new T.Quaternion(),size=new T.Vector3()
    w.decompose(anchor,start,size)
    from.applyMatrix4(w);to.applyMatrix4(w)
    const center=from.clone().lerp(to,.5)
    const length=from.distanceTo(to)
    const part:Segment={name,bone,parent:parent?.part.name??null,anchor,center,
      rotation:new T.Quaternion().setFromUnitVectors(up,to.sub(from).normalize()),
      radius,halfHeight:Math.max(.008,length*.5-radius*.85),mass,limits:[-rad(cone),rad(cone)]}
    const offset=anchor.clone().sub(parent?.part.anchor??center)
    if(parent)offset.applyQuaternion(q.copy(parent.start).invert())
    const j:Joint={part,parent,index,local:save,start,offset,scale:size,
      animated:new T.Vector3(),animatedQ:new T.Quaternion(),position:new T.Vector3(),rotation:new T.Quaternion()}
    joints.push(j)
    return j
  }
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
  const trunk=add('pelvis',body,undefined,undefined,V(0,.597,-.43),V(0,.597,.43),.21,11,0)
  add('Head',head,trunk,undefined,V(0,0,-.052),V(0,-.028,.352),.143,2.7,43)
  add('tail',tail,trunk,undefined,V(),V(.107,-.137,-.637),.063,.92,62)
  for(let i=0;i<4;i++){
    const thigh=add('thigh'+i,legs.thigh,trunk,i,V(),V(0,-legs.upper),.053,1.14,52)
    const shin=add('shin'+i,legs.shin,thigh,i,V(),V(0,-legs.lower),.045,.61,0)
    const paw=add('paw'+i,legs.paw,shin,i,V(0,0,-.052),V(0,0,.156),.046,.33,35)
    const upper=v.subVectors(shin.part.anchor,thigh.part.anchor).normalize()
    const lower=k.subVectors(paw.part.anchor,shin.part.anchor).normalize()
    const bend=upper.angleTo(lower)
    const axis=new T.Vector3().crossVectors(upper,lower)
    if(axis.lengthSq()<.0004)axis.set(i<2?-1:1,0,0).transformDirection(root.matrixWorld)
    shin.part.axis=axis.normalize()
    shin.part.limits=[-bend,Math.max(0,rad(143)-bend)]
  }
  let posed=false
  function restore(){
    if(!posed)return
    for(const j of joints)write(j,j.local)
    root.updateWorldMatrix(true,true)
    posed=false
  }
  function apply(read:BodyRead,weight:number){
    restore()
    if(weight<=0)return
    root.updateWorldMatrix(true,true)
    for(const j of joints){
      const {part,parent}=j
      const original=sample(part.bone,j.index,j.local)
      original.decompose(j.animated,j.animatedQ,scale)
      const pose=read(part.name)
      if(!pose)return
      q.copy(pose.rotation).normalize()
      j.rotation.copy(q).multiply(j.start).slerp(j.animatedQ,1-weight)
      if(!parent){
        j.position.copy(j.offset).applyQuaternion(q).add(pose.position).lerp(j.animated,1-weight)
      }else{
        // Blend the attachment in its parent's frame so a knee cannot
        // detach from its thigh while easing back into the authored trot.
        q.copy(parent.animatedQ).invert()
        j.position.copy(j.animated).sub(parent.animated).applyQuaternion(q)
          .lerp(j.offset,weight).applyQuaternion(parent.rotation).add(parent.position)
      }
    }
    for(const j of joints){
      const o=j.part.bone
      scale.setFromMatrixScale(j.local).lerp(j.scale,weight)
      if(o.parent===body&&j.index===undefined){
        inverse.compose(trunk.position,trunk.rotation,trunk.scale).invert()
      }else inverse.copy(j.index===undefined?root.matrixWorld:o.matrixWorld).invert()
      local.compose(j.position,j.rotation,scale).premultiply(inverse)
      write(j,local)
    }
    root.updateWorldMatrix(true,true)
    posed=true
  }
  return {segments:joints.map(j=>j.part),pose:{apply,restore}}
}
