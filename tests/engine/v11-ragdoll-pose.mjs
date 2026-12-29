import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {ragdollBody} from '../../src/three/echo/ragdollBody.ts'
import {ragdollPhysics} from '../../src/three/echo/ragdollPhysics.ts'
import {ragdollPose,shieldGrip} from '../../src/three/echo/ragdollPose.ts'

await R.init()
const raw=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
const v=(...args)=>new T.Vector3(...args)
const q=()=>new T.Quaternion()
const pos=n=>n.getWorldPosition(v())
const axis=n=>v(0,1,0).transformDirection(n.matrixWorld)
const snapshot=nodes=>nodes.flatMap(n=>[...n.position,...n.quaternion,...n.scale])
const epsilon=2e-5
let peakError=0,simError=0,steps=0

for(const king of [false,true]){
  const root=new T.Group(),avatar=clone(scene),wall=new T.Group()
  root.add(avatar,wall)
  root.position.set(-1.2,.032,2.1)
  root.rotation.set(.04,.91,-.036,'YXZ')
  if(king){avatar.scale.set(2.25*1.27,2.25,2.25);root.scale.set(1.03,1,.91)}
  wall.position.set(.25,1.05,.57);wall.rotation.set(.09,.13,.04)
  const mixer=new T.AnimationMixer(avatar)
  mixer.clipAction(animations.find(a=>a.name==='Sword_Idle')).play()
  mixer.update(.18)
  const parts=ragdollBody(avatar),pose=ragdollPose(avatar,parts),grip=shieldGrip(root,avatar,wall)
  const nodes=[]
  avatar.traverse(n=>{if(n.isBone)nodes.push(n)})
  const launch=snapshot(nodes),shield=snapshot([wall])
  const watched=nodes.filter(n=>parts.some(p=>p.bone===n)||/clavicle|neck|spine_02/.test(n.name))
  const start=watched.map(bone=>({bone,head:pos(bone),up:axis(bone)}))
  const positions=new Map(parts.map(s=>[s.name,{position:s.center.clone(),rotation:q()}]))
  const read=name=>positions.get(name)
  grip.capture()
  pose.apply(read,1)
  grip.apply()
  assert.ok(snapshot([wall]).every((val,i)=>Math.abs(val-shield[i])<epsilon),'shield snapped on capture')
  pose.restore()
  assert.deepEqual(snapshot(nodes),launch)

  // Move the underlying actor after launch. The physics sample is absolute
  // in world space, even when the parent includes a non-uniform scale.
  root.position.add(v(.22,.3,-.08));root.rotation.y+=.34
  mixer.update(.24)
  const sampled=snapshot(nodes),parents=snapshot([root,avatar])
  const rotation=q().setFromAxisAngle(v(.4,.23,-.8).normalize(),1.21),offset=v(.27,.69,-.38)
  for(const body of positions.values()){
    body.position.applyQuaternion(rotation).add(offset)
    body.rotation.copy(rotation)
  }
  const forearm=avatar.getObjectByName('lowerarm_l')
  const gripPoint=forearm.worldToLocal(pos(wall))
  grip.capture()
  pose.apply(read,1)
  grip.apply()
  assert.ok(forearm.worldToLocal(pos(wall)).distanceTo(gripPoint)<epsilon)
  assert.ok(wall.scale.equals(v(1,1,1))&&Math.abs(wall.quaternion.length()-1)<epsilon)
  assert.deepEqual(snapshot([root,avatar]),parents)
  for(const {bone,head,up} of start){
    const err=head.applyQuaternion(rotation).add(offset).distanceTo(pos(bone))
    peakError=Math.max(err,peakError)
    assert.ok(err<epsilon,bone.name+' detached by '+err)
    assert.ok(axis(bone).distanceTo(up.applyQuaternion(rotation))<epsilon,bone.name+' bad axis')
  }
  const held=snapshot(nodes)
  for(let i=0;i<30;i++)pose.apply(read,1)
  assert.deepEqual(snapshot(nodes),held,'freeze drift')
  pose.restore()
  assert.deepEqual(snapshot(nodes),sampled)

  // The stand-up curve must return to animation exactly. No residual pelvis
  // translation, and a missing or disposed simulation cannot reuse a sample.
  const hip=avatar.getObjectByName('pelvis'),home=pos(hip)
  let distance=Infinity
  for(let tick=0;tick<=15;tick++){
    pose.apply(read,1-T.MathUtils.smoothstep(tick,0,15))
    const remaining=home.distanceTo(pos(hip))
    assert.ok(remaining<=distance+epsilon)
    distance=remaining
  }
  assert.deepEqual(snapshot(nodes),sampled)
  pose.apply(read,.55)
  pose.apply(()=>undefined,1)
  assert.deepEqual(snapshot(nodes),sampled)
  const other=avatar.getObjectByName('hand_r'),before=pos(other)
  pose.apply(name=>name==='lowerarm_l'?read(name):undefined,.5)
  assert.ok(before.distanceTo(pos(other))<epsilon,'local response moved opposite wrist')
  pose.restore()

  // Sample an articulated simulation with independent arm, head and pelvis
  // rotations. Compare physical anchors with the actual world-space joints.
  const segments=ragdollBody(avatar),live=ragdollPose(avatar,segments)
  const sim=ragdollPhysics(R,segments,null,{angle:.73,force:.86,lift:5,gravity:19,hitBone:'upperarm_l'})
  try{
    for(let i=1;i<=90;i++){
      sim.step(1/60,root.position.x,root.position.z)
      live.apply(sim.read,1)
      for(const s of segments){
        const data=sim.read(s.name)
        const expected=s.anchor.clone().sub(s.center).applyQuaternion(data.rotation).add(data.position)
        const error=expected.distanceTo(pos(s.bone))
        assert.ok(error<.05,s.name+' physics drift '+error)
        simError=Math.max(error,simError)
        steps++
      }
    }
  }finally{sim.dispose()}
  live.apply(sim.read,1)
  assert.deepEqual(snapshot(nodes),sampled)
}
console.log('Ragdoll pose: '+steps+' GLB checks, max anchor error '+simError.toFixed(5)+
  'm, rigid transform error '+peakError.toExponential(1)+'m, shield, freeze, rise and restore passed')
