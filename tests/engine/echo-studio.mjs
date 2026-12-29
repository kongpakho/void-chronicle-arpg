import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {Duel,enemy,frame,emptyInput,STEP,MEMORY} from '../../src/three/echo/combat.ts'
import {RenderBudget} from '../../src/three/echo/pacing.ts'
import {bladeTrail} from '../../src/three/echo/bladeTrail.ts'
import {freshProfile,applyAction,skinNames} from '../../src/three/echo/progression.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,c)
}})
const {previewPose,clipsFor}=await import('../../src/three/echo/motion.ts')
const {effects}=await import('../../src/three/echo/effects.ts')
const {studioOutfit}=await import('../../src/three/echo/studioOutfit.ts')
hook.deregister()

// The viewer borrows the actual forge cap but never the user's unlocks.
// Feed the controls a tiny DOM double and observe only the centre actor.
{
  const profile=freshProfile()
  profile.gold=profile.shards=10000
  while(applyAction(profile,'forge:upgrade'))assert(profile.weapon<100)
  const max=profile.weapon
  assert(max>0)
  const buttons=skinNames.map(()=>({setAttribute(k,v){this[k]=v}}))
  const down={},up={},label={}
  const host={hidden:true,querySelectorAll:()=>buttons,querySelector:s=>({
    '#weaponDown':down,'#weaponUp':up,'#weaponLevel':label,
  })[s]}
  const applied=[]
  const outfit=studioOutfit(host,()=>({setSkin:(skin,rank)=>applied.push([skin,rank])}))
  for(const name of skinNames)assert(host.innerHTML.includes(name))
  assert.equal(label.value,'+0')
  assert(down.disabled&&!up.disabled)
  for(const model of ['hall','echo','warden','astron']){
    outfit.select(model)
    assert(host.hidden)
    buttons[1].onclick();up.onclick()
  }
  assert.equal(applied.length,0)
  outfit.select('hero')
  assert(!host.hidden)
  const first=outfit.stamp
  buttons[2].onclick()
  assert.notEqual(outfit.stamp,first,'a paused frame must redraw on a skin change')
  assert.deepEqual(applied.at(-1),[2,0])
  for(let n=1;n<=max;n++){
    const before=outfit.stamp
    up.onclick()
    assert.notEqual(outfit.stamp,before)
    assert.deepEqual(applied.at(-1),[2,n])
    assert.equal(label.value,'+'+n)
  }
  assert(up.disabled)
  up.onclick()
  assert.equal(applied.length,max+1)
  outfit.select('hound')
  outfit.select('twin')
  assert(!host.hidden)
  buttons[1].onclick()
  assert.deepEqual(applied.at(-1),[1,max])
  assert.deepEqual(buttons.map(b=>b['aria-pressed']),['false','true','false'])
  for(let i=0;i<=max;i++)down.onclick()
  buttons[0].onclick()
  assert.deepEqual(applied.at(-1),[0,0])
  assert(down.disabled&&!up.disabled)
  assert.equal(outfit.stamp,first)
}

// Single-step from the initial pose through the same three attacks as combat.
const duel=new Duel(),pose=frame(0,0),hits=[]
duel.enemies=[]
for(let i=0;i<96;i++){
  duel.control({...emptyInput(),attack:true})
  previewPose(pose,undefined,'attack',i*STEP,true)
  assert.equal(pose.pose,duel.hero.pose)
  assert.equal(pose.combo,duel.hero.combo)
  assert.equal(pose.hit,duel.hero.hit)
  assert.ok(Math.abs(pose.age-duel.hero.age)<1e-7)
  if(pose.hit)hits.push(i)
}
assert.deepEqual(hits,[11,40,72])
assert.ok(previewPose(pose,undefined,'attack',96*STEP,true))
assert.equal(pose.pose,'idle')
for(const kind of ['archer','oracle','warden','lancer','hound','astron']){
  const f=enemy(kind,0,0),m=enemy(kind,0,0)
  assert.ok(clipsFor(f).some(([id])=>id==='attack'))
  for(const phase of kind==='astron'?[1,2,3]:[1]){
    m.phase=f.phase=phase
    duel.warn(m)
    let i=0
    while(m.warning){
      previewPose(f,f,'attack',i*STEP)
      assert.equal(f.pose,m.pose)
      assert.ok(Math.abs(f.warning.time-m.warning.time)<1e-7)
      duel.advance(m)
      i++
      assert.ok(i<100)
    }
    previewPose(f,f,'attack',i*STEP)
    assert.equal(f.pose,'strike')
    assert.equal(f.warning,null)
    previewPose(f,f,'stagger',.32)
    assert.ok(f.stun>0)
    previewPose(f,f,'run',.6)
    assert.equal(f.stun,0)
    assert.equal(f.pose,'run')
  }
}

const budget=new RenderBudget()
const sample=(fps,seconds,hidden=false)=>{
  for(let i=0;i<fps*seconds;i++)budget.sample(1/fps,hidden)
}
budget.sample(.9,false)
sample(14,9,true)
sample(60,3)
assert.equal(budget.level,0)
sample(20,3)
assert.equal(budget.level,1)
sample(24,3)
assert.equal(budget.level,2)
sample(60,17)
assert.equal(budget.level,0)
sample(26,3)
sample(60,10)
assert.equal(budget.level,1,'a failed upgrade should back off')
budget.roomChanged()
sample(60,10)
assert.equal(budget.level,0)

// Even at 15 Hz the wrist can cross the body in one frame. Teleports,
// swapping timelines and despawning must still break the ribbon.
for(const echo of [false,true,'twin']){
  const scene=new T.Scene(),trail=bladeTrail(scene,echo)
  const ribbon=scene.children[0]
  const f={...frame(0,0),pose:'swing',age:.09,duration:.42}
  const actor={blade(tip,heel){
    const direction=f.age<.14?-1:1
    tip.set(f.x+2*direction,1,0);heel.set(f.x+direction,1,0)
  }}
  const draw=()=>{trail.draw(actor,f,1/15);f.age+=1/15}
  draw();draw()
  assert.ok(ribbon.visible)
  const original=Array.from(ribbon.geometry.attributes.position.array)
  trail.draw(actor,{...f,age:f.age-1/15},0)
  assert.ok(ribbon.geometry.drawRange.count>0)
  assert.deepEqual(Array.from(ribbon.geometry.attributes.position.array),original)
  assert.ok(original.every(Number.isFinite))
  f.x=6;draw()
  assert.ok(!ribbon.visible)
  f.warp=true;draw()
  assert.ok(!ribbon.visible)
  trail.clear()
}
// At 120 Hz each 60 Hz combat tick must still draw exactly once. Verify
// invalidation on seek, cancellation and a retry, using real texture versions.
const noop=()=>{}
const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),overlay=effects(scene),game=new Duel()
delete globalThis.document
const texture=scene.children.find(obj=>obj.material?.map?.isCanvasTexture).material.map
let version=texture.version
const paint=(i,cursor=-1)=>overlay.draw(game,STEP/2,i*STEP/2,cursor)
for(let i=0;i<60;i++)paint(i)
assert.equal(texture.version,++version)
for(let i=60;i<120;i+=2){
  game.step({...emptyInput(),attack:true})
  paint(i);paint(i+1)
  assert.equal(texture.version,++version)
}
for(const [i,cursor] of [[120,0],[121,1],[122,-1]]){
  paint(i,cursor)
  assert.equal(texture.version,++version)
}
overlay.reset()
paint(123)
assert.equal(texture.version,++version)
// Exercise real ability events through the Three.js effect pools, including
// simultaneous blades, the rewind clock and its detonation.
const effectsSeen=new Set()
const capacity=scene.children.length
for(const style of ['blade','shift','focus']){
  const g=Duel.practice(style)
  g.mode='fight'
  g.hero=frame(0,0)
  g.enemies[0]=enemy('astron',0,2.4,999)
  g.enemies[0].speed=0
  if(style==='blade'){
    g.step({...emptyInput(),parry:true})
    g.incoming(g.enemies[0])
  }
  g.history=Array.from({length:MEMORY},(_,i)=>({...frame(-1.5,1),hit:i%32===5}))
  overlay.reset()
  overlay.draw(g,STEP,0,120)
  for(let i=0;i<90;i++){
    g.step({...emptyInput(),echo:i===0,swap:i===1,attack:true})
    for(const e of g.events){
      effectsSeen.add(e.kind)
      overlay.add(e)
    }
    g.events.length=0
    overlay.draw(g,STEP,(i+1)*STEP)
    for(const obj of scene.children){
      if(!obj.visible)continue
      if(obj.isInstancedMesh)assert(obj.count<=obj.instanceMatrix.count)
      if(obj.geometry?.getAttribute('position')){
        assert(obj.geometry.getAttribute('position').array.every(Number.isFinite))
      }
    }
  }
  assert.equal(scene.children.length,capacity)
}
for(const effect of ['cleave','riposte','twin','swap','slow','rewind','detonate'])assert(effectsSeen.has(effect),effect)
console.log('Echo studio passed: hero and twin outfits, forge ranks, 3 contact frames, 6 enemy types, 3 boss phases, adaptive rendering, 3 blade trails, ground updates.')
