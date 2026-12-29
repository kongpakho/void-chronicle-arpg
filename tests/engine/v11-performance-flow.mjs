import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import R from '@dimforge/rapier3d-compat'
import {emptyInput,dist,face,HZ,STEP} from '../../src/three/echo/combat.ts'
import {sparringPractice} from '../../src/three/echo/sparring.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'
import {previewEvolution} from '../../src/three/echo/evolution.ts'
import {astral} from '../../src/three/echo/astral.ts'

// Node needs the same extension resolution as the Vite entry point. The
// flight and fall tests use the production actor and actual skinned model.
const src=new URL('../../src/three/echo/',import.meta.url)
const assets=new URL('../../public/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(src.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
const {parseMocap,loadMocap,mocapFrames}=await import('../../src/three/echo/mocapMotion.ts')
const {activeRagdolls}=await import('../../src/three/echo/ragdollRuntime.ts')
hook.deregister()

// This is a headless pose check. Only canvas drawing and texture sampling
// are omitted. No substitutions for GLTFLoader, skeletons, clips or physics.
const noop=()=>{},gradient=()=>({addColorStop:noop})
const paint=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:tag=>{
  assert.equal(tag,'canvas')
  return {getContext:()=>paint}
}}
const texture=new T.Texture()
const bytes=await readFile(new URL('knight.glb',assets))
const knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
assert.ok(knight.animations.some(c=>c.name==='Jog_Fwd_Loop'))
const source=JSON.parse(await readFile(new URL('mocap.json',assets),'utf8'))
const capture=parseMocap(source)
assert.ok(capture?.clips.strike)
const {run,walk,strike}=capture.clips
for(const clip of [run,walk,strike]){
  assert.ok(clip.source&&mocapFrames(clip)>20)
}
// Exercise the real load failure path without contacting any remote server.
const noCapture=await loadMocap(new URL('missing-motion.json',assets).href)
assert.equal(noCapture,undefined)
assert.equal(parseMocap({version:1,clips:{walk}}),undefined)
const strideOnly=parseMocap({version:1,clips:{run,walk}})
assert.ok(strideOnly&&!strideOnly.clips.strike)
await R.init()

function artFor(mocap,rapier){
  const art=new Art()
  art.mocap=mocap
  art.rapier=rapier
  art.models.knight=knight
  for(const name of ['steel','cloth','rock','leather','rust','stone'])
    art.textures[name]={map:texture,normalMap:texture,roughnessMap:texture}
  return art
}

// Match the practice loadout. From here on all damage and CC come from input.
function scenario(){
  const g=sparringPractice()
  g.outfit=fittingSet(3)
  g.astral=astral(g.outfit)
  g.finery=previewEvolution(0)
  g.setTechnique(0,1)
  g.technique.energy=100
  return g
}
function input(g,i){
  const m=g.enemies[0],k=emptyInput()
  if(i===0)k.weaponSkill=true
  if(i>=90&&i<130){k.x=1;k.walk=true}
  if(i>=130&&i<165)k.x=-1
  if(i>=165&&m.hp){
    if(dist(g.hero,m)>1.5){const yaw=face(g.hero,m);k.x=Math.sin(yaw);k.z=Math.cos(yaw)}
    if(g.hasEcho)k.echo=true
    if(i>450&&g.technique.energy>=100)k.ultimate=true
    else if(!g.technique.cooldown&&g.technique.combo>=2)k.technique=true
    else if(!g.astral.cooldown)k.astral=true
    else k.attack=true
  }
  return k
}
function probe(body){
  const get=name=>body.root.getObjectByName(name)
  const mesh=get('SuperHero_Male')
  assert.ok(mesh.isSkinnedMesh&&get('Head').isBone)
  const vert=new T.Vector3()
  return ()=>{
    body.root.updateMatrixWorld(true)
    const y=get('Head').matrixWorld.elements[13]
    mesh.getVertexPosition(0,vert).applyMatrix4(mesh.matrixWorld)
    assert.ok(Number.isFinite(y+vert.length()))
    return y
  }
}

function replay(art){
  const g=scenario(),h=g.hero,m=g.enemies[0],trace=[],poses={},heights={}
  const hero=art&&actor(art,texture,'hero'),enemy=art&&actor(art,texture,'lancer')
  const head=enemy&&probe(enemy)
  const joints=['spine_02','upperarm_l','calf_l','hand_r'].map(name=>hero?.root.getObjectByName(name))
  hero?.setWeapon(g.weaponId)
  hero?.setGear(g.outfit)
  hero?.setFinery(g.finery)
  let killed=0,firstSwing=false
  for(let i=0;i<30*HZ&&g.mode!=='won'&&g.mode!=='lost';i++){
    g.step(input(g,i))
    hero?.update(h,g.time,STEP,undefined,g.court)
    enemy?.update(m,g.time,STEP,m,g.court)
    const phase=m.tumble?.phase
    trace.push([g.mode,g.health,h.x,h.z,h.yaw,h.pose,h.age,g.technique.energy,m.x,m.z,m.hp,m.dead,
      m.resolve,m.broken,phase,m.tumble?.height,g.events.map(e=>[e.kind,e.x,e.z,e.value])])
    g.events.length=0
    if(!hero)continue
    if(!m.hp&&!killed)killed=i+1
    const y=head()
    if(i===0)heights.start=y
    if(i<90){
      const falling=['air','down','rise'].includes(phase)
      assert.equal(activeRagdolls(),Number(!!art.rapier&&falling),'first launch at tick '+(i+1))
      if(phase==='air')heights.peak=Math.max(heights.peak??0,y)
      if(phase==='down')heights.down=y
      if(phase==='ready')heights.ready??=y
    }
    if(killed&&i+1===killed+45)assert.equal(enemy.root.visible,!!art.rapier)
    if(killed&&i+1===killed+30){
      assert.ok(enemy.root.visible)
      assert.equal(activeRagdolls(),Number(!!art.rapier))
      heights.death=y
    }
    const sample=()=>joints.map(b=>b.quaternion.clone().normalize())
    if(i===115||i===155){
      assert.equal(h.pose,'run')
      poses[i===115?'walk':'run']=sample()
    }
    if(!firstSwing&&h.pose==='swing'&&h.art==='quick'&&!h.combo){
      const age=Math.round(h.age/STEP)
      if(age===11){assert.equal(h.contactAt,11*STEP);assert.ok(h.hit)}
      if(age===5||age>=10&&age<=14||age===20)poses[age]=sample()
      if(age===20)firstSwing=true
    }
  }
  assert.equal(g.mode,'won')
  assert.equal(m.hp,0)
  if(art){
    assert.ok(heights.peak>heights.start+.3&&heights.down<.9&&heights.ready>1.2&&heights.death<.9)
    // Victory precedes the corpse timeout. In the physics-only replay, let
    // the rendering clock continue after the duel. In the full replay,
    // leave the scene with a live body to exercise early teardown instead.
    assert.equal(activeRagdolls(),Number(!!art.rapier))
    if(art.rapier&&!art.mocap){
      const deathTime=g.time-m.dead
      assert.ok(m.dead<1.35)
      for(let tick=Math.round(m.dead*HZ)+1;tick<=1.35*HZ;tick++){
        m.dead=tick/HZ
        enemy.update(m,deathTime+m.dead,STEP,m,g.court)
        assert.equal(enemy.root.visible,m.dead<1.35)
        assert.equal(activeRagdolls(),Number(m.dead<1.35))
      }
      assert.equal(activeRagdolls(),0)
    }
    hero.resetPhysics()
    enemy.resetPhysics()
    assert.equal(activeRagdolls(),0)
    const next=scenario(),target=next.enemies[0]
    enemy.update(target,0,STEP,target,next.court)
    assert.ok(enemy.root.visible&&head()>1.2)
    assert.equal(activeRagdolls(),0)
  }
  return {trace,poses,heights,killed}
}
const base=replay()
function check(mocap,rapier){
  const result=replay(artFor(mocap,rapier))
  assert.deepEqual(result.trace,base.trace,'actor updates changed the duel')
  return result
}
const fallback=check(noCapture),physics=check(noCapture,R),motion=check(capture)
const partial=check(strideOnly),full=check(capture,R)
function delta(a,b,key){
  return T.MathUtils.radToDeg(Math.max(...a.poses[key].map((q,i)=>q.angleTo(b.poses[key][i]))))
}
const angles={}
for(const key of ['walk','run']){
  angles[key]=delta(full,physics,key)
  assert.ok(angles[key]>1&&delta(full,motion,key)<.001)
}
for(const key of [5,20]){
  angles[key]=delta(full,partial,key)
  assert.ok(angles[key]>1&&delta(full,motion,key)<.001)
}
for(let age=10;age<=14;age++)assert.ok(delta(full,partial,age)<.001,'strike changed the contact window')
for(const [a,b] of [[full,motion],[physics,fallback]]){
  assert.ok(['peak','down','death'].some(key=>Math.abs(a.heights[key]-b.heights[key])>.05))
}

function defeat(){
  const g=scenario(),hero=actor(artFor(capture,R),texture,'hero')
  hero.setWeapon(g.weaponId)
  const head=probe(hero)
  for(let i=0;i<60*HZ&&g.mode!=='lost';i++){
    const k=emptyInput()
    if(i<35)k.x=1
    g.step(k)
    g.events.length=0
    if(g.health>0&&g.health<=12)hero.update(g.hero,g.time,STEP,undefined,g.court)
  }
  assert.equal(g.mode,'lost')
  assert.equal(g.health,0)
  assert.equal(activeRagdolls(),0)
  const angle=face(g.enemies[0],g.hero)
  for(let i=0;i<1.1*HZ;i++){
    hero.update(g.hero,g.time+i*STEP,STEP,undefined,g.court,i*STEP,angle)
    assert.equal(activeRagdolls(),1)
    if(!i)assert.ok(head()>1.2)
  }
  const fallen=head()
  assert.ok(fallen<.9)
  hero.resetPhysics()
  assert.equal(activeRagdolls(),0)
  const next=scenario()
  hero.update(next.hero,0,STEP,undefined,next.court)
  assert.ok(head()>1.2)
  return fallen
}
const fallen=defeat()
const round=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,+v.toFixed(2)]))
console.log('v11 performance flow OK', {ticks:base.trace.length,kill:full.killed,degrees:round(angles),
  height:round({...full.heights,fallen}),fallback:round(fallback.heights)})
