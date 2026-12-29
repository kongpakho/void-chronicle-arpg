import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {ragdollBody} from '../../src/three/echo/ragdollBody.ts'

const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene:avatar,animations}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
const actor=new T.Group()
actor.add(avatar)
const names=['pelvis','spine_01','spine_03','Head',
  'upperarm_l','lowerarm_l','hand_l','upperarm_r','lowerarm_r','hand_r',
  'thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r']
const ends=new Map([
  ['lowerarm_l','hand_l'],['lowerarm_r','hand_r'],
  ['calf_l','foot_l'],['calf_r','foot_r']
])
const close=(a,b,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<=epsilon,[a,b])
const axis=p=>new T.Vector3(0,1,0).applyQuaternion(p.rotation)
const at=bone=>new T.Vector3().setFromMatrixPosition(bone.matrixWorld)
const world=name=>at(avatar.getObjectByName(name))
const transforms=()=>names.map(n=>{
  const b=avatar.getObjectByName(n)
  return [...b.position.toArray(),...b.quaternion.toArray(),...b.scale.toArray()]
})
function sample(volume){
  const before=transforms()
  const parts=ragdollBody(avatar)
  assert.deepEqual(transforms(),before,'capture must leave the animation pose alone')
  assert.deepEqual(parts.map(p=>p.name),names)
  const map=new Map()
  for(const p of parts){
    assert.ok(p.parent?map.has(p.parent):p.name==='pelvis')
    assert.equal(p.bone,avatar.getObjectByName(p.name))
    close(p.anchor.distanceTo(world(p.name)),0)
    close(p.rotation.length(),1)
    assert.ok(p.center.toArray().every(Number.isFinite))
    assert.ok([p.mass,p.radius,p.halfHeight].every(n=>n>0&&Number.isFinite(n)))
    assert.ok(p.limits[0]<=0&&p.limits[1]>=0)
    assert.equal(!!p.axis,ends.has(p.name))
    if(p.axis){
      close(p.axis.length(),1)
      const before=p.anchor.clone().sub(map.get(p.parent).anchor).normalize()
      const after=world(ends.get(p.name)).sub(p.anchor).normalize()
      close(p.axis.dot(before),0)
      close(after.dot(axis(p)),1)
      // At any captured frame, the extension limit straightens the limb.
      // A nearly straight elbow uses the GLB's hinge axis instead of noise.
      assert.ok(after.applyAxisAngle(p.axis,p.limits[0]).angleTo(before)<.041)
      assert.ok(p.limits[1]-p.limits[0]<Math.PI)
    }else close(p.limits[0],-p.limits[1])
    map.set(p.name,p)
  }
  close(parts.reduce((s,p)=>s+p.mass,0),volume*80,.015)
  return map
}

const base=sample(1)
close(base.get('pelvis').anchor.y,.949,.002)
close(base.get('Head').center.y,1.694,.002)
assert.ok(base.get('pelvis').center.y<base.get('spine_01').center.y)
for(const side of ['_l','_r']){
  const foot=base.get('foot'+side)
  const sole=foot.center.y-foot.radius-Math.abs(axis(foot).y)*foot.halfHeight
  close(sole,0,.004)
  assert.ok(axis(foot).z>.99)
  assert.ok(base.get('calf'+side).axis.x>.99)
}
for(const limb of ['upperarm','lowerarm','hand','thigh','calf','foot']){
  const a=base.get(limb+'_l'),b=base.get(limb+'_r')
  close(a.center.x,-b.center.x,.001)
  close(a.mass,b.mass)
}
const anchor=base.get('pelvis').anchor.clone()
actor.position.set(3.8,1.7,-2.1)
actor.rotation.set(.22,-.74,.18)
avatar.scale.setScalar(1.33)
const guard=sample(1.33**3)
for(const name of names){
  const p=guard.get(name),old=base.get(name)
  close(p.radius,old.radius*1.33)
  close(p.halfHeight,old.halfHeight*1.33)
  close(p.center.distanceTo(old.center.clone().applyMatrix4(avatar.matrixWorld)),0)
  close(axis(p).dot(axis(old).transformDirection(avatar.matrixWorld)),1)
}
assert.deepEqual(base.get('pelvis').anchor,anchor,'pose samples must not share live vectors')

const mixer=new T.AnimationMixer(avatar)
let samples=0
for(const scale of [[1.01,1.01,1.01],[2.25*1.27,2.25,2.25]]){
  avatar.scale.set(...scale)
  for(const clip of animations){
    mixer.clipAction(clip).play()
    for(let i=0;i<12;i++){
      mixer.setTime(clip.duration*i/12)
      sample(scale[0]*scale[1]*scale[2])
      samples++
    }
    mixer.stopAllAction()
  }
}
assert.ok(animations.length>=12)
assert.throws(()=>ragdollBody(new T.Group()))
avatar.scale.set(0,1,1)
assert.throws(()=>ragdollBody(avatar))
console.log('Ragdoll body: real knight GLB, 16 segments, four live hinges, sole height and '+samples+' scaled animation frames passed')
