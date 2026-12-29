import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {weapons,weaponIds} from '../../src/three/echo/weapons.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {heroMotion}=await import('../../src/three/echo/heroMotion.ts')
hooks.deregister()
const raw=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
const mixer=new T.AnimationMixer(scene),motion=heroMotion(scene)
const body=['pelvis','spine_03','ball_l','ball_r','foot_l','foot_r','calf_l','calf_r','hand_l','hand_r']
  .map(name=>scene.getObjectByName(name))
const sample=()=>body.map(j=>j.getWorldPosition(new T.Vector3()))
const gait={phase:0,forward:1,side:0,turn:0,pace:0}
function play(clip){
  mixer.stopAllAction()
  const action=mixer.clipAction(animations.find(a=>a.name===clip))
  action.play()
  return action.getClip().duration
}

// Measure the additive delta on identical authored samples. The clips
// themselves intentionally move the boots at different points in the cut.
let feet=0,reach=0,hip=0,posture=0,contacts=0,samples=0
for(const weapon of weaponIds)for(const [combo,move] of weapons[weapon].combo.entries()){
  const duration=play('Sword_Regular_'+'ABC'[combo])
  const f={...frame(0,0),weapon,pose:'swing',combo,art:'quick',duration:move.ticks*STEP,contactAt:move.hit*STEP}
  let back=0,ahead=0,prev=0
  for(let i=0;i<=move.ticks;i++){
    mixer.setTime(duration*i/move.ticks)
    f.age=i*STEP
    f.hit=i===move.hit
    const before=sample()
    motion.apply(f,gait,STEP,true,0,0)
    const after=sample()
    const z=after[0].z-before[0].z
    back=Math.min(back,z);ahead=Math.max(ahead,z)
    assert.ok(Math.abs(z-prev)<.023,'no single-frame lunge')
    prev=z
    for(const j of [2,3,4,5])feet=Math.max(feet,before[j].distanceTo(after[j]))
    for(const j of [6,7])assert.ok(before[j].distanceTo(after[j])<.096,'knees follow the authored bend plane')
    hip=Math.max(hip,Math.abs(z))
    posture=Math.max(posture,before[1].distanceTo(after[1]))
    if(i===0||i===move.ticks||i>=move.hit-1&&i<=move.hit+3){
      for(const j of [0,1,8,9])reach=Math.max(reach,before[j].distanceTo(after[j]))
      if(f.hit)contacts++
    }
    motion.restore()
    sample().forEach((p,j)=>assert.ok(p.distanceTo(before[j])<1e-6,'restore the source pose before re-sampling'))
    samples++
  }
  assert.ok(back<-.003&&ahead>.008,weapon+' '+combo+' must transfer from rear to front')
}
assert.ok(feet<.000002&&reach<.000002)
assert.ok(hip>.05&&posture>.07&&contacts===15)

play('Sword_Idle')
mixer.setTime(.27)
const ready=sample()
function charge(art,held){
  const f={...frame(0,0),pose:'swing',combo:2,weapon:'greatsword',art,held,
    duration:art==='charge'?0:.65,contactAt:art==='charge'?undefined:.21}
  motion.apply(f,gait,STEP,true,0,0)
  const posed=sample()
  motion.restore()
  return posed
}
for(const held of [.25,.6,1]){
  const wind=charge('charge',held),smash=charge('smash',held)
  wind.forEach((b,i)=>assert.ok(b.distanceTo(smash[i])<.000002,'charge and release share the same first sample'))
}
assert.ok(ready[0].z-charge('charge',1)[0].z>.04)

function turn(forward,side,amount){
  const f={...frame(0,0),pose:'run'}
  for(let i=0;i<=30;i++){
    motion.restore()
    f.age=i*STEP
    motion.apply(f,{...gait,forward,side,turn:amount,pace:.91},STEP,i===0,0,0)
  }
  const chest=sample()[1]
  motion.restore()
  return chest
}
for(const [forward,side] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const delta=turn(forward,side,.42).sub(turn(forward,side,-.42))
  assert.ok(delta.x*forward-delta.z*side>.01,'lean into the actual direction of travel')
}
const mm=v=>(v*1000).toFixed(4)
function flinch(bearing){
  const f=frame(0,0)
  for(let i=0;i<3;i++){
    motion.restore()
    motion.apply(f,gait,STEP,i===0,Math.exp(-i*STEP*14),0,undefined,bearing)
  }
  const [hip,chest]=sample()
  motion.restore()
  return chest.sub(hip)
}
const horizontal=flinch(Math.PI/2).sub(flinch(-Math.PI/2))
const sagittal=flinch(0).sub(flinch(Math.PI))
assert.ok(horizontal.x>.02&&Math.abs(horizontal.z)<.007,'left and right hits move the torso sideways')
assert.ok(sagittal.z>.02&&Math.abs(sagittal.x)<.007,'front and rear hits move the torso in opposite directions')
console.log('Balance: '+samples+' rig samples, '+contacts+' contacts, max additive pelvis '+mm(hip)+
  ' mm, chest '+mm(posture)+' mm, foot drift '+mm(feet)+' mm, contact/cancel hand error '+mm(reach)+' mm')
