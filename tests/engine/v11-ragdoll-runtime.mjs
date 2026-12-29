import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Duel,enemy,STEP} from '../../src/three/echo/combat.ts'
import {courts} from '../../src/three/echo/courts.ts'
import {stepTumble,tumbleHit} from '../../src/three/echo/tumble.ts'
import {activeRagdolls,ragdollRuntime} from '../../src/three/echo/ragdollRuntime.ts'

await R.init()
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const same=(a,b,tol=1e-5)=>a.forEach((v,i)=>near(v,b[i],tol))
let paused=0,largestGap=0
function rig(kind='lancer',rapier=R){
  const root=new T.Group(),avatar=clone(scene)
  root.add(avatar)
  if(kind==='astron')avatar.scale.set(2.25*1.27,2.25,2.25)
  const rt=ragdollRuntime(avatar,rapier)
  const body=kind==='hero'?undefined:enemy(kind,0,0)
  if(body)Object.assign(body,{impactForce:.8,impactYaw:Math.PI/2,impactHeight:1.18})
  const joints=['pelvis','Head','foot_l','hand_r'].map(n=>avatar.getObjectByName(n))
  const at=b=>b.getWorldPosition(new T.Vector3())
  const snapshot=()=>joints.flatMap(b=>at(b).toArray())
  const rest=snapshot()
  function draw(extra={}){
    const input={court:courts[0],enemy:body,reset:false,dt:STEP,x:body?.x??0,z:body?.z??0,...extra}
    const before=structuredClone(body)
    rt.begin(input)
    // The mixer normally supplies the authored pose here. Explicitly verify
    // that restoring a posed frame really removed the previous translation.
    near(joints[0].getWorldPosition(new T.Vector3()).y,rest[1])
    root.position.set(input.x,0,input.z)
    assert.equal(rt.apply(),rt.active)
    assert.deepEqual(body,before)
    return snapshot()
  }
  function freeze(extra={}){
    const fixed=snapshot(),weight=rt.weight,count=activeRagdolls()
    for(const dt of [0,.11,STEP,0]){
      same(draw({...extra,dt,reset:dt===0}),fixed)
      assert.equal(rt.weight,weight)
      assert.equal(activeRagdolls(),count)
      paused++
    }
  }
  function close(){
    rt.reset();rt.reset()
    assert.equal(rt.active,false)
    assert.equal(rt.weight,0)
    root.position.set(0,0,0)
    same(snapshot(),rest)
  }
  return {body,rt,draw,freeze,close,rest}
}

const combat=new Duel()
// A second contact in mid-air changes the nearest joint's trajectory.
// Redrawing its frozen frame ten times cannot enqueue ten more hits.
function followUp(apply,repeat){
  const {body:m,draw,close}=rig()
  draw({reset:true})
  m.impactSerial=1
  assert.ok(tumbleHit(combat,m,Math.PI/2,{ultimate:true}))
  draw()
  let pose
  for(let i=1;i<=19;i++){
    stepTumble(m,STEP)
    if(apply&&i===10){
      m.impactSerial++
      m.impactX=pose[9]-m.x;m.impactHeight=pose[10];m.impactZ=pose[11]-m.z
      m.impactYaw=-.37
    }
    pose=draw()
    if(i===10)for(let j=0;j<repeat;j++)same(draw({dt:0}),pose)
  }
  assert.equal(m.tumble.elapsed,19)
  close()
  return pose
}
const follow=followUp(true,0)
same(follow,followUp(true,10))
assert.ok(followUp(false,0).some((v,i)=>Math.abs(v-follow[i])>.0002))

function launch(level,rate){
  const {body:m,rt,draw,rest,freeze,close}=rig()
  draw({reset:true})
  assert.equal(activeRagdolls(),0)
  assert.ok(tumbleHit(combat,m,Math.PI/2,{heavy:true,finish:level===1,ultimate:level===2}))
  const trace=[]
  let prev=1,apex=0,low=Infinity
  for(let i=0;i<=80*rate;i++){
    const phase=m.tumble.phase
    const sample=draw()
    const [x,y]=sample
    if(i%rate===0)trace.push(sample)
    if(phase==='ready'){
      assert.equal(rt.active,false)
      near(x,m.x);near(y,rest[1])
      break
    }
    assert.ok(sample.every(Number.isFinite))
    assert.equal(activeRagdolls(),1)
    if(phase==='air')apex=Math.max(apex,y-rest[1])
    if(phase==='down'){
      low=Math.min(low,y)
      largestGap=Math.max(largestGap,Math.abs(x-m.x))
    }
    if(phase==='rise'){
      assert.ok(rt.weight<=prev)
      prev=rt.weight
    }else assert.equal(rt.weight,1)
    if(i===10*rate||i===34*rate||m.tumble.phase==='rise'&&m.tumble.elapsed===8)freeze()
    stepTumble(m,STEP/rate)
    m.x=Math.min(1.8,(i+1)*.075/rate)
  }
  assert.equal(activeRagdolls(),0)
  near(apex,m.tumble.maxHeight,.18)
  assert.ok(prev<.02&&low<.45,'missing landing or rise')
  close()
  return trace
}
for(const level of [0,1,2]){
  const regular=launch(level,1),slow=launch(level,2)
  assert.equal(slow.length,regular.length)
  for(let i=0;i<regular.length;i++)same(regular[i],slow[i],.002)
}
assert.ok(largestGap<.55,'physical landing drifted from combat: '+largestGap)

// The combat layer removes the tumble immediately when a killing hit lands.
// Retain momentum, even if this happens during the partial rise blend.
for(const tick of [12,31,46]){
  const {body:m,rt,draw,freeze,close}=rig()
  draw()
  tumbleHit(combat,m,0,{heavy:true})
  stepTumble(m,tick*STEP)
  const before=draw(),weight=rt.weight
  m.hp=0;m.dead=0;m.tumble=undefined
  same(draw(),before)
  near(rt.weight,weight)
  freeze()
  m.dead=.8
  const down=draw()
  assert.equal(rt.weight,1)
  assert.ok(down[1]<.58,'dead body returned to standing')
  close()
}

// Whole-frame skips and rewinding a replay use the same fixed physics steps
// as uninterrupted playback. Hero defeat has no Enemy or tumble record.
for(const kind of ['hero','lancer','astron']){
  const {body:m,rt,draw,freeze,close,rest}=rig(kind)
  draw()
  function advance(seconds){
    if(m){m.hp=0;m.dead=seconds}
    return draw(m?{}:{defeat:seconds,angle:Math.PI/2})
  }
  same(advance(0),rest)
  const seek=advance(.75)
  assert.ok(seek[4]<rest[4]*.7,kind+' did not fall')
  freeze(m?{}:{defeat:.75})
  same(advance(0),rest)
  let regular
  for(let tick=1;tick<=45;tick++)regular=advance(tick*STEP)
  same(regular,seek,.003)
  assert.equal(rt.weight,1)
  advance(kind==='hero'?1.1:1.33)
  close()
  assert.equal(activeRagdolls(),0)
}
{
  const first=rig(),second=rig('hero')
  tumbleHit(combat,first.body,0,{heavy:true})
  first.draw({reset:true})
  second.draw({defeat:.12,reset:true})
  assert.equal(activeRagdolls(),2)
  first.body.broken=.4
  first.draw()
  assert.equal(activeRagdolls(),1)
  second.draw()
  assert.equal(activeRagdolls(),0)
  first.close();second.close()
}
for(const [kind,rapier] of [['lancer',null],['hound',R]]){
  const {body:m,draw,close,rt}=rig(kind,rapier)
  m.hp=0;m.dead=.35
  draw()
  assert.equal(rt.active,false)
  close()
}
assert.equal(activeRagdolls(),0)
console.log('Ragdoll runtime: 3 launches × 2 speeds, '+paused+' frozen samples, max landing offset '+
  largestGap.toFixed(3)+'m, midair deaths, hero, boss, rewind, interrupts and cleanup passed')
