import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Duel,enemy,STEP} from '../../src/three/echo/combat.ts'
import {reaction} from '../../src/three/echo/reactions.ts'
import {hurtRig} from '../../src/three/echo/hurtMotion.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'

const norm=pose=>Math.hypot(...Object.values(pose))
const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected)
function sample(extra={},kind='lancer',yaw=0,age=.045){
  const m=Object.freeze({...enemy(kind,3,-2),flash:.13-age,impactForce:1,
    impactYaw:Math.PI,impactHeight:1.61,impactWeapon:'spear',...extra})
  const root=new T.Group(),update=reaction(root,kind==='astron'?2.25:kind==='warden'?1.33:1)
  const r=update(m,yaw,STEP,true)
  const motion=Math.hypot(root.position.x-m.x,root.position.z-m.z)
  return {...r,motion}
}
const high=sample().hurt,middle=sample({impactHeight:1.16}).hurt,low=sample({impactHeight:.7}).hurt
assert.ok(Math.abs(high.nod)>Math.abs(middle.nod)*2.5)
assert.ok(Math.abs(middle.pitch)>Math.abs(high.pitch)*3)
assert.ok(low.nod*high.nod<0&&low.knee>.02&&high.knee===0)
assert.ok(sample({impactYaw:0}).hurt.nod*high.nod<0)
const left=sample({impactX:.34}).hurt,right=sample({impactX:-.34}).hurt
near(left.twist,-right.twist)
near(left.left,right.right)
assert.ok(left.left>.2&&Math.abs(left.right)<.001&&Math.abs(left.twist)>.2)
const side=sample({impactYaw:Math.PI/2}).hurt
near(side.roll,-sample({impactYaw:-Math.PI/2}).hurt.roll)
assert.ok(Math.abs(side.roll)>.2)

// Rotate both the world-space contact point and the victim. The local pose
// must remain the same when the action is viewed from another direction.
for(let i=0;i<32;i++){
  const yaw=i*Math.PI/16
  const rotated=sample({impactX:.34*Math.cos(yaw),impactZ:-.34*Math.sin(yaw),impactYaw:Math.PI+yaw},'lancer',yaw)
  for(const k of Object.keys(left))near(rotated.hurt[k],left[k])
}
for(const weapon of weaponIds){
  const full=sample({impactWeapon:weapon}),weak=sample({impactWeapon:weapon,impactForce:.2})
  assert.ok(norm(full.hurt)>norm(weak.hurt)*4)
  const committed=sample({impactWeapon:weapon,pose:'strike',age:.1,duration:.45})
  const warned=sample({impactWeapon:weapon,warning:{time:.2,full:.55}})
  for(const attack of [committed,warned]){
    assert.ok(norm(attack.hurt)<.1*norm(full.hurt))
    assert.ok(attack.motion<.1*full.motion)
  }
}
const chip=sample({impactBlocked:true,impactForce:.16},'warden')
assert.ok(chip.hurt.shield>.1&&Math.abs(chip.hurt.nod)<.01)
assert.equal(sample({impactBlocked:true,broken:.8,resolveMax:100},'warden').hurt.shield,0)
assert.ok(norm(sample({armored:true}).hurt)<.4*norm(high))
assert.ok(norm(sample({max:610}).hurt)<.6*norm(high))
assert.ok(norm(sample({resolveMax:100,resolve:100}).hurt)<norm(sample({resolveMax:100,resolve:5}).hurt))
assert.ok(norm(sample({impactHeight:3.65},'astron').hurt)<.5*norm(high))
assert.ok(norm(sample({impactHeight:.75},'hound').hurt)>0)
assert.equal(norm(sample({hp:0,dead:.08}).hurt),0)
for(const phase of ['air','down','rise']){
  const airborne=sample({tumble:{phase}})
  for(const key of ['motion','bend','air','forward','side','fall','broken'])assert.equal(airborne[key],0)
  assert.equal(norm(airborne.hurt),0)
}
assert.ok(norm(sample({tumble:{phase:'stagger'}}).hurt)>0)

// The simulation supplies contact relative to the victim before displacement,
// including for echoes. Sampling this information is render-only.
for(const id of [...weaponIds,undefined])for(const ghost of [true,false]){
  const game=new Duel(),m=enemy('archer',0,1)
  game.enemies=[m]
  Object.assign(game.hero,{x:.22,z:0,yaw:0})
  if(id)game.setWeapon(id)
  const initial={x:m.x,z:m.z}
  game.slash({...game.hero},ghost)
  const e=game.events.find(e=>e.kind==='hit')
  assert.ok(e,'missing '+id+' contact')
  if(id){
    near(m.impactHeight,e.contact.y)
    near(m.impactX,e.contact.x-initial.x)
    near(m.impactZ,e.contact.z-initial.z)
  }
  const before=structuredClone(m)
  const pose=reaction(new T.Group(),1)(m,0,STEP,true)
  assert.equal(norm(pose.hurt)>0,!!id)
  assert.deepEqual(m,before)
}

// Verify the additive rotations on the published mirrored shoulder bones.
// Paused animation tracks must not compound corrections over many renders.
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const apply=hurtRig(scene)
const pose=name=>scene.getObjectByName(name).getWorldQuaternion(new T.Quaternion()).normalize()
const rest=pose('Head'),foot=pose('foot_l')
const angle=local=>{
  apply.restore()
  apply(local)
  near(pose('foot_l').angleTo(foot),0,1e-6)
  return pose('Head').angleTo(rest)
}
const hitAngle=angle(left)
assert.ok(hitAngle>.3&&hitAngle<.95)
for(let i=0;i<240;i++)near(angle(left),hitAngle,1e-6)
apply.restore()
near(pose('Head').angleTo(rest),0,1e-6)

// A single bounded return stroke follows the main impulse. Check the same
// frame times at 60 and 120 Hz, including the transition out of hit stop.
function trace(rate,weapon){
  const m=enemy('lancer',0,0),root=new T.Group(),update=reaction(root,1)
  Object.assign(m,{impactForce:1,impactHeight:1.64,impactYaw:Math.PI,impactWeapon:weapon})
  const samples=[]
  for(let i=0;i<=rate/2;i++){
    m.flash=Math.max(0,.13-i/rate)
    const out=update(m,0,1/rate,i===0)
    for(const v of Object.values(out.hurt))assert.ok(Number.isFinite(v)&&Math.abs(v)<.65)
    samples.push(out.hurt.nod)
    if(i===2){
      const fixed={...out.hurt}
      for(let j=0;j<12;j++)assert.deepEqual(update(m,0,0,false).hurt,fixed)
    }
  }
  assert.ok(Math.min(...samples)<-.13&&Math.max(...samples)>.012)
  assert.equal(samples.at(-1),0)
  near(root.position.x,0);near(root.position.z,0)
  return samples
}
for(const id of weaponIds){
  const a=trace(60,id),b=trace(120,id)
  for(let i=0;i<a.length;i++)near(a[i],b[i*2],.026)
}
console.log('Recoil: 32 bearings, 5 weapons, 60/120 Hz, 240 held frames, head rotation '+
  T.MathUtils.radToDeg(hitAngle).toFixed(1)+' degrees, committed attack attenuation 91%')
