// Exercise the actual actor, cached weapon meshes and sockets. Only browser
// canvas texture painting is stubbed.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {fittingSet,sigilColors} from '../../src/three/echo/gear.ts'
import {gearWake} from '../../src/three/echo/gearWake.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'
import {previewEvolution} from '../../src/three/echo/evolution.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const glb=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(glb).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}
const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo')
const right=hero.root.getObjectByName('hand_r')
const ornaments=a=>a.root.getObjectsByProperty('name','Weapon finery')
const sockets=()=>hero.root.getObjectsByProperty('isGroup',true).filter(g=>g.name.startsWith('Gem socket '))
const vanilla={skin:0,gems:[-1,-1,-1,-1],legendary:[false,false,false,false],set:0}
const f=frame(0,0),tip=new T.Vector3(),heel=new T.Vector3(),again=new T.Vector3(),baseTip=new T.Vector3()
const update=()=>{
  hero.update(f,0,STEP)
  echo.update(f,0,STEP)
}
let disposed=0
texture.addEventListener('dispose',()=>disposed++)
for(const id of weaponIds){
  f.weapon=id
  hero.setWeapon(id);echo.setWeapon(id)
  hero.setFinery(vanilla);echo.setFinery(vanilla)
  update()
  const weapon=right.children.find(g=>g.isGroup)
  const before=weapon.children.map(m=>[m,m.material,m.material.color.getHex(),m.geometry])
  const palettes=new Set()
  for(const skin of [0,1,2,3]){
    const look={...vanilla,skin}
    hero.setFinery(look);echo.setFinery(look)
    update()
    hero.blade(tip,heel);echo.blade(again,baseTip)
    assert.ok(tip.distanceTo(again)<1e-5&&heel.distanceTo(baseTip)<1e-5)
    const mounts=ornaments(hero)
    assert.equal(mounts.length,!skin?0:id==='twins'?2:1)
    assert.equal(mounts.length,ornaments(echo).length)
    for(const mount of mounts){
      const real=mount.parent.children.find(g=>g.isGroup&&g!==mount)
      assert.ok(real.position.equals(mount.position)&&real.quaternion.equals(mount.quaternion))
    }
    for(const [m,base,color,geometry] of before){
      assert.equal(m.geometry,geometry)
      assert.equal(base.color.getHex(),color,'shared materials must not be tinted')
    }
    palettes.add(weapon.children.map(m=>m.material.color.getHex()).join())
    hero.setFinery(structuredClone(look))
    update()
    assert.ok(mounts.every((x,i)=>ornaments(hero)[i]===x))
  }
  assert.equal(palettes.size,4)
  const painted=before.filter(([m,original])=>m.material!==original)
  let released=false,freed=false
  painted[0][0].material.addEventListener('dispose',()=>released=true)
  ornaments(hero)[0].children[0].children[0].geometry.addEventListener('dispose',()=>freed=true)
  hero.setFinery(vanilla)
  update()
  assert.ok(released&&freed)
  assert.equal(ornaments(hero).length,0)
  for(const [m,base] of before)assert.equal(m.material,base)
}

const items=fittingSet(3,1)
const look=previewEvolution(2,1)
hero.setFinery(look)
hero.setGear(items)
update()
assert.equal(sockets().length,9)
const mount=sockets()[0]
const socket=mount.getObjectByProperty('isMesh',true)
const worn=hero.root.getObjectsByProperty('isGroup',true).filter(g=>g.name.startsWith('Worn '))
const flares=worn.flatMap(g=>g.children.filter(n=>n.isSprite))
assert.ok(flares.every(s=>s.material.color.getHex()===sigilColors[1]))
hero.setFinery(previewEvolution(3,2))
update()
assert.equal(mount,sockets()[0])
assert.ok(flares.every(s=>s.material.color.getHex()===sigilColors[2]))
let removed=false
socket.geometry.addEventListener('dispose',()=>removed=true)
hero.setFinery({...look,low:true})
update()
assert.ok(flares.every(s=>!s.visible))
assert.ok(!ornaments(hero)[0].getObjectByProperty('isSprite',true))
hero.setGear([])
assert.ok(removed)
assert.equal(sockets().length,0)
assert.equal(disposed,0)

const scene=new T.Scene(),wake=gearWake(scene,texture)
const marks=scene.getObjectByName('Sigil wake')
f.pose='cast'
wake.setFinery(look)
wake(hero,f,items,STEP,false)
const n=marks.geometry.drawRange.count
assert.ok(n>0)
wake.setFinery({...look})
wake(hero,f,items,STEP,false)
assert.equal(marks.geometry.drawRange.count,n,'one constellation per cast')
wake(hero,f,items,STEP,true)
assert.ok(!marks.visible)
wake.setFinery({...look,set:2})
wake(hero,f,items,STEP,false)
assert.equal(marks.geometry.drawRange.count,n/2)
wake.setFinery({...look,low:true})
wake(hero,f,items,STEP,false)
assert.ok(!marks.visible)
console.log('Weapon skins: shared geometry, echo poses, sockets, cast glints, low-power mode and release passed')
