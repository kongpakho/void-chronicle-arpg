import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {Duel,enemy,STEP} from '../../src/three/echo/combat.ts'
import {courts} from '../../src/three/echo/courts.ts'
import {tumbleHit,stepTumble} from '../../src/three/echo/tumble.ts'
import {activeRagdolls} from '../../src/three/echo/ragdollRuntime.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {groundSupport}=await import('../../src/three/echo/reactions.ts')
hook.deregister()
await R.init()
const worlds=[]
let freed=0
class Observed extends R.World{
  types=[]
  constructor(gravity){super(gravity);worlds.push(this)}
  createImpulseJoint(desc,...rest){
    this.types.push(desc.jointType)
    return super.createImpulseJoint(desc,...rest)
  }
  free(){freed++;super.free()}
}
const physics={...R,World:Observed}
const duel=new Duel(),tex=new T.Texture()
function dog(rapier){
  const h=actor({surface:()=>new T.MeshStandardMaterial(),rapier},tex,'hound')
  const m=enemy('hound',.5,-.6)
  m.yaw=.47;m.impactYaw=1.45;m.impactForce=.95
  const support=groundSupport(h.root)
  const pieces=h.root.children.filter(o=>o.isInstancedMesh)
  assert.deepEqual(pieces.map(p=>p.count),[4,4,4])
  const [upper,lower,paw]=pieces
  const body=h.root.children.find(o=>o.isGroup)
  const matrix=new T.Matrix4()
  function point(mesh,i,y=0){
    mesh.getMatrixAt(i,matrix)
    return new T.Vector3(0,y,0).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld)
  }
  let time=0
  function draw(dt=STEP){
    const before=structuredClone(m)
    h.update(m,time+=dt,dt,m,courts[0])
    assert.deepEqual(before,m)
    if(!h.root.visible)return []
    h.root.updateMatrixWorld(true)
    const snapshot=[]
    for(let i=0;i<4;i++){
      const a=point(upper,i,-.289),b=point(lower,i)
      const c=point(lower,i,-.382),d=point(paw,i)
      assert.ok(a.distanceTo(b)<2e-5,'elbow separated')
      assert.ok(c.distanceTo(d)<2e-5,'paw separated')
      const hip=new T.Vector3((i%2?1:-1)*.149,.592,i<2?.314:-.324).applyMatrix4(body.matrixWorld)
      assert.ok(hip.distanceTo(point(upper,i))<2e-5,'hip separated')
      snapshot.push(...b.toArray(),...d.toArray())
    }
    assert.ok(snapshot.every(Number.isFinite))
    return snapshot
  }
  return {h,m,support,draw}
}

const {h,m,support,draw}=dog(physics)
m.pose='run'
for(let i=0;i<12;i++)draw()
assert.equal(activeRagdolls(),0)
assert.ok(tumbleHit(duel,m,1.45,{ultimate:true}))
let apex=0,lowest=Infinity
for(let i=0;i<65;i++){
  m.x+=.008
  const pose=draw()
  if(!i){
    assert.equal(activeRagdolls(),1)
    const world=worlds[0]
    assert.equal(world.bodies.len(),15)
    assert.equal(world.impulseJoints.len(),14)
    assert.equal(world.types.filter(t=>t===R.JointType.Revolute).length,4)
  }
  if(i===16){
    const frozen=draw(0)
    pose.forEach((v,j)=>assert.ok(Math.abs(v-frozen[j])<1e-5))
  }
  const low=support()
  lowest=Math.min(lowest,low)
  apex=Math.max(apex,low)
  stepTumble(m,STEP)
}
assert.ok(apex>.65&&lowest>-.003,[apex,lowest])
draw()
assert.equal(activeRagdolls(),0)
assert.equal(freed,1)

// Converting a live launch to death keeps one set of joints and momentum.
m.tumble=undefined
assert.ok(tumbleHit(duel,m,.41,{heavy:true}))
for(let i=0;i<9;i++){draw();stepTumble(m,STEP)}
const last=draw(0)
m.hp=0
const death=draw(0)
last.forEach((v,i)=>assert.ok(Math.abs(v-death[i])<2e-5))
for(let i=1;i<84;i++){
  m.dead=i*STEP
  draw()
  if(h.root.visible)assert.ok(support()>-.003)
}
assert.equal(h.root.visible,false)
assert.equal(activeRagdolls(),0)
assert.equal(worlds.length,2)
assert.equal(freed,2)
h.resetPhysics()
h.resetPhysics()
const fallback=dog(undefined)
fallback.draw()
assert.ok(tumbleHit(duel,fallback.m,1,{heavy:true}))
for(let i=0;i<20;i++){fallback.draw();stepTumble(fallback.m,STEP)}
assert.equal(worlds.length,2)
assert.equal(activeRagdolls(),0)
console.log('Hound: 15 Rapier bodies, 14 joints, four connected legs, pause, death, disposal and fallback passed')
