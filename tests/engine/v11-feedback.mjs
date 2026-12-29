import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {Duel,frame,enemy,emptyInput,STEP} from '../../src/three/echo/combat.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'
import {techniqueFor} from '../../src/three/echo/techniques.ts'
import {cameraHit,hitStop,impactAt} from '../../src/three/echo/impact.ts'
import {channel,cuts,mixEvent} from '../../src/three/echo/battleMix.ts'
import {sparringPractice} from '../../src/three/echo/sparring.ts'
import {contactSparks} from '../../src/three/echo/contactSparks.ts'
import {bladeTrail} from '../../src/three/echo/bladeTrail.ts'
import {clashAfterimage} from '../../src/three/echo/clashAfterimage.ts'
import {atmosphere} from '../../src/three/echo/atmosphere.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,c)
}})
const {effects}=await import('../../src/three/echo/effects.ts')
hook.deregister()
const motion={matches:false}
globalThis.matchMedia=query=>query.includes('reduced-motion')?motion:{matches:false}
const noop=()=>{},gradient=()=>({addColorStop:noop})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}

// Simulate the actual hit timelines. The accumulated freeze of eight blades
// must not exceed the budget for one ultimate with just two contacts.
function run(id,slot,chained=false){
  const g=new Duel(),m=enemy('lancer',0,1.4,999)
  g.hero=frame(0,0);g.setWeapon(id);g.setTechnique(slot===3?0:slot,1)
  m.hp=m.max=10000;m.speed=0;g.enemies=[m]
  const spec=techniqueFor(id,slot)
  g.technique.energy=100
  if(chained){g.technique.combo=10;g.technique.window=60}
  for(let i=0;i<spec.ticks;i++){
    g.step({...emptyInput(),technique:i===0&&slot!==3,ultimate:i===0&&slot===3})
  }
  const hits=g.events.filter(e=>e.kind==='hit')
  assert.equal(hits.length,spec.hits.length)
  for(const [i,e] of hits.entries()){
    assert.equal(e.technique,slot)
    assert.equal(e.chained,chained)
    assert.equal(e.tint,spec.color)
    assert.equal(e.pulse,i)
    assert.equal(e.pulses,hits.length)
    const {strength,accent,yaw}=cameraHit(e)
    assert(Number.isFinite(yaw)&&strength>0&&strength<.14)
    assert(i===hits.length-1?accent>0&&accent<.06:accent===0)
  }
  const total=hits.reduce((n,e)=>n+hitStop(e),0)
  assert(total>0&&total<=.143)
  return {total,event:hits.at(-1),g}
}
for(const id of weaponIds){
  const ult=run(id,3)
  for(const slot of [0,1,2]){
    const ordinary=run(id,slot),chain=run(id,slot,true)
    assert(ordinary.total<chain.total&&chain.total<ult.total)
    assert(cameraHit(ordinary.event).strength<cameraHit(chain.event).strength)
    assert(cameraHit(chain.event).strength<cameraHit(ult.event).strength)
  }
}
const {event,g}=run('spear',3)
assert.equal(cameraHit({...event,blocked:true}).accent,0)
assert.equal(cameraHit({...event,ghost:true}).accent,0)

// Use a rigid plane to isolate pooling. The real GLB is covered in
// clash-afterimage.mjs and v11-weapon-motion.mjs.
{
  const root=new T.Group(),scene=new T.Scene(),bone=new T.Bone()
  const shell=new T.SkinnedMesh(new T.PlaneGeometry())
  shell.name='Armour steel'
  shell.add(bone);shell.bind(new T.Skeleton([bone]));root.add(shell)
  const fx=clashAfterimage(scene,{root})
  const visible=()=>scene.children.filter(o=>o.visible)
  fx.cue({...event,pulse:0});fx.draw(g,STEP,false)
  assert.equal(visible().length,0)
  fx.cue(event);fx.draw(g,STEP,false)
  assert.equal(visible().length,1)
  assert.equal(visible()[0].material.uniforms.tail.value.getHex(),event.tint)
  fx.draw(g,.3,false)
  assert.equal(visible().length,0)
  motion.matches=true
  fx.cue(event);fx.draw(g,STEP,false)
  assert.equal(visible().length,0)
  motion.matches=false
}

function workload(low,dt){
  const scene=new T.Scene()
  scene.userData.echoLowPower=low
  const sparks=contactSparks(scene)
  for(let i=0;i<8;i++)sparks.add({...event,x:i,contact:{x:i,z:0,y:1}})
  sparks.draw(dt,false,low)
  const spray=scene.getObjectByName('Steel contacts')
  const grains=spray.geometry.drawRange.count/6
  assert(spray.geometry.attributes.position.array.every(Number.isFinite))
  const trail=bladeTrail(scene,false)
  const f={...frame(0,0),pose:'swing',age:.06,duration:.42,weapon:'sword'}
  for(let i=0;i<3;i++){
    f.age+=STEP
    trail.draw({blade:(tip,heel)=>{tip.set(i,1,2);heel.set(i,1,0)}},f,dt)
  }
  const strip=scene.getObjectByName('Solar blade').geometry
  const size=strip.attributes.position.updateRanges[0].count/3
  assert.equal(strip.attributes.position.getX(size-1),2)
  // The star instancer uploads only the occupied prefix, once per live frame.
  const fx=effects(scene),game=new Duel()
  const pool=scene.children.find(o=>o.isInstancedMesh&&o.instanceMatrix.count===270)
  const version=pool.instanceMatrix.version
  fx.draw(game,dt,0,-1)
  assert.equal(pool.instanceMatrix.version,version)
  for(let i=0;i<6;i++)fx.add({...event,kind:'quake'})
  game.mode='fight';game.time=STEP
  fx.draw(game,dt,STEP,-1)
  assert.equal(pool.instanceMatrix.updateRanges[0].count,pool.count*16)
  assert.equal(pool.instanceColor.updateRanges[0].count,pool.count*3)
  return [grains,strip.drawRange.count/3,pool.count]
}
const high=workload(false,STEP),low=workload(true,STEP),slow=workload(true,.045)
high.forEach((n,i)=>assert(n>low[i]&&low[i]>slow[i]&&slow[i]>0))

// Capture requested render target sizes without a GPU. This checks work
// submitted, not elapsed frame time, and exercises a live preset change.
const rendered=[]
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
const renderer={
  domElement:{dataset:{quality:'full'}},getDrawingBufferSize:v=>v.set(1920,1080),
  getContext:()=>({getInternalformatParameter:()=>[2,4]}),
  extensions:{has:()=>true},capabilities:{maxSamples:4},
  setRenderTarget(t){this.target=t},
  render(obj){rendered.push({area:this.target?this.target.width*this.target.height:0,
    samples:obj.material?.uniforms?.lensSamples?.value})},
}
const screen=atmosphere(renderer,scene,camera)
screen.render(2,11)
assert.equal(rendered.length,5)
const full=rendered[1].area
assert.equal(rendered[4].samples,12)
rendered.length=0
renderer.domElement.dataset.quality='balanced'
screen.render(2,11)
const balanced=rendered[1].area
assert(balanced<full*.45)
assert.equal(rendered[4].samples,6)
rendered.length=0
scene.userData.echoLowPower=true
screen.render(2,11)
assert.equal(rendered.length,1)
screen.dispose()

const signatures=new Set()
for(const weapon of weaponIds){
  const hit={kind:'hit',x:0,z:0,angle:0,value:24,force:.67,weapon}
  const layers=e=>{
    const layers=[]
    mixEvent(e,(name,gain,rate,delay=0)=>{
      assert.ok(name in cuts&&gain>0&&gain<1&&rate>0&&delay>=0)
      layers.push({name,gain,rate})
    })
    return layers
  }
  const start={...hit,weaponSkill:weapon,pulses:3,pulse:0}
  const last={...start,pulse:2}
  signatures.add(JSON.stringify(layers(hit)))
  assert.ok(layers(last)[0].gain>layers(start)[0].gain)
  assert.notEqual(channel(last),channel(start))
  assert.deepEqual(layers({...hit,blocked:true}),[])
  assert.equal(channel({...hit,ghost:true}),'echoHit')
}
assert.equal(signatures.size,weaponIds.length)

// A fall is audible only once, even at half speed. Contacts on the way
// down should follow the airborne rig rather than its standing shoulder.
for(const reduced of [true,false]){
  const g=sparringPractice(),m=g.enemies[0]
  if(reduced)g.slow(2)
  const floor=new T.Scene(),fx=effects(floor)
  const pool=floor.children.find(o=>o.isInstancedMesh&&o.instanceMatrix.count===270)
  let highest=0,landings=0,peak=0
  motion.matches=reduced
  for(let i=0;i<190;i++){
    g.step({...emptyInput(),weaponSkill:i===0})
    const contact=impactAt(m,0,.6,g.hero).contact.y
    if(m.tumble?.phase==='air')highest=Math.max(highest,contact)
    if(m.tumble?.phase==='down')assert(contact<.55)
    for(const e of g.events)if(e.kind==='land'){
      landings++
      assert.equal(m.tumble.phase,'down')
      assert.equal(e.value,0)
      assert.equal(hitStop(e),0)
      const layers=[]
      mixEvent(e,name=>layers.push(name))
      assert.deepEqual(layers,['thump','body'])
      fx.add(e)
    }
    g.events.length=0
    fx.draw(g,STEP,g.time)
    peak=Math.max(peak,pool.count)
  }
  assert.equal(landings,1)
  assert(highest>1.6)
  assert.equal(peak>0,!reduced)
  assert.equal(pool.count,0)
}
console.log('Feedback: 35 casts. Sparks / trail triangles / burst instances at full, low, low 45ms:',high,low,slow,
  'Glow target pixels at 1080p:',full,balanced)
