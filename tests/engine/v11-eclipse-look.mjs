import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {eclipsePractice,eclipseBosses} from '../../src/three/echo/eclipse.ts'
import {Duel} from '../../src/three/echo/combat.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {eclipseLook}=await import('../../src/three/echo/eclipseLook.ts')
hooks.deregister()
const glb=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const model=await new GLTFLoader().parseAsync(new Uint8Array(glb).buffer,'')
const scene=new T.Scene(),actors=new Map()
function obtain(id){
  if(!actors.has(id)){
    const root=clone(model.scene)
    scene.add(root)
    actors.set(id,{root})
  }
  return actors.get(id)
}
const fx=eclipseLook(scene,obtain)
const normal=new Duel(1)
fx.draw(normal,0,false)
assert.equal(scene.children.length,0,'ordinary duels allocate no effects')
const layer=()=>scene.getObjectByName('Eclipse')
const visible=(obj,test)=>{
  const result=[]
  obj.traverseVisible(n=>{if(test(n))result.push(n)})
  return result
}
const extras=()=>visible(scene,n=>n.name.startsWith('eclipse:'))
const marks=()=>visible(layer(),n=>n.material?.isShaderMaterial)
const debris=()=>visible(layer(),n=>n.isInstancedMesh)
const models=new Set(),colors=new Set()
for(const [index,boss] of eclipseBosses.entries()){
  const game=eclipsePractice(index,index%2===0)
  const rig=obtain(boss.kind).root
  const arms=game.eclipse.zones
  const line={type:'line',x:1,z:2,yaw:Math.PI/2,radius:.83,reach:5,time:1,full:2}
  arms.push(line)
  for(let i=0;i<4;i++)arms.push({type:'circle',x:i-2,z:0,radius:1.55,yaw:0,time:1,full:2,reach:0})
  fx.draw(game,0,false)
  assert.equal(extras().length,2)
  assert.ok(rig.getObjectByName('Head').children.some(n=>n.name.startsWith('eclipse:')))
  assert.ok(rig.getObjectByName('spine_03').children.some(n=>n.name.startsWith('eclipse:')))
  assert.equal(marks().length,5)
  const stripe=marks().find(n=>n.material.uniforms.lane.value)
  const u=stripe.material.uniforms
  colors.add(u.tint.value.getHex())
  assert.equal(u.charge.value,.5)
  assert.equal(u.coverA.value.z,game.court.blocks[0]?.r??0)
  assert.equal(stripe.scale.x,line.radius*2)
  assert.equal(stripe.scale.z,line.reach+.15)
  assert.ok(Math.abs(stripe.position.x-(line.x+(line.reach-.15)/2))<1e-5)
  game.enemies[0].phase=2
  arms.pop() // cancelled without reaching zero
  fx.draw(game,1,false)
  assert.equal(extras().length,3)
  assert.equal(marks().length,4)
  assert.equal(debris().length,0)
  game.enemies[0].phase=3
  arms.shift().time=0
  fx.draw(game,2,false)
  game.time=.12
  fx.draw(game,2.12,false)
  assert.equal(debris().length,1)
  assert.equal(extras().length,4)
  const faces=extras().flatMap(p=>p.children).map(n=>n.geometry.attributes.position.count)
  models.add(faces.join(','))
  for(const n of visible(layer(),n=>n.geometry))
    assert.ok(n.geometry.attributes.position.array.every(Number.isFinite))
  fx.draw(game,3,true,true)
  assert.equal(debris().length,0)
  assert.equal(marks().length,3,'reduced effects preserve active hits')
  const pose=extras().map(p=>p.rotation.z)
  fx.draw(game,5,true,true)
  assert.deepEqual(extras().map(p=>p.rotation.z),pose)
  fx.draw(normal,6,false)
  assert.equal(layer().visible,false)
  assert.equal(extras().length,0)
  fx.draw(game,7,false)
  assert.equal(extras().length,4)
  fx.reset()
  assert.equal(extras().length,0)
}
assert.equal(models.size,5)
assert.equal(colors.size,5)
assert.equal(layer().children.filter(n=>n.name==='Eclipse court').length,3)
console.log('Eclipse visuals passed: five GLB outfits, three phases, circle/line pool, cover, impact, low motion and reset')
