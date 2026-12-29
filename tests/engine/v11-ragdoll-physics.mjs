import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import R from '@dimforge/rapier3d-compat'
import {ragdollBody} from '../../src/three/echo/ragdollBody.ts'
import {ragdollPhysics} from '../../src/three/echo/ragdollPhysics.ts'
import {courts} from '../../src/three/echo/courts.ts'

await R.init()
const raw=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
const mixer=new T.AnimationMixer(scene)
mixer.clipAction(animations.find(clip=>clip.name==='Sword_Regular_A')).play()
mixer.setTime(.34)
const parts=ragdollBody(scene)
const byName=new Map(parts.map(p=>[p.name,p]))
const V=v=>new T.Vector3(v.x,v.y,v.z)
const Q=q=>new T.Quaternion(q.x,q.y,q.z,q.w)
const near=(a,b,tolerance)=>assert(Math.abs(a-b)<tolerance,a+' vs '+b)
const launch={gravity:56,lift:10,angle:.4,force:1,hitBone:'spine_03'}

// Observe real solver calls without replacing any of the physics. Rapier
// describes a spherical joint as generic once its angular limits are set.
const worlds=[]
let freed=0
class Observed extends R.World{
  recipes=[]
  steps=0
  constructor(gravity){super(gravity);worlds.push(this)}
  createImpulseJoint(data,...args){
    this.recipes.push(data.jointType)
    return super.createImpulseJoint(data,...args)
  }
  step(){this.steps++;super.step()}
  free(){freed++;super.free()}
}
const module={...R,World:Observed,init:()=>assert.fail('Solver must reuse the caller’s initialised module')}
const sim=ragdollPhysics(module,parts,courts[0],launch)
const world=worlds[0]
assert.equal(world.bodies.len(),16)
assert.equal(world.impulseJoints.len(),15)
assert.equal(world.recipes.filter(k=>k===R.JointType.Revolute).length,4)
assert.equal(world.recipes.filter(k=>k===R.JointType.Spherical).length,11)
world.impulseJoints.forEach(j=>{
  assert.equal(j.contactsEnabled(),false)
  if(j.type()===R.JointType.Revolute)assert(j.limitsEnabled()&&j.limitsMin()<=0&&j.limitsMax()>=0)
  else for(const axis of [3,4,5])assert(world.impulseJoints.raw.jointLimitsEnabled(j.handle,axis))
})
let mass=0
const momentum=new T.Vector3()
world.bodies.forEach(body=>{
  mass+=body.mass()
  momentum.addScaledVector(body.linvel(),body.mass())
  assert(body.isCcdEnabled())
})
near(mass,80,.01)
near(momentum.y/mass,launch.lift,1e-5)
near(Math.hypot(momentum.x,momentum.z),0,1e-5)
assert.equal(sim.read('missing'),undefined)
for(const p of parts){
  const t=sim.read(p.name)
  assert(V(t.position).distanceTo(p.center)<1e-6)
  near(t.rotation.w,1,1e-6)
}

// Check both ends of every articulated anchor through flight, ground
// contact and settling. The COM should follow one combat translation.
function anchor(p,worldPoint){
  const t=sim.read(p.name)
  return V(worldPoint).sub(p.center).applyQuaternion(t.rotation).add(t.position)
}
let maxGap=0,minY=0,apex=0,flex=0,initial
sim.step(0,0,0)
for(let i=0;i<=120;i++){
  const x=Math.min(1.4,i*.088)
  if(i)sim.step(1/60,x,0)
  const center=new T.Vector3()
  for(const p of parts){
    const t=sim.read(p.name)
    center.addScaledVector(t.position,p.mass/mass)
    near(Q(t.rotation).length(),1,1e-4)
    const axis=new T.Vector3(0,1,0).applyQuaternion(p.rotation).applyQuaternion(t.rotation)
    if(i>2)minY=Math.min(minY,t.position.y-p.radius-Math.abs(axis.y)*p.halfHeight)
    if(!p.parent)continue
    const a=anchor(p,p.anchor),b=anchor(byName.get(p.parent),p.anchor)
    maxGap=Math.max(maxGap,a.distanceTo(b))
    if(p.axis){
      const q=Q(sim.read(p.parent).rotation).invert().multiply(Q(t.rotation)).normalize()
      const angle=2*Math.atan2(V(q).dot(p.axis)*Math.sign(q.w),Math.abs(q.w))
      assert(angle>p.limits[0]-.16&&angle<p.limits[1]+.16)
      flex=Math.max(flex,Math.abs(angle))
    }
  }
  initial??=center.clone()
  apex=Math.max(apex,center.y-initial.y)
  if(i===17)near(center.x-initial.x,x,.05)
}
assert.equal(world.steps,240)
near(apex,launch.lift**2/(2*launch.gravity),.05)
assert(maxGap<.035&&minY>-.067&&flex>.18)
assert(sim.read('pelvis').position.y<.45)
sim.dispose();sim.dispose();sim.step(.1,0,0)
assert.equal(sim.read('pelvis'),undefined)
assert.equal(freed,1)

// Separate actors never share WASM state. Fixed substeps agree at 30 and
// 120 Hz, and a partially constructed world is freed on failure.
const a=ragdollPhysics(module,parts,null,launch)
const b=ragdollPhysics(module,parts,null,launch)
assert.notEqual(worlds[1],worlds[2])
for(let i=0;i<30;i++)a.step(1/30,0,0)
assert.equal(worlds[2].steps,0)
for(let i=0;i<120;i++)b.step(1/120,0,0)
for(const {name} of parts){
  const left=a.read(name),right=b.read(name)
  assert(V(left.position).distanceTo(right.position)<1e-5)
  near(Math.abs(Q(left.rotation).dot(Q(right.rotation))),1,1e-5)
}
a.dispose()
b.step(1/60,0,0)
assert(Number.isFinite(b.read('Head').position.y))
b.dispose()
assert.throws(()=>ragdollPhysics(module,[parts[1]],null,launch),/parent/)
assert.equal(freed,4)

// Real mid-flight and grounded hits. Check momentum before stepping the
// solver (gravity and floor reaction are external forces). Only the target
// should receive a torque, even on a burst of simultaneous follow-ups.
const follow=ragdollPhysics(module,parts,courts[0],launch)
const live=worlds.at(-1)
function snapshot(){
  const com=new T.Vector3(),momentum=new T.Vector3(),limbs=[]
  live.bodies.forEach(body=>{
    const p=V(body.translation()),v=V(body.linvel()),w=V(body.angvel())
    com.addScaledVector(p,body.mass()/mass)
    momentum.addScaledVector(v,body.mass())
    limbs.push({p,v,w})
  })
  return {com,momentum,limbs}
}
function strikeHand(n){
  const hand=V(follow.read('hand_r').position),before=snapshot()
  follow.strike(hand,Math.PI/2,0)
  assert.deepEqual(snapshot(),before)
  for(let i=0;i<n;i++)follow.strike(hand,Math.PI/2,1)
  const after=snapshot()
  assert(after.momentum.distanceTo(before.momentum)<.0001)
  for(const [i,body] of after.limbs.entries()){
    const dv=body.v.distanceTo(before.limbs[i].v),dw=body.w.distanceTo(before.limbs[i].w)
    if(body.p.distanceTo(hand)<1e-6){
      assert(dv>1.5&&dv<3&&dw>.7&&dw<1.5)
    }else assert(dw<.0001)
  }
}
follow.step(.15,0,0)
strikeHand(1)
for(let i=0;i<95;i++)follow.step(1/60,0,0)
const floor=snapshot().com.y
strikeHand(20)
for(let i=0;i<45;i++){
  follow.step(1/60,0,0)
  assert(snapshot().com.y<floor+.055)
}
follow.dispose()
follow.strike({x:0,y:1,z:0},0,1)
assert.equal(freed,5)
console.log('Rapier ragdoll: 16 bodies, 11 spherical, 4 hinges, peak '+apex.toFixed(3)+
  ' m, max anchor gap '+(maxGap*1000).toFixed(1)+' mm, 30/120 Hz, local strikes and disposal passed')
