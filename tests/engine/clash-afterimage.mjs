// Compare frozen world-space vertices with the actual GLB, not a substitute
// posed rig. Canvas operations alone are stubbed for the offline test.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Duel,emptyInput,STEP} from '../../src/three/echo/combat.ts'
import {Clash} from '../../src/three/echo/clash.ts'
import {clashAfterimage} from '../../src/three/echo/clashAfterimage.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(specifier,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(specifier))specifier+='.ts'
  return next(specifier,context)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
hooks.deregister()
const noop=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(obj,key)=>obj[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const reduced={matches:false}
globalThis.matchMedia=()=>reduced
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const art=new Art(),texture=new T.Texture()
for(const id of ['cloth','leather'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}
art.models.knight=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const scene=new T.Scene(),hero=actor(art,texture,'hero')
scene.add(hero.root)
const trail=clashAfterimage(scene,hero)
const all=()=>scene.children.filter(o=>o.name==='Clash afterimage')
const visible=()=>all().filter(o=>o.visible)
const duel=new Duel()
duel.step({...emptyInput(),dash:true})
trail.cue({kind:'dash'})
trail.draw(duel,STEP,false)
assert.equal(all().length,0)

const game=new Clash()
let t=0
function tick(keys={}){
  game.step({...emptyInput(),...keys})
  for(const e of game.events)trail.cue(e)
  game.events.length=0
  hero.update(game.hero,t+=STEP,STEP)
  trail.draw(game,STEP,false)
}
tick({attack:true})
assert.equal(all().length,0)
tick({x:1,dash:true})
const first=visible()[0]
assert(first&&first.material.transparent&&!first.material.depthWrite)
const frozen=first.geometry.attributes.position.array.slice()
assert(frozen.every(Number.isFinite)&&first.geometry.attributes.normal.array.every(Number.isFinite))
assert(first.geometry.index.array.every(i=>3*i<frozen.length))
const point=new T.Vector3(),actual=new T.Vector3()
function matches(world){
  for(let i=0;i<frozen.length;i+=3)if(point.fromArray(frozen,i).distanceToSquared(world)<1e-9)return true
  return false
}
hero.root.updateMatrixWorld(true)
for(const name of ['Armour steel','Star mantle','Horsehair']){
  const source=hero.root.getObjectByName(name)
  const n=source.geometry.attributes.position.count
  for(const i of [0,Math.floor(n/2),n-1]){
    source.getVertexPosition(i,actual).applyMatrix4(source.matrixWorld)
    assert(matches(actual),name+' left its captured pose')
  }
}
hero.blade(actual,new T.Vector3())
assert(first.geometry.attributes.ink.array.some(i=>i>0))
// The two bevels meet less than a millimetre from the centre of the tip.
assert(frozen.some((_,i)=>!(i%3)&&point.fromArray(frozen,i).distanceToSquared(actual)<1e-6))
const dim=first.material.uniforms.gain.value
game.incoming(game.enemies[0])
assert(game.events.some(e=>e.kind==='evade'))
tick()
assert.equal(visible().length,1)
assert(first.material.uniforms.gain.value>dim)
for(let i=0;i<5;i++)tick()
assert.deepEqual(first.geometry.attributes.position.array,frozen)
assert(first.material.uniforms.age.value>0)
tick({tap:true})
assert.equal(game.hero.empowered,true)
for(let i=0;i<6;i++)tick()
assert(visible().length>=2&&all().length<=3)
scene.userData.echoLowPower=true
trail.cue({kind:'flashcut'})
trail.draw(game,STEP,false)
assert.equal(visible().length,1)
trail.draw(game,STEP,true)
assert.equal(visible().length,0)
scene.userData.echoLowPower=false
game.hero.art='quick';game.hero.empowered=false
for(const e of [{kind:'blade',art:'verdict'},{kind:'intercept'},{kind:'flashcut'}]){
  trail.cue({...e,ghost:true})
  trail.draw(game,STEP,false)
  assert.equal(visible().length,0)
  trail.cue(e);trail.draw(game,STEP,false)
  assert.equal(visible().length,1)
  trail.draw(game,.33,false)
  assert.equal(visible().length,0)
}
reduced.matches=true
trail.cue({kind:'evade'});trail.draw(game,STEP,false)
assert.equal(visible().length,0)
reduced.matches=false
trail.cue({kind:'intercept'});trail.draw(game,STEP,false)
trail.clear()
assert.equal(visible().length,0)
assert(all().length<=3)
console.log('Clash afterimages: frozen armour, mantle, plume and sword; evade, flashcut, verdict, intercept, pooling and reduced motion passed')
