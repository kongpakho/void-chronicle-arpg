import assert from 'node:assert/strict'
import * as T from 'three'
import {Duel,emptyInput,enemy,STEP} from '../../src/three/echo/combat.ts'
import {worldEffects} from '../../src/three/echo/worldEffects.ts'
import {worldEvents} from '../../src/three/echo/worldEvents.ts'
import {worldPool} from '../../src/three/echo/worldPool.ts'
import {presets} from '../../src/three/echo/worldPresets.ts'
import {effects,loadEffect} from '../../vendor/00gamedevs/index.js'

assert.equal(effects.length,109)
assert.equal(new Set(effects.map(e=>e.id)).size,109)
for(const item of effects){
  const fx=(await loadEffect(item.id)).default()
  assert.equal(typeof fx.update,'function',item.id)
  if(item.requiredRenderHook)assert.equal(typeof fx.render,'function',item.id)
  if(item.integrationType==='scene-object')assert(fx.group.isObject3D)
  fx.dispose()
}

const scene=new T.Scene(),halo=new T.Texture()
halo.addEventListener('dispose',()=>assert.fail('world pool must not own the stage halo'))
const pool=worldPool(scene),point={x:1,z:2}
await pool.prepare()
for(const id of Object.keys(presets)){
  pool.begin(2)
  pool.sample(id,id,point,0,.2,.4,.3,3)
  pool.finish()
  const active=scene.children.filter(o=>o.visible)
  assert.equal(active.length,1,id)
  assert(scene.children.length<=8)
  active[0].updateMatrixWorld()
  active[0].traverseVisible(o=>{
    assert(o.matrixWorld.elements.every(Number.isFinite))
    if(o.material?.transmission)assert.equal(o.material.visible,false)
  })
}
pool.reset()
assert.equal(scene.children.length,0)

const g=new Duel(31),fx=worldEffects(scene,halo)
g.setWeapon('sword')
const m=enemy('lancer',g.hero.x,g.hero.z-2,0)
m.hp=5000;m.speed=0
g.enemies=[m]
g.mode='fight'
const trace={type:'line',reach:3.9,radius:.64,yaw:0,x:m.x,z:m.z,time:STEP,full:1}
m.warning=trace
g.step(emptyInput())
const impact=g.events.find(e=>e.kind==='cast')
assert.equal(impact.trace.reach,3.9)
trace.reach=90
assert.equal(impact.trace.reach,3.9)
const snap=structuredClone(g.events)
await fx.prepare()
fx.step(g);fx.draw(g,STEP,false)
assert.deepEqual(g.events,snap)
const beam=scene.getObjectByName('世界特效 / ray')
assert(beam?.visible)
assert(Math.abs(beam.children[0].position.z*beam.scale.z*2-3.9)<1e-6)
const brush=scene.getObjectByName('戰場光跡')
const geometry=brush.children[0].geometry
const check=()=>{
  const count=geometry.getAttribute('position').updateRanges[0].count/3
  assert(count<=geometry.attributes.position.count)
  assert(geometry.drawRange.count<=geometry.index.count)
  assert(geometry.index.array.subarray(0,geometry.drawRange.count).every(i=>i<count))
  assert(geometry.attributes.position.array.subarray(0,count*3).every(Number.isFinite))
}
check()
const frozen=geometry.attributes.position.array.slice()
fx.draw(g,.1,false)
assert.deepEqual(frozen,geometry.attributes.position.array)
fx.draw(g,STEP,true)
assert(scene.children.every(o=>!o.visible))
scene.userData.echoLowPower=true
fx.draw(g,STEP,false)
assert(brush.visible&&!beam.visible)
scene.userData.echoLowPower=false
g.events=[]
g.time+=1
fx.draw(g,STEP,false)
assert(!beam.visible)

// A crowd must not evict the boss cue. All transforms and memory stay bounded.
const active=()=>scene.children.filter(o=>o.visible&&o!==brush)
const events=worldEvents()
g.emit('quake',point,0,3,'astron')
for(let i=0;i<100;i++)g.emit('drop',{x:i/1.2,z:1},0,0,'hound')
events.step(g)
assert.equal(events.live.length,8)
assert.equal(events.live[0].id,'abyss')
fx.step(g);fx.draw(g,STEP,false)
check()
assert.equal(active().length,3)
m.warning=trace
fx.draw(g,STEP,false)
assert.equal(active().length,1)
fx.reset()
assert.equal(scene.children.length,0)

g.events=[]
g.astral={effect:{style:'shift',tick:12,x:1,z:2}}
events.reset()
events.step(g)
assert.deepEqual(events.live.map(e=>e.id),['stars','bolt'])
g.time+=STEP;events.step(g)
assert.equal(events.live.length,2)
g.astral=undefined;g.time+=2;g.health-=10;events.step(g)
g.health+=5;events.step(g)
assert.equal(events.live[0].id,'heal')
const late=worldEffects(scene,halo)
const loading=late.prepare()
late.reset();await loading
assert.equal(scene.children.length,0)
console.log('109 factories, world pool, warning endpoints, priority, quality, cleanup and healing passed')
