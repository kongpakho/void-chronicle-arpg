// Exercise the production skeleton and its two independent grip solvers.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
const {techniqueFor}=await import('../../src/three/echo/techniques.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo')
const right=hero.root.getObjectByName('hand_r'),left=hero.root.getObjectByName('hand_l')
const head=hero.root.getObjectByName('Head')
const tip=new T.Vector3(),heel=new T.Vector3(),other=new T.Vector3(),aux=new T.Vector3(),off=new T.Vector3()
const look={skin:2,gems:[1,2,3,1],legendary:[true,true,true,true],set:2}
hero.setGear(fittingSet(3))
hero.setFinery(look)
echo.setFinery(look)
let time=0,contacts=0

function draw(f,dt=STEP){
  time+=dt
  for(const actor of [hero,echo])actor.update(f,time,dt)
  hero.blade(tip,heel)
  echo.blade(other,aux)
  assert.ok(tip.distanceTo(other)<1e-5&&heel.distanceTo(aux)<1e-5,'echo diverged')
  const dual=f.weapon==='twins'
  assert.equal(hero.offBlade(off,aux),dual)
  if(dual){
    assert.equal(echo.offBlade(other,aux),true)
    assert.ok(off.distanceTo(other)<1e-5,'off-hand desynchronized')
  }
}

for(const weapon of weaponIds){
  const styles=new Set()
  for(let slot=0;slot<4;slot++){
    const combo=slot%3
    const skill=techniqueFor(weapon,slot),quick=weapons[weapon].combo[combo]
    const f={...frame(0,0),weapon,yaw:0}
    time+=1
    for(let i=0;i<=quick.hit+3;i++){
      draw({...f,age:i*STEP,pose:'swing',combo,art:'quick',hit:i===quick.hit,
        contactAt:quick.hit*STEP,duration:quick.ticks*STEP})
    }
    const mount=right.children.find(n=>n.isGroup)
    const last=tip.clone()
    const path=[]
    for(let i=0;i<skill.ticks;i++){
      const move={...f,age:i*STEP,pose:'cast',weaponSkill:weapon,technique:slot,
        duration:skill.ticks*STEP,contactAt:skill.hits[0]*STEP,chained:slot!==3}
      draw(move)
      const label=weapon+'/'+slot+' at '+i
      assert.ok(tip.distanceTo(last)<(i===0?.05:2.1),'discontinuous transition '+label)
      assert.equal(right.children.find(n=>n.isGroup),mount)
      const skull=head.localToWorld(new T.Vector3(0,.13,0))
      const butt=mount.localToWorld(new T.Vector3(0,weapon==='spear'?-.65:-.3,0))
      const near=new T.Line3(butt,tip).closestPointToPoint(skull,true,other)
      assert.ok(skull.distanceTo(near)>.15,'weapon through head '+label)
      assert.ok(new T.Box3().setFromObject(mount,true).min.y>=-.006,'weapon through floor '+label)
      if(weapon==='spear'||weapon==='greatsword'){
        const hand=left.localToWorld(new T.Vector3(0,.09,.012))
        const hold=mount.localToWorld(new T.Vector3(0,weapon==='spear'?-.168:-.184,0))
        assert.ok(hand.distanceTo(hold)<.008,'detached grip '+label)
      }
      last.copy(tip)
      if(skill.hits.includes(i)){
        contacts++
        path.push(tip.toArray().map(n=>n.toFixed(2)).join(','))
        if(skill.shape==='line'||skill.shape==='dash'){
          assert.ok(tip.z>1.4&&Math.abs(tip.x)<.35,'missed forward hit '+label)
        }
        const second=off.clone()
        draw(move,0)
        assert.ok(last.distanceTo(tip)<1e-5,'unstable hit stop '+label)
        if(weapon==='twins')assert.ok(second.distanceTo(off)<1e-5)
      }
    }
    styles.add(path.join('/'))
    draw({...f,pose:'idle',age:0})
    assert.ok(last.distanceTo(tip)<.45,'abrupt recovery '+weapon+'/'+slot)
  }
  assert.equal(styles.size,4,'overlapping technique paths for '+weapon)
}
console.log('20 techniques, '+contacts+' contacts, equipment, echo sync, chained entries and recoveries verified')
